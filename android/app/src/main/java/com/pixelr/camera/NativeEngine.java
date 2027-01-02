package com.pixelr.camera;

import android.graphics.Bitmap;
import android.graphics.SurfaceTexture;
import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLExt;
import android.opengl.EGLSurface;
import android.opengl.GLES11Ext;
import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.opengl.GLUtils;
import android.os.Handler;
import android.os.SystemClock;
import android.view.Surface;

import java.nio.Buffer;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import javax.microedition.khronos.opengles.GL10;

/**
 * Draws camera frames with the web app's own shaders, without passing them through the WebView.
 * It mirrors Engine.render() in effects.js: the same passes, inputs and sizes, described by a Spec sent from native.js.
 * Everything runs on the GL thread unless noted.
 */
final class NativeEngine implements GLSurfaceView.Renderer {
    interface Events {
        void onContext();
        void onProxy(Bitmap small);
        void onError(String message);
    }

    /** One picture to draw. Immutable once handed over. */
    static final class Spec {
        int w, h;
        float c, ch, mix, flare;
        float zoom = 1, lens; // zoom: how close the picture should look. lens: the lens zoom of a separate still, 0 for live frames
        float[] crop, lev, adj, a2, a3, p, lookP;
        float[] stamp, paper;   // the date stamp and the frame color, see prints.js; null for none
        String fx, look, chars; // program ids; fx null means the picture is only cropped and graded
        String[] glow; int glowW, glowH; // small passes drawn before fx, and their size
        boolean tiles;
        float[] rect;           // where on screen, in pixels from the top left
    }

    private static final class Program { int id; final Map<String, Integer> at = new HashMap<>(); }
    private static final class Target { int w, h, mips; final int[] tex = new int[1], fbo = new int[1]; }

    private static final String VERT = "#version 300 es\nout vec2 v;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);v=p*.5+.5;gl_Position=vec4(p,0,1);}";
    private static final String UPRIGHT = "#version 300 es\n#extension GL_OES_EGL_image_external_essl3 : require\nprecision highp float;uniform samplerExternalOES src;uniform mat4 M;uniform int turn,flip;in vec2 v;out vec4 o;"
        + "void main(){vec2 s=vec2(flip==1?1.-v.x:v.x,1.-v.y),n=turn==1?vec2(s.y,1.-s.x):turn==2?1.-s:turn==3?vec2(1.-s.y,s.x):s;o=vec4(texture(src,(M*vec4(n,0,1)).xy).rgb,1);}";
    private static final String COPY = "#version 300 es\nprecision highp float;uniform sampler2D src;uniform float F;in vec2 v;out vec4 o;void main(){o=texture(src,vec2(v.x,F>.5?1.-v.y:v.y));}";

    // following the stars. LIGHT: brightness at half size, in 16 bits. LINED: a later picture laid over the first one; a holds how much of it there is
    private static final String LIGHT = "#version 300 es\nprecision highp float;uniform sampler2D src;in vec2 v;out vec4 o;void main(){float l=floor(clamp(dot(texture(src,v).rgb,vec3(.299,.587,.114)),0.,1.)*65535.+.5);o=vec4(floor(l/256.)/255.,mod(l,256.)/255.,0,1);}";
    private static final String LINED = "#version 300 es\nprecision highp float;uniform sampler2D src;uniform mat3 H;uniform float K;in vec2 v;out vec4 o;void main(){vec3 p=H*vec3(v,1);vec2 q=p.xy/p.z;vec2 s=step(vec2(0),q)*step(q,vec2(1));o=texture(src,q)*K*s.x*s.y;}";
    private static final String SHARE = "#version 300 es\nprecision highp float;uniform sampler2D src;in vec2 v;out vec4 o;void main(){vec4 c=texture(src,v);o=vec4(c.rgb/max(c.a,1e-4),1);}";

    final AtomicInteger cameraFrames = new AtomicInteger(), drawnFrames = new AtomicInteger();
    /** 0 draws every camera frame; 24 thins a faster camera down to 24. */
    volatile int paceTo;

    private final GLSurfaceView view;
    private final Handler frames;
    private final Events events;
    private final Map<String, String> sources = new HashMap<>();
    private final Map<String, Program> programs = new HashMap<>();
    private final Map<String, int[]> textures = new HashMap<>(); // name -> {id, target}
    private final Map<String, Target> targets = new HashMap<>();
    private final float[] matrix = new float[16];
    private int vao, viewW, viewH, cameraTex, camW, camH, turn;
    private boolean flip, haveFrame;
    private int trailing, group = 1, inGroup, inAll;
    private float focal;                                  // of the open lens, as a part of the picture's long side; 0 doesn't follow the stars
    private Stars stars;
    private final List<float[]> laid = new ArrayList<>(); // where each picture added so far went
    private int hotKnown;
    private float linedUp, allOfIt;
    private SurfaceTexture camera;
    private volatile boolean frameWaiting;
    private volatile Spec spec;
    private long start, nextDue, proxyAt;
    private static final float[] NO_STAMP = new float[24], NO_PAPER = new float[8];
    private int proxyPbo, proxyW, proxyH;
    private long proxyFence;
    private EGLDisplay encDisplay;
    private EGLSurface encoder;
    private int encW, encH;

    NativeEngine(GLSurfaceView view, Handler frames, Events events) { this.view = view; this.frames = frames; this.events = events; }

    @Override
    public void onSurfaceCreated(GL10 gl, javax.microedition.khronos.egl.EGLConfig config) {
        programs.clear(); sources.clear(); textures.clear(); targets.clear();
        camera = null; haveFrame = false; spec = null; proxyPbo = 0; proxyFence = 0; encoder = null; trailing = 0; start = SystemClock.elapsedRealtime();
        int[] id = new int[1];
        GLES30.glGenVertexArrays(1, id, 0); vao = id[0]; GLES30.glBindVertexArray(vao);
        GLES30.glPixelStorei(GLES30.GL_UNPACK_ALIGNMENT, 1);
        sources.put("upright", UPRIGHT); sources.put("copy", COPY); sources.put("sky.light", LIGHT); sources.put("sky.lined", LINED); sources.put("sky.share", SHARE);
        events.onContext();
    }

    @Override
    public void onSurfaceChanged(GL10 gl, int w, int h) { viewW = w; viewH = h; }

    /* ---------- camera ---------- */
    Surface openSurface(int w, int h, SurfaceTexture[] out, int[] id) {
        GLES30.glGenTextures(1, id, 0);
        params(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, id[0], GLES30.GL_LINEAR, GLES30.GL_LINEAR);
        SurfaceTexture st = new SurfaceTexture(id[0]);
        st.setDefaultBufferSize(w, h);
        st.setOnFrameAvailableListener(s -> { cameraFrames.incrementAndGet(); frameWaiting = true; view.requestRender(); }, frames);
        camera = st; cameraTex = id[0]; camW = w; camH = h; haveFrame = false; frameWaiting = false;
        out[0] = st;
        return new Surface(st);
    }

    void closeSurface(SurfaceTexture st, Surface surface, int[] id) {
        if (camera == st) { camera = null; haveFrame = false; }
        GLES30.glDeleteTextures(1, id, 0); surface.release(); st.release();
    }

    /** turn: the screen's rotation (0 to 3). front: the phone mirrors that camera, and the app expects it unmirrored. */
    void orient(int turn, boolean front) { this.turn = turn; this.flip = front; }

    /** Any thread. Null leaves the screen dark. */
    void show(Spec s) { spec = s; view.requestRender(); }

    /* ---------- zoom ----------
       The lens needs a few frames to follow the fingers. Each frame is enlarged by whatever its own lens zoom still lacks, so the
       picture grows evenly and nothing jumps when the lens arrives. Frames are matched to the camera's reports by their time. */
    private static final int KEPT = 32;
    private final long[] zoomTime = new long[KEPT];
    private final float[] zoomAsked = new float[KEPT], zoomOf = new float[KEPT];
    private int zoomNext;
    private float lastZoom = 1;
    private long oddSince;
    /** How many frames this camera takes to obey, learned as it goes; -1 while that isn't known. */
    private int lag;
    /** This camera never reports a change, so what was asked for has to do. */
    private boolean deaf;
    private long frameTime;

    /** For a newly opened camera. What was learned about its delay is kept, and corrected if this one differs. */
    synchronized void lensReset(float zoom) { java.util.Arrays.fill(zoomTime, 0); zoomNext = 0; lastZoom = zoom; oddSince = 0; }

    private static boolean same(float a, float b) { return Math.abs(a - b) <= .01f * b; }
    private int before(int i, int k) { return (i - k + KEPT) % KEPT; }

    /** A frame is being taken with this zoom asked for. What it really got is only known later, often after the frame is drawn, so guess. */
    synchronized void lensAsked(long time, float z) {
        int i = zoomNext, was = before(i, Math.max(0, lag)); zoomNext = (i + 1) % KEPT;
        zoomTime[i] = time; zoomAsked[i] = z;
        zoomOf[i] = deaf ? z : lag < 0 || zoomTime[was] == 0 ? lastZoom : zoomAsked[was];
    }

    /** What the frame was really taken with. */
    synchronized void lensWas(long time, float z) {
        int i = 0; while (i < KEPT && zoomTime[i] != time) i++;
        if (i == KEPT) { lastZoom = z; return; }
        boolean moved = !same(z, lastZoom);
        if (moved || same(z, zoomAsked[i])) { oddSince = 0; if (moved) deaf = false; }
        else if (oddSince == 0) oddSince = time;
        else if (time - oddSince > 500_000_000L) deaf = true;
        // judged by what is known now, not by the guess made back when the frame was taken
        if (!deaf && (lag < 0 || zoomTime[before(i, lag)] != 0 && !same(z, zoomAsked[before(i, lag)]))) {
            lag = -1;
            // the lens has just got somewhere: count back to the frame that first asked for it
            if (moved) for (int k = 0; k < 12 && zoomTime[before(i, k)] != 0; k++) if (same(z, zoomAsked[before(i, k)])) lag = k; else if (lag >= 0) break;
            // frames already taken were guessed the old way
            for (int k = before(zoomNext, 1); k != i; k = before(k, 1)) zoomOf[k] = lag < 0 ? z : zoomAsked[before(k, lag)];
        }
        if (!deaf) zoomOf[i] = z;
        lastZoom = z;
    }

    private synchronized float lensAt(long time) {
        for (int i = 0; i < KEPT; i++) if (zoomTime[i] == time && time != 0) return zoomOf[i];
        return deaf && zoomTime[before(zoomNext, 1)] != 0 ? zoomAsked[before(zoomNext, 1)] : lastZoom;
    }

    private float[] crop(Spec s) {
        float k = 1 / Math.max(1, s.zoom / Math.max(.01f, s.lens > 0 ? s.lens : lensAt(frameTime)));
        float[] c = s.crop;
        return new float[] {c[0] + c[2] * (1 - k) / 2, c[1] + c[3] * (1 - k) / 2, c[2] * k, c[3] * k};
    }

    /* ---------- what native.js sends ---------- */
    void program(String id, String source) { sources.put(id, source); }

    void texture(String name, boolean array, boolean cube, int w, int h, int d, boolean rgba, byte[] data) {
        int[] old = textures.remove(name);
        if (old != null) GLES30.glDeleteTextures(1, old, 0);
        int target = cube ? GLES30.GL_TEXTURE_3D : array ? GLES30.GL_TEXTURE_2D_ARRAY : GLES30.GL_TEXTURE_2D;
        int[] id = new int[1]; GLES30.glGenTextures(1, id, 0);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE7);
        boolean smooth = name.equals("emoji");
        params(target, id[0], array ? (smooth ? GLES30.GL_LINEAR_MIPMAP_NEAREST : GLES30.GL_NEAREST_MIPMAP_NEAREST) : GLES30.GL_NEAREST, smooth ? GLES30.GL_LINEAR : GLES30.GL_NEAREST);
        ByteBuffer b = ByteBuffer.allocateDirect(data.length).order(ByteOrder.nativeOrder()); b.put(data).position(0);
        int in = rgba ? GLES30.GL_RGBA8 : GLES30.GL_R8, fmt = rgba ? GLES30.GL_RGBA : GLES30.GL_RED;
        if (array || cube) GLES30.glTexImage3D(target, 0, in, w, h, d, 0, fmt, GLES30.GL_UNSIGNED_BYTE, b);
        else GLES30.glTexImage2D(target, 0, in, w, h, 0, fmt, GLES30.GL_UNSIGNED_BYTE, b);
        if (array) GLES30.glGenerateMipmap(target);
        textures.put(name, new int[]{id[0], target});
    }

    /* ---------- long exposures: light trails and Astro ---------- */
    /** 0 off, 1 keeps bright lights, 2 averages, 3 averages groups of frames and keeps the brightest. The same steps as gather() in effects.js. */
    void trails(int mode, int batch, float focal) {
        if (mode > 1 && !deep()) throw new IllegalStateException("this phone can't add up frames");
        trailing = mode; group = Math.max(1, batch); inGroup = inAll = 0;
        for (String k : new String[]{"trail", "trail.group", "sky.light", "sky.sum", "sky.shown"}) drop(targets.remove(k));
        this.focal = mode == 2 ? focal : 0; stars = null;
    }

    /** Whether pictures with more than 8 bits a colour can be drawn into; averages lose faint light without them. */
    private static boolean deep() {
        String v = String.valueOf(GLES30.glGetString(GLES30.GL_VERSION)), x = String.valueOf(GLES30.glGetString(GLES30.GL_EXTENSIONS));
        return v.contains("ES 3.2") || x.contains("GL_EXT_color_buffer_float") || x.contains("GL_EXT_color_buffer_half_float");
    }

    private void gather(Target src) {
        Target old = targets.get("trail"), all = target("trail", src.w, src.h, false, trailing > 1);
        if (all != old) { inGroup = inAll = 0; stars = null; }
        if (trailing == 1) { addTo(all, src, 'l', ++inAll); return; }
        Target some = target("trail.group", src.w, src.h, false, true);
        addTo(some, src, 'a', ++inGroup);
        if (inGroup >= group) { addTo(all, some, trailing == 2 ? 'a' : 'm', ++inAll); lineUp(some, 1); inGroup = 0; }
    }

    /** Adds a finished group once more, this time turned so its stars lie on those of the first. share: how much of a whole group it is. */
    private void lineUp(Target some, float share) {
        if (focal <= 0) return;
        int w = some.w / 2, h = some.h / 2;
        if (stars == null) { stars = new Stars(w, h, focal * Math.max(w, h)); laid.clear(); hotKnown = 0; linedUp = allOfIt = 0; drop(targets.remove("sky.sum")); }
        allOfIt += share;
        Target t = target("sky.light", w, h, false); into(t); use("sky.light"); bind(0, GLES30.GL_TEXTURE_2D, some.tex[0]); triangle();
        ByteBuffer b = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder());
        GLES30.glReadPixels(0, 0, w, h, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, b);
        int[] light = new int[w * h]; for (int i = 0; i < light.length; i++) light[i] = (b.get(i * 4) & 255) << 8 | b.get(i * 4 + 1) & 255;
        float[] m = stars.follow(Stars.find(light, w, h));
        if (m == null) return; // a cloud, or something in the way
        Target sum = targets.get("sky.sum");
        if (sum == null) { sum = target("sky.sum", some.w, some.h, false, true); into(sum); GLES30.glClearColor(0, 0, 0, 0); GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT); }
        // hot pixels stay put while the sky turns, so they would draw a line of dots. Take them out of this picture, and of the earlier ones they are already in
        List<Stars.Dot> hot = stars.hot;
        for (Stars.Dot d : hot) fade(some, (d.x + .5f) / w, (d.y + .5f) / h);
        for (; hotKnown < hot.size(); hotKnown++) { Stars.Dot d = hot.get(hotKnown); for (float[] was : laid) { float[] at = Stars.home(was, (d.x + .5f) / w, (d.y + .5f) / h); fade(sum, at[0], at[1]); } }
        Program p = use("sky.lined"); into(sum); bind(0, GLES30.GL_TEXTURE_2D, some.tex[0]);
        GLES30.glUniformMatrix3fv(at(p, "H"), 1, true, m, 0); GLES30.glUniform1f(at(p, "K"), share);
        GLES30.glEnable(GLES30.GL_BLEND); GLES30.glBlendFunc(GLES30.GL_ONE, GLES30.GL_ONE); triangle(); GLES30.glDisable(GLES30.GL_BLEND); GLES30.glBlendFunc(GLES30.GL_ONE, GLES30.GL_ZERO);
        laid.add(m); linedUp += share;
        Target shown = target("sky.shown", some.w, some.h, false, true); into(shown); use("sky.share"); bind(0, GLES30.GL_TEXTURE_2D, sum.tex[0]); triangle();
    }

    /** Makes a small spot count for next to nothing, so whatever is laid over it later takes its place. */
    private void fade(Target t, float x, float y) {
        into(t); use("copy"); bind(0, GLES30.GL_TEXTURE_2D, 0);
        GLES30.glEnable(GLES30.GL_SCISSOR_TEST); GLES30.glScissor(Math.round(x * t.w) - 4, Math.round(y * t.h) - 4, 8, 8);
        GLES30.glEnable(GLES30.GL_BLEND); GLES30.glBlendColor(0, 0, 0, 1f / 64); GLES30.glBlendFunc(GLES30.GL_ZERO, GLES30.GL_CONSTANT_ALPHA); triangle();
        GLES30.glDisable(GLES30.GL_BLEND); GLES30.glBlendFunc(GLES30.GL_ONE, GLES30.GL_ZERO); GLES30.glDisable(GLES30.GL_SCISSOR_TEST);
    }

    /** Whether enough of the exposure could be lined up to be the better picture. */
    private boolean followed() { return linedUp >= 1 && linedUp >= .25f * allOfIt && targets.get("sky.shown") != null; }

    /** The part of a long exposure that is lined up with the stars, from 0 to 1, or -1 when that wasn't asked for. */
    float lined() { return focal <= 0 ? -1 : stars != null && followed() ? linedUp / allOfIt : 0; }

    /** how: l keeps bright lights, a is the nth picture of an average, m keeps whichever is brighter. */
    private void addTo(Target t, Target from, char how, int n) {
        Program p = use("trail");
        into(t); bind(0, GLES30.GL_TEXTURE_2D, from.tex[0]);
        GLES30.glUniform2f(at(p, "R"), t.w, t.h); GLES30.glUniform1f(at(p, "K"), how == 'l' && n > 1 ? 0 : 1);
        if (n > 1) {
            GLES30.glEnable(GLES30.GL_BLEND);
            if (how == 'a') { GLES30.glBlendColor(0, 0, 0, 1f / n); GLES30.glBlendFunc(GLES30.GL_CONSTANT_ALPHA, GLES30.GL_ONE_MINUS_CONSTANT_ALPHA); }
            else GLES30.glBlendEquation(GLES30.GL_MAX);
        }
        triangle();
        GLES30.glDisable(GLES30.GL_BLEND); GLES30.glBlendEquation(GLES30.GL_FUNC_ADD); GLES30.glBlendFunc(GLES30.GL_ONE, GLES30.GL_ZERO);
    }

    private Target seen(Target src) {
        if (trailing == 2 && stars != null && followed()) return targets.get("sky.shown");
        Target t = trailing == 0 ? null : inAll > 0 ? targets.get("trail") : inGroup > 0 ? targets.get("trail.group") : null;
        return t == null ? src : t;
    }

    /* ---------- drawing ---------- */
    @Override
    public void onDrawFrame(GL10 gl) {
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
        GLES30.glClearColor(.051f, .063f, .078f, 1); GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT);
        if (camera == null) return;
        GLES30.glBindVertexArray(vao);
        try {
            boolean fresh = frameWaiting;
            if (fresh) {
                frameWaiting = false; camera.updateTexImage(); camera.getTransformMatrix(matrix); frameTime = camera.getTimestamp();
                haveFrame = true;
            }
            if (!haveFrame) return;
            // the camera's sizes are for a sideways sensor
            boolean tall = turn % 2 == 0;
            int w = tall ? Math.min(camW, camH) : Math.max(camW, camH), h = tall ? Math.max(camW, camH) : Math.min(camW, camH);
            Target src = targets.get("src");
            if (fresh || src == null || src.w != w || src.h != h) {
                src = target("src", w, h, false);
                into(src);
                Program p = use("upright");
                GLES30.glActiveTexture(GLES30.GL_TEXTURE0); GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, cameraTex);
                GLES30.glUniformMatrix4fv(at(p, "M"), 1, false, matrix, 0);
                GLES30.glUniform1i(at(p, "turn"), turn); GLES30.glUniform1i(at(p, "flip"), flip ? 1 : 0);
                triangle();
            }
            if (trailing > 0 && fresh) gather(src);
            proxy(seen(src)); // a long exposure's brightness is judged on what has added up so far
            // in a long exposure the next frame can be many seconds away, so come back for the small copy instead of waiting for it
            if (trailing > 0 && proxyFence != 0) view.postDelayed(view::requestRender, 80);
            Spec s = spec;
            if (s == null) { GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0); return; }
            boolean draw = true;
            if (paceTo > 0 && fresh) {
                long now = System.nanoTime(), step = 1_000_000_000L / paceTo;
                draw = now >= nextDue - 4_000_000L;
                if (draw) nextDue = Math.max(nextDue + step, now - step);
            }
            Target out = targets.get("live.out");
            if (draw || out == null) out = compose(s, seen(src).tex[0], "live");
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
            int vx = Math.round(s.rect[0]), vw = Math.round(s.rect[2]), vh = Math.round(s.rect[3]), vy = viewH - Math.round(s.rect[1]) - vh;
            GLES30.glViewport(vx, vy, vw, vh);
            copy(out.tex[0], true);
            if (draw && fresh) { drawnFrames.incrementAndGet(); encode(out); }
            int e = GLES30.glGetError();
            if (e != 0) throw new IllegalStateException("GL error 0x" + Integer.toHexString(e));
        } catch (RuntimeException e) {
            spec = null; // stop after one report; the next change from the app tries again
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
            events.onError(String.valueOf(e.getMessage()));
        }
    }

    /** Mirrors Engine.render(). The result's first row is the top of the picture. */
    private Target compose(Spec s, int src, String set) {
        boolean plain = s.fx == null;
        Target raw = target(set + (plain ? ".out" : ".raw"), s.w, s.h, !plain);
        into(raw);
        Program p = use("prep");
        bind(0, GLES30.GL_TEXTURE_2D, src);
        GLES30.glUniform2f(at(p, "R"), s.w, s.h); GLES30.glUniform4fv(at(p, "crop"), 1, crop(s), 0); GLES30.glUniform2fv(at(p, "lev"), 1, s.lev, 0);
        GLES30.glUniform3fv(at(p, "adj"), 1, s.adj, 0); GLES30.glUniform4fv(at(p, "a2"), 1, s.a2, 0); GLES30.glUniform4fv(at(p, "a3"), 1, s.a3, 0);
        GLES30.glUniform1f(at(p, "T"), time()); GLES30.glUniform1f(at(p, "F"), 0);
        triangle();
        if (plain) return raw;
        bind(0, GLES30.GL_TEXTURE_2D, raw.tex[0]); GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D);
        Target from = raw;
        if (s.look != null) {
            from = target(set + ".mid", s.w, s.h, true);
            into(from); bind(0, GLES30.GL_TEXTURE_2D, raw.tex[0]);
            effect(s, s.look, s.lookP, s.w / 100f, s.w / 100f, 0, s.w, s.h, null, null);
            bind(0, GLES30.GL_TEXTURE_2D, from.tex[0]); GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D);
        }
        // the small passes, as in Engine.render(): each sees the picture as src and the pass before it as glow
        if (s.glow != null) for (int i = 0; i < s.glow.length; i++) {
            Target g = target(set + ".glow" + i, s.glowW, s.glowH, true);
            into(g); bind(0, GLES30.GL_TEXTURE_2D, from.tex[0]);
            float k = (float) s.glowW / s.w;
            effect(s, s.glow[i], null, s.c * k, s.ch * k, 0, s.glowW, s.glowH, null, null);
            bind(6, GLES30.GL_TEXTURE_2D, g.tex[0]); GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D);
        }
        Target out = target(set + ".out", s.w, s.h, false);
        into(out); bind(0, GLES30.GL_TEXTURE_2D, from.tex[0]);
        effect(s, s.fx, s.p, s.c, s.ch, s.flare, s.w, s.h, s.stamp, s.paper);
        return out;
    }

    private void effect(Spec s, String id, float[] p, float c, float ch, float flare, int w, int h, float[] stamp, float[] paper) {
        Program g = use(id);
        String[] names = {"src", s.chars, "blocks", "emoji", "blockLut", "emojiLut"}, slots = {"src", "chars", "blocks", "emoji", "blockLut", "emojiLut"};
        for (int i = 1; i < slots.length; i++) {
            if (at(g, slots[i]) < 0) continue;
            int[] t = textures.get(names[i]);
            if (t == null) throw new IllegalStateException("missing texture " + slots[i]);
            bind(i, t[1], t[0]);
        }
        if (p != null) GLES30.glUniform4fv(at(g, "PR"), 8, p, 0);
        GLES30.glUniform2f(at(g, "R"), w, h); GLES30.glUniform2f(at(g, "C"), c, ch); // set every time, as a program keeps the values of its last use
        GLES30.glUniform4fv(at(g, "ST"), 6, stamp != null ? stamp : NO_STAMP, 0); GLES30.glUniform4fv(at(g, "PA"), 2, paper != null ? paper : NO_PAPER, 0);
        GLES30.glUniform1f(at(g, "T"), time()); GLES30.glUniform1f(at(g, "F"), 0); GLES30.glUniform1f(at(g, "X"), s.tiles ? 1 : 0); GLES30.glUniform1f(at(g, "M"), s.mix); GLES30.glUniform1f(at(g, "flareAmt"), flare);
        triangle();
    }

    /** A finished picture at full size, from a still if there is one, otherwise from the newest camera frame. */
    Bitmap picture(Spec s, Bitmap still) {
        GLES30.glBindVertexArray(vao);
        int[] own = new int[1]; int src;
        if (still != null) {
            GLES30.glGenTextures(1, own, 0); GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
            params(GLES30.GL_TEXTURE_2D, own[0], GLES30.GL_LINEAR, GLES30.GL_LINEAR);
            GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, still, 0); src = own[0];
        } else {
            Target t = targets.get("src");
            if (t == null) throw new IllegalStateException("no picture yet");
            // the last group rarely ends just as time runs out
            if (trailing == 2 && focal > 0 && inGroup > 0) { lineUp(targets.get("trail.group"), (float) inGroup / group); inGroup = 0; }
            src = seen(t).tex[0];
        }
        try {
            Target out = compose(s, src, "photo");
            into(out);
            ByteBuffer b = ByteBuffer.allocateDirect(s.w * s.h * 4).order(ByteOrder.nativeOrder());
            GLES30.glReadPixels(0, 0, s.w, s.h, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, b);
            int e = GLES30.glGetError(); if (e != 0) throw new IllegalStateException("GL error 0x" + Integer.toHexString(e));
            Bitmap bmp = Bitmap.createBitmap(s.w, s.h, Bitmap.Config.ARGB_8888); b.position(0); bmp.copyPixelsFromBuffer(b);
            return bmp;
        } finally {
            if (still != null) GLES30.glDeleteTextures(1, own, 0);
            for (String k : new String[]{"photo.raw", "photo.mid", "photo.out"}) drop(targets.remove(k));
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
        }
    }

    /** A small copy four times a second, so the web side can meter light, draw thumbnails and the histogram. Never waits for the chip. */
    private void proxy(Target src) {
        if (proxyFence != 0) {
            int r = GLES30.glClientWaitSync(proxyFence, 0, 0);
            if (r != GLES30.GL_ALREADY_SIGNALED && r != GLES30.GL_CONDITION_SATISFIED) return;
            GLES30.glDeleteSync(proxyFence); proxyFence = 0;
            GLES30.glBindBuffer(GLES30.GL_PIXEL_PACK_BUFFER, proxyPbo);
            Buffer b = GLES30.glMapBufferRange(GLES30.GL_PIXEL_PACK_BUFFER, 0, proxyW * proxyH * 4, GLES30.GL_MAP_READ_BIT);
            if (b != null) {
                Bitmap bmp = Bitmap.createBitmap(proxyW, proxyH, Bitmap.Config.ARGB_8888); bmp.copyPixelsFromBuffer(b);
                GLES30.glUnmapBuffer(GLES30.GL_PIXEL_PACK_BUFFER);
                events.onProxy(bmp);
            }
            GLES30.glBindBuffer(GLES30.GL_PIXEL_PACK_BUFFER, 0);
            return;
        }
        long now = SystemClock.elapsedRealtime();
        if (now - proxyAt < 250) return;
        proxyAt = now;
        float k = 320f / Math.max(src.w, src.h);
        int w = Math.round(src.w * k), h = Math.round(src.h * k);
        Target t = target("proxy", w, h, false); into(t); copy(src.tex[0], false);
        if (proxyPbo == 0) { int[] id = new int[1]; GLES30.glGenBuffers(1, id, 0); proxyPbo = id[0]; }
        GLES30.glBindBuffer(GLES30.GL_PIXEL_PACK_BUFFER, proxyPbo);
        if (w != proxyW || h != proxyH) { proxyW = w; proxyH = h; GLES30.glBufferData(GLES30.GL_PIXEL_PACK_BUFFER, w * h * 4, null, GLES30.GL_STREAM_READ); }
        GLES30.glReadPixels(0, 0, w, h, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, 0);
        GLES30.glBindBuffer(GLES30.GL_PIXEL_PACK_BUFFER, 0);
        proxyFence = GLES30.glFenceSync(GLES30.GL_SYNC_GPU_COMMANDS_COMPLETE, 0);
    }

    /* ---------- recording: the same picture is drawn again into the video encoder's surface ---------- */
    void startEncoder(Surface surface, int w, int h) {
        encDisplay = EGL14.eglGetCurrentDisplay();
        EGLContext c = EGL14.eglGetCurrentContext();
        int[] id = new int[1], n = new int[1]; EGLConfig[] config = new EGLConfig[1];
        EGL14.eglQueryContext(encDisplay, c, EGL14.EGL_CONFIG_ID, id, 0);
        EGL14.eglChooseConfig(encDisplay, new int[]{EGL14.EGL_CONFIG_ID, id[0], EGL14.EGL_NONE}, 0, config, 0, 1, n, 0);
        EGLSurface s = n[0] > 0 ? EGL14.eglCreateWindowSurface(encDisplay, config[0], surface, new int[]{EGL14.EGL_NONE}, 0) : EGL14.EGL_NO_SURFACE;
        if (s == null || s == EGL14.EGL_NO_SURFACE) throw new IllegalStateException("encoder surface 0x" + Integer.toHexString(EGL14.eglGetError()));
        encoder = s; encW = w; encH = h;
    }

    void stopEncoder() { if (encoder != null) { EGL14.eglDestroySurface(encDisplay, encoder); encoder = null; } }

    private void encode(Target out) {
        if (encoder == null) return;
        EGLSurface screen = EGL14.eglGetCurrentSurface(EGL14.EGL_DRAW), read = EGL14.eglGetCurrentSurface(EGL14.EGL_READ);
        EGLContext c = EGL14.eglGetCurrentContext();
        if (!EGL14.eglMakeCurrent(encDisplay, encoder, encoder, c)) return;
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0); GLES30.glViewport(0, 0, encW, encH);
        copy(out.tex[0], true);
        EGLExt.eglPresentationTimeANDROID(encDisplay, encoder, System.nanoTime());
        EGL14.eglSwapBuffers(encDisplay, encoder);
        EGL14.eglMakeCurrent(encDisplay, screen, read, c);
    }

    /* ---------- small helpers ---------- */
    private float time() { return (SystemClock.elapsedRealtime() - start) / 1000f % 1000; }

    private void copy(int tex, boolean flipped) {
        Program p = use("copy"); bind(0, GLES30.GL_TEXTURE_2D, tex); GLES30.glUniform1f(at(p, "F"), flipped ? 1 : 0); triangle();
    }

    private static void triangle() { GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3); }
    private static void bind(int unit, int target, int id) { GLES30.glActiveTexture(GLES30.GL_TEXTURE0 + unit); GLES30.glBindTexture(target, id); }
    private static void into(Target t) { GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, t.fbo[0]); GLES30.glViewport(0, 0, t.w, t.h); }

    private static void params(int target, int id, int min, int mag) {
        GLES30.glBindTexture(target, id);
        GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_MIN_FILTER, min); GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_MAG_FILTER, mag);
        GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE); GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE);
        if (target == GLES30.GL_TEXTURE_3D) GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_WRAP_R, GLES30.GL_CLAMP_TO_EDGE);
    }

    private Target target(String name, int w, int h, boolean mips) { return target(name, w, h, mips, false); }

    private Target target(String name, int w, int h, boolean mips, boolean deep) {
        Target t = targets.get(name);
        int levels = mips ? 32 - Integer.numberOfLeadingZeros(Math.max(w, h)) : 1;
        if (t != null && t.w == w && t.h == h && t.mips == levels) return t;
        drop(t);
        t = new Target(); t.w = w; t.h = h; t.mips = levels;
        GLES30.glGenTextures(1, t.tex, 0); GLES30.glGenFramebuffers(1, t.fbo, 0);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE7);
        params(GLES30.GL_TEXTURE_2D, t.tex[0], mips ? GLES30.GL_LINEAR_MIPMAP_LINEAR : GLES30.GL_LINEAR, GLES30.GL_LINEAR);
        GLES30.glTexStorage2D(GLES30.GL_TEXTURE_2D, levels, deep ? GLES30.GL_RGBA16F : GLES30.GL_RGBA8, w, h);
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, t.fbo[0]);
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, t.tex[0], 0);
        targets.put(name, t);
        return t;
    }

    private static void drop(Target t) { if (t != null) { GLES30.glDeleteTextures(1, t.tex, 0); GLES30.glDeleteFramebuffers(1, t.fbo, 0); } }

    private int at(Program p, String name) {
        Integer l = p.at.get(name);
        if (l == null) p.at.put(name, l = GLES30.glGetUniformLocation(p.id, name));
        return l;
    }

    private Program use(String id) {
        Program p = programs.get(id);
        if (p == null) {
            String source = sources.get(id);
            if (source == null) throw new IllegalStateException("missing program " + id);
            p = new Program(); p.id = GLES30.glCreateProgram();
            for (int type : new int[]{GLES30.GL_VERTEX_SHADER, GLES30.GL_FRAGMENT_SHADER}) {
                int s = GLES30.glCreateShader(type);
                GLES30.glShaderSource(s, type == GLES30.GL_VERTEX_SHADER ? VERT : source); GLES30.glCompileShader(s);
                GLES30.glAttachShader(p.id, s); GLES30.glDeleteShader(s);
            }
            GLES30.glLinkProgram(p.id);
            int[] ok = new int[1]; GLES30.glGetProgramiv(p.id, GLES30.GL_LINK_STATUS, ok, 0);
            if (ok[0] == 0) throw new IllegalStateException("look " + id + ": " + GLES30.glGetProgramInfoLog(p.id));
            GLES30.glUseProgram(p.id);
            String[] units = {"src", "chars", "blocks", "emoji", "blockLut", "emojiLut", "glowTex"};
            for (int i = 0; i < units.length; i++) if (at(p, units[i]) >= 0) GLES30.glUniform1i(at(p, units[i]), i);
            programs.put(id, p);
        }
        GLES30.glUseProgram(p.id);
        return p;
    }
}

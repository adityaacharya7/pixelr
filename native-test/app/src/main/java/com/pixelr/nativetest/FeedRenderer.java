package com.pixelr.nativetest;

import android.content.res.AssetManager;
import android.graphics.SurfaceTexture;
import android.opengl.GLES11Ext;
import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.os.Handler;
import android.os.SystemClock;
import android.view.Surface;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Calendar;
import java.util.concurrent.atomic.AtomicInteger;

import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** Draws camera frames straight from the graphics chip's camera texture. Every method runs on the GL thread unless noted. */
final class FeedRenderer implements GLSurfaceView.Renderer {
    interface Events { void onContextReady(); void onError(String message); }

    private static final String VERT = "#version 300 es\nout vec2 v;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);v=p*.5+.5;gl_Position=vec4(p,0,1);}";
    private static final String OES = "#version 300 es\n#extension GL_OES_EGL_image_external_essl3 : require\nprecision highp float;uniform samplerExternalOES src;uniform mat4 M;in vec2 v;out vec4 o;";
    /** Camera to screen, untouched. */
    private static final String ORIGINAL = OES + "void main(){o=vec4(texture(src,(M*vec4(v,0,1)).xy).rgb,1);}";
    /** Camera to a texture with its top row first (as the web engine keeps it), with the web app's default exposure. */
    private static final String PREP = OES + "void main(){o=vec4(pow(clamp(texture(src,(M*vec4(v.x,1.-v.y,0,1)).xy).rgb,0.,1.),vec3(.84)),1);}";
    private static final String BLIT = "#version 300 es\nprecision highp float;uniform sampler2D src;in vec2 v;out vec4 o;void main(){o=texture(src,vec2(v.x,1.-v.y));}";

    // counters read by the UI thread
    final AtomicInteger cameraFrames = new AtomicInteger(), drawnFrames = new AtomicInteger(), longestGapMs = new AtomicInteger();
    volatile boolean filter = true;
    volatile int longSide = 1080;
    volatile String size = "";

    private final GLSurfaceView view;
    private final AssetManager assets;
    private final Handler frames;
    private final Events events;
    private final float[] matrix = new float[16], params = new float[32];
    private int vao, original, prep, look, blit, viewW, viewH, camW, camH, bufW, bufH;
    private final int[] tex = new int[2], fbo = new int[2];
    private SurfaceTexture camera;
    private int cameraTex;
    private boolean ok;
    private long lastDraw, start;

    FeedRenderer(GLSurfaceView view, AssetManager assets, Handler frames, Events events) {
        this.view = view; this.assets = assets; this.frames = frames; this.events = events;
    }

    @Override
    public void onSurfaceCreated(GL10 gl, EGLConfig config) {
        // a new context: everything from an old one is already gone
        camera = null; bufW = bufH = 0; ok = false; start = SystemClock.elapsedRealtime();
        try {
            int[] id = new int[1];
            GLES30.glGenVertexArrays(1, id, 0); vao = id[0]; GLES30.glBindVertexArray(vao);
            original = link(ORIGINAL); prep = link(PREP); blit = link(BLIT); look = link(asset("y2k.frag"));
            String[] p = asset("y2k.params").trim().split("\\s+");
            for (int i = 0; i < params.length; i++) params[i] = Float.parseFloat(p[i]);
            ok = true;
            events.onContextReady();
        } catch (Exception e) {
            events.onError(e.toString());
        }
    }

    @Override
    public void onSurfaceChanged(GL10 gl, int w, int h) { viewW = w; viewH = h; }

    /** Makes a fresh surface for the camera to draw into. */
    Surface openSurface(int w, int h, SurfaceTexture[] out, int[] id) {
        GLES30.glGenTextures(1, id, 0);
        GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, id[0]);
        for (int k : new int[]{GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_TEXTURE_MAG_FILTER}) GLES30.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, k, GLES30.GL_LINEAR);
        for (int k : new int[]{GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_TEXTURE_WRAP_T}) GLES30.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, k, GLES30.GL_CLAMP_TO_EDGE);
        SurfaceTexture st = new SurfaceTexture(id[0]);
        st.setDefaultBufferSize(w, h);
        st.setOnFrameAvailableListener(s -> { cameraFrames.incrementAndGet(); view.requestRender(); }, frames);
        camera = st; cameraTex = id[0]; camW = w; camH = h; out[0] = st;
        return new Surface(st);
    }

    void closeSurface(SurfaceTexture st, Surface surface, int[] id) {
        if (camera == st) camera = null;
        GLES30.glDeleteTextures(1, id, 0);
        surface.release(); st.release();
    }

    @Override
    public void onDrawFrame(GL10 gl) {
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
        GLES30.glClearColor(.05f, .063f, .078f, 1); GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT);
        if (!ok || camera == null) return;
        camera.updateTexImage();
        if (camera.getTimestamp() == 0) return; // nothing has arrived yet
        camera.getTransformMatrix(matrix);
        GLES30.glBindVertexArray(vao); GLES30.glActiveTexture(GLES30.GL_TEXTURE0);

        // the sensor is sideways in the phone, so upright its long side is the height
        float aspect = Math.min(camW, camH) / (float) Math.max(camW, camH);
        int w = viewW, h = Math.round(viewW / aspect);
        if (h > viewH) { h = viewH; w = Math.round(viewH * aspect); }
        int x = (viewW - w) / 2, y = (viewH - h) / 2;

        if (!filter) {
            GLES30.glViewport(x, y, w, h);
            GLES30.glUseProgram(original); external(original); triangle();
            size = "direct " + w + "x" + h;
        } else {
            int H = longSide, W = Math.round(H * aspect / 2f) * 2;
            buffers(W, H);
            GLES30.glViewport(0, 0, W, H);
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo[0]);
            GLES30.glUseProgram(prep); external(prep); triangle();
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex[0]); GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D);
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo[1]);
            GLES30.glUseProgram(look);
            Calendar c = Calendar.getInstance();
            GLES30.glUniform4fv(at(look, "PR"), 8, params, 0);
            GLES30.glUniform2f(at(look, "R"), W, H); GLES30.glUniform2f(at(look, "C"), W / 100f, W / 100f);
            GLES30.glUniform3f(at(look, "D"), c.get(Calendar.DAY_OF_MONTH), c.get(Calendar.MONTH) + 1, c.get(Calendar.YEAR) % 100);
            GLES30.glUniform1f(at(look, "T"), (SystemClock.elapsedRealtime() - start) / 1000f % 1000);
            GLES30.glUniform1f(at(look, "F"), 0); GLES30.glUniform1f(at(look, "M"), 1); GLES30.glUniform1i(at(look, "src"), 0);
            triangle();
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
            GLES30.glViewport(x, y, w, h);
            GLES30.glUseProgram(blit); GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex[1]); triangle();
            size = "filter " + W + "x" + H;
        }
        int e = GLES30.glGetError();
        if (e != 0) { ok = false; events.onError("GL error 0x" + Integer.toHexString(e)); return; }
        long now = SystemClock.elapsedRealtime();
        if (lastDraw != 0) { int gap = (int) (now - lastDraw); longestGapMs.accumulateAndGet(gap, Math::max); }
        lastDraw = now; drawnFrames.incrementAndGet();
    }

    private void external(int program) {
        GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, cameraTex);
        GLES30.glUniformMatrix4fv(at(program, "M"), 1, false, matrix, 0);
    }

    private static int at(int program, String name) { return GLES30.glGetUniformLocation(program, name); }

    private static void triangle() { GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3); }

    private void buffers(int w, int h) {
        if (w == bufW && h == bufH) return;
        if (bufW != 0) { GLES30.glDeleteTextures(2, tex, 0); GLES30.glDeleteFramebuffers(2, fbo, 0); }
        GLES30.glGenTextures(2, tex, 0); GLES30.glGenFramebuffers(2, fbo, 0);
        int mips = 32 - Integer.numberOfLeadingZeros(Math.max(w, h));
        for (int i = 0; i < 2; i++) {
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex[i]);
            GLES30.glTexStorage2D(GLES30.GL_TEXTURE_2D, i == 0 ? mips : 1, GLES30.GL_RGBA8, w, h);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, i == 0 ? GLES30.GL_LINEAR_MIPMAP_LINEAR : GLES30.GL_LINEAR);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE);
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo[i]);
            GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, tex[i], 0);
        }
        bufW = w; bufH = h;
    }

    private String asset(String name) throws IOException {
        try (InputStream in = assets.open(name); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            return out.toString("UTF-8");
        }
    }

    private static int link(String frag) {
        int p = GLES30.glCreateProgram();
        for (int type : new int[]{GLES30.GL_VERTEX_SHADER, GLES30.GL_FRAGMENT_SHADER}) {
            int s = GLES30.glCreateShader(type);
            GLES30.glShaderSource(s, type == GLES30.GL_VERTEX_SHADER ? VERT : frag); GLES30.glCompileShader(s);
            int[] good = new int[1]; GLES30.glGetShaderiv(s, GLES30.GL_COMPILE_STATUS, good, 0);
            if (good[0] == 0) throw new IllegalStateException("shader: " + GLES30.glGetShaderInfoLog(s));
            GLES30.glAttachShader(p, s); GLES30.glDeleteShader(s);
        }
        GLES30.glLinkProgram(p);
        int[] good = new int[1]; GLES30.glGetProgramiv(p, GLES30.GL_LINK_STATUS, good, 0);
        if (good[0] == 0) throw new IllegalStateException("link: " + GLES30.glGetProgramInfoLog(p));
        return p;
    }
}

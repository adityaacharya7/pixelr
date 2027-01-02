package com.pixelr.camera;

import android.Manifest;
import android.annotation.SuppressLint;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CameraMetadata;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.TotalCaptureResult;
import android.media.MediaRecorder;
import android.opengl.GLSurfaceView;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.util.Base64;
import android.util.Log;
import android.util.Range;
import android.util.Size;
import android.util.SizeF;
import android.view.Surface;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.camera.camera2.interop.Camera2CameraControl;
import androidx.camera.camera2.interop.Camera2CameraInfo;
import androidx.camera.camera2.interop.Camera2Interop;
import androidx.camera.camera2.interop.CaptureRequestOptions;
import androidx.camera.camera2.interop.ExperimentalCamera2Interop;
import androidx.camera.core.Camera;
import androidx.camera.core.CameraInfo;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ExposureState;
import androidx.camera.core.FocusMeteringAction;
import androidx.camera.core.ImageCapture;
import androidx.camera.core.ImageCaptureException;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.MeteringPoint;
import androidx.camera.core.Preview;
import androidx.camera.core.SurfaceOrientedMeteringPointFactory;
import androidx.camera.core.SurfaceRequest;
import androidx.camera.core.ZoomState;
import androidx.camera.core.resolutionselector.AspectRatioStrategy;
import androidx.camera.core.resolutionselector.ResolutionSelector;
import androidx.camera.core.resolutionselector.ResolutionStrategy;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/** The camera without the WebView: CameraX feeds NativeEngine, which draws behind the transparent web page. Driven by native.js. */
@CapacitorPlugin(name = "NativeCamera", permissions = {
    @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }),
    @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO })
})
public class NativeCameraPlugin extends Plugin implements NativeEngine.Events {
    private static final String TAG = "PixelrNative";
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private HandlerThread frameThread;
    private GLSurfaceView view;
    private NativeEngine engine;
    private boolean contextReady;
    private Runnable whenReady;
    private ProcessCameraProvider provider;
    private Camera camera;
    private ImageCapture stills;
    private int session;
    private long rateAt;
    /** What the camera says about its steadying lens: -1 has none (or not known yet), 0 off, 1 on. */
    private volatile int steady = -1;
    /** Whether the camera says it is steadying the picture electronically right now. */
    private volatile boolean eisOn;
    /** What automatic exposure last chose: ISO, and shutter time in 100 microsecond steps. 0 is unknown. */
    private volatile int autoIso;
    private volatile double autoTime;
    /** What zoom the open camera shows when it isn't zoomed in itself: 1, or 3 for a separate 3x telephoto. */
    private float base = 1;
    private MediaRecorder recorder;
    private Surface recorderSurface;
    private File recording;

    /* ---------- opening ---------- */
    @PluginMethod
    public void open(PluginCall call) {
        if (getPermissionState("camera") != PermissionState.GRANTED) { requestPermissionForAlias("camera", call, "cameraAnswered"); return; }
        ui.post(() -> begin(call));
    }

    @PermissionCallback
    private void cameraAnswered(PluginCall call) {
        if (getPermissionState("camera") == PermissionState.GRANTED) ui.post(() -> begin(call)); else call.reject("Camera permission denied", "NotAllowedError");
    }

    private void begin(PluginCall call) {
        final int mine = ++session;
        try {
            if (view == null) build();
            Runnable next = () -> {
                var future = ProcessCameraProvider.getInstance(getContext());
                future.addListener(() -> {
                    if (mine != session) { call.reject("superseded", "Superseded"); return; }
                    try { provider = future.get(); bind(call, mine); } catch (Exception e) { fail(call, e); }
                }, ContextCompat.getMainExecutor(getContext()));
            };
            if (contextReady) next.run(); else whenReady = next;
        } catch (Exception e) { fail(call, e); }
    }

    private void fail(PluginCall call, Exception e) { Log.e(TAG, "ERROR open", e); call.reject("Camera could not start: " + e.getMessage(), "NotReadableError"); }

    private void build() {
        frameThread = new HandlerThread("camera-frames"); frameThread.start();
        view = new GLSurfaceView(getContext());
        view.setEGLContextClientVersion(3);
        // recordable, so the same context can also draw into the video encoder
        view.setEGLConfigChooser((egl, display) -> {
            int[] want = {0x3024, 8, 0x3023, 8, 0x3022, 8, 0x3040, 0x40, 0x3142, 1, 0x3038}, n = new int[1];
            javax.microedition.khronos.egl.EGLConfig[] out = new javax.microedition.khronos.egl.EGLConfig[1];
            if (!egl.eglChooseConfig(display, want, out, 1, n) || n[0] == 0) { want[8] = 0x3038; egl.eglChooseConfig(display, want, out, 1, n); }
            if (n[0] == 0) throw new IllegalArgumentException("no OpenGL ES 3");
            return out[0];
        });
        view.setPreserveEGLContextOnPause(true);
        engine = new NativeEngine(view, new Handler(frameThread.getLooper()), this);
        view.setRenderer(engine);
        view.setRenderMode(GLSurfaceView.RENDERMODE_WHEN_DIRTY);
        // the launch theme gives every view a solid background. On this view and on the page above it, that would hide the picture;
        // WebView.setBackgroundColor only changes the page's own colour, so its view background has to go as well
        Log.i(TAG, "VIEW theme backgrounds: camera " + view.getBackground() + ", page " + bridge.getWebView().getBackground());
        view.setBackground(null); bridge.getWebView().setBackground(null);
        ViewGroup parent = (ViewGroup) bridge.getWebView().getParent();
        parent.addView(view, 0, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        bridge.getWebView().setBackgroundColor(Color.TRANSPARENT);
    }

    /** The steadiest range that reaches the wanted rate: 30-30 before 5-30, so the camera never slows itself down in dim light. */
    static Range<Integer> pick(Iterable<Range<Integer>> ranges, int want) {
        Range<Integer> best = null;
        for (Range<Integer> r : ranges) {
            if (best == null) { best = r; continue; }
            int off = Math.abs(r.getUpper() - want), bestOff = Math.abs(best.getUpper() - want);
            if (off < bestOff || (off == bestOff && r.getLower() > best.getLower())) best = r;
        }
        return best;
    }

    private static ResolutionSelector size(int w, int h) {
        return new ResolutionSelector.Builder()
            .setAspectRatioStrategy(w * 3 == h * 4 ? AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY : AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY)
            .setResolutionStrategy(new ResolutionStrategy(new Size(w, h), ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER)).build();
    }

    /** Whether this camera's lens can move to cancel hand shake (optical stabilisation). */
    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private static boolean hasSteadyLens(CameraInfo info) {
        try {
            int[] modes = Camera2CameraInfo.from(info).getCameraCharacteristic(CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION);
            if (modes != null) for (int m : modes) if (m == CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON) return true;
        } catch (RuntimeException e) { Log.w(TAG, "stabilisation", e); }
        return false;
    }

    /** The best electronic stabilisation this camera offers for what we draw, or 0. The preview kind is made for pictures shown on screen, which is where our recordings come from. */
    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private static int videoSteadying(CameraInfo info) {
        int best = 0;
        try {
            int[] modes = Camera2CameraInfo.from(info).getCameraCharacteristic(CameraCharacteristics.CONTROL_AVAILABLE_VIDEO_STABILIZATION_MODES);
            if (modes != null) for (int m : modes) if (m == CameraMetadata.CONTROL_VIDEO_STABILIZATION_MODE_ON || m == CameraMetadata.CONTROL_VIDEO_STABILIZATION_MODE_PREVIEW_STABILIZATION) best = Math.max(best, m);
        } catch (RuntimeException e) { Log.w(TAG, "stabilisation", e); }
        return best;
    }

    /** The zoom of one frame. Newer phones state it; older ones only say which part of the sensor they used. */
    private static float zoomIn(Rect part, Float ratio, Rect sensor) {
        if (ratio != null) return ratio;
        return part == null || sensor == null || part.width() <= 0 ? 1 : Math.max(1, sensor.width() / (float) part.width());
    }

    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private static Rect sensor(CameraInfo info) {
        try { return Camera2CameraInfo.from(info).getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE); } catch (RuntimeException e) { Log.w(TAG, "sensor", e); return null; }
    }

    /** The rear cameras of this phone, seen from the main one. */
    private static final class Rear {
        /** Every lens found, for the settings page. */
        final java.util.TreeSet<Float> all = new java.util.TreeSet<>();
        /** A telephoto the main camera doesn't switch to by itself, or null, and how close it looks. */
        CameraInfo tele; float at;
    }

    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private Rear rear(List<CameraInfo> infos) {
        Rear out = new Rear();
        try {
            List<CameraInfo> main = CameraSelector.DEFAULT_BACK_CAMERA.filter(infos);
            if (main.isEmpty()) return out;
            CameraManager m = (CameraManager) getContext().getSystemService(android.content.Context.CAMERA_SERVICE);
            String mainId = Camera2CameraInfo.from(main.get(0)).getCameraId();
            CameraCharacteristics mainIs = m.getCameraCharacteristics(mainId);
            List<Float> inside = new ArrayList<>(), separate = new ArrayList<>(); List<CameraInfo> others = new ArrayList<>();
            out.all.add(1f);
            if (Build.VERSION.SDK_INT >= 28) for (String id : mainIs.getPhysicalCameraIds()) inside.add(closeness(m.getCameraCharacteristics(id), mainIs));
            for (CameraInfo i : infos) {
                if (i.getLensFacing() != CameraSelector.LENS_FACING_BACK) continue;
                String id = Camera2CameraInfo.from(i).getCameraId();
                if (!id.equals(mainId)) { others.add(i); separate.add(closeness(m.getCameraCharacteristics(id), mainIs)); }
            }
            float[] a = new float[separate.size()], b = new float[inside.size()];
            for (int i = 0; i < a.length; i++) { a[i] = separate.get(i); if (a[i] > 0) out.all.add(Math.round(a[i] * 10) / 10f); }
            for (int i = 0; i < b.length; i++) { b[i] = inside.get(i); if (b[i] > 0) out.all.add(Math.round(b[i] * 10) / 10f); }
            int t = Lenses.telephoto(a, b);
            if (t >= 0) { out.tele = others.get(t); out.at = a[t]; }
        } catch (Exception e) { Log.w(TAG, "lenses", e); }
        return out;
    }

    private static float closeness(CameraCharacteristics c, CameraCharacteristics main) {
        float[] f = c.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS), g = main.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS);
        SizeF s = c.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE), z = main.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE);
        if (f == null || g == null || s == null || z == null || f.length == 0 || g.length == 0) return 0;
        return Lenses.ratio(f[0], (float) Math.hypot(s.getWidth(), s.getHeight()), g[0], (float) Math.hypot(z.getWidth(), z.getHeight()));
    }

    /** Set on the use cases themselves, so changing the manual controls later doesn't drop it. Android advises against forcing both kinds: with eis on, the lens is left to the phone, unless the person turned it off. */
    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private void steady(Preview.Builder preview, ImageCapture.Builder photo, boolean ois, boolean wantOis, int eis, Rect sensor) {
        final float from = base;
        int lens = wantOis ? CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON : CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_OFF;
        if (ois && photo != null) new Camera2Interop.Extender<>(photo).setCaptureRequestOption(CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE, lens);
        Camera2Interop.Extender<Preview> x = new Camera2Interop.Extender<>(preview);
        if (eis > 0) x.setCaptureRequestOption(CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE, eis);
        if (ois && (eis == 0 || !wantOis)) x.setCaptureRequestOption(CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE, lens);
        x.setSessionCaptureCallback(new CameraCaptureSession.CaptureCallback() {
                @Override public void onCaptureStarted(@NonNull CameraCaptureSession s, @NonNull CaptureRequest q, long time, long frame) { engine.lensAsked(time, from * zoomIn(q.get(CaptureRequest.SCALER_CROP_REGION), Build.VERSION.SDK_INT >= 30 ? q.get(CaptureRequest.CONTROL_ZOOM_RATIO) : null, sensor)); }
                @Override public void onCaptureCompleted(@NonNull CameraCaptureSession s, @NonNull CaptureRequest q, @NonNull TotalCaptureResult r) {
                    Long time = r.get(CaptureResult.SENSOR_TIMESTAMP);
                    if (time != null) engine.lensWas(time, from * zoomIn(r.get(CaptureResult.SCALER_CROP_REGION), Build.VERSION.SDK_INT >= 30 ? r.get(CaptureResult.CONTROL_ZOOM_RATIO) : null, sensor));
                    Integer ae = r.get(CaptureResult.CONTROL_AE_MODE), iso = r.get(CaptureResult.SENSOR_SENSITIVITY), more = Build.VERSION.SDK_INT >= 24 ? r.get(CaptureResult.CONTROL_POST_RAW_SENSITIVITY_BOOST) : null;
                    Long took = r.get(CaptureResult.SENSOR_EXPOSURE_TIME);
                    if (ae != null && ae != CameraMetadata.CONTROL_AE_MODE_OFF && iso != null && took != null) { autoIso = more == null ? iso : Math.round(iso * more / 100f); autoTime = took / 100000.0; }
                    Integer mode = r.get(CaptureResult.LENS_OPTICAL_STABILIZATION_MODE);
                    if (ois && mode != null) steady = mode == CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_ON ? 1 : 0;
                    Integer video = r.get(CaptureResult.CONTROL_VIDEO_STABILIZATION_MODE);
                    eisOn = video != null && video != CameraMetadata.CONTROL_VIDEO_STABILIZATION_MODE_OFF;
                }
            });
    }

    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private void bind(PluginCall call, int mine) {
        boolean front = "user".equals(call.getString("facing")), video = Boolean.TRUE.equals(call.getBoolean("video", false));
        int w = call.getInt("width", 1920), h = call.getInt("height", 1440), fps = call.getInt("fps", 60);
        provider.unbindAll(); camera = null; stills = null; engine.show(null);
        CameraSelector selector = front ? CameraSelector.DEFAULT_FRONT_CAMERA : CameraSelector.DEFAULT_BACK_CAMERA;
        List<CameraInfo> infos = provider.getAvailableCameraInfos(), found = selector.filter(infos);
        if (found.isEmpty() && !infos.isEmpty()) { front = !front; selector = front ? CameraSelector.DEFAULT_FRONT_CAMERA : CameraSelector.DEFAULT_BACK_CAMERA; found = selector.filter(infos); }
        if (found.isEmpty()) { call.reject("No camera", "NotFoundError"); return; }
        final CameraInfo main = found.get(0);
        final Rear rear = front ? new Rear() : rear(infos);
        base = 1;
        if (rear.tele != null && Boolean.TRUE.equals(call.getBoolean("tele", false))) { base = rear.at; selector = rear.tele.getCameraSelector(); found = java.util.Collections.singletonList(rear.tele); }
        Range<Integer> range = pick(found.get(0).getSupportedFrameRateRanges(), fps), top = pick(found.get(0).getSupportedFrameRateRanges(), 60);
        int turn = turn();
        Preview.Builder b = new Preview.Builder().setResolutionSelector(size(w, h)).setTargetRotation(turn);
        if (range != null) b.setTargetFrameRate(range);
        ImageCapture.Builder stillBuilder = video ? null : new ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
            .setResolutionSelector(size(2560, 1920)).setTargetRotation(turn).setJpegQuality(97);
        steady = -1; eisOn = false; autoIso = 0;
        final int eis = videoSteadying(found.get(0));
        final boolean ois = hasSteadyLens(found.get(0));
        steady(b, stillBuilder, ois, !Boolean.FALSE.equals(call.getBoolean("ois", true)), video && Boolean.TRUE.equals(call.getBoolean("steady", false)) ? eis : 0, sensor(found.get(0)));
        engine.lensReset(base);
        Preview preview = b.build();
        engine.paceTo = fps < 30 && range != null && range.getUpper() > fps + 1 ? fps : 0;
        final boolean isFront = front, both = CameraSelector.DEFAULT_FRONT_CAMERA.filter(infos).size() > 0 && CameraSelector.DEFAULT_BACK_CAMERA.filter(infos).size() > 0;
        AtomicBoolean answered = new AtomicBoolean();
        preview.setSurfaceProvider(request -> {
            feed(request, turn, isFront);
            if (!answered.compareAndSet(false, true)) return;
            // answer once bindToLifecycle has returned and the camera's abilities are known
            ui.post(() -> {
                if (mine != session || camera == null) { call.reject("superseded", "Superseded"); return; }
                JSObject o = describe(request.getResolution(), isFront);
                // the zoom range is the whole phone's, whichever of its lenses is open
                ZoomState wide = main.getZoomState().getValue(), far = rear.tele == null ? null : rear.tele.getZoomState().getValue();
                if (wide != null) { o.put("zoomMin", wide.getMinZoomRatio()); o.put("zoomMax", Math.max(wide.getMaxZoomRatio(), far == null ? 0 : rear.at * far.getMaxZoomRatio())); }
                if (rear.tele != null) o.put("teleAt", rear.at);
                JSArray lenses = new JSArray(); for (float r : rear.all) lenses.put(String.valueOf(r)); o.put("lenses", lenses);
                o.put("fps", range == null ? 30 : Math.min(fps, range.getUpper())); o.put("maxFps", top == null ? 30 : top.getUpper()); o.put("cameras", both ? 2 : 1); o.put("eis", eis > 0); o.put("ois", ois);
                // the settings are for the whole phone, so they need to know about the camera that isn't open too
                List<CameraInfo> fronts = CameraSelector.DEFAULT_FRONT_CAMERA.filter(infos), rears = CameraSelector.DEFAULT_BACK_CAMERA.filter(infos);
                o.put("oisFront", !fronts.isEmpty() && hasSteadyLens(fronts.get(0))); o.put("oisRear", !rears.isEmpty() && hasSteadyLens(rears.get(0)));
                o.put("eisFront", !fronts.isEmpty() && videoSteadying(fronts.get(0)) > 0); o.put("eisRear", !rears.isEmpty() && videoSteadying(rears.get(0)) > 0);
                Log.i(TAG, "OPEN " + o);
                call.resolve(o);
            });
        });
        ImageCapture photo = stillBuilder == null ? null : stillBuilder.build();
        try {
            if (photo == null) camera = provider.bindToLifecycle(getActivity(), selector, preview);
            else {
                try { camera = provider.bindToLifecycle(getActivity(), selector, preview, photo); stills = photo; }
                catch (IllegalArgumentException e) { Log.w(TAG, "no separate stills on this camera", e); provider.unbindAll(); camera = provider.bindToLifecycle(getActivity(), selector, preview); }
            }
            // manual ISO, shutter and focus belong to the camera, not to this opening of it, so they could outlive the mode that set them
            Camera2CameraControl.from(camera.getCameraControl()).setCaptureRequestOptions(new CaptureRequestOptions.Builder().build());
        } catch (Exception e) { if (answered.compareAndSet(false, true)) fail(call, e); }
    }

    private int turn() { return getActivity().getWindowManager().getDefaultDisplay().getRotation(); }

    private void feed(SurfaceRequest request, int turn, boolean front) {
        Size s = request.getResolution();
        view.queueEvent(() -> {
            SurfaceTexture[] st = new SurfaceTexture[1]; int[] id = new int[1];
            engine.orient(turn, front);
            Surface surface = engine.openSurface(s.getWidth(), s.getHeight(), st, id);
            request.provideSurface(surface, ContextCompat.getMainExecutor(getContext()), r -> view.queueEvent(() -> engine.closeSurface(st[0], surface, id)));
        });
    }

    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private JSObject describe(Size size, boolean front) {
        JSObject o = new JSObject();
        boolean tall = turn() % 2 == 0;
        int a = Math.max(size.getWidth(), size.getHeight()), b = Math.min(size.getWidth(), size.getHeight());
        o.put("width", tall ? b : a); o.put("height", tall ? a : b); o.put("front", front); o.put("stills", stills != null);
        CameraInfo info = camera.getCameraInfo();
        o.put("torch", info.hasFlashUnit());
        ZoomState z = info.getZoomState().getValue();
        if (z != null) { o.put("zoomMin", z.getMinZoomRatio()); o.put("zoomMax", z.getMaxZoomRatio()); }
        ExposureState e = info.getExposureState();
        if (e.isExposureCompensationSupported()) {
            float step = e.getExposureCompensationStep().floatValue();
            o.put("evMin", e.getExposureCompensationRange().getLower() * step); o.put("evMax", e.getExposureCompensationRange().getUpper() * step); o.put("evStep", step);
        }
        try {
            Camera2CameraInfo c = Camera2CameraInfo.from(info);
            int[] caps = c.getCameraCharacteristic(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES);
            boolean manual = false; if (caps != null) for (int k : caps) manual |= k == CameraMetadata.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR;
            Range<Integer> iso = c.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE);
            Range<Long> time = c.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE);
            if (manual && iso != null && time != null) {
                o.put("isoMin", iso.getLower()); o.put("isoMax", iso.getUpper());
                // the web counts shutter time in 100 microsecond steps; stop at a tenth of a second so the preview keeps moving
                o.put("timeMin", Math.max(1, time.getLower() / 100000.0)); o.put("timeMax", Math.min(1000, time.getUpper() / 100000.0));
                o.put("timeTop", Math.min(300000, time.getUpper() / 100000.0)); // Astro mode waits for the whole exposure
            }
            Float near = c.getCameraCharacteristic(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE);
            if (manual && near != null && near > 0) o.put("nearest", 1 / near);
        } catch (Exception ex) { Log.w(TAG, "characteristics", ex); }
        return o;
    }

    @PluginMethod
    public void stop(PluginCall call) {
        ui.post(() -> {
            session++; whenReady = null; camera = null; stills = null;
            if (engine != null) engine.show(null);
            if (provider != null) provider.unbindAll();
            call.resolve();
        });
    }

    /* ---------- zoom, torch, focus, exposure ---------- */
    @PluginMethod
    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    public void control(PluginCall call) {
        ui.post(() -> {
            Camera c = camera;
            if (c == null) { call.reject("camera closed"); return; }
            JSObject d = call.getData();
            try {
                if (d.has("torch")) c.getCameraControl().enableTorch(d.getBoolean("torch"));
                if (d.has("ev")) {
                    ExposureState e = c.getCameraInfo().getExposureState();
                    if (e.isExposureCompensationSupported()) c.getCameraControl().setExposureCompensationIndex(e.getExposureCompensationRange().clamp((int) Math.round(d.getDouble("ev") / e.getExposureCompensationStep().doubleValue())));
                }
                if (d.has("manual")) manual(c, d.getJSONObject("manual"));
                if (d.has("focus")) {
                    JSONObject p = d.optJSONObject("focus");
                    if (p == null) c.getCameraControl().cancelFocusAndMetering();
                    else {
                        // the page's point is on the upright picture; the camera wants it on its own sideways one
                        float x = (float) p.getDouble("x"), y = (float) p.getDouble("y"), bx, by;
                        switch (c.getCameraInfo().getSensorRotationDegrees(turn())) {
                            case 90: bx = y; by = 1 - x; break;
                            case 180: bx = 1 - x; by = 1 - y; break;
                            case 270: bx = 1 - y; by = x; break;
                            default: bx = x; by = y;
                        }
                        MeteringPoint point = new SurfaceOrientedMeteringPointFactory(1, 1).createPoint(bx, by, .15f);
                        c.getCameraControl().startFocusAndMetering(new FocusMeteringAction.Builder(point).setAutoCancelDuration(6, TimeUnit.SECONDS).build());
                    }
                }
                Runnable done = () -> {
                    ZoomState z = c.getCameraInfo().getZoomState().getValue();
                    JSObject o = new JSObject(); if (z != null) o.put("zoom", z.getZoomRatio() * base); call.resolve(o);
                };
                if (d.has("zoom")) {
                    ZoomState z = c.getCameraInfo().getZoomState().getValue(); float v = (float) d.getDouble("zoom") / base;
                    c.getCameraControl().setZoomRatio(z == null ? v : Math.max(z.getMinZoomRatio(), Math.min(z.getMaxZoomRatio(), v)));
                }
                done.run(); // the engine sees for itself when the lens gets there, so the next step needn't wait
            } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private void manual(Camera c, JSONObject m) throws JSONException {
        CaptureRequestOptions.Builder b = new CaptureRequestOptions.Builder();
        if (m.has("iso") && m.has("time")) {
            b.setCaptureRequestOption(CaptureRequest.CONTROL_AE_MODE, CameraMetadata.CONTROL_AE_MODE_OFF);
            b.setCaptureRequestOption(CaptureRequest.SENSOR_SENSITIVITY, m.getInt("iso"));
            b.setCaptureRequestOption(CaptureRequest.SENSOR_EXPOSURE_TIME, (long) (m.getDouble("time") * 100000));
        }
        if (m.has("distance")) {
            b.setCaptureRequestOption(CaptureRequest.CONTROL_AF_MODE, CameraMetadata.CONTROL_AF_MODE_OFF);
            b.setCaptureRequestOption(CaptureRequest.LENS_FOCUS_DISTANCE, m.getDouble("distance") >= 100 ? 0f : (float) (1 / Math.max(.01, m.getDouble("distance"))));
        }
        if (m.optBoolean("still") && hasSteadyLens(c.getCameraInfo())) b.setCaptureRequestOption(CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE, CameraMetadata.LENS_OPTICAL_STABILIZATION_MODE_OFF);
        // the phone's own noise cleaning wipes out faint stars; adding up frames does that job instead
        if (m.optBoolean("night")) {
            int[] modes = Camera2CameraInfo.from(c.getCameraInfo()).getCameraCharacteristic(CameraCharacteristics.NOISE_REDUCTION_AVAILABLE_NOISE_REDUCTION_MODES);
            if (modes != null) for (int k : modes) if (k == CameraMetadata.NOISE_REDUCTION_MODE_OFF) b.setCaptureRequestOption(CaptureRequest.NOISE_REDUCTION_MODE, k);
        }
        Camera2CameraControl.from(c.getCameraControl()).setCaptureRequestOptions(b.build());
    }

    /* ---------- drawing ---------- */
    @PluginMethod
    public void program(PluginCall call) {
        String id = call.getString("id"), source = call.getString("source");
        if (view == null) { call.reject("not open"); return; }
        view.queueEvent(() -> engine.program(id, source)); call.resolve();
    }

    @PluginMethod
    public void texture(PluginCall call) {
        if (view == null) { call.reject("not open"); return; }
        byte[] data = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
        String name = call.getString("name", ""), kind = call.getString("kind", "2d");
        int w = call.getInt("w", 1), h = call.getInt("h", 1), d = call.getInt("d", 1); boolean rgba = Boolean.TRUE.equals(call.getBoolean("rgba", false));
        if ((long) w * h * d * (rgba ? 4 : 1) != data.length) { call.reject("bad texture size"); return; }
        view.queueEvent(() -> {
            try { engine.texture(name, kind.equals("array"), kind.equals("3d"), w, h, d, rgba, data); } catch (RuntimeException e) { onError("texture " + name + ": " + e.getMessage()); }
        });
        call.resolve();
    }

    private NativeEngine.Spec spec(JSONObject o) throws JSONException {
        NativeEngine.Spec s = new NativeEngine.Spec();
        s.w = o.getInt("W"); s.h = o.getInt("H"); s.c = (float) o.getDouble("c"); s.ch = (float) o.getDouble("ch"); s.mix = (float) o.getDouble("mix");
        s.zoom = (float) o.optDouble("zoom", 1); s.crop = floats(o, "crop"); s.lev = floats(o, "lev"); s.adj = floats(o, "adj"); s.a2 = floats(o, "a2"); s.a3 = floats(o, "a3");
        s.p = floats(o, "p"); s.lookP = floats(o, "lookP"); s.rect = floats(o, "rect"); s.stamp = floats(o, "stamp"); s.paper = floats(o, "paper");
        s.fx = o.isNull("fx") ? null : o.getString("fx"); s.look = o.isNull("look") ? null : o.getString("look"); s.chars = o.isNull("chars") ? null : o.getString("chars");
        JSONArray glow = o.optJSONArray("glow"), size = o.optJSONArray("glowSize");
        if (glow != null && size != null) { s.glow = new String[glow.length()]; for (int i = 0; i < s.glow.length; i++) s.glow[i] = glow.getString(i); s.glowW = size.getInt(0); s.glowH = size.getInt(1); }
        s.tiles = o.optBoolean("tiles"); s.flare = (float) o.optDouble("flare", 0);
        return s;
    }

    private static float[] floats(JSONObject o, String k) throws JSONException {
        JSONArray a = o.optJSONArray(k); if (a == null) return null;
        float[] f = new float[a.length()]; for (int i = 0; i < f.length; i++) f[i] = (float) a.getDouble(i); return f;
    }

    @PluginMethod
    public void render(PluginCall call) {
        try {
            if (view == null) { call.reject("not open"); return; }
            NativeEngine.Spec s = spec(call.getObject("spec"));
            // the web page may sit inside the system bars while the camera view fills the window
            s.rect[0] += bridge.getWebView().getLeft(); s.rect[1] += bridge.getWebView().getTop();
            // through the GL queue, so it can't overtake the programs and textures it needs
            view.queueEvent(() -> engine.show(s));
            call.resolve();
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    @PluginMethod
    public void trails(PluginCall call) {
        int mode = call.getInt("mode", 0), batch = call.getInt("batch", 1);
        if (view == null) { if (mode > 0) call.reject("not open"); else call.resolve(); return; }
        boolean follow = Boolean.TRUE.equals(call.getBoolean("follow", false));
        ui.post(() -> {
            float focal = follow && camera != null ? focal(camera.getCameraInfo()) : 0;
            view.queueEvent(() -> { try { engine.trails(mode, batch, focal); call.resolve(); } catch (RuntimeException e) { call.reject(e.getMessage()); } });
        });
    }

    /** The open lens' focal length as a part of the picture's long side: about .75 for an ordinary phone camera. */
    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private static float focal(CameraInfo i) {
        Camera2CameraInfo c = Camera2CameraInfo.from(i); ZoomState z = i.getZoomState().getValue();
        float[] f = c.getCameraCharacteristic(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS); SizeF s = c.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE);
        float k = f == null || f.length == 0 || s == null ? 0 : f[0] / Math.max(s.getWidth(), s.getHeight());
        return (k > .2f && k < 20 ? k : .75f) * (z == null ? 1 : z.getZoomRatio());
    }

    /* ---------- photos ---------- */
    @PluginMethod
    public void photo(PluginCall call) {
        final NativeEngine.Spec s;
        try { s = spec(call.getObject("spec")); } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); return; }
        ui.post(() -> {
            if (camera == null) { call.reject("camera closed"); return; }
            if (stills == null || Boolean.TRUE.equals(call.getBoolean("live", false))) { finish(call, s, null); return; }
            stills.setTargetRotation(turn());
            ZoomState z = camera.getCameraInfo().getZoomState().getValue(); if (z != null) s.lens = z.getZoomRatio() * base;
            AtomicBoolean once = new AtomicBoolean();
            // never leave the shutter hanging: use the live frame if the still doesn't come
            ui.postDelayed(() -> { if (once.compareAndSet(false, true)) { Log.w(TAG, "still timed out"); finish(call, s, null); } }, 4000);
            stills.takePicture(worker, new ImageCapture.OnImageCapturedCallback() {
                @Override public void onCaptureSuccess(@NonNull ImageProxy image) {
                    notifyListeners("taken", new JSObject());
                    Bitmap bmp = null;
                    try (ImageProxy i = image) {
                        ByteBuffer b = i.getPlanes()[0].getBuffer(); byte[] jpeg = new byte[b.remaining()]; b.get(jpeg);
                        bmp = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length);
                        int deg = i.getImageInfo().getRotationDegrees();
                        if (bmp != null && deg != 0) { Matrix m = new Matrix(); m.postRotate(deg); bmp = Bitmap.createBitmap(bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), m, true); }
                    } catch (Exception | OutOfMemoryError e) { Log.w(TAG, "still", e); bmp = null; }
                    if (once.compareAndSet(false, true)) finish(call, s, bmp);
                }
                @Override public void onError(@NonNull ImageCaptureException e) { Log.w(TAG, "still", e); if (once.compareAndSet(false, true)) finish(call, s, null); }
            });
        });
    }

    private void finish(PluginCall call, NativeEngine.Spec s, Bitmap still) {
        view.queueEvent(() -> {
            try {
                if (still == null) s.lens = 0;
                Bitmap done = engine.picture(s, still); float lined = engine.lined();
                worker.execute(() -> {
                    ByteArrayOutputStream out = new ByteArrayOutputStream(); done.compress(Bitmap.CompressFormat.JPEG, call.getInt("quality", 97), out); done.recycle();
                    JSObject o = new JSObject(); o.put("jpeg", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
                    o.put("from", still == null ? "live" : still.getWidth() + "x" + still.getHeight()); if (lined >= 0) o.put("lined", lined); call.resolve(o);
                });
            } catch (RuntimeException | OutOfMemoryError e) { Log.e(TAG, "ERROR photo", e); call.reject("photo: " + e.getMessage()); }
        });
    }

    /* ---------- video ---------- */
    @PluginMethod
    public void mic(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) requestPermissionForAlias("mic", call, "micAnswered"); else micAnswered(call);
    }

    @PermissionCallback
    private void micAnswered(PluginCall call) { JSObject o = new JSObject(); o.put("granted", getPermissionState("mic") == PermissionState.GRANTED); call.resolve(o); }

    /** Recordings from the last time the app ran are already in the gallery, or were never kept. */
    @Override
    public void load() { worker.execute(() -> { File[] old = recordings(getContext()).listFiles(); if (old != null) for (File f : old) f.delete(); new File(getContext().getCacheDir(), "pixelr-recording.mp4").delete(); }); }

    static File recordings(android.content.Context c) { File d = new File(c.getCacheDir(), "recordings"); d.mkdirs(); return d; }

    @SuppressWarnings("deprecation")
    private MediaRecorder newRecorder() { return Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(getContext()) : new MediaRecorder(); }

    @PluginMethod
    public void startRecord(PluginCall call) {
        int w = call.getInt("width", 0), h = call.getInt("height", 0), fps = call.getInt("fps", 30), bits = call.getInt("bitrate", 8_000_000);
        boolean sound = Boolean.TRUE.equals(call.getBoolean("audio", false)) && getPermissionState("mic") == PermissionState.GRANTED;
        worker.execute(() -> {
            MediaRecorder r = null;
            try {
                if (view == null || recorder != null) throw new IllegalStateException("not ready");
                File dir = recordings(getContext()); File[] old = dir.listFiles();
                // the last ones stay a while, so saving or sharing them doesn't have to send the whole video through the page
                if (old != null) { java.util.Arrays.sort(old, (a, b) -> Long.compare(b.lastModified(), a.lastModified())); for (int i = 2; i < old.length; i++) old[i].delete(); }
                recording = new File(dir, "rec-" + System.currentTimeMillis() + ".mp4");
                r = newRecorder();
                if (sound) r.setAudioSource(MediaRecorder.AudioSource.CAMCORDER);
                r.setVideoSource(MediaRecorder.VideoSource.SURFACE);
                r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
                r.setOutputFile(recording.getAbsolutePath());
                r.setVideoEncoder(MediaRecorder.VideoEncoder.H264); r.setVideoSize(w, h); r.setVideoFrameRate(fps); r.setVideoEncodingBitRate(bits);
                if (sound) { r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC); r.setAudioSamplingRate(48000); r.setAudioChannels(1); r.setAudioEncodingBitRate(128000); }
                r.setOnErrorListener((m, what, extra) -> notifyListeners("recordError", new JSObject()));
                r.prepare();
                Surface s = r.getSurface();
                onGl(() -> engine.startEncoder(s, w, h));
                r.start(); recorder = r; recorderSurface = s;
                call.resolve();
            } catch (Exception e) {
                Log.e(TAG, "ERROR record", e);
                try { onGl(() -> engine.stopEncoder()); } catch (Exception ignored) { }
                if (r != null) r.release();
                call.reject("Recording couldn't start: " + e.getMessage());
            }
        });
    }

    /** Runs on the GL thread and waits, passing on any failure. */
    private void onGl(Runnable job) throws Exception {
        CountDownLatch done = new CountDownLatch(1); RuntimeException[] error = new RuntimeException[1];
        view.queueEvent(() -> { try { job.run(); } catch (RuntimeException e) { error[0] = e; } finally { done.countDown(); } });
        if (!done.await(1500, TimeUnit.MILLISECONDS)) throw new IllegalStateException("graphics busy");
        if (error[0] != null) throw error[0];
    }

    @SuppressLint("NewApi") // pausing arrived in Android 7; native.js hides the button before that
    @PluginMethod
    public void pauseRecord(PluginCall call) {
        boolean pause = Boolean.TRUE.equals(call.getBoolean("pause", true));
        worker.execute(() -> { try { if (recorder != null) { if (pause) recorder.pause(); else recorder.resume(); } call.resolve(); } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); } });
    }

    @PluginMethod
    public void stopRecord(PluginCall call) {
        worker.execute(() -> {
            MediaRecorder r = recorder; recorder = null;
            if (r == null) { call.reject("not recording"); return; }
            Exception problem = null;
            try { onGl(() -> engine.stopEncoder()); } catch (Exception e) { Log.w(TAG, "encoder", e); }
            try { r.stop(); } catch (RuntimeException e) { problem = e; }
            r.release(); if (recorderSurface != null) { recorderSurface.release(); recorderSurface = null; }
            if (problem != null) { recording.delete(); call.reject("Nothing was recorded"); return; }
            JSObject o = new JSObject(); o.put("path", "file://" + recording.getAbsolutePath()); o.put("name", recording.getName()); o.put("size", recording.length()); call.resolve(o);
        });
    }

    @PluginMethod
    public void dropRecord(PluginCall call) { 
        String name = call.getString("name");
        worker.execute(() -> { if (name != null) new File(recordings(getContext()), new File(name).getName()).delete(); call.resolve(); });
    }

    /* ---------- news for the page ---------- */
    @Override
    public void onContext() {
        ui.post(() -> {
            boolean again = contextReady; contextReady = true;
            if (whenReady != null) { Runnable r = whenReady; whenReady = null; r.run(); }
            else if (again) notifyListeners("reset", new JSObject());
        });
    }

    @Override
    public void onProxy(Bitmap small) {
        worker.execute(() -> {
            ByteArrayOutputStream out = new ByteArrayOutputStream(); small.compress(Bitmap.CompressFormat.JPEG, 85, out); small.recycle();
            JSObject o = new JSObject(); o.put("jpeg", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            if (autoIso > 0) { o.put("iso", autoIso); o.put("time", autoTime); }
            long now = System.nanoTime();
            if (now - rateAt > 1_000_000_000L) {
                double s = (now - rateAt) / 1e9; rateAt = now;
                int cam = (int) Math.round(engine.cameraFrames.getAndSet(0) / s), drawn = (int) Math.round(engine.drawnFrames.getAndSet(0) / s);
                o.put("camera", cam); o.put("drawn", drawn); o.put("steady", steady); o.put("eis", eisOn); Log.i(TAG, "CAMERA " + cam + " DRAWN " + drawn + " OIS " + steady + " EIS " + eisOn);
            }
            notifyListeners("proxy", o);
        });
    }

    @Override
    public void onError(String message) { Log.e(TAG, "ERROR " + message); JSObject o = new JSObject(); o.put("message", message); notifyListeners("failure", o); }

    @Override protected void handleOnPause() { if (view != null) view.onPause(); }
    @Override protected void handleOnResume() { if (view != null) view.onResume(); }
    @Override protected void handleOnDestroy() {
        session++; if (provider != null) provider.unbindAll();
        if (frameThread != null) frameThread.quitSafely(); worker.shutdown();
    }
}

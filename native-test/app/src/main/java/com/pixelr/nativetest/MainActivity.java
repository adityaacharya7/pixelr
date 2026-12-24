package com.pixelr.nativetest;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.SurfaceTexture;
import android.graphics.Typeface;
import android.opengl.GLSurfaceView;
import android.hardware.camera2.CaptureRequest;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.util.Range;
import android.util.Size;
import android.view.Gravity;
import android.view.Surface;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.activity.ComponentActivity;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.OptIn;
import androidx.camera.camera2.interop.Camera2Interop;
import androidx.camera.camera2.interop.ExperimentalCamera2Interop;
import androidx.camera.core.CameraInfo;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.Preview;
import androidx.camera.core.SurfaceRequest;
import androidx.camera.core.resolutionselector.AspectRatioStrategy;
import androidx.camera.core.resolutionselector.ResolutionSelector;
import androidx.camera.core.resolutionselector.ResolutionStrategy;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.core.content.ContextCompat;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Stage 1 of the native camera: is the feed smooth without WebView? Shows what the camera delivers and what is drawn. */
public class MainActivity extends ComponentActivity implements FeedRenderer.Events {
    private static final String TAG = "PixelrTest";
    private final Handler ui = new Handler(Looper.getMainLooper());
    private HandlerThread frameThread;
    private GLSurfaceView view;
    private FeedRenderer renderer;
    private TextView stats;
    private Button fpsButton, filterButton, sizeButton;
    private ProcessCameraProvider provider;
    private boolean contextReady, front;
    private static final String[] MODES = {"NORMAL", "FORCE 60", "MANUAL 60", "SLOW-MO"};
    private int mode;
    private boolean info;
    private String report = "";
    private HighSpeed highSpeed;
    private final Runnable openHighSpeed = this::bindHighSpeed;
    private String camera = "", offered = "", error = "";
    private long lastStats;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        front = getIntent().getBooleanExtra("front", false);
        mode = getIntent().getIntExtra("mode", 0);
        highSpeed = new HighSpeed(this, ui, this::onError);
        frameThread = new HandlerThread("frames"); frameThread.start();

        view = new GLSurfaceView(this);
        view.setEGLContextClientVersion(3);
        view.setPreserveEGLContextOnPause(true);
        renderer = new FeedRenderer(view, getAssets(), new Handler(frameThread.getLooper()), this);
        renderer.filter = getIntent().getBooleanExtra("filter", true);
        view.setRenderer(renderer);
        view.setRenderMode(GLSurfaceView.RENDERMODE_WHEN_DIRTY);

        FrameLayout root = new FrameLayout(this);
        root.addView(view);
        stats = new TextView(this);
        stats.setTextColor(Color.WHITE); stats.setBackgroundColor(0xB0000000); stats.setTypeface(Typeface.MONOSPACE); stats.setTextSize(12);
        stats.setPadding(24, 16, 24, 16);
        FrameLayout.LayoutParams top = new FrameLayout.LayoutParams(-1, -2, Gravity.TOP);
        root.addView(stats, top);
        LinearLayout row = new LinearLayout(this);
        filterButton = button(row, () -> { renderer.filter = !renderer.filter; labels(); });
        fpsButton = button(row, () -> { mode = (mode + 1) % MODES.length; labels(); bind(); });
        sizeButton = button(row, () -> { renderer.longSide = renderer.longSide == 1080 ? 1920 : 1080; labels(); });
        button(row, () -> { front = !front; bind(); }).setText("FLIP");
        button(row, () -> { info = !info; showStats(); }).setText("INFO");
        FrameLayout.LayoutParams bottom = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM); bottom.bottomMargin = 48;
        root.addView(row, bottom);
        setContentView(root);
        labels();

        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) openProvider();
        else registerForActivityResult(new ActivityResultContracts.RequestPermission(), yes -> {
            if (yes) openProvider(); else onError("Camera permission is needed. Allow it in the phone's app settings.");
        }).launch(Manifest.permission.CAMERA);
    }

    private Button button(LinearLayout row, Runnable action) {
        Button b = new Button(this); b.setTextSize(12); b.setOnClickListener(v -> action.run());
        row.addView(b, new LinearLayout.LayoutParams(0, -2, 1)); return b;
    }

    private void labels() {
        filterButton.setText(renderer.filter ? "Y2K" : "ORIGINAL");
        fpsButton.setText(MODES[mode]);
        sizeButton.setText("DRAW " + renderer.longSide);
    }

    private void openProvider() {
        var future = ProcessCameraProvider.getInstance(this);
        future.addListener(() -> {
            try { provider = future.get(); report = highSpeed.report(); Log.i(TAG, "REPORT" + report.replace('\n', '|')); bind(); } catch (Exception e) { onError("camera: " + e); }
        }, ContextCompat.getMainExecutor(this));
    }

    /** GL thread. */
    @Override
    public void onContextReady() { ui.post(() -> { contextReady = true; bind(); }); }

    @Override
    public void onError(String message) { Log.e(TAG, "ERROR " + message); ui.post(() -> { error = message; showStats(); }); }

    /** The steadiest range that reaches the wanted rate: [60,60] before [30,60], so the camera can't slow itself down. */
    private static Range<Integer> pick(Iterable<Range<Integer>> ranges, int want) {
        Range<Integer> best = null;
        for (Range<Integer> r : ranges) {
            if (best == null) { best = r; continue; }
            int off = Math.abs(r.getUpper() - want), bestOff = Math.abs(best.getUpper() - want);
            if (off < bestOff || (off == bestOff && r.getLower() > best.getLower())) best = r;
        }
        return best;
    }

    private void bind() {
        if (provider == null || !contextReady || isDestroyed()) return;
        error = "";
        ui.removeCallbacks(openHighSpeed); highSpeed.close();
        try {
            provider.unbindAll();
            // CameraX lets go of the camera a moment later
            if (mode == 3) { camera = "opening high speed"; ui.postDelayed(openHighSpeed, 700); return; }
            CameraSelector selector = front ? CameraSelector.DEFAULT_FRONT_CAMERA : CameraSelector.DEFAULT_BACK_CAMERA;
            List<CameraInfo> found = selector.filter(provider.getAvailableCameraInfos());
            if (found.isEmpty()) { onError("No " + (front ? "front" : "rear") + " camera"); return; }
            List<Range<Integer>> ranges = new ArrayList<>(found.get(0).getSupportedFrameRateRanges());
            ranges.sort((a, b) -> a.getUpper().equals(b.getUpper()) ? a.getLower() - b.getLower() : a.getUpper() - b.getUpper());
            StringBuilder all = new StringBuilder();
            for (Range<Integer> r : ranges) all.append(r.getLower()).append('-').append(r.getUpper()).append(' ');
            offered = all.toString().trim();
            Range<Integer> range = pick(ranges, 60);
            Preview.Builder b = new Preview.Builder().setResolutionSelector(new ResolutionSelector.Builder()
                .setAspectRatioStrategy(AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY)
                .setResolutionStrategy(new ResolutionStrategy(new Size(1920, 1080), ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER)).build());
            if (mode == 0 && range != null) b.setTargetFrameRate(range);
            if (mode > 0) unlisted(b);
            Preview preview = b.build();
            String asked = (front ? "FRONT" : "REAR") + " asked " + (mode > 0 ? MODES[mode] : range == null ? "auto" : range.getLower() + "-" + range.getUpper() + " fps");
            preview.setSurfaceProvider(request -> feed(request, asked));
            provider.bindToLifecycle(this, selector, preview);
        } catch (Exception e) { onError("bind: " + e); }
    }

    /** Asks for 60 although the phone doesn't list it: as an automatic range, or by timing every frame ourselves. */
    @OptIn(markerClass = ExperimentalCamera2Interop.class)
    private void unlisted(Preview.Builder b) {
        Camera2Interop.Extender<Preview> x = new Camera2Interop.Extender<>(b);
        if (mode == 1) { x.setCaptureRequestOption(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, new Range<>(60, 60)); return; }
        x.setCaptureRequestOption(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_OFF);
        x.setCaptureRequestOption(CaptureRequest.SENSOR_FRAME_DURATION, 16_666_666L);
        x.setCaptureRequestOption(CaptureRequest.SENSOR_EXPOSURE_TIME, 10_000_000L);
        x.setCaptureRequestOption(CaptureRequest.SENSOR_SENSITIVITY, 800);
    }

    private void bindHighSpeed() {
        if (mode != 3 || isDestroyed()) return;
        try {
            String opened = highSpeed.open(front, (size, ready) -> view.queueEvent(() -> {
                SurfaceTexture[] st = new SurfaceTexture[1]; int[] id = new int[1];
                Surface surface = renderer.openSurface(size.getWidth(), size.getHeight(), st, id);
                ui.post(() -> { highSpeed.onRelease(() -> view.queueEvent(() -> renderer.closeSurface(st[0], surface, id))); ready.accept(surface); });
            }));
            if (opened == null) onError("this camera has no fixed high speed mode"); else camera = (front ? "FRONT " : "REAR ") + opened;
        } catch (Exception e) { onError("high speed: " + e); }
    }

    private void feed(SurfaceRequest request, String asked) {
        Size s = request.getResolution();
        camera = asked + ", " + s.getWidth() + "x" + s.getHeight();
        view.queueEvent(() -> {
            SurfaceTexture[] st = new SurfaceTexture[1]; int[] id = new int[1];
            Surface surface = renderer.openSurface(s.getWidth(), s.getHeight(), st, id);
            request.provideSurface(surface, ContextCompat.getMainExecutor(this), r -> view.queueEvent(() -> renderer.closeSurface(st[0], surface, id)));
        });
    }

    private final Runnable everySecond = new Runnable() {
        @Override public void run() { showStats(); ui.postDelayed(this, 1000); }
    };

    private void showStats() {
        long now = SystemClock.elapsedRealtime(); float s = Math.max(1, now - lastStats) / 1000f;
        if (s < .5f && error.isEmpty()) return;
        lastStats = now;
        float cam = renderer.cameraFrames.getAndSet(0) / s, drawn = renderer.drawnFrames.getAndSet(0) / s;
        int gap = renderer.longestGapMs.getAndSet(0);
        String text = String.format(Locale.US, "CAMERA %.0f fps   DRAWN %.0f fps   worst gap %d ms\n%s, %s\noffers: %s\n%s %s, Android %s, screen %.0f Hz%s",
            cam, drawn, gap, camera, renderer.size, offered, Build.MANUFACTURER, Build.MODEL, Build.VERSION.RELEASE,
            getWindowManager().getDefaultDisplay().getRefreshRate(), error.isEmpty() ? "" : "\nERROR " + error);
        stats.setText(info ? text + "\n" + report : text);
        Log.i(TAG, text.replace('\n', '|'));
    }

    @Override protected void onResume() { super.onResume(); view.onResume(); lastStats = SystemClock.elapsedRealtime(); ui.postDelayed(everySecond, 1000); if (mode == 3) bind(); }
    @Override protected void onPause() { ui.removeCallbacks(everySecond); ui.removeCallbacks(openHighSpeed); highSpeed.close(); view.onPause(); super.onPause(); }
    @Override protected void onDestroy() { super.onDestroy(); frameThread.quitSafely(); }
}

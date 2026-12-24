package com.pixelr.nativetest;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.SurfaceTexture;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraConstrainedHighSpeedCaptureSession;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.os.Handler;
import android.util.Range;
import android.util.Size;
import android.view.Surface;

import java.util.Arrays;
import java.util.Collections;
import java.util.function.Consumer;

/** Android's slow-motion camera path, plus a report of what every camera on the phone claims to support. Main thread only. */
final class HighSpeed {
    interface SurfaceMaker { void make(Size size, Consumer<Surface> ready); }

    private final CameraManager manager;
    private final Handler ui;
    private final Consumer<String> error;
    private CameraDevice device;
    private Runnable releaseSurface;
    private int run;

    HighSpeed(Context c, Handler ui, Consumer<String> error) { manager = c.getSystemService(CameraManager.class); this.ui = ui; this.error = error; }

    /** Returns a description of what was opened, or null when this camera has no such mode. */
    @SuppressLint("MissingPermission")
    String open(boolean front, SurfaceMaker maker) throws CameraAccessException {
        final int mine = ++run;
        for (String id : manager.getCameraIdList()) {
            CameraCharacteristics c = manager.getCameraCharacteristics(id);
            Integer facing = c.get(CameraCharacteristics.LENS_FACING);
            if (facing == null || facing != (front ? CameraCharacteristics.LENS_FACING_FRONT : CameraCharacteristics.LENS_FACING_BACK)) continue;
            StreamConfigurationMap map = c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            Size size = null; Range<Integer> range = null;
            if (map != null) for (Size s : map.getHighSpeedVideoSizes()) {
                if (s.getHeight() > 1080) continue;
                for (Range<Integer> r : map.getHighSpeedVideoFpsRangesFor(s)) {
                    // a fixed range: variable ones only promise 30 to the screen
                    if (!r.getLower().equals(r.getUpper()) || r.getUpper() < 60) continue;
                    if (range == null || r.getUpper() < range.getUpper() || (r.equals(range) && s.getWidth() > size.getWidth())) { size = s; range = r; }
                }
            }
            if (range == null) continue;
            final Size sz = size; final Range<Integer> fps = range;
            manager.openCamera(id, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice d) {
                    if (mine != run) { d.close(); return; }
                    device = d;
                    maker.make(sz, surface -> { if (mine == run) start(d, surface, fps, mine); });
                }
                @Override public void onDisconnected(CameraDevice d) { d.close(); }
                @Override public void onError(CameraDevice d, int code) { d.close(); if (mine == run) error.accept("high speed camera error " + code); }
            }, ui);
            return "high speed " + fps.getLower() + "-" + fps.getUpper() + " id " + id + ", " + sz;
        }
        return null;
    }

    private void start(CameraDevice d, Surface surface, Range<Integer> fps, int mine) {
        try {
            CaptureRequest.Builder b = d.createCaptureRequest(CameraDevice.TEMPLATE_RECORD);
            b.addTarget(surface); b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, fps);
            d.createConstrainedHighSpeedCaptureSession(Collections.singletonList(surface), new CameraCaptureSession.StateCallback() {
                @Override public void onConfigured(CameraCaptureSession s) {
                    if (mine != run) return;
                    try { s.setRepeatingBurst(((CameraConstrainedHighSpeedCaptureSession) s).createHighSpeedRequestList(b.build()), null, ui); }
                    catch (Exception e) { error.accept("high speed start: " + e); }
                }
                @Override public void onConfigureFailed(CameraCaptureSession s) { error.accept("the phone refused high speed mode"); }
            }, ui);
        } catch (Exception e) { error.accept("high speed: " + e); }
    }

    void onRelease(Runnable r) { releaseSurface = r; }

    void close() {
        run++;
        if (device != null) { device.close(); device = null; }
        if (releaseSurface != null) { releaseSurface.run(); releaseSurface = null; }
    }

    String report() {
        StringBuilder o = new StringBuilder();
        try {
            for (String id : manager.getCameraIdList()) {
                CameraCharacteristics c = manager.getCameraCharacteristics(id);
                Integer f = c.get(CameraCharacteristics.LENS_FACING);
                int[] caps = c.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES);
                boolean manual = caps != null && Arrays.stream(caps).anyMatch(k -> k == CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR);
                float[] mm = c.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS);
                Range<Integer>[] ranges = c.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
                int top = 0; if (ranges != null) for (Range<Integer> r : ranges) top = Math.max(top, r.getUpper());
                o.append("\n#").append(id).append(f != null && f == CameraCharacteristics.LENS_FACING_FRONT ? " front " : " rear ")
                    .append(mm == null ? "" : mm[0] + "mm ").append("auto max ").append(top).append(", manual ").append(manual ? "yes" : "no");
                StreamConfigurationMap m = c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
                if (m == null) continue;
                for (Size s : new Size[]{new Size(1920, 1080), new Size(1280, 720)}) {
                    if (!Arrays.asList(m.getOutputSizes(SurfaceTexture.class)).contains(s)) continue;
                    long ns = m.getOutputMinFrameDuration(SurfaceTexture.class, s);
                    o.append(", ").append(s.getHeight()).append("p ").append(ns > 0 ? Math.round(1e9 / ns) : 0);
                }
                o.append("\n   slow-mo: ");
                for (Size s : m.getHighSpeedVideoSizes()) o.append(s).append(Arrays.toString(m.getHighSpeedVideoFpsRangesFor(s)).replace(", ", "-")).append(' ');
                if (m.getHighSpeedVideoSizes().length == 0) o.append("none");
            }
        } catch (Exception e) { o.append("\nreport: ").append(e); }
        return o.toString();
    }
}

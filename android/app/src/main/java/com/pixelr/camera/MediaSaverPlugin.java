package com.pixelr.camera;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "MediaSaver",
    permissions = {
        @Permission(alias = "storage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
    }
)
public class MediaSaverPlugin extends Plugin {
    private static final String ALBUM = "Pixelr";
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final Map<String, UploadSession> uploads = new ConcurrentHashMap<>();
    private Vibrator cachedVibrator;
    private boolean hasVibrator;

    @Override
    public void load() {
        super.load();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getContext().getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                cachedVibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                cachedVibrator = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            }
            hasVibrator = cachedVibrator != null && cachedVibrator.hasVibrator();
        } catch (Exception ignored) {
            cachedVibrator = null;
            hasVibrator = false;
        }
    }

    private static final class UploadSession {
        final File file;
        final String filename;
        final String mimeType;
        UploadSession(File file, String filename, String mimeType) {
            this.file = file;
            this.filename = filename;
            this.mimeType = mimeType;
        }
    }

    private boolean needsLegacyStoragePermission() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
            && getPermissionState("storage") != PermissionState.GRANTED;
    }

    @PermissionCallback
    private void storagePermsCallback(PluginCall call) {
        if (getPermissionState("storage") == PermissionState.GRANTED) {
            if ("finishUpload".equals(call.getMethodName())) {
                finishUpload(call);
            } else if ("fromRecording".equals(call.getMethodName())) {
                fromRecording(call);
            } else {
                saveMedia(call);
            }
        } else {
            call.reject("Storage permission denied");
        }
    }

    private void copyStream(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) != -1) {
            out.write(buf, 0, n);
        }
    }

    private void writeToGallery(InputStream in, String filename, String mimeType) throws IOException {
        boolean isVideo = mimeType != null && mimeType.startsWith("video/");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = getContext().getContentResolver();
            Uri collection = isVideo
                ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
            String relDir = (isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES) + "/" + ALBUM;

            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, relDir);
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);

            Uri uri = resolver.insert(collection, values);
            if (uri == null) throw new IOException("Could not create MediaStore entry");

            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new IOException("Failed to open output stream");
                copyStream(in, out);
            } catch (IOException e) {
                resolver.delete(uri, null, null);
                throw e;
            }

            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(uri, done, null, null);
        } else {
            File baseDir = Environment.getExternalStoragePublicDirectory(
                isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES
            );
            File albumDir = new File(baseDir, ALBUM);
            if (!albumDir.exists() && !albumDir.mkdirs()) {
                throw new IOException("Could not create Pixelr album directory");
            }
            File outFile = new File(albumDir, new File(filename).getName());
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                copyStream(in, fos);
            }
            MediaScannerConnection.scanFile(
                getContext(),
                new String[] { outFile.getAbsolutePath() },
                new String[] { mimeType },
                null
            );
        }
    }

    private void openShareChooser(File shareFile, String mimeType, PluginCall call) {
        Uri uri = FileProvider.getUriForFile(
            getContext(),
            getContext().getPackageName() + ".fileprovider",
            shareFile
        );
        Intent share = new Intent(Intent.ACTION_SEND);
        share.setType(mimeType);
        share.putExtra(Intent.EXTRA_STREAM, uri);
        share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

        Intent chooser = Intent.createChooser(share, "Share via");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        getActivity().runOnUiThread(() -> {
            getActivity().startActivity(chooser);
            JSObject ret = new JSObject();
            ret.put("shared", true);
            call.resolve(ret);
        });
    }

    private File prepareShareFile(String filename) {
        File shareDir = new File(getContext().getCacheDir(), "share");
        if (!shareDir.exists()) shareDir.mkdirs();
        File[] old = shareDir.listFiles();
        if (old != null) {
            for (File f : old) {
                if (System.currentTimeMillis() - f.lastModified() > 3600000L) f.delete();
            }
        }
        return new File(shareDir, new File(filename).getName());
    }

    @PluginMethod
    public void saveMedia(PluginCall call) {
        String base64 = call.getString("data");
        String filename = call.getString("filename");
        String mimeType = call.getString("mimeType", "image/jpeg");

        if (base64 == null || base64.isEmpty() || filename == null || filename.isEmpty()) {
            call.reject("Missing data or filename");
            return;
        }
        if (needsLegacyStoragePermission()) {
            requestPermissionForAlias("storage", call, "storagePermsCallback");
            return;
        }

        io.execute(() -> {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                try (InputStream in = new ByteArrayInputStream(bytes)) {
                    writeToGallery(in, filename, mimeType);
                }
                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("album", ALBUM);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to save to gallery: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void shareMedia(PluginCall call) {
        String base64 = call.getString("data");
        String filename = call.getString("filename");
        String mimeType = call.getString("mimeType", "image/jpeg");

        if (base64 == null || base64.isEmpty() || filename == null || filename.isEmpty()) {
            call.reject("Missing data or filename");
            return;
        }

        io.execute(() -> {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                File outFile = prepareShareFile(filename);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                }
                openShareChooser(outFile, mimeType, call);
            } catch (Exception e) {
                call.reject("Failed to open share sheet: " + e.getMessage(), e);
            }
        });
    }

    /** Saves or shares a video the camera has just recorded, straight from its file. recording is only a name; it can't point anywhere else. */
    @PluginMethod
    public void fromRecording(PluginCall call) {
        String name = call.getString("recording"), filename = call.getString("filename"), mimeType = call.getString("mimeType", "video/mp4");
        boolean share = "share".equals(call.getString("action"));
        if (name == null || filename == null) { call.reject("Missing file name"); return; }
        if (!share && needsLegacyStoragePermission()) { requestPermissionForAlias("storage", call, "storagePermsCallback"); return; }
        File from = new File(NativeCameraPlugin.recordings(getContext()), new File(name).getName());
        io.execute(() -> {
            try (InputStream in = new FileInputStream(from)) {
                if (share) {
                    File to = prepareShareFile(filename);
                    try (OutputStream out = new FileOutputStream(to)) { copyStream(in, out); }
                    openShareChooser(to, mimeType, call);
                } else { writeToGallery(in, filename, mimeType); call.resolve(); }
            } catch (Exception e) { call.reject("Recording not available: " + e.getMessage(), e); }
        });
    }

    /* ---------- Chunked streaming upload for large videos (avoids OOM) ---------- */
    @PluginMethod
    public void beginUpload(PluginCall call) {
        String filename = call.getString("filename", "pixelr.mp4");
        String mimeType = call.getString("mimeType", "video/mp4");
        io.execute(() -> {
            try {
                File dir = new File(getContext().getCacheDir(), "uploads");
                if (!dir.exists()) dir.mkdirs();
                File[] stale = dir.listFiles();
                if (stale != null) {
                    for (File f : stale) {
                        if (System.currentTimeMillis() - f.lastModified() > 3600000L) f.delete();
                    }
                }
                String id = UUID.randomUUID().toString();
                File tmp = new File(dir, id + ".part");
                uploads.put(id, new UploadSession(tmp, new File(filename).getName(), mimeType));
                JSObject ret = new JSObject();
                ret.put("id", id);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to start upload: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void appendChunk(PluginCall call) {
        String id = call.getString("id");
        String data = call.getString("data");
        UploadSession sess = id != null ? uploads.get(id) : null;
        if (sess == null || data == null) {
            call.reject("Invalid upload session or chunk");
            return;
        }
        io.execute(() -> {
            try {
                byte[] bytes = Base64.decode(data, Base64.DEFAULT);
                try (FileOutputStream fos = new FileOutputStream(sess.file, true)) {
                    fos.write(bytes);
                }
                call.resolve();
            } catch (Exception e) {
                call.reject("Failed to append chunk: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void finishUpload(PluginCall call) {
        String id = call.getString("id");
        String action = call.getString("action", "save");
        UploadSession sess = id != null ? uploads.get(id) : null;
        if (sess == null) {
            call.reject("Invalid upload session");
            return;
        }
        if ("save".equals(action) && needsLegacyStoragePermission()) {
            requestPermissionForAlias("storage", call, "storagePermsCallback");
            return;
        }
        uploads.remove(id);
        io.execute(() -> {
            try {
                if ("share".equals(action)) {
                    File shareFile = prepareShareFile(sess.filename);
                    if (!sess.file.renameTo(shareFile)) {
                        try (InputStream in = new FileInputStream(sess.file);
                             OutputStream out = new FileOutputStream(shareFile)) {
                            copyStream(in, out);
                        }
                        sess.file.delete();
                    }
                    openShareChooser(shareFile, sess.mimeType, call);
                } else {
                    try (InputStream in = new FileInputStream(sess.file)) {
                        writeToGallery(in, sess.filename, sess.mimeType);
                    } finally {
                        sess.file.delete();
                    }
                    JSObject ret = new JSObject();
                    ret.put("saved", true);
                    ret.put("album", ALBUM);
                    call.resolve(ret);
                }
            } catch (Exception e) {
                sess.file.delete();
                call.reject("Failed to finalize media: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void abortUpload(PluginCall call) {
        String id = call.getString("id");
        UploadSession sess = id != null ? uploads.remove(id) : null;
        if (sess != null) {
            io.execute(sess.file::delete);
        }
        call.resolve();
    }

    @PluginMethod
    public void openUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://github.com/adityaacharya7/pixelr/")) {
            call.reject("Unsupported URL");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                view.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().startActivity(view);
                call.resolve();
            } catch (Exception e) {
                call.reject("Failed to open link: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void setVolumeShutter(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).setVolumeShutterEnabled(enabled);
        }
        call.resolve();
    }

    @PluginMethod
    public void haptic(PluginCall call) {
        if (!hasVibrator || cachedVibrator == null) {
            call.resolve();
            return;
        }
        String style = call.getString("style", "light");
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                int effect = VibrationEffect.EFFECT_TICK;
                if ("heavy".equals(style)) effect = VibrationEffect.EFFECT_HEAVY_CLICK;
                else if ("medium".equals(style) || "light".equals(style)) effect = VibrationEffect.EFFECT_CLICK;
                cachedVibrator.vibrate(VibrationEffect.createPredefined(effect));
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                long ms = "heavy".equals(style) ? 28 : "medium".equals(style) ? 18 : 10;
                cachedVibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                long ms = "heavy".equals(style) ? 28 : "medium".equals(style) ? 18 : 10;
                cachedVibrator.vibrate(ms);
            }
        } catch (Exception ignored) {
            // Haptics are optional; never fail caller
        }
        call.resolve();
    }
}

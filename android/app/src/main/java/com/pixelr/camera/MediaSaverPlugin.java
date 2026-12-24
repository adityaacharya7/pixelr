package com.pixelr.camera;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "MediaSaver")
public class MediaSaverPlugin extends Plugin {

    @PluginMethod
    public void saveMedia(PluginCall call) {
        String base64 = call.getString("data");
        String filename = call.getString("filename");
        String mimeType = call.getString("mimeType", "image/jpeg");

        if (base64 == null || base64.isEmpty() || filename == null || filename.isEmpty()) {
            call.reject("Missing data or filename");
            return;
        }

        byte[] bytes;
        try {
            bytes = Base64.decode(base64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("Invalid base64 data", e);
            return;
        }

        boolean isVideo = mimeType != null && mimeType.startsWith("video/");
        String album = "Pixelr";

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContext().getContentResolver();
                Uri collection = isVideo
                    ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                String relDir = (isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES) + "/" + album;

                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
                values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, relDir);
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                Uri uri = resolver.insert(collection, values);
                if (uri == null) {
                    call.reject("Could not create MediaStore entry");
                    return;
                }

                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) throw new IOException("Failed to open output stream");
                    out.write(bytes);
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
                File albumDir = new File(baseDir, album);
                if (!albumDir.exists() && !albumDir.mkdirs()) {
                    call.reject("Could not create Pixelr album directory");
                    return;
                }
                File outFile = new File(albumDir, filename);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                }
                MediaScannerConnection.scanFile(
                    getContext(),
                    new String[] { outFile.getAbsolutePath() },
                    new String[] { mimeType },
                    null
                );
            }

            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("album", album);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to save to gallery: " + e.getMessage(), e);
        }
    }
}

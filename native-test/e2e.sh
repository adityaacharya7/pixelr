#!/bin/bash
# Installs the debug build of the real app and runs e2e.mjs inside it.
PKG=com.pixelr.camera
adb install -r pixelr-debug.apk || exit 1
for p in CAMERA RECORD_AUDIO; do adb shell pm grant $PKG android.permission.$p; done
adb logcat -c; adb shell am start -W -n $PKG/.MainActivity >/dev/null
for i in $(seq 1 30); do pid=$(adb shell pidof $PKG | tr -d '\r'); adb forward tcp:9222 localabstract:webview_devtools_remote_$pid >/dev/null 2>&1; curl -sf http://localhost:9222/json | grep -q webSocketDebuggerUrl && break; sleep 2; done
sleep 5; timeout 600 node native-test/e2e.mjs; code=$?
log=$(adb logcat -d)
echo "::notice title=app log::$(echo "$log" | grep -E "PixelrNative" | grep -vE "CAMERA [0-9]+" | cut -c32- | tail -12 | tr '\n' '|' | cut -c1-1500)"
crash=$(echo "$log" | grep -A6 -E "FATAL EXCEPTION|Fatal signal" | cut -c32- | tr '\n' ' ' | cut -c1-900)
[ -n "$crash" ] && echo "::error title=crash::$crash" && code=1
exit $code

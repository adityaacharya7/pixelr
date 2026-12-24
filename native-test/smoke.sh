#!/bin/bash
# Starts the test app on an emulator with each camera and look, and fails unless real frames were drawn without errors.
set -u
PKG=com.pixelr.nativetest
adb install -r pixelr-native-test.apk && adb shell pm grant $PKG android.permission.CAMERA || exit 1
bad=0
for args in "front=false filter=true" "front=false filter=false" "front=true filter=true"; do
  set -- $args
  adb logcat -c; adb shell am force-stop $PKG
  adb shell am start -W -n $PKG/.MainActivity --ez front "${1#*=}" --ez filter "${2#*=}" >/dev/null
  sleep 20
  log=$(adb logcat -d); line=$(echo "$log" | grep "PixelrTest" | tail -1 | sed 's/.*PixelrTest: //')
  drawn=$(echo "$log" | grep PixelrTest | grep -oE "DRAWN +[0-9]+" | grep -oE "[0-9]+" | sort -n | tail -1)
  crash=$(echo "$log" | grep -A4 "FATAL EXCEPTION" | tr '\n' ' ' | cut -c1-600)
  if [ "${drawn:-0}" -gt 0 ] && [ -z "$crash" ] && ! echo "$log" | grep -q "PixelrTest.*ERROR"; then k=notice; else k=error; bad=1; fi
  echo "::$k title=$args::best drawn ${drawn:-none} fps | $line $crash"
done
exit $bad

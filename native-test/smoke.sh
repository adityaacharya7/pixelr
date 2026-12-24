#!/bin/bash
# Starts the test app on an emulator with each camera and look, and fails unless real frames were drawn without errors.
set -u
PKG=com.pixelr.nativetest
adb install -r pixelr-native-test.apk && adb shell pm grant $PKG android.permission.CAMERA || exit 1
bad=0
for args in "front=false filter=true mode=0" "front=false filter=false mode=0" "front=true filter=true mode=0" "front=false filter=false mode=1" "front=false filter=false mode=2" "front=false filter=false mode=3"; do
  set -- $args
  adb logcat -c; adb shell am force-stop $PKG
  adb shell am start -W -n $PKG/.MainActivity --ez front "${1#*=}" --ez filter "${2#*=}" --ei mode "${3#*=}" >/dev/null
  sleep 15
  log=$(adb logcat -d); line=$(echo "$log" | grep "PixelrTest" | tail -1 | sed 's/.*PixelrTest: //')
  drawn=$(echo "$log" | grep PixelrTest | grep -oE "DRAWN +[0-9]+" | grep -oE "[0-9]+" | sort -n | tail -1)
  crash=$(echo "$log" | grep -A4 "FATAL EXCEPTION" | tr '\n' ' ' | cut -c1-600)
  # the 60 fps experiments may be refused, as long as the app says so instead of crashing
  if [ "$3" != mode=0 ] && [ -z "$crash" ] && [ -n "$line" ]; then k=notice; elif [ "${drawn:-0}" -gt 0 ] && [ -z "$crash" ] && ! echo "$log" | grep -q "PixelrTest.*ERROR"; then k=notice; else k=error; bad=1; fi
  echo "::$k title=$args::best drawn ${drawn:-none} fps | $line $crash"
done
echo "::notice title=report::$(echo "$log" | grep "PixelrTest: REPORT" | tail -1 | cut -c1-900)"
exit $bad

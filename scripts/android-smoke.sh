#!/usr/bin/env bash
# Android emulator smoke test (run by .github/workflows/android-release.yml inside an emulator).
# Installs the release APK, then launches it at three phone sizes (compact, standard, large),
# captures a screenshot of each and fails if the app crashes or stops running.
set -euo pipefail
APK="$(ls dist/*.apk | head -n1)"
PKG="com.pharmaxis.app"
mkdir -p emulator-shots
adb install -r "$APK"
for spec in "compact 720x1560 320" "standard 1080x2340 420" "large 1440x3120 560"; do
  set -- $spec
  adb shell wm size "$2"
  adb shell wm density "$3"
  adb logcat -c
  adb shell am force-stop "$PKG" || true
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 > /dev/null
  sleep 25
  adb exec-out screencap -p > "emulator-shots/$1.png"
  if ! adb shell pidof "$PKG" > /dev/null; then
    echo "::error::PharmAxis is not running after launch at $1 ($2)"; adb logcat -d | grep -iE "AndroidRuntime|FATAL|ReactNative" | tail -n 60; exit 1
  fi
  if adb logcat -d | grep -q "FATAL EXCEPTION"; then
    echo "::error::Crash at $1 ($2)"; adb logcat -d | grep -A30 "FATAL EXCEPTION" | head -n 80; exit 1
  fi
  echo "OK: launched at $1 ($2 @ ${3}dpi)"
done
adb shell wm size reset
adb shell wm density reset

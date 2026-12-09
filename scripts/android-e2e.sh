#!/usr/bin/env bash
# Runs inside the emulator (see .github/workflows/android-e2e.yml).
set -euo pipefail
APK=apps/mobile/android/app/build/outputs/apk/release/app-release.apk
mkdir -p e2e-output
adb install -r "$APK"
# CI emulators are slow to settle: suppress system "isn't responding" dialogs that cover the app.
adb shell settings put global hide_error_dialogs 1 || true
adb shell input keyevent KEYCODE_HOME || true
sleep 20
adb logcat -c
set +e
# Screenshot tour for the user manual (read-only; its result does not fail the job).
( cd e2e-output && maestro test ../apps/mobile/e2e/manual-screens.yaml --test-output-dir manual ) || true
( cd e2e-output && maestro test ../apps/mobile/e2e/owner-and-staff.yaml --format junit --output report.xml --debug-output debug --test-output-dir . )
STATUS=$?
( cd e2e-output && maestro test ../apps/mobile/e2e/help.yaml --format junit --output help-report.xml --debug-output help-debug --test-output-dir help )
HELP_STATUS=$?
[ "$STATUS" -eq 0 ] && STATUS=$HELP_STATUS
set -e
adb exec-out screencap -p > e2e-output/final-screen.png || true
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml e2e-output/final-ui.xml >/dev/null 2>&1 || true
adb logcat -d > e2e-output/logcat.txt
grep -A30 "FATAL EXCEPTION" e2e-output/logcat.txt | head -n 80 || true
exit $STATUS

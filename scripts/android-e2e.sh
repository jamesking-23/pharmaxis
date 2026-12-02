#!/usr/bin/env bash
# Runs inside the emulator (see .github/workflows/android-e2e.yml).
set -euo pipefail
APK=apps/mobile/android/app/build/outputs/apk/release/app-release.apk
mkdir -p e2e-output
adb install -r "$APK"
adb logcat -c
set +e
( cd e2e-output && maestro test ../apps/mobile/e2e/owner-and-staff.yaml --format junit --output report.xml --debug-output debug )
STATUS=$?
set -e
adb logcat -d > e2e-output/logcat.txt
grep -A30 "FATAL EXCEPTION" e2e-output/logcat.txt | head -n 80 || true
exit $STATUS

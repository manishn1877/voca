#!/usr/bin/env bash
# Adds the Android platform, grants microphone permission and syncs the built site. Needs network + Node 18+.
set -euo pipefail
cd "$(dirname "$0")"
python3 ../tools/build_site.py ../_site
npm install --no-audit --no-fund
[ -d android ] || npx cap add android
M=android/app/src/main/AndroidManifest.xml
grep -q RECORD_AUDIO "$M" || sed -i 's#</manifest>#    <uses-permission android:name="android.permission.RECORD_AUDIO" />\n    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />\n</manifest>#' "$M"
npx cap sync android
echo "Android project ready in mobile/android. Build: (cd android && ./gradlew assembleDebug)"

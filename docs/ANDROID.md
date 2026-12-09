# Android app (APK)

## Option A - ready-made, no SDK (what you get in `voca.apk`)
`tools/build_apk.py` builds `dist-apk/voca.apk` from `_site/`:

* `AndroidManifest.xml` - written as binary XML by the script (package `io.voca.app`, min Android 6.0 / SDK 23, target 28).
* `classes.dex` - a tiny hand-assembled Dalvik program: `MainActivity` creates a full-screen WebView (JavaScript, storage and file access on), grants the page microphone access, asks Android for the RECORD_AUDIO permission and opens `file:///android_asset/index.html`. A second class (`Chrome`) answers the WebView's permission request.
* `assets/` - the built site (the same page the website serves, including the Lab and the mobile design).
* `META-INF/` - JAR (v1) signature made with a self-generated 2048-bit RSA key (`mobile/keystore/`). Keep that folder: re-using it lets a newer build install over an older one. It is a personal key, not a Play Store identity.

Install: copy `voca.apk` to the phone, allow "install unknown apps", open it. Because the app targets SDK 28 for the simple signature, newer Android versions may show an "app built for an older version" notice; that is expected.

### How it was checked (and what was not)
* `tools/verify_apk.py` independently re-parses the dex and manifest and re-computes every signature digest; `tests/apk/test_apk.py` also corrupts the file nine ways and checks each is caught; Java's own `jarsigner -verify` accepts the signature.
* The same page, loaded from `file://` in real Chromium (what the WebView does), passes the Lab browser test: storage, IndexedDB, microphone, recording.
* **Not checked: running on an actual Android phone or emulator** (none exists in the authoring sandbox). A hand-assembled program can still be rejected by a device's verifier. If it does not install or opens blank, send the phone model, Android version and the message shown, or use Option B.
* No custom launcher icon (that needs compiled resources); Android shows its default icon. Back closes the app.
* Android's WebView has no browser speech recognition, so Voca uses its Whisper engine (one-time model download, then offline). The optional ~355 MB phoneme model downloads inside the app.

## Option B - standard toolchain build (Capacitor + Gradle)
`mobile/` plus the GitHub workflow "Build Android APK" (Actions > Run workflow) produce `app-debug.apk` with the official toolchain. Local: Node 22, Java 21, Android SDK, then `bash mobile/prepare-android.sh && (cd mobile/android && ./gradlew assembleDebug)`.

## Option C - no build
Open the site in Chrome on the phone > menu > Install app.

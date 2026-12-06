# Android app (APK)
`mobile/` wraps the built site (`_site`) with Capacitor. The APK is built by GitHub Actions, not in this repository's authoring sandbox (which had no Android SDK or network), so **the build has not been run by the author yet**.

## Get the APK
GitHub → Actions → "Build Android APK" → Run workflow → download artifact `voca-debug-apk` (`app-debug.apk`). On the phone allow "install unknown apps" and open it. It is a *debug-signed* build for personal use; a Play Store release needs your own keystore and `assembleRelease`.

## Local build
Needs Node 22, Java 21, Android SDK: `bash mobile/prepare-android.sh && (cd mobile/android && ./gradlew assembleDebug)`.

## Behaviour to expect
* App loads from the bundled files (works offline); the service worker also works (https://localhost scheme).
* Microphone: RECORD_AUDIO is added to the manifest; Android asks once.
* Android WebView has no browser speech recognition, so Voca uses its Whisper engine (one-time model download, then offline).
* The optional 355 MB phoneme model downloads inside the app and is cached by the WebView.
* Not tested: any real device. Fastest alternative with no build: open the site in Chrome → menu → Install app (PWA).

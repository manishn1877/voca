# Test plan
| Layer | Command | Count | Covers |
|---|---|---|---|
| Lab unit | `npm run test:lab` | 61 | (as before) + grammar, interview/presentation structure |
| Lab browser | `npm run test:browser` | 18+1 | real Chromium + fake mic: tab, persistence, XSS, record→contour, no score without model, stubbed-recogniser plumbing, dictation, speak check, **offline reload**, mobile tap targets/overflow, labels |
| APK | `python3 tests/apk/test_apk.py` | 9 | valid APK passes; 8 corruptions (checksum, string order, call arity, register range, manifest truncation, tampered asset, ...) are detected; Java jarsigner accepts |
| Core | `bash run_all.sh` | 54 vectors | Rust/Py/TS/Go agree (only TS+Python ran here) |
| Site (jsdom) / Playwright e2e | `npm test`, `npm run test:e2e` | existing | could not run in the authoring sandbox (no jsdom install); CI runs them |
Not covered: the real phoneme model (never executed), real Whisper download, Safari/Firefox, screen readers, real device microphones.

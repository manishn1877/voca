# Testing

## Suites

| Suite | Command | What it covers |
|---|---|---|
| Website tests (Node + jsdom) | `npm test` | Mobile and mic-conflict behaviour, Whisper module (resampling, silence-hallucination filter, mic error codes, model loading, queueing), grammar analyzer (false alarms and fixes), reading alignment, character presets (unique ids, required fields), service worker, booting the real built page, accessibility basics (names and labels), privacy defaults, no secrets in the page, CSP host list |
| Browser tests (Playwright) | `npm run test:e2e` | Real Chromium on desktop and phone sizes with a fake microphone: page loads without errors, no sideways scrolling, service worker registers, Whisper audio capture and resampling with a stubbed model, phone screen checks (mic button reachable and at least 44 px wide). Screenshots of the phone layout are saved to `test-results/` and uploaded as the CI artifact `playwright-report` |
| Portable core | `bash run_all.sh` | 54 shared test cases in Rust, Python, TypeScript and Go (all four must agree) |

`.github/workflows/pages.yml` runs all three on every push and pull request; deployment only happens after they pass and only from `main`.

## Known limitations (verified gaps)

* No code-coverage measurement exists.
* The real Whisper model is **not** downloaded in tests (the model host is not reachable from the test sandbox and the file is large). Tests replace only the model, so the real model's accuracy is untested.
* Browser tests run Chromium only. Safari and Firefox behaviour is untested.
* Browser speech recognition (`SpeechRecognition`) cannot be exercised in headless tests; tests use a fake engine to check the app's behaviour around it (for example that no second microphone stream is opened on Android user agents). The real Android Chrome + Google speech service combination is untested in CI.
* The service worker is tested against a mock and for registration in a real browser; an actual offline reload is not automated.
* Visual/mobile layout is checked only for horizontal overflow, not for design quality.
* The grammar tests use a small hand-written sentence set (25 correct, 14 incorrect): they show no regressions, not overall accuracy.
* CI only fails a pull request if the repository's branch protection requires the checks. Enable required checks `core`, `web` and `e2e` for `main` in GitHub settings (this cannot be done from the repository).

## Adding tests

Website tests live in `tests/node/*.test.mjs` and use Node's built-in `node:test`. They load the **built** page (`_site/index.html`), so they test what ships. Helpers: `tests/node/helpers/page.mjs`.

# Changelog

Only changes made since the repository audit are recorded here. Earlier history is in `git log`; it was not reconstructed.

## Unreleased

### Added
* Lab: **My text** (coverage + words from your own text), mistake memory lifecycle, try-to-fix-before-reveal, "Say it this way" card, "Work on" sounds, drill progress, CMUdict import, full-precision model option. Analyzer moved to `src/analyzer.js` (built page byte-identical).
* **Practice Lab** tab (`src/lab/`): personal dictionary + spaced repetition + active/passive tracking, IPA/syllable/stress display (US/UK), recording with pitch contour, optional phoneme-level scoring (opt-in model; no score without it), dictation/repetition, speaking check (fillers, pace, pauses), goals, streaks, weekly report. 44 unit + 11 real-browser tests.
* `LICENSE` (MIT) and `docs/THIRD_PARTY_NOTICES.md`.
* Documentation: README rewrite, CONTRIBUTING, `docs/` (architecture, installation, development, testing, privacy, security, audit).
* Website tests (Node + jsdom): Whisper, grammar, reading alignment, characters, service worker, page boot, accessibility, privacy, secrets scan; Playwright browser tests; CI jobs `web` and `e2e`.
* Service worker (`site/sw.js`) for offline use; registration restored.
* `tools/build_site.py` build step; `src/whisper.js` Whisper module.

### Changed
* Whisper speech recognition rewritten (same public API): CDN fallback, accurate microphone error codes, model-switch race fixed, raw-PCM capture fallback, silence-hallucination filter no longer deletes real short answers like "Thank you.", repetition loops collapsed, one model call at a time, stalled-download detection, model downloads only after the microphone is granted.
* LanguageTool is now **off by default** (it sends text to a third-party server).
* A browser-speech permission error no longer permanently switches the app to Whisper.
* Overall score no longer includes speech-recogniser confidence, so Chrome and Whisper give the same score for the same text.
* CI runs tests on pull requests and deploys only after they pass; `run_all.sh` runs Rust tests in the dev profile.

### Fixed
* Voice input on Android Chrome: browser speech recognition no longer competes with a second microphone stream (level meter); the error "Google cannot record now as Chrome is recording" is gone by design. A microphone error from browser speech now falls back to Whisper.
* Mobile polish layer (`src/mobile.css`): safe areas (`viewport-fit=cover`), 44 px tap targets for main controls, 16 px inputs (no zoom on focus), contained chat scrolling.
* Nine character ids were each shared by two different characters (mei, luna, ren, yuki, akira, daichi, kuro, emi, jin); the second one was unreachable by id. Duplicates now get unique ids (`mei_2`, ...).
* Main text box now has an accessible name.
* `run_all.sh` bash syntax error introduced during the audit.

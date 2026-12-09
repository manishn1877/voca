# Voca

**Voca is a free, offline-first English speaking coach that runs in your browser.** Speak or type, get your grammar corrected with a reason for every fix, upgrade plain words to professional ones, read a page aloud and see which words were missed, and practise with 178 character coaches (job interviewer, doctor, barista, debate partner, friend and many more).

No account. No mandatory API key. No payment. Your practice stays on your device unless you switch on an optional online service (see [Privacy](docs/PRIVACY.md)).

> Status: working project, actively repaired. See [Known limitations](#known-limitations) and [docs/AUDIT.md](docs/AUDIT.md) for an honest list of what is not done.

## What you can do

| Feature | How it works today |
|---|---|
| Grammar correction with reasons | Rule-based analyzer that runs in the page (no network). Each fix explains why. |
| Word upgrades | Plain to professional swaps ("very good" to "excellent"). |
| Speaking practice | Browser speech recognition, or **open-source Whisper running in your browser** when the browser has none (one-time 40 MB or 78 MB download, then offline). |
| Read-aloud practice | Compares what you read with what the recogniser heard: words clear, said differently, skipped. |
| Conversation, role-play, debate, story mode, free topic | Scripted offline coaching with 178 characters; optional AI replies if you add your own key. |
| Progress | Streaks, achievements, daily word, mistake tracking, stored in your browser. |
| Works offline | A service worker caches the app after the first visit (see [Testing](docs/TESTING.md) for what is verified). |

Voca also contains a small **portable core** (`check`, word upgrades, `read_score`, `coach_reply`) written in Rust, Python, TypeScript and Go that all pass the same 54 test cases. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Practice Lab (new)
Open the **Lab** tab. Everything is stored on your device.

| Section | What it does | Honest limits |
|---|---|---|
| Words | Personal dictionary (meaning, IPA, examples, synonyms, family, register, level, collections), spaced repetition, forgotten-word and passive-vs-active tracking, quiz | Optional online lookup sends one word on click |
| Review | SM-2 style scheduling | |
| Pronounce | IPA, syllables, stress, US/UK, slow audio, record/replay, pitch contour, **sound-by-sound scoring** | Scoring needs the optional ~355 MB phoneme model; without it you get **no score**. Not calibrated against human raters. ~150-word seed lexicon (import CMUdict to extend) |
| Listen | Dictation and repeat-aloud with word-level comparison | Voices are your device's synthetic voices |
| Grammar | Graded exercises, drills from your own mistakes, mistake memory (detected, in focus, improving, mastered by correct use), fix-before-reveal | 26 hand-written items |
| Speak check | Fillers, pace, pauses, grammar, interview (STAR) and presentation structure cues | Keyword cues cannot judge content quality |
| My text | Paste text: how much you know, which words to learn first | Sentence-initial names may appear as candidates |
| Progress | Goals, streaks, weak sounds, weekly report, next best step | |

Design ideas from ten open-source projects are credited in [VOCA_DEVELOPMENT_LOG.md](VOCA_DEVELOPMENT_LOG.md); no code was copied. Plans and status: [Master plan](VOCA_MASTER_PLAN.md), [Feature matrix](VOCA_FEATURE_MATRIX.md), [Test plan](VOCA_TEST_PLAN.md), [Architecture](VOCA_ARCHITECTURE.md).

## Android app
`python3 tools/build_site.py _site && python3 tools/build_apk.py` writes `dist-apk/voca.apk` with **no Android SDK needed** (it assembles the manifest, a small Dalvik program and the signature itself). `python3 tools/verify_apk.py dist-apk/voca.apk` re-checks it. It is a signed personal build (sideload it); it has **not been run on a phone by the author**. A standard Capacitor/Gradle build also exists (`mobile/`, workflow "Build Android APK"). Details: [docs/ANDROID.md](docs/ANDROID.md).

## Honest note on "pronunciation"

Speech recognition tells you what a *recogniser heard*, not how well you pronounced it. Voca therefore does **not** treat recogniser confidence as a pronunciation score (it is shown only as a hint). The "pronunciation tips" are a fixed list of commonly mispronounced words matched against your transcript. A real phoneme-level assessment is not implemented. Whisper gives no confidence value at all.

## Quick start

Use the website: open your GitHub Pages address (the deploy workflow publishes it) in Chrome, Edge, Safari or Firefox over `https://`.

Run it locally from a clone (needs Python 3):

```bash
python3 tools/build_site.py _site
python3 -m http.server 8000 -d _site
# open http://localhost:8000
```

More options (portable core CLIs, wasm build, Windows notes): [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Tests
`npm run test:lab` (61 unit), `npm run test:browser` (18 real-Chromium tests, fake microphone, offline), `python3 tests/apk/test_apk.py` (APK structure + corruption tests).


```bash
npm install
npm test            # builds the page and runs the website tests (67 at the time of writing)
bash run_all.sh     # builds and cross-checks the Rust / Python / TypeScript / Go core (54 shared cases)
```

Details and limits: [docs/TESTING.md](docs/TESTING.md).

## Repository map

```
site/index.html      the Voca app (large single file, legacy) - source for the build
src/whisper.js       Whisper speech recognition module (spliced into the page by tools/build_site.py)
site/sw.js           service worker (offline)
tools/build_site.py  builds _site/index.html from site/index.html + src/ + small patches
data/ ts/ rust/ python/ go/ web/ tests/   the portable core and its shared test vectors
tests/node/          website tests (Whisper, grammar, reading, characters, service worker, page, accessibility, privacy)
tests/e2e/           real-browser tests (Playwright)
docs/                architecture, installation, development, testing, privacy, security, audit, licenses
```

## Privacy in one paragraph

Grammar checking, reading assessment and progress run locally. Optional or default network contacts exist (Whisper model download, a CDN for libraries, a dictionary lookup of single words, opt-in LanguageTool, and optional bring-your-own-key AI/voice services). Exactly what is sent and when: [docs/PRIVACY.md](docs/PRIVACY.md).

## Known limitations

* The app is one ~860 KB HTML file that is still edited by hand; `public/` is an older copy (the duplicate root `index.html` and `dist/` were removed). Cleaning this up is on the roadmap.
* Whisper needs a one-time online download and a modern browser with WebAssembly; speed on low-end phones is untested.
* Reading assessment forgives one-letter slips in words of five letters or more (for example "through" and "thorough" are treated as the same) to cope with recogniser noise.
* No real pronunciation scoring (see above).
* 17 anime-style characters have only two scripted follow-up lines.
* Licensing of some third-party items is not yet verified: [docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md).

## Roadmap

1. Move more of the single-file app into tested modules under `src/` (Whisper is first).
2. Remove the stale duplicate HTML copies once the build is the only source of truth.
3. Stricter, engine-aware reading assessment.
4. Phoneme-level pronunciation feedback with an open-source model (needs a license check first).
5. More scripted lines for characters with few.

## Contributing and license

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [docs/SECURITY.md](docs/SECURITY.md). Voca is released under the [MIT License](LICENSE); third-party components keep their own licenses ([docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md)).

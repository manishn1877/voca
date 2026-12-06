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

# Architecture

Voca has two parts that share ideas but not (yet) code.

## 1. The Voca app (what users see)

`site/index.html` is a single large HTML file (about 860 KB) containing the interface and about two dozen inline scripts: the grammar analyzer, word upgrades, reading assessment, characters, conversation modes, text-to-speech, progress, settings and the optional online helpers. It is the source of truth for the deployed app.

`tools/build_site.py` builds the deployed page from it:

```
site/index.html --(replace Whisper region with)--> src/whisper.js
                --(apply exact-text patches)-----> _site/index.html
site/sw.js ----------------------------------------> _site/sw.js
```

Runtime pieces:

* **Speech input** - browser `SpeechRecognition` if available; otherwise **Whisper** (`src/whisper.js`): microphone capture (MediaRecorder, or raw PCM as a fallback), voice-activity detection, 16 kHz resampling, then Whisper tiny/base through Transformers.js in the browser. Model files are cached by the browser.
* **Analysis** - the rule-based analyzer returns the corrected sentence, each mistake with a reason, word upgrades and scores. Speech-recogniser confidence is not part of the overall score.
* **Characters / coaches** - 178 presets (name, voice, look, persona, optional scenario, opener and follow-up lines). Scripted lines work offline; with a user-supplied key the persona text is sent to an AI provider.
* **Offline** - `site/sw.js`: network first for the app, cache first for the library CDNs.
* **Optional online helpers** - dictionary lookup, LanguageTool (off by default), harper.js grammar checker, AI and voice providers. See [PRIVACY.md](PRIVACY.md).

`public/`, the root `index.html` and `dist/` are older copies and generators (`build-pages.py`, `bundle.py`, `server.js`); they are not what is deployed. See [AUDIT.md](AUDIT.md).

## 2. The portable core (Rust, Python, TypeScript, Go)

A small English-coach "brain" implemented four times from one data file:

```
data/core.json --tools/gen_data.py--> ts/, rust/, python/voca_core/, go/vocacore/ (generated data)
ts/ (reference) --tests-gen.mjs--> tests/vectors.json (54 cases)
every language must give identical answers on every case (bash run_all.sh)
```

* TypeScript is the reference implementation; Rust is std-only and compiles to WebAssembly (plain C ABI, no wasm-bindgen); Python and Go provide libraries and CLIs (Go also a tiny web server).
* `web/` is a demo page that uses the Rust WebAssembly engine when `voca_core.wasm` exists, otherwise the TypeScript build. It is published under `/core/` by `tools/assemble_site.sh`.
* The core is **not** the analyzer used by the app: the app's analyzer is larger. The core is a portable base to grow from.

## 3. Build and deploy

`.github/workflows/pages.yml`: jobs `core` (four-language tests), `web` (website tests), `e2e` (browser tests), then `build` (wasm + `tools/assemble_site.sh`) and `deploy` (GitHub Pages, only from `main`).

## 4. Experimental

`model/` contains a grammar-model experiment that is not loaded by the site (its own README explains why).

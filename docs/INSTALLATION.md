# Installation

Voca is a website; there is nothing to install to use it. This page covers using the published site and running everything yourself.

## 1. Use the published site

The workflow `.github/workflows/pages.yml` publishes the site to GitHub Pages after every merge to `main` (Settings -> Pages -> Source must be **GitHub Actions**). Open it over `https://`. Browsers only allow the microphone on secure pages, so plain `http://` addresses (except `http://localhost`) cannot use the mic.

Browser notes (from the code, not from a compatibility test matrix):
* Browser speech recognition is used when the browser provides it (typically Chrome and Edge).
* Otherwise, or when it fails because of the network or the speech service, Voca uses Whisper in the browser. That needs WebAssembly and a one-time download (about 40 MB for the tiny model, 78 MB for base).
* Typing always works without a microphone.

## 2. Run the website locally

Requires Python 3 (only to build and serve):

```bash
git clone https://github.com/manishn1877/voca.git
cd voca
python3 tools/build_site.py _site      # writes _site/index.html and _site/sw.js
python3 -m http.server 8000 -d _site
```

Open http://localhost:8000. On Windows use `python` instead of `python3` if `python3` is not found.

Note: `node server.js` (see `start.sh` / `start.bat`) serves the older `public/` copy of the app, which does **not** contain the fixes applied by `tools/build_site.py`. Prefer the static build above.

## 3. Run the portable core (optional)

Needs Node with `tsc`, Rust (`cargo`), Go and Python 3:

```bash
bash run_all.sh                                  # builds all four and checks they agree on 54 test cases
python3 -m voca_core check "yesterday i go to the shop"   # run from the python/ folder
node ts/dist/cli.js check "i am agree"
```

Build the WebAssembly demo yourself:

```bash
rustup target add wasm32-unknown-unknown
cargo build --release --lib --target wasm32-unknown-unknown --manifest-path rust/Cargo.toml
bash tools/assemble_site.sh            # builds _site/ including the core demo under _site/core/
```

## 4. Optional services

None are required. Bring-your-own-key AI and voice services are configured inside the app (Settings); keys are never stored in this repository. See [PRIVACY.md](PRIVACY.md).

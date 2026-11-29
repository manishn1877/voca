# Development

## How the page is built

`site/index.html` is a large single-file app that is still edited by hand. `tools/build_site.py` produces the page that is deployed (`_site/index.html`):

1. **Modules** - a marked region of the big file is replaced by a real source file (currently `src/whisper.js`).
2. **Patches** - small exact-text replacements (listed in `PATCHES` in the script, each with a comment saying why).
3. It also copies `site/sw.js` next to the page.

Every anchor must match exactly once; otherwise the build stops with an error. This stops a hand edit of the big file from silently undoing a fix. If you change text that a patch targets, update the patch.

To move more code out of the big file: copy the code into `src/<name>.js`, add a `(start marker, end marker, file)` entry to `MODULES`, add tests, and rebuild.

## Everyday commands

```bash
npm install                      # once (jsdom for the tests)
python3 tools/build_site.py _site
npm test                         # build + website tests
npm run test:e2e                 # real-browser tests (downloads Playwright on first run)
bash run_all.sh                  # portable core: Rust / Python / TypeScript / Go
```

## Changing the portable core

TypeScript (`ts/src/core.ts`) is the reference. Change rules or data there (`data/core.json` is the shared data, `tools/gen_data.py` copies it into every language), run `bash run_all.sh` to regenerate `tests/vectors.json`, then port the change to Rust, Python and Go until all agree.

## Debugging tips

* Page errors: open the browser console. Whisper state is available as `VocaWhisper.W` (state, message, progress).
* Test a built-page behaviour without a browser: see `tests/node/helpers/page.mjs` (jsdom with browser APIs stubbed).
* Force the Whisper engine: Settings -> speech engine, or `localStorage.setItem('voca.stt','whisper-tiny')`.
* Reset the "browser speech failed, use Whisper" memory: `localStorage.removeItem('voca.sttfb')`.

## Conventions

* No new runtime dependencies and nothing that requires a paid API or mandatory key.
* Every bug fix gets a regression test.
* Do not commit secrets, keys or generated output (`_site/`, `node_modules/`).

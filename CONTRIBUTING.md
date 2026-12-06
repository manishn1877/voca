# Contributing to Voca

Thanks for helping make Voca better. Voca must stay **free, offline-first and usable without any paid API or mandatory key**.

## Set up

```bash
git clone https://github.com/<you>/voca.git && cd voca
npm install
npm test                  # builds the page, runs the website tests
bash run_all.sh           # portable core (needs Node+tsc, Rust, Go, Python 3)
```

Details: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md), [docs/TESTING.md](docs/TESTING.md).

## Workflow

1. Open an issue or comment on one first for anything larger than a small fix.
2. Create a branch (`fix/...`, `docs/...`, `feat/...`).
3. Make focused changes. Add or update tests; a bug fix needs a regression test.
4. Run `npm test` (and `bash run_all.sh` if you touched the core) before pushing.
5. Open a pull request against `main` describing what changed, why, and how you tested it. CI (`core`, `web`, `e2e`) must pass.

## Where code goes

* New or extracted browser code: `src/<module>.js`, spliced in by `tools/build_site.py` (see DEVELOPMENT.md). Avoid growing `site/index.html`.
* Text fixes inside the big HTML file: add an exact-text patch in `tools/build_site.py` with a comment explaining why, or edit `site/index.html` and keep patches matching.
* Portable core: change TypeScript first, then port to Rust, Python and Go.

## Rules

* No new dependencies unless clearly necessary and permissively licensed; add them to [docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md).
* No API keys, tokens or personal data in commits.
* Be honest in the UI: do not present recogniser confidence as pronunciation accuracy.
* Be kind in discussions.

By contributing you agree your work is released under the [MIT License](LICENSE).

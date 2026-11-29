# Repository audit

Two audits are summarised here: the technical repair (merged in PR #2) and the documentation/licensing audit. "Verified" means it was run or read in the source; "not verified" is stated explicitly.

## What Voca is meant to be

A free, offline-first English speaking coach: correct grammar with reasons, upgrade words, practise speaking and reading aloud, and role-play with character coaches, without accounts or paid services.

## Technical findings (fixed unless noted)

| # | Finding | Status |
|---|---|---|
| 1 | The deployed app is one hand-edited ~860 KB HTML file; `index.html`, `site/index.html` and `public/index.html` were byte-identical copies, and the modular files in `public/` had drifted from what is inlined | Mitigated: build step with `src/` modules. Duplicates **not removed** |
| 2 | Service worker registration had been stripped by `bundle.py`; no `sw.js` was deployed, so no offline/installable app | Fixed (`site/sw.js`, registration restored) |
| 3 | LanguageTool was on by default and sent every checked sentence to a third-party server | Fixed (off by default) |
| 4 | A permission error in browser speech permanently switched the app to Whisper (and triggered a 40 MB download) | Fixed |
| 5 | Whisper v1: real short answers ("Thank you.") deleted as silence hallucinations; all mic errors reported as "no mic"; tiny/base switch race; no CDN fallback; no stall detection; model downloaded even if the mic was blocked; concurrent model calls; misleading error without MediaRecorder | Fixed in `src/whisper.js` |
| 6 | Recogniser confidence was averaged into the overall score, making Chrome and Whisper scores differ for identical speech | Fixed |
| 7 | Nine character ids were shared by two different characters each (mei, luna, ren, yuki, akira, daichi, kuro, emi, jin); the second was unreachable by id and shared the first one's scripted lines | Fixed (unique ids) |
| 8 | 17 anime-style characters have only two scripted follow-up lines | Open (falls back to generic lines) |
| 9 | Reading assessment forgives one-letter slips in words of 5+ letters ("through"/"thorough"); the Rust core treats that as an error | Open, documented |
| 10 | "Pronunciation" tips are a fixed hard-word list matched against the transcript, not an assessment | Open, documented honestly in the README |
| 11 | Main text box had no accessible name | Fixed |
| 12 | CI never tested the website and did not run on pull requests; `run_all.sh` ran `cargo test --release` (panic=abort conflict in the audit environment) | Fixed |
| 13 | No `LICENSE` file | Fixed (MIT proposed; owner to confirm) |
| 14 | `server.js` / `start.sh` serve the older `public/` copy, which lacks the fixes | Open, documented |
| 16 | **Voice failed on Android Chrome** ("Speech Recognition and Synthesis from Google cannot record now as Chrome is recording"): the level meter opened a second microphone stream next to browser speech recognition, and Android allows only one recorder | Fixed: phones/tablets animate a synthetic level instead; desktop keeps the real one |
| 17 | If browser speech reported a microphone problem the app gave up instead of trying Whisper | Fixed (auto mode now falls back) |
| 18 | Mobile: no safe-area support, small tap targets on header and mode buttons, inputs under 16 px (zoom-on-focus) | Improved by `src/mobile.css`; **a full mobile redesign was not done** (layout could not be viewed in a real browser during the audit; CI now saves phone screenshots) |
| 15 | Libraries load from CDNs without Subresource Integrity; CSP allows `'unsafe-inline'` | Open, documented in SECURITY.md |

## Documentation audit

* The old README described only the portable core and the Pages deployment; it did not mention the website's features, privacy, licensing, testing, or the build step. Rewritten.
* The README's earlier statement about a "270-rule analyzer" was **not verified** and was dropped.
* Feature claims in the new README were checked against the source: debate, role-play, story mode, free topic, streaks, achievements, 178 character presets, optional Anthropic/OpenAI/ElevenLabs keys, Whisper tiny/base.
* Not verified: behaviour in Safari and Firefox, the real Whisper model's accuracy, an automated offline reload, the live GitHub Pages address.

## Licensing

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). All verified components are MIT or Apache-2.0. Unverified: the Whisper ONNX model cards, dictionary API terms, `model/vocab.json` provenance.

## Remaining work

Remove duplicate HTML copies; add more follow-up lines for the 17 characters; stricter reading assessment; real pronunciation assessment; SRI or self-hosting for CDN libraries; enable branch protection requiring `core`, `web`, `e2e`; verify model licenses; review `model/` data provenance.

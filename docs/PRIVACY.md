# Privacy

Voca has no server of its own and no account. Everything below was checked in the source (`site/index.html`, `src/whisper.js`, the Content-Security-Policy in the page). Third-party services have their own policies, which this repository cannot vouch for.

## Stays on your device

* Grammar checking, word upgrades, reading assessment, character coaching (scripted mode), drills and all progress (streaks, achievements, mistakes, settings) run in the page and are stored in your browser's local storage.
* Whisper speech recognition runs inside your browser (WebAssembly). Your audio is not uploaded.
* Nothing is sent to the repository owner.

## Network contacts

| When | Where | What leaves your device |
|---|---|---|
| Page load / Whisper start | `cdn.jsdelivr.net`, `unpkg.com` | Standard web requests to download libraries (Transformers.js, ONNX runtime, harper.js grammar checker). Your IP address and browser details are visible to the CDN. No text or audio. |
| First Whisper use | `huggingface.co` | Standard request to download the model files (about 40 MB tiny or 78 MB base). Cached afterwards. No text or audio. |
| Speech engine "Auto" or "Browser only" | Your browser vendor | The browser's built-in speech recognition may send your **audio** to the vendor's servers (the Settings page labels this option "Google speech"). Choose **Whisper tiny/base** to keep audio on the device. |
| Dictionary and native pronunciation (setting is on by default) | `api.dictionaryapi.dev` | The single word you look up. You can switch it off in Settings. |
| LanguageTool (setting is **off** by default since the audit) | `api.languagetool.org` | Your sentence text (up to 900 characters per check) when you turn it on. |
| Optional AI replies / voices, only if you add your own key | `api.anthropic.com`, `api.openai.com`, `api.elevenlabs.io` | The text you send for AI coaching or text-to-speech, plus your key. Their terms and charges apply to you; Voca works without them. |
| Local voice helper (optional) | `http://localhost:3900` / `3901` | Stays on your computer. |

The page's Content-Security-Policy limits which hosts the page may contact; the list is tested in `tests/node/page.test.mjs`.

## Practice Lab (added)
Saved words, reviews, scores and goals live in one `localStorage` key (`voca.lab.v1`) on this device; export/erase in Lab > Today. Contacts, only on an explicit click: **Look up online** sends that one word to `api.dictionaryapi.dev`; **Download model** fetches ~355 MB from `huggingface.co` (+ library from jsDelivr/unpkg). Recordings are processed in the page and never uploaded.

Lab > Today can import a pronunciation dictionary file you choose; it is stored in this browser's IndexedDB and never uploaded.

## API keys

Keys you type are kept in your browser only (session storage, or an encrypted vault in local storage if you set a passphrase). They are never part of this repository (a test scans the built page for secret-looking strings). Anyone with access to your browser profile or a malicious browser extension could read them: use keys with spending limits.

## Not verified

* `ssl.gstatic.com` is allowed by the Content-Security-Policy for media (audio). It is probably where dictionary pronunciation audio comes from, but that has not been traced; if you use the native-pronunciation feature your browser may fetch audio from Google's static host.
* What browser vendors do with speech audio is defined by them, not by Voca.

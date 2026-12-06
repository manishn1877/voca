# Architecture (additions)
```
src/lab/*.js   UMD modules, attach to window.VocaLab; same files are require()d by node tests
  lexicon  seed ARPAbet lexicon          phoneme  IPA<->ARPAbet, syllables, costs, alignment, assess()
  srs      scheduling, active/passive    speaking fillers/pace/recurring    listening dictation diff
  prosody  F0 (autocorrelation), pauses  profile  localStorage doc `voca.lab.v1`, streaks, reports
  phonerec optional Transformers.js phoneme model (opt-in download)    ui   DOM-only views, #tab-lab
tools/build_site.py  injects lab.css, <script id="voca-lab-*"> blocks, the Lab tab button + section (anchors must match once)
```
Data flow: mic → `VocaWhisper.record` (16 kHz Float32) → prosody (local) → [phonerec → phoneme.assess] / [Whisper → speaking.analyze + window.analyze] → profile (localStorage). Nothing leaves the device except explicit clicks: dictionary lookup (one word), model download (huggingface.co via CDN libs).
Single source of truth: Lab logic lives only in `src/lab`; the page and tests use the same files.
Pronunciation algorithm: expected phonemes (lexicon) vs phonemes heard by the recogniser; Needleman–Wunsch with articulatory costs (voicing slip 0.35 "close"; place/manner/vowel differences "wrong"; reduced vowels and cot/caught tolerated); word flagged at ≥0.5 weighted error; words ≤2 sounds marked low-confidence. Score = 100·(1−weighted PER), "phoneme match", uncalibrated.

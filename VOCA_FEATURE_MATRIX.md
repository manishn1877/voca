# Feature matrix
Legend: **V** existing & verified · **I** existing but incomplete · **N** new this iteration (tested as noted) · **M** missing · **P** proposed.
Tests: U = unit (`tests/lab`), B = real Chromium (`tests/browser`).

| Area | Feature | Status | Notes |
|---|---|---|---|
| Existing | Rule-based grammar analyzer with reasons | V (previously tested; site tests could not run in this sandbox) | reused by Speak check |
| Existing | Word upgrades, 178 characters, modes, streaks | V/I | 17 anime characters have 2 scripted lines (I) |
| Existing | Whisper in browser | V (whisper.test passes) | reused for transcription + recording |
| Existing | Reading assessment | I | forgives 1-letter slips (documented) |
| Existing | Offline service worker | V + N | B: offline reload with Lab data passes |
| Existing | Rust/Python/TS/Go core, 54 vectors | V (TS, Python re-run: 54/54; Rust/Go not runnable here) | |
| Vocab | Personal dictionary (meaning, IPA, POS, examples, synonyms/antonyms, family, register, level) | N (B) | manual entry + optional online lookup on click |
| Vocab | Collections/tags, spaced repetition, due queue | N (U,B) | SM-2 variant |
| Vocab | Forgotten-word detection | N (U) | overdue / lapsing / leech |
| Vocab | Passive vs active | N (U,B) | active = used in your own Speak-check text ≥2 times |
| Vocab | Quizzes | N (B partially) | meaning quiz |
| Vocab | Roots/word families | I | free-text field only; no automatic derivation |
| Vocab | Vocabulary from your own text (coverage, ready-to-read, words with their sentence) | N (U,B) | needs no network; "known" = common words + words you reviewed |
| Pron | Pronunciation dictionary import (CMUdict format, stored in IndexedDB) | N (U,B) | you supply the file; licence is yours to check |
| Pron | "Work on" sounds with example words, hear word slowly, drill-set progress | N (B) | pass rule 80% + no flagged sound is my own, uncalibrated |
| Pron | Custom model id/dtype setting | N (B) | **no fp32 file exists for the default model** (verified on its model card); only int8 MatMul-quantised |
| Grammar | Mistake memory lifecycle, try-to-fix before reveal, reformulation card | N (U,B) | |
| Pron | IPA, syllables, stress marks, US/UK | N (U,B) | UK is rule-based approximation; ~150 seed words only |
| Pron | Reference audio, slow, record/replay | N (B) | device synthetic voice, not native recordings |
| Pron | **Phoneme-level assessment** | N (U with synthetic phone strings; adapter **unverified**) | needs 355 MB optional model; no model → no score |
| Pron | Intonation | N (U,B) | pitch/energy contour measured; not compared with native |
| Pron | History | N | recent scores, weak sounds |
| Speak | Fillers, pace, pauses, repeats, grammar | N (U,B) | pace needs recording |
| Speak | AI partner, roleplay, debate | V (existing Speak tab) | |
| Speak | Interview (STAR) / presentation structure | N (U,B) | keyword cues only; cannot judge content |
| Mobile | Android APK (SDK-free builder) | N: built, signature + structure verified (own parser, jarsigner, 9 corruption tests); **never run on a phone** | docs/ANDROID.md |
| Mobile | Capacitor/Gradle APK (CI) | P (never built) | |
| UX | Animated score rings, progress bars, streak, recording pulse, icon nav, safe-area padding, reduced-motion | N (B) | |
| Listen | Dictation, repetition, speed, homophone flags | N (U,B) | shadowing = repeat aloud; no native-audio library |
| Grammar | Corrections with explanations | V | |
| Grammar | Exercises from personal mistakes, tense training, sentence building, adaptive level | N (U,B) | 26 hand-written items; level 1-3 |
| Profile | Goals, streak, weekly report, next-step, export/import | N (U,B) | |
| Eng | Offline, accessibility basics, mobile tap targets | N (B) | full a11y audit (screen reader) not done |

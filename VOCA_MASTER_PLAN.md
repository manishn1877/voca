# VOCA Master Plan

## Goal
Make Voca a personal English companion: discover a word → understand it → hear it → say it → use it → be corrected → remember it. Offline-first, local data, no fake intelligence.

## Done in this iteration (phase 1: learning core)
A new **Practice Lab** tab, built as small tested modules in `src/lab/` and injected by `tools/build_site.py` (existing app untouched, no rewrite).
Vocabulary (personal dictionary, SRS, active-vs-passive, forgotten words, quizzes, collections) · Pronunciation (IPA, syllables, stress, US/UK, slow audio, record/replay, pitch contour, **phoneme-level scoring when an optional recogniser model is loaded**) · Listening (dictation, repetition) · Speaking check (fillers, pace, pauses, repeats, grammar via existing analyzer) · Personal profile (goals, streaks, weak sounds, recurring slips, weekly report, "next best step").

## Phase 2 (not done)
1. Run the phoneme model for real and calibrate flag thresholds on real recordings (unverified here: no network).
2. Replace the ~150-word seed lexicon with full CMUdict after licence review; generate IPA for any word.
3. Spaced "forgotten word" nudges via notifications; word-level audio from a licensed recorded source.
4. Grammar Academy: exercises generated from `recurringGrammar()` (data is collected; exercises are not built).
5. Interview/presentation role-play scoring inside the character coaches (currently prompts + single-answer check).
6. Split `site/index.html` further (Whisper and Lab are out; analyzer, characters, modes remain inline). Remove stale `public/`, root `index.html`, `dist/`.
7. Run the jsdom/Playwright suites in CI (they could not run in the authoring sandbox).

## Principles
No score without evidence. Unknown word → "unscored". No recogniser → no pronunciation score. Local storage only; online lookups only on explicit click.

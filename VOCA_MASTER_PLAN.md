# VOCA Master Plan

## Goal
Make Voca a personal English companion: discover a word → understand it → hear it → say it → use it → be corrected → remember it. Offline-first, local data, no fake intelligence.

## Done in this iteration (phase 1: learning core)
A new **Practice Lab** tab, built as small tested modules in `src/lab/` and injected by `tools/build_site.py` (existing app untouched, no rewrite).
Vocabulary (personal dictionary, SRS, active-vs-passive, forgotten words, quizzes, collections) · Pronunciation (IPA, syllables, stress, US/UK, slow audio, record/replay, pitch contour, **phoneme-level scoring when an optional recogniser model is loaded**) · Listening (dictation, repetition) · Speaking check (fillers, pace, pauses, repeats, grammar via existing analyzer) · Personal profile (goals, streaks, weak sounds, recurring slips, weekly report, "next best step").

## Remaining (honest list)
1. **Run the phoneme model for real** and tune thresholds on real recordings (never executed: no network in the authoring sandbox). Try the fp32 option if scores look erratic.
2. **Calibrate scores against human ratings** (engclaw/Mimora do; Voca's "phoneme match %" is uncalibrated and says so).
3. Verify `src/lab/lexicon.js` against CMUdict, or import CMUdict via Lab > Today (done: you supply the file).
4. Run the jsdom and Playwright suites in CI (they could not run in the authoring sandbox; the Lab's own browser tests do run).
5. Keep splitting `site/index.html` (analyzer done, byte-identical build). Characters, modes, drills remain inline.
6. APK: built and structurally verified without an SDK, but **never installed on a real device**; no launcher icon. Gradle path (CI) never built.
7. Not built on purpose: LLM "too hard/too easy" nudge and post-conversation coaching inside the Lab (the existing Speak tab has the AI partner; Lab has no LLM); fixed 1/3/7/21/60 review ladder.

## Principles
No score without evidence. Unknown word → "unscored". No recogniser → no pronunciation score. Local storage only; online lookups only on explicit click.

// Unit tests for the Practice Lab modules (src/lab/*.js). Pure logic, no browser, no network:  node --test tests/lab/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
for (const f of ['lexicon', 'srs', 'phoneme', 'speaking', 'listening', 'prosody', 'profile']) require(`../../src/lab/${f}.js`);
const L = globalThis.VocaLab;
const { phoneme: P, srs, speaking, listening, prosody } = L;
const DAY = 86400000;

// ---------------- phoneme: IPA <-> ARPAbet, syllables ----------------
test('parseIPA handles affricates, diphthongs, length marks and r-coloured vowels', () => {
  assert.deepEqual(P.parseIPA('ʧɪp').words, [['CH', 'IH', 'P']]);
  assert.deepEqual(P.parseIPA('/ˈdʒɛli/').words, [['JH', 'EH', 'L', 'IY']]);
  assert.deepEqual(P.parseIPA('ɪn ʤɛnɝəl').words, [['IH', 'N'], ['JH', 'EH', 'N', 'ER', 'AH', 'L']]);
  assert.deepEqual(P.parseIPA('ɝɹ').words, [['ER']]);
  assert.deepEqual(P.parseIPA('haʊ').words, [['HH', 'AW']]);
});
test('parseIPA reports symbols it cannot map instead of silently dropping them', () => assert.deepEqual(P.parseIPA('pɪ§').unknown, ['§']));
test('toIPA: US vs UK (rule-based approximation)', () => {
  const water = L.lexicon.get('water');
  assert.equal(P.toIPA(water, 'us'), 'wˈɔtɚ');
  assert.equal(P.toIPA(water, 'uk'), 'wˈɔːtə');
  assert.equal(P.toIPA(L.lexicon.get('think'), 'us'), 'θˈɪŋk');
});
test('syllables: counts follow vowels', () => {
  const n = (w) => P.syllables(L.lexicon.get(w)).length;
  assert.equal(n('think'), 1); assert.equal(n('water'), 2); assert.equal(n('comfortable'), 3); assert.equal(n('pronunciation'), 5); assert.equal(n('vocabulary'), 5); assert.equal(n('interview'), 3);
});
test('syllables keep stress of the nucleus', () => assert.deepEqual(P.syllables(L.lexicon.get('water')).map((s) => s.stress), [1, 0]));

// ---------------- phoneme: costs and alignment ----------------
test('cost: voicing slip is close, different place/manner/vowel is a different sound', () => {
  assert.equal(P.cost('T', 'T'), 0);
  assert.ok(P.cost('T', 'D') <= 0.4, 't/d close');
  assert.ok(P.cost('TH', 'S') > 0.4, 'th/s is a different sound');
  assert.ok(P.cost('R', 'L') > 0.4); assert.ok(P.cost('V', 'W') > 0.4); assert.ok(P.cost('IY', 'IH') > 0.4);
  assert.equal(P.cost('AA', 'AO'), 0.2, 'cot-caught merger tolerated');
  assert.equal(P.cost('AH', 'T'), 1, 'vowel vs consonant');
});
test('perfect production scores 100 and flags nothing', () => {
  const r = P.assess({ text: 'think three', producedIPA: 'θɪŋk θɹi' });
  assert.equal(r.available, true); assert.equal(r.score, 100); assert.ok(r.words.every((w) => !w.flagged));
});
test('th -> s ("sink" for "think") is found, located and reported against the right word', () => {
  const r = P.assess({ text: 'think three', producedIPA: 'sɪŋk θɹi' });
  assert.equal(r.words[0].flagged, true); assert.equal(r.words[1].flagged, false);
  const bad = r.words[0].phones.find((p) => p.status !== 'ok');
  assert.equal(bad.expected, 'TH'); assert.equal(bad.heard, 'S'); assert.ok(r.score < 100 && r.score > 60);
});
test('ship said as "sheep" is flagged (tense/lax vowel)', () => {
  const r = P.assess({ text: 'ship', producedIPA: 'ʃip' });
  assert.equal(r.words[0].flagged, true); assert.equal(r.words[0].phones.find((p) => p.status === 'wrong').expected, 'IH1');
});
test('a deleted sound is "missing"; an extra sound is counted as extra', () => {
  const miss = P.assess({ text: 'asked', producedIPA: 'æst' });                 // k dropped
  assert.ok(miss.words[0].phones.some((p) => p.status === 'missing' && p.expected === 'K'));
  const extra = P.assess({ text: 'sing', producedIPA: 'sɪŋg' });
  assert.deepEqual(extra.words[0].extra, ['G']);
});
test('alignment does not smear an error from one word into its neighbour', () => {
  const r = P.assess({ text: 'good morning', producedIPA: 'gʊd mɔɹnɪŋ' });
  assert.equal(r.score, 100);
  const r2 = P.assess({ text: 'good morning', producedIPA: 'gʊd mɔɹnɪn' });     // ng -> n
  assert.equal(r2.words[0].flagged, false); assert.equal(r2.words[1].flagged, true);
});
test('unreduced vs reduced unstressed vowels are not punished ("hello": schwa vs ʌ)', () => assert.equal(P.assess({ text: 'hello', producedIPA: 'hʌloʊ' }).score, 100));
test('HONESTY: no recogniser output -> no score', () => {
  const r = P.assess({ text: 'think' });
  assert.equal(r.available, false); assert.equal(r.reason, 'no-recogniser-output'); assert.equal(r.score, undefined);
});
test('HONESTY: words outside the lexicon are listed as unscored, never guessed', () => {
  const r = P.assess({ text: 'think blorptastic', producedIPA: 'θɪŋk' });
  assert.deepEqual(r.unscored, ['blorptastic']); assert.equal(r.words.length, 1);
  const none = P.assess({ text: 'blorptastic', producedIPA: 'blɔɹp' });
  assert.equal(none.available, false); assert.equal(none.reason, 'no-known-words');
});
test('HONESTY: empty recogniser output is reported as nothing heard', () => assert.equal(P.assess({ text: 'think', producedIPA: ' ' }).reason, 'nothing-heard'));
test('lexicon entries only use valid ARPAbet symbols', () => {
  const valid = new Set(Object.keys(P.ARPA2IPA));
  for (const w of L.lexicon.words()) for (const c of L.lexicon.get(w)) assert.ok(valid.has(P.split(c)?.p), `${w}: bad symbol ${c}`);
  for (const w of L.lexicon.words()) assert.ok(L.lexicon.get(w).some((c) => P.isVowel(P.split(c).p)), `${w}: no vowel`);
  assert.ok(L.lexicon.size >= 140);
});

// ---------------- SRS ----------------
test('SRS: correct answers lengthen the interval, a lapse resets it', () => {
  let c = srs.newCard('serendipity', 0);
  c = srs.review(c, 4, 0); assert.equal(c.interval, 1);
  c = srs.review(c, 4, DAY); assert.equal(c.interval, 3);
  c = srs.review(c, 4, 4 * DAY); assert.ok(c.interval > 3);
  const before = c.interval; c = srs.review(c, 1, 20 * DAY);
  assert.equal(c.reps, 0); assert.equal(c.lapses, 1); assert.ok(c.interval < before); assert.ok(c.ease < 2.5);
});
test('SRS: review is pure (does not mutate the input card)', () => { const c = srs.newCard('x', 0), s = JSON.stringify(c); srs.review(c, 5, 1); assert.equal(JSON.stringify(c), s); });
test('SRS: ease never drops below 1.3', () => { let c = srs.newCard('x', 0); for (let i = 0; i < 20; i++) c = srs.review(c, 0, i); assert.equal(c.ease, 1.3); });
test('passive vs active vocabulary', () => {
  let c = srs.newCard('negotiate', 0); assert.equal(srs.status(c), 'new');
  c = srs.review(c, 4, 0); assert.equal(srs.status(c), 'learning');
  c = srs.review(c, 4, DAY); assert.equal(srs.status(c), 'passive');
  c = srs.recordActiveUse(c, 2 * DAY); assert.equal(srs.status(c), 'passive');
  c = srs.recordActiveUse(c, 3 * DAY); assert.equal(srs.status(c), 'active');
});
test('forgotten-word detection: overdue, lapsing, leech', () => {
  let c = srs.newCard('w', 0); c = srs.review(c, 4, 0); c = srs.review(c, 4, DAY);        // due day 4
  assert.equal(srs.forgottenRisk(c, 4 * DAY), null);
  assert.equal(srs.forgottenRisk(c, 10 * DAY), 'overdue');
  let l = srs.newCard('leechy', 0); l = srs.review(l, 4, 0);
  for (let i = 0; i < 6; i++) { l = srs.review(l, 4, i); l = srs.review(l, 0, i); }
  assert.equal(srs.forgottenRisk(l, 100 * DAY), 'leech');
});
test('active-use detection matches inflections and multiword phrases', () => {
  const cards = ['negotiate', 'run', 'look forward to', 'cat'].map((w) => srs.newCard(w, 0));
  assert.deepEqual(srs.findActiveUse('We negotiated the deal and I am negotiating again', cards), ['negotiate']);
  assert.deepEqual(srs.findActiveUse('I look forward to it. The cats ran.', cards).sort(), ['cat', 'look forward to']);
  assert.deepEqual(srs.findActiveUse('nothing here', cards), []);
});
test('due queue is ordered by how overdue and limited', () => {
  const cs = [5, 1, 3].map((d, i) => ({ ...srs.newCard('w' + i, 0), due: d * DAY }));
  assert.deepEqual(srs.dueQueue(cs, 4 * DAY, 10).map((c) => c.id), ['w1', 'w2']);
  assert.equal(srs.dueQueue(cs, 10 * DAY, 1).length, 1);
});

// ---------------- speaking ----------------
test('fillers: counted, "like" is only a possible filler', () => {
  const f = speaking.fillers('Um, I think, uh, you know, it was like really good, um.');
  assert.equal(f.found.um, 2); assert.equal(f.found.uh, 1); assert.equal(f.found['you know'], 1); assert.equal(f.total, 4); assert.equal(f.possibleLike, 1);
});
test('pace: words per speaking minute and label', () => {
  const t = Array(150).fill('word').join(' ');
  assert.equal(speaking.analyze({ text: t, speakingSec: 60 }).wpm, 150);
  assert.equal(speaking.analyze({ text: t, speakingSec: 60 }).paceLabel, 'comfortable');
  assert.equal(speaking.analyze({ text: t, speakingSec: 30 }).paceLabel, 'fast');
  assert.equal(speaking.analyze({ text: t, speakingSec: 120 }).paceLabel, 'slow');
  assert.equal(speaking.analyze({ text: 'hi there', speakingSec: 2 }).wpm, null, 'too few words to judge pace');
});
test('repeated words and tips', () => {
  const a = speaking.analyze({ text: 'I I want to to go um um um to the the shop', speakingSec: 6, pauses: [{ start: 0, end: 2 }, { start: 3, end: 5 }] });
  assert.ok(a.repeated.length >= 3); assert.equal(a.pauses.long, 2); assert.ok(a.tips.length >= 2);
});
test('recurring mistakes need at least two occurrences', () => {
  const r = speaking.recurring([{ key: 'a/an', t: 1 }, { key: 'sv-agree', t: 2 }, { key: 'a/an', t: 3 }]);
  assert.deepEqual(r.map((x) => [x.key, x.count]), [['a/an', 2]]);
});

// ---------------- listening ----------------
test('dictation: exact, wrong word, missing word, extra word', () => {
  assert.equal(listening.compare('The cat sat.', 'the cat sat').ok, true);
  const w = listening.compare('I saw their dog', 'I saw there dog'); assert.equal(w.ok, false); assert.equal(w.ops.filter((o) => o.t === 'wrong').length, 1);
  assert.equal(listening.confusions(w.ops)[0].homophone, true);
  const m = listening.compare('one two three four', 'one three four'); assert.deepEqual(m.ops.filter((o) => o.t !== 'ok').map((o) => [o.t, o.target]), [['missing', 'two']]);
  const e = listening.compare('one two', 'one um two'); assert.deepEqual(e.ops.filter((o) => o.t !== 'ok').map((o) => [o.t, o.heard]), [['extra', 'um']]);
  assert.equal(listening.compare('hello', '').score, 0);
});
test('dictation is strict (no one-letter forgiveness)', () => assert.equal(listening.compare('through', 'thorough').ok, false));

// ---------------- prosody on synthetic audio ----------------
const tone = (hz, sec, amp = 0.3, from = hz) => { const n = Math.round(sec * 16000), a = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const f = from + (hz - from) * (i / n); ph += 2 * Math.PI * f / 16000; a[i] = amp * Math.sin(ph); } return a; };
const cat = (...p) => { const n = p.reduce((s, x) => s + x.length, 0), o = new Float32Array(n); let k = 0; for (const x of p) { o.set(x, k); k += x.length; } return o; };
test('prosody: pitch of a 200 Hz tone is measured within 3%', () => {
  const r = prosody.analyze(tone(200, 1)); assert.ok(Math.abs(r.pitch.medianHz - 200) < 6, String(r.pitch.medianHz)); assert.equal(r.pitch.monotone, true);
});
test('prosody: rising pitch is reported as rising, falling as falling', () => {
  assert.equal(prosody.analyze(tone(300, 1.2, 0.3, 150)).pitch.finalMovement, 'rising');
  assert.equal(prosody.analyze(tone(150, 1.2, 0.3, 300)).pitch.finalMovement, 'falling');
});
test('prosody: pauses between speech are found with correct length, leading/trailing silence is not a pause', () => {
  const sil = (s) => new Float32Array(Math.round(s * 16000));
  const r = prosody.analyze(cat(sil(0.5), tone(180, 1), sil(1.2), tone(180, 1), sil(0.8)));
  assert.equal(r.pauses.length, 1); assert.ok(Math.abs((r.pauses[0].end - r.pauses[0].start) - 1.2) < 0.1);
  assert.ok(Math.abs(r.speakingSec - 2.0) < 0.2, String(r.speakingSec));
});
test('prosody: silence and noise produce no pitch claim', () => { assert.equal(prosody.analyze(new Float32Array(16000)).pitch, null); });

// ---------------- profile: storage, streaks, weak sounds, reports ----------------
function clockProfile(storage) { const clk = { t: Date.UTC(2026, 0, 5, 12) }; const p = L.profile.create(storage, () => clk.t, 0); return { p, clk }; }
test('profile persists to storage and reloads', () => {
  const st = L.profile.memoryStorage(); { const { p } = clockProfile(st); p.addCard('Serendipity', { note: 'happy accident' }); }
  const { p } = clockProfile(st); assert.equal(p.card('serendipity').note, 'happy accident'); assert.equal(p.loadError(), null);
});
test('profile survives corrupt storage (keeps a copy, starts clean, does not throw)', () => {
  const st = L.profile.memoryStorage(); st.setItem(L.profile.KEY, '{not json'); const { p } = clockProfile(st);
  assert.ok(p.loadError()); assert.equal(p.cards().length, 0); p.addCard('x'); assert.equal(p.cards().length, 1);
});
test('profile survives a failing storage (quota / private mode)', () => {
  const st = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem() {} }; const { p } = clockProfile(st);
  assert.doesNotThrow(() => p.addCard('x')); assert.equal(p.card('x').id, 'x');
});
test('streak counts consecutive practice days; adding a word does not count; a missed day breaks it', () => {
  const { p, clk } = clockProfile(); p.addCard('a'); assert.equal(p.streak(), 0);
  for (let d = 0; d < 3; d++) { p.reviewCard('a', 4); clk.t += DAY; }              // days 5,6,7
  assert.equal(p.streak(), 3, 'today (day 8) empty but streak alive');
  clk.t += DAY; assert.equal(p.streak(), 0, 'a whole day missed');
});
test('today progress vs goals', () => {
  const { p } = clockProfile(); p.setGoals({ reviews: 2, practices: 1 }); p.addCard('a'); p.reviewCard('a', 4); assert.equal(p.today().done, false);
  p.reviewCard('a', 4); p.logListening(80); assert.equal(p.today().done, true);
});
test('active vocabulary is credited when saved words appear in speech', () => {
  const { p } = clockProfile(); p.addCard('negotiate'); p.reviewCard('negotiate', 4);
  assert.deepEqual(p.noteUsage('We negotiated well'), ['negotiate']); p.noteUsage('I negotiate daily'); assert.equal(p.card('negotiate').activeUses, 2); assert.equal(srs.status(p.card('negotiate')), 'active');
});
test('weak sounds need enough attempts and rank by error rate', () => {
  const { p } = clockProfile();
  for (let i = 0; i < 5; i++) p.logPronunciation(P.assess({ text: 'think', producedIPA: 'sɪŋk' }));   // th always wrong
  for (let i = 0; i < 5; i++) p.logPronunciation(P.assess({ text: 'ship', producedIPA: 'ʃɪp' }));
  const w = p.weakSounds(); assert.equal(w[0].sound, 'TH'); assert.equal(w[0].rate, 1); assert.ok(!w.some((x) => x.sound === 'SH'));
  assert.deepEqual(p.weakSounds(99), []);
});
test('logPronunciation ignores unavailable assessments (no fake data)', () => { const { p } = clockProfile(); assert.equal(p.logPronunciation({ available: false }), false); assert.equal(p.state().events.length, 0); });
test('next lesson is explained and driven by data', () => {
  const { p, clk } = clockProfile(); assert.equal(p.nextLesson().kind, 'vocabulary');
  for (let i = 0; i < 6; i++) p.addCard('w' + i); clk.t += DAY; assert.equal(p.nextLesson().kind, 'review');
  const q = clockProfile().p; q.addCard('z'); q.reviewCard('z', 4); for (let i = 0; i < 5; i++) q.logPronunciation(P.assess({ text: 'think', producedIPA: 'sɪŋk' }));
  const n = q.nextLesson(); assert.equal(n.kind, 'pronunciation'); assert.equal(n.sound, 'TH'); assert.ok(n.words.includes('think'));
});
test('weekly report summarises only the last 7 days', () => {
  const { p, clk } = clockProfile(); p.addCard('a');
  clk.t -= 10 * DAY; p.logListening(40); clk.t += 10 * DAY; p.logListening(90); p.logSpeaking(speaking.analyze({ text: Array(120).fill('hello').join(' '), speakingSec: 60 }));
  const r = p.weeklyReport(); assert.equal(r.listening.sessions, 1); assert.equal(r.listening.avgScore, 90); assert.equal(r.listening.avgScorePrev, 40); assert.equal(r.speaking.avgWpm, 120); assert.ok(r.lines.length >= 3);
});
test('export / import round-trips and rejects foreign data', () => {
  const a = clockProfile().p; a.addCard('keep'); const b = clockProfile().p; b.importJSON(a.exportJSON()); assert.ok(b.card('keep'));
  assert.throws(() => b.importJSON('{"hello":1}'), /not a Voca Lab backup/);
});

// ---------------- Grammar Academy + interview/presentation structure ----------------
require('../../src/lab/grammar.js');
const G = L.grammar;
test('grammar: fill answers accept listed variants, ignore case/punctuation, reject wrong and empty', () => {
  const it = G.items.find((x) => x.prompt.startsWith('She ___ to work'));
  assert.equal(G.check(it, 'Goes.').ok, true); assert.equal(G.check(it, 'go').ok, false); assert.equal(G.check(it, '  ').empty, true);
});
test('grammar: every item is well-formed and answers are normalised', () => {
  for (const x of G.items) { assert.ok([1, 2, 3].includes(x.level)); assert.ok(x.answers.length && x.answers.every((a) => a === G.norm(a))); if (x.type === 'fill') assert.ok(x.prompt.includes('___')); }
  assert.ok([1, 2, 3].every((l) => G.items.filter((x) => x.level === l).length >= 5));
});
test('grammar: sentence building accepts alternate orders', () => {
  const b = G.items.find((x) => x.type === 'build' && x.level === 1); assert.equal(G.check(b, 'In the morning I always drink coffee.').ok, true); assert.equal(G.check(b, 'coffee I drink').ok, false);
});
test('grammar: drills from your own mistakes, most frequent first, deduplicated', () => {
  const ex = G.fromMistakes([{ wrong: 'he go home', right: 'he goes home', why: 's', count: 1 }, { wrong: 'a lots of', right: 'a lot of', count: 4 }, { wrong: 'he go home', right: 'he goes home', count: 2 }]);
  assert.equal(ex.length, 2); assert.equal(ex[0].prompt, 'a lots of'); assert.equal(G.check(ex[0], 'A lot of.').ok, true);
});
test('grammar: difficulty rises at 80% of last 5 and falls under 50%', () => {
  const r = (l, ok) => ({ level: l, ok });
  assert.equal(G.levelFor([r(1, 1), r(1, 1), r(1, 1), r(1, 1), r(1, 1)]), 2);
  assert.equal(G.levelFor([r(1, 1), r(1, 0), r(1, 0), r(1, 0), r(1, 1)]), 1);
  assert.equal(G.levelFor([r(1, 1), r(1, 1), r(1, 1), r(1, 1), r(1, 1), r(2, 0), r(2, 0), r(2, 0), r(2, 0), r(2, 1)]), 1);
});
test('profile keeps grammar pairs and practice history', () => {
  const { p } = clockProfile(); p.logGrammar(['r1'], [{ wrong: 'he go', right: 'he goes', why: 'x' }]); p.logGrammar(['r1'], [{ wrong: 'he go', right: 'he goes', why: 'x' }]);
  assert.equal(p.mistakePairs()[0].count, 2); assert.equal(p.recurringGrammar()[0].count, 2);
  for (let i = 0; i < 5; i++) p.logGrammarPractice({ id: 'f' + i, level: 1, topic: 't' }, true); assert.equal(p.grammarLevel(), 2);
});
test('interview structure: STAR cues found and missing ones explained', () => {
  const good = 'Last year at my previous company my task was to cut costs. I decided to renegotiate contracts and I led a small team. As a result we saved 20 percent. ' + 'word '.repeat(40);
  const s = L.speaking.structure('Interview', good); assert.ok(s.passed >= 5, JSON.stringify(s.checks.filter((c) => !c.ok)));
  const bad = L.speaking.structure('Interview', 'I like teamwork.'); assert.ok(bad.checks.filter((c) => !c.ok).every((c) => c.tip)); assert.ok(bad.passed <= 2);
});
test('presentation structure: opening, signposts, summary, closing', () => {
  const s = L.speaking.structure('Presentation', "Good morning, today I'd like to talk about sales. First, costs. Next, revenue. In conclusion, we grow. Thank you.");
  assert.equal(s.passed, s.total); assert.equal(L.speaking.structure('Presentation', 'sales go up').passed, 0);
});

// ---------------- ideas from the 7 additional repos ----------------
require('../../src/lab/patterns.js'); require('../../src/lab/textvocab.js');
const ev = (type, data, t) => ({ type, data, t });
test('patterns: detected -> in focus -> improving -> mastered only by correct use in own speech', () => {
  const pr = { wrong: 'he go home', right: 'he goes home', why: 'sv' }, id = L.patterns.idOf(pr), seen = (t) => ev('grammar', { keys: ['sv'], pairs: [pr] }, t);
  assert.equal(L.patterns.build([seen(1)])[0].state, 'detected');
  assert.equal(L.patterns.build([seen(1), seen(2)])[0].state, 'in focus');
  const drilled = [seen(1), seen(2), ev('fixdrill', { id, ok: true }, 3), ev('fixdrill', { id, ok: true }, 4), ev('fixdrill', { id, ok: true }, 5)];
  assert.equal(L.patterns.build(drilled)[0].state, 'improving', 'drills alone never reach mastered');
  const used = drilled.concat([ev('correctuse', { ids: [id] }, 6), ev('correctuse', { ids: [id] }, 7)]);
  assert.equal(L.patterns.build(used)[0].state, 'mastered');
  assert.equal(L.patterns.build(used.concat([seen(9)]))[0].state, 'improving', 'seeing the mistake again after mastery re-opens it');
});
test('patterns: correct use needs the right form present and the wrong form absent', () => {
  const p = L.patterns.build([ev('grammar', { pairs: [{ wrong: 'he go home', right: 'he goes home' }] }, 1)]);
  assert.equal(L.patterns.correctUses('Today he goes home early.', p).length, 1);
  assert.equal(L.patterns.correctUses('He goes home but he go home too', p).length, 0);
  assert.equal(L.patterns.correctUses('nothing relevant', p).length, 0);
});
test('profile: drilling your own mistake and using it correctly moves the pattern', () => {
  const { p } = clockProfile(), pr = { wrong: 'a lots of', right: 'a lot of', why: 'x' };
  p.logGrammar(['x'], [pr]); p.logGrammar(['x'], [pr]); assert.equal(p.patterns()[0].state, 'in focus');
  p.logGrammarPractice({ id: 'm0', mine: true, prompt: 'a lots of', level: 0, topic: 't' }, true); assert.equal(p.patterns()[0].state, 'improving');
  assert.equal(p.noteCorrectUse('I have a lot of friends').length, 1); assert.equal(p.noteCorrectUse('a lot of work').length, 1); assert.equal(p.patterns()[0].state, 'mastered');
});
test('reformulate: applies corrections to the whole text and counts them', () => {
  const r = speaking.reformulate('He go to office yesterday and she have a lots of friends.', [{ wrong: 'go to office', right: 'went to the office' }, { wrong: 'have a lots of', right: 'has a lot of' }, { wrong: 'absent', right: 'x' }]);
  assert.equal(r.text, 'He went to the office yesterday and she has a lot of friends.'); assert.equal(r.applied, 2);
});
test('example words for a sound come from the lexicon, shortest first, excluding the target', () => {
  const ex = P.exampleWords('TH', 3, ['think']); assert.equal(ex.length, 3); assert.ok(!ex.includes('think')); assert.ok(ex.every((w) => L.lexicon.get(w).some((c) => c.startsWith('TH'))));
  assert.deepEqual(P.exampleWords('ZZ', 3), []);
});
test('drill progress: a word passes at >=80% with nothing flagged', () => {
  const { p } = clockProfile(); p.logPronunciation(P.assess({ text: 'think three', producedIPA: 'sɪŋk θɹi' }));
  assert.equal(p.wordPassed('three'), true); assert.equal(p.wordPassed('think'), false);
  assert.deepEqual(p.drillProgress(['think', 'three']), { passed: 1, total: 2, pct: 50 });
  p.logPronunciation(P.assess({ text: 'think', producedIPA: 'θɪŋk' })); assert.equal(p.wordPassed('think'), true);
});
test('text vocabulary: coverage, ready line, candidates with their sentence, names ignored', () => {
  const t = 'The tide was relentless. Soon the old man Maria walked along the shore and the tide returned. It was a relentless sea.';
  const a = L.textvocab.analyze(t, []);
  assert.ok(a.candidates.map((c) => c.word).includes('relentless')); assert.equal(a.candidates[0].word, 'relentless'); assert.equal(a.candidates[0].count, 2);
  assert.ok(!a.candidates.some((c) => c.word === 'maria'), 'mid-sentence capitalised name is not vocabulary');
  assert.match(a.candidates[0].sentence, /relentless/); assert.ok(a.coverage > 0 && a.coverage < 100);
  const b = L.textvocab.analyze(t, ['relentless', 'tide', 'shore', 'walked', 'along', 'returned', 'sea', 'soon', 'old', 'man']); assert.ok(b.coverage > a.coverage); assert.equal(b.ready, true);
});
test('text vocabulary: empty text is safe', () => { const a = L.textvocab.analyze('', []); assert.equal(a.tokens, 0); assert.equal(a.coverage, 0); assert.equal(a.ready, false); });
test('CMUdict import: parses, skips variants/bad lines, never overwrites, makes words scoreable', () => {
  const r = L.lexicon.load(';;; comment\nZEBRA  Z IY1 B R AH0\nZEBRA(2)  Z EH1 B R AH0\nthink  X X\nBADLINE\nthink  TH IH1 NG K\nquokka  K W AA1 K AH0\n');
  assert.equal(r.added, 2); assert.equal(r.skipped, 2); assert.deepEqual(L.lexicon.get('zebra'), ['Z', 'IY1', 'B', 'R', 'AH0']); assert.equal(L.lexicon.get('think')[0], 'TH', 'seed entry kept');
  assert.equal(P.assess({ text: 'quokka', producedIPA: 'kwɑkə' }).score, 100);
});

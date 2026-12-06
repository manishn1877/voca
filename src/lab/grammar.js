/* VocaLab.grammar - Grammar Academy: graded exercises (tenses, sentence building) + drills made from YOUR own corrections.
   Answers are checked by normalised comparison against accepted answers; nothing is "AI-judged". */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {};
  var norm = function (s) { return String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?;:]/g, ' ').replace(/\s+/g, ' ').trim(); };
  /* level 1 easy .. 3 hard. blank "___" ; answers = accepted fills */
  var FILL = [
    [1, 'present simple', 'She ___ to work by bus every day.', ['goes'], 'Third person singular adds -s/-es.'],
    [1, 'present simple', 'They ___ coffee in the morning.', ['drink'], 'Plural subject: no -s.'],
    [1, 'present continuous', 'Look! The baby ___ .', ['is sleeping', "'s sleeping"], 'Happening now: am/is/are + -ing.'],
    [1, 'past simple', 'We ___ a film last night.', ['watched', 'saw'], 'Finished time in the past: past simple.'],
    [1, 'past simple', 'He ___ to Paris in 2019.', ['went', 'moved', 'travelled', 'traveled'], 'Irregular: go → went.'],
    [1, 'articles', 'I saw ___ elephant at the zoo.', ['an'], 'Use "an" before a vowel sound.'],
    [1, 'future', 'Look at those clouds. It ___ rain.', ['is going to', "'s going to"], 'Evidence now → going to.'],
    [2, 'present perfect', 'I ___ here since 2020.', ['have lived', "'ve lived", 'have worked', "'ve worked", 'have been', "'ve been"], '"since" + a point in time → present perfect.'],
    [2, 'present perfect', 'She has ___ the report already.', ['finished', 'written', 'sent', 'read'], 'has/have + past participle.'],
    [2, 'past continuous', 'When he called, I ___ dinner.', ['was cooking', 'was making', 'was having', 'was eating'], 'Action in progress when another happened.'],
    [2, 'past perfect', 'When we arrived, the film ___ already started.', ['had'], 'Earlier past action: had + past participle.'],
    [2, 'first conditional', 'If it rains tomorrow, we ___ at home.', ['will stay', "'ll stay", 'will be', "'ll be"], 'if + present, will + base verb.'],
    [2, 'prepositions', 'The meeting is ___ Monday at 9.', ['on'], 'on + day, at + time, in + month.'],
    [2, 'countable', 'There are too ___ people in the room.', ['many'], 'many + countable; much + uncountable.'],
    [2, 'reported speech', 'She said that she ___ tired.', ['was', 'felt'], 'Backshift: am → was.'],
    [3, 'second conditional', 'If I ___ more time, I would learn Japanese.', ['had'], 'Unreal present: if + past simple, would + base.'],
    [3, 'third conditional', 'If she had studied, she ___ passed.', ['would have'], 'if + past perfect, would have + participle.'],
    [3, 'passive', 'The bridge ___ built in 1890.', ['was'], 'Passive past: was/were + participle.'],
    [3, 'future perfect', 'By next June, I ___ finished my degree.', ['will have'], 'Done before a future time: will have + participle.'],
    [3, 'wish', 'I wish I ___ taller.', ['were', 'was'], 'Wish about the present: past form.'],
    [3, 'relative clause', 'The woman ___ lives next door is a doctor.', ['who', 'that'], 'who/that for people.'],
    [3, 'gerund / infinitive', 'She suggested ___ earlier.', ['leaving', 'going', 'starting', 'meeting'], '"suggest" + -ing.']
  ].map(function (r, i) { return { id: 'f' + i, type: 'fill', level: r[0], topic: r[1], prompt: r[2], answers: r[3].map(norm), hint: r[4] }; });
  /* sentence building: words are shuffled in the UI; target + alternates */
  var BUILD = [
    [1, 'word order', 'always I coffee drink in the morning', ['i always drink coffee in the morning', 'in the morning i always drink coffee']],
    [1, 'questions', 'you where do live', ['where do you live']],
    [2, 'present perfect', 'never she has Spain visited', ['she has never visited spain']],
    [2, 'indirect question', 'know the station is where you do', ['do you know where the station is']],
    [3, 'conditional', 'would I if had I time more learn would', ['if i had more time i would learn']]
  ].map(function (r, i) { return { id: 'b' + i, type: 'build', level: r[0], topic: r[1], prompt: r[2], answers: r[3].map(norm), hint: 'Start with the subject (or a question word) and keep verb order natural.' }; });
  var ALL = FILL.concat(BUILD);

  function check(item, answer) {
    var a = norm(answer); if (!a) return { ok: false, empty: true };
    if (item.type === 'fill') a = a.replace(/^___\s*/, '');
    var ok = item.answers.indexOf(a) >= 0;
    if (!ok && item.type === 'build') ok = item.answers.some(function (t) { return t === a; });
    if (!ok && item.type === 'fix') ok = item.answers.indexOf(a) >= 0;
    return { ok: ok, expected: item.answers[0] };
  }
  /* exercises from the learner's own corrections: [{wrong,right,why,count}] -> fix items, most frequent first */
  function fromMistakes(pairs, limit) {
    var seen = {}, out = [];
    (pairs || []).slice().sort(function (a, b) { return (b.count || 1) - (a.count || 1) || (b.t || 0) - (a.t || 0); }).forEach(function (p) {
      var key = norm(p.wrong) + '>' + norm(p.right); if (!p.wrong || !p.right || seen[key]) return; seen[key] = 1;
      out.push({ id: 'm' + out.length + ':' + key.slice(0, 40), type: 'fix', level: 0, topic: 'your own mistake', prompt: p.wrong, answers: [norm(p.right)], hint: p.why || 'Correct the phrase.', mine: true });
    });
    return out.slice(0, limit || 10);
  }
  /* difficulty adapts: up after >=80% of the last 5 at this level, down below 50% */
  function levelFor(results) {
    var lvl = 1; (results || []).forEach(function (r, i, all) { /* replay history oldest->newest */
      var recent = all.slice(Math.max(0, i - 4), i + 1).filter(function (x) { return x.level === lvl; });
      if (recent.length >= 5) { var acc = recent.filter(function (x) { return x.ok; }).length / recent.length; if (acc >= 0.8 && lvl < 3) lvl++; else if (acc < 0.5 && lvl > 1) lvl--; }
    });
    return lvl;
  }
  function pick(level, doneIds, n) {
    var pool = ALL.filter(function (x) { return x.level === level; }), fresh = pool.filter(function (x) { return (doneIds || []).indexOf(x.id) < 0; });
    return (fresh.length >= (n || 1) ? fresh : pool).slice(0, n || 5);
  }
  L.grammar = { norm: norm, items: ALL, check: check, fromMistakes: fromMistakes, levelFor: levelFor, pick: pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

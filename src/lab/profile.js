/* VocaLab.profile - the learner's local data: saved words, practice events, goals; streaks, weak sounds, weekly report,
   and the "what should I practise next" chooser. Everything lives in ONE versioned JSON document in localStorage
   (key voca.lab.v1). Nothing is sent anywhere. Export/import is plain JSON. */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {}, KEY = 'voca.lab.v1', DAY = 86400000, MAX_EVENTS = 5000;

  function memoryStorage() { var m = {}; return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } }; }
  function blank(now) { return { v: 1, created: now, cards: {}, events: [], goals: { reviews: 10, practices: 3 }, prefs: { variant: 'us' } }; }

  function create(storage, clock, tzOffsetMin) {
    storage = storage || memoryStorage(); clock = clock || Date.now; tzOffsetMin = tzOffsetMin == null ? -new Date().getTimezoneOffset() : tzOffsetMin;
    var S = null, loadError = null;
    function load() {
      try { var raw = storage.getItem(KEY); S = raw ? JSON.parse(raw) : blank(clock()); if (!S || S.v !== 1 || typeof S.cards !== 'object' || !Array.isArray(S.events)) throw new Error('unrecognised data format'); }
      catch (e) { loadError = e.message || String(e); try { storage.setItem(KEY + '.corrupt.' + clock(), storage.getItem(KEY) || ''); } catch (x) { /* ignore */ } S = blank(clock()); }
    }
    function save() { try { storage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { return false; } }   /* quota/private mode: report, never throw */
    load();

    var dayKey = function (t) { return Math.floor((t + tzOffsetMin * 60000) / DAY); };
    function log(type, data) { S.events.push({ t: clock(), type: type, data: data || {} }); if (S.events.length > MAX_EVENTS) S.events.splice(0, S.events.length - MAX_EVENTS); return save(); }
    var srs = L.srs;

    var api = {
      loadError: function () { return loadError; },
      state: function () { return S; },
      cards: function () { return Object.keys(S.cards).map(function (k) { return S.cards[k]; }); },
      card: function (w) { return S.cards[String(w).toLowerCase().trim()] || null; },
      addCard: function (word, extra) {
        var id = String(word || '').toLowerCase().trim(); if (!id) return null;
        if (S.cards[id]) { Object.keys(extra || {}).forEach(function (k) { if (extra[k] != null && extra[k] !== '') S.cards[id][k] = extra[k]; }); save(); return S.cards[id]; }
        S.cards[id] = srs.newCard(word, clock(), extra); log('add', { id: id }); return S.cards[id];
      },
      removeCard: function (word) { delete S.cards[String(word).toLowerCase().trim()]; return save(); },
      reviewCard: function (word, q) { var c = api.card(word); if (!c) return null; S.cards[c.id] = srs.review(c, q, clock()); log('review', { id: c.id, q: q }); return S.cards[c.id]; },
      /* learner used saved words in their own speech/writing -> counts toward ACTIVE vocabulary */
      noteUsage: function (text) {
        var ids = srs.findActiveUse(text, api.cards()); ids.forEach(function (id) { S.cards[id] = srs.recordActiveUse(S.cards[id], clock()); });
        if (ids.length) log('active', { ids: ids }); return ids;
      },
      due: function (limit) { return srs.dueQueue(api.cards(), clock(), limit); },
      logPronunciation: function (assessment) {
        if (!assessment || !assessment.available) return false;
        var phones = []; assessment.words.forEach(function (w) { w.phones.forEach(function (p) { phones.push({ e: p.expected.replace(/[012]$/, ''), s: p.status }); }); });
        return log('pron', { score: assessment.score, words: assessment.words.map(function (w) { return { w: w.word, s: w.score, f: w.flagged }; }), phones: phones });
      },
      logSpeaking: function (a) { return log('speak', { wpm: a.wpm, fillers: a.fillers.total, perHundred: a.fillers.perHundred, words: a.wordCount, longPauses: a.pauses.long }); },
      logListening: function (score, kind) { return log('listen', { score: score, kind: kind || 'dictation' }); },
      logGrammar: function (ruleKeys, pairs) { return (ruleKeys || []).length ? log('grammar', { keys: ruleKeys, pairs: (pairs || []).slice(0, 10) }) : true; },
      logGrammarPractice: function (item, ok) {
        if (item.mine) { var pt = api.patterns().filter(function (x) { return L.patterns.norm(x.wrong) === L.patterns.norm(item.prompt); })[0]; if (pt) log('fixdrill', { id: pt.id, ok: !!ok }); }
        return log('gpractice', { id: item.id, level: item.level, ok: !!ok, topic: item.topic });
      },
      patterns: function () { return L.patterns.build(S.events); },
      noteCorrectUse: function (text) { var ids = L.patterns.correctUses(text, api.patterns()); if (ids.length) log('correctuse', { ids: ids }); return ids; },
      /* a word counts as "passed" when its latest scored attempt is >=80% with nothing flagged (own threshold, uncalibrated) */
      wordPassed: function (w) { var last = null; S.events.forEach(function (e) { if (e.type === 'pron') e.data.words.forEach(function (x) { if (x.w === w) last = x; }); }); return !!last && last.s >= 80 && !last.f; },
      drillProgress: function (words) { var p = words.filter(api.wordPassed).length; return { passed: p, total: words.length, pct: words.length ? Math.round(100 * p / words.length) : 0 }; },
      grammarResults: function () { return S.events.filter(function (e) { return e.type === 'gpractice'; }).map(function (e) { return e.data; }); },
      grammarLevel: function () { return L.grammar.levelFor(api.grammarResults()); },
      mistakePairs: function () { var m = {}; S.events.forEach(function (e) { if (e.type === 'grammar') (e.data.pairs || []).forEach(function (p) { var k = p.wrong + '>' + p.right, x = m[k] || (m[k] = { wrong: p.wrong, right: p.right, why: p.why, count: 0, t: 0 }); x.count++; x.t = Math.max(x.t, e.t); }); }); return Object.keys(m).map(function (k) { return m[k]; }); },

      dayKey: dayKey,
      streak: function () {
        var days = {}; S.events.forEach(function (e) { if (e.type !== 'add') days[dayKey(e.t)] = 1; });
        var d = dayKey(clock()), n = 0; if (!days[d]) d--;                 /* today empty? a streak is still alive until the day ends */
        while (days[d]) { n++; d--; } return n;
      },
      today: function () {
        var d = dayKey(clock()), r = 0, p = 0; S.events.forEach(function (e) { if (dayKey(e.t) !== d) return; if (e.type === 'review') r++; else if (e.type !== 'add' && e.type !== 'active') p++; });
        return { reviews: r, practices: p, goalReviews: S.goals.reviews, goalPractices: S.goals.practices, done: r >= S.goals.reviews && p >= S.goals.practices };
      },
      setGoals: function (g2) { S.goals = { reviews: Math.max(0, g2.reviews | 0), practices: Math.max(0, g2.practices | 0) }; return save(); },
      setVariant: function (v) { S.prefs.variant = v === 'uk' ? 'uk' : 'us'; return save(); },

      /* sounds you get wrong most (needs >= minAttempts attempts so one slip does not label a sound "weak") */
      weakSounds: function (minAttempts) {
        var m = {}; S.events.forEach(function (e) { if (e.type !== 'pron') return; e.data.phones.forEach(function (p) { var x = m[p.e] || (m[p.e] = { sound: p.e, attempts: 0, errors: 0 }); x.attempts++; x.errors += p.s === 'wrong' || p.s === 'missing' ? 1 : p.s === 'close' ? 0.5 : 0; }); });
        return Object.keys(m).map(function (k) { var x = m[k]; x.rate = x.errors / x.attempts; return x; }).filter(function (x) { return x.attempts >= (minAttempts || 4) && x.errors > 0; }).sort(function (a, b) { return b.rate - a.rate || b.attempts - a.attempts; });
      },
      recurringGrammar: function () { var ev = []; S.events.forEach(function (e) { if (e.type === 'grammar') e.data.keys.forEach(function (k) { ev.push({ key: k, t: e.t }); }); }); return L.speaking.recurring(ev, 2); },

      weeklyReport: function () {
        var now = clock(), a = now - 7 * DAY, b = now - 14 * DAY;
        var cur = S.events.filter(function (e) { return e.t > a; }), prev = S.events.filter(function (e) { return e.t > b && e.t <= a; });
        var avg = function (evs, type, f) { var v = evs.filter(function (e) { return e.type === type && e.data[f] != null; }).map(function (e) { return e.data[f]; }); return v.length ? Math.round(v.reduce(function (x, y) { return x + y; }, 0) / v.length * 10) / 10 : null; };
        var cnt = function (evs, type) { return evs.filter(function (e) { return e.type === type; }).length; };
        var days = {}; cur.forEach(function (e) { if (e.type !== 'add') days[dayKey(e.t)] = 1; });
        var sum = srs.summary(api.cards(), now);
        var r = { from: a, to: now, activeDays: Object.keys(days).length, streak: api.streak(), reviews: cnt(cur, 'review'), reviewsPrev: cnt(prev, 'review'), newWords: cnt(cur, 'add'),
          pronunciation: { sessions: cnt(cur, 'pron'), avgScore: avg(cur, 'pron', 'score'), avgScorePrev: avg(prev, 'pron', 'score') },
          speaking: { sessions: cnt(cur, 'speak'), avgWpm: avg(cur, 'speak', 'wpm'), avgFillersPer100: avg(cur, 'speak', 'perHundred'), avgFillersPer100Prev: avg(prev, 'speak', 'perHundred') },
          listening: { sessions: cnt(cur, 'listen'), avgScore: avg(cur, 'listen', 'score'), avgScorePrev: avg(prev, 'listen', 'score') },
          vocabulary: sum, weakSounds: api.weakSounds().slice(0, 3), recurringGrammar: api.recurringGrammar().slice(0, 3), lines: [] };
        var ln = r.lines;
        ln.push('Practised on ' + r.activeDays + ' of the last 7 days; current streak ' + r.streak + '.');
        ln.push('Vocabulary: ' + sum.total + ' words saved (' + sum.active + ' used actively, ' + sum.passive + ' only recognised), ' + sum.due + ' due now, ' + r.reviews + ' reviews this week' + (prev.length ? ' (' + r.reviewsPrev + ' the week before)' : '') + '.');
        if (r.pronunciation.sessions) ln.push('Pronunciation: ' + r.pronunciation.sessions + ' scored attempts, average phoneme match ' + r.pronunciation.avgScore + '%.');
        if (r.weakSounds.length) ln.push('Weakest sounds: ' + r.weakSounds.map(function (w) { return '/' + (L.phoneme.ARPA2IPA[w.sound] || w.sound) + '/ (' + Math.round(w.rate * 100) + '% off)'; }).join(', ') + '.');
        if (r.speaking.sessions) ln.push('Speaking: ' + r.speaking.sessions + ' sessions, ' + (r.speaking.avgWpm != null ? r.speaking.avgWpm + ' wpm, ' : '') + r.speaking.avgFillersPer100 + ' fillers per 100 words.');
        if (r.listening.sessions) ln.push('Listening: ' + r.listening.sessions + ' exercises, average ' + r.listening.avgScore + '%.');
        if (r.recurringGrammar.length) ln.push('Recurring grammar slips: ' + r.recurringGrammar.map(function (x) { return x.key + ' x' + x.count; }).join(', ') + '.');
        if (!cur.length) ln.push('No practice recorded in the last 7 days.');
        return r;
      },
      /* adaptive suggestion: what to do NEXT, with the reason (never random) */
      nextLesson: function () {
        var now = clock(), due = api.due(1000), sum = srs.summary(api.cards(), now);
        if (due.length >= 5) return { kind: 'review', reason: due.length + ' saved words are due for review.' };
        if (sum.atRisk.length) return { kind: 'review', reason: sum.atRisk.length + ' word(s) you used to know are slipping away: ' + sum.atRisk.slice(0, 3).map(function (x) { return x.id; }).join(', ') + '.' };
        var ws = api.weakSounds(); if (ws.length && L.lexicon) {
          var s = ws[0].sound, words = L.lexicon.words().filter(function (w) { return L.lexicon.get(w).some(function (c) { return c.replace(/[012]$/, '') === s; }); });
          return { kind: 'pronunciation', sound: s, words: words.slice(0, 6), reason: 'Your most frequent trouble sound is /' + (L.phoneme.ARPA2IPA[s] || s) + '/ (' + Math.round(ws[0].rate * 100) + '% off over ' + ws[0].attempts + ' tries).' };
        }
        var rg = api.recurringGrammar(); if (rg.length) return { kind: 'grammar', key: rg[0].key, reason: 'The slip "' + rg[0].key + '" has come up ' + rg[0].count + ' times.' };
        if (due.length) return { kind: 'review', reason: due.length + ' word(s) due.' };
        if (!api.cards().length) return { kind: 'vocabulary', reason: 'Start by saving a few words you want to own.' };
        return { kind: 'speaking', reason: 'Nothing is overdue. Speak for a minute about your day and check your pace and fillers.' };
      },
      exportJSON: function () { return JSON.stringify(S, null, 1); },
      importJSON: function (txt) { var d = JSON.parse(txt); if (!d || d.v !== 1 || typeof d.cards !== 'object' || !Array.isArray(d.events)) throw new Error('This is not a Voca Lab backup.'); S = d; return save(); },
      reset: function () { S = blank(clock()); return save(); }
    };
    return api;
  }
  L.profile = { create: create, memoryStorage: memoryStorage, KEY: KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

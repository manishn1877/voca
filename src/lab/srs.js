/* VocaLab.srs - spaced repetition (SM-2 variant), forgotten-word detection, passive vs active vocabulary.
   Time is always passed in (ms) so everything is deterministic and testable. Intervals are in days (floats allowed). */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {};
  var DAY = 86400000;

  function newCard(word, now, extra) {
    var c = { id: String(word).toLowerCase().trim(), word: String(word).trim(), ease: 2.5, interval: 0, reps: 0, lapses: 0, due: now, last: null, added: now,
      passiveSeen: 0, activeUses: 0, lastActive: null, level: null, tags: [], note: '', history: [] };
    if (extra) for (var k in extra) c[k] = extra[k];
    return c;
  }
  /** q: 0 blackout, 1 wrong, 2 wrong-but-familiar, 3 correct hard, 4 correct, 5 easy. Returns a NEW card. */
  function review(card, q, now) {
    q = Math.max(0, Math.min(5, Math.round(q)));
    var c = JSON.parse(JSON.stringify(card));
    c.last = now; c.passiveSeen++;
    c.history.push({ t: now, q: q }); if (c.history.length > 30) c.history.shift();
    if (q < 3) { c.lapses += c.reps > 0 ? 1 : 0; c.reps = 0; c.interval = q === 0 ? 0.01 : 0.25; c.ease = Math.max(1.3, c.ease - 0.2); }
    else {
      c.reps++;
      c.interval = c.reps === 1 ? 1 : c.reps === 2 ? 3 : Math.round(c.interval * c.ease * 10) / 10;
      if (q === 3) c.interval = Math.max(1, c.interval * 0.85);
      if (q === 5) c.interval = c.interval * 1.3;
      c.ease = Math.max(1.3, c.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    }
    c.due = now + c.interval * DAY;
    return c;
  }
  function recordActiveUse(card, now) { var c = JSON.parse(JSON.stringify(card)); c.activeUses++; c.lastActive = now; return c; }

  /** 'new' (never reviewed) | 'learning' | 'passive' (recognised, never used in own speech/writing) | 'active' (used >= 2 times) */
  function status(card) {
    if (card.last == null) return 'new';
    if (card.activeUses >= 2) return 'active';
    if (card.reps >= 2) return 'passive';
    return 'learning';
  }
  /** Word the learner used to know but is probably losing: overdue by more than its own interval, or repeatedly lapsing. */
  function forgottenRisk(card, now) {
    if (card.last == null) return null;
    var overdueDays = (now - card.due) / DAY;
    if (card.lapses >= 3 && card.ease <= 1.7) return 'leech';
    if (card.reps >= 2 && overdueDays > Math.max(2, card.interval)) return 'overdue';
    if (card.lapses >= 2 && overdueDays > 0) return 'lapsing';
    return null;
  }
  function dueQueue(cards, now, limit) {
    return cards.filter(function (c) { return c.due <= now; }).sort(function (a, b) { return a.due - b.due; }).slice(0, limit || 20);
  }
  /* crude English stemmer, enough to match "negotiated"/"negotiating"/"negotiates" to "negotiate" */
  function stem(w) {
    w = w.toLowerCase();
    if (w.length > 3) w = w.replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '');
    if (w.length > 3 && /(.)\1$/.test(w)) w = w.slice(0, -1);
    return w.replace(/e$/, '');
  }
  /** Which saved words did the learner actually use in this text? Returns [card ids]. */
  function findActiveUse(text, cards) {
    var toks = String(text || '').toLowerCase().replace(/[^a-z'\s-]/g, ' ').split(/\s+/).filter(Boolean), stems = {};
    toks.forEach(function (t) { stems[stem(t)] = 1; });
    return cards.filter(function (c) { return c.word.indexOf(' ') < 0 ? stems[stem(c.id)] : String(text).toLowerCase().indexOf(c.id) >= 0; }).map(function (c) { return c.id; });
  }
  function summary(cards, now) {
    var s = { total: cards.length, due: 0, new: 0, learning: 0, passive: 0, active: 0, atRisk: [] };
    cards.forEach(function (c) { s[status(c)]++; if (c.due <= now) s.due++; var r = forgottenRisk(c, now); if (r) s.atRisk.push({ id: c.id, why: r }); });
    return s;
  }
  L.srs = { DAY: DAY, newCard: newCard, review: review, recordActiveUse: recordActiveUse, status: status, forgottenRisk: forgottenRisk, dueQueue: dueQueue, findActiveUse: findActiveUse, stem: stem, summary: summary };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

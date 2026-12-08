/* VocaLab.patterns - mistake "memory" with a lifecycle (idea from Ogmios, AGPL: ideas only, no code):
   detected -> in focus -> improving -> mastered. "Mastered" requires using the correct form in your OWN speech/writing
   after the last time the mistake was seen; passing a drill alone only reaches "improving". */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {};
  var norm = function (s) { return String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9'\s]/g, ' ').replace(/\s+/g, ' ').trim(); };
  var idOf = function (p) { return norm(p.wrong) + ' > ' + norm(p.right); };
  /** events: profile events. -> [{id, wrong, right, why, seen, drills, uses, state, last}] */
  function build(events) {
    var m = {};
    var P = function (id, p) { return m[id] || (m[id] = { id: id, wrong: p && p.wrong, right: p && p.right, why: p && p.why, seen: 0, drills: 0, uses: 0, lastSeen: -1, lastUse: -1 }); };
    (events || []).forEach(function (e, ix) {
      if (e.type === 'grammar') (e.data.pairs || []).forEach(function (p) { if (!p.wrong || !p.right) return; var x = P(idOf(p), p); x.seen++; x.lastSeen = ix; });
      else if (e.type === 'fixdrill' && m[e.data.id] && e.data.ok) { m[e.data.id].drills++; }
      else if (e.type === 'correctuse') (e.data.ids || []).forEach(function (id) { if (m[id]) { m[id].uses++; m[id].lastUse = ix; } });
    });
    return Object.keys(m).map(function (k) {
      var x = m[k]; x.state = x.uses >= 2 && x.lastUse > x.lastSeen ? 'mastered' : (x.uses >= 1 || x.drills >= 1) ? 'improving' : x.seen >= 2 ? 'in focus' : 'detected';
      return x;
    }).sort(function (a, b) { var o = { 'in focus': 0, detected: 1, improving: 2, mastered: 3 }; return o[a.state] - o[b.state] || b.seen - a.seen; });
  }
  /** Which open patterns did this text get right? Right form present and the wrong form absent. */
  function correctUses(text, patterns) {
    var t = ' ' + norm(text) + ' ';
    return patterns.filter(function (p) { return p.state !== 'mastered' && norm(p.right).length >= 3 && t.indexOf(' ' + norm(p.right) + ' ') >= 0 && t.indexOf(' ' + norm(p.wrong) + ' ') < 0; }).map(function (p) { return p.id; });
  }
  L.patterns = { build: build, correctUses: correctUses, idOf: idOf, norm: norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

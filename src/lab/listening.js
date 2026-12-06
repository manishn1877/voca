/* VocaLab.listening - dictation / sentence-repetition scoring by word alignment (edit distance on words).
   Strict by design: no "one-letter slips are fine" forgiveness (unlike Solo reading, see docs/AUDIT.md #9). */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {};
  var norm = function (t) { return String(t || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9'\s-]/g, ' ').split(/\s+/).filter(Boolean); };
  /** compare(target, typedOrHeard) -> {score, ok, ops:[{t:'ok'|'wrong'|'missing'|'extra', target, heard}]} */
  function compare(target, heard) {
    var a = norm(target), b = norm(heard), n = a.length, m = b.length, D = [], i, j;
    for (i = 0; i <= n; i++) { D.push(new Array(m + 1).fill(0)); D[i][0] = i; }
    for (j = 0; j <= m; j++) D[0][j] = j;
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + 1);
    var ops = []; i = n; j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) { ops.push(a[i - 1] === b[j - 1] ? { t: 'ok', target: a[i - 1], heard: b[j - 1] } : { t: 'wrong', target: a[i - 1], heard: b[j - 1] }); i--; j--; }
      else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { ops.push({ t: 'missing', target: a[i - 1], heard: null }); i--; }
      else { ops.push({ t: 'extra', target: null, heard: b[j - 1] }); j--; }
    }
    ops.reverse();
    var good = ops.filter(function (o) { return o.t === 'ok'; }).length;
    return { score: n ? Math.max(0, Math.round(100 * (1 - D[n][m] / Math.max(n, m)))) : 0, ok: n > 0 && D[n][m] === 0, ops: ops, words: n, correct: good };
  }
  /** Common listening confusions worth flagging when a wrong word is a near-homophone of the target. */
  var HOMOPHONES = [['their', 'there', "they're"], ['to', 'too', 'two'], ['your', "you're"], ['its', "it's"], ['hear', 'here'], ['write', 'right'], ['know', 'no'], ['weather', 'whether'], ['then', 'than'], ['accept', 'except'], ['affect', 'effect']];
  function confusions(ops) {
    return ops.filter(function (o) { return o.t === 'wrong'; }).map(function (o) {
      var h = HOMOPHONES.filter(function (set) { return set.indexOf(o.target) >= 0 && set.indexOf(o.heard) >= 0; })[0];
      return { target: o.target, heard: o.heard, homophone: !!h };
    });
  }
  L.listening = { norm: norm, compare: compare, confusions: confusions };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

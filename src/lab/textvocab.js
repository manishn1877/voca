/* VocaLab.textvocab - vocabulary from YOUR own text (article, book chapter, email): how much of it you already know,
   which words to learn first (with the sentence they appeared in), and whether it is ready to read.
   Idea from LangTutor / Ogmios (comprehensible input, per-chapter readiness); independent implementation.
   "Known" = very common words + words you have learned (reviewed successfully twice). The 95% line is the commonly cited
   rule of thumb for comfortable reading, offered as guidance, not a measured fact about you. */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {};
  var COMMON = ('the be to of and a in that have i it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is are was were been has had did does am been being said made went got saw').split(/\s+/);
  var STEM = function (w) { return L.srs ? L.srs.stem(w) : w; };
  var commonStems = null;
  function sentences(t) { return String(t || '').replace(/\s+/g, ' ').match(/[^.!?]+[.!?]*/g) || []; }
  /** analyze(text, knownWords[]) */
  function analyze(text, knownWords) {
    if (!commonStems) { commonStems = {}; COMMON.forEach(function (w) { commonStems[STEM(w)] = 1; commonStems[w] = 1; }); }
    var known = {}; (knownWords || []).forEach(function (w) { known[STEM(String(w).toLowerCase())] = 1; known[String(w).toLowerCase()] = 1; });
    var sents = sentences(text), tokens = 0, knownTok = 0, types = {};
    sents.forEach(function (s) {
      var ws = s.match(/[A-Za-z][A-Za-z'’-]*/g) || [];
      ws.forEach(function (raw, i) {
        var w = raw.toLowerCase().replace(/[’']s$/, '').replace(/['’-]+$/, ''); if (w.length < 1) return;
        tokens++;
        var isName = i > 0 && /^[A-Z]/.test(raw) && raw !== 'I';                /* mid-sentence capital = probably a name: not counted as vocabulary */
        var st = STEM(w), isKnown = commonStems[w] || commonStems[st] || known[w] || known[st] || w.length <= 2 || isName;
        if (isKnown) { knownTok++; return; }
        var t = types[w] || (types[w] = { word: w, count: 0, sentence: s.trim().slice(0, 220) }); t.count++;
      });
    });
    var cands = Object.keys(types).map(function (k) { return types[k]; }).sort(function (a, b) { return b.count - a.count || b.word.length - a.word.length || (a.word < b.word ? -1 : 1); });
    var cov = tokens ? knownTok / tokens : 0;
    return { tokens: tokens, knownTokens: knownTok, coverage: Math.round(cov * 1000) / 10, ready: cov >= 0.95, candidates: cands, unknownTypes: cands.length };
  }
  L.textvocab = { analyze: analyze, sentences: sentences, COMMON: COMMON };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

/* VocaLab.phoneme - phoneme tables, IPA<->ARPAbet, syllables, and phoneme-sequence alignment.
   WHAT THIS IS: a deterministic comparison of two phoneme sequences (expected vs. produced).
   WHAT THIS IS NOT: a recogniser. The "produced" sequence must come from a phoneme recogniser that listened to the audio
   (see phonerec.js). Feeding it an ASR *transcript* converted to phonemes is NOT a pronunciation assessment, so assess()
   refuses to run without produced phonemes. Idea of partial costs for near-miss sounds and of reporting a word only when
   enough of its sounds are off follows OpenPronounce (MIT); this implementation is independent. */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {};

  var ARPA2IPA = { AA: 'ɑ', AE: 'æ', AH: 'ʌ', AO: 'ɔ', AW: 'aʊ', AY: 'aɪ', B: 'b', CH: 'tʃ', D: 'd', DH: 'ð', EH: 'ɛ', ER: 'ɝ', EY: 'eɪ', F: 'f', G: 'ɡ', HH: 'h', IH: 'ɪ', IY: 'i', JH: 'dʒ', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', OW: 'oʊ', OY: 'ɔɪ', P: 'p', R: 'ɹ', S: 's', SH: 'ʃ', T: 't', TH: 'θ', UH: 'ʊ', UW: 'u', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ' };
  var VOWELS = { AA: 1, AE: 1, AH: 1, AO: 1, AW: 1, AY: 1, EH: 1, ER: 1, EY: 1, IH: 1, IY: 1, OW: 1, OY: 1, UH: 1, UW: 1 };
  var isVowel = function (p) { return !!VOWELS[p]; };

  /* IPA -> ARPAbet, longest match first. Handles the TIMIT-derived inventory (ʤ ʧ ɝ ɚ ɾ) and espeak-style output. */
  var IPA_TOKENS = [
    ['tʃ', 'CH'], ['ʧ', 'CH'], ['dʒ', 'JH'], ['ʤ', 'JH'], ['aɪ', 'AY'], ['aʊ', 'AW'], ['eɪ', 'EY'], ['oʊ', 'OW'], ['əʊ', 'OW'], ['ɔɪ', 'OY'],
    ['ɝ', 'ER'], ['ɚ', 'ER'], ['ɜ', 'ER'], ['ɑ', 'AA'], ['ɒ', 'AA'], ['æ', 'AE'], ['ʌ', 'AH'], ['ə', 'AH'], ['ɐ', 'AH'], ['ɔ', 'AO'], ['ɛ', 'EH'], ['e', 'EH'],
    ['ɪ', 'IH'], ['i', 'IY'], ['ʊ', 'UH'], ['u', 'UW'], ['o', 'OW'], ['a', 'AA'],
    ['b', 'B'], ['d', 'D'], ['ð', 'DH'], ['f', 'F'], ['ɡ', 'G'], ['g', 'G'], ['h', 'HH'], ['k', 'K'], ['l', 'L'], ['m', 'M'], ['n', 'N'], ['ŋ', 'NG'],
    ['p', 'P'], ['ɹ', 'R'], ['r', 'R'], ['s', 'S'], ['ʃ', 'SH'], ['t', 'T'], ['θ', 'TH'], ['v', 'V'], ['w', 'W'], ['j', 'Y'], ['z', 'Z'], ['ʒ', 'ZH'], ['ɾ', 'T']
  ].sort(function (a, b) { return b[0].length - a[0].length; });
  var IPA_SKIP = /[ˈˌːˑ.‿ʔ\u0361\u0303\u02B0\u02B2]/g;

  /** IPA string -> {words:[[ARPA...],...], unknown:[symbols]}. Spaces separate words. */
  function parseIPA(s) {
    var words = [], unknown = [];
    String(s || '').replace(/[\/\[\]]/g, '').split(/\s+/).forEach(function (w) {
      w = w.replace(IPA_SKIP, ''); if (!w) return;
      var out = [], i = 0;
      while (i < w.length) {
        var hit = null;
        for (var k = 0; k < IPA_TOKENS.length; k++) if (w.substr(i, IPA_TOKENS[k][0].length) === IPA_TOKENS[k][0]) { hit = IPA_TOKENS[k]; break; }
        if (hit) { out.push(hit[1]); i += hit[0].length; } else { unknown.push(w[i]); i++; }
      }
      /* "ER R" (ɝ ɹ) is one r-coloured vowel */
      var c = []; out.forEach(function (p) { if (p === 'R' && c[c.length - 1] === 'ER') return; c.push(p); });
      if (c.length) words.push(c);
    });
    return { words: words, unknown: unknown };
  }

  /* ARPAbet with stress digits ("AH0") -> base phones + stress */
  function split(code) { var m = /^([A-Z]+)([012])?$/.exec(code); return m ? { p: m[1], s: m[2] == null ? null : +m[2] } : null; }
  function base(arr) { return arr.map(function (c) { return (split(c) || { p: c }).p; }); }

  /** ARPAbet (with stress) -> IPA string. variant 'us' (default) or 'uk' (rule-based approximation, see docs). */
  function toIPA(arr, variant) {
    var uk = variant === 'uk', out = '';
    for (var i = 0; i < arr.length; i++) {
      var d = split(arr[i]); if (!d) continue; var p = d.p, s = d.s, next = arr[i + 1] && split(arr[i + 1]);
      var mark = s === 1 ? 'ˈ' : s === 2 ? 'ˌ' : '';
      if (mark && !isVowel(p)) mark = '';
      var ipa = ARPA2IPA[p] || '?';
      if (p === 'AH') ipa = s === 0 ? 'ə' : 'ʌ';
      if (p === 'ER') ipa = uk ? (s === 0 ? 'ə' : 'ɜː') : (s === 0 ? 'ɚ' : 'ɝ');
      if (uk) {
        if (p === 'R' && !(next && isVowel(next.p))) continue;           /* non-rhotic: r only before a vowel */
        if (p === 'OW') ipa = 'əʊ'; else if (p === 'AO') ipa = 'ɔː'; else if (p === 'IY') ipa = 'iː'; else if (p === 'UW') ipa = 'uː';
        else if (p === 'AA') ipa = (next && next.p === 'R') ? 'ɑː' : 'ɒ';   /* lot-vowel; bath/palm words are not distinguished */
      }
      out += mark + ipa;
    }
    return out;
  }

  /** Syllable split: each vowel is a nucleus; consonants between nuclei go to the next syllable (max-onset, with 1 coda
      consonant kept when there are 2+ in between). Returns [{phones:[...], stress}] */
  function syllables(arr) {
    var nuclei = []; arr.forEach(function (c, i) { var d = split(c); if (d && isVowel(d.p)) nuclei.push(i); });
    if (!nuclei.length) return [{ phones: arr.slice(), stress: null }];
    var cuts = [];
    for (var n = 1; n < nuclei.length; n++) {
      var a = nuclei[n - 1], b = nuclei[n], gap = b - a - 1;
      cuts.push(gap <= 1 ? a + 1 : a + 2);                              /* V.CV  or  VC.CCV */
      if (gap >= 4) cuts[cuts.length - 1] = a + 2;
    }
    var res = [], start = 0;
    cuts.concat([arr.length]).forEach(function (cut, idx) {
      var ph = arr.slice(start, cut), nuc = split(arr[nuclei[idx]]);
      res.push({ phones: ph, stress: nuc ? nuc.s : null }); start = cut;
    });
    return res;
  }

  /* ---- substitution cost: 0 identical .. 1 completely different ---- */
  var CONS = { /* manner, place, voiced */
    P: ['stop', 0, 0], B: ['stop', 0, 1], T: ['stop', 2, 0], D: ['stop', 2, 1], K: ['stop', 4, 0], G: ['stop', 4, 1],
    F: ['fric', 1, 0], V: ['fric', 1, 1], TH: ['fric', 1.5, 0], DH: ['fric', 1.5, 1], S: ['fric', 2, 0], Z: ['fric', 2, 1], SH: ['fric', 3, 0], ZH: ['fric', 3, 1], HH: ['fric', 5, 0],
    CH: ['affr', 3, 0], JH: ['affr', 3, 1], M: ['nasal', 0, 1], N: ['nasal', 2, 1], NG: ['nasal', 4, 1],
    L: ['liq', 2, 1], R: ['liq', 3, 1], W: ['glide', 0, 1], Y: ['glide', 3.5, 1]
  };
  var VOW = { /* height 0 high..3 low, backness 0 front..2 back */
    IY: [0, 0], IH: [0.7, 0.3], EY: [1, 0], EH: [1.7, 0.2], AE: [2.6, 0.2], AH: [1.9, 1], ER: [1.5, 1], AA: [3, 1.6], AO: [2.2, 2], OW: [1.2, 2], UH: [0.8, 1.7], UW: [0, 2], AW: [2.8, 1.4], AY: [2.8, 1], OY: [1.8, 1.6]
  };
  function cost(a, b) {
    if (a === b) return 0;
    var va = isVowel(a), vb = isVowel(b);
    if (va !== vb) return 1;
    if (va) {
      if ((a === 'AA' && b === 'AO') || (a === 'AO' && b === 'AA')) return 0.2;                  /* cot-caught merger: both accepted */
      var x = VOW[a], y = VOW[b]; if (!x || !y) return 1;
      return Math.min(1, Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2)) / 1.3);
    }
    var c = CONS[a], d = CONS[b]; if (!c || !d) return 1;
    /* a voicing-only slip (t/d, s/z) is "close"; a different place or manner (th/s, t/k, r/l) is a different sound */
    var dp = Math.abs(c[1] - d[1]);
    var x = (c[2] !== d[2] ? 0.35 : 0) + (c[0] !== d[0] ? 0.45 : 0) + (dp > 0 ? 0.5 + 0.05 * Math.min(dp, 3) : 0);
    return Math.max(0.15, Math.min(1, x));
  }
  /* reduced vowels are interchangeable in unstressed syllables */
  function costS(ea, pb) {
    var a = split(ea) || { p: ea, s: null };
    if (a.s === 0 && (pb === 'AH' || pb === 'IH') && (a.p === 'AH' || a.p === 'IH')) return pb === a.p ? 0 : 0.1;
    return cost(a.p, pb);
  }

  /** Align expected words (arrays of ARPAbet w/ stress) with a flat produced sequence (base ARPAbet).
      Returns per-word results, phoneme error rate (cost-weighted) and ops. */
  function align(expectedWords, produced) {
    var exp = [], wi = [];
    expectedWords.forEach(function (w, i) { w.forEach(function (c) { exp.push(c); wi.push(i); }); });
    var n = exp.length, m = produced.length, D = [], B = [], i, j;
    for (i = 0; i <= n; i++) { D.push(new Array(m + 1)); B.push(new Array(m + 1)); }
    D[0][0] = 0;
    for (i = 1; i <= n; i++) { D[i][0] = i; B[i][0] = 'D'; }
    for (j = 1; j <= m; j++) { D[0][j] = j; B[0][j] = 'I'; }
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) {
      var s = D[i - 1][j - 1] + costS(exp[i - 1], produced[j - 1]), d = D[i - 1][j] + 1, ins = D[i][j - 1] + 1;
      if (s <= d && s <= ins) { D[i][j] = s; B[i][j] = 'S'; } else if (d <= ins) { D[i][j] = d; B[i][j] = 'D'; } else { D[i][j] = ins; B[i][j] = 'I'; }
    }
    var ops = []; i = n; j = m;
    while (i > 0 || j > 0) {
      var b = B[i][j];
      if (b === 'S') { ops.push({ t: 'S', e: exp[i - 1], p: produced[j - 1], w: wi[i - 1], c: costS(exp[i - 1], produced[j - 1]) }); i--; j--; }
      else if (b === 'D') { ops.push({ t: 'D', e: exp[i - 1], p: null, w: wi[i - 1], c: 1 }); i--; }
      else { ops.push({ t: 'I', e: null, p: produced[j - 1], w: i > 0 ? wi[i - 1] : (n ? wi[0] : 0), c: 1 }); j--; }
    }
    ops.reverse();
    var words = expectedWords.map(function (w) { return { phones: [], extra: [], err: 0, n: w.length }; });
    ops.forEach(function (o) {
      var W = words[o.w]; if (!W) return;
      if (o.t === 'I') { W.extra.push(o.p); W.err += 0.5; return; }       /* an inserted sound counts half: recognisers insert noise */
      var status = o.c === 0 ? 'ok' : o.t === 'D' ? 'missing' : o.c <= 0.4 ? 'close' : 'wrong';
      W.phones.push({ expected: o.e, heard: o.p, status: status, cost: o.c }); W.err += o.c;
    });
    var total = 0, cnt = 0;
    words.forEach(function (W) {
      W.score = W.n ? Math.max(0, Math.round(100 * (1 - W.err / W.n))) : 100;
      /* reported when at least one sound is clearly different (or two are close). Very short words are marked low-confidence:
         phoneme recognisers slip on about one sound in ten, so one flagged sound in a 1-2 sound word may be noise. */
      W.flagged = W.err >= 0.5; W.lowConfidence = W.n <= 2;
      total += W.err; cnt += W.n;
    });
    return { words: words, per: cnt ? total / cnt : 0, ops: ops, expectedCount: cnt };
  }

  /** assess({text, producedIPA | producedPhones, variant}) -> result or {available:false, reason}. */
  function assess(o) {
    o = o || {};
    var lex = L.lexicon;
    if (!o.producedIPA && !o.producedPhones) return { available: false, reason: 'no-recogniser-output', message: 'Pronunciation scoring needs a phoneme recogniser that listened to your audio. None has produced output, so no score is given.' };
    var tokens = String(o.text || '').toLowerCase().replace(/[^a-z'\s-]/g, ' ').split(/\s+/).filter(Boolean);
    var known = [], unscored = [];
    tokens.forEach(function (t) { var e = lex && lex.get(t); if (e) known.push({ word: t, arpa: e }); else unscored.push(t); });
    if (!known.length) return { available: false, reason: 'no-known-words', unscored: unscored, message: 'None of these words is in the built-in pronunciation lexicon, so they cannot be scored (no guessing).' };
    var produced = o.producedPhones ? base(o.producedPhones) : [].concat.apply([], parseIPA(o.producedIPA).words);
    if (!produced.length) return { available: false, reason: 'nothing-heard', message: 'The recogniser heard no speech sounds.' };
    var res = align(known.map(function (k) { return k.arpa; }), produced);
    res.words.forEach(function (w, i) { w.word = known[i].word; w.expectedIPA = toIPA(known[i].arpa, o.variant); w.syllables = syllables(known[i].arpa).map(function (s) { return toIPA(s.phones, o.variant); }); });
    return { available: true, score: Math.max(0, Math.round(100 * (1 - res.per))), per: res.per, words: res.words, unscored: unscored, variant: o.variant === 'uk' ? 'uk' : 'us',
      note: 'Phoneme match against a reference pronunciation; not calibrated against human raters.' };
  }

  /** Words from the lexicon that contain a sound (ARPAbet base), shortest first - used for "work on this sound" practice. */
  function exampleWords(sound, n, exclude) {
    var lex = L.lexicon; if (!lex) return [];
    return lex.words().filter(function (w) { return (exclude || []).indexOf(w) < 0 && lex.get(w).some(function (c) { return (split(c) || {}).p === sound; }); })
      .sort(function (a, b) { return lex.get(a).length - lex.get(b).length || (a < b ? -1 : 1); }).slice(0, n || 3);
  }
  L.phoneme = { exampleWords: exampleWords, ARPA2IPA: ARPA2IPA, isVowel: isVowel, parseIPA: parseIPA, split: split, base: base, toIPA: toIPA, syllables: syllables, cost: cost, align: align, assess: assess };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

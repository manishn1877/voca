/* VocaLab.lexicon - SEED pronunciation lexicon (US, ARPAbet with stress digits).
   Provenance: hand-written from general knowledge following CMUdict conventions; NOT copied from CMUdict and NOT yet
   cross-checked against it. ~150 words chosen for common learner difficulties (th, v/w, r/l, long/short vowels, silent
   letters, stress shifts). Words outside it are reported as "unscored" - never guessed. Replace/extend with the full CMUdict
   after its licence has been reviewed (docs/THIRD_PARTY_NOTICES.md). */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {};
  var RAW = {
    the: 'DH AH0', this: 'DH IH1 S', that: 'DH AE1 T', then: 'DH EH1 N', they: 'DH EY1', there: 'DH EH1 R', think: 'TH IH1 NG K', thin: 'TH IH1 N', thank: 'TH AE1 NG K', three: 'TH R IY1',
    thought: 'TH AO1 T', through: 'TH R UW1', thorough: 'TH ER1 OW0', mother: 'M AH1 DH ER0', brother: 'B R AH1 DH ER0', weather: 'W EH1 DH ER0', whether: 'W EH1 DH ER0', together: 'T AH0 G EH1 DH ER0',
    clothes: 'K L OW1 DH Z', months: 'M AH1 N TH S', strength: 'S T R EH1 NG K TH', sixth: 'S IH1 K S TH', asked: 'AE1 S K T',
    ship: 'SH IH1 P', sheep: 'SH IY1 P', chip: 'CH IH1 P', cheap: 'CH IY1 P', bit: 'B IH1 T', beat: 'B IY1 T', full: 'F UH1 L', fool: 'F UW1 L', pull: 'P UH1 L', pool: 'P UW1 L',
    live: 'L IH1 V', leave: 'L IY1 V', very: 'V EH1 R IY0', berry: 'B EH1 R IY0', west: 'W EH1 S T', vest: 'V EH1 S T', right: 'R AY1 T', light: 'L AY1 T', read: 'R IY1 D', lead: 'L IY1 D',
    rice: 'R AY1 S', lice: 'L AY1 S', world: 'W ER1 L D', girl: 'G ER1 L', work: 'W ER1 K', word: 'W ER1 D', bird: 'B ER1 D', church: 'CH ER1 CH', judge: 'JH AH1 JH',
    pen: 'P EH1 N', pan: 'P AE1 N', bat: 'B AE1 T', bet: 'B EH1 T', cut: 'K AH1 T', cat: 'K AE1 T', cot: 'K AA1 T', caught: 'K AO1 T', hot: 'HH AA1 T', hut: 'HH AH1 T',
    sing: 'S IH1 NG', sin: 'S IH1 N', ring: 'R IH1 NG', zoo: 'Z UW1', sue: 'S UW1', yellow: 'Y EH1 L OW0', jelly: 'JH EH1 L IY0',
    hello: 'HH AH0 L OW1', how: 'HH AW1', are: 'AA1 R', you: 'Y UW1', water: 'W AO1 T ER0', better: 'B EH1 T ER0', coffee: 'K AO1 F IY0', focus: 'F OW1 K AH0 S',
    comfortable: 'K AH1 M F T AH0 B AH0 L', vegetable: 'V EH1 JH T AH0 B AH0 L', wednesday: 'W EH1 N Z D EY2', february: 'F EH1 B Y UW0 EH2 R IY0', schedule: 'S K EH1 JH UH0 L',
    usually: 'Y UW1 ZH AH0 W AH0 L IY0', television: 'T EH1 L AH0 V IH2 ZH AH0 N', measure: 'M EH1 ZH ER0', pleasure: 'P L EH1 ZH ER0', probably: 'P R AA1 B AH0 B L IY0',
    library: 'L AY1 B R EH2 R IY0', vocabulary: 'V OW0 K AE1 B Y AH0 L EH2 R IY0', pronunciation: 'P R AH0 N AH2 N S IY0 EY1 SH AH0 N', communicate: 'K AH0 M Y UW1 N AH0 K EY2 T',
    presentation: 'P R EH2 Z AH0 N T EY1 SH AH0 N', opportunity: 'AA2 P ER0 T UW1 N AH0 T IY0', experience: 'IH0 K S P IH1 R IY0 AH0 N S', interesting: 'IH1 N T R AH0 S T IH0 NG',
    important: 'IH0 M P AO1 R T AH0 N T', environment: 'IH0 N V AY1 R AH0 N M AH0 N T', development: 'D IH0 V EH1 L AH0 P M AH0 N T', appreciate: 'AH0 P R IY1 SH IY0 EY2 T',
    available: 'AH0 V EY1 L AH0 B AH0 L', colleague: 'K AA1 L IY2 G', knowledge: 'N AA1 L IH0 JH', island: 'AY1 L AH0 N D', often: 'AO1 F AH0 N', honest: 'AA1 N AH0 S T', hour: 'AW1 ER0',
    photograph: 'F OW1 T AH0 G R AE2 F', photographer: 'F AH0 T AA1 G R AH0 F ER0', data: 'D EY1 T AH0', because: 'B IH0 K AO1 Z', people: 'P IY1 P AH0 L', language: 'L AE1 NG G W AH0 JH',
    english: 'IH1 NG G L IH0 SH', speak: 'S P IY1 K', listen: 'L IH1 S AH0 N', improve: 'IH0 M P R UW1 V', confident: 'K AA1 N F AH0 D AH0 N T', fluent: 'F L UW1 AH0 N T',
    meeting: 'M IY1 T IH0 NG', interview: 'IH1 N T ER0 V Y UW2', job: 'JH AA1 B', please: 'P L IY1 Z', sorry: 'S AA1 R IY0', yes: 'Y EH1 S', morning: 'M AO1 R N IH0 NG',
    today: 'T AH0 D EY1', tomorrow: 'T AH0 M AA1 R OW2', i: 'AY1', a: 'AH0', to: 'T UW1', and: 'AE1 N D', is: 'IH1 Z', it: 'IH1 T', in: 'IH1 N', of: 'AH1 V', my: 'M AY1', me: 'M IY1', we: 'W IY1',
    like: 'L AY1 K', want: 'W AA1 N T', good: 'G UH1 D', day: 'D EY1', time: 'T AY1 M', week: 'W IY1 K', very_: 'V EH1 R IY0'
  };
  delete RAW.very_;
  var map = {};
  Object.keys(RAW).forEach(function (w) { map[w] = RAW[w].split(' '); });
  var VALID = { AA: 1, AE: 1, AH: 1, AO: 1, AW: 1, AY: 1, B: 1, CH: 1, D: 1, DH: 1, EH: 1, ER: 1, EY: 1, F: 1, G: 1, HH: 1, IH: 1, IY: 1, JH: 1, K: 1, L: 1, M: 1, N: 1, NG: 1, OW: 1, OY: 1, P: 1, R: 1, S: 1, SH: 1, T: 1, TH: 1, UH: 1, UW: 1, V: 1, W: 1, Y: 1, Z: 1, ZH: 1 };
  /** Import a CMUdict-format file ("WORD  P H1 ..."; comments start ";;;"; variants "WORD(2)" are ignored). Returns {added, skipped}. */
  function load(text) {
    var added = 0, skipped = 0;
    String(text || '').split(/\r?\n/).forEach(function (ln) {
      if (!ln || ln.indexOf(';;;') === 0) return;
      var parts = ln.trim().split(/\s+/), w = (parts.shift() || '').toLowerCase();
      if (!w || /\(\d+\)$/.test(w)) return;
      if (!/^[a-z'.-]+$/.test(w) || !parts.length || !parts.every(function (c) { return VALID[c.replace(/[012]$/, '')]; })) { skipped++; return; }
      if (!map[w]) { map[w] = parts; added++; }
    });
    L.lexicon.size = Object.keys(map).length; return { added: added, skipped: skipped };
  }
  L.lexicon = {
    load: load,
    size: Object.keys(map).length,
    get: function (w) { var e = map[String(w).toLowerCase()]; return e ? e.slice() : null; },
    has: function (w) { return !!map[String(w).toLowerCase()]; },
    words: function () { return Object.keys(map); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

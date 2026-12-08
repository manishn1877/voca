/* VocaLab.speaking - transcript + audio-measurement analysis: fillers, pace, pauses, repeated words.
   Pause numbers come from the AUDIO (energy), pace from transcript word count / measured speaking time. Thresholds are
   conventional guidance for conversational English, not validated norms. */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {};
  var FILLERS = ['um', 'uh', 'er', 'erm', 'ah', 'hmm', 'mm'];
  var PHRASE_FILLERS = ['you know', 'i mean', 'sort of', 'kind of', 'basically', 'actually', 'literally', 'to be honest'];
  var words = function (t) { return String(t || '').toLowerCase().replace(/[^a-z'\s-]/g, ' ').split(/\s+/).filter(Boolean); };

  function fillers(text) {
    var ws = words(text), found = {}, total = 0;
    ws.forEach(function (w) { if (FILLERS.indexOf(w) >= 0) { found[w] = (found[w] || 0) + 1; total++; } });
    var joined = ' ' + ws.join(' ') + ' ';
    PHRASE_FILLERS.forEach(function (p) { var re = new RegExp(' ' + p + ' ', 'g'), m = joined.match(re); if (m) { found[p] = m.length; total += m.length; } });
    /* "like" is only counted as a *possible* filler (it is also a normal verb/preposition) and never added to the total */
    var like = ws.filter(function (w) { return w === 'like'; }).length;
    return { total: total, perHundred: ws.length ? Math.round(1000 * total / ws.length) / 10 : 0, found: found, possibleLike: like };
  }
  function repeats(text) {
    var ws = words(text), out = [];
    for (var i = 1; i < ws.length; i++) if (ws[i] === ws[i - 1] && ws[i].length > 1) out.push(ws[i]);
    return out;
  }
  function paceLabel(wpm) { return wpm == null ? null : wpm < 110 ? 'slow' : wpm <= 170 ? 'comfortable' : 'fast'; }

  /** analyze({text, durationSec, speakingSec, pauses:[{start,end}]}) */
  function analyze(o) {
    o = o || {}; var ws = words(o.text), r = { wordCount: ws.length, fillers: fillers(o.text), repeated: repeats(o.text) };
    var sp = o.speakingSec > 0 ? o.speakingSec : (o.durationSec > 0 ? o.durationSec : 0);
    r.wpm = sp > 0 && ws.length >= 3 ? Math.round(ws.length / sp * 60) : null;      /* words per minute of actual speaking time */
    r.paceLabel = paceLabel(r.wpm);
    var ps = o.pauses || [];
    r.pauses = { count: ps.length, long: ps.filter(function (p) { return p.end - p.start >= 1.5; }).length, totalSec: Math.round(ps.reduce(function (a, p) { return a + (p.end - p.start); }, 0) * 10) / 10 };
    r.tips = [];
    if (r.fillers.total >= 3 && r.fillers.perHundred >= 4) r.tips.push('Fillers are frequent (' + r.fillers.perHundred + ' per 100 words). Try a short silent pause instead of "um".');
    if (r.wpm != null && r.wpm > 170) r.tips.push('You spoke quickly (' + r.wpm + ' wpm). Slowing slightly helps listeners and your own accuracy.');
    if (r.wpm != null && r.wpm < 110) r.tips.push('Your pace was slow (' + r.wpm + ' wpm). Practise chunking phrases so they come out in one breath.');
    if (r.pauses.long >= 2) r.tips.push(r.pauses.long + ' long pauses (1.5 s or more). Plan the next idea while finishing the current sentence.');
    if (r.repeated.length >= 2) r.tips.push('Repeated words: ' + r.repeated.slice(0, 4).join(', ') + '.');
    return r;
  }
  /** Count recurring items (grammar rule ids, filler words ...) over time. events: [{key,t}] -> [{key,count,last}] sorted desc */
  function recurring(events, minCount) {
    var m = {}; (events || []).forEach(function (e) { var x = m[e.key] || (m[e.key] = { key: e.key, count: 0, last: 0 }); x.count++; x.last = Math.max(x.last, e.t || 0); });
    return Object.keys(m).map(function (k) { return m[k]; }).filter(function (x) { return x.count >= (minCount || 2); }).sort(function (a, b) { return b.count - a.count || b.last - a.last; });
  }
  /* Keyword-cue checks on structure. They detect whether the cues are PRESENT; they cannot judge whether the content is good. */
  function has(t, re) { return re.test(' ' + t.toLowerCase().replace(/[’‘]/g, "'") + ' '); }
  function structure(kind, text, a) {
    var t = String(text || ''), n = words(t).length, out = [], add = function (ok, label, tip) { out.push({ ok: ok, label: label, tip: ok ? '' : tip }); };
    if (kind === 'Interview') {
      add(n >= 60, 'Answer length (60+ words)', 'Interview answers usually need 60-150 words; add a concrete example.');
      add(has(t, /\b(when|once|last (year|month)|at my (previous|last|current)|in my (previous|last)|while i was)\b/), 'Situation: sets a scene', 'Start with when/where it happened.');
      add(has(t, /\b(my (task|goal|role|job)|responsible for|i (needed|had) to|was asked to)\b/), 'Task: your responsibility', 'Say what you were responsible for.');
      add(has(t, /\bi (decided|led|built|created|organi[sz]ed|started|solved|developed|wrote|planned|proposed|fixed|improved|negotiated|trained|launched)\b/), 'Action: what YOU did', 'Use "I" + an action verb (I led, I built…).');
      add(has(t, /\b(result|as a result|outcome|increased|reduced|saved|improved|grew|%|percent)\b/) || /\d/.test(t), 'Result: outcome or number', 'End with the result, ideally with a number.');
      var we = (t.match(/\bwe\b/gi) || []).length, i = (t.match(/\bI\b/g) || []).length; add(i >= we, 'Owns the work ("I" at least as often as "we")', 'Say what you personally did, not only what the team did.');
    } else if (kind === 'Presentation') {
      add(has(t, /\b(today i|i'd like to|i would like to|my name is|let me (start|begin)|welcome|good (morning|afternoon))\b/), 'Opening', 'Open by greeting and stating your topic.');
      add(has(t, /\b(first(ly)?|second(ly)?|next|then|finally|another (point|reason))\b/), 'Signposting (first, next, finally)', 'Use signpost words so listeners can follow.');
      add(has(t, /\b(in conclusion|to (sum up|summari[sz]e)|to conclude|the main (point|takeaway))\b/), 'Summary / conclusion', 'Close by repeating your main point.');
      add(has(t, /\b(thank you|thanks|any questions|questions)\b/), 'Closing', 'End with thanks or an invitation for questions.');
    }
    if (a && a.wpm != null) add(a.wpm >= 110 && a.wpm <= 170, 'Pace 110-170 wpm (' + a.wpm + ')', a.wpm > 170 ? 'Slow down a little.' : 'Speak a bit faster, in longer phrases.');
    if (a) add(a.fillers.perHundred < 4, 'Few fillers (' + a.fillers.perHundred + ' per 100 words)', 'Replace "um/you know" with a short pause.');
    return { kind: kind, checks: out, passed: out.filter(function (c) { return c.ok; }).length, total: out.length };
  }
  /** Whole text rewritten with every correction applied (the "say it this way" card, idea from LangTutor). */
  function reformulate(text, fixes) {
    var out = String(text || ''), n = 0;
    (fixes || []).forEach(function (f) {
      if (!f.wrong || !f.right) return;
      var i = out.toLowerCase().indexOf(String(f.wrong).toLowerCase()); if (i < 0) return;
      out = out.slice(0, i) + f.right + out.slice(i + f.wrong.length); n++;
    });
    return { text: out, applied: n };
  }
  L.speaking = { reformulate: reformulate, structure: structure, fillers: fillers, repeats: repeats, paceLabel: paceLabel, analyze: analyze, recurring: recurring, words: words };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

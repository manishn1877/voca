/* VocaLab.prosody - real signal measurements from 16 kHz mono Float32 audio: loudness contour, pauses, pitch (F0) contour.
   Pitch uses normalised autocorrelation (70-400 Hz). It measures YOUR intonation; it does not judge it against a native
   speaker (that would need reference audio and is not claimed). */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {};
  var SR = 16000, WIN = 400, HOP = 160;                           /* 25 ms window, 10 ms hop */

  function rmsFrames(a) {
    var out = [];
    for (var s = 0; s + WIN <= a.length; s += HOP) { var e = 0; for (var i = s; i < s + WIN; i++) e += a[i] * a[i]; out.push(Math.sqrt(e / WIN)); }
    return out;
  }
  function percentile(arr, p) { if (!arr.length) return 0; var s = arr.slice().sort(function (x, y) { return x - y; }); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; }

  /** Speech/silence decision per frame with an adaptive threshold. */
  function activity(rms) {
    var hi = percentile(rms, 0.9), thr = Math.max(0.006, hi * 0.12);
    return { thr: thr, speech: rms.map(function (v) { return v >= thr; }) };
  }
  /** pauses = silent gaps >= minSec that sit BETWEEN speech (leading/trailing silence is not a pause). */
  function pauses(speech, minSec) {
    minSec = minSec || 0.35; var first = speech.indexOf(true), last = speech.lastIndexOf(true), out = [];
    if (first < 0) return { pauses: [], firstSpeech: null, lastSpeech: null };
    var i = first;
    while (i <= last) {
      if (!speech[i]) { var j = i; while (j <= last && !speech[j]) j++; var len = (j - i) * HOP / SR; if (len >= minSec) out.push({ start: i * HOP / SR, end: j * HOP / SR }); i = j; } else i++;
    }
    return { pauses: out, firstSpeech: first * HOP / SR, lastSpeech: (last + 1) * HOP / SR };
  }
  function f0Frame(a, s) {
    var minLag = Math.floor(SR / 400), maxLag = Math.floor(SR / 70), e0 = 0, i, lag;
    for (i = s; i < s + WIN; i++) e0 += a[i] * a[i];
    if (e0 < 1e-6) return 0;
    var best = 0, bestLag = 0;
    for (lag = minLag; lag <= maxLag && s + WIN + lag <= a.length; lag++) {
      var c = 0, e1 = 0; for (i = s; i < s + WIN; i++) { c += a[i] * a[i + lag]; e1 += a[i + lag] * a[i + lag]; }
      var r = c / Math.sqrt(e0 * e1 + 1e-12);
      if (r > best) { best = r; bestLag = lag; }
    }
    return best >= 0.5 && bestLag ? SR / bestLag : 0;
  }
  function median3(x) { return x.map(function (v, i) { if (!v) return 0; var w = [x[i - 1] || 0, v, x[i + 1] || 0].filter(Boolean).sort(function (p, q) { return p - q; }); return w[Math.floor(w.length / 2)]; }); }

  /** analyze(Float32Array) -> {durationSec, speakingSec, pauses, rms, f0, pitch:{medianHz, rangeSemitones, finalMovement}} */
  function analyze(audio) {
    var dur = audio.length / SR, rms = rmsFrames(audio), act = activity(rms), p = pauses(act.speech);
    var res = { durationSec: dur, speakingSec: 0, pauses: p.pauses, rms: rms, speech: act.speech, f0: [], pitch: null };
    if (p.firstSpeech == null) return res;
    var span = p.lastSpeech - p.firstSpeech, paused = p.pauses.reduce(function (a, q) { return a + (q.end - q.start >= 0.5 ? q.end - q.start : 0); }, 0);
    res.speakingSec = Math.max(0, span - paused);
    var f0 = []; for (var k = 0; k < rms.length; k++) f0.push(act.speech[k] ? f0Frame(audio, k * HOP) : 0);
    f0 = median3(f0); res.f0 = f0;
    var v = f0.filter(Boolean);
    if (v.length >= 10) {
      var st = function (hz) { return 12 * Math.log(hz / 100) / Math.LN2; };
      var sorted = v.slice().sort(function (a, b) { return a - b; }), med = sorted[Math.floor(sorted.length / 2)];
      var range = st(sorted[Math.floor(sorted.length * 0.9)]) - st(sorted[Math.floor(sorted.length * 0.1)]);
      var tail = v.slice(-Math.max(5, Math.floor(v.length / 4))), delta = st(tail[tail.length - 1]) - st(tail[0]);
      res.pitch = { medianHz: Math.round(med), rangeSemitones: Math.round(range * 10) / 10, finalMovement: delta > 1.5 ? 'rising' : delta < -1.5 ? 'falling' : 'level', voicedFrames: v.length,
        monotone: range < 3 };
    }
    return res;
  }
  L.prosody = { SR: SR, HOP: HOP, analyze: analyze, rmsFrames: rmsFrames, activity: activity, pauses: pauses, f0Frame: f0Frame };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

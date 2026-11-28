/* VocaWhisper v2 — OpenAI Whisper running inside the browser (Transformers.js + ONNX Runtime Web).
   Free and open source end to end: no server, no API key, no account. Works in any browser that has a
   microphone (getUserMedia) and WebAssembly. The model (40 MB tiny / 78 MB base) is downloaded once and then
   cached by the browser; after that, speech recognition works offline.

   Public API is the same as v1 (W, load, record, transcribe, listen, mode, sizeOf, stop, on, MODELS, _setPipe)
   plus noteFallback / clearFallback. Source of truth: src/whisper.js (tools/build_site.py splices it into the page).

   Changes vs v1 (see docs/AUDIT.md):
   - a second CDN is tried if the first one is unreachable; clear message when offline with no cached model
   - model switching (tiny <-> base) can no longer leave the wrong model loaded (load race)
   - microphone errors are told apart: denied / no mic or mic busy / no API / insecure page (v1 reported all as "nomic")
   - when MediaRecorder is missing or unusable, audio is captured as raw PCM and resampled in JS (no decodeAudioData)
   - real sentences like "thank you" are no longer thrown away as silence hallucinations
   - runaway repetition ("the the the the ...") from Whisper is collapsed
   - transcription calls are queued so two screens can never run the model at the same time
   - a stalled download is reported instead of hanging forever
   - a browser-speech failure only makes Whisper the permanent default when it is not a permission problem */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.VocaWhisper = api.VocaWhisper;
})(typeof window !== 'undefined' ? window : globalThis, function (g) {
  'use strict';

  /* ---------------- pure helpers (unit-tested in tests/node/whisper.test.mjs) ---------------- */

  /** Resample mono Float32 audio to 16 kHz with a box filter (averaging avoids aliasing when downsampling). */
  function resampleTo16k(data, srcRate) {
    if (!data || !data.length) return new Float32Array(0);
    if (!srcRate || srcRate === 16000) return data instanceof Float32Array ? data : Float32Array.from(data);
    const ratio = srcRate / 16000, n = Math.max(1, Math.floor(data.length / ratio)), out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.min(data.length - 1, Math.floor(i * ratio)), b = Math.min(data.length, Math.max(a + 1, Math.floor((i + 1) * ratio)));
      let s = 0; for (let k = a; k < b; k++) s += data[k];
      out[i] = s / (b - a);
    }
    return out;
  }

  /** Whisper sometimes loops ("the the the the ..."). Collapse any 1-4 word phrase repeated 4+ times in a row. */
  function collapseRepeats(text) {
    return String(text || '').replace(/\b([\w'’]+(?:\s+[\w'’]+){0,3})(?:\s+\1\b){3,}/gi, '$1');
  }

  /* Phrases Whisper invents on near-silent audio. They are real English too, so they are only dropped when there was
     hardly any speech in the recording (v1 dropped them whenever the clip was short, which erased real answers). */
  const HALLUCINATION = /^\W*(you|thank you( very much)?|thanks( for watching)?|thanks for watching!?|bye( bye)?|\.+)\W*$/i;

  function cleanTranscript(raw, ctx) {
    ctx = ctx || {};
    let text = String(raw || '').replace(/\[BLANK_AUDIO\]|\[[^\]]*\]|\([^)]*\)|♪[^♪]*♪?/gi, ' ').replace(/\s+/g, ' ').trim();
    text = collapseRepeats(text);
    if (!/[a-z0-9]/i.test(text)) return '';
    const voicedMs = typeof ctx.voicedMs === 'number' ? ctx.voicedMs : Infinity, dur = typeof ctx.dur === 'number' ? ctx.dur : Infinity;
    if (HALLUCINATION.test(text) && (voicedMs < 700 || dur < 1.2)) return '';
    return text;
  }

  /** Map a getUserMedia / capture error to the short codes the app already understands. */
  function micErrorCode(e) {
    const n = (e && (e.name || e.message)) || '';
    if (/NotAllowed|PermissionDenied|Security/i.test(n) || n === 'denied') return 'denied';
    if (/NotFound|DevicesNotFound|Overconstrained|NotReadable|TrackStart|Abort/i.test(n) || n === 'nomic') return 'nomic';
    if (n === 'unsupported' || n === 'insecure') return n;
    return 'nomic';
  }

  /* ---------------- the module ---------------- */
  const CDNS = [
    'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.1.2',
    'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.1.2/dist/transformers.min.mjs',
    'https://unpkg.com/@huggingface/transformers@3.1.2/dist/transformers.min.mjs',
  ];
  const MODELS = { tiny: ['Xenova/whisper-tiny.en', 40], base: ['Xenova/whisper-base.en', 78] };
  const STALL_MS = 60000;

  const W = { state: 'idle', msg: '', pipe: null, size: null, pct: 0, cur: null };
  const subs = [];
  const set = (state, msg, pct) => { W.state = state; W.msg = msg || ''; if (pct != null) W.pct = pct; subs.forEach((f) => { try { f(W); } catch (e) { /* ignore */ } }); };
  const ls = (k) => { try { return g.localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { g.localStorage.setItem(k, v); } catch (e) { /* ignore */ } };
  const lsDel = (k) => { try { g.localStorage.removeItem(k); } catch (e) { /* ignore */ } };
  const mode = () => ls('voca.stt') || 'auto';
  const sizeOf = (m) => (m === 'whisper-base' ? 'base' : 'tiny');

  /** Browser speech failed. Remember "use Whisper from now on" only when Whisper can actually help. */
  const STICKY = /^(network|unsupported|service)$/;
  function noteFallback(reason) { if (STICKY.test(reason || '')) lsSet('voca.sttfb', '1'); }
  function clearFallback() { lsDel('voca.sttfb'); }

  const online = () => !(g.navigator && g.navigator.onLine === false);
  async function importTJS() {
    let last;
    const imp = typeof g.__vocaImport === 'function' ? g.__vocaImport : (u) => import(/* @vite-ignore */ u); /* __vocaImport: test hook */
    for (const url of CDNS) { try { return await imp(url); } catch (e) { last = e; } }
    throw last || new Error('could not load the Whisper library');
  }

  let loading = null, seq = 0;
  function load(size) {
    size = size || sizeOf(mode());
    if (W.pipe && W.size === size) return Promise.resolve(W.pipe);
    if (loading && W.size === size) return loading;
    const my = ++seq; W.size = size; W.pipe = null;
    set('loading', 'Starting Whisper…', 0);
    let lastProgress = Date.now(), watchdog = null;
    const p = (async () => {
      const mod = await importTJS();
      const files = {};
      const cb = (pr) => {
        lastProgress = Date.now();
        if (pr && pr.file && pr.total) files[pr.file] = [pr.loaded || 0, pr.total];
        let l = 0, t = 0; for (const k in files) { l += files[k][0]; t += files[k][1]; }
        const pct = t ? Math.round((l / t) * 100) : 0;
        if (my === seq) set('loading', t ? 'Downloading Whisper… ' + pct + '% (' + Math.round(t / 1048576) + ' MB, one time)' : 'Loading Whisper…', pct);
      };
      const stalled = new Promise((_, rej) => { watchdog = setInterval(() => { if (Date.now() - lastProgress > STALL_MS) rej(new Error('the download stalled')); }, 5000); });
      const make = (proxy) => { try { mod.env.backends.onnx.wasm.proxy = proxy; } catch (e) { /* ignore */ } return mod.pipeline('automatic-speech-recognition', MODELS[size][0], { dtype: 'q8', progress_callback: cb }); };
      let pipe;
      try { pipe = await Promise.race([make(true), stalled]); } catch (e) { lastProgress = Date.now(); pipe = await Promise.race([make(false), stalled]); }
      if (my !== seq) return pipe;                       /* a newer load() superseded this one: do not overwrite its model */
      W.pipe = pipe; set('ready', 'Whisper ' + size + ' is ready (cached on this device)', 100);
      return pipe;
    })().catch((e) => {
      if (my === seq) {
        W.pipe = null; loading = null;
        const why = e && e.message ? e.message : String(e);
        set('error', online() ? 'Could not load Whisper (' + why + '). Check your internet connection and try again.'
          : 'You are offline and Whisper is not downloaded yet. Connect once (about ' + MODELS[size][1] + ' MB); after that it works offline.');
      }
      throw e;
    }).finally(() => { clearInterval(watchdog); });
    loading = p; return p;
  }

  /* ---------------- microphone capture -> 16 kHz mono Float32 ---------------- */
  const AC = () => g.AudioContext || g.webkitAudioContext;

  async function decodeToMono16k(blob) {
    const buf = await blob.arrayBuffer(), Ctx = AC(), ac = new Ctx();
    const ab = await new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
    try { ac.close(); } catch (e) { /* ignore */ }
    const OAC = g.OfflineAudioContext || g.webkitOfflineAudioContext;
    const off = new OAC(1, Math.max(1, Math.ceil(ab.duration * 16000)), 16000);
    const src = off.createBufferSource(); src.buffer = ab; src.connect(off.destination); src.start(0);
    const out = await new Promise((res, rej) => { const p = off.startRendering(); if (p && p.then) p.then(res, rej); else off.oncomplete = (e) => res(e.renderedBuffer); });
    return out.getChannelData(0);
  }

  function record(o) {
    o = o || {};
    let stream, rec, ctx, proc, timer, chunks = [], pcm = [], usePcm = false, finished = false, stopped = false;
    let voiced = false, lastVoice = 0, voicedMs = 0, lastTick = 0, floor = 0.01, nFloor = 0, peak = 0;
    const t0 = Date.now(); let resolveP, rejectP;
    const promise = new Promise((res, rej) => { resolveP = res; rejectP = rej; });
    const empty = () => ({ audio: new Float32Array(0), voiced: false, voicedMs: 0, dur: 0 });
    const cleanup = () => {
      clearInterval(timer);
      try { proc && proc.disconnect(); } catch (e) { /* ignore */ }
      try { stream && stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* ignore */ }
      try { ctx && ctx.close(); } catch (e) { /* ignore */ }
    };
    const done = (audio) => { if (finished) return; finished = true; cleanup(); resolveP({ audio, voiced, voicedMs, peak, dur: (Date.now() - t0) / 1000 }); };
    const stop = () => {
      if (stopped) return; stopped = true;
      try {
        if (usePcm) { const total = pcm.reduce((a, c) => a + c.length, 0), out = new Float32Array(total); let k = 0; pcm.forEach((c) => { out.set(c, k); k += c.length; }); done(out); }
        else if (rec && rec.state !== 'inactive') rec.stop();
        else { finished = true; cleanup(); resolveP(empty()); }
      } catch (e) { finished = true; cleanup(); rejectP(e); }
    };
    /* shared voice-activity step: called every ~80 ms (analyser timer) or per PCM block */
    const step = (rms, now) => {
      if (o.onLevel) o.onLevel(rms);
      peak = Math.max(peak, rms);
      const dt = lastTick ? now - lastTick : 0; lastTick = now;
      if (nFloor < 5) { floor = Math.min(0.025, Math.max(floor, rms)); nFloor++; return; }
      if (rms > Math.max(0.02, floor * 2.2)) { voiced = true; lastVoice = now; voicedMs += dt; }
      if (o.vad) {
        if (voiced && now - lastVoice > (o.silenceMs || 1800)) stop();
        else if (!voiced && now - t0 > (o.noSpeechMs || 9000)) stop();
      }
      if (now - t0 > (o.maxMs || 30000)) stop();
    };
    (async () => {
      const nav = g.navigator;
      if (g.isSecureContext === false) return rejectP(new Error('insecure'));
      if (!nav || !nav.mediaDevices || !nav.mediaDevices.getUserMedia || !AC()) return rejectP(new Error('unsupported'));
      try { stream = await nav.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }); }
      catch (e) { return rejectP(new Error(micErrorCode(e))); }
      if (stopped) { cleanup(); return resolveP(empty()); }
      try {
        const Ctx = AC(); ctx = new Ctx();
        if (ctx.state === 'suspended' && ctx.resume) { try { await ctx.resume(); } catch (e) { /* ignore */ } }
        const srcNode = ctx.createMediaStreamSource(stream);
        const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => g.MediaRecorder && g.MediaRecorder.isTypeSupported && g.MediaRecorder.isTypeSupported(m));
        if (mime && !o.forcePcm) {
          const an = ctx.createAnalyser(); an.fftSize = 1024; srcNode.connect(an);
          const data = new Float32Array(an.fftSize);
          rec = new g.MediaRecorder(stream, { mimeType: mime });
          rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
          rec.onstop = async () => {
            if (finished) return;
            try {
              const blob = new Blob(chunks, { type: rec.mimeType || mime }); const audio = blob.size > 200 ? await decodeToMono16k(blob) : new Float32Array(0);
              done(audio);
            } catch (e) { finished = true; cleanup(); rejectP(new Error('whisper: could not decode the recording')); }
          };
          rec.start(250);
          timer = setInterval(() => { an.getFloatTimeDomainData(data); let s = 0; for (let i = 0; i < data.length; i++) s += data[i] * data[i]; step(Math.sqrt(s / data.length), Date.now()); }, 80);
        } else {
          /* no usable MediaRecorder (old Safari, some WebViews): capture raw PCM and resample ourselves */
          usePcm = true;
          proc = ctx.createScriptProcessor(4096, 1, 1);
          const rate = ctx.sampleRate;
          proc.onaudioprocess = (ev) => {
            if (stopped) return;
            const ch = ev.inputBuffer.getChannelData(0); let s = 0; for (let i = 0; i < ch.length; i++) s += ch[i] * ch[i];
            pcm.push(resampleTo16k(Float32Array.from(ch), rate));
            step(Math.sqrt(s / ch.length), Date.now());
          };
          srcNode.connect(proc); proc.connect(ctx.destination);
        }
        if (o.onReady) o.onReady();
      } catch (e) { finished = true; cleanup(); rejectP(e); }
    })();
    return { promise, stop };
  }

  /* ---------------- transcription (queued: the model can only do one thing at a time) ---------------- */
  let queue = Promise.resolve();
  function transcribe(rec, minVoiced) {
    const job = queue.then(async () => {
      if (!rec || !rec.audio || !rec.audio.length || (minVoiced !== false && !rec.voiced)) return '';
      const pipe = await load();
      const out = await pipe(rec.audio, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: false });
      const raw = out && (out.text || (out[0] && out[0].text));
      return cleanTranscript(raw, { dur: rec.dur, voicedMs: rec.voicedMs });
    });
    queue = job.catch(() => {});
    return job;
  }

  /* one utterance, same shape as the browser listen(): {text, confidence, durationSec}. Whisper gives no confidence. */
  function listen(o) {
    o = o || {};
    return new Promise((resolve, reject) => {
      /* start loading the model only once the microphone is actually granted: no 40 MB download for a blocked mic */
      const ready = () => { load().catch(() => null); if (o.onReady) o.onReady(); };
      const r = record({ vad: true, silenceMs: Math.max(1500, o.silenceMs || 1800), noSpeechMs: 9000, maxMs: 30000, onReady: ready, onLevel: o.onLevel });
      W.cur = r;
      r.promise.then(async (rec) => {
        W.cur = null;
        if (!rec.voiced) return resolve({ text: '', confidence: null, durationSec: 0 });
        try { if (o.onBusy) o.onBusy(); const text = await transcribe(rec); if (o.onInterim) o.onInterim(text, ''); resolve({ text, confidence: null, durationSec: Math.max(1, rec.dur - 1) }); }
        catch (e) { reject(new Error('whisper: ' + (e && e.message ? e.message : e))); }
      }, (e) => { W.cur = null; reject(e instanceof Error && /^(denied|nomic|unsupported|insecure|whisper:)/.test(e.message) ? e : new Error(micErrorCode(e))); });
    });
  }

  const VocaWhisper = {
    W, load, record, transcribe, listen, mode, sizeOf, noteFallback, clearFallback, MODELS,
    stop: () => { try { W.cur && W.cur.stop(); } catch (e) { /* ignore */ } },
    on: (f) => subs.push(f),
    _setPipe: (p) => { W.pipe = p; W.size = W.size || 'tiny'; set('ready', 'ready', 100); },
  };
  return { VocaWhisper, resampleTo16k, collapseRepeats, cleanTranscript, micErrorCode, HALLUCINATION };
});

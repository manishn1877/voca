/* VocaLab.phonerec - OPTIONAL in-browser phoneme recogniser (the only thing that makes real pronunciation scoring possible).
   Default model: robg/speako-phoneme-recognizer (Transformers.js/ONNX export of vitouphy/wav2vec2-xls-r-300m-timit-phoneme,
   base model Apache-2.0 per its model card; ~355 MB int8; outputs IPA from a 39-symbol TIMIT-derived inventory).
   STATUS: written against the model card's documented API. It has NOT been run in the authoring environment (no network/GPU),
   so treat the first real run as the verification. Download is explicit opt-in; nothing is fetched until the learner clicks. */
(function (g) {
  'use strict';
  var L = g.VocaLab = g.VocaLab || {};
  var MODELS = {
    q8: { id: 'robg/speako-phoneme-recognizer', mb: 355, dtype: 'q8', license: 'base model Apache-2.0 (ONNX export licence unverified)' },
    /* engclaw (GPL, README) reports that int8 changed a wav2vec2 phone recogniser's output too much and runs fp32 instead.
       Whether this repo publishes fp32 files, and their size, is NOT verified: the ~1200 MB figure is an estimate. */
    fp32: { id: 'robg/speako-phoneme-recognizer', mb: 1200, dtype: 'fp32', license: 'as above; fp32 availability and size unverified (estimate)' }
  };
  var MODEL = MODELS.q8;
  var CDNS = ['https://cdn.jsdelivr.net/npm/@huggingface/transformers@3', 'https://unpkg.com/@huggingface/transformers@3'];
  var state = { status: 'idle', pct: 0, msg: '', pipe: null }, subs = [];
  function set(status, msg, pct) { state.status = status; state.msg = msg || ''; if (pct != null) state.pct = pct; subs.forEach(function (f) { try { f(state); } catch (e) { /* ignore */ } }); }

  async function importTJS() {
    var last; var imp = typeof g.__vocaImport === 'function' ? g.__vocaImport : function (u) { return import(/* @vite-ignore */ u); };
    for (var i = 0; i < CDNS.length; i++) { try { return await imp(CDNS[i]); } catch (e) { last = e; } }
    throw last || new Error('could not load the Transformers.js library');
  }
  var loading = null;
  /** choose 'q8' (smaller, may be less accurate) or 'fp32' (larger, closer to the original model). Resets a loaded model. */
  function configure(key) { if (!MODELS[key]) return false; MODEL = MODELS[key]; L.phonerec.MODEL = MODEL; state.pipe = null; loading = null; set('idle', '', 0); return true; }
  function load() {
    if (state.pipe) return Promise.resolve(state.pipe);
    if (loading) return loading;
    set('loading', 'Starting…', 0);
    loading = (async function () {
      var mod = await importTJS(), files = {};
      var cb = function (p) { if (p && p.file && p.total) files[p.file] = [p.loaded || 0, p.total]; var l = 0, t = 0; for (var k in files) { l += files[k][0]; t += files[k][1]; } set('loading', t ? 'Downloading phoneme model… ' + Math.round(100 * l / t) + '% (one time)' : 'Loading…', t ? Math.round(100 * l / t) : 0); };
      var pipe = await mod.pipeline('automatic-speech-recognition', MODEL.id, { dtype: MODEL.dtype, device: 'wasm', progress_callback: cb });
      state.pipe = pipe; set('ready', 'Phoneme model ready (cached on this device)', 100); return pipe;
    })().catch(function (e) {
      loading = null; var offline = g.navigator && g.navigator.onLine === false;
      set('error', offline ? 'You are offline and the phoneme model is not downloaded yet.' : 'Could not load the phoneme model (' + (e && e.message ? e.message : e) + ').'); throw e;
    });
    return loading;
  }
  /** audio: Float32Array, 16 kHz mono. Resolves {ipa, words:[[ARPA]], unknown:[...]}. Throws if the model is not loaded. */
  async function recognise(audio) {
    if (!state.pipe) throw new Error('The phoneme model is not loaded.');
    if (!audio || audio.length < 4000) throw new Error('The recording is too short.');
    var out = await state.pipe(audio), text = (out && (out.text || (out[0] && out[0].text))) || '';
    var parsed = L.phoneme.parseIPA(text);
    return { ipa: text, words: parsed.words, flat: [].concat.apply([], parsed.words), unknown: parsed.unknown };
  }
  L.phonerec = { MODEL: MODEL, MODELS: MODELS, configure: configure, state: state, load: load, recognise: recognise, on: function (f) { subs.push(f); }, _setPipe: function (p) { state.pipe = p; set('ready', 'ready', 100); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);

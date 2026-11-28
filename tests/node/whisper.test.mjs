import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const api = require('../../src/whisper.js');
const { resampleTo16k, collapseRepeats, cleanTranscript, micErrorCode, VocaWhisper } = api;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('resampleTo16k: 48 kHz sine keeps its pitch and length', () => {
  const sr = 48000, f = 440, n = sr / 10, x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = Math.sin((2 * Math.PI * f * i) / sr);
  const y = resampleTo16k(x, sr);
  assert.equal(y.length, 1600);
  let zc = 0; for (let i = 1; i < y.length; i++) if (y[i - 1] < 0 && y[i] >= 0) zc++;
  assert.ok(Math.abs(zc - 44) <= 1, `expected ~44 cycles in 0.1 s, got ${zc}`);
});
test('resampleTo16k: 16 kHz passthrough, empty input, 44.1 kHz length', () => {
  const x = Float32Array.from([0.1, 0.2, 0.3]);
  assert.deepEqual(Array.from(resampleTo16k(x, 16000)), Array.from(x));
  assert.equal(resampleTo16k(new Float32Array(0), 48000).length, 0);
  assert.equal(resampleTo16k(new Float32Array(44100), 44100).length, 16000);
});

test('collapseRepeats: removes Whisper loops but keeps normal emphasis', () => {
  assert.equal(collapseRepeats('the the the the the cat sat'), 'the cat sat');
  assert.equal(collapseRepeats('I really really like it'), 'I really really like it');
  assert.equal(collapseRepeats('so I went home so I went home so I went home so I went home and slept'), 'so I went home and slept');
});

test('cleanTranscript: strips non-speech tags', () => {
  assert.equal(cleanTranscript('[BLANK_AUDIO]', { dur: 3, voicedMs: 0 }), '');
  assert.equal(cleanTranscript('(laughs) hello there [music]', { dur: 3, voicedMs: 2000 }), 'hello there');
  assert.equal(cleanTranscript('♪ ♪', {}), '');
});
test('cleanTranscript: REGRESSION - a real short "Thank you." is kept (v1 deleted it)', () => {
  assert.equal(cleanTranscript('Thank you.', { dur: 2.0, voicedMs: 1400 }), 'Thank you.');
  assert.equal(cleanTranscript('Bye.', { dur: 2.0, voicedMs: 900 }), 'Bye.');
});
test('cleanTranscript: the classic silence hallucination is dropped when almost nothing was said', () => {
  assert.equal(cleanTranscript('Thank you.', { dur: 4, voicedMs: 120 }), '');
  assert.equal(cleanTranscript('you', { dur: 0.8, voicedMs: 800 }), '');
  assert.equal(cleanTranscript('Thanks for watching!', { dur: 5, voicedMs: 0 }), '');
});

test('micErrorCode: distinguishes permission, missing/busy mic and unknowns', () => {
  assert.equal(micErrorCode({ name: 'NotAllowedError' }), 'denied');
  assert.equal(micErrorCode({ name: 'SecurityError' }), 'denied');
  assert.equal(micErrorCode({ name: 'NotFoundError' }), 'nomic');
  assert.equal(micErrorCode({ name: 'NotReadableError' }), 'nomic');
  assert.equal(micErrorCode({ message: 'insecure' }), 'insecure');
  assert.equal(micErrorCode(new Error('weird')), 'nomic');
});

/* ---------- fakes ---------- */
function makeEnv({ gum, secure = true, mediaRecorder = false, rate = 48000 } = {}) {
  const store = new Map();
  const g = {
    isSecureContext: secure, navigator: { onLine: true },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  };
  if (gum !== undefined) g.navigator.mediaDevices = { getUserMedia: gum };
  const procs = [];
  g.AudioContext = class {
    constructor() { this.sampleRate = rate; this.state = 'running'; this.destination = {}; }
    createMediaStreamSource() { return { connect() {} }; }
    createScriptProcessor() { const p = { connect() {}, disconnect() {}, onaudioprocess: null }; procs.push(p); return p; }
    createAnalyser() { return { fftSize: 0, connect() {}, getFloatTimeDomainData() {} }; }
    resume() { return Promise.resolve(); } close() {}
  };
  if (mediaRecorder) g.MediaRecorder = class { static isTypeSupported() { return true; } };
  const stream = { getTracks: () => [{ stop() {} }] };
  return { g, procs, stream, store };
}
const fresh = (env) => { // a private copy of the module bound to a fake global
  delete require.cache[require.resolve('../../src/whisper.js')];
  const code = require('node:fs').readFileSync(require.resolve('../../src/whisper.js'), 'utf8');
  const mod = { exports: {} };
  new Function('module', 'window', 'globalThis', 'import_', code.replace(/\(typeof window !== 'undefined' \? window : globalThis\)/, '(window)'))(mod, env.g, env.g);
  return mod.exports;
};
const block = (amp, n = 4096) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(i / 7));

test('record(): error codes - denied / no mic / unsupported / insecure', async () => {
  const cases = [
    [{ gum: async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); } }, 'denied'],
    [{ gum: async () => { throw Object.assign(new Error('x'), { name: 'NotFoundError' }); } }, 'nomic'],
    [{}, 'unsupported'],
    [{ gum: async () => ({}), secure: false }, 'insecure'],
  ];
  for (const [opts, code] of cases) {
    const m = fresh(makeEnv(opts));
    await assert.rejects(m.VocaWhisper.record({}).promise, (e) => e.message === code, `expected ${code}`);
  }
});

test('record(): PCM fallback (no MediaRecorder) detects speech, stops on silence, resamples to 16 kHz', async () => {
  const env = makeEnv({ gum: async () => env.stream, mediaRecorder: false, rate: 48000 });
  const m = fresh(env);
  const r = m.VocaWhisper.record({ vad: true, silenceMs: 200, noSpeechMs: 5000, maxMs: 8000 });
  await sleep(30);
  const proc = env.procs[0]; assert.ok(proc, 'a ScriptProcessor must have been created');
  const feed = async (amp, count) => { for (let i = 0; i < count; i++) { proc.onaudioprocess({ inputBuffer: { getChannelData: () => block(amp) } }); await sleep(40); } };
  await feed(0.001, 6);   // room noise: calibrates the noise floor
  await feed(0.3, 6);     // speech
  await feed(0.001, 12);  // silence -> VAD must stop the recording by itself
  const rec = await r.promise;
  assert.equal(rec.voiced, true);
  assert.ok(rec.voicedMs > 100, 'voicedMs should reflect the spoken part, got ' + rec.voicedMs);
  const secondsOfAudio = rec.audio.length / 16000, blocks = 24, expected = (blocks * 4096) / 48000;
  assert.ok(secondsOfAudio > 0.5 && secondsOfAudio <= expected + 0.01, `16 kHz audio length off: ${secondsOfAudio}s vs <= ${expected}s`);
});

test('record(): pure silence is reported as not voiced', async () => {
  const env = makeEnv({ gum: async () => env.stream });
  const m = fresh(env);
  const r = m.VocaWhisper.record({ vad: true, silenceMs: 200, noSpeechMs: 400, maxMs: 3000 });
  await sleep(30);
  for (let i = 0; i < 16; i++) { env.procs[0].onaudioprocess({ inputBuffer: { getChannelData: () => block(0.001) } }); await sleep(40); }
  const rec = await r.promise;
  assert.equal(rec.voiced, false);
});

test('transcribe(): cleans output, skips unvoiced audio, and never runs two jobs at once', async () => {
  const m = fresh(makeEnv({}));
  let running = 0, maxRunning = 0, calls = 0;
  m.VocaWhisper._setPipe(async () => { calls++; running++; maxRunning = Math.max(maxRunning, running); await sleep(30); running--; return { text: ' [BLANK_AUDIO] Hello   world ' }; });
  const rec = { audio: new Float32Array(16000), voiced: true, voicedMs: 900, dur: 2 };
  const [a, b] = await Promise.all([m.VocaWhisper.transcribe(rec), m.VocaWhisper.transcribe(rec)]);
  assert.equal(a, 'Hello world'); assert.equal(b, 'Hello world');
  assert.equal(maxRunning, 1, 'model calls must be serialised');
  assert.equal(await m.VocaWhisper.transcribe({ audio: new Float32Array(16000), voiced: false, dur: 2 }), '');
  assert.equal(calls, 2, 'unvoiced audio must not reach the model');
});

test('load(): tries the next CDN when the first fails', async () => {
  const env = makeEnv({}); const tried = [];
  env.g.__vocaImport = async (url) => { tried.push(url); if (tried.length < 3) throw new Error('blocked'); return { env: { backends: { onnx: { wasm: {} } } }, pipeline: async () => async () => ({ text: 'ok' }) }; };
  const m = fresh(env);
  const pipe = await m.VocaWhisper.load('tiny');
  assert.equal(typeof pipe, 'function'); assert.equal(tried.length, 3); assert.equal(m.VocaWhisper.W.state, 'ready');
});

test('load(): switching tiny -> base while tiny is still loading leaves BASE loaded (v1 race)', async () => {
  const env = makeEnv({}); const made = {};
  env.g.__vocaImport = async () => ({ env: { backends: { onnx: { wasm: {} } } }, pipeline: (task, id) => new Promise((res) => setTimeout(() => res(Object.assign(async () => ({ text: id }), { id })), id.includes('tiny') ? 120 : 10)) });
  const m = fresh(env);
  const p1 = m.VocaWhisper.load('tiny'); await sleep(5);
  const p2 = m.VocaWhisper.load('base');
  await Promise.all([p1, p2]);
  assert.equal(m.VocaWhisper.W.size, 'base');
  assert.equal(m.VocaWhisper.W.pipe.id, 'Xenova/whisper-base.en');
});

test('load(): offline with no model gives an actionable message', async () => {
  const env = makeEnv({}); env.g.navigator.onLine = false;
  env.g.__vocaImport = async () => { throw new Error('Failed to fetch'); };
  const m = fresh(env);
  await assert.rejects(m.VocaWhisper.load('tiny'));
  assert.match(m.VocaWhisper.W.msg, /offline/i); assert.match(m.VocaWhisper.W.msg, /40 MB/);
});

test('noteFallback(): only network/unsupported/service make Whisper the permanent engine; a permission problem does not', () => {
  const env = makeEnv({}); const m = fresh(env);
  m.VocaWhisper.noteFallback('denied'); assert.equal(env.store.has('voca.sttfb'), false);
  m.VocaWhisper.noteFallback('network'); assert.equal(env.store.get('voca.sttfb'), '1');
  m.VocaWhisper.clearFallback(); assert.equal(env.store.has('voca.sttfb'), false);
  m.VocaWhisper.noteFallback('service'); assert.equal(env.store.get('voca.sttfb'), '1');
});

test('public API keeps the v1 shape the rest of the page relies on', () => {
  for (const k of ['W', 'load', 'record', 'transcribe', 'listen', 'mode', 'sizeOf', 'stop', 'on', 'MODELS', '_setPipe']) assert.ok(k in VocaWhisper, 'missing ' + k);
  assert.equal(VocaWhisper.sizeOf('whisper-base'), 'base'); assert.equal(VocaWhisper.sizeOf('auto'), 'tiny');
  assert.deepEqual(Object.keys(VocaWhisper.MODELS).sort(), ['base', 'tiny']);
});

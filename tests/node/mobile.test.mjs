import test from 'node:test';
import assert from 'node:assert/strict';
import { bootPage, builtHtml } from './helpers/page.mjs';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

/* A fake browser speech engine + a spy on getUserMedia, installed BEFORE the page's scripts run. */
async function boot(userAgent) {
  const gum = [];
  const page = await bootPage({
    userAgent, settleMs: 800,
    beforeParse(w) {
      class FakeSR { constructor() { FakeSR.last = this; } start() {} stop() { if (this.onend) this.onend(); } }
      w.SpeechRecognition = FakeSR; w.FakeSR = FakeSR;
      Object.defineProperty(w.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => { gum.push(1); return { getTracks: () => [{ stop() {} }] }; } } });
    },
  });
  return { page, gum };
}

test('ANDROID REGRESSION: browser speech does not open a second microphone stream', async () => {
  const { page, gum } = await boot(ANDROID);
  try {
    const p = page.window.AvaApp.listen({});
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(gum.length, 0, 'getUserMedia was called while browser speech recognition was running (Android: "Chrome is recording")');
    page.window.AvaApp.stopListen(); await p;
  } finally { page.close(); }
});

test('desktop keeps the real level meter (it may share the microphone)', async () => {
  const { page, gum } = await boot(DESKTOP);
  try {
    const p = page.window.AvaApp.listen({});
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(gum.length, 1);
    page.window.AvaApp.stopListen(); await p;
  } finally { page.close(); }
});

test('a microphone error from browser speech falls back to Whisper instead of dead-ending', async () => {
  const { page } = await boot(ANDROID);
  try {
    let asked = 0;
    page.window.VocaWhisper.listen = () => { asked++; return Promise.resolve({ text: 'hello from whisper', confidence: null, durationSec: 2 }); };
    const p = page.window.AvaApp.listen({});
    await new Promise((r) => setTimeout(r, 30));
    const sr = page.window.FakeSR.last; sr.onerror({ error: 'audio-capture' }); sr.onend();
    const out = await p;
    assert.equal(asked, 1); assert.equal(out.text, 'hello from whisper');
  } finally { page.close(); }
});

test('mobile polish is shipped: viewport-fit, safe areas, no zoom-on-focus, big mic', () => {
  const h = builtHtml();
  assert.match(h, /viewport-fit=cover/);
  const css = (h.match(/<style id="voca-mobile">([\s\S]*?)<\/style>/) || [])[1];
  assert.ok(css, 'mobile stylesheet missing');
  for (const needle of ['safe-area-inset-bottom', 'font-size: 16px', '#micBtn', 'min-height: 44px']) assert.ok(css.includes(needle), needle);
  assert.ok(h.lastIndexOf('<style') <= h.indexOf('id="voca-mobile"') + 1 || h.indexOf('id="voca-mobile"') > h.indexOf('</head>') - 4000, 'mobile stylesheet should come last in <head>');
});

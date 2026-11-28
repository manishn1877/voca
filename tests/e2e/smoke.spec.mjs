import { test, expect } from '@playwright/test';

// NOTE: written for CI (real Chromium, desktop + phone). These need a browser, so they run in GitHub Actions (job "e2e").
const IGNORABLE = /huggingface|jsdelivr|unpkg|languagetool|dictionaryapi|favicon|ERR_(INTERNET|NAME|BLOCKED|FAILED)|Failed to load resource/i;

test('loads with no script errors and shows the app', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !IGNORABLE.test(m.text())) errors.push(m.text()); });
  await page.goto('/');
  await expect(page).toHaveTitle(/Voca/);
  await expect(page.locator('#micBtn')).toBeAttached();
  expect(errors).toEqual([]);
});

test('no sideways scrolling on this screen size', async ({ page }) => {
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('registers the service worker (offline support)', async ({ page }) => {
  await page.goto('/');
  const ok = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  expect(ok).toBe(true);
});

test('Whisper path: real MediaRecorder + decodeAudioData + resampling with a stubbed model', async ({ page }) => {
  // Replace only the model download: the browser audio pipeline is the real one.
  await page.addInitScript(() => {
    window.__vocaImport = async () => ({ env: { backends: { onnx: { wasm: {} } } }, pipeline: async () => async (audio) => ({ text: 'stub heard ' + audio.length }) });
  });
  await page.goto('/');
  const rec = await page.evaluate(async () => {
    const r = window.VocaWhisper.record({ maxMs: 2500 });
    setTimeout(() => r.stop(), 1500);
    const out = await r.promise; return { samples: out.audio.length, dur: out.dur };
  });
  expect(rec.samples).toBeGreaterThan(16000 * 0.8);   // ~1.5 s of 16 kHz audio came out of the real browser pipeline
  const text = await page.evaluate(async () => window.VocaWhisper.transcribe({ audio: new Float32Array(16000), voiced: true, voicedMs: 900, dur: 1 }));
  expect(text).toMatch(/^stub heard 16000$/);
});

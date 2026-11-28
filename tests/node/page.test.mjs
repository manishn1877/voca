import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { bootPage, builtHtml } from './helpers/page.mjs';

let page;
before(async () => { page = await bootPage(); });
after(() => page && page.close());

test('page boots with no uncaught script errors', () => assert.deepEqual(page.errors, []));

test('core modules are present', () => {
  const w = page.window;
  for (const k of ['AvaApp', 'AvaAnalyzer', 'VocaWhisper', 'Online']) assert.ok(w[k], `window.${k} missing`);
  assert.equal(typeof w.VocaWhisper.listen, 'function');
});

test('PRIVACY: sentences are NOT sent to the LanguageTool server unless the user opts in', () => {
  const cfg = page.window.Online.cfg();
  assert.equal(cfg.lt, false); assert.equal(cfg.neural, false);
});

test('settings persist: LanguageTool toggle and speech-engine choice survive in localStorage', () => {
  const { document: d, window: w } = page;
  const lt = d.getElementById('setLT'); assert.ok(lt, '#setLT missing');
  lt.checked = true; lt.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(JSON.parse(w.localStorage.getItem('ava.ext')).lt, true);
  lt.checked = false; lt.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(JSON.parse(w.localStorage.getItem('ava.ext')).lt, false);
  const stt = d.getElementById('setSTT'); assert.ok(stt, '#setSTT missing (Whisper settings UI)');
  stt.value = 'whisper-base'; stt.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(w.localStorage.getItem('voca.stt'), 'whisper-base');
  stt.value = 'auto'; stt.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.equal(w.localStorage.getItem('voca.stt'), 'auto');
});

test('OFFLINE: a service worker is registered (the stripped registration is restored)', () => {
  assert.ok(page.swCalls.some((c) => c[0] === 'sw.js'), 'navigator.serviceWorker.register("sw.js") was never called');
});

test('ACCESSIBILITY: every button and link has an accessible name', () => {
  const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim();
  const bad = [...page.document.querySelectorAll('button,[role=button],a[href]')].filter((el) => !name(el) && !el.querySelector('img[alt]:not([alt=""])'));
  assert.deepEqual(bad.map((e) => e.outerHTML.slice(0, 100)), []);
});

test('ACCESSIBILITY: every visible form field has a label', () => {
  const d = page.document;
  const bad = [...d.querySelectorAll('input:not([type=hidden]),select,textarea')].filter((el) => {
    if (el.hidden || el.closest('[hidden]')) return false;
    return !(el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.closest('label') || (el.id && d.querySelector(`label[for="${el.id}"]`)));
  });
  assert.deepEqual(bad.map((e) => e.outerHTML.slice(0, 100)), []);
});

test('page declares language and a mobile viewport', () => {
  assert.equal(page.document.documentElement.lang, 'en');
  assert.match(page.document.querySelector('meta[name=viewport]').content, /width=device-width/);
});

test('STATIC: the permanent Whisper switch can no longer be triggered by a permission error', () => {
  assert.ok(!/localStorage\.setItem\('voca\.sttfb'/.test(builtHtml().replace(/function noteFallback[\s\S]*?\n/, '')), "a raw setItem('voca.sttfb') is back in the page");
});

test('STATIC: no API keys, tokens or private keys are shipped in the page', () => {
  const h = builtHtml();
  for (const re of [/sk-ant-[A-Za-z0-9_-]{20,}/, /sk-[A-Za-z0-9]{32,}/, /ghp_[A-Za-z0-9]{30,}/, /AIza[0-9A-Za-z_-]{35}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /xi-api-key['"]?\s*:\s*['"][0-9a-f]{20,}/])
    assert.ok(!re.test(h), 'secret-looking string matched ' + re);
});

test('STATIC: Content-Security-Policy is present and external script hosts are limited to the two CDNs', () => {
  const csp = (builtHtml().match(/Content-Security-Policy" content="([^"]+)"/) || [])[1];
  assert.ok(csp, 'CSP meta tag missing');
  const scriptSrc = csp.split(';').map((s) => s.trim()).find((s) => s.startsWith('script-src'));
  const hosts = scriptSrc.split(/\s+/).filter((t) => t.startsWith('http'));
  assert.deepEqual(hosts.sort(), ['https://cdn.jsdelivr.net', 'https://unpkg.com']);
});

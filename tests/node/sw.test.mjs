import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers/page.mjs';

/* Run site/sw.js against a tiny fake service-worker environment. */
function boot({ online = true } = {}) {
  const handlers = {}, store = new Map(), fetched = [];
  const keyOf = (r) => (typeof r === 'string' ? r : r.url);
  const mkRes = (body, ok = true) => ({ ok, body, clone() { return this; } });
  const cache = { add: async (u) => { store.set(new URL(u, 'https://voca.test/').href, mkRes('shell')); }, put: async (r, res) => { store.set(keyOf(r), res); } };
  const self_ = {
    location: new URL('https://voca.test/'), addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} },
  };
  const g = {
    self: self_, URL, Response: { error: () => mkRes('error', false) },
    caches: { open: async () => cache, keys: async () => ['voca-v1', 'other'], delete: async (k) => store.delete('cache:' + k), match: async (r) => store.get(keyOf(r) === './' ? 'https://voca.test/' : keyOf(r)) },
    fetch: async (r) => { fetched.push(keyOf(r)); if (!online) throw new Error('offline'); return mkRes('net:' + keyOf(r)); },
  };
  new Function(...Object.keys(g), fs.readFileSync(path.join(ROOT, 'site', 'sw.js'), 'utf8'))(...Object.values(g));
  const fire = async (req) => { let p; handlers.fetch({ request: req, respondWith: (x) => { p = x; } }); return p; };
  return { handlers, store, fetched, fire, g };
}
const req = (url, o = {}) => ({ url, method: 'GET', mode: 'cors', ...o });
const settle = () => new Promise((r) => setTimeout(r, 5));

test('installs and precaches the app shell', async () => {
  const s = boot(); let p; s.handlers.install({ waitUntil: (x) => { p = x; } }); await p;
  assert.ok(s.store.has('https://voca.test/'));
});
test('CDN files (Whisper library / ONNX runtime) are cache-first: second load needs no network', async () => {
  const s = boot(); const u = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.1.2';
  assert.equal((await s.fire(req(u))).body, 'net:' + u); await settle();
  assert.equal((await s.fire(req(u))).body, 'net:' + u);        // served from cache (same stored body)
  assert.equal(s.fetched.length, 1, 'network must be hit only once');
});
test('same-origin pages: network first, cached copy when offline, shell for offline navigation', async () => {
  const on = boot(); const u = 'https://voca.test/index.html';
  await on.fire(req(u)); await settle();
  const off = boot({ online: false }); off.store.set(u, { ok: true, body: 'cached', clone() { return this; } }); off.store.set('https://voca.test/', { ok: true, body: 'shell', clone() { return this; } });
  assert.equal((await off.fire(req(u))).body, 'cached');
  assert.equal((await off.fire(req('https://voca.test/practice', { mode: 'navigate' }))).body, 'shell');
});
test('non-GET, other origins and /api/ are not intercepted', async () => {
  const s = boot();
  for (const r of [req('https://voca.test/x', { method: 'POST' }), req('https://example.org/a.js'), req('https://voca.test/api/check')]) {
    let intercepted = false; s.handlers.fetch({ request: r, respondWith: () => { intercepted = true; } }); assert.equal(intercepted, false, r.url);
  }
});

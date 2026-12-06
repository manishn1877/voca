// Shared helpers: load the BUILT page (_site/index.html) and pull scripts out of it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const builtHtml = () => {
  const p = path.join(ROOT, '_site', 'index.html');
  if (!fs.existsSync(p)) throw new Error('Run `python3 tools/build_site.py _site` first (npm test does this).');
  return fs.readFileSync(p, 'utf8');
};
export const inlineScripts = (html = builtHtml()) => [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].map((m) => m[2]);
export const scriptContaining = (needle) => {
  const s = inlineScripts().filter((c) => c.includes(needle));
  if (s.length !== 1) throw new Error(`expected exactly one inline script containing ${JSON.stringify(needle)}, found ${s.length}`);
  return s[0];
};

/** Boot the real page in jsdom with the browser APIs jsdom lacks stubbed out. */
export async function bootPage({ settleMs = 1200, beforeParse: extra, userAgent } = {}) {
  const errors = [], vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(String((e && e.message) || e)));
  const swCalls = [];
  const dom = new JSDOM(builtHtml(), {
    url: 'https://voca.test/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      const ctx = new Proxy({}, { get: (t, k) => (k === 'canvas' ? { width: 300, height: 150 } : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
      w.HTMLCanvasElement.prototype.getContext = () => ctx;
      w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
      w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.speechSynthesis = { getVoices: () => [], speak() {}, cancel() {}, pause() {}, resume() {}, addEventListener() {}, speaking: false, pending: false, paused: false };
      w.SpeechSynthesisUtterance = function (t) { this.text = t; };
      w.HTMLMediaElement.prototype.play = () => Promise.resolve(); w.HTMLMediaElement.prototype.load = () => {};
      w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {};
      w.fetch = async () => { throw new Error('network disabled in tests'); };
      Object.defineProperty(w.navigator, 'serviceWorker', { value: { register: (...a) => { swCalls.push(a); return Promise.resolve({}); } }, configurable: true });
      if (userAgent) Object.defineProperty(w.navigator, 'userAgent', { value: userAgent, configurable: true });
      if (extra) extra(w);
    },
  });
  await new Promise((r) => setTimeout(r, settleMs));
  return { dom, window: dom.window, document: dom.window.document, errors, swCalls, close: () => { try { dom.window.close(); } catch { /* ignore */ } } };
}

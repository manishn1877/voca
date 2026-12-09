// REAL-BROWSER tests for the Practice Lab (Chromium, fake microphone). Run:  python3 tools/build_site.py _site && node --test tests/browser/*.test.mjs
// Skips (does not fail) when Playwright/Chromium is not installed. CI installs both (see .github/workflows/pages.yml).
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), SITE = path.join(ROOT, '_site');
let pw = null;
for (const m of ['@playwright/test', 'playwright']) { try { pw = await import(m); break; } catch { /* next */ } }
const chromium = pw && (pw.chromium || (pw.default && pw.default.chromium));
const skip = !chromium || !fs.existsSync(path.join(SITE, 'index.html')) ? 'Playwright or _site missing' : false;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = http.createServer((q, r) => { const f = path.join(SITE, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
await new Promise((res) => server.listen(0, '127.0.0.1', res));
const URL0 = `http://localhost:${server.address().port}/`;
let browser = null;
if (!skip) { try { browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }); } catch (e) { console.log('# chromium could not start:', e.message); } }
const S = skip || (!browser && 'chromium could not start');

async function open(ctxOpts = {}) {
  const ctx = await browser.newContext({ permissions: ['microphone'], ...ctxOpts }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());   // never touch the real network in tests
  await page.goto(URL0, { waitUntil: 'domcontentloaded' }); await page.waitForSelector('#tabs button[data-tab="lab"]');
  const go = page.locator('#wGo'); await go.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {}); if (await go.isVisible()) await go.click();   // first-run welcome overlay
  await page.locator('#welcome').waitFor({ state: 'hidden' });
  return { ctx, page, errors };
}
const lab = (page) => page.click('#tabs button[data-tab="lab"]');
const sub = (page, name) => page.click(`.lab-nav button:has(.lbl:text-is("${name}"))`);

test('Lab tab opens, shows all sections, no script errors', { skip: S }, async () => {
  const { ctx, page, errors } = await open(); await lab(page);
  assert.equal(await page.locator('#tab-lab').isVisible(), true);
  assert.deepEqual(await page.locator('.lab-nav .lbl').allTextContents(), ['Today', 'Words', 'Review', 'Pronounce', 'Listen', 'Grammar', 'Speak check', 'My text', 'Progress']);
  assert.equal(await page.locator('.lab-nav [role=tab]').count(), 9);
  assert.deepEqual(errors, []); await ctx.close();
});

test('save a word -> it persists across a reload -> review schedules it', { skip: S }, async () => {
  const { ctx, page, errors } = await open(); await lab(page); await sub(page, 'Words');
  await page.fill('#wWord', 'serendipity'); await page.fill('#wMean', 'a happy accident'); await page.fill('#wTags', 'b2, nouns');
  await page.click('button:text-is("Save word")');
  assert.match(await page.locator('.lab-word').first().innerText(), /serendipity/);
  await page.reload(); await lab(page); await sub(page, 'Words');
  assert.match(await page.locator('.lab-word').first().innerText(), /a happy accident/);
  await sub(page, 'Review'); assert.match(await page.locator('#labBody').innerText(), /1 due/);
  await page.click('button:text-is("Show answer")'); await page.click('button:text-is("Good")');
  await sub(page, 'Review'); assert.match(await page.locator('#labBody').innerText(), /Nothing is due/);
  assert.deepEqual(errors, []); await ctx.close();
});

test('saved text is never interpreted as HTML (no injection)', { skip: S }, async () => {
  const { ctx, page } = await open(); await lab(page); await sub(page, 'Words');
  await page.fill('#wWord', '<img src=x onerror=window.__pwn=1>'); await page.fill('#wMean', '<b id=pwn>x</b>'); await page.click('button:text-is("Save word")');
  assert.equal(await page.evaluate(() => window.__pwn === undefined && !document.getElementById('pwn')), true); await ctx.close();
});

test('Pronounce: target shows IPA, syllables and stress for a known word; unknown words are refused scoring', { skip: S }, async () => {
  const { ctx, page } = await open(); await lab(page); await sub(page, 'Pronounce');
  await page.fill('#pText', 'think blorptastic'); await page.click('button:text-is("Use")');
  const t = await page.locator('#labBody').innerText();
  assert.match(t, /θˈɪŋk/); assert.match(t, /Not in the built-in pronunciation lexicon.*blorptastic/s); await ctx.close();
});

test('Pronounce: real recording through the fake mic gives playback + pitch contour but NO score without the phoneme model', { skip: S }, async () => {
  const { ctx, page, errors } = await open(); await lab(page); await sub(page, 'Pronounce');
  await page.fill('#pText', 'think'); await page.click('button:text-is("Use")');
  await page.click('button.rec'); await page.waitForSelector('button.rec:text("Stop")', { timeout: 10000 }); await page.waitForTimeout(2500); await page.click('button.rec');
  await page.waitForSelector('#pOut audio', { timeout: 15000 });
  assert.equal(await page.locator('#pOut svg.lab-contour').count(), 1);
  const t = await page.locator('#pOut').innerText(); assert.match(t, /No pronunciation score/); assert.doesNotMatch(t, /% phoneme match/);
  assert.deepEqual(errors, []); await ctx.close();
});

test('Pronounce: scoring plumbing with a STUBBED recogniser (tests the UI + scoring path, not the model)', { skip: S }, async () => {
  const { ctx, page } = await open(); await lab(page); await sub(page, 'Pronounce');
  await page.evaluate(() => VocaLab.phonerec._setPipe(async () => ({ text: 'sɪŋk' })));
  await page.fill('#pText', 'think'); await page.click('button:text-is("Use")');
  await page.click('button.rec'); await page.waitForSelector('button.rec:text("Stop")'); await page.waitForTimeout(2500); await page.click('button.rec');
  await page.waitForSelector('.lab-pw', { timeout: 15000 });
  assert.equal(await page.locator('.lab-pw.flag').count(), 1); assert.match(await page.locator('.lab-pw').innerText(), /θ.*→.*s/s);
  assert.match(await page.locator('.p.wrong').first().innerText(), /\/θ\/→\/s\//);
  await sub(page, 'Progress'); assert.match(await page.locator('#labBody').innerText(), /scored attempts|Pronunciation/); await ctx.close();
});

test('Listen: dictation marks a wrong word and a homophone', { skip: S }, async () => {
  const { ctx, page } = await open(); await lab(page); await sub(page, 'Listen');
  await page.selectOption('select[aria-label=Sentence]', 'They are thinking about buying a house near the river.');
  await page.fill('#lType', 'They are thinking about buying a house here the river.'); await page.click('button:text-is("Check my typing")');
  const t = await page.locator('#lOut').innerText(); assert.match(t, /here \(→ near\)/); assert.match(t, /\d+%/); await ctx.close();
});

test('Speak check: transcript analysis reports fillers, grammar and credits active vocabulary', { skip: S }, async () => {
  const { ctx, page } = await open(); await lab(page); await sub(page, 'Words');
  await page.fill('#wWord', 'negotiate'); await page.click('button:text-is("Save word")');
  await sub(page, 'Speak check'); await page.fill('#sPaste', 'Um I want to negotiate the price, you know, and he go to office yesterday.'); await page.click('button:text-is("Check text")');
  const t = await page.locator('#sOut').innerText(); assert.match(t, /fillers/); assert.match(t, /You used saved words: negotiate/);
  await sub(page, 'Words'); assert.match(await page.locator('.lab-word').first().innerText(), /learning|new/); await ctx.close();
});

test('Grammar Academy: level practice accepts a right answer, explains a wrong one; own mistakes appear after Speak check', { skip: S }, async () => {
  const { ctx, page, errors } = await open(); await lab(page); await sub(page, 'Grammar');
  assert.match(await page.locator('#labBody').innerText(), /to work by bus every day/);
  await page.fill('#gAns', 'goes'); await page.click('button:text-is("Check")'); assert.match(await page.locator('#gFb').innerText(), /Correct/);
  await page.click('#tab-lab button:text-is("Next")'); await page.fill('#gAns', 'zzz'); await page.click('button:text-is("Check")'); assert.match(await page.locator('#gFb').innerText(), /Not quite/);
  await sub(page, 'Speak check'); await page.fill('#sPaste', 'He go to office yesterday and she have a lots of friends.'); await page.click('button:text-is("Check text")');
  await sub(page, 'Grammar'); assert.match(await page.locator('#labBody').innerText(), /My own mistakes \(([1-9])/); assert.deepEqual(errors, []); await ctx.close();
});

test('Speak check: interview structure cues are listed', { skip: S }, async () => {
  const { ctx, page } = await open(); await lab(page); await sub(page, 'Speak check');
  await page.fill('#sPaste', 'I like teamwork.'); await page.click('button:text-is("Check text")');
  assert.match(await page.locator('#sOut').innerText(), /Interview structure: \d of \d/); assert.match(await page.locator('#sOut').innerText(), /✗ Result/); await ctx.close();
});

test('My text: coverage is shown and a candidate word can be saved with its sentence', { skip: S }, async () => {
  const { ctx, page, errors } = await open(); await lab(page); await sub(page, 'My text');
  await page.fill('#tvText', 'The harbour was quiet. A relentless wind pushed the boats. The relentless wind did not stop.'); await page.click('button:text-is("Analyse")');
  assert.match(await page.locator('#tvOut').innerText(), /% of the words are known/); assert.match(await page.locator('#tvOut .lab-word').first().innerText(), /relentless/);
  await page.locator('#tvOut button:text-is("Add to my words")').first().click(); await sub(page, 'Words');
  assert.match(await page.locator('.lab-word').first().innerText(), /relentless/); assert.match(await page.locator('.lab-word').first().innerText(), /relentless wind/); assert.deepEqual(errors, []); await ctx.close();
});

test('Speak check: you must be able to try a fix before revealing; mistake memory records it; reformulation shown', { skip: S }, async () => {
  const { ctx, page, errors } = await open(); await lab(page); await sub(page, 'Speak check');
  await page.fill('#sPaste', 'He go to office yesterday and she have a lots of friends.'); await page.click('button:text-is("Check text")');
  assert.match(await page.locator('#sOut').innerText(), /try to fix each one yourself first/);
  await page.locator('#sOut input[aria-label^="Your correction"]').first().fill('zzz'); await page.locator('#sOut button:text-is("Check")').first().click();
  assert.match(await page.locator('#sOut').innerText(), /Not quite/);
  await page.locator('#sOut button:text-is("Reveal")').nth(1).click(); assert.match(await page.locator('#sOut').innerText(), /→ “/);
  assert.match(await page.locator('#sOut').innerText(), /Say it this way/);
  await sub(page, 'Progress'); assert.match(await page.locator('#labBody').innerText(), /Mistake memory[\s\S]*detected/); assert.deepEqual(errors, []); await ctx.close();
});

test('Pronounce: wrong sound shows "Work on" example words and drill progress; dictionary import makes a new word scoreable (stubbed recogniser)', { skip: S }, async () => {
  const { ctx, page, errors } = await open(); await lab(page); await sub(page, 'Today');
  await page.setInputFiles('input[aria-label="Import CMUdict file"]', { name: 'cmu.txt', mimeType: 'text/plain', buffer: Buffer.from('QUOKKA  K W AA1 K AH0\n') });
  await page.waitForFunction(() => /Imported 1 words/.test(document.getElementById('labLive').textContent) || /1 words? /.test(document.body.innerText) || VocaLab.lexicon.has('quokka'));
  await page.evaluate(() => VocaLab.phonerec._setPipe(async () => ({ text: 'sɪŋk' }))); await sub(page, 'Pronounce');
  await page.fill('#pText', 'think'); await page.click('button:text-is("Use")'); await page.click('button.rec'); await page.waitForSelector('button.rec:text("Stop")'); await page.waitForTimeout(2200); await page.click('button.rec');
  await page.waitForSelector('.lab-pw', { timeout: 15000 });
  assert.match(await page.locator('#pOut').innerText(), /Work on[\s\S]*\/θ\//); assert.ok((await page.locator('#pOut button:text("▶ ")').count()) >= 1);
  assert.equal(await page.evaluate(() => VocaLab.lexicon.has('quokka')), true);
  await page.reload(); await page.waitForSelector('#tabs button[data-tab="lab"]'); await page.waitForFunction(() => VocaLab.lexicon.has('quokka'), null, { timeout: 8000 });  // persisted in IndexedDB
  assert.deepEqual(errors, []); await ctx.close();
});

test('Today: streak/progress bars render; advanced model setting validates ids and is remembered', { skip: S }, async () => {
  const { ctx, page, errors } = await open(); await lab(page);
  assert.equal(await page.locator('.lab-streak').count(), 1); assert.equal(await page.locator('.lab-bar').count(), 2);
  await page.fill('#mId', 'not a valid id'); await page.click('button:text-is("Use this model")'); assert.match(await page.locator('#labLive').innerText(), /not a valid model id/);
  await page.fill('#mId', 'someone/my-phoneme-model'); await page.selectOption('#mDt', 'fp16'); await page.click('button:text-is("Use this model")');
  assert.equal(await page.evaluate(() => VocaLab.phonerec.MODEL.id + ':' + VocaLab.phonerec.MODEL.dtype), 'someone/my-phoneme-model:fp16');
  await page.reload(); await page.waitForSelector('#tabs button[data-tab="lab"]'); assert.equal(await page.evaluate(() => VocaLab.phonerec.MODEL.id), 'someone/my-phoneme-model');
  assert.deepEqual(errors, []); await ctx.close();
});

test('score ring animates to the score; reduced-motion removes animations', { skip: S }, async () => {
  const { ctx, page } = await open({ reducedMotion: 'reduce' }); await lab(page); await sub(page, 'Listen');
  await page.fill('#lType', 'I would like a cup of tea, please.'); await page.click('button:text-is("Check my typing")');
  assert.equal(await page.locator('#lOut .lab-ring').count(), 1); assert.match(await page.locator('#lOut .lab-ring').getAttribute('aria-label'), /perfect 100 percent/);
  const anim = await page.evaluate(() => getComputedStyle(document.querySelector('.lab-body.enter > .lab-card, .lab-body > .lab-card')).animationName); assert.equal(anim, 'none'); await ctx.close();
});

test('APK scenario: the built page loaded from file:// (as the Android WebView does) works - storage, IndexedDB, microphone, recording', { skip: S }, async () => {
  const ctx = await browser.newContext({ permissions: ['microphone'] }), page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await ctx.route(/^https?:/, (r) => r.abort());
  await page.goto('file://' + path.join(SITE, 'index.html'), { waitUntil: 'domcontentloaded' });
  const go = page.locator('#wGo'); await go.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {}); if (await go.isVisible()) await go.click();
  await lab(page); assert.equal(await page.evaluate(() => location.protocol + window.isSecureContext + !!navigator.mediaDevices), 'file:truetrue', 'file:// must be a secure context with mediaDevices');
  await sub(page, 'Words'); await page.fill('#wWord', 'tenacious'); await page.click('button:text-is("Save word")'); assert.match(await page.locator('.lab-word').first().innerText(), /tenacious/);
  assert.equal(await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('probe', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(true); r.onerror = () => res(false); })), true);
  await sub(page, 'Pronounce'); await page.fill('#pText', 'think'); await page.click('button:text-is("Use")'); await page.click('button.rec'); await page.waitForSelector('button.rec:text("Stop")', { timeout: 10000 }); await page.waitForTimeout(2000); await page.click('button.rec');
  await page.waitForSelector('#pOut audio', { timeout: 15000 }); assert.deepEqual(errors.filter((e) => !/serviceWorker|Failed to fetch|NetworkError/i.test(e)), []); await ctx.close();
});

test('OFFLINE: after one visit the app and the Lab work with no network, and saved words are still there', { skip: S }, async () => {
  const { ctx, page } = await open(); await lab(page); await sub(page, 'Words'); await page.fill('#wWord', 'resilient'); await page.click('button:text-is("Save word")');
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(async () => (await caches.keys()).length > 0, null, { timeout: 15000 });
  await page.reload(); await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  await ctx.setOffline(true); await page.reload(); await page.waitForSelector('#tabs button[data-tab="lab"]');
  await lab(page); await sub(page, 'Words'); assert.match(await page.locator('.lab-word').first().innerText(), /resilient/);
  await sub(page, 'Pronounce'); await page.fill('#pText', 'water'); await page.click('button:text-is("Use")'); assert.match(await page.locator('#labBody').innerText(), /wˈɔtɚ/);
  await ctx.close();
});

test('mobile viewport: no horizontal scroll, tap targets >= 44px', { skip: S }, async () => {
  const { ctx, page } = await open({ viewport: { width: 375, height: 700 }, hasTouch: true, isMobile: true }); await lab(page);
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]); assert.ok(w[0] <= w[1] + 1, `page scrolls sideways: ${w}`);
  const small = await page.evaluate(() => [...document.querySelectorAll('#tab-lab button, #tab-lab input, #tab-lab select')].filter((e) => e.offsetParent && e.type !== 'file' && e.getBoundingClientRect().height < 43).map((e) => e.textContent || e.id));
  assert.deepEqual(small, []); await ctx.close();
});

test('accessibility basics: tabs are labelled, status region is live, inputs have names', { skip: S }, async () => {
  const { ctx, page } = await open(); await lab(page); await sub(page, 'Words');
  assert.equal(await page.locator('#labLive[role=status][aria-live=polite]').count(), 1);
  const unnamed = await page.evaluate(() => [...document.querySelectorAll('#tab-lab input:not([type=file]), #tab-lab select, #tab-lab textarea')].filter((e) => !(e.labels && e.labels.length) && !e.getAttribute('aria-label')).map((e) => e.id || e.tagName));
  assert.deepEqual(unnamed, []); await ctx.close();
});

test.after(async () => { if (browser) await browser.close(); server.close(); });

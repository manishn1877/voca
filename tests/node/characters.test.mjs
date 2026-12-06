import test from 'node:test';
import assert from 'node:assert/strict';
import { scriptContaining } from './helpers/page.mjs';

// the character / coach presets exactly as they ship in the built page
const mod = { exports: {} };
new Function('module', 'self', 'window', scriptContaining('Preset characters'))(mod, {}, {});
const { PRESETS, byId } = mod.exports;

test('there are character presets', () => assert.ok(PRESETS.length >= 100, 'only ' + PRESETS.length));

test('every character id is unique (REGRESSION: 9 ids used to be shared by two different characters)', () => {
  const seen = new Map(), dups = [];
  for (const c of PRESETS) { if (seen.has(c.id)) dups.push(c.id); seen.set(c.id, c); }
  assert.deepEqual(dups, []);
});

test('byId() finds every character, and it is the same one', () => {
  for (const c of PRESETS) assert.equal(byId(c.id), c, c.id);
});

test('every character has the fields the UI needs', () => {
  const bad = [];
  for (const c of PRESETS) {
    for (const k of ['id', 'name', 'tagline', 'persona']) if (!c[k] || typeof c[k] !== 'string') bad.push(`${c.id}: ${k}`);
    if (!c.voice || !['f', 'm'].includes(c.voice.gender)) bad.push(`${c.id}: voice.gender`);
    if (!c.look || !Array.isArray(c.look.bg) || c.look.bg.length < 2) bad.push(`${c.id}: look.bg`);
    if (c.scenario && !c.opener) bad.push(`${c.id}: has a scenario but no opener`);
  }
  assert.deepEqual(bad, []);
});

test('role-play characters have at least 2 scripted follow-ups (known gap: 17 anime characters have only 2, see docs/AUDIT.md)', () => {
  const few = PRESETS.filter((c) => c.scenario && (c.follow || []).length < 2).map((c) => c.id);
  assert.deepEqual(few, []);
});

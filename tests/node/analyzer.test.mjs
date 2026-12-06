import test from 'node:test';
import assert from 'node:assert/strict';
import { scriptContaining } from './helpers/page.mjs';

// the analyzer is a CommonJS-compatible script inside the page: test the code that actually ships
const mod = { exports: {} };
new Function('module', 'self', scriptContaining('Offline English analyzer'))(mod, {});
const A = mod.exports;
const fixed = (s) => A.analyze(s, {}).corrected;
const flags = (s) => A.analyze(s, {}).grammar.map((g) => `${g.wrong} -> ${g.right}`);

const CORRECT = [
  'I went to the market yesterday and bought some apples.', "She doesn't like coffee.", 'He has been working here since 2020.',
  'They were late because of the rain.', 'I have an umbrella.', 'I need a university degree.', 'We should have left earlier.',
  'The news is good today.', 'I am looking forward to meeting you.', 'If I were you, I would apologize.', 'Each of the students has a book.',
  'My friends and I are going to the park.', "I'd like to make an appointment.", 'He said that he would come tomorrow.',
  'She is taller than her brother.', "I can't find my keys.", 'There are many people here.', 'Everyone is ready.',
  'Please let me know if you have any questions.', "It's an honest answer.", 'I read the book last night.', 'She sings beautifully.',
  'Who did you see?', 'I used to play football every day.', 'He was born in 2001.',
];
test('no false alarms on 25 correct sentences', () => {
  const bad = CORRECT.map((s) => [s, flags(s)]).filter(([, f]) => f.length);
  assert.deepEqual(bad, []);
});

const WRONG = [
  ["she don't likes a apple", "doesn't like an apple"], ['they was late', 'they were late'], ['i am agree', 'i agree'],
  ['he go to school every day', 'goes'], ['yesterday i go to the shop', 'went'], ['I have two informations', 'information'],
  ['She can sings well', 'sing'], ['He is more taller than me', 'taller'], ['I am live in Bangalore', 'live'],
  ["I didn't saw him", 'see'], ['She have a car', 'has'], ['There is many problems', 'are'],
  ['I look forward to meet you', 'meeting'], ['What time is it? i dont know', "don't"],
];
for (const [bad, expect] of WRONG) test(`fixes: "${bad}"`, () => assert.ok(fixed(bad).toLowerCase().includes(expect.toLowerCase()), `${bad} -> ${fixed(bad)}`));

test('every flagged mistake explains itself (learning value)', () => {
  for (const [bad] of WRONG) for (const g of A.analyze(bad, {}).grammar) assert.ok(g.why && g.why.length > 10, `${bad}: missing explanation`);
});

test('SCORING: recogniser confidence must not change the overall score (it is not pronunciation)', () => {
  const t = 'I went to the market yesterday and bought some fresh apples for my family.';
  const withConf = A.analyze(t, { durationSec: 9, confidence: 0.55 }), without = A.analyze(t, { durationSec: 9, confidence: null });
  assert.equal(withConf.scores.overall, without.scores.overall);
});

test('empty / nonsense input does not throw', () => {
  for (const s of ['', '   ', '???', '12345', 'a', '😀😀']) assert.doesNotThrow(() => A.analyze(s, {}));
});

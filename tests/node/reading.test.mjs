import test from 'node:test';
import assert from 'node:assert/strict';
import { scriptContaining } from './helpers/page.mjs';

// reading-aloud word alignment used by Solo practice (extracted from the shipped page)
const src = scriptContaining('function align(target, heard)');
const a = src.indexOf('const norm = (s)'), b = src.indexOf('function ensureSolo');
assert.ok(a > 0 && b > a, 'could not locate the alignment helpers in the page');
const { norm, same, align } = new Function(src.slice(a, b) + '\nreturn { norm, lev, same, align };')();
const hits = (t, h) => [...align(norm(t), norm(h))].sort((x, y) => x - y);

test('norm: case, curly apostrophes and punctuation', () => assert.deepEqual(norm("It’s a Nice, Day!"), ["it's", 'a', 'nice', 'day']));
test('perfect reading hits every word', () => assert.deepEqual(hits('the cat sat on the mat', 'the cat sat on the mat'), [0, 1, 2, 3, 4, 5]));
test('a skipped word is the only miss', () => assert.deepEqual(hits('the cat sat on the mat', 'the cat on the mat'), [0, 1, 3, 4, 5]));
test('a wrong word is the only miss', () => assert.deepEqual(hits('I like green apples', 'I like red apples'), [0, 1, 3]));
test('extra words said by the reader are ignored', () => assert.deepEqual(hits('good morning', 'um good good morning everyone'), [0, 1]));
test('repeated words are not double counted', () => assert.equal(hits('go go go', 'go').length, 1));
test('nothing heard -> nothing matched', () => assert.deepEqual(hits('hello world', ''), []));
test('short words are strict (their/there, form/from)', () => { assert.equal(same('their', 'there'), false); assert.equal(same('form', 'from'), false); });
test('ASR tolerance: one-letter slip on a 5+ letter word is accepted (documented trade-off, see docs/AUDIT.md)', () => {
  assert.equal(same('apples', 'apple'), true);
  assert.equal(same('through', 'thorough'), true);   // known limitation: a real error that is forgiven
});

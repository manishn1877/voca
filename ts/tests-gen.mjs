import { readFileSync, writeFileSync } from 'node:fs';
import { check, readScore, coachReply } from './dist/core.js';
const inp = JSON.parse(readFileSync('../tests/inputs.json', 'utf8'));
const out = {
  check: inp.check.map((t) => ({ in: t, out: check(t) })),
  read: inp.read.map(([p, h]) => ({ in: [p, h], out: readScore(p, h) })),
  coach: inp.coach.map(([t, m, n, x, s]) => ({ in: [t, m, n, x, s || 'pro'], out: coachReply(t, m, n, x, s || 'pro') })),
};
writeFileSync('../tests/vectors.json', JSON.stringify(out, null, 1));
console.log('vectors', out.check.length, out.read.length, out.coach.length);

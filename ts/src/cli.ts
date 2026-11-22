declare const process: any;
declare const console: any;
import { check, readScore, coachReply } from './core.js';
const [cmd, a, b, c, d, e] = process.argv.slice(2);
if (cmd === 'check') console.log(JSON.stringify(check(a)));
else if (cmd === 'read') console.log(JSON.stringify(readScore(a, b)));
else if (cmd === 'coach') console.log(JSON.stringify(coachReply(a, (b as 'talk' | 'debate') || 'talk', Number(c || 0), d || '', (e as 'pro' | 'con') || 'pro')));
else console.error('usage: check "text" | read "page" "heard" | coach topic mode turn text');

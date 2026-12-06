/* Voca core (reference implementation). Rust, Python and Go ports must behave identically:
   run tests/vectors.json through every port. Indexes are Unicode code points. */
import { DATA as D } from './data.js';
const isAlnum = (c) => /[\p{L}\p{N}]/u.test(c);
const has = (a, x) => a.indexOf(x) >= 0;
const lookup = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const isUp = (s) => { const c = [...s][0]; return !!c && c !== c.toLowerCase() && c === c.toUpperCase(); };
const capFirstWord = (s) => { const cs = [...s]; if (cs.length)
    cs[0] = cs[0].toUpperCase(); return cs.join(''); };
const matchCase = (orig, rep) => (isUp(orig) && !isUp(rep) ? capFirstWord(rep) : rep);
export function tokenize(cs) {
    const out = [];
    const n = cs.length;
    let i = 0;
    while (i < n) {
        if (isAlnum(cs[i])) {
            let j = i + 1;
            while (j < n && (isAlnum(cs[j]) || ((cs[j] === "'" || cs[j] === '’' || cs[j] === '-') && j + 1 < n && isAlnum(cs[j + 1]))))
                j++;
            const w = cs.slice(i, j).join('');
            out.push({ w, lw: w.toLowerCase().replace(/’/g, "'"), start: i, end: j });
            i = j;
        }
        else
            i++;
    }
    return out;
}
const sl = (cs, a, b) => cs.slice(a, b).join('');
/* ---------------- word upgrades ---------------- */
const ADJ_UP = D.adjUp;
const PH_UP = {};
for (const [p, b] of D.phraseUp)
    PH_UP[p] = [...b];
const WORD_UP = D.wordUp;
const SKIP_VERBS = ['get', 'got', 'use', 'used', 'need', 'needed', 'start', 'started', 'help', 'helped'];
export function scanUpgrades(text, max = 6) {
    const cs = [...text], tk = tokenize(cs), n = tk.length, hits = [];
    const hit = (i, L, better) => hits.push({ start: tk[i].start, end: tk[i + L - 1].end, used: sl(cs, tk[i].start, tk[i + L - 1].end), better: [...better] });
    let i = 0;
    while (i < n) {
        const lw = tk[i].lw;
        if (has(D.int, lw) && i + 1 < n && lookup(ADJ_UP, tk[i + 1].lw)) {
            hit(i, 2, ADJ_UP[tk[i + 1].lw]);
            i += 2;
            continue;
        }
        let matched = false;
        for (const L of [4, 3, 2]) {
            if (i + L <= n) {
                const key = tk.slice(i, i + L).map((t) => t.lw).join(' ');
                const b = lookup(PH_UP, key);
                if (b) {
                    hit(i, L, b);
                    i += L;
                    matched = true;
                    break;
                }
            }
        }
        if (matched)
            continue;
        const wb = lookup(WORD_UP, lw);
        if (wb) {
            const skipFixed = has(SKIP_VERBS, lw) && ((i + 1 < n && has(D.fixedNext, tk[i + 1].lw)) || (i > 0 && has(D.fixedPrev, tk[i - 1].lw)));
            const capSkip = has(D.capWords, lw) && hits.length > 4;
            if (!skipFixed && !capSkip)
                hit(i, 1, wb);
        }
        i++;
    }
    return hits.slice(0, max);
}
const vowelStart = (w) => {
    if (/^(uni|use|eu|one|once)/.test(w))
        return false;
    return /^[aeiou]/.test(w) || /^(hour|honest|heir)/.test(w);
};
function fixArticles(text) {
    const cs = [...text], tk = tokenize(cs);
    let out = '', pos = 0;
    for (let k = 0; k + 1 < tk.length; k++) {
        const t = tk[k];
        if (t.lw !== 'a' && t.lw !== 'an')
            continue;
        const gap = sl(cs, t.end, tk[k + 1].start);
        if (gap !== ' ' && gap !== ' {{')
            continue;
        const want = vowelStart(tk[k + 1].lw) ? 'an' : 'a';
        if (want === t.lw)
            continue;
        out += sl(cs, pos, t.start) + matchCase(t.w, want);
        pos = t.end;
    }
    return out + sl(cs, pos, cs.length);
}
export function applyUpgrades(text, hits, mark = false) {
    const cs = [...text];
    let out = '', pos = 0;
    for (const h of hits)
        out += sl(cs, pos, h.start) + (mark ? '{{' : '') + matchCase(h.used, h.better[0]) + (mark ? '}}' : ''), pos = h.end;
    return fixArticles(out + sl(cs, pos, cs.length));
}
/* ---------------- grammar check ---------------- */
const ERR = D.errPhrases.map(([w, r, y]) => ({ w: w.split(' '), r, y }));
const PAST_BASE = { ...D.irregPast, ...D.regPast };
const SETTLED_REPEAT = ['had', 'that', 'very', 'really', 'so', 'bye', 'no'];
const BE_BLOCK = ['if', 'wish', 'as', 'though'];
export function checkGrammar(text) {
    const cs = [...text], tk = tokenize(cs), n = tk.length;
    const sent = [];
    let sid = 0;
    for (let k = 0; k < n; k++) {
        if (k > 0) {
            const g = sl(cs, tk[k - 1].end, tk[k].start);
            if (/[.!?]/.test(g))
                sid++;
        }
        sent.push(sid);
    }
    const past = {};
    for (let k = 0; k < n; k++)
        if (has(D.pastWords, tk[k].lw) || (tk[k].lw === 'last' && k + 1 < n && sent[k + 1] === sent[k] && has(D.lastWords, tk[k + 1].lw)))
            past[sent[k]] = true;
    const used = new Array(n).fill(false);
    const edits = [];
    const free = (a, b) => { for (let k = a; k <= b; k++)
        if (used[k])
            return false; return true; };
    const push = (a, b, right, why) => { edits.push({ start: tk[a].start, end: tk[b].end, wrong: sl(cs, tk[a].start, tk[b].end), right, why, a, b }); for (let k = a; k <= b; k++)
        used[k] = true; };
    const atStartOrFree = (i) => i === 0 || sent[i - 1] !== sent[i] || !has(D.aux, tk[i - 1].lw);
    const afterAux = (i) => {
        const aux = tk[i].lw, past = aux === 'did' || aux === "didn't";
        let j = i + 1;
        if (past && j < n && has(D.subjects, tk[j].lw))
            j++;
        if (j < n && tk[j].lw === 'not')
            j++;
        if (j >= n || used[j] || sent[j] !== sent[i])
            return false;
        const b = lookup((past ? D.pastToBase : D.thirdToBase), tk[j].lw);
        if (!b)
            return false;
        push(j, j, matchCase(tk[j].w, b), past ? 'After did use the base verb' : 'After does use the base verb');
        return true;
    };
    for (let i = 0; i < n; i++) {
        if (used[i])
            continue;
        const lw = tk[i].lw;
        let done = false;
        for (const e of ERR) {
            const L = e.w.length;
            if (i + L > n || !free(i, i + L - 1))
                continue;
            let ok = true;
            for (let k = 0; k < L; k++)
                if (tk[i + k].lw !== e.w[k]) {
                    ok = false;
                    break;
                }
            if (ok) {
                push(i, i + L - 1, matchCase(tk[i].w, e.r), e.y);
                done = true;
                break;
            }
        }
        if (done)
            continue;
        if (tk[i].w === 'i')
            push(i, i, 'I', 'Always capitalise "I"');
        if (i + 1 < n && !used[i + 1] && sent[i] === sent[i + 1] && lw === tk[i + 1].lw && !has(SETTLED_REPEAT, lw)) {
            push(i, i + 1, tk[i].w, 'Repeated word');
            continue;
        }
        if (has(D.subjects, lw) && i + 1 < n && !used[i + 1] && sent[i] === sent[i + 1]) {
            const v = tk[i + 1].lw;
            const pv = lookup(PAST_BASE, v);
            if (past[sent[i]] && pv && pv !== v && atStartOrFree(i)) {
                push(i + 1, i + 1, matchCase(tk[i + 1].w, pv), 'Use the past tense with a past time word');
                continue;
            }
            if ((lw === 'he' || lw === 'she' || lw === 'it') && v === "don't") {
                push(i + 1, i + 1, "doesn't", 'He/she/it takes doesn\'t');
                afterAux(i + 1);
                continue;
            }
            if ((lw === 'he' || lw === 'she' || lw === 'it') && !past[sent[i]] && lookup(D.third, v) && atStartOrFree(i)) {
                push(i + 1, i + 1, matchCase(tk[i + 1].w, D.third[v]), 'He/she/it needs the -s form of the verb');
                continue;
            }
            if ((lw === 'i' || lw === 'we' || lw === 'you' || lw === 'they') && lookup(D.thirdToBase, v)) {
                push(i + 1, i + 1, matchCase(tk[i + 1].w, D.thirdToBase[v]), 'I/we/you/they use the base verb');
                continue;
            }
            if (v === 'was' && (lw === 'they' || lw === 'we' || lw === 'you')) {
                push(i + 1, i + 1, 'were', 'Use were with ' + lw);
                continue;
            }
            if (v === 'were' && (lw === 'i' || lw === 'he' || lw === 'she' || lw === 'it') && !(i > 0 && sent[i - 1] === sent[i] && has(BE_BLOCK, tk[i - 1].lw))) {
                push(i + 1, i + 1, 'was', 'Use was with ' + lw);
                continue;
            }
        }
        if (lw === 'did' || lw === "didn't" || lw === 'does' || lw === "doesn't") {
            if (afterAux(i))
                continue;
        }
        const m = lookup(D.mass, lw);
        if (m) {
            push(i, i, matchCase(tk[i].w, m), 'This noun is uncountable (no -s)');
            continue;
        }
    }
    for (let i = 0; i + 1 < n; i++) {
        if (used[i] || (tk[i].lw !== 'a' && tk[i].lw !== 'an'))
            continue;
        const e = edits.find((x) => x.a === i + 1);
        const word = e ? (e.right.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/u) || [''])[0] : tk[i + 1].lw;
        const want = vowelStart(word) ? 'an' : 'a';
        if (want !== tk[i].lw)
            push(i, i, matchCase(tk[i].w, want), 'Use "a" before a consonant sound and "an" before a vowel sound');
    }
    for (let k = 0; k < n; k++) {
        if (k > 0 && sent[k - 1] === sent[k])
            continue;
        const e = edits.find((x) => x.a === k);
        if (e) {
            if (/^\p{Ll}/u.test(e.right))
                e.right = capFirstWord(e.right);
        }
        else if (!used[k] && /^\p{Ll}/u.test(tk[k].w))
            push(k, k, capFirstWord(tk[k].w), 'Start a sentence with a capital letter');
    }
    edits.sort((x, y) => x.start - y.start);
    let out = '', pos = 0;
    for (const e of edits) {
        out += sl(cs, pos, e.start) + e.right;
        pos = e.end;
    }
    out += sl(cs, pos, cs.length);
    return { corrected: out, edits: edits.map(({ start, end, wrong, right, why }) => ({ start, end, wrong, right, why })) };
}
export function check(text) {
    const g = checkGrammar(text);
    const hits = scanUpgrades(g.corrected, 6);
    return { corrected: g.corrected, edits: g.edits, upgrades: hits, upgraded: hits.length ? applyUpgrades(g.corrected, hits, false) : g.corrected };
}
/* ---------------- reading-drill scoring ---------------- */
export const normWord = (w) => [...w.toLowerCase().replace(/’/g, "'")].filter((c) => /[a-z0-9']/.test(c)).join('').replace(/^'+|'+$/g, '');
export function lev(a, b) {
    const x = [...a], y = [...b];
    const m = x.length, n = y.length;
    if (!m)
        return n;
    if (!n)
        return m;
    let p = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
        const c = [i];
        for (let j = 1; j <= n; j++)
            c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
        p = c;
    }
    return p[n];
}
export function readScore(page, heard) {
    const a = page.split(/\s+/).map(normWord).filter((w) => w.length), b = heard.split(/\s+/).map(normWord).filter((w) => w.length);
    const lim = Math.min(a.length, b.length + 40), m = b.length;
    const dp = Array.from({ length: lim + 1 }, () => new Array(m + 1).fill(0));
    for (let i = lim - 1; i >= 0; i--)
        for (let j = m - 1; j >= 0; j--)
            dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const ok = new Array(a.length).fill(false);
    const pairs = [];
    let i = 0, j = 0;
    while (i < lim && j < m) {
        if (a[i] === b[j]) {
            ok[i] = true;
            pairs.push([i, j]);
            i++;
            j++;
        }
        else if (dp[i + 1][j] >= dp[i][j + 1])
            i++;
        else
            j++;
    }
    const last = pairs.length ? pairs[pairs.length - 1][0] : -1;
    const wrong = [];
    const anchors = [...pairs, [last + 1, m]];
    let ai = -1, aj = -1;
    for (const [ti, tj] of anchors) {
        const ps = [];
        for (let x = ai + 1; x < ti && x <= last; x++)
            ps.push(x);
        const hs = [];
        for (let y = aj + 1; y < tj; y++)
            hs.push(y);
        const usedH = new Set();
        for (const x of ps) {
            let best = -1, bd = 9;
            const lm = Math.max(1, Math.floor([...a[x]].length / 2));
            for (const y of hs) {
                if (usedH.has(y))
                    continue;
                const d = lev(a[x], b[y]);
                if (d < bd && d <= lm) {
                    bd = d;
                    best = y;
                }
            }
            if (best < 0 && hs.length >= ps.length) {
                const f = hs.find((y) => !usedH.has(y));
                if (f !== undefined)
                    best = f;
            }
            if (best >= 0) {
                usedH.add(best);
                wrong.push({ i: x, word: a[x], heard: b[best], kind: 'say' });
            }
            else
                wrong.push({ i: x, word: a[x], heard: '', kind: 'skip' });
        }
        ai = ti;
        aj = tj;
    }
    const read = last + 1;
    let good = 0;
    for (let k = 0; k < read; k++)
        if (ok[k])
            good++;
    return { read, good, pct: read ? Math.round((good / read) * 100) : 0, words: a.length, wrong };
}
/* ---------------- topic coach ---------------- */
const lowT = (t) => { t = t.replace(/[.?!]+$/, '').trim(); const c = [...t]; if (c.length > 1 && c[0] !== c[0].toLowerCase() && c[1] === c[1].toLowerCase() && !/^I\b/.test(t))
    c[0] = c[0].toLowerCase(); return c.join(''); };
const stripP = (t) => t.toLowerCase().replace(/’/g, "'").replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
export function isEnd(text) { return has(D.endWords, stripP(text)); }
export function coachReply(topic, mode, turn, text, stance = 'pro') {
    const T = lowT(topic || 'this topic');
    if (isEnd(text))
        return mode === 'debate' ? `Well argued! We debated "${topic.replace(/[.?!]+$/, '')}" from both sides. Your coach notes are ready.` : `Great talk about ${T}. Your coach notes are ready.`;
    if (mode === 'debate') {
        const side = stance === 'pro' ? D.con : D.pro;
        return `${D.acks[turn % D.acks.length]} ${side[turn % side.length]} ${D.debateQ[turn % D.debateQ.length]}`;
    }
    return `${D.acks[turn % D.acks.length]} ${D.ladder[turn % D.ladder.length].replace(/\{T\}/g, T)}`;
}

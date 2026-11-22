"""Voca core - Python port. Must give exactly the same output as the TypeScript reference (see tests/vectors.json)."""
import re
import unicodedata
from .data import DATA as D

ADJ_UP = D['adjUp']
PH_UP = {p: b for p, b in D['phraseUp']}
WORD_UP = D['wordUp']
PAST_BASE = {**D['irregPast'], **D['regPast']}
ERR = [(w.split(' '), r, y) for w, r, y in D['errPhrases']]
SKIP_VERBS = ['get', 'got', 'use', 'used', 'need', 'needed', 'start', 'started', 'help', 'helped']
SETTLED_REPEAT = ['had', 'that', 'very', 'really', 'so', 'bye', 'no']
BE_BLOCK = ['if', 'wish', 'as', 'though']


def _is_alnum(c):
    return unicodedata.category(c)[0] in 'LN'


def _is_up(s):
    return bool(s) and s[0] != s[0].lower() and s[0] == s[0].upper()


def _cap(s):
    return s[:1].upper() + s[1:]


def match_case(orig, rep):
    return _cap(rep) if _is_up(orig) and not _is_up(rep) else rep


def tokenize(cs):
    out, n, i = [], len(cs), 0
    while i < n:
        if _is_alnum(cs[i]):
            j = i + 1
            while j < n and (_is_alnum(cs[j]) or (cs[j] in "'’-" and j + 1 < n and _is_alnum(cs[j + 1]))):
                j += 1
            w = ''.join(cs[i:j])
            out.append({'w': w, 'lw': w.lower().replace('’', "'"), 'start': i, 'end': j})
            i = j
        else:
            i += 1
    return out


def _sl(cs, a, b):
    return ''.join(cs[a:b])


def scan_upgrades(text, mx=6):
    cs = list(text)
    tk = tokenize(cs)
    n = len(tk)
    hits = []

    def hit(i, L, better):
        hits.append({'start': tk[i]['start'], 'end': tk[i + L - 1]['end'], 'used': _sl(cs, tk[i]['start'], tk[i + L - 1]['end']), 'better': list(better)})

    i = 0
    while i < n:
        lw = tk[i]['lw']
        if lw in D['int'] and i + 1 < n and tk[i + 1]['lw'] in ADJ_UP:
            hit(i, 2, ADJ_UP[tk[i + 1]['lw']])
            i += 2
            continue
        matched = False
        for L in (4, 3, 2):
            if i + L <= n:
                key = ' '.join(t['lw'] for t in tk[i:i + L])
                if key in PH_UP:
                    hit(i, L, PH_UP[key])
                    i += L
                    matched = True
                    break
        if matched:
            continue
        if lw in WORD_UP:
            skip_fixed = lw in SKIP_VERBS and ((i + 1 < n and tk[i + 1]['lw'] in D['fixedNext']) or (i > 0 and tk[i - 1]['lw'] in D['fixedPrev']))
            cap_skip = lw in D['capWords'] and len(hits) > 4
            if not skip_fixed and not cap_skip:
                hit(i, 1, WORD_UP[lw])
        i += 1
    return hits[:mx]


def _vowel_start(w):
    if re.match(r'^(uni|use|eu|one|once)', w):
        return False
    return bool(re.match(r'^[aeiou]', w) or re.match(r'^(hour|honest|heir)', w))


def _fix_articles(text):
    cs = list(text)
    tk = tokenize(cs)
    out, pos = '', 0
    for k in range(len(tk) - 1):
        t = tk[k]
        if t['lw'] not in ('a', 'an'):
            continue
        if _sl(cs, t['end'], tk[k + 1]['start']) not in (' ', ' {{'):
            continue
        want = 'an' if _vowel_start(tk[k + 1]['lw']) else 'a'
        if want == t['lw']:
            continue
        out += _sl(cs, pos, t['start']) + match_case(t['w'], want)
        pos = t['end']
    return out + _sl(cs, pos, len(cs))


def apply_upgrades(text, hits, mark=False):
    cs = list(text)
    out, pos = '', 0
    for h in hits:
        out += _sl(cs, pos, h['start']) + ('{{' if mark else '') + match_case(h['used'], h['better'][0]) + ('}}' if mark else '')
        pos = h['end']
    return _fix_articles(out + _sl(cs, pos, len(cs)))


def check_grammar(text):
    cs = list(text)
    tk = tokenize(cs)
    n = len(tk)
    sent, sid = [], 0
    for k in range(n):
        if k > 0 and re.search(r'[.!?]', _sl(cs, tk[k - 1]['end'], tk[k]['start'])):
            sid += 1
        sent.append(sid)
    past = {}
    for k in range(n):
        if tk[k]['lw'] in D['pastWords'] or (tk[k]['lw'] == 'last' and k + 1 < n and sent[k + 1] == sent[k] and tk[k + 1]['lw'] in D['lastWords']):
            past[sent[k]] = True
    used = [False] * n
    edits = []

    def free(a, b):
        return not any(used[a:b + 1])

    def push(a, b, right, why):
        edits.append({'start': tk[a]['start'], 'end': tk[b]['end'], 'wrong': _sl(cs, tk[a]['start'], tk[b]['end']), 'right': right, 'why': why, 'a': a, 'b': b})
        for k in range(a, b + 1):
            used[k] = True

    def at_start_or_free(i):
        return i == 0 or sent[i - 1] != sent[i] or tk[i - 1]['lw'] not in D['aux']

    def after_aux(i):
        aux = tk[i]['lw']
        is_past = aux in ('did', "didn't")
        j = i + 1
        if is_past and j < n and tk[j]['lw'] in D['subjects']:
            j += 1
        if j < n and tk[j]['lw'] == 'not':
            j += 1
        if j >= n or used[j] or sent[j] != sent[i]:
            return False
        b = (D['pastToBase'] if is_past else D['thirdToBase']).get(tk[j]['lw'])
        if not b:
            return False
        push(j, j, match_case(tk[j]['w'], b), 'After did use the base verb' if is_past else 'After does use the base verb')
        return True

    for i in range(n):
        if used[i]:
            continue
        lw = tk[i]['lw']
        done = False
        for ew, er, ey in ERR:
            L = len(ew)
            if i + L > n or not free(i, i + L - 1):
                continue
            if all(tk[i + k]['lw'] == ew[k] for k in range(L)):
                push(i, i + L - 1, match_case(tk[i]['w'], er), ey)
                done = True
                break
        if done:
            continue
        if tk[i]['w'] == 'i':
            push(i, i, 'I', 'Always capitalise "I"')
        if i + 1 < n and not used[i + 1] and sent[i] == sent[i + 1] and lw == tk[i + 1]['lw'] and lw not in SETTLED_REPEAT:
            push(i, i + 1, tk[i]['w'], 'Repeated word')
            continue
        if lw in D['subjects'] and i + 1 < n and not used[i + 1] and sent[i] == sent[i + 1]:
            v = tk[i + 1]['lw']
            pv = PAST_BASE.get(v)
            if past.get(sent[i]) and pv and pv != v and at_start_or_free(i):
                push(i + 1, i + 1, match_case(tk[i + 1]['w'], pv), 'Use the past tense with a past time word')
                continue
            if lw in ('he', 'she', 'it') and v == "don't":
                push(i + 1, i + 1, "doesn't", "He/she/it takes doesn't")
                after_aux(i + 1)
                continue
            if lw in ('he', 'she', 'it') and not past.get(sent[i]) and v in D['third'] and at_start_or_free(i):
                push(i + 1, i + 1, match_case(tk[i + 1]['w'], D['third'][v]), 'He/she/it needs the -s form of the verb')
                continue
            if lw in ('i', 'we', 'you', 'they') and v in D['thirdToBase']:
                push(i + 1, i + 1, match_case(tk[i + 1]['w'], D['thirdToBase'][v]), 'I/we/you/they use the base verb')
                continue
            if v == 'was' and lw in ('they', 'we', 'you'):
                push(i + 1, i + 1, 'were', 'Use were with ' + lw)
                continue
            if v == 'were' and lw in ('i', 'he', 'she', 'it') and not (i > 0 and sent[i - 1] == sent[i] and tk[i - 1]['lw'] in BE_BLOCK):
                push(i + 1, i + 1, 'was', 'Use was with ' + lw)
                continue
        if lw in ('did', "didn't", 'does', "doesn't"):
            if after_aux(i):
                continue
        m = D['mass'].get(lw)
        if m:
            push(i, i, match_case(tk[i]['w'], m), 'This noun is uncountable (no -s)')
            continue
    for i in range(n - 1):
        if used[i] or tk[i]['lw'] not in ('a', 'an'):
            continue
        e = next((x for x in edits if x['a'] == i + 1), None)
        if e:
            mm = re.search(r"[^\W_][\w'’-]*", e['right'].lower())
            word = mm.group(0) if mm else ''
        else:
            word = tk[i + 1]['lw']
        want = 'an' if _vowel_start(word) else 'a'
        if want != tk[i]['lw']:
            push(i, i, match_case(tk[i]['w'], want), 'Use "a" before a consonant sound and "an" before a vowel sound')
    for k in range(n):
        if k > 0 and sent[k - 1] == sent[k]:
            continue
        e = next((x for x in edits if x['a'] == k), None)
        if e:
            if e['right'][:1] != e['right'][:1].upper() and e['right'][:1].isalpha():
                e['right'] = _cap(e['right'])
        elif not used[k] and unicodedata.category(tk[k]['w'][0]) == 'Ll':
            push(k, k, _cap(tk[k]['w']), 'Start a sentence with a capital letter')
    edits.sort(key=lambda x: x['start'])
    out, pos = '', 0
    for e in edits:
        out += _sl(cs, pos, e['start']) + e['right']
        pos = e['end']
    out += _sl(cs, pos, len(cs))
    return out, [{k: e[k] for k in ('start', 'end', 'wrong', 'right', 'why')} for e in edits]


def check(text):
    corrected, edits = check_grammar(text)
    hits = scan_upgrades(corrected, 6)
    return {'corrected': corrected, 'edits': edits, 'upgrades': hits, 'upgraded': apply_upgrades(corrected, hits, False) if hits else corrected}


def norm_word(w):
    s = ''.join(c for c in w.lower().replace('’', "'") if re.match(r"[a-z0-9']", c))
    return s.strip("'")


def lev(a, b):
    m, n = len(a), len(b)
    if not m:
        return n
    if not n:
        return m
    p = list(range(n + 1))
    for i in range(1, m + 1):
        c = [i] + [0] * n
        for j in range(1, n + 1):
            c[j] = min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (0 if a[i - 1] == b[j - 1] else 1))
        p = c
    return p[n]


def read_score(page, heard):
    a = [w for w in (norm_word(x) for x in page.split()) if w]
    b = [w for w in (norm_word(x) for x in heard.split()) if w]
    lim, m = min(len(a), len(b) + 40), len(b)
    dp = [[0] * (m + 1) for _ in range(lim + 1)]
    for i in range(lim - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            dp[i][j] = dp[i + 1][j + 1] + 1 if a[i] == b[j] else max(dp[i + 1][j], dp[i][j + 1])
    ok = [False] * len(a)
    pairs = []
    i = j = 0
    while i < lim and j < m:
        if a[i] == b[j]:
            ok[i] = True
            pairs.append((i, j))
            i += 1
            j += 1
        elif dp[i + 1][j] >= dp[i][j + 1]:
            i += 1
        else:
            j += 1
    last = pairs[-1][0] if pairs else -1
    wrong = []
    ai = aj = -1
    for ti, tj in pairs + [(last + 1, m)]:
        ps = [x for x in range(ai + 1, ti) if x <= last]
        hs = list(range(aj + 1, tj))
        used_h = set()
        for x in ps:
            best, bd = -1, 9
            lm = max(1, len(a[x]) // 2)
            for y in hs:
                if y in used_h:
                    continue
                d = lev(a[x], b[y])
                if d < bd and d <= lm:
                    bd, best = d, y
            if best < 0 and len(hs) >= len(ps):
                f = next((y for y in hs if y not in used_h), None)
                if f is not None:
                    best = f
            if best >= 0:
                used_h.add(best)
                wrong.append({'i': x, 'word': a[x], 'heard': b[best], 'kind': 'say'})
            else:
                wrong.append({'i': x, 'word': a[x], 'heard': '', 'kind': 'skip'})
        ai, aj = ti, tj
    read = last + 1
    good = sum(1 for k in range(read) if ok[k])
    return {'read': read, 'good': good, 'pct': _round(good / read * 100) if read else 0, 'words': len(a), 'wrong': wrong}


def _round(x):
    import math
    return int(math.floor(x + 0.5))


def _low_t(t):
    t = re.sub(r'[.?!]+$', '', t).strip()
    c = list(t)
    if len(c) > 1 and c[0] != c[0].lower() and c[1] == c[1].lower() and not re.match(r'^I\b', t):
        c[0] = c[0].lower()
    return ''.join(c)


def _strip_p(t):
    t = t.lower().replace('’', "'")
    t = re.sub(r"[^a-z' ]", ' ', t)
    return re.sub(r'\s+', ' ', t).strip()


def is_end(text):
    return _strip_p(text) in D['endWords']


def coach_reply(topic, mode, turn, text, stance='pro'):
    T = _low_t(topic or 'this topic')
    if is_end(text):
        if mode == 'debate':
            return 'Well argued! We debated "%s" from both sides. Your coach notes are ready.' % re.sub(r'[.?!]+$', '', topic)
        return 'Great talk about %s. Your coach notes are ready.' % T
    if mode == 'debate':
        side = D['con'] if stance == 'pro' else D['pro']
        return '%s %s %s' % (D['acks'][turn % len(D['acks'])], side[turn % len(side)], D['debateQ'][turn % len(D['debateQ'])])
    return '%s %s' % (D['acks'][turn % len(D['acks'])], D['ladder'][turn % len(D['ladder'])].replace('{T}', T))

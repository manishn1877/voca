//! Voca core - Rust port. Zero dependencies (std only), so it builds offline and compiles to WebAssembly:
//!   rustup target add wasm32-unknown-unknown
//!   cargo build --release --target wasm32-unknown-unknown --lib
//! Must give exactly the same output as the TypeScript reference (tests/vectors.json).
pub mod data;
pub mod json;
use data::*;

#[derive(Clone, Debug)]
pub struct Tok { pub w: String, pub lw: String, pub start: usize, pub end: usize }
#[derive(Clone, Debug)]
pub struct Edit { pub start: usize, pub end: usize, pub wrong: String, pub right: String, pub why: String, a: usize }
#[derive(Clone, Debug)]
pub struct Hit { pub start: usize, pub end: usize, pub used: String, pub better: Vec<String> }
#[derive(Clone, Debug)]
pub struct Check { pub corrected: String, pub edits: Vec<Edit>, pub upgrades: Vec<Hit>, pub upgraded: String }
#[derive(Clone, Debug)]
pub struct Wrong { pub i: usize, pub word: String, pub heard: String, pub kind: &'static str }
#[derive(Clone, Debug)]
pub struct Score { pub read: usize, pub good: usize, pub pct: usize, pub words: usize, pub wrong: Vec<Wrong> }

fn has(a: &[&str], x: &str) -> bool { a.iter().any(|y| *y == x) }
fn get<'a>(m: &'a [(&'a str, &'a str)], k: &str) -> Option<&'a str> { m.iter().find(|(a, _)| *a == k).map(|(_, b)| *b) }
fn get_multi<'a>(m: &'a [(&'a str, &'a [&'a str])], k: &str) -> Option<&'a [&'a str]> { m.iter().find(|(a, _)| *a == k).map(|(_, b)| *b) }
fn is_up_c(c: char) -> bool { c.is_uppercase() }
fn is_up(s: &str) -> bool { s.chars().next().map(is_up_c).unwrap_or(false) }
fn cap(s: &str) -> String { let mut c = s.chars(); match c.next() { Some(f) => f.to_uppercase().collect::<String>() + c.as_str(), None => String::new() } }
fn match_case(orig: &str, rep: &str) -> String { if is_up(orig) && !is_up(rep) { cap(rep) } else { rep.to_string() } }
fn sl(cs: &[char], a: usize, b: usize) -> String { cs[a..b].iter().collect() }
fn lower(s: &str) -> String { s.to_lowercase().replace('’', "'") }

pub fn tokenize(cs: &[char]) -> Vec<Tok> {
    let (n, mut i) = (cs.len(), 0);
    let mut out = Vec::new();
    while i < n {
        if cs[i].is_alphanumeric() {
            let mut j = i + 1;
            while j < n && (cs[j].is_alphanumeric() || ((cs[j] == '\'' || cs[j] == '’' || cs[j] == '-') && j + 1 < n && cs[j + 1].is_alphanumeric())) { j += 1; }
            let w = sl(cs, i, j);
            out.push(Tok { lw: lower(&w), w, start: i, end: j });
            i = j;
        } else { i += 1; }
    }
    out
}

pub fn scan_upgrades(text: &str, max: usize) -> Vec<Hit> {
    let cs: Vec<char> = text.chars().collect();
    let tk = tokenize(&cs);
    let n = tk.len();
    let mut hits: Vec<Hit> = Vec::new();
    let skip_verbs = ["get", "got", "use", "used", "need", "needed", "start", "started", "help", "helped"];
    let mut i = 0;
    while i < n {
        let lw = tk[i].lw.as_str();
        if has(INT, lw) && i + 1 < n {
            if let Some(b) = get_multi(ADJ_UP, &tk[i + 1].lw) {
                hits.push(Hit { start: tk[i].start, end: tk[i + 1].end, used: sl(&cs, tk[i].start, tk[i + 1].end), better: b.iter().map(|s| s.to_string()).collect() });
                i += 2; continue;
            }
        }
        let mut matched = false;
        for l in [4usize, 3, 2] {
            if i + l <= n {
                let key = tk[i..i + l].iter().map(|t| t.lw.as_str()).collect::<Vec<_>>().join(" ");
                if let Some(b) = get_multi(PHRASE_UP, &key) {
                    hits.push(Hit { start: tk[i].start, end: tk[i + l - 1].end, used: sl(&cs, tk[i].start, tk[i + l - 1].end), better: b.iter().map(|s| s.to_string()).collect() });
                    i += l; matched = true; break;
                }
            }
        }
        if matched { continue; }
        if let Some(b) = get_multi(WORD_UP, lw) {
            let skip_fixed = has(&skip_verbs, lw) && ((i + 1 < n && has(FIXED_NEXT, &tk[i + 1].lw)) || (i > 0 && has(FIXED_PREV, &tk[i - 1].lw)));
            let cap_skip = has(CAP_WORDS, lw) && hits.len() > 4;
            if !skip_fixed && !cap_skip {
                hits.push(Hit { start: tk[i].start, end: tk[i].end, used: sl(&cs, tk[i].start, tk[i].end), better: b.iter().map(|s| s.to_string()).collect() });
            }
        }
        i += 1;
    }
    hits.truncate(max);
    hits
}

fn vowel_start(w: &str) -> bool {
    for p in ["uni", "use", "eu", "one", "once"] { if w.starts_with(p) { return false; } }
    if let Some(c) = w.chars().next() { if "aeiou".contains(c) { return true; } }
    ["hour", "honest", "heir"].iter().any(|p| w.starts_with(p))
}
fn fix_articles(text: &str) -> String {
    let cs: Vec<char> = text.chars().collect();
    let tk = tokenize(&cs);
    let (mut out, mut pos) = (String::new(), 0usize);
    for k in 0..tk.len().saturating_sub(1) {
        let t = &tk[k];
        if t.lw != "a" && t.lw != "an" { continue; }
        let gap = sl(&cs, t.end, tk[k + 1].start);
        if gap != " " && gap != " {{" { continue; }
        let want = if vowel_start(&tk[k + 1].lw) { "an" } else { "a" };
        if want == t.lw { continue; }
        out += &sl(&cs, pos, t.start);
        out += &match_case(&t.w, want);
        pos = t.end;
    }
    out + &sl(&cs, pos, cs.len())
}
pub fn apply_upgrades(text: &str, hits: &[Hit], mark: bool) -> String {
    let cs: Vec<char> = text.chars().collect();
    let (mut out, mut pos) = (String::new(), 0usize);
    for h in hits {
        out += &sl(&cs, pos, h.start);
        if mark { out += "{{"; }
        out += &match_case(&h.used, &h.better[0]);
        if mark { out += "}}"; }
        pos = h.end;
    }
    fix_articles(&(out + &sl(&cs, pos, cs.len())))
}

fn past_base(v: &str) -> Option<&'static str> { get(REG_PAST, v).or_else(|| get(IRREG_PAST, v)) }

pub fn check_grammar(text: &str) -> (String, Vec<Edit>) {
    let cs: Vec<char> = text.chars().collect();
    let tk = tokenize(&cs);
    let n = tk.len();
    let mut sent = Vec::with_capacity(n);
    let mut sid = 0usize;
    for k in 0..n {
        if k > 0 { let g = sl(&cs, tk[k - 1].end, tk[k].start); if g.contains('.') || g.contains('!') || g.contains('?') { sid += 1; } }
        sent.push(sid);
    }
    let mut past = vec![false; sid + 1];
    for k in 0..n {
        if has(PAST_WORDS, &tk[k].lw) || (tk[k].lw == "last" && k + 1 < n && sent[k + 1] == sent[k] && has(LAST_WORDS, &tk[k + 1].lw)) { past[sent[k]] = true; }
    }
    let mut used = vec![false; n];
    let mut edits: Vec<Edit> = Vec::new();
    // closures can't borrow mutably twice; use small helper fns via macros
    macro_rules! push { ($a:expr, $b:expr, $right:expr, $why:expr) => {{
        let (a, b): (usize, usize) = ($a, $b);
        edits.push(Edit { start: tk[a].start, end: tk[b].end, wrong: sl(&cs, tk[a].start, tk[b].end), right: $right, why: $why.to_string(), a });
        for k in a..=b { used[k] = true; }
    }}; }
    let at_start_or_free = |i: usize| i == 0 || sent[i - 1] != sent[i] || !has(AUX, &tk[i - 1].lw);
    macro_rules! after_aux { ($i:expr) => {{
        let i: usize = $i;
        let aux = tk[i].lw.as_str();
        let is_past = aux == "did" || aux == "didn't";
        let mut j = i + 1;
        if is_past && j < n && has(SUBJECTS, &tk[j].lw) { j += 1; }
        if j < n && tk[j].lw == "not" { j += 1; }
        let mut ok = false;
        if j < n && !used[j] && sent[j] == sent[i] {
            let b = if is_past { get(PAST_TO_BASE, &tk[j].lw) } else { get(THIRD_TO_BASE, &tk[j].lw) };
            if let Some(b) = b {
                push!(j, j, match_case(&tk[j].w, b), if is_past { "After did use the base verb" } else { "After does use the base verb" });
                ok = true;
            }
        }
        ok
    }}; }
    for i in 0..n {
        if used[i] { continue; }
        let lw = tk[i].lw.clone();
        let mut done = false;
        for (ew, er, ey) in ERR_PHRASES {
            let words: Vec<&str> = ew.split(' ').collect();
            let l = words.len();
            if i + l > n || (i..i + l).any(|k| used[k]) { continue; }
            if (0..l).all(|k| tk[i + k].lw == words[k]) {
                push!(i, i + l - 1, match_case(&tk[i].w, er), ey);
                done = true; break;
            }
        }
        if done { continue; }
        if tk[i].w == "i" { push!(i, i, "I".to_string(), "Always capitalise \"I\""); }
        if i + 1 < n && !used[i + 1] && sent[i] == sent[i + 1] && lw == tk[i + 1].lw && !has(&["had", "that", "very", "really", "so", "bye", "no"], &lw) {
            push!(i, i + 1, tk[i].w.clone(), "Repeated word"); continue;
        }
        if has(SUBJECTS, &lw) && i + 1 < n && !used[i + 1] && sent[i] == sent[i + 1] {
            let v = tk[i + 1].lw.clone();
            let pv = past_base(&v);
            let hes = lw == "he" || lw == "she" || lw == "it";
            if past[sent[i]] && pv.map(|p| p != v).unwrap_or(false) && at_start_or_free(i) {
                push!(i + 1, i + 1, match_case(&tk[i + 1].w, pv.unwrap()), "Use the past tense with a past time word"); continue;
            }
            if hes && v == "don't" { push!(i + 1, i + 1, "doesn't".to_string(), "He/she/it takes doesn't"); let _ = after_aux!(i + 1); continue; }
            if hes && !past[sent[i]] && get(THIRD, &v).is_some() && at_start_or_free(i) {
                push!(i + 1, i + 1, match_case(&tk[i + 1].w, get(THIRD, &v).unwrap()), "He/she/it needs the -s form of the verb"); continue;
            }
            if (lw == "i" || lw == "we" || lw == "you" || lw == "they") && get(THIRD_TO_BASE, &v).is_some() {
                push!(i + 1, i + 1, match_case(&tk[i + 1].w, get(THIRD_TO_BASE, &v).unwrap()), "I/we/you/they use the base verb"); continue;
            }
            if v == "was" && (lw == "they" || lw == "we" || lw == "you") { push!(i + 1, i + 1, "were".to_string(), format!("Use were with {}", lw)); continue; }
            if v == "were" && (lw == "i" || lw == "he" || lw == "she" || lw == "it") && !(i > 0 && sent[i - 1] == sent[i] && has(&["if", "wish", "as", "though"], &tk[i - 1].lw)) {
                push!(i + 1, i + 1, "was".to_string(), format!("Use was with {}", lw)); continue;
            }
        }
        if lw == "did" || lw == "didn't" || lw == "does" || lw == "doesn't" { if after_aux!(i) { continue; } }
        if let Some(m) = get(MASS, &lw) { push!(i, i, match_case(&tk[i].w, m), "This noun is uncountable (no -s)"); continue; }
    }
    for i in 0..n.saturating_sub(1) {
        if used[i] || (tk[i].lw != "a" && tk[i].lw != "an") { continue; }
        let word: String = match edits.iter().find(|x| x.a == i + 1) {
            Some(e) => {
                let r: Vec<char> = e.right.to_lowercase().chars().collect();
                let mut k = 0; while k < r.len() && !(r[k].is_alphanumeric()) { k += 1; }
                let mut m = k; if m < r.len() { m += 1; while m < r.len() && (r[m].is_alphanumeric() || r[m] == '_' || r[m] == '\'' || r[m] == '’' || r[m] == '-') { m += 1; } }
                r[k..m].iter().collect()
            }
            None => tk[i + 1].lw.clone(),
        };
        let want = if vowel_start(&word) { "an" } else { "a" };
        if want != tk[i].lw { push!(i, i, match_case(&tk[i].w, want), "Use \"a\" before a consonant sound and \"an\" before a vowel sound"); }
    }
    for k in 0..n {
        if k > 0 && sent[k - 1] == sent[k] { continue; }
        if let Some(e) = edits.iter_mut().find(|x| x.a == k) {
            if e.right.chars().next().map(|c| c.is_lowercase()).unwrap_or(false) { e.right = cap(&e.right); }
        } else if !used[k] && tk[k].w.chars().next().map(|c| c.is_lowercase()).unwrap_or(false) {
            push!(k, k, cap(&tk[k].w), "Start a sentence with a capital letter");
        }
    }
    edits.sort_by_key(|e| e.start);
    let (mut out, mut pos) = (String::new(), 0usize);
    for e in &edits { out += &sl(&cs, pos, e.start); out += &e.right; pos = e.end; }
    out += &sl(&cs, pos, cs.len());
    (out, edits)
}

pub fn check(text: &str) -> Check {
    let (corrected, edits) = check_grammar(text);
    let hits = scan_upgrades(&corrected, 6);
    let upgraded = if hits.is_empty() { corrected.clone() } else { apply_upgrades(&corrected, &hits, false) };
    Check { corrected, edits, upgrades: hits, upgraded }
}

pub fn norm_word(w: &str) -> String {
    let s: String = lower(w).chars().filter(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || *c == '\'').collect();
    s.trim_matches('\'').to_string()
}
pub fn lev(a: &[char], b: &[char]) -> usize {
    let (m, n) = (a.len(), b.len());
    if m == 0 { return n; } if n == 0 { return m; }
    let mut p: Vec<usize> = (0..=n).collect();
    for i in 1..=m {
        let mut c = vec![i; n + 1];
        for j in 1..=n { c[j] = (p[j] + 1).min(c[j - 1] + 1).min(p[j - 1] + if a[i - 1] == b[j - 1] { 0 } else { 1 }); }
        p = c;
    }
    p[n]
}
pub fn read_score(page: &str, heard: &str) -> Score {
    let a: Vec<String> = page.split_whitespace().map(norm_word).filter(|w| !w.is_empty()).collect();
    let b: Vec<String> = heard.split_whitespace().map(norm_word).filter(|w| !w.is_empty()).collect();
    let (lim, m) = (a.len().min(b.len() + 40), b.len());
    let mut dp = vec![vec![0i32; m + 1]; lim + 1];
    for i in (0..lim).rev() { for j in (0..m).rev() { dp[i][j] = if a[i] == b[j] { dp[i + 1][j + 1] + 1 } else { dp[i + 1][j].max(dp[i][j + 1]) }; } }
    let mut ok = vec![false; a.len()];
    let mut pairs: Vec<(usize, usize)> = Vec::new();
    let (mut i, mut j) = (0usize, 0usize);
    while i < lim && j < m {
        if a[i] == b[j] { ok[i] = true; pairs.push((i, j)); i += 1; j += 1; }
        else if dp[i + 1][j] >= dp[i][j + 1] { i += 1; } else { j += 1; }
    }
    let last: i64 = pairs.last().map(|p| p.0 as i64).unwrap_or(-1);
    let mut wrong = Vec::new();
    let (mut ai, mut aj) = (-1i64, -1i64);
    let mut anchors: Vec<(i64, i64)> = pairs.iter().map(|p| (p.0 as i64, p.1 as i64)).collect();
    anchors.push((last + 1, m as i64));
    for (ti, tj) in anchors {
        let ps: Vec<i64> = (ai + 1..ti).filter(|x| *x <= last).collect();
        let hs: Vec<i64> = (aj + 1..tj).collect();
        let mut used_h: Vec<i64> = Vec::new();
        for x in ps {
            let ax: Vec<char> = a[x as usize].chars().collect();
            let (mut best, mut bd) = (-1i64, 9usize);
            let lm = (ax.len() / 2).max(1);
            for &y in &hs {
                if used_h.contains(&y) { continue; }
                let by: Vec<char> = b[y as usize].chars().collect();
                let d = lev(&ax, &by);
                if d < bd && d <= lm { bd = d; best = y; }
            }
            if best < 0 && hs.len() >= (ps_len(ai, ti, last)) { if let Some(f) = hs.iter().find(|y| !used_h.contains(y)) { best = *f; } }
            if best >= 0 { used_h.push(best); wrong.push(Wrong { i: x as usize, word: a[x as usize].clone(), heard: b[best as usize].clone(), kind: "say" }); }
            else { wrong.push(Wrong { i: x as usize, word: a[x as usize].clone(), heard: String::new(), kind: "skip" }); }
        }
        ai = ti; aj = tj;
    }
    let read = (last + 1) as usize;
    let good = (0..read).filter(|k| ok[*k]).count();
    let pct = if read > 0 { ((good as f64 / read as f64) * 100.0 + 0.5).floor() as usize } else { 0 };
    Score { read, good, pct, words: a.len(), wrong }
}
fn ps_len(ai: i64, ti: i64, last: i64) -> usize { (ai + 1..ti).filter(|x| *x <= last).count() }

fn low_t(t: &str) -> String {
    let t = t.trim_end_matches(|c| c == '.' || c == '?' || c == '!').trim().to_string();
    let mut c: Vec<char> = t.chars().collect();
    let starts_i = t.starts_with('I') && t.chars().nth(1).map(|x| !x.is_alphanumeric() && x != '_').unwrap_or(true);
    if c.len() > 1 && c[0].is_uppercase() && !c[1].is_uppercase() && !starts_i { c[0] = c[0].to_lowercase().next().unwrap(); }
    c.into_iter().collect()
}
fn strip_p(t: &str) -> String {
    let t = lower(t);
    let t: String = t.chars().map(|c| if c.is_ascii_lowercase() || c == '\'' || c == ' ' { c } else { ' ' }).collect();
    t.split_whitespace().collect::<Vec<_>>().join(" ")
}
pub fn is_end(text: &str) -> bool { has(END_WORDS, &strip_p(text)) }
pub fn coach_reply(topic: &str, mode: &str, turn: usize, text: &str, stance: &str) -> String {
    let topic = if topic.is_empty() { "this topic" } else { topic };
    let t = low_t(topic);
    if is_end(text) {
        return if mode == "debate" { format!("Well argued! We debated \"{}\" from both sides. Your coach notes are ready.", topic.trim_end_matches(|c| c == '.' || c == '?' || c == '!')) } else { format!("Great talk about {}. Your coach notes are ready.", t) };
    }
    if mode == "debate" {
        let side = if stance == "pro" { CON } else { PRO };
        return format!("{} {} {}", ACKS[turn % ACKS.len()], side[turn % side.len()], DEBATE_Q[turn % DEBATE_Q.len()]);
    }
    format!("{} {}", ACKS[turn % ACKS.len()], LADDER[turn % LADDER.len()].replace("{T}", &t))
}

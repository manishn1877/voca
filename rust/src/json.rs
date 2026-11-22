//! Tiny JSON writer (no dependencies) + the C ABI used by WebAssembly.
use crate::*;
pub fn s(x: &str) -> String {
    let mut o = String::from("\"");
    for c in x.chars() { match c { '"' => o += "\\\"", '\\' => o += "\\\\", '\n' => o += "\\n", '\r' => o += "\\r", '\t' => o += "\\t", c if (c as u32) < 0x20 => o += &format!("\\u{:04x}", c as u32), c => o.push(c) } }
    o.push('"'); o
}
fn arr<T>(v: &[T], f: impl Fn(&T) -> String) -> String { format!("[{}]", v.iter().map(f).collect::<Vec<_>>().join(",")) }
pub fn edit(e: &Edit) -> String { format!("{{\"start\":{},\"end\":{},\"wrong\":{},\"right\":{},\"why\":{}}}", e.start, e.end, s(&e.wrong), s(&e.right), s(&e.why)) }
pub fn hit(h: &Hit) -> String { format!("{{\"start\":{},\"end\":{},\"used\":{},\"better\":{}}}", h.start, h.end, s(&h.used), arr(&h.better, |x| s(x))) }
pub fn check_json(c: &Check) -> String { format!("{{\"corrected\":{},\"edits\":{},\"upgrades\":{},\"upgraded\":{}}}", s(&c.corrected), arr(&c.edits, edit), arr(&c.upgrades, hit), s(&c.upgraded)) }
pub fn score_json(c: &Score) -> String { format!("{{\"read\":{},\"good\":{},\"pct\":{},\"words\":{},\"wrong\":{}}}", c.read, c.good, c.pct, c.words, arr(&c.wrong, |w| format!("{{\"i\":{},\"word\":{},\"heard\":{},\"kind\":{}}}", w.i, s(&w.word), s(&w.heard), s(w.kind)))) }

/* ---- WebAssembly C ABI: voca_alloc / voca_free / voca_check / voca_read / voca_coach; results are NUL-terminated UTF-8 JSON ---- */
use std::ffi::c_char;
fn leak(b: Vec<u8>) -> *mut u8 { Box::into_raw(b.into_boxed_slice()) as *mut u8 }
unsafe fn unleak(p: *mut u8, n: usize) { drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(p, n))); }
#[no_mangle] pub extern "C" fn voca_alloc(n: usize) -> *mut u8 { leak(vec![0u8; n + 1]) }
#[no_mangle] pub unsafe extern "C" fn voca_free(p: *mut u8, n: usize) { if !p.is_null() { unleak(p, n + 1); } }
unsafe fn rd(p: *const u8, n: usize) -> String { String::from_utf8_lossy(std::slice::from_raw_parts(p, n)).into_owned() }
fn out(x: String) -> *mut c_char { let mut b = x.into_bytes(); b.push(0); leak(b) as *mut c_char }
#[no_mangle] pub unsafe extern "C" fn voca_result_len(p: *const c_char) -> usize { let mut n = 0; while *p.add(n) != 0 { n += 1; } n }
#[no_mangle] pub unsafe extern "C" fn voca_result_free(p: *mut c_char) { if !p.is_null() { let n = voca_result_len(p); unleak(p as *mut u8, n + 1); } }
#[no_mangle] pub unsafe extern "C" fn voca_check(p: *const u8, n: usize) -> *mut c_char { out(check_json(&check(&rd(p, n)))) }
#[no_mangle] pub unsafe extern "C" fn voca_read(p1: *const u8, n1: usize, p2: *const u8, n2: usize) -> *mut c_char { out(score_json(&read_score(&rd(p1, n1), &rd(p2, n2)))) }
#[no_mangle] pub unsafe extern "C" fn voca_coach(tp: *const u8, tn: usize, debate: i32, turn: u32, xp: *const u8, xn: usize, con_side: i32) -> *mut c_char {
    out(s(&coach_reply(&rd(tp, tn), if debate != 0 { "debate" } else { "talk" }, turn as usize, &rd(xp, xn), if con_side != 0 { "con" } else { "pro" })))
}

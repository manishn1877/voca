//! Exercises the exact C ABI the browser uses (voca_alloc / voca_check / voca_result_free ...) natively.
use voca_core::json::*;
use std::ffi::c_char;
unsafe fn put(s: &str) -> (*mut u8, usize) { let p = voca_alloc(s.len()); std::ptr::copy_nonoverlapping(s.as_ptr(), p, s.len()); (p, s.len()) }
unsafe fn take(p: *mut c_char) -> String { let n = voca_result_len(p); let s = String::from_utf8(std::slice::from_raw_parts(p as *const u8, n).to_vec()).unwrap(); voca_result_free(p); s }
#[test]
fn abi_roundtrip() { unsafe {
    let (p, n) = put("yesterday i go to the shop"); let r = take(voca_check(p, n)); voca_free(p, n);
    assert!(r.contains("\"corrected\":\"Yesterday I went to the shop\""), "{}", r);
    let (a, an) = put("the weather is thorough today"); let (b, bn) = put("the weather is through today");
    let r2 = take(voca_read(a, an, b, bn)); voca_free(a, an); voca_free(b, bn);
    assert!(r2.contains("\"word\":\"thorough\""), "{}", r2);
    let (t, tn) = put("Gaming"); let (x, xn) = put("end"); let r3 = take(voca_coach(t, tn, 0, 3, x, xn, 0)); voca_free(t, tn); voca_free(x, xn);
    assert!(r3.contains("Great talk about gaming"), "{}", r3);
} }

// Picks the Rust/WebAssembly engine when voca_core.wasm is present, otherwise the TypeScript build. Same API either way.
export async function loadEngine() {
  try {
    const res = await fetch('voca_core.wasm');
    if (!res.ok) throw new Error('no wasm');
    const { instance } = await WebAssembly.instantiate(await res.arrayBuffer(), {});
    const x = instance.exports, enc = new TextEncoder(), dec = new TextDecoder();
    const mem = () => new Uint8Array(x.memory.buffer);
    const put = (s) => { const b = enc.encode(s); const p = x.voca_alloc(b.length); mem().set(b, p); return [p, b.length]; };
    const take = (p) => { const n = x.voca_result_len(p); const s = dec.decode(mem().slice(p, p + n)); x.voca_result_free(p); return JSON.parse(s); };
    return {
      name: 'Rust / WebAssembly',
      check(t) { const [p, n] = put(t); const r = take(x.voca_check(p, n)); x.voca_free(p, n); return r; },
      read(page, heard) { const [a, an] = put(page), [b, bn] = put(heard); const r = take(x.voca_read(a, an, b, bn)); x.voca_free(a, an); x.voca_free(b, bn); return r; },
      coach(topic, mode, turn, text, stance = 'pro') { const [t, tn] = put(topic), [u, un] = put(text); const r = take(x.voca_coach(t, tn, mode === 'debate' ? 1 : 0, turn, u, un, stance === 'con' ? 1 : 0)); x.voca_free(t, tn); x.voca_free(u, un); return r; },
    };
  } catch (e) {
    const m = await import('./js/core.js');
    return { name: 'TypeScript (JavaScript build)', check: m.check, read: m.readScore, coach: m.coachReply };
  }
}

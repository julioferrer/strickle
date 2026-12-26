// AudioWorklet: the bell itself. One damped resonator per partial, pushed by the clapper's force. Striking a ringing bell adds to what is already there.
class Bell extends AudioWorkletProcessor {
  constructor() { super(); this.p = new Map(); this.hits = []; this.want = 0; this.meter = 0; this.port.onmessage = e => this.on(e.data); }
  on(m) {
    if (m.tune) { const seen = new Set(); for (const [id, f, rate, gr, gi, solo] of m.tune) { seen.add(id); const o = this.p.get(id); if (o) { o.F = f; o.D = rate; o.GR = gr; o.GI = gi; o.S = solo; } else this.p.set(id, { a: 0, b: 0, f, F: f, d: rate, D: rate, gr, GR: gr, gi, GI: gi, s: 0, S: solo }); } for (const [id, o] of this.p) if (!o.free && !seen.has(id)) { o.S = 0; if (o.s < 1e-3) this.p.delete(id); } }
    if (m.level !== undefined) { this.want = m.level; }
    if (m.force) { for (const [id, phi] of m.phi) { const o = this.p.get(id); if (o) o.phi = phi; } this.hits.push({ f: m.force, at: -Math.round(.006 * sampleRate), phi: new Map(m.phi) }); this.quick = Math.round(.006 * sampleRate); }   // the volume gets 6 ms to come down before the blow lands
    if (m.damp) this.damp = m.damp;
    if (m.toll) { const { slot, force, tones, when } = m.toll, phi = new Map(); for (const [id, f, rate, gr, gi, u] of tones) { phi.set(id, u); const o = this.p.get(id); if (o) { o.D = rate; o.GR = gr; o.GI = gi; o.slot = slot; } else this.p.set(id, { free: true, slot, a: 0, b: 0, f, F: f, d: rate, D: rate, gr, GR: gr, gi, GI: gi, s: 1, S: 1 }); } this.hits.push({ f: force, at: null, when, slot, phi }); }   // a bell of the carillon: its tones have their volume in them, and go when they have died away
    if (m.hush) (this.hushes ??= []).push(m.hush);
  }
  /** Each tone carries its own share of the volume (o.s), so that playing one tone alone never makes the others swell on their way out. */
  process(_, [[out, right]]) {
    const clock = this.now ?? (typeof currentTime === 'number' ? currentTime : 0); for (const h of this.hits) if (h.at === null) h.at = Math.min(0, -Math.round((h.when - clock) * sampleRate));
    if (this.hushes?.length) this.hushes = this.hushes.filter(h => { if (h.when > clock) return true; for (const o of this.p.values()) if (o.free && (!h.slots || h.slots.includes(o.slot))) o.D += h.rate; return false; });
    const n = out.length, k = 1 - Math.exp(-n / (.025 * sampleRate)), w0 = 2 * Math.PI / sampleRate, fast = this.quick > 0 ? 1 - Math.exp(-n / (.0012 * sampleRate)) : k; this.quick = Math.max(0, (this.quick || 0) - n); out.fill(0);
    for (const [id, o] of this.p) {
      const s0 = o.s, r0 = o.gr, i0 = o.gi; o.f += (o.F - o.f) * k; o.d += (o.D - o.d) * k; o.gr += (o.GR - o.gr) * k; o.gi += (o.GI - o.gi) * k; const to = o.free ? 1 : o.S * this.want; o.s = o.a * o.a + o.b * o.b < 1e-26 ? to : o.s + (to - o.s) * (to < o.s ? fast : k);
      const w = o.f * w0, e = Math.exp(-(o.d + (this.damp || 0)) / sampleRate), c = Math.cos(w) * e, s = Math.sin(w) * e, ds = (o.s - s0) / n, dr = (o.gr - r0) / n, di = (o.gi - i0) / n; let { a, b } = o, g = s0, gr = r0, gi = i0; const kick = this.hits.filter(h => h.phi.has(id)).map(h => [h.f, h.at, h.phi.get(id) / (2 * Math.PI * o.f * sampleRate)]);
      if (!kick.length && a * a + b * b < 1e-26) { o.a = o.b = 0; if (o.free) this.p.delete(id); continue; }
      for (let i = 0; i < n; i++) { const x = a * c + b * s; b = b * c - a * s; a = x; for (const [f, at, q] of kick) if (at + i >= 0 && at + i < f.length) b += f[at + i] * q; g += ds; gr += dr; gi += di; out[i] += g * (gr * b + gi * a); }
      o.a = a; o.b = b;
    }
    for (const h of this.hits) h.at += n; this.hits = this.hits.filter(h => h.at < h.f.length);
    let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(out[i])); const g0 = this.turned ?? 1, need = top > .7 ? .7 / top : 1, g1 = this.turned = need < g0 ? need : Math.min(1, need, g0 + (1 - g0) * (1 - Math.exp(-n / (.5 * sampleRate)))); if (g0 < .9999 || g1 < .9999) for (let i = 0; i < n; i++) out[i] *= g0 + (g1 - g0) * Math.min(1, 4 * i / n);   // many bells at once: the volume steps back within a millisecond and returns over half a second
    for (let i = 0; i < n; i++) { const v = out[i]; out[i] = v > .7 ? .7 + .3 * Math.tanh((v - .7) / .3) : v < -.7 ? -.7 + .3 * Math.tanh((v + .7) / .3) : v; }
    if (right) right.set(out); return true;
  }
}
registerProcessor('bell', Bell);

// AudioWorklet: the bell itself. One damped resonator per partial, pushed by the clapper's force. Striking a ringing bell adds to what is already there.
class Bell extends AudioWorkletProcessor {
  constructor() { super(); this.p = new Map(); this.hits = []; this.level = 0; this.want = 0; this.meter = 0; this.port.onmessage = e => this.on(e.data); }
  on(m) {
    if (m.tune) { const seen = new Set(); for (const [id, f, rate, gr, gi, solo] of m.tune) { seen.add(id); const o = this.p.get(id); if (o) { o.F = f; o.D = rate; o.GR = gr; o.GI = gi; o.S = solo; } else this.p.set(id, { a: 0, b: 0, f, F: f, d: rate, D: rate, gr, GR: gr, gi, GI: gi, s: solo, S: solo }); } for (const [id, o] of this.p) if (!seen.has(id)) { o.S = 0; if (o.s < 1e-3) this.p.delete(id); } }
    if (m.level !== undefined) { this.want = m.level; if (!this.level) this.level = m.level; }
    if (m.force) { for (const [id, phi] of m.phi) { const o = this.p.get(id); if (o) o.phi = phi; } this.hits.push({ f: m.force, at: 0, phi: new Map(m.phi) }); }
    if (m.damp) this.damp = m.damp;
  }
  process(_, [[out, right]]) {
    const n = out.length, k = 1 - Math.exp(-n / (.025 * sampleRate)), w0 = 2 * Math.PI / sampleRate, l0 = this.level; this.level += (this.want - this.level) * k; const dl = (this.level - l0) / n; out.fill(0);
    for (const [id, o] of this.p) {
      const s0 = o.s, r0 = o.gr, i0 = o.gi; o.f += (o.F - o.f) * k; o.d += (o.D - o.d) * k; o.gr += (o.GR - o.gr) * k; o.gi += (o.GI - o.gi) * k; o.s += (o.S - o.s) * k;
      const w = o.f * w0, e = Math.exp(-(o.d + (this.damp || 0)) / sampleRate), c = Math.cos(w) * e, s = Math.sin(w) * e, ds = (o.s - s0) / n, dr = (o.gr - r0) / n, di = (o.gi - i0) / n; let { a, b } = o, g = s0, gr = r0, gi = i0; const kick = this.hits.filter(h => h.phi.has(id)).map(h => [h.f, h.at, h.phi.get(id) / (2 * Math.PI * o.f * sampleRate)]);
      if (!kick.length && a * a + b * b < 1e-26) { o.a = o.b = 0; continue; }
      for (let i = 0; i < n; i++) { const x = a * c + b * s; b = b * c - a * s; a = x; for (const [f, at, q] of kick) if (at + i < f.length) b += f[at + i] * q; g += ds; gr += dr; gi += di; out[i] += g * (gr * b + gi * a); }
      o.a = a; o.b = b;
    }
    for (const h of this.hits) h.at += n; this.hits = this.hits.filter(h => h.at < h.f.length);
    for (let i = 0; i < n; i++) { const v = out[i] * (l0 + dl * i); out[i] = v > .7 ? .7 + .3 * Math.tanh((v - .7) / .3) : v < -.7 ? -.7 + .3 * Math.tanh((v + .7) / .3) : v; }
    if (right) right.set(out); return true;
  }
}
registerProcessor('bell', Bell);

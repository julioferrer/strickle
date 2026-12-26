// The whole chain: shape -> modes -> strike -> sound at a listener's ear.
import { BRONZE } from './fem.js';
import { AIR } from './radiation.js';
import { bellModes, skinSurface, radiateMode } from './voice.js';
import { soundBow, strikeShape, rigidCompliance, strike, IRON } from './strike.js';
/** EMPIRICAL. Metal loss factor of bell bronze, fitted to the decay of 12 partials of two carillon bells (npm run decay). */
export const METAL_LOSS = 2.2e-4;
/** EMPIRICAL. Real clappers stay on the bell 1.7 to 3.3 times longer than solid cast iron should (npm run contact). Taking the clapper this much
 *  softer than iron fits all three measured bells within 15%. Why it is needed isn't known. */
export const CONTACT_SOFTNESS = .03;
/** EMPIRICAL. Clapper ball diameter and mass, a trend through three real carillon clappers (Fletcher et al. 2002). */
export const clapperFor = D => { const d = .167 * D * (D / 1.2) ** -.29; return { radius: d / 2, mass: 1.55 * IRON.rho * Math.PI / 6 * d ** 3 }; };

export const aWeight = f => { const q = f * f; return 1.2589 * 12194 ** 2 * q * q / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2)); };
/** Strike first, then work out the sound. Every mode takes part in the strike; radiation is solved only for those that could be heard:
 *  within `floor` dB of the loudest if they all radiated perfectly, at most `most` of them. The rest are left silent.
 *  Each partial: { n, k, f, rate (1/s), gain [re, im] (Pa per unit modal displacement at the listener), amp (Pa), a, b }. */
export function voice(pts, D, { mat = BRONZE, loss = METAL_LOSS, fMax = 12000, ns = 40, nt = 2, speed = 1, rate = 48000, clapper = clapperFor(D), softness = CONTACT_SOFTNESS, listener = { dist: 5, angle: 0, height: 0 }, t = soundBow(pts), air = AIR, floor = 45, most = 140 } = {}) {
  const { grid, modes } = bellModes(pts, D, mat, { ns, nt, nMin: 0, nMax: 40, fMax }), surf = skinSurface(grid, ns >= 40 ? 2 : 1), spot = strikeShape(grid, modes, t), over = 8;
  const hit = strike(modes, spot.phi, { ...clapper, clapper: { ...IRON, E: IRON.E * softness }, speed, bellRadius: spot.r, mat, rigid: rigidCompliance(grid, mat.rho, spot), dt: 1 / rate / over, keep: over });
  const bound = modes.map((m, i) => { let v = 0; for (const e of surf) { const u = (m.x[3 * e.a] + m.x[3 * e.b]) / 2 * e.nr + (m.x[3 * e.a + 2] + m.x[3 * e.b + 2]) / 2 * e.nz; v += u * u * e.l * e.r; } return 2 * Math.PI * m.f * Math.hypot(hit.a[i], hit.b[i]) * Math.sqrt(v) * aWeight(m.f); });
  if (!modes.length) throw new Error('this bell is so small that all its tones lie above 12 kHz');
  const order = [...modes.keys()].sort((i, j) => bound[j] - bound[i]), lim = bound[order[0]] * 10 ** (-floor / 20), partials = [];
  for (const i of order.slice(0, most)) { if (bound[i] < lim) break; const m = modes[i], r = radiateMode(surf, m, air), g = r.at(listener.dist, listener.height), c = Math.cos(m.n * listener.angle); partials.push({ i, n: m.n, k: m.k, f: m.f, rad: r.rate, rate: r.rate + Math.PI * loss * m.f, gain: [g[0] * c, g[1] * c], amp: Math.hypot(hit.a[i], hit.b[i]) * Math.hypot(...g) * Math.abs(c), bound: bound[i] / bound[order[0]] }); }
  return { D, pts, partials: partials.sort((a, b) => b.amp - a.amp), solved: modes.length, hit, rate };
}
/** The same voice from a casting that isn't round. pairs: Map "n,k" -> { split (ln of the pair's ratio), up (share of the higher tone) }. */
export const parted = (v, pairs) => ({ ...v, partials: v.partials.flatMap(p => { const d = pairs.get(`${p.n},${p.k}`); return d ? [[d.split / 2, d.up], [-d.split / 2, 1 - d.up]].map(([s, w]) => ({ ...p, f: p.f * Math.exp(s), amp: p.amp * w, gain: p.gain.map(g => g * w) })) : [p]; }) });
/** Pressure in pascals at the listener. The last `fade` seconds are faded out so that a long hum doesn't end in a click. */
export function render(v, seconds = 8, fade = 1.5) {
  const rate = v.rate, H = v.hit.history, h = H.length, out = new Float64Array(Math.round(seconds * rate));
  for (const p of v.partials) {
    const [gr, gi] = p.gain, i = p.i, w = 2 * Math.PI * p.f;               // Re[ g * (-i)(a + i b) e^{-iwt} ] = gr*b + gi*a at each instant
    for (let s = 0; s < Math.min(h, out.length); s++) out[s] += gr * H[s][2 * i + 1] + gi * H[s][2 * i];
    const damp = Math.exp(-p.rate / rate), c = Math.cos(w / rate) * damp, sn = Math.sin(w / rate) * damp; let a = H[h - 1][2 * i], b = H[h - 1][2 * i + 1];
    for (let s = h; s < out.length; s++) { const x = a * c + b * sn; b = b * c - a * sn; a = x; out[s] += gr * b + gi * a; }
  }
  const F = Math.min(out.length, Math.round(fade * rate)); for (let i = 0; i < F; i++) out[out.length - 1 - i] *= .5 - .5 * Math.cos(Math.PI * i / F);
  return out;
}
/** ESTIMATE of the strike note, the pitch people sing back. In real bells it sits near half the nominal, because the ear hears the
 *  nominal, twelfth and upper octave (4,0) (5,0) (6,0) as harmonics 2, 3 and 4 of a missing note. Finds the best fit within a tone of there. */
export function strikeNote(partials) {
  const get = n => partials.find(p => p.n === n && p.k === 0), nom = get(4); if (!nom) return null;
  const L = [4, 5, 6].map((n, i) => [get(n), i + 2]).filter(x => x[0]).map(([p, h]) => [p.f / h, p.amp * aWeight(p.f)]); let best = [0, nom.f / 2];
  for (let c = -200; c <= 200; c++) { const f = nom.f / 2 * 2 ** (c / 1200); let s = 0; for (const [g, w] of L) s += w * Math.exp(-((1200 * Math.log2(g / f) / 50) ** 2)); if (s > best[0]) best = [s, f]; } return best[1];
}
export function wav(x, rate, peak = .9) {
  let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); const b = new DataView(new ArrayBuffer(44 + 2 * x.length)), s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); b.setUint32(4, 36 + 2 * x.length, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, 2 * rate, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, 2 * x.length, true);
  for (let i = 0; i < x.length; i++) b.setInt16(44 + 2 * i, Math.round(x[i] / (m || 1) * peak * 32767), true); return { bytes: new Uint8Array(b.buffer), peakPa: m };
}

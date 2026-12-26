// What casting does to a bell. No casting is perfectly round. A wall that is thicker and thinner by turns round the bell splits each ringing mode in two, a hair apart in pitch,
// and the two beat against each other: the bell warbles.
//
// To first order (Hadamard's formula for a free surface) moving the skin outwards by δ changes λ = ω² by ∮ δ (strain energy − λ ρ|u|²/…) over the skin. A mode's energy round the bell is
// C cos²nθ + S sin²nθ, so only the part of δ that goes as cos 2nθ tells the pair apart. Everything else in the flaw moves both together or does nothing.
import { connectivity } from './fem.js';
const L = [x => x * (x - 1) / 2, x => 1 - x * x, x => x * (x + 1) / 2], D = [x => x - .5, x => -2 * x, x => x + .5], g = Math.sqrt(.6), GP = [-g, 0, g], GW = [5 / 9, 8 / 9, 5 / 9];

/** Points on the skin of a solved bell with the two halves of the mode's energy there. Each: { t (0 lip .. 1 crown), side (0 outside, 1 inside), a = r dl weight, both, apart }.
 *  A skin moved outwards by δ(t) all round changes ln f by Σ δ·both; moved by δ(t) cos 2nθ it parts the pair by Σ δ·apart in ln f, (cos − sin). Lengths in metres. */
export function skinEnergy({ R, Z, ns, nt }, mat, { n, lambda, x }) {
  const conn = connectivity(ns, nt), { E, nu, rho } = mat, c0 = E / ((1 + nu) * (1 - 2 * nu)), d1 = c0 * (1 - nu), d2 = c0 * nu, G = E / 2 / (1 + nu), out = [];
  for (let e = 0; e < ns; e++) for (const side of [0, 1]) for (let q = 0; q < 3; q++) {
    const el = 9 * (e * nt + (side ? nt - 1 : 0)), pa = GP[q], pb = side ? 1 : -1; let r = 0, ra = 0, rb = 0, za = 0, zb = 0, U = 0, V = 0, W = 0, Ua = 0, Ub = 0, Va = 0, Vb = 0, Wa = 0, Wb = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const k = conn[el + 3 * i + j], N = L[i](pa) * L[j](pb), A = D[i](pa) * L[j](pb), B = L[i](pa) * D[j](pb), u = x[3 * k], v = x[3 * k + 1], w = x[3 * k + 2];
      r += N * R[k]; ra += A * R[k]; rb += B * R[k]; za += A * Z[k]; zb += B * Z[k]; U += N * u; V += N * v; W += N * w; Ua += A * u; Ub += B * u; Va += A * v; Vb += B * v; Wa += A * w; Wb += B * w;
    }
    const J = ra * zb - rb * za, dr = (a, b) => (a * zb - b * za) / J, dz = (a, b) => (b * ra - a * rb) / J;
    const e1 = dr(Ua, Ub), e2 = (U + n * V) / r, e3 = dz(Wa, Wb), g1 = dz(Ua, Ub) + dr(Wa, Wb), g2 = dr(Va, Vb) - (V + n * U) / r, g3 = dz(Va, Vb) - n * W / r;
    const C = d1 * (e1 * e1 + e2 * e2 + e3 * e3) + 2 * d2 * (e1 * e2 + e1 * e3 + e2 * e3) + G * g1 * g1 - lambda * rho * (U * U + W * W), S = G * (g2 * g2 + g3 * g3) - lambda * rho * V * V;
    const a = r * Math.hypot(ra, za) * GW[q]; out.push({ t: (e + (pa + 1) / 2) / ns, side, a, both: a * (C + S) / (2 * lambda), apart: a * (C - S) / (2 * lambda) });
  }
  return out;
}

/** EMPIRICAL. Typical size of one ripple in the wall, as a part of the mouth's width. Set so that a bell shaped like the one Perrin measured in 1983 splits by about as much as his did. */
export const RIPPLE = 6e-5;
const draws = seed => { let a = seed >>> 0; const u = () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; return () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()); };
const KNOTS = 4;
/** One casting's ripple that goes round `waves` times: for each side of the wall and each of a few heights, [cos, sin] amounts in units of RIPPLE. The same seed always gives the same casting. */
export function ripple(seed, waves) { const g = draws(Math.imul(seed + 1, 7919) + waves * 104729); for (let i = 0; i < 4; i++) g(); return [0, 1].map(() => Array.from({ length: KNOTS }, () => [g() * Math.SQRT1_2, g() * Math.SQRT1_2])); }
/** How this casting parts one mode. { split: ln(f high / f low), at: angle round the bell where the higher of the two moves most }. `skin` from skinEnergy at a mouth of 1 m. */
export function doublet(skin, n, seed) {
  const w = ripple(seed, 2 * n); let c = 0, s = 0;
  for (const p of skin) { const x = Math.min(p.t, 1 - 1e-9) * (KNOTS - 1), i = Math.floor(x), u = x - i, k = w[p.side]; c += p.apart * ((1 - u) * k[i][0] + u * k[i + 1][0]); s += p.apart * ((1 - u) * k[i][1] + u * k[i + 1][1]); }
  return { split: RIPPLE * Math.hypot(c, s), at: Math.atan2(s, c) / (2 * n) };
}
/** Struck (and heard) at angle a, the share of the higher tone: 1 where it moves most, 0 where only the lower one answers. Either end is steady; halfway beats hardest. */
export const share = (d, n, a) => Math.cos(n * (a - d.at)) ** 2;

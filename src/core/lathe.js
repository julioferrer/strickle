// Tuning. Founders cast a bell a little thick, then turn metal off the inside until its tones come true. Metal only comes off.
// Lengths are in mouth diameters, like the profile; tones are followed as ln f.
import { sample } from './profile.js';
const WIDTH = .08;                                                        // how far one pass of the tool reaches along the wall, as a part of its length
const dir = (p, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], end = i === p.length - 1, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return end ? [0, 1] : [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };   // outward normal at a control point
/** Moves the inside of the wall by a_i at each control point: positive adds metal, negative takes it off. The outside stays where it is. */
export const line = (pts, a) => pts.map(([r, z, h], i) => { const n = dir(pts, i), e = a[i]; return [i === pts.length - 1 ? 0 : r - n[0] * e / 2, z - n[1] * e / 2, h + e]; });
/** The shape of one pass at height t: how deep it goes at each control point, deepest place 1. */
export const pass = (n, t) => { const w = Array.from({ length: n }, (_, i) => Math.exp(-(((i / (n - 1) - t) / WIDTH) ** 2))), top = sample(w.map(v => [0, 0, v]), t)[2]; return w.map(v => v / top); };
export const cut = (pts, t, depth) => line(pts, pass(pts.length, t).map(v => -v * depth));
/** On the lathe the wall is carried on 41 control points, not 11: with 11 the thickest place in the drawing is not where the metal really sits, and no cut there comes out right. */
export const FINE = 41;
export const fine = pts => pts.length === FINE ? pts : Array.from({ length: FINE }, (_, i) => i === FINE - 1 ? [...pts.at(-1)] : sample(pts, i / (FINE - 1)));
export const coarse = pts => pts.length === FINE ? pts.filter((_, i) => i % 4 === 0) : pts;
/** A rough casting: the wall comes out too thick in `lumps` places, far enough apart to tell one from the next. Returns the extra metal at each control point. */
export function rough(pts, seed, lumps = 2) {
  let a = seed >>> 0; const u = () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, GAP = .17, on = pts.map(() => 0);
  for (let i = 0; i < 4; i++) u(); const free = .74 - (lumps - 1) * GAP, at = Array.from({ length: lumps }, () => u() * free).sort((p, q) => p - q).map((v, i) => .04 + v + i * GAP);
  for (const t of at) { const d = .003 + .004 * u(); pass(pts.length, t).forEach((v, i) => { on[i] += v * d; }); } return on;
}
/** What cutting 1 mouth-width deep at height t would do to a tone, in ln f. `skin` from skinEnergy: only the inside counts. */
export function effect(skin, n, t) { const p = pass(n, t).map(v => [0, 0, v]); let s = 0; for (const q of skin) if (q.side) s -= q.both * sample(p, Math.min(1 - 1e-9, q.t))[2]; return s; }
/** The next cut worth making. table[h][i] = effect at height HEIGHTS[h] on tone i; off[i] = how sharp tone i is (ln f). Finds the set of cuts, none negative, that brings all the tones closest, and returns the deepest. */
export const HEIGHTS = Array.from({ length: 19 }, (_, i) => .02 + i * .05);
export function plan(table, off, ridge = .002) {                                // coordinate descent on |off + table·d|² + ridge |d|², d >= 0
  const d = table.map(() => 0), e = [...off]; for (let k = 0; k < 1500; k++) table.forEach((row, h) => { let g = ridge * d[h], q = ridge; row.forEach((v, i) => { g += v * e[i]; q += v * v; }); const x = Math.max(0, d[h] - g / q), s = x - d[h]; if (s) { d[h] = x; row.forEach((v, i) => { e[i] += v * s; }); } });
  const h = d.reduce((b, v, i) => v > d[b] ? i : b, 0); return { d, t: HEIGHTS[h], depth: d[h], left: e };
}
/** The founder's gauge: how much thicker than planned the wall is at height t, given the metal still `on` at each control point. */
export const gauge = (on, t) => sample(on.map(v => [0, 0, v]), t)[2];
/** The thickest place left, and how far the wall has gone below the plan anywhere. */
export function thickest(on) { let t = 0, depth = -1, below = 0; for (let q = .02; q <= .92; q += .005) { const v = gauge(on, q); if (v > depth) { depth = v; t = q; } below = Math.max(below, -v); } return { t, depth, below }; }

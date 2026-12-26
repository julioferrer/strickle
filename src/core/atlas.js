// The Atlas: a grid of solved bells. x = tierce, y = quint, in semitones above the prime. Between grid points the shape numbers are blended.
// Where blending is too coarse a square holds a patch, a finer survey of its own. Pieces of a patch where even that fails are cracks: two different bells ring the same notes
// there, and a blend of the two would ring neither. On a crack the map gives the nearest surveyed bell, unblended.
import { apply } from './design.js';
/** The survey's question. Tierce and quint must be hit (weight 1); hum and nominal would like to be octaves of the prime, twelfth and upper octave to be its harmonics. */
export const OK = 5, WISH = [.03, 1, 1, 1, .03, .006, .006], targetAt = (x, y) => [-12, 0, x, y, 12, 19.02, 24];
/** What the survey makes small: squared shape numbers plus squared, weighted misses. sqrt(cost / 33) is a bell's strangeness: 0 for the plain bell; 100 cents lost from the nominal weigh as much as moving every shape number by .5. */
export const costOf = (q, cents) => q.reduce((s, v) => s + v * v, 0) + [0, 4, 5, 6].reduce((s, i) => s + (WISH[i] * cents[i]) ** 2, 0);
const cellOf = o => o && [o[0], [o[1], 0, 0, 0, o[2]], 0, o[3], o[4]];
const blend = (C, w) => { const mix = f => C.reduce((s, c, i) => w[i] > 1e-9 ? s + w[i] * f(c) : s, 0), q = C.find(Boolean)[0].map((_, k) => mix(o => o[0][k])); return { q, pts: apply(q), cents: [0, 1, 2, 3, 4].map(k => mix(o => o[1][k])), strange: mix(o => o[3]), f1: mix(o => o[4]) }; };
/** Weights of a square's corners [here, right, up, both] at (a, b) inside it. On the diagonal, where tierce = quint, only the upper-left triangle exists. */
export const corners = (a, b, diagonal) => diagonal ? [1 - b, 0, b - a, a] : [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b];
/** Unpacks data/atlas/atlas.json into lookups. */
export function openAtlas(d) {
  const { x0, y0, x1, y1, step, nx, ny, ok, cells } = d, good = id => !!cells[id] && cells[id][2] <= ok, patches = {}, shift = Math.round((x0 - y0) / step);
  for (const [id, p] of Object.entries(d.patches ?? {})) patches[id] = { n: p.n, bad: new Set(p.bad), cells: p.nodes.map(cellOf) };
  const inside = (u, n) => { const i = Math.min(n - 2, Math.max(0, Math.floor(u + 1e-9))); return [i, Math.min(1, Math.max(0, u - i))]; };
  const find = (x, y) => {                                                 // the bells around (x, y) and their weights, or null
    if (y < x - 1e-9) return null; if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) return null; const [i, a] = inside((x - x0) / step, nx), [j, b] = inside((y - y0) / step, ny), id = i + j * nx, dg = j - i === shift, w = corners(a, Math.max(b, dg ? a : 0), dg), ids = [id, id + 1, id + nx, id + nx + 1], p = patches[id];
    if (!p) return ids.some((k, s) => w[s] > 1e-9 && !good(k)) ? null : { C: ids.map(k => cells[k]), w }; const m = p.n + 1, [s, e] = inside(a * p.n, m), [t, f] = inside(b * p.n, m), k = s + t * m, dp = dg && s === t, C = [k, k + 1, k + m, k + m + 1].map(q => p.cells[q]), v = corners(e, Math.max(f, dp ? e : 0), dp);
    if (!p.bad.has(s + t * p.n) && !C.some((c, q) => v[q] > 1e-9 && !c)) return { C, w: v };
    let best = -1; for (let q = 0; q < 4; q++) if (C[q] && !(dp && q === 1) && (best < 0 || v[q] > v[best])) best = q; return best < 0 ? null : { C, w: [0, 1, 2, 3].map(q => q === best ? 1 : 0), crack: true, x: x0 + (i + (s + best % 2) / p.n) * step, y: y0 + (j + (t + (best >> 1)) / p.n) * step };   // on a crack: the nearest surveyed bell, as it is
  };
  /** What the map says at (x, y): { q, pts, x, y (what it rings), cents [hum..], strange, f1, crack, swapped }, or null where no bell was found. Below the diagonal the two notes change places. */
  const at = (x, y) => { const swapped = y < x, r = swapped ? find(y, x) : find(x, y); if (!r) return null; const u = r.x ?? Math.min(x, y), v = r.y ?? Math.max(x, y); return { ...blend(r.C, r.w), x: swapped ? v : u, y: swapped ? u : v, crack: !!r.crack, swapped }; }, crack = (x, y) => !!(y < x ? find(y, x) : find(x, y))?.crack;
  /** Is (x, y) on the paper at all? Below the diagonal only where its mirror image is. */
  const on = (x, y) => { const a = Math.min(x, y), b = Math.max(x, y); return a >= x0 && a <= x1 && b >= y0 && b <= y1; };
  return { ...d, patches, good, at, crack, on, X: i => x0 + i * step, Y: j => y0 + j * step };
}
const PER = 37, cap = v => Math.max(-32000, Math.min(32000, Math.round(v)));   // q x 33, hum and nominal error, strangeness, prime
const put = (a, o, c) => { c[0].forEach((v, k) => { a[o + k] = Math.round(v * 1500); }); a[o + 33] = cap(c[1][0] * 10); a[o + 34] = cap(c[1][4] * 10); a[o + 35] = cap(c[3] * 5000); a[o + 36] = Math.round(c[4] * 20); };
const get = (a, o) => [Array.from(a.subarray(o, o + 33), v => v / 1500), [a[o + 33] / 10, 0, 0, 0, a[o + 34] / 10], 0, a[o + 35] / 5000, a[o + 36] / 20];
/** Pack for the page: 16-bit numbers as text. Unsolved cells keep only a reason code. */
export function packAtlas(d) {
  const extra = Object.entries(d.patches ?? {}), all = d.cells.map(c => c && c[2] <= d.ok ? c : -1 - why(c)); for (const [, p] of extra) all.push(...p.nodes.map(o => cellOf(o) ?? -1));
  const a = new Int16Array(all.length * PER); all.forEach((c, i) => { if (typeof c === 'number') a[i * PER + 36] = c; else put(a, i * PER, c); }); const { x0, x1, y0, y1, step, nx, ny, ok } = d, b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return { x0, x1, y0, y1, step, nx, ny, ok, fine: extra.map(([id, p]) => [+id, p.n, p.bad]), data: btoa(s) };
}
export function unpackAtlas(p) {
  const b = Uint8Array.from(atob(p.data), c => c.charCodeAt(0)), a = new Int16Array(b.buffer), why = [], patches = {}, read = i => a[i * PER + 36] <= 0 ? null : get(a, i * PER), N = p.nx * p.ny, cells = Array.from({ length: N }, (_, i) => { const c = read(i); if (!c) why[i] = -1 - a[i * PER + 36]; return c; });
  let k = N; for (const [id, n, bad] of p.fine ?? []) patches[id] = { n, bad, nodes: Array.from({ length: (n + 1) ** 2 }, () => { const c = read(k++); return c && [c[0], c[1][0], c[1][4], c[3], c[4]]; }) }; return { ...openAtlas({ ...p, data: null, fine: null, cells, patches }), why };
}
/** What stopped the closest attempt: 1 thin wall, 2 thick wall, 3 sharp bend, 4 absurd size, 5 runs into itself, 0 the tones themselves. */
const why = c => c?.[5] ? 1 + ['thin', 'thick', 'bend', 'size', 'cross'].indexOf(c[5]) : 0;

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
    let best = -1; for (let q = 0; q < 4; q++) if (C[q] && !(dp && q === 1) && (best < 0 || v[q] > v[best])) best = q; if (best < 0) return null; let other = null, far = 0; for (let q = 0; q < 4; q++) if (C[q] && q !== best && !(dp && q === 1)) { const A = apply(C[best][0]), B = apply(C[q][0]), d = Math.max(...A.map((a, k) => Math.hypot(a[0] - B[k][0], a[1] - B[k][1]))); if (d > far) { far = d; other = { pts: B, f1: C[q][4], strange: C[q][3], cents: C[q][1] }; } } return { C, other, far, w: [0, 1, 2, 3].map(q => q === best ? 1 : 0), crack: true, x: x0 + (i + (s + best % 2) / p.n) * step, y: y0 + (j + (t + (best >> 1)) / p.n) * step };   // on a crack: the nearest surveyed bell, as it is
  };
  /** What the map says at (x, y): { q, pts, x, y (what it rings), cents [hum..], strange, f1, crack, swapped }, or null where no bell was found. Below the diagonal the two notes change places. */
  const at = (x, y) => { const swapped = y < x, r = swapped ? find(y, x) : find(x, y); if (!r) return null; const u = r.x ?? Math.min(x, y), v = r.y ?? Math.max(x, y); return { ...blend(r.C, r.w), x: swapped ? v : u, y: swapped ? u : v, crack: !!r.crack, other: r.other, far: r.far, swapped }; }, crack = (x, y) => !!(y < x ? find(y, x) : find(x, y))?.crack;
  /** Is (x, y) on the paper at all? Below the diagonal only where its mirror image is. */
  const on = (x, y) => { const a = Math.min(x, y), b = Math.max(x, y); return a >= x0 && a <= x1 && b >= y0 && b <= y1; };
  return { ...d, patches, good, at, crack, on, X: i => x0 + i * step, Y: j => y0 + j * step };
}
// Packing for the page. Each bell is 37 whole numbers, written as the difference from what its neighbours suggest: mostly one byte each, a third of plain 16-bit numbers.
const UNIT = [...Array(33).fill(300), 5, 5, 1000, 20], ints = c => [...c[0], c[1][0], c[1][4], c[3], c[4]].map((v, k) => Math.round(v * UNIT[k])), real = a => { const v = a.map((x, k) => x / UNIT[k]); return [v.slice(0, 33), [v[33], 0, 0, 0, v[34]], 0, v[35], v[36]]; }, NONE = Array(37).fill(0);
/** Walks every bell of the map in a fixed order, patches after the grid. `visit(place, guess)` returns the bell's numbers or null; packing and unpacking make the same guesses. */
function walk(nx, ny, fine, visit) {
  const grid = [], at = (i, j) => i < 0 || j < 0 ? null : grid[i + j * nx]; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const l = at(i - 1, j), u = at(i, j - 1), d = l && u && at(i - 1, j - 1); grid.push(visit({ id: i + j * nx }, d ? l.map((v, k) => v + u[k] - d[k]) : l ?? u ?? NONE)); }
  return { grid, nodes: fine.map(([id, n], p) => { const C = [grid[id], grid[id + 1], grid[id + nx], grid[id + nx + 1]], dg = !C[1], m = n + 1; return Array.from({ length: m * m }, (_, k) => { const i = k % m, j = (k - i) / m; if (i % n === 0 && j % n === 0) return C[(i ? 1 : 0) + (j ? 2 : 0)]; const w = corners(i / n, dg ? Math.max(i, j) / n : j / n, dg); return visit({ p, k }, NONE.map((_, q) => Math.round(C.reduce((s, c, e) => c ? s + w[e] * c[q] : s, 0)))); }); }) };
}
export function packAtlas(d) {
  const { x0, x1, y0, y1, step, nx, ny, ok } = d, P = Object.entries(d.patches ?? {}), fine = P.map(([id, p]) => [+id, p.n, p.bad]), out = [], why = [], put = v => { let u = v < 0 ? -2 * v - 1 : 2 * v; while (u > 127) { out.push(u & 127 | 128); u = Math.floor(u / 128); } out.push(u); };
  walk(nx, ny, fine, ({ id, p, k }, guess) => { const c = p === undefined ? d.cells[id] : cellOf(P[p][1].nodes[k]); if (!c || c[2] > ok) { out.push(0); if (p === undefined && d.cells[id]) why.push([id, stopped(c)]); return null; } out.push(1); const a = ints(c); a.forEach((v, q) => put(v - guess[q])); return a; });
  let s = ''; for (const b of out) s += String.fromCharCode(b); return { x0, x1, y0, y1, step, nx, ny, ok, fine, why, data: btoa(s) };
}
export function unpackAtlas(z) {
  const b = atob(z.data), why = []; let o = 0; for (const [id, r] of z.why) why[id] = r; const get = () => { let u = 0, m = 1, v; do { v = b.charCodeAt(o++); u += (v & 127) * m; m *= 128; } while (v > 127); return u % 2 ? -(u + 1) / 2 : u / 2; };
  const { grid, nodes } = walk(z.nx, z.ny, z.fine, (_, guess) => b.charCodeAt(o++) ? guess.map(g => g + get()) : null), patches = {}; if (o !== b.length) throw new Error('the map is damaged');
  z.fine.forEach(([id, n, bad], p) => { patches[id] = { n, bad, nodes: nodes[p].map(a => { const c = a && real(a); return c && [c[0], c[1][0], c[1][4], c[3], c[4]]; }) }; }); return { ...openAtlas({ ...z, data: null, fine: null, cells: grid.map(a => a && real(a)), patches }), why };
}
/** What stopped the closest attempt: 1 thin wall, 2 thick wall, 3 sharp bend, 4 absurd size, 5 runs into itself, 0 the tones themselves. */
const stopped = c => c?.[5] ? 1 + ['thin', 'thick', 'bend', 'size', 'cross'].indexOf(c[5]) : 0;

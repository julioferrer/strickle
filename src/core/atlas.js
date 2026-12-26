// The Atlas: a grid of solved bells. x = tierce, y = quint, in semitones above the prime. Between grid points the shape numbers are blended.
// Where blending is too coarse a square holds a patch, a finer survey of its own; pieces of a patch where even that fails are faults, and the map offers no bell there.
import { apply, castable } from './design.js';
const cellOf = o => o && [o[0], [o[1], 0, 0, 0, o[2]], 0, o[3], o[4]];
const blend = (C, w) => { const mix = f => C.reduce((s, c, i) => w[i] > 1e-9 ? s + w[i] * f(c) : s, 0), q = C.find(Boolean)[0].map((_, k) => mix(o => o[0][k])); return { q, pts: apply(q), cents: [0, 1, 2, 3, 4].map(k => mix(o => o[1][k])), move: mix(o => o[3]), f1: mix(o => o[4]) }; };
/** Unpacks data/atlas/atlas.json into lookups. */
export function openAtlas(d) {
  const { x0, y0, x1, y1, step, nx, ny, ok, cells } = d, good = id => !!cells[id] && cells[id][2] <= ok, patches = {};
  for (const [id, p] of Object.entries(d.patches ?? {})) patches[id] = { n: p.n, bad: new Set(p.bad), cells: p.nodes.map(cellOf) };
  const inside = (u, n) => { const i = Math.min(n - 2, Math.max(0, Math.floor(u))); return [i, Math.min(1, Math.max(0, u - i))]; }, four = (a, b) => [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b];
  const find = (x, y) => {                                                 // the four bells around (x, y) and their weights, or why there are none
    if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) return 'sea'; const [i, a] = inside((x - x0) / step, nx), [j, b] = inside((y - y0) / step, ny), id = i + j * nx, w = four(a, b), ids = [id, id + 1, id + nx, id + nx + 1]; if (ids.some((k, s) => w[s] > 1e-9 && !good(k))) return 'sea';
    const p = patches[id]; if (!p) return { C: ids.map(k => cells[k]), w }; const m = p.n + 1, [s, e] = inside(a * p.n, m), [t, f] = inside(b * p.n, m), k = s + t * m, C = [k, k + 1, k + m, k + m + 1].map(q => p.cells[q]), v = four(e, f); return p.bad.has(s + t * p.n) && Math.max(...v) < 1 - 1e-9 || C.some((c, q) => v[q] > 1e-9 && !c) ? 'fault' : { C, w: v };
  };
  /** What the map says at (x, y), or null where it offers no bell: { q, pts, cents [hum..], move, f1 }. */
  const at = (x, y) => { const r = find(x, y); return typeof r === 'string' ? null : blend(r.C, r.w); }, fault = (x, y) => find(x, y) === 'fault';
  /** Nearest grid cell, solved or not. */
  const cell = (x, y) => { const i = Math.round((x - x0) / step), j = Math.round((y - y0) / step); return i < 0 || j < 0 || i >= nx || j >= ny ? undefined : cells[i + j * nx]; };
  return { ...d, patches, good, at, fault, cell, X: i => x0 + i * step, Y: j => y0 + j * step };
}
const PER = 37, cap = v => Math.max(-32000, Math.min(32000, Math.round(v)));   // q x 33, hum and nominal error, move, prime
const put = (a, o, c) => { c[0].forEach((v, k) => { a[o + k] = Math.round(v * 1500); }); a[o + 33] = cap(c[1][0] * 10); a[o + 34] = cap(c[1][4] * 10); a[o + 35] = cap(c[3] * 5000); a[o + 36] = Math.round(c[4] * 20); };
const get = (a, o) => [Array.from(a.subarray(o, o + 33), v => v / 1500), [a[o + 33] / 10, 0, 0, 0, a[o + 34] / 10], 0, a[o + 35] / 5000, a[o + 36] / 20];
/** Pack for the page: 16-bit numbers as text. Unsolved cells keep only a reason code. */
export function packAtlas(d) {
  const extra = Object.entries(d.patches ?? {}), all = d.cells.map(c => c && c[2] <= d.ok ? c : -1 - whySea(c)); for (const [, p] of extra) all.push(...p.nodes.map(o => cellOf(o) ?? -1));
  const a = new Int16Array(all.length * PER); all.forEach((c, i) => { if (typeof c === 'number') a[i * PER + 36] = c; else put(a, i * PER, c); }); const { x0, x1, y0, y1, step, nx, ny, ok } = d, b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return { x0, x1, y0, y1, step, nx, ny, ok, fine: extra.map(([id, p]) => [+id, p.n, p.bad]), data: btoa(s) };
}
export function unpackAtlas(p) {
  const b = Uint8Array.from(atob(p.data), c => c.charCodeAt(0)), a = new Int16Array(b.buffer), why = [], patches = {}, read = i => a[i * PER + 36] <= 0 ? null : get(a, i * PER), N = p.nx * p.ny, cells = Array.from({ length: N }, (_, i) => { const c = read(i); if (!c) why[i] = -1 - a[i * PER + 36]; return c; });
  let k = N; for (const [id, n, bad] of p.fine ?? []) patches[id] = { n, bad, nodes: Array.from({ length: (n + 1) ** 2 }, () => { const c = read(k++); return c && [c[0], c[1][0], c[1][4], c[3], c[4]]; }) }; return { ...openAtlas({ ...p, data: null, fine: null, cells, patches }), why };
}
/** Which limit the closest attempt ran into: 1 thin wall, 2 thick wall, 3 sharp bend, 4 absurd size or runs into itself, 0 none of them. */
export const whySea = c => !c ? 0 : /size|cross/.test(castable(apply(c[0]), .02)) ? 4 : c[7] < .4 ? 3 : c[5] < .0168 ? 1 : c[6] > .1 ? 2 : 0;

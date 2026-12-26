// From a solved bell to what it sounds like: all its modes, how each one radiates, and how fast each dies away.
import { BellSolver, BRONZE } from './fem.js';
import { mesh } from './profile.js';
import { surface, radiate, AIR } from './radiation.js';

/** Every mode up to fMax, harmonics nMin..nMax (0 breathing and twisting, 1 swinging, 2 and up the ringing ones), for a bell hanging free.
 *  Shapes are scaled to unit modal mass over the whole solid. The solver leaves out the factor from going round the axis (π, or 2π for n = 0), so it is put in here. */
export function bellModes(pts, D, mat = BRONZE, opt = {}) { const { ns = 40, nt = 2 } = opt; return modesOf(mesh(pts, D, ns, nt), mat, { ...opt, ns, nt, size: D }); }
export const modesOf = (...a) => { const g = findingModes(...a); let s; do s = g.next(); while (!s.done); return s.value; };
/** The same as a generator, pausing after each harmonic. */
export function* findingModes(g, mat, { ns, nt, nMin = 2, nMax = 20, fMax = 8000, size = 1 }) {
  const s = new BellSolver(ns, nt); s.assemble(g.R, g.Z, mat); const out = [];
  for (let n = nMin; n <= nMax; n++) { yield; let c = 4, m; for (;;) { m = s.modes(n, c, { shiftHz: 60 / size, steps: 2 * c + 24 }); if (m.at(-1).f > fMax || c >= 28) break; c += 6; } let any = 0; const c0 = 1 / Math.sqrt(n ? Math.PI : 2 * Math.PI); m.forEach((o, k) => { if (o.f <= fMax) { out.push({ n, k, f: o.f, x: o.x.map(v => v * c0) }); any++; } }); if (!any && n > 1) break; }
  return { grid: g, modes: out.sort((a, b) => a.f - b.f) };
}
/** The bell's skin as a closed chain of nodes: up the outside, down the inside, across the lip. `skip` thins it (must divide 2 ns). */
export function skin({ ns, nt }, skip = 1) { const m = 2 * nt + 1, n = 2 * ns + 1, id = []; for (let i = 0; i < n; i += skip) id.push(i * m); for (let i = n - 1; i >= 0; i -= skip) id.push(i * m + m - 1); id.push((m - 1) / 2, 0); return id; }
export function skinSurface(grid, skip = 1) { const id = skin(grid, skip), s = surface(id.map(i => [grid.R[i], grid.Z[i]])); let k = 0; for (let e = 0; e + 1 < id.length; e++) { const a = id[e], b = id[e + 1]; if (Math.hypot(grid.R[a] - grid.R[b], grid.Z[a] - grid.Z[b]) < 1e-12) continue; s[k].a = a; s[k++].b = b; } return s; }
/** Radiation of one mode vibrating with unit modal amplitude (energy ω²/2). `rate` is the amplitude decay rate in 1/s caused by sound alone. */
export function radiateMode(surf, mode, air = AIR) {
  const w = 2 * Math.PI * mode.f, x = mode.x, vn = surf.map(e => w * ((x[3 * e.a] + x[3 * e.b]) / 2 * e.nr + (x[3 * e.a + 2] + x[3 * e.b + 2]) / 2 * e.nz)), r = radiate(surf, vn, mode.n, mode.f, air);
  return { ...r, vn, rate: r.power / (w * w) };
}
export const DB = 20 / Math.LN10;                                         // amplitude decay rate 1/s -> dB/s

// npm run atlas-refine: solves the bell at the centre of every square of the map. Where blending the corners is off by more than 6 cents, the square is surveyed again on a
// 2 x 2 grid, and where that isn't enough, 4 x 4. Pieces that still fail are recorded as faults: places where the bell's way of moving switches and no blend is honest.
import { Worker, isMainThread, parentPort } from 'node:worker_threads'; import { readFileSync, writeFileSync } from 'node:fs'; import { cpus } from 'node:os';
import { descendFine, partials, partialsFine, castable, apply } from '../src/core/design.js'; import { BRONZE } from '../src/core/fem.js'; import { openAtlas } from '../src/core/atlas.js';
const TOL = 6, LEVELS = [2, 4], W = [.08, 1, 1, 1, .08, .015, .015], T = (x, y) => [-12, 0, x, y, 12, 19.02, 24], mixq = (Q, w) => Q[0].map((_, k) => Q.reduce((s, q, i) => s + w[i] * q[k], 0));
/** Error of a blend at a square's centre: worst of all five tones against the blended claim. */
function centre(c, x, y) { const q = mixq(c.map(o => o.q), [.25, .25, .25, .25]), hum = c.reduce((s, o) => s + o.hum / 4, 0), nom = c.reduce((s, o) => s + o.nom / 4, 0); let f; try { f = partialsFine(apply(q)); } catch { return 999; } const e = [-1200 + hum, 0, 100 * x, 100 * y, 1200 + nom].map((t, i) => Math.abs(1200 * Math.log2(f[i] / f[1]) - t)), p = Math.abs(1200 * Math.log2(f[1] / c.reduce((s, o) => s + o.f1 / 4, 0))); return castable(apply(q), .06) ? 999 : Math.max(...e, p / 2); }
/** Live mesh minus converged mesh, in semitones: nearly the same all over a square, so measure it once and start every solve with it. */
function lead(q) { const p = apply(q), a = partials(p, 1, BRONZE, false, 7).modes.map(m => m.f), b = partialsFine(p, 1, BRONZE, 7); return b.map((v, i) => 12 * Math.log2(a[i] / a[1]) - 12 * Math.log2(v / b[1])); }
function solve(x, y, nears, offset) { let best = null; for (const near of nears) { const r = descendFine(T(x, y), { q0: near, near, mu0: 1, muEnd: 1, weights: W, maxIter: 9, tol: 1.2, offset }); if (!r || castable(r.pts, .02)) continue; if (!best || r.worst < best.worst) best = r; if (best.worst <= 5) break; } return best && best.worst <= 5 ? { q: best.q, hum: best.cents[0], nom: best.cents[4], move: best.move, f1: best.f[1] } : null; }
if (!isMainThread) parentPort.on('message', ({ id, x, y, step, c }) => {
  const e = centre(c, x + step / 2, y + step / 2); if (e <= TOL) { parentPort.postMessage({ id, e }); return; }
  const off = lead(mixq(c.map(o => o.q), [.25, .25, .25, .25]));
  for (const n of LEVELS) {
    const m = n + 1, N = Array(m * m).fill(null), h = step / n; N[0] = c[0]; N[n] = c[1]; N[n * m] = c[2]; N[n * m + n] = c[3];
    const order = [...N.keys()].filter(k => !N[k]).sort((a, b) => { const d = k => { const i = k % m, j = (k - i) / m; return Math.min(i, n - i) + Math.min(j, n - j); }; return d(a) - d(b); });
    for (const k of order) { const i = k % m, j = (k - i) / m, a = i / n, b = j / n, w = [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b], near = N.map((o, q) => [o, Math.hypot(q % m - i, Math.floor(q / m) - j)]).filter(o => o[0]).sort((p, q) => p[1] - q[1])[0][0].q; N[k] = solve(x + i * h, y + j * h, [mixq(c.map(o => o.q), w), near], off); }
    const bad = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const s = [i + j * m, i + 1 + j * m, i + (j + 1) * m, i + 1 + (j + 1) * m].map(k => N[k]); if (s.some(o => !o) || centre(s, x + (i + .5) * h, y + (j + .5) * h) > 8) bad.push(i + j * n); }
    if (!bad.length || n === LEVELS.at(-1)) { parentPort.postMessage({ id, e, n, nodes: N, bad }); return; }
  }
});
else {
  const FILE = new URL('../data/atlas/atlas.json', import.meta.url), raw = JSON.parse(readFileSync(FILE)); delete raw.patches; const A = openAtlas(raw), t0 = performance.now(), jobs = [], node = c => ({ q: c[0], hum: c[1][0], nom: c[1][4], move: c[3], f1: c[4] });
  for (let j = 0; j + 1 < A.ny; j++) for (let i = 0; i + 1 < A.nx; i++) { const id = i + j * A.nx, k = [id, id + 1, id + A.nx, id + A.nx + 1]; if (k.every(A.good)) jobs.push({ id, x: A.X(i), y: A.Y(j), step: A.step, c: k.map(q => node(A.cells[q])) }); } const total = jobs.length, patches = {}, err = []; let badArea = 0, k8 = 0;
  for (let i = total - 1, s = 7; i > 0; i--) { s = s * 16807 % 2147483647; const k = s % (i + 1); [jobs[i], jobs[k]] = [jobs[k], jobs[i]]; }   // mixed order, so the time left can be judged
  const workers = Array.from({ length: Math.max(1, cpus().length - 3) }, () => new Worker(new URL(import.meta.url))); let left = total;
  await new Promise(done => { for (const w of workers) { const give = () => { const j = jobs.shift(); if (j) w.postMessage(j); }; w.on('message', m => { err.push(m.e); if (m.n) { patches[m.id] = { n: m.n, bad: m.bad, nodes: m.nodes.map(o => o && [o.q.map(v => +v.toFixed(3)), +o.hum.toFixed(1), +o.nom.toFixed(1), +o.move.toFixed(3), +o.f1.toFixed(2)]) }; badArea += m.bad.length / m.n ** 2; if (m.n === LEVELS.at(-1)) k8++; } if (!--left) done(); if (left % 100 === 0) console.log(`${left} squares left, ${((performance.now() - t0) / 1000).toFixed(0)} s`); give(); }); give(); } });
  for (const w of workers) w.terminate(); writeFileSync(FILE, JSON.stringify({ ...raw, patches }).replace(/\],\[\[/g, '],\n[[')); err.sort((a, b) => a - b);
  console.log(`${total} squares; centre error median ${err[total >> 1].toFixed(2)}, 90% ${err[Math.floor(.9 * total)].toFixed(1)}. Surveyed finer: ${Object.keys(patches).length} (${k8} at 4 x 4). Left as faults: ${(100 * badArea / total).toFixed(2)}% of the land. ${((performance.now() - t0) / 1000).toFixed(0)} s`);
}

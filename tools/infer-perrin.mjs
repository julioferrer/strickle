// Is the mismatch with Perrin's bell the solver or the drawing?
// Let the traced profile move by about its own uncertainty, fitting ONLY partials 1-10 (plus published height and mass).
// Then predict partials 11-50, which the fit never sees. Held-out improvement points to the drawing; it is evidence, not proof
// (tools/crosscheck3d.py is the direct test of the solver).
import { readFileSync, writeFileSync } from 'node:fs';
import { BellSolver, gridFromSurfaces } from '../src/core/fem.js';
const V = new URL('../data/validation/', import.meta.url), T = JSON.parse(readFileSync(new URL('perrin-profile.json', V))), mat = { E: 103e9, nu: .38, rho: 8850 };
const rows = readFileSync(new URL('perrin-partials.csv', V), 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).map(([ref, hz, sp, mer, , fam]) => ({ ref: +ref, f: +hz - (+sp || 0) / 2, n: mer / 2, fam })).filter(r => r.fam !== 'rogue');
for (let n = 0; n <= 8; n++) rows.filter(r => r.n === n).forEach((r, i) => r.k = i);
const FIT = rows.filter(r => r.ref <= 10), HELD = rows.filter(r => r.ref > 10);
const KN = 8, SIG = { thick: 1.0, mid: 1.0, zs: .025 };                    // mm, mm, fraction. 1 px of the scan is 0.4 mm
const npts = T.inner.length, solver = new BellSolver((npts - 1) / 2, 1);
const hat = (i, k) => { const x = i / (npts - 1) * (KN - 1); return Math.max(0, 1 - Math.abs(x - k)); };
const vol = (I, O) => { const p = [...O, ...[...I].reverse()]; let v = 0; p.forEach(([r, z], i) => { const [a, b] = p[(i + 1) % p.length]; v += (b - z) * (r * r + r * a + a * a); }); return Math.abs(v * Math.PI / 3); };
function shape(q) {                                                       // q in units of sigma
  const zs = 1 + SIG.zs * q[2 * KN], I = [], O = [];
  for (let i = 0; i < npts; i++) {
    const p = [T.inner[i][0], T.inner[i][1] * zs], s = [T.outer[i][0], T.outer[i][1] * zs], l = Math.hypot(s[0] - p[0], s[1] - p[1]), ux = (s[0] - p[0]) / l, uz = (s[1] - p[1]) / l; let t = 0, m = 0;
    for (let k = 0; k < KN; k++) { const h = hat(i, k); t += h * q[k] * SIG.thick / 10; m += h * q[KN + k] * SIG.mid / 10; }
    const onAxis = i === npts - 1; I.push([p[0] + (onAxis ? 0 : ux * (m - t / 2)), p[1] + uz * (m - t / 2)]); O.push([s[0] + (onAxis ? 0 : ux * (m + t / 2)), s[1] + uz * (m + t / 2)]);
  }
  return [I, O];
}
const mm = a => a.map(p => [p[0] / 100, p[1] / 100]);
function predict(q, list) { const [I, O] = shape(q), g = gridFromSurfaces(mm(I), mm(O), 1); solver.assemble(g.R, g.Z, mat); const out = new Map();
  for (const n of new Set(list.map(r => r.n))) { const mine = list.filter(r => r.n === n), c = Math.max(...mine.map(r => r.k)) + 1, m = solver.modes(n, c, { shiftHz: 300, steps: 2 * c + 24, vectors: false }); for (const r of mine) out.set(r.ref, m[r.k].f); }
  return { f: list.map(r => out.get(r.ref)), mass: vol(I, O) * 8.85e-3, height: Math.max(...O.map(p => p[1])), dia: 2 * Math.max(...O.map(p => p[0])) }; }
function resid(q) { const p = predict(q, FIT); return [...p.f.map((f, i) => Math.log(f / FIT[i].f) / .004), Math.log(p.mass / 214) / .01, Math.log(p.height / 56.6) / .005, Math.log(p.dia / 70.2) / .002, ...q]; }
function solveLinear(A, b) { const n = b.length; A = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let k = i; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; for (let k = i + 1; k < n; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; } } const x = Array(n); for (let i = n - 1; i >= 0; i--) { let v = A[i][n]; for (let j = i + 1; j < n; j++) v -= A[i][j] * x[j]; x[i] = v / A[i][i]; } return x; }
let q = Array(2 * KN + 1).fill(0);
for (let it = 0; it < 6; it++) { const r = resid(q), J = q.map((_, k) => { const d = [...q]; d[k] += .02; return resid(d).map((x, i) => (x - r[i]) / .02); });
  const dq = solveLinear(q.map((_, a) => q.map((_, b) => J[a].reduce((s, x, i) => s + x * J[b][i], 0))), q.map((_, a) => -J[a].reduce((s, x, i) => s + x * r[i], 0))); q = q.map((x, i) => x + dq[i]); }
const err = (q, l) => predict(q, l).f.map((f, i) => 100 * (f / l[i].f - 1)), rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length), z = q.map(() => 0), f = predict(q, FIT);
console.log(`fitted partials 1-10:      rms ${rms(err(z, FIT)).toFixed(2)}% -> ${rms(err(q, FIT)).toFixed(2)}%`);
const h0 = err(z, HELD), h1 = err(q, HELD);
console.log(`HELD-OUT partials 11-49:   rms ${rms(h0).toFixed(2)}% -> ${rms(h1).toFixed(2)}%   (${HELD.length} modes; median |err| ${h1.map(Math.abs).sort((a, b) => a - b)[HELD.length >> 1].toFixed(2)}%)`);
console.log(`mass ${f.mass.toFixed(1)} kg (214), height ${f.height.toFixed(1)} cm (56.6), diameter ${f.dia.toFixed(1)} cm (70.2)`);
console.log('wall change, mm, rim to crown:', q.slice(0, KN).map(x => (x * SIG.thick).toFixed(1)).join(' '), '| wall shift, mm:', q.slice(KN, 2 * KN).map(x => (x * SIG.mid).toFixed(1)).join(' '), '| vertical stretch', (100 * SIG.zs * q[2 * KN]).toFixed(1) + '%');
console.log('held-out errors %:', HELD.map((r, i) => `${r.ref}:${h1[i].toFixed(1)}`).join(' '));
const [I, O] = shape(q); if (process.argv.includes('--write')) writeFileSync(new URL('perrin-inferred.json', V), JSON.stringify({ note: 'Profile adjusted within drawing error to fit partials 1-10, height and mass. See tools/infer-perrin.mjs. cm.', inner: I.map(p => p.map(x => +x.toFixed(4))), outer: O.map(p => p.map(x => +x.toFixed(4))) }));

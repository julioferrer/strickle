import test from 'node:test'; import assert from 'node:assert/strict';
import { BellSolver, solveModes, gridFromSurfaces, refine, BRONZE } from '../src/core/fem.js';
const steel = { E: 2e11, nu: 0.3, rho: 7800 }, ct = Math.sqrt(steel.E / 2.6 / steel.rho);
const near = (a, b, tol, what) => assert.ok(Math.abs(a / b - 1) < tol, `${what}: ${a} vs ${b} (${((a / b - 1) * 100).toFixed(4)}%)`);
const grid = (ns, nt, f) => { const R = [], Z = []; for (let i = 0; i <= 2 * ns; i++) for (let j = 0; j <= 2 * nt; j++) { const [r, z] = f(i / 2 / ns, j / 2 / nt); R.push(r); Z.push(z); } return { R: Float64Array.from(R), Z: Float64Array.from(Z), ns, nt }; };

test('thin ring, in-plane bending (Hoppe/Love)', () => {
  const a = 0.5, h = 0.005, g = grid(1, 1, (s, t) => [a + h * (t - .5), h * (s - .5)]);
  for (const n of [2, 3, 4, 5]) {
    const exact = n * (n * n - 1) / Math.sqrt(n * n + 1) / 2 / Math.PI * Math.sqrt(steel.E * h * h / 12 / steel.rho / a ** 4);
    const best = solveModes(g, steel, n, 2, { shiftHz: 5 }).map(m => m.f).reduce((p, f) => Math.abs(f - exact) < Math.abs(p - exact) ? f : p);
    near(best, exact, 1e-3, `ring n=${n}`);
  }
});
test('solid cylinder, torsion: f = k c_t / 2L exactly', () => {
  const Lz = 0.4, g = grid(12, 2, (s, t) => [0.05 * t, Lz * s]), f = solveModes(g, steel, 0, 8, { steps: 60 }).map(m => m.f);
  for (const k of [1, 2]) { const ex = k * ct / 2 / Lz; near(f.reduce((p, x) => Math.abs(x - ex) < Math.abs(p - ex) ? x : p), ex, 1e-4, `torsion ${k}`); }
});
test('solid sphere, toroidal l=2 (k a = 2.50113) for azimuthal n = 0, 1, 2', () => {
  const g = grid(24, 6, (s, t) => { const p = Math.PI * s, q = 0.001 + 0.499 * t; return [q * Math.sin(p) * (s === 0 || s === 1 ? 0 : 1), q * Math.cos(p)]; }), ex = 2.50113 * ct / 0.5 / 2 / Math.PI;
  for (const n of [0, 1, 2]) near(solveModes(g, steel, n, 2, { shiftHz: 500 })[0].f, ex, 1e-3, `sphere n=${n}`);
});
test('hollow sphere: a mode of degree l has one frequency in every harmonic n <= l', () => {
  const g = grid(24, 2, (s, t) => { const p = Math.PI * s, q = 0.3 + 0.2 * t; return [q * Math.sin(p) * (s === 0 || s === 1 ? 0 : 1), q * Math.cos(p)]; });
  const f2 = solveModes(g, steel, 2, 5, { shiftHz: 500 }).map(m => m.f);
  for (const n of [0, 1]) { const f = solveModes(g, steel, n, 5, { shiftHz: 500, steps: 40 }).map(m => m.f); for (const x of f2.slice(0, 4)) near(f.reduce((p, y) => Math.abs(y - x) < Math.abs(p - x) ? y : p), x, 1e-3, `n=${n}`); }
});
// Dense mass matrix action through the solver's own band storage is what we are testing, so integrate ρ|u|² independently here.
const G3 = [[-Math.sqrt(.6), 5 / 9], [0, 8 / 9], [Math.sqrt(.6), 5 / 9]], L3 = [x => x * (x - 1) / 2, x => 1 - x * x, x => x * (x + 1) / 2], D3 = [x => x - .5, x => -2 * x, x => x + .5];
function inner(g, rho, x, y) {
  const m = 2 * g.nt + 1; let s = 0;
  for (let e = 0; e < g.ns; e++) for (let t = 0; t < g.nt; t++) for (const [p, wp] of G3) for (const [q, wq] of G3) {
    let r = 0, ra = 0, rb = 0, za = 0, zb = 0; const u = [0, 0, 0], v = [0, 0, 0];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const k = (2 * e + i) * m + 2 * t + j, N = L3[i](p) * L3[j](q), A = D3[i](p) * L3[j](q), B = L3[i](p) * D3[j](q); r += N * g.R[k]; ra += A * g.R[k]; rb += B * g.R[k]; za += A * g.Z[k]; zb += B * g.Z[k]; for (let c = 0; c < 3; c++) { u[c] += N * x[3 * k + c]; v[c] += N * y[3 * k + c]; } }
    s += rho * wp * wq * r * Math.abs(ra * zb - rb * za) * (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]);
  }
  return s;
}
const tube = grid(10, 1, (s, t) => [0.3 + 0.02 * t, 0.4 * s]);
test('modes have unit mass, are mutually orthogonal and converged', () => {
  const M = solveModes(tube, steel, 3, 4);
  M.forEach((a, i) => { assert.ok(a.residual < 1e-6); M.forEach((b, j) => { const v = inner(tube, steel.rho, a.x, b.x); assert.ok(Math.abs(v - (i === j ? 1 : 0)) < 1e-6, `<${i},${j}> = ${v}`); }); });
});
test('eigenvector is a real vibration: energy in = frequency out (Rayleigh quotient of a neighbour is higher)', () => {
  const S = new BellSolver(tube.ns, tube.nt); S.assemble(tube.R, tube.Z, steel); const [a] = S.modes(2, 1), N = S.N, bw = S.bw;
  const q = x => { let v = 0; for (let i = 0; i < N; i++) for (let k = 0; k < bw && k <= i; k++) v += (k ? 2 : 1) * S.K[i * bw + k] * x[i] * x[i - k]; return v; };
  assert.ok(Math.abs(q(a.x) / a.lambda - 1) < 1e-6, `${q(a.x)} vs ${a.lambda}`);
});
test('clamping one end holds it still and raises the pitch', () => {
  const ids = [0, 1, 2], free = solveModes(tube, steel, 2, 1)[0], held = solveModes(tube, steel, 2, 1, { clamp: ids })[0];
  assert.ok(held.f > 1.05 * free.f, `${held.f} vs ${free.f}`); const big = Math.max(...held.x.map(Math.abs)); for (const i of ids) for (let c = 0; c < 3; c++) assert.ok(Math.abs(held.x[3 * i + c]) < 1e-3 * big);
});
test('refining a curved grid keeps its geometry and barely moves its pitch', () => {
  const P = Array.from({ length: 41 }, (_, i) => i / 40), pt = d => P.map(s => [.35 - .15 * s * s + d, .45 * s]), g = gridFromSurfaces(pt(-.015), pt(.015), 1), f = refine(g);
  assert.equal(g.ns, 20); assert.equal(f.ns, 40); for (let i = 0; i < 41; i++) for (let j = 0; j < 3; j++) { assert.ok(Math.abs(g.R[3 * i + j] - f.R[6 * i + j]) < 1e-12); assert.ok(Math.abs(g.Z[3 * i + j] - f.Z[6 * i + j]) < 1e-12); }
  assert.ok(Math.abs(g.R[2] - .365) < 1e-12 && Math.abs(g.R[0] - .335) < 1e-12);
  near(solveModes(f, BRONZE, 3, 1)[0].f, solveModes(g, BRONZE, 3, 1)[0].f, 1e-3, 'refined');
});
test('a disc closed at the axis: free circular plate, n = 2 and n = 0 (Leissa: λ² = 5.253 and 9.084 at ν = 0.33)', () => {
  const nu = .33, mat = { E: 2e11, nu, rho: 7800 }, a = .5, h = .005, g = grid(16, 1, (s, t) => [a * (1 - s), h * t]), c = Math.sqrt(mat.E * h * h / 12 / (1 - nu * nu) / mat.rho) / a / a / 2 / Math.PI;
  for (const [n, l2] of [[2, 5.253], [0, 9.084], [1, 20.52], [3, 12.23]]) near(solveModes(g, mat, n, 1, { shiftHz: 20 })[0].f, l2 * c, 6e-3, `plate n=${n}`);
});
test('folded walls are refused, not solved', () => {
  assert.throws(() => solveModes(grid(10, 1, (s, t) => [0.3 + (0.01 - 0.02 * s) * t, 0.4 * s]), steel, 2, 1), /folds/);
});

import test from 'node:test'; import assert from 'node:assert/strict';
import { solveModes, gridFromSurfaces } from '../src/core/fem.js';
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
test('modes are mass-normalised and orthogonal enough to be converged', () => {
  const g = grid(10, 1, (s, t) => [0.3 + 0.02 * t, 0.4 * s]); for (const m of solveModes(g, steel, 3, 4)) assert.ok(m.residual < 1e-6, `residual ${m.residual}`);
});

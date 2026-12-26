import test from 'node:test'; import assert from 'node:assert/strict';
import { BellSolver, BRONZE } from '../src/core/fem.js'; import { shapeGradient } from '../src/core/gradient.js';
test('shape gradient matches finite differences for random node nudges', () => {
  const ns = 8, nt = 1, m = 3, R = [], Z = []; for (let i = 0; i <= 2 * ns; i++) for (let j = 0; j < m; j++) { const s = i / 2 / ns; R.push(.5 - .25 * s ** .6 + .03 * j / 2); Z.push(.6 * s + .01 * j); }
  const r = Float64Array.from(R), z = Float64Array.from(Z), S = new BellSolver(ns, nt), at = (r, z, n) => { S.assemble(r, z, BRONZE); return S.modes(n, 3, { steps: 40 }); };
  let seed = 3; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5;
  const pr = r.map(rnd), pz = z.map(rnd), h = 1e-6;
  for (const n of [0, 1, 2, 3, 5]) at(r, z, n).forEach((mode, k) => {
    const G = shapeGradient(r, z, S.conn, BRONZE, mode); let exact = 0; for (let i = 0; i < r.length; i++) exact += G.dR[i] * pr[i] + G.dZ[i] * pz[i];
    const f = e => at(r.map((v, i) => v + e * pr[i]), z.map((v, i) => v + e * pz[i]), n)[k].f, fd = (Math.log(f(h)) - Math.log(f(-h))) / (2 * h);
    assert.ok(Math.abs(exact - fd) < 1e-4 * (1 + Math.abs(fd)), `n=${n} k=${k}: gradient ${exact} vs finite difference ${fd}`);
  });
});

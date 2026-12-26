import test from 'node:test'; import assert from 'node:assert/strict'; import { BASE } from '../src/core/design.js'; import { BRONZE, BellSolver, connectivity } from '../src/core/fem.js'; import { mesh } from '../src/core/profile.js'; import { shapeGradient } from '../src/core/gradient.js';
import { skinEnergy, doublet, share } from '../src/core/casting.js'; import { parted, render } from '../src/core/ring.js';
test('an uneven thin ring parts its tones as the exact theory says', () => {   // thickness h(1 + ε cos 2nθ): stiffness goes as h³, mass as h, sideways motion is 1/n of the radial
  const a = .5, h = .005, w = .01, ns = 6, nt = 1, R = [], Z = [], eps = .01; for (let i = 0; i <= 2 * ns; i++) for (let j = 0; j <= 2 * nt; j++) { R.push(a + h * (.5 - j / 2 / nt)); Z.push(w * (i / 2 / ns)); }
  const g = { R: Float64Array.from(R), Z: Float64Array.from(Z), ns, nt }, s = new BellSolver(ns, nt); s.assemble(g.R, g.Z, BRONZE);
  for (const n of [2, 3, 4]) {
    const flat = s.modes(n, 4).find(o => { let z = 0, r = 0; for (let i = 0; i < o.x.length; i += 3) { z += o.x[i + 2] ** 2; r += o.x[i] ** 2; } return r > 10 * z; }), got = skinEnergy(g, BRONZE, flat).reduce((t, p) => t + p.apart, 0) * eps * h / 2, want = 1.5 * eps - .5 * eps * (n * n - 1) / (n * n + 1);
    assert.ok(Math.abs(got / want - 1) < .02, `n=${n}: ${got} against ${want}`);
  }
});
test('the even part of the skin formula agrees with the shape gradient', () => {
  const g = mesh(BASE, 1, 40, 2), s = new BellSolver(40, 2), m = 5; s.assemble(g.R, g.Z, BRONZE);
  for (const n of [2, 4]) for (const o of s.modes(n, 2)) { const G = shapeGradient(g.R, g.Z, connectivity(40, 2), BRONZE, o); let nodes = 0; for (let i = 0; i < 80; i++) { const a = i * m, b = a + 4, h = Math.hypot(g.R[a] - g.R[b], g.Z[a] - g.Z[b]), nr = (g.R[a] - g.R[b]) / h, nz = (g.Z[a] - g.Z[b]) / h; for (let q = 0; q < m; q++) nodes += (1 - q / 4) * (nr * G.dR[a + q] + nz * G.dZ[a + q]); }
    const skin = skinEnergy(g, BRONZE, o).filter(p => !p.side).reduce((t, p) => t + p.both, 0); assert.ok(Math.abs(skin / nodes - 1) < .02, `n=${n} ${skin} ${nodes}`); }
});
test('a pair beats at its difference, and not at all where one of them stands still', () => {
  const v = { rate: 8000, hit: { history: Array.from({ length: 4 }, () => new Float64Array([1, 0])) }, partials: [{ i: 0, n: 3, k: 0, f: 500, rate: 0, gain: [0, 1], amp: 1 }] }, d = { split: .004, at: .3 }, n = 3;
  const swing = up => { const x = render(parted(v, new Map([['3,0', { split: d.split, up }]])), 2, 0), top = []; for (let i = 0; i < x.length; i += 80) { let m = 0; for (let j = i; j < i + 80; j++) m = Math.max(m, Math.abs(x[j])); top.push(m); } return top; };
  const mid = swing(share(d, n, d.at + Math.PI / 4 / n)), edge = swing(share(d, n, d.at + Math.PI / 2 / n)); assert.ok(Math.min(...mid) < .1 && Math.max(...mid) > .95); assert.ok(Math.min(...edge) > .9);
  const low = mid.indexOf(Math.min(...mid.slice(0, 50))) * .01; assert.ok(Math.abs(low - .25) < .03, `first quiet moment at ${low} s, expected half of 1/2 s`);
});
test('the same seed gives the same casting', () => { const g = mesh(BASE, 1, 20, 1), s = new BellSolver(20, 1); s.assemble(g.R, g.Z, BRONZE); const k = skinEnergy(g, BRONZE, s.modes(2, 1)[0]); assert.deepEqual(doublet(k, 2, 5), doublet(k, 2, 5)); assert.notDeepEqual(doublet(k, 2, 5), doublet(k, 2, 6)); });

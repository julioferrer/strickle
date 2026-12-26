import test from 'node:test'; import assert from 'node:assert/strict'; import { surface, radiate, AIR } from '../src/core/radiation.js';
// Exact: a sphere vibrating as a spherical harmonic, p = iωρ v h_l(ka) / (k h_l'(ka)).
function hankel(l, x) { let a = [Math.sin(x) / x, -Math.cos(x) / x], b = [Math.sin(x) / x / x - Math.cos(x) / x, -Math.cos(x) / x / x - Math.sin(x) / x]; if (!l) return { h: a, d: [-b[0], -b[1]] }; for (let j = 1; j < l; j++) { const c = [0, 1].map(q => (2 * j + 1) / x * b[q] - a[q]); a = b; b = c; } return { h: b, d: [0, 1].map(q => a[q] - (l + 1) / x * b[q]) }; }
const P = { '0,0': () => 1, '1,0': c => c, '2,0': c => (3 * c * c - 1) / 2, '1,1': (c, s) => s, '2,2': (c, s) => 3 * s * s, '3,2': (c, s) => 15 * c * s * s, '4,4': (c, s) => 105 * s ** 4, '6,5': (c, s) => 10395 * c * s ** 5 };
const a = .5, M = 48, chain = Array.from({ length: M + 1 }, (_, i) => { const t = Math.PI * (1 - i / M); return [a * Math.sin(t), a * Math.cos(t)]; }), S = surface(chain);
test('normals point outwards', () => { for (const e of S) assert.ok(e.nr * e.r + e.nz * e.z > 0); });
for (const [l, n, f] of [[0, 0, 150], [1, 0, 200], [2, 0, 300], [1, 1, 200], [2, 2, 120], [2, 2, 500], [3, 2, 400], [4, 4, 300], [6, 5, 900]]) test(`sphere l=${l} n=${n} at ${f} Hz: power and far pressure`, () => {
  const Y = P[`${l},${n}`], ang = e => { const R = Math.hypot(e.r, e.z); return Y(e.z / R, e.r / R); }, vn = S.map(ang), k = 2 * Math.PI * f / AIR.c, { h, d } = hankel(l, k * a), q = d[0] ** 2 + d[1] ** 2, io = 2 * Math.PI * f * AIR.rho / k;
  const z = [(h[0] * d[0] + h[1] * d[1]) / q, (h[1] * d[0] - h[0] * d[1]) / q], surfP = [-io * z[1], io * z[0]], r = radiate(S, vn, n, f);
  let area = 0; S.forEach((e, j) => area += vn[j] ** 2 * e.l * e.r * (n ? Math.PI : 2 * Math.PI)); const power = surfP[0] * area / 2;
  assert.ok(Math.abs(r.power / power - 1) < .03, `power ${r.power} vs ${power}`);
  const Rf = 4, th = 1.1, far = hankel(l, k * Rf).h, y = Y(Math.cos(th), Math.sin(th)), t = [(far[0] * d[0] + far[1] * d[1]) / q, (far[1] * d[0] - far[0] * d[1]) / q], ex = [-io * t[1] * y, io * t[0] * y], got = r.at(Rf * Math.sin(th), Rf * Math.cos(th));
  assert.ok(Math.hypot(got[0] - ex[0], got[1] - ex[1]) < .03 * Math.hypot(...ex), `far ${got} vs ${ex}`);
});

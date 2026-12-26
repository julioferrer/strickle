import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { openAtlas, packAtlas, unpackAtlas } from '../src/core/atlas.js';
const raw = JSON.parse(readFileSync(new URL('../data/atlas/atlas.json', import.meta.url))), A = openAtlas(raw), P = unpackAtlas(JSON.parse(JSON.stringify(packAtlas(raw))));
test('the packed map says the same as the survey', () => { let n = 0; for (let x = -3.5; x < 11; x += .77) for (let y = 1.3; y < 20; y += .83) { const a = A.at(x, y), b = P.at(x, y); assert.equal(!a, !b); if (!a) continue; n++; a.q.forEach((v, i) => assert.ok(Math.abs(v - b.q[i]) < 1e-3)); assert.ok(Math.abs(a.f1 / b.f1 - 1) < 1e-3); } assert.ok(n > 80); });
test('the major chord is on the land, a tone on top of its neighbour is not', () => { assert.ok(P.at(4, 7)); assert.ok(P.at(3, 7)); assert.equal(P.at(9, 3), null); assert.equal(P.at(99, 7), null); });
test('patches and cracks survive packing, and a crack offers no bell', () => {
  const ids = Object.keys(A.patches); assert.ok(ids.length > 0); let cracks = 0, bells = 0;
  for (const id of ids) { const p = A.patches[id], i = id % A.nx, j = (id - i) / A.nx; for (let k = 0; k < p.n * p.n; k++) { const x = A.X(i) + (k % p.n + .43) * A.step / p.n, y = A.Y(j) + (Math.floor(k / p.n) + .57) * A.step / p.n, a = A.at(x, y), b = P.at(x, y); assert.equal(!a, !b); assert.equal(A.fault(x, y), P.fault(x, y)); if (p.bad.has(k)) { cracks++; assert.equal(a, null); assert.ok(A.fault(x, y)); } else if (a) { bells++; a.q.forEach((v, q) => assert.ok(Math.abs(v - b.q[q]) < 1e-3)); } } }
  assert.ok(bells > cracks);
});
test('the towns named on the map stand on land', () => { for (const [x, y] of [[4, 7], [3, 7], [7, 12], [7, 16], [4, 11], [5, 7], [2, 7], [3, 6]]) assert.ok(P.at(x, y), `${x}, ${y}`); });

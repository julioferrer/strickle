import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { BASE } from '../src/core/design.js'; import { mesh, massOf } from '../src/core/profile.js'; import { openAtlas } from '../src/core/atlas.js';
import { solid, stl, volume, outline, boards, svgBoards, dxfBoards } from '../src/core/export.js';
const A = openAtlas(JSON.parse(readFileSync(new URL('../data/atlas/atlas.json', import.meta.url)))), shapes = [['base', BASE], ...[[4, 7], [7, 16], [0, 12], [-2, 5], [9, 12]].map(([x, y]) => [`${x},${y}`, A.at(x, y).pts])];
/** Reads the bytes back the way a slicer would: only triangles, joined where corners coincide. */
function read(bytes) { const d = new DataView(bytes.buffer), n = d.getUint32(80, true), ids = new Map(), V = [], F = []; assert.equal(bytes.length, 84 + 50 * n); for (let t = 0; t < n; t++) { const f = []; for (let c = 0; c < 3; c++) { const o = 84 + 50 * t + 12 + 12 * c, p = [0, 4, 8].map(k => d.getFloat32(o + k, true)), key = p.join(); if (!ids.has(key)) { ids.set(key, V.length); V.push(p); } f.push(ids.get(key)); } F.push(f); } return { V, F }; }
test('the STL is watertight, faces outward and holds as much bronze as the bell', () => {
  for (const [name, pts] of shapes) { const S = read(stl(solid(pts, .6))), E = new Map(); for (const f of S.F) { assert.equal(new Set(f).size, 3, name); for (let i = 0; i < 3; i++) { const k = f[i] + '>' + f[(i + 1) % 3]; assert.ok(!E.has(k), name + ' edge used twice the same way'); E.set(k, 1); } } for (const k of E.keys()) assert.ok(E.has(k.split('>').reverse().join('>')), name + ' open edge');
    assert.equal(S.V.length - E.size / 2 + S.F.length, 2, name + ' is one closed skin without holes'); const v = volume(S) * 1e-9, m = massOf(mesh(pts, .6, 60, 1), 1); assert.ok(Math.abs(v / m - 1) < 2e-3, `${name}: ${v} against ${m}`); }
});
test('boards leave exactly the wall between them, enlarged for shrinkage', () => {
  const o = outline(BASE, .6, 160, 1.015), b = boards(BASE, .6); assert.deepEqual(b.core.slice(0, 161), o.in); assert.deepEqual(b.case.slice(0, 161), o.out); assert.ok(Math.abs(Math.max(...b.case.map(p => p[0])) / Math.max(...outline(BASE, .6).out.map(p => p[0])) - 1.015) < 1e-4); assert.ok(o.in.at(-1)[1] < o.out.at(-1)[1]);
});
test('drawings are full size and well formed', () => {
  const s = svgBoards(BASE, .6, { lines: ['A & B <C>'] }), w = +s.match(/width="([\d.]+)mm"/)[1], vb = s.match(/viewBox="0 0 ([\d.]+)/)[1]; assert.equal(w, +vb); assert.ok(!/NaN|undefined/.test(s)); assert.ok(s.includes('A &amp; B &lt;C&gt;'));
  const d = dxfBoards(BASE, .6).split('\r\n'); assert.equal(d.length % 2, 1); assert.ok(!d.some(v => /NaN|undefined/.test(v))); const xs = d.flatMap((v, i) => i % 2 === 0 && v === '10' ? [+d[i + 1]] : []); const b = boards(BASE, .6); assert.ok(Math.abs(Math.max(...xs) - (2.3 * b.R + Math.max(...b.case.map(p => p[0])))) < .01);
});
test('a waist narrower than the shoulder needs a mould in halves, a plain flare does not', async () => {
  const { clash } = await import('../src/core/export.js'), wall = f => [...Array.from({ length: 10 }, (_, i) => [f(i / 10), .08 * i, .04]), [0, .8, .04]];
  assert.ok(clash(wall(u => .5 - .25 * u)) < 0); const c = clash(wall(u => .5 - .22 * Math.sin(Math.PI * Math.min(1, u * 1.25)))); assert.ok(c > .05, `waist: ${c}`); assert.ok(Math.abs(clash(wall(u => .5 - .22 * Math.sin(Math.PI * Math.min(1, u * 1.25))), 2) / c - 2) < 1e-9);
});

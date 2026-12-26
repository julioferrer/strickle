import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { BellSolver, gridFromSurfaces, refine } from '../src/core/fem.js';
const V = new URL('../data/validation/', import.meta.url), pct = x => (x >= 0 ? '+' : '') + (100 * x).toFixed(2) + '%';
const lowest = (g, mat, n, k, o) => { const s = new BellSolver(g.ns, g.nt); s.assemble(g.R, g.Z, mat); return s.modes(n, k, o); };
let fail = 0; const got = {};
// ---------- 1. patent bells ----------
const P = JSON.parse(readFileSync(new URL('mclachlan-hasell.json', V)));
function patentGrid(b, nt) {
  let near;
  if (b.outerLine) { const [[x1, y1], [x2, y2]] = b.outerLine, dx = x2 - x1, dy = y2 - y1; near = ([x, y]) => { const t = Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))); return [x1 + t * dx, y1 + t * dy]; }; }
  else {
    const [[ax, ay], [bx, by], [cx, cy]] = b.outerArc, d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)), A = ax * ax + ay * ay, B = bx * bx + by * by, C = cx * cx + cy * cy;
    const ox = (A * (by - cy) + B * (cy - ay) + C * (ay - by)) / d, oy = (A * (cx - bx) + B * (ax - cx) + C * (bx - ax)) / d, rad = Math.hypot(ax - ox, ay - oy);
    near = ([x, y]) => { if (y < ay) return [ax, Math.max(b.outerRim[1], y)]; const l = Math.hypot(x - ox, y - oy); return [ox + (x - ox) / l * rad, oy + (y - oy) / l * rad]; };
  }
  const I = b.inner.map(p => [...p]), O = I.map(near), top = b.outerLine ? b.outerLine[1] : b.outerArc[2];
  O[O.length - 1] = [...top]; const zi = top[1] - b.crownThickness, e = I[I.length - 1];
  for (let i = 1; i <= 8; i++) { const t = i / 8; I.push([e[0] * (1 - t), i < 3 ? e[1] + (zi - e[1]) * i / 2 : zi]); O.push([top[0] * (1 - t), top[1]]); }
  const mm = a => a.map(p => [p[0] / 1e3, p[1] / 1e3]); return gridFromSurfaces(mm(I), mm(O), nt);
}
for (const b of P.bells) {
  const f = [2, 3, 4, 5, 6, 7, 8].map(n => lowest(patentGrid(b, 2), { E: 103e9, nu: .34, rho: 8700 }, n, 2, { shiftHz: 200 })[0].f);
  console.log(`\nMcLachlan-Hasell ${b.name}   (FEM vs their FEM, ratios to m=2; our Hz with assumed bronze: ${f[0].toFixed(0)}, theirs ${b.hz[0]})`);
  f.forEach((x, i) => { const r = x / f[0], q = b.hz[i] / b.hz[0], e = r / q - 1, bad = Math.abs(e) > .01; if (bad) fail++; got[`${b.name} (${i + 2},0)`] = e; console.log(`  (${i + 2},0)  theirs ${q.toFixed(3)}  ours ${r.toFixed(3)}  ${pct(e)}${bad ? '  <-- outside 1%' : ''}`); });
}
// ---------- 2. Perrin's measured bell ----------
const T = JSON.parse(readFileSync(new URL('perrin-profile.json', V))), mat = { E: 103e9, nu: .38, rho: 8850 };
const rows = readFileSync(new URL('perrin-partials.csv', V), 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).map(([ref, hz, sp, mer, c, fam]) => ({ ref: +ref, f: +hz - (+sp || 0) / 2, n: mer / 2, circles: c, fam })).filter(r => r.fam !== 'rogue');
const volume = (I, O) => { const p = [...O, ...[...I].reverse()]; let v = 0; p.forEach(([r, z], i) => { const [a, b] = p[(i + 1) % p.length]; v += (b - z) * (r * r + r * a + a * a); }); return Math.abs(v * Math.PI / 3); };
function walls(zs, thin) {                                               // stretch height by zs, plane `thin` cm off the wall (half from each face)
  const I = [], O = []; T.inner.forEach((p, i) => { const q = T.outer[i], a = [p[0], p[1] * zs], b = [q[0], q[1] * zs], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; I.push(a.map((v, k) => v + u[k] * thin / 2)); O.push(b.map((v, k) => v - u[k] * thin / 2)); });
  I.at(-1)[0] = O.at(-1)[0] = 0; return [I, O];
}
function compare(zs, thin = 0) {
  const c = a => a.map(p => [p[0] / 100, p[1] / 100]), [I, O] = walls(zs, thin), g = gridFromSurfaces(c(I), c(O), 2), res = [];
  for (let n = 0; n <= 8; n++) { const mine = rows.filter(r => r.n === n), m = lowest(g, mat, n, mine.length + 1, { shiftHz: 300, steps: 60 }); mine.forEach((r, i) => res.push({ ...r, got: m[i].f, e: m[i].f / r.f - 1 })); }
  return res.sort((a, b) => a.ref - b.ref);
}
const res = compare(1);
console.log('\nPerrin 1983, 70 cm Taylor bell: measured vs predicted (no fitted parameter)');
for (const r of res) { const bad = r.ref <= 10 && Math.abs(r.e) > .02; if (bad) fail++; got[`Perrin ${r.ref}`] = r.e; console.log(`  ${String(r.ref).padStart(2)}  2m=${String(2 * r.n).padStart(2)} ${r.fam.padEnd(6)} ${r.f.toFixed(1).padStart(7)} Hz  ${r.got.toFixed(1).padStart(7)}  ${pct(r.e)}${bad ? '  <-- outside 2%' : ''}`); }
const rms = (a, k) => Math.sqrt(a.slice(0, k).reduce((s, r) => s + r.e * r.e, 0) / Math.min(k, a.length));
console.log(`  rms error: first 10 ${(100 * rms(res, 10)).toFixed(2)}%, all ${res.length} ${(100 * rms(res, 99)).toFixed(2)}%`);
const line = (what, r) => console.log(`  ${what}: first 10 ${(100 * rms(r, 10)).toFixed(2)}%, all ${(100 * rms(r, 99)).toFixed(2)}%`);
console.log('What could explain it (none of these is the result; each changes an input within reason):');
{ const zs = 56.6 / T.check.height_cm; let lo = 0, hi = .5; for (let i = 0; i < 30; i++) { const t = (lo + hi) / 2, [I, O] = walls(zs, t); volume(I, O) * 8.85e-3 > 214 ? lo = t : hi = t; } line(`height and wall (-${(10 * lo).toFixed(1)} mm) set from published height and mass, no frequency used`, compare(zs, lo)); }
{ const k = Math.exp(res.slice(0, 10).reduce((s, r) => s - Math.log(1 + r.e), 0) / 10), sc = res.map(r => ({ ...r, e: (1 + r.e) * k - 1 })), held = sc.slice(10); line(`stiffness scaled by ${(k * k).toFixed(3)} (E = ${(103 * k * k).toFixed(0)} GPa), fitted to partials 1-10`, sc); console.log(`      held-out 11-49: ${(100 * rms(res.slice(10), 99)).toFixed(2)}% -> ${(100 * rms(held, 99)).toFixed(2)}%`); }
// ---------- 3. mesh convergence on the measured bell ----------
{ const c = a => a.map(p => [p[0] / 100, p[1] / 100]), g1 = gridFromSurfaces(c(T.inner), c(T.outer), 2), g2 = refine(gridFromSurfaces(c(T.inner), c(T.outer), 3)); let w = 0;
  for (const n of [2, 3, 4]) { const a = lowest(g1, mat, n, 2), b = lowest(g2, mat, n, 2); a.forEach((m, i) => w = Math.max(w, Math.abs(1200 * Math.log2(m.f / b[i].f)))); }
  console.log(`\nMesh convergence, five principal partials: worst change on refining ${w.toFixed(2)} cents`); }
// Every comparison is pinned, so a known miss cannot quietly get worse. `--pin` rewrites the record.
const pin = new URL('pinned.json', V);
if (process.argv.includes('--pin') || !existsSync(pin)) writeFileSync(pin, JSON.stringify(Object.fromEntries(Object.entries(got).map(([k, e]) => [k, +e.toFixed(5)])), null, 1) + '\n');
const old = JSON.parse(readFileSync(pin)), moved = Object.keys(got).filter(k => Math.abs(got[k] - old[k]) > 5e-4 || !(k in old));
console.log(`\n${fail} comparisons outside the limits fixed in PROTOCOL.md (discussed in data/validation/REPORT.md)`);
console.log(moved.length ? `CHANGED since pinned: ${moved.join(', ')}` : 'No comparison has moved by more than 0.05% since it was pinned'); process.exitCode = moved.length ? 1 : 0;

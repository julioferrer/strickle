// Files for the workshop: a closed solid (STL), the cut wall and the two sweeping boards that give a mould its shape (SVG, DXF). All in millimetres.
import { sample } from './profile.js';
/** Typical shrinkage of bell bronze from mould to cold metal. Founders use their own number. */
export const SHRINK = .015;
/** The cut wall as two lines of [r, z] in mm, both from lip to crown: { out, in }. z = 0 at the lowest point. The last point of each lies on the axis. */
export function outline(pts, D = 1, steps = 96, grow = 1) {
  const out = [], inn = [], k = 1000 * D * grow; for (let i = 0; i <= steps; i++) { const t = i / steps, [r, z, h] = sample(pts, t), a = sample(pts, Math.max(0, t - 1e-4)), b = sample(pts, Math.min(1, t + 1e-4)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, end = i === steps, tr = end ? -1 : (b[0] - a[0]) / l, tz = end ? 0 : (b[1] - a[1]) / l; out.push([end ? 0 : k * (r + tz * h / 2), k * (z - tr * h / 2)]); inn.push([end ? 0 : k * (r - tz * h / 2), k * (z + tr * h / 2)]); }
  const lo = Math.min(...out.map(p => p[1]), ...inn.map(p => p[1])); for (const p of [...out, ...inn]) p[1] -= lo; return { out, in: inn };
}
/** How far the core stands out past the narrowest part of the outer mould it would have to pass (in units of D; positive means it can't). The outer mould is lowered over the finished core, so nowhere
 *  may it be narrower than the core is higher up. Where it is, the outer mould has to be made in two halves and closed from the sides. */
export function clash(pts, D = 1, steps = 60) { const o = outline(pts, 1, steps), top = o.out.reduce((b, p, i) => p[1] > o.out[b][1] ? i : b, 0), O = o.out.slice(0, top + 1).sort((a, b) => a[1] - b[1]), I = o.in.slice().sort((a, b) => a[1] - b[1]); let k = 0, least = Infinity, worst = -Infinity; for (const [r, z] of I) { while (k < O.length && O[k][1] <= z) least = Math.min(least, O[k++][0]); if (k < O.length) worst = Math.max(worst, r - least); } return worst / 1000 * D; }
/** The solid as an indexed mesh: { V: [[x, y, z]..], F: [[a, b, c]..] }, normals outward, every edge shared by exactly two triangles. */
export function solid(pts, D = 1, { steps = 96, turns = 144, grow = 1 } = {}) {
  const o = outline(pts, D, steps, grow), ring = [...o.in.slice(0, -1).reverse(), ...o.out.slice(0, -1)], n = ring.length, V = [], F = [];   // from the inner crown down to the lip and up the outside
  for (let s = 0; s < turns; s++) { const a = 2 * Math.PI * s / turns, c = Math.cos(a), d = Math.sin(a); for (const [r, z] of ring) V.push([r * c, r * d, z]); }
  const top = V.push([0, 0, o.out.at(-1)[1]]) - 1, under = V.push([0, 0, o.in.at(-1)[1]]) - 1;
  for (let s = 0; s < turns; s++) { const a = s * n, b = (s + 1) % turns * n; for (let i = 0; i + 1 < n; i++) F.push([a + i, b + i, b + i + 1], [a + i, b + i + 1, a + i + 1]); F.push([under, b, a], [top, a + n - 1, b + n - 1]); }
  return { V, F };
}
/** Volume in cubic mm, by the divergence theorem: positive when the triangles face outward. */
export const volume = ({ V, F }) => F.reduce((s, [a, b, c]) => { const [p, q, r] = [V[a], V[b], V[c]]; return s + (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6; }, 0);
/** Binary STL. Must not begin with "solid", or some programs read it as text. */
export function stl({ V, F }, title = 'Strickle bell, millimetres') {
  const b = new ArrayBuffer(84 + 50 * F.length), d = new DataView(b); for (let i = 0; i < 80; i++) d.setUint8(i, i < title.length ? title.charCodeAt(i) & 127 : 32); d.setUint32(80, F.length, true); let o = 84;
  for (const f of F) { const [p, q, r] = f.map(i => V[i]), u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; for (const v of [n.map(x => x / l), p, q, r]) for (const x of v) { d.setFloat32(o, x, true); o += 4; } o += 2; }
  return new Uint8Array(b);
}
/** The two boards, as closed shapes in mm. A board turns round the spindle (r = 0) and scrapes the loam to shape.
 *  core: works from outside, its edge is the inside of the bell, then the lip, then the shoulder the case rests on. case: works from inside, its edge is the outside of the bell. */
export function boards(pts, D = 1, { steps = 160, grow = 1 + SHRINK, margin = .12 } = {}) {
  const o = outline(pts, D, steps, grow), big = Math.max(...o.out.map(p => p[0]), ...o.in.map(p => p[0])), high = Math.max(...o.out.map(p => p[1])), m = margin * 2 * big, R = big + m, lip = [o.in[0], o.out[0]];
  return { core: [...o.in, [0, high + m], [R, high + m], [R, lip[1][1]], lip[1]], case: [...o.out, [0, lip[1][1]]], wall: [...o.out, ...o.in.slice().reverse()], o, R, high: high + m };
}
const path = P => 'M' + P.map(p => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('L') + 'Z', flip = (P, dx, H) => P.map(([r, z]) => [r + dx, H - z]);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Full-size drawing: the finished wall, then the core board and the case board drawn larger by the shrinkage. `lines` are printed underneath. */
export function svgBoards(pts, D = 1, { grow = 1 + SHRINK, lines = [] } = {}) {
  const B = boards(pts, D, { grow }), w = boards(pts, D, { grow: 1 }), gap = .15 * B.R, pad = .1 * B.R, H = B.high + pad, f = Math.max(4, B.R * .035), W = 3 * B.R + 2 * gap + 2 * pad, X = [0, 1, 2].map(i => pad + i * (B.R + gap)), tall = H + pad + f * (5.5 + 1.5 * lines.length), n = v => v.toFixed(2);
  const spin = x => `<path d="M${n(x)} ${n(pad / 2)}V${n(H + pad / 2)}" stroke-dasharray="${n(f)} ${n(f / 3)} ${n(f / 5)} ${n(f / 3)}" class="s"/>`, label = (x, t) => `<text x="${n(x)}" y="${n(H + pad / 2 + 1.4 * f)}" font-size="${n(f)}">${esc(t)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(tall)}mm" viewBox="0 0 ${n(W)} ${n(tall)}"><style>path{fill:none;stroke:#000;stroke-width:.35}.w{fill:#d9d2c3}.s{stroke:#a33;stroke-width:.25}text{font-family:sans-serif;fill:#000}</style>
<path class="w" d="${path(flip(w.wall, X[0], H))}"/>${spin(X[0])}${label(X[0], 'Finished wall, cold')}
<path d="${path(flip(B.core, X[1], H))}"/>${spin(X[1])}${label(X[1], 'Core board: shapes the inside')}
<path d="${path(flip(B.case, X[2], H))}"/>${spin(X[2])}${label(X[2], 'Case board: shapes the outside')}
${lines.map((t, i) => `<text x="${n(pad)}" y="${n(H + pad / 2 + f * (3.2 + 1.5 * i))}" font-size="${n(f * .9)}">${esc(t)}</text>`).join('\n')}
<path d="M${n(pad)} ${n(tall - f)}h100m-100 ${n(-f * .4)}v${n(f * .8)}m100 0v${n(-f * .8)}"/><text x="${n(pad + 100 + f * .6)}" y="${n(tall - f * .7)}" font-size="${n(f * .9)}">This bar is 100 mm. If it measures anything else on paper, the print is not full size.</text>
</svg>\n`;
}
/** The same three outlines side by side as a plain DXF (R12), one layer each, in mm. */
export function dxfBoards(pts, D = 1, { grow = 1 + SHRINK } = {}) {
  const B = boards(pts, D, { grow }), w = boards(pts, D, { grow: 1 }), step = B.R * 1.15, out = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];
  const poly = (P, layer, dx) => { out.push('0', 'POLYLINE', '8', layer, '66', '1', '70', '1', '10', '0', '20', '0', '30', '0'); for (const [r, z] of P) out.push('0', 'VERTEX', '8', layer, '10', (r + dx).toFixed(4), '20', z.toFixed(4), '30', '0'); out.push('0', 'SEQEND', '8', layer); }, axis = (dx) => out.push('0', 'LINE', '8', 'SPINDLE', '10', dx.toFixed(4), '20', '0', '30', '0', '11', dx.toFixed(4), '21', B.high.toFixed(4), '31', '0');
  poly(w.wall, 'WALL', 0); poly(B.core, 'CORE_BOARD', step); poly(B.case, 'CASE_BOARD', 2 * step); [0, 1, 2].forEach(i => axis(i * step)); out.push('0', 'ENDSEC', '0', 'EOF'); return out.join('\r\n') + '\r\n';
}
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
/** One file in an uncompressed zip, for places that only let some kinds of file through. */
export function zipOne(name, data) {
  const body = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength), nm = new TextEncoder().encode(name), n = nm.length, out = new Uint8Array(30 + n + body.length + 46 + n + 22), v = new DataView(out.buffer); let c = ~0; for (const b of body) c = CRC[(c ^ b) & 255] ^ (c >>> 8); c = ~c >>> 0;
  const common = at => { v.setUint16(at, 20, true); v.setUint16(at + 2, 0x800, true); v.setUint16(at + 8, 0x21, true); v.setUint32(at + 10, c, true); v.setUint32(at + 14, body.length, true); v.setUint32(at + 18, body.length, true); v.setUint16(at + 22, n, true); };
  v.setUint32(0, 0x04034b50, true); common(4); out.set(nm, 30); out.set(body, 30 + n); const d = 30 + n + body.length; v.setUint32(d, 0x02014b50, true); v.setUint16(d + 4, 20, true); common(d + 6); out.set(nm, d + 46);
  const e = d + 46 + n; v.setUint32(e, 0x06054b50, true); v.setUint16(e + 8, 1, true); v.setUint16(e + 10, 1, true); v.setUint32(e + 12, 46 + n, true); v.setUint32(e + 16, d, true); return out;
}

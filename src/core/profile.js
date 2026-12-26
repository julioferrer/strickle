// A bell profile: control points [r, z, h] (mid-wall radius, height, wall thickness) from lip to crown centre,
// joined by a Catmull-Rom spline. Lengths are in units of the mouth diameter; D gives metres.
export const NS = 20, NT = 1;

export function sample(pts, t) {                                         // t in 0..1 -> [r, z, h]
  const n = pts.length - 1, x = Math.min(t * n, n - 1e-9), i = Math.floor(x), u = x - i;
  const a = pts[i ? i - 1 : 0], b = pts[i], c = pts[i + 1], d = i + 2 <= n ? pts[i + 2] : [-b[0], b[1], b[2]], o = [0, 0, 0];   // past the axis: mirror image, so the crown is smooth
  for (let k = 0; k < 3; k++) o[k] = .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
  return o;
}
/** Structured FEM grid. Wall nodes sit on the local normal; j runs from outside to inside. */
export function mesh(pts, D = 1, ns = NS, nt = NT, warp = t => t) {
  const m = 2 * nt + 1, n = 2 * ns + 1, R = new Float64Array(n * m), Z = new Float64Array(n * m);
  for (let i = 0; i < n; i++) {
    const t = warp(i / (n - 1)), [r, z, h] = sample(pts, t), a = sample(pts, Math.max(0, t - 1e-4)), b = sample(pts, Math.min(1, t + 1e-4));
    let tr = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tr, tz) || 1; tr /= l; tz /= l;
    const end = i === n - 1; if (end) { tr = -1; tz = 0; }                // exact, by symmetry
    for (let j = 0; j < m; j++) { const o = h * (.5 - j / (m - 1)); R[i * m + j] = end ? 0 : D * (r + tz * o); Z[i * m + j] = D * (z - tr * o); }
  }
  return { R, Z, ns, nt };
}
/** How far the wall is from folding over itself: the smallest ratio of a face's length to the mid-wall's, over short steps.
 *  1 on a straight wall, 1 - h/(2 x bend radius) at a bend, 0 at a cusp, negative when folded. */
export function foldMargin(pts, steps = 320) {
  let lo = Infinity, prev = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, [r, z, h] = sample(pts, t), a = sample(pts, Math.max(0, t - 1e-4)), b = sample(pts, Math.min(1, t + 1e-4)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-12;
    const end = i === steps, tr = end ? -1 : (b[0] - a[0]) / l, tz = end ? 0 : (b[1] - a[1]) / l, o = h / 2, p = [r, z, r + tz * o, z - tr * o, r - tz * o, z + tr * o];
    if (prev) { const dr = p[0] - prev[0], dz = p[1] - prev[1], q = dr * dr + dz * dz || 1e-18; lo = Math.min(lo, ((p[2] - prev[2]) * dr + (p[3] - prev[3]) * dz) / q, ((p[4] - prev[4]) * dr + (p[5] - prev[5]) * dz) / q); }
    prev = p;
  }
  return lo;
}
/** Does the wall cross or touch itself? Checks the closed outline of the cut, segment against segment. */
export function crosses(pts, steps = 48) {
  const a = [], b = []; for (let i = 0; i <= steps; i++) { const t = i / steps, [r, z, h] = sample(pts, t), p = sample(pts, Math.max(0, t - 1e-3)), q = sample(pts, Math.min(1, t + 1e-3)), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = (q[1] - p[1]) / l * h / 2, y = -(q[0] - p[0]) / l * h / 2; a.push([r + x, z + y]); b.push([r - x, z - y]); }
  const P = [...a, ...b.reverse()], n = P.length, side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  for (let i = 0; i + 1 < n; i++) for (let j = i + 2; j + 1 < n; j++) { const p = P[i], q = P[i + 1], r = P[j], s = P[j + 1]; if (Math.max(p[0], q[0]) < Math.min(r[0], s[0]) || Math.max(r[0], s[0]) < Math.min(p[0], q[0]) || Math.max(p[1], q[1]) < Math.min(r[1], s[1]) || Math.max(r[1], s[1]) < Math.min(p[1], q[1])) continue; if (side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0) return true; }
  return false;
}
/** Real outside measurements in metres: mouth diameter, height, thinnest and thickest wall. */
export function sizeOf(pts, D = 1) {
  const g = mesh(pts, D, 60, 1); let w = 0, lo = Infinity, hi = -Infinity, a = Infinity, b = 0; for (let i = 0; i < g.R.length; i++) { w = Math.max(w, g.R[i]); lo = Math.min(lo, g.Z[i]); hi = Math.max(hi, g.Z[i]); }
  for (let i = 0; i <= 200; i++) { const h = sample(pts, i / 200)[2] * D; a = Math.min(a, h); b = Math.max(b, h); } return { mouth: 2 * w, height: hi - lo, thin: a, thick: b };
}
export function massOf({ R, Z, ns, nt }, rho) {                          // kg, trapezoid on the fine quads
  const m = 2 * nt + 1; let v = 0;
  for (let i = 0; i < 2 * ns; i++) for (let j = 0; j < 2 * nt; j++) { const k = i * m + j, q = [k, k + m, k + m + 1, k + 1]; let A = 0, rc = 0; for (let e = 0; e < 4; e++) { const a = q[e], b = q[(e + 1) % 4], w = R[a] * Z[b] - R[b] * Z[a]; A += w / 2; rc += (R[a] + R[b]) * w / 6; } v += Math.abs(2 * Math.PI * rc); void A; }
  return v * rho;
}

// A bell profile: control points [r, z, h] (mid-wall radius, height, wall thickness) from lip to crown centre,
// joined by a Catmull-Rom spline. Lengths are in units of the mouth diameter; D gives metres.
export const NS = 20, NT = 1;

export function sample(pts, t) {                                         // t in 0..1 -> [r, z, h]
  const n = pts.length - 1, x = Math.min(t * n, n - 1e-9), i = Math.floor(x), u = x - i;
  const a = pts[i ? i - 1 : 0], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)], o = [0, 0, 0];
  for (let k = 0; k < 3; k++) o[k] = .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
  return o;
}
/** Structured FEM grid. Wall nodes sit on the local normal; j runs from outside to inside. */
export function mesh(pts, D = 1, ns = NS, nt = NT) {
  const m = 2 * nt + 1, n = 2 * ns + 1, R = new Float64Array(n * m), Z = new Float64Array(n * m);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), [r, z, h] = sample(pts, t), a = sample(pts, Math.max(0, t - 1e-4)), b = sample(pts, Math.min(1, t + 1e-4));
    let tr = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tr, tz) || 1; tr /= l; tz /= l;
    const end = i === n - 1; if (end) { tr = -1; tz = 0; }                // meet the axis at a right angle
    for (let j = 0; j < m; j++) { const o = h * (.5 - j / (m - 1)); R[i * m + j] = end ? 0 : D * (r + tz * o); Z[i * m + j] = D * (z - tr * o); }
  }
  return { R, Z, ns, nt };
}
/** Smallest corner Jacobian relative to the average. Zero or below means the wall folds over itself. */
export function quality({ R, Z, ns, nt }) {
  const m = 2 * nt + 1; let lo = Infinity, sum = 0, c = 0;
  for (let i = 0; i < 2 * ns; i++) for (let j = 0; j < 2 * nt; j++) {
    const k = i * m + j, q = [k, k + m, k + m + 1, k + 1];
    for (let v = 0; v < 4; v++) { const o = q[v], a = q[(v + 1) % 4], b = q[(v + 3) % 4], J = (R[a] - R[o]) * (Z[b] - Z[o]) - (R[b] - R[o]) * (Z[a] - Z[o]); lo = Math.min(lo, J); sum += J; c++; }
  }
  return sum <= 0 ? -1 : lo / (sum / c);
}
export function massOf({ R, Z, ns, nt }, rho) {                          // kg, trapezoid on the fine quads
  const m = 2 * nt + 1; let v = 0;
  for (let i = 0; i < 2 * ns; i++) for (let j = 0; j < 2 * nt; j++) { const k = i * m + j, q = [k, k + m, k + m + 1, k + 1]; let A = 0, rc = 0; for (let e = 0; e < 4; e++) { const a = q[e], b = q[(e + 1) % 4], w = R[a] * Z[b] - R[b] * Z[a]; A += w / 2; rc += (R[a] + R[b]) * w / 6; } v += Math.abs(2 * Math.PI * rc); void A; }
  return v * rho;
}

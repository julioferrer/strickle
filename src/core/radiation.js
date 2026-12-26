// Sound radiated by a vibrating body of revolution: direct boundary-element solution of the exterior Helmholtz equation,
// one Fourier harmonic at a time. Time factor e^{-iωt}. The surface is a chain of straight segments [r,z] whose normal
// points into the air; pressure and normal velocity are constant on each segment.
export const AIR = { c: 343, rho: 1.205 };                                // about 20 °C

const GL = new Map();
function gauss(n) {                                                       // Gauss-Legendre nodes and weights on 0..1
  if (GL.has(n)) return GL.get(n);
  const x = new Float64Array(n), w = new Float64Array(n);
  for (let i = 0; i < n; i++) { let z = Math.cos(Math.PI * (i + .75) / (n + .5)), d = 1; for (let k = 0; k < 50; k++) { let a = 1, b = 0; for (let j = 0; j < n; j++) { const c = b; b = a; a = ((2 * j + 1) * z * b - j * c) / (j + 1); } d = n * (z * a - b) / (z * z - 1); const dz = a / d; z -= dz; if (Math.abs(dz) < 1e-15) break; } x[i] = (1 - z) / 2; w[i] = 1 / ((1 - z * z) * d * d); }
  const o = { x, w }; GL.set(n, o); return o;
}
// Integral over θ of G cos nθ and ∂G/∂n_y cos nθ for a source ring (r,z) with normal (nr,nz) seen from (r0,z0). Result in OUT.
const OUT = new Float64Array(4);
function ring(r0, z0, r, z, nr, nz, n, k, m) {
  const dz = z - z0, d2 = (r - r0) ** 2 + dz * dz, rr = r * r0; OUT.fill(0);
  if (rr < 1e-14) { if (n) return; const R = Math.sqrt(d2), g = 1 / (2 * R), c = Math.cos(k * R), s = Math.sin(k * R), q = (nr * (r - r0) + nz * dz) / (R * R); OUT[0] = g * c; OUT[1] = g * s; OUT[2] = g * q * (-k * R * s - c); OUT[3] = g * q * (k * R * c - s); return; }
  const a = Math.min(4, Math.max(1e-7, Math.sqrt(d2 / rr))), U = Math.asinh(Math.PI / a), { x, w } = gauss(m);   // sinh map: dense near θ = 0
  for (let i = 0; i < m; i++) {
    const u = U * x[i], t = a * Math.sinh(u), h = Math.sin(t / 2), R2 = d2 + 4 * rr * h * h, R = Math.sqrt(R2), ct = 1 - 2 * h * h;
    const f = w[i] * U * a * Math.cosh(u) * Math.cos(n * t) / (2 * Math.PI * R), c = Math.cos(k * R) * f, s = Math.sin(k * R) * f, q = (nr * (r - r0 * ct) + nz * dz) / R2;
    OUT[0] += c; OUT[1] += s; OUT[2] += q * (-k * R * s - c); OUT[3] += q * (k * R * c - s);
  }
}
/** Segment mid-points, normals, lengths. `chain` runs so that (dz, -dr) points into the air. */
export function surface(chain) {
  const s = []; for (let i = 0; i + 1 < chain.length; i++) { const [r1, z1] = chain[i], [r2, z2] = chain[i + 1], l = Math.hypot(r2 - r1, z2 - z1); if (l < 1e-12) continue; s.push({ r1, z1, r2, z2, l, r: (r1 + r2) / 2, z: (z1 + z2) / 2, nr: (z2 - z1) / l, nz: -(r2 - r1) / l }); }
  return s;
}
// Adds the integral over part [a,b] of segment e, seen from (r0,z0). Splits when the point is close.
function segment(e, r0, z0, n, k, m, a, b, depth, acc) {
  const mid = (a + b) / 2, len = (b - a) * e.l, d = Math.hypot(e.r1 + (e.r2 - e.r1) * mid - r0, e.z1 + (e.z2 - e.z1) * mid - z0);
  if (d < 1.1 * len && depth < 7) { segment(e, r0, z0, n, k, m, a, mid, depth + 1, acc); segment(e, r0, z0, n, k, m, mid, b, depth + 1, acc); return; }
  const { x, w } = gauss(d < 3 * len ? 4 : 2);
  for (let i = 0; i < x.length; i++) { const t = a + (b - a) * x[i], r = e.r1 + (e.r2 - e.r1) * t; ring(r0, z0, r, e.z1 + (e.z2 - e.z1) * t, e.nr, e.nz, n, k, m); const v = w[i] * len * r; for (let q = 0; q < 4; q++) acc[q] += v * OUT[q]; }
}
function selfTerm(e, n, k, m, acc) {                                      // singular segment: s = t² removes the logarithm
  const { x, w } = gauss(8);
  for (const sg of [-1, 1]) for (let i = 0; i < 8; i++) { const t = x[i] * x[i] * .5, u = .5 + sg * t, r = e.r1 + (e.r2 - e.r1) * u; ring(e.r, e.z, r, e.z1 + (e.z2 - e.z1) * u, e.nr, e.nz, n, k, m); const v = w[i] * x[i] * e.l * r; for (let q = 0; q < 4; q++) acc[q] += v * OUT[q]; }
}
/** Solve for one mode. vn: real normal-velocity amplitude per segment, times cos nθ. Returns complex surface pressure,
 *  radiated power (W, cycle average) and a function giving complex pressure at any point (r,z) in the plane θ = 0. */
export function radiate(surf, vn, n, f, air = AIR) {
  const N = surf.length, k = 2 * Math.PI * f / air.c, A = new Float64Array(N * (N + 1) * 2), W = 2 * (N + 1), io = 2 * Math.PI * f * air.rho, acc = new Float64Array(4);
  let rmax = 0; for (const e of surf) rmax = Math.max(rmax, e.r); const m = Math.ceil(12 + 1.3 * n + 1.1 * k * rmax);
  for (let i = 0; i < N; i++) {
    let br = 0, bi = 0; const p = surf[i];
    for (let j = 0; j < N; j++) {
      acc.fill(0); if (i === j) selfTerm(p, n, k, m, acc); else segment(surf[j], p.r, p.z, n, k, m, 0, 1, 0, acc);
      A[i * W + 2 * j] = (i === j ? .5 : 0) - acc[2]; A[i * W + 2 * j + 1] = -acc[3];
      br += acc[1] * io * vn[j]; bi -= acc[0] * io * vn[j];                // -∫ G (iωρ v)
    }
    A[i * W + 2 * N] = br; A[i * W + 2 * N + 1] = bi;
  }
  for (let c = 0; c < N; c++) {                                           // complex Gaussian elimination with pivoting
    let p = c, best = 0; for (let r = c; r < N; r++) { const v = Math.hypot(A[r * W + 2 * c], A[r * W + 2 * c + 1]); if (v > best) { best = v; p = r; } }
    if (p !== c) for (let j = 2 * c; j < W; j++) { const t = A[c * W + j]; A[c * W + j] = A[p * W + j]; A[p * W + j] = t; }
    const pr = A[c * W + 2 * c], pi = A[c * W + 2 * c + 1], q = pr * pr + pi * pi;
    for (let r = c + 1; r < N; r++) { const ar = A[r * W + 2 * c], ai = A[r * W + 2 * c + 1], fr = (ar * pr + ai * pi) / q, fi = (ai * pr - ar * pi) / q; if (!fr && !fi) continue; for (let j = 2 * c; j < W; j += 2) { const x = A[c * W + j], y = A[c * W + j + 1]; A[r * W + j] -= fr * x - fi * y; A[r * W + j + 1] -= fr * y + fi * x; } }
  }
  const P = new Float64Array(2 * N);
  for (let r = N - 1; r >= 0; r--) { let x = A[r * W + 2 * N], y = A[r * W + 2 * N + 1]; for (let j = r + 1; j < N; j++) { const ar = A[r * W + 2 * j], ai = A[r * W + 2 * j + 1]; x -= ar * P[2 * j] - ai * P[2 * j + 1]; y -= ar * P[2 * j + 1] + ai * P[2 * j]; } const pr = A[r * W + 2 * r], pi = A[r * W + 2 * r + 1], q = pr * pr + pi * pi; P[2 * r] = (x * pr + y * pi) / q; P[2 * r + 1] = (y * pr - x * pi) / q; }
  const ang = n ? Math.PI : 2 * Math.PI; let power = 0, reactive = 0; for (let j = 0; j < N; j++) { const s = surf[j].l * surf[j].r * ang * vn[j] / 2; power += P[2 * j] * s; reactive += P[2 * j + 1] * s; }
  const at = (r, z) => { let x = 0, y = 0; for (let j = 0; j < N; j++) { acc.fill(0); segment(surf[j], r, z, n, k, m, 0, 1, 0, acc); x += acc[2] * P[2 * j] - acc[3] * P[2 * j + 1] + acc[1] * io * vn[j]; y += acc[2] * P[2 * j + 1] + acc[3] * P[2 * j] - acc[0] * io * vn[j]; } return [x, y]; };
  return { P, power, reactive, at };
}

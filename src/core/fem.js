// Vibration modes of a body of revolution, from 3D linear elasticity.
//
// The displacement is expanded in Fourier harmonics round the axis:
//   u = ( U(r,z) cos nθ ,  V(r,z) sin nθ ,  W(r,z) cos nθ )      (r, θ, z components)
// so a 3D problem becomes one small 2D problem per n, on the bell's cross-section.
// Elements are 9-node biquadratic quads on a structured grid: ns along the profile, nt through the wall.
// Node id = i*(2nt+1)+j, with i = 0..2ns along the profile and j = 0..2nt from inner to outer (or reverse).
// Units are SI. Eigenvectors are normalised to ∫ρ|u|² r dr dz = 1 (no θ factor).

const g = Math.sqrt(0.6), GP = [-g, 0, g], GW = [5 / 9, 8 / 9, 5 / 9];
const L = [x => x * (x - 1) / 2, x => 1 - x * x, x => x * (x + 1) / 2];
const D = [x => x - 0.5, x => -2 * x, x => x + 0.5];
const SHAPE = [];
for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) {
  const N = new Float64Array(9), A = new Float64Array(9), B = new Float64Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    N[3 * i + j] = L[i](GP[p]) * L[j](GP[q]); A[3 * i + j] = D[i](GP[p]) * L[j](GP[q]); B[3 * i + j] = L[i](GP[p]) * D[j](GP[q]);
  }
  SHAPE.push({ N, A, B, w: GW[p] * GW[q] });
}

export const BRONZE = { E: 103e9, nu: 0.34, rho: 8700, name: 'bell bronze' };

export function connectivity(ns, nt) {
  const m = 2 * nt + 1, out = new Int32Array(ns * nt * 9); let k = 0;
  for (let e = 0; e < ns; e++) for (let t = 0; t < nt; t++)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out[k++] = (2 * e + i) * m + 2 * t + j;
  return out;
}

/** Element matrices K0, K1, K2 (K = K0 + n K1 + n² K2) and scalar mass, for 9 node positions.
 *  Returns the element's orientation (+1 or -1), or 0 if it is folded or reaches past the axis. */
export function element(R, Z, mat, k0, k1, k2, ms) {
  k0.fill(0); k1.fill(0); k2.fill(0); ms.fill(0);
  const { E, nu, rho } = mat, c0 = E / ((1 + nu) * (1 - 2 * nu)), d1 = c0 * (1 - nu), d2 = c0 * nu, G = E / 2 / (1 + nu);
  const a = new Float64Array(9), b = new Float64Array(9), c = new Float64Array(9); let side = 0;
  for (const s of SHAPE) {
    let r = 0, ra = 0, rb = 0, za = 0, zb = 0;
    for (let i = 0; i < 9; i++) { r += s.N[i] * R[i]; ra += s.A[i] * R[i]; rb += s.B[i] * R[i]; za += s.A[i] * Z[i]; zb += s.B[i] * Z[i]; }
    const J = ra * zb - rb * za, w = Math.abs(J) * r * s.w, sg = Math.sign(J);
    if (!(r > 0) || !sg || (side && sg !== side)) return 0;
    side = sg;
    for (let i = 0; i < 9; i++) { a[i] = (s.A[i] * zb - s.B[i] * za) / J; b[i] = (s.B[i] * ra - s.A[i] * rb) / J; c[i] = s.N[i] / r; }
    for (let i = 0; i < 9; i++) {
      const ai = a[i], bi = b[i], ci = c[i], u = 81 * i;               // row block offset: 3i*27
      for (let j = 0; j < 9; j++) {
        const aj = a[j], bj = b[j], cj = c[j], v = u + 3 * j, cc = w * ci * cj, bb = w * bi * bj;
        ms[9 * i + j] += rho * w * s.N[i] * s.N[j];
        k0[v] += w * (d1 * (ai * aj + ci * cj) + d2 * (ai * cj + ci * aj)) + G * bb;  k2[v] += G * cc;               // UU
        k1[v + 1] += w * (d1 * ci * cj + d2 * ai * cj - G * ci * (aj - cj));                                         // UV
        k0[v + 2] += w * (d2 * (ai + ci) * bj + G * bi * aj);                                                        // UW
        k1[v + 27] += w * (d1 * ci * cj + d2 * ci * aj - G * (ai - ci) * cj);                                        // VU
        k0[v + 28] += G * (w * (ai - ci) * (aj - cj) + bb);  k2[v + 28] += d1 * cc;                                  // VV
        k1[v + 29] += w * (d2 * ci * bj - G * bi * cj);                                                              // VW
        k0[v + 54] += w * (d2 * bi * (aj + cj) + G * ai * bj);                                                       // WU
        k1[v + 55] += w * (d2 * bi * cj - G * ci * bj);                                                              // WV
        k0[v + 56] += d1 * bb + w * G * ai * aj;  k2[v + 56] += G * cc;                                              // WW
      }
    }
  }
  return side;
}

/** Reusable workspace for one grid size. */
export class BellSolver {
  constructor(ns, nt) {
    this.ns = ns; this.nt = nt; this.conn = connectivity(ns, nt);
    this.nodes = (2 * ns + 1) * (2 * nt + 1); this.N = 3 * this.nodes; this.bw = 3 * (3 * (2 * nt + 1));
    const s = this.N * this.bw;
    this.K0 = new Float64Array(s); this.K1 = new Float64Array(s); this.K2 = new Float64Array(s); this.M = new Float64Array(s);
    this.K = new Float64Array(s); this.A = new Float64Array(s);
    this.k0 = new Float64Array(729); this.k1 = new Float64Array(729); this.k2 = new Float64Array(729); this.ms = new Float64Array(81);
  }

  /** Assemble for node positions R, Z (metres). `clamp` lists node ids held fixed. Nodes on the axis are made regular. */
  assemble(R, Z, mat, clamp = []) {
    const { conn, bw, K0, K1, K2, M, k0, k1, k2, ms } = this, rr = new Float64Array(9), zz = new Float64Array(9);
    K0.fill(0); K1.fill(0); K2.fill(0); M.fill(0); let side = 0;
    for (let e = 0; e < conn.length; e += 9) {
      for (let i = 0; i < 9; i++) { rr[i] = R[conn[e + i]]; zz[i] = Z[conn[e + i]]; }
      const o = element(rr, zz, mat, k0, k1, k2, ms);
      if (!o || (side && o !== side)) throw new Error('shape cannot be solved (wall folds over itself)');
      side = o;
      for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
        const I = 3 * conn[e + i], J = 3 * conn[e + j];
        if (J > I) continue;
        for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) {
          if (J + q > I + p) continue;
          const at = (I + p) * bw + I + p - J - q, el = (3 * i + p) * 27 + 3 * j + q;
          K0[at] += k0[el]; K1[at] += k1[el]; K2[at] += k2[el];
          if (p === q) M[at] += ms[9 * i + j];
        }
      }
    }
    let rmax = 0; for (const r of R) if (r > rmax) rmax = r;
    this.axis = []; for (let i = 0; i < R.length; i++) if (R[i] < 1e-9 * rmax) this.axis.push(i);
    this.clamp = clamp;
    let s = 0; for (let i = 0; i < this.N; i++) s += K0[i * bw]; this.penalty = 1e5 * s / this.N;
  }

  /** Lowest `count` elastic modes for harmonic n, ascending. Rigid-body motions are dropped. */
  modes(n, count = 3, { shiftHz = 60, steps = 2 * count + 14, vectors = true, minHz = 0.02 * shiftHz } = {}) {
    const { N, bw, K, A, K0, K1, K2, M, penalty: P } = this;
    for (let i = 0; i < K.length; i++) K[i] = K0[i] + n * K1[i] + n * n * K2[i];
    for (const c of this.clamp) for (let q = 0; q < 3; q++) K[(3 * c + q) * bw] += P;
    for (const c of this.axis) {                                        // finite strain at r = 0
      if (n === 1) { K[3 * c * bw] += P; K[(3 * c + 1) * bw] += P; K[(3 * c + 1) * bw + 1] += P; K[(3 * c + 2) * bw] += P; }
      else { K[3 * c * bw] += P; K[(3 * c + 1) * bw] += P; if (n) K[(3 * c + 2) * bw] += P; }
    }
    const shift = (2 * Math.PI * shiftHz) ** 2;
    for (let i = 0; i < A.length; i++) A[i] = K[i] + shift * M[i];
    cholesky(A, N, bw);
    const mul = (x, y) => {
      y.fill(0);
      for (let i = 0; i < N; i++) {
        const o = i * bw, xi = x[i], top = Math.min(bw - 1, i); let v = M[o] * xi;
        for (let k = 3; k <= top; k += 3) { const m = M[o + k]; v += m * x[i - k]; y[i - k] += m * xi; }   // mass couples like components only
        y[i] += v;
      }
      return y;
    };
    const dot = (a, b) => { let v = 0; for (let i = 0; i < N; i++) v += a[i] * b[i]; return v; };
    // Shift-invert Lanczos with full reorthogonalisation in the mass inner product.
    const Q = [], MQ = [], al = [], be = [], m = Math.min(steps, N);
    let q = new Float64Array(N), mq = new Float64Array(N), seed = 7;
    for (let i = 0; i < N; i++) { seed = seed * 16807 % 2147483647; q[i] = seed / 2147483647 - 0.5; }
    q = bandSolve(A, N, bw, mul(q, mq)).slice(); mq = mul(q, new Float64Array(N));
    let nr = Math.sqrt(dot(q, mq));
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < N; i++) { q[i] /= nr; mq[i] /= nr; }
      Q.push(q); MQ.push(mq);
      const w = bandSolve(A, N, bw, mq.slice());
      al.push(dot(w, mq));
      for (let pass = 0; pass < 2; pass++) for (let k = 0; k <= j; k++) { const h = dot(w, MQ[k]), qk = Q[k]; for (let i = 0; i < N; i++) w[i] -= h * qk[i]; }
      mq = mul(w, new Float64Array(N)); nr = Math.sqrt(Math.max(0, dot(w, mq))); be.push(nr); q = w;
      if (nr < 1e-13 * al[0]) break;
    }
    const k = Q.length, { d, V } = tridiagonal(al, be, k), order = [...d.keys()].sort((i, j) => d[j] - d[i]), out = [];
    for (const e of order) {
      const lambda = 1 / d[e] - shift, f = Math.sqrt(Math.max(0, lambda)) / (2 * Math.PI);
      if (f < minHz) continue;
      const mode = { n, f, lambda, residual: Math.abs(be[k - 1] * V[(k - 1) * k + e] / d[e]) };
      if (vectors) { const x = mode.x = new Float64Array(N); for (let j = 0; j < k; j++) { const c = V[j * k + e], qj = Q[j]; for (let i = 0; i < N; i++) x[i] += c * qj[i]; } }
      out.push(mode);
      if (out.length === count) break;
    }
    return out;
  }
}

function cholesky(A, N, bw) {
  for (let i = 0; i < N; i++) {
    const oi = i * bw + i, lo = Math.max(0, i - bw + 1);
    for (let j = lo; j <= i; j++) {
      const oj = j * bw + j; let v = A[oi - j];
      for (let k = Math.max(lo, j - bw + 1); k < j; k++) v -= A[oi - k] * A[oj - k];
      if (i === j) { if (!(v > 0)) throw new Error('shape cannot be solved (degenerate mesh)'); A[oi - j] = Math.sqrt(v); } else A[oi - j] = v / A[oj - j];
    }
  }
}
function bandSolve(A, N, bw, y) {
  for (let i = 0; i < N; i++) { const o = i * bw + i; let v = y[i]; for (let k = Math.max(0, i - bw + 1); k < i; k++) v -= A[o - k] * y[k]; y[i] = v / A[o - i]; }
  for (let i = N - 1; i >= 0; i--) { const o = i * bw + i, v = y[i] /= A[o - i]; for (let k = Math.max(0, i - bw + 1); k < i; k++) y[k] -= A[o - k] * v; }
  return y;
}
/** Eigenpairs of a symmetric tridiagonal matrix (implicit QL). V is k×k, columns are eigenvectors. */
function tridiagonal(al, be, k) {
  const d = Float64Array.from(al), e = new Float64Array(k), V = new Float64Array(k * k);
  for (let i = 0; i < k; i++) { V[i * k + i] = 1; if (i < k - 1) e[i] = be[i]; }
  for (let l = 0; l < k; l++) for (let iter = 0; iter < 60; iter++) {
    let m = l; for (; m < k - 1; m++) if (Math.abs(e[m]) <= 1e-16 * (Math.abs(d[m]) + Math.abs(d[m + 1]))) break;
    if (m === l) break;
    let gg = (d[l + 1] - d[l]) / (2 * e[l]), r = Math.hypot(gg, 1); gg = d[m] - d[l] + e[l] / (gg + (gg >= 0 ? r : -r));
    let s = 1, c = 1, p = 0, i = m - 1;
    for (; i >= l; i--) {
      let f = s * e[i]; const b = c * e[i]; r = Math.hypot(f, gg); e[i + 1] = r;
      if (r === 0) { d[i + 1] -= p; e[m] = 0; break; }
      s = f / r; c = gg / r; gg = d[i + 1] - p; r = (d[i] - gg) * s + 2 * c * b; p = s * r; d[i + 1] = gg + p; gg = c * r - b;
      for (let j = 0; j < k; j++) { f = V[j * k + i + 1]; V[j * k + i + 1] = s * V[j * k + i] + c * f; V[j * k + i] = c * V[j * k + i] - s * f; }
    }
    if (r === 0 && i >= l) continue;
    d[l] -= p; e[l] = gg; e[m] = 0;
  }
  return { d, V };
}

/** Grid from two matched polylines of 2ns+1 points [r,z] each. */
export function gridFromSurfaces(inner, outer, nt) {
  const n = inner.length, m = 2 * nt + 1, R = new Float64Array(n * m), Z = new Float64Array(n * m);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const t = j / (m - 1); R[i * m + j] = inner[i][0] * (1 - t) + outer[i][0] * t; Z[i * m + j] = inner[i][1] * (1 - t) + outer[i][1] * t; }
  return { R, Z, ns: (n - 1) / 2, nt };
}
/** Split every element in two along the profile, keeping the same (quadratic) geometry. */
export function refine({ R, Z, ns, nt }) {
  const m = 2 * nt + 1, n = 4 * ns + 1, R2 = new Float64Array(n * m), Z2 = new Float64Array(n * m);
  for (let i = 0; i < n; i++) { const e = Math.min(ns - 1, i >> 2), x = (i - 4 * e) / 2 - 1; for (let j = 0; j < m; j++) for (let a = 0; a < 3; a++) { const w = L[a](x), s = (2 * e + a) * m + j; R2[i * m + j] += w * R[s]; Z2[i * m + j] += w * Z[s]; } }
  return { R: R2, Z: Z2, ns: 2 * ns, nt };
}
export function solveModes(grid, mat, n, count, opts) { const s = new BellSolver(grid.ns, grid.nt); s.assemble(grid.R, grid.Z, mat, opts?.clamp); return s.modes(n, count, opts); }

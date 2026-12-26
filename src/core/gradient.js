// How each eigenvalue responds to moving any mesh node (Hellmann-Feynman): dλ/dp = xᵀ(∂K/∂p − λ ∂M/∂p)x, with xᵀMx = 1.
// The element energy xᵀKx − λxᵀMx is evaluated straight from strains, then differentiated analytically
// with respect to the nine node positions.
const g = Math.sqrt(0.6), GP = [-g, 0, g], GW = [5 / 9, 8 / 9, 5 / 9];
const L = [x => x * (x - 1) / 2, x => 1 - x * x, x => x * (x + 1) / 2], D = [x => x - .5, x => -2 * x, x => x + .5];
const S = [];
for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) { const N = [], A = [], B = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { N.push(L[i](GP[p]) * L[j](GP[q])); A.push(D[i](GP[p]) * L[j](GP[q])); B.push(L[i](GP[p]) * D[j](GP[q])); } S.push({ N, A, B, w: GW[p] * GW[q] }); }

/** Returns { dR, dZ }: derivative of ln f with respect to each node's r and z (1/m). */
export function shapeGradient(R, Z, conn, mat, mode) {
  const { n, lambda, x } = mode, { E, nu, rho } = mat, c0 = E / ((1 + nu) * (1 - 2 * nu)), d1 = c0 * (1 - nu), d2 = c0 * nu, G = E / 2 / (1 + nu);
  const dR = new Float64Array(R.length), dZ = new Float64Array(R.length);
  for (let e = 0; e < conn.length; e += 9) for (const s of S) {
    // geometry and field derivatives in the parent element (a, b)
    let r = 0, ra = 0, rb = 0, za = 0, zb = 0, U = 0, V = 0, W = 0, Ua = 0, Ub = 0, Va = 0, Vb = 0, Wa = 0, Wb = 0;
    for (let i = 0; i < 9; i++) {
      const k = conn[e + i], N = s.N[i], A = s.A[i], B = s.B[i], u = x[3 * k], v = x[3 * k + 1], w = x[3 * k + 2];
      r += N * R[k]; ra += A * R[k]; rb += B * R[k]; za += A * Z[k]; zb += B * Z[k];
      U += N * u; V += N * v; W += N * w; Ua += A * u; Ub += B * u; Va += A * v; Vb += B * v; Wa += A * w; Wb += B * w;
    }
    const J = ra * zb - rb * za, sg = Math.sign(J), dr = (a, b) => (a * zb - b * za) / J, dz = (a, b) => (b * ra - a * rb) / J;
    const Ur = dr(Ua, Ub), Uz = dz(Ua, Ub), Vr = dr(Va, Vb), Vz = dz(Va, Vb), Wr = dr(Wa, Wb), Wz = dz(Wa, Wb);
    const e1 = Ur, e2 = (U + n * V) / r, e3 = Wz, g1 = Uz + Wr, g2 = Vr - (V + n * U) / r, g3 = Vz - n * W / r;
    const s1 = d1 * e1 + d2 * (e2 + e3), s2 = d1 * e2 + d2 * (e1 + e3), s3 = d1 * e3 + d2 * (e1 + e2), t1 = G * g1, t2 = G * g2, t3 = G * g3;
    const dens = s1 * e1 + s2 * e2 + s3 * e3 + t1 * g1 + t2 * g2 + t3 * g3 - lambda * rho * (U * U + V * V + W * W), w0 = s.w * Math.abs(J) * r;
    // d(energy)/dr at fixed parent derivatives: weight r, hoop and shear terms
    const byR = s.w * Math.abs(J) * dens + w0 * 2 * (-s2 * e2 + t2 * (V + n * U) / r + t3 * n * W / r) / r;
    // Moving node k by (δr, δz) changes gradients by: δ(∂f/∂x) = −Σ ∂f/∂y · ∂(δy)/∂x, and |J| by the divergence.
    const Prr = 2 * w0 * (s1 * Ur + t2 * Vr + t1 * Wr), Przr = 2 * w0 * (t1 * Ur + t3 * Vr + s3 * Wr);   // coefficients of ∂δr/∂r, ∂δr/∂z
    const Pzr = 2 * w0 * (s1 * Uz + t2 * Vz + t1 * Wz), Pzz = 2 * w0 * (t1 * Uz + t3 * Vz + s3 * Wz);    // of ∂δz/∂r, ∂δz/∂z
    for (let i = 0; i < 9; i++) {
      const k = conn[e + i], Nr = (s.A[i] * zb - s.B[i] * za) / J, Nz = (s.B[i] * ra - s.A[i] * rb) / J;
      dR[k] += w0 * dens * Nr - Prr * Nr - Przr * Nz + byR * s.N[i];
      dZ[k] += w0 * dens * Nz - Pzr * Nr - Pzz * Nz;
    }
  }
  const c = 1 / (2 * lambda); for (let i = 0; i < dR.length; i++) { dR[i] *= c; dZ[i] *= c; }           // d ln f = dλ / 2λ
  return { dR, dZ };
}

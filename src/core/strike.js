// A clapper meeting a bell: Hertz contact between the clapper ball and the wall, while the bell answers with its own modes.
import { sample } from './profile.js';
export const IRON = { E: 1.23e11, nu: .27, rho: 7200 };                   // cast iron
/** Where the clapper lands: the thickest place in the lowest quarter (the sound bow), as t along the profile. */
export function soundBow(pts) { let b = 0, best = 0; for (let i = 0; i <= 50; i++) { const t = i / 200, h = sample(pts, t)[2]; if (h > best + 1e-9) { best = h; b = t; } } return b; }
/** Outward normal displacement of each mode at the inside of the wall at t, per unit modal amplitude. */
export function strikeShape(grid, modes, t) {
  const m = 2 * grid.nt + 1, x = t * 2 * grid.ns, i = Math.min(2 * grid.ns - 1, Math.floor(x)), u = x - i, a = i * m + m - 1, b = a + m, dr = grid.R[b] - grid.R[a], dz = grid.Z[b] - grid.Z[a], l = Math.hypot(dr, dz), nr = dz / l, nz = -dr / l;
  return { phi: Float64Array.from(modes, o => { const v = q => (1 - u) * o.x[3 * a + q] + u * o.x[3 * b + q]; return v(0) * nr + v(2) * nz; }), r: grid.R[a] + u * dr, z: grid.Z[a] + u * dz, nr, nz };
}
/** 1 / effective mass of the whole bell moving rigidly, felt at the strike point. */
export function rigidCompliance({ R, Z, ns, nt }, rho, p) {
  const m = 2 * nt + 1; let M = 0, S = 0, I = 0;
  for (let i = 0; i < 2 * ns; i++) for (let j = 0; j < 2 * nt; j++) { const k = i * m + j, q = [k, k + m, k + m + 1, k + 1]; let A = 0, r = 0, z = 0; for (let e = 0; e < 4; e++) { const a = q[e], b = q[(e + 1) % 4]; A += (R[a] * Z[b] - R[b] * Z[a]) / 2; r += R[a] / 4; z += Z[a] / 4; } const dm = rho * 2 * Math.PI * r * Math.abs(A); M += dm; S += dm * z; I += dm * (r * r / 2 + z * z); }
  const c = S / M, arm = p.nr * (p.z - c) - p.nz * p.r; return 1 / M + arm * arm / (I - M * c * c);
}
/** Strike. modes: [{f}], phi from strikeShape. Returns contact times and force, plus each mode's complex amplitude just after the clapper leaves:
 *  q_i(t) = Re[(a_i + i b_i) e^{-iω_i (t - end)}]. */
export function strike(modes, phi, { mass, radius, speed = 1, bellRadius = Infinity, mat, clapper = IRON, rigid = 0, dt = 0, tMax = .03, keep = 0, watch = 0 }) {
  const Es = 1 / ((1 - mat.nu ** 2) / mat.E + (1 - clapper.nu ** 2) / clapper.E), Rs = 1 / (1 / radius - 1 / bellRadius), k = 4 / 3 * Es * Math.sqrt(Rs), N = modes.length, w = Float64Array.from(modes, m => 2 * Math.PI * m.f);
  dt ||= Math.min(1 / (24 * Math.max(...modes.map(m => m.f))), 4e-6); const c = w.map(x => Math.cos(x * dt)), s = w.map(x => Math.sin(x * dt)), q = new Float64Array(N), v = new Float64Array(N);   // v = q'/ω
  let y = 0, vy = speed, X = 0, vX = 0, t = 0, F = 0, first = 0, last = 0, impulse = 0, peak = 0, touching = 0, bounces = 0, on = false; const force = [], history = [];
  while (t < tMax) {
    let u = X; for (let i = 0; i < N; i++) u += phi[i] * q[i];
    const d = y - u; F = d > 0 ? k * d * Math.sqrt(d) : 0; force.push(F);
    if (F > 0) { last = t; touching += dt; impulse += F * dt; if (F > peak) peak = F; if (!on) { on = true; bounces++; } } else { on = false; if (t > last + Math.max(watch, 1.5 * (last - first) + 40 * dt)) break; }
    vy -= F / mass * dt; y += vy * dt; vX += F * rigid * dt; X += vX * dt;
    for (let i = 0; i < N; i++) { const e = phi[i] * F / (w[i] * w[i]), a = q[i] - e, b = v[i]; q[i] = e + a * c[i] + b * s[i]; v[i] = b * c[i] - a * s[i]; }
    t += dt; if (keep && force.length % keep === 0) { const o = new Float64Array(2 * N); for (let i = 0; i < N; i++) { o[2 * i] = q[i]; o[2 * i + 1] = v[i]; } history.push(o); }
  }
  return { ms: 1000 * (last - first + dt), touching: 1000 * touching, bounces, peak, impulse, dt, force, history, t, a: q, b: v, rebound: -vy };
}

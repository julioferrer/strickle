// Inverse design: find a castable profile whose five principal partials hit a target.
// Partials are labelled by (n, order within n). Inside one harmonic, modes of a bell repel rather than cross
// as the shape changes, so "second mode of n = 2" is a continuous label even when the mode's character changes.
import { BellSolver, BRONZE } from './fem.js';
import { shapeGradient } from './gradient.js';
import { mesh, sample, foldMargin, crosses, NS, NT } from './profile.js';

const FINE = [40, 2];                                                     // converged to about 1 cent; every reported error uses it

export const PARTIALS = [{ name: 'hum', n: 2, k: 0 }, { name: 'prime', n: 2, k: 1 }, { name: 'tierce', n: 3, k: 0 }, { name: 'quint', n: 3, k: 1 }, { name: 'nominal', n: 4, k: 0 }];
/** Twelfth and upper octave. With the nominal they set the strike note, so chord bells steer them too, gently: harmonics 3 and 4 of half the nominal. */
export const UPPER = [{ name: 'twelfth', n: 5, k: 0 }, { name: 'upper octave', n: 6, k: 0 }];
const ALL = [...PARTIALS, ...UPPER], HARMONIES = [2, 3, 4, 5, 6], MANY = n => n < 4 ? 2 : 1;
export const withUpper = t => t[4] === null ? t : [...t.slice(0, 5), t[4] + 7.01955, t[4] + 12];
export const BASE = [[.479, .0104, .0428], [.4183, .0824, .0684], [.3592, .1633, .0451], [.3185, .2551, .0328], [.2873, .3506, .0244], [.2679, .4491, .0228], [.2512, .5482, .0269], [.2443, .6483, .0345], [.1884, .7228, .0443], [.099, .7663, .0615], [0, .7731, .0668]];
export const LIMITS = { hMin: .016, hMax: .105, fold: .35 };               // wall in mouth diameters: 16 mm to 105 mm at 1 m. fold: see foldMargin
/** Could this wall be cast at all? '' if so, else the first reason: 'thin', 'thick', 'bend' (folds too sharply), 'size' (absurd height or width), 'cross' (runs into itself). */
export function castable(pts, slack = 0) {
  for (const [i, [r, z, h]] of pts.entries()) { if (h < LIMITS.hMin * (1 - slack)) return 'thin'; if (h > LIMITS.hMax * (1 + slack)) return 'thick'; if (r > .8 || z < -.25 || z > 1.6 || (i < pts.length - 1 && r < .03)) return 'size'; }
  for (let i = 1; i < 60; i++) { const h = sample(pts, i / 60)[2]; if (h < LIMITS.hMin * (.99 - slack)) return 'thin'; if (h > LIMITS.hMax * (1.01 + slack)) return 'thick'; }   // the curve can dip between the points
  return foldMargin(pts, 160) < LIMITS.fold - .1 * slack ? 'bend' : crosses(pts) ? 'cross' : '';
}
const worstOf = (c, W) => Math.max(...c.map((x, i) => W[i] === 1 ? Math.abs(x) : 0));
const SOFT = .1;                                                          // .03 leaves a major bell's strike note a semitone flat, .3 is slow and bends shapes further
const SCALE = [.03, .03, .22];                                            // natural step for r, z, ln h

const solver = new BellSolver(NS, NT);
let fine = null;
/** Partials on the converged mesh. Slower; use for anything reported to a person. */
export function partialsFine(pts, D = 1, mat = BRONZE, count = 5) {
  fine ??= new BellSolver(...FINE); const g = mesh(pts, D, ...FINE); fine.assemble(g.R, g.Z, mat);
  const m = HARMONIES.slice(0, count - 2).map(n => fine.modes(n, MANY(n), { shiftHz: 60 / D, steps: 18, vectors: false })); return ALL.slice(0, count).map(p => m[p.n - 2][p.k].f);
}
// Targets are semitones on any common scale; null leaves a partial free. Errors are measured from a reference partial: the prime, or the first one set.
export const refOf = target => target[1] !== null ? 1 : target.findIndex(t => t !== null);
const centsOff = (f, target, k = refOf(target)) => f.map((x, i) => target[i] === null ? null : 1200 * Math.log2(x / f[k]) - 100 * (target[i] - target[k]));
export const apply = (q, base = BASE) => base.map((p, i) => [i === base.length - 1 ? 0 : p[0] + SCALE[0] * q[3 * i], p[1] + SCALE[1] * q[3 * i + 1], p[2] * Math.exp(SCALE[2] * q[3 * i + 2])]);

/** Frequencies (Hz) of the five partials for a profile with mouth diameter D metres. */
export function partials(pts, D = 1, mat = BRONZE, vectors = false, count = 5) {
  const g = mesh(pts, D); solver.assemble(g.R, g.Z, mat);
  const m = HARMONIES.slice(0, count - 2).map(n => solver.modes(n, MANY(n), { shiftHz: 60 / D, steps: 18, vectors }));
  return { grid: g, modes: ALL.slice(0, count).map(p => m[p.n - 2][p.k]) };
}

const WEIGHTS = [1, 1, 1, 1, 1, SOFT, SOFT];                              // 1 = must hit; less = a wish
function evaluate(q, target, mu, base, mat, jac, W, near) {
  const pts = apply(q, base), nq = q.length, g0 = mesh(pts); if (!(foldMargin(pts) > LIMITS.fold)) return null;
  let s; try { s = partials(pts, 1, mat, jac, target.length); } catch { return null; }
  if (s.modes.some(m => !m)) return null;
  const f = s.modes.map(m => m.f), rows = [], r = [], ref = refOf(target), cents = centsOff(f, target);
  let G = null, dM = null;
  if (jac) {
    G = s.modes.map(m => shapeGradient(s.grid.R, s.grid.Z, solver.conn, mat, m));
    dM = q.map((_, k) => { const d = q.slice(); d[k] += 1e-5; const h = mesh(apply(d, base)); return [h.R.map((v, i) => (v - g0.R[i]) / 1e-5), h.Z.map((v, i) => (v - g0.Z[i]) / 1e-5)]; });
  }
  const lnf = jac && G.map(gr => dM.map(([a, b]) => { let v = 0; for (let i = 0; i < a.length; i++) v += gr.dR[i] * a[i] + gr.dZ[i] * b[i]; return v; }));
  const C = 1200 / Math.LN2;
  for (let i = 0; i < target.length; i++) if (i !== ref && target[i] !== null) { const w = W[i]; r.push(w * cents[i]); if (jac) rows.push(lnf[i].map((v, k) => w * C * (v - lnf[ref][k]))); }
  const push = (v, d) => { r.push(v); if (jac) { const row = new Array(nq).fill(0); for (const [k, w] of d) row[k] = w; rows.push(row); } };
  for (let k = 0; k < nq; k++) push(mu * (q[k] - (near ? near[k] : 0)), [[k, mu]]);                             // stay near the start, or near a given shape
  for (let c = 0; c < 3; c++) for (let i = 1; i < base.length - 1; i++) { const a = 3 * (i - 1) + c, b = 3 * i + c, d = 3 * (i + 1) + c; push(2 * mu * (q[a] - 2 * q[b] + q[d]), [[a, 2 * mu], [b, -4 * mu], [d, 2 * mu]]); }  // smooth
  for (let i = 0; i < base.length; i++) { const h = pts[i][2], k = 3 * i + 2, lo = Math.log(LIMITS.hMin * 1.03 / h), hi = Math.log(h / (LIMITS.hMax * .97)), w = 400; push(w * Math.max(0, lo), [[k, lo > 0 ? -w * SCALE[2] : 0]]); push(w * Math.max(0, hi), [[k, hi > 0 ? w * SCALE[2] : 0]]); }
  let cost = 0; for (const v of r) cost += v * v;
  return { r, rows, cost, cents, f, pts };
}
export function solveLinear(A, b) {                                         // Cholesky, A symmetric positive definite, destroyed
  const n = b.length, x = Float64Array.from(b);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let v = A[i][j]; for (let k = 0; k < j; k++) v -= A[i][k] * A[j][k]; A[i][j] = i === j ? Math.sqrt(Math.max(v, 1e-12)) : v / A[j][j]; }
  for (let i = 0; i < n; i++) { let v = x[i]; for (let k = 0; k < i; k++) v -= A[i][k] * x[k]; x[i] = v / A[i][i]; }
  for (let i = n - 1; i >= 0; i--) { let v = x[i]; for (let k = i + 1; k < n; k++) v -= A[k][i] * x[k]; x[i] = v / A[i][i]; }
  return x;
}
/** `near`: shape numbers to stay close to; `muEnd`: how firmly, once on target.
 *  target: semitones [hum, prime, tierce, quint, nominal], null = free. Returns { pts, cents, worst, move, iterations }. */
export function* descending(target, { base = BASE, q0 = null, mat = BRONZE, maxIter = 45, tol = .5, mu0 = 25, weights: W = WEIGHTS, near = null, muEnd: MU = 1.5, flat = .97 } = {}) {
  const nq = 3 * base.length; let q = q0 ? q0.slice() : new Array(nq).fill(0), mu = mu0, lm = 1, it = 0;
  let c = evaluate(q, target, mu, base, mat, true, W, near); if (!c) return null;
  let last = Infinity;
  for (; it < maxIter; it++) {
    yield c;                                                             // where the search stands: the story draws it
    const w = worstOf(c.cents, W); if (w <= tol && mu <= MU && c.cost > flat * last) break;
    last = mu <= MU ? c.cost : Infinity;
    const A = Array.from({ length: nq }, () => new Float64Array(nq)), b = new Float64Array(nq);
    c.rows.forEach((row, m) => { for (let i = 0; i < nq; i++) { const v = row[i]; if (!v) continue; b[i] -= v * c.r[m]; for (let j = 0; j <= i; j++) A[i][j] += v * row[j]; } });
    let ok = false;
    for (let t = 0; t < 7 && !ok; t++) {
      const d = solveLinear(A.map((r, i) => { const o = r.slice(); o[i] += lm; return o; }), b), big = Math.max(...d.map(Math.abs)), s = Math.min(1, 1.2 / big), q2 = q.map((x, i) => x + s * d[i]);
      if (t) yield; const c2 = evaluate(q2, target, mu, base, mat, false, W, near);
      if (c2 && c2.cost < c.cost) { q = q2; lm = Math.max(lm / 5, 1e-3); ok = true; } else lm *= 6;
    }
    if (!ok) { if (mu < .5 || (w <= tol && mu <= MU)) break; lm = 1; }
    mu = it < 25 || w <= tol ? Math.max(Math.min(mu, MU), mu * .7) : mu * .7; c = evaluate(q, target, mu, base, mat, true, W, near);
  }
  return { q, pts: c.pts, cents: c.cents, f: c.f, worst: worstOf(c.cents, W), move: Math.sqrt(q.reduce((s, x) => s + x * x, 0) / nq), iterations: it };
}
/** The long searches are written as generators that pause every few milliseconds, so that a page without workers can keep the sound going. `drain` runs one straight through. */
export const drain = g => { let s; do s = g.next(); while (!s.done); return s.value; };
export const descend = (...a) => drain(descending(...a)), descendFine = (...a) => drain(descendingFine(...a)), designNotes = (...a) => drain(designingNotes(...a));
/** Descend on the live mesh, then correct: aim off by (coarse - fine) until the fine mesh hits the target. */
export function* descendingFine(target, opt = {}) {
  const W = opt.weights ?? WEIGHTS, tol = opt.tol ?? .5, mat = opt.mat ?? BRONZE; let aim = opt.offset ? target.map((t, i) => t === null ? null : t + opt.offset[i]) : target, r = null, best = null, q0 = opt.q0 ?? null, mu0 = opt.mu0 ?? 25;
  for (let round = 0; round < 5; round++) {
    r = yield* descending(aim, { ...opt, q0, mu0 }); if (!r) break; yield;
    const f = partialsFine(r.pts, 1, mat, target.length), cents = centsOff(f, target), worst = worstOf(cents, W);
    if (!best || worst < best.worst) best = { ...r, f, cents, worst, rounds: round + 1, offset: aim.map((a, i) => a === null ? 0 : a - target[i]) };
    if (worst <= 2 * tol) break;
    aim = target.map((t, i) => t === null ? null : t + (r.cents[i] + 100 * (aim[i] - t) - cents[i]) / 100); q0 = r.q; mu0 = 3;
  }
  return best;
}
/** Several starts; keeps the first that converges, else the closest. Errors are from the fine mesh. */
export function design(target, { starts = 6, seed = 1, seeds = [], ...opt } = {}) {
  let s = seed * 7919 + 13, best = null; const good = 2 * (opt.tol ?? .5), rnd = () => (s = s * 16807 % 2147483647) / 2147483647 * 2 - 1;
  const list = [null, ...seeds]; while (list.length < starts) list.push(Array.from({ length: 33 }, () => rnd()));
  for (const [i, q0] of list.entries()) { const r = descendFine(target, { ...opt, q0 }); if (r && (!best || r.worst < best.worst)) best = { ...r, start: i }; if (best && best.worst <= good) break; }
  return best;
}
/** Find a bell for notes given as MIDI numbers. Tries the most bell-like placements first, then others, then random starts.
 *  Returns the design plus { asked, tries, off }: `off` is the worst error among the notes asked for, in cents. */
export function* designingNotes(places, { ok = 2, wide = 10, retry = 5, extra = 3, upper = true, onTry = null, ...opt } = {}) {
  let best = null, tries = 0;
  const attempt = function* (pl, target, q0) {
    tries++; const r = yield* descendingFine(target, { ...opt, q0 }); if (!r) return false;
    const cents = centsOff(r.f.slice(0, 5), pl.asked, refOf(pl.asked)), off = Math.max(...cents.map(Math.abs)); onTry?.(tries, pl, off);
    if (!best || off < best.off) best = { ...r, cents, off, asked: pl.asked, aimed: target }; return best.off <= ok;
  };
  const both = function* (pl, q0) { const same = pl.fill.every((x, i) => x === pl.asked[i]); return (yield* attempt(pl, upper ? withUpper(pl.fill) : pl.fill, q0)) || (!same && (yield* attempt(pl, pl.asked, q0))) || (upper && (yield* attempt(pl, pl.fill, q0))); };
  for (const pl of places.slice(0, wide)) if (yield* both(pl, null)) return { ...best, tries };
  let s = 104729; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647 * 2 - 1;
  for (let e = 0; e < extra; e++) for (const pl of places.slice(0, retry)) if (yield* attempt(pl, pl.asked, Array.from({ length: 33 }, rnd))) return { ...best, tries };
  return best && { ...best, tries };
}

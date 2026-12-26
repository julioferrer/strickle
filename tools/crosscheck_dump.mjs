// For tools/crosscheck3d.py. Writes our reported frequencies for a bell and a DIFFERENT cross-section grid of the same spline:
// finer, unevenly spaced, crown included. usage: crosscheck_dump.mjs out.json "chord or 5 semitones" [ns3 nt3]
import { writeFileSync } from 'node:fs'; import { BellSolver, BRONZE } from '../src/core/fem.js'; import { mesh } from '../src/core/profile.js'; import { design } from '../src/core/design.js'; import { parseChord, placements } from '../src/core/chord.js';
const [, , out, spec, ns3 = 56, nt3 = 2] = process.argv, nums = spec.trim().split(/\s+/).map(Number), target = nums.length === 5 && nums.every(Number.isFinite) ? nums : placements(parseChord(spec))[0].fill;
const r = design(target, { starts: 8 }), g = mesh(r.pts, 1, 40, 2), s = new BellSolver(40, 2); s.assemble(g.R, g.Z, BRONZE);
const f = {}; for (const n of [0, 1, 2, 3, 4, 5, 6, 8]) f[n] = s.modes(n, 4, { steps: 50 }).map(m => { let v = 0, a = 0; for (let i = 0; i < m.x.length; i += 3) { v += m.x[i + 1] ** 2; a += m.x[i] ** 2 + m.x[i + 1] ** 2 + m.x[i + 2] ** 2; } return { f: m.f, twist: n === 0 && v / a > .5 }; });
const warp = t => t + .055 * Math.sin(2 * Math.PI * t), h = mesh(r.pts, 1, +ns3, +nt3, warp);
writeFileSync(out, JSON.stringify({ spec, mat: BRONZE, ns: h.ns, nt: h.nt, R: [...h.R], Z: [...h.Z], f }));

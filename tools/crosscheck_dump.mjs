// Writes the traced Taylor bell's grid and our frequencies for tools/crosscheck3d.py
import { readFileSync, writeFileSync } from 'node:fs';
import { BellSolver, gridFromSurfaces } from '../src/core/fem.js';
const T = JSON.parse(readFileSync(new URL('../data/validation/perrin-profile.json', import.meta.url))), mat = { E: 103e9, nu: .38, rho: 8850 };
// stop 4 stations short of the axis: a small central hole avoids degenerate wedge elements in 3D. Same shape in both solvers.
const cut = a => a.slice(0, -4).map(p => [p[0] / 100, p[1] / 100]), g = gridFromSurfaces(cut(T.inner), cut(T.outer), 1), s = new BellSolver(g.ns, 1); s.assemble(g.R, g.Z, mat);
const f = {}; for (const n of [2, 3, 4, 6]) f[n] = s.modes(n, 4, { shiftHz: 300, steps: 40, vectors: false }).map(m => m.f);
writeFileSync(process.argv[2], JSON.stringify({ mat, ns: g.ns, nt: 1, R: [...g.R], Z: [...g.Z], f }));

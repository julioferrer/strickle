// EXPLORATORY, written after item 4 failed. Does a tuned shape, or the heavier wall real treble bells have, explain the misses?
// Mass over mouth diameter cubed in Fletcher's table: 550 (1.2 m), 742 (0.43 m), 962 kg/m3 (0.20 m). Base profile: 535.
import { readFileSync } from 'node:fs'; import { BASE, descendFine, partialsFine } from '../src/core/design.js'; import { BRONZE } from '../src/core/fem.js'; import { mesh, massOf } from '../src/core/profile.js'; import { bellModes, skinSurface, radiateMode, DB } from '../src/core/voice.js';
const d = JSON.parse(readFileSync(new URL('../data/validation/sound.json', import.meta.url))).decay, eta = 4e-5;
for (const thick of [1, 1.2, 1.4]) for (const tuned of [0, 1]) {
  let pts = BASE.map(p => [p[0], p[1], p[2] * thick]); if (tuned) pts = descendFine([-12, 0, 3, 7, 12], { base: pts }).pts; const f1 = partialsFine(pts)[1];
  const row = d.bells.map(b => { const D = f1 / b.primeHz, { grid, modes } = bellModes(pts, D, BRONZE, { ns: 20, nMax: 6, fMax: 10 * b.primeHz }), s = skinSurface(grid); return b.name + ' ' + d.partials.map(([n, k], i) => { const m = modes.find(o => o.n === n && o.k === k); return ((DB * radiateMode(s, m).rate + 27.2875 * eta * m.f) / b.dBps[i]).toFixed(2); }).join(' '); });
  console.log(`thickness x${thick} ${tuned ? 'tuned  ' : 'untuned'} mass/D^3 ${massOf(mesh(pts), 8700).toFixed(0)}  predicted/measured: ${row.join('   ')}`);
}

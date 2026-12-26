// PROTOCOL item 5: contact time against Fletcher, McGee & Tarnopolsky (2002). No fitted parameter.
import { readFileSync } from 'node:fs'; import { BASE } from '../src/core/design.js'; import { BRONZE } from '../src/core/fem.js'; import { sizeOf, mesh, massOf } from '../src/core/profile.js'; import { bellModes } from '../src/core/voice.js'; import { soundBow, strikeShape, rigidCompliance, strike, IRON } from '../src/core/strike.js';
const { bells } = JSON.parse(readFileSync(new URL('../data/validation/sound.json', import.meta.url))).contact, thick = +(process.argv[2] ?? 1); let pass = 0;
const pts = BASE.map(p => [p[0], p[1], p[2] * thick]); if (thick !== 1) console.log(`EXPLORATORY: wall x${thick}`);
for (const b of bells) for (const cut of [12, 24]) {
  const D = b.D / sizeOf(pts).mouth, want = [b.ms].flat(), { grid, modes } = bellModes(pts, D, BRONZE, { ns: 40, nMin: 0, nMax: 60, fMax: cut * 1000 / want[0] }), p = strikeShape(grid, modes, soundBow(pts)), a = b.clapperDiam / 2, mass = 1.55 * IRON.rho * 4 / 3 * Math.PI * a ** 3;
  const r = strike(modes, p.phi, { mass, radius: a, bellRadius: p.r, mat: BRONZE, rigid: rigidCompliance(grid, BRONZE.rho, p) }), e = r.ms < want[0] ? r.ms / want[0] : r.ms > want.at(-1) ? r.ms / want.at(-1) : 1, ok = Math.abs(e - 1) <= .3; if (cut === 24 && ok) pass++;
  console.log(`${b.name.padEnd(12)} ${modes.length} modes to ${(cut / want[0]).toFixed(0)} kHz  bell ${massOf(mesh(pts, D), 8700).toFixed(0)} kg (real ${b.kg})  clapper ${mass.toFixed(1)} kg  contact ${r.ms.toFixed(2)} ms, touching ${r.touching.toFixed(2)} in ${r.bounces}  measured ${want.join('-')}  ${ok ? 'pass' : 'MISS'}  peak ${(r.peak / 1000).toFixed(0)} kN  rebound ${r.rebound.toFixed(2)} m/s`);
}
console.log(`${pass} of ${bells.length} within 30%`);

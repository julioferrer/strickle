// npm run design -- "C4 E G"        (root first)     or     npm run design -- "-12 0 4 7 12"
import { mkdirSync, writeFileSync } from 'node:fs';
import { design, partialsFine, PARTIALS } from '../src/core/design.js'; import { chordTarget, midiToHz, hzToMidi, noteName } from '../src/core/chord.js'; import { mesh, massOf } from '../src/core/profile.js';
const arg = process.argv.slice(2).join(' '); if (!arg) { console.log('usage: npm run design -- "C4 E G"'); process.exit(1); }
const nums = arg.trim().split(/\s+/).map(Number), raw = nums.length === 5 && nums.every(Number.isFinite);
const { target, rootMidi } = raw ? { target: nums, rootMidi: 60 } : chordTarget(arg), t0 = performance.now(), r = design(target, { starts: 8 }), D = r.f[1] / midiToHz(rootMidi), f = partialsFine(r.pts, D);
console.log(`target (semitones from prime): ${target.join('  ')}`);
f.forEach((x, i) => console.log(`  ${PARTIALS[i].name.padEnd(8)} ${x.toFixed(2).padStart(8)} Hz  ${noteName(hzToMidi(x)).padEnd(4)} off by ${r.cents[i].toFixed(1).padStart(5)} cents`));
console.log(`mouth ${(100 * D).toFixed(1)} cm, height ${(100 * D * Math.max(...r.pts.map(p => p[1] + p[2] / 2))).toFixed(1)} cm, ${massOf(mesh(r.pts, D), 8700).toFixed(1)} kg of bronze (predicted; casting will shift it)   ${(performance.now() - t0).toFixed(0)} ms`);
if (r.worst > 5) console.log('No castable bell found that rings this. This is the closest; the partials with large errors are the ones in conflict.');
mkdirSync('out', { recursive: true }); const file = `out/bell-${arg.trim().replace(/[^\w#-]+/g, '_')}.json`; writeFileSync(file, JSON.stringify({ target, D, hz: f, points: r.pts })); console.log('wrote ' + file);

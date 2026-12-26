// npm run design -- "C4 E G"     or five numbers in semitones (hum prime tierce quint nominal):     npm run design -- "-12 0 4 7 12"
import { mkdirSync, writeFileSync } from 'node:fs';
import { design, designNotes, partialsFine, refOf, PARTIALS } from '../src/core/design.js'; import { parseChord, placements, midiToHz, hzToMidi, noteName } from '../src/core/chord.js'; import { mesh, massOf, sizeOf } from '../src/core/profile.js';
const arg = process.argv.slice(2).join(' ').trim(), usage = 'usage: npm run design -- "C4 E G"     (one to five notes)\n   or: npm run design -- "-12 0 4 7 12"     (five numbers: semitones for hum, prime, tierce, quint, nominal)';
const fail = m => { console.log(m + '\n' + usage); process.exit(1); };
if (!arg) fail('Which notes should the bell ring?');
const nums = arg.split(/[\s,]+/).map(Number), raw = nums.every(Number.isFinite), t0 = performance.now(); let r;
if (raw) { if (nums.length !== 5) fail(`That is ${nums.length} number${nums.length > 1 ? 's' : ''}; five are needed.`); const t = nums.map(x => x - nums[1] + 60); r = design(t, { starts: 8 }); r = { ...r, asked: t, off: r.worst, tries: r.start + 1 }; }
else { let notes; try { notes = parseChord(arg); } catch (e) { fail(e.message + '.'); } r = designNotes(placements(notes)); }
const k = refOf(r.asked), D = r.f[k] / midiToHz(r.asked[k]), f = partialsFine(r.pts, D), s = sizeOf(r.pts, D), kg = massOf(mesh(r.pts, D), 8700), n = x => x >= 100 ? x.toFixed(0) : x.toFixed(1);
f.forEach((x, i) => { const m = hzToMidi(x), c = 100 * (m - Math.round(m)); console.log(`  ${PARTIALS[i].name.padEnd(8)} ${x.toFixed(1).padStart(8)} Hz  ` + (r.asked[i] === null ? `${noteName(m).padEnd(4)} ${(c < 0 ? '' : '+') + c.toFixed(0)} cents   not asked for, but the bell rings it too` : `${noteName(r.asked[i]).padEnd(4)} asked for, off by ${Math.abs(r.cents[i]).toFixed(1)} cents`)); });
const u = partialsFine(r.pts, D, undefined, 7).slice(5); console.log(`  above those: ${u.map((x, i) => `${['twelfth', 'upper octave'][i]} ${x.toFixed(1)} Hz`).join(', ')}`);
console.log(`mouth ${n(100 * s.mouth)} cm, height ${n(100 * s.height)} cm, wall ${n(1000 * s.thin)} to ${n(1000 * s.thick)} mm, ${n(kg)} kg of bronze (predicted; casting will shift it)   ${((performance.now() - t0) / 1000).toFixed(1)} s, ${r.tries} tries`);
if (kg > 90e3) console.log('That is heavier than any bell people ring today. Ask for higher notes.'); else if (s.thin < .002) console.log('Walls this thin are hard to cast. Ask for lower notes.');
if (r.off > 5) console.log(`Not found in ${r.tries} tries. This is the closest; it may not be possible. The notes with large errors are the ones in conflict.`);
mkdirSync('out', { recursive: true }); const file = `out/bell-${arg.replace(/[^\w#-]+/g, '_')}.json`; writeFileSync(file, JSON.stringify({ asked: r.asked, D, hz: f, points: r.pts })); console.log('wrote ' + file);

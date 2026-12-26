import test from 'node:test'; import assert from 'node:assert/strict'; import { parseChord, placements } from '../src/core/chord.js'; import { designNotes, partialsFine } from '../src/core/design.js'; import { sample } from '../src/core/profile.js';
test('notes are kept exactly as typed', () => {
  assert.deepEqual(parseChord('C4 E G'), [60, 64, 67]); assert.deepEqual(parseChord('G E C'), [67, 76, 84]); assert.deepEqual(parseChord('C3 E3 G3 B3 D4'), [48, 52, 55, 59, 62]); assert.deepEqual(parseChord('E4 C4 Bb3'), [64, 60, 58]);
  assert.deepEqual(parseChord('Am'), [69, 72, 76]); assert.deepEqual(parseChord('F#3maj7'), [54, 58, 61, 65]); assert.deepEqual(parseChord('C7'), [96]);
  for (const bad of ['C4 E H', 'Cfoo', '', 'C4 C4', 'C D E F G A']) assert.throws(() => parseChord(bad));
});
test('placements use every note once and never reorder a harmonic', () => {
  for (const c of ['A4', 'C4 G4', 'C4 E G', 'C3 E3 G3 B3 D4']) { const n = parseChord(c), P = placements(n); assert.ok(P.length); for (const { asked, fill } of P) { assert.deepEqual(asked.filter(x => x !== null).sort((a, b) => a - b), [...n].sort((a, b) => a - b)); assert.ok(!(asked[0] !== null && asked[1] !== null && asked[0] >= asked[1])); asked.forEach((x, i) => { if (x !== null) assert.equal(fill[i], x); else if (fill[i] !== null) assert.ok(n.some(m => (m - fill[i]) % 12 === 0)); }); } }
  assert.deepEqual(placements([60, 64, 67])[0].fill, [48, 60, 64, 67, 72]);
});
for (const c of ['C4 G4 E5', 'E4 C4 G4', 'C3 E3 G3 B3 D4', 'C4 G3 E4', 'C4 C5', 'A4']) test(`designs ${c} (cases the first version got wrong)`, () => {
  const n = parseChord(c), r = designNotes(placements(n)), f = partialsFine(r.pts, 1), k = r.asked.findIndex(x => x !== null); assert.ok(r.off < 2);
  r.asked.forEach((m, i) => { if (m !== null) assert.ok(Math.abs(1200 * Math.log2(f[i] / f[k]) - 100 * (m - r.asked[k])) < 4); });
  for (let i = 0; i <= 500; i++) assert.ok(sample(r.pts, i / 500)[2] > .014);
});
test('a major chord bell keeps its strike note in tune (was more than a semitone flat)', () => {
  const r = designNotes(placements(parseChord('C4 E G'))), f = partialsFine(r.pts, 1, undefined, 7), n = f[4] / 2, off = (x, h) => Math.abs(1200 * Math.log2(x / h / n)); assert.ok(r.off < 2); assert.ok(off(f[5], 3) < 60 && off(f[6], 4) < 40, `${off(f[5], 3)} ${off(f[6], 4)}`);
});

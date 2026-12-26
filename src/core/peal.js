// Many bells. A peal is a set of bell shapes, each cast at any size, so that its prime rings any note. A chord can be rung by three bells, or by one bell that has the chord inside it.
import { BRONZE } from './fem.js';
import { mesh } from './profile.js';
import { PARTIALS, UPPER, castable, partialsFine, descendingFine, withUpper } from './design.js';
import { findingModes, skinSurface, radiateMode } from './voice.js';
import { strike, strikeShape, rigidCompliance, soundBow, IRON } from './strike.js';
import { METAL_LOSS, CONTACT_SOFTNESS, clapperFor, aWeight } from './ring.js';
import { midiToHz, parseNote, chordName, spellChord, noteName } from './chord.js';
const MAIN = [...PARTIALS, ...UPPER], HEIGHTS = [.14, .17, .2, .23, .26];
/** How loud a fading tone counts over the first .4 s. */
export const loudFor = rate => Math.sqrt((1 - Math.exp(-.8 * rate)) / (.8 * rate));
/** Everything needed to ring a shape at any size, solved once for a mouth of 1 m. `at`: places to strike, one at the lip or, for a chord bell, five up the wall (r, rigid, phi for each). all modes take part in the blow (f, phi), the `most` loudest are heard (sing: [mode, radiation rate, gain re, gain im]). Pauses often, so it can run inside the page. */
export function* voicing(pts, { most = 18, fMax = 7000, chord = false } = {}) {
  const { grid, modes } = yield* findingModes(mesh(pts, 1, 20, 1), BRONZE, { ns: 20, nt: 1, nMin: 0, nMax: 30, fMax }), right = partialsFine(pts, 1, BRONZE, 7); yield;
  const f = modes.map(m => { const i = MAIN.findIndex(p => p.n === m.n && p.k === m.k); return i < 0 ? m.f * .996 : right[i]; }), surf = skinSurface(grid, 2), hit = spot => strike(f.map(v => ({ f: v })), spot.phi, { ...clapperFor(1), clapper: { ...IRON, E: IRON.E * CONTACT_SOFTNESS }, bellRadius: Math.max(spot.r, .3), mat: BRONZE, rigid: rigidCompliance(grid, BRONZE.rho, spot), dt: 5e-6 }), at = (chord ? HEIGHTS : [soundBow(pts)]).map(t => { const s = strikeShape(grid, modes, t); return { t, r: s.r, rigid: rigidCompliance(grid, BRONZE.rho, s), phi: Array.from(s.phi), blow: s }; }), must = chord ? [1, 2, 3].map(k => modes.findIndex(m => m.n === MAIN[k].n && m.k === MAIN[k].k)) : [];
  const big = modes.map(m => { let b = 0; for (let i = 0; i < m.x.length; i += 3) b = Math.max(b, Math.abs(m.x[i])); return b; }), bound = f.map(() => 0); for (const p of at) { const h = hit(p.blow); delete p.blow; f.forEach((v, i) => { bound[i] = Math.max(bound[i], Math.hypot(h.a[i], h.b[i]) * v * big[i] * aWeight(v)); }); yield; }
  const pick = [...new Set([...must, ...[...f.keys()].sort((a, b) => bound[b] - bound[a])])].slice(0, most), sing = []; yield;
  for (const i of pick) { const r = radiateMode(surf, modes[i]), g = r.at(5, 0); sing.push([i, r.rate, g[0], g[1]]); yield; }
  return { pts, five: right.slice(0, 5), at, must, f, sing };
}
/** One blow on the bell of this shape whose prime is `midi`: { D, t (height struck), force (per sample), tones: [mode, Hz, rate, gain re, gain im, phi], amps (Pa, of each tone), loud (their root sum of squares) }.
 *  A chord bell is struck at whichever of its heights brings out the faintest of its three notes best: mostly lower on big bells, higher on small ones, and with a harder clapper if that helps. */
export function toll(v, midi, { rate = 48000, speed = 1 } = {}) {
  if (v.at.length === 1) return blow(v, v.at[0], midi, rate, speed, CONTACT_SOFTNESS); let best = null; for (const p of v.at) for (const soft of [CONTACT_SOFTNESS, .1]) { const b = blow(v, p, midi, rate, speed, soft); let all = 0, least = Infinity; b.tones.forEach(([i, f, r], k) => { const l = (b.amps[k] * aWeight(f) * loudFor(r)) ** 2; all += l; if (v.must.includes(i)) least = Math.min(least, l); }); b.worst = 10 * Math.log10(least / all); if (!best || b.worst > best.worst) best = b; } return best;
}
function blow(v, p, midi, rate, speed, soft) {
  const D = v.five[1] / midiToHz(midi), c = D ** -1.5, cl = clapperFor(D), phi = p.phi.map(u => u * c), h = strike(v.f.map(f => ({ f: f / D })), phi, { ...cl, clapper: { ...IRON, E: IRON.E * soft }, speed, bellRadius: Math.max(p.r * D, cl.radius * 1.5), mat: BRONZE, rigid: p.rigid / D ** 3, dt: 1 / rate / 8, tMax: .04 });
  const force = new Float32Array(Math.ceil(h.force.length / 8)); h.force.forEach((x, i) => { force[i >> 3] += x / 8; }); let sum = 0; const tones = [], amps = [];
  for (const [i, rad, gr, gi] of v.sing) { const f = v.f[i] / D; if (f > rate * .45) continue; tones.push([i, f, rad / D + Math.PI * METAL_LOSS * f, gr * c, gi * c, phi[i]]); const a = Math.hypot(h.a[i], h.b[i]) * Math.hypot(gr, gi) * c; amps.push(a); sum += a * a; } return { D, t: p.t, soft, force, tones, amps, loud: Math.sqrt(sum) };
}
/** A shape whose hum, prime and nominal are octaves and whose tierce and quint stand x and y semitones above the prime. `q0`: where to start, best the Atlas's bell for (x, y). Returns { pts, worst (cents) }, always castable, or null. */
export function* fitting(x, y, q0) {
  const t = [48, 60, 60 + x, 60 + y, 72]; let best = null, s = 104729; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647 * 2 - 1;
  for (const start of [q0, null, Array.from({ length: 33 }, rnd), Array.from({ length: 33 }, rnd)]) { for (const T of [withUpper(t), t]) { const r = yield* descendingFine(T, { q0: start }); if (!r || castable(r.pts)) continue; const worst = Math.max(...r.cents.slice(0, 5).map(Math.abs)); if (!best || worst < best.worst) best = { pts: r.pts, worst }; if (best.worst < 3) return best; } } return best;
}
/** "Am F C/E Gsus4" -> strokes [{ name, midi, x, y }]. The prime is the root, or the note after the slash, in the octave from G3 to F♯4. A bell has room for three notes, so sevenths and ninths keep the notes that tell them apart. */
export function progression(text) {
  const words = text.trim().split(/[\s,|]+/).filter(Boolean); if (!words.length) throw new Error('Name some chords, such as Am F C G'); if (words.length > 16) throw new Error('Sixteen chords at most');
  return words.filter(w => !/^[-\u2013\u2014]$/.test(w)).map(w => { const [head, foot] = w.split('/'); let n = chordName(head) ?? (/^[A-Ga-g][#b♯♭]?$/.test(head) ? [0, 4, 7].map(i => 60 + parseNote(head).pc + i) : null); if (!n && /^[A-Ga-g][#b♯♭]?7$/.test(head)) n = [0, 4, 10].map(i => 60 + parseNote(head.slice(0, -1)).pc + i); const more = /^([A-Ga-g][#b♯♭]?)(m7b5|ø|maj9|m9|9|6)$/.exec(head); if (!n && more) n = { m7b5: [0, 3, 6], ø: [0, 3, 6], maj9: [0, 4, 14], m9: [0, 3, 14], 9: [0, 4, 14], 6: [0, 4, 9] }[more[2]].map(i => 60 + parseNote(more[1]).pc + i); if (!n) throw new Error(`"${w}" is not a chord we know`);
    if (n.length > 3) n = [n[0], n[1], n[3]]; const pcs = n.map(v => ((v % 12) + 12) % 12), low = foot === undefined ? pcs[0] : parseNote(foot).pc; if (!pcs.includes(low)) throw new Error(`"${w}": the note after the slash must belong to the chord`); return stroke(low, pcs, w, 55, head[0].toUpperCase() + (/^.[#♯]/.test(head) ? '♯' : /^.[b♭]/.test(head) ? '♭' : ''), foot !== undefined); });
}
/** A chord as one bell: `low` is the prime, the other two are the tierce and quint above it. No castable bell has its tierce closer than a minor third, so such a chord is turned over, or if its low note is `fixed` or that doesn't help, the close note goes up an octave. pcs[0] is the root; `names` spells the notes (midi -> name). */
export function stroke(low, pcs, name, from = 55, home = noteName(60 + pcs[0]), fixed = false) {
  const above = p => pcs.filter(q => q !== p).map(q => ((q - p) % 12 + 12) % 12).sort((a, b) => a - b); if (!fixed && above(low)[0] < 3) low = pcs.find(p => above(p)[0] >= 3 && above(p)[0] < 6) ?? low;
  const midi = from + ((low - from) % 12 + 12) % 12, up = above(low).map(d => d < 3 ? d + 12 : d).sort((a, b) => a - b); return { name, midi, x: up[0], y: up[1], names: spellChord(48 + pcs[0], [midi, midi + up[0], midi + up[1]], home) };
}
/** Pieces: [chord, note in the tune (or null for the chord's own root), length in beats]. */
const E = 'E', B = 'B', Gs = 'G#', Fs = 'F#', chimes = [[Gs, Fs, E, 'B3'], [E, Gs, Fs, 'B3'], [E, Fs, Gs, E], [Gs, E, Fs, 'B3'], ['B3', Fs, Gs, E]], harmony = { [Gs]: 'E', [Fs]: 'B', [E]: 'E', B3: 'E' };
export const PIECES = {
  chimes: { name: 'Westminster chimes', bpm: 76, from: 59, strokes: [1, 2, 3, 4].flatMap(i => chimes[i].map((n, k) => { const last = k === 3, pc = parseNote(n.replace(/\d/, '')).pc, chord = harmony[n]; const root = parseNote(chord).pc; return { ...stroke(pc, [root, (root + 4) % 12, (root + 7) % 12], chord, 59), beats: last ? 3 : 1 }; })) },
  /** One main tone throughout. Only a bell with a chord inside it can change under the same note. */
  note: { name: 'One note, eight bells', bpm: 66, strokes: [['G', 7, [4, 7], 2], ['Em/G', 4, [4, 9], 2], ['C/G', 0, [5, 9], 2], ['Edim/G', 4, [3, 9], 2], ['E♭/G', 3, [3, 8], 2], ['Cm/G', 0, [5, 8], 2], ['Gm', 7, [3, 7], 2], ['Gsus4', 7, [5, 7], 2], ['G', 7, [4, 7], 1], ['Gm', 7, [3, 7], 1], ['G', 7, [4, 7], 1], ['Gsus4', 7, [5, 7], 1], ['C/G', 0, [5, 9], 2], ['Cm/G', 0, [5, 8], 2], ['G', 7, [4, 7], 4]].map(([name, root, [x, y], beats]) => ({ ...stroke(7, [root, ...[0, x, y].map(d => (7 + d) % 12).filter(p => p !== root)], name, 67, name.startsWith('E♭') ? 'E♭' : noteName(60 + root)), beats })) },
  circle: { name: 'Eleven strokes', bpm: 60, strokes: progression('C Ab Fm Db A F#m D Bm Gsus4 G C').map((s, i) => ({ ...s, beats: i > 7 ? 3 : 2.5 })) },
};

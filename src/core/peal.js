// Many bells. A peal is a set of bell shapes, each cast at any size, so that its prime rings any note. A chord can be rung by three bells, or by one bell that has the chord inside it.
import { BRONZE } from './fem.js';
import { mesh } from './profile.js';
import { PARTIALS, UPPER, partialsFine, descendingFine, withUpper } from './design.js';
import { findingModes, skinSurface, radiateMode } from './voice.js';
import { strike, strikeShape, rigidCompliance, soundBow, IRON } from './strike.js';
import { METAL_LOSS, CONTACT_SOFTNESS, clapperFor, aWeight } from './ring.js';
import { midiToHz, parseNote, chordName, spellChord, noteName } from './chord.js';
const MAIN = [...PARTIALS, ...UPPER];
/** Everything needed to ring a shape at any size, solved once for a mouth of 1 m: all modes take part in the blow (f, phi), the `most` loudest are heard (sing: [mode, radiation rate, gain re, gain im]). Pauses often, so it can run inside the page. */
export function* voicing(pts, { most = 18, fMax = 7000 } = {}) {
  const { grid, modes } = yield* findingModes(mesh(pts, 1, 20, 1), BRONZE, { ns: 20, nt: 1, nMin: 0, nMax: 30, fMax }), right = partialsFine(pts, 1, BRONZE, 7); yield;
  const f = modes.map(m => { const i = MAIN.findIndex(p => p.n === m.n && p.k === m.k); return i < 0 ? m.f * .996 : right[i]; }), spot = strikeShape(grid, modes, soundBow(pts)), rigid = rigidCompliance(grid, BRONZE.rho, spot);
  const h = strike(f.map(v => ({ f: v })), spot.phi, { ...clapperFor(1), clapper: { ...IRON, E: IRON.E * CONTACT_SOFTNESS }, bellRadius: Math.max(spot.r, .3), mat: BRONZE, rigid, dt: 5e-6 });
  const big = modes.map(m => { let b = 0; for (let i = 0; i < m.x.length; i += 3) b = Math.max(b, Math.abs(m.x[i])); return b; }), bound = modes.map((m, i) => Math.hypot(h.a[i], h.b[i]) * f[i] * big[i] * aWeight(f[i])), pick = [...f.keys()].sort((a, b) => bound[b] - bound[a]).slice(0, most), surf = skinSurface(grid, 2), sing = []; yield;
  for (const i of pick) { const r = radiateMode(surf, modes[i]), g = r.at(5, 0); sing.push([i, r.rate, g[0], g[1]]); yield; }
  return { pts, five: right.slice(0, 5), r: spot.r, rigid, f, phi: Array.from(spot.phi), sing };
}
/** One blow on the bell of this shape whose prime is `midi`: { D, force (per sample), tones: [mode, Hz, rate, gain re, gain im, phi], amps (Pa, of each tone), loud (their root sum of squares) }. */
export function toll(v, midi, { rate = 48000, speed = 1 } = {}) {
  const D = v.five[1] / midiToHz(midi), c = D ** -1.5, cl = clapperFor(D), phi = v.phi.map(p => p * c), h = strike(v.f.map(f => ({ f: f / D })), phi, { ...cl, clapper: { ...IRON, E: IRON.E * CONTACT_SOFTNESS }, speed, bellRadius: Math.max(v.r * D, cl.radius * 1.5), mat: BRONZE, rigid: v.rigid / D ** 3, dt: 1 / rate / 8, tMax: .04 });
  const force = new Float32Array(Math.ceil(h.force.length / 8)); h.force.forEach((x, i) => { force[i >> 3] += x / 8; }); let sum = 0; const tones = [], amps = [];
  for (const [i, rad, gr, gi] of v.sing) { const f = v.f[i] / D; if (f > rate * .45) continue; tones.push([i, f, rad / D + Math.PI * METAL_LOSS * f, gr * c, gi * c, phi[i]]); const a = Math.hypot(h.a[i], h.b[i]) * Math.hypot(gr, gi) * c; amps.push(a); sum += a * a; } return { D, force, tones, amps, loud: Math.sqrt(sum) };
}
/** A shape whose hum, prime and nominal are octaves and whose tierce and quint stand x and y semitones above the prime. `q0`: where to start, best the Atlas's bell for (x, y). Returns { pts, worst (cents) }. */
export function* fitting(x, y, q0) { const t = [48, 60, 60 + x, 60 + y, 72]; let best = null; for (const T of [withUpper(t), t]) { const r = yield* descendingFine(T, { q0 }); if (!r) continue; const worst = Math.max(...r.cents.slice(0, 5).map(Math.abs)); if (!best || worst < best.worst) best = { pts: r.pts, worst }; if (best.worst < 3) break; } return best; }
/** "Am F C/E Gsus4" -> strokes [{ name, midi, x, y }]. The prime is the root, or the note after the slash, in the octave from G3 to F♯4. Chords of four notes lose their fifth: a bell has room for three. */
export function progression(text) {
  const words = text.trim().split(/[\s,|]+/).filter(Boolean); if (!words.length) throw new Error('Name some chords, such as Am F C G'); if (words.length > 16) throw new Error('Sixteen chords at most');
  return words.map(w => { const [head, foot] = w.split('/'); let n = chordName(head) ?? (/^[A-Ga-g][#b♯♭]?$/.test(head) ? [0, 4, 7].map(i => 60 + parseNote(head).pc + i) : null); if (!n && /^[A-Ga-g][#b♯♭]?7$/.test(head)) n = [0, 4, 10].map(i => 60 + parseNote(head.slice(0, -1)).pc + i); if (!n) throw new Error(`"${w}" is not a chord we know`);
    if (n.length > 3) n = [n[0], n[1], n[3]]; const pcs = n.map(v => ((v % 12) + 12) % 12), low = foot === undefined ? pcs[0] : parseNote(foot).pc; if (!pcs.includes(low)) throw new Error(`"${w}": the note after the slash must belong to the chord`); return stroke(low, pcs, w, 55, head[0].toUpperCase() + (/^.[#♯]/.test(head) ? '♯' : /^.[b♭]/.test(head) ? '♭' : '')); });
}
/** A chord as one bell: `low` is the prime, the other two are the tierce and quint above it. pcs[0] is the root; `names` spells the notes (midi -> name). */
export function stroke(low, pcs, name, from = 55, home = noteName(60 + pcs[0])) { const midi = from + ((low - from) % 12 + 12) % 12, up = pcs.filter(p => p !== low).map(p => ((p - low) % 12 + 12) % 12).sort((a, b) => a - b); return { name, midi, x: up[0], y: up[1], names: spellChord(48 + pcs[0], [midi, midi + up[0], midi + up[1]], home) }; }
/** Pieces: [chord, note in the tune (or null for the chord's own root), length in beats]. */
const E = 'E', B = 'B', Gs = 'G#', Fs = 'F#', chimes = [[Gs, Fs, E, 'B3'], [E, Gs, Fs, 'B3'], [E, Fs, Gs, E], [Gs, E, Fs, 'B3'], ['B3', Fs, Gs, E]], harmony = { [Gs]: 'E', [Fs]: 'B', [E]: 'E', B3: 'E' };
export const PIECES = {
  chimes: { name: 'Westminster chimes', bpm: 76, from: 59, strokes: [1, 2, 3, 4].flatMap(i => chimes[i].map((n, k) => { const last = k === 3, pc = parseNote(n.replace(/\d/, '')).pc, chord = harmony[n]; const root = parseNote(chord).pc; return { ...stroke(pc, [root, (root + 4) % 12, (root + 7) % 12], chord, 59), beats: last ? 3 : 1 }; })) },
  circle: { name: 'Eleven strokes', bpm: 60, strokes: progression('C Ab Fm Db A F#m D Bm Gsus4 G C').map((s, i) => ({ ...s, beats: i > 7 ? 3 : 2.5 })) },
};

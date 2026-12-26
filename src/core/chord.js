// From note names to partial targets.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const A4 = 440;
export const midiToHz = m => A4 * 2 ** ((m - 69) / 12), hzToMidi = f => 69 + 12 * Math.log2(f / A4);
export function parseNote(s) {                                             // "F#4", "Bb", "C" -> { pc, midi|null }
  const m = /^([A-Ga-g])([#b♯♭]*)(-?\d)?$/.exec(s.trim()); if (!m) throw new Error(`"${s}" is not a note name`);
  let v = PC[m[1].toUpperCase()]; for (const c of m[2]) v += '#♯'.includes(c) ? 1 : -1;
  return { pc: ((v % 12) + 12) % 12, midi: m[3] === undefined ? null : v + 12 * (+m[3] + 1) };
}
export const noteName = m => { const r = Math.round(m); return ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1); };
/** 2-5 notes, root first. Root rings as the prime with the hum an octave below; the rest stack upward over tierce, quint and
 *  nominal. Missing notes are filled as a traditional bell would (fifth, octave). Returns { target, rootMidi }. */
export function chordTarget(text) {
  const notes = text.trim().split(/[\s,]+/).map(parseNote); if (notes.length < 2 || notes.length > 5) throw new Error('give two to five notes');
  const rootMidi = notes[0].midi ?? 60 + notes[0].pc, up = []; let last = 0;
  for (const n of notes.slice(1, 4)) { let d = n.midi !== null ? n.midi - rootMidi : ((n.pc - notes[0].pc) % 12 + 12) % 12; while (d <= last) d += 12; up.push(d); last = d; }
  const t = [-12, 0, up[0], up[1] ?? (up[0] < 7 ? 7 : up[0] + 3), up[2] ?? 12];
  if (notes[4]) t[0] = ((notes[4].pc - notes[0].pc) % 12 + 12) % 12 - 12;
  return { target: t, rootMidi };
}

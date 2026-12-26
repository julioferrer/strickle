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
/** "C4 E G" -> MIDI numbers exactly as typed. A note without an octave is the next one above the note before it (the first is in octave 4). */
export function parseChord(text) {
  const notes = text.trim().split(/[\s,]+/).filter(Boolean).map(parseNote), out = []; if (!notes.length || notes.length > 5) throw new Error('give one to five notes, such as "C4 E G"');
  for (const n of notes) { let m = n.midi; if (m === null) { m = 60 + n.pc; if (out.length) { const last = out.at(-1); m = last + ((n.pc - last) % 12 + 12) % 12 || last; if (m === last) m += 12; } } if (out.includes(m)) throw new Error(`${noteName(m)} is there twice`); out.push(m); }
  return out;
}
const NATURAL = [-12, 0, 3, 7, 12];                                        // hum, prime, tierce, quint, nominal of an ordinary bell
/** Every way of giving the notes to partials, most bell-like first. Partials nobody asked for are aimed at an octave of an
 *  asked note when one is close to where a bell would naturally put them (`fill`), and otherwise left free (null).
 *  Targets are MIDI numbers in the order hum, prime, tierce, quint, nominal. */
export function placements(notes) {
  const out = [], slot = Array(5).fill(null);
  const go = k => {
    if (k < notes.length) { for (let p = 0; p < 5; p++) if (slot[p] === null) { slot[p] = notes[k]; go(k + 1); slot[p] = null; } return; }
    if ((slot[0] !== null && slot[1] !== null && slot[0] >= slot[1]) || (slot[2] !== null && slot[3] !== null && slot[2] >= slot[3])) return;   // order within one harmonic is fixed
    const used = [0, 1, 2, 3, 4].filter(p => slot[p] !== null), off = used.reduce((s, p) => s + slot[p] - NATURAL[p], 0) / used.length;
    const strain = Math.sqrt(used.reduce((s, p) => s + (slot[p] - NATURAL[p] - off) ** 2, 0) / used.length) + (slot[1] === null ? .5 : 0);
    const fill = slot.map((m, p) => { if (m !== null) return m; const want = NATURAL[p] + off; let best = null; for (const n of notes) { const c = n + 12 * Math.round((want - n) / 12); if (Math.abs(c - want) <= 1.5 && (best === null || Math.abs(c - want) < Math.abs(best - want))) best = c; } return best; });
    out.push({ asked: slot.slice(), fill, strain });
  };
  go(0); return out.sort((a, b) => a.strain - b.strain);
}

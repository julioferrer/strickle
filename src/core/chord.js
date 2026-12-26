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
const KINDS = { m: [3, 7], min: [3, 7], '-': [3, 7], maj: [4, 7], M: [4, 7], dim: [3, 6], '°': [3, 6], aug: [4, 8], '+': [4, 8], sus4: [5, 7], sus2: [2, 7], maj7: [4, 7, 11], M7: [4, 7, 11], m7: [3, 7, 10], min7: [3, 7, 10], dom7: [4, 7, 10], m6: [3, 7, 9], dim7: [3, 6, 9], add9: [4, 7, 14] };
/** "Am", "F#maj7", "C3dim" -> notes from the root up, or null. Plain "C7" stays the note C in octave 7. */
export function chordName(text) { const m = /^([A-Ga-g][#b♯♭]?\d?)\s?(m|min|-|maj|M|dim|°|aug|\+|sus4|sus2|maj7|M7|m7|min7|dom7|m6|dim7|add9)$/.exec(text.trim()); if (!m) return null; const r = parseNote(m[1]), root = r.midi ?? 60 + r.pc; return [root, ...KINDS[m[2]].map(i => root + i)]; }
/** "C4 E G" -> MIDI numbers exactly as typed. A note without an octave is the next one above the note before it (the first is in octave 4). */
export function parseChord(text) {
  const named = chordName(text); if (named) return named;
  const notes = text.trim().split(/[\s,]+/).filter(Boolean).map(parseNote), out = []; if (!notes.length || notes.length > 5) throw new Error('Give one to five notes, such as C4 E G, or a chord such as Am');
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
/** Spells the notes of a chord by their distance from its root, so that A major seventh reads A C♯ E G♯ and not A♭. `home`: the root as the user wrote it, D♭ or C♯. Returns midi -> name. */
export function spellChord(root, notes, home = noteName(root)) {
  const L = 'CDEFGAB', PC = [0, 2, 4, 5, 7, 9, 11], STEP = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6], li = L.indexOf(home[0]), out = new Map();
  for (const m of notes) { const d = m - root, k = ((d % 12) + 12) % 12, i = li + STEP[k], pc = PC[i % 7], a = ((m - pc + 6) % 12 + 12) % 12 - 6; out.set(m, Math.abs(a) > 1 ? noteName(m) : L[i % 7] + (a === 1 ? '♯' : a === -1 ? '♭' : '') + ((m - a - pc) / 12 - 1)); } return out;
}

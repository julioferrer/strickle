import test from 'node:test'; import assert from 'node:assert/strict'; import { spellChord } from '../src/core/chord.js';
const say = (root, d) => [...spellChord(root, d.map(v => root + v)).values()].join(' ');
test('chords are spelled from their root', () => { assert.equal(say(69, [0, 4, 7, 11]), 'A4 C♯5 E5 G♯5'); assert.equal(say(60, [0, 3, 6]), 'C4 E♭4 G♭4'); assert.equal(say(64, [0, 4, 8]), 'E4 G♯4 C5'); assert.equal(say(65, [-8, 0, 4]), 'A3 F4 A4'); assert.equal(say(59, [0, 4, 7]), 'B3 D♯4 F♯4'); assert.equal(say(72, [-1, 0, 5]), 'B4 C5 F5'); });

import test from 'node:test'; import assert from 'node:assert/strict'; import { BASE } from '../src/core/design.js'; import { BRONZE } from '../src/core/fem.js'; import { bellModes, modesOf } from '../src/core/voice.js'; import { strike, strikeShape, soundBow, rigidCompliance } from '../src/core/strike.js'; import { voice, render, strikeNote, wav, clapperFor } from '../src/core/ring.js';
test('modal mass of a thin ring matches the exact inextensional result', () => {   // shares nothing with our normalisation: a mode with radial part cos nθ moves M/2 (1 + 1/n²)
  const a = .5, h = .01, ns = 8, nt = 1, R = [], Z = [], w = .01; for (let i = 0; i <= 2 * ns; i++) for (let j = 0; j <= 2 * nt; j++) { R.push(a + h * (.5 - j / 2 / nt)); Z.push(w * (i / 2 / ns)); }
  const grid = { R: Float64Array.from(R), Z: Float64Array.from(Z), ns, nt }, M = 8700 * 2 * Math.PI * a * h * w;
  for (const n of [2, 3, 4]) { const { modes } = modesOf(grid, BRONZE, { ns, nt, nMin: n, nMax: n, fMax: 5000 }); const best = Math.max(...modes.map(m => m.x[3 * (ns * 3 + 1)] ** 2)); assert.ok(Math.abs(best * M / 2 * (1 + 1 / n ** 2) - 1) < .01, `n=${n} ${best * M / 2 * (1 + 1 / n ** 2)}`); }
});
test('a strike conserves energy and momentum', () => {
  const D = .8, { grid, modes } = bellModes(BASE, D, BRONZE, { nMin: 0, nMax: 30, fMax: 9000, nt: 1 }), p = strikeShape(grid, modes, soundBow(BASE)), c = clapperFor(D), r = strike(modes, p.phi, { ...c, bellRadius: p.r, mat: BRONZE });
  let ring = 0; modes.forEach((m, i) => ring += .5 * (2 * Math.PI * m.f) ** 2 * (r.a[i] ** 2 + r.b[i] ** 2)); const lost = .5 * c.mass * (1 - r.rebound ** 2);
  assert.ok(Math.abs(ring / lost - 1) < .02, `bell ${ring} J, clapper gave ${lost} J`); assert.ok(Math.abs(r.impulse / (c.mass * (1 + r.rebound)) - 1) < .01);
  assert.ok(rigidCompliance(grid, 8700, p) > 0);
});
test('hard blows shorten the contact, and a bigger clapper lengthens it', () => {
  const D = .8, { grid, modes } = bellModes(BASE, D, BRONZE, { nMin: 0, nMax: 20, fMax: 6000, nt: 1 }), p = strikeShape(grid, modes, soundBow(BASE)), c = clapperFor(D), go = o => strike(modes, p.phi, { ...c, bellRadius: p.r, mat: BRONZE, ...o }).touching;
  assert.ok(go({ speed: 3 }) < go({ speed: .3 })); assert.ok(go({ mass: 3 * c.mass }) > go({}));
});
test('the sound starts quietly, decays, and the file is a valid WAV', () => {
  const v = voice(BASE, .4, { ns: 20, nt: 1 }), x = render(v, 2), e = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] ** 2; return s / (b - a); };
  assert.ok(x.every(Number.isFinite)); assert.ok(e(4800, 14400) > 3 * e(80000, 96000)); const nom = v.partials.find(p => p.n === 4 && p.k === 0).f; assert.ok(Math.abs(strikeNote(v.partials) / (nom / 2) - 1) < .13);
  const w = wav(x, 48000).bytes; assert.equal(w.length, 44 + 2 * 96000); assert.equal(String.fromCharCode(...w.slice(0, 4)), 'RIFF');
});

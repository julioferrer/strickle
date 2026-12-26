import { castable, PARTIALS } from '../core/design.js';
import { spellChord, parseChord, chordName, placements, midiToHz, hzToMidi, noteName } from '../core/chord.js';
import { mesh, massOf, sizeOf, sample, foldMargin } from '../core/profile.js';
import { strike, strikeShape, rigidCompliance, soundBow, IRON } from '../core/strike.js';
import { skinEnergy, doublet, share, RIPPLE } from '../core/casting.js';
import { METAL_LOSS, CONTACT_SOFTNESS, clapperFor, strikeNote, aWeight } from '../core/ring.js';
import { BRONZE } from '../core/fem.js';
import { HallView, TONES } from './hall.js';
import { startWorker, startSynth, how } from './host.js';
import { unpackAtlas } from '../core/atlas.js';
import { AtlasMap, TOWNS, townName } from './map.js';
import { rough, line, cut, effect, plan, gauge, HEIGHTS, fine, coarse, thickest } from '../core/lathe.js';
import { loudFor } from '../core/peal.js';
import { Carillon } from './carillon.js';
import { solid, stl, svgBoards, dxfBoards, zipOne, clash } from '../core/export.js';
const $ = id => document.getElementById(id), key = (n, k) => n * 32 + k, still = matchMedia('(prefers-reduced-motion: reduce)');
/** The bell you meet first: a church bell tuned the usual way (octave, unison, minor third, fifth, octave), found by our own designer from the plain shape. */
const START = [[0.48792,0.01406,0.0407],[0.41334,0.08036,0.06874],[0.35266,0.16085,0.04726],[0.31655,0.25529,0.03464],[0.28412,0.35109,0.02545],[0.26249,0.449,0.02338],[0.24691,0.54798,0.02722],[0.24263,0.64831,0.03463],[0.18826,0.72294,0.04428],[0.09963,0.76646,0.06135],[0,0.77325,0.06656]];
const HOME = Math.PI * .75 + .3;                                            // where the clapper lands unless told otherwise: the side that faces you
const S = { pts: START, D: .96938, soft: CONTACT_SOFTNESS, solo: null, asked: null, gen: 0, sol: null, undo: [], mode: 'bend', cast: null, turn: 0, lathe: null, open: false, tab: 'make', struck: HOME }, stats = window.strickle = { lag: [], S, how };
const say = (t, stop = false) => { $('say').textContent = t; $('say').classList.toggle('stop', stop); };
let view; try { view = new HallView($('bell'), $('hang'), START, HOME, still.matches); } catch (e) { say(e.message, true); throw e; } stats.view = view;

// ---- sound
let ctx = null, node = null, ready = null;
function audio() {
  if (ready) { if (ctx.state !== 'running') ctx.resume(); return ready; }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* only Safari has it */ }
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); ctx.resume();
  return ready = startSynth(ctx, SYNTH_MAIN).then(n => { node = n; node.connect(ctx.destination); stats.ctx = ctx; stats.node = node; tune(); }).catch(e => { say('This browser could not start the sound: ' + e.message, true); });
}
/** The solution at 1 m, scaled to the bell's size. Frequencies and radiation damping go as 1/D; mode shapes and pressure per unit motion as D^-1.5. */
const scaled = m => { const g = m.gain ?? [0, m.guess], c = S.D ** -1.5; return { f: m.f / S.D, rate: (m.rad ?? m.f * .012) / S.D + Math.PI * METAL_LOSS * m.f / S.D, gr: g[0] * c, gi: g[1] * c }; };
function tune() { if (!node || !S.sol) return; const T = []; for (const m of S.sol.play) { const p = scaled(m), id = key(m.n, m.k), on = p.f > ctx.sampleRate * .45 ? 0 : S.solo === null || S.solo === id ? 1 : 0, d = pairOf(m); if (d) T.push([id, p.f * Math.exp(d.split / 2), p.rate, p.gr, p.gi, on], [id + TWIN, p.f * Math.exp(-d.split / 2), p.rate, p.gr, p.gi, on]); else T.push([id, p.f, p.rate, p.gr, p.gi, on]); if (forked() && id === S.solo) T.push([id + FORK, S.lathe.goal[cardEls.findIndex(c => c.id === id)] / S.D, p.rate, p.gr, p.gi, on]); } node.port.postMessage({ tune: T, level: levelNow() }); }
/** The two tones that an uneven casting makes of one, if the bell has been cast. S.cast: { seed, rough }, S.turn: how far the bell is turned under the clapper. */
const FORK = 2e5, forked = () => S.lathe && S.solo !== null && cardEls.some(c => c.id === S.solo);   // on the lathe a tone heard alone sounds with a tuning fork at the pitch it should have
const TWIN = 1e5, pairOf = m => { if (!S.cast || S.lathe || !m.n || !S.sol) return null; if (m.castFor !== S.cast.seed || m.castAt !== S.sol) { const skin = skinEnergy(S.sol.grid, BRONZE, { n: m.n, lambda: (2 * Math.PI * m.raw.f) ** 2, x: m.x }); m.pair = doublet(skin, m.n, S.cast.seed); m.castFor = S.cast.seed; m.castAt = S.sol; } return { split: Math.min(.05, Math.PI * m.pair.split * S.cast.rough), at: m.pair.at }; };   // π: these shapes carry the factor from going round the axis
/** Playback level: the loudest moment since the last strike, at the bell's present size, sits just under full scale. */
let force01 = 1; function levelNow() { let sum = 0; for (const m of S.sol.play) { const r = ringing.get(key(m.n, m.k)), p = scaled(m); if (r && (S.solo === null || S.solo === key(m.n, m.k))) sum += r.q0 * Math.hypot(p.gr, p.gi); } return sum ? .68 / sum * force01 * (forked() ? .5 : 1) : 0; }
let ringing = new Map();                                       // id -> { q, b, t, rate }: what we expect to be sounding, for the drawing and the level bars
const beat = (m, now) => { const r = ringing.get(key(m.n, m.k)), d = pairOf(m); if (!r || !d || r.up === undefined) return 1; const u = r.up, l = 1 - u; return Math.sqrt(Math.max(0, u * u + l * l + 2 * u * l * Math.cos(2 * Math.PI * scaled(m).f * d.split * (now - r.s) / 1000))); };   // the pair drifting in and out of step
const amp = (id, now) => { const r = ringing.get(id); return r ? r.q * Math.exp(-r.rate * (now - r.t) / 1000) : 0; };
async function ring({ t = null, a = HOME, speed = 1, tapped = false } = {}) {
  const sol = S.sol; if (!sol) return; const started = audio(), fs = ctx.sampleRate, at = t ?? (S.solo === null ? chordSpot(sol) : bestSpot()), spot = strikeShape(sol.grid, sol.modes, at), D = S.D, k = D ** -1.5, phi = spot.phi.map(v => v * k);
  const h = strike(sol.modes.map(m => ({ f: m.f / D })), phi, { ...clapperFor(D), clapper: { ...IRON, E: IRON.E * S.soft }, speed, bellRadius: Math.max(spot.r * D, clapperFor(D).radius * 1.5), mat: BRONZE, rigid: rigidCompliance(sol.grid, BRONZE.rho, spot) / D ** 3, dt: 1 / fs / 8, tMax: .04 });
  const force = new Float32Array(Math.ceil(h.force.length / 8)); h.force.forEach((f, i) => { force[i >> 3] += f / 8; }); const now = performance.now(); const list = [];
  sol.modes.forEach((m, i) => { const id = key(m.n, m.k), p = scaled(m), q = Math.hypot(h.a[i], h.b[i]); const both = q + amp(id, now); m.last = q; const d = pairOf(m), up = d ? share(d, m.n, a - S.turn) : 1; if (sol.playing.has(id)) { if (d) list.push([id, phi[i] * up], [id + TWIN, phi[i] * (1 - up)]); else list.push([id, phi[i]]); if (forked() && id === S.solo) list.push([id + FORK, phi[i]]); } ringing.set(id, { q: both, q0: both, t: now, rate: p.rate, s: now, up: d ? up : undefined }) });
  force01 = S.solo === null ? .4 + .6 * speed : .45; view.strikeAt = a; view.knock(speed); S.struck = a; beats(); wake(); sung(); if (tapped) where(at); await started; if (!node) return;
  node.port.postMessage({ level: levelNow(), force, phi: list });
}

// ---- solving, in workers
const mk = (f, fail = why => say('The solver stopped: ' + why, true)) => startWorker(WORKER_MAIN, f, fail);
const live = mk(m => { if (m.type === 'quick') onQuick(m); else if (m.type === 'full') onFull(m); else if (m.gen === S.gen) say('This shape can\'t be solved. Try undo.', true); });
const pool = Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2)) }, () => { const w = mk((m, me) => { onRad(m); feed(me); }); w.idle = true; return w; }); let jobs = [], fix = new Map(), pending = 0;
const feed = w => { const j = jobs.shift(); w.idle = !j; if (j) w.postMessage(j); };
let settleTimer = 0; const HELLO = 'Click the bell to strike it.', grown = () => .62 + .48 * Math.log(S.D / .12) / Math.log(25);   // small bells are drawn smaller, though far from to scale
function shape(pts, { settle = true } = {}) { S.pts = pts; S.gen++; view.setShape(pts, grown()); live.postMessage({ type: 'shape', gen: S.gen, pts, settle, fMax: 7000, sent: performance.now() }); clearTimeout(settleTimer); if (!settle) settleTimer = setTimeout(() => shape(S.pts), 160); wake(); }
function onQuick(m) {
  const sol = S.sol; if (!sol) return; const now = new Map(m.modes.map(([n, k, f]) => [key(n, k), f])), was = sol.quick; let sum = 0, cnt = 0;
  for (const [id, f] of now) if (was.has(id)) { sum += Math.log(f / was.get(id)); cnt++; } const all = Math.exp(cnt ? sum / cnt : 0);
  for (const o of sol.modes) { const id = key(o.n, o.k), near = now.has(id) ? id : key(o.n, 3); o.f = now.has(near) && was.has(near) ? o.f0 * now.get(near) / was.get(near) : o.f0 * all; }
  tune(); cards(); stats.lag.push(performance.now() - m.sent); if (stats.lag.length > 2000) stats.lag.shift();
}
function onFull(m) {
  if (m.gen !== S.gen) return; fix = new Map(m.fix.map(([n, k, c]) => [key(n, k), c])); const old = new Map((S.sol?.modes ?? []).map(o => [key(o.n, o.k), o])), quick = new Map();
  const modes = m.modes.map(o => { const id = key(o.n, o.k), p = old.get(id); quick.set(id, o.f); let big = 0; for (let i = 0; i < o.x.length; i += 3) big = Math.max(big, Math.abs(o.x[i])); const f = o.f * (fix.get(id) ?? .996); return { n: o.n, k: o.k, f, f0: f, x: o.x, big, gain: p?.gain, rad: p?.rad, fresh: false, guess: big * f * .02, raw: o }; });
  const sol = { grid: m.grid, modes, quick, bow: soundBow(S.pts), gen: m.gen }, spot = strikeShape(m.grid, modes, sol.bow), h = strike(modes, spot.phi, { ...clapperFor(1), clapper: { ...IRON, E: IRON.E * Math.max(S.soft, .1) }, bellRadius: Math.max(spot.r, .3), mat: BRONZE, rigid: rigidCompliance(m.grid, BRONZE.rho, spot), dt: 5e-6 });
  modes.forEach((o, i) => { o.bound = Math.hypot(h.a[i], h.b[i]) * o.f * o.big * aWeight(o.f / S.D); }); sol.play = [...modes].sort((a, b) => b.bound - a.bound).slice(0, 44); sol.playing = new Set(sol.play.map(o => key(o.n, o.k))); const first = !S.sol; S.sol = sol;
  jobs = sol.play.map(o => ({ type: 'rad', gen: m.gen, id: key(o.n, o.k), grid: m.grid, mode: o.raw })); pending = jobs.length; stats.fullMs = m.ms; for (const w of pool) if (w.idle) feed(w);
  tune(); cards(); facts(); beats(); if (first) { stats.ready = performance.now(); if (/^Starting/.test($('say').textContent)) say(HELLO); } if (S.after) { const f = S.after; S.after = null; f(); }
}
function onRad(m) { const o = S.sol?.gen === m.gen && S.sol.modes.find(o => key(o.n, o.k) === m.id); if (!o) return; o.gain = m.gain; o.rad = m.rad; for (const r of [ringing.get(m.id)]) if (r) { const now = performance.now(); r.q = amp(m.id, now); r.t = now; r.rate = scaled(o).rate; } if (--pending % 6 === 0) { tune(); if (!pending) { stats.settled = performance.now(); sung(); } } }

// ---- the five tones
const cap = t => t[0].toUpperCase() + t.slice(1), cardEls = PARTIALS.map((p, i) => { const b = document.createElement('button'), note = document.createElement('i'), off = document.createElement('small'); b.type = 'button'; b.className = 'card'; b.style.setProperty('--c', TONES[i]); b.setAttribute('aria-pressed', 'false'); b.append(note, cap(p.name), off); b.onclick = () => solo(key(p.n, p.k)); $('cards').append(b); return { b, id: key(p.n, p.k), note, off, name: cap(p.name) }; }); $('make').querySelector('.slot').append($('cards'));
let typed = new Map(); const label = m => typed.get(m) ?? noteName(m);                 // the user's own spelling, G♭ or F♯
/** Are the notes asked for still there, within 10 cents? */
const kept = () => !S.asked || !S.sol || PARTIALS.every((p, i) => S.asked[i] === null || Math.abs(100 * (hzToMidi(S.sol.modes.find(o => o.n === p.n && o.k === p.k).f / S.D) - S.asked[i])) < 10);
const spell = f => { const m = hzToMidi(f), c = Math.round(100 * (m - Math.round(m))); return [label(Math.round(m)), `${c < 0 ? '\u2212' : '+'}${Math.abs(c)} ct`]; };
function cards() {
  if (!S.sol) return; const exact = []; cardEls.forEach((c, i) => {
    const m = S.sol.modes.find(o => key(o.n, o.k) === c.id); if (!m) return; const [n, o] = spell(m.f / S.D), ct = +o.replace('\u2212', '-').split(' ')[0], letter = n.replace(/-?\d+$/, ''), off = Math.abs(ct) < 10 ? '' : `${Math.abs(ct) < 30 ? 'a bit ' : ''}${ct < 0 ? 'flat' : 'sharp'}`; if (c.note.textContent !== letter) c.note.textContent = letter; if (c.off.textContent !== off) c.off.textContent = off;
    c.b.setAttribute('aria-label', `${c.name}: ${n}${off ? ', ' + off : ''}`); c.b.title = `${n} ${o}`; exact.push(`${c.name} ${n} ${o}`); const want = S.asked?.[i] ?? null, hit = want !== null && Math.abs(100 * (hzToMidi(m.f / S.D) - want)) < 10; c.b.classList.toggle('asked', want !== null); c.b.classList.toggle('lost', want !== null && !hit); });
  $('cards').classList.toggle('chord', !!S.asked?.some(a => a !== null)); $('exact').textContent = `Exactly: ${exact.join(', ')}. A cent (ct) is a hundredth of the step from one piano key to the next.`; chart(); needles();
}
/** The five tones' levels in dB against the loudest thing in the strike. */
const levels = () => { const all = S.sol.play.map(m => { const p = scaled(m), r = ringing.get(key(m.n, m.k)); return [key(m.n, m.k), r ? r.q0 * Math.hypot(p.gr, p.gi) : 0]; }), top = Math.max(...all.map(x => x[1])) || 1, by = new Map(all); return PARTIALS.map(p => 20 * Math.log10((by.get(key(p.n, p.k)) || 1e-9) / top)); };
function where(t) { if (S.solo !== null || !S.sol) return; if (t < .25) { say('Struck near the lip, where most tones answer well.'); return; } const L = levels(), weak = PARTIALS.filter((_, i) => L[i] < -26).map(p => p.name); say(weak.length === 5 ? 'Up here the bell hardly moves. Try nearer the lip.' : weak.length ? `Struck this high, the ${weak.join(' and the ')} ${weak.length > 1 ? 'are' : 'is'} faint. The lip brings out more.` : 'Where you strike changes which tones you hear.'); }
function solo(id) {
  S.solo = S.solo === id ? null : id; cardEls.forEach(c => c.b.setAttribute('aria-pressed', String(S.solo === c.id))); $('cards').classList.toggle('alone', S.solo !== null); if (!S.sol) return; needles(); const p = PARTIALS.find(p => key(p.n, p.k) === S.solo); say(p ? `Only the ${p.name}. Where its colour is brightest, the wall swings most.` : 'The whole bell.'); tune(); if (!p) { ring(); return; }
  ring();
}
/** Where the clapper lands by itself: at the lip, or, for a bell made to ring a chord, where the faintest of the notes asked for comes out best. Found by trying real blows at this size, with this clapper. */
function chordSpot(sol) {
  const want = S.asked ? [0, 1, 2, 3, 4].filter(i => S.asked[i] !== null) : S.tab === 'atlas' ? [1, 2, 3] : []; if (want.length < 2 || S.lathe) return sol.bow; const id = [want, Math.round(24 * Math.log2(S.D)), S.soft.toFixed(3), pending > 0].join(); if (sol.spots?.[id]) return sol.spots[id];
  const at = want.map(i => sol.modes.findIndex(m => m.n === PARTIALS[i].n && m.k === PARTIALS[i].k)); if (at.some(i => i < 0)) return sol.bow; const D = S.D, P = sol.modes.map(scaled), heard = sol.modes.map((m, i) => sol.playing.has(key(m.n, m.k)) ? Math.hypot(P[i].gr, P[i].gi) * aWeight(P[i].f) * loudFor(P[i].rate) : 0); let best = null;
  const own = S.asked && (S.fitted || S.soft === CONTACT_SOFTNESS); for (const soft of own ? [CONTACT_SOFTNESS, .1] : [S.soft]) for (const t of [sol.bow, .14, .17, .2, .23, .26]) { const p = strikeShape(sol.grid, sol.modes, t), h = strike(P, p.phi.map(v => v * D ** -1.5), { ...clapperFor(D), clapper: { ...IRON, E: IRON.E * soft }, bellRadius: Math.max(p.r * D, clapperFor(D).radius * 1.5), mat: BRONZE, rigid: rigidCompliance(sol.grid, BRONZE.rho, p) / D ** 3, dt: 1 / 192000, tMax: .04 }), L = heard.map((w, i) => (w * Math.hypot(h.a[i], h.b[i])) ** 2), least = Math.min(...at.map(i => L[i])) / L.reduce((a, b) => a + b, 0); if (!best || least > best.least * (soft === best.soft ? 1 : 1.6)) best = { t, least, soft }; }
  if (own && !pending && S.soft !== best.soft) { S.soft = best.soft; S.fitted = best.soft !== CONTACT_SOFTNESS; $('hard').value = softToSlider(S.soft); hardText(); }   // a harder clapper, until the reader chooses one or asks for another bell
  (sol.spots ??= {})[id] = best.t; return best.t;
}
/** Where on the wall the tone being heard alone answers best. */
function bestSpot() { const m = S.sol.modes.find(o => key(o.n, o.k) === S.solo); let best = 0, t = S.sol.bow; if (m) for (let i = 0; i <= 45; i++) { const v = Math.abs(strikeShape(S.sol.grid, [m], i / 50).phi[0]); if (v > best) { best = v; t = i / 50; } } return t; }
function sung() { if (!S.sol) return; const P = S.sol.play.filter(m => m.last).map(m => { const p = scaled(m); return { n: m.n, k: m.k, f: p.f, rate: p.rate, amp: m.last * Math.hypot(p.gr, p.gi) }; }), f = P.length && strikeNote(P); $('sung').textContent = f ? `Heard as one note, this bell is near ${spell(f).join(' ')} (an estimate).` : ''; }
function facts() { const s = sizeOf(S.pts, S.D); $('sizeOut').textContent = `${(100 * s.mouth).toFixed(0)} cm across, ${kilos(massOf(mesh(S.pts, S.D), 8700))}`; S.mouth = s.mouth; spec(); }
const clap = [[.004, 'very soft'], [.018, 'soft'], [.05, 'like real ones'], [.4, 'hard'], [9, 'very hard']];

// ---- drawing
let awake = false, grab = null, ghost = null, tap = null; const wake = () => { if (!awake) { awake = true; requestAnimationFrame(frame); } };
function frame() {
  awake = false; const now = performance.now(), sol = S.sol, five = [0, 0, 0, 0, 0]; let alone = null, on = false;
  if (sol) {
    let loudest = 0; for (const m of sol.play) { const r = ringing.get(key(m.n, m.k)), p = scaled(m); if (r) loudest = Math.max(loudest, r.q0 * Math.hypot(p.gr, p.gi)); }
    cardEls.forEach((c, i) => { const m = sol.modes.find(o => key(o.n, o.k) === c.id), p = m && scaled(m), a = m && loudest ? amp(c.id, now) * beat(m, now) * Math.hypot(p.gr, p.gi) / loudest : 0, w = a > 1e-3 && (S.solo === null || S.solo === c.id) ? Math.max(0, 1 + 20 * Math.log10(a) / 50) : 0; five[i] = S.tab === 'carillon' ? 0 : w * w; c.b.style.setProperty('--lit', five[i].toFixed(3)); if (w > 0) on = true; if (m && S.solo === c.id) alone = { m, i, w: Math.min(1, five[i]), speed: m.f / (sol.modes.find(o => o.n === 2 && !o.k)?.f || m.f) }; });
  }
  const moving = view.draw(now, five, alone); marks(now); if (on || moving || tap || S.lathe?.holding) wake();
}
function outline(pts) { const a = [], b = []; for (let i = 0; i <= 60; i++) { const t = i / 60, [r, z, h] = sample(pts, t), p = sample(pts, Math.max(0, t - .002)), q = sample(pts, Math.min(1, t + .002)), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nr = (q[1] - p[1]) / l * h / 2, nz = -(q[0] - p[0]) / l * h / 2; a.push(view.toScreen(r + nr, z + nz)); b.unshift(view.toScreen(r - nr, z - nz)); } return 'M' + [...a, ...b].map(p => p.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z'; }
const GRIPS = [.07, .36, .68], normal = (p, t) => { const a = sample(p, Math.max(0, t - .01)), b = sample(p, Math.min(1, t + .01)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }; let keyed = null;
function marks(now) {
  let s = ''; const seen = view.o > .6, flip = grab && grab.sgn < 0 ? `transform="translate(${(2 * view.frame[0]).toFixed(1)} 0) scale(-1 1)"` : '';
  if (ghost && seen) s += `<path ${flip} d="${outline(ghost)}" fill="none" stroke="#f1ebdf" stroke-width="1.2" stroke-dasharray="4 4" opacity=".7"/>`;
  if (S.lathe && seen) { const L = S.lathe, t = L.t, BIG = 9, edge = (t, e) => { const [r, z, h] = sample(S.pts, t), n = normal(S.pts, t); return view.toScreen(r - n[0] * (h / 2 + e), z - n[1] * (h / 2 + e)).map(v => v.toFixed(1)).join(' '); };
    if (!L.blind) for (const [sign, col] of [[1, '#ffd479'], [-1, '#ff6b6b']]) { const T = Array.from({ length: 65 }, (_, i) => .01 + i * .015), a = T.map(t => edge(t, 0)), b = T.map(t => edge(t, sign * Math.max(0, sign * spare(t)) * BIG)); s += `<path d="M${a.join('L')}L${b.reverse().join('L')}Z" fill="${col}" fill-opacity=".85" stroke="${col}" stroke-width=".6"/>`; }
    const lift = L.blind ? 0 : Math.max(0, spare(t)) * BIG, [r1, z1, h1] = sample(S.pts, t), n = normal(S.pts, t), h = h1 + 2 * lift, r0 = r1, z0 = z1, [x, y] = view.toScreen(r0 - n[0] * h / 2, z0 - n[1] * h / 2), [u, v] = view.toScreen(r0 - n[0] * (h / 2 + .1), z0 - n[1] * (h / 2 + .1)), l = Math.hypot(u - x, v - y) || 1, a = (u - x) / l, b = (v - y) / l, on = S.lathe.holding, k = on ? 1.5 * Math.sin(now / 18) : 0; s += `<path d="M${x + k} ${y}L${x + 10 * a - 5 * b} ${y + 10 * b + 5 * a}L${x + 26 * a - 5 * b} ${y + 26 * b + 5 * a}L${x + 26 * a + 5 * b} ${y + 26 * b - 5 * a}L${x + 10 * a + 5 * b} ${y + 10 * b - 5 * a}Z" fill="${on ? '#ffc64b' : '#f1ebdf'}" stroke="#0b0c12" stroke-width="1.5" stroke-linejoin="round"/>`; }
  for (const t of S.lathe || !S.open || !seen ? [] : grab ? [grab.t] : GRIPS) { const [r0, z0, h] = sample(S.pts, t), e = S.mode === 'thick' ? h / 2 * (grab?.side ?? 1) : 0, n = e ? normal(S.pts, t) : [0, 0], [x, y] = view.toScreen(r0 + n[0] * e, z0 + n[1] * e), sel = !grab && keyed === t; s += `<g ${flip}><circle cx="${x}" cy="${y}" r="17" fill="#f1ebdf" opacity=".16"/><circle class="grip" cx="${x}" cy="${y}" r="${grab || sel ? 11 : 9}" fill="${grab || sel ? '#ffc64b' : '#f1ebdf'}"/><path d="M${x - 5} ${y}H${x + 5}M${x - 2.5} ${y - 2.5}L${x - 5} ${y}L${x - 2.5} ${y + 2.5}M${x + 2.5} ${y - 2.5}L${x + 5} ${y}L${x + 2.5} ${y + 2.5}" fill="none" stroke="#14151c" stroke-width="1.4" stroke-linecap="round"/></g>`; }
  if (tap) { const u = (now - tap.t) / 420; if (u > 1) tap = null; else s += `<circle cx="${tap.x}" cy="${tap.y}" r="${5 + 26 * u}" fill="none" stroke="#f1ebdf" stroke-width="${3 * (1 - u)}"/>`; }
  $('marks').innerHTML = s;
}

// ---- hands
const ok = p => !castable(p);
function pull(g, dr, dz) {                                                 // new control points after moving the grabbed place by (dr, dz)
  const n = g.from.length - 1, d = dr * g.n[0] + dz * g.n[1], w = i => Math.exp(-(((i / n - g.t) / .1) ** 2)), x = Math.min(n - 1e-6, g.t * n), i0 = Math.floor(x), norm = w(i0) * (1 - x + i0) + w(i0 + 1) * (x - i0);
  return g.from.map(([r, z, h], i) => { const u = w(i) / norm; if (S.mode === 'thick') { const e = g.side * d * u; return [i === n ? 0 : r + g.n[0] * d * u / 2, z + g.n[1] * d * u / 2, h + e]; } return g.t < .06 || g.t > .94 ? [i === n ? 0 : r + dr * u, z + dz * u, h] : [i === n ? 0 : r + g.n[0] * d * u, z + g.n[1] * d * u, h]; });
}
const canvas = $('bell'), local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let down = null;
canvas.onpointerdown = e => { if (down) return; stroll(false); const [x, y] = local(e), w = view.nearWall(x, y), cut = S.open || !!S.lathe; if (!view.near(x, y) && !(cut && w.dist < 30)) return; audio(); canvas.setPointerCapture(e.pointerId); down = { id: e.pointerId, x, y, wall: cut && w.dist < 30 ? { ...w, sgn: view.side(x) } : null }; e.preventDefault(); };
canvas.onpointermove = e => {
  if (!down && e.pointerType !== 'touch') { const [x, y] = local(e), cut = S.open || !!S.lathe; canvas.style.cursor = cut && view.nearWall(x, y).dist < 14 ? 'grab' : view.near(x, y) ? 'pointer' : ''; }
  if (!down || e.pointerId !== down.id) return; const [x, y] = local(e); if (S.lathe && down.wall) { setTool(view.nearWall(x, y).t); down.moved = true; return; } if (!grab) { if (!down.wall || Math.hypot(x - down.x, y - down.y) < 5) return; if (morph) return; slideTo = null; grab = { ...down.wall, from: S.pts, last: 0, at: view.toSection(down.x, down.y) }; ghost = S.pts; view.hold = true; }
  const q = view.toSection(x, y), dr = q[0] - grab.at[0], dz = q[1] - grab.at[1]; let lo = 0, hi = 1, p = pull(grab, dr, dz), stop = false; if (!ok(p)) { stop = true; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (ok(pull(grab, dr * m, dz * m))) lo = m; else hi = m; } p = pull(grab, dr * lo, dz * lo); }
  say(stop ? 'That is as far as a wall can go. Anything thinner, thicker or sharper is hard to cast.' : S.mode === 'thick' ? 'Thicker walls usually ring higher.' : 'The notes are worked out again as you pull.', stop); shape(p, { settle: false }); facts(); const now = performance.now(); if (now - grab.last > 1000) { if (!grab.last || amp(key(2, 1), now) < .3 * (S.sol?.modes.find(m => m.n === 2 && m.k === 1)?.last || 1) || now - grab.last > 1600) { grab.last = now; ring({ speed: .5 }); } }
};
canvas.onpointerup = canvas.onpointercancel = e => {
  if (!down || e.pointerId !== down.id) return; const d = down; down = null;
  if (S.lathe && d.wall) { if (!d.moved) setTool(d.wall.t); return; }
  if (grab) { remember(grab.from); grab = null; ghost = null; S.after = () => { ring(); reshaped(); }; shape(S.pts); const l = S.later; S.later = null; l?.(); return; }
  if (e.type === 'pointercancel') return; const o = S.open || S.lathe ? null : view.pickOutside(d.x, d.y); tap = { x: d.x, y: d.y, t: performance.now() }; ring(o ? { t: Math.min(.97, o.t), a: o.a, tapped: true } : { tapped: true });
};
let nudgeTimer = 0; canvas.onkeydown = e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ring(); return; } const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!d || morph) return; slideTo = null; e.preventDefault(); if (!S.lathe && !S.open) { if (S.tab === 'make') setOpen(true); return; } if (S.lathe) { setTool(S.lathe.t + .02 * (d[0] + d[1])); return; }
  if (d[1]) { const i = GRIPS.indexOf(keyed); keyed = GRIPS[Math.max(0, Math.min(2, i < 0 ? 0 : i + d[1]))]; say('Left and right arrows move the wall here.'); wake(); return; }
  keyed ??= GRIPS[0]; if (!nudgeTimer) remember(); const g = { t: keyed, n: normal(S.pts, keyed), side: 1, from: S.pts }, up = g.n[1] > Math.abs(g.n[0]), p = pull(g, up ? 0 : d[0] * .006, up ? d[0] * .006 : 0); if (ok(p)) { shape(p, { settle: false }); facts(); } else say('That is as far as a wall can go.', true); clearTimeout(nudgeTimer); nudgeTimer = setTimeout(() => { nudgeTimer = 0; S.after = () => { ring(); reshaped(); }; shape(S.pts); }, 350);
};
canvas.onblur = () => { keyed = null; wake(); };
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && document.activeElement !== $('notes')) { e.preventDefault(); $('undo').click(); } });
const snap = pts => ({ pts: coarse(pts), D: S.D, soft: S.soft, asked: S.asked, typed }), remember = (pts = S.pts) => { S.undo.push(snap(pts)); $('undo').disabled = false; }, reshaped = () => say(S.asked && !kept() ? 'Reshaped. The notes in the dashed windows have moved away from your chord.' : S.asked ? 'Reshaped, and still ringing your chord.' : 'A new bell. Click a window to hear one note alone.');
const setMode = m => { S.mode = m; $('bend').setAttribute('aria-checked', String(m === 'bend')); $('thick').setAttribute('aria-checked', String(m === 'thick')); say(m === 'bend' ? 'Pull the wall in or out to bend it.' : 'Pull either face of the wall outwards to thicken it, inwards to thin it.'); };
/** The wall shows when the reader opens the bell, and always on the lathe. */
const opened = () => { view.open = S.tab === 'lathe' ? !!S.lathe : S.tab === 'make' && (S.open || !!S.lathe); $('open').hidden = S.tab !== 'make' || !!S.lathe; $('mode').hidden = !S.open || !!S.lathe; $('open').textContent = S.open ? 'Close it' : 'Cut it open'; $('open').setAttribute('aria-pressed', String(S.open)); wake(); }, setOpen = on => { S.open = on; opened(); if (on) setMode(S.mode); else say(HELLO); };
$('open').onclick = () => { if (S.sol) setOpen(!S.open); }; $('strike').onclick = () => ring(); $('bend').onclick = () => setMode('bend'); $('thick').onclick = () => setMode('thick');

// ---- moving from one bell to another, sounding all the way
let morph = null;
function go(pts, D, asked, done, soft = S.fitted ? CONTACT_SOFTNESS : S.soft) {
  S.fitted = false;  unlathe(); const from = pts.length > S.pts.length ? fine(S.pts) : S.pts, D0 = S.D, t0 = performance.now(), T = still.matches ? 1 : 1100; S.asked = asked; if (soft !== S.soft) { S.soft = soft; $('hard').value = softToSlider(soft); hardText(); } const me = morph = { pts }; ring({ speed: .6 });
  const step = () => { if (morph !== me) return; const u = Math.min(1, (performance.now() - t0) / T), e = u * u * (3 - 2 * u); S.D = D0 * (D / D0) ** e; $('size').value = sizeToSlider(S.D); if (u < 1) { const p = from.map((a, i) => a.map((v, k) => v + (pts[i][k] - v) * e)); if (foldMargin(p, 96) > .05) shape(p, { settle: false }); facts(); requestAnimationFrame(step); } else { morph = null; S.after = () => { ring(); done?.(); }; shape(pts); facts(); } }; step();
}
let designer = null, job = 0;
function ask() {                                                           // not a form: sandboxed viewers ignore those
  audio(); let notes; try { notes = parseChord($('notes').value || 'C4 E G'); if (notes.some(n => n < 24 || n > 108)) throw new Error('Strickle finds bells between C1 and C8'); } catch (x) { say(x.message + '.', true); return; } if (!$('notes').value) $('notes').value = 'C4 E G'; $('notes').blur();
  if (designer) designer.terminate(); slideTo = null; const text = $('notes').value, me = ++job; picked(text); const was = { ...snap(S.pts) }; $('find').disabled = true;
  typed = new Map(); if (!chordName(text)) text.trim().split(/[\s,]+/).forEach((t, i) => typed.set(notes[i], noteName(notes[i]).replace(/^[^-\d]+/, t.replace(/-?\d+$/, '').replace(/#/g, '♯').replace(/^(.)(b+)$/, (_, a, b) => a + '♭'.repeat(b.length)).replace(/^./, c => c.toUpperCase()))));
  const names = notes.map(label).join(' '), bare = notes.map(m => label(m).replace(/-?\d+$/, '')), spoken = bare.length > 1 ? `${bare.slice(0, -1).join(', ')} and ${bare.at(-1)}` : bare[0]; say(`Looking for a bell that rings ${spoken}.`);
  designer = mk(m => { if (m.job !== me) return; if (m.type === 'try') { if (m.n > 1) say(`Looking for a bell that rings ${spoken}. Try ${m.n}.`); return; } $('find').disabled = false; const r = m.r; if (!r) { say('No bell found. Try other notes.', true); return; }
    const k = r.asked[1] !== null ? 1 : r.asked.findIndex(x => x !== null), D = r.f[k] / midiToHz(r.asked[k]), kg = massOf(mesh(r.pts, D), 8700); if (grab) { S.later = () => land(); return; } land(); function land() { S.undo.push({ ...snap(S.pts), asked: was.asked, typed: was.typed }); $('undo').disabled = false; if (S.solo !== null) { S.solo = null; $('cards').classList.remove('alone'); cardEls.forEach(c => c.b.setAttribute('aria-pressed', 'false')); }
    go(r.pts, D, r.asked, () => say(r.off > 5 ? `Not quite found: the closest bell is ${r.off.toFixed(0)} cents off.` : kg > 9e4 ? `This should ring ${spoken}, but it would be heavier than any bell people ring today.` : `This bell should ring ${spoken}: the bright windows. A bell always adds others.`, r.off > 5)); } });
  designer.postMessage({ type: 'design', job: me, places: placements(notes) });
};
$('find').onclick = ask; $('notes').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && !$('find').disabled) { e.preventDefault(); ask(); } };
const PICKS = [['Happy', 'A major', 'A4 C♯ E'], ['Sad', 'A minor', 'A4 C E'], ['Dreamy', 'A major 7', 'A4 C♯ G♯'], ['Spooky', 'A diminished', 'A4 C E♭']], pickEls = PICKS.map(([mood, name, notes]) => { const b = document.createElement('button'), n = document.createElement('small'); b.type = 'button'; n.textContent = name; b.append(mood, n); b.onclick = () => { $('notes').value = notes; ask(); $('notes').value = ''; }; $('chips').append(b); return b; });
function picked(text) { pickEls.forEach((b, i) => b.setAttribute('aria-current', String(PICKS[i][2] === text))); }
$('undo').onclick = () => { if (S.lathe?.holding) return; if (S.lathe?.past.length) { const L = S.lathe, p = L.past.pop(); audio(); L.on = p.on; L.passes--; L.done = false; S.after = () => { ring(); needles(); }; shape(p.pts); facts(); say('That cut never happened. A founder has no such button.'); return; } const u = S.undo.pop(); if (!u) return; $('undo').disabled = !S.undo.length; audio(); slideTo = null; stroll(false); typed = u.typed; picked(''); go(u.pts, u.D, u.asked, () => say('Back to the bell before.'), u.soft); };

// ---- sliders
const DMIN = .12, DMAX = 3, sizeToSlider = D => 1000 * Math.log(D / DMIN) / Math.log(DMAX / DMIN); $('size').value = sizeToSlider(S.D);
let sliding = false; const slide = () => { if (!sliding) { sliding = true; if (!S.lathe) remember(); } if (morph) { const p = morph.pts; morph = null; S.after = null; shape(p); } };
$('size').oninput = () => { slide(); slideTo = null; S.asked = null; picked(''); say('Bigger bells ring lower. All five notes move together.'); S.D = DMIN * (DMAX / DMIN) ** ($('size').value / 1000); view.setShape(S.pts, grown()); tune(); cards(); facts(); wake(); }; $('size').onchange = () => { sliding = false; ring(); };
const softToSlider = s => 1000 * Math.log(s / .001) / Math.log(1000), hardText = () => { $('hardOut').textContent = clap.find(([m]) => S.soft < m)[1]; }; $('hard').value = softToSlider(S.soft);
$('hard').oninput = () => { slide(); S.fitted = false; S.soft = .001 * 1000 ** ($('hard').value / 1000); hardText(); }; $('hard').onchange = () => { sliding = false; ring(); };
// ---- the Atlas
let atlas = null, map = null, slideTo = null, homeHz = 440;
/** Where the present bell belongs: its second and third tones in semitones above the main one. */
const place = () => { if (!S.sol) return null; const f = (n, k) => S.sol.modes.find(o => o.n === n && o.k === k)?.f, p = f(2, 1); return [12 * Math.log2(f(3, 0) / p), 12 * Math.log2(f(3, 1) / p)]; };
const rootName = m => label(m).replace(/[\u2212-]?\d+$/, ''), been = new Set((() => { try { return JSON.parse(localStorage.getItem('strickle-been') ?? '[]'); } catch { return []; } })());
function chart() { if (!map || $('atlas').hidden) return; const p = S.sol?.modes.find(o => o.n === 2 && o.k === 1), me = place(); map.draw({ you: me && (slideTo?.on ? slideTo.on[0] > slideTo.on[1] : S.flip) ? [me[1], me[0]] : me, finger: slideTo?.sea ? slideTo.finger : null, prime: p && Math.round(hzToMidi(p.f / S.D)), label, root: rootName, been }); }
const NOBELL = 'We found no bell here that could be cast.', KIN = ['An everyday bell', 'A slightly odd bell', 'An odd bell', 'A strange bell', 'A very strange bell', 'Hardly a bell any more'], kin = s => KIN[[.35, .75, 1.4, 2.4, 3.8].filter(v => s >= v).length];
/** What to say about a place: the notes, their name if they have one, and what the bell gives up for them. */
function tell(m) {
  const p = Math.round(hzToMidi(homeHz)), t = TOWNS.find(t => Math.hypot(t[0] - Math.min(m.x, m.y), t[1] - Math.max(m.x, m.y)) < .2), whole = [m.x, m.y].every(v => Math.abs(v - Math.round(v)) < .12), tones = [0, Math.round(m.x), Math.round(m.y)].map(v => p + v); typed = t ? spellChord(p + t[3], [...tones, p - 12, p + 12]) : new Map(); const names = [0, m.x, m.y].sort((a, b) => a - b).map(v => label(Math.round(p + v))).join(' ');
  const gone = [['octave', m.cents[4]], ['hum', m.cents[0]]].filter(x => Math.abs(x[1]) >= 70).map(([w, c]) => [w, Math.max(1, Math.round(Math.abs(c) / 100)), c < 0 ? 'flat' : 'sharp']), one = gone.length === 2 && gone[0][2] === gone[1][2], step = n => n === 1 ? 'semitone' : 'semitones', big = t => t[0].toUpperCase() + t.slice(1);
  const slip = !gone.length ? '' : ' ' + big(one ? gone[0][1] === gone[1][1] ? `octave and hum ${gone[0][1]} ${step(gone[0][1])} ${gone[0][2]}` : `octave ${gone[0][1]}, hum ${gone[1][1]} semitones ${gone[0][2]}` : gone.map(([w, n, d]) => `${w} ${n} ${step(n)} ${d}`).join(', ')) + '.', crack = m.crack ? m.far < .015 ? ' Two nearly equal bells meet here.' : ' Two bells ring this.' : '';
  return `${t ? `${townName(t, p, rootName)}: ${names}.` : whole ? `${names}.` : `Near ${names}.`} ${kin(m.strange)}.${slip}${crack}`;
}
const tally = () => { $('been').textContent = been.size ? `${TOWNS.filter(t => been.has(t.join())).length} of ${TOWNS.length} places rung` : ''; };
const TABS = { make: 'tabMake', atlas: 'tabMap', lathe: 'tabTurn', carillon: 'tabPeal' }, showTab = name => { for (const [k, t] of Object.entries(TABS)) { $(k).hidden = k !== name; $(t).setAttribute('aria-selected', String(k === name)); } document.body.classList.toggle('atlas', name === 'atlas'); document.body.classList.toggle('lathe', name === 'lathe'); document.body.classList.toggle('peal', name === 'carillon'); if ((name === 'make' || name === 'atlas') && $('cards').parentElement.parentElement !== $(name)) $(name).querySelector('.slot').append($('cards')); view.room = name; if (name !== 'carillon') peal.leave(); if (name !== 'lathe' && S.lathe?.done) { unlathe(); shape(S.pts); } S.tab = name; if (name !== 'make') S.open = false; opened(); view.resize(); view.setShape(S.pts); if (name === 'make' && S.lathe) say('This bell is still on the lathe. Finish it there, or give it up.'); wake(); };
function openMap(on) {
  if (!on) stroll(false); showTab(on ? 'atlas' : 'make'); if (!on) return;
  if (!window.ATLAS_DATA) { say('The map did not arrive with this copy of the page. Try opening the file in a browser.', true); return; }
  if (!map) { atlas ??= unpackAtlas(window.ATLAS_DATA); map = new AtlasMap($('map'), atlas); stats.atlas = atlas; stats.place = place; } map.resize(); tally(); chart(); say('Slide across the map to hear its bells.');
}
$('tabMake').onclick = () => openMap(false); $('tabMap').onclick = () => openMap(true);
/** Aim for (x, y). If its bell would be bigger or smaller than the size slider allows, the main tone moves by an octave. */
function travel(x, y) {                                                    // aim for (x, y), or the last bell on the way there
  let m = atlas.at(x, y), sea = !m; const from = slideTo?.on ?? place() ?? [3, 7]; if (m) slideTo.on = [x, y]; else { let lo = 0, hi = 1; for (let i = 0; i < 9; i++) { const u = (lo + hi) / 2, q = [from[0] + (x - from[0]) * u, from[1] + (y - from[1]) * u], a = atlas.at(...q); if (a) { lo = u; m = a; slideTo.on = q; } else hi = u; } }
  slideTo.sea = sea; slideTo.finger = [x, y]; if (m) { while (m.f1 / homeHz > DMAX) homeHz *= 2; while (m.f1 / homeHz < DMIN) homeHz /= 2; slideTo.m = m; } say(sea || !m ? NOBELL : tell(m));
  if (!slideTo.running) { slideTo.running = true; slideTo.rang = slideTo.pace ? performance.now() : 0; glide(slideTo); }
}
function glide(me) {
  if (slideTo !== me) return; const m = me.m; if (!m) { me.running = false; return; } const D = m.f1 / homeHz, a = me.pace ?? .3; let gap = Math.abs(Math.log(D / S.D)); const p = S.pts.map((c, i) => c.map((v, k) => { const d = m.pts[i][k] - v; gap = Math.max(gap, Math.abs(d)); return v + d * a; })); S.D *= (D / S.D) ** a; $('size').value = sizeToSlider(S.D);
  const now = performance.now(), arrived = gap < 4e-4; if (!arrived) { if (foldMargin(p, 96) > .05) shape(p, { settle: false }); else S.pts = p; facts(); if (now - me.rang > 750) { me.rang = now; ring({ speed: .6 }); } }
  if (arrived && me.up) { slideTo = null; twin = m.crack && m.far >= .015 && !me.pace ? m : null; $('other').hidden = !twin; S.flip = me.on[0] > me.on[1]; const t = TOWNS.find(t => Math.hypot(t[0] - Math.min(...me.on), t[1] - Math.max(...me.on)) < .05); if (t && !been.has(t.join())) { been.add(t.join()); try { localStorage.setItem('strickle-been', JSON.stringify([...been])); } catch { /* private window */ } tally(); } S.D = D; S.after = () => ring(); shape(m.pts); facts(); chart(); return; } if (arrived) { me.running = false; chart(); return; } requestAnimationFrame(() => glide(me));
}
// On a crack: hop between the two bells that ring the same notes.
let twin = null; $('other').onclick = () => { if (!twin || !S.sol) return; const m = twin, o = m.other; remember(); audio(); twin = { ...m, pts: o.pts, f1: o.f1, strange: o.strange, cents: o.cents, other: { pts: m.pts, f1: m.f1, strange: m.strange, cents: m.cents } }; go(o.pts, o.f1 / homeHz, null, () => { say(`Nearly the same three notes, from another shape. ${kin(o.strange)}.`); chart(); }); };
const mapXY = e => { const r = $('map').getBoundingClientRect(), [x, y] = map.at(e.clientX - r.left, e.clientY - r.top); return [Math.max(atlas.x0, Math.min(atlas.x1, x)), Math.max(atlas.y0, Math.min(atlas.y1, y))]; };
function depart(keep = true) { unlathe(); morph = null; S.after = null; if (keep) { remember(); stroll(false); } S.asked = null; $('other').hidden = true; const p = S.sol?.modes.find(o => o.n === 2 && o.k === 1); if (p && !slideTo) homeHz = midiToHz(Math.round(hzToMidi(p.f / S.D))); slideTo = { id: null, on: slideTo?.on }; }
$('map').onpointerdown = e => { if (!S.sol) return; audio(); depart(); slideTo.id = e.pointerId; $('map').setPointerCapture(e.pointerId); travel(...mapXY(e)); e.preventDefault(); $('map').focus({ preventScroll: true }); };
$('map').onpointermove = e => { if (slideTo?.id === e.pointerId && !slideTo.up) travel(...mapXY(e)); };
const land = () => { const s = slideTo; if (!s) return; const at = s.on; if (at && !s.sea) { const w = at[0] > at[1], t = TOWNS.find(t => Math.hypot(t[0] - Math.min(...at), t[1] - Math.max(...at)) < .4 && atlas.at(t[0], t[1])); if (t) travel(...(w ? [t[1], t[0]] : t.slice(0, 2))); } s.up = true; s.sea = false; if (!s.running) { s.running = true; glide(s); } };
$('map').onpointerup = $('map').onpointercancel = e => { if (slideTo?.id === e.pointerId) land(); };
// A walk: the bell travels from chord to chord by itself, over one unmoving main tone.
const WALK = [[3, 7], [3, 8], [5, 8], [5, 9], [4, 7], [4, 11], [4, 9], [2, 7], [3, 7], [7, 15], [7, 16], [4, 7]]; let walking = 0;
function stroll(on) {
  clearTimeout(walking); walking = 0; $('walk').textContent = on ? 'Stop' : 'Take a walk'; if (!on) return; audio(); let i = 0;
  const next = () => { if (i === WALK.length) { stroll(false); return; } depart(i === 0); $('walk').textContent = 'Stop'; slideTo.pace = .11; travel(...WALK[i++]); land(); chart(); walking = setTimeout(next, i === 1 ? 1500 : 2300); }; next();
}
$('walk').onclick = () => { if (S.sol) stroll(!walking); };
$('map').onkeydown = e => { const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!d || !S.sol) return; e.preventDefault(); audio(); const here = place(), p = slideTo?.on ?? (S.flip ? [here[1], here[0]] : here); depart(); slideTo.on = p; travel(Math.round((p[0] + d[0]) * 1), Math.round((p[1] + d[1]) * 1)); const sea = slideTo.sea; land(); if (sea) chart(); };
new ResizeObserver(() => { if (map && !$('atlas').hidden) { map.resize(); chart(); } }).observe($('map'));
const fitted = () => { view.resize(); view.setShape(S.pts); wake(); }; new ResizeObserver(fitted).observe($('hang')); addEventListener('resize', fitted); addEventListener('pointermove', e => { if (e.pointerType === 'touch' || still.matches) return; view.aim = grab ? [0, 0] : [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; wake(); });
// ---- casting: no bell comes out of the mould perfectly round
const five5 = () => PARTIALS.map(p => S.sol.modes.find(o => o.n === p.n && o.k === p.k));
function beats() {
  $('cast').textContent = S.cast ? 'Cast another' : 'Cast it'; for (const id of ['castOn', 'round']) $(id).hidden = !S.cast; if (!S.cast || !S.sol) return; const D = S.D * 1000;
  $('roughOut').textContent = `${(RIPPLE * S.cast.rough * D).toPrecision(1)} mm`; $('turnOut').textContent = `${Math.round(S.turn * 180 / Math.PI)}°`;
  $('beats').replaceChildren(...five5().map((m, i) => { const d = pairOf(m), hz = m.f / S.D * d.split, u = share(d, m.n, S.struck - S.turn), wave = 1 - Math.abs(2 * u - 1), li = document.createElement('li'), b = document.createElement('b'); b.textContent = PARTIALS[i].name; li.append(b, ` ${hz > 1.05 ? `${hz.toFixed(1)} beats a second` : `a beat every ${(1 / hz).toPrecision(2)} s`}, ${wave < .12 ? 'steady from here' : wave < .45 ? 'faint from here' : 'strong from here'}`); return li; }));
}
$('cast').onclick = () => { S.cast = { seed: Math.random() * 2 ** 31 | 0, rough: S.cast?.rough ?? 2 }; S.turn = view.turn = 0; $('turn').value = 0; $('rough').value = roughTo(S.cast.rough); tune(); ring(); say('Out of the mould. Listen for tones that swell and fade.'); };
$('round').onclick = () => { S.cast = null; S.turn = view.turn = 0; tune(); beats(); ring(); say('Perfectly round again, as no real bell is.'); };
const roughTo = r => 1000 * Math.log(r / .3) / Math.log(40);
$('rough').oninput = () => { if (!S.cast) return; S.cast.rough = .3 * 40 ** ($('rough').value / 1000); tune(); beats(); }; $('rough').onchange = () => ring();
$('turn').oninput = () => { S.turn = view.turn = $('turn').value * Math.PI / 180; beats(); wake(); }; $('turn').onchange = () => ring();
$('steady').onclick = () => { if (!S.cast || !S.sol) return; const M = five5().map(m => ({ n: m.n, d: pairOf(m), w: Math.min(1, m.f / S.D * pairOf(m).split * 3) })), cost = g => M.reduce((s, o) => s + o.w * (1 - Math.abs(2 * share(o.d, o.n, HOME - g * Math.PI / 180) - 1)), 0); let best = 0; for (let g = 0; g < 360; g++) if (cost(g) < cost(best) - 1e-9) best = g; $('turn').value = best; $('turn').oninput(); ring(); say('Turned to where the main tones waver least.'); };
// ---- the lathe
const NAMES = PARTIALS.map(p => p.name), CENT = 1200 / Math.LN2, ROW = [-30, 180], rowEls = PARTIALS.map(p => { const d = document.createElement('button'); d.type = 'button'; d.className = 'tone'; d.style.setProperty('--c', TONES[PARTIALS.indexOf(p)]); d.onclick = () => solo(key(p.n, p.k)); d.innerHTML = `<span>${p.name}</span><div class="track"><i class="pull"></i><i class="goal"></i><i class="dot"></i></div><output></output>`; $('needles').append(d); return { d, pull: d.querySelector('.pull'), dot: d.querySelector('.dot'), out: d.querySelector('output') }; });
const level = () => { try { return Math.min(4, Math.max(2, +localStorage.getItem('strickle-lathe') || 2)); } catch { return 2; } }, mm = v => `${(1000 * S.D * v).toFixed(1)} mm`;
/** How sharp each of the five tones is against the plan, in cents. */
const sharp = () => five5().map((m, i) => CENT * Math.log(m.f / S.lathe.goal[i]));
/** What 1 deep at each height does to each tone. Worked out again for each newly solved shape. */
function pulls() { const L = S.lathe; if (L.pullsFor !== S.sol) { L.pullsFor = S.sol; const skins = five5().map(m => skinEnergy(S.sol.grid, BRONZE, { n: m.n, lambda: (2 * Math.PI * m.raw.f) ** 2, x: m.x })); L.skins = skins; L.table = HEIGHTS.map(t => skins.map(k => Math.PI * effect(k, S.pts.length, t))); } return L; }
function needles() {
  const L = S.lathe; $('before').hidden = !!L; $('turning').hidden = !L; if (!L || !S.sol) return; pulls(); const c = sharp(), at = v => 100 * (Math.max(ROW[0], Math.min(ROW[1], v)) - ROW[0]) / (ROW[1] - ROW[0]);
  c.forEach((v, i) => { const r = rowEls[i], to = v + CENT * Math.PI * effect(L.skins[i], S.pts.length, L.t) * .001 / S.D, a = at(Math.min(v, to)), b = at(Math.max(v, to)); r.dot.style.left = at(v) + '%'; r.pull.style.left = a + '%'; r.pull.style.width = b - a + '%'; r.out.textContent = Math.abs(v) < .5 ? '0 ct' : `${v < 0 ? '\u2212' : '+'}${Math.abs(v).toFixed(0)} ct`; r.d.classList.toggle('true', Math.abs(v) <= 5); r.d.classList.toggle('flat', v < -5); r.d.setAttribute('aria-pressed', String(S.solo === cardEls[i].id)); });
  const over = 1000 * S.D * spare(L.t); $('gauge').textContent = L.blind ? 'Gauge: off' : 'Gauge: on'; $('gauge').setAttribute('aria-pressed', String(!L.blind)); $('toolOut').textContent = !L.blind ? Math.abs(over) < .05 ? 'as planned' : `${Math.abs(over).toFixed(1)} mm ${over > 0 ? 'too thick' : 'too thin'}` : L.t < .12 ? 'at the lip' : L.t < .3 ? 'above the lip' : L.t < .52 ? 'at the waist' : L.t < .7 ? 'at the shoulder' : 'in the crown'; $('toolAt').value = 100 * L.t;
  $('shavings').textContent = L.passes ? `${L.passes} cut${L.passes > 1 ? 's' : ''}, ${kilos(Math.max(0, massOf(mesh(L.start, S.D), 8700) - massOf(mesh(S.pts, S.D), 8700)))} of shavings.` : `${L.lumps} places came out too thick. Bring all five dots to the line. A pale bar is what a 1 mm cut here would do.`;
}
/** What the gauge reads: how much thicker than planned the wall is at height t. */
const spare = t => gauge(S.lathe.on, t);
$('gauge').onclick = () => { const L = S.lathe; if (!L) return; L.blind = !L.blind; if (!L.blind) L.peeked = true; needles(); wake(); say(L.blind ? 'Without the gauge you have only the tones to go by.' : 'The gauge shows where the wall is still thicker than planned.'); };
const setTool = t => { if (S.lathe.holding) return; S.lathe.t = Math.max(.02, Math.min(.92, t)); needles(); wake(); };
$('toolAt').oninput = () => setTool($('toolAt').value / 100);
function unlathe() { if (!S.lathe) return; S.lathe = null; opened(); S.pts = coarse(S.pts); $('cutting').classList.remove('on'); needles(); }
function castRough() {
  if (!S.sol || morph) return; audio(); stroll(false); slideTo = null; const plan0 = S.lathe?.plan ?? S.pts, goal = S.lathe?.goal ?? five5().map(m => m.f), asked = S.asked, blind = S.lathe?.blind ?? false; if (!S.lathe) remember(); const lumps = level(), bare = fine(plan0), on = rough(bare, Math.random() * 2 ** 31 | 0, lumps), pts = line(bare, on);
  go(pts, S.D, asked, () => say(S.lathe?.blind ? 'Out of the mould, and sharp. Pick a height, then hold to cut.' : 'Out of the mould, and sharp. Slide the tool to a thick place, then hold to cut.')); S.lathe = { plan: plan0, goal, on, lumps, t: .3, passes: 0, hints: 0, start: pts, past: [], blind, done: false }; opened(); needles(); $('undo').disabled = false;
}
$('roughGo').onclick = castRough; $('again').onclick = castRough;
$('leave').onclick = () => { const L = S.lathe; if (!L) return; go(L.plan, S.D, S.asked, () => say('The bell as planned, before casting.')); };
function chisel(last) {
  const L = S.lathe, now = performance.now(); if (!L?.holding) return; const d = Math.min(Math.min(.05, (now - last) / 1000) * (.0003 + .0009 * Math.min(1, (now - L.from) / 1500)) * (L.blind ? 1 : Math.max(.2, Math.min(1, Math.abs(spare(L.t)) / .0015)))), p = cut(S.pts, L.t, d); if (sample(p, L.t)[2] < .012) { release(); say('The wall is too thin to cut any further here.', true); return; }
  const w = p.map((v, i) => S.pts[i][2] - v[2]); L.on = L.on.map((v, i) => v - w[i]); L.deep += d; shape(p, { settle: false }); facts(); if (now - L.rang > 1100) { L.rang = now; ring({ speed: .5 }); } say(`${mm(L.deep)} off here.`); wake(); requestAnimationFrame(() => chisel(now));
}
const hold = () => { const L = S.lathe; if (!L || L.holding || morph || !S.sol) return; audio(); L.past.push({ pts: S.pts, on: L.on }); L.holding = true; L.deep = 0; L.from = performance.now(); L.rang = performance.now() - 700; L.passes++; $('cutting').classList.add('on'); chisel(performance.now()); };
const release = () => { const L = S.lathe; if (!L?.holding) return; L.holding = false; $('cutting').classList.remove('on'); S.after = () => { ring(); judge(); }; shape(S.pts); };
function judge() {
  const L = S.lathe; if (!L) return; needles(); const c = sharp(), flat = NAMES.filter((_, i) => c[i] < -5), off = Math.max(...c.map(Math.abs));
  if (off <= 5) { if (!L.done) { L.done = true; try { localStorage.setItem('strickle-lathe', String(Math.min(4, L.lumps + 1))); } catch { /* private window */ } } say(`In tune, every tone within ${off <= 1 ? 'a cent' : `${Math.ceil(off)} cents`}. ${L.passes} cut${L.passes > 1 ? 's' : ''}${L.hints ? '' : ' and no hints'}${L.blind && !L.peeked ? ', without the gauge' : ''}. ${L.lumps < 4 ? 'The next casting will be rougher.' : 'They come no rougher than that.'}`); return; }
  if (flat.length) { const best = Math.max(...plan(pulls().table, c.map(v => v / CENT)).left.map(v => Math.abs(v * CENT))); say(best > 8 ? `The ${flat.join(' and the ')} went flat, and no cut will put all five right now. Undo one, or cast again.` : `The ${flat.join(' and the ')} ${flat.length > 1 ? 'are' : 'is'} flat. A cut somewhere else might still save it.`, true); return; }
  const worst = c.indexOf(Math.max(...c)); say(`The ${NAMES[worst]} is sharpest now, by ${c[worst].toFixed(0)} cents.`);
}
$('cutting').onpointerdown = e => { e.preventDefault(); $('cutting').setPointerCapture(e.pointerId); hold(); }; $('cutting').onpointerup = $('cutting').onpointercancel = $('cutting').onlostpointercapture = release; $('cutting').oncontextmenu = e => e.preventDefault();
$('cutting').onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(); } }; $('cutting').onkeyup = $('cutting').onblur = release;
/** The gauge first: where is the wall still thicker than planned? If that is no help any more, the best cut by calculation. */
$('hint').onclick = () => {
  const L = S.lathe; if (!L || !S.sol) return; const c = sharp(); if (Math.max(...c.map(Math.abs)) <= 5) { say('Nothing more to do. It is in tune.'); return; }
  const g = thickest(L.on), p = L.blind || g.depth * S.D < .0002 ? plan(pulls().table, c.map(v => v / CENT)) : g;
  if (p.depth < 1e-5 || p !== g && Math.max(...p.left.map(v => Math.abs(v * CENT))) > 25) { say('No cut will put all five right from here. Undo one, or cast again.', true); return; } L.hints++; setTool(p.t); say(p === g ? `Here it is thickest, ${mm(p.depth)} over the plan.` : L.blind ? `Try here, about ${mm(p.depth)}.` : `The wall is as planned or thinner. About ${mm(p.depth)} off here would even the tones out.`);
};
$('tabPeal').onclick = () => { stroll(false); morph = null; if (S.lathe?.holding) release(); showTab('carillon'); node?.port.postMessage({ level: 0 }); peal.enter(); };
/** The carillon has a worker of its own, started when it first needs one. */
let caster = null, casts = 0; const orders = new Map(), order = job => new Promise((ok, no) => { caster ??= startWorker(WORKER_MAIN, m => { const o = orders.get(m.job); if (!o) return; orders.delete(m.job); if (m.v) o[0](m.v); else o[1](new Error(m.why)); }, why => { for (const o of orders.values()) o[1](new Error(why)); orders.clear(); caster?.terminate(); caster = null; }); orders.set(++casts, [ok, no]); caster.postMessage({ ...job, job: casts }); });
stats.ring = ring; stats.levels = () => { const by = S.sol.play.map(m => { const p = scaled(m), r = ringing.get(key(m.n, m.k)); return [key(m.n, m.k), (r?.q0 ?? 0) * Math.hypot(p.gr, p.gi) * aWeight(p.f) * loudFor(p.rate)]; }); return PARTIALS.map(p => 20 * Math.log10((by.find(b => b[0] === key(p.n, p.k))?.[1] || 1e-9) / Math.max(...by.map(b => b[1])))); }; stats.spot = () => chordSpot(S.sol); const peal = stats.peal = new Carillon({ say, audio, sound: () => ({ ctx, node }), make: order, shape: () => coarse(S.pts), hang: l => { view.hang(l); wake(); }, flash: i => { view.flash(i); wake(); }, hello: HELLO, guess: (x, y) => { if (!atlas && window.ATLAS_DATA) atlas = unpackAtlas(window.ATLAS_DATA); return atlas?.at(x, y)?.q ?? null; } }, window.PEAL_DATA);
$('tabTurn').onclick = () => { stroll(false); showTab('lathe'); needles(); say(S.lathe ? 'Pick a height, then hold to cut.' : 'Your bell, before it is cast.'); };
// ---- taking the bell away
const kilos = kg => kg >= 1000 ? `${kg < 1e4 ? (kg / 1000).toFixed(1) : Math.round(kg / 1000).toLocaleString('en')} tonnes` : kg >= 10 ? `${kg.toFixed(0)} kg` : `${kg.toPrecision(2)} kg`, five = () => PARTIALS.map(p => spell(S.sol.modes.find(o => o.n === p.n && o.k === p.k).f / S.D));
function spec() { if (!S.sol || !$('foundry').open) return; const s = sizeOf(S.pts, S.D), cm = v => (100 * v).toFixed(v < .1 ? 1 : 0); $('spec').textContent = `${cm(s.mouth)} cm across, ${cm(s.height)} cm tall, wall ${(1000 * s.thin).toFixed(0)} to ${(1000 * s.thick).toFixed(0)} mm, ${kilos(massOf(mesh(S.pts, S.D), 8700))} of bronze.`; const c = clash(S.pts, S.D); $('mould').textContent = c > 0 ? `This shape narrows above its lip: the core is ${(1000 * c).toFixed(c < .01 ? 1 : 0)} mm wider than the narrowest place in the outer mould below it. So the outer mould can't be lowered over the core in one piece. It would have to be made in halves and closed round it.` : 'The outer mould can be lowered over the core in one piece, as founders like it.'; }
const took = t => { $('took').textContent = t; }; $('foundry').ontoggle = spec;
let keeper = null; window.claude?.use?.('downloads').then(d => { keeper = d; }, () => {});   // a page published on claude.ai saves through its host, which takes only some kinds of file
async function save(data, type, ext) {
  const s = sizeOf(S.pts, S.D), base = `strickle-${five().slice(1, 4).map(n => n[0].replace('♯', 's').replace('♭', 'b')).join('-')}-${(100 * s.mouth).toFixed(0)}cm`, name = `${base}.${ext}`;
  if (keeper) {
    const boxed = ext === 'dxf' || ext === 'wav', filename = boxed ? `${base}-${ext}.zip` : name;
    try { await keeper.save({ filename, data: boxed ? zipOne(name, data) : data }); took(`Saved ${filename}.`); }
    catch (e) { took(e.code === 'declined' ? 'Not saved.' : e.code === 'rate_limited' ? 'One save at a time. Try again in a moment.' : `This file could not be saved here (${e.code || e.message}).`); } return;
  }
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([data], { type })); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); took(`Saving ${name}. If nothing arrives, open Strickle in a browser window of its own.`);
}
$('where').closest('details').ontoggle = () => { $('where').textContent = `On this device the solver runs ${how.worker === 'page' ? 'inside the page, so finding a bell is slower' : 'in the background'}${how.sound === '...' ? '' : how.sound === 'page' ? ', and the sound is made inside the page, so it can stutter' : ', and the sound has a thread of its own'}.`; };
const card = () => { const s = sizeOf(S.pts, S.D); return [`Strickle. Rings ${PARTIALS.map((p, i) => `${p.name} ${five()[i].join(' ')}`).join(', ')} (calculated).`, `Mouth ${(1000 * s.mouth).toFixed(0)} mm, height ${(1000 * s.height).toFixed(0)} mm, ${kilos(massOf(mesh(S.pts, S.D), 8700))} in bell bronze. No top fitting drawn.`, 'Boards are 1.5% oversize for shrinkage. Print at 100%; the finished wall is at true size.']; };
$('getStl').onclick = () => { if (S.sol) save(stl(solid(S.pts, S.D)), 'model/stl', 'stl'); };
$('getSvg').onclick = () => { if (S.sol) save(svgBoards(S.pts, S.D, { lines: card() }), 'image/svg+xml', 'svg'); };
$('getDxf').onclick = () => { if (S.sol) save(dxfBoards(S.pts, S.D), 'image/vnd.dxf', 'dxf'); };
$('getWav').onclick = () => { if (!S.sol || $('getWav').disabled) return; $('getWav').disabled = true; took('Working out the sound in full.'); const w = mk(m => { $('getWav').disabled = false; w.terminate(); save(m.bytes, 'audio/wav', 'wav'); }, why => { $('getWav').disabled = false; w.terminate(); took('The sound could not be made: ' + why); }); w.postMessage({ type: 'sound', pairs: S.cast ? S.sol.modes.filter(m => m.n).map(m => { const d = pairOf(m); return [`${m.n},${m.k}`, { split: d.split, up: share(d, m.n, HOME - S.turn) }]; }) : [], pts: S.pts, D: S.D, soft: S.soft, seconds: 12 }); };
hardText(); shape(S.pts); facts();

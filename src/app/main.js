import { LIMITS, PARTIALS } from '../core/design.js';
import { parseChord, placements, midiToHz, hzToMidi, noteName } from '../core/chord.js';
import { mesh, massOf, sizeOf, sample, foldMargin } from '../core/profile.js';
import { strike, strikeShape, rigidCompliance, soundBow, IRON } from '../core/strike.js';
import { METAL_LOSS, CONTACT_SOFTNESS, clapperFor, strikeNote, aWeight } from '../core/ring.js';
import { BRONZE } from '../core/fem.js';
import { BellView } from './view.js';
const $ = id => document.getElementById(id), key = (n, k) => n * 32 + k, still = matchMedia('(prefers-reduced-motion: reduce)');
/** The bell you meet first: a church bell tuned the usual way (octave, unison, minor third, fifth, octave), found by our own designer from the plain shape. */
const START = [[0.48792,0.01406,0.0407],[0.41334,0.08036,0.06874],[0.35266,0.16085,0.04726],[0.31655,0.25529,0.03464],[0.28412,0.35109,0.02545],[0.26249,0.449,0.02338],[0.24691,0.54798,0.02722],[0.24263,0.64831,0.03463],[0.18826,0.72294,0.04428],[0.09963,0.76646,0.06135],[0,0.77325,0.06656]];
const S = { pts: START, D: .96938, soft: CONTACT_SOFTNESS, solo: null, asked: null, gen: 0, sol: null, undo: [], mode: 'bend' }, stats = window.strickle = { lag: [], S };
const say = (t, stop = false) => { $('say').textContent = t; $('say').classList.toggle('stop', stop); };
let view; try { view = new BellView($('bell')); } catch (e) { say(e.message, true); throw e; }

// ---- sound
let ctx = null, node = null, ready = null;
function audio() {
  if (ready) { if (ctx.state !== 'running') ctx.resume(); return ready; }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* only Safari has it */ }
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); ctx.resume();
  return ready = ctx.audioWorklet.addModule('data:text/javascript;charset=utf-8,' + encodeURIComponent(SYNTH_SRC))   // a blob is refused when the page is opened as a local file
    .then(() => { node = new AudioWorkletNode(ctx, 'bell', { numberOfInputs: 0, outputChannelCount: [2] }); node.connect(ctx.destination); stats.ctx = ctx; stats.node = node; tune(); }).catch(e => { say('This browser could not start the sound: ' + e.message, true); });
}
/** The solution at 1 m, scaled to the bell's size. Frequencies and radiation damping go as 1/D; mode shapes and pressure per unit motion as D^-1.5. */
const scaled = m => { const g = m.gain ?? [0, m.guess], c = S.D ** -1.5; return { f: m.f / S.D, rate: (m.rad ?? m.f * .012) / S.D + Math.PI * METAL_LOSS * m.f / S.D, gr: g[0] * c, gi: g[1] * c }; };
function tune() { if (!node || !S.sol) return; const T = []; for (const m of S.sol.play) { const p = scaled(m), id = key(m.n, m.k); T.push([id, p.f, p.rate, p.gr, p.gi, p.f > ctx.sampleRate * .45 ? 0 : S.solo === null || S.solo === id ? 1 : 0]); } node.port.postMessage({ tune: T }); }
let ringing = new Map(), scaleQ = 0;                                       // id -> { q, b, t, rate }: what we expect to be sounding, for the drawing and the level bars
const amp = (id, now) => { const r = ringing.get(id); return r ? r.q * Math.exp(-r.rate * (now - r.t) / 1000) : 0; };
async function ring({ t = null, a = Math.PI * .75, speed = 1 } = {}) {
  const sol = S.sol; if (!sol) return; const started = audio(), fs = ctx.sampleRate, at = t ?? sol.bow, spot = strikeShape(sol.grid, sol.modes, at), D = S.D, k = D ** -1.5, phi = spot.phi.map(v => v * k);
  const h = strike(sol.modes.map(m => ({ f: m.f / D })), phi, { ...clapperFor(D), clapper: { ...IRON, E: IRON.E * S.soft }, speed, bellRadius: Math.max(spot.r * D, clapperFor(D).radius * 1.5), mat: BRONZE, rigid: rigidCompliance(sol.grid, BRONZE.rho, spot) / D ** 3, dt: 1 / fs / 8, tMax: .04 });
  const force = new Float32Array(Math.ceil(h.force.length / 8)); h.force.forEach((f, i) => { force[i >> 3] += f / 8; }); const now = performance.now(); let sum = 0, top = 0; const list = [];
  sol.modes.forEach((m, i) => { const id = key(m.n, m.k), p = scaled(m), q = Math.hypot(h.a[i], h.b[i]); m.last = q; if (sol.playing.has(id)) { sum += q * Math.hypot(p.gr, p.gi); list.push([id, phi[i]]); } ringing.set(id, { q: Math.hypot(q, amp(id, now)), t: now, rate: p.rate }); top += q * m.big * k; });
  scaleQ = Math.max(scaleQ * .5, 0) || 0; scaleQ = .05 / (top || 1) * k; view.strikeAt = a; wake(); sung(); await started; if (!node) return;
  node.port.postMessage({ level: .85 / (sum || 1) * Math.min(1, .35 + .65 * speed), force, phi: list });
}

// ---- solving, in workers
const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' })), mk = f => { const w = new Worker(url); w.onmessage = e => f(e.data, w); w.onerror = e => say('The solver stopped: ' + e.message, true); return w; };
const live = mk(m => { if (m.type === 'quick') onQuick(m); else if (m.type === 'full') onFull(m); else if (m.gen === S.gen) say('This shape can\'t be solved. Try undo.', true); });
const pool = Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2)) }, () => { const w = mk((m, me) => { onRad(m); feed(me); }); w.idle = true; return w; }); let jobs = [], fix = new Map(), pending = 0;
const feed = w => { const j = jobs.shift(); w.idle = !j; if (j) w.postMessage(j); };
let settleTimer = 0;
function shape(pts, { settle = true } = {}) { S.pts = pts; S.gen++; view.setShape(pts); live.postMessage({ type: 'shape', gen: S.gen, pts, settle, fMax: 7000, sent: performance.now() }); clearTimeout(settleTimer); if (!settle) settleTimer = setTimeout(() => shape(S.pts), 160); wake(); }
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
  tune(); cards(); facts(); if (first) stats.ready = performance.now(); if (S.after) { const f = S.after; S.after = null; f(); }
}
function onRad(m) { const o = S.sol?.gen === m.gen && S.sol.modes.find(o => key(o.n, o.k) === m.id); if (!o) return; o.gain = m.gain; o.rad = m.rad; for (const r of [ringing.get(m.id)]) if (r) { const now = performance.now(); r.q = amp(m.id, now); r.t = now; r.rate = scaled(o).rate; } if (--pending % 6 === 0) { tune(); if (!pending) { stats.settled = performance.now(); sung(); } } }

// ---- the five tones
const cardEls = PARTIALS.map(p => { const b = document.createElement('button'); b.type = 'button'; b.className = 'card'; b.setAttribute('aria-pressed', 'false'); b.innerHTML = `<span>${p.name}</span><b></b><span></span><i></i>`; b.onclick = () => solo(key(p.n, p.k)); $('cards').append(b); return { b, id: key(p.n, p.k), note: b.children[1], off: b.children[2], bar: b.children[3] }; });
const spell = f => { const m = hzToMidi(f), c = Math.round(100 * (m - Math.round(m))); return [noteName(m), c === 0 ? 'in tune' : `${c > 0 ? '+' : '\u2212'}${Math.abs(c)} ct`]; };
function cards() { if (!S.sol) return; cardEls.forEach((c, i) => { const m = S.sol.modes.find(o => key(o.n, o.k) === c.id); if (!m) return; const [n, o] = spell(m.f / S.D); if (c.note.textContent !== n) c.note.textContent = n; if (c.off.textContent !== o) c.off.textContent = o; c.b.classList.toggle('asked', !!S.asked && S.asked[i] !== null); }); }
function solo(id) { S.solo = S.solo === id ? null : id; cardEls.forEach(c => c.b.setAttribute('aria-pressed', String(S.solo === c.id))); tune(); const p = PARTIALS.find(p => key(p.n, p.k) === S.solo); say(p ? `Only the ${p.name}: the rim bends into ${2 * p.n} moving parts. Tap again for the whole bell.` : 'The whole bell.'); const now = performance.now(), loud = S.solo === null ? 1 : amp(id, now) / ((S.sol?.modes.find(o => key(o.n, o.k) === id)?.last) || 1); if (!(loud > .3)) ring(); else wake(); }
function sung() { if (!S.sol) return; const P = S.sol.play.filter(m => m.last).map(m => { const p = scaled(m); return { n: m.n, k: m.k, f: p.f, rate: p.rate, amp: m.last * Math.hypot(p.gr, p.gi) }; }), f = P.length && strikeNote(P); $('sung').textContent = f ? `Heard as one note, it is near ${spell(f).join(' ')} (an estimate).` : 'Tap a tone to hear it alone.'; }
function facts() { const s = sizeOf(S.pts, S.D), kg = massOf(mesh(S.pts, S.D), 8700), n = kg >= 1000 ? `${(kg / 1000).toPrecision(2)} t` : kg >= 10 ? `${kg.toFixed(0)} kg` : `${kg.toPrecision(2)} kg`; $('sizeOut').textContent = `${(100 * s.mouth).toFixed(0)} cm, ${n}`; S.mouth = s.mouth; }
const clap = [[.002, 'leather'], [.008, 'wood-soft'], [.09, 'iron, as measured'], [.6, 'hard'], [9, 'ideal, very hard']];

// ---- drawing
let awake = false, grab = null, ghost = null, tap = null; const wake = () => { if (!awake) { awake = true; requestAnimationFrame(frame); } };
function frame() {
  awake = false; const now = performance.now(), sol = S.sol, wob = []; let level = 0;
  if (sol) { const pr = (sol.modes.find(o => o.n === 2 && o.k === 1)?.f ?? 400), alone = S.solo; let list = sol.modes.map(m => ({ m, q: amp(key(m.n, m.k), now) })).filter(o => o.q > 0 && (alone === null || key(o.m.n, o.m.k) === alone)); list.sort((a, b) => b.q * b.m.big - a.q * a.m.big); let boost = 1; if (alone !== null && list[0]) boost = Math.min(30, (.05 / (scaleQ * list[0].m.last * list[0].m.big || 1)));
    for (const { m, q } of list.slice(0, 7)) { const A = q * scaleQ * boost; level = Math.max(level, A * m.big); if (!still.matches && A * m.big > 2e-4) wob.push({ n: m.n, x: m.x, q: A * Math.sin(2 * Math.PI * Math.min(9, 1.7 * m.f / pr) * (now - (ringing.get(key(m.n, m.k))?.t0 ?? 0)) / 1000) }); }
    for (const c of cardEls) { const m = sol.modes.find(o => key(o.n, o.k) === c.id), a = m?.last ? amp(c.id, now) / m.last : 0, w = a > 1e-3 && (alone === null || alone === c.id) ? Math.max(0, 1 + Math.log10(a) / 3) : 0; c.bar.style.transform = `scaleX(${w.toFixed(3)})`; if (w > 0) wake(); } }
  view.draw(wob, Math.min(1, level * 14)); marks(now); if (wob.length || tap) wake();
}
function outline(pts) { const a = [], b = []; for (let i = 0; i <= 60; i++) { const t = i / 60, [r, z, h] = sample(pts, t), p = sample(pts, Math.max(0, t - .002)), q = sample(pts, Math.min(1, t + .002)), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nr = (q[1] - p[1]) / l * h / 2, nz = -(q[0] - p[0]) / l * h / 2; a.push(view.toScreen(r + nr, z + nz)); b.unshift(view.toScreen(r - nr, z - nz)); } return 'M' + [...a, ...b].map(p => p.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z'; }
function marks(now) {
  let s = ''; const [cx, top] = view.toScreen(0, view.hi), [x0, y0] = view.toScreen(-view.rim, view.lo, 0), x1 = view.toScreen(view.rim, view.lo)[0], yb = Math.min(view.h - 3, view.toScreen(0, view.lo, -view.rim)[1] + 12); void y0;
  if (ghost) s += `<path d="${outline(ghost)}" fill="none" stroke="#15302b" stroke-width="1" stroke-dasharray="3 3" opacity=".6"/>`;
  s += `<path d="M${cx} ${top - 9}V${top - 2}" stroke="#48635c"/><path d="M${x0} ${yb - 4}V${yb + 4}M${x1} ${yb - 4}V${yb + 4}M${x0} ${yb}H${cx - 34}M${cx + 34} ${yb}H${x1}" stroke="#48635c" fill="none"/><text x="${cx}" y="${yb + 4}" text-anchor="middle">${S.mouth ? (100 * S.mouth).toFixed(0) + ' cm' : ''}</text>`;
  for (const t of grab ? [grab.t] : [.07, .36, .68]) { const [r, z] = sample(S.pts, t), [x, y] = view.toScreen(r, z); s += `<circle cx="${x}" cy="${y}" r="${grab ? 9 : 6.5}" fill="${grab ? '#15302b' : '#f3f6f4'}" stroke="#15302b" stroke-width="1.5"/>`; }
  if (tap) { const u = (now - tap.t) / 420; if (u > 1) tap = null; else s += `<circle cx="${tap.x}" cy="${tap.y}" r="${5 + 26 * u}" fill="none" stroke="#f3f6f4" stroke-width="${3 * (1 - u)}"/>`; }
  $('marks').innerHTML = s;
}

// ---- hands
const ok = p => p.every((q, i) => q[2] >= LIMITS.hMin && q[2] <= LIMITS.hMax && (i === p.length - 1 || q[0] > .03) && q[0] < .8 && q[1] > -.25 && q[1] < 1.6) && foldMargin(p, 160) > LIMITS.fold;
function pull(g, dr, dz) {                                                 // new control points after moving the grabbed place by (dr, dz)
  const n = g.from.length - 1, d = dr * g.n[0] + dz * g.n[1], w = i => Math.exp(-(((i / n - g.t) / .1) ** 2)), x = Math.min(n - 1e-6, g.t * n), i0 = Math.floor(x), norm = w(i0) * (1 - x + i0) + w(i0 + 1) * (x - i0);
  return g.from.map(([r, z, h], i) => { const u = w(i) / norm; if (S.mode === 'thick') { const e = g.side * d * u; return [i === n ? 0 : r + g.n[0] * d * u / 2, z + g.n[1] * d * u / 2, h + e]; } return g.t < .06 || g.t > .94 ? [i === n ? 0 : r + dr * u, z + dz * u, h] : [i === n ? 0 : r + g.n[0] * d * u, z + g.n[1] * d * u, h]; });
}
const canvas = $('bell'), local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let down = null;
canvas.onpointerdown = e => { if (down) return; const [x, y] = local(e), w = view.nearWall(x, y); audio(); canvas.setPointerCapture(e.pointerId); down = { id: e.pointerId, x, y, wall: w.dist < 30 && x > view.w / 2 - 8 ? w : null }; e.preventDefault(); };
canvas.onpointermove = e => {
  if (!down || e.pointerId !== down.id) return; const [x, y] = local(e); if (!grab) { if (!down.wall || Math.hypot(x - down.x, y - down.y) < 5) return; if (morph) return; grab = { ...down.wall, from: S.pts, last: 0, at: view.toSection(down.x, down.y) }; ghost = S.pts; view.hold = true; }
  const q = view.toSection(x, y), dr = q[0] - grab.at[0], dz = q[1] - grab.at[1]; let lo = 0, hi = 1, p = pull(grab, dr, dz), stop = false; if (!ok(p)) { stop = true; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (ok(pull(grab, dr * m, dz * m))) lo = m; else hi = m; } p = pull(grab, dr * lo, dz * lo); }
  say(stop ? 'That is as far as this wall can go and still be cast.' : S.mode === 'thick' ? 'Thicker walls ring higher and louder for longer.' : 'The sound is being worked out again as you drag.', stop); shape(p, { settle: false }); facts(); const now = performance.now(); if (now - grab.last > 1000) { if (!grab.last || amp(key(2, 1), now) < .3 * (S.sol?.modes.find(m => m.n === 2 && m.k === 1)?.last || 1) || now - grab.last > 1600) { grab.last = now; ring({ speed: .5 }); } }
};
canvas.onpointerup = canvas.onpointercancel = e => {
  if (!down || e.pointerId !== down.id) return; const d = down; down = null;
  if (grab) { S.undo.push({ pts: grab.from, D: S.D, asked: S.asked }); $('undo').disabled = false; grab = null; ghost = null; S.after = () => ring(); shape(S.pts); say(S.asked ? 'Reshaped. The outlined tones are the ones you asked for.' : 'Reshaped. Tap a tone below to hear it alone.'); return; }
  if (e.type === 'pointercancel') return; const o = view.pickOutside(d.x, d.y); tap = { x: d.x, y: d.y, t: performance.now() }; ring(o ? { t: Math.min(.97, o.t), a: o.a } : {});
};
canvas.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ring(); } };
const setMode = m => { S.mode = m; $('bend').setAttribute('aria-checked', String(m === 'bend')); $('thick').setAttribute('aria-checked', String(m === 'thick')); say(m === 'bend' ? 'Drag the cut wall to bend it.' : 'Drag either face of the cut wall outwards to thicken it, inwards to thin it.'); };
$('bend').onclick = () => setMode('bend'); $('thick').onclick = () => setMode('thick');

// ---- moving from one bell to another, sounding all the way
let morph = null;
function go(pts, D, asked, done) {
  const from = S.pts, D0 = S.D, t0 = performance.now(), T = still.matches ? 1 : 1100; S.asked = asked; const me = morph = {}; ring({ speed: .6 });
  const step = () => { if (morph !== me) return; const u = Math.min(1, (performance.now() - t0) / T), e = u * u * (3 - 2 * u); S.D = D0 * (D / D0) ** e; $('size').value = sizeToSlider(S.D); if (u < 1) { const p = from.map((a, i) => a.map((v, k) => v + (pts[i][k] - v) * e)); if (foldMargin(p, 96) > .05) shape(p, { settle: false }); facts(); requestAnimationFrame(step); } else { morph = null; S.after = () => { ring(); done?.(); }; shape(pts); facts(); } }; step();
}
let designer = null, job = 0;
$('ask').onsubmit = e => {
  e.preventDefault(); audio(); let notes; try { notes = parseChord($('notes').value || $('notes').placeholder); } catch (x) { say(x.message + '.', true); return; } if (!$('notes').value) $('notes').value = $('notes').placeholder; $('notes').blur();
  if (designer) designer.terminate(); const me = ++job, names = notes.map(noteName).join(' '); say(`Looking for a bell that rings ${names}.`); $('find').disabled = true;
  designer = mk(m => { if (m.job !== me) return; if (m.type === 'try') { if (m.n > 1) say(`Looking for a bell that rings ${names}. Try ${m.n}.`); return; } $('find').disabled = false; const r = m.r; if (!r) { say('No bell found. Try other notes.', true); return; }
    const k = r.asked[1] !== null ? 1 : r.asked.findIndex(x => x !== null), D = r.f[k] / midiToHz(r.asked[k]), kg = massOf(mesh(r.pts, D), 8700); S.undo.push({ pts: S.pts, D: S.D, asked: S.asked }); $('undo').disabled = false; if (S.solo !== null) { S.solo = null; cardEls.forEach(c => c.b.setAttribute('aria-pressed', 'false')); }
    go(r.pts, D, r.asked, () => say(r.off > 5 ? `Not quite found: the closest bell is ${r.off.toFixed(0)} cents off.` : kg > 9e4 ? `This rings ${names}, but it is heavier than any bell people ring today.` : `This bell rings ${names}. The outlined tones are yours; a bell always adds others.`, r.off > 5)); });
  designer.postMessage({ type: 'design', job: me, places: placements(notes) });
};
for (const c of ['C4 E G', 'A3 C E', 'C4 E♭ G♭', 'D4 G A', 'C4 F♯ B']) { const b = document.createElement('button'); b.type = 'button'; b.textContent = c; b.onclick = () => { $('notes').value = c; $('ask').requestSubmit(); }; $('chips').append(b); }
$('undo').onclick = () => { const u = S.undo.pop(); if (!u) return; $('undo').disabled = !S.undo.length; audio(); go(u.pts, u.D, u.asked, () => say('Back to the bell before.')); };

// ---- sliders
const DMIN = .12, DMAX = 3, sizeToSlider = D => 1000 * Math.log(D / DMIN) / Math.log(DMAX / DMIN); $('size').value = sizeToSlider(S.D);
$('size').oninput = () => { morph = null; S.D = DMIN * (DMAX / DMIN) ** ($('size').value / 1000); tune(); cards(); facts(); wake(); }; $('size').onchange = () => ring();
const softToSlider = s => 1000 * Math.log(s / .001) / Math.log(1000), hardText = () => { $('hardOut').textContent = clap.find(([m]) => S.soft < m)[1]; }; clap[1][1] = 'soft'; clap[0][1] = 'very soft'; $('hard').value = softToSlider(S.soft);
$('hard').oninput = () => { S.soft = .001 * 1000 ** ($('hard').value / 1000); hardText(); }; $('hard').onchange = () => ring();
new ResizeObserver(() => { view.resize(); view.snap = true; view.setShape(S.pts); wake(); }).observe($('stage'));
hardText(); shape(S.pts); facts();

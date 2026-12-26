import { Nave, GLASS } from './nave.js';
import { Stage } from './stage.js';
import { toll } from '../core/peal.js';
import { startSynth, how } from '../app/host.js';
const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], D = window.STORY_DATA, CHURCH = window.CHURCH_DATA, still = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = x => (x = clamp(x), x * x * (3 - 2 * x)), mix = (a, b, u) => a + (b - a) * u;
const INK = '#efe4cf', TONE = GLASS.map((_, i) => getComputedStyle(document.documentElement).getPropertyValue('--' + D.five[i].name).trim()), RATIO = { 1: 0, 2: 1, 3: 2.828, 4: 5.423 };
// ---------------------------------------------------------------- the notes
const list = $('.tones'); D.five.forEach((t, i) => { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.dataset.play = 'tone:' + i; b.style.setProperty('--c', TONE[i]); b.append(t.name[0].toUpperCase() + t.name.slice(1)); s.textContent = `${t.n} waves`; b.append(s); li.append(b); list.append(li); });
// ---------------------------------------------------------------- sound: the bell through the same synthesiser as the workshop, in a made-up church
let ctx = null, node = null, ready = null, on = false, slot = 0; const FULL = toll(CHURCH, 69, { rate: 48000, speed: 1 }), five = CHURCH.five.map((_, i) => FULL.tones.findIndex(t => t[0] === i)), levels = [0, 0, 0, 0, 0], ringing = [];
function church(ctx) { const s = 3.4, n = Math.round(s * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate, a = .5 * Math.exp(-t * .9) + .04; y += a * ((Math.random() * 2 - 1) - y); x[i] = t < .018 ? 0 : y * Math.exp(-2.1 * t) * Math.min(1, (t - .018) * 30); } } const v = ctx.createConvolver(); v.buffer = b; return v; }
function sound(want = true) {
  on = want; $('#sound').setAttribute('aria-pressed', on); $('#soundSays').textContent = on ? 'Sound on' : 'Sound off'; if (!on) { node?.port.postMessage({ hush: { slots: null, when: 0, rate: 14 } }); return Promise.resolve(); } if (ctx) { ctx.resume(); return ready; }
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); ctx.resume(); return ready = startSynth(ctx, SYNTH_MAIN).then(n => { node = n; const wet = ctx.createGain(), room = church(ctx), out = window.story.out = ctx.createGain(); wet.gain.value = .3; out.gain.value = .8; node.connect(out); node.connect(room).connect(wet).connect(out); out.connect(ctx.destination); }).catch(() => { $('#soundSays').textContent = 'No sound here'; });
}
const send = (tones, force) => { if (!on || !node) return; const s = ++slot, when = ctx.currentTime + .012; node.port.postMessage({ hush: { slots: null, when, rate: 5 } }); node.port.postMessage({ toll: { slot: s, force, tones: tones.map(([i, ...t]) => [s * 64 + i, ...t]), when: when + .004 } }); };
/** One clean tone that starts softly. */
const pure = (f, loud, rate) => send([[0, f, rate, 0, loud, 2 * Math.PI * f * ctx.sampleRate]], new Float32Array([1]));
let blow = null; const bellTones = only => { const v = blow && blow.rate === ctx.sampleRate ? blow : (blow = { rate: ctx.sampleRate, ...toll(CHURCH, 69, { rate: ctx.sampleRate, speed: 1 }) }), g = .62 / v.loud; return only === undefined ? [v.tones.map(([i, f, r, a, b, p]) => [i, f, r, a * g, b * g, p]), v.force] : [v.tones.filter(t => t[0] === only).map(([i, f, r, a, b, p]) => { const amp = v.amps[five[only]], k = [.3, .26, .22, .2, .16][only] / amp; return [i, f, r, a * k, b * k, p]; }), v.force]; };
// ---------------------------------------------------------------- what is on stage, beat by beat
const col = c => new THREE.Color(c), REST = { bend: 1, q: 2, p: Math.PI / 2, amp: 0, stack: 1, R: .42, tilt: 1, lines: 0, ghost: 0, cut: 1, metal: 1, heat: 0, yaw: 0, pitch: -.1, far: 1.02, light: 1, walk: 0, pins: 0, lift: 0, speed: 1, wave: 2, wob: 0, glow: 0, tint: col(INK), colour: col(INK), pin: col(INK) };
const line = { bend: 0, stack: 0, tilt: 0, lines: 1, metal: 0, pitch: 0, light: .36, pins: 1, ghost: .16, amp: .16, p: 0, q: .5, R: .2, far: 1.12 }, ring = { ...line, bend: 1, p: Math.PI / 2, q: 2, R: .42, amp: .075, pins: 1, far: 1.12 }, SHAPES = {
  hero: { yaw: -.35, pitch: -.13 }, apart: { metal: 0, lines: .85, light: .6, heat: .12, yaw: .1, pitch: -.16, walk: .08 }, string: { ...line, walk: .2 }, join: { ...ring, q: 2, amp: .05, light: .34, walk: .3 }, fit: { ...ring, light: .3, walk: .38 }, arith: { ...ring, light: .34, walk: .48 },
  stack: { metal: 0, lines: .9, light: .55, amp: .05, q: 2, pitch: -.16, walk: .6, yaw: .5 }, pour: { lines: .25, light: .85, heat: 1, walk: .74, yaw: .8, pitch: -.1 }, again: { light: 1, walk: .88, yaw: 1.05, pitch: -.14, q: 2 }, end: { light: 1.05, walk: 1, yaw: 1.3, pitch: -.06 } };
const beats = $$('section').map(el => ({ el, name: el.dataset.beat, say: el.querySelector('.say'), to: { ...REST, ...SHAPES[el.dataset.beat] } })), byName = Object.fromEntries(beats.map(b => [b.name, b])), pick = { string: 1, ring: 2, tone: -1 }; let user = null, active = null, W = 0, H = 0;
const layout = () => { W = innerWidth; H = innerHeight; for (const b of beats) { b.top = b.el.offsetTop; b.span = b.el.offsetHeight - H; b.to.room = Math.min(H * .62, b.say.firstElementChild.offsetTop); } };
/** The state a beat asks for when the reader is u (0..1) of the way through it. */
function inside(b, u) {
  const s = { ...b.to }; s.colour = b.to.colour; s.pin = b.to.pin;
  if (b.name === 'string') { const k = pick.string; s.q = k / 2; s.amp = .17 / Math.sqrt(k); s.speed = k; }
  if (b.name === 'fit') { const v = user ?? (u < .3 ? 2 : u < .72 ? mix(2, 3, ease((u - .3) / .42)) : 3), off = Math.abs(v - Math.round(v)); s.q = v; s.amp = .1 / Math.sqrt(v / 2); s.speed = 1; s.off = off; s.pin = col(off < .03 ? INK : '#ff5c55'); s.hold = off > .03; if (s.hold) s.ghost = .03; }
  if (b.name === 'arith') { const k = pick.ring; s.q = k; s.amp = .13 / k ** .9; s.speed = RATIO[k]; s.colour = col(TONE[{ 2: 0, 3: 2, 4: 4 }[k]]); s.pins = 0; }
  if (b.name === 'pour') { s.metal = still ? 1 : ease(u * 1.35); s.heat = 1 - ease((u - .74) * 5); s.lines = mix(.9, .0, ease(u * 1.6 - .5)); s.amp = 0; }
  if (b.name === 'apart') { const o = ease(u * 1.5); s.metal = still ? 0 : 1 - o; s.heat = .9 * (1 - o); }
  if (b.name === 'again' && pick.tone >= 0) { const t = D.five[pick.tone]; s.wave = t.n; s.wob = .03; s.glow = .9; s.speed = t.f / D.five[0].f; s.tint = col(TONE[pick.tone]); s.light = .8; }
  return s;
}
const blend = (a, b, u) => { const o = {}; for (const k in a) o[k] = typeof a[k] === 'number' ? mix(a[k], b[k] ?? a[k], u) : a[k]?.isColor ? a[k].clone().lerp(b[k], u) : u < .5 ? a[k] : b[k]; return o; };
function wanted(y) {
  let i = 0; while (i < beats.length - 1 && y >= beats[i + 1].top - H * .5) i++; const b = beats[i], hold = b.span, u = clamp((y - b.top) / Math.max(1, hold)); active = b;
  // each beat owns the stage while its text stands still; between two of them the object changes as one text leaves and the next arrives
  const next = beats[i + 1], prev = beats[i - 1], after = y - (b.top + hold), before = b.top - y; if (after > 0 && next) return blend(inside(b, 1), inside(next, 0), ease(after / H)); if (before > 0 && prev) return blend(inside(prev, 1), inside(b, 0), ease(1 - before / H)); return inside(b, u);
}
// ---------------------------------------------------------------- playing
const swing = { a: 0, v: 0 }, hits = { t: -99, kind: '' }, says = { string: ['One piece: the lowest note a string has.', 'Two halves: twice as fast, one octave up.', 'Three thirds: three times as fast.'], tone: ['Hum: the deep one that is left at the end.', 'Prime: an octave above the hum, close to the note you would sing back.', 'Tierce: the minor third that gives bells their melancholy.', 'Quint: a fifth above the prime.', 'Nominal: bright, loud and first to fade.'] };
const mark = () => { for (const b of $$('[data-play]')) { const [k, v] = b.dataset.play.split(':'); b.setAttribute('aria-current', k === 'string' ? +v === pick.string : k === 'ring' ? +v === pick.ring : k === 'tone' ? +v === pick.tone : false); } }; mark();
function play(what, quiet = false) {
  const [kind, v] = what.split(':'), n = +v; hits.t = performance.now() / 1000; hits.kind = kind; ringing.length = 0;
  if (kind === 'bell') { pick.tone = -1; swing.v += .55; for (const i of [0, 1, 2, 3, 4]) ringing.push([i, FULL.tones[five[i]][2], 1]); } if (kind === 'tone') { pick.tone = n; ringing.push([n, FULL.tones[five[n]][2] * .8, 1.25]); $('#toneSays').textContent = says.tone[n]; } if (kind === 'string') pick.string = n; if (kind === 'ring') { pick.ring = n; ringing.push([{ 2: 0, 3: 2, 4: 4 }[n], .9, 1]); } mark(); if (quiet && !on) return;
  const go = () => { if (!node) return; if (kind === 'bell') send(...bellTones()); if (kind === 'tone') send(...bellTones(n)); if (kind === 'string') pure(220 * n, .3 / Math.sqrt(n), 1.1); if (kind === 'ring') pure(220 * RATIO[n], .3 / n ** .6, .9); }; if (on && node) go(); else sound().then(go);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-play]'); if (b) { play(b.dataset.play); return; } if (e.target.closest('button, a, input, label, summary, details, header')) return; if (near(e)) poke(); });
$('#strike').addEventListener('click', () => play('bell')); $('#sound').addEventListener('click', () => sound(!on)); $('#waves').addEventListener('input', e => { user = +e.target.value; const r = Math.round(user); if (Math.abs(user - r) < .06) user = r; });
const near = e => { const c = stage?.centre; return c && Math.hypot(e.clientX - c[0], e.clientY - c[1]) < c[2] * 1.05; }, poke = () => play(active.name === 'string' ? 'string:' + pick.string : active.name === 'arith' ? 'ring:' + pick.ring : active.name === 'fit' || active.name === 'join' ? 'ring:' + Math.round(now?.q || 2) : 'bell');
const look = [0, 0], aim = [0, 0]; addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; aim[0] = e.clientX / W * 2 - 1; aim[1] = 1 - e.clientY / H * 2; document.body.style.cursor = near(e) && !e.target.closest('button, a, input, summary') ? 'pointer' : ''; });
// ---------------------------------------------------------------- the frame
let renderer = null, nave = null, stage = null, now = null, seen = '', clock = 0, last = 0, phase = 0, dirty = true;
function words(y) { for (const b of beats) { const d = b.top - y, past = y - b.top - b.span, o = d > 0 ? 1 - ease((d / H - .25) / .45) : past > 0 ? 1 - ease((past / H - .1) / .45) : 1; b.say.style.opacity = o.toFixed(3); b.say.style.visibility = o < .02 ? 'hidden' : ''; } }
const fits = v => { const r = Math.round(v), off = Math.abs(v - r); $('#count').textContent = off < .005 ? r : v.toFixed(1); const p = $('#fitSays'); p.classList.toggle('miss', off > .03); p.textContent = off > .03 ? 'The ends miss each other: it doesn’t fit.' : `${['', '', 'Two', 'Three', 'Four'][r]} waves: it fits.`; if (document.activeElement !== $('#waves') || user === null) $('#waves').value = v; };
function frame(ms) {
  requestAnimationFrame(frame); const t = ms / 1000, dt = Math.min(.05, t - last || .016); last = t; clock += dt; const y = scrollY, want = wanted(y); words(y); if (active.name !== 'fit') user = null;
  if (seen !== active.name) { seen = active.name; if (active.name !== 'again') { pick.tone = -1; mark(); } }
  if (!now) now = want; else { const k = still ? 1 : 1 - Math.exp(-dt * 9), step = blend(now, want, k); step.hold = want.hold; step.off = want.off; now = step; } if (active.name === 'fit') fits(user ?? inside(active, clamp((y - active.top) / active.span)).q);
  const since = t - hits.t, kick = Math.exp(-since * 1.1); if (still) phase = 0; else if (want.hold) phase += (Math.round(phase / 2 / Math.PI) * 2 * Math.PI - phase) * (1 - Math.exp(-dt * 7)); else phase += dt * 2.4 * now.speed; const s = { ...now, t: phase, amp: now.amp * (.62 + .75 * kick) }; if (still) s.t = 0; s.wave = Math.round(want.wave); s.wall = D.five[pick.tone >= 0 ? pick.tone : 0].u; s.wob *= .35 + .65 * kick; s.glow *= .4 + .6 * kick;
  if (stage && !stage.set) { stage.set = true; stage.move.array.set(D.five[0].u); stage.move.needsUpdate = true; }
  levels.fill(0); for (const [i, r, g] of ringing) levels[i] = g * Math.exp(-r * since * 1.1) * Math.min(1, since * 14); $$('.tones button').forEach((b, i) => b.style.setProperty('--lit', Math.min(1, levels[i]).toFixed(3)));
  swing.v += (-swing.a * 9 - swing.v * .55) * dt; swing.a += swing.v * dt; if (still) swing.a = 0; look[0] += (aim[0] - look[0]) * dt * 2; look[1] += (aim[1] - look[1]) * dt * 2; if (!renderer) return;
  s.yaw += (still ? 0 : clock * .05) + look[0] * .12; s.pitch += -look[1] * .035; s.lift = still ? 0 : Math.sin(clock * .7) * .006 * s.metal; nave.draw(levels, s.light, s.walk, still ? [0, 0] : look, still ? 0 : t); stage.update(s, t, swing.a * .22); stage.draw(renderer);
}
function size() { layout(); if (!renderer) return; const narrow = W <= 820; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H, false); nave.resize(W, H, narrow); stage.resize(W, H, narrow); }
function start() {
  try { renderer = new THREE.WebGLRenderer({ canvas: $('#stage'), antialias: true, powerPreference: 'high-performance' }); } catch { renderer = null; } if (renderer) { renderer.autoClear = false; renderer.localClippingEnabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; nave = new Nave(renderer); stage = new Stage(D, nave.surroundings()); }
  size(); addEventListener('resize', size); requestAnimationFrame(frame); window.story = { get now() { return now; }, get active() { return active?.name; }, levels, how, sound, beats, get ctx() { return ctx; }, get node() { return node; }, renderer };
}
(document.fonts?.load ? Promise.race([document.fonts.load('46px Marcellus'), new Promise(r => setTimeout(r, 1500))]) : Promise.resolve()).then(start);

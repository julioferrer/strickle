// The bell in its cathedral, as in the story: the same bronze, the same nave, drawn with the same code. This file places it beside the tool's panel, opens its wall, and turns screen points into places on the bell.
import { Nave } from '../story/nave.js';
import { Stage } from '../story/stage.js';
import { mesh, sample } from '../core/profile.js';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = x => (x = clamp(x), x * x * (3 - 2 * x)), mix = (a, b, u) => a + (b - a) * u, ROWS = 41, NODES = 29;
/** The five tones' colours, the same in the glass, the windows of the panel and the bronze. */
export const TONES = ['#6f9bff', '#35d6b8', '#ffc64b', '#ff6b6b', '#c795ff'];
const BASE = { bend: 1, q: 2, p: Math.PI / 2, amp: 0, stack: 1, R: .42, tilt: 1, lines: 0, ghost: 0, cut: 1, heat: 0, far: 1, pins: 0, lift: 0, face: 1, field: 0, round: 0, t: 0 };
export class HallView {
  /** region: the element whose box the bell should stand in. home: the angle round the bell that faces the reader. */
  constructor(canvas, region, pts, home, still) {
    let r; try { r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { throw new Error('This browser has no WebGL, which the drawing needs.'); }
    r.autoClear = false; r.localClippingEnabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; Object.assign(this, { r, canvas, region, home, still, open: false, room: 'make', strikeAt: home, turn: 0, o: 0, metal: 1, walk: .8, light: .8, k: 1, K: 1, grow: 1, phase: 0, swing: 0, spin: 0, look: [0, 0], aim: [0, 0], last: 0, lit: [], dirty: true });
    this.tints = TONES.map(c => new THREE.Color(c)); this.white = new THREE.Color('#efe4cf'); this.nave = new Nave(r); this.stage = new Stage(window.HALL_DATA, this.nave.surroundings(), pts); this.pt = new THREE.Vector3(); this.resize(); this.setShape(pts); this.k = this.K; this.stage.shape(pts, this.k); this.place();
  }
  resize() {
    const w = this.w = innerWidth, h = this.h = innerHeight, b = this.region.getBoundingClientRect(), narrow = w <= 820; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.r.setSize(w, h, false); this.nave.resize(w, h, narrow); this.stage.resize(w, h, narrow); this.box = [b.left, b.top, b.width, b.height];
    this.frame = [b.left + b.width / 2, b.top + b.height * .535, Math.max(60, Math.min(b.width * .8, b.height * .97) / 1.1)]; this.dirty = true;
  }
  /** grow: how large the bell is drawn for its real size, so that the size slider shows. */
  setShape(pts, grow = this.grow) { this.pts = pts; this.grow = grow; const g = this.g = mesh(pts, 1, 20, 1); let w = 0, lo = 9, hi = -9; for (let i = 0; i < g.R.length; i++) { w = Math.max(w, g.R[i]); lo = Math.min(lo, g.Z[i]); hi = Math.max(hi, g.Z[i]); } this.rim = w; this.lo = lo; this.hi = hi; this.K = Math.min(1, .52 / w, .86 / (hi - lo)) * grow; this.dirty = true; }
  state() { const o = ease(this.o), a = this.alone; return { ...BASE, frame: this.frame, colour: this.white, pin: this.white, metal: ease(this.metal), slice: o < .001 ? 2 : mix(.66, 0, o), cells: ease(this.o * 2 - 1), yaw: this.yaw(), pitch: mix(-.13, -.03, o) - this.look[1] * .035 * (1 - o), wave: a ? a.n : 2, wob: a && !this.still ? .009 * a.w : 0, glow: a ? .5 + .75 * a.w : 0, tint: a ? this.tints[a.i] : this.white, wall: a?.wall, t: this.phase }; }
  yaw() { return Math.PI + .06 + this.turn + this.look[0] * .1; }
  place() { this.stage.update(this.state(), 0, this.swing * .22 * (1 - this.o)); this.stage.cam.updateMatrixWorld(); }
  toScreen(r, z) { const v = this.pt.set(r * this.k, z * this.k - this.stage.half, 0).project(this.stage.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
  /** Screen point -> [r, z] on the plane of the cut. Both halves of the wall count as the same one. */
  toSection(x, y) { const c = this.stage.cam, v = this.pt.set(x / this.w * 2 - 1, 1 - y / this.h * 2, .5).unproject(c).sub(c.position), u = -c.position.z / v.z; return [Math.abs(c.position.x + v.x * u) / this.k, (c.position.y + v.y * u + this.stage.half) / this.k]; }
  side(x) { return x >= this.frame[0] ? 1 : -1; }
  /** Is this point on the bell, or close to it? */
  near(x, y) { const a = this.toScreen(this.rim, this.lo), b = this.toScreen(0, this.hi); return this.metal > .5 && Math.abs(x - this.frame[0]) < a[0] - this.frame[0] + 14 && y > b[1] - 60 && y < a[1] + 34; }
  /** Nearest place on the wall to a screen point: { t, dist (px), side: +1 outer / -1 inner }. */
  nearWall(x, y) { const X = this.frame[0] + Math.abs(x - this.frame[0]), px = this.toScreen(1, 0)[0] - this.toScreen(0, 0)[0]; let best = { dist: Infinity }; for (let i = 0; i <= 160; i++) { const t = i / 160, [r, z, h] = sample(this.pts, t), [a, b] = this.toScreen(r, z), m = Math.hypot(a - X, b - y), d = Math.max(0, m - h * px / 2); if (d < best.dist || (d === best.dist && m < best.mid)) best = { t, dist: d, mid: m }; } const q = Math.min(1, best.t + .01), p = Math.max(0, best.t - .01), a = sample(this.pts, p), b = sample(this.pts, q), m = sample(this.pts, best.t), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], [r, z] = this.toSection(x, y); return { ...best, n, side: (r - m[0]) * n[0] + (z - m[1]) * n[1] >= -m[2] / 2 ? 1 : -1 }; }
  /** Screen point on the outside of the bell -> { t, a (angle round the bell) } or null. */
  pickOutside(x, y) { let best = null, bd = 26 ** 2; const { g, k } = this, half = this.stage.half; for (let i = 0; i < ROWS; i++) for (let j = -14; j <= 14; j++) { const a = j / 14 * 1.35, r = g.R[3 * i] * k, v = this.pt.set(r * Math.sin(a), g.Z[3 * i] * k - half, r * Math.cos(a)).project(this.stage.cam), d = ((v.x + 1) / 2 * this.w - x) ** 2 + ((1 - v.y) / 2 * this.h - y) ** 2; if (d < bd) { bd = d; best = { t: i / (ROWS - 1), a: this.home + a }; } } return best; }
  /** One tone's movement, ready to draw: up the outside of the bell for the bronze, and piece by piece for the cut wall. */
  movement(m) { if (m.drawn?.for === this.g) return m.drawn; const { g } = this, n = g.R.length, flat = new Float32Array(2 * n); let top = 0, out = 0; for (let i = 0; i < n; i++) { flat[2 * i] = m.x[3 * i]; flat[2 * i + 1] = m.x[3 * i + 2]; top = Math.max(top, Math.hypot(flat[2 * i], flat[2 * i + 1])); } for (let i = 0; i < flat.length; i++) flat[i] /= top || 1; const wall = []; for (let q = 0; q < NODES; q++) { const z = mix(this.lo, this.hi, q / (NODES - 1)); let i = 1; while (i < ROWS - 1 && g.Z[3 * i] < z) i++; const a = g.Z[3 * i - 3], b = g.Z[3 * i], u = clamp((z - a) / (b - a || 1)); wall.push(mix(flat[6 * i - 6], flat[6 * i], u)); out = Math.max(out, Math.abs(wall[q])); } for (let q = 0; q < NODES; q++) wall[q] /= out || 1; return m.drawn = { for: g, flat, wall }; }
  knock(force = 1) { this.spin += .55 * force; }
  /** The carillon's bells. list: { side, x, y (screen point of the top), px (screen pixels to a mouth width), ready }. */
  hang(list) { const s = this.frame[2]; this.lit = list.map(() => ({ on: 0, a: 0, v: 0 })); this.list = list; this.stage.hang(list.map(b => ({ side: b.side, x: (b.x - this.frame[0]) / s, y: (this.frame[1] - b.y) / s, k: b.ready ? b.px / s : 0 }))); this.dirty = true; }
  flash(i) { const b = this.lit[i]; if (b) { b.on = 1; b.v += .5; } }
  /** One picture. levels: how loudly each of the five tones rings, 0..1. alone: { m, i, w } if one tone is heard by itself. Returns true while anything still moves. */
  draw(now, levels, alone) {
    const dt = Math.min(.05, (now - this.last) / 1000 || .016), k = this.still ? 1 : 1 - Math.exp(-dt * 9); this.last = now; let busy = false; const to = (key, v, eps = .002) => { const d = v - this[key]; if (Math.abs(d) < eps) this[key] = v; else { this[key] += d * k; busy = true; } }, peal = this.room === 'carillon';
    if (this.still) { this.o = this.open ? 1 : 0; this.metal = peal ? 0 : 1; } else for (const [key, v] of [['o', this.open ? 1 : 0], ['metal', peal ? 0 : 1]]) { const d = v - this[key]; if (d) { this[key] = Math.abs(d) < dt * 1.9 ? v : this[key] + Math.sign(d) * dt * 1.9; busy = true; } }
    to('walk', { make: .8, carillon: .34, atlas: .5 }[this.room] ?? .8); to('light', peal ? .62 : this.busy ? .5 : this.open ? .6 : .85); const was = this.k; to('k', this.K, 5e-4); if (was !== this.k) this.dirty = true;
    for (const i of [0, 1]) { const d = this.aim[i] - this.look[i]; if (Math.abs(d) > .004 && !this.still) { this.look[i] += d * Math.min(1, dt * 2.4); busy = true; } } this.spin += (-this.swing * 9 - this.spin * .7) * dt; this.swing += this.spin * dt; if (this.still) this.swing = this.spin = 0; else if (Math.abs(this.swing) + Math.abs(this.spin) > .004) busy = true;
    this.alone = null; if (alone) { const d = this.movement(alone.m); this.alone = { n: alone.m.n, i: alone.i, w: alone.w, wall: d.wall, flat: d.flat }; this.phase += dt * 2.6 * alone.speed; if (alone.w > .01) busy = true; }
    if (this.dirty) { this.stage.shape(this.pts, this.k); const H = this.stage.hot; H.uFoot.value = this.lo * this.k - this.stage.half; H.uRise.value = (this.hi - this.lo) * this.k; } this.place(); this.stage.hot.uAt.value = this.strikeAt - this.home - this.yaw();
    if (this.o > .4) { const a = this.alone, w = a ? .3 + .7 * a.w : 0, c = this.still ? 1 : Math.cos(this.phase); this.stage.pieces([a?.flat], [a ? w * c : 0, 0, 0, 0, 0], [a?.n ?? 0], .014 * (a?.w ?? 0), [a ? w * (.72 + .28 * Math.cos(2 * this.phase)) : 0, 0, 0, 0, 0]); }
    if (this.stage.hung) { this.stage.hung.visible = peal; const N = this.stage.now; this.lit.forEach((b, i) => { b.on *= Math.exp(-dt * 1.5); b.v += (-b.a * 14 - b.v * .9) * dt; b.a += b.v * dt; if (this.still) b.a = 0; if (b.on > .004 || Math.abs(b.a) + Math.abs(b.v) > .004) busy = true; N.array[2 * i] = b.on; N.array[2 * i + 1] = b.a * .5; }); N.needsUpdate = true; }
    this.dirty = false; this.nave.draw(levels, this.light, this.walk, this.look, this.still ? 0 : now / 1000); this.stage.draw(this.r); return busy;
  }
}

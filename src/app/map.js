import { clash } from '../core/export.js';
// Draws the Atlas: every place is a pair of notes, height = strangeness of the least strange bell that rings them. Below the diagonal the same two notes swap places, drawn as a reflection.
/** Places with a name: second tone, third tone, what they make, and how far the root of that chord lies from the main tone. Order = who gets a label first when they crowd. */
export const TOWNS = [[4, 7, 'major', 0], [3, 7, 'minor', 0], [7, 12, 'fifth and octave', 0, '5th'], [7, 16, 'major, wide', 0], [4, 11, 'major seventh', 0, 'maj7'], [0, 12, 'octave', 0], [5, 10, 'two fourths', 0, '4ths'], [7, 14, 'two fifths', 0, '5ths'], [4, 10, 'seventh', 0, '7'], [3, 10, 'minor seventh', 0, 'm7'], [5, 7, 'sus4', 0], [2, 7, 'sus2', 0], [3, 6, 'diminished', 0, 'dim'], [4, 8, 'augmented', 0, 'aug'], [3, 8, 'major', 8], [5, 9, 'major', 5], [4, 9, 'minor', 9], [5, 8, 'minor', 5], [-3, 4, 'minor', -3], [-4, 3, 'major', -4], [7, 15, 'minor, wide', 0], [12, 19, 'octave and twelfth', 0, '12th'], [12, 16, 'major, open', 0], [4, 19, 'major, very wide', 0], [3, 19, 'minor, very wide', 0], [2, 4, 'whole tones', 0], [1, 2, 'cluster', 0], [6, 12, 'tritone', 0]];
/** "A minor", "F♯ dim": the chord by name, given the main tone. `short` for the map. */
export const townName = (t, prime, root, short = false) => `${root(prime + t[3])} ${(short && t[4] || t[2])}`;
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), ramp = [[0, [118, 158, 134]], [.18, [160, 180, 140]], [.38, [206, 188, 132]], [.62, [193, 139, 86]], [.88, [150, 92, 66]], [1, [236, 230, 220]]], tint = v => { for (let i = 1; i < ramp.length; i++) if (v <= ramp[i][0]) return mixc(ramp[i - 1][1], ramp[i][1], (v - ramp[i - 1][0]) / (ramp[i][0] - ramp[i - 1][0])); return ramp.at(-1)[1]; };
/** Strangeness at the top of the colour scale. Few places are stranger. */
const TALL = 5.5;
export class AtlasMap {
  constructor(canvas, atlas) { this.c = canvas; this.a = atlas; this.g = canvas.getContext('2d'); this.fields(); this.cracks(); }
  fields() {                                                              // land (0..1) and height on the survey grid, both halves
    const { nx, ny, cells, X, Y, x0, y0, step } = this.a, N = nx * ny, land = this.land = new Float32Array(N), hi = this.hi = new Float32Array(N).fill(-1), mould = this.mould = new Float32Array(N);
    for (let k = 0; k < N; k++) { const x = X(k % nx), y = Y(Math.floor(k / nx)), a = Math.min(x, y), b = Math.max(x, y), id = Math.round((a - x0) / step) + Math.round((b - y0) / step) * nx; if (this.a.on(x, y) && this.a.good(id)) { land[k] = 1; hi[k] = (Math.max(0, cells[id][3]) / TALL) ** .7; mould[k] = clash(this.a.at(x, y).pts, 1, 40) > 0 ? 1 : 0; } }
    for (let p = 0; p < 6; p++) for (let k = 0; k < N; k++) if (hi[k] < 0) { const o = [k - 1, k + 1, k - nx, k + nx].filter(q => hi[q] >= 0); if (o.length) hi[k] = o.reduce((s, q) => s + hi[q], 0) / o.length; } this.base = 0; this.top = 1;
  }
  /** Smooth sampling (cubic B-spline), for the look of the relief only; the bells themselves are blended as surveyed. */
  smooth(F, u, v) { const { nx, ny } = this.a, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, w = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], A = w(a), B = w(b); let s = 0; for (let y = 0; y < 4; y++) { const o = Math.min(ny - 1, Math.max(0, j - 1 + y)) * nx; let r = 0; for (let x = 0; x < 4; x++) r += A[x] * F[o + Math.min(nx - 1, Math.max(0, i - 1 + x))]; s += B[y] * r; } return s; }
  /** Cracks as a soft mask, four samples to a survey square, so that they draw as lines and not as steps. */
  cracks() { const { nx, ny, x0, y0, step } = this.a, w = this.cw = 4 * (nx - 1), h = this.ch = 4 * (ny - 1), M = new Float32Array(w * h), O = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) M[i + j * w] = this.a.crack(x0 + (i + .5) * step / 4, y0 + (j + .5) * step / 4) ? 1 : 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) s += M[Math.min(w - 1, Math.max(0, i + a)) + Math.min(h - 1, Math.max(0, j + b)) * w] * (a ? 1 : 2) * (b ? 1 : 2) / 16; O[i + j * w] = s; } this.cm = O; }
  crack(u, v) { const w = this.cw, h = this.ch, x = Math.min(w - 1.001, Math.max(0, u * w - .5)), y = Math.min(h - 1.001, Math.max(0, v * h - .5)), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, k = i + j * w, m = this.cm; return Math.max(0, Math.min(1, (((m[k] * (1 - a) + m[k + 1] * a) * (1 - b) + (m[k + w] * (1 - a) + m[k + w + 1] * a) * b) - .3) / .1)); }
  bil(F, u, v) { const { nx, ny } = this.a, i = Math.min(nx - 2, Math.max(0, Math.floor(u))), j = Math.min(ny - 2, Math.max(0, Math.floor(v))), a = Math.min(1, Math.max(0, u - i)), b = Math.min(1, Math.max(0, v - j)), k = i + j * nx; return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + nx] * (1 - a) + F[k + nx + 1] * a) * b; }
  resize() { const r = this.c.getBoundingClientRect(); if (!r.width || (r.width === this.w && r.height === this.h)) return; this.w = r.width; this.h = r.height; this.d = Math.min(2, devicePixelRatio || 1); this.c.width = Math.round(r.width * this.d); this.c.height = Math.round(r.height * this.d); this.paint(); }
  px(x, y) { const { x0, x1, y0, y1 } = this.a; return [(x - x0) / (x1 - x0) * this.w, this.h - (y - y0) / (y1 - y0) * this.h]; }
  at(px, py) { const { x0, x1, y0, y1 } = this.a; return [x0 + px / this.w * (x1 - x0), y0 + (this.h - py) / this.h * (y1 - y0)]; }
  paint() {
    const W = this.c.width, H = this.c.height, { nx, ny } = this.a, im = this.g.createImageData(W, H), hf = new Float32Array(W * H), lf = new Float32Array(W * H), rng = this.top - this.base, { x0, x1, y0, y1 } = this.a;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / W * (nx - 1), v = (1 - y / H) * (ny - 1), k = y * W + x; hf[k] = (this.smooth(this.hi, u, v) - this.base) / rng; lf[k] = this.bil(this.land, u, v); }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = y * W + x, L = k - (x ? 1 : 0), R = k + (x < W - 1 ? 1 : 0), U = k - (y ? W : 0), D = k + (y < H - 1 ? W : 0), gx = hf[R] - hf[L], gy = hf[D] - hf[U]; let c;
      const px = x0 + x / W * (x1 - x0), py = y0 + (1 - y / H) * (y1 - y0), t = hf[k] / .1, fr = Math.abs(t - Math.round(t)), g = Math.hypot(gx, gy) / 2 / .1 + 1e-6, sh = Math.max(-.3, Math.min(.3, (gx + gy) * W * .05)), line = Math.max(0, 1 - fr / g / .8) * (Math.round(t) % 5 ? .14 : .32);
      if (lf[k] >= .5) { c = tint(hf[k]).map(v => v * (1 + sh) * (1 - line)); const f = this.crack(x / W, 1 - y / H); if (f) c = mixc(c, [38, 30, 28], .86 * f); } else c = [112, 145, 150];
      const sm = this.bil(this.mould, x / W * (nx - 1), (1 - y / H) * (ny - 1)), hatch = ((x + y) / this.d) % 7 < 1.1; if (sm > .5 && hatch) c = mixc(c, [60, 38, 30], .34); if (Math.abs(sm - .5) < .11 && lf[k] >= .5) c = mixc(c, [60, 38, 30], .55);
      const deep = px - py; if (deep > 0) { const rip = Math.max(0, Math.sin((px + py) * 9 + 5 * Math.sin(deep * 3.1)) - .55) * Math.max(.25, 1 - deep / 5); c = mixc(mixc(c, [104, 140, 146], .58), [226, 236, 234], rip * .3); }
      const shore = Math.abs(deep) / (x1 - x0) * W / 1.4; if (shore < 1.5) c = mixc(c, [21, 48, 43], .8 * Math.min(1, 1.5 - shore)); im.data.set([c[0], c[1], c[2], 255], 4 * k);
    }
    this.im = im;
  }
  /** you: [x, y] of the present bell; prime: MIDI of its main tone; label: number -> note name; root: the same without the octave; been: names of places already rung. */
  draw({ you, finger, prime, label, root, been }) {
    const { g, d } = this; if (!this.im) return; g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(this.im, 0, 0); g.setTransform(d, 0, 0, d, 0, 0); g.textBaseline = 'middle'; const halo = (t, x, y, size, col = '#15302b', w = 400) => { g.font = `${w} ${size}px Optima,Candara,"Noto Sans",sans-serif`; g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(235,240,232,.72)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
    const taken = you ? [this.px(...you)].map(([a, b]) => [a - 12, b - 12, a + 12, b + 12]) : [], hit = (r, from = 0) => r[0] < 2 || r[2] > this.w - 2 || taken.some((q, i) => i >= from && r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    if (prime !== undefined) { const { x0, x1, y0, y1 } = this.a; for (let j = Math.ceil(y0) + 2; j < y1; j += 3) { const b = this.px(x0, j)[1]; taken.push([0, b - 7, 24, b + 7]); } for (let i = Math.ceil(x0) + 1; i < x1; i += 2) { const [a] = this.px(i, y0); taken.push([a - 13, this.h - 17, a + 13, this.h]); } }
    this.seen ??= TOWNS.filter(t => this.a.at(t[0], t[1])); const dot = ([a, b], done) => { g.beginPath(); g.arc(a, b, 3, 0, 7); g.fillStyle = done ? '#a9591c' : '#eef3ef'; g.fill(); g.lineWidth = 1.3; g.strokeStyle = '#15302b'; g.stroke(); };
    g.font = '400 13px Optima,Candara,"Noto Sans",sans-serif'; for (const town of this.seen) {      // a place appears only if its name fits
      const t = townName(town, prime ?? 69, root, true), [a, b] = this.px(town[0], town[1]), w = g.measureText(t).width, spot = [a - 4, b - 4, a + 4, b + 4]; if (hit(spot, you ? 1 : 0)) continue;
      for (const [al, dx, dy] of [['left', 7, 0], ['right', -7, 0], ['center', 0, -13], ['center', 0, 13]]) { const l = al === 'left' ? a + dx : al === 'right' ? a + dx - w : a - w / 2, r = [l - 2, b + dy - 7, l + w + 2, b + dy + 7]; if (hit(r)) continue; taken.push(r, spot); g.textAlign = al; halo(t, a + dx, b + dy, 13); dot([a, b], been?.has(town.join())); break; }
    }
    if (prime !== undefined) { const { x0, x1, y0, y1 } = this.a; g.textAlign = 'center'; for (let i = Math.ceil(x0) + 1; i < x1; i += 2) { const [a] = this.px(i, y0); halo(label(prime + i), a, this.h - 9, 12, '#24453f'); } g.textAlign = 'left'; for (let j = Math.ceil(y0) + 2; j < y1; j += 3) halo(label(prime + j), 4, this.px(x0, j)[1], 12, '#24453f'); }
    if (finger) { const [a, b] = this.px(...finger); g.beginPath(); g.arc(a, b, 17, 0, 7); g.lineWidth = 1.5; g.strokeStyle = '#8c2f1b'; g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]); }
    if (you) { const [a, b] = this.px(...you), x = Math.max(7, Math.min(this.w - 7, a)), y = Math.max(7, Math.min(this.h - 7, b)); g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = '#a9591c'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#f6f3ea'; g.stroke(); g.lineWidth = 1; g.strokeStyle = '#15302b'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.stroke(); }
  }
}

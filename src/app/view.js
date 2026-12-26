// Draws the bell the way founders draw one: the left half from outside, the front right quarter cut away so the wall shows in section.
// x right, y towards you, z up. We look slightly up into the mouth: screen height = z cos(TILT) + y sin(TILT).
import { mesh, sample } from '../core/profile.js';
const TILT = 13 * Math.PI / 180, CT = Math.cos(TILT), ST = Math.sin(TILT), ROWS = 41, COLS = 91, A0 = Math.PI / 2, A1 = 2 * Math.PI;
const VS = `attribute vec3 p,n;attribute vec2 m;attribute vec3 k;uniform vec4 v;uniform vec2 o;varying vec3 N,P,K;varying vec2 M;void main(){N=n;P=p;M=m;K=k;gl_Position=vec4((p.x*v.x+o.x),((p.z*${CT.toFixed(5)}+p.y*${ST.toFixed(5)})*v.y+o.y),(-p.y*${CT.toFixed(5)}+p.z*${ST.toFixed(5)})*.5,1.);}`;
const FS = `precision highp float;varying vec3 N,P,K;varying vec2 M;uniform float glow,alone,turn;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec3 n=normalize(N);
 if(M.x>1.5){float s=.5+.5*sin((P.x+P.z)*420.);vec3 c=mix(vec3(.86,.58,.33),vec3(.95,.72,.47),s*.55+.2*ns(P*60.));gl_FragColor=vec4(c+glow*vec3(.12,.07,.02),1.);return;}
 vec3 V=vec3(0.,${CT.toFixed(4)},${(-ST).toFixed(4)});if(dot(n,V)<0.)n=-n;
 vec3 L=normalize(vec3(-.55,.62,.62));float d=max(dot(n,L),0.),sky=.5+.5*n.z,sp=pow(max(dot(n,normalize(L+V)),0.),38.);
 vec3 Q=vec3(cos(turn)*P.x+sin(turn)*P.y,cos(turn)*P.y-sin(turn)*P.x,P.z);float ang=atan(Q.y,Q.x),streak=ns(vec3(ang*16.,3.,P.z*2.2))*.6+ns(vec3(ang*47.,9.,P.z*5.))*.4,blot=ns(Q*7.)*.5+ns(Q*23.)*.3+ns(Q*80.)*.2;
 float ring=.5+.5*sin(P.z*330.);
 vec3 bronze=mix(vec3(.20,.135,.08),vec3(.30,.20,.115),blot),verd=mix(vec3(.17,.34,.30),vec3(.30,.50,.44),blot);
 float w=smoothstep(.34,.74,.55*streak+.45*blot+.22*n.z-.02*ring);
 vec3 c=M.x<.5?mix(bronze,verd,w*.85):mix(vec3(.23,.165,.11),vec3(.20,.27,.235),blot);
 c*=M.x<.5?(.30+.36*sky+.95*d):(.42+.40*sky+.75*d);c+=sp*vec3(.95,.82,.6)*(M.x<.5?.30*(1.-.6*w):.12);c+=glow*(1.-.8*alone)*vec3(.10,.06,.02);
 if(alone>0.){float still=1.-smoothstep(.55,1.,min(abs(K.x),abs(K.y))/.011);c=mix(c,mix(c*.62,c*1.1+vec3(.05,.04,.02),K.z),alone);c=mix(c,vec3(.93,.96,.93),still*alone*.9);}
 gl_FragColor=vec4(pow(c,vec3(.82)),1.);}`;
export class BellView {
  constructor(canvas) {
    this.canvas = canvas; const gl = this.gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }); if (!gl) throw new Error('This browser has no WebGL, which the drawing needs.');
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }, pr = this.pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    this.loc = { p: gl.getAttribLocation(pr, 'p'), n: gl.getAttribLocation(pr, 'n'), m: gl.getAttribLocation(pr, 'm'), v: gl.getUniformLocation(pr, 'v'), o: gl.getUniformLocation(pr, 'o'), glow: gl.getUniformLocation(pr, 'glow'), alone: gl.getUniformLocation(pr, 'alone'), turn: gl.getUniformLocation(pr, 'turn'), k: gl.getAttribLocation(pr, 'k') };
    const G = ROWS * COLS, V = this.count = 2 * G + 2 * ROWS + 2 * COLS; this.pos = new Float32Array(3 * V); this.nor = new Float32Array(3 * V); this.kin = new Float32Array(3 * V).fill(9); this.kinOf = null; const mat = new Float32Array(2 * V), ix = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) { mat[2 * (s * G + i * COLS + j)] = s; if (i + 1 < ROWS && j + 1 < COLS) { const a = s * G + i * COLS + j; ix.push(a, a + 1, a + COLS, a + 1, a + COLS + 1, a + COLS); } }
    for (let i = 0; i < 2 * ROWS; i++) mat[2 * (2 * G + i)] = 2; for (let i = 0; i + 1 < ROWS; i++) { const a = 2 * G + 2 * i; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const l = 2 * G + 2 * ROWS; for (let j = 0; j < 2 * COLS; j++) mat[2 * (l + j)] = 1; for (let j = 0; j + 1 < COLS; j++) { const a = l + 2 * j; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.nIx = ix.length; const buf = (t, d, u) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, u); return b; }; this.bp = buf(gl.ARRAY_BUFFER, this.pos, gl.DYNAMIC_DRAW); this.bn = buf(gl.ARRAY_BUFFER, this.nor, gl.DYNAMIC_DRAW); this.bk = buf(gl.ARRAY_BUFFER, this.kin, gl.DYNAMIC_DRAW); this.bm = buf(gl.ARRAY_BUFFER, mat, gl.STATIC_DRAW); this.bi = buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST); this.wob = []; this.strikeAt = Math.PI * .75; this.resize();
  }
  resize() { const r = this.canvas.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); this.w = r.width; this.h = r.height; this.canvas.width = Math.round(r.width * d); this.canvas.height = Math.round(r.height * d); this.gl.viewport(0, 0, this.canvas.width, this.canvas.height); }
  /** Fit: the drawing keeps a steady scale unless the bell would leave the frame. */
  setShape(pts) { this.pts = pts; const g = this.g = mesh(pts, 1, 20, 1); let w = 0, lo = 9, hi = -9; for (let i = 0; i < g.R.length; i++) { w = Math.max(w, g.R[i]); lo = Math.min(lo, g.Z[i]); hi = Math.max(hi, g.Z[i]); } this.rim = w; this.lo = lo; this.hi = hi; const S = Math.min((this.w - 28) / (2 * Math.max(w, .5)), (this.h - 26) / (Math.max(hi - lo, .7) * CT + 2 * w * ST)), t = { S, cy: (hi + lo) / 2 * CT }; this.fit = this.fit && !this.snap ? { S: this.fit.S + (t.S - this.fit.S) * .2, cy: this.fit.cy + (t.cy - this.fit.cy) * .2 } : t; this.snap = false; }
  toScreen(r, z, y = 0) { return [this.w / 2 + r * this.fit.S, this.h / 2 - (z * CT + y * ST - this.fit.cy) * this.fit.S]; }
  /** Screen point -> [r, z] on the plane of the cut. */
  toSection(x, y) { return [(x - this.w / 2) / this.fit.S, ((this.h / 2 - y) / this.fit.S + this.fit.cy) / CT]; }
  /** Nearest place on the wall to a screen point: { t, dist (px), side: +1 outer / -1 inner }. */
  nearWall(x, y) { let best = { dist: Infinity }; for (let i = 0; i <= 160; i++) { const t = i / 160, [r, z, h] = sample(this.pts, t), [a, b] = this.toScreen(r, z), d = Math.max(0, Math.hypot(a - x, b - y) - h * this.fit.S / 2); if (d < best.dist || (d === best.dist && Math.hypot(a - x, b - y) < best.mid)) best = { t, dist: d, mid: Math.hypot(a - x, b - y) }; } const q = Math.min(1, best.t + .01), p = Math.max(0, best.t - .01), a = sample(this.pts, p), b = sample(this.pts, q), m = sample(this.pts, best.t), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], [r, z] = this.toSection(x, y); return { ...best, n, side: (r - m[0]) * n[0] + (z - m[1]) * n[1] >= -m[2] / 2 ? 1 : -1 }; }
  /** Screen point on the outside of the bell -> { t, a (angle round the bell) } or null. */
  pickOutside(x, y) { let best = null, bd = 18 ** 2; for (let i = 0; i < ROWS; i++) for (let j = 0; j <= 24; j++) { const a = A0 + (Math.PI * 1.02 - A0) * j / 24, r = this.g.R[3 * i], [u, v] = this.toScreen(r * Math.cos(a), this.g.Z[3 * i], r * Math.sin(a)), d = (u - x) ** 2 + (v - y) ** 2; if (d < bd) { bd = d; best = { t: i / (ROWS - 1), a, x: u, y: v }; } } return best; }
  /** Where one tone leaves the wall still. For each point: distance (in mouth widths) to the nearest still line up the bell and round it, and how much it moves, 0 to 1. */
  still(m) {
    const { g, kin } = this, G = ROWS * COLS, S = [0, 2].map(s => Array.from({ length: ROWS }, (_, i) => { const a = 3 * i + s, p = 3 * Math.max(0, i - 1) + s, q = 3 * Math.min(ROWS - 1, i + 1) + s, dr = g.R[q] - g.R[p], dz = g.Z[q] - g.Z[p], l = Math.hypot(dr, dz) || 1; return (m.x[3 * a] * dz - m.x[3 * a + 2] * dr) / l; }));
    S.forEach((u, s) => {
      const id = i => 3 * i + 2 * s, len = [0]; for (let i = 1; i < ROWS; i++) len.push(len[i - 1] + Math.hypot(g.R[id(i)] - g.R[id(i - 1)], g.Z[id(i)] - g.Z[id(i - 1)])); const top = Math.max(...u.map(Math.abs)) || 1, rings = []; for (let i = 1; i < ROWS - 3; i++) if (u[i] * u[i - 1] < 0 && Math.max(Math.abs(u[i]), Math.abs(u[i - 1])) > .004 * top) rings.push(len[i - 1] + (len[i] - len[i - 1]) * u[i - 1] / (u[i - 1] - u[i]));
      for (let i = 0; i < ROWS; i++) { let d = 9; for (const r of rings) d = Math.min(d, Math.abs(len[i] - r)); if (rings.filter(r => r < len[i]).length % 2) d = -d;   // the sign turns only at a still line, so nothing false is drawn between two of them
        for (let j = 0; j < COLS; j++) { const a = A0 + (A1 - A0) * j / (COLS - 1), e = Math.cos(m.n * (a - this.strikeAt)) / m.n, k = 3 * (s * G + i * COLS + j), quiet = Math.abs(u[i]) < .02 * top && len[i] > .6 * len[ROWS - 1]; kin[k] = d; kin[k + 1] = quiet ? 9 : e * Math.max(.02, g.R[id(i)]); kin[k + 2] = Math.min(1, Math.abs(u[i]) / top * Math.abs(Math.cos(m.n * (a - this.strikeAt)))); } }
    }); this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.bk); this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, kin);
  }
  /** wob: [{ n, x (mode shape), q }], q already scaled for drawing. alone: the one tone being heard by itself, if any. */
  draw(wob, glow = 0, alone = null) {
    if (alone) this.still(alone);
    const { gl, pos, nor, g } = this, G = ROWS * COLS, TH = this.th ??= Array.from({ length: COLS }, (_, j) => A0 + (A1 - A0) * j / (COLS - 1)), C = TH.map(Math.cos), S = TH.map(Math.sin), tr = wob.map(w => [TH.map(a => Math.cos(w.n * (a - this.strikeAt))), TH.map(a => Math.sin(w.n * (a - this.strikeAt)))]);
    const put = (at, node, j) => { let r = g.R[node], z = g.Z[node], v = 0; for (let k = 0; k < wob.length; k++) { const w = wob[k], c = tr[k][0][j] * w.q, s = tr[k][1][j] * w.q; r += w.x[3 * node] * c; v += w.x[3 * node + 1] * s; z += w.x[3 * node + 2] * c; } pos[at] = r * C[j] - v * S[j]; pos[at + 1] = r * S[j] + v * C[j]; pos[at + 2] = z; };
    for (let s = 0; s < 2; s++) for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) put(3 * (s * G + i * COLS + j), 3 * i + 2 * s, j);
    for (let s = 0; s < 2; s++) for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) { const o = s * G, I = i === ROWS - 1 ? i - 1 : i, a = 3 * (o + Math.max(0, I - 1) * COLS + j), b = 3 * (o + Math.min(ROWS - 2, I + 1) * COLS + j), c = 3 * (o + I * COLS + Math.max(0, j - 1)), d = 3 * (o + I * COLS + Math.min(COLS - 1, j + 1)), ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[d] - pos[c], vy = pos[d + 1] - pos[c + 1], vz = pos[d + 2] - pos[c + 2], q = 3 * (o + i * COLS + j); if (i === ROWS - 1) { nor[q] = 0; nor[q + 1] = 0; nor[q + 2] = 1; } else { nor[q] = vy * uz - vz * uy; nor[q + 1] = vz * ux - vx * uz; nor[q + 2] = vx * uy - vy * ux; } }
    for (let i = 0; i < ROWS; i++) for (let s = 0; s < 2; s++) { const a = 3 * (2 * G + 2 * i + s), b = 3 * (s * G + i * COLS + COLS - 1); for (let q = 0; q < 3; q++) pos[a + q] = pos[b + q]; nor[a + 1] = 1; }
    for (let j = 0; j < COLS; j++) for (let s = 0; s < 2; s++) { const a = 3 * (2 * G + 2 * ROWS + 2 * j + s), b = 3 * (s * G + j); for (let q = 0; q < 3; q++) pos[a + q] = pos[b + q]; nor[a + 2] = -1; }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const at = (b, l, n, d) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); if (d) gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 0, 0); }; at(this.bp, this.loc.p, 3, pos); at(this.bn, this.loc.n, 3, nor); at(this.bm, this.loc.m, 2); at(this.bk, this.loc.k, 3); gl.uniform1f(this.loc.alone, alone ? 1 : 0); gl.uniform1f(this.loc.turn, this.turn || 0);
    const { S: K, cy } = this.fit; gl.uniform4f(this.loc.v, 2 * K / this.w, 2 * K / this.h, 0, 0); gl.uniform2f(this.loc.o, 0, -2 * K * cy / this.h); gl.uniform1f(this.loc.glow, glow); gl.drawElements(gl.TRIANGLES, this.nIx, gl.UNSIGNED_SHORT, 0);
  }
}

// Smooth 11-point profile approximating the (inferred) Taylor bell: our starting shape.
import { readFileSync, writeFileSync } from 'node:fs'; import { sample } from '../src/core/profile.js';
const T = JSON.parse(readFileSync(new URL('../data/validation/perrin-inferred.json', import.meta.url))), Dm = 2 * Math.max(...T.outer.map(p => p[0]));
const mid = T.inner.map((p, i) => { const q = T.outer[i]; return [(p[0] + q[0]) / 2 / Dm, (p[1] + q[1]) / 2 / Dm, Math.hypot(p[0] - q[0], p[1] - q[1]) / Dm]; });
const s = [0]; for (let i = 1; i < mid.length; i++) s.push(s[i - 1] + Math.hypot(mid[i][0] - mid[i - 1][0], mid[i][1] - mid[i - 1][1])); const Lm = s.at(-1);
const at = x => { x *= Lm; let i = 1; while (i < s.length - 1 && s[i] < x) i++; const u = (x - s[i - 1]) / (s[i] - s[i - 1]); return mid[i].map((v, k) => mid[i - 1][k] * (1 - u) + v * u); };
const K = 11, pts = Array.from({ length: K }, (_, i) => { const w = .03, c = i / (K - 1); let a = [0, 0, 0], n = 0; for (let d = -w; d <= w + 1e-9; d += w / 4) { const x = c + d; if (x < 0 || x > 1) continue; at(x).forEach((v, k) => a[k] += v); n++; } return i === 0 ? at(.006) : i === K - 1 ? at(1) : a.map(v => v / n); });
pts[K - 1][0] = 0; let e = 0; for (let i = 0; i <= 200; i++) { const p = sample(pts, i / 200); e = Math.max(e, Math.min(...mid.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))); }
console.log('points', JSON.stringify(pts.map(p => p.map(v => +v.toFixed(4))))); console.log('largest midline deviation, % of diameter', (100 * e).toFixed(2));

// Runs in web workers, or inside the page where workers are refused (see host.js); `self` is whichever it is. Everything is solved for a bell of mouth diameter 1 m; the page scales it to size.
import { BellSolver, BRONZE } from '../core/fem.js';
import { mesh } from '../core/profile.js';
import { designNotes, partialsFine, PARTIALS, UPPER } from '../core/design.js';
import { voice, render, wav } from '../core/ring.js';
import { bellModes, skinSurface, radiateMode } from '../core/voice.js';
const quick = new BellSolver(20, 1), MAIN = [...PARTIALS, ...UPPER], tick = () => new Promise(r => setTimeout(r)); let want = null, busy = false;
function solveQuick(pts) { const g = mesh(pts, 1, 20, 1), out = []; quick.assemble(g.R, g.Z, BRONZE); for (let n = 2; n <= 8; n++) quick.modes(n, 4, { shiftHz: 60, steps: 20, vectors: false }).forEach((m, k) => out.push([n, k, m.f])); return out; }
async function run() {
  if (busy) return; busy = true;
  while (want) {
    const job = want; want = null; let modes; const t0 = performance.now();
    try { modes = solveQuick(job.pts); } catch (e) { self.postMessage({ type: 'fail', gen: job.gen, why: e.message }); continue; }
    self.postMessage({ type: 'quick', gen: job.gen, sent: job.sent, modes, ms: performance.now() - t0 }); await tick(); if (want || !job.settle) continue;
    const { grid, modes: all } = bellModes(job.pts, 1, BRONZE, { ns: 20, nt: 1, nMin: 0, nMax: 30, fMax: job.fMax }); await tick(); if (want) continue;
    const fine = partialsFine(job.pts, 1, BRONZE, 7), fix = MAIN.map((p, i) => { const m = all.find(o => o.n === p.n && o.k === p.k); return [p.n, p.k, m ? fine[i] / m.f : 1]; });
    self.postMessage({ type: 'full', gen: job.gen, grid, modes: all, fix, ms: performance.now() - t0 });
  }
  busy = false;
}
self.onmessage = ({ data: m }) => {
  if (m.type === 'ping') self.postMessage({ type: 'pong' });
  if (m.type === 'shape') { want = m; run(); }
  if (m.type === 'rad') { const surf = skinSurface(m.grid, 2), r = radiateMode(surf, m.mode), g = r.at(5, 0); self.postMessage({ type: 'rad', gen: m.gen, id: m.id, rad: r.rate, gain: g }); }
  if (m.type === 'sound') { const w = wav(render(voice(m.pts, m.D, { softness: m.soft }), m.seconds), 48000); self.postMessage({ type: 'sound', bytes: w.bytes }, [w.bytes.buffer]); }
  if (m.type === 'design') { const r = designNotes(m.places, { onTry: n => self.postMessage({ type: 'try', job: m.job, n }) }); self.postMessage({ type: 'design', job: m.job, r: r && { pts: r.pts, f: r.f, asked: r.asked, off: r.off, tries: r.tries } }); }
};

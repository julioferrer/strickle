// Runs in web workers, or inside the page where workers are refused (see host.js); `self` is whichever it is. Everything is solved for a bell of mouth diameter 1 m; the page scales it to size.
import { BellSolver, BRONZE } from '../core/fem.js';
import { mesh } from '../core/profile.js';
import { designingNotes, partialsFine, PARTIALS, UPPER } from '../core/design.js';
import { voicing, fitting } from '../core/peal.js';
import { voice, render, wav, parted } from '../core/ring.js';
import { findingModes, skinSurface, radiateMode } from '../core/voice.js';
const quick = new BellSolver(20, 1), MAIN = [...PARTIALS, ...UPPER], tick = () => new Promise(r => setTimeout(r)), t1 = () => performance.now(); let want = null, busy = false;
/** Runs a pausing search. Inside the page (self.shared) it hands over every few milliseconds, else the sound would stall. */
async function through(g, stop = () => false) { let t = t1(); for (;;) { const s = g.next(); if (s.done) return s.value; if (stop()) return null; if (self.shared && t1() - t > 6) { await tick(); t = t1(); } } }
function solveQuick(pts) { const g = mesh(pts, 1, 20, 1), out = []; quick.assemble(g.R, g.Z, BRONZE); for (let n = 2; n <= 8; n++) quick.modes(n, 4, { shiftHz: 60, steps: 20, vectors: false }).forEach((m, k) => out.push([n, k, m.f])); return out; }
async function run() {
  if (busy) return; busy = true;
  while (want) {
    const job = want; want = null; let modes; const t0 = performance.now();
    try { modes = solveQuick(job.pts); } catch (e) { self.postMessage({ type: 'fail', gen: job.gen, why: e.message }); continue; }
    self.postMessage({ type: 'quick', gen: job.gen, sent: job.sent, modes, ms: performance.now() - t0 }); await tick(); if (want || !job.settle) continue;
    const got = await through(findingModes(mesh(job.pts, 1, 20, 1), BRONZE, { ns: 20, nt: 1, nMin: 0, nMax: 30, fMax: job.fMax }), () => want && self.shared); await tick(); if (want || !got) continue; const { grid, modes: all } = got;
    const fine = partialsFine(job.pts, 1, BRONZE, 7), fix = MAIN.map((p, i) => { const m = all.find(o => o.n === p.n && o.k === p.k); return [p.n, p.k, m ? fine[i] / m.f : 1]; });
    self.postMessage({ type: 'full', gen: job.gen, grid, modes: all, fix, ms: performance.now() - t0 });
  }
  busy = false;
}
self.onmessage = ({ data: m }) => {
  if (m.type === 'ping') self.postMessage({ type: 'pong' });
  if (m.type === 'shape') { want = m; run(); }
  if (m.type === 'rad') { const surf = skinSurface(m.grid, 2), r = radiateMode(surf, m.mode), g = r.at(5, 0); self.postMessage({ type: 'rad', gen: m.gen, id: m.id, rad: r.rate, gain: g }); }
  if (m.type === 'sound') { const w = wav(render(parted(voice(m.pts, m.D, { softness: m.soft }), new Map(m.pairs ?? [])), m.seconds), 48000); self.postMessage({ type: 'sound', bytes: w.bytes }, [w.bytes.buffer]); }
  if (m.type === 'voicing') through(voicing(m.pts)).then(v => self.postMessage({ type: 'cast', job: m.job, v }), e => self.postMessage({ type: 'cast', job: m.job, why: e.message }));
  if (m.type === 'fitting') through(fitting(m.x, m.y, m.q0)).then(r => { if (!r || r.worst > 10) throw new Error('no shape rings this chord closely enough'); return through(voicing(r.pts, { chord: true })); }).then(v => self.postMessage({ type: 'cast', job: m.job, v }), e => self.postMessage({ type: 'cast', job: m.job, why: e.message }));
  if (m.type === 'design') through(designingNotes(m.places, { onTry: n => self.postMessage({ type: 'try', job: m.job, n }) })).then(r => self.postMessage({ type: 'design', job: m.job, r: r && { pts: r.pts, f: r.f, asked: r.asked, off: r.off, tries: r.tries } }));
};

// Criterion C3: the 100 pre-registered targets. Runs across worker threads. Writes data/targets/results.json
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { readFileSync, writeFileSync } from 'node:fs'; import { cpus } from 'node:os';
import { design } from '../src/core/design.js';
const T = JSON.parse(readFileSync(new URL('../data/targets/random100.json', import.meta.url)));
if (!isMainThread) { parentPort.on('message', i => { const t0 = performance.now(), r = design(T[i], { starts: workerData.starts }); parentPort.postMessage({ i, target: T[i], worst: r.worst, cents: r.cents.map(x => +x.toFixed(2)), start: r.start, it: r.iterations, move: +r.move.toFixed(2), ms: Math.round(performance.now() - t0), pts: r.pts.map(p => p.map(x => +x.toFixed(5))) }); }); }
else {
  const starts = +(process.argv[2] ?? 6), W = Math.max(1, cpus().length - 3), out = []; let next = 0; const t0 = performance.now();
  await Promise.all(Array.from({ length: W }, () => new Promise(done => { const w = new Worker(new URL(import.meta.url), { workerData: { starts } }); const give = () => next < T.length ? w.postMessage(next++) : (w.terminate(), done()); w.on('message', m => { out.push(m); give(); }); w.on('error', e => { throw e; }); give(); })));
  out.sort((a, b) => a.i - b.i); const c = x => out.filter(o => o.worst <= x).length;
  console.log(`within 1 cent: ${c(1)}   5 cents: ${c(5)}   15 cents: ${c(15)}   50 cents: ${c(50)}   of ${out.length};  first start sufficed for ${out.filter(o => o.start === 0 && o.worst <= 1).length};  median ${out.map(o => o.ms).sort((a, b) => a - b)[50]} ms per design;  total ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  for (const o of [...out].sort((a, b) => b.worst - a.worst).slice(0, 15)) if (o.worst > 5) console.log('  miss', o.target.join(' '), ' errors', o.cents.join(' '), 'move', o.move);
  writeFileSync(new URL('../data/targets/results.json', import.meta.url), '[\n' + out.map(o => JSON.stringify(o)).join(',\n') + '\n]\n');
}

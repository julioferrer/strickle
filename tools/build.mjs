// npm run build -> dist/strickle.html: one file, no dependencies, no network. Modules become functions; workers and the audio code travel as text.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { resolve, dirname } from 'node:path'; import { packAtlas } from '../src/core/atlas.js';
export function bundle(entry) {
  const order = [], seen = new Map(), IMPORT = /^import \{([^}]*)\} from '([^']+)';?/gm, wanted = new Map();
  const visit = f => { if (seen.has(f)) return; const src = readFileSync(f, 'utf8'), deps = []; seen.set(f, null); for (const [, names, from] of src.matchAll(IMPORT)) { const t = resolve(dirname(f), from), ns = names.split(',').map(s => s.trim()).filter(Boolean); if (ns.some(n => / as /.test(n))) throw new Error('import renaming is not supported: ' + f); deps.push([t, ns]); if (!wanted.has(t)) wanted.set(t, new Set()); ns.forEach(n => wanted.get(t).add(n)); visit(t); } seen.set(f, { src, deps }); order.push(f); }; visit(entry);
  const id = f => 'm' + order.indexOf(f); let out = '"use strict";\n';
  for (const f of order) { const { src, deps } = seen.get(f), body = src.replace(IMPORT, '').replace(/^export (?=(async )?(const|let|function|class)\b)/gm, ''); if (/^(import|export) /m.test(body)) throw new Error('unsupported import or export in ' + f); out += `const ${id(f)} = (() => {\n${deps.map(([t, ns]) => `const { ${ns.join(', ')} } = ${id(t)};`).join('\n')}\n${body}\nreturn { ${[...(wanted.get(f) ?? [])].join(', ')} };\n})();\n`; }
  return out;
}
const at = p => new URL('../src/app/' + p, import.meta.url).pathname, text = s => JSON.stringify(s).replace(/<\//g, '<\\/').replace(/\u2028|\u2029/g, '');
const atlas = JSON.stringify(packAtlas(JSON.parse(readFileSync(new URL('../data/atlas/atlas.json', import.meta.url)))));
const js = `const ATLAS_DATA = ${atlas}, WORKER_SRC = ${text(bundle(at('worker.js')))}, SYNTH_SRC = ${text(readFileSync(at('synth.js'), 'utf8'))};\n${bundle(at('main.js')).replace(/<\/script/g, '<\\/script')}`;
const html = readFileSync(at('index.html'), 'utf8').replace('/*STYLE*/', () => readFileSync(at('style.css'), 'utf8')).replace('/*SCRIPT*/', () => js);
mkdirSync('dist', { recursive: true }); writeFileSync('dist/strickle.html', html); console.log(`dist/strickle.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);

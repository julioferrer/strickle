// SVG sheet of the 100 designed profiles. usage: contact_sheet.mjs out.svg
import { readFileSync, writeFileSync } from 'node:fs'; import { mesh } from '../src/core/profile.js';
const O = JSON.parse(readFileSync(new URL('../data/targets/results.json', import.meta.url))); let s = '';
O.forEach((o, i) => { const m = mesh(o.pts, 1, 60, 1), side = j => Array.from({ length: 121 }, (_, k) => [m.R[3 * k + j], m.Z[3 * k + j]]), P = [...side(0), ...side(2).reverse()], x = 60 + 115 * (i % 12), y = 100 + 112 * Math.floor(i / 12), d = sg => 'M' + P.map(p => `${(x + sg * 96 * p[0]).toFixed(1)} ${(y - 96 * p[1]).toFixed(1)}`).join('L') + 'Z'; s += `<path d="${d(1)}${d(-1)}" fill="#7a5a22"/>`; });
writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1020" viewBox="0 0 1400 1020"><rect width="1400" height="1020" fill="#fff"/>${s}</svg>`);

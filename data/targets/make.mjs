// 100 random five-partial targets for criterion C3. Semitones relative to the prime: [hum, 0, tierce, quint, nominal].
// Continuous (not snapped to notes), seed fixed. Tierce and quint are the lowest two 6-meridian modes, so they are sorted.
import { writeFileSync } from 'node:fs';
let s = 20261226; const u = (a, b) => a + (b - a) * ((s = s * 16807 % 2147483647) / 2147483647);
const t = Array.from({ length: 100 }, () => { const h = u(-14, -10), a = u(2, 6), b = u(5, 9), n = u(10, 14); return [h, 0, Math.min(a, b), Math.max(a, b), n].map(x => +x.toFixed(3)); });
writeFileSync(new URL('random100.json', import.meta.url), JSON.stringify(t).replaceAll('],', '],\n'));

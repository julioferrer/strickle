import { open, wait } from '../tools/browser.mjs';
const b = await open('file://' + process.cwd() + '/dist/strickle.html', { height: 740 }); const T = id => b.run(`document.getElementById('${id}').textContent`), outs = () => b.run('[...document.querySelectorAll("#needles .tone output")].map(o=>o.textContent).join(" ")'), tap = async s => b.tap(...await b.centre(s));
const J = async e => JSON.parse(await b.run(`JSON.stringify(${e})`));
await wait(1800); const plan = await J('strickle.S.pts'); await b.run(`localStorage.setItem('strickle-lathe','3')`); await tap('#tabTurn'); await wait(300); await tap('#roughGo'); await wait(2600);
const o0 = await outs(); await tap('#hint'); await wait(200); console.log('hint:', await T('say'), '|', await T('toolOut'));
const c = await b.centre('#cutting'); for (let i = 0; i < 2; i++) { await b.pt('down', ...c); await wait(900); await b.pt('up', ...c); await wait(1100); console.log('cut', i + 1, await outs(), await T('shavings')); }
await tap('#undo'); await wait(900); console.log('undo ', await outs(), await T('shavings')); await tap('#undo'); await wait(900); const o1 = await outs(); console.log('undo ', o1 === o0 ? 'back to the raw casting exactly' : 'DIFFERS ' + o0 + ' / ' + o1);
await b.run(`(()=>{const s=document.getElementById('size');s.value=+s.value-15;s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'))})()`); await wait(900); const o2 = await outs(); console.log('resize', o2 === o1 ? 'offsets unchanged' : 'DIFFERS ' + o1 + ' / ' + o2, await b.run('strickle.S.D'));
await tap('#tabMake'); await wait(400); console.log('workshop:', await T('say')); await tap('#tabTurn'); await wait(300);
await tap('#gauge'); await wait(200); console.log('gauge off:', await T('say'), '|', await T('toolOut')); await tap('#again'); await wait(2600); console.log('new casting:', await T('gauge'), '|', await T('say')); await tap('#hint'); await wait(200); console.log('blind hint:', await T('say'));
await tap('#leave'); await wait(2600); const end = await J('strickle.S.pts'); console.log('give up:', await T('say'), end.length, Math.max(...end.flatMap((p, i) => p.map((v, k) => Math.abs(v - plan[i][k])))));
await tap('#undo'); await wait(2200); console.log('undo after:', await T('say'), await b.run('strickle.S.pts.length')); await tap('#tabMake'); await wait(300); console.log('errors', b.errors); await b.close();

// npm run story [shots folder]: reads the story in a headless Chrome, at a desk and on a phone, and stops at every beat for a picture.
import { open, wait } from './browser.mjs'; import { mkdirSync } from 'node:fs';
const dir = process.argv[2] || 'out/story', only = process.argv[3] || ''; mkdirSync(dir, { recursive: true }); const url = new URL('../dist/index.html', import.meta.url).href; let bad = 0; const check = (ok, what) => { if (!ok) { bad++; console.log('FAIL', what); } else console.log('ok  ', what); };
const ALL = [['apart', .25], ['apart', 1], ['string', .5], ['join', 0], ['join', .5], ['fit', .15], ['fit', .5], ['fit', 1], ['arith', .5], ['stack', .5], ['pour', .3], ['pour', .6], ['again', .5], ['end', .5]].filter(x => x[0].includes(only));
const visit = async (name, opt, beats) => {
  const b = await open(url, opt); try {
    for (let i = 0; i < 80 && !(await b.run('!!window.story?.now')); i++) await wait(100); check(await b.run('!!window.story?.renderer'), `${name}: the stage is up`); await wait(900); await b.shot(`${dir}/${name}-hero.png`);
    const c = await b.centre('#strike'); await b.tap(...c); await wait(700); await b.shot(`${dir}/${name}-struck.png`); check(await b.run('!!story.node && story.ctx.state === "running"'), `${name}: a click starts the sound`); const loud = await b.run(`(async()=>{const a=story.ctx.createAnalyser();a.fftSize=32768;story.out.connect(a);document.querySelector('#strike').click();await new Promise(r=>setTimeout(r,650));const x=new Float32Array(32768);a.getFloatTimeDomainData(x);return Math.max(...x.map(Math.abs))})()`); check(loud > .15 && loud < .99, `${name}: the blow is loud but never clips (${loud.toFixed(2)})`); check(await b.run('Math.max(...story.levels) > .2'), `${name}: the windows answer`);
    for (const [beat, at] of beats) {
      const off = beat === 'join' && at === 0; await b.run(`(()=>{const x=story.beats.find(x=>x.name==='${beat}');scrollTo(0,${off ? 'x.top-innerHeight*.45' : `x.top+x.span*${at}`})})()`); await wait(750); await b.shot(`${dir}/${name}-${beat}${off ? '-in' : Math.round(at * 100)}.png`);
      const over = await b.run(`(()=>{const x=story.beats.find(x=>x.name==='${beat}').say,k=[...x.children].map(e=>e.getBoundingClientRect());return [document.documentElement.scrollWidth-innerWidth,Math.min(...k.map(r=>r.top)),innerHeight-Math.max(...k.map(r=>r.bottom))]})()`); if (at) check(over[0] <= 0 && over[1] >= 40 && over[2] >= 0, `${name} ${beat}: the words fit (${over.map(v => v.toFixed(0))})`);
      if (beat === 'again') { const t = await b.centre('.tones li:nth-child(3) button'); await b.tap(...t); await wait(500); await b.shot(`${dir}/${name}-tone.png`); }
    }
    const pace = await b.run(`(async()=>{let n=0,go=true;const f=()=>{n++;if(go)requestAnimationFrame(f)};f();await new Promise(r=>setTimeout(r,1000));go=false;return n})()`); console.log(`     ${name}: ${pace} frames a second here`);
    check(!b.errors.length, `${name}: no errors ${b.errors.slice(0, 3).join(' | ').slice(0, 900)}`); check(!b.requests.filter(r => !/^(file|data|blob):/.test(r)).length, `${name}: nothing fetched`);
  } finally { await b.close(); } };
const DESK = { width: 1440, height: 860, dpr: 1, touch: false }, PHONE = { width: 390, height: 780, dpr: 2, touch: true }, cut = Math.ceil(ALL.length / 2);   // four readers at once, each with half the story
await Promise.all([visit('desk', DESK, ALL.slice(0, cut)), visit('desk', DESK, ALL.slice(cut)), visit('phone', PHONE, ALL.slice(0, cut)), visit('phone', PHONE, ALL.slice(cut))]); process.exit(bad ? 1 : 0);

// Films the short demo: a scripted tour of the built story and workshop, picture and sound, into out/demo/strickle-demo.mp4. Needs ffmpeg.
//   npm run build && npm run demo            film both parts and join them
//   npm run demo -- short                    the 30-second version: strike it, let it find a shape, make your own -> strickle-demo-30.mp4
//   npm run demo -- join                     only join what was filmed last time
// The page is laid out at 1280 x 720 and drawn at 1920 x 1080, so its words stay readable on a phone. Sound is copied out of the page itself (Chrome is mute), and picture and sound share the wall clock.
import { mkdirSync, rmSync, writeFileSync, readFileSync, symlinkSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { open, wait } from './browser.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'out/demo'), ADDRESS = 'julioferrer.github.io/strickle', FADE = .45;
mkdirSync(OUT, { recursive: true });
// ---------------------------------------------------------------- what is added to the page while filming
const PROPS = `(() => {
  const css = document.createElement('style'); css.textContent = \`
    #demoHand { position: fixed; left: 0; top: 0; z-index: 99999; pointer-events: none; width: 26px; height: 26px; margin: -3px 0 0 -4px; filter: drop-shadow(0 2px 4px #000a); }
    .demoRing { position: fixed; z-index: 99998; pointer-events: none; width: 54px; height: 54px; margin: -27px 0 0 -27px; border-radius: 50%; border: 2px solid #fff; animation: demoRing .55s ease-out forwards; }
    @keyframes demoRing { from { transform: scale(.25); opacity: .95 } to { transform: scale(1); opacity: 0 } }
    .demoCut .say { opacity: 0 !important; } .say { transition: opacity .28s; }
    #demoHint, #demoEnd { position: fixed; z-index: 99990; pointer-events: none; opacity: 0; transition: opacity .7s; font-family: 'Hanken Grotesk', sans-serif; color: #f6eee3; } #demoHint.on, #demoEnd.on { opacity: 1; } body:has(#demoEnd.on) #demoHand { opacity: 0; }
    #demoHint { right: 40px; bottom: 34px; padding: 11px 20px; border-radius: 99px; background: #0d0b12cc; font-size: 19px; font-weight: 600; }
    #demoEnd { inset: 0; display: grid; place-content: center; text-align: center; background: #0b0910d9; } #demoEnd b { font: 400 84px/1 Marcellus, serif; } #demoEnd p { font-size: 25px; margin: 22px 0 0; } #demoEnd p + p { font-size: 34px; font-weight: 600; color: #f5c98a; margin-top: 34px; }\`; document.head.append(css);
  const add = (id, html) => { const d = document.createElement('div'); d.id = id; d.innerHTML = html; document.body.append(d); return d; };
  const hand = add('demoHand', '<svg viewBox="0 0 26 26" width="26" height="26"><path d="M4 3v17.5l4.7-4.2 3 7 3.4-1.5-3-6.8 6.4-.5z" fill="#fff" stroke="#15111c" stroke-width="1.4" stroke-linejoin="round"/></svg>');
  add('demoHint', 'Best with sound on'); add('demoEnd', '<b>Strickle</b><p>Every sound worked out from the shape of the metal.</p><p>${ADDRESS}</p>');
  const put = e => { hand.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; }; addEventListener('pointermove', put, true);
  addEventListener('pointerdown', e => { put(e); const r = document.createElement('div'); r.className = 'demoRing'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.append(r); setTimeout(() => r.remove(), 700); }, true);
  window.demo = {
    show: (id, on) => document.getElementById(id).classList.toggle('on', on),
    at: (sel, x = .5, y = .5) => { const r = document.querySelector(sel).getBoundingClientRect(); if (!r.width) throw new Error('not on screen: ' + sel); return [r.x + r.width * x, r.y + r.height * y]; },
    glide: (to, ms) => new Promise(done => { const from = scrollY, t0 = performance.now(), step = t => { const u = Math.min(1, Math.max(0, (t - t0) / ms)), e = u < .5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2; scrollTo(0, from + (to - from) * e); u < 1 ? requestAnimationFrame(step) : done(); }; requestAnimationFrame(step); }),
    async record(ctx, from) {
      const code = 'registerProcessor("demo-tap", class extends AudioWorkletProcessor { process([i]) { const n = i[0]?.length ?? 128, a = new Float32Array(n * 2); if (i.length) for (let k = 0; k < n; k++) { a[2 * k] = i[0][k]; a[2 * k + 1] = (i[1] ?? i[0])[k]; } this.port.postMessage([currentFrame, a], [a.buffer]); return true; } })';
      await ctx.audioWorklet.addModule('data:text/javascript,' + encodeURIComponent(code));
      const tap = new AudioWorkletNode(ctx, 'demo-tap', { numberOfOutputs: 1 }), got = this.got = []; from.connect(tap); tap.connect(ctx.destination); tap.port.onmessage = e => got.push(e.data); this.ctx = ctx;
    },
    clock() { return { wall: (performance.timeOrigin + performance.now()) / 1000, sound: this.ctx.currentTime, rate: this.ctx.sampleRate }; },
    sound() { const first = this.got[0][0], last = this.got.at(-1), all = new Float32Array((last[0] - first) * 2 + last[1].length); for (const [f, a] of this.got) all.set(a, (f - first) * 2); this.all = new Uint8Array(all.buffer); return { first, bytes: this.all.length }; },
    part(i, n) { let s = ''; const a = this.all.subarray(i, i + n); for (let k = 0; k < a.length; k += 32768) s += String.fromCharCode(...a.subarray(k, k + 32768)); return btoa(s); } };
})()`;
/** Opens a page ready to be filmed, films what `act` does, and writes the clip (frames at their true times, sound, and the list of moments). */
async function film(name, file, needs, ready, act) {
  const dir = join(OUT, name); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const b = await open('file://' + join(ROOT, 'dist', file), { width: 1280, height: 720, film: true, touch: false, args: ['--force-device-scale-factor=1.5', '--window-size=1280,807', '--hide-scrollbars'] });
  try {
    await wait(2500); const size = await b.run('[innerWidth, innerHeight, devicePixelRatio].join()'); if (size !== '1280,720,1.5') throw new Error('the window is ' + size);
    await b.run(PROPS); const lost = await b.run(`${JSON.stringify(needs)}.filter(s => !document.querySelector(s))`); if (lost.length) throw new Error('not on the page: ' + lost.join(', ')); let at = [900, 600]; const move = async ([x, y], ms = 600) => { const [X, Y] = at, t0 = Date.now(); for (;;) { const u = Math.min(1, (Date.now() - t0) / ms), e = u * u * (3 - 2 * u); await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: X + (x - X) * e, y: Y + (y - Y) * e }); if (u >= 1) break; await wait(8); } at = [x, y]; };
    const frames = [], marks = []; let t0 = 0; const h = { ...b, wait, move, spot: (sel, x, y) => b.run(`demo.at(${JSON.stringify(sel)}, ${x ?? .5}, ${y ?? .5})`), mark: s => marks.push([+(Date.now() / 1000 - t0).toFixed(2), s]) };
    h.press = async (sel, ms, x, y) => { await move(await h.spot(sel, x, y), ms); await wait(90); h.mark('press ' + sel); await b.tap(...at); };
    h.pull = async (to, ms) => { await b.pt('down', ...at); const [X, Y] = at, s = Date.now(); for (;;) { const u = Math.min(1, (Date.now() - s) / ms), e = u * u * (3 - 2 * u); await b.pt('move', X + (to[0] - X) * e, Y + (to[1] - Y) * e); if (u >= 1) break; await wait(8); } await b.pt('up', ...to); at = to; };
    await ready(h); await wait(300);
    b.on('Page.screencastFrame', p => { frames.push(p.metadata.timestamp); writeFileSync(join(dir, `${String(frames.length).padStart(5, '0')}.jpg`), Buffer.from(p.data, 'base64')); b.send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {}); });
    const c0 = await b.run('demo.clock()'); t0 = Date.now() / 1000; await b.send('Page.startScreencast', { format: 'jpeg', quality: 93, everyNthFrame: 1, maxWidth: 1920, maxHeight: 1080 }); await act(h); await b.send('Page.stopScreencast'); const c1 = await b.run('demo.clock()');
    const s = await b.run('demo.sound()'), parts = []; for (let i = 0; i < s.bytes; i += 3145728) parts.push(Buffer.from(await b.run(`demo.part(${i}, 3145728)`), 'base64')); writeFileSync(join(dir, 'sound.f32'), Buffer.concat(parts));
    const gaps = frames.slice(1).map((t, i) => t - frames[i]), slip = (c1.wall - c0.wall) - (c1.sound - c0.sound);
    writeFileSync(join(dir, 'clip.json'), JSON.stringify({ times: frames.map(t => +(t - frames[0]).toFixed(4)), long: frames.at(-1) - frames[0], rate: c0.rate, skip: c0.sound + (frames[0] - c0.wall) - s.first / c0.rate, marks }));
    console.log(`${name}: ${(frames.at(-1) - frames[0]).toFixed(1)} s, ${(gaps.length / (frames.at(-1) - frames[0])).toFixed(1)} fps, longest gap ${(Math.max(...gaps) * 1000).toFixed(0)} ms (${gaps.filter(g => g > .04).length} over 40), clocks slipped ${(slip * 1000).toFixed(0)} ms, errors ${b.errors.length}`); console.log('  ' + marks.map(m => m.join(' ')).join(' | ')); for (const e of b.errors) console.log('  ' + e);
  } finally { await b.close(); }
}
// ---------------------------------------------------------------- the tour
const story = short => film(short ? 'story-30' : 'story', 'index.html', ['#sound', '#strike', '[data-play="string:3"]', 'section[data-beat=again] .tones li:nth-child(5) button', '#allFive', '#waist', '[data-goal=major]', '[data-play=old]', '[data-play=new]', '#surprise', 'nav a'], async h => { await h.tap(...await h.spot('#sound')); await h.run('story.sound()'); await h.run('demo.record(story.ctx, story.out)'); await h.move([760, 560], 60); await h.run(`demo.show('demoHint', true)`); await wait(700); }, async h => {
  const y = (n, u) => `(() => { const x = story.beats.find(x => x.name === '${n}'); return x.top + x.span * ${u}; })()`, glide = async (n, u, ms) => { h.mark(n); await h.run(`demo.glide(${y(n, u)}, ${ms})`); };
  const cut = async (n, u) => { h.mark('cut ' + n); await h.run(`document.body.classList.add('demoCut')`); await wait(300); await h.run(`scrollTo(0, ${y(n, u)})`); await wait(150); await h.run(`document.body.classList.remove('demoCut')`); };
  await wait(500); await h.press('#strike', 800); await wait(2900); await h.run(`demo.show('demoHint', false)`);
  if (short) { await wait(500); await cut('search', .5); await wait(900); await h.press('[data-goal=major]', 500); await wait(5400); h.mark('leave'); await h.move(await h.spot('nav a'), 600); await wait(450); return; }
  await glide('apart', .55, 1600); await wait(1200);
  await glide('string', .5, 1500); await h.press('[data-play="string:1"]', 500); await wait(1000); await h.press('[data-play="string:2"]', 300); await wait(1000); await h.press('[data-play="string:3"]', 300); await wait(1000);
  await glide('join', .5, 1300); await wait(800);
  await cut('stack', .8); await wait(1000); await glide('pour', .7, 1500); await wait(500); await glide('again', .5, 1300); for (let i = 1; i <= 5; i++) { await h.press(`section[data-beat=again] .tones li:nth-child(${i}) button`, i === 1 ? 500 : 220); await wait(430); } await h.press('#allFive', 350); await wait(2600);
  await cut('bend', .5); await wait(900); await h.move(await h.spot('#waist'), 500); h.mark('pull'); await h.pull(await h.spot('#waist', .12), 1300); /* let go, and the page strikes it by itself */ await wait(2300);
  await cut('search', .5); await wait(700); await h.press('[data-goal=major]', 500); await wait(4500);
  await glide('major', .5, 1300); await h.press('[data-play=old]', 450); await wait(2000); await h.press('[data-play=new]', 350); await wait(2500);
  await glide('map', .5, 1700); await wait(400); await h.press('#surprise', 450); await wait(2300);
  h.mark('leave'); await h.move(await h.spot('nav a'), 700); await wait(500);
});
const shop = short => film(short ? 'shop-30' : 'shop', 'strickle.html', ['#strike', '#chips button:nth-child(3)', '#chips button:nth-child(4)'], async h => { await h.tap(...await h.spot('#strike')); await wait(700); await h.run('demo.record(strickle.ctx, strickle.node)'); await h.run('strickle.node.port.postMessage({ hush: { slots: null, when: 0, rate: 30 } })'); await h.move([760, 640], 60); await wait(1500); }, async h => {
  await wait(700); await h.press('#chips button:nth-child(3)', 700); await wait(4600); if (short) { await h.press('#chips button:nth-child(4)', 400); await wait(4900); }
  h.mark('end card'); await h.run(`demo.show('demoEnd', true)`); await wait(600); await h.run(`document.querySelector('#strike').click()`); await wait(4000);
});
// ---------------------------------------------------------------- joining
/** Every sixtieth of a second gets the frame that was on screen then (as links, `even/00001.jpg` on): ffmpeg would otherwise read the frame list at 25 a second. */
function even(c) {
  const dir = join(c.dir, 'even'); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir); const slot = []; c.times.forEach((t, i) => { slot[Math.round(t * 60)] = i; }); let last = 0;
  for (let k = 0; k < slot.length; k++) { last = slot[k] ?? last; symlinkSync(`../${String(last + 1).padStart(5, '0')}.jpg`, join(dir, `${String(k + 1).padStart(5, '0')}.jpg`)); } return join(dir, '%05d.jpg');
}
function assemble(names, file) {
  const clips = names.map(n => ({ dir: join(OUT, n), ...JSON.parse(readFileSync(join(OUT, n, 'clip.json'))) })), long = clips[0].long + clips[1].long - FADE, out = join(OUT, file);
  const inputs = clips.flatMap(c => ['-framerate', '60', '-i', even(c), '-f', 'f32le', '-ar', String(c.rate), '-ac', '2', '-i', join(c.dir, 'sound.f32')]);
  const v = clips.map((c, i) => `[${2 * i}:v]scale=1920:1080:flags=lanczos:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1,settb=1/60[v${i}]`), a = clips.map((c, i) => `[${2 * i + 1}:a]atrim=start=${c.skip.toFixed(4)}:duration=${c.long.toFixed(4)},asetpts=PTS-STARTPTS,aresample=48000[a${i}]`);
  const graph = [...v, ...a, `[v0][v1]xfade=fade:duration=${FADE}:offset=${(clips[0].long - FADE).toFixed(4)},fade=out:st=${(long - .5).toFixed(3)}:d=0.5,format=yuv420p[v]`, `[a0][a1]acrossfade=d=${FADE}:c1=tri:c2=tri,volume=GAIN,alimiter=limit=.89:level=0,afade=out:st=${(long - 1.4).toFixed(3)}:d=1.4[a]`].join(';');
  const run = (args, gain) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', graph.replace('GAIN', gain), ...args], { stdio: ['ignore', 'inherit', 'inherit'] }), heard = clips.map(c => { const b = readFileSync(join(c.dir, 'sound.f32')), f = new Float32Array(b.buffer, b.byteOffset, b.length >> 2); let m = 0; for (const x of f) m = Math.max(m, Math.abs(x)); return m; });
  console.log('loudest in each part', heard.map(x => x.toFixed(3)).join(', ')); const gain = Math.min(4, (short ? .88 : .65) / Math.max(...heard)) /* both come out near -14 LUFS */;
  run(['-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-profile:v', 'high', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-map_metadata', '-1', out], gain.toFixed(3));
  console.log(out, long.toFixed(1) + ' s', 'gain', gain.toFixed(2));
}
const want = process.argv.slice(2), short = want.includes('short'), both = !want.some(w => ['story', 'shop', 'join'].includes(w));
if (both || want.includes('story')) await story(short); if (both || want.includes('shop')) await shop(short); assemble(short ? ['story-30', 'shop-30'] : ['story', 'shop'], short ? 'strickle-demo-30.mp4' : 'strickle-demo.mp4');

// The carillon tab: a belfry of bells at their true sizes, tunes rung by three bells for each chord or by one bell that holds the chord, your own chords, and a keyboard.
import { toll, progression, PIECES } from '../core/peal.js';
import { sample, mesh, massOf } from '../core/profile.js';
import { noteName } from '../core/chord.js';
const $ = id => document.getElementById(id), HAND = { three: .105, one: .2 },  KEYS = 'awsedftgyhujk', KEEP = 1 << 12;
const WHO = { church: 'whoChurch', mine: 'whoMine', one: 'whoOne' };
/** Outline of a hung bell, mouth down, in mouth diameters: x right, y down from the top. */
function outline(pts) { const a = []; for (let i = 0; i <= 40; i++) { const t = i / 40, [r, z, h] = sample(pts, t), p = sample(pts, Math.max(0, t - .004)), q = sample(pts, Math.min(1, t + .004)), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; a.push([Math.max(0, r + (q[1] - p[1]) / l * h / 2), z - (q[0] - p[0]) / l * h / 2]); } const top = Math.max(...a.map(p => p[1])), low = Math.min(...a.map(p => p[1])), half = Math.max(...a.map(p => p[0])); return { side: a.map(([r, z]) => [r, top - z]), half, tall: top - low }; }
/** `app`: { say(text, stop), audio() -> promise, sound() -> { ctx, node }, make(job) -> promise of a worker's answer, shape() -> the workshop's bell, guess(x, y) -> where to start looking }. */
export class Carillon {
  constructor(app, pack) {
    Object.assign(this, { app, who: 'one', tune: 'chimes', oct: 60, open: false, run: null, hush: false, last: null, hung: [], blows: new Map() }); this.shapes = new Map(Object.entries(pack)); this.outlines = new Map();
    $('tune').onchange = () => { this.stop(); this.choose($('tune').value); }; $('play').onclick = () => this.run ? this.stop('Stopped.') : this.play(); for (const [w, id] of Object.entries(WHO)) $(id).onclick = () => this.ringers(w);
    $('hushed').onclick = () => { this.hush = !this.hush; this.show(); }; $('lower').onclick = () => { this.oct = Math.max(36, this.oct - 12); this.keys(); }; $('higher').onclick = () => { this.oct = Math.min(84, this.oct + 12); this.keys(); };
    $('prog').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('prog').blur(); this.stop(); this.play(); } }; $('prog').oninput = () => { this.stop(); this.hang(); };
    $('keys').onpointerdown = e => { const k = e.target.closest('button'); if (k) { e.preventDefault(); this.key(+k.dataset.m); } }; $('keys').onclick = e => { const k = e.target.closest('button'); if (k && e.detail === 0) this.key(+k.dataset.m); };   // detail 0: pressed from the keyboard or by a screen reader
    $('belfry').onpointerdown = e => { const g = e.target.closest('g[data-i]'); if (g) { const h = this.hung[+g.dataset.i]; this.now([[h.id, h.midi]]); } };
    addEventListener('keydown', e => { if (!this.open || e.repeat || e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT/.test(document.activeElement?.tagName)) return; const i = KEYS.indexOf(e.key.toLowerCase()); if (i >= 0) this.key(this.oct + i); }); addEventListener('resize', () => { if (this.open) this.draw(); });
    if (!navigator.requestMIDIAccess) $('midi').hidden = true; $('midi').onclick = () => this.midi();
  }
  async midi() { try { const m = await navigator.requestMIDIAccess(), listen = () => { let n = 0; for (const p of m.inputs.values()) { n++; p.onmidimessage = ({ data: [s, k, v] }) => { if ((s & 0xf0) === 0x90 && v && this.open) this.key(k, .35 + .65 * v / 127); }; } $('midiSay').textContent = n ? `Listening to ${n} instrument${n > 1 ? 's' : ''}. Play it.` : 'No instrument found yet. Plug one in.'; }; m.onstatechange = listen; listen(); } catch { $('midiSay').textContent = 'This viewer does not allow MIDI. Open Strickle in a browser window of its own.'; } }
  enter() { this.open = true; if (!this.set) this.choose(this.tune); this.keys(); this.show(); this.draw(); this.app.say('Press play, or tap a bell.'); }
  leave() { if (!this.open) return; this.open = false; this.stop(); this.quiet(this.hung.map(h => this.slot(h.id, h.midi)), 0, 9); }
  choose(name) { this.tune = name; $('tune').value = name; $('own').hidden = name !== 'own'; this.hush = name !== 'chimes'; this.show(); this.hang(); }
  ringers(w) { this.who = w; this.show(); this.hang(); this.app.say(this.run ? `${w === 'one' ? 'One bell' : w === 'church' ? 'Three church bells' : 'Three of yours'} from the next stroke.` : w === 'one' ? 'One bell for each chord. A single blow rings all of it.' : w === 'church' ? 'Three church bells for each chord, one for each note.' : 'Three copies of the bell in your workshop for each chord, at three sizes.'); }
  show() { for (const [w, id] of Object.entries(WHO)) $(id).setAttribute('aria-checked', String(w === this.who)); $('hushed').setAttribute('aria-pressed', String(this.hush)); $('play').textContent = this.run ? 'Stop' : 'Play'; }
  /** The strokes of the chosen tune, or null if the chords can't be read. */
  strokes() { if (this.tune !== 'own') return PIECES[this.tune].strokes; try { return progression($('prog').value || $('prog').placeholder).map(s => ({ ...s, beats: 2.5 })); } catch (e) { this.why = e.message; return null; } }
  /** Which bells ring a stroke: [shape, note] for each. */
  bells(s, who = this.who) { const id = who === 'mine' ? this.mine() : 'church'; return who === 'one' ? [[`${s.x}/${s.y}`, s.midi]] : [0, s.x, s.y].map(d => [id, s.midi + d]); }
  mine() { const pts = this.app.shape(), k = 'mine ' + pts.map(p => p.map(v => v.toFixed(5)).join()).join(); if (!this.outlines.has(k)) this.outlines.set(k, outline(pts)); this.minePts = pts; return k; }
  slot(id, midi) { const k = id + '@' + midi; this.slots ??= new Map(); if (!this.slots.has(k)) this.slots.set(k, this.slots.size + 1); return this.slots.get(k); }
  /** Casts a shape if it isn't there yet. */
  async cast(id) {
    const had = this.shapes.get(id); if (had) return had; const job = id.startsWith('mine') ? this.app.make({ type: 'voicing', pts: this.minePts }) : this.app.make({ type: 'fitting', x: +id.split('/')[0], y: +id.split('/')[1], q0: this.app.guess(...id.split('/').map(Number)) });
    this.shapes.set(id, job); try { const v = await job; if (!v) throw new Error('no bell found'); this.shapes.set(id, v); this.hang(); return v; } catch (e) { this.shapes.delete(id); throw e; }
  }
  blow(v, id, midi, rate, speed) { const k = `${id}@${midi}@${rate}@${speed.toFixed(1)}`; if (!this.blows.has(k)) { if (this.blows.size > 300) this.blows.clear(); this.blows.set(k, toll(v, midi, { rate, speed })); } return this.blows.get(k); }
  /** Rings bells together at a time on the audio clock (0: at once). `list` of [shape, note]; the shapes must be cast. */
  strike(list, when = 0, speed = 1) {
    const { ctx, node } = this.app.sound(); if (!node) return []; const slots = [], hand = list.length > 1 ? HAND.three : HAND.one;
    for (const [id, midi] of list) { const v = this.shapes.get(id); if (!v?.sing) continue; const b = this.blow(v, id, midi, ctx.sampleRate, speed), s = this.slot(id, midi), g = hand * (.35 + .65 * speed) / b.loud, tones = b.tones.map(([i, f, r, gr, gi, phi]) => [s * KEEP + i, f, r, gr * g, gi * g, phi]); node.port.postMessage({ toll: { slot: s, force: b.force, tones, when } }); slots.push(s); }
    const wait = when ? Math.max(0, (when - ctx.currentTime) * 1000) : 0; setTimeout(() => this.flash(list), wait); return slots;
  }
  quiet(slots, when = 0, rate = 5) { const { node } = this.app.sound(); if (node && slots.length) node.port.postMessage({ hush: { slots, when, rate } }); }
  async now(list, speed = 1) { const started = this.app.audio(); try { await Promise.all(list.map(([id]) => this.cast(id))); await started; } catch (e) { this.app.say(`That bell could not be cast: ${e.message}.`, true); return; } this.strike(list, 0, speed); if (!this.run) this.tell(list); }
  tell(list, name) { const v = this.shapes.get(list[0][0]); if (!v?.five) return; const [id, m] = list[0], D = v.five[1] / (440 * 2 ** ((m - 69) / 12)), notes = list.length > 1 ? list.map(l => l[1]) : id.includes('/') ? [m, ...id.split('/').map(x => m + +x)] : [m]; this.app.say(`${name ? name + ': ' : ''}${notes.map(n => this.name(n)).join(' ')} from ${list.length > 1 ? 'three bells' : `one bell, ${(100 * D * 2 * this.look(id).half).toFixed(0)} cm across`}.`); }
  name(m) { return this.names?.get(m) ?? noteName(m); }
  key(midi, speed = 1) { const id = this.who === 'one' ? this.last ?? '4/7' : this.who === 'mine' ? this.mine() : 'church'; const k = $('keys').querySelector(`[data-m="${midi}"]`); if (k) { k.classList.add('on'); setTimeout(() => k.classList.remove('on'), 160); } if (midi > 23 && midi < 109) this.now([[id, midi]], speed); }
  async play() {
    const strokes = this.strokes(); if (!strokes) { this.app.say(this.why + '.', true); return; } const me = this.run = { slots: [], timer: 0, log: [] }, started = this.app.audio(); this.show();
    const need = [...new Set(strokes.flatMap(s => this.bells(s).map(b => b[0])))].filter(id => !this.shapes.get(id)?.sing);
    try { for (const [i, id] of need.entries()) { this.app.say(need.length > 1 ? `Casting bell ${i + 1} of ${need.length}.` : 'Casting the bell.'); await this.cast(id); if (this.run !== me) return; } await started; } catch (e) { this.stop(); this.app.say(`These bells could not be cast: ${e.message}.`, true); return; }
    if (this.run !== me || !this.app.sound().node) return; const { ctx, node } = this.app.sound(), ahead = 'bufferSize' in node ? .45 : .16, beat = 60 / (PIECES[this.tune]?.bpm ?? 60); let i = 0, at = ctx.currentTime + ahead + .1; 
    const go = () => {
      if (this.run !== me) return; while (i < strokes.length && at < ctx.currentTime + ahead) { const s = strokes[i], list = this.bells(s); if (list.some(([id]) => !this.shapes.get(id)?.sing)) { this.cast(list.find(([id]) => !this.shapes.get(id)?.sing)[0]).then(() => { at = Math.max(at, ctx.currentTime + .1); go(); }, e => this.stop(`That bell could not be cast: ${e.message}.`)); return; }   // the ringers changed in the middle of the tune
        const slots = this.strike(list, at), old = me.slots.filter(x => !slots.includes(x)); if (this.hush) { this.quiet(old, at); me.slots = slots; } else me.slots = [...new Set([...me.slots, ...slots])]; me.log.push([at, list]); if (list[0][0].includes('/')) this.last = list[0][0]; setTimeout(() => { if (this.run === me) this.tell(list, s.name); }, Math.max(0, (at - ctx.currentTime) * 1000)); at += s.beats * beat; i++; }
      if (i < strokes.length) me.timer = setTimeout(go, 40); else me.timer = setTimeout(() => { if (this.run === me) this.stop(this.verdict(strokes)); }, Math.max(0, (at - ctx.currentTime) * 1000));
    }; go();
  }
  verdict(strokes) { const n = strokes.length, set = w => new Set(strokes.flatMap(s => this.bells(s, w).map(b => b.join('@')))).size; return this.who === 'one' ? `${n} strokes of ${set('one')} bells. Church bells need ${set('church')} for the same notes. Try them.` : `${3 * n} strokes of ${set(this.who)} bells. Now try one bell for each chord.`; }
  stop(text) { if (!this.run) return; clearTimeout(this.run.timer); if (text === undefined || text === 'Stopped.') this.quiet(this.run.slots, 0, 6); this.run = null; this.show(); if (text) this.app.say(text); }
  /** Hangs the bells the tune needs, biggest first. */
  hang() { const strokes = this.strokes(); $('prog').classList.toggle('bad', !strokes); if (!strokes) return; const seen = new Map(); for (const s of strokes) for (const [id, midi] of this.bells(s)) seen.set(id + '@' + midi, { id, midi }); this.names = new Map(strokes.flatMap(s => [...s.names])); this.set = [...seen.values()].sort((a, b) => a.midi - b.midi); this.draw(); }
  look(id) { if (this.outlines.has(id)) return this.outlines.get(id); const v = this.shapes.get(id); if (!v?.pts) return null; const o = outline(v.pts); this.outlines.set(id, o); return o; }
  draw() {
    if (!this.set) return; const svg = $('belfry'), W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return; const plain = this.look('church'), kg = (h, D) => { const v = this.shapes.get(h.id); return v?.pts ? massOf(mesh(v.pts, D), 8700) : 0; };
    this.hung = this.set.map(h => { const o = this.look(h.id) ?? plain, f = this.shapes.get(h.id)?.five?.[1] ?? this.shapes.get('church').five[1], D = f / (440 * 2 ** ((h.midi - 69) / 12)); return { ...h, o, D, w: 2 * o.half * D, t: o.tall * D, ready: !!this.shapes.get(h.id)?.pts }; });
    const n = this.hung.length, GAP = 8, LABEL = 20, plan = rows => { const per = Math.ceil(n / rows), R = []; for (let i = 0; i < n; i += per) R.push(this.hung.slice(i, i + per)); const k = Math.min(...R.map(r => (W - 24 - GAP * (r.length - 1)) / r.reduce((s, h) => s + h.w, 0)), (H - rows * (LABEL + 12)) / R.reduce((s, r) => s + Math.max(...r.map(h => h.t)), 0)); return { R, k }; }, best = [1, 2, 3].map(plan).reduce((a, b) => b.k > a.k * 1.001 ? b : a); let s = '', y = 6;
    for (const r of best.R) { const wide = r.reduce((t, h) => t + h.w * best.k, 0), gap = Math.min(26, (W - 24 - wide) / Math.max(1, r.length - 1)), tall = Math.max(...r.map(h => h.t)) * best.k; let x = (W - wide - gap * (r.length - 1)) / 2; s += `<path class="beam" d="M${x - 8} ${y}H${W - x + 8}"/>`;
      for (const h of r) { const w = h.w * best.k, cx = x + w / 2, q = h.o.side.map(([a, b]) => [a * h.D * best.k, y + 5 + b * h.D * best.k]), right = q.map(([a, b]) => `${(cx + a).toFixed(1)} ${b.toFixed(1)}`), left = [...q].reverse().map(([a, b]) => `${(cx - a).toFixed(1)} ${b.toFixed(1)}`); s += `<g data-i="${this.hung.indexOf(h)}" class="${h.ready ? '' : 'uncast'}"><rect x="${x - gap / 2}" y="${y}" width="${w + gap}" height="${tall + LABEL + 8}" fill="transparent"/><path d="M${cx} ${y}V${y + 7}" class="beam"/><path class="bell" d="M${right.join('L')}L${left.join('L')}Z"/><path class="lit" d="M${right.join('L')}L${left.join('L')}Z"/><text x="${cx}" y="${y + 5 + tall + 16}">${this.name(h.midi)}</text></g>`; x += w + gap; } y += tall + LABEL + 12; }
    svg.innerHTML = '<defs><linearGradient id="round"><stop offset="0" stop-color="#5d5232"/><stop offset=".3" stop-color="#a98f56"/><stop offset=".55" stop-color="#86713f"/><stop offset="1" stop-color="#443c27"/></linearGradient></defs>' + s; const total = this.hung.reduce((t, h) => t + kg(h, h.D), 0), all = this.hung.every(h => h.ready); $('peal').textContent = `${n} bell${n > 1 ? 's' : ''}${all ? `, ${total >= 1000 ? (total / 1000).toFixed(1) + ' tonnes' : total.toFixed(0) + ' kg'} of bronze` : '. Dashed ones are cast when you press play'}. Tap one to ring it.`;
  }
  flash(list) { for (const [id, midi] of list) { const i = this.hung.findIndex(h => h.id === id && h.midi === midi), g = i >= 0 && $('belfry').querySelector(`g[data-i="${i}"]`); if (!g) continue; g.classList.remove('rung'); g.getBoundingClientRect(); g.classList.add('rung'); } }
  keys() { const black = new Set([1, 3, 6, 8, 10]); let s = ''; for (let i = 0; i <= 12; i++) { const m = this.oct + i, name = noteName(m); s += `<button type="button" data-m="${m}" class="${black.has(i % 12) ? 'black' : 'white'}" aria-label="${name}">${i % 12 ? '' : name}</button>`; } $('keys').innerHTML = s; $('lower').disabled = this.oct <= 36; $('higher').disabled = this.oct >= 84; }
}

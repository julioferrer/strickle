// Runs the solver and the synthesiser wherever the page is allowed to. Some viewers (sandboxed frames, chat previews) refuse workers made from a blob, or any worker or audio
// worklet at all. So: try a blob, then a data URL, and if both are refused run the same code inside the page, a little less smoothly.
const src = main => `(${main})(self)`, forms = [s => URL.createObjectURL(new Blob([s], { type: 'text/javascript' })), s => 'data:text/javascript;charset=utf-8,' + encodeURIComponent(s)];
/** Does a worker from this address start and answer? A refusal can come as an exception, an error event, or silence. */
const answers = url => new Promise(done => { let w; try { w = new Worker(url); } catch { done(false); return; } const end = ok => { clearTimeout(t); w.onmessage = w.onerror = null; w.terminate(); done(ok); }, t = setTimeout(() => end(false), 1500); w.onmessage = () => end(true); w.onerror = e => { e.preventDefault?.(); end(false); }; w.postMessage({ type: 'ping' }); });
let found = null;
export const how = { worker: '...', sound: '...' };
const find = main => found ??= (async () => { for (const [i, form] of forms.entries()) { let url; try { url = form(src(main)); } catch { continue; } if (await answers(url)) { how.worker = ['blob', 'data'][i]; return url; } } how.worker = 'page'; return null; })();
/** Like new Worker(), but works everywhere. onmessage(data), onerror(message). Messages sent before the start are kept. */
export function startWorker(main, onmessage, onerror) {
  let real = null, dead = false, wait = []; const me = { postMessage: d => { if (real) real(d); else wait.push(d); }, terminate: () => { dead = true; me.stop?.(); } };
  find(main).then(url => {
    if (dead) return; if (url) { const w = new Worker(url); w.onmessage = e => { if (!dead) onmessage(e.data, me); }; w.onerror = e => onerror(e.message); me.stop = () => w.terminate(); real = d => w.postMessage(d); }
    else { const scope = { shared: true, postMessage: d => { setTimeout(() => { if (!dead) onmessage(d, me); }); } }; main(scope); real = d => { setTimeout(() => { if (dead) return; try { scope.onmessage({ data: d }); } catch (e) { onerror(e.message); } }, 4); }; }
    wait.forEach(d => real(d)); wait = [];
  }); return me;
}
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('no answer')), ms))]);
/** The synthesiser as an audio node with a .port, on the audio thread if allowed, else computed in the page in blocks. */
export async function startSynth(ctx, main) {
  const text = `(${main})(AudioWorkletProcessor, registerProcessor, sampleRate)`;
  if (ctx.audioWorklet) for (const i of [1, 0]) try { await within(ctx.audioWorklet.addModule(forms[i](text)), 1500); const n = new AudioWorkletNode(ctx, 'bell', { numberOfInputs: 0, outputChannelCount: [2] }); how.sound = ['blob', 'data'][i]; return n; } catch { /* next */ }
  let Kind; main(class { constructor() { this.port = { postMessage() {} }; } }, (_, c) => { Kind = c; }, ctx.sampleRate); const bell = new Kind(), n = ctx.createScriptProcessor(4096, 1, 2); n.onaudioprocess = e => { const L = e.outputBuffer.getChannelData(0), R = e.outputBuffer.getChannelData(1); for (let o = 0; o < L.length; o += 128) { bell.now = e.playbackTime + o / ctx.sampleRate; bell.process([], [[L.subarray(o, o + 128), R.subarray(o, o + 128)]]); } };   // short blocks, as on the audio thread
  how.sound = 'page'; const box = { postMessage: d => bell.port.onmessage({ data: d }) }; try { Object.defineProperty(n, 'port', { value: box }); } catch { n.port = box; } return n;
}

import { STATE } from './state.js';

/* Pauses inside the long steps of the build. The city is built on the main thread, and a step that ran in one piece
   (up to 2–3 s: the ground, the landmarks, the trees, the transit) kept the page from answering clicks and from
   drawing, so the start card froze while the city was being built: its settings, the time of day, the keys. The loops
   of those steps now ask `due()` now and then and, once they have run for SLICE ms, `await pause()`: the browser
   handles the input and draws a frame (it does both before a task posted after them), and the loop goes on.
   A pause is a message to the page itself, not a timer: timers of a hidden tab are slowed down to one a second.
   While paused, the height compensation of the geometry being built (STATE.GBC) is put aside: what runs in the pause
   (a model file that came in) builds geometry of its own. */
const SLICE = 40;
let t0 = performance.now();
const queue = [], ch = new MessageChannel();
ch.port1.onmessage = () => queue.shift()();
const due = () => performance.now() - t0 > SLICE;
async function pause() {
  const gbc = STATE.GBC; STATE.GBC = null; told = performance.now();
  await new Promise(r => { queue.push(r); ch.port2.postMessage(0); });
  STATE.GBC = gbc; t0 = performance.now(); SPENT.ms += t0 - told; told = t0;
}
/* In the pauses so far: the frames, the files that came in, the shaders asked for (the panel of F3). Two builds pause at
   the same time (the city, and the models of the players in its pauses), so only the time since anybody last paused
   or went on is added (told): each adding its own whole pause made 11 s of them in a step of 7. */
const SPENT = { ms: 0 }; let told = 0;
// for the places between the parts of a step: a pause if the slice is used up
const rest = () => (due() ? pause() : undefined);

export { SLICE, SPENT, due, pause, rest };

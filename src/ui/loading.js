/* The loading screen before mode selection.

   The build runs on the main thread. Its steps pause every few tens of milliseconds (src/core/pause.js), but the first
   frame and some parts of the steps still keep the page busy for a while, so the bar is not redrawn from script while a
   step runs. Instead, when a step begins, the bar is given its whole path through the step as an animation
   of its transform (Web Animations): such an animation runs on the compositor, so the bar keeps moving while the main
   thread is busy. The expected time of a step is its weight (its time on a reference machine, src/main.js) times how
   fast the steps of the city so far ran on this one. The bar reaches 75 % of the step by the expected time and then
   goes on, slower, towards 99 % by two and a half times it: a step longer than expected slows the bar down but does
   not stop it. Every step starts from where the bar visibly stands, and the bar never moves faster than 12 % of its
   length a second, so a step that ends early does not make it jump: it catches up over the next ones.
   The percent beside the bar is read from the same path at every frame the page draws (between the pauses of the
   steps), so it says where the bar stands; it was set only when a step began or a download reported, and during a
   long step it stood still while the bar went on. It never goes back, and it shows 100 % only when the city is ready. */
const $ = id => document.getElementById(id);
const box = $('load'), fill = $('loadFill'), label = $('progress'), pct = $('loadPct');

const RATE = 0.12, K1 = 0.75, T2 = 2.5;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let anim = null;            // the running animation of the bar
let track = null;           // its path: { t0 (ms), p0, stops: [[seconds, fraction], …] }
let shown = 0;              // fraction the bar is heading to
let step = null;            // the running step: { a, b, w, t0, cal }
let speed = 1;              // real milliseconds per reference millisecond on this machine (refined as steps finish)
let spentW = 0, spentT = 0;
let pctShown = -1;          // the percent written beside the bar
const took = new Map();     // the steps done → [how long each took, how much of it in the pauses], ms (the panel of F3)
let parts = [], since = 0;  // the parts of the steps: [step, part, ms]; when the one going on began
let began = 0, whole = 0;   // when the first step began; how long the loading took
let ticking = false;        // the percent follows the bar at every frame (from the first step to done or fail)

const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));   // after the next frame is drawn
/* where the bar stands on the screen now, from its path and the clock: not from its computed style, whose animation
   clock stands still while a long step keeps the page from drawing (right after such a step it would tell where the
   bar was when the step began, and the next step would send the bar back there) */
function at() {
  if (!track) return shown;
  let t = (performance.now() - track.t0) / 1000, from = [0, track.p0];
  for (const s of track.stops) { if (t <= s[0]) return s[0] > from[0] ? from[1] + (s[1] - from[1]) * (t - from[0]) / (s[0] - from[0]) : s[1]; from = s; }
  return from[1];
}
/* the bar from where it stands through points [seconds, fraction], straight between them; each leg takes at least as
   long as RATE allows (fast: the last fill, which may take its time from the points alone) */
function move(points, fast) {
  const p0 = at(); if (anim) anim.cancel();
  const frames = [{ transform: `scaleX(${p0.toFixed(4)})`, offset: 0 }], stops = []; let t = 0, v = p0;
  for (const [d, f] of points) { const to = Math.max(v, Math.min(1, f)); t += fast ? d : Math.max(d, (to - v) / RATE); stops.push([t, to]); v = to; }
  fill.style.transform = `scaleX(${v.toFixed(4)})`; shown = v;   // where the bar ends up (under the animation)
  track = null; if (still || t <= 0) return;
  track = { t0: performance.now(), p0, stops };
  for (const [tt, f] of stops) frames.push({ transform: `scaleX(${f.toFixed(4)})`, offset: tt / t });
  anim = fill.animate(frames, { duration: t * 1000, easing: 'linear' });
}
// the percent of the bar, never back; 100 only from done() (before it a step may have run its bar to its end)
function percent(f, ready) {
  const v = ready ? 100 : Math.min(99, Math.floor(Math.max(0, Math.min(1, f)) * 100));
  if (v > pctShown) { pctShown = v; pct.textContent = v + ' %'; }
}
function tick() { if (!ticking) return; percent(at()); requestAnimationFrame(tick); }

function finishStep() {
  if (!step) return;
  const t = performance.now() - step.t0;
  const name = step.text.replace(/[:…].*$/, ''); const [a, b] = took.get(name) || [0, 0]; took.set(name, [a + t, b + loading.aside() - step.aside]);
  since = performance.now();
  if (step.cal) { spentW += step.w; spentT += t; speed = spentT / spentW; }
  step = null;
}

// the parts of the bar: downloading the data, loading the code, building the city (main.js splits it into steps)
const PHASE = { data: [0, 0.1], code: [0.1, 0.13], build: [0.13, 1] };

const loading = {
  /** A step from fraction a to b with a weight in reference milliseconds; resolves once the bar has started moving.
      A step that reports its own progress (reported: true) moves the bar only through part(). Only the steps of the
      city tell the speed of the machine: loading the code is mostly the network. */
  async step(text, a, b, w, reported = false) {
    finishStep();
    label.textContent = text; percent(at());
    if (!ticking) { ticking = true; requestAnimationFrame(tick); }
    since = performance.now(); began ||= since; step = { text, a, b, w: reported ? 0 : w, t0: performance.now(), aside: loading.aside(), cal: !reported && w > 0 && a >= PHASE.build[0] };
    if (reported || !(b > a)) move([[0, a]]);
    else { const E = Math.max(0.15, w * speed / 1000); move([[E, a + K1 * (b - a)], [(T2 - 1) * E, a + 0.99 * (b - a)]]); }
    step.t0 = performance.now();
    await frame();
  },
  /** Progress inside a step that reports it (downloads, shader batches): f from 0 to 1 of the current step. */
  part(f, text) {
    if (text != null) label.textContent = text;
    if (!step) return;
    const v = step.a + (step.b - step.a) * Math.max(0, Math.min(1, f));
    if (v > shown) move([[0.25, v]]);
  },
  /** A part of the step is done: the time since the one before it goes to its name (the report of the phones). */
  within(part, ms) { if (step) parts.push([step.text.replace(/[:…].*$/, ''), part, ms]); },   // of the part to come: how much of it went to something
  did(part) { const t = performance.now(); if (step) parts.push([step.text.replace(/[:…].*$/, ''), part, t - since]); since = t; },
  /** Finish the bar before the ready event shows the main menu. */
  async done() {
    finishStep(); whole = performance.now() - began; ticking = false; move([[0.35, 1]], true); percent(1, true);
    if (anim) await anim.finished;
    box.hidden = true;
  },
  fail(text) {
    finishStep(); ticking = false; const p = at(); if (anim) anim.cancel(); track = null; shown = p; fill.style.transform = `scaleX(${p.toFixed(4)})`; label.textContent = text;
    box.classList.add('failed');
  },
  frame,
  /** ms in the pauses of the build so far: main.js gives it (src/core/pause.js), nothing here waits for the city's modules. */
  aside: () => 0,
  /** How long the loading took, its steps in turn: [name, ms, ms of it in the pauses], and their parts (the panel of F3). */
  times: () => ({ whole, parts, steps: [...took].map(([name, t]) => [name, ...t]) }),
};

export { PHASE, loading };

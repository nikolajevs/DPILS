import { LITE } from './device.js';
import { renderer } from './renderer.js';

/* ---------- GPU frame time ----------
   How long the video card worked on the frame, measured with EXT_disjoint_timer_query_webgl2: a query wraps
   renderFrame (the scene, the shadow map and the post-processing passes). The result arrives a few frames late,
   so gpuPoll reads whatever is ready without waiting; the HUD shows the average of the last second (perf.js).
   How late depends on the card: the busier it is, the more frames wait in the queue. No more than DEPTH queries are in
   flight; while they all wait, the next frames go unmeasured. (The oldest query used to be thrown away once more than
   four waited: with a card five frames behind none ever lived to its answer, and the HUD said "н/д" just when the card
   was the bottleneck.)
   A disjoint event (the driver reset its counters — a mode switch, a lost context) invalidates the queries in
   flight: they are thrown away. Without the extension (Firefox, some drivers) gpuOk is false and the HUD says
   "н/д" instead of a number.
   A phone has no such extension. What it can say is when the card was through with a frame: a fence behind its last call
   (behind), looked at between the frames until it has passed. That is the time the card still worked after the processor
   had finished with the frame, and not the whole of its work: the two work side by side. Asked for only while the check
   of the video card runs (src/game/gpu-test.js): looking for it keeps the page busy. */
const gl = renderer.getContext();
const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
const gpuOk = !!ext;
const DEPTH = 12, pending = [];
let active = null;
function gpuBegin() {
  if (!ext || active || pending.length >= DEPTH) return;
  active = gl.createQuery();
  gl.beginQuery(ext.TIME_ELAPSED_EXT, active);
}
function gpuEnd() {
  if (behind) fence();
  if (!ext || !active) return;
  gl.endQuery(ext.TIME_ELAPSED_EXT);
  pending.push(active); active = null;
}
let behind = null; const fences = [], wake = new MessageChannel();   // behind(ms): hears of every frame
wake.port1.onmessage = look;
function fence() { const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (!sync) return; fences.push({ sync, at: performance.now() }); if (fences.length === 1) wake.port2.postMessage(0); }
function look() {   // the oldest first; a new task each time: a fence never passes within one
  while (fences.length && (!behind || gl.getSyncParameter(fences[0].sync, gl.SYNC_STATUS) === gl.SIGNALED)) { const f = fences.shift(); gl.deleteSync(f.sync); behind?.(performance.now() - f.at); }
  if (fences.length) wake.port2.postMessage(0);
}
const gpuBehind = f => { behind = f; };
function gpuPoll() {   // milliseconds of the latest finished frame, or -1 when nothing is ready
  if (!ext) return -1;
  if (gl.getParameter(ext.GPU_DISJOINT_EXT)) { for (const q of pending) gl.deleteQuery(q); pending.length = 0; return -1; }
  let ms = -1;
  while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
    const q = pending.shift();
    ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
    gl.deleteQuery(q);
  }
  return ms;
}

/* ---------- no queue before the video card ----------
   When the card is the slower one the browser goes on taking frames for it until three or four wait. Nothing is won: the
   card has its next frame anyway, and what the screen shows is what the hand did three frames ago — 0.3 s on a phone that
   draws 10 frames a second at night (2026-12-27), so the aim swam. Here every frame leaves a fence, and a frame is begun
   only once at most one before it is still on the card: that one keeps the card at work while the processor makes the new
   one. A second one may wait where the processor needs nearly as long as the card: there the card would stand idle for the
   rest of a tick of the screen. LONG: a fence is waited for no longer; where four in a row did not pass, the page goes on without them.
   PACE.gpu, PACE.cpu: how long the two work on a frame, ms, smoothed. PACE.off draws as before (src/game/gpu-test.js). */
const PACE = { able: LITE, off: false, gpu: 0, cpu: 0 }, line = [], SLOT = 20, LONG = 4000;
let passed = 0, late = 0;
function paceMark(cpu) {   // a frame is given to the card: the processor worked on it for so long
  if (!PACE.able || PACE.off) return; const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (sync) line.push({ sync, at: performance.now() });
  PACE.cpu += (cpu - PACE.cpu) * 0.2;
}
function paceFull() {   // whether this tick is too early for a new frame
  const now = performance.now();
  while (line.length) {
    const f = line[0], done = PACE.off || gl.getSyncParameter(f.sync, gl.SYNC_STATUS) === gl.SIGNALED; if (done) late = 0; else if (now - f.at < LONG) break; else if (++late > 3) PACE.able = false;
    line.shift(); gl.deleteSync(f.sync); PACE.gpu += (now - Math.max(passed, f.at) - PACE.gpu) * 0.2; passed = now;
  }
  return PACE.able && line.length > (PACE.gpu > PACE.cpu + SLOT ? 1 : 2);
}

export { PACE, gpuBegin, gpuBehind, gpuEnd, gpuOk, gpuPoll, paceFull, paceMark };

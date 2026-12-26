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
   "н/д" instead of a number. */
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
  if (!ext || !active) return;
  gl.endQuery(ext.TIME_ELAPSED_EXT);
  pending.push(active); active = null;
}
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

export { gpuBegin, gpuEnd, gpuOk, gpuPoll };

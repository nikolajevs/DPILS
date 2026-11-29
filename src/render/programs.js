import { renderer, scene } from './renderer.js';
import { isStandIn } from './batch.js';

/* ---------- shader programs compiled beside the page ----------
   The first draw with a new shader program waits until the GPU has compiled and linked it: three reads its info log
   and its uniforms, and the browser has to finish the program to answer. With ANGLE on Direct3D a program of the city
   takes tens to hundreds of milliseconds, and the first draws of the city — the reflection cubes and the first frame —
   stopped the page for 15–25 s at a first visit and 3–10 s with the browser's shader cache (measured 2026-11-29 on
   an RTX 3050): the loading bar, the grid behind the card and the lobby stood still all that time.
   renderer.compile only asks for the programs, and with KHR_parallel_shader_compile the browser compiles them while
   the page goes on. whenReady waits for every program asked for so far, a frame at a time, asking each whether it is
   done (COMPLETION_STATUS_KHR: an answer, not a wait); the draws after it find the programs linked. A frame asks only
   up to the first program that is not done yet (three remembers the done ones): one question to the GPU process a
   frame. A program that is done is also read at once, a few milliseconds of them a frame (touch): its info log, its
   uniforms and attributes, which three reads at its first draw — questions that each wait for the GPU process, and
   in the middle of the cube shots, with the GPU busy drawing the city, they waited ~10 ms apiece (1–1.3 s in all).
   Without the extension three counts a program as ready at once, and nothing waits (as before).
   report(f): the share of the programs that are ready; limit: the most it waits (ms), whatever is left is then
   finished by its first draw. */
const touched = new WeakSet();
function touch(list, n, ms) {
  const t0 = performance.now();
  for (let i = 0; i < n && performance.now() - t0 < ms; i++) { const p = list[i]; if (!touched.has(p)) { touched.add(p); p.getUniforms(); p.getAttributes(); } }
}
async function whenReady(report, nextFrame, limit = 60000) {
  const t0 = performance.now();
  for (;;) {
    const list = renderer.info.programs || [];
    let ready = 0; while (ready < list.length && list[ready].isReady()) ready++;
    touch(list, ready, 8);
    if (report) report(list.length ? ready / list.length : 1);
    if ((ready >= list.length && list.every(p => touched.has(p))) || performance.now() - t0 > limit) return;
    await nextFrame();
  }
}

/* A shader program depends on the material, on the kind of object (instanced or not, receiving shadows), on the lights
   and on the target drawn into, so one object of each combination of the first two stands for all (combos), and
   renderer.compile is given the scene with that object alone (and the lights): it compiles everything it is given. */
function combos() {
  const seen = new Set(), objs = [];
  scene.traverse(o => {
    if (!o.layers.mask || isStandIn(o)) return;   // not drawn: a mesh cut into tiles, a piece drawn by its batch (src/render/batch.js)
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) { const k = m.uuid + (o.isInstancedMesh ? 'i' : o.isBatchedMesh ? 'b' : '') + (o.receiveShadow ? 'r' : '') + (o.isPoints ? 'p' : o.isLine ? 'l' : o.isSprite ? 's' : ''); if (!seen.has(k)) { seen.add(k); objs.push(o); } }
  });
  return objs;
}
// the programs of objs[i…] asked for, into the target set now, for at most `ms` milliseconds; the index it stopped at
function compileSome(objs, i, cam, ms = Infinity) {
  const all = scene.children, lights = all.filter(o => o.isLight), t0 = performance.now();
  try { while (i < objs.length && performance.now() - t0 < ms) { scene.children = lights.concat([objs[i++]]); renderer.compile(scene, cam); } }
  finally { scene.children = all; }
  return i;
}

export { combos, compileSome, whenReady };

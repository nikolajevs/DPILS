import * as THREE from 'three';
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
   done (COMPLETION_STATUS_KHR, with the queue bounded in warmUp); the draws find the programs linked. A frame asks only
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
async function whenReady(report, nextFrame, limit = 60000, target = renderer) {
  const t0 = performance.now();
  for (;;) {
    const list = target.info.programs || [];
    let ready = 0; while (ready < list.length && list[ready].isReady()) ready++;
    touch(list, ready, 8);
    if (report) report(list.length ? ready / list.length : 1);
    if ((ready >= list.length && list.every(p => touched.has(p))) || performance.now() - t0 > limit) return;
    await nextFrame();
  }
}

// renderer.compile covers the colour pass only. WebGLShadowMap uses depth materials with no scene fog,
// the same lights, and (for PCF) the opposite face. Compile those variants too, including the animated
// models whose shadows lamp-shadows.js enables only when they first get near the camera.
function compileShadows(r, root, cam) {
  if (!r.shadowMap.enabled) return;
  const stage = new THREE.Scene(), seen = new Set();
  stage.children = root.children.filter(o => o.isLight);
  root.traverse(o => {
    if (!o.isMesh || !o.layers.mask || isStandIn(o)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!o.castShadow && !(m.userData.noTerr && !m.transparent)) continue;
      const side = m.shadowSide ?? (m.side === THREE.DoubleSide ? THREE.DoubleSide : m.side === THREE.FrontSide ? THREE.BackSide : THREE.FrontSide);
      const alphaTest = m.alphaToCoverage ? 0.5 : m.alphaTest;
      const morph = o.geometry.morphAttributes;
      const key = [side, o.customDepthMaterial?.id, m.map?.channel, m.alphaMap?.channel, alphaTest > 0,
        o.isSkinnedMesh, o.isBatchedMesh, o.isInstancedMesh, !!o.instanceColor, !!o.geometry.attributes.normal,
        morph.position?.length, morph.normal?.length, morph.color?.length].join('/');
      if (seen.has(key)) continue;
      seen.add(key);
      const depth = new THREE.MeshDepthMaterial({ side, alphaTest, map: m.map || null, alphaMap: m.alphaMap || null });
      if (o.customDepthMaterial) {
        depth.depthPacking = o.customDepthMaterial.depthPacking;
        depth.onBeforeCompile = o.customDepthMaterial.onBeforeCompile;
      }
      // Borrow geometry and mesh flags without moving the real object or touching its materials.
      const sample = Object.create(o);
      sample.children = []; sample.material = depth;
      stage.children.push(sample);
    }
  });
  r.compile(stage, cam);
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
// Stop at the time budget or once the next batch of distinct programs is queued. Many materials share
// a program, and an object can bring along more than one (children or a two-sided material).
function compileSome(objs, i, cam, ms = Infinity, stopAt = Infinity) {
  const all = scene.children, lights = all.filter(o => o.isLight), t0 = performance.now();
  try { while (i < objs.length && performance.now() - t0 < ms && renderer.info.programs.length < stopAt) { scene.children = lights.concat([objs[i++]]); renderer.compile(scene, cam); } }
  finally { scene.children = all; }
  return i;
}

// Give the driver time to finish the first draw. A texture upload on the very next frame can otherwise
// wait synchronously for all of that work. A zero-timeout poll keeps the loading screen responsive.
async function finishFirstDraw(nextFrame) {
  const gl = renderer.getContext(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return;
  try {
    gl.flush();
    const until = performance.now() + 15000;
    do { await nextFrame(); }
    while (performance.now() < until && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED);
  } finally { gl.deleteSync(sync); }
}

export { combos, compileShadows, compileSome, finishFirstDraw, whenReady };

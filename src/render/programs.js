import * as THREE from 'three';
import { renderer, scene } from './renderer.js';
import { isStandIn, toBatch } from './batch.js';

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
// only(object), here and in combos: a tool that looks at one place asks for the programs of what is seen there.
function compileShadows(r, root, cam, only) {
  if (!r.shadowMap.enabled) return;
  const seen = new Set(), samples = [];
  root.traverse(o => { if (o.isMesh && o.layers.mask && !isStandIn(o) && (!only || only(o))) samples.push(...shadowSamples(o, seen)); });
  compileSamples(r, root, cam, samples);
}
function compileSamples(r, root, cam, samples) {
  if (!samples.length) return;
  const stage = new THREE.Scene(); stage.children = root.children.filter(o => o.isLight).concat(samples);
  r.compile(stage, cam);
}
// what draws o into a shadow map, but for the variants of seen
function shadowSamples(o, seen) {
    const out = [];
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
        if (o.customDepthMaterial.defines) depth.defines = o.customDepthMaterial.defines;   // the heights in the vertices (src/render/world-space.js)
      }
      // Borrow geometry and mesh flags without moving the real object or touching its materials.
      const sample = Object.create(o);
      sample.children = []; sample.material = depth;
      out.push(sample);
    }
    return out;
}

/* A shader program depends on the material, on the kind of object (instanced or not, receiving shadows), on the lights
   and on the target drawn into, so one object of each combination of the first two stands for all (combos), and
   renderer.compile is given the scene with that object alone (and the lights): it compiles everything it is given. */
const comboKey = (o, m) => m.uuid + (o.isInstancedMesh ? 'i' : o.isBatchedMesh ? 'b' : '') + (o.receiveShadow ? 'r' : '') + (o.isPoints ? 'p' : o.isLine ? 'l' : o.isSprite ? 's' : '');
const materialsOf = o => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []);
function combos(only) {
  const seen = new Set(), objs = [];
  scene.traverse(o => {
    if (!o.layers.mask || isStandIn(o) || (only && !only(o))) return;   // not drawn: a mesh cut into tiles, a piece drawn by its batch (src/render/batch.js)
    for (const m of materialsOf(o)) { const k = comboKey(o, m); if (!seen.has(k)) { seen.add(k); objs.push(o); } }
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

/* ---------- asked for while the city is built ----------
   At a first visit the programs were most of the wait: some 240 of them, asked for only when the city stood, 15 s and
   more of the loading screen on a laptop with an RTX 3050 — while the video driver had had nothing to do for the whole
   build before. askEarly, called after each step of the build (src/main.js) with what it has drawn, asks for them then:
   the driver compiles them beside the build, and warmUp (src/render/post.js) finds most of them done.
   A few milliseconds a frame between the slices of the build, no more than QUEUE of them waiting at a time (see warmUp).
   What the batches will take (src/render/batch.js, made only when all of the city stands) is asked for as a batch draws
   it: a stand-in with the flag of a batch. Only where the browser compiles beside the page (KHR_parallel_shader_compile).
   roots: the scene, and what joins it later (the samples of the players and the guns); target(): sets the target the
   scene is drawn into; first: what else to ask for, once ([a function, …]). */
const QUEUE = 12;
const early = { seen: new Set(), shadows: new Set(), queue: [], on: false, over: false };
function askEarly(roots, before, cam, target, nextFrame, first) {
  if (early.over || !renderer.extensions.has('KHR_parallel_shader_compile')) return;
  if (!early.seen.size) early.queue.push(...first);
  const batched = toBatch(before);
  for (const root of roots) root.traverse(o => {
    if (!o.layers.mask || isStandIn(o) || !o.material) return;
    let s = o;
    const b = batched.get(o); if (b === -1) return;
    if (b === 1) { s = Object.create(o); s.children = []; s.isBatchedMesh = true; s._colorsTexture = null; }
    let fresh = false; for (const m of materialsOf(o)) { const k = comboKey(s, m); if (!early.seen.has(k)) { early.seen.add(k); fresh = true; } }
    if (fresh) early.queue.push(() => { const all = scene.children; scene.children = all.filter(o => o.isLight).concat([s]); try { renderer.compile(scene, cam); } finally { scene.children = all; } });
    if (o.isMesh && renderer.shadowMap.enabled) for (const d of shadowSamples(s, early.shadows)) early.queue.push(() => compileSamples(renderer, scene, cam, [d]));
  });
  if (!early.on) { early.on = true; pumpEarly(cam, target, nextFrame).catch(e => console.warn('shaders: ' + e.message)); }
}
async function pumpEarly(cam, target, nextFrame) {
  while (!early.over) {
    await nextFrame(); if (early.over) break;
    const list = renderer.info.programs; let ready = 0; while (ready < list.length && list[ready].isReady()) ready++;
    touch(list, ready, 4);
    if (!early.queue.length) { if (ready >= list.length && list.every(p => touched.has(p))) break; continue; }
    const t0 = performance.now();
    try { while (early.queue.length && list.length < ready + QUEUE && performance.now() - t0 < 8) { target(); early.queue.shift()(); } }
    finally { renderer.setRenderTarget(null); }
  }
  early.on = false;
}
function endEarly() { early.over = true; early.queue.length = 0; }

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

export { askEarly, combos, compileShadows, compileSome, endEarly, finishFirstDraw, whenReady };

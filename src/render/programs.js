import * as THREE from 'three';
import { renderer, scene } from './renderer.js';
import { isStandIn, layered, toBatch } from './batch.js';
import { AS_BATCH, BAKED, batchDepth, batchTwin } from './world-space.js';
import { SLICE } from '../core/pause.js';
import { shallow } from '../core/shallow.mjs';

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
   report(f): the share of the programs that are ready; limit: the most it waits (ms), whatever is left is then
   finished by its first draw. */
const touched = new WeakSet();
const STAT = { early: 0, all: 0, left: 0, wait: 0 };   // how many programs were done by the end of the build, how many there were at the first frame, how many requests had not had their turn by then; how long the page stood still over its questions, ms (the panel of F3)
/* Chrome on Android has no such extension (a third of a percent of its visitors do: web3dsurvey.com, December 2026), and
   three counts every program there as ready at once. So nothing was asked for while the city was built, the process of
   the video card had nothing to do for two minutes, and then the page stood still for 75 s while it compiled all 230
   programs one after another (a Mali-G76, 2026-12-26). But asking alone never stops the page: the request goes to that
   process and is compiled there, in turn. Only a question about the program waits — and a fence set behind the request
   can be looked at without waiting: once it has passed, so has all that was asked for before it.
   settle(target): a fence behind the programs asked for since the last call; what stands before a passed one is done.
   A finished program still has to be put together at the first question about it, and the page stood still for that,
   30 ms for each of 273 on the same phone. validateProgram asks for the same and never waits, so it goes before the fence.
   How long each took, as near as a page that looks once a frame can tell, is kept for the report of the phone (SHADER_LOG,
   by its name left out of the comparison of tools/ready.mjs): what was uploaded to the video card in the meantime stood in the same line. */
const beside = target => target.extensions.has('KHR_parallel_shader_compile');
const asked = new WeakSet(), linked = new WeakSet(), fences = new WeakMap();   // fences: renderer → [{ sync, list }], the oldest first
const nameOf = p => { const k = p.cacheKey.split(',').pop(); return /^[\w|-]{2,40}$/.test(k) ? k.replace(/\|.*/, '') : p.name || p.type; };
const SHADER_LOG = { last: 0, busy: 0, list: [] };   // when the last one was seen done, how long the line was busy, [name, ms] of each
function timed(passed) {
  if (!passed.length) return;
  const t = performance.now(), ms = t - Math.max(SHADER_LOG.last, passed[0].at), names = passed.flatMap(f => f.names); SHADER_LOG.last = t; SHADER_LOG.busy += ms;
  for (const n of names) SHADER_LOG.list.push([n, ms / names.length]);
}
function settle(target, extra = '') {   // extra: what else has been asked for, no program of three
  const gl = target.getContext(), lost = gl.isContextLost(); let q = fences.get(target); if (!q) fences.set(target, q = []);
  const list = (target.info.programs || []).filter(p => !asked.has(p));
  if (list.length || extra) { for (const p of list) { asked.add(p); if (!lost) gl.validateProgram(p.program); } q.push({ sync: lost ? null : gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), list, at: performance.now(), names: extra ? [extra, ...list.map(nameOf)] : list.map(nameOf) }); gl.flush(); }
  const passed = [];
  while (q.length && (lost || !q[0].sync || gl.getSyncParameter(q[0].sync, gl.SYNC_STATUS) === gl.SIGNALED)) { const f = q.shift(); if (f.sync) gl.deleteSync(f.sync); for (const p of f.list) linked.add(p); passed.push(f); }
  if (target === renderer) timed(passed);
}
const isDone = (p, target) => (beside(target) ? p.isReady() : linked.has(p));
function touch(list, n, ms, target) {
  const t0 = performance.now();
  for (let i = 0; i < n && performance.now() - t0 < ms; i++) if (!touched.has(list[i])) read(list[i], target);
  STAT.wait += performance.now() - t0;
}
/* three asks for the logs of a program and of both its shaders too, three more questions; and after validateProgram the log
   tells of samplers that have no texture yet. So where that went before, only whether the program has been linked. */
function read(p, target) {
  touched.add(p); const all = beside(target), gl = target.getContext();
  target.debug.checkShaderErrors = all;
  try { p.getUniforms(); p.getAttributes(); } finally { target.debug.checkShaderErrors = true; }
  if (!all && !gl.isContextLost() && !gl.getProgramParameter(p.program, gl.LINK_STATUS)) console.error(`shaders: ${p.type} ${p.name} was not linked: ${gl.getProgramInfoLog(p.program)}`);
}
async function whenReady(report, nextFrame, limit = 60000, target = renderer) {
  const t0 = performance.now();
  for (;;) {
    if (!beside(target)) settle(target);
    const list = target.info.programs || [];
    let ready = 0; while (ready < list.length && isDone(list[ready], target)) ready++;
    if (beside(target) || ready >= list.length) touch(list, ready, beside(target) ? 8 : SLICE, target);   // (compiled one after another, a question about a program that is done waits for those behind it too)
    if (report) report(list.length ? ready / list.length : 1);
    if ((ready >= list.length && list.every(p => touched.has(p))) || performance.now() - t0 > limit) return;
    await nextFrame();
  }
}

// until the programs of these materials are done (renderer.compile returns them), whatever else is being asked for meanwhile
async function whenDone(materials, limit = 20000) {
  const t0 = performance.now(), list = [...materials].map(m => renderer.properties.get(m).currentProgram).filter(Boolean);
  for (;;) {
    if (!beside(renderer)) settle(renderer);
    if (list.every(p => isDone(p, renderer))) { if (!beside(renderer)) touch(list, list.length, Infinity, renderer); return; }
    if (performance.now() - t0 > limit) return;
    await new Promise(r => setTimeout(r, 10));
  }
}

// renderer.compile covers the colour pass only. WebGLShadowMap uses depth materials with no scene fog,
// the same lights, and (for PCF) the opposite face. Compile those variants too, including the animated
// models whose shadows lamp-shadows.js enables only when they first get near the camera.
// only(object), here and in combos: a tool that looks at one place asks for the programs of what is seen there.
// The rain cover alone also needs depth programs with shadows off, every caster double-sided.
function compileShadows(r, root, cam, only, side) {
  if (!r.shadowMap.enabled && side === undefined) return;
  const seen = new Set(), samples = [];
  root.traverse(o => { if (o.isMesh && o.layers.mask && !isStandIn(o) && (!only || only(o))) samples.push(...shadowSamples(o, seen, side)); });
  compileSamples(r, root, cam, samples);
}
function compileSamples(r, root, cam, samples) {
  if (!samples.length) return;
  const stage = new THREE.Scene(); stage.children = root.children.filter(o => o.isLight).concat(samples);
  r.compile(stage, cam);
}
// what draws o into a shadow map, but for the variants of seen
function shadowSamples(o, seen, forceSide) {
    const out = [];
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!o.castShadow && !(m.userData.noTerr && !m.transparent)) continue;
      const side = forceSide ?? m.shadowSide ?? (m.side === THREE.DoubleSide ? THREE.DoubleSide : m.side === THREE.FrontSide ? THREE.BackSide : THREE.FrontSide);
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
        if (o.customDepthMaterial.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) depth.customProgramCacheKey = o.customDepthMaterial.customProgramCacheKey;   // its program goes by a name of its own (renderer.js hook): without it another one was compiled
        if (o.customDepthMaterial.defines) depth.defines = o.customDepthMaterial.defines;   // the heights in the vertices (src/render/world-space.js)
      }
      // Borrow geometry and mesh flags without moving the real object or touching its materials.
      const sample = shallow(o);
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
   it: a stand-in with the flag of a batch.
   Where the programs are compiled one after another (settle), only LINE of them wait at a time: whatever else the page
   has to ask the video card for in the middle of the build waits for all of them. They are read in warmUp.
   shortLine: while the finished pieces of the city are sent (batchStatic), one at a time. Whatever is sent lies in a buffer
   of 16 MB till that process has come to it, and a full buffer stops the page: behind six programs a Mali-G76 stood
   still for 11 s of the 15 that step took (2026-12-27).
   roots: the scene, and what joins it later (the samples of the players and the guns); target(): sets the target the
   scene is drawn into; first: what else to ask for, once ([a function, …]). */
const QUEUE = 12, LINE = 6;
const early = { seen: new Set(), shadows: new Set(), queue: [], on: false, over: false, run: null, line: LINE };
/* What a program depends on in a geometry: which attributes it has, not what lies in them. By the time a request gets
   its turn a batch may have taken the geometry of its piece (o.geometry = EMPTY), and a program without the normals was
   compiled for nothing: 35 of them on a phone. So the request keeps the names alone, and none of the arrays. */
const NONE = new Float32Array(0), shells = new WeakMap();
function shell(g) {
  let s = shells.get(g); if (s) return s;
  const bare = a => new THREE.BufferAttribute(NONE, a.itemSize);
  s = new THREE.BufferGeometry(); for (const n in g.attributes) s.setAttribute(n, bare(g.attributes[n]));
  for (const n in g.morphAttributes) s.morphAttributes[n] = g.morphAttributes[n].map(bare);
  shells.set(g, s); return s;
}
function askEarly(roots, before, cam, target, nextFrame, first) {
  if (early.over) return;
  if (!early.seen.size) early.queue.push(...first);
  const batched = toBatch(before);
  for (const root of roots) root.traverse(o => {
    if (!o.layers.mask || isStandIn(o) || !o.material) return;
    const b = o.userData.batched ? 1 : batched.get(o); if (b === -1) return;
    const s = shallow(o); s.children = []; s.geometry = shell(o.geometry);
    if (b === 1) { s.isBatchedMesh = true; s._colorsTexture = null; }
    let fresh = false; for (const m of materialsOf(o)) { const k = comboKey(s, m); if (!early.seen.has(k)) { early.seen.add(k); fresh = true; } }
    if (b === 1 && BAKED && !layered(o.material)) { const m = o.material; s.isBatchedMesh = AS_BATCH; if (fresh) s.material = batchTwin(m, !m.userData.noTerr, renderer); s.customDepthMaterial = batchDepth(m, o.customDepthMaterial, renderer); }   // as batchStatic does
    if (fresh) early.queue.push(() => { const all = scene.children; scene.children = all.filter(o => o.isLight).concat([s]); try { renderer.compile(scene, cam); } finally { scene.children = all; } });
    if (o.isMesh && renderer.shadowMap.enabled) for (const d of shadowSamples(s, early.shadows)) early.queue.push(() => compileSamples(renderer, scene, cam, [d]));
  });
  early.run = () => pumpEarly(cam, target, nextFrame).catch(e => console.warn('shaders: ' + e.message)); pump();
}
/* Materials that are drawn in batches alone (src/render/batch.js singles), asked for before the first mesh of them
   stands: a root for askEarly. Of a geometry a program wants to know only what is here. */
function inBatches(materials) {
  const g = new THREE.BufferGeometry(), root = new THREE.Group();
  for (const [n, k] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) g.setAttribute(n, new THREE.BufferAttribute(NONE, k));
  for (const m of materials) { const o = new THREE.Mesh(g, m); o.receiveShadow = o.userData.batched = true; root.add(o); }
  return root;
}
const shortLine = on => { early.line = on ? 1 : LINE; };
const pump = () => { if (!early.on && early.run) { early.on = true; early.run(); } };
// programs of something that is not in the scene, asked for in the same line: f() compiles a few of them. Once the line is closed (warmUp) it does nothing
function askMore(f) { if (!early.over) { early.queue.push(f); pump(); } }
async function pumpEarly(cam, target, nextFrame) {
  const side = beside(renderer);
  while (!early.over) {
    await nextFrame(); if (early.over) break;
    if (!side) settle(renderer);
    const list = renderer.info.programs; let ready = 0; while (ready < list.length && isDone(list[ready], renderer)) ready++;
    if (side) touch(list, ready, 4, renderer);
    if (!early.queue.length) { if (ready >= list.length && (!side || list.every(p => touched.has(p)))) break; continue; }
    const t0 = performance.now(), most = side ? QUEUE : early.line;
    try { while (early.queue.length && list.length < ready + most && performance.now() - t0 < 8) { target(); early.queue.shift()(); if (!side) settle(renderer); } }
    finally { renderer.setRenderTarget(null); }
  }
  early.on = false;
}
function endEarly() {
  if (!beside(renderer)) settle(renderer);
  STAT.early = renderer.info.programs.filter(p => isDone(p, renderer)).length; STAT.left = early.queue.length;
  early.over = true; early.queue.length = 0;
}

// Give the driver time to finish the first draw. A texture upload on the very next frame can otherwise
// wait synchronously for all of that work. A zero-timeout poll keeps the loading screen responsive.
async function finishFirstDraw(nextFrame) {
  STAT.all = renderer.info.programs.length;
  const gl = renderer.getContext(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return;
  try {
    gl.flush();
    const until = performance.now() + 15000;
    do { await nextFrame(); }
    while (performance.now() < until && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED);
  } finally { gl.deleteSync(sync); }
}

// asked for by hand (src/render/pack-city.js): only noted in the line, for the report
function noteAsked(name) { if (!beside(renderer)) settle(renderer, name); }

export { SHADER_LOG, STAT as SHADERS, askEarly, askMore, combos, compileShadows, compileSome, endEarly, finishFirstDraw, inBatches, noteAsked, shortLine, whenDone, whenReady };

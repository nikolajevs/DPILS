import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { onePass, worldSpace } from '../render/world-space.js';
import { modelTextures } from '../render/shrink.js';
import { TOUCH } from '../render/device.js';
import { countMemory } from '../render/vram.js';
import { CARS } from '../../server/combat.mjs';
import { CAR_SPEC } from '../../server/vehicles.mjs';

/* ---------- the garage of the stash: the chosen car, turning on a lit floor (src/game/stash.js) ----------
   The cars are the models/car_*.glb of tools/car.mjs (metres, the nose along +x, the tyres on y = 0, the middle of the
   wheelbase at the origin; meshopt geometry, WebP textures — the loader of the characters). The page does not load them
   for the city: the garage is the first to want them, so it loads only the car shown, in a small renderer of its own
   made when the garage tab opens. Closing the stash gives everything back — the renderer, its context, the geometry and
   the textures (2–3 MB of file, more in the GPU) — the browser keeps the files in its cache for the next opening.
   Every material is worldSpace: the page lifts all shaders by the terrain height, the garage stands at its own origin.
   The car starts at a three-quarter view. Render only on demand unless the player turns on the turntable. */
const FRONT = -2.46;
let renderer = null, scene = null, camera = null, spin = null, shade = null, raf = 0, lastT = 0, canvas = null, ro = null;
let loaderP = null, want = '', shown = null, yaw = FRONT, pointer = null, lastX = 0, rotating = false, visible = false;
const cache = new Map();   // key → the promise of its model (null if it did not come)

function loader() {
  return loaderP || (loaderP = import('three/addons/libs/meshopt_decoder.module.js').then(({ MeshoptDecoder }) => {
    const L = modelTextures(new GLTFLoader()); L.setMeshoptDecoder(MeshoptDecoder); return L;
  }));
}
function load(key) {
  if (cache.has(key)) return cache.get(key);
  const car = CARS.find(c => c.key === key);
  const p = !car ? Promise.resolve(null) : loader().then(L => new Promise(res => L.load(car.file, g => {
    const root = g.scene;
    root.traverse(o => { if (o.isMesh) { onePass(worldSpace(o.material)); o.castShadow = true; o.receiveShadow = true; } });
    const spec = CAR_SPEC[key];
    root.position.x -= (spec.x0 + spec.x1) / 2;
    res(root);
  }, undefined, () => res(null)))).catch(() => null);
  cache.set(key, p);
  return p;
}

function build() {
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch (e) { renderer = null; return false; }
  countMemory(renderer.getContext());   // src/render/vram.js
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TOUCH ? 1 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(26, 2, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0xdce9ff, 0x988675, 1.2));
  const key = new THREE.DirectionalLight(0xffe3bd, 3.2);
  key.position.set(-5, 6, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  const sc = key.shadow.camera; sc.left = -3.4; sc.right = 3.4; sc.top = 3.4; sc.bottom = -3.4; sc.near = 1; sc.far = 20;
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffb358, 3.4); rim.position.set(-4, 3, -5); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xc8e4ff, 1.6); fill.position.set(4, 4, 5); scene.add(fill);
  // Reflect the warm windows of the workshop in the paint and glass. Only a small lighting map goes to the GPU.
  const room = scene, image = new Image();
  image.onload = () => {
    if (scene !== room) return;
    const env = document.createElement('canvas'); env.width = 512; env.height = 256;
    env.getContext('2d').drawImage(image, 0, 0, env.width, env.height);
    const map = new THREE.CanvasTexture(env);
    map.mapping = THREE.EquirectangularReflectionMapping; map.colorSpace = THREE.SRGBColorSpace;
    room.environment = map; room.environmentIntensity = 1.6; invalidate();
  };
  image.src = './textures/garage-workshop.webp';
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), worldSpace(new THREE.ShadowMaterial({ opacity: 0.55, depthWrite: false })));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = -2; scene.add(floor);
  spin = new THREE.Group(); scene.add(spin);
  // Soft contact shadow under the chassis, on top of the illustrated concrete.
  const fade = document.createElement('canvas'); fade.width = fade.height = 256;
  const g = fade.getContext('2d'), grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, '#fff'); grad.addColorStop(0.55, 'rgba(255,255,255,.75)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  const fadeTex = new THREE.CanvasTexture(fade);
  shade = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.1), worldSpace(new THREE.MeshBasicMaterial({ color: 0x030711, map: fadeTex, transparent: true, opacity: 0.94, depthWrite: false })));
  shade.rotation.x = -Math.PI / 2; shade.renderOrder = -1; spin.add(shade);
  ro = new ResizeObserver(fit); ro.observe(canvas);
  return true;
}
function fit() {
  if (!renderer || !canvas) return;
  const r = canvas.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  renderer.setSize(w, h, false); camera.aspect = w / h;
  const S = CAR_SPEC[want];
  if (!S) return;
  shade.scale.set(Math.min(1, (S.x1 - S.x0) / 4.1), Math.min(1, S.hw / 0.8), 1);   // drawn for a car, smaller under the quad
  // Leave room for the bumpers at every angle, including in a narrow portrait viewport.
  const span = Math.max((S.h + 0.9) / 0.65, Math.hypot(S.x1 - S.x0, S.hw * 2) / (camera.aspect * 0.77));
  const d = span / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  const y = S.h * 0.5 + span * 0.025;
  camera.position.set(0, y + d * 0.22, d); camera.lookAt(0, y, 0); camera.updateProjectionMatrix();
  invalidate();
}
function invalidate() {
  if (!raf && visible && shown) raf = requestAnimationFrame(tick);
}
function tick(t) {
  raf = 0;
  if (rotating && pointer == null) yaw += Math.min(0.05, (t - lastT) / 1000) * 0.38;
  lastT = t; spin.rotation.y = yaw;
  renderer.render(scene, camera);
  if (rotating && pointer == null) invalidate();
}
function setRotation(on) { rotating = on; invalidate(); }
function turnGarage(delta) { yaw = delta == null ? FRONT : yaw + delta; invalidate(); }
function zoomGarage(factor) {
  if (!camera || camera.zoom === factor) return;
  camera.zoom = factor; camera.updateProjectionMatrix(); invalidate();
}
function wire() {
  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    pointer = e.pointerId; lastX = e.clientX; canvas.setPointerCapture(pointer);
  });
  canvas.addEventListener('pointermove', e => {
    if (pointer !== e.pointerId) return;
    turnGarage((e.clientX - lastX) * 0.012); lastX = e.clientX;
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; invalidate(); });
}

/* show a car in the canvas (made on first use); onState: 'loading' | 'ready' | 'missing' | 'nogl' */
function showCar(el, key, onState) {
  if (canvas !== el) { hideGarage(); canvas = el; wire(); }
  if (!renderer && !build()) { onState('nogl'); return; }
  visible = true; pointer = null;
  if (want === key && shown) { fit(); onState('ready'); return; }
  if (shown) spin.remove(shown);
  shown = null; want = key; yaw = FRONT; onState('loading');
  const request = load(key);
  request.then(m => {
    if (want !== key || cache.get(key) !== request || !renderer) return;
    if (!m) { cache.delete(key); onState('missing'); return; }
    shown = m; spin.add(m); fit(); onState('ready');
  });
}
// The garage tab was left: stop drawing, keep the scene for a quick return.
function pauseGarage() { visible = false; pointer = null; cancelAnimationFrame(raf); raf = 0; }
// the stash was closed: give everything back
function hideGarage() {
  pauseGarage();
  if (ro) { ro.disconnect(); ro = null; }
  const seen = new Set();
  const drop = o => o && o.traverse(n => {
    if (n.geometry && !seen.has(n.geometry)) { seen.add(n.geometry); n.geometry.dispose(); }
    for (const m of [].concat(n.material || [])) {
      if (seen.has(m)) continue; seen.add(m);
      for (const v of Object.values(m)) if (v && v.isTexture && !seen.has(v)) { seen.add(v); if (v.source && v.source.data && v.source.data.close) v.source.data.close(); v.dispose(); }
      m.dispose();
    }
  });
  for (const p of cache.values()) p.then(drop);
  cache.clear();
  if (scene) {
    scene.environment?.dispose();
    scene.traverse(o => o.shadow?.dispose());
    drop(scene);
  }
  if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
  renderer = scene = camera = spin = shade = shown = canvas = null; want = ''; rotating = false;
}
const garageState = () => ({ renderer: !!renderer, shown: want, loaded: cache.size });   // for the tools

export { showCar, pauseGarage, hideGarage, garageState, setRotation, turnGarage, zoomGarage };

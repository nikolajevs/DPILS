import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { worldSpace } from '../render/world-space.js';
import { modelTextures } from '../render/shrink.js';
import { TOUCH } from '../render/device.js';
import { reduceMotion } from '../core/env.js';
import { CARS } from '../../server/combat.mjs';

/* ---------- the garage of the stash: the chosen car, turning on a lit floor (src/game/stash.js) ----------
   The cars are the models/car_*.glb of tools/car.mjs (metres, the nose along +x, the tyres on y = 0, the middle of the
   wheelbase at the origin; meshopt geometry, WebP textures — the loader of the characters). The page does not load them
   for the city: the garage is the first to want them, so it loads only the car shown, in a small renderer of its own
   made when the garage tab opens. Closing the stash gives everything back — the renderer, its context, the geometry and
   the textures (2–3 MB of file, more in the GPU) — the browser keeps the files in its cache for the next opening.
   Every material is worldSpace: the page lifts all shaders by the terrain height, the garage stands at its own origin.
   The car turns by itself; the pointer turns it by hand. */
let renderer = null, scene = null, camera = null, spin = null, raf = 0, lastT = 0, canvas = null, ro = null;
let loaderP = null, want = '', shown = null, yaw = 0.7, dragging = false, lastX = 0, idleAt = 0, onState = () => {};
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
    root.traverse(o => { if (o.isMesh) { worldSpace(o.material); o.castShadow = true; o.receiveShadow = true; } });
    res(root);
  }, undefined, () => res(null)))).catch(() => null);
  cache.set(key, p);
  return p;
}

function build() {
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
  catch (e) { renderer = null; onState('nogl'); return false; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TOUCH ? 1 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(28, 2, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0xc9d8ec, 0x1a1612, 0.75));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.6);
  key.position.set(4, 7, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  const sc = key.shadow.camera; sc.left = -3.4; sc.right = 3.4; sc.top = 3.4; sc.bottom = -3.4; sc.near = 1; sc.far = 20;
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb6ff, 1.2); rim.position.set(-5, 3, -4); scene.add(rim);
  // the floor of the garage: dark concrete fading into the dark around it (no edge, no plate), the car's shadow on it,
  // and a soft amber glow under the car, the colour of the stash
  const fade = document.createElement('canvas'); fade.width = fade.height = 256;
  const g = fade.getContext('2d'), grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, '#fff'); grad.addColorStop(0.55, 'rgba(255,255,255,.75)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  const fadeTex = new THREE.CanvasTexture(fade);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64), worldSpace(new THREE.MeshLambertMaterial({ color: 0x06080b, alphaMap: fadeTex, transparent: true, depthWrite: false })));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48), worldSpace(new THREE.MeshBasicMaterial({ color: 0xf0b429, alphaMap: fadeTex, transparent: true, opacity: 0.08, depthWrite: false })));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.003; scene.add(glow);
  spin = new THREE.Group(); scene.add(spin);
  ro = new ResizeObserver(fit); ro.observe(canvas);
  fit();
  return true;
}
function fit() {
  if (!renderer || !canvas) return;
  const r = canvas.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  renderer.setSize(w, h, false); camera.aspect = w / h;
  // the whole car in the frame whatever the shape of the box: ~4.7 m across at the middle (the Volga is 4.8 m long, seen turned)
  const span = 4.7, d = Math.max(span / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(1, camera.aspect)), 6.5);
  camera.position.set(0, d * 0.3, d); camera.lookAt(0, 0.6, 0); camera.updateProjectionMatrix();
}
function tick(t) {
  raf = requestAnimationFrame(tick);
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0); lastT = t;
  if (!dragging && !reduceMotion && t > idleAt) yaw += dt * 0.35;
  spin.rotation.y = yaw;
  renderer.render(scene, camera);
}
function wire() {
  canvas.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!dragging) return; yaw += (e.clientX - lastX) * 0.01; lastX = e.clientX; });
  const up = () => { dragging = false; idleAt = performance.now() + 2500; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
}

/* show a car in the canvas (made on first use); onS: told 'loading' | 'ready' | 'missing' | 'nogl' */
function showCar(el, key, onS) {
  if (onS) onState = onS;
  if (canvas !== el) { hideGarage(); canvas = el; wire(); }
  if (!renderer && !build()) return;
  if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(tick); }
  if (want === key && shown) { onState('ready'); return; }
  want = key; onState('loading');
  load(key).then(m => {
    if (want !== key || !renderer) return;
    if (shown) spin.remove(shown);
    shown = m; if (!m) { onState('missing'); return; }
    spin.add(m); onState('ready');
  });
}
// the garage tab was left: stop drawing, keep the scene for a quick return
function pauseGarage() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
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
  if (scene) drop(scene);
  if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
  renderer = scene = camera = spin = shown = null; want = '';
}
const garageState = () => ({ renderer: !!renderer, shown: want, loaded: cache.size });   // for the tools

export { showCar, pauseGarage, hideGarage, garageState };

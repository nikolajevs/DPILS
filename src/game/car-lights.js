/* ---------- the lamps of the cars: the headlights, the tail and brake lights ----------
   From dusk (U.night, src/render/lighting.js) a car with someone at the wheel burns its headlights and its tail
   lights; the brake lights flare by day too. The lamps are glows (additive sprites at the lamps of each model, hidden
   by the body from the far side); the light thrown ahead is, for the own car, a real spot light (it lights the walls,
   the trees and the players in front: one light, in the scene from the start with nothing in it by day, so no program
   is rebuilt at dusk; none on the weak graphics, LITE), and for the others' cars a pool of light laid on the road in
   front of them (a quad of additive light, cheap). */
import * as THREE from 'three';
import { U, scene } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';
import { LITE } from '../render/device.js';
import { CAR_SPEC } from '../../server/vehicles.mjs';

// the lamps of each model (the car's own frame: forward, up, the half-spread across): the headlights, the tail lights
const LAMPS = {
  car_vaz2107: { f: [0.02, 0.66, 0.6], r: [0.02, 0.78, 0.62] },
  car_gaz24: { f: [0.02, 0.72, 0.68], r: [0.04, 0.82, 0.72] },
  car_uaz469: { f: [-0.05, 0.98, 0.62], r: [0.02, 0.9, 0.78] },
  car_e39: { f: [0.0, 0.7, 0.66], r: [0.02, 0.86, 0.7] },
  car_e60: { f: [0.0, 0.72, 0.68], r: [0.02, 0.88, 0.72] },
};
const glowTex = (() => {
  const n = 64, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const g = cv.getContext('2d'), r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,0.85)'); r.addColorStop(0.45, 'rgba(255,255,255,0.22)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const HEAD = new THREE.Color(1, 0.93, 0.8).multiplyScalar(1.6), TAIL = new THREE.Color(1, 0.08, 0.04).multiplyScalar(1.4), POOL = new THREE.Color(1, 0.93, 0.8);
function glow(color, size) {
  const m = worldSpace(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  const s = new THREE.Sprite(m); s.scale.setScalar(size); s.userData.noProbe = true; s.renderOrder = 5; s.visible = false; return s;
}
/* the pool of the headlights on the road: a grid with the brightness in its vertex alphas (bright near the car, fading
   and widening ahead, dark at the sides) */
function pool(S) {
  const x0 = S.x1 + 0.3, x1 = S.x1 + 19, V = [0, 0.1, 0.2, 0.35, 0.55, 0.8, 1], W = [-1, -0.7, -0.4, 0, 0.4, 0.7, 1], pos = [], col = [], idx = [];
  for (const v of V) for (const u of W) {
    pos.push(x0 + (x1 - x0) * v, 0.06, u * (1.1 + 3.9 * v));
    col.push(1, 1, 1, (1 - u * u) ** 1.5 * Math.min(1, v * 5) * (1 - v) ** 2);
  }
  const n = W.length;
  for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < n - 1; i++) { const k = j * n + i; idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); }   // facing up
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
  const m = worldSpace(new THREE.MeshBasicMaterial({ vertexColors: true, color: POOL, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const p = new THREE.Mesh(g, m); p.userData.noProbe = true; p.renderOrder = 4; p.visible = false; p.frustumCulled = false; return p;
}

// the own car's beam: one spot light, always in the scene (dark by day)
const beam = LITE ? null : new THREE.SpotLight(0xfff0d8, 0, 75, 0.52, 0.6, 1.2);
if (beam) { beam.userData.noProbe = true; scene.add(beam, beam.target); }
const V = new THREE.Vector3();

// the lamps of a car, made at its first use (its group, the kind's lamps)
function lampsOf(c) {
  if (c.lamps) return c.lamps;
  const S = CAR_SPEC[c.kind], L = LAMPS[c.kind] || LAMPS.car_vaz2107, out = { head: [], tail: [], pool: null };
  for (const side of [-1, 1]) {
    const h = glow(HEAD, 0.6); h.position.set(S.x1 + L.f[0], L.f[1], side * L.f[2]); out.head.push(h);
    const t = glow(TAIL, 0.4); t.position.set(S.x0 - L.r[0], L.r[1], side * L.r[2]); out.tail.push(t);
    c.g.add(h, t);
  }
  out.pool = pool(S); c.g.add(out.pool);
  return (c.lamps = out);
}

/* each frame for each car near the eye: on — its engine runs (someone at the wheel); brake — the pedal is down; own —
   the car of this page (its beam is the spot light). The night lights fade in from U.night 0.25 to 0.6 */
export function carLights(c, on, brake, own) {
  const night = Math.max(0, Math.min(1, ((U.night?.value || 0) - 0.25) / 0.35)), lit = on ? night : 0, L = lampsOf(c);
  const tail = Math.max(lit * 0.45, brake && on ? 1 : 0);
  for (const s of L.head) { s.visible = lit > 0.01; s.material.opacity = lit; }
  for (const s of L.tail) { s.visible = tail > 0.01; s.material.opacity = tail; s.scale.setScalar(brake ? 0.6 : 0.4); }
  L.pool.visible = (!own || !beam) && lit > 0.01; L.pool.material.opacity = 0.45 * lit;
  if (own && beam) {
    beam.intensity = 60 * lit;
    if (lit > 0.01) {
      const S = CAR_SPEC[c.kind]; c.g.updateMatrixWorld();
      beam.position.copy(V.set(S.x1 + 0.1, 0.8, 0).applyMatrix4(c.g.matrixWorld));
      beam.target.position.copy(V.set(S.x1 + 22, -1.2, 0).applyMatrix4(c.g.matrixWorld)); beam.target.updateMatrixWorld();
    }
  }
}
// the own car left: its beam off
export function beamOff() { if (beam) beam.intensity = 0; }

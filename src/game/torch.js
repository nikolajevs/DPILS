import * as THREE from 'three';
import { F_LIGHT } from '../../server/combat.mjs';
import { U, camera, scene } from '../render/renderer.js';
import { setTorches } from '../render/torch-light.js';
import { lensMaterial } from './car-lights.js';
import { P } from './player.js';

/* ---------- the flashlight ----------
   On the left shoulder of every fighter, on and off by its key (mp.js). The light itself: src/render/torch-light.js. By
   day it is pale beside the sun; the others see yours as you see theirs: the glowing glass, a glare when it looks at
   them, a faint cone in the dark — and the bots notice a lit man sooner at night (server/bots.mjs). */
let on = false;
export const torchOn = () => on, torchFlag = () => (on ? F_LIGHT : 0);
export function torchSet(v) { on = v; document.body.classList.toggle('lit', v); }

// the glass of another's torch, the glare round it, the cone of light in the air: one mesh of vertex colours, along +z
function glassGeometry() {
  const pos = [0, 0, 0], col = [6, 6, 6], idx = [], n = 20;
  for (const [r, z, c] of [[0.026, 0, 4], [0.034, 0, 0.5], [0.12, 0.004, 0.05], [0.2, 0.008, 0]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pos.push(Math.cos(a) * r, Math.sin(a) * r, z); col.push(c, c, c); }
  for (let i = 0; i < n; i++) { idx.push(0, 1 + i, 1 + (i + 1) % n); for (let k = 0; k < 3; k++) { const a = 1 + k * n + i, b = 1 + k * n + (i + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); } }
  return build(pos, col, idx);
}
function coneGeometry() {
  const pos = [], col = [], idx = [], n = 20;
  for (const [r, z, c] of [[0.03, 0.02, 0.05], [0.3, 1.6, 0.016], [0.75, 4.2, 0]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pos.push(Math.cos(a) * r, Math.sin(a) * r, z); col.push(c, c, c); }
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
  return build(pos, col, idx);
}
function build(pos, col, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
let glassGeo = null, coneGeo = null, mat = null;
const lamps = [], Z = new THREE.Vector3(0, 0, 1), D = new THREE.Vector3(), TO = new THREE.Vector3();
function lampAt(i) {
  if (lamps[i]) return lamps[i];
  glassGeo ??= glassGeometry(); coneGeo ??= coneGeometry(); mat ??= lensMaterial(new THREE.Color(1, 0.95, 0.85));
  const g = new THREE.Group(); g.userData.noProbe = true;
  g.add(new THREE.Mesh(glassGeo, mat), new THREE.Mesh(coneGeo, mat)); g.children.forEach(m => { m.renderOrder = 5; });
  scene.add(g); return lamps[i] = g;
}

const own = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: -1, power: 0, own: true, d: 0 }, list = [], pool = [];
let used = 0, step = 0, was = false;
const power = () => 0.3 + 0.7 * THREE.MathUtils.smoothstep(U.night.value, 0.1, 0.7);
const wayOf = (yaw, pitch, o) => { const c = Math.cos(pitch); o.dx = -Math.sin(yaw) * c; o.dy = Math.sin(pitch); o.dz = -Math.cos(yaw) * c; };
/* every frame, before the others are gone through: the own one. hold: the hands of a living man on foot; speed: his walk */
export function torchBegin(dt, hold, speed) {
  list.length = 0; used = 0;
  if (!on || !hold) { was = false; return; }
  step += dt * Math.min(11, 3 + speed * 1.3); const sway = Math.min(1, speed / 6) * 0.011, k = was ? 1 - Math.exp(-dt * 24) : 1; was = true;
  const { dx, dy, dz } = own; wayOf(P.yaw + Math.sin(step) * sway, P.pitch + Math.sin(step * 2) * sway * 0.6, own);   // the light follows the look a hair behind, and the step
  own.dx = dx + (own.dx - dx) * k; own.dy = dy + (own.dy - dy) * k; own.dz = dz + (own.dz - dz) * k;
  const l = Math.hypot(own.dx, own.dy, own.dz) || 1; own.dx /= l; own.dy /= l; own.dz /= l;
  own.x = P.x - Math.cos(P.yaw) * 0.16; own.y = P.y - 0.14; own.z = P.z + Math.sin(P.yaw) * 0.16; own.power = power();
  list.push(own);
}
// another player with his torch on, at the pose p of this frame; eyes: he is looked through (spectate), no glass before the camera
export function torchOf(p, eyes) {
  const d = Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z); if (d > 160) return;
  const T = pool[used] || (pool[used] = { own: false }), s = Math.sin(p.yaw), c = Math.cos(p.yaw); used++;
  wayOf(p.yaw, p.pitch, T); T.own = !!eyes;
  T.x = p.x - c * 0.17 - s * 0.17; T.y = p.y - 0.27; T.z = p.z + s * 0.17 - c * 0.17; T.d = eyes ? 0 : d;
  T.power = power() * (1 - THREE.MathUtils.smoothstep(d, 110, 160)); T.eyes = eyes; list.push(T);
}
const nearer = (a, b) => a.d - b.d;
export function torchEnd() {
  let n = 0;
  for (const T of list) if (!T.own && !T.eyes) {   // the glass is drawn for all of them, the light falls from the nearest
    const g = lampAt(n++), [glass, cone] = g.children; D.set(T.dx, T.dy, T.dz); TO.copy(camera.position).sub(g.position.set(T.x, T.y, T.z)).normalize();
    g.visible = true; g.quaternion.setFromUnitVectors(Z, D);
    const face = Math.max(0, D.dot(TO)); glass.visible = face > 0.03; glass.scale.setScalar((0.8 + 2.4 * face ** 6) * (1 + T.d * 0.018));   // a glare in the eyes it looks into, a point of light from afar
    cone.visible = !U.air.value && U.night.value > 0.3 && T.d < 90 && face < 0.96;   // with the light of the night air (src/render/air.js) the beam is drawn there
  }
  for (let i = n; i < lamps.length; i++) lamps[i].visible = false;
  if (list.length > 1) list.sort(nearer);
  setTorches(list);
}
export function torchClear() { torchSet(false); list.length = 0; used = 0; torchEnd(); }

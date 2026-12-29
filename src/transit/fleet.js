import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LITE } from '../render/device.js';
import { std } from '../render/materials.js';
import { carBody } from '../render/metal.js';
import { NO_LIFT, worldSpace } from '../render/world-space.js';
import { camera, noCity, scene } from '../render/renderer.js';
import { coverMovers } from '../render/culling.js';
import { addMoverInstances } from '../render/lamp-shadows.js';
import { TOD } from '../render/lighting.js';
import { rest } from '../core/pause.js';
import { FLEET_U, patchBody, patchGlass } from './fleet-material.js';
import { paintSigns } from './fleet-signs.js';
import { cellOf } from './fleet.mjs';

/* ---------- the trams, the buses and the trains as they are drawn ----------
   The models are files (models/transit, made by tools/transit; what they are — docs/city-streets.md «Модели
   транспорта»). Each comes in two: far.glb holds a light body of all of them, drawn over the whole city, and a file of
   its own has the full one with its saloon behind the panes, drawn within NEAR metres of the eye and asked for when the
   first of its kind comes within ASK. One material for all the bodies and one for all the panes (fleet-material.js): what
   differs from vehicle to vehicle — the way it has run, its doors, its livery, its number and where it goes — is in two
   vectors of the instance. The places are true world coordinates: nothing here is lifted by the terrain. */
const SIZE = { t911: [16.1, 24], t623: [16.2, 24], evo1: [15.2, 16], t631a: [11.2, 16], t631b: [5.0, 16], t631c: [10.4, 16], t3: [14.0, 32], scania: [12.1, 96], scaniaA: [10.95, 64], scaniaB: [6.25, 64], coach: [12.2, 40], dr1m: [24.5, 12], dr1t: [24.5, 8] };   // the length of a model, how many of it at most
const NEAR = LITE ? 32 : 80, ASK = NEAR + 90, MOST = 12;   // MOST: full bodies of a model at a time
const URL = 'models/transit/', KEYS = Object.keys(SIZE), M = {};   // M: a model → { far, near, glass, asked }: meshes with their two vectors
let body = null, glass = null, files = null, loaderP = null, blob = null, blobs = 0;
const loader = () => loaderP || (loaderP = import('three/addons/libs/meshopt_decoder.module.js').then(({ MeshoptDecoder }) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)));
const load = name => loader().then(L => L.loadAsync(URL + name + '.glb')).then(g => { g.scene.updateMatrixWorld(true); const out = {}; g.scene.traverse(o => { if (o.isMesh) out[o.name] = metres(o); }); return out; });
// the place of a vertex comes packed, in 1/2048 of a metre: as it is, for the shader that moves the parts
function metres(o) {
  const p = o.geometry.attributes.position, k = o.matrixWorld.elements[0], q = new Float32Array(p.count * 3), a = p.isInterleavedBufferAttribute ? null : p.array;
  if (a && a.length === q.length && !p.normalized) for (let i = 0; i < q.length; i++) q[i] = a[i] * k; else for (let i = 0; i < p.count; i++) { q[3 * i] = p.getX(i) * k; q[3 * i + 1] = p.getY(i) * k; q[3 * i + 2] = p.getZ(i) * k; }
  o.geometry.setAttribute('position', new THREE.BufferAttribute(q, 3)); return o.geometry;
}
const fetchFleet = () => files || (files = load('far').catch(e => { console.warn('fleet: ' + (e && e.message)); return {}; }));

function materials() {
  const own = f => { const p = s => { f(s); s.uniforms.uTerrA = { value: new THREE.Vector4(0, 0, 0, 0) }; noCity(s, 'NO_TERRAIN', 'NO_TERRAIN'); }; return p; };   // placed in the world: no lift
  body = carBody(worldSpace(std({ roughness: 0.5, metalness: 0 }, 'fleet' + NO_LIFT, own(patchBody))));
  glass = worldSpace(std({ roughness: 0.04, metalness: 0, transparent: true, depthWrite: false }, 'fleet-glass' + NO_LIFT, own(patchGlass)));
}
// instances of a geometry: two of them (the body, its panes) share the vectors a and b
function instances(geo, mat, cap, name, a, b) {
  geo.setAttribute('iA', a); geo.setAttribute('iB', b);
  const m = new THREE.InstancedMesh(geo, mat, cap), L = SIZE[name][0]; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.receiveShadow = true; m.userData.noProbe = true; m.name = 'fleet ' + name;
  if (mat === glass) m.renderOrder = 1;
  coverMovers(m, L / 2 + 1, -1, 7); scene.add(m); return m;
}
const vec = cap => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
function sheet() {   // the soft patch of shade under a vehicle
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 12; i++) { const k = i / 12; g.fillStyle = 'rgba(0,0,0,0.09)'; g.beginPath(); g.rect(4 + k * 10, 4 + k * 12, 56 - k * 20, 120 - k * 24); g.fill(); }
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(geo, worldSpace(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x000000, transparent: true, depthWrite: false, opacity: 0.7 })), KEYS.reduce((s, k) => s + SIZE[k][1], 0));
  m.count = 0; m.renderOrder = 3; m.userData.noProbe = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); coverMovers(m, 13, -1, 2); scene.add(m); return m;
}
// rows: what the boards show, [[number, where to]…], the row of a vehicle is its index
async function buildFleet(rows) {
  materials(); paintSigns(FLEET_U, THREE, rows); await rest(); const got = await fetchFleet();
  for (const k of KEYS) {
    const geo = got[k]; if (!geo) continue;
    const cap = SIZE[k][1], a = vec(cap), b = vec(cap), far = instances(geo, body, cap, k, a, b);
    M[k] = { far, a, b, near: null, glass: null, asked: false, nf: 0, nn: 0 };
    addMoverInstances(far, 12, SIZE[k][0] / 2 + 1);   // the ones near the eye cast shadows from the sun and the lamps (src/render/lamp-shadows.js)
    await rest();
  }
  // a pane of no size: its program is made with the others, not when the first tram comes near
  const g = new THREE.BufferGeometry(); for (const [n, w] of [['position', 3], ['normal', 3], ['color', 4], ['_surf', 4], ['_part', 4]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * w), w));
  instances(g, glass, 1, 't911', vec(1), vec(1)); blob = sheet();
}
function ask(k) {
  const m = M[k]; if (m.asked) return; m.asked = true;
  load(k).then(async g => {
    if (!g.near || !g.glass) return; await rest();
    m.na = vec(MOST); m.nb = vec(MOST); const n = instances(g.near, body, MOST, k, m.na, m.nb), p = instances(g.glass, glass, MOST, k, m.na, m.nb); m.glass = p;
    addMoverInstances(n, 6, SIZE[k][0] / 2 + 1, m.far.geometry); m.near = n;   // the shadow of the light body: the same outline at a tenth of the triangles
  }).catch(e => console.warn('fleet: ' + k + ': ' + (e && e.message)));
}

const MX = new THREE.Matrix4(), QT = new THREE.Quaternion(), EU = new THREE.Euler(), VP = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
function fleetBegin() { for (const k in M) M[k].nf = M[k].nn = 0; blobs = 0; }
/* one section of a vehicle: its middle at the heads of the rails (on the road), its way (yaw, pitch); run: the metres it
   has come, doors 0…1, turn: of its front wheels or of its joint; livery, row (of the boards), no (its number), lamps
   (the bits of fleet-material.js), seed 0…1 */
function fleetAdd(k, x, y, z, yaw, pitch, { run = 0, doors = 0, turn = 0, livery = 0, row = 0, no = '', lamps = 0, seed = 0 } = {}) {
  const m = M[k]; if (!m) return;
  const c = camera.position, d = Math.hypot(x - c.x, y - c.y, z - c.z), near = d < NEAR && m.near && m.nn < MOST;
  if (d < ASK) ask(k);
  if (!near && m.nf >= SIZE[k][1]) return;
  const i = near ? m.nn++ : m.nf++;
  MX.compose(VP.set(x, y, z), QT.setFromEuler(EU.set(-pitch, yaw, 0, 'YXZ')), ONE);
  (near ? m.near : m.far).setMatrixAt(i, MX); if (near) m.glass.setMatrixAt(i, MX);
  (near ? m.na : m.a).setXYZW(i, run, doors, turn, livery); (near ? m.nb : m.b).setXYZW(i, row, cellOf(no), lamps, seed);
  if (blob && blobs < blob.instanceMatrix.count) { ONE.set(3.6, 1, SIZE[k][0] + 1.6); VP.y += 0.035; MX.compose(VP, QT, ONE); ONE.set(1, 1, 1); blob.setMatrixAt(blobs++, MX); }
}
function fleetEnd(hour) {
  for (const k in M) {
    const m = M[k]; m.far.count = m.nf; if (m.nf) for (const a of [m.far.instanceMatrix, m.a, m.b]) a.needsUpdate = true;
    if (m.near) { m.near.count = m.glass.count = m.nn; if (m.nn) for (const a of [m.near.instanceMatrix, m.glass.instanceMatrix, m.na, m.nb]) a.needsUpdate = true; }
  }
  if (blob) { blob.count = blobs; blob.instanceMatrix.needsUpdate = blobs > 0; }
  const rush = (h, w) => Math.max(0, 1 - Math.abs(hour - h) / w);
  FLEET_U.uFleetLamp.value = Math.min(1, TOD.lamps); FLEET_U.uFleetTime.value = performance.now() / 1000 % 1000; FLEET_U.uFull.value = 0.12 + (hour > 6 && hour < 21 ? 0.35 : 0) + 0.4 * Math.max(rush(7.7, 1.6), rush(16.8, 2.2));
}

export { M as FLEET_MODELS, SIZE, buildFleet, fetchFleet, fleetAdd, fleetBegin, fleetEnd };

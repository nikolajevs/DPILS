import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PARK_RINGS, onPath, parkNoTree } from './parks.js';
import { due, pause } from '../core/pause.js';
import { area2, bbox, hash, pip } from '../core/util.js';
import { inBuilding, inWater, onRoad } from '../world/data.js';
import { lawnLift } from '../world/terrain.js';
import { scene } from '../render/renderer.js';
import { modelTextures } from '../render/shrink.js';
import { BAKED } from '../render/world-space.js';
import { drawBaked, onGround } from '../world/bake.js';

/* ---------- the flowers of the parks (ez-tree, MIT, models/ez-tree/) ----------
   Three kinds of flowers instanced over the lawn of every park. A flower is a handful of meshes (one per material), some
   twenty for the three. Only those as near as the near trees are drawn (floraLod, from updateLod in src/render/post.js):
   farther a flower is a pixel or less. The whole city is one set of meshes, and its buffer of matrices holds the flowers
   round the eye (pick): by the quarters of the city, as it was, one flower by the eye brought some 160 thousand triangles,
   out to 3 km. A set for each park would be a thousand objects more in the scene, and the processor walks all of them each
   frame. They keep off the footways, the beds, the playgrounds, the water and the roads. A flower is 20 to 32 cm tall,
   whatever its size in the file (top, in build). The heights of the ground are in the matrices (src/world/bake.js). */
let models = null;   // the flowers of the files, once loaded (null: not asked for)
const KINDS = [];   // the kinds of flowers: { all: the matrices of the city, at: which of them the buffer holds, attr: the buffer, ms: their meshes }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/* The files are asked for at the start of the build, with the models of the players: their pictures are packed by the video
   card (src/render/pack.js), and asked for with the parks they waited behind the shaders of the city, 7 s on a phone
   (Mali-G76, 2026-12-26). The flowers are planted by plantFlora, a step of its own in the build (src/main.js), so that the
   work is on the loading bar and never falls into another step, nor after the city is ready. */
function initFlora() {
  if (models || !PARK_RINGS.length) return;
  const L = modelTextures(new GLTFLoader()), grab = f => new Promise(r => L.load(f, g => r(g.scene), undefined, () => r(null)));
  models = Promise.all([grab('models/ez-tree/flower_blue.glb'), grab('models/ez-tree/flower_white.glb'), grab('models/ez-tree/flower_yellow.glb')]);
}
async function plantFlora() { if (models) await build((await models).filter(Boolean)); }
// the places of a park where a flower may stand: a jittered grid, kept off everything that is not lawn; the first
// `need` of them are enough (the flowers take the places of the grid in its order, see build)
async function spots(r, need) {
  const bb = bbox(r), out = [], step = 1.7;
  for (let x = bb[0] + 0.5; x < bb[2]; x += step) {
    if (due()) await pause();
    for (let z = bb[1] + 0.5; z < bb[3]; z += step) {
      const px = x + (hash(x * 3.7 + z * 9.1) - 0.5) * step * 0.9, pz = z + (hash(x * 7.3 + z * 1.9) - 0.5) * step * 0.9;
      if (!pip(px, pz, r) || parkNoTree(px, pz) || onPath(px, pz, 0.4) || inWater(px, pz) || inBuilding(px, pz) || onRoad(px, pz, 0.6)) continue;
      if (hash(px * 13.7 + pz * 5.3) > 0.55) continue;
      out.push([px, pz]); if (out.length >= need) return out;
    }
  }
  return out;
}
async function build(flowers) {
  // a flower of the file is several meshes (petals, leaves, the stem — one material each): every part becomes its own
  // InstancedMesh, and all the parts of a kind share one buffer of matrices, so the whole flower stands together
  const fsets = flowers.map(f => {
    f.updateMatrixWorld(true);
    const parts = [];
    f.traverse(o => { if (o.isMesh) parts.push({ geo: o.geometry.clone().applyMatrix4(o.matrixWorld), mat: o.material }); });
    let top = 0; for (const { geo } of parts) { geo.computeBoundingBox(); top = Math.max(top, geo.boundingBox.max.y); }
    return top > 0 ? { parts, top, list: [] } : null;   // top: how tall it is in its file
  }).filter(Boolean);
  let flowerN = 0;
  for (const r of PARK_RINGS) {
    if (flowerN >= 500 || !fsets.length) break;
    // a few flowers on the lawn: every twelfth place of the grid, at most forty per park and five hundred in the city.
    // Only the places they take are looked for: the first 12·(n − 1) + 6 of the grid (the same as from the whole grid)
    const area = Math.abs(area2(r)) / 2, fn = Math.min(40, Math.round(area * 0.004)); if (!fn) continue;
    const pts = await spots(r, 12 * (fn - 1) + 6);
    for (let i = 0; i < fn && flowerN < 500 && fsets.length; i++) {
      const p = pts[(i * 12 + 5) % pts.length]; if (!p) break;
      const set = fsets[i % fsets.length], h = hash(p[0] * 3.1 + p[1] * 7.7), s = (0.2 + h * 0.12) / set.top;
      Q.setFromAxisAngle(UP, h * Math.PI * 2); M.compose(V.set(p[0], lawnLift(p[0], p[1]), p[1]), Q, S.set(s, s, s));
      set.list.push(M.clone()); flowerN++;
    }
  }
  for (const set of fsets) {
    if (!set.list.length) continue;
    const list = set.list, ms = [], attr = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 16), 16);
    list.forEach((m, i) => { attr.array.set(m.elements, i * 16); onGround(attr.array, i * 16, m.elements[12], m.elements[14], 0.2); });
    attr.setUsage(THREE.DynamicDrawUsage); attr.needsUpdate = true;
    for (const p of set.parts) {
      const im = new THREE.InstancedMesh(p.geo, p.mat, list.length);
      im.instanceMatrix = attr;
      im.computeBoundingSphere(); im.castShadow = false; im.receiveShadow = false; im.userData.noProbe = true; if (BAKED) drawBaked(im); scene.add(im); ms.push(im);
    }
    KINDS.push({ all: attr.array.slice(), at: Int16Array.from(list.keys()), attr, ms });
  }
}
// the flowers of the kind k within the root of r2 of (x, z) go to the front of its buffer; the rest is not drawn
function pick(k, x, z, r2) {
  const A = k.all; let n = 0, fresh = false;
  for (let i = 0; 16 * i < A.length; i++) {
    const dx = A[16 * i + 12] - x, dz = A[16 * i + 14] - z; if (dx * dx + dz * dz >= r2) continue;
    if (k.at[n] !== i) { k.at[n] = i; k.attr.array.set(A.subarray(16 * i, 16 * i + 16), 16 * n); fresh = true; }
    n++;
  }
  if (fresh) k.attr.needsUpdate = true;
  for (const m of k.ms) { m.visible = n > 0; if (m.count !== n || fresh) { m.count = n; m.boundingSphere = null; } }   // null: three measures it anew
}
// draws the flowers nearer than r to the eye at (x, z), h above the ground (counted half, as the trees)
function floraLod(x, z, h, r) { for (const k of KINDS) pick(k, x, z, r * r - h * h * 0.25); }
export { floraLod, initFlora, plantFlora };

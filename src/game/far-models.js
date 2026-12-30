import * as THREE from 'three';
import { ask, withHelper } from '../core/helpers.js';
import { rest } from '../core/pause.js';
import { worldSpace } from '../render/world-space.js';
import { metalSky } from '../render/metal.js';
import { farWork } from './far-work.mjs';
import { whenSeen } from './bones.js';
import { read } from './join-parts.js';
import { lookAt } from '../render/pack.js';

/* ---------- the far models of the fighters ----------
   Along a street of a busy fight 34 fighters are in view, 33 of them farther than 110 m, 2–9 pixels tall (counted
   2026-12-22, a server full of bots at the station). Each was drawn whole: 4–7 meshes of the body and up to a dozen of the
   gun, 17–67 thousand triangles, four tenths of the draw calls of the frame.

   So every figure, gun and mounted sight gets three far models, made from it once when its file has come (far-work.mjs):
   everything within a cube of CELLS metres becomes one vertex, and what the pictures of its materials show there is taken
   into the vertex. A far model is one draw call without textures; all the bodies share one material, all the guns
   another. A far model is taken only where a pixel is a quarter larger than its cube (farLevel, by the pixels a metre takes
   on the screen: through a sight a far fighter is whole again), so what it leaves out is smaller than a pixel. */
const CELLS = [0.022, 0.045, 0.09];   // metres: a man is 65, 32 and 16 pixels tall where they begin (on a screen 1080 pixels high 23, 47 and 93 m away)
// the far model for something of which a metre takes ppm pixels: 1–3, 0 the whole one; was: the one it has now (kept a little past the border, so it does not flicker there)
function farLevel(ppm, was, cells = CELLS) {
  for (let k = cells.length; k > 0; k--) if (ppm * cells[k - 1] < (was >= k ? 0.9 : 0.8)) return k;
  return 0;
}

// the pictures of the materials, small and drawn the quick way: a cube takes the average of many places of them anyway
const PIX = 128; let pen = null;
function picture(t, seen) {
  if (!t || !t.image) return null;
  let d = seen.get(t.image);
  if (!d) {
    if (!pen) { const c = document.createElement('canvas'); c.width = c.height = PIX; pen = c.getContext('2d', { willReadFrequently: true }); pen.imageSmoothingQuality = 'low'; }
    pen.clearRect(0, 0, PIX, PIX); pen.drawImage(lookAt(t), 0, 0, PIX, PIX); seen.set(t.image, d = pen.getImageData(0, 0, PIX, PIX).data);
  }
  if (t.matrixAutoUpdate) t.updateMatrix();
  return { d, size: PIX, uv: t.channel ? 'uv' + t.channel : 'uv', m: t.matrix.elements.slice() };
}
// a mesh as far-work.mjs takes it; m: into the frame of the model
function part(o, m, bone, seen) {
  const g = o.geometry, A = g.attributes, mt = o.material, maps = { c: picture(mt.map, seen), r: picture(mt.roughnessMap || mt.metalnessMap, seen), a: picture(mt.aoMap, seen), e: picture(mt.emissiveMap, seen) };
  const uv = {}; for (const t of Object.values(maps)) if (t && A[t.uv] && !uv[t.uv]) uv[t.uv] = read(A[t.uv], 2);
  const glow = mt.emissive ? [mt.emissive.r, mt.emissive.g, mt.emissive.b].map(v => v * mt.emissiveIntensity) : [0, 0, 0], skin = o.isSkinnedMesh;
  return {
    p: read(A.position, 3), n: read(A.normal, 3), m: m.elements.slice(), nm: new THREE.Matrix3().getNormalMatrix(m).elements, index: g.index ? g.index.array : null, flip: m.determinant() < 0, j: skin ? read(A.skinIndex, 4) : null, w: skin ? read(A.skinWeight, 4) : null, bone,
    vc: mt.vertexColors && A.color ? read(A.color, 3) : null, uv, maps, col: [mt.color.r, mt.color.g, mt.color.b], glow, rough: mt.roughness ?? 1, metal: mt.metalness ?? 0, spec: mt.specularIntensity ?? 1, ao: mt.aoMapIntensity ?? 1, rm: !!mt.roughnessMap, mm: !!mt.metalnessMap, paint: !!mt.userData.paint,
    cut: mt.alphaTest || (mt.transparent ? 0.5 : 0), opacity: mt.opacity,
  };
}
const drawn = o => o.isMesh && !Array.isArray(o.material) && !(o.material.transmission > 0) && o.geometry.attributes.normal;
/* What far-work.mjs needs of a model. A gun, a sight: in the frame root stands in. A figure on its skeleton (one for all
   its meshes: oneSkeleton, join-parts.js): in the frame of the bind matrices, so a SkinnedMesh of its far models is bound
   with the identity; height: how tall it stands in the game, metres (the guns are in metres as they are). */
function partsOf(root, height) {
  root.updateMatrixWorld(true);
  let sk = null; const box = new THREE.Box3(), size = new THREE.Vector3(), parts = [], seen = new Map(), M = new THREE.Matrix4();
  root.traverse(o => { if (!o.isSkinnedMesh) return; sk = sk || o.skeleton; if (o.skeleton !== sk) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.bindMatrix)); });
  if (sk) box.getSize(size);   // the bind matrices see it standing with its arms apart: the longest side is its height
  root.traverse(o => {
    if (!drawn(o)) return;
    if (!sk) { parts.push(part(o, o.matrixWorld, -1, seen)); return; }
    if (o.isSkinnedMesh) { if (o.skeleton === sk) parts.push(part(o, o.bindMatrix, -1, seen)); return; }
    let p = o.parent; while (p && !p.isBone) p = p.parent; const b = p ? sk.bones.indexOf(p) : -1;   // a stiff piece on a bone (the headphones of Mask.glb)
    if (b >= 0) parts.push(part(o, M.copy(p.matrixWorld).multiply(sk.boneInverses[b]).invert().multiply(o.matrixWorld), b, seen));
  });
  return { do: 'far', cells: CELLS, unit: sk ? height / Math.max(size.x, size.y, size.z) : 1, skinned: !!sk, parts };
}
function geometry(a) {
  const g = new THREE.BufferGeometry(), set = (name, data, size, norm) => g.setAttribute(name, new THREE.BufferAttribute(data, size, norm));
  set('position', a.position, 3); set('normal', a.normal, 4, true); set('color', a.color, 3); set('aSurf', a.surf, 4, true);
  if (a.glow) set('aGlow', a.glow, 3); else set('aGlow', new Uint8Array(a.surf.length), 4, true);
  if (a.skinIndex) { set('skinIndex', a.skinIndex, 4); set('skinWeight', a.skinWeight, 4, true); }
  g.setIndex(new THREE.BufferAttribute(a.index, 1)); g.computeBoundingSphere(); return g;
}
/* The far models of a thing of stiff parts that turn by themselves (a car: its body, its wheels). groups: [the node each
   turns with, its meshes]; cells: as CELLS; hold(): awaited between the meshes, reading one takes milliseconds. By a
   helper alone: without one the page would stand for a second in the middle of a fight. → for each group a geometry per
   cell */
async function farStiff(groups, cells, hold) {
  const jobs = [], seen = new Map();
  for (const [node, list] of groups) {
    const back = node.matrixWorld.clone().invert(), parts = [];
    for (const o of list) { parts.push(part(o, new THREE.Matrix4().multiplyMatrices(back, o.matrixWorld), -1, seen)); await hold(); }
    jobs.push({ do: 'far', cells, unit: 1, skinned: false, parts });
  }
  return withHelper(async () => { const out = []; for (const j of jobs) { out.push((await ask(j)).out.map(geometry)); await hold(); } return out; });
}
let own = Promise.resolve();   // without helpers the page works them out itself, one at a time, with pauses between
// the far models of a model, one geometry per cell; null if there is nothing to make them of
async function farModels(root, height = 0) {
  await rest(); const m = partsOf(root, height); if (!m.parts.length) return null;
  const out = await ask(m).then(a => a.out, () => (own = own.then(rest).then(() => farWork(m))));
  return out.map(geometry);
}

/* ---------- their materials: what the pictures said, from the vertices ---------- */
function farMaterial() {
  const m = metalSky(worldSpace(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  m.onBeforeCompile = function (s, r) {
    THREE.Material.prototype.onBeforeCompile.call(this, s, r);   // the page's own patch (src/world/terrain.js)
    s.vertexShader = 'attribute vec4 aSurf; attribute vec3 aGlow; varying vec4 vSurf; varying vec3 vGlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vGlow = aGlow;');
    s.fragmentShader = 'varying vec4 vSurf; varying vec3 vGlow;\n' + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= vSurf.z; material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor ); material.specularF90 = mix( vSurf.z, 1.0, metalnessFactor );')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vSurf.w; reflectedLight.indirectSpecular *= vSurf.w;');
  };
  m.customProgramCacheKey = () => 'far-model'; m.userData.pooled = true;   // shared by all: never disposed with a figure (dropMaterials, avatar.js)
  return m;
}
const BODY = farMaterial(), STIFF = farMaterial();   // a skinned mesh and a plain one are two programs: a material each

/* A model with its far models beside it, in one group; userData.far(k) shows the k-th far model, 0 the model itself. */
function withFar(model, geos) {
  const g = new THREE.Group(), m = new THREE.Mesh(geos[0], STIFF); m.visible = false; g.add(whenSeen(model), m);
  g.userData.far = k => { model.visible = !k; m.visible = k > 0; if (k) m.geometry = geos[k - 1]; };
  return g;
}
/* The same for a figure in the group inner: list — the meshes of its body, on the skeleton of the first skinned one,
   under root. pause(true): it keeps its pose and goes on with its group as it stands; none of its 66–98 bones is worked out
   and nothing of them goes to the video card until pause(false) (update in avatar.js). Only a far model may pause: it
   stands beside the bones, not among them, and holds the place its bones were worked out in (bindMatrixInverse). */
function farBody(list, geos, root, inner) {
  const o = list.find(p => p.isSkinnedMesh); if (!o) return null;
  const m = new THREE.SkinnedMesh(geos[0], BODY), sk = o.skeleton, bones = root.updateMatrixWorld, pose = sk.update; let paused = false, sent = false;   // sent: the bones of this pose have gone to the video card (not if it was out of view then)
  m.visible = false; inner.add(m); m.updateMatrixWorld(true); m.bind(sk, new THREE.Matrix4());
  m.updateMatrixWorld = function (force) { THREE.Object3D.prototype.updateMatrixWorld.call(this, force); if (!paused) this.bindMatrixInverse.copy(this.matrixWorld).invert(); };
  root.updateMatrixWorld = function (force) { if (!paused) bones.call(this, force); };
  sk.update = function () { if (!paused || !sent) { pose.call(this); sent = true; } };
  return { mesh: m, far(k) { for (const p of list) p.visible = !k; m.visible = k > 0; if (k) m.geometry = geos[k - 1]; }, pause(on) { paused = on; if (!on) sent = false; } };
}

// a triangle of each of the two, for the first frame of the load (mp.js warmSamples): the models themselves may still be in the making then
function farSamples() {
  const tri = skinned => geometry({ position: new Float32Array(9), normal: new Int8Array(12), color: new Float32Array(9), surf: new Uint8Array(12), glow: null, skinIndex: skinned && new Uint16Array(12), skinWeight: skinned && new Uint16Array(12), index: new Uint16Array([0, 1, 2]) });
  const body = new THREE.SkinnedMesh(tri(true), BODY), bone = new THREE.Bone(); body.add(bone); body.bind(new THREE.Skeleton([bone]));
  return [body, new THREE.Mesh(tri(false), STIFF)];
}

const FARTHEST = CELLS.length;
export { FARTHEST, farBody, farLevel, farMaterial, farModels, farSamples, farStiff, withFar };

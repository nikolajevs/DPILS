import * as THREE from 'three';
import { turn } from '../core/turns.mjs';
import { EDGE_VERT, GRASS_U, MACRO_GLSL, SOFT, bareScale, std } from '../render/materials.js';
import { TURF, TURF_GLSL, TURF_TONE, turfTex } from '../render/turf.js';
import { PAVED_GLSL, PAVING } from '../render/fort-paving.js';
import { macroTex } from '../render/textures.js';
import { POST, U, camera, renderer, scene, terrUniforms } from '../render/renderer.js';
import { NO_LIFT, bakedTwin } from '../render/world-space.js';
import { LITE } from '../render/device.js';
import { shallow } from '../core/shallow.mjs';
import { offsetRing, triangulate } from '../core/util.js';
import { yardRects } from '../landmarks/gardens.js';
import { BGRID, BLD, COL } from './data.js';
import { FENCE_TAG, WALL_TAG, WORKS_TAG } from './climb-tags.mjs';
import { terrainH } from './terrain.js';
import { mouthBare, nearTunnel } from './vidzemes-tunnel.mjs';
import { fortGround } from '../fortress/ground-height.js';
import { WH, eachSlab } from './walkgrid.js';

/* ---------- the grass ----------
   Blades of grass on every ground that is painted green, around the eye. What the ground is — its layers, their edges,
   the paths over a lawn, the bare spots of its noise — only the painted ground knows, so it is asked: its layers are
   drawn once more, from above, into a map of 88 × 88 m around the eye (drawMap; a new one every 8 m of the way). The map
   holds, 17 cm a texel, the colour of the ground and the height of its grass (tGrassC), the height of the drawn ground
   itself (up to 0.35 m under terrainH, as its triangles are coarser), how dense the grass stands and how wild it grows
   (tGrassP). Houses, slabs, garden beds and drives are cut out of it, and what is paved in the fortress (fort-paving.js);
   along walls and fences the grass is taller (onGround). The works of the fortress bring their own colour and say where
   they are trodden (userData.grows of their material, src/fortress/ground.js). So does the bed of the tracks, in its own
   place among the layers (grows.inOrder), and what lies along a track on the ground mows the grass there (grows.mow, the
   share of it that stands; src/world/track-material.js).
   The blades stand in tiles of 2 × 2 m, one mesh for a level of detail, an instance a tile: a blade reads the map in the
   vertex shader and folds up where nothing grows. Its base and its mean colour are those of the ground beneath, so the
   blades run out into the painted ground without a line. The density falls as the square of the distance and their
   width grows with it: about as many blades to a piece of the screen near and far. */
const HALF = 44, TILE = 2, CELLS = 2 * HALF / TILE, RES = 12 * CELLS, STEP = 8, HMAX = 0.6, UP = 500;
const NB = 3600;   // blades in a tile at full density
const STAT = { draws: 0, ms: 0, tiles: 0, blades: 0, tris: 0 };

/* ---------- the map ---------- */
const cam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 1, 2 * UP);
cam.up.set(0, 0, -1);
const top = new THREE.Scene(); top.matrixWorldAutoUpdate = false;
let rt = null, layers = null, stones = null, cx = 1e9, cz = 0, cy = 0, paved = 0;
const uY0 = { value: 0 }, uAside = { value: new THREE.Vector2() }, uBare = { value: 0 };

// own: what a ground with a colour of its own adds { attrs, vars, vert, pars, late, colour }: late — after the noises
const VERT = own => `
#include <common>
${own ? own.attrs + own.vars : ''}attribute float aGrp; attribute float aEdge; varying float vE; varying vec3 vC; varying vec3 vP; varying float vK; uniform float uKind; uniform vec2 uAside;
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0); p.xz += uAside;
#ifndef TERR_BAKED
  p.y += terrainH(p.xz);
#endif
  vP = p.xyz; vK = 0.0; vE = ${EDGE_VERT};
#ifdef GROWS
  vC = pow(color, vec3(2.2)); vK = uKind < 0.0 ? floor(aGrp * 255.0 + 0.5) : uKind; if (vK > 9.5) vK = 0.0;${own ? own.vert : ''}
#endif
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
const FRAG = own => `
layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oP;
varying vec3 vC; varying vec3 vP; varying float vK; varying float vE; uniform float uY0; uniform float uBare; uniform float uSoft; uniform vec4 uLook; uniform vec3 uTint; uniform vec2 uTurfy;
#include <common>
${MACRO_GLSL}
#ifdef GROWS
${TURF_TONE}${own ? own.vars + own.pars : ''}${PAVED_GLSL}${own && own.late || ''}
// the kinds of the land: the height of its grass (m), how dense it stands, how wild it grows
vec3 kindOf(float k) {
  if (k < 0.5) return vec3(0.13, 1.0, 0.35);    // grass
  if (k < 1.5) return vec3(0.17, 0.7, 0.8);     // the floor of a wood
  if (k < 2.5) return vec3(0.28, 0.75, 0.9);    // fields, allotments
  if (k < 3.5) return vec3(0.1, 0.95, 0.3);     // yards
  if (k < 4.5) return vec3(0.26, 0.6, 1.0);     // the weeds of the works
  if (k > 5.5 && k < 6.5) return vec3(0.04, 1.0, 0.0);   // pitches
  return vec3(0.0);
}
#endif
void main() {
  // the soft edge of a ground: the blades of the two mix there, more of one towards it
  if (uSoft > 0.0 && vE > 0.0 && softEdge(vP.xz, vE, uSoft, dFdx(vP.xz), dFdy(vP.xz)) < 0.25 + 0.5 * fract(52.9829189 * fract(dot(floor(vP.xz * 6.0), vec2(0.06711056, 0.00583715))))) discard;
#ifdef MOW
  float m = ${own && own.mow || '1.0'}; oC = vec4(1.0, 1.0, 1.0, m); oP = vec4(1.0, m, 1.0, 1.0);
#elif defined(GROWS)
  float k = floor(vK + 0.5); vec3 c = vC * uTint; if (uTurfy.y > 0.5) c = turfTone(c, k); if (uLook.w > 0.0) c = groundMacro(c, vP.xz, k, 1.0, uLook.w);
  vec3 s = uLook.x < 0.0 ? kindOf(k) : uLook.xyz;
  float green = smoothstep(0.8, 0.92, c.g / max(c.r, 1e-4)) * smoothstep(0.92, 0.8, c.b / max(c.g, 1e-4));   // a grey pitch, a brown path${own ? own.colour : ''}
  vec4 n = texture2D(uMacro, vP.xz * 0.021 + 0.13);
  float g = green * mGreen, h = s.x * smoothstep(0.1, 0.6, g) * mix(1.0, 0.55 + 1.1 * n.r * n.r, s.z) * (1.0 - fortPaved(vP.xz)) * (1.0 - uBare);
  if (uTurfy.y > 0.5) c *= turfBlade(k);
  oC = vec4(sqrt(c), h / ${HMAX.toFixed(2)}); oP = vec4(vP.y - uY0, s.y * mix(0.35, 1.0, g), s.z + (k < 4.5 ? 2.0 * uTurfy.x : 0.0), k > 6.5 && k < 8.5 ? 0.0 : (1.0 - fortPaved(vP.xz)) * (1.0 - uBare));
#else
  oC = oP = vec4(0.0);
#endif
}`;
// turfy: its blades stand as the turf lies (src/render/turf.js), its colour is that of a lawn (turfTone)
function topMat(grows, look, kind, tint = [1, 1, 1], own = null, soft = 0, turfy = [0, 0]) {
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT(own), fragmentShader: FRAG(own), vertexColors: grows, defines: grows ? { GROWS: 1 } : {},
    uniforms: { uY0, uAside, uBare, uSoft: { value: soft }, uKind: { value: kind }, uLook: { value: new THREE.Vector4(...look) }, uTint: { value: new THREE.Vector3(...tint) }, uTurfy: { value: new THREE.Vector2(...turfy) }, uMacro: { value: macroTex() }, uPavMap: PAVING.uPavMap, uPavBox: PAVING.uPavBox, ...(own ? own.uniforms : {}) }, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  terrUniforms(m);
  if (own && own.mow) { m.defines.MOW = 1; Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor }); }
  else if (!grows) Object.assign(m, { transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor });
  else m.blending = THREE.NoBlending;
  return m;
}
let NONE = null;
function layerMat(key, own) {
  const k = key.replace(/^ground-/, '').replace(/-hex$/, ''), soft = SOFT[k] || 0;
  if (own) return topMat(true, own.look, 0, own.tint || [1, 1, 1], own, soft, [own.turf ? 1 : 0, 0]);
  if (k === 'land') return topMat(true, [-1, 0, 0, bareScale(k)], -1, [1, 1, 1], null, soft, [1, 1]);
  if (k === 'base') return topMat(true, [0.14, 1, 0.6, bareScale(k)], 0, [1, 1, 1], null, 0, [1, 1]);
  if (k === 'park-lawn') return topMat(true, [0.08, 1, 0.25, bareScale(k)], 0, [0.27, 0.32, 0.16], null, soft, [1, 0]);
  if (k === 'spw-lawn') return topMat(true, [0.05, 1, 0, 1], 0);
  if (k === 'sch-pitch') return topMat(true, [0.04, 1, 0, 1], 6);
  return soft ? topMat(false, [0, 0, 0, 0], 0, [1, 1, 1], null, soft) : NONE;
}
function findLayers() {
  layers = []; stones = []; NONE = topMat(false, [0, 0, 0, 0], 0); const mats = new Map();
  scene.updateMatrixWorld();
  scene.traverse(o => {
    const m = o.material; if (!o.isMesh || !m || Array.isArray(m) || !o.layers.mask || o.isInstancedMesh || o.userData.grass) return;
    const key = m.userData.key || m.customProgramCacheKey().replace(NO_LIFT, ''), own = m.userData.grows || null, fort = own && !own.inOrder || /^ft-(snd|cob)/.test(key);
    if (/^(kerb|ft-wood|lm-(nv-|us-)?bed)$/.test(key)) { stones.push(o); return; }   // the kerb stones, the flower beds: lower than the grass, it would stick out of them
    if (!fort && !(o.renderOrder > -51 && o.renderOrder < -29.5)) return;
    if (!fort && !own && (m.colorWrite === false || (m.transparent && !m.isShaderMaterial) || key === 'mark')) return;
    if (!mats.has(key)) mats.set(key, layerMat(key, own));
    // Solid batches can share the ordinary mesh shader (AS_BATCH). Keep their baked height
    // when drawing the grass map too: USE_BATCHING alone would lift their turf a second time.
    const top = mats.get(key);
    layers.push({ o, m: m.defines?.TERR_BAKED !== undefined ? bakedTwin(top) : top, n: fort ? 1 : 0, bb: own && own.bb });
  });
  layers.sort((a, b) => a.n - b.n || a.o.renderOrder - b.o.renderOrder);
}
/* What stands on the ground: nothing grows in it, and along the foot of a wall and of a fence it grows taller. */
let solid = null, band = null;
const tri = new Map();
function ringTris(id) {
  let t = tri.get(id); if (t) return t;
  const b = BLD[id], holes = (b.holes || []).map(h => Array.from(h)), { flat, tris } = triangulate([Array.from(b.ring), ...holes]);
  t = new Float32Array(tris.length * 2); for (let k = 0; k < tris.length; k++) { t[2 * k] = flat[2 * tris[k]]; t[2 * k + 1] = flat[2 * tris[k] + 1]; }
  tri.set(id, t); return t;
}
function dyn(mat, order) {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.frustumCulled = false; m.renderOrder = order; m.matrixWorldAutoUpdate = false; return m;
}
function fillGeo(m, P, A, n = 1) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aFall', new THREE.Float32BufferAttribute(A, n));
  m.geometry.dispose(); m.geometry = g;
}
function footMeshes() {
  if (solid) return;
  const v = `varying float vF; varying vec2 vW; attribute float aFall; void main() { vF = aFall; vW = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
  solid = dyn(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: v, fragmentShader: 'layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oP; void main() { oC = oP = vec4(0.0); }', depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor }), 2);
  band = dyn(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: v, fragmentShader: `layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oP; varying float vF; varying vec2 vW; uniform sampler2D uMacro;
    void main() { vec4 n = texture2D(uMacro, vW * 0.043); float a = vF * vF * smoothstep(0.25, 0.7, n.b) * 1.0; oC = oP = vec4(vec3(0.0), a); }`, uniforms: { uMacro: { value: macroTex() } }, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.DstAlphaFactor, blendDstAlpha: THREE.OneFactor }), 1);
}
function onGround() {
  footMeshes();
  const x0 = cx - HALF - 1, x1 = cx + HALF + 1, z0 = cz - HALF - 1, z1 = cz + HALF + 1, S = [], B = [], F = [];
  const seg = (ax, az, bx, bz, w) => {   // a strip w wide to each side of a wall, fading out
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 0.05) return;
    const nx = -dz / l * w, nz = dx / l * w, ex = dx / l * w * 0.5, ez = dz / l * w * 0.5; ax -= ex; az -= ez; bx += ex; bz += ez;
    for (const s of [-1, 1]) { B.push(ax, 0, az, bx, 0, bz, bx + nx * s, 0, bz + nz * s, ax, 0, az, bx + nx * s, 0, bz + nz * s, ax + nx * s, 0, az + nz * s); F.push(1, 1, 0, 1, 0, 0); }
  };
  const seen = new Set();
  for (let i = Math.floor(x0 / 60); i <= Math.floor(x1 / 60); i++) for (let j = Math.floor(z0 / 60); j <= Math.floor(z1 / 60); j++) for (const id of BGRID.get((i + 2000) * 4096 + j + 2000) || []) {
    if (seen.has(id)) continue; seen.add(id);
    const b = BLD[id], bb = b.bb; if (b.base > 0 || bb[2] < x0 || bb[0] > x1 || bb[3] < z0 || bb[1] > z1) continue;
    const t = ringTris(id); for (let k = 0; k < t.length; k += 2) S.push(t[k], 0, t[k + 1]);
    let r = b.ring; const n = r.length >> 1;
    if (b.apron) {   // the strip of concrete along its foot (src/buildings/plinths.js): the grass begins past it
      const o = offsetRing(r, b.apron); for (let k = 0; k < n; k++) { const q = (k + 1) % n; S.push(r[2 * k], 0, r[2 * k + 1], r[2 * q], 0, r[2 * q + 1], o[2 * q], 0, o[2 * q + 1], r[2 * k], 0, r[2 * k + 1], o[2 * q], 0, o[2 * q + 1], o[2 * k], 0, o[2 * k + 1]); }
      r = o;
    }
    for (let k = 0; k < n; k++) { const q = (k + 1) % n; seg(r[2 * k], r[2 * k + 1], r[2 * q], r[2 * q + 1], 0.7); }
  }
  if (nearTunnel((x0 + x1) / 2, (z0 + z1) / 2, HALF)) { const t = mouthBare(); for (let k = 0; k < t.length; k += 2) S.push(t[k], 0, t[k + 1]); }   // the openings of the tunnel under the railway by Vidzemes iela
  eachSlab(x0, z0, x1, z1, (r, h) => {
    if (typeof h !== 'number' || h === WH) return;
    const { flat, tris } = triangulate([Array.from(r)]); for (const k of tris) S.push(flat[2 * k], 0, flat[2 * k + 1]);
  });
  yardRects(x0, z0, x1, z1, ([kind, x, z, hd, a, b]) => {
    if (kind === 3) return; if (kind === 4) b = a; if (kind === 5) { const t = a; a = b; b = t; }
    const an = hd / 1800 * Math.PI, ux = Math.cos(an), uz = Math.sin(an), at = (p, q) => [x + ux * p - uz * q, 0, z + uz * p + ux * q], P = [at(-a, -b), at(a, -b), at(a, b), at(-a, b)];
    S.push(...P[0], ...P[1], ...P[2], ...P[0], ...P[2], ...P[3]);
  });
  const L = COL.s, fences = new Set([FENCE_TAG, WORKS_TAG, WALL_TAG]);
  COL.near(cx, cz, HALF * 1.45, id => { const o = id * 6; if (fences.has(L[o + 5])) seg(L[o], L[o + 1], L[o + 2], L[o + 3], 0.5); });
  fillGeo(solid, S, new Float32Array(S.length / 3)); fillGeo(band, B, F);
}
/* What lies on the ground for a while: an item, a dropped pack, the scorch of a grenade. The grass is trodden down or burnt
   r metres round it, and grows back unseen, with the next map. 8 on top of how wild it grows says that it was cut, not that
   a lawn ends there (src/render/turf.js). */
const CUTS = new Map();   // key → [x, z, r, until]
let cut = null, fresh = false;   // fresh: some of them are not in the map yet
function grassCut(key, x, z, r, ttl = Infinity) { CUTS.set(key, [x, z, r, performance.now() + ttl]); fresh = true; }
const grassBack = key => CUTS.delete(key);
function cutMesh() {
  return (cut ||= dyn(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'attribute vec2 aFall; varying vec2 vF; void main() { vF = aFall; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oP; varying vec2 vF; void main() { float k = smoothstep(0.6, 1.0, length(vF)); oC = vec4(vec3(0.0), k); oP = vec4(0.0, 0.0, k < 0.99 ? 8.0 : 0.0, k); }', depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor }), 3));
}
function drawCuts() {
  fresh = false; const now = performance.now(), P = [], F = [];
  for (const [k, [x, z, r, until]] of CUTS) {
    if (until < now) { CUTS.delete(k); continue; }
    if (Math.abs(x - cx) > HALF + r || Math.abs(z - cz) > HALF + r) continue;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { P.push(x + a * r, 0, z + b * r); F.push(a, b); }
  }
  if (!P.length) return;
  cutMesh();
  fillGeo(cut, P, F, 2); draw([cut], false);
}
const CC = new THREE.Color();
// the meshes of the list into the map
function draw(list, clear) {
  const nu = renderer.shadowMap.needsUpdate, ac = renderer.autoClear, ca = renderer.getClearAlpha(), was = renderer.getRenderTarget(); renderer.getClearColor(CC);
  renderer.shadowMap.needsUpdate = false; renderer.autoClear = false;
  try { top.children = list; renderer.setRenderTarget(rt); if (clear) { renderer.setClearColor(0x000000, 0); renderer.clear(); } renderer.render(top, cam); }
  finally { top.children = []; renderer.autoClear = ac; renderer.setRenderTarget(was); renderer.setClearColor(CC, ca); renderer.shadowMap.needsUpdate = nu; }
}
function mapTarget() {
  if (rt) return;
  rt = new THREE.WebGLRenderTarget(RES, RES, { count: 2, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  rt.textures[1].type = THREE.HalfFloatType; GRASS_U.tGrassC.value = rt.textures[0]; GRASS_U.tGrassP.value = rt.textures[1];
}
/* The programs of the map, asked for with those of the city (src/main.js, before warmUp waits for them all). The first map
   compiled only what lies round the eye of the load: the grounds of the works and the fortress, the kerbs of another make
   and the cut round an item came later, one by one, each in the frame of a spawn that needed it. */
let samples = null;   // one of each program, for firstMap
function askGrass() {
  if (!POST) return;
  mapTarget(); if (!layers) findLayers(); footMeshes();
  const seen = new Set(), list = [band, solid, cutMesh()], was = renderer.getRenderTarget();
  for (const [o, m] of [...layers.map(l => [l.o, l.m]), ...stones.map(o => [o, NONE])]) {
    const k = m.uuid + (o.isBatchedMesh ? 'b' : '') + Object.keys(o.geometry.attributes).sort(); if (seen.has(k)) continue; seen.add(k);
    const s = shallow(o); s.children = []; s.material = m; s.visible = true; list.push(s);
  }
  try { top.children = list; renderer.setRenderTarget(rt); renderer.compile(top, cam); } finally { top.children = []; renderer.setRenderTarget(was); }
  samples = list;
}
function drawMap(x, z) {
  const t0 = performance.now();
  mapTarget(); if (!layers) findLayers();
  cx = Math.round(x / TILE) * TILE; cz = Math.round(z / TILE) * TILE; cy = terrainH(cx, cz); uY0.value = cy; paved = PAVING.uPavBox.value.z;
  cam.position.set(cx, UP, cz); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld();
  onGround();
  const list = [], back = [], works = [];
  const take = (o, m, r, to) => { for (let p = o; p; p = p.parent) if (!p.visible) return; back.push([o, o.material, o.renderOrder]); o.material = m; o.renderOrder = r; to.push(o); }, low = [];
  for (const l of layers) { if (l.bb && (cx + HALF < l.bb[0] || cx - HALF > l.bb[2] || cz + HALF < l.bb[1] || cz - HALF > l.bb[3])) continue; take(l.o, l.m, l.bb ? -20 : l.n ? -19 : l.o.renderOrder, list); if (l.bb) works.push(l); }
  for (const o of stones) take(o, NONE, 0, low);
  list.push(band, solid);
  try {
    // the walls of the works leave gaps in their ground: its edges run on into them, bare, or the blades there would hang between the ground and nothing
    if (works.length) { uBare.value = 1; [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([a, b], k) => { uAside.value.set(a * 0.25, b * 0.25); draw(works.map(l => l.o), !k); }); uBare.value = 0; uAside.value.set(0, 0); }
    draw(list, !works.length);
    if (low.length) for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { uAside.value.set(a * 0.07, b * 0.07); draw(low, false); }   // a kerb is a texel wide: drawn a little aside each way, it takes the grass by its foot too
  } finally { uBare.value = 0; uAside.value.set(0, 0); for (const [o, m, r] of back) { o.material = m; o.renderOrder = r; } }
  askTiles(); drawCuts();
  STAT.draws++; STAT.ms = +(performance.now() - t0).toFixed(2);
}
/* What of the map a tile holds, one texel a tile: the tallest grass, the lowest and the highest ground (a quarter of a
   metre a step). Read back a few frames later, without a wait; till then a tile is taken to be all grass. In the streets
   of the centre most tiles are asphalt: they are not drawn at all. */
const INFO = { i0: 0, j0: 0, px: null, n: 0 };
let rtT = null, tileMat = null;
function askTiles() {
  if (!rtT) {
    rtT = new THREE.WebGLRenderTarget(CELLS, CELLS, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    tileMat = new THREE.ShaderMaterial({ uniforms: { tC: GRASS_U.tGrassC, tP: GRASS_U.tGrassP }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tC; uniform sampler2D tP; varying vec2 vUv;
      void main() {
        float h = 0.0, lo = 1e3, hi = -1e3;
        for (int j = 0; j < 6; j++) for (int i = 0; i < 6; i++) {
          vec2 uv = vUv + (vec2(float(i), float(j)) - 2.5) * ${(2 / RES).toFixed(8)}; h = max(h, textureLod(tC, uv, 0.0).a);
          float y = textureLod(tP, uv, 0.0).x; lo = min(lo, y); hi = max(hi, y);
        }
        gl_FragColor = vec4(h > 0.004 ? max(h, 0.01) : 0.0, lo / 63.75 + 0.5, hi / 63.75 + 0.5, 1.0);
      }` });
  }
  const q = askTiles.q || (askTiles.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), tileMat)), was = renderer.getRenderTarget(); q.frustumCulled = false;
  top.children = [q]; renderer.setRenderTarget(rtT); renderer.render(top, cam); top.children = []; renderer.setRenderTarget(was);
  const n = ++INFO.n, i0 = (cx - HALF) / TILE, j0 = (cz - HALF) / TILE, y0 = cy;
  renderer.readRenderTargetPixelsAsync(rtT, 0, 0, CELLS, CELLS, new Uint8Array(4 * CELLS * CELLS)).then(px => { if (n === INFO.n) Object.assign(INFO, { i0, j0, y0, px }); }).catch(() => {});
}

/* ---------- the blades ---------- */
/* The blades of one tile, evenly spread however many of the first are taken (the R2 sequence, each a little off its
   place: on it a thin lawn would stand in rows), drawn together into tufts that lean outwards: x, z, rank, a random
   number, the lean x and z, the random of the tuft, of the height. */
function blades() {
  const rnd = (() => { let s = 12345; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const C = 7, cen = []; for (let i = 0; i < C; i++) for (let j = 0; j < C; j++) cen.push([(i + 0.15 + 0.7 * rnd()) / C, (j + 0.15 + 0.7 * rnd()) / C, rnd()]);
  const out = [];
  for (let k = 0; k < NB; k++) {
    const off = 0.9 / Math.sqrt(k + 1); let x = (1.5 + k * 0.7548776662466927 + (rnd() - 0.5) * off) % 1, z = (1.5 + k * 0.5698402909980532 + (rnd() - 0.5) * off) % 1, best = 9, B = null, dx = 0, dz = 0;
    for (const c of cen) { let ex = x - c[0], ez = z - c[1]; ex -= Math.round(ex); ez -= Math.round(ez); const d = ex * ex + ez * ez; if (d < best) { best = d; B = c; dx = ex; dz = ez; } }
    x = (x - dx * 0.15 + 1) % 1; z = (z - dz * 0.15 + 1) % 1;
    const l = Math.hypot(dx, dz) || 1, a = rnd() * 6.2832, o = Math.min(1, l * C * 1.6);
    out.push([x, z, (k + 0.5) / NB, rnd(), dx / l * o * 0.75 + Math.cos(a) * 0.45, dz / l * o * 0.75 + Math.sin(a) * 0.45, B[2], rnd()]);
  }
  return out;
}
/* n blades of s parts each: position — the side of the edge, the share of the height, the random of the height; normal —
   the lean x and z, the random of the tuft; aA — x, z, the rank, a random number. */
function bladeGeo(list, s) {
  const V = 2 * s + 1, n = list.length, P = new Float32Array(n * V * 3), A = new Float32Array(n * V * 4), N = new Float32Array(n * V * 3), I = new Uint16Array(n * (2 * s - 1) * 3); let v = 0, q = 0;
  for (const b of list) {
    const v0 = v;
    for (let k = 0; k < V; k++, v++) { const t = k === V - 1 ? 1 : (k >> 1) / s; P.set([k === V - 1 ? 0 : k & 1 ? 1 : -1, t, b[7]], v * 3); A.set(b.slice(0, 4), v * 4); N.set(b.slice(4, 7), v * 3); }
    for (let k = 0; k < s; k++) { const a = v0 + 2 * k; if (k < s - 1) { I.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], q); q += 6; } else { I.set([a, a + 1, a + 2], q); q += 3; } }
  }
  return { P: new THREE.BufferAttribute(P, 3), A: new THREE.BufferAttribute(A, 4), N: new THREE.BufferAttribute(N, 3), I: new THREE.BufferAttribute(I, 1), per: (2 * s - 1) * 3 };
}
const VPARS = `
attribute vec4 aA; attribute vec4 iTile;
uniform sampler2D tGrassC; uniform sampler2D tGrassP; uniform sampler2D uMacro; uniform vec4 uGrassM; uniform vec4 uGrassL; uniform float uTime; uniform vec4 uWet;
varying vec3 vGr; varying float vSun; varying vec2 vTurfSun;
${TURF_GLSL}`;
/* Where a blade or a flower of a tile stands: ln — its lean, r — from the eye (x, z), gc and gp — the map there, y — the
   ground from the eye, d — how far it is. A tile is turned and mirrored by its own number (iTile.z), so that no pattern
   repeats. Everything is reckoned from the eye (gRel): in metres of the city a blade would tremble. */
const PLACE = `
vec3 gRel = vec3(0.0, -50.0, 0.0), objectNormal = vec3(0.0, 1.0, 0.0); vGr = vec3(0.0); vSun = 1.0; vTurfSun = vec2(1.0, 0.0);
{
vec2 q = aA.xy, ln = normal.xy; float hs = iTile.z;
if (fract(hs * 2.0) > 0.5) { q.x = 1.0 - q.x; ln.x = -ln.x; }
if (fract(hs * 4.0) > 0.5) { q.y = 1.0 - q.y; ln.y = -ln.y; }
if (fract(hs * 8.0) > 0.5) { q = q.yx; ln = ln.yx; }
vec2 r = iTile.xy + q * ${TILE.toFixed(1)}, world = r + cameraPosition.xz;
vec2 uv = 0.5 + (r + uGrassM.xy) * vec2(uGrassM.z, -uGrassM.z);
vec4 gc = textureLod(tGrassC, uv, 0.0), gp = textureLod(tGrassP, uv, 0.0);
gp.z = mod(gp.z, 8.0); float turf = step(1.5, gp.z); gp.z = clamp(gp.z - 2.0 * turf, 0.0, 1.0);   // the lawn of src/render/turf.js
float y = gp.x + uGrassM.w, d = length(vec3(r.x, y, r.y));
float gust = sin(uTime * 0.9 + dot(world, vec2(0.21, 0.13)) + 2.0 * sin(uTime * 0.31 + dot(world, vec2(-0.05, 0.08))));
float wet = 1.0 - 0.18 * uWet.w * smoothstep(uWet.z, uWet.z + 10.0, length(world - uWet.xy));   // in the rain of the storm, as the ground (src/render/wet.js)
`;
/* On the turf of a park (src/render/turf.js) a blade stands as the ground under it lies: tall and light on a tuft, short and dark in a
   hollow, its foot in the shade of the others under a low sun. By the paving, where the mower does not come, it is taller and
   leans over the stones: the way out is where the map holds less grass. */
const BLADE = `${PLACE}  vec2 slope = vec2(0.0), out0 = vec2(0.0); float tall = 1.0, tint = 1.0, edge = 0.0;
  if (turf > 0.5) {
    float lod = clamp(log2(d * 0.16), 0.0, 5.0); vec4 ta = textureLod(uTurf, turfFine(world), lod), tb = textureLod(uTurf, turfCoarse(world), max(lod - 1.7, 0.0));
    slope = turfSlope(ta, tb); tall = mix(0.5, 1.5, ta.z) * mix(0.8, 1.25, tb.z); tint = turfTint(ta, tb);
    if (d < 16.0) {
      const float e = ${(1 / RES).toFixed(7)}; vec2 g = vec2(textureLod(tGrassC, uv + vec2(e, 0.0), 0.0).a - textureLod(tGrassC, uv - vec2(e, 0.0), 0.0).a, textureLod(tGrassC, uv - vec2(0.0, e), 0.0).a - textureLod(tGrassC, uv + vec2(0.0, e), 0.0).a);
      float l = length(g); g /= max(l, 1e-4); edge = smoothstep(0.03, 0.09, l) * smoothstep(16.0, 10.0, d);
      float full = max(gc.a, textureLod(tGrassC, uv + vec2(g.x, -g.y) * 1.6 * e, 0.0).a);   // as high as a little farther in
      gc.a = mix(gc.a, full * smoothstep(0.25, 0.6, gc.a / max(full, 1e-3)), edge); out0 = -g;
      tall *= 1.0 + edge * (0.15 + 1.0 * tb.z * normal.z);
    }
  }
  float D = min(1.0, uGrassL.x * uGrassL.x / (d * d)) * gp.y * uGrassL.w;   // the share of the blades that stands here: those of the lowest ranks
  float keep = clamp((D - aA.z) / (0.35 * D), 0.0, 1.0) * (1.0 - smoothstep(0.72, 1.0, d / uGrassL.y));   // the last of them are still growing
  float h = gc.a * ${HMAX.toFixed(2)} * (0.6 + 0.55 * position.z) * (0.75 + 0.5 * normal.z) * tall * keep;
  if (h > 0.004) {
    float t = position.y, w = max((0.0032 + 0.012 * h) * (0.8 + 0.5 * aA.w), d * uGrassL.z);
    vec2 V = normalize(-r), sd = vec2(-V.y, V.x); float a = aA.w * 6.2832; vec2 sr = vec2(cos(a), sin(a)); sr *= dot(sr, sd) < 0.0 ? -1.0 : 1.0;
    vec2 S = normalize(sr + sd * 0.6);   // a blade turned any way, but never quite edge on
    vec2 wind = vec2(0.8, 0.45) * (0.06 + 0.1 * gust + 0.05 * sin(uTime * 2.7 + position.z * 40.0));
    vec2 bend = ln * (0.5 + 0.4 * gp.z) + wind + out0 * edge * (0.25 + 0.6 * aA.w);
    float b2 = min(dot(bend, bend), 0.9);
    vec3 c = gc.rgb * gc.rgb;
    float L = dot(c, vec3(0.2126, 0.7152, 0.0722)), far = smoothstep(1.2, 4.5, d / uGrassL.x);   // there the ground shows between the blades: they are nearly of its colour
    vec3 own = mix(vec3(0.86, 0.95, 0.8), vec3(1.16, 1.07, 0.95), position.z) * (0.85 + 0.3 * normal.z);
    own = mix(own, L * vec3(1.5, 1.3, 0.74) / max(c, 1e-4), step(0.94 - 0.06 * gp.z, fract(aA.w * 7.31)) * 0.7);   // a dry one here and there
    own *= tint * vec3(0.94, 1.03, 0.88) * mix(0.6, 1.32, t * t * 0.35 + t * 0.65);   // dark at the root
    vGr = c * mix(own, vec3(0.97, 1.0, 0.94), max(0.6 * far, 0.8 - 0.8 * smoothstep(0.03, 0.08, h))) * wet; vSun = 1.0 - 0.7 * far;   // so is a pitch, cut short
    gRel = vec3(r.x + bend.x * h * t * t + S.x * position.x * w * (1.0 - t * 0.55), y - 0.01 + h * (t - 0.38 * b2 * t * t), r.y + bend.y * h * t * t + S.y * position.x * w * (1.0 - t * 0.55));
    vec3 fn = vec3(-S.y, 0.0, S.x); fn *= dot(fn.xz, V) < 0.0 ? -1.0 : 1.0;
    objectNormal = normalize(vec3(0.0, 1.0, 0.0) + (fn * 0.28 + vec3(S.x, 0.0, S.y) * position.x * 0.25 + vec3(bend.x, 0.0, bend.y) * 0.3 * t) * smoothstep(0.02, 0.12, h) * (1.0 - 0.5 * far) - vec3(slope.x, 0.0, slope.y));   // lit almost as the ground is, a pitch and what is far away wholly so
    if (turf > 0.5) { float low = turfLow(); vTurfSun = vec2(mix(1.0, mix(0.25, 1.25, t), low * (1.0 - 0.6 * far)), low * t * mix(0.06, 0.18, aA.w)); }
  }
}`;
/* ---------- the flowers ----------
   In patches near the eye: dandelions, clover and daisies on the lawns, daisies, buttercups and cornflowers where the
   grass grows wild. A head is a fan of six triangles, its middle of another colour, on a stem of one; it stands a little
   over the grass round it and faces up, somewhat aside. */
const FN = 26, FR0 = 13;   // places for a flower in a tile; how far they go, m
function flowerGeo() {
  const rnd = (() => { let s = 777; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), P = [], A = [], N = [], I = [];
  for (let k = 0; k < FN; k++) {
    const own = [(0.5 + k * 0.7548776662466927) % 1, (0.5 + k * 0.5698402909980532) % 1, rnd(), rnd()], a = rnd() * 6.2832, v0 = P.length / 3;
    const put = (x, z, part) => { P.push(x, z, part); A.push(...own); N.push(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0); };
    put(-1, 0, 0); put(1, 0, 0); put(0, 0, 1);   // the stem
    put(0, 0, 2); for (let i = 0; i < 6; i++) put(Math.cos(i * 1.0472), Math.sin(i * 1.0472), 3);   // the middle, the petals
    I.push(v0, v0 + 1, v0 + 2); for (let i = 0; i < 6; i++) I.push(v0 + 3, v0 + 4 + (i + 1) % 6, v0 + 4 + i);
  }
  return { P: new THREE.Float32BufferAttribute(P, 3), A: new THREE.Float32BufferAttribute(A, 4), N: new THREE.Float32BufferAttribute(N, 3), I: new THREE.BufferAttribute(new Uint16Array(I), 1) };
}
const FLOWER = `${PLACE}  float h = gc.a * ${HMAX.toFixed(2)}, patch0 = textureLod(uMacro, world * 0.027, 0.0).g, sort = fract(textureLod(uMacro, world * 0.0071 + 0.37, 0.0).b * 5.3 + aA.w * 0.3);
  float keep = step(aA.z, smoothstep(0.52, 0.78, patch0) * gp.y) * step(0.045, h) * smoothstep(0.02, 0.2, gp.z) * (1.0 - smoothstep(${(FR0 * 0.7).toFixed(1)}, ${FR0.toFixed(1)}, d));
  if (keep > 0.01) {
    bool wild = gp.z > 0.5; vec3 mid, leaf; float size, cone;
    if (sort < 0.36) { mid = vec3(0.72, 0.42, 0.02); leaf = vec3(0.86, 0.6, 0.03); size = 0.019; cone = 0.35; if (wild) { size = 0.014; leaf = vec3(0.9, 0.72, 0.05); } }   // a dandelion; a buttercup
    else if (sort < 0.74) { mid = vec3(0.78, 0.5, 0.03); leaf = vec3(0.82, 0.82, 0.8); size = wild ? 0.025 : 0.014; cone = 0.12; }   // daisies
    else if (wild) { mid = vec3(0.05, 0.03, 0.2); leaf = vec3(0.1, 0.16, 0.7); size = 0.019; cone = -0.3; }   // a cornflower
    else { mid = vec3(0.5, 0.26, 0.36); leaf = vec3(0.66, 0.5, 0.56); size = 0.013; cone = 0.7; }   // clover
    size *= (0.8 + 0.4 * aA.w) * keep;
    vec2 sway = vec2(0.8, 0.45) * (0.05 + 0.08 * gust) + ln * 0.25;
    float H = h * (0.82 + 0.3 * aA.w) * keep + 0.012; vec3 top = vec3(r.x + sway.x * H, y + H, r.y + sway.y * H);
    vec3 up = normalize(vec3(ln.x + sway.x, 1.0, ln.y + sway.y)), ex = normalize(vec3(up.y, -up.x, 0.0)), ez = cross(ex, up);
    objectNormal = up;
    if (position.z < 1.5) { vec2 V = normalize(-r); gRel = mix(vec3(r.x - V.y * position.x * 0.0035, y - 0.01, r.y + V.x * position.x * 0.0035), top, position.z); vGr = gc.rgb * gc.rgb * 0.9; }
    else { float rim = position.z - 2.0; gRel = top + (ex * position.x + ez * position.y) * size + up * (size * cone * (1.0 - rim)); vGr = mix(mid, leaf, rim); objectNormal = normalize(up + (ex * position.x + ez * position.y) * 0.5); }
    vGr *= wet;
  }
}`;
const SUN_LINE = 'directLight.color *= receiveShadow ? sunMoving() : 1.0;';   // src/render/lamp-shadows.js: the sun of this pixel is known
let LV = null, FL = null;
const LVN = 7;   // levels of detail: each has half the blades of the one before
function material(key, main) {
  const mat = std({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide }, key, s => {
    Object.assign(s.uniforms, GRASS_U); s.uniforms.uTime = U.time; s.uniforms.uWet = U.uWet; s.uniforms.uMacro = { value: macroTex() }; turfTex(); Object.assign(s.uniforms, TURF);
    s.vertexShader = VPARS + s.vertexShader.replace('#include <beginnormal_vertex>', main).replace('#include <begin_vertex>', 'vec3 transformed = gRel;')
      .replace('#include <project_vertex>', `vec4 terrWorld = vec4(cameraPosition + gRel, 1.0);
#define TERR_WORLD
vec4 mvPosition = vec4(mat3(viewMatrix) * gRel, 1.0); gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = 'varying vec3 vGr; varying float vSun; varying vec2 vTurfSun;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vGr;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <lights_fragment_begin>', () => THREE.ShaderChunk.lights_fragment_begin.replaceAll(SUN_LINE, SUN_LINE + `
        directLight.color *= vTurfSun.x;
        reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.0, 1.15, 0.45) * (vTurfSun.y + 0.08 * vSun * pow(max(dot(-geometryViewDir, directLight.direction), 0.0), 3.0));   // the sun through the blades`))
      .replace('reflectedLight.directSpecular + reflectedLight.indirectSpecular', '(reflectedLight.directSpecular + reflectedLight.indirectSpecular) * 0.25')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = -1.0;');   // the sign for the shade passes (src/render/post.js)
  });
  mat.userData.sways = true; return mat;
}
function build() {
  // the parts of a blade: three by the feet, two farther, then one. On a phone and on Intel's built-in graphics (LITE) two by
  // the feet and one from four metres on: looking down there, ten tiles at full density were 180 thousand triangles
  const one = LITE ? 2 : 3, list = blades(), g3 = bladeGeo(list, LITE ? 2 : 3), g2 = bladeGeo(list.slice(0, NB >> 1), 2), g1 = bladeGeo(list.slice(0, NB >> one), 1);   // one: the first level of blades of one part
  const mat = material('grass', BLADE);
  const add = (s, name, count, m, cap) => {   // cap: the most tiles
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', s.P); g.setAttribute('aA', s.A); g.setAttribute('normal', s.N); g.setIndex(s.I); g.setDrawRange(0, count);
    const it = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); it.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iTile', it);
    const o = new THREE.Mesh(g, m); o.name = name; o.renderOrder = -29;   // after the ground: its layers are painted one over another with no depth of their own, and a coarse one would cover the blades
    o.frustumCulled = false; o.receiveShadow = true; o.castShadow = false; o.userData.moves = o.userData.noProbe = o.userData.grass = true;
    o.visible = false; g.instanceCount = 0; scene.add(o); return { m: o, g, it, n: 0, cap, tris: count / 3 };
  };
  LV = Array.from({ length: LVN }, (_, k) => { const s = k === 0 ? g3 : k < one ? g2 : g1; return add(s, 'grass ' + k, (NB >> k) * s.per, mat, 1200); });
  FL = add(flowerGeo(), 'flowers', FN * 21, material('grass-flowers', FLOWER), 200); LV.push(FL);
}
const FR = new THREE.Frustum(), M4 = new THREE.Matrix4(), BX = new THREE.Box3(), NEAR = [];
const h2 = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/* Each frame, before the city is drawn: the tiles in view, nearest first, each at its level. R: how far the grass goes, m
   (0: none); about a tenth of it is at full density. */
function grassFrame(R = 34) {
  STAT.tiles = STAT.blades = STAT.tris = 0; GRASS_U.uGrassL.value.x = 0;
  if (!POST) return;
  if (!LV) build();
  const p = camera.position, gy = terrainH(p.x, p.z) + fortGround(p.x, p.z, p.y), alt = p.y - gy;
  if (!R || alt > R) { for (const l of LV) l.m.visible = false; return; }
  const gone = Math.max(Math.abs(p.x - cx), Math.abs(p.z - cz));
  if (gone > STEP || paved !== PAVING.uPavBox.value.z || gone > STEP - 1.5 && turn('grass', 6)) drawMap(p.x, p.z); else if (fresh) drawCuts();   // a little before it must
  camera.updateMatrixWorld();
  const near = 0.9 + 0.0735 * R, px = 2 * Math.tan(camera.fov * Math.PI / 360) / renderer.domElement.height;
  GRASS_U.uGrassM.value.set(p.x - cx, p.z - cz, 1 / (2 * HALF), cy - p.y);
  GRASS_U.uGrassL.value.set(near, R, Math.max(0.75 * px, 0.0011 * Math.sqrt(34 / R)), 1);
  FR.setFromProjectionMatrix(M4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const l of LV) l.n = 0;
  const i0 = Math.floor((p.x - R) / TILE), i1 = Math.floor((p.x + R) / TILE), j0 = Math.floor((p.z - R) / TILE), j1 = Math.floor((p.z + R) / TILE); NEAR.length = 0;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const x = i * TILE - p.x, z = j * TILE - p.z, dx = Math.max(x, 0, -x - TILE), dz = Math.max(z, 0, -z - TILE), d2 = dx * dx + dz * dz; if (d2 > R * R) continue;
    let lo = gy - 1 - 0.2 * Math.sqrt(d2), hi = 2 * gy - lo; const a = i - INFO.i0, b = j - INFO.j0;
    if (INFO.px && a >= 0 && b >= 0 && a < CELLS && b < CELLS) { const o = 4 * ((CELLS - 1 - b) * CELLS + a); if (!INFO.px[o]) continue; lo = INFO.y0 + INFO.px[o + 1] / 4 - 32.4; hi = INFO.y0 + INFO.px[o + 2] / 4 - 31.2; }
    BX.min.set(i * TILE - 0.3, lo, j * TILE - 0.3); BX.max.set(i * TILE + TILE + 0.3, hi, j * TILE + TILE + 0.3);
    if (FR.intersectsBox(BX)) NEAR.push([d2, x, z, h2(i, j)]);
  }
  NEAR.sort((a, b) => a[0] - b[0]);
  const up = Math.max(0, alt - 1) ** 2, put = (l, x, z, h) => { if (l.n < l.cap) l.it.array.set([x, z, h, 0], 4 * l.n++); };
  for (const [d2, x, z, h] of NEAR) {
    if (R > 20 && d2 + up < FR0 * FR0) put(FL, x, z, h);
    put(LV[Math.max(0, Math.min(LVN - 1, Math.floor(Math.log2(Math.max(1, (d2 + up) / (near * near))))))], x, z, h);
  }
  LV.forEach((l, k) => {
    l.m.visible = l.n > 0; l.g.instanceCount = l.n; if (!l.n) return;
    l.it.clearUpdateRanges(); l.it.addUpdateRange(0, l.n * 4); l.it.needsUpdate = true;
    STAT.tris += l.n * l.tris; if (l !== FL) { STAT.tiles += l.n; STAT.blades += l.n * (NB >> k); }
  });
}
// at the end of the load: the meshes, for the warm-up of the shaders (src/main.js); then the first map, for the programs of its layers
function buildGrass() { if (POST && !LV) build(); }
/* Asked for is not yet built: the map is two pictures at once, and for those Direct3D builds each program again at its first
   draw, 40–60 ms in the process of the card with everything waiting. That came in the middle of a fight, one by one, when an item or a
   blast cut the grass or a respawn met a ground of another kind (2026-12-27). So one triangle of each is drawn here, then the
   map itself over them. */
function firstMap() {
  if (!POST) return; mapTarget();
  for (const s of samples || []) {
    if (!s.geometry.index && !s.geometry.attributes.position?.count) fillGeo(s, [cx, 0, cz, cx + 1, 0, cz, cx, 0, cz + 1], new Float32Array(3 * (s === cut ? 2 : 1)), ...(s === cut ? [2] : []));
    s.frustumCulled = false; if (Object.hasOwn(s, 'intersectsFrustum')) delete s.intersectsFrustum;
    if (s.isBatchedMesh) { s.onBeforeRender = () => {}; s._multiDrawStarts = new Int32Array(1); s._multiDrawCounts = Int32Array.of(3); s._multiDrawCount = 1; }
  }
  if (samples) draw(samples, true); samples = null;
  drawMap(camera.position.x, camera.position.z);
}

export { STAT as GRASS, askGrass, buildGrass, firstMap, grassBack, grassCut, grassFrame };

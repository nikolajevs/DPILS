import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { due, pause, rest } from '../core/pause.js';
import { fortGround } from '../fortress/ground-height.js';
import { gfCarve } from '../landmarks/griva-fortress.js';
import { FORT, fss } from '../fortress/index.js';
import { spwCap, spwGround } from '../landmarks/speedway.js';
import { VB, vbGround, vbLocal, vbP } from './bridge-vienibas.js';
import { latgalesPatch } from './latgales-profile.mjs';
import { cutCarve, cutY } from './cutting.js';
import { karkluPatch, southApproach } from './karklu-profile.mjs';
import { northGrade, northPatch } from './vidzemes-north.mjs';
import { vidzemesPatch } from './vidzemes-profile.mjs';
import { upPatch, upUnder } from './underpass.js';
import { rbPatches } from './underpass-rail.js';
import { ocPondPatch } from './olympic-pond.js';
import { smPatch } from './smilsu-overpass.js';
import { rigasArchPatch, rigasArchRoadLift } from './rigas-arch.js';
import { MAXTEX, U, noCity, renderer, scene, terrUniforms } from '../render/renderer.js';
import { NO_LIFT } from '../render/world-space.js';
import { SegGrid } from '../core/geometry.js';
import { walkH } from './walkgrid.js';
import { whFloor } from '../buildings/wh-floor.js';
import { dec } from '../core/util.js';
import { C, WL } from '../core/env.js';
import { detailAt, detailTiles, terrainDetail, terrainHeights } from './terrain-code.mjs';

/* ---------- terrain ----------
   The ground rises and falls with the heights of terrain.js (the ground points of the LGIA lidar point clouds on a 5 m
   grid, built by tools/las-ground.js and tools/terrain.js; the step is read from the file). The
   shared vertex chunks of three.js lift every vertex of every material, shadows included, by the height under it, so
   the ground, streets, trees, vehicles and lamps follow it without being rebuilt. Generic buildings are first shifted
   in their geometry so that each stands level at the height of the upper side of its outline, with the foot of its
   walls down to the ground on the lower side; bridges keep a straight deck from bank to bank. Heights are relative to
   Vienības laukums. */
// mt: the smallest triangle subTris cuts outside the fine patches, 0.6 of a step (12 m on the old 20 m grid, 3 m on
// 5 m), so that the drawn ground can follow what the grid holds; dmt: the same where the fine detail is (det, below)
const TERR = { on: false, x0: 0, z0: 0, s: 25, nx: 2, nz: 2, ref: 0, q: null, mt: 12, det: null, dmt: 1.2 };
const NPATCH = 10;   // fine patches of the terrain the shaders read (PATCHES, below)
U.tTerr = { value: null }; U.uTerrA = { value: new THREE.Vector4(0, 0, 0.04, 0) }; U.uTerrB = { value: new THREE.Vector4(2, 2, 0, 0) };
// the fine patches (PATCHES, below) lie one above the other in a single texture: a material binds 16 textures at most, and
// one sampler a patch took three of them (with a fourth patch, materials with many maps of their own lost one)
U.tPatch = { value: null }; U.uPatchS = { value: new THREE.Vector2(1, 1) };
for (let k = 0; k < NPATCH; k++) { U['uPatchA' + k] = { value: new THREE.Vector4(0, 0, 1, 0) }; U['uPatchB' + k] = { value: new THREE.Vector4(2, 2, 0, 0) }; }   // a patch: its corner, 1 / step, on; its size and first row in the texture
/* The fine detail of the 1 m lattice of the lidar (terrain.js d, src/world/terrain-code.mjs detailTiles): one RGBA8
   texture, in layers. Layer 0 begins with the index — per block of 8 × 8 m one texel, its tile + 1 in RGB (0: no detail
   there), k rows of blocks side by side in a row of texels — and the tiles of 9 × 9 values follow, four in each square
   of 9 × 9 texels (one a channel), rows of squares, on into the next layers. The texture filters linearly: one fetch
   inside a square gives the bilinear value of all four tiles (the tiles carry the first row and column of their
   neighbours), and the index is read texel by texel (texelFetch) — two fetches a point, where three texels of index and
   four of values were seven (a vertex of the city went 2–4 ms slower a frame with them). One sampler for all of it: the
   materials bind 16 textures at most (above).
   Far from the eye the shaders leave the detail out: from DET_FAR[0] to DET_FAR[1] metres it fades away (450 m off a
   pixel is some 0.6 m, the detail mostly decimetres), and the vertices beyond fetch nothing — even two fetches a vertex
   were 1–3 ms of a frame, most of the vertices of a view lie far, and so do those of the shadow maps. The page (terrainH
   below: the walk, the bake of what stands level) keeps all of it.
   uDetA: the corner of the lattice, 1 / its step, on; uDetB: blocks across and down, squares a row, metres a step of the
   values; uDetC: the first row of squares (the index above it), rows of squares a layer, k; uDetE: the eye (x, z), where
   the detail ends, 1 / the length of its fade (detailEye, each frame). */
const DET_FAR = [300, 450];
U.tDet = { value: null }; U.uDetA = { value: new THREE.Vector4(0, 0, 1, 0) }; U.uDetB = { value: new THREE.Vector4(1, 1, 1, 0) }; U.uDetC = { value: new THREE.Vector4(0, 1, 0, 0) }; U.uDetE = { value: new THREE.Vector4(0, 0, 1e9, 1) };
const detailEye = p => U.uDetE.value.set(p.x, p.z, DET_FAR[1], 1 / (DET_FAR[1] - DET_FAR[0]));
THREE.ShaderChunk.common += `
uniform sampler2D tTerr; uniform vec4 uTerrA; uniform vec4 uTerrB; uniform sampler2D tPatch; uniform vec2 uPatchS;${Array.from({ length: NPATCH }, (_, k) => ` uniform vec4 uPatchA${k}; uniform vec4 uPatchB${k};`).join('')}
uniform highp sampler2DArray tDet; uniform vec4 uDetA; uniform vec4 uDetB; uniform vec4 uDetC; uniform vec4 uDetE;
float terrTexel(vec2 i) { vec4 t = texture2D(tTerr, (i + 0.5) / uTerrB.xy); return (t.r * 65280.0 + t.g * 255.0) * 0.1; }
float terrDetail(vec2 p) {   // the fine detail alone
  if (uTerrA.w < 0.5 || uDetA.w < 0.5) return 0.0;
  float fd = clamp((uDetE.z - distance(p, uDetE.xy)) * uDetE.w, 0.0, 1.0);   // the fade far from the eye
  if (fd <= 0.0) return 0.0;
  vec2 g = (p - uDetA.xy) * uDetA.z, b = floor(g * 0.125);
  if (b.x < 0.0 || b.y < 0.0 || b.x >= uDetB.x || b.y >= uDetB.y) return 0.0;
  float ir = floor((b.y + 0.5) / uDetC.z);
  vec3 ix = floor(texelFetch(tDet, ivec3(int(b.x + (b.y - ir * uDetC.z) * uDetB.x), int(ir), 0), 0).rgb * 255.0 + 0.5);
  float id = dot(ix, vec3(65536.0, 256.0, 1.0));
  if (id < 0.5) return 0.0;
  id -= 1.0;
  float sq = floor((id + 0.5) * 0.25), ch = id - sq * 4.0, tr = floor((sq + 0.5) / uDetB.z), tc = sq - tr * uDetB.z, gr = tr + uDetC.x, ly = floor((gr + 0.5) / uDetC.y), lr = gr - ly * uDetC.y;
  vec2 l = clamp(g - b * 8.0, 0.0, 8.0);
  vec4 v = textureLod(tDet, vec3((vec2(tc, lr) * 9.0 + l + 0.5) / (vec2(uDetB.z, uDetC.y) * 9.0), ly), 0.0);
  return (dot(v, vec4(equal(vec4(ch), vec4(0.0, 1.0, 2.0, 3.0)))) * 255.0 - 128.0) * uDetB.w * fd;
}
float patchTexel(vec4 B, vec2 i) { vec4 t = texture2D(tPatch, (i + vec2(0.0, B.z) + 0.5) / uPatchS); return (t.r * 65280.0 + t.g * 255.0) * 0.001 - 32.768; }
float patchOff(vec4 A, vec4 B, vec2 p) {
  if (A.w < 0.5) return 0.0;
  vec2 e = (p - A.xy) * A.z; if (e.x < 0.0 || e.y < 0.0 || e.x >= B.x - 1.001 || e.y >= B.y - 1.001) return 0.0;
  vec2 j = floor(e), k = e - j;
  return mix(mix(patchTexel(B, j), patchTexel(B, j + vec2(1.0, 0.0)), k.x), mix(patchTexel(B, j + vec2(0.0, 1.0)), patchTexel(B, j + vec2(1.0)), k.x), k.y);
}
float terrGrid(vec2 p) {   // the height grid alone
  if (uTerrA.w < 0.5) return 0.0;
  vec2 g = clamp((p - uTerrA.xy) * uTerrA.z, vec2(0.0), uTerrB.xy - 1.001), i = floor(g), f = g - i;
  return mix(mix(terrTexel(i), terrTexel(i + vec2(1.0, 0.0)), f.x), mix(terrTexel(i + vec2(0.0, 1.0)), terrTexel(i + vec2(1.0)), f.x), f.y) - uTerrB.z;
}
/* the slope of the height grid (dh/dx, dh/dz), smooth: the central differences at the four nodes round p blended like
   the heights. The slope of the bilinear cells themselves jumps from cell to cell: on the 5 m grid the vertex normals of
   the ground took those jumps, and embankments lit in diamonds the size of a cell (src/render/materials.js) */
vec2 terrSlope(vec2 p) {
  if (uTerrA.w < 0.5) return vec2(0.0);
  vec2 g = clamp((p - uTerrA.xy) * uTerrA.z, vec2(1.0), uTerrB.xy - 2.001), i = floor(g), f = g - i;
  float a = terrTexel(i + vec2(0.0, -1.0)), b = terrTexel(i + vec2(1.0, -1.0)), c = terrTexel(i + vec2(-1.0, 0.0)), d = terrTexel(i),
    e = terrTexel(i + vec2(1.0, 0.0)), h = terrTexel(i + vec2(2.0, 0.0)), k = terrTexel(i + vec2(-1.0, 1.0)), l = terrTexel(i + vec2(0.0, 1.0)),
    m = terrTexel(i + vec2(1.0)), n = terrTexel(i + vec2(2.0, 1.0)), o = terrTexel(i + vec2(0.0, 2.0)), r = terrTexel(i + vec2(1.0, 2.0));
  return mix(mix(vec2(e - c, l - a), vec2(h - d, m - b), f.x), mix(vec2(m - k, o - d), vec2(n - l, r - e), f.x), f.y) * 0.5 * uTerrA.z;
}
float terrPatch(vec2 p) {   // the fine patches alone
  if (uTerrA.w < 0.5) return 0.0;
  return 0.0${Array.from({ length: NPATCH }, (_, k) => ` + patchOff(uPatchA${k}, uPatchB${k}, p)`).join('')};
}
// what is finer than the grid: the detail and the patches (the ground takes their slope at a finer step: src/render/materials.js)
float terrFine(vec2 p) { return terrDetail(p) + terrPatch(p); }
float terrainH(vec2 p) { return terrGrid(p) + terrDetail(p) + terrPatch(p); }`;
/* The lifted world point is worked out once a vertex. worldpos_vertex (the shadow coordinates, the environment) and
   the patches that want the world point (src/render/broken-glass.js, src/render/mirror-city.js) take terrWorld where
   project_vertex went before them (TERR_WORLD); a shader that replaces project_vertex (the trees) lifts its own.
   terrainH is long — the grid, the 1 m detail and the ten patches, all inlined — and each extra copy of it in a
   vertex shader made Direct3D compile it again: the shadowed materials had two, the ground six, the facades three
   (src/render/materials.js). The same arithmetic on the same point gives the same height. */
THREE.ShaderChunk.project_vertex = `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelMatrix * mvPosition;
#ifndef NO_TERRAIN
mvPosition.y += terrainH(mvPosition.xz);
#endif
vec4 terrWorld = mvPosition;
#define TERR_WORLD
mvPosition = viewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`;
THREE.ShaderChunk.worldpos_vertex = `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  #ifdef TERR_WORLD
  vec4 worldPosition = terrWorld;
  #else
  vec4 worldPosition = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
    worldPosition = batchingMatrix * worldPosition;
  #endif
  #ifdef USE_INSTANCING
    worldPosition = instanceMatrix * worldPosition;
  #endif
  worldPosition = modelMatrix * worldPosition;
  #ifndef NO_TERRAIN
  worldPosition.y += terrainH(worldPosition.xz);
  #endif
  #endif
#endif`;

// three's own materials get the terrain too (the shadow depth ones must), except the cube faces the PMREM generator
// draws to filter the environment (its materials draw through project_vertex since three.js r18x): lifted by the
// terrain they would miss the camera and leave the environment black.
// Off, the lift is left out of the program too (NO_TERRAIN): it would add 0 — the players, the guns, the arms, the items
// and the cars compile faster. Which code a program has must follow from its cache key (three gives a material the
// program of an equal key without compiling it again), so a material without the lift gets NO_LIFT (src/render/world-space.js) on its key, and the
// lift is left out of exactly the programs whose key carries it; the first-person materials ('over',
// src/game/viewmodel.js) carry it in their own key.
const TERR_OFF = { value: new THREE.Vector4(0, 0, 0, 0) };
// The depth materials of the shadows keep their key and the code: their programs are short, and the warm-up compiles
// them from depth materials of its own (src/render/programs.js compileShadows) that must meet the same programs.
const liftOff = m => /^PMREM/.test(m.name) || !!m.userData.noTerr;
const baseKey = THREE.Material.prototype.customProgramCacheKey;
THREE.Material.prototype.customProgramCacheKey = function () {
  return baseKey.call(this) + (liftOff(this) && !this.isMeshDepthMaterial && !this.isMeshDistanceMaterial ? NO_LIFT : '');
};
THREE.Material.prototype.onBeforeCompile = function (s, r) {
  terrUniforms(s, r);
  if (liftOff(this)) s.uniforms.uTerrA = TERR_OFF;
  if (String(s.customProgramCacheKey).endsWith(NO_LIFT)) noCity(s, 'NO_TERRAIN');
};
// the same bilinear height as the shaders, from the same decimetres (and the same steps of the detail)
function terrainH(x, z) {
  if (!TERR.on) return 0;
  const h = TERR.det ? gridH(x, z) + detailAt(TERR.det, x, z) : gridH(x, z);
  return PATCHES.length ? h + patchAt(x, z) : h;
}
// the grid and the detail, without the fine patches
const baseH = (x, z) => TERR.det ? gridH(x, z) + detailAt(TERR.det, x, z) : gridH(x, z);
/* the largest value of the tiles of the fine detail in the box, 0 where it has none (superblocks of 8 × 8 blocks
   first, each with the largest value of its tiles: most of a long side's box is empty) */
function detAmp(x0, z0, x1, z1) {
  const D = TERR.det; if (!D) return 0;
  const m = D.b * D.s, bi0 = Math.max(0, Math.floor((x0 - D.x0) / m)), bi1 = Math.min(D.nbx - 1, Math.floor((x1 - D.x0) / m)), bj0 = Math.max(0, Math.floor((z0 - D.z0) / m)), bj1 = Math.min(D.nbz - 1, Math.floor((z1 - D.z0) / m));
  let a = 0;
  for (let sj = bj0 >> 3; sj <= bj1 >> 3; sj++) for (let si = bi0 >> 3; si <= bi1 >> 3; si++) {
    const sa = D.sb[sj * D.nsx + si]; if (sa <= a) continue;
    if (bi0 <= si << 3 && bi1 >= (si << 3) + 7 && bj0 <= sj << 3 && bj1 >= (sj << 3) + 7) { a = sa; continue; }   // the whole superblock in the box
    for (let bj = Math.max(bj0, sj << 3); bj <= Math.min(bj1, (sj << 3) + 7); bj++) for (let bi = Math.max(bi0, si << 3); bi <= Math.min(bi1, (si << 3) + 7); bi++) { const id = D.idx[bj * D.nbx + bi]; if (id && D.amp[id - 1] > a) a = D.amp[id - 1]; }
  }
  return a;
}
const detIn = (x0, z0, x1, z1) => detAmp(x0, z0, x1, z1) > 0;   // whether the fine detail has a tile in the box
function gridH(x, z) {   // the height grid alone, without the fine patch
  const nx = TERR.nx, q = TERR.q; let gx = (x - TERR.x0) / TERR.s, gz = (z - TERR.z0) / TERR.s;
  gx = gx < 0 ? 0 : gx > nx - 1.001 ? nx - 1.001 : gx; gz = gz < 0 ? 0 : gz > TERR.nz - 1.001 ? TERR.nz - 1.001 : gz;
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i, a = q[k], b = q[k + 1], c = q[k + nx], d = q[k + nx + 1];
  return ((a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz) * 0.1 - TERR.ref;
}
/* Fine patches over the grid: offsets in metres on a 1 m grid over a small box, added to the heights, for places the
   height grid cannot draw (laid out on the old 20 m grid; being offsets from terrainH, they fit any grid): Daugavas
   iela under the end of Vienības tilts (src/world/underpass.js); Lielā iela under the
   south-west end of the railway bridge and the embankment at its north-east end (src/world/underpass-rail.js); the pond
   of Olimpiskais centrs in its steep banks (src/world/olympic-pond.js, 0.5 m); the west embankment of Smilšu ielas
   pārvads (src/world/smilsu-overpass.js). At most
   NPATCH (the shader reads them from one texture, stacked); they must not overlap. Inside a box the ground layers and lines are cut
   finer so that they follow it (densify, subTris), and the depth grid under the ground is drawn at 2 m
   (src/world/ground.js). Kept to the millimetre, as the shaders read it. */
const PATCHES = [];
function patchOne(P, x, z) {
  const gx = (x - P.x0) / P.s, gz = (z - P.z0) / P.s; if (gx < 0 || gz < 0 || gx >= P.nx - 1.001 || gz >= P.nz - 1.001) return 0;
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * P.nx + i, d = P.d;
  return (d[k] * (1 - fx) + d[k + 1] * fx) * (1 - fz) + (d[k + P.nx] * (1 - fx) + d[k + P.nx + 1] * fx) * fz;
}
// the smallest triangle subTris cuts in the fine patches over the box: 1.5 m, or less where a patch asks for it (mt: a
// step it draws sharper than that, src/world/underpass.js)
function patchMt(x0, z0, x1, z1) { let m = 1.5; for (const P of PATCHES) if (P.mt && x1 >= P.bb[0] && x0 <= P.bb[2] && z1 >= P.bb[1] && z0 <= P.bb[3]) m = Math.min(m, P.mt); return m; }
function patchAt(x, z) { let h = 0; for (const P of PATCHES) h += patchOne(P, x, z); return h; }
const inPatch = (x0, z0, x1, z1) => { for (const P of PATCHES) if (x1 >= P.bb[0] && x0 <= P.bb[2] && z1 >= P.bb[1] && z0 <= P.bb[3]) return true; return false; };
function setPatch(p) {
  const k0 = PATCHES.length; if (k0 >= NPATCH) throw new Error('setPatch: ' + NPATCH + ' patches at most');
  const n = p.nx * p.nz, q = new Uint16Array(n), d = new Float32Array(n), row = PATCHES.reduce((s, P) => s + P.nz, 0);
  for (let k = 0; k < n; k++) { const v = Math.max(0, Math.min(65535, Math.round((p.d[k] + 32.768) * 1000))); d[k] = v / 1000 - 32.768; q[k] = v; }
  PATCHES.push({ x0: p.x0, z0: p.z0, s: p.s, nx: p.nx, nz: p.nz, d, q, row, ds: p.ds, dm: p.dm, bed: p.bed, tc: p.tc, skip: p.skip, top: p.top, mt: p.mt, bb: [p.x0, p.z0, p.x0 + (p.nx - 1) * p.s, p.z0 + (p.nz - 1) * p.s] });
  // the texture again with all of them, each from its first row
  const W = Math.max(...PATCHES.map(P => P.nx)), H = row + p.nz, data = new Uint8Array(W * H * 4);
  for (const P of PATCHES) for (let j = 0; j < P.nz; j++) for (let i = 0; i < P.nx; i++) { const v = P.q[j * P.nx + i], o = 4 * ((P.row + j) * W + i); data[o] = v >> 8; data[o + 1] = v & 255; data[o + 3] = 255; }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  if (U.tPatch.value) U.tPatch.value.dispose();
  U.tPatch.value = tex; U.uPatchS.value.set(W, H); U['uPatchA' + k0].value.set(p.x0, p.z0, 1 / p.s, 1); U['uPatchB' + k0].value.set(p.nx, p.nz, row, 0);
}
/* Railways run at an even grade. On the old 20 m grid the terrain model put a node now on the bed, now on the slope of
   an embankment or the top of a cutting, so along a line its heights jumped by metres; the 5 m grid of the lidar holds
   the bed itself, but a node beside the rails still takes in the shoulder, the ditch or a platform edge. Each line
   (bridges left out) gets a profile — the median of the heights over ±70 m, then their mean over ±150 m, both
   narrowing towards its ends so that ways meeting at a switch meet, and no steeper than 1.2 % — and the grid takes it
   within R0 of the track (half a step, 4 m at least: 10 m on the 20 m grid, the bed on 5 m), blending back to the
   terrain by R (1.5 steps, 12 m at least): the embankment or the cutting the track runs on. */
/* The height of the rails where a line ends (the profile below, before the ground under the streets is given back):
   a railway bridge over a street takes its deck from it, not from the ground at its ends, which for a short bridge lie
   over the street itself (src/world/streets.js). Null when no line ends within 2 m. */
const RAIL_ENDS = [];
function railEndH(x, z) {
  let b = 2, h = null; for (let i = 0; i < RAIL_ENDS.length; i += 3) { const d = Math.hypot(RAIL_ENDS[i] - x, RAIL_ENDS[i + 1] - z); if (d < b) { b = d; h = RAIL_ENDS[i + 2] - TERR.ref; } }
  return h;
}
function terrainRails(T, q, keep) {
  const nx = T.nx, nz = T.nz, s = T.step, hm = (x, z) => { let gx = Math.max(0, Math.min(nx - 1.001, (x - T.x0) / s)), gz = Math.max(0, Math.min(nz - 1.001, (z - T.z0) / s)); const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i; return ((q[k] * (1 - fx) + q[k + 1] * fx) * (1 - fz) + (q[k + nx] * (1 - fx) + q[k + nx + 1] * fx) * fz) * 0.1; };
  const dmin = new Float32Array(nx * nz).fill(1e9), tgt = new Float32Array(nx * nz), R0 = Math.max(4, s / 2), R = Math.max(12, 1.5 * s), ST = 10;
  for (const l of C.l) {
    if (l[0] !== 8 || l[3]) continue;
    const p = dec(l[2]), n = p.length >> 1; let L = 0; const cum = [0]; for (let i = 1; i < n; i++) cum.push(L += Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1])); if (L < 20) continue;
    const M = Math.ceil(L / ST) + 1, X = new Float32Array(M), Z = new Float32Array(M), raw = new Float32Array(M), med = new Float32Array(M), pr = new Float32Array(M);
    let sg = 0; for (let k = 0; k < M; k++) { const d = Math.min(L, k * L / (M - 1)); while (sg < n - 2 && cum[sg + 1] < d) sg++; const t = (d - cum[sg]) / Math.max(1e-6, cum[sg + 1] - cum[sg]);
      X[k] = p[2 * sg] + (p[2 * sg + 2] - p[2 * sg]) * t; Z[k] = p[2 * sg + 1] + (p[2 * sg + 3] - p[2 * sg + 1]) * t; raw[k] = hm(X[k], Z[k]); }
    for (let k = 0; k < M; k++) { const w = Math.min(7, k, M - 1 - k), a = Array.from(raw.subarray(k - w, k + w + 1)).sort((u, v) => u - v); med[k] = a[w]; }
    for (let k = 0; k < M; k++) { const w = Math.min(15, k, M - 1 - k); let t = 0; for (let j = -w; j <= w; j++) t += med[k + j]; pr[k] = t / (2 * w + 1); }
    // At Kārklu the first sample is on the lower walk. Starting the grade limiter
    // there pulled the entire 110 m approach down by 3–4 m. Tie it to the far joint.
    if (southApproach(p)) for (let k = 0; k < M; k++) pr[k] = raw[M - 1] - 0.25 * (1 - k / (M - 1));
    const g = 0.012 * L / (M - 1); for (let k = 1; k < M; k++) pr[k] = Math.max(pr[k - 1] - g, Math.min(pr[k - 1] + g, pr[k])); for (let k = M - 2; k >= 0; k--) pr[k] = Math.max(pr[k + 1] - g, Math.min(pr[k + 1] + g, pr[k]));
    northGrade(X, Z, pr, hm(-1487, 1263));
    RAIL_ENDS.push(X[0], Z[0], pr[0], X[M - 1], Z[M - 1], pr[M - 1]);
    for (let k = 0; k < M - 1; k++) {
      const x1 = X[k], z1 = Z[k], dx = X[k + 1] - x1, dz = Z[k + 1] - z1, l2 = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.floor((Math.min(x1, x1 + dx) - R - T.x0) / s)), i1 = Math.min(nx - 1, Math.ceil((Math.max(x1, x1 + dx) + R - T.x0) / s)), j0 = Math.max(0, Math.floor((Math.min(z1, z1 + dz) - R - T.z0) / s)), j1 = Math.min(nz - 1, Math.ceil((Math.max(z1, z1 + dz) + R - T.z0) / s));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = T.x0 + i * s, z = T.z0 + j * s, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), d = Math.hypot(x - x1 - dx * t, z - z1 - dz * t), c = j * nx + i;
        if (d < R && d < dmin[c]) { dmin[c] = d; tgt[c] = pr[k] + (pr[k + 1] - pr[k]) * t; }
      }
    }
  }
  const under = roadsUnderRailBridges(hm), U0 = 5, U1 = 9;   // under.segs: the streets near a crossing, under.at: the crossings
  for (let c = 0; c < q.length; c++) if (dmin[c] < R) {
    let w = dmin[c] < R0 ? 1 : 1 - fss((dmin[c] - R0) / (R - R0));
    const x = T.x0 + (c % nx) * s, z = T.z0 + Math.floor(c / nx) * s;
    if (under.at.some(([ax, az]) => Math.abs(ax - x) < 35 && Math.abs(az - z) < 35)) { const du = segDist(under.segs, x, z); if (du < U1 && du < dmin[c]) w *= du < U0 ? 0 : fss((du - U0) / (U1 - U0)); }
    q[c] = Math.round(q[c] * (1 - w) + tgt[c] * 10 * w); keep[c] = Math.min(keep[c], 1 - w);
  }
}
/* A street under a railway bridge keeps the ground of the lidar. The profile of terrainRails reaches 12 m from the
   track, while the bridge in OSM is often no longer than the street is wide: the rails on each side of it lifted the
   street under it to their own level — humps of 3–4 m across Kārklu iela and Vidzemes iela, which threw
   a car into the air (found by the road swarm, tools/road-swarm.mjs). The carriageways (classes 0–4, not bridges
   themselves) within 30–35 m of where they cross a railway bridge are kept out of the profile: fully within U0 of
   their axis, blending in by U1, where a node of the grid is nearer the street than the rails (the bed keeps its level up
   to the bridge). The segments as a flat list x1, z1, x2, z2. */
function roadsUnderRailBridges(hm) {
  const rb = [], out = [], pts = [], roads = [];   // roads: every carriageway segment, for the level of the street round a crossing
  for (const l of C.l) if (l[0] <= 4 && !l[3]) { const p = dec(l[2]); for (let i = 0; i + 3 < p.length; i += 2) roads.push(p[i], p[i + 1], p[i + 2], p[i + 3]); }
  // the short bridges over streets only: the railway bridge over the Daugava (src/world/bridge-railway.js) takes the height
  // of its deck from this ground, and Lielā iela under its end has a cutting of its own (src/world/underpass-rail.js)
  for (const l of C.l) if (l[0] === 8 && l[3]) { const p = dec(l[2]); let L = 0; for (let i = 0; i + 3 < p.length; i += 2) L += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); if (L > 120) continue; for (let i = 0; i + 3 < p.length; i += 2) rb.push(p[i], p[i + 1], p[i + 2], p[i + 3]); }
  const cross = (ax, az, bx, bz) => { for (let k = 0; k < rb.length; k += 4) { const cx = rb[k], cz = rb[k + 1], dx = rb[k + 2] - cx, dz = rb[k + 3] - cz, ex = bx - ax, ez = bz - az, den = ex * dz - ez * dx; if (Math.abs(den) < 1e-9) continue;
    const t = ((cx - ax) * dz - (cz - az) * dx) / den, u = ((cx - ax) * ez - (cz - az) * ex) / den; if (t >= 0 && t <= 1 && u >= -0.05 && u <= 1.05) return [ax + ex * t, az + ez * t]; } return null; };
  for (const l of C.l) {
    if (l[0] > 4 || l[3]) continue; const p = dec(l[2]), n = p.length >> 1, at = [];
    for (let i = 0; i < n - 1; i++) { const c = cross(p[2 * i], p[2 * i + 1], p[2 * i + 2], p[2 * i + 3]); if (c) at.push(c); }
    if (!at.length) continue;
    /* an underpass only: the streets 18–30 m off the crossing lie 2.5 m or more below the rails there. A street that
       crosses the line at the rails' own level (a bridge in OSM over a ditch beside it) keeps the profile */
    const low = at.filter(([cx, cz]) => {
      let rl = null, bd = 60; for (let i = 0; i < RAIL_ENDS.length; i += 3) { const d = Math.hypot(RAIL_ENDS[i] - cx, RAIL_ENDS[i + 1] - cz); if (d < bd) { bd = d; rl = RAIL_ENDS[i + 2]; } }
      if (rl === null) return false;
      const hs = []; for (let i = 0; i < roads.length; i += 4) { const x1 = roads[i], z1 = roads[i + 1], dx = roads[i + 2] - x1, dz = roads[i + 3] - z1, L = Math.hypot(dx, dz);
        if (Math.min(Math.hypot(x1 - cx, z1 - cz), Math.hypot(x1 + dx - cx, z1 + dz - cz)) > 30 + L) continue;
        for (let t = 0; t <= L; t += 2) { const x = x1 + dx * t / (L || 1), z = z1 + dz * t / (L || 1), d = Math.hypot(x - cx, z - cz); if (d >= 18 && d <= 30) hs.push(hm(x, z)); } }
      if (!hs.length) return false; hs.sort((a, b) => a - b);
      return hs[hs.length >> 1] < rl - 2.5; });
    if (!low.length) continue; at.length = 0; at.push(...low); pts.push(...at);
    for (let i = 0; i < n - 1; i++) { const x1 = p[2 * i], z1 = p[2 * i + 1], x2 = p[2 * i + 2], z2 = p[2 * i + 3];
      if (at.some(([x, z]) => segDist([x1, z1, x2, z2], x, z) < 30)) out.push(x1, z1, x2, z2); }
  }
  return { segs: out, at: pts };
}
function segDist(g, x, z) { let b = 1e9; for (let k = 0; k < g.length; k += 4) { const x1 = g[k], z1 = g[k + 1], dx = g[k + 2] - x1, dz = g[k + 3] - z1, l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)); b = Math.min(b, Math.hypot(x - x1 - dx * t, z - z1 - dz * t)); } return b; }
/* Streets on dams. Daugavas iela runs on the flood dam along the Daugava, between the two top edges OSM draws as
   embankments. On the old 20 m grid its nodes fell now on the crest, now on a slope: the street rose and fell by 2-3 m
   every few tens of metres and leaned by up to 2 m across. A street with an embankment line along it within 15 m on
   both sides (40 m and more from any bridge: the Vienības bridge has ramps of its own) gets the crest as its profile —
   the highest ground within 6 m across, the median over ±60 m, then the mean over ±60 m, narrowing towards the ends of
   the stretch, no steeper than 3 % — and the grid takes it within R0 of the axis (0.7 of a step, 7 m at least: 14 m on
   the 20 m grid, the carriageway on 5 m, whose nodes hold the crest itself and the slopes beside it), blending back to
   the terrain by R (1.7 steps, 16 m at least): a level crest with the slopes below. */
function terrainDams(T, q, keep) {
  const nx = T.nx, nz = T.nz, s = T.step, hm = (x, z) => { const gx = Math.max(0, Math.min(nx - 1.001, (x - T.x0) / s)), gz = Math.max(0, Math.min(nz - 1.001, (z - T.z0) / s)), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i; return ((q[k] * (1 - fx) + q[k + 1] * fx) * (1 - fz) + (q[k + nx] * (1 - fx) + q[k + nx + 1] * fx) * fz) * 0.1; };
  // the embankment lines and the bridges, as segments in 50 m cells
  const cells = new Map(), key = (i, j) => i * 100003 + j, put = (seg, r) => { for (let i = Math.floor((Math.min(seg[0], seg[2]) - r) / 50); i <= Math.floor((Math.max(seg[0], seg[2]) + r) / 50); i++) for (let j = Math.floor((Math.min(seg[1], seg[3]) - r) / 50); j <= Math.floor((Math.max(seg[1], seg[3]) + r) / 50); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(seg); } };
  for (const l of C.l) { const emb = l[0] === 14; if (!emb && !l[3]) continue; const p = dec(l[2]); for (let i = 0; i + 3 < p.length; i += 2) put([p[i], p[i + 1], p[i + 2], p[i + 3], emb], emb ? 16 : 40); }
  const near = (x, z, tx, tz) => {   // [an embankment along the street on the left, on the right, a bridge within 40 m]
    let L = false, R = false, B = false;
    for (const g of cells.get(key(Math.floor(x / 50), Math.floor(z / 50))) || []) {
      const dx = g[2] - g[0], dz = g[3] - g[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - g[0]) * dx + (z - g[1]) * dz) / l2)), ex = g[0] + dx * t - x, ez = g[1] + dz * t - z, d = Math.hypot(ex, ez);
      if (!g[4]) { if (d < 40) B = true; continue; }
      if (d > 15 || Math.abs(dx * tx + dz * tz) < 0.8 * Math.sqrt(l2)) continue;
      if (ex * tz - ez * tx > 0) L = true; else R = true;
    }
    return [L, R, B];
  };
  const dmin = new Float32Array(nx * nz).fill(1e9), tgt = new Float32Array(nx * nz), R0 = Math.max(7, 0.7 * s), R = Math.max(16, 1.7 * s), ST = 10;
  for (const l of C.l) {
    if (l[0] > 5 || l[3]) continue;
    const p = dec(l[2]), n = p.length >> 1; let Ltot = 0; const cum = [0]; for (let i = 1; i < n; i++) cum.push(Ltot += Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1])); if (Ltot < 60) continue;
    const M = Math.ceil(Ltot / ST) + 1, X = new Float32Array(M), Z = new Float32Array(M), TX = new Float32Array(M), TZ = new Float32Array(M), on = new Uint8Array(M);
    let sg = 0; for (let k = 0; k < M; k++) { const d = Math.min(Ltot, k * Ltot / (M - 1)); while (sg < n - 2 && cum[sg + 1] < d) sg++; const sl = Math.max(1e-6, cum[sg + 1] - cum[sg]), t = (d - cum[sg]) / sl;
      X[k] = p[2 * sg] + (p[2 * sg + 2] - p[2 * sg]) * t; Z[k] = p[2 * sg + 1] + (p[2 * sg + 3] - p[2 * sg + 1]) * t; TX[k] = (p[2 * sg + 2] - p[2 * sg]) / sl; TZ[k] = (p[2 * sg + 3] - p[2 * sg + 1]) / sl;
      const [a, b, br] = near(X[k], Z[k], TX[k], TZ[k]); on[k] = a && b && !br ? 1 : 0; }
    for (let k = 1; k < M - 1; k++) if (!on[k]) { let a = k, b = k; while (a > 0 && !on[a - 1] && k - a < 3) a--; while (b < M - 1 && !on[b + 1] && b - k < 3) b++; if (a > 0 && b < M - 1 && on[a - 1] && on[b + 1] && b - a < 3) for (let j = a; j <= b; j++) on[j] = 2; }   // close gaps up to 30 m
    for (let k0 = 0; k0 < M;) {
      if (!on[k0]) { k0++; continue; } let k1 = k0; while (k1 + 1 < M && on[k1 + 1]) k1++;
      const m = k1 - k0 + 1; if (m >= 7) {
        const raw = new Float32Array(m), med = new Float32Array(m), pr = new Float32Array(m);
        for (let k = 0; k < m; k++) { const x = X[k0 + k], z = Z[k0 + k], ux = -TZ[k0 + k], uz = TX[k0 + k]; let h = -1e9; for (let o = -6; o <= 6; o += 2) h = Math.max(h, hm(x + ux * o, z + uz * o)); raw[k] = h; }
        for (let k = 0; k < m; k++) { const w = Math.min(6, k, m - 1 - k), a = Array.from(raw.subarray(k - w, k + w + 1)).sort((u, v) => u - v); med[k] = a[w]; }
        for (let k = 0; k < m; k++) { const w = Math.min(6, k, m - 1 - k); let t = 0; for (let j = -w; j <= w; j++) t += med[k + j]; pr[k] = t / (2 * w + 1); }
        const g = 0.03 * ST; for (let k = 1; k < m; k++) pr[k] = Math.max(pr[k - 1] - g, Math.min(pr[k - 1] + g, pr[k])); for (let k = m - 2; k >= 0; k--) pr[k] = Math.max(pr[k + 1] - g, Math.min(pr[k + 1] + g, pr[k]));
        for (let k = 0; k < m - 1; k++) {
          const x1 = X[k0 + k], z1 = Z[k0 + k], dx = X[k0 + k + 1] - x1, dz = Z[k0 + k + 1] - z1, l2 = dx * dx + dz * dz || 1;
          const i0 = Math.max(0, Math.floor((Math.min(x1, x1 + dx) - R - T.x0) / s)), i1 = Math.min(nx - 1, Math.ceil((Math.max(x1, x1 + dx) + R - T.x0) / s)), j0 = Math.max(0, Math.floor((Math.min(z1, z1 + dz) - R - T.z0) / s)), j1 = Math.min(nz - 1, Math.ceil((Math.max(z1, z1 + dz) + R - T.z0) / s));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const x = T.x0 + i * s, z = T.z0 + j * s, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), d = Math.hypot(x - x1 - dx * t, z - z1 - dz * t), c = j * nx + i;
            if (d < R && d < dmin[c]) { dmin[c] = d; tgt[c] = pr[k] + (pr[k + 1] - pr[k]) * t; }
          }
        }
      }
      k0 = k1 + 1;
    }
  }
  for (let c = 0; c < q.length; c++) if (dmin[c] < R) { const w = dmin[c] < R0 ? 1 : 1 - fss((dmin[c] - R0) / (R - R0)); q[c] = Math.round(q[c] * (1 - w) + tgt[c] * 10 * w); keep[c] = Math.min(keep[c], 1 - w); }
}
async function terrainInit() {
  const T = window.TERRAIN; if (!T || !T.h) return;
  const q = terrainHeights(T), n = q.length; T.h = null;   // the text (2 MB) is not needed once read
  const det = terrainDetail(T); T.dm = T.dh = null;   // the fine detail (11 MB of text)
  Object.assign(TERR, { x0: T.x0, z0: T.z0, s: T.step, nx: T.nx, nz: T.nz, q, mt: Math.max(2.5, 0.6 * T.step) });
  /* Where the page levels the ground itself (the railways, the dams, the fortress, the speedway, the cutting), the
     fine detail of the lidar would stand on the levelled grid as a second relief: keep (per node of the grid) is how
     much of it stays there */
  const keep = new Float32Array(n).fill(1);
  terrainRails(T, q, keep); await rest();
  terrainDams(T, q, keep); await rest();   // streets on dams: a level crest
  // the fortress keeps a level site: inside it the height of the ground round it, blending out over 200 m
  if (FORT.ok) {
    const at = k => Math.hypot(T.x0 + (k % T.nx) * T.step - FORT.cx, T.z0 + Math.floor(k / T.nx) * T.step - FORT.cz);
    let s = 0, m = 0; for (let k = 0; k < n; k++) { const d = at(k); if (d > FORT.R + 60 && d < FORT.R + 160) { s += q[k]; m++; } }
    const c = m ? s / m : 0; for (let k = 0; k < n; k++) { const d = at(k); if (d < FORT.R + 260) { const f = fss((d - FORT.R - 60) / 200); q[k] = Math.round(c + (q[k] - c) * f); keep[k] = Math.min(keep[k], f); } }
  }
  // the speedway stadium lies level: the track, both stands and the paddock at the mean height of the track (the ground
  // there falls 1.5 m towards Jelgavas iela), blending back to the terrain between 90 and 140 m from the axis of the track
  { const at = k => spwCap(T.x0 + (k % T.nx) * T.step, T.z0 + Math.floor(k / T.nx) * T.step);
    let s = 0, m = 0; for (let k = 0; k < n; k++) if (at(k) < 50) { s += q[k]; m++; }
    if (m) { const c = s / m; for (let k = 0; k < n; k++) { const d = at(k); if (d < 140) { const f = fss((d - 90) / 50); q[k] = Math.round(c + (q[k] - c) * f); keep[k] = Math.min(keep[k], f); } } } }
  await rest(); cutCarve(T, q, keep);   // Latgales iela in its cutting, deeper than the model shows it (src/world/cutting.js)
  // the Grīva bridgehead fort: rampart band raised, moats dug (src/landmarks/griva-fortress.js) — on a coarse grid only:
  // the lidar 5 m grid has its ramparts (half of the band 1.7 m and more over the ground round it) and moats (3.5 m
  // deep) already, and the carve doubled them
  if (T.step > 10) gfCarve(T, q);
  TERR.on = true; TERR.ref = 0; TERR.ref = gridH(-1487, 1263);   // the grid alone, as the server reads it (server/world.mjs)
  // two bytes a node (RG): the 5 m grid is 1401 × 1401 nodes, 3.9 MB on the GPU (RGBA doubled it for nothing)
  const data = new Uint8Array(n * 2); for (let k = 0; k < n; k++) { const v = Math.max(0, q[k]); data[2 * k] = v >> 8; data[2 * k + 1] = v & 255; }
  const tex = new THREE.DataTexture(data, T.nx, T.nz, THREE.RGFormat, THREE.UnsignedByteType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.unpackAlignment = 2; tex.needsUpdate = true;
  U.tTerr.value = tex; U.uTerrA.value.set(T.x0, T.z0, 1 / T.step, 1); U.uTerrB.value.set(T.nx, T.nz, TERR.ref, 0);
  if (det) { await rest(); detailInit(T, det, keep); }
  await rest(); const p = upPatch(); if (p) setPatch(p);   // Daugavas iela under the end of Vienības tilts (src/world/underpass.js)
  for (const q of rbPatches()) setPatch(q);   // the railway bridge: Lielā iela under its south-west end, the embankment at its north-east end (src/world/underpass-rail.js)
  setPatch(ocPondPatch(T.base));   // the pond of Olimpiskais centrs in its steep banks, the ends of its footbridge at the deck (src/world/olympic-pond.js)
  setPatch(smPatch());   // Smilšu ielas pārvads: its profile, the embankment of its west approach (src/world/smilsu-overpass.js)
  setPatch(latgalesPatch(terrainH, TERR.ref));
  setPatch(northPatch(terrainH));   // twin tracks on the way to Latgales
  setPatch(karkluPatch(terrainH));   // Kārklu iela by the Vidzemes roundabout
  setPatch(vidzemesPatch(terrainH));   // Vidzemes iela under the railway at 1. Pasažieru iela
  setPatch(rigasArchPatch());   // Rīgas iela: the ramp below the flood dike and through its arch (src/world/rigas-arch.js)

}
/* The fine detail (terrain.js d: the 1 m lattice of the lidar, smoothed, with the streets levelled, over the bilinear
   grid; tools/terrain.js) into TERR.det for terrainH, and into one texture for the shaders (tDet, above). keep scales it
   at the nodes of the grid where the page levelled the ground. */
function detailInit(T, det, keep) {
  const nx = T.nx, nz = T.nz, s = T.step;
  const kAt = (x, z) => { const gx = Math.max(0, Math.min(nx - 1.001, (x - T.x0) / s)), gz = Math.max(0, Math.min(nz - 1.001, (z - T.z0) / s)), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i;
    return (keep[k] * (1 - fx) + keep[k + 1] * fx) * (1 - fz) + (keep[k + nx] * (1 - fx) + keep[k + nx + 1] * fx) * fz; };
  const D = detailTiles(T, det, (x, z) => { const v = kAt(x, z); return v > 0.999 ? 1 : v; }), A = D.a * D.a;
  // the largest value of each tile (subTris lets a block of it pass whole when the grid and it stay within the tolerance)
  // and superblocks of 8 × 8 blocks with the largest value of their tiles (detAmp)
  D.amp = new Float32Array(D.n); for (let t = 0; t < D.n; t++) { let m = 0; for (let k = t * A; k < (t + 1) * A; k++) m = Math.max(m, Math.abs(D.t[k])); D.amp[t] = m * D.q; }
  D.nsx = Math.ceil(D.nbx / 8); D.nsz = Math.ceil(D.nbz / 8); D.sb = new Float32Array(D.nsx * D.nsz);
  for (let k = 0; k < D.idx.length; k++) if (D.idx[k]) { const bi = k % D.nbx, bj = (k - bi) / D.nbx, c = (bj >> 3) * D.nsx + (bi >> 3); D.sb[c] = Math.max(D.sb[c], D.amp[D.idx[k] - 1]); }
  /* the texture (tDet, above): W wide (as many squares of 9 texels as fit in 4096), the index in the rows of layer 0
     that the first rows of squares skip, then the squares row by row, the rows shared out evenly between as few layers
     as the largest side the GPU takes allows (200 700 tiles: one layer of 4095 × 1224 texels, 20 MB) */
  const TPR = Math.floor(Math.min(MAXTEX, 4096) / 9), W = TPR * 9, k = Math.floor(W / D.nbx), IR = Math.ceil(Math.ceil(D.nbz / Math.max(1, k)) / 9);
  const rows = IR + Math.ceil(Math.ceil(D.n / 4) / TPR), L = Math.ceil(rows / Math.floor(MAXTEX / 9)), RL = Math.ceil(rows / L), H = RL * 9;
  if (!k) { console.warn('terrain: no fine detail, the GPU takes ' + MAXTEX + ' texels a side'); return; }
  const data = new Uint8Array(W * H * L * 4);
  for (let c = 0; c < D.idx.length; c++) { const id = D.idx[c]; if (!id) continue; const bi = c % D.nbx, bj = (c - bi) / D.nbx, o = (Math.floor(bj / k) * W + bi + bj % k * D.nbx) * 4; data[o] = id >> 16; data[o + 1] = id >> 8 & 255; data[o + 2] = id & 255; }
  for (let t = 0; t < D.n; t++) {
    const sq = t >> 2, gr = IR + Math.floor(sq / TPR), tc = sq % TPR, ly = Math.floor(gr / RL), y0 = (gr - ly * RL) * 9, o0 = (ly * W * H + y0 * W + tc * 9) * 4 + (t & 3);
    for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) data[o0 + (j * W + i) * 4] = D.t[t * A + j * D.a + i] + 128;
  }
  const tex = new THREE.DataArrayTexture(data, W, H, L); tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  tex.onUpdate = () => { tex.image.data = null; };   // 20 MB the page never reads again (the tiles stay in D.t); a lost context reloads the page (src/render/release.js)
  U.tDet.value = tex; U.uDetA.value.set(D.x0, D.z0, 1 / D.s, 1); U.uDetB.value.set(D.nbx, D.nbz, TPR, D.q); U.uDetC.value.set(IR, RL, k, 0);
  TERR.det = D;
  console.log(`terrain: fine detail ${D.n} tiles of ${D.b * D.s} m, ${W} × ${H} × ${L} texels`);
}
// a shift applied to the y of every vertex written into a GB while it is set (buildings standing level, bridge decks)
STATE.GBC = null;
// bridges: straight decks from the height at one end to the height at the other
const BRIDGES = [], BRSEG = new SegGrid(32);
function bridgeOf(pts, hw) {
  const n = pts.length >> 1, cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]));
  const B = { pts, cum, L: Math.max(cum[n - 1], 0.01), H0: terrainH(pts[0], pts[1]), H1: terrainH(pts[2 * n - 2], pts[2 * n - 1]), hw }, id = BRIDGES.length; BRIDGES.push(B);
  for (let i = 0; i < n - 1; i++) BRSEG.add(pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3], id, i);
  return B;
}
// a bridge may carry its own profile of heights along it (B.prof) and a half width per segment (B.hws)
const bridgeAt = (B, i, px, pz) => { const s = B.cum[i] + Math.hypot(px - B.pts[2 * i], pz - B.pts[2 * i + 1]); if (B.prof) return B.prof(s); const u = B.up || bridgeUp(B), k = Math.max(0, Math.min(u.length - 1.001, s)), j = Math.floor(k), f = k - j; return B.H0 + (B.H1 - B.H0) * s / B.L + u[j] + (u[Math.min(u.length - 1, j + 1)] - u[j]) * f; };
/* A straight deck from end to end can dip under the ground between them where the bank rises past an end (Daugavas iela
   over the moat by the fortress: 0.1 m at its north end): the grass came through the asphalt as a strip across the
   street and the parapets sank. B.up, per metre: how far the deck rises over the straight line to stay 3 cm over the
   ground under its carriageway (the middle and 0.3 of the half width each side), none at the ends themselves. */
function bridgeUp(B) {
  const m = Math.max(2, Math.ceil(B.L) + 1), u = new Float32Array(m), n = B.pts.length >> 1, w = 0.3 * B.hw; let i = 0;
  for (let k = 1; k < m - 1; k++) { const s = Math.min(B.L, k); while (i < n - 2 && B.cum[i + 1] < s) i++;
    const sl = Math.max(1e-6, B.cum[i + 1] - B.cum[i]), t = (s - B.cum[i]) / sl, tx = (B.pts[2 * i + 2] - B.pts[2 * i]) / sl, tz = (B.pts[2 * i + 3] - B.pts[2 * i + 1]) / sl, x = B.pts[2 * i] + tx * t * sl, z = B.pts[2 * i + 1] + tz * t * sl;
    let g = -1e9; for (const d of [-w, 0, w]) g = Math.max(g, terrainH(x - tz * d, z + tx * d));
    u[k] = Math.max(0, g + 0.03 - (B.H0 + (B.H1 - B.H0) * s / B.L)) * Math.min(1, s / 1.5, (B.L - s) / 1.5); }
  return (B.up = u);
}
function bridgeDeck(B) {   // GBC for the geometry of one bridge: everything above the underside of the deck goes with the deck
  return (x, y, z) => { if (y < -1.4) return 0; let best = 1e9, v = 0; const n = B.pts.length >> 1;
    for (let i = 0; i < n - 1; i++) { const x1 = B.pts[2 * i], z1 = B.pts[2 * i + 1], dx = B.pts[2 * i + 2] - x1, dz = B.pts[2 * i + 3] - z1, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), px = x1 + dx * t, pz = z1 + dz * t, d = Math.hypot(x - px, z - pz); if (d < best) { best = d; v = bridgeAt(B, i, px, pz); } }
    return v - terrainH(x, z); };
}
/* which ends of a deck land on the ground: its height there within a kerb of the ground (the bridges of the streets,
   whose ends are the ground by bridgeOf, the overpass of 18. novembra iela at its feet). Such a deck ends at that end:
   past it the street runs on the ground. The nearest point of the deck there is the end itself, so out to the half width
   the deck stood a round cap at the end's height over the ground falling away: at the west foot of the overpass (half
   width 14 m) a plateau that ended in a step of 0.9 m across 18. novembra iela, an invisible wall the cars stopped at. A
   deck that ends in the air (a balcony, the top of a flight of stairs, two decks meeting over a road) keeps its cap. Read
   once, on the first question: the landmarks set their decks' heights right after bridgeOf. */
function landsOf(B) {
  if (!B.lands) { const n = B.pts.length >> 1, h0 = B.prof ? B.prof(0) : B.H0, h1 = B.prof ? B.prof(B.L) : B.H1;
    B.lands = [Math.abs(h0 - terrainH(B.pts[0], B.pts[1])) < 0.25, Math.abs(h1 - terrainH(B.pts[2 * n - 2], B.pts[2 * n - 1])) < 0.25]; }
  return B.lands;
}
// how far a point on a bridge deck is above the ground under it (for walkers, vehicles and lamps). A road can run under
// a bridge: given a heading (dx, dz), only a deck running the same way counts; given the height one stands at (prev),
// only a deck within reach of it, so a walker under the bridge stays on the ground and one on it stays on the deck
function bridgeY(x, z, dx = 0, dz = 0, prev = null) {
  const arch = rigasArchRoadLift(x, z, dx, dz, prev);
  if (arch !== null) return arch;
  let r = 0, bd = 1e9; const dl = Math.hypot(dx, dz), S = BRSEG.s;
  BRSEG.near(x, z, 16, (id, d, px, pz) => { const o = id * 6, B = BRIDGES[S[o + 4]], i = S[o + 5]; if (d >= (B.hws ? B.hws[i] : B.hw) + 1 || d >= bd) return;
    const last = (B.pts.length >> 1) - 2;
    if (i === 0 || i === last) {   // past an end that lands on the ground: no deck there (landsOf)
      const t = (x - S[o]) * (S[o + 2] - S[o]) + (z - S[o + 1]) * (S[o + 3] - S[o + 1]), l2 = (S[o + 2] - S[o]) ** 2 + (S[o + 3] - S[o + 1]) ** 2;
      if (i === 0 && t < 0 && landsOf(B)[0] || i === last && t > l2 && landsOf(B)[1]) return;
    }
    if (dl > 0) { const sx = S[o + 2] - S[o], sz = S[o + 3] - S[o + 1], sl = Math.hypot(sx, sz) || 1; if (Math.abs(sx * dx + sz * dz) < 0.7 * sl * dl) return; }
    const h = bridgeAt(B, S[o + 5], px, pz); if (prev !== null && Math.abs(h - prev) > 1.6) return;
    bd = d; r = h - terrainH(x, z); });
  return bd < 1e9 ? Math.max(0, r) : cutY(x, z);   // off the decks, the road of the Latgales iela cutting has its own profile
}
// Vienības tilts is drawn over a level city; on the relief its deck runs straight from the height of one bank to that of
// the other: vbLift is how far that line is above the ground at a point on the bridge, vbComp shifts its geometry
// (the piers below the water line and the feet of the embankments stay on the ground)
function vbLine(s) { const B = [VB.A[0] + VB.T[0] * VB.L, VB.A[1] + VB.T[1] * VB.L], h0 = terrainH(VB.A[0], VB.A[1]), h1 = terrainH(B[0], B[1]); return h0 + (h1 - h0) * Math.max(0, Math.min(1, s / VB.L)); }
// Before the Grīva end the street keeps to the ground (it falls 17 % to the deck): the lift grows over the last 4 m only
// from nothing to the little that the ground lacks to the deck across the width, so a walker or a bus does not jump
function vbLift(x, z) {
  if (!TERR.on) return 0; const [s, d] = vbLocal(x, z); if (s < -4 || s > VB.L + 2 || Math.abs(d) > VB.HW + 1) return 0;
  if (s < 0) { const q = vbP(0, d, 0), t = 1 + s / 4; return (vbLine(0) - terrainH(q[0], q[2])) * t * t * (3 - 2 * t); }
  // The split approach at the city end climbs away from the deck on the west side.
  // Blend out its correction instead of holding a level cap that ends in a half-metre step.
  if (s > VB.L) { const t = 1 - (s - VB.L) / 2; return (vbLine(VB.L) - terrainH(x, z)) * t * t * (3 - 2 * t); }
  return vbLine(s) - terrainH(x, z);
}
function vbComp(x, y, z) { if (y <= WL + 0.5) return 0; const [s, d] = vbLocal(x, z); if (y <= 0.05 && Math.abs(d) > VB.HW + 0.01) return 0; return vbLine(s) - terrainH(x, z); }
// the height a walker stands at above the level city
function walkLift(x, z, prev = null) {
  const floor = terrainH(x, z), bridge = bridgeY(x, z, 0, 0, prev);
  // The sidewalks above the Rīgas iela passage have no raised edge on the lower ramp.
  const underArch = prev !== null && prev <= floor + 1 && rigasArchRoadLift(x, z, 0, 0, null) > 1.2 && !bridge;
  const y = fortGround(x, z) + (upUnder(x, z, 0, 0, prev) ? 0 : vbGround(x, z) + vbLift(x, z))
    + floor + bridge + spwGround(x, z) + (underArch ? 0 : walkH(x, z, bridge));
  const hall = whFloor(x, z);   // the floor of a hollow warehouse (src/buildings/wh-floor.js), level over the ground inside
  return hall > y ? hall : y;
}
// the surface of a river or lake at a point: in the terrain model water is the lowest ground around, so the lowest
// height within 50 m keeps the water level right up to its banks
function waterLevel(x, z) { let m = terrainH(x, z); for (const r of [20, 50]) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; m = Math.min(m, terrainH(x + Math.cos(a) * r, z + Math.sin(a) * r)); } return m; }
/* The largest gap between the ground and the straight line from (ax, az) at height ha to (bx, bz) at hb, looked at until
   it passes tol. Along the line the gap is a parabola between the points where it crosses the lines of the height grid:
   from the ends and the middle of each piece its peak is exact. Where the line passes tiles of the fine detail, the
   grid alone answers first, give or take the largest value of those tiles (detAmp; half of the tiles stay within 10 cm):
   only a line it leaves in doubt walks the lines of the 1 m lattice (the 5 m lines are among them) — walked every time,
   the lattice took most of the time the ground took to build. In the fine patch: a look every half metre. Its midpoint
   is looked at first. */
function lineGap(ax, az, bx, bz, ha, hb, tol) {
  const dx = bx - ax, dz = bz - az, dh = hb - ha, x0 = Math.min(ax, bx), z0 = Math.min(az, bz), x1 = Math.max(ax, bx), z1 = Math.max(az, bz);
  if (inPatch(x0, z0, x1, z1)) {
    const n = 2 * Math.max(1, Math.ceil(Math.hypot(dx, dz) / Math.min(...PATCHES.map(P => P.s)))); let e = Math.abs(terrainH(ax + dx / 2, az + dz / 2) - ha - dh / 2);
    for (let k = 1; k < n && e <= tol; k++) { const t = k / n; e = Math.max(e, Math.abs(terrainH(ax + dx * t, az + dz * t) - ha - dh * t)); }
    return e;
  }
  const walk = (S, X0, Z0, H, tol) => {
    const gap = t => H(ax + dx * t, az + dz * t) - ha - dh * t, sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    let gx = dx > 0 ? Math.floor((ax - X0) / S) + 1 : Math.ceil((ax - X0) / S) - 1, gz = dz > 0 ? Math.floor((az - Z0) / S) + 1 : Math.ceil((az - Z0) / S) - 1;
    let t0 = 0, f0 = gap(0), e = Math.max(Math.abs(f0), Math.abs(gap(0.5)));
    while (t0 < 1 && e <= tol) {
      const tx = Math.abs(dx) > 1e-9 ? (X0 + gx * S - ax) / dx : 2, tz = Math.abs(dz) > 1e-9 ? (Z0 + gz * S - az) / dz : 2, t1 = Math.min(tx, tz, 1);
      if (t1 > t0 + 1e-9) {
        const f1 = gap(t1), fm = gap((t0 + t1) / 2), C = 2 * (f0 + f1 - 2 * fm), B = f1 - f0 - C, u = C !== 0 ? -B / (2 * C) : -1;
        e = Math.max(e, Math.abs(f1), Math.abs(fm), u > 0 && u < 1 ? Math.abs(f0 + B * u + C * u * u) : 0); t0 = t1; f0 = f1;
      }
      // the end reached: a last piece shorter than 1e-9 of the line (t0 = 1 − 2e-14 after the crossings) moved neither t0
      // nor the next lines, and the loop never ended (met on the 5 m grid, never on the 20 m one)
      if (t1 >= 1) break;
      if (tx <= t1) gx += sx; if (tz <= t1) gz += sz;
    }
    return e;
  };
  const a = detAmp(x0, z0, x1, z1);
  if (!a) return walk(TERR.s, TERR.x0, TERR.z0, gridH, tol);
  const eg = walk(TERR.s, TERR.x0, TERR.z0, gridH, tol + a);   // the detail moves the gap by a at most
  if (eg > tol + a || eg + a <= tol) return eg > tol + a ? eg - a : eg;
  const D = TERR.det; return walk(D.s, D.x0, D.z0, baseH, tol);
}
/* polylines cut where the ground bends, so that ribbons laid on them follow it (to within tol metres; the midpoint
   alone, as before, let streets run under hummocks it did not see). w: how far the ribbons laid on the line reach to
   either side (a street with its sidewalks): the lines that far to the left and to the right follow the ground too. The
   1 m detail levels the ground under a street, so its middle often runs straight for a hundred metres and more while
   the sidewalks beside it cross banks and hummocks: cut by the middle alone, a sidewalk was one chord over them, metres
   under the ground in places (and groundDepth, src/world/ground.js, sank the depth grids that far to show it). */
function densify(p, tol = 0.15, w = 0) {
  const n = p.length >> 1, o = [p[0], p[1]];
  const side = (x0, z0, x1, z1, L, k) => { const ox = -(z1 - z0) / L * k, oz = (x1 - x0) / L * k, ax = x0 + ox, az = z0 + oz, bx = x1 + ox, bz = z1 + oz;
    return lineGap(ax, az, bx, bz, terrainH(ax, az), terrainH(bx, bz), tol) > tol; };
  const seg = (x0, z0, x1, z1, h0, h1, d) => { const L = Math.hypot(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const bx0 = Math.min(x0, x1) - w, bz0 = Math.min(z0, z1) - w, bx1 = Math.max(x0, x1) + w, bz1 = Math.max(z0, z1) + w;
    const fine = inPatch(bx0, bz0, bx1, bz1), mn = fine ? 1 : L <= 0.3 * TERR.s && detIn(bx0, bz0, bx1, bz1) ? 0.5 : 0.3 * TERR.s;
    if (d < (fine ? 18 : 14) && L > mn && (lineGap(x0, z0, x1, z1, h0, h1, tol) > tol || w > 0 && (side(x0, z0, x1, z1, L, w) || side(x0, z0, x1, z1, L, -w)))) {
      const hm = terrainH(mx, mz); seg(x0, z0, mx, mz, h0, hm, d + 1); seg(mx, mz, x1, z1, hm, h1, d + 1); } else o.push(x1, z1); };
  for (let i = 1; i < n; i++) seg(p[2 * i - 2], p[2 * i - 1], p[2 * i], p[2 * i + 1], terrainH(p[2 * i - 2], p[2 * i - 1]), terrainH(p[2 * i], p[2 * i + 1]), 0);
  return o;
}
/* Triangles split along their longest side until they lie on the ground to within tol metres (or get small). Inside a
   cell of the height grid the gap between the bilinear ground and the plane of a triangle is a saddle with no peak of
   its own, so it peaks on a node of the grid or on a side: the test takes every node inside the triangle (and every node
   of the fine patch where it is in) and the whole of each side, and is exact. The midpoints of the sides alone missed
   hills inside big triangles (the base ground ran up to 4.5 m under them) and split flat ground on noise. A side keeps
   its middle point and its error, as the triangles on both sides of it and the halves of a split ask for them again:
   the new points are shared between the two triangles of a split side, and a side left whole lies on the ground to
   within tol all along, so the points the triangle beyond it adds on it open no crack wider than that.
   The work is a generator that stops now and then: subTris runs it through, subTrisPaused lets the page answer in
   between (the big layers of the ground, src/core/pause.js). */
function subTris(flat, tris, tol) { const g = subTrisSteps(flat, tris, tol); let r; while (!(r = g.next()).done); return r.value; }
async function subTrisPaused(flat, tris, tol) { const g = subTrisSteps(flat, tris, tol); let r; while (!(r = g.next()).done) if (due()) await pause(); return r.value; }
function* subTrisSteps(flat, tris, tol) {
  const F = Array.from(flat), T = [], ed = [], Hc = [], q = TERR.q, nx = TERR.nx, nz = TERR.nz, S = TERR.s, X0 = TERR.x0, Z0 = TERR.z0, ref = TERR.ref;
  const hAt = i => { if (Hc[i] === undefined) Hc[i] = terrainH(F[2 * i], F[2 * i + 1]); return Hc[i]; };
  // the sides met so far, by their lower end: [upper end, middle point or -1, error or -1, …]
  let el = null;
  const slot = (a, b) => { const lo = a < b ? a : b, hi = a < b ? b : a; el = ed[lo] || (ed[lo] = []); for (let i = 0; i < el.length; i += 3) if (el[i] === hi) return i; el.push(hi, -1, -1); return el.length - 3; };
  const split = (a, b) => { const i = slot(a, b); if (el[i + 1] < 0) { el[i + 1] = F.length >> 1; F.push((F[2 * a] + F[2 * b]) / 2, (F[2 * a + 1] + F[2 * b + 1]) / 2); } return el[i + 1]; };
  const sideOff = (a, b) => { const i = slot(a, b), l = el; if (l[i + 2] < 0) l[i + 2] = lineGap(F[2 * a], F[2 * a + 1], F[2 * b], F[2 * b + 1], hAt(a), hAt(b), tol); return l[i + 2] > tol; };
  // whether a node of a grid (origin x0, z0, step s, nx × nz nodes) inside triangle abc lies further than tol from its
  // plane h = ha + gx (x - ax) + gz (z - az); h(i, j) gives the ground at a node
  const nodesOff = (a, b, c, x0, z0, s, gnx, gnz, h) => {
    const ax = F[2 * a], az = F[2 * a + 1], bx = F[2 * b], bz = F[2 * b + 1], cx = F[2 * c], cz = F[2 * c + 1], ha = hAt(a), hb = hAt(b), hc = hAt(c);
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(det) < 1e-9) return false;
    const gx = ((hb - ha) * (cz - az) - (hc - ha) * (bz - az)) / det, gz = ((hc - ha) * (bx - ax) - (hb - ha) * (cx - ax)) / det;
    const cut = (z, px, pz, qx, qz, lr) => z < Math.min(pz, qz) || z > Math.max(pz, qz) ? lr * Infinity : pz === qz ? (lr < 0 ? Math.max(px, qx) : Math.min(px, qx)) : px + (qx - px) * (z - pz) / (qz - pz);
    for (let j = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / s)), je = Math.min(gnz - 1, Math.floor((Math.max(az, bz, cz) - z0) / s)); j <= je; j++) {
      const z = z0 + j * s, xl = Math.min(cut(z, ax, az, bx, bz, 1), cut(z, bx, bz, cx, cz, 1), cut(z, cx, cz, ax, az, 1)), xr = Math.max(cut(z, ax, az, bx, bz, -1), cut(z, bx, bz, cx, cz, -1), cut(z, cx, cz, ax, az, -1));
      for (let i = Math.max(0, Math.ceil((xl - x0) / s)), ie = Math.min(gnx - 1, Math.floor((xr - x0) / s)); i <= ie; i++) if (Math.abs(h(i, j) - ha - gx * (x0 + i * s - ax) - gz * (z - az)) > tol) return true;
    }
    return false;
  };
  const coarse = (i, j) => q[j * nx + i] * 0.1 - ref, onH = (i, j) => terrainH(X0 + i * S, Z0 + j * S), onPatch = P => (i, j) => terrainH(P.x0 + i * P.s, P.z0 + j * P.s);
  /* the nodes of the fine detail inside the triangle (in a cell of its 1 m lattice the ground is bilinear too, the gap a
     saddle): block by block where it has a tile, and only where the grid can be off the plane there by more than tol
     less the largest value of the tile (the grid minus a plane is bilinear in each of its cells: its extremes over the
     cells round the block are on their corners) */
  const D = TERR.det, DM = D ? D.b * D.s : 1;
  const detOff = (a, b, c) => {
    const ax = F[2 * a], az = F[2 * a + 1], bx = F[2 * b], bz = F[2 * b + 1], cx = F[2 * c], cz = F[2 * c + 1], ha = hAt(a), hb = hAt(b), hc = hAt(c);
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(det) < 1e-9) return false;
    const gx = ((hb - ha) * (cz - az) - (hc - ha) * (bz - az)) / det, gz = ((hc - ha) * (bx - ax) - (hb - ha) * (cx - ax)) / det, pl = (x, z) => ha + gx * (x - ax) + gz * (z - az);
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
    const cut = (z, px, pz, qx, qz, lr) => z < Math.min(pz, qz) || z > Math.max(pz, qz) ? lr * Infinity : pz === qz ? (lr < 0 ? Math.max(px, qx) : Math.min(px, qx)) : px + (qx - px) * (z - pz) / (qz - pz);
    for (let bj = Math.max(0, Math.floor((z0 - D.z0) / DM)), bj1 = Math.min(D.nbz - 1, Math.floor((z1 - D.z0) / DM)); bj <= bj1; bj++)
      for (let bi = Math.max(0, Math.floor((x0 - D.x0) / DM)), bi1 = Math.min(D.nbx - 1, Math.floor((x1 - D.x0) / DM)); bi <= bi1; bi++) {
        const id = D.idx[bj * D.nbx + bi]; if (!id) continue;
        const BX = D.x0 + bi * DM, BZ = D.z0 + bj * DM; let e = 0;
        for (let j = Math.max(0, Math.floor((BZ - Z0) / S)), je = Math.min(nz - 1, Math.ceil((BZ + DM - Z0) / S)); j <= je; j++)
          for (let i = Math.max(0, Math.floor((BX - X0) / S)), ie = Math.min(nx - 1, Math.ceil((BX + DM - X0) / S)); i <= ie; i++) e = Math.max(e, Math.abs(coarse(i, j) - pl(X0 + i * S, Z0 + j * S)));
        if (e + D.amp[id - 1] <= tol) continue;
        for (let j = 0; j < D.b; j++) {
          const z = BZ + j * D.s; if (z < z0 || z > z1) continue;
          const xl = Math.min(cut(z, ax, az, bx, bz, 1), cut(z, bx, bz, cx, cz, 1), cut(z, cx, cz, ax, az, 1)), xr = Math.max(cut(z, ax, az, bx, bz, -1), cut(z, bx, bz, cx, cz, -1), cut(z, cx, cz, ax, az, -1));
          for (let i = Math.max(0, Math.ceil((xl - BX) / D.s)), ie = Math.min(D.b - 1, Math.floor((xr - BX) / D.s)); i <= ie; i++) { const x = BX + i * D.s; if (Math.abs(baseH(x, z) - pl(x, z)) > tol) return true; }
        }
      }
    return false;
  };
  const off = (a, b, c, fine) => sideOff(a, b) || sideOff(b, c) || sideOff(c, a) || nodesOff(a, b, c, X0, Z0, S, nx, nz, fine ? onH : coarse) || D && !fine && detOff(a, b, c) || fine && PATCHES.some(P => nodesOff(a, b, c, P.x0, P.z0, P.s, P.nx, P.nz, onPatch(P)));
  const st = []; for (let t = 0; t < tris.length; t += 3) st.push(tris[t], tris[t + 1], tris[t + 2], 0);
  let k = 0;
  while (st.length) {
    if ((++k & 1023) === 0) yield;
    const d = st.pop(), c = st.pop(), b = st.pop(), a = st.pop(), ax = F[2 * a], az = F[2 * a + 1], bx = F[2 * b], bz = F[2 * b + 1], cx = F[2 * c], cz = F[2 * c + 1];
    const lab = Math.hypot(bx - ax, bz - az), lbc = Math.hypot(cx - bx, cz - bz), lca = Math.hypot(ax - cx, az - cz), lm = Math.max(lab, lbc, lca);
    const tx0 = Math.min(ax, bx, cx), tz0 = Math.min(az, bz, cz), tx1 = Math.max(ax, bx, cx), tz1 = Math.max(az, bz, cz), fine = inPatch(tx0, tz0, tx1, tz1);
    const mn = fine ? patchMt(tx0, tz0, tx1, tz1) : lm <= TERR.mt && D && detIn(tx0, tz0, tx1, tz1) ? TERR.dmt : TERR.mt, dm = fine ? 24 : 22;
    if (lm > mn && d < dm && (lm > 400 || off(a, b, c, fine))) {
      if (lab === lm) { const m = split(a, b); st.push(a, m, c, d + 1, m, b, c, d + 1); }
      else if (lbc === lm) { const m = split(b, c); st.push(a, b, m, d + 1, a, m, c, d + 1); }
      else { const m = split(c, a); st.push(a, b, m, d + 1, m, b, c, d + 1); }
    } else T.push(a, b, c);
  }
  /* Conformity pass: a side one triangle bisected may be left whole by the triangle beyond it (that side lay on the
     ground to within tol, so it was never split there). The two then meet in a T-junction: the whole side sags up to
     tol below the midpoint the split side carries, and from a low camera that sag opens a sub-pixel crack through
     which the layer below shows as a pale streak on the slope. Give every whole side the midpoint its neighbour
     already carries (a "green" split, no new points); the children inherit the remaining marked sides, so three
     marked sides refine to four triangles. Sides created here are halves or interior diagonals nobody else carries
     whole, so one pass suffices. */
  const out = [];
  const emit = (a, b, c) => {
    const mid = (u, v) => { const i = slot(u, v); return el[i + 1]; };
    const carries = m => m === a || m === b || m === c;
    let m = mid(a, b); if (m >= 0 && !carries(m)) { emit(a, m, c); emit(m, b, c); return; }
    m = mid(b, c); if (m >= 0 && !carries(m)) { emit(a, b, m); emit(a, m, c); return; }
    m = mid(c, a); if (m >= 0 && !carries(m)) { emit(a, b, m); emit(m, b, c); return; }
    out.push(a, b, c);
  };
  for (let t = 0; t < T.length; t += 3) emit(T[t], T[t + 1], T[t + 2]);
  return { flat: F, tris: out };
}

/* Sky: gradient with a sun glow that hugs the horizon, drifting clouds lit from the sun's side, stars at night.
   The copy used for the reflection map also has a dark skyline, so windows at eye level mirror "the other side of the street". */
const SKY_FRAG = `uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uSkyGlow; uniform vec3 uSkyGnd; uniform vec3 uSunDir; uniform vec3 uSunDisc; uniform vec3 uCloudLit; uniform vec3 uCloudDark;
uniform float uTime; uniform float uStars; uniform float uCover; uniform float uSkyline;
varying vec3 vDir;
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
float cloud(vec2 p) { float n = fbm(p) + 0.3 * fbm(p * 0.31 + 5.3); return smoothstep(0.80 - uCover * 0.4, 1.10 - uCover * 0.4, n); }
void main() {
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.0), s = max(dot(d, uSunDir), 0.0);
  vec3 col = mix(uSkyHor, uSkyTop, 1.0 - exp(-y * 3.4));
  float glow = pow(s, 6.0) * 0.5 + pow(s, 48.0) * 0.6;
  col += uSkyGlow * (glow * (0.3 + 0.7 * exp(-y * 5.0)));
  // A distinct limb and a much wider aureole. Use angular distance on the unit sphere so the edge is
  // antialiased at every field of view, including the scope. uSunDisc is zero in the environment cube.
  float r = length(d - uSunDir);
  float aa = max(0.0004, 0.6 * fwidth(r));
  float disc = 1.0 - smoothstep(0.009 - aa, 0.009 + aa, r);
  float halo = 0.045 / (1.0 + 480.0 * r * r);
  col += uSunDisc * (disc + halo);
  if (uStars > 0.0) {
    vec3 q = d * 380.0, c = floor(q), f = fract(q) - 0.5; float h = h21(c.xy + c.z * 37.7);
    col += vec3(0.85, 0.92, 1.0) * (step(0.9972, h) * smoothstep(0.4, 0.0, length(f)) * (0.3 + 2.5 * fract(h * 917.3)) * uStars * smoothstep(0.02, 0.3, d.y));
  }
  if (d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.12) * 1.5 + uTime * vec2(0.004, 0.0015);
    float dn = cloud(p);
    if (dn > 0.001) {
      vec2 sd = normalize(uSunDir.xz + vec2(1e-4)) * 0.22;
      float occ = cloud(p + sd) * 0.6 + cloud(p + sd * 2.2) * 0.4;
      vec3 cc = mix(uCloudDark, uCloudLit, exp(-occ * 1.6) * (1.0 - 0.35 * dn));
      cc += uSkyGlow * (pow(s, 10.0) * (1.0 - dn) * 0.8);
      cc += uSunDisc * ((1.0 - dn) * (halo + 0.016 * pow(s, 24.0)));   // bright sunward fringe through thin cloud
      cc = mix(col, cc, smoothstep(0.0, 0.26, d.y));       // distant clouds sink into the haze
      col = mix(col, cc, dn);
    }
  }
  if (uSkyline > 0.5) { float sl = 0.02 + 0.07 * vnoise(vec2(atan(d.z, d.x) * 9.0, 1.7)); col = mix(col, uSkyGnd * 0.6, smoothstep(sl + 0.02, sl - 0.02, d.y)); }
  col = mix(col, uSkyGnd, smoothstep(0.0, -0.05, d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function skyMaterial() {
  const c = () => ({ value: new THREE.Color() });
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uSkyTop: c(), uSkyHor: c(), uSkyGlow: c(), uSkyGnd: c(), uSunDir: U.sunDir, uSunDisc: c(), uCloudLit: c(), uCloudDark: c(), uTime: U.time, uStars: { value: 0 }, uCover: { value: 0.4 }, uSkyline: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: SKY_FRAG
  });
}
const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial());
sky.renderOrder = -100; sky.frustumCulled = false; scene.add(sky);
const envScene = new THREE.Scene(); const envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial()); envScene.add(envSky);
const pmrem = new THREE.PMREMGenerator(renderer); STATE.envRT = null;

export { BRIDGES, BRSEG, PATCHES, TERR, railEndH, bridgeDeck, bridgeOf, bridgeY, densify, detailEye, envScene, envSky, inPatch, pmrem, sky, subTris, subTrisPaused, terrainH, terrainInit, vbComp, vbLift, walkLift, waterLevel };

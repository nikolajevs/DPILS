import * as THREE from 'three';
import { EDGE_FOG } from '../render/edge-fog.mjs';
import { SMOKE_GLSL } from '../render/smoke-fog.mjs';
import { STATE } from '../core/state.js';
import { maker } from '../core/made.mjs';
import { rest } from '../core/pause.js';
import { readyAt } from '../core/ready-at.js';
import { fortGround, fortReady } from '../fortress/ground-height.js';
import { gfCarve } from '../landmarks/griva-fortress.js';
import { spwGround } from '../landmarks/speedway.js';
import { RAIL_ENDS, detailKeep, levelGround } from './terrain-level.mjs';
import { VB, vbGround, vbLocal, vbP } from './bridge-vienibas.js';
import { latgalesPatch } from './latgales-profile.mjs';
import { cutY } from './cutting.js';
import { karkluPatch } from './karklu-profile.mjs';
import { northPatch } from './vidzemes-north.mjs';
import { tunnelY } from './vidzemes-tunnel.mjs';
import { vidzemesPatch } from './vidzemes-profile.mjs';
import { upPatch, upUnder } from './underpass.js';
import { rbPatches } from './underpass-rail.js';
import { ocPondPatch } from './olympic-pond.js';
import { smPatch } from './smilsu-overpass.js';
import { rigasArchPatch, rigasArchRoadLift } from './rigas-arch.js';
import { MAXTEX, U, noCity, renderer, scene, terrUniforms } from '../render/renderer.js';
import { BAKED, BAKED_GLSL, NO_LIFT } from '../render/world-space.js';
import { BAKED_CLOUDS, CLOUD_GLSL, CLOUD_U } from '../render/clouds.js';
import { DOME, DOME_GLSL, DOME_U } from '../render/cloud-dome.js';
import { SegGrid } from '../core/geometry.js';
import { walkH } from './walkgrid.js';
import { whFloor } from '../buildings/wh-floor.js';
import { dec } from '../core/util.js';
import { C, WL } from '../core/env.js';
import { detailTiles, layGround, terrainDetail, terrainHeights } from './terrain-code.mjs';
import { groundShape } from './terrain-tris.mjs';
import { dubrovinLawns } from './dubrovin-lawns.mjs';
import { LAID, Y as POOL, lay, poolAt } from '../landmarks/dubrovin-plan.mjs';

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
// (where the still city has its heights in its vertices, all of the detail among them, nothing may fade under what stands on it: src/world/bake.js)
const detailEye = p => { if (!BAKED) U.uDetE.value.set(p.x, p.z, DET_FAR[1], 1 / (DET_FAR[1] - DET_FAR[0])); };
THREE.ShaderChunk.common += `
${BAKED_GLSL}uniform sampler2D tTerr; uniform vec4 uTerrA; uniform vec4 uTerrB; uniform sampler2D tPatch; uniform vec2 uPatchS;${Array.from({ length: NPATCH }, (_, k) => ` uniform vec4 uPatchA${k}; uniform vec4 uPatchB${k};`).join('')}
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
#if !defined( NO_TERRAIN ) && !defined( TERR_BAKED )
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
  #if !defined( NO_TERRAIN ) && !defined( TERR_BAKED )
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
  s.uniforms.uMirFade = U.mirFade;   // the glass mirror's pass is known by it (fog_fragment, src/render/renderer.js; the cars, src/render/metal.js)
  if (liftOff(this)) s.uniforms.uTerrA = TERR_OFF;
  if (String(s.customProgramCacheKey).endsWith(NO_LIFT)) noCity(s, 'NO_TERRAIN', 'NO_TERRAIN');   // in the fragment shader: src/render/lamp-shadows.js, the pieces that shade themselves
};
const PATCHES = [];
let DUBROVIN = null;
const lawnLift = (x, z) => DUBROVIN ? DUBROVIN.height(x, z) : 0;
/* The heights of the ground and the cutting of what lies on it: src/world/terrain-tris.mjs, on TERR and PATCHES as they
   are at each call; the helpers beside the page (src/world/ground-jobs.js) run the same code on a copy of them. */
const { gridH, groundH, fineH, detAmp, detIn, inPatch, lineGap, subTrisJob } = groundShape(TERR, PATCHES);
// the height of the ground at a point, metres over the zero of the page: the grid, the detail and the fine patches
function terrainH(x, z) { return TERR.on ? groundH(x, z) : 0; }
// STATE.GBC for a house that stands level: the heights its builder draws are over the level gb, whatever the ground does (the same few points come again and again)
const levelled = gb => { let x0 = NaN, z0 = 0, t = 0; return (x, y, z) => { if (x !== x0 || z !== z0) { x0 = x; z0 = z; t = terrainH(x, z); } return gb - t; }; };
/* Fine patches over the grid: offsets in metres on a 1 m grid over a small box, added to the heights, for places the
   height grid cannot draw (laid out on the old 20 m grid; being offsets from terrainH, they fit any grid): Daugavas
   iela under the end of Vienības tilts (src/world/underpass.js); Lielā iela under the
   south-west end of the railway bridge and the embankment at its north-east end (src/world/underpass-rail.js); the pond
   of Olimpiskais centrs in its steep banks (src/world/olympic-pond.js, 0.5 m); the west embankment of Smilšu ielas
   pārvads (src/world/smilsu-overpass.js). At most
   NPATCH (the shader reads them from one texture, stacked); they must not overlap. Inside a box the ground layers and lines are cut
   finer so that they follow it (densify, subTris), and the depth grid under the ground is drawn at 2 m
   (src/world/ground.js). Kept to the millimetre, as the shaders read it. */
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
/* The height of the rails where a line ends (the profile below, before the ground under the streets is given back):
   a railway bridge over a street takes its deck from it, not from the ground at its ends, which for a short bridge lie
   over the street itself (src/world/streets.js). Null when no line ends within 2 m. */
function railEndH(x, z) {
  let b = 2, h = null; for (let i = 0; i < RAIL_ENDS.length; i += 3) { const d = Math.hypot(RAIL_ENDS[i] - x, RAIL_ENDS[i + 1] - z); if (d < b) { b = d; h = RAIL_ENDS[i + 2] - TERR.ref; } }
  return h;
}
/* What terrain.js says of the ground, read and levelled where the page levels it (src/world/terrain-level.mjs, the server does
   the same) → T: the numbers of the grid; q: its heights; det: the tiles of the fine detail. A phone gets all of it finished
   and does not even load the file (src/world/ground-ready.js, src/boot.js); if that did not work out, the file comes now. */
async function readHeights() {
  if (!window.TERRAIN && readyAt('ground')) {
    const r = await fetch('terrain.js'); if (!r.ok) throw new Error(`terrain.js: HTTP ${r.status}`);
    const s = document.createElement('script'); s.text = await r.text(); document.head.appendChild(s); s.remove();
  }
  const T = window.TERRAIN; if (!T || !T.h) return null;
  const q = terrainHeights(T); T.h = null;   // the text (2 MB) is not needed once read
  const det = terrainDetail(T); T.dm = T.dh = null;   // the fine detail (11 MB of text)
  const keep = new Float32Array(q.length).fill(1);   // how much of the fine detail stays at each node of the grid
  for (const _ of levelGround(T, q, keep, C, dec, window.FORT_LAND)) await rest();
  return { T, q, det: det && layGround(T, q, detailTiles(T, det, detailKeep(T, keep)), LAID, lay) };   // the fountain and the memorial of Dubrovin park, as the server lays them
}
// made: the finished heights; kept: what is to go into their file (src/world/ground-ready.js)
async function terrainInit(made = null, kept = null) {
  const m = made || await readHeights(); if (!m) return; if (kept) kept.heights = m;
  const { T, q } = m, n = q.length;
  Object.assign(TERR, { x0: T.x0, z0: T.z0, s: T.step, nx: T.nx, nz: T.nz, q, mt: Math.max(2.5, 0.6 * T.step) });
  // the Grīva bridgehead fort: rampart band raised, moats dug (src/landmarks/griva-fortress.js) — on a coarse grid only:
  // the lidar 5 m grid has its ramparts (half of the band 1.7 m and more over the ground round it) and moats (3.5 m
  // deep) already, and the carve doubled them
  if (T.step > 10) gfCarve(T, q);
  TERR.on = true; TERR.ref = 0; TERR.ref = gridH(-1487, 1263);   // the grid alone, as the server reads it (server/world.mjs)
  // two bytes a node (RG): the 5 m grid is 1401 × 1401 nodes, 3.9 MB on the GPU (RGBA doubled it for nothing)
  const data = new Uint8Array(n * 2); for (let k = 0; k < n; k++) { const v = Math.max(0, q[k]); data[2 * k] = v >> 8; data[2 * k + 1] = v & 255; }
  const tex = new THREE.DataTexture(data, T.nx, T.nz, THREE.RGFormat, THREE.UnsignedByteType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.unpackAlignment = 2; tex.needsUpdate = true;
  U.tTerr.value = tex; U.uTerrA.value.set(T.x0, T.z0, 1 / T.step, 1); U.uTerrB.value.set(T.nx, T.nz, TERR.ref, 0);
  if (m.det) { await rest(); detailInit(m.det); }
  await rest(); const p = upPatch(); if (p) setPatch(p);   // Daugavas iela under the end of Vienības tilts (src/world/underpass.js)
  for (const q of rbPatches()) setPatch(q);   // the railway bridge: Lielā iela under its south-west end, the embankment at its north-east end (src/world/underpass-rail.js)
  setPatch(ocPondPatch(T.base));   // the pond of Olimpiskais centrs in its steep banks, the ends of its footbridge at the deck (src/world/olympic-pond.js)
  setPatch(smPatch());   // Smilšu ielas pārvads: its profile, the embankment of its west approach (src/world/smilsu-overpass.js)
  setPatch(latgalesPatch(terrainH, TERR.ref));
  setPatch(northPatch(terrainH));   // twin tracks on the way to Latgales
  setPatch(karkluPatch(terrainH));   // Kārklu iela by the Vidzemes roundabout
  setPatch(vidzemesPatch(terrainH));   // Vidzemes iela under the railway at 1. Pasažieru iela
  setPatch(rigasArchPatch());   // Rīgas iela: the ramp below the flood dike and through its arch (src/world/rigas-arch.js)
  await rest(); DUBROVIN = dubrovinLawns(C, window.PARKS, dec, terrainH);
  await rest(); fortReady();   // the works of the fortress stand on heights of their own (src/fortress/works.mjs)
}
/* The fine detail (terrain.js d: the 1 m lattice of the lidar, smoothed, with the streets levelled, over the bilinear
   grid; tools/terrain.js) in its tiles D into TERR.det for terrainH, and into one texture for the shaders (tDet, above). */
function detailInit(D) {
  const A = D.a * D.a;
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
const bridgeLine = (B, i, px, pz) => { const s = B.cum[i] + Math.hypot(px - B.pts[2 * i], pz - B.pts[2 * i + 1]); if (B.prof) return B.prof(s); const u = B.up || bridgeUp(B), k = Math.max(0, Math.min(u.length - 1.001, s)), j = Math.floor(k), f = k - j; return B.H0 + (B.H1 - B.H0) * s / B.L + u[j] + (u[Math.min(u.length - 1, j + 1)] - u[j]) * f; };
/* the level of a deck at (x, z), whose nearest point of the axis is (px, pz). B.lean (the small bridges of the streets): near
   its ends the deck leans across as the ground does there. A deck level across met a street that was not, and between the
   two the grass came through as a green line across the asphalt, with a step under the wheels */
const LEAN = 4;
const bridgeAt = (B, i, px, pz, x = px, z = pz) => {
  let h = bridgeLine(B, i, px, pz); if (!B.lean) return h;
  const s = B.cum[i] + Math.hypot(px - B.pts[2 * i], pz - B.pts[2 * i + 1]), m = B.pts.length - 2, R = Math.min(LEAN, B.L / 2);
  for (const [a, k] of [[s, 0], [B.L - s, m]]) if (a < R) { const ex = B.pts[k], ez = B.pts[k + 1], t = 1 - a / R; h += Math.max(-0.35, Math.min(0.35, terrainH(ex + x - px, ez + z - pz) - terrainH(ex, ez))) * t * t * (3 - 2 * t); }
  return h;
};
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
function bridgeLevel(B, x, z) {   // the height of a deck at (x, z), past its edges and ends that of the nearest point of its axis
  let best = 1e9, v = 0; const n = B.pts.length >> 1;
  for (let i = 0; i < n - 1; i++) { const x1 = B.pts[2 * i], z1 = B.pts[2 * i + 1], dx = B.pts[2 * i + 2] - x1, dz = B.pts[2 * i + 3] - z1, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), px = x1 + dx * t, pz = z1 + dz * t, d = Math.hypot(x - px, z - pz); if (d < best) { best = d; v = bridgeAt(B, i, px, pz, x, z); } }
  return v;
}
// GBC for the geometry of one bridge: everything above the underside of the deck goes with the deck
const bridgeDeck = maker('bridgeDeck', B => (x, y, z) => y < -1.4 ? 0 : bridgeLevel(B, x, z) - terrainH(x, z));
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
  BRSEG.near(x, z, 16, (id, d, px, pz) => { const o = id * 6, B = BRIDGES[S[o + 4]], i = S[o + 5]; if (d >= (B.hws ? B.hws[i] : B.hw) + 1) return;
    if (B.small) {   // its edges may lie at different distances; on a street bridge a footbridge beside it does not count
      const e = (x - S[o]) * (S[o + 1] - S[o + 3]) + (z - S[o + 1]) * (S[o + 2] - S[o]) > 0 ? B.small.q1 : B.small.q0; if (d >= e + 1) return; if (B.small.road && d < e) d = 0;
    }
    if (d >= bd) return;
    const last = (B.pts.length >> 1) - 2;
    if (i === 0 || i === last) {   // past an end that lands on the ground: no deck there (landsOf)
      const t = (x - S[o]) * (S[o + 2] - S[o]) + (z - S[o + 1]) * (S[o + 3] - S[o + 1]), l2 = (S[o + 2] - S[o]) ** 2 + (S[o + 3] - S[o + 1]) ** 2;
      if (i === 0 && t < 0 && landsOf(B)[0] || i === last && t > l2 && landsOf(B)[1]) return;
    }
    if (dl > 0) { const sx = S[o + 2] - S[o], sz = S[o + 3] - S[o + 1], sl = Math.hypot(sx, sz) || 1; if (Math.abs(sx * dx + sz * dz) < 0.7 * sl * dl) return; }
    const h = bridgeAt(B, S[o + 5], px, pz, x, z); if (prev !== null && Math.abs(h - prev) > 1.6) return;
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
  const floor = terrainH(x, z), under = tunnelY(x, z, prev, floor);
  if (under !== floor) return under;   // in the tunnel under the railway by Vidzemes iela
  const bridge = bridgeY(x, z, 0, 0, prev);
  // The sidewalks above the Rīgas iela passage have no raised edge on the lower ramp.
  const underArch = prev !== null && prev <= floor + 1 && rigasArchRoadLift(x, z, 0, 0, null) > 1.2 && !bridge;
  const y = fortGround(x, z, prev) + (upUnder(x, z, 0, 0, prev) ? 0 : vbGround(x, z) + vbLift(x, z))
    + floor + bridge + spwGround(x, z) + lawnLift(x, z) + (underArch ? 0 : walkH(x, z, bridge));
  const hall = whFloor(x, z);   // the floor of a hollow warehouse (src/buildings/wh-floor.js), level over the ground inside
  return hall > y ? hall : y;
}
// the surface of a river or lake at a point: in the terrain model water is the lowest ground around, so the lowest
// height within 50 m keeps the water level right up to its banks
function waterLevel(x, z) { if (poolAt(x, z)) return POOL.water + 0.1; let m = terrainH(x, z); for (const r of [20, 50]) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; m = Math.min(m, terrainH(x + Math.cos(a) * r, z + Math.sin(a) * r)); } return m; }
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
/* Triangles split along their longest side until they lie on the ground to within tol metres (or get small): subTrisJob
   of src/world/terrain-tris.mjs. subTris runs it through. → { flat: x, z of the points, tris: their indices } */
function subTris(flat, tris, tol) { const job = subTrisJob(flat, tris, tol); while (!job.run(4096)); return job.out; }

/* Sky: gradient with a sun glow that hugs the horizon, drifting clouds lit from the sun's side, stars at night.
   The copy used for the reflection map also has a dark skyline, so windows at eye level mirror "the other side of the street". */
const SKY_FRAG = SMOKE_GLSL + `
uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uSkyGlow; uniform vec3 uSkyGnd; uniform vec3 uSunDir; uniform vec3 uSunDisc; uniform vec3 uCloudLit; uniform vec3 uCloudDark;
uniform float uTime; uniform float uStars; uniform float uCover; uniform float uSkyline;
varying vec3 vDir;
${EDGE_FOG}
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
${BAKED_CLOUDS ? CLOUD_GLSL : `float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
float cloudSum(vec2 p) { return fbm(p) + 0.3 * fbm(p * 0.31 + 5.3); }
`}float cloud(vec2 p) { return smoothstep(0.80 - uCover * 0.4, 1.10 - uCover * 0.4, cloudSum(p)); }
${DOME_GLSL}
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
  vec2 p = d.xz / (y + 0.12) * 1.5 + uTime * vec2(0.004, 0.0015), sd = normalize(uSunDir.xz + vec2(1e-4)) * 0.22;   // sd: towards the sun
${BAKED_CLOUDS ? '  vec3 dns = vec3(cloud(p), cloud(p + sd), cloud(p + sd * 2.2));   // looked up outside the branches, which have no derivatives' : ''}
  ${DOME ? 'if (uDome.y > 0.5) { if (d.y > 0.0) col = domeOver(col, d, s, uSunDisc * (halo + 0.016 * pow(s, 24.0))); } else ' : ''}if (d.y > 0.0) {
    float dn = ${BAKED_CLOUDS ? 'dns.x' : 'cloud(p)'};
    if (dn > 0.001) {
      float occ = ${BAKED_CLOUDS ? 'dns.y * 0.6 + dns.z * 0.4' : 'cloud(p + sd) * 0.6 + cloud(p + sd * 2.2) * 0.4'};
      vec3 cc = mix(uCloudDark, uCloudLit, exp(-occ * 1.6) * (1.0 - 0.35 * dn));
      cc += uSkyGlow * (pow(s, 10.0) * (1.0 - dn) * 0.8);
      cc += uSunDisc * ((1.0 - dn) * (halo + 0.016 * pow(s, 24.0)));   // bright sunward fringe through thin cloud
      cc = mix(col, cc, smoothstep(0.0, 0.26, d.y));       // distant clouds sink into the haze
      col = mix(col, cc, dn);
    }
  }
  if (uSkyline > 0.5) { float sl = 0.02 + 0.07 * vnoise(vec2(atan(d.z, d.x) * 9.0, 1.7)); col = mix(col, uSkyGnd * 0.6, smoothstep(sl + 0.02, sl - 0.02, d.y)); }
  col = mix(col, uSkyGnd, smoothstep(0.0, -0.05, d.y));
  col = mix(col, uSkyHor + uSkyGlow * glow, 1.0 - exp(-edgeFog(d, 6000.0)));   // the bank of fog at the edge of the map, in the colour of the haze (fog_fragment)
  if (uSmoke[0].w > 0.5) { float q = smokeLay(cameraPosition, d, 1e4); col = mix(smokeCol(d), col, exp(-q)); }   // a smoke screen in the way (src/render/smoke-fog.mjs)
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function skyMaterial() {
  const c = () => ({ value: new THREE.Color() });
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uSkyTop: c(), uSkyHor: c(), uSkyGlow: c(), uSkyGnd: c(), uSunDir: U.sunDir, uSunDisc: c(), uCloudLit: c(), uCloudDark: c(), uTime: U.time, uStars: { value: 0 }, uCover: { value: 0.4 }, uSkyline: { value: 0 }, ...CLOUD_U, ...DOME_U },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: SKY_FRAG
  });
}
const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial());
sky.renderOrder = -100; sky.frustumCulled = false; scene.add(sky);
const envScene = new THREE.Scene(); const envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial()); envScene.add(envSky);
if (DOME) envSky.material.uniforms.uDome = { value: new THREE.Vector2() };   // the picture of the reflections: another hour, the flat clouds
const pmrem = new THREE.PMREMGenerator(renderer); STATE.envRT = null;

export { BRIDGES, BRSEG, DUBROVIN, PATCHES, TERR, railEndH, bridgeDeck, bridgeLevel, bridgeOf, bridgeY, densify, detAmp, detailEye, envScene, envSky, fineH, inPatch, lawnLift, levelled, pmrem, sky, subTris, terrainH, terrainInit, vbComp, vbLift, walkLift, waterLevel };

import * as THREE from 'three';
import { PP } from '../render/post.js';
import { fortLift } from '../fortress/ground-height.js';
import { fortNoTree } from '../fortress/ground-height.js';
import { SQ_SPRUCES } from '../landmarks/unity-square.js';
import { SHOP_TREES } from '../landmarks/shops.js';
import { VR_TREES } from '../landmarks/vienibas-paving.js';
import { PR_TREES } from '../landmarks/parades-street.mjs';
import { SA_TREES, inPit } from '../landmarks/saules-street.mjs';
import { IM_TREES } from '../landmarks/imantas-street.mjs';
import { KV_TREES } from '../landmarks/valdemara-street.mjs';
import { LC_TREES } from '../landmarks/lacplesa-street.mjs';
import { VN_TREES } from '../landmarks/vienibas-street.mjs';
import { SI_BARE, SI_TREES } from '../landmarks/smilsu-street.mjs';
import { KU_BARE, KU_TREES } from '../landmarks/kaunas-street.mjs';
import { JN_BARE, JN_TREES } from '../landmarks/jatnieku-street.mjs';
import { VA_TREES } from '../landmarks/varsavas-street.mjs';
import { JE_TREES } from '../landmarks/jelgavas-street.mjs';
import { PK_TREES } from '../landmarks/piekrastes-street.mjs';
import { ST_TREES } from '../landmarks/stacijas-street.mjs';
import { CT_TREES, ctPit } from '../landmarks/cietoksna-street.mjs';
import { SP_BARE, SP_TREES } from '../landmarks/sporta-street.mjs';
import { KA_TREES } from '../landmarks/kandavas-street.mjs';
import { VI_TREES } from '../landmarks/viestura-street.mjs';
import { RG_TREES, rgNoTree } from '../landmarks/rigas-street.mjs';
import { upNoTree } from './underpass.js';
import { PARK_RINGS, PARK_TREES, parkNoTree } from '../landmarks/parks.js';
import { fuelNoTree } from '../landmarks/fuel.js';
import { serviceNoTree } from '../landmarks/service.js';
import { spwNoTree } from '../landmarks/speedway.js';
import { LM_TREES, lmClear } from '../landmarks/core.js';
import { bdNoTree } from '../landmarks/border-plan.mjs';
import { ssNoTree } from '../landmarks/substation.js';
import { ovNoTree } from './overpass.js';
import { smNoTree } from './smilsu-overpass.js';
import { vbNoTree } from './bridge-vienibas.js';
import { AREAS, inBuilding, onRoad, wetTree } from './data.js';
import { treeRoom } from './tree-room.js';
import { inParking } from '../landmarks/parking.js';
import { TREE_U, bakeImpostors, farMaterial, farQuad, matTree, matTreeDepth, treeMaterials, variantOf } from './tree-material.js';
import { LOD, leafAtlas, treeGeo } from './tree-models.js';
import { CUT, JN } from './cutting.js';
import { terrainH } from './terrain.js';
import { walkH } from './walkgrid.js';
import { onGround } from './bake.js';
import { renderer, scene, sun } from '../render/renderer.js';
import { LITE } from '../render/device.js';
import { STATE } from '../core/state.js';
import { due, pause, rest } from '../core/pause.js';
import { hash, hb, pip, rnd } from '../core/util.js';
import { C, HX, HY, TTILE } from '../core/env.js';

/* ---------- trees ---------- */
// the trees of lidar-trees.js as bytes, 6 a tree (see tools/lidar.js), or null
function lidarTrees() { const L = window.LIDAR_TREES; if (!L || !L.n) return null; const s = atob(L.d), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b.length === L.n * 6 ? b : null; }
const treeTiles = new Map();
/* ---------- how the trees are drawn ----------
   Round the eye the models of src/world/tree-models.js, one instanced mesh for each kind at each level of detail, filled
   with the trees within the reach of the level (treesNear): `near` over the `full` ones within REACH[0] metres, `full` to
   REACH[1], `light` from there to GFX.tree (the setting «Объёмные деревья»), and `shade` farther on, where a tree is
   already a picture but the sun's far map still reaches: seen by the sun alone (SUN_ONLY). Until December 2026 a whole
   tile of 500 m put its trees up as models when the eye came within GFX.tree of it, out to 700 m and 1200–2800 of them;
   one by one they are 230–820, and most of those of the light kind.
   Beyond GFX.tree the far trees (impostors): a picture turned to the eye, baked from the very same models from the side
   and from above, drawn by tiles of ITILE = 2 × 2 tree tiles — one draw call a square kilometre. Within the reach of the
   models an impostor is a point.
   One level gives way to the next over a band of distance, pixel by pixel (src/world/tree-material.js); the eye, the
   reaches and the sets change together, here. */
const ITILE = TTILE * 2;
const impTiles = [];   // { x0, z0, lo: the impostors }
const SHRUB = 4;   // the kind of the wild shrub: no trunk to meet (src/game/solids.js)
const REACH = LITE ? [0, 40] : [48, 125];   // a touch screen and the built-in graphics (LITE) go without the near models
const STEP = 5;   // how far (m) the eye goes before the sets are filled anew; they hold as much more than the reaches
const SUN_ONLY = 1;   // the layer of what the sun alone sees: its shadow camera has it (three then asks its layers, not the eye's)
const tileKey = (i, j) => (i + 100) * 1000 + j + 100;
const LIDAR_STATS = { moved: 0, narrower: 0, out: 0 };   // what treeRoom did to the lidar trees (for checks: window.__city.treeStats)
/* The shapes of the trees and their pictures: none of it knows the city. Before the city's shaders are asked for
   (src/main.js): the first drawing of the pictures waits for whatever stands in that line by then. The materials are not
   made here but with the trees, after those of the houses: three draws in the order the materials were made, and the leaves,
   full of holes, go behind what is whole. */
let shapes = null;
async function treeShapes() {
  const leaf = leafAtlas(); await rest();
  const hi = [0, 1, 2, 3, SHRUB].map(k => treeGeo(k)); await rest(); const geos = [LOD.near, LOD.full, LOD.light, LOD.shade].map(l => (l === LOD.full ? hi : LITE && l === LOD.near ? [] : hi.map((g, k) => treeGeo(k, l)))); await rest(); const imp = bakeImpostors(hi, leaf); await rest();
  shapes = { leaf, hi, geos, imp };
}
async function buildTrees() {
  const { leaf, hi, geos, imp } = shapes, gl = renderer.getContext(); shapes = null;
  treeMaterials(leaf); const matTreeFar = farMaterial(imp, hi), farGeo = farQuad();
  // a tree: its kind, the scale of the model across (sc) and up (sy), and a variation v for its tint and turn
  const add = (x, z, type, sc, v, sy = sc * (0.88 + (v * 7 % 1) * 0.3)) => {
    if (Math.abs(x) > HX || Math.abs(z) > HY || lmClear(x, z) || ssNoTree(x, z) || wetTree(x, z) || fortNoTree(x, z) || vbNoTree(x, z) || spwNoTree(x, z) || fuelNoTree(x, z) || serviceNoTree(x, z) || ovNoTree(x, z) || smNoTree(x, z) || parkNoTree(x, z) || upNoTree(x, z) || rgNoTree(x, z) || bdNoTree(x, z)) return;
    plant(x, z, type, sc, v, sy);
  };
  const plant = (x, z, type, sc, v, sy) => {
    const i = Math.floor(x / TTILE), j = Math.floor(z / TTILE), k = tileKey(i, j);
    let t = treeTiles.get(k); if (!t) treeTiles.set(k, t = { x0: i * TTILE, z0: j * TTILE, key: k, list: [] }); t.list.push(x, z, type, sc, v, sy);
  };
  /* The trees the lidar found (lidar-trees.js, tools/lidar.js --trees): outside the woods each where it stands, as high
     and as wide as it was measured. With them the guessed trees go — those of OpenStreetMap, the rows of the parks, and
     the ones scattered over the land classes but for the woods and the scrub; the trees the landmarks set by hand stay,
     and a lidar tree within 4 m of one gives way to it. Where the model has no room for it — in a house, on a street,
     a path or a pitch, its crown in a wall — it is moved a few metres, its crown made narrower, or left out (treeRoom). */
  const LT = lidarTrees();
  if (!LT) for (let i = 0; i < C.t.length; i += 2) { const v = rnd(i, 2); add(C.t[i] / 10, C.t[i + 1] / 10, v < 0.7 ? 1 : v < 0.85 ? 2 : 3, 0.8 + rnd(i, 1) * 0.5, v); }
  const HAND = [];
  SQ_SPRUCES.forEach(([x, z, sc], k) => { add(x, z, 3, sc, rnd(k, 5)); HAND.push(x, z); });   // the spruces by Vienības laukums
  SHOP_TREES.forEach(([x, z, type, sc], k) => { add(x, z, type, sc, rnd(k, 11)); HAND.push(x, z); });   // trees on the lawns of the stores
  LM_TREES.forEach(([x, z, type, h, r], k) => { const g = hi[type].userData; plant(x, z, type, r / g.R, rnd(k, 23), h / g.H); if (type !== SHRUB) HAND.push(x, z); });   // by the landmarks
  // Low clumps and birches on the two banks above Vidzemes, clear of the track and the walks.
  const banks = [[-1071.8, -415, 0.34], [-1072.6, -418, 0.47], [-1073.4, -422, 0.28],
    [-1074.5, -433, 0.63], [-1075.8, -436, 0.32], [-1053.3, -438, 0.42], [-1053.8, -435, 0.29],
    [-1054, -424, 0.31], [-1053, -421, 0.5], [-1052, -418, 0.32], [-1064.7, -394.4, 0.3],
    [-1066.4, -392, 0.55], [-1063.7, -390, 0.42], [-1061.7, -386, 0.37], [-1061.5, -382.6, 0.57],
    [-1046, -385, 0.32], [-1044, -382.5, 0.51], [-1046.7, -381.6, 0.36],
    // Kārklu, between the approaches and the garages and along the south bank.
    [-1155.2, -606, 0.32], [-1158, -609, 0.51], [-1160, -606.9, 0.33], [-1162.8, -607.6, 0.38],
    [-1133.9, -605.7, 0.29], [-1131.4, -606.1, 0.37], [-1129, -605, 0.27],
    [-1134, -571, 0.3], [-1130.8, -570.4, 0.42], [-1132.1, -566.1, 0.53], [-1133, -563.5, 0.34],
    [-1114.2, -574.2, 0.31], [-1111, -572.7, 0.49], [-1109.4, -571.2, 0.37], [-1111.3, -568.5, 0.31],
    // Twin tracks north of Kārklu. Leave the path to the east and the sightlines at Latgales open.
    [-1099, -1012, 0.31], [-1097.5, -1009, 0.47], [-1095.7, -1007, 0.32], [-1102, -1011, 0.39],
    [-1073, -1021, 0.34], [-1070.5, -1022, 0.39], [-1068.5, -1022, 0.27], [-1066, -1020, 0.52],
    [-1100, -1033, 0.36], [-1102.4, -1033, 0.29], [-1104, -1035.6, 0.41],
    [-1078, -1041, 0.33], [-1075.5, -1043, 0.43], [-1074.6, -1046.5, 0.54], [-1072, -1046, 0.32],
    [-1116, -1116, 0.55], [-1119.5, -1120, 0.66], [-1116, -1122, 0.32], [-1118, -1124, 0.39],
    [-1088, -1137, 0.49], [-1086, -1140, 0.33], [-1085, -1144, 0.62], [-1087, -1147, 0.38]];
  // Latgales: groups on the shoulders, with gaps at the paths and the four decks.
  if (CUT.ok) for (const side of [-1, 1]) {
    const p = CUT.ax;
    for (let k = 18 + side * 2; k < CUT.cum.length - 12; k += 6 + Math.floor(rnd(k, 32) * 5)) {
      const dx = (p[2 * k + 2] - p[2 * k - 2]) / 10, dz = (p[2 * k + 3] - p[2 * k - 1]) / 10;
      const bank = 26 + rnd(k, 33) * 4;
      for (let j = -3; j <= 3; j++) {
        const a = j * 2.45 + rnd(k, j + 4), b = side * (bank + 5 * rnd(k, 20 + j) - 2);
        const x = p[2 * k] + dx * a - dz * b, z = p[2 * k + 1] + dz * a + dx * b;
        const tree = j === 0 || (j === 2 && rnd(k, 51) < 0.4);
        if (onRoad(x, z, tree ? 3 : 1.8) || inBuilding(x, z) || inParking(x, z)) continue;
        if (JN.some(J => Math.abs((x - J.S[0]) * J.n[0] + (z - J.S[1]) * J.n[1]) < J.hw + 5)) continue;
        if (Math.hypot(terrainH(x + 1, z) - terrainH(x - 1, z), terrainH(x, z + 1) - terrainH(x, z - 1)) > 1.8) continue;
        banks.push([x, z, (tree ? 0.49 : 0.25) + rnd(k, j + 40) * 0.18]);
      }
    }
  }
  banks.forEach(([x, z, sc], i) => { if (sc > 0.45) add(x, z, 2, sc, rnd(i, 22), sc); else add(x, z, SHRUB, sc * 2.7, rnd(i, 22), sc * 1.75); HAND.push(x, z); });
  // by the garden of the Unity House: the two horse chestnuts (the lidar took them for spruces) and the columnar row
  [...RG_TREES, ...PR_TREES, ...SA_TREES, ...IM_TREES, ...KV_TREES, ...LC_TREES, ...KA_TREES, ...CT_TREES, ...VI_TREES, ...SP_TREES, ...VN_TREES, ...ST_TREES, ...SI_TREES, ...JN_TREES, ...VA_TREES, ...JE_TREES, ...KU_TREES, ...PK_TREES].forEach(([x, z, type, r, h], k) => { const g = hi[type].userData; plant(x, z, type, r / g.R, rnd(k, 31), h / g.H); if (type !== SHRUB) HAND.push(x, z); });   // along Rīgas, Parādes, Saules, Imantas, Krišjāņa Valdemāra, Lāčplēša, Kandavas, Cietokšņa, Viestura, Sporta, Vienības, Stacijas, Smilšu, Jātnieku, Varšavas, Kauņas and Piekrastes iela
  HAND.push(...SP_BARE.flat(), ...SI_BARE.flat(), ...JN_BARE.flat(), ...KU_BARE.flat());
  VR_TREES.forEach(([x, z, type, r, h], k) => { const g = hi[type].userData; add(x, z, type, r / g.R, rnd(k, 17), h / g.H); HAND.push(x, z); });
  if (!LT) PARK_TREES.forEach(([x, z, type, sc], k) => add(x, z, type, sc, rnd(k, 13)));   // the rows of trees in the parks
  if (LT) {
    const near = new Set(); for (let k = 0; k < HAND.length; k += 2) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near.add((Math.floor(HAND[k] / 4) + a) * 100000 + Math.floor(HAND[k + 1] / 4) + b);
    for (let k = 0; k < LT.length; k += 6) {
      if (k % 3072 === 0 && due()) await pause();
      const x = (LT[k] | LT[k + 1] << 8) / 5 - 6600, z = (LT[k + 2] | LT[k + 3] << 8) / 5 - 6600, h = LT[k + 4] / 5, r = (LT[k + 5] >> 4) * 0.8, type = LT[k + 5] & 15;
      if (near.has(Math.floor(x / 4) * 100000 + Math.floor(z / 4))) continue;
      const p = treeRoom(x, z, r); if (!p) { LIDAR_STATS.out++; continue; } if (p.moved) LIDAR_STATS.moved++; if (p.r < r) LIDAR_STATS.narrower++;
      const g = hi[type].userData, v = hash(k * 2654435761 + 7);
      add(p.x, p.z, type, Math.max(0.3, Math.min(3.5, p.r / g.R)), v, Math.max(0.3, Math.min(3.2, h / g.H)));
    }
  }
  // density per land class: spacing (m), keep probability, type picker
  const DENS = { 1: [17, 1, v => v < 0.58 ? 0 : v < 0.74 ? 3 : v < 0.9 ? 2 : 1], 2: [15, 0.8, v => v < 0.62 ? SHRUB : v < 0.88 ? 1 : 2], 4: [9.5, 0.82, v => v < 0.6 ? 1 : v < 0.8 ? 2 : v < 0.95 ? 3 : 0], 5: [16, 0.9, v => v < 0.55 ? 1 : v < 0.75 ? 2 : 3],
    8: [20, 0.38, v => v < 0.72 ? 1 : v < 0.86 ? 2 : 3], 11: [12, 0.5, v => v < 0.85 ? 1 : 2], 3: [30, 0.25, v => v < 0.6 ? 1 : 2] };
  const SCALE = { 1: [0.85, 0.5], 2: [0.35, 0.3], 4: [0.85, 0.65], 5: [0.8, 0.5], 8: [0.55, 0.45], 11: [0.45, 0.3], 3: [0.7, 0.5] };
  // the paved pedestrian squares (highway areas): no tree on them in a park
  const paved = AREAS.filter(a => a.cls === 12), onPaved = (x, z) => paved.some(a => x >= a.bb[0] && x <= a.bb[2] && z >= a.bb[1] && z <= a.bb[3] && pip(x, z, a.rings[0]));
  for (let n = 0; n < AREAS.length; n++) {
    const a = AREAS[n], d = DENS[a.cls]; if (!d || (LT && a.cls !== 1 && a.cls !== 2)) continue; const [s, keep, typ] = d, bb = a.bb;
    for (let gx = Math.ceil(bb[0] / s); gx * s < bb[2]; gx++) {
      if (due()) await pause();
      for (let gz = Math.ceil(bb[1] / s); gz * s < bb[3]; gz++) {
        const h1 = hash(gx * 73856093 ^ gz * 19349663 ^ n), h2 = hash(gx * 83492791 ^ gz * 2971215073 ^ n);
        if (h1 > keep) continue;
        const x = gx * s + (h2 - 0.5) * s * 0.9, z = gz * s + (hash(gx * 19 + gz * 7 + n) - 0.5) * s * 0.9;
        if (!pip(x, z, a.rings[0])) continue; let hole = false; for (let k = 1; k < a.rings.length; k++) if (pip(x, z, a.rings[k])) { hole = true; break; } if (hole) continue;
        if (onRoad(x, z, 2) || inBuilding(x, z) || inBuilding(x + 2, z) || inBuilding(x - 2, z) || inBuilding(x, z + 2) || inBuilding(x, z - 2) || (a.cls === 4 && onPaved(x, z)) || inParking(x, z)) continue;
        const type = typ(h2), sc = SCALE[a.cls]; if (type === SHRUB) add(x, z, type, 0.8 + h1, h2, 0.62 + 0.75 * h1); else add(x, z, type, sc[0] + h1 * sc[1], h2);
      }
    }
  }
  // the parks as OpenStreetMap draws them, where the city data has no park: as dense as the parks above
  const parkAreas = AREAS.filter(a => a.cls === 4), inPark = (x, z) => parkAreas.some(a => x >= a.bb[0] && x <= a.bb[2] && z >= a.bb[1] && z <= a.bb[3] && pip(x, z, a.rings[0]));
  if (!LT) PARK_RINGS.forEach((r, n) => {
    const [s, keep, typ] = DENS[4], sc = SCALE[4]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = 0; k < r.length; k += 2) { x0 = Math.min(x0, r[k]); x1 = Math.max(x1, r[k]); z0 = Math.min(z0, r[k + 1]); z1 = Math.max(z1, r[k + 1]); }
    for (let gx = Math.ceil(x0 / s); gx * s < x1; gx++) for (let gz = Math.ceil(z0 / s); gz * s < z1; gz++) {
      const h1 = hash(gx * 73856093 ^ gz * 19349663 ^ (n + 7000)), h2 = hash(gx * 83492791 ^ gz * 2971215073 ^ (n + 7000)); if (h1 > keep) continue;
      const x = gx * s + (h2 - 0.5) * s * 0.9, z = gz * s + (hash(gx * 19 + gz * 7 + n + 7000) - 0.5) * s * 0.9;
      if (!pip(x, z, r) || inPark(x, z) || onRoad(x, z, 2) || onPaved(x, z) || inBuilding(x, z) || inBuilding(x + 2, z) || inBuilding(x - 2, z) || inBuilding(x, z + 2) || inBuilding(x, z - 2)) continue;
      add(x, z, typ(h2), sc[0] + h1 * sc[1], h2);
    }
  });
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), q0 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(); let count = 0;
  /* Culling. An instanced mesh is culled by a sphere of its own (InstancedMesh.boundingSphere), which three.js would
     build from the sphere of the geometry carried through every instance matrix: the impostor quad is scaled by the
     height of the tree, so that sphere came out kilometres wide, every tile of the city passed the frustum test and
     all of them were drawn in every frame (some 650 draws, the largest part of the frame). Each tile gets the sphere
     around its trees instead: crowns, heights, the rampart offset and the terrain lift the shaders add. */
  /* How high a tree stands over the ground of the city. In a square of earth in a walk (Saules iela) its foot is on the pavers, ROOT of
     what the models carry under the ground out of them: they are painted without depth, and it showed through below the square */
  const ROOT = 0.14, foot = (x, z, sy) => fortLift(x, z) + (inPit(x, z) || ctPit(x, z) ? walkH(x, z) + ROOT * sy : 0);
  const tileSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), TTILE * 0.75 + 20);
  const box = new THREE.Box3(), bp = new THREE.Vector3();
  const sphereOf = (l, n, cx, cz) => {
    box.makeEmpty();
    for (let i = 0; i < n; i++) {
      const x = l[6 * i], z = l[6 * i + 1], g = hi[l[6 * i + 2]].userData, sc = l[6 * i + 3], sy = l[6 * i + 5], r = Math.max(g.R, g.H / 2) * sc + 1, y = fortLift(x, z) + terrainH(x, z);
      box.expandByPoint(bp.set(x - cx - r, y - 1, z - cz - r)); box.expandByPoint(bp.set(x - cx + r, y + g.H * sy + 1, z - cz + r));
    }
    return box.getBoundingSphere(new THREE.Sphere());
  };
  // smooth leaf edges: with multisampling on, the alpha of a leaf card becomes sample coverage (TREE_U.soft: without it, a cut)
  const a2cOn = () => { if (PP.msaa > 0) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); }, a2cOff = () => gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  const tint = v => { const f = 0.84 + v * 0.3; return col.setRGB(f * (0.94 + (v * 13 % 1) * 0.14), f, f * (0.86 + (v * 29 % 1) * 0.12)); };
  // the impostors, by tiles of ITILE
  const groups = new Map();
  for (const t of treeTiles.values()) { const i = Math.floor(t.x0 / ITILE), j = Math.floor(t.z0 / ITILE), k = tileKey(i, j); let g = groups.get(k); if (!g) groups.set(k, g = { x0: i * ITILE, z0: j * ITILE, subs: [] }); g.subs.push(t); }
  for (const g of groups.values()) {
    if (due()) await pause();
    let n = 0; for (const t of g.subs) n += t.list.length / 6;
    const l = new Float32Array(n * 6); let o = 0;
    for (const t of g.subs) { l.set(t.list, o); o += t.list.length; }
    const cx = g.x0 + ITILE / 2, cz = g.z0 + ITILE / 2;
    const fg = farGeo.clone(), types = new Float32Array(n); fg.boundingSphere = tileSphere;
    const L = new THREE.InstancedMesh(fg, matTreeFar, n), ts = sphereOf(l, n, cx, cz); L.boundingSphere = ts;
    for (let i = 0; i < n; i++) {
      const type = l[6 * i + 2], sc = l[6 * i + 3], v = l[6 * i + 4], sy = l[6 * i + 5], H = hi[type].userData.H; types[i] = type + 8 * variantOf(v);
      M.compose(new THREE.Vector3(l[6 * i] - cx, foot(l[6 * i], l[6 * i + 1], sy), l[6 * i + 1] - cz), q0, new THREE.Vector3(sc * H / 2, sy * H, 1)); onGround(M.elements, 0, l[6 * i], l[6 * i + 1]); L.setMatrixAt(i, M); L.setColorAt(i, tint(v));
    }
    fg.setAttribute('aType', new THREE.InstancedBufferAttribute(types, 1));
    L.position.set(cx, 0, cz); L.instanceMatrix.needsUpdate = true; L.instanceColor.needsUpdate = true; L.onBeforeRender = a2cOn; L.onAfterRender = a2cOff; L.userData.noProbe = true; scene.add(L);
    impTiles.push({ x0: g.x0, z0: g.z0, lo: L });
  }
  // the matrix, the tint and the place of every tree, a tile's at a time: treesNear only copies them
  for (const t of treeTiles.values()) {
    if (due()) await pause();
    const l = t.list, n = l.length / 6; count += n;
    const w = t.w = { n, xz: new Float32Array(2 * n), kind: new Uint8Array(n), mat: new Float32Array(16 * n), col: new Float32Array(3 * n) };
    for (let i = 0; i < n; i++) {
      const x = l[6 * i], z = l[6 * i + 1], sc = l[6 * i + 3], v = l[6 * i + 4], sy = l[6 * i + 5]; q.setFromAxisAngle(up, v * 6.283);
      M.compose(bp.set(x, foot(x, z, sy), z), q, new THREE.Vector3(sc, sy, sc)); onGround(M.elements, 0, x, z, 2.5); M.toArray(w.mat, 16 * i); tint(v).toArray(w.col, 3 * i); w.xz[2 * i] = x; w.xz[2 * i + 1] = z; w.kind[i] = l[6 * i + 2];
    }
  }
  // the instanced meshes of the levels, as large as they had to be so far (cap)
  const make = (l, k, cap) => {
    const old = SETS.meshes[l][k]; if (old) { scene.remove(old); old.dispose(); }
    const m = new THREE.InstancedMesh(geos[l][k], matTree, cap); m.count = 0; m.boundingSphere = new THREE.Sphere();
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    m.customDepthMaterial = matTreeDepth; m.castShadow = l !== LOD.near; m.receiveShadow = true; m.onBeforeRender = a2cOn; m.onAfterRender = a2cOff; m.userData.noProbe = true;
    if (l === LOD.shade) m.layers.set(SUN_ONLY);
    scene.add(m); SETS.meshes[l][k] = m; return m;
  };
  SETS = { meshes: geos.map(() => []), pick: geos.map(g => g.map(() => [])), make, x: NaN, z: NaN, h: 0, r: -1, far: -1 };
  geos.forEach((g, l) => g.forEach((_, k) => make(l, k, [32, 128, 512, 1024][l])));
  sun.shadow.camera.layers.enable(SUN_ONLY);
  return count;
}

/* The sets of the models round the eye at (x, z), h above the ground, out to r metres; their shadows out to `shade` (0: the
   sun throws none). From updateLod in src/render/post.js, some three times a second. From above a tree is as far as half the
   height more (as everything updateLod shows by its distance). */
let SETS = null;
const SPHERE_Y = 10;
function treesNear(x, z, h, r, shade) {
  if (!SETS) return;
  h /= 2; const full = Math.min(REACH[1], 0.6 * r), near = Math.min(REACH[0], 0.4 * r), far = h < r ? Math.max(shade, r) : 0;
  TREE_U.eye.value.set(x, z, h); TREE_U.lod.value.set(Math.max(near, 1e-3), full, r); TREE_U.soft.value = PP.msaa > 0 ? 0.05 : 0.5;
  if (r === SETS.r && Math.abs(far - SETS.far) < 1 && Math.hypot(x - SETS.x, z - SETS.z, h - SETS.h) < STEP) return;
  const jump = r !== SETS.r || !(Math.hypot(x - SETS.x, z - SETS.z) < 60);
  Object.assign(SETS, { x, z, h, r, far });
  const { pick, meshes, make } = SETS, sq = d => (d > 0 ? (d + STEP) * (d + STEP) : -1);
  const n2 = sq(near), f2 = sq(full), l2 = sq(r), s2 = sq(far), in2 = Math.max(0, 0.85 * full - STEP) ** 2, hh = h * h;
  for (const p of pick) for (const l of p) l.length = 0;
  for (const t of treeTiles.values()) {
    const dx = Math.max(t.x0 - x, 0, x - t.x0 - TTILE), dz = Math.max(t.z0 - z, 0, z - t.z0 - TTILE); if (dx * dx + dz * dz + hh > s2) continue;
    const { n, xz, kind } = t.w;
    for (let i = 0; i < n; i++) {
      const ax = xz[2 * i] - x, az = xz[2 * i + 1] - z, d = ax * ax + az * az + hh; if (d > s2) continue;
      const k = kind[i];
      if (d > l2) { pick[LOD.shade][k].push(t.w, i); continue; }
      if (d > in2) pick[LOD.light][k].push(t.w, i);
      if (d < f2) { pick[LOD.full][k].push(t.w, i); if (d < n2 && !LITE) pick[LOD.near][k].push(t.w, i); }
    }
  }
  const y = terrainH(x, z);
  for (let l = 0; l < pick.length; l++) for (let k = 0; k < pick[l].length; k++) {
    const p = pick[l][k], n = p.length / 2; let m = meshes[l][k];
    if (n > m.instanceMatrix.count) { let cap = m.instanceMatrix.count; while (cap < n) cap *= 2; m = make(l, k, cap); }
    const A = m.instanceMatrix.array, B = m.instanceColor.array;
    for (let j = 0; j < n; j++) {
      const w = p[2 * j], i = p[2 * j + 1], a = 16 * i, b = 16 * j; for (let c = 0; c < 16; c++) A[b + c] = w.mat[a + c];
      B[3 * j] = w.col[3 * i]; B[3 * j + 1] = w.col[3 * i + 1]; B[3 * j + 2] = w.col[3 * i + 2];
    }
    m.count = n; m.boundingSphere.center.set(x, y + SPHERE_Y, z); m.boundingSphere.radius = [near, full, r, far][l] + STEP + 40;
    if (n) {
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
      m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true;
    }
  }
  if (jump) STATE.shadowDirty = true;   // on foot the trees that come and go do so past the edge of the sun's maps
}

export { ITILE, LIDAR_STATS, buildTrees, impTiles, tileKey, treeShapes, treeTiles, treesNear };

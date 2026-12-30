#!/usr/bin/env node
/* Builds the drivable cars from Sketchfab downloads (CC BY 4.0 where not said otherwise, credits in models/README.md):
     models/car_uaz469.glb   UAZ-469, army green, worn      by buh-late       (b5a9f983a5a143f2a6994e083ef2b867)
     models/car_vaz2107.glb  VAZ-2107 «Zhiguli», with cabin by Aslan_         (55bd23c141284e758e4eacc01df14037)
     models/car_gaz24.glb    GAZ-24 «Volga», with cabin     by maxdragon      (19074d0e6287462ea5e2be3e0a115665)
     models/car_e39.glb      BMW M5 E39, red, with cabin    by BlackSnow02    (531a5a93da5d493d9918eb36f011c20d)
     models/car_e60.glb      BMW M5 E60, blue, with cabin   by lostbobcat4952812 (f4e5d063bbd9473c89b5fc5f17283982)
     models/car_m3.glb       BMW M3 E92, blue, with cabin   by ilvskf         (1b61f48d5ebc4d9d94ac5f76ef1aede4)
     models/car_quattro.glb  Audi Ur-Quattro, rally livery  by RDoman         (b9ccdd8ddc154ee99ab153794042fd07)
     models/car_impreza.glb  Subaru Impreza, rally, white   by jeandiz        (e0dfd3b6d19947df85002fd8de0a3a02), CC BY-NC 4.0
     models/car_outlander.glb   Outlander, a quad bike      by Mariks14       (068e9e38826b4a4aab4fa9a8f3e6c2f5)
     models/car_niva.glb     VAZ-2121 «Niva», with cabin    by mckechniegreg6 (26ebf5872bce4ff4ad2baee41882d6b2)
     models/car_niva1600.glb VAZ-2121 1600, 4x4 stripes     by zhe_kan        (2c50095886bd4b679f06b3d85225b999)
   (the M3 comes as one file: put the source/*.glb of its archive at .claude/car-src/m3/scene.glb)
   The download needs a Sketchfab account and its token (sketchfab.token, see tools/sf-dl.mjs):
     node tools/sf-dl.mjs <uid> .claude/car-src/zip/<name>.zip gltf   and unzip it into .claude/car-src/<name>/
     node tools/car.mjs [<source dir, .claude/car-src by default>] [uaz469|vaz2107|gaz24|e39|e60|m3|quattro|impreza|outlander|niva|niva1600|all]

   Unlike the removed parked BMWs (one vertex-coloured mesh of 4000 triangles), these are meant to be driven, so
   they keep their detail, their textures and their cabin, and their wheels come apart. Every file leaves here in the
   city's convention: metres, the nose along +x, the top along +y, the driver's side (left) along −z, the tyres on
   y = 0 and the middle of the wheelbase and track at the origin. The scene holds one node 'car' with:
     body                          everything that does not move, its pieces joined by material;
     wheel_fl wheel_fr wheel_rl wheel_rr
                                   a wheel each (tyre, rim, cap, brake disc) translated to its hub: rotate it about
                                   its local z to roll, the front pair about y to steer;
     steer                         (when the source has one) the steering wheel, translated to its hub: turn it about
                                   car.userData.steerAxis.
   The scale comes from the real wheelbase (not the length, which bumpers, tow hooks and the spare wheel blur). The
   measurements the driving code needs go to the 'car' node's extras (three.js: userData): length, width, height,
   wheelbase, track, wheel radius, the four hubs, the steering-wheel hub and axis.
   Materials: transmission and specular are dropped (three.js would render the whole scene once more for the glass),
   the glass becomes plain alpha-blended; untextured materials are merged into a small palette texture so the body
   joins into a few draw calls. Textures become WebP: colour and normal maps up to 2048 px, the rest up to 1024 px;
   geometry is packed with EXT_meshopt_compression (the page's GLTFLoader has the decoder). */
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, join, meshopt, palette, prune, simplifyPrimitive, textureCompress, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { PAINT, markPaint, washPaint } from './car-paint.mjs';

const srcDir = process.argv[2] || '.claude/car-src', which = process.argv[3] || 'all';
// yaw: the turn about +y that brings the source's nose to +x; tyre: the nodes holding the four tyres (the four lowest
// win, so a spare wheel is left in the body); steer: the steering wheel's node; wheelbase: the real one, metres;
// metal: materials left in a modeller's marker colour (the E60's pink hubs, purple and orange arms) painted dark steel;
// corners: materials of a source merged into one mesh each whose pieces are the four wheels', cut into four by the corner
// they stand at (nodes corner_0…3, a tyre: corner_…:<material>); split: such materials cut into their loose pieces, so
// the steering wheel, the brake discs come free (nodes piece_<material>_<n>); round: pieces of a wheel that lie off its hub (the nuts,
// the spokes); drop / dropNode: materials and nodes left out (the crew of the rally car: the players sit there);
// thin: [nodes, share] simplified to that share of their triangles; bars: the handlebar of a quad bike [its hub, the
// axis of the column] in the finished frame, the nodes of cfg.steer turn about it;
// fine: the few textures kept at 2048 px where a source brings dozens of 4096 px ones: its other colour and normal maps
// go to 1024 px, the rest to 512 px;
// clear: the opacity of the glass where the usual 0.35–0.55 leaves the driver a dark windscreen (glass on both sides);
// a source of many small materials (the M3: a million triangles, 109 materials) also has
// once: a piece that lies twice in the same place is kept once; dull: metals with no colour of their own, which
// three.js would draw as black holes, made plain lacquer or plastic; flat: materials whose picture is one even colour,
// given that colour instead; dark: [materials, how much darker]; tint: see-through ones kept so (the red of the tail lamps); atlas: materials that go
// together into one picture of 2048 px: [the materials, width and height of the cell, the colour behind the see-through
// parts (else the picture as it is), metalness, roughness]; slim: [nodes, share, error] simplified with an eye on the
// normals, the first line that fits a node; error: how far the surface may move, in shares of the piece's size; a fourth
// number: a piece of hard edges, shaded flat
// plain: materials that keep nothing but their colour picture and their metal one (the panes: a glass with a relief is a
// program of its own); even: materials whose relief is flat: no normal map (and no picture of metal, if they are flat too); owner: nodes named Object_<n> by the exporter
// take the name of their parent; cutNode: only these nodes are cut (split); plate: [material, the number drawn on it];
// PAINT of car-paint.mjs: what of the car is paint, for the cars of the city in other colours
// glow: when given, only these materials keep their emissive (the E60 lit its badges, stitching and screws at night)
const CFG = {
  uaz469: { out: 'models/car_uaz469.glb', yaw: Math.PI / 2, wheelbase: 2.38, tyre: /^u wheel(\.\d+)?$/, glass: /^glass$/ },
  vaz2107: { out: 'models/car_vaz2107.glb', yaw: 0, wheelbase: 2.424, tyre: /^KAMA_E224_/, steer: /^Steering wheel/, glass: /glass/i },
  gaz24: { out: 'models/car_gaz24.glb', yaw: Math.PI / 2, wheelbase: 2.8, tyre: /^Gumi\./, steer: /^Torus\.001/, glass: /^glass1$/ },
  e39: { out: 'models/car_e39.glb', yaw: -Math.PI / 2, wheelbase: 2.83, tyre: /^Object_39\.00\d$/, steer: /^Object_35\.002$/, glass: /^window$/ },
  e60: { out: 'models/car_e60.glb', yaw: -Math.PI / 2, wheelbase: 2.888, tyre: /^WHEEL_LF_RT_Battistrada_0/, glass: /^RearWindow1Mtl/,
    metal: /^(Hub1|Upperarm1|Upperarmb1|Springtop1|Cupper1|W1)Mtl/, glow: /^(Gauges1|LeftDrlHeadlights1)Mtl/, drop: /^RightSetabelt1Mtl/ },
  m3: { out: 'models/car_m3.glb', yaw: Math.PI / 2, wheelbase: 2.761, tyre: /^(tyre_(lf|lr|rr)\.001|tyre_rf\.002)$/, steer: /^int_sw_/,
    glass: /^EXT_(GLASS|HEADLIGHTS_GLASS|TAILLIGHTS_GLASS)\.001$/, clear: 0.2, once: true,
    drop: /^(EXT_LIGHTS_EMISSIVE|INT_DASHBOARD_GLASS|INT_HEADLINER_LIGHT|EXT_MASKS|EXT_HEADLIGHTS_BADGE|GLASS_BADGES|DEFROST_LINES|EXT_BLINKER_REFLECT|EXT_GLASS_ORANGE|INT_GLASS|silvershaft|greycamber|bluecamber|steerred)(\.001)?$/,
    dropNode: /emissive|^ext_black_glass_pattern$|^int_(rear_)?glass_pattern/,
    dull: /^(carpet|Interior plastic|leather|interior plastic 2|gloss black|black|Plastic|Rubber seals|carbon|Lugnuts|EXT_PLASTIC|EXT_BLACK_METAL|INT_(HEADLINER|SEATBELTS|VENTS|SOFT|FLOOR|LEATHER|STITCH|SW_STITCH|METAL_BLACK)|GLASS_PATTERN|ZERO_BLACK|EXT_GRILLE|EXT_RADIATOR)/,
    dark: [/^INT_HEADLINER/, 0.3], flat: /^(INT_(HEADLINER|REAR|SEATBELTS|SW_STITCH|VENTS|SOFT|GLOSS|ZERO|FLOOR|METAL|LEATHER|STITCH)|EXT_(BLACK_METAL|PLASTIC|HEADLIGHTS|TAILLIGHTS_CHROME|TAILLIGHTS_SQUARE\.|TAILLIGHTS_RELIEF\.|PLATE|RADIATOR|CARPAINT|CHROME)|GLASS_PATTERN|CALIPERS_CIRCLES|ZERO_BLACK|red$)/,
    tint: /^EXT_TAILLIGHTS_(SQUARE_RED|RELIEF_RED|GLASS_RED)/,
    atlas: [[/^TYRE/, 1024, 1024, null, 0, 0.82], [/^INT_SYMBOLS(\.001)?$/, 640, 640, '#060606', 0, 0.6], [/^INT_SYMBOLS2$/, 640, 640, '#060606', 0, 0.6], [/^INT_GAUGE$/, 1000, 500, null, 0, 0.6],
      [/^DISC_BRAKE/, 512, 512, null, 1, 0.35], [/^INT_PEDALS$/, 384, 384, null, 0, 0.8], [/^Badges-material$/, 512, 256, '#818181', 1, 0.36], [/^bmw badge exterior$/, 256, 256, null, 0, 0.55],
      [/^bmw emblems$/, 256, 256, null, 0.3, 0.2], [/^shifter pattern$/, 192, 192, '#060606', 0, 0.4], [/^INT_AIRBAG_WARNING$/, 256, 128, null, 0, 0.6], [/^INT_GAUGE_MEANINGS$/, 384, 96, null, 0, 0.6],
      [/^EXT_M3_BADGE/, 384, 96, '#d0d0d0', 1, 0.25], [/^INT_SW_M_BADGE$/, 256, 64, null, 0, 0.4], [/^INT_(SW|AIRBAG)_BADGES$/, 192, 192, null, 0, 0.6]],
    slim: [[/^int_(plastic_smooth_dash|leather$)/, 0.22, 0.0015], [/^int_sw_/, 0.5, 0.002], [/^int_(hard|headliner|plastic|speakers|metal|carpet)/, 0.2, 0.0015], [/^int_/, 0.4, 0.003],
      [/^caliper_(l|r)|^tyre_rf\.006/, 0.12, 0.01], [/^ext_exhaust\.001/, 0.25, 0.004], [/^(Circle_001|tyre_rf\.004)/, 0.4, 0.008], [/^(Circle_006|tyre_rf\.003)/, 0.35, 0.01], [/^(disk_|tyre_rf\.005)/, 0.4, 0.004], [/^tyre_/, 1, 0],
      [/^ext_(carpaint_black|plastic|zero)/, 0.28, 0.0008], [/^ext_(carpaint|exhaust\.002)/, 0.42, 0.0005], [/^ext_glass/, 0.6, 0.0004], [/^ext_/, 0.45, 0.0008]] },
  quattro: { out: 'models/car_quattro.glb', yaw: Math.PI / 2, wheelbase: 2.524, corners: /^(Rubber|Rims)$/, split: /^(Plastic|Metal|Inside_Metal)$/, tyre: /^corner_\d:Rubber$/,
    steer: /^piece_Inside_Metal_(0|17)$/, glass: /^Glass$/, glow: /^$/ },
  impreza: { out: 'models/car_impreza.glb', yaw: Math.PI / 2, wheelbase: 2.52, tyre: /^Wheel\.00\d$/, steer: /^wheel$/, glass: /^glass$/, clear: 0.2,
    drop: /^(driver|notes)$/, dropNode: /^seatbelts/, thin: [/^(Brake Caliper|spring)/, 0.15],
    glow: /^lcd_screen$/, fine: /^(livery|interior|wheel)_base$/ },
  outlander: { out: 'models/car_outlander.glb', yaw: 0, wheelbase: 1.3, tyre: /^STD_(Carcass|TrailBlocks)_(FL|FR|RL|RR)$/, glass: /Optical$/,
    round: /_(FL|FR|RL|RR)$/, steer: /^STD_(Bars|BarEnd|Brake_L|Display|HandGrip|SwitchBracket|SwitchPod|ThrottleArm)/, bars: [[0.18, 0.99, 0], [0.447, -0.894, 0]] },
  niva: { out: 'models/car_niva.glb', yaw: Math.PI / 2, wheelbase: 2.2, tyre: /^wheel_low(\.\d+)?$/, steer: /^steeringwheel_low$/, glass: /^niva_glass$/, clear: 0.3, plain: /^niva_glass$/,
    drop: /^niva_needle$/, fine: /^niva_bodyshell_(base|normal)$/ },
  niva1600: { out: 'models/car_niva1600.glb', yaw: Math.PI / 2, wheelbase: 2.2, owner: true, cutNode: /^Interior_4$/, split: /^Chassi$/, tyre: /^Tire_(14|22|30|38)$/, steer: /^piece_Chassi_22$/,
    glass: /^SP_Glass_window$/, clear: 0.25, glow: /^$/, plain: /^SP_Glass_window$/, even: /^SP_/, plate: [/^Germany_plate/, 'DP-1600'],
    dropNode: /^(Cube\.001_1|Plane_2|Cube\.002_3|Tire_47|Tire\.001_48|Cube_49|Bolt_50|Cylinder_51|Cylinder\.001_52|Cylinder\.002_53|water_tank_64|Box_66|Trunk.*|battare.*|Oil filter.*|Box engin toch_73|Fomka_74|Map_75|Kompas_76|GPS_77|[Bb]eer.*|tent_80|LMP_81|Cube_82|Box\.001_84|Bump Rally.*|Wheel wing_90)$/,
    dull: /^(Dark|Chassi)$/, dark: [/^$/, 1], flat: /^SP_(Bump_steel|Decor_steel|Rubb_window)$/, tint: /^$/,
    atlas: [[/^Tire$/, 900, 900, null, 0, 0.85], [/^material$/, 512, 512, null, 0.9, 0.45], [/^SP_Bump_Plastic$/, 640, 640, null, 0, 0.6], [/^SP_Plastic_Decore$/, 640, 640, null, 0, 0.5],
      [/^SP_Decor_Chrome$/, 512, 512, null, 0.9, 0.3], [/^SP_Light$/, 512, 512, null, 0, 0.2], [/^SB_Plastic_light$/, 384, 384, null, 0.7, 0.3], [/^Germany_plate/, 512, 128, null, 0, 0.5]],
    slim: [[/^Tire_/, 0.12, 0.01], [/^Tire\.001/, 0.1, 0.01], [/^Cube_(16|24|32|40)$/, 0.34, 0.02, true], [/^Bolt/, 0.12, 0.05], [/^Cylinder(_|\.001)/, 0.1, 0.01], [/^Cylinder\.002/, 0.06, 0.02], [/^Text/, 0.04, 0.05],
      [/^Body_55$/, 0.55, 0.0006], [/^Wiper/, 0.12, 0.02, true], [/^Chassi/, 0.3, 0.003]] },
};
const DROP_EXT = ['KHR_materials_transmission', 'KHR_materials_volume', 'KHR_materials_specular', 'KHR_materials_ior', 'KHR_materials_clearcoat'];

await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

// column-major 4×4 helpers
const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const rotY = t => [Math.cos(t), 0, -Math.sin(t), 0, 0, 1, 0, 0, Math.sin(t), 0, Math.cos(t), 0, 0, 0, 0, 1];
const scale = k => [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1];
const trans = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const apply = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
const det3 = m => m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
function normalMat(m) {   // inverse transpose of the upper 3×3, column-major 3×3
  const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10], D = det3(m);
  return [(e * i - f * h) / D, (f * g - d * i) / D, (d * h - e * g) / D, (c * h - b * i) / D, (a * i - c * g) / D, (b * g - a * h) / D, (b * f - c * e) / D, (c * d - a * f) / D, (a * e - b * d) / D];
}
const r3 = v => v.map(x => +x.toFixed(3));
let flippedNormals = 0;   // pieces whose normals were turned to agree with their winding

// the bounds of a node's own mesh (not its children) under the matrix M
function meshBox(n, M) {
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const p of n.getMesh().listPrimitives()) {
    const A = p.getAttribute('POSITION'), a = A.getArray(), s = A.getElementSize();
    for (let i = 0; i < A.getCount(); i++) { const v = apply(M, a[i * s], a[i * s + 1], a[i * s + 2]); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); } }
  }
  return { mn, mx };
}
const union = bs => ({ mn: [0, 1, 2].map(k => Math.min(...bs.map(b => b.mn[k]))), mx: [0, 1, 2].map(k => Math.max(...bs.map(b => b.mx[k]))) });
const under = (n, re) => { for (let p = n; p; p = p.getParentNode()) if (re.test(p.getName() || '')) return p; return null; };

// a fresh copy of the mesh with M baked into its vertices: positions, normals by the inverse transpose; tangents are
// dropped (three.js derives them per pixel) and a mirroring matrix flips the winding so the faces keep facing out
function bakedMesh(doc, mesh, M, dropMaterial) {
  const out = doc.createMesh(mesh.getName()), N = normalMat(M), flip = det3(M) < 0;
  for (const p of mesh.listPrimitives()) {
    if (p.getMode() !== 4 || dropMaterial?.test(p.getMaterial()?.getName() || '')) continue;   // triangles only; the E60 seat belt is intentionally omitted
    const q = doc.createPrimitive().setMaterial(p.getMaterial());
    for (const sem of p.listSemantics()) {
      if (sem === 'TANGENT') continue;
      const A = p.getAttribute(sem).clone(), a = A.getArray().slice(), s = A.getElementSize();
      if (sem === 'POSITION') for (let i = 0; i < A.getCount(); i++) { const v = apply(M, a[i * s], a[i * s + 1], a[i * s + 2]); a[i * s] = v[0]; a[i * s + 1] = v[1]; a[i * s + 2] = v[2]; }
      if (sem === 'NORMAL') for (let i = 0; i < A.getCount(); i++) {
        const x = a[i * s], y = a[i * s + 1], z = a[i * s + 2], nx = N[0] * x + N[3] * y + N[6] * z, ny = N[1] * x + N[4] * y + N[7] * z, nz = N[2] * x + N[5] * y + N[8] * z, l = Math.hypot(nx, ny, nz) || 1;
        a[i * s] = nx / l; a[i * s + 1] = ny / l; a[i * s + 2] = nz / l;
      }
      A.setArray(a); q.setAttribute(sem, A);
    }
    const I = p.getIndices();
    let idx = I ? Array.from(I.getArray()) : Array.from({ length: p.getAttribute('POSITION').getCount() }, (_, i) => i);
    if (flip) for (let i = 0; i + 2 < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    // normals against the winding (a mirrored copy whose normals were never recalculated: the Volga's right rear door
    // shone grey): three.js lights a double-sided face with the normal turned to the viewer, so they must agree
    const P = q.getAttribute('POSITION')?.getArray(), Nn = q.getAttribute('NORMAL');
    if (P && Nn) {
      const nn = Nn.getArray(); let agree = 0;
      for (let i = 0; i + 2 < idx.length; i += 3) {
        const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        agree += (uy * vz - uz * vy) * (nn[a] + nn[b] + nn[c]) + (uz * vx - ux * vz) * (nn[a + 1] + nn[b + 1] + nn[c + 1]) + (ux * vy - uy * vx) * (nn[a + 2] + nn[b + 2] + nn[c + 2]);
      }
      if (agree < 0) { for (let i = 0; i < nn.length; i++) nn[i] = -nn[i]; Nn.setArray(nn); flippedNormals++; }
    }
    const n = p.getAttribute('POSITION').getCount();
    q.setIndices(doc.createAccessor().setType('SCALAR').setArray(n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)));
    out.addPrimitive(q);
  }
  return out;
}

// the axis of a ring (the steering wheel): the direction of least spread of its vertices (Jacobi on the covariance)
function ringAxis(pts) {
  const c = [0, 0, 0]; for (const p of pts) for (let k = 0; k < 3; k++) c[k] += p[k] / pts.length;
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of pts) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += (p[i] - c[i]) * (p[j] - c[j]);
  const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 50; it++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
    if (Math.abs(C[p][q]) < 1e-12) continue;
    const th = 0.5 * Math.atan2(2 * C[p][q], C[q][q] - C[p][p]), cs = Math.cos(th), sn = Math.sin(th);
    for (let k = 0; k < 3; k++) { const a = C[k][p], b = C[k][q]; C[k][p] = cs * a - sn * b; C[k][q] = sn * a + cs * b; }
    for (let k = 0; k < 3; k++) { const a = C[p][k], b = C[q][k]; C[p][k] = cs * a - sn * b; C[q][k] = sn * a + cs * b; }
    for (let k = 0; k < 3; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = cs * a - sn * b; V[k][q] = sn * a + cs * b; }
  }
  const j = [0, 1, 2].sort((a, b) => C[a][a] - C[b][b])[0], ax = [V[0][j], V[1][j], V[2][j]];
  return ax[0] < 0 ? ax.map(v => -v) : ax;   // pointing forward, from the driver to the dashboard
}

/* a mesh of a merged source cut apart: the triangles of each primitive whose material matches go, piece by piece (what
   shares a vertex position is one piece), into new nodes beside the old one — `corners` gathers the pieces into the four
   corners of the car, `split` leaves each to itself */
function cut(doc, meshNodes, cfg) {
  for (const n of meshNodes) for (const p of [...n.getMesh().listPrimitives()]) {
    const mat = p.getMaterial()?.getName() || '', corner = cfg.corners?.test(mat);
    if (!corner && !cfg.split?.test(mat)) continue;
    const A = p.getAttribute('POSITION').getArray(), idx = p.getIndices() ? p.getIndices().getArray() : Uint32Array.from({ length: A.length / 3 }, (_, i) => i);
    const at = new Map(), up = [], find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    const weld = i => { const k = [0, 1, 2].map(j => Math.round(A[i * 3 + j] * 1e4)).join(); let w = at.get(k); if (w === undefined) { at.set(k, w = up.length); up.push(w); } return w; };
    const w = Array.from(idx, weld);
    for (let i = 0; i < w.length; i += 3) { up[find(w[i + 1])] = find(w[i]); up[find(w[i + 2])] = find(w[i]); }
    const pieces = new Map(), W = n.getWorldMatrix();
    for (let i = 0; i < w.length; i += 3) { const r = find(w[i]); if (!pieces.has(r)) pieces.set(r, []); pieces.get(r).push(idx[i], idx[i + 1], idx[i + 2]); }
    const out = new Map(); let k = 0;
    for (const tri of pieces.values()) {
      let name = `piece_${mat}_${k++}`;
      if (corner) { let x = 0, z = 0; for (const i of tri) { const v = apply(W, A[i * 3], A[i * 3 + 1], A[i * 3 + 2]); x += v[0]; z += v[2]; } name = `corner_${(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)}:${mat}`; }
      if (!out.has(name)) out.set(name, []); for (const i of tri) out.get(name).push(i);
    }
    for (const [name, tri] of out) {
      const used = [...new Set(tri)], to = new Map(used.map((v, i) => [v, i])), q = doc.createPrimitive().setMaterial(p.getMaterial());
      for (const sem of p.listSemantics()) {
        const B = p.getAttribute(sem), b = B.getArray(), s = B.getElementSize(), c = new b.constructor(used.length * s);
        used.forEach((v, i) => { for (let j = 0; j < s; j++) c[i * s + j] = b[v * s + j]; });
        q.setAttribute(sem, doc.createAccessor().setType(B.getType()).setNormalized(B.getNormalized()).setArray(c));
      }
      q.setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from(tri, v => to.get(v))));
      const node = doc.createNode(name).setMatrix(n.getMatrix()).setMesh(doc.createMesh(name).addPrimitive(q)), dad = n.getParentNode();
      (dad || n.listParents().find(o => o.propertyType === 'Scene')).addChild(node);
    }
    n.getMesh().removePrimitive(p);
  }
}

const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);   // sRGB → linear
const pixels = async (t, back) => {   // the picture of a texture without its transparency: over the colour back, or its colours as they are
  const im = sharp(Buffer.from(t.getImage())).toColourspace('srgb');
  const { data, info } = await (back ? im.flatten({ background: back }) : im.removeAlpha()).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, im: () => sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }) };
};
const dropMaps = p => { for (const sem of p.listSemantics()) if (/^(TEXCOORD|TANGENT|COLOR)/.test(sem)) p.setAttribute(sem, null); };

/* a source of many small materials: the pictures of one even colour become that colour, the metals without a colour
   plain lacquer, the rest go into one atlas (cfg.dull, flat, tint, atlas) */
async function fewMaterials(doc, prims, cfg) {
  const of = new Map(); for (const p of prims) { const m = p.getMaterial(); if (!of.has(m)) of.set(m, []); of.get(m).push(p); }
  const cells = [];
  for (const [m, list] of of) {
    const name = m.getName(), t = m.getBaseColorTexture(), cell = cfg.atlas.find(c => c[0].test(name)), flat = cfg.flat.test(name), tint = cfg.tint.test(name);
    if (t && cell) { for (const p of list) cells.push({ cell, t, p }); continue; }
    if (t && (flat || tint || cfg.glass.test(name))) {
      const px = await pixels(t, tint || m.getAlphaMode() !== 'BLEND' ? null : '#000'), c = [0, 0, 0]; let n = 0;
      for (const p of list) { const u = p.getAttribute('TEXCOORD_0').getArray(); for (let i = 0; i < u.length; i += 2, n++) { const at = (Math.min(px.h - 1, Math.floor((u[i + 1] - Math.floor(u[i + 1])) * px.h)) * px.w + Math.min(px.w - 1, Math.floor((u[i] - Math.floor(u[i])) * px.w))) * 3; for (let k = 0; k < 3; k++) c[k] += lin(px.data[at + k] / 255); } }
      const a = tint ? (await sharp(Buffer.from(t.getImage())).ensureAlpha().stats()).channels[3].mean / 255 : 1;
      m.setBaseColorTexture(null).setBaseColorFactor([...c.map(v => v / n), a]).setAlphaMode(tint || cfg.glass.test(name) ? 'BLEND' : 'OPAQUE');
    }
    if (!m.getBaseColorTexture()) for (const p of list) dropMaps(p);
    if (cfg.dark[0].test(name)) m.setBaseColorFactor(m.getBaseColorFactor().map((v, k) => (k < 3 ? v * cfg.dark[1] : v)));
    if (cfg.dull.test(name)) m.setMetallicFactor(0).setRoughnessFactor(Math.max(0.08, m.getRoughnessFactor()));
  }
  // the atlas: each cell, the largest first, into the highest free place, with a border of its own edge so that the
  // smaller mips do not bleed
  const SIZE = 2048, PAD = 6, base = [], mr = [], put = new Map(), kinds = [...new Set(cells.map(c => c.cell))].sort((a, b) => b[1] * b[2] - a[1] * a[2]);
  let free = [[0, 0, SIZE, SIZE]];
  for (const c of kinds) {
    const [re, w, h, back, metal, rough] = c, W = w + 2 * PAD, H = h + 2 * PAD, f = free.filter(f => f[2] >= W && f[3] >= H).sort((a, b) => a[1] - b[1] || a[0] - b[0])[0];
    if (!f) throw new Error(`no room in the atlas for ${re}`);
    const [x, y] = f;
    free = free.flatMap(r => x >= r[0] + r[2] || x + W <= r[0] || y >= r[1] + r[3] || y + H <= r[1] ? [r] : [
      [r[0], r[1], x - r[0], r[3]], [x + W, r[1], r[0] + r[2] - x - W, r[3]], [r[0], r[1], r[2], y - r[1]], [r[0], y + H, r[2], r[1] + r[3] - y - H]].filter(q => q[2] > 0 && q[3] > 0));
    // uv a little past the edge of the picture: its edge drawn on
    let o = 0; for (const q of cells) if (q.cell === c) for (const v of q.p.getAttribute('TEXCOORD_0').getArray()) o = Math.max(o, -v, v - 1);
    o = Math.min(0.2, o); put.set(c, [x + PAD, y + PAD, w, h, o]);
    const px = await pixels(cells.find(q => q.cell === c).t, back), ex = Math.round(o * px.w), ey = Math.round(o * px.h);
    const wide = sharp(await px.im().extend({ top: ey, bottom: ey, left: ex, right: ex, extendWith: 'copy' }).png().toBuffer());
    base.push({ input: await wide.resize(w, h, { fit: 'fill' }).extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer(), left: x, top: y });
    mr.push({ input: { create: { width: W, height: H, channels: 3, background: { r: 255, g: Math.round(rough * 255), b: Math.round(metal * 255) } } }, left: x, top: y });
  }
  const blank = background => sharp({ create: { width: SIZE, height: SIZE, channels: 3, background } });
  const whole = await blank({ r: 255, g: 160, b: 0 }).composite(mr).png().toBuffer();
  const mat = doc.createMaterial('atlas').setDoubleSided(true).setMetallicFactor(1).setRoughnessFactor(1)
    .setBaseColorTexture(doc.createTexture('atlas_base').setMimeType('image/png').setImage(await blank('#060606').composite(base).png().toBuffer()))
    .setMetallicRoughnessTexture(doc.createTexture('atlas_mr').setMimeType('image/png').setImage(await sharp(whole).resize(512, 512, { kernel: 'nearest' }).png().toBuffer()));
  for (const { cell, p } of cells) {
    const [x, y, w, h, o] = put.get(cell), at = v => Math.min(1, Math.max(0, (v + o) / (1 + 2 * o))), A = p.getAttribute('TEXCOORD_0').clone(), a = Float32Array.from(A.getArray());
    for (let i = 0; i < a.length; i += 2) { a[i] = (x + at(a[i]) * w) / SIZE; a[i + 1] = (y + at(a[i + 1]) * h) / SIZE; }
    dropMaps(p); p.setAttribute('TEXCOORD_0', A.setArray(a)).setMaterial(mat);
  }
}
// a Latvian number plate, 520 × 112 mm
const plate = text => `<svg xmlns="http://www.w3.org/2000/svg" width="1040" height="224"><rect width="1040" height="224" rx="20" fill="#15171a"/><rect x="8" y="8" width="1024" height="208" rx="14" fill="#e9ebe8"/><path d="M22 8h72v208H22a14 14 0 0 1-14-14V22A14 14 0 0 1 22 8z" fill="#1c3f94"/>
  <circle cx="51" cy="72" r="24" fill="none" stroke="#f2cf2b" stroke-width="7" stroke-dasharray="6 6.6"/><g font-family="DejaVu Sans, Liberation Sans, Arial" font-weight="bold" text-anchor="middle"><text x="51" y="190" font-size="48" fill="#fff">LV</text><text x="568" y="176" font-size="172" fill="#15171a" textLength="850" lengthAdjust="spacingAndGlyphs">${text}</text></g></svg>`;
// a piece simplified to a share of its triangles, the edges it breaks chosen by the shape and by the shading
function slim(p, share, error) {
  weldPrimitive(p); const n = p.getIndices().getCount(); if (share >= 1 || n < 600) return;
  const P = Float32Array.from(p.getAttribute('POSITION').getArray()), N = Float32Array.from(p.getAttribute('NORMAL').getArray());
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(p.getIndices().getArray()), P, 3, N, 3, [0.5, 0.5, 0.5], null, Math.floor(n * share / 3) * 3, error, []);
  p.setIndices(p.getIndices().clone().setArray(idx)); compactPrimitive(p); return idx.length / 3;
}

// a piece of hard edges (the blocks of a tread, a wiper: every facet has corners of its own, which the simplifier above
// leaves alone): the corners of a place made one, the facets that remain shaded flat
function slimHard(p, share, error) {
  const A = p.getAttribute('POSITION').getArray(), I = p.getIndices().getArray(), at = new Map(), first = [], one = Uint32Array.from(I, i => { const k = `${Math.round(A[3 * i] * 1e4)},${Math.round(A[3 * i + 1] * 1e4)},${Math.round(A[3 * i + 2] * 1e4)}`; if (!at.has(k)) { at.set(k, first.length); first.push(i); } return at.get(k); });
  const [idx] = MeshoptSimplifier.simplify(one, Float32Array.from(first.flatMap(i => [A[3 * i], A[3 * i + 1], A[3 * i + 2]])), 3, Math.floor(I.length * share / 3) * 3, error, []);
  const from = Array.from(idx, i => first[i]), N = new Float32Array(3 * from.length);
  for (const sem of p.listSemantics()) if (sem !== 'NORMAL') { const B = p.getAttribute(sem), b = B.getArray(), n = B.getElementSize(), c = new b.constructor(from.length * n); from.forEach((v, i) => { for (let j = 0; j < n; j++) c[i * n + j] = b[v * n + j]; }); p.setAttribute(sem, B.clone().setArray(c)); }
  const P = p.getAttribute('POSITION').getArray();
  for (let i = 0; i < N.length; i += 9) {
    const u = [0, 1, 2].map(k => P[i + 3 + k] - P[i + k]), v = [0, 1, 2].map(k => P[i + 6 + k] - P[i + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (let j = 0; j < 9; j++) N[i + j] = n[j % 3] / l;
  }
  p.setAttribute('NORMAL', p.getAttribute('NORMAL').clone().setArray(N)).setIndices(p.getIndices().clone().setArray(Uint32Array.from(from, (_, i) => i))); return idx.length / 3;
}

async function build(name) {
  flippedNormals = 0;
  const cfg = CFG[name], src = `${srcDir}/${name}/scene.`, doc = await io.read(src + (fs.existsSync(src + 'glb') ? 'glb' : 'gltf')), root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  if (cfg.owner) for (const n of root.listNodes()) if (/^Object_\d+$/.test(n.getName())) n.setName(n.getParentNode().getName());
  if (cfg.corners || cfg.split) cut(doc, root.listNodes().filter(n => n.getMesh() && listScene(n) === scene && !(cfg.cutNode && !cfg.cutNode.test(n.getName()))), cfg);
  if (cfg.thin) for (const n of root.listNodes()) if (n.getMesh() && under(n, cfg.thin[0])) for (const p of n.getMesh().listPrimitives()) { weldPrimitive(p); simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: cfg.thin[1], error: 0.02 }); }
  const meshNodes = root.listNodes().filter(n => n.getMesh() && listScene(n) === scene && !(cfg.dropNode && under(n, cfg.dropNode)) && n.getMesh().listPrimitives().some(p => p.getMode() === 4 && !cfg.drop?.test(p.getMaterial()?.getName() || '')));

  if (cfg.once) {   // the same piece twice in one place
    const seen = new Set();
    for (const n of [...meshNodes]) {
      const b = meshBox(n, n.getWorldMatrix()), k = [...b.mn, ...b.mx].map(v => v.toFixed(4)).join() + n.getMesh().listPrimitives().map(p => p.getIndices().getCount() + p.getMaterial().getName()).join();
      if (seen.has(k)) meshNodes.splice(meshNodes.indexOf(n), 1); seen.add(k);
    }
  }
  for (const m of root.listMaterials()) {
    if (cfg.even?.test(m.getName())) {
      m.setNormalTexture(null); const t = m.getMetallicRoughnessTexture(); if (t) m.getMetallicRoughnessTextureInfo().setTexCoord(0);
      if (t && cfg.flat.test(m.getName())) { const c = (await sharp(Buffer.from(t.getImage())).toColourspace('srgb').stats()).channels; m.setMetallicRoughnessTexture(null).setRoughnessFactor(c[1].mean / 255).setMetallicFactor(c[2].mean / 255); }
    }
    if (cfg.plate?.[0].test(m.getName())) m.getBaseColorTexture().setImage(await sharp(Buffer.from(plate(cfg.plate[1]))).png().toBuffer()).setMimeType('image/png');
  }
  if (cfg.atlas) await fewMaterials(doc, meshNodes.flatMap(n => n.getMesh().listPrimitives()), cfg);
  if (cfg.slim) for (const n of meshNodes) { const s = cfg.slim.find(s => s[0].test(n.getName())); if (s) for (const p of n.getMesh().listPrimitives()) { const was = p.getIndices().getCount() / 3, now = (s[3] ? slimHard : slim)(p, s[1], s[2]); if (process.env.DEBUG && now) console.log('slim', n.getName().padEnd(34), was, '→', now, (now / was).toFixed(2), 'of', s[1]); } }

  // 1. the turn to the city's axes, then the scale from the wheelbase measured between the tyres
  const R = rotY(cfg.yaw);
  const tyreRoots = [...new Set(meshNodes.map(n => under(n, cfg.tyre)).filter(Boolean))];
  const tyreBox = t => union(meshNodes.filter(n => under(n, cfg.tyre) === t).map(n => meshBox(n, mul(R, n.getWorldMatrix()))));
  let tyres = tyreRoots.map(t => ({ t, b: tyreBox(t) })).sort((a, b) => (a.b.mn[1] + a.b.mx[1]) - (b.b.mn[1] + b.b.mx[1])).slice(0, 4);
  if (tyres.length !== 4) throw new Error(`${name}: ${tyres.length} tyres found`);
  const cx = t => (t.b.mn[0] + t.b.mx[0]) / 2, srcBase = Math.abs(Math.max(...tyres.map(cx)) - Math.min(...tyres.map(cx)));
  const k = cfg.wheelbase / srcBase, RS = mul(scale(k), R);
  // 2. the origin: middle of the four hubs in x and z, the bottom of the tyres at y = 0
  tyres = tyres.map(({ t }) => ({ t, b: union(meshNodes.filter(n => under(n, cfg.tyre) === t).map(n => meshBox(n, mul(RS, n.getWorldMatrix())))) }));
  const hubs0 = tyres.map(({ b }) => b.mn.map((v, i) => (v + b.mx[i]) / 2));
  const o = [hubs0.reduce((s, h) => s + h[0], 0) / 4, Math.min(...tyres.map(({ b }) => b.mn[1])), hubs0.reduce((s, h) => s + h[2], 0) / 4];
  const F = mul(trans(-o[0], -o[1], -o[2]), RS);
  const wheels = tyres.map(({ t, b }) => {
    const mn = [b.mn[0] - o[0], b.mn[1] - o[1], b.mn[2] - o[2]], mx = [b.mx[0] - o[0], b.mx[1] - o[1], b.mx[2] - o[2]], hub = mn.map((v, i) => (v + mx[i]) / 2);
    return { t, mn, mx, hub, r: Math.max(mx[0] - mn[0], mx[1] - mn[1]) / 2, name: 'wheel_' + (hub[0] > 0 ? 'f' : 'r') + (hub[2] < 0 ? 'l' : 'r') };
  });
  if (new Set(wheels.map(w => w.name)).size !== 4) throw new Error(`${name}: the tyres do not sit at four corners: ${wheels.map(w => r3(w.hub))}`);

  // 3. sort the pieces: a piece lying inside a tyre's disc and centred on its hub turns with it (rim, cap, brake disc)
  const inWheel = (b, w, off) => {
    const c = b.mn.map((v, i) => (v + b.mx[i]) / 2), tol = w.r * 0.06;
    return b.mn[0] > w.mn[0] - tol && b.mx[0] < w.mx[0] + tol && b.mn[1] > w.mn[1] - tol && b.mx[1] < w.mx[1] + tol &&
      b.mn[2] > w.mn[2] - 0.06 && b.mx[2] < w.mx[2] + 0.06 && (off || Math.hypot(c[0] - w.hub[0], c[1] - w.hub[1]) < w.r * 0.15);
  };
  const groups = { body: [], steer: [] }; for (const w of wheels) groups[w.name] = [];
  for (const n of meshNodes) {
    const W = mul(F, n.getWorldMatrix()), b = meshBox(n, W), w = wheels.find(w => inWheel(b, w, cfg.round && under(n, cfg.round)));
    groups[w ? w.name : cfg.steer && under(n, cfg.steer) ? 'steer' : 'body'].push({ n, W, b });
  }
  // the steering wheel: its ring (cfg.steer) and whatever lies within the ring's box around its hub (spokes, horn pad)
  if (groups.steer.length && !cfg.bars) {
    const rb = union(groups.steer.map(g => g.b)), rc = rb.mn.map((v, i) => (v + rb.mx[i]) / 2), rr = Math.max(...rb.mx.map((v, i) => v - rb.mn[i])) / 2;
    groups.body = groups.body.filter(g => {
      const c = g.b.mn.map((v, i) => (v + g.b.mx[i]) / 2), inside = g.b.mn.every((v, i) => v > rb.mn[i] - 0.01) && g.b.mx.every((v, i) => v < rb.mx[i] + 0.01);
      if (inside && Math.hypot(c[0] - rc[0], c[1] - rc[1], c[2] - rc[2]) < rr * 0.35) { groups.steer.push(g); return false; }
      return true;
    });
  }
  if (process.env.DEBUG) for (const [g, l] of Object.entries(groups)) for (const { n, b } of l) console.log(g.padEnd(9), (under(n, /./)?.getName() || '').padEnd(22), (n.getParentNode()?.getName() || '').padEnd(22), 'c', r3(b.mn.map((v, i) => (v + b.mx[i]) / 2)), 's', r3(b.mx.map((v, i) => v - b.mn[i])), n.getMesh().listPrimitives().map(p => p.getMaterial()?.getName()).join('+'));
  // the steering wheel's hub and axis
  let steer = null;
  if (groups.steer.length) {
    const pts = [];
    for (const { n, W } of groups.steer) for (const p of n.getMesh().listPrimitives()) { const A = p.getAttribute('POSITION'), a = A.getArray(), s = A.getElementSize(); for (let i = 0; i < A.getCount(); i++) pts.push(apply(W, a[i * s], a[i * s + 1], a[i * s + 2])); }
    const b = union(groups.steer.map(g => g.b));
    steer = cfg.bars ? { hub: cfg.bars[0], axis: cfg.bars[1] } : { hub: b.mn.map((v, i) => (v + b.mx[i]) / 2), axis: ringAxis(pts) };
  }

  // 4. the new tree: car > body | wheel_* | steer > the baked pieces
  const car = doc.createNode('car'), fresh = doc.createScene('').addChild(car);   // an unnamed scene: getObjectByName('car') finds the node
  for (const [g, list] of Object.entries(groups)) {
    if (!list.length) continue;
    const pivot = g === 'body' ? [0, 0, 0] : g === 'steer' ? steer.hub : wheels.find(w => w.name === g).hub;
    const node = doc.createNode(g).setTranslation(pivot); car.addChild(node);
    for (const { n, W } of list) node.addChild(doc.createNode('').setMesh(bakedMesh(doc, n.getMesh(), mul(trans(-pivot[0], -pivot[1], -pivot[2]), W), cfg.drop)));
  }
  root.setDefaultScene(fresh);
  for (const s of root.listScenes()) if (s !== fresh) s.dispose();
  for (const a of root.listAnimations()) a.dispose();
  for (const s of root.listSkins()) s.dispose();
  for (const n of root.listNodes()) if (listScene(n) !== fresh) n.dispose();

  // 5. materials: no transmission (an extra render of the whole scene), no specular; the glass is plain alpha blend
  for (const m of root.listMaterials()) {
    for (const e of DROP_EXT) m.setExtension(e, null);
    if (cfg.metal?.test(m.getName())) m.setBaseColorFactor([0.16, 0.16, 0.17, 1]).setMetallicFactor(0.7).setRoughnessFactor(0.45);
    if (cfg.glow && !cfg.glow.test(m.getName())) m.setEmissiveFactor([0, 0, 0]).setEmissiveTexture(null);
    if (cfg.plain) { m.setDoubleSided(true); if (cfg.plain.test(m.getName())) m.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null); }
    if (cfg.glass.test(m.getName())) {
      const c = m.getBaseColorFactor();
      m.setAlphaMode('BLEND').setBaseColorFactor([Math.min(c[0], 0.12), Math.min(c[1], 0.14), Math.min(c[2], 0.15), cfg.clear || Math.max(0.35, Math.min(c[3], 0.55))]).setMetallicFactor(0).setRoughnessFactor(0.05).setDoubleSided(true);
    }
  }
  for (const e of root.listExtensionsUsed()) if (DROP_EXT.includes(e.extensionName) || e.extensionName === 'KHR_lights_punctual') e.dispose();

  if (PAINT[name]?.wash) await washPaint(doc, PAINT[name]);

  // 6. merge: untextured materials into a palette, then the pieces of each group into one mesh per material
  await doc.transform(prune(), dedup(), palette({ min: 3 }), join({ keepNamed: false }), prune(), dedup());
  for (const m of root.listMaterials()) for (const [slot, t] of [['base', m.getBaseColorTexture()], ['normal', m.getNormalTexture()], ['mr', m.getMetallicRoughnessTexture()], ['occ', m.getOcclusionTexture()], ['emissive', m.getEmissiveTexture()]])
    if (t && !t.getName().endsWith('_pal')) t.setName(/^Palette/i.test(m.getName()) ? m.getName() + '_pal' : (m.getName() || 'mat') + '_' + slot);
  const big = cfg.fine ? 1024 : 2048;
  await doc.transform(
    ...(cfg.fine ? [textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [2048, 2048], pattern: cfg.fine, quality: 86 })] : []),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [big, big], pattern: cfg.fine ? new RegExp(`^(?!${cfg.fine.source.slice(1)}).*_(base|normal)$`) : /_(base|normal)$/, quality: 86 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [big / 2, big / 2], pattern: /_(mr|occ|emissive)$/, quality: 86 }),
    prune(), dedup(),
  );
  if (cfg.plain) { for (const m of root.listMaterials()) if (!m.getNormalTexture()) m.setOcclusionTexture(null); await doc.transform(prune()); }   // its relief was even and went: the shade alone would be one program more
  if (PAINT[name]) await markPaint(doc, PAINT[name]);

  // 7. the measurements for the driving code
  const all = union(Object.values(groups).flat().map(g => g.b));
  const hub = Object.fromEntries(wheels.map(w => [w.name.slice(6), r3(w.hub)]));
  const ext = {
    length: +(all.mx[0] - all.mn[0]).toFixed(3), width: +(all.mx[2] - all.mn[2]).toFixed(3), height: +(all.mx[1] - all.mn[1]).toFixed(3),
    box: { min: r3(all.mn), max: r3(all.mx) }, wheelbase: cfg.wheelbase, track: +((hub.fr[2] - hub.fl[2] + hub.rr[2] - hub.rl[2]) / 2).toFixed(3),
    wheelR: +(wheels.reduce((s, w) => s + w.r, 0) / 4).toFixed(3), hubs: hub,
  };
  if (steer) { ext.steerHub = r3(steer.hub); ext.steerAxis = r3(steer.axis); }
  car.setExtras(ext);

  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(cfg.out, doc);
  let tris = 0, calls = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { calls++; tris += (p.getIndices()?.getCount() || 0) / 3; }
  const tex = root.listTextures().map(t => (t.getSize() || []).join('×'));
  console.log(`${name}: ${cfg.out} ${(fs.statSync(cfg.out).size / 1048576).toFixed(2)} MB, ${tris} tris, ${calls} primitives, ${root.listMaterials().length} materials, textures ${tex.join(' ')}, scale ${k.toFixed(4)}, normals turned on ${flippedNormals} pieces`);
  console.log('   ', JSON.stringify(ext), Object.fromEntries(Object.entries(groups).map(([g, l]) => [g, l.length])));
}
function listScene(n) { let p = n; while (p.getParentNode()) p = p.getParentNode(); return p.listParents().find(x => x.propertyType === 'Scene'); }

for (const name of which === 'all' ? Object.keys(CFG) : [which]) await build(name);

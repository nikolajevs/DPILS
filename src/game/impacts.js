import * as THREE from 'three';
import { AREAS, buildingAt, onRoad, waterAt } from '../world/data.js';
import { parkingPaved } from '../landmarks/parking.js';
import { pip } from '../core/util.js';
import { walkH } from '../world/walkgrid.js';
import { LIGHTDIR, U, camera, scene } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';
import { carAt } from '../world/car-hit.js';
import { THRU, WEAPONS, bulletAt, bulletDir, bulletDrop, bulletSpeed, flightDist, flightTime } from '../../server/combat.mjs';
import { domeCross, domeHit } from './siege.js';
import { carGlassEvents, passCarGlass } from './car-glass.js';
import { rideAt, ridePast } from './ride-shot.mjs';
import { clearGlass, glassEvents, glassHit, glassSamples, onSpray, passGlass, tickGlass } from './glass.js';
import { pageFences } from '../world/fence-index.js';
import { markPool } from './marks.js';
import { groundH } from '../fortress/ground-height.js';
import { shellNormal } from '../world/vidzemes-tunnel.mjs';

/* ---------- realistic shots: flying tracers, bullet marks, dust, sparks, shells ----------
   The game (mp.js) knows where every bullet stops: a wall, the ground or a body. This module draws the consequences.
   A tracer is a short bright streak that really flies at the weapon's muzzle velocity, braked by the same drag
   (flightDist: the server's v(t) = v0/(1+k·v0·t), slower after a punched wall) along the same falling arc (bulletAt: gravity sinks
   the bullet ½·g·t(s)², ~1.23 m at 400 m with the sniper), so the streak and the hit arrive together; the server's 'bhit' cuts it short at a body;
   when its head reaches the end of the path, the mark appears: a bullet hole on the surface, a puff of dust, sparks
   off stone, a wisp of smoke. The hole is oriented by the true surface normal (the nearest wall edge of the building
   outline, the slope of the terrain), so it lies on the wall instead of floating in front of it. Marks live half a
   minute and fade; the pools are capped so a long firefight cannot grow without bound.
   The fences are the server's own index (src/world/fence-shots.mjs): a bullet stopped by concrete, brick or stone
   leaves its mark on the face with grey or red dust; one through profiled sheet or close boards leaves a hole in each
   face as the streak passes, sparks or splinters thrown out of the back, and flies on.
   What a bullet throws up is the stuff it struck (FX): asphalt chips and grey dust, clods of earth, plaster, red brick
   dust, splinters, sparks off steel. A wall punched through breaks out on its far side; a glancing bullet leaves a
   streak of sparks and whines away (onRico); behind a body hit close to a wall there is a spatter on the wall. */

const V = new THREE.Vector3(), V2 = new THREE.Vector3();

/* ---------- textures, drawn once on a canvas ---------- */
function canvasTex(size, ...draws) {   // several pictures: side by side
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = size * draws.length; c.height = size;
  draws.forEach((draw, i) => { g.setTransform(1, 0, 0, 1, i * size, 0); draw(g, size); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const HOLE = 0, PIERCE = 1, CLOD = 2, SPLAT = 3, SCRATCH = 4;   // the pictures of the marks
function drawHole(g, s) {   // a dark punched hole with a rim of dust and short cracks
  const c = s / 2;
  let r = g.createRadialGradient(c, c, 0, c, c, 26);
  r.addColorStop(0, 'rgba(200,195,185,0.5)'); r.addColorStop(0.45, 'rgba(160,155,145,0.28)'); r.addColorStop(1, 'rgba(160,155,145,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(15,14,12,0.75)'; g.lineWidth = 1.4;
  for (let i = 0; i < 8; i++) { const a = Math.random() * 6.283, l = 10 + Math.random() * 14; g.beginPath(); g.moveTo(c + Math.cos(a) * 5, c + Math.sin(a) * 5); g.lineTo(c + Math.cos(a + (Math.random() - 0.5) * 0.5) * l, c + Math.sin(a + (Math.random() - 0.5) * 0.5) * l); g.stroke(); }
  r = g.createRadialGradient(c, c, 0, c, c, 11);
  r.addColorStop(0, 'rgba(8,8,8,1)'); r.addColorStop(0.6, 'rgba(14,13,12,0.95)'); r.addColorStop(1, 'rgba(20,18,16,0)');
  g.fillStyle = r; g.beginPath(); g.arc(c, c, 11, 0, 6.283); g.fill();
}
function drawPierce(g, s) {   // a hole through sheet steel or a board: a dark core, a crisp ring of bare metal or crushed wood, torn lips
  const c = s / 2;
  g.fillStyle = 'rgba(232,229,222,0.85)';
  for (let i = 0; i < 7; i++) {   // the lips, torn outwards
    const a = (i + Math.random() * 0.6) / 7 * 6.283, l = 12 + Math.random() * 7;
    g.beginPath(); g.moveTo(c + Math.cos(a - 0.38) * 8, c + Math.sin(a - 0.38) * 8); g.lineTo(c + Math.cos(a) * l, c + Math.sin(a) * l); g.lineTo(c + Math.cos(a + 0.38) * 8, c + Math.sin(a + 0.38) * 8); g.fill();
  }
  let r = g.createRadialGradient(c, c, 7, c, c, 15);
  r.addColorStop(0, 'rgba(240,238,232,0.95)'); r.addColorStop(0.55, 'rgba(226,223,216,0.6)'); r.addColorStop(1, 'rgba(226,223,216,0)');
  g.fillStyle = r; g.beginPath(); g.arc(c, c, 15, 0, 6.283); g.fill();
  r = g.createRadialGradient(c, c, 0, c, c, 9);
  r.addColorStop(0, 'rgba(5,5,5,1)'); r.addColorStop(0.75, 'rgba(10,10,10,1)'); r.addColorStop(1, 'rgba(20,18,16,0)');
  g.fillStyle = r; g.beginPath(); g.arc(c, c, 9, 0, 6.283); g.fill();
}
function drawClod(g, s) {   // a pit in the ground: a soft dark middle, crumbs of earth thrown round it
  const c = s / 2, r = g.createRadialGradient(c, c, 0, c, c, 22);
  r.addColorStop(0, 'rgba(70,64,56,0.95)'); r.addColorStop(0.4, 'rgba(110,102,92,0.75)'); r.addColorStop(1, 'rgba(150,142,130,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, l = 8 + Math.random() * 20, v = 70 + Math.random() * 90 | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 14},${0.3 + Math.random() * 0.5})`; g.beginPath(); g.arc(c + Math.cos(a) * l, c + Math.sin(a) * l, 0.6 + Math.random() * 1.6, 0, 6.283); g.fill(); }
}
function drawSplat(g, s) {   // a few drops and their runs
  const c = s / 2;
  for (let i = 0; i < 26; i++) { const a = Math.random() * 6.283, l = Math.random() ** 1.6 * 27, q = 0.8 + Math.random() * 3.2 * (1 - l / 34); g.fillStyle = `rgba(255,255,255,${0.55 + Math.random() * 0.4})`; g.beginPath(); g.ellipse(c + Math.cos(a) * l, c + Math.sin(a) * l, q * (1 + l / 18), q, a, 0, 6.283); g.fill(); }
}
function drawScratch(g, s) {   // the cut of a knife: a thin bright line between two dark lips, thinning to its ends
  const c = s / 2;
  for (const [w, v, a] of [[5, 24, 0.55], [2.2, 215, 0.95]]) {
    g.fillStyle = `rgba(${v},${v - 3},${v - 9},${a})`; g.beginPath(); g.moveTo(4, c + 2);
    g.quadraticCurveTo(c, c - w - 1, s - 4, c - 2); g.quadraticCurveTo(c, c + w - 1, 4, c + 2); g.fill();
  }
}
let TEX_PUFF = null;
function puffTex() {   // a soft round blob: dust, smoke, sparks
  if (TEX_PUFF) return TEX_PUFF;
  TEX_PUFF = canvasTex(32, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
  return TEX_PUFF;
}
/* ---------- bullet marks ---------- */
const DECAL_LIFE = 30, HOLES = markPool(canvasTex(64, drawHole, drawPierce, drawClod, drawSplat, drawScratch), 180, -2, { cells: 5 });
// cell: the hole of a wall, or one through sheet and boards
const addDecal = (x, y, z, n, size, tint, cell = HOLE) => HOLES.put(x + n[0] * 0.03, y + n[1] * 0.03, z + n[2] * 0.03, n, size * (0.8 + Math.random() * 0.5), tint, 1, cell);

/* ---------- particles: dust, sparks, smoke, the puff of a body hit ----------
   One InstancedMesh for the whole pool (as the effects of the donor game do): a soft quad per particle, turned to the
   camera every frame, its own colour and opacity. The opacity rides an instanced attribute aOp into the fragment —
   three has no per-instance opacity of its own. No sprite materials are created or disposed during a firefight. */
const PART_MAX = 420;
const partGeo = new THREE.PlaneGeometry(1, 1);
const partOp = new THREE.InstancedBufferAttribute(new Float32Array(PART_MAX), 1);
partOp.setUsage(THREE.DynamicDrawUsage);
partGeo.setAttribute('aOp', partOp);
const partMat = worldSpace(new THREE.MeshBasicMaterial({ map: puffTex(), transparent: true, depthWrite: false }));
{
  const base = THREE.Material.prototype.onBeforeCompile;
  partMat.onBeforeCompile = function (s) {
    base.call(this, s);   // the terrain lift of the page stays (this material is worldSpace: it does not lift)
    s.vertexShader = 'attribute float aOp;\nvarying float vOp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp = aOp;');
    s.fragmentShader = 'varying float vOp;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vOp;');
  };
  partMat.customProgramCacheKey = () => 'part-op';
}
const partMesh = new THREE.InstancedMesh(partGeo, partMat, PART_MAX);
partMesh.count = 0; partMesh.frustumCulled = false;
partMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
partMesh.setColorAt(0, new THREE.Color(1, 1, 1));   // allocates the instanceColor buffer
partMesh.userData.noProbe = true; scene.add(partMesh);
const pool = Array.from({ length: PART_MAX }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s0: 1, s1: 1, c: new THREE.Color(), op: 1, grav: 0 }));
const free = [...pool], parts = [];
const PM = new THREE.Matrix4(), PQ = new THREE.Quaternion(), PV = new THREE.Vector3(), PS = new THREE.Vector3();
function puff(x, y, z, vx, vy, vz, life, s0, s1, color, op, grav) {
  const p = free.pop() || parts.shift();   // the oldest particle gives its place to the new one
  p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.t = 0; p.life = life; p.s0 = s0; p.s1 = s1; p.c.setHex(color); p.op = op; p.grav = grav;
  parts.push(p);
}
const rnd = (a, b) => a + Math.random() * (b - a);
// one hot spark struck off the metal at (x, y, z): a rim on the asphalt, the grinder of a car service (breakdown.js); big: of a whole side of a car (car-roll.js)
const ejectSpark = (x, y, z, vx, vy, vz, big = 1) => puff(x, y, z, vx, vy, vz, rnd(0.18, 0.42) * (big > 1 ? 1.4 : 1), 0.035 * big, 0.008 * big, 0xffc873, 0.95, -9);
onSpray(puff);   // the glass dust of a window struck (glass.js)

/* ---------- the numbers of damage over the one you hit ---------- */
const floats = [];
let floatBox = null;
function dmgFloat(x, y, z, text, cls) {
  if (!floatBox) { floatBox = document.getElementById('mpFloaters'); if (!floatBox) return; }
  if (floats.length >= 24) floats.shift().el.remove();
  const el = document.createElement('div'); el.className = 'mp-float' + (cls ? ' ' + cls : ''); el.textContent = text; floatBox.append(el);
  floats.push({ x, y, z, el, t: 0 });
}

/* ---------- the fences the bullet meets ----------
   The index the server flies (server/physics.mjs; the page's copy: src/world/fence-index.js): concrete, brick and
   stone stop the bullet; profiled sheet, close boards and slats let it through, the server took its speed; mesh, bars
   and pickets do nothing to it (the bullet flies between the wires). Built once (~50 ms): in the warm-up of the city
   (fxSamples), else at the first shot. */
const fenceIdx = pageFences;
// the fences crossed on the arc from o along d up to len, nearest first (the server rounds the length to 0.1 m: a little over)
const fenceEvents = (o, d, len, v, k, walls) => fenceIdx().hits(o, d, len + 0.1, t => o[1] + d[1] * t - bulletDrop(t, v, k, walls));
// of those, the one the bullet stopped on: the crossing within the rounding of the length
function fenceEnd(ev, len) {
  let best = null;
  for (const e of ev) if (Math.abs(e.t - len) <= 0.08 && (!best || Math.abs(e.t - len) < Math.abs(best.t - len))) best = e;
  return best;
}
// the first fence along a look that hides what is behind it (concrete, brick, stone, the sheet, the boards): its distance,
// else len — the enemy's marker hides behind it (mp.js mpLabels), as the bots' eyes do (server/physics.mjs sightPath)
const fenceSight = (o, d, len) => { for (const e of fenceIdx().hits(o, d, len)) if (e.opaque) return e.t; return len; };
// the material of the fence a bullet stopped on (null: no fence there) — mp.js plays the hit of that material
const fenceStop = (o, d, len, v, k) => { const e = fenceEnd(fenceEvents(o, d, len, v, k), len); return e ? e.mat || 'conc' : null; };

/* ---------- where exactly the bullet met the surface, and which way the surface faces ----------
   freePath's coarse step is up to 1.5 m, so its answer can sit inside the wall: bisect the last step down to ~3 mm.
   A point-blank mark (len near 0, the muzzle resting on the face) bisects from 0 and lands on the face itself.
   The point rides the bullet's falling arc (bulletAt at the weapon's velocity), the same one the server flew.
   A fence crossed at the end (ev: the tracer's crossings) is the surface: its face and its material. */
function refine(o, d, len, v, k, ev = fenceEvents(o, d, len, v, k), walls) {
  const fe = fenceEnd(ev, len);
  if (fe) { const [x, y, z] = bulletAt(o, d, fe.t, v, k, [0, 0, 0], walls); return { x, y, z, n: [fe.nx, 0, fe.nz], kind: 'fence', mat: fe.mat || 'conc' }; }
  const block = t => {
    const x = o[0] + d[0] * t, y = o[1] + d[1] * t - bulletDrop(t, v, k, walls), z = o[2] + d[2] * t, g = groundH(x, z, y);
    if (y < g) return 1;
    const b = buildingAt(x, z, y); return b && y < (b.y ?? g + (b.top || 12)) ? 2 : carAt(x, y, z) ? 3 : 0;
  };
  let lo = Math.max(0, len - 1.6), hi = len;
  if (!block(hi)) for (const q of [0.03, 0.1, 0.25]) if (block(len + q)) { hi = len + q; break; }   // a length rounded short of the face still means the face, not the ground under it
  if (block(hi)) for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (block(mid)) hi = mid; else lo = mid; }
  const [x, y, z] = bulletAt(o, d, hi, v, k, [0, 0, 0], walls), g = groundH(x, z, y), b = buildingAt(x, z, y);
  d = bulletDir(d, hi, v, k, [0, 0, 0], walls);   // the way the bullet was going when it met the surface: the roof and the wall face read it
  const car = carAt(x, y, z);
  if (car && !b) {   // a car: from above the roof, else the side facing away from the axis
    if (y > car.top - 0.25) return { x, y, z, n: [0, 1, 0], kind: 'car' };
    const nx = x - car.px, nz = z - car.pz, L = Math.hypot(nx, nz) || 1;
    return { x, y, z, n: [nx / L, 0, nz / L], kind: 'car' };
  }
  const steel = !b && g - y > 0.2 ? shellNormal(x, y, z) : null;   // the pipe of the tunnel by Vidzemes iela, from inside
  if (steel) return { x, y, z, n: steel, kind: 'fence', mat: 'metal' };
  if (!b || y < g + 0.08) {   // the ground: its normal is the slope of the terrain
    const e = 0.6, hx = (groundH(x + e, z, y) - groundH(x - e, z, y)) / (2 * e), hz = (groundH(x, z + e, y) - groundH(x, z - e, y)) / (2 * e), L = Math.hypot(hx, 1, hz);
    return { x, y: Math.max(y, g), z, n: [-hx / L, 1 / L, -hz / L], kind: 'ground' };
  }
  if (d[1] < -0.2 && y > (b.y ?? g + (b.top || 12)) - 0.9) return { x, y, z, n: [0, 1, 0], kind: 'roof' };   // came from above onto the roof
  if (b.wh && d[1] > 0 && y > b.wh.ceil - 0.3 && pip(x, z, b.wh.inner)) return { x, y, z, n: [0, -1, 0], kind: 'roof' };   // the ceiling of a hall, from below
  if (b.base > 0 && d[1] > 0 && y < b.y0 + 0.08) return { x, y, z, n: [0, -1, 0], kind: 'roof' };   // the plate of a canopy, from below
  if (b.slab) return { x, y, z, n: [0, d[1] < 0 ? 1 : -1, 0], kind: 'roof' };   // the floor or the ceiling of a storey: it has no outline (a bullet into a ceiling was an error here, and the frame was lost)
  const r = b.ring; let nx = 0, nz = 0, bd = 1e18, e = null;   // the wall: the normal of the nearest edge of the outline
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const ax = r[j], az = r[j + 1], ex = r[i] - ax, ez = r[i + 1] - az, L2 = ex * ex + ez * ez; if (L2 < 1e-9) continue;
    const s = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2)), px = ax + ex * s - x, pz = az + ez * s - z, dd = px * px + pz * pz;
    if (dd < bd) { bd = dd; const L = Math.sqrt(L2); nx = ez / L; nz = -ex / L; e = [ax, az, ex, ez]; }
  }
  if (nx * d[0] + nz * d[2] > 0) { nx = -nx; nz = -nz; }   // face the shooter
  if (!nx && !nz) { const L = Math.hypot(d[0], d[2]) || 1; nx = -d[0] / L; nz = -d[2] / L; }
  return { x, y, z, n: [nx, 0, nz], kind: 'wall', b, e };   // b, e: the house and the edge struck (the window there: glass.js)
}
const HOLE_SIZE = [0.1, 0.055, 0.14, 0.08, 0.1];   // by weapon: the sniper leaves a bigger mark, a pellet a small one
/* What a bullet throws up, by the stuff it struck: the tint of the mark, the dust (its colour, how many puffs), the
   sparks, the chips (their colour, how many — they fall), a wisp of smoke. Concrete greys and spits a few sparks; brick
   throws red dust; sheet steel sparks and rings, with a fleck of its paint; wood throws splinters and pale sawdust, no
   sparks; asphalt throws dark chips; earth a fountain of clods and nothing that glows. */
const FX = {
  conc: { tint: 0xc9c5bc, dust: 0xa8a29a, n: 6, sparks: 4, chips: 0x8f8a82, nc: 4, smoke: true },
  brick: { tint: 0xd09a84, dust: 0x9c5c48, n: 6, sparks: 2, chips: 0x8a4a38, nc: 5, smoke: true },
  metal: { tint: 0xd2d6da, dust: 0x8c9095, n: 1, sparks: 10, smoke: false, pierce: true },
  wood: { tint: 0xe2c696, dust: 0xa8895f, n: 3, sparks: 0, smoke: false, chips: 0x6e5034, nc: 5, pierce: true },
  road: { tint: 0x8f8d89, dust: 0x85817b, n: 5, sparks: 3, chips: 0x3c3a38, nc: 6, smoke: true },
  soil: { tint: 0x8a7a62, dust: 0x8a7658, n: 7, sparks: 0, chips: 0x4e3f2c, nc: 9, smoke: false, pit: true },
  car: { tint: 0x6a6a70, dust: 0x9a9a9a, n: 0, sparks: 10, smoke: true },
};
// the wall of a house by its facade style in the cadastre (tools/process.js); mp.js knocks by the same table
const WALL_MAT = { 0: 'concrete', 1: 'stone', 2: 'stone', 3: 'concrete', 4: 'concrete', 5: 'wood', 6: 'metal', 12: 'metal', 13: 'metal', 14: 'concrete' };
const FX_OF = { concrete: 'conc', stone: 'brick', wood: 'wood', metal: 'metal' };
// ground a bullet chips and does not dig: a street with its walks, a slab, a car park, a paved square (area class 12)
let squares = null;
function hardGround(x, z) {
  if (onRoad(x, z, 1.5) || walkH(x, z) > 0.03 || parkingPaved(x, z) === true) return true;
  squares ??= AREAS.filter(a => a.cls === 12);
  return squares.some(a => x >= a.bb[0] && x <= a.bb[2] && z >= a.bb[1] && z <= a.bb[3] && pip(x, z, a.rings[0]) && !a.rings.slice(1).some(h => pip(x, z, h)));
}
// what was struck at s (refine), a key of FX
function stuffOf(s) {
  if (s.kind === 'fence') return FX[s.mat] ? s.mat : 'conc';
  if (s.kind === 'car') return 'car';
  if (s.kind === 'ground') return hardGround(s.x, s.z) ? 'road' : 'soil';
  const b = s.b; if (!b) return 'conc';   // a roof, a floor, a ceiling
  if (b.stuff) return b.stuff;   // a thing that says itself what it is made of (src/landmarks/border.js)
  return b.prop ? (b.kind === 5 ? 'wood' : 'conc') : FX_OF[WALL_MAT[b.kind]] || 'conc';
}
// the bright ring of a hole through sheet or boards, as lit as the face it is on: the marks are unlit, and a ring of
// bare metal shining on the shaded back of a fence, or at night, would glow
const SHADE = new THREE.Color();
const shaded = (hex, n) => {
  const sun = Math.max(0, n[0] * LIGHTDIR.x + n[1] * LIGHTDIR.y + n[2] * LIGHTDIR.z);
  return SHADE.setHex(hex).multiplyScalar((0.4 + 0.6 * sun) * (1 - 0.75 * (U.night.value || 0))).getHex();
};
// the dust and the crumbs are unlit too: by night they are as dark as the street, only the sparks glow
const lit = hex => SHADE.setHex(hex).multiplyScalar(1 - 0.72 * (U.night.value || 0)).getHex();
// a bullet stopped at s: the mark on the face, and what it throws back towards the shooter
function strike(s, w) {
  const fx = FX[stuffOf(s)], n = s.n, pel = w === 1, big = w === 2 ? 1.35 : 1, up = n[1] > 0.6, dust = lit(fx.dust), chips = fx.chips && lit(fx.chips);
  addDecal(s.x, s.y, s.z, n, (HOLE_SIZE[w] ?? 0.1) * (fx.pierce ? 0.7 : fx.pit ? 1.7 : 1), fx.pierce ? shaded(fx.tint, n) : lit(fx.tint), fx.pierce ? PIERCE : fx.pit ? CLOD : HOLE);
  for (let i = 0, k = pel ? Math.ceil(fx.n / 2) : fx.n; i < k; i++)   // dust thrown off the surface
    puff(s.x + n[0] * 0.05, s.y + n[1] * 0.05, s.z + n[2] * 0.05, n[0] * rnd(0.6, 2.2) + rnd(-0.7, 0.7), n[1] * rnd(0.6, 2.4) + rnd(0.1, 0.9), n[2] * rnd(0.6, 2.2) + rnd(-0.7, 0.7), rnd(0.35, 0.75), 0.06, rnd(0.26, 0.46) * big, dust, 0.5, -1.2);
  for (let i = 0; i < fx.sparks; i++)
    puff(s.x + n[0] * 0.04, s.y + n[1] * 0.04, s.z + n[2] * 0.04, n[0] * rnd(1.5, 4) + rnd(-2, 2), n[1] * rnd(1.5, 4) + rnd(-0.5, 2), n[2] * rnd(1.5, 4) + rnd(-2, 2), rnd(0.12, 0.28), 0.035, 0.008, 0xffc873, 0.95, -9);
  if (chips) for (let i = 0, k = pel ? Math.ceil(fx.nc / 3) : Math.round(fx.nc * big); i < k; i++)   // splinters, crumbs, clods: they fall
    puff(s.x + n[0] * 0.03, s.y + n[1] * 0.03, s.z + n[2] * 0.03, n[0] * rnd(1, 3.2) + rnd(-1.1, 1.1), up ? rnd(1.4, 3.8) * big : rnd(0.3, 2), n[2] * rnd(1, 3.2) + rnd(-1.1, 1.1), rnd(0.35, 0.75), fx.pit ? 0.045 : 0.03, 0.022, chips, 0.95, -9);
  if (fx.pit) puff(s.x, s.y + 0.08, s.z, rnd(-0.15, 0.15), rnd(1.1, 1.8), rnd(-0.15, 0.15), 0.8, 0.1, 0.5 * big, dust, 0.42, -1.6);   // the column of dust over the pit
  if (fx.smoke) puff(s.x + n[0] * 0.1, s.y + n[1] * 0.1 + 0.03, s.z + n[2] * 0.1, n[0] * 0.3 + rnd(-0.15, 0.15), 0.45, n[2] * 0.3 + rnd(-0.15, 0.15), 0.8, 0.12, 0.55, lit(0x9a9a9a), 0.28, 0.2);
}
// a bullet through the wall of a house comes out of its far side: a ragged hole there, dust and crumbs along the flight
function wallExit(tr, L, at) {
  const p = bulletAt(L.o, L.d, at + 0.25, L.speed, tr.k, [0, 0, 0], L.walls), d = bulletDir(L.d, at, L.speed, tr.k, [0, 0, 0], L.walls), s = refine(p, [-d[0], -d[1], -d[2]], 0.35, 900, 0, []);
  if (s.kind !== 'wall' && s.kind !== 'roof') return;
  const fx = FX[stuffOf(s)], n = s.n, dust = lit(fx.dust), chips = fx.chips && lit(fx.chips);
  addDecal(s.x, s.y, s.z, n, (HOLE_SIZE[tr.w] ?? 0.1) * (fx.pierce ? 1 : 1.5), fx.pierce ? shaded(fx.tint, n) : lit(fx.tint), fx.pierce ? PIERCE : HOLE);
  for (let i = 0; i < 5; i++) puff(s.x + n[0] * 0.05, s.y, s.z + n[2] * 0.05, d[0] * rnd(0.8, 3) + rnd(-0.6, 0.6), d[1] * rnd(0.8, 3) + rnd(0, 0.7), d[2] * rnd(0.8, 3) + rnd(-0.6, 0.6), rnd(0.35, 0.7), 0.07, rnd(0.3, 0.5), dust, 0.5, -1);
  if (chips) for (let i = 0; i < 5; i++) puff(s.x + n[0] * 0.04, s.y, s.z + n[2] * 0.04, d[0] * rnd(1.5, 4.5) + rnd(-0.9, 0.9), rnd(0, 1.8), d[2] * rnd(1.5, 4.5) + rnd(-0.9, 0.9), rnd(0.4, 0.7), 0.032, 0.022, chips, 0.95, -9);
}
// a bullet through profiled sheet or boards (e: the crossing): a neat hole in the near face, a torn one in the far
// face, sparks or splinters thrown out of the back along the flight; mp.js plays the knock of it (onFencePass)
let ricoFn = null;
const onRico = fn => { ricoFn = fn; };   // a bullet glanced off a hard face (x, y, z): mp.js plays its whine
let fencePassFn = null;
const onFencePass = fn => { fencePassFn = fn; };
function fencePass(tr, e) {
  const [x, y, z] = bulletAt(tr.o, tr.d, e.t, tr.speed, tr.k), fx = FX[e.mat] || FX.wood, size = (HOLE_SIZE[tr.w] ?? 0.1) * 0.7;
  const n = [e.nx, 0, e.nz], b = [-e.nx, 0, -e.nz], d = bulletDir(tr.d, e.t, tr.speed, tr.k);
  addDecal(x, y, z, n, size, shaded(fx.tint, n), PIERCE);
  addDecal(x, y, z, b, size * (e.mat === 'wood' ? 1.5 : 1.25), shaded(fx.tint, b), PIERCE);
  const out = (k, v0, v1, life, s0, s1, c, op, grav) => {
    for (let i = 0; i < k; i++) puff(x + b[0] * 0.04, y, z + b[2] * 0.04, d[0] * rnd(v0, v1) + rnd(-0.8, 0.8), d[1] * rnd(v0, v1) + rnd(-0.2, 1.2), d[2] * rnd(v0, v1) + rnd(-0.8, 0.8), life, s0, s1, c, op, grav);
  };
  if (e.mat === 'metal') { out(5, 2, 5, 0.18, 0.03, 0.008, 0xffc873, 0.95, -9); out(1, 0.5, 1.2, 0.4, 0.04, 0.16, lit(fx.dust), 0.35, -0.8); }
  else { out(4, 1.5, 4, 0.5, 0.03, 0.022, lit(fx.chips || 0x6e5034), 0.95, -9); out(2, 0.4, 1, 0.5, 0.05, 0.22, lit(fx.dust), 0.4, -1); }
  if (fencePassFn) fencePassFn(x, y, z, e.mat);
}
// a bullet through the door of a car (server/crew.mjs platesOn): sparks and flakes of paint thrown back and on along the flight,
// the knock of sheet steel. No hole: the marks lie on the city, a car drives away from them
function platePass(tr, at) {
  const [x, y, z] = bulletAt(tr.o, tr.d, at, tr.speed, tr.k, [0, 0, 0], tr.walls), d = bulletDir(tr.d, at, tr.speed, tr.k, [0, 0, 0], tr.walls);
  for (let i = 0; i < 8; i++) { const v = i < 5 ? -rnd(0.6, 2.4) : rnd(1.5, 4.5); puff(x, y, z, d[0] * v + rnd(-1.1, 1.1), d[1] * v + rnd(-0.2, 1.4), d[2] * v + rnd(-1.1, 1.1), rnd(0.12, 0.26), 0.032, 0.008, 0xffc873, 0.95, -9); }
  puff(x, y, z, -d[0] * 0.5, 0.25, -d[2] * 0.5, 0.4, 0.04, 0.16, lit(FX.metal.dust), 0.35, -0.6);
  if (fencePassFn) fencePassFn(x, y, z, 'metal');
}
// the crossings the streak has passed by its head h: their holes; before the end of the path only (a body may cut it)
function passFences(tr, h) {
  const q = tr.pass;
  while (q && q.length && q[0].t <= h) { const e = q.shift(); if (e.t < tr.len - 0.05) fencePass(tr, e); }
}
let puddleHit;
const onPuddleHit = fn => { puddleHit = fn; };
// True if the surface supplies its own sound as well as the visible impact.
function surfaceImpact({ o, d, s: len, speed, walls }, tr, ev) {
  const { w, k } = tr, s = refine(o, d, len, speed, k, ev, walls), ground = s.kind === 'ground';
  if (ground && waterAt(s.x, s.z)) {   // the river takes the bullet: a crown of spray, no hole in the water
    for (let i = 0; i < 10; i++) puff(s.x, s.y + 0.04, s.z, rnd(-1.4, 1.4), rnd(1.2, 3.2), rnd(-1.4, 1.4), rnd(0.35, 0.7), 0.05, 0.02, 0xd5e4ea, 0.85, -9);
    puff(s.x, s.y + 0.1, s.z, 0, 1.4, 0, 0.7, 0.16, 0.55, 0xe7f1f4, 0.55, -2);
    return;
  }
  if (s.kind !== 'fence') {
    const dir = bulletDir(d, len, speed, k, [0, 0, 0], walls);
    if (glassHit(s, w, dir)) return true;
    if (ground && puddleHit && puddleHit(s, dir, bulletSpeed(len, speed, k, walls), w === 1, !!tr.onArrive)) return true;
  }
  strike(s, w);
}
/* the blade of a knife stopped by something within len of o along d: a scratch, a few sparks off what is hard, crumbs off
   what is not. Returns what the ear needs: 'glass' — the pane broke with its own sound —, 'car' or '' */
function bladeImpact(o, d, len) {
  const s = refine(o, d, len, 700, 0), n = s.n, ground = s.kind === 'ground';
  const car = s.kind === 'car' || (ground && s.y - groundH(s.x, s.z, s.y) > 0.25);   // nothing the page keeps stands there: a car somebody drives
  if (ground && !car && waterAt(s.x, s.z)) return '';
  if (s.kind === 'wall' && glassHit(s, 3, d)) return 'glass';
  const fx = FX[car ? 'car' : stuffOf(s)], out = (k, v, life, s0, s1, c, op, grav) => { for (let i = 0; i < k; i++) puff(s.x + n[0] * 0.03, s.y + n[1] * 0.03, s.z + n[2] * 0.03, n[0] * rnd(0.4, v) + rnd(-v, v) * 0.6, n[1] * rnd(0.4, v) + rnd(-0.2, 1) * v * 0.6, n[2] * rnd(0.4, v) + rnd(-v, v) * 0.6, rnd(0.6, 1) * life, s0, s1, c, op, grav); };
  if (!car) addDecal(s.x, s.y, s.z, n, fx.pit ? 0.16 : 0.2, shaded(fx.tint, n), fx.pit ? CLOD : SCRATCH);
  out(Math.min(6, fx.sparks), 2.4, 0.2, 0.022, 0.006, 0xffc873, 0.95, -9);
  if (fx.chips) out(3, 1.4, 0.5, 0.02, 0.016, lit(fx.chips), 0.9, -9);
  if (fx.n) out(1, 0.5, 0.4, 0.04, 0.16, lit(fx.dust), 0.35, -0.8);
  return car ? 'car' : '';
}
// a bullet into a body at (x, y, z), going along d: a dark puff at the wound and a finer one out behind; a wall within
// two and a half metres behind it takes a spatter
function bodyImpact(x, y, z, d) {
  for (let i = 0; i < 5; i++) puff(x, y, z, rnd(-1.2, 1.2) + d[0] * 0.6, rnd(-0.4, 1.2), rnd(-1.2, 1.2) + d[2] * 0.6, rnd(0.18, 0.3), 0.05, rnd(0.12, 0.2), 0x7a1f1f, 0.7, -3);
  for (let i = 0; i < 4; i++) puff(x + d[0] * 0.25, y + d[1] * 0.25, z + d[2] * 0.25, d[0] * rnd(1.5, 4) + rnd(-0.6, 0.6), d[1] * 2 + rnd(-0.3, 0.8), d[2] * rnd(1.5, 4) + rnd(-0.6, 0.6), rnd(0.2, 0.4), 0.03, rnd(0.06, 0.14), 0x6a1818, 0.6, -5);
  for (let t = 0.5; t <= 2.5; t += 0.25) {
    const px = x + d[0] * t, py = y + d[1] * t - 0.06 * t * t, pz = z + d[2] * t, b = buildingAt(px, pz, py); if (!b || py > (b.y ?? groundH(px, pz, py) + (b.top || 12))) continue;
    const s = refine([x, y, z], d, t, 200, 0, []); if (s.kind === 'wall') addDecal(s.x, s.y, s.z, s.n, 0.42 * (1.1 - t / 5), 0x5a1212, SPLAT);
    return;
  }
}
// the bullet met a grenade in the air ('nshot'): a strike of sparks and olive fragments where they crossed — no decal,
// there is no surface; the blast itself follows at once (the server's 'boom')
function nadeImpact(o, d, len, w) {
  const [x, y, z] = bulletAt(o, d, len, SPEED[w] ?? 560, DRAG[w] ?? 0);
  for (let i = 0; i < 8; i++) puff(x, y, z, rnd(-3, 3) + d[0] * 1.5, rnd(-1, 3), rnd(-3, 3) + d[2] * 1.5, rnd(0.1, 0.25), 0.03, 0.008, 0xffc873, 0.95, -9);
  for (let i = 0; i < 4; i++) puff(x, y, z, rnd(-2, 2), rnd(0, 2.5), rnd(-2, 2), rnd(0.15, 0.3), 0.04, 0.01, 0x3d5a2a, 0.8, -6);
  puff(x, y, z, 0, 0.5, 0, 0.5, 0.1, 0.4, 0x9a9a9a, 0.3, 0.2);
}

/* ---------- tracers that fly ---------- */
const tracers = [], SPEED = WEAPONS.map(w => w.vel ?? 560), DRAG = WEAPONS.map(w => w.drag ?? 0);   // m/s and the drag by weapon — the server's own ballistics, so the eye and the hit agree
const byBid = new Map();   // the server's bullet id → its tracer, so 'bhit' can cut the right streak at the body
// all the streaks in the air are one draw: two points each, the colour and the opacity in the points (each used to be a
// line with a geometry and a material of its own, made at the shot and thrown away a tenth of a second later)
const TRACER_MAX = 81, STREAKS = (() => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRACER_MAX * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRACER_MAX * 8), 4));
  for (const n in g.attributes) g.attributes[n].setUsage(THREE.DynamicDrawUsage);
  const l = new THREE.LineSegments(g, worldSpace(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, fog: false })));
  l.visible = false; l.frustumCulled = false; l.userData.noProbe = true; scene.add(l); return l;
})();
function drawStreaks() {
  const n = tracers.length, { position: p, color: c } = STREAKS.geometry.attributes;
  STREAKS.visible = n > 0; if (!n) return;
  tracers.forEach((tr, i) => { for (const [k, q] of [[2 * i, tr.tail], [2 * i + 1, tr.head]]) { p.setXYZ(k, q[0], q[1], q[2]); c.setXYZW(k, tr.c.r, tr.c.g, tr.c.b, tr.op); } });
  STREAKS.geometry.setDrawRange(0, 2 * n);
  for (const a of [p, c]) { a.clearUpdateRanges(); a.addUpdateRange(0, 2 * n * a.itemSize); a.needsUpdate = true; }
}
const wallsOf = raw => Array.isArray(raw) ? raw.map(w => Array.isArray(w) ? { at: w[0], f: w[1], car: w[2] } : w) : null;
const dirAt = tr => t => bulletDir(tr.d, t, tr.speed, tr.k, [0, 0, 0], tr.walls);
function dropTracer(tr) { if (tr.bid) byBid.delete(tr.bid); }
function armLeg(tr, o, d, len, speed, walls) {
  tr.o = o; tr.d = d; tr.legLen = len; tr.speed = speed; tr.walls = walls || null;
  tr.ev = fenceEvents(o, d, len, speed, tr.k, tr.walls); tr.pass = tr.ev.filter(e => !e.stop && e.t < len - 0.1);
  tr.plates = (tr.walls || []).filter(x => x.car && x.at < len - 0.05).map(x => x.at);   // the doors of the cars it goes through
  tr.out = (tr.walls || []).filter(x => !x.car).map(x => x.at).filter(at => at < len - 0.3 && !tr.ev.some(e => Math.abs(e.t - at) < 0.2));   // the far faces of the houses it punches (a fence draws its own)
  tr.glass = glassEvents(o, d, len, t => o[1] + d[1] * t - bulletDrop(t, speed, tr.k, tr.walls));
  tr.cars = carGlassEvents(o, d, len, tr.leg ? null : tr.ride);
}
// ride: the shooter sits in a car, { c, off, back, meet } (mp.js rideOf): the streak leaves his seat as it is drawn (ride-shot.mjs), all the rest goes by the true way
function tracerShot(o, d, len, w, kind, color, onArrive, walls, bounce, ride = null) {
  if (tracers.length >= TRACER_MAX) dropTracer(tracers.shift());
  const speed = SPEED[w] ?? 560, k = DRAG[w] ?? 0;
  const bnc = bounce && Array.isArray(bounce) ? { d: [bounce[0], bounce[1], bounce[2]], len: bounce[3], speed: bounce[4] || speed, o: bounce[5], walls: wallsOf(bounce[6]) } : null;
  const w0 = wallsOf(walls);
  const tr = { c: new THREE.Color(color), op: 0.85, tail: o, head: o, o, d, o0: o, d0: d, len: bnc ? len + bnc.len : len, leg1: len, w, kind, onArrive, t: 0, speed, speed0: speed, k, trail: w === 1 ? 2.5 : 7, start: 0.9, done: false, fade: 0, bid: 0, bounce: bnc, walls: w0, walls0: w0, base: 0, ride, meet: ride ? Math.min(len, ride.meet) : 0 };
  if (ride && ridePast(ride.off, d, tr.meet)) tr.op = 0;
  armLeg(tr, o, d, len, speed, w0);
  tracers.push(tr); return tr;
}
// path metres from the muzzle → the leg the bullet is on, and the metres along that leg
function onPath(tr, s) {
  if (tr.bounce && s > tr.leg1 + 1e-4) return { o: tr.bounce.o, d: tr.bounce.d, s: s - tr.leg1, speed: tr.bounce.speed, walls: tr.bounce.walls, leg: 1 };
  return { o: tr.o0 || tr.o, d: tr.d0 || tr.d, s: Math.min(s, tr.leg1 ?? tr.len), speed: tr.speed0 || tr.speed, walls: tr.walls0 || tr.walls, leg: 0 };
}
function pointOn(tr, s) { const L = onPath(tr, s); return bulletAt(L.o, L.d, L.s, L.speed, tr.k, [0, 0, 0], L.walls); }
const streakOn = (tr, s) => (tr.ride ? rideAt(pointOn(tr, s), tr.ride.off, s, tr.meet) : pointOn(tr, s));
function pathFlown(tr) {
  const s1 = tr.start + flightDist(tr.t, tr.speed0 || tr.speed, tr.k, tr.walls0 || tr.walls);
  if (!tr.bounce || s1 <= tr.leg1) return Math.min(tr.len, s1);
  const t1 = flightTime(Math.max(0, tr.leg1 - tr.start), tr.speed0 || tr.speed, tr.k, tr.walls0 || tr.walls);
  return Math.min(tr.len, tr.leg1 + flightDist(Math.max(0, tr.t - t1), tr.bounce.speed, tr.k, tr.bounce.walls));
}
function showImpact(tr) {
  const L = onPath(tr, tr.len);
  if (tr.kind === 'surface' && !tr.domed) return surfaceImpact(L, tr, L.leg ? fenceEvents(L.o, L.d, L.s, L.speed, tr.k, L.walls) : tr.ev);
  if (tr.kind === 'body') { const [x, y, z] = pointOn(tr, tr.len); bodyImpact(x, y, z, L.d); }
  else if (tr.kind === 'nade') nadeImpact(L.o, L.d, L.s, tr.w);
}
function bindTracer(bid, tr) { if (bid && tr) { tr.bid = bid; byBid.set(bid, tr); } }
// the bullet reached a body (the server's 'bhit') or a grenade ('nshot', body = 'nade'): cut the tracer at the hit
// distance and show the impact there. If the streak already flew past (our own shot, drawn a round-trip early), show it at once.
// thru: the bullet went on out of the body (combat.mjs THRU): the streak flies on for the metres it has left
function hitTracer(bid, dist, body, thru = false) {
  const tr = byBid.get(bid); if (thru && tr && !tr.done) {
    const L = onPath(tr, Math.min(dist, tr.len)), [x, y, z] = pointOn(tr, Math.min(dist, tr.len)); if (body) bodyImpact(x, y, z, L.d);
    tr.meet = Math.min(tr.meet, dist);
    if (dist + THRU.far < tr.len) { tr.len = dist + THRU.far; tr.kind = 'air'; tr.onArrive = null; }
    return;
  }
  byBid.delete(bid);
  if (!tr) return;
  tr.onArrive = null;   // the server stopped the round here. Its predicted wall impact must not sound behind the target.
  tr.len = Math.min(tr.len, dist); tr.meet = Math.min(tr.meet, tr.len);
  if (body === 'dome') {
    tr.kind = 'dome';
    if (!tr.domed) { const at = pointOn(tr, dist); domeHit(at[0], at[1], at[2], 0.8); tr.domed = true; }
  } else if (body === 'nade') tr.kind = 'nade'; else if (body) tr.kind = 'body';
  if (tr.done || pathFlown(tr) >= tr.len) {   // already there or past: the impact now, not on a later frame
    if (!tr.done) { tr.done = true; const handled = showImpact(tr); if (tr.onArrive && !tr.domed && !handled) tr.onArrive(); }
    else if (body === 'nade' || (body && body !== 'dome')) showImpact(tr);
  }
}

/* ---------- spent cases: out of the ejection port, tumbling, ringing on the ground ----------
   Every weapon throws its own case: the AK and the Minimi a necked brass rifle case, the SVD a longer rimmed one,
   the Makarov a short straight pistol case, the Remington a red 12-gauge hull with a brass head. The profile is a
   lathe of the true cartridge (metres), scaled per weapon; three instanced pools (rifle brass, pistol brass, hulls)
   draw every case lying about in three calls. The case leaves the port on the right of the receiver — mp.js gives
   the muzzle and the axes of the gun, the port stands back from the muzzle by the weapon's own measure — tossed
   right and up, tumbling about a random axis. The pump and the bolt throw late (a third of a second after the shot),
   as the action opens. Gravity brings the case down onto the terrain, the sidewalk under it (walkH) or the roof it
   was fired from; it bounces a few times, ringing on stone (mp.js plays the clink), then lies on its side and stays
   a while, fading at the end. The pools are capped: a long firefight recycles the oldest cases. */
const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 10);
// 7.62×39: rim, extractor groove, tapered body, shoulder, neck; the SVD and the Minimi scale it to their own rounds
const rifleGeo = lathe([[0, 0], [0.00565, 0], [0.00565, 0.0016], [0.0046, 0.002], [0.0046, 0.0032], [0.00565, 0.0036], [0.00545, 0.027], [0.00435, 0.0315], [0.0043, 0.033], [0.0043, 0.0382], [0.0036, 0.039], [0, 0.039]]);
// 9×18 Makarov: rim, groove, straight body
const pistolGeo = lathe([[0, 0], [0.0048, 0], [0.0048, 0.0014], [0.0039, 0.0018], [0.0039, 0.0028], [0.00475, 0.0032], [0.00475, 0.0172], [0.0044, 0.018], [0, 0.018]]);
// 12 gauge fired hull: brass head, red plastic body, crimped mouth
const hullGeo = lathe([[0, 0], [0.01, 0], [0.01, 0.0018], [0.0088, 0.0022], [0.0088, 0.0034], [0.0099, 0.0038], [0.0099, 0.0155], [0.0093, 0.0162], [0.0093, 0.062], [0.0086, 0.066], [0.008, 0.068], [0, 0.068]]);
{   // the hull's two materials by vertex colour: brass below the head's edge, red plastic above
  const p = hullGeo.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const brass = p.getY(i) < 0.0158; c[i * 3] = brass ? 0.85 : 0.68; c[i * 3 + 1] = brass ? 0.66 : 0.11; c[i * 3 + 2] = brass ? 0.32 : 0.09; }
  hullGeo.setAttribute('color', new THREE.BufferAttribute(c, 3));
}
// the opacity of each case rides an instanced attribute into the fragment (the fade at the end of its life)
function shellMat(vc) {
  const m = worldSpace(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: vc ? 0.5 : 0.85, roughness: vc ? 0.45 : 0.3, vertexColors: vc, transparent: true }));
  const base = THREE.Material.prototype.onBeforeCompile;
  m.onBeforeCompile = function (s) {
    base.call(this, s);
    s.vertexShader = 'attribute float aOp;\nvarying float vOp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp = aOp;');
    s.fragmentShader = 'varying float vOp;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vOp;');
  };
  m.customProgramCacheKey = () => 'shell-op';
  return m;
}
const SHELL_POOLS = [];
function shellPool(geo, mat, max) {
  const op = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); op.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aOp', op);
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.userData.noProbe = true; scene.add(mesh);
  const pool = { mesh, op, list: [], free: Array.from({ length: max }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion(), ax: new THREE.Vector3(1, 0, 0), spin: 0, t: 0, life: 1, sx: 1, sy: 1, r: 0.005, sleep: false, b: 0, c: new THREE.Color(), op: 1 })) };
  SHELL_POOLS.push(pool); return pool;
}
const POOL_RIFLE = shellPool(rifleGeo, shellMat(false), 48);
const POOL_PISTOL = shellPool(pistolGeo, shellMat(false), 24);
const POOL_HULL = shellPool(hullGeo, shellMat(true), 16);
// the port of each weapon: back from the muzzle, out to the right, up; the delay of the action; the scale of its
// case on the rifle profile; the toss of the ejection (a heavy hull flies slower than a rifle case)
const CASE = [
  { p: POOL_RIFLE, back: 0.55, side: 0.055, lift: 0.03, delay: 0, sx: 1, sy: 1, r: 0.0057, v: 1 },        // АК: 7.62×39
  { p: POOL_HULL, back: 0.42, side: 0.05, lift: 0, delay: 0.32, sx: 1, sy: 1, r: 0.01, v: 0.72 },         // Remington: 12 gauge, the pump
  { p: POOL_RIFLE, back: 0.52, side: 0.05, lift: 0.03, delay: 0.42, sx: 1.27, sy: 1.38, r: 0.0072, v: 0.95 }, // СВД: 7.62×54R, the bolt
  { p: POOL_PISTOL, back: 0.1, side: 0.032, lift: 0.035, delay: 0, sx: 1, sy: 1, r: 0.0048, v: 1.15 },    // Макаров: 9×18
  { p: POOL_RIFLE, back: 0.36, side: 0.05, lift: 0.02, delay: 0, sx: 0.85, sy: 1.16, r: 0.0048, v: 1.05 }, // Minimi: 5.56×45
  { p: POOL_RIFLE, back: 0.5, side: 0.045, lift: 0.025, delay: 0, sx: 0.85, sy: 1.16, r: 0.0048, v: 1.1 },   // M4A1, SCAR-L, AR-15: 5.56×45
  { p: POOL_RIFLE, back: 0.55, side: 0.045, lift: 0.025, delay: 0, sx: 0.85, sy: 1.16, r: 0.0048, v: 1.15 },
  { p: POOL_RIFLE, back: 0.55, side: 0.045, lift: 0.025, delay: 0, sx: 0.85, sy: 1.16, r: 0.0048, v: 1.1 },
];
const pending = [];   // the pump and the bolt: their cases leave when the action opens
let shellBounceFn = null;
const onShellBounce = fn => { shellBounceFn = fn; };
const SQ = new THREE.Quaternion(), SY = new THREE.Vector3(0, 1, 0);
function spawnCase(w, port, right, up, back) {
  const c = CASE[w] || CASE[0], pool = c.p;
  const s = pool.free.pop() || pool.list.shift();   // the oldest case gives its place to the new one
  s.x = port[0] + rnd(-0.01, 0.01); s.y = port[1] + rnd(-0.01, 0.01); s.z = port[2] + rnd(-0.01, 0.01);
  const vr = rnd(1.7, 2.9) * c.v, vu = rnd(1.0, 2.0) * c.v, vb = rnd(0, 0.5) * c.v;
  s.vx = right[0] * vr + up[0] * vu + back[0] * vb + rnd(-0.3, 0.3);
  s.vy = right[1] * vr + up[1] * vu + back[1] * vb + rnd(-0.2, 0.3);
  s.vz = right[2] * vr + up[2] * vu + back[2] * vb + rnd(-0.3, 0.3);
  s.ax.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); s.spin = rnd(9, 22) * c.v;
  s.q.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
  s.t = 0; s.life = rnd(13, 19); s.sleep = false; s.b = 0; s.sx = c.sx; s.sy = c.sy; s.r = c.r * c.sx;
  const tint = rnd(0.85, 1.1);
  if (pool === POOL_HULL) s.c.setRGB(tint, tint * rnd(0.9, 1.1), tint); else s.c.setRGB(0.84 * tint, 0.68 * tint, 0.36 * tint);
  pool.list.push(s);
}
// mp.js gives the world muzzle of the gun and its axes (right, up, back — unit vectors); the port stands back from
// the muzzle on the right of the receiver, and the case flies out of it
function ejectShell(w, muzzle, right, up, back) {
  const c = CASE[w] || CASE[0];
  const port = [muzzle[0] - back[0] * c.back + right[0] * c.side + up[0] * c.lift,
    muzzle[1] - back[1] * c.back + right[1] * c.side + up[1] * c.lift,
    muzzle[2] - back[2] * c.back + right[2] * c.side + up[2] * c.lift];
  if (c.delay > 0) pending.push({ t: c.delay, w, port, right, up, back });
  else spawnCase(w, port, right, up, back);
}
// a wisp of powder smoke at the muzzle of your own gun (mp.js gives the world point and the aim); no aim: the thin smoke
// rising from a barrel fired hot, by its heat
function muzzleSmoke(x, y, z, d, heat = 0) {
  if (!d) { puff(x, y, z, rnd(-0.05, 0.05), rnd(0.25, 0.45), rnd(-0.05, 0.05), rnd(0.7, 1.2), 0.015, 0.12, 0xc4c4c4, 0.13 * heat, 0.12); return; }
  puff(x, y, z, d[0] * 0.7 + rnd(-0.1, 0.1), 0.35, d[2] * 0.7 + rnd(-0.1, 0.1), 0.5, 0.05, 0.22, 0xb9b9b9, 0.22, 0.15);
}

// black powder: the shot of a musket (the guard of the fortress) hides its muzzle in a white cloud that rolls out along the
// barrel, slows at once and hangs in the air; a small one jumps up from the pan of the lock. d: along the barrel, unit
function powderSmoke(x, y, z, d) {
  const c = lit(0xe4e2dc);
  for (let i = 0; i < 9; i++) {
    const k = i / 8, v = 0.25 + 0.7 * k, at = 0.1 + 1.3 * k;
    puff(x + d[0] * at + rnd(-0.08, 0.08), y + d[1] * at + rnd(-0.06, 0.08), z + d[2] * at + rnd(-0.08, 0.08),
      d[0] * v + rnd(-0.2, 0.2), rnd(0.08, 0.3), d[2] * v + rnd(-0.2, 0.2), rnd(1.8, 3.4), rnd(0.25, 0.45), rnd(1, 1.7), c, rnd(0.45, 0.65), 0.03);
  }
  for (let i = 0; i < 2; i++) puff(x - d[0] * 1.1, y - d[1] * 1.1 + 0.05, z - d[2] * 1.1, rnd(-0.15, 0.15), rnd(0.5, 0.9), rnd(-0.15, 0.15), rnd(0.7, 1.2), 0.06, 0.5, c, 0.35, 0.1);
}

/* ---------- the frame ---------- */
function tickFx(dt) {
  tickGlass(dt);
  for (let i = tracers.length - 1; i >= 0; i--) {
    const tr = tracers[i]; tr.t += dt;
    let head = pathFlown(tr), tail = Math.max(Math.min(tr.start, head), head - tr.trail);   // the drag brakes the streak as it brakes the bullet
    // the siege shield: a bystander's bullet crosses the field — a ripple and an electric slap exactly where it passes
    if (!tr.domed && head > (tr.lastHead ?? tr.start)) {
      const p0 = pointOn(tr, tr.lastHead ?? tr.start), p1 = pointOn(tr, head);
      const dh = domeCross(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
      if (dh) {
        const vx = p1[0] - p0[0], vy = p1[1] - p0[1], vz = p1[2] - p0[2], den = vx * vx + vy * vy + vz * vz;
        const k = den > 1e-9 ? Math.max(0, Math.min(1, ((dh[0] - p0[0]) * vx + (dh[1] - p0[1]) * vy + (dh[2] - p0[2]) * vz) / den)) : 1;
        tr.len = Math.min(tr.len, (tr.lastHead ?? tr.start) + (head - (tr.lastHead ?? tr.start)) * k);
        head = Math.min(head, tr.len); tail = Math.max(Math.min(tr.start, head), head - tr.trail);
        tr.domed = true; domeHit(dh[0], dh[1], dh[2], 0.8);
      }
    }
    tr.lastHead = head;
    if (!tr.done && tr.bounce && head > tr.leg1 && tr.leg !== 1) {   // the glance: sparks at the face, then the second streak
      const at = pointOn(tr, tr.leg1);
      const bd = tr.bounce.d;   // sparks along the way it goes off, a scuff of dust
      for (let n = 0; n < 9; n++) { const v = rnd(2, 9); puff(at[0], at[1], at[2], bd[0] * v + rnd(-1.2, 1.2), bd[1] * v + rnd(0.2, 1.8), bd[2] * v + rnd(-1.2, 1.2), rnd(0.1, 0.26), 0.032, 0.008, 0xffc873, 0.95, -9); }
      for (let n = 0; n < 3; n++) puff(at[0], at[1], at[2], bd[0] * rnd(0.5, 2) + rnd(-0.4, 0.4), rnd(0.2, 0.8), bd[2] * rnd(0.5, 2) + rnd(-0.4, 0.4), rnd(0.3, 0.5), 0.05, 0.28, 0xa8a29a, 0.4, -1);
      if (ricoFn) ricoFn(at[0], at[1], at[2]);
      tr.leg = 1; armLeg(tr, tr.bounce.o, tr.bounce.d, tr.bounce.len, tr.bounce.speed, tr.bounce.walls);
    }
    if (!tr.done) { const local = tr.leg === 1 ? head - tr.leg1 : head; passFences(tr, local); while (tr.out && tr.out.length && tr.out[0] <= local) wallExit(tr, onPath(tr, head), tr.out.shift()); while (tr.plates.length && tr.plates[0] <= local) platePass(tr, tr.plates.shift()); if (tr.glass.length) passGlass(tr, local, dirAt(tr)); if (tr.cars.length) passCarGlass(tr.cars, local, tr.w, tr.d, tr.len); }
    if (!tr.done && head >= tr.len) {
      tr.done = true;
      const handled = showImpact(tr);
      if (tr.onArrive && !tr.domed && !handled) tr.onArrive();
    }
    if (tr.done) { tr.fade += dt; tr.op = Math.max(0, Math.min(tr.op, 0.85 - tr.fade * 14)); if (tr.fade > 0.07) { dropTracer(tr); tracers.splice(i, 1); } continue; }
    tr.tail = streakOn(tr, tail); tr.tail[1] -= 0.05; tr.head = streakOn(tr, head);
  }
  drawStreaks();
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt;
    if (p.t >= p.life) { parts.splice(i, 1); free.push(p); continue; }
    p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  PQ.copy(camera.quaternion);   // every quad faces the camera
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i], k = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * k;
    PM.compose(PV.set(p.x, p.y, p.z), PQ, PS.set(s, s, s));
    partMesh.setMatrixAt(i, PM); partMesh.setColorAt(i, p.c); partOp.setX(i, p.op * (1 - k));
  }
  partMesh.count = parts.length;
  partMesh.instanceMatrix.needsUpdate = true;
  if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
  partOp.needsUpdate = true;
  {   // the damage numbers rise and fade over the world point of the hit
    const w = window.innerWidth, h = window.innerHeight;
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; f.t += dt;
      if (f.t > 0.9) { f.el.remove(); floats.splice(i, 1); continue; }
      V.set(f.x, f.y + f.t * 0.9, f.z).project(camera);
      if (V.z > 1) { f.el.style.opacity = '0'; continue; }
      f.el.style.transform = 'translate(-50%,-100%) translate(' + ((V.x + 1) / 2 * w).toFixed(0) + 'px,' + ((1 - V.y) / 2 * h).toFixed(0) + 'px)';
      f.el.style.opacity = String(f.t < 0.55 ? 1 : Math.max(0, 1 - (f.t - 0.55) / 0.35));
    }
  }
  for (let i = HOLES.list.length - 1; i >= 0; i--) {
    const d = HOLES.list[i]; d.t += dt;
    if (d.t >= DECAL_LIFE) HOLES.drop(i); else if (d.t > DECAL_LIFE - 4) { d.op = (DECAL_LIFE - d.t) / 4; HOLES.changed(); }
  }
  HOLES.flush();
  for (let i = pending.length - 1; i >= 0; i--) { const p = pending[i]; p.t -= dt; if (p.t <= 0) { spawnCase(p.w, p.port, p.right, p.up, p.back); pending.splice(i, 1); } }
  for (const pool of SHELL_POOLS) {
    const L = pool.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const s = L[i]; s.t += dt;
      if (s.t >= s.life) { L.splice(i, 1); pool.free.push(s); continue; }
      if (!s.sleep) {
        s.vy -= 9.81 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        if (s.spin > 0.01) { SQ.setFromAxisAngle(s.ax, s.spin * dt); s.q.premultiply(SQ); }
        const g0 = groundH(s.x, s.z, s.y); let g = g0 + walkH(s.x, s.z), kind = 'ground';
        const b = buildingAt(s.x, s.z, s.y);
        const top = b && (b.y ?? g0 + (b.top || 12));
        if (b && s.y >= top - 0.1) { g = top; kind = 'roof'; }   // fired from a roof: the case stays on it
        else if (g > g0 + 0.01) kind = 'step';
        if (s.y <= g + s.r && s.vy < 0) {
          s.y = g + s.r;
          const sp = -s.vy;
          if (sp > 0.9 && kind === 'ground' && hardGround(s.x, s.z)) kind = 'road';
          if (sp > 0.7 && s.b < 3) {
            s.vy = sp * 0.32; s.vx *= 0.55; s.vz *= 0.55; s.spin *= 0.45; s.b++;
            s.ax.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
            if (shellBounceFn && sp > 0.9) shellBounceFn([s.x, s.y, s.z], sp, kind);
          } else {   // spent: lie on the side and stay
            s.sleep = true; s.vx = s.vy = s.vz = 0; s.spin = 0;
            const a = rnd(0, 6.283); s.q.setFromUnitVectors(SY, V.set(Math.cos(a), 0, Math.sin(a)));
            s.y = g + s.r * 0.95;
            if (shellBounceFn && sp > 0.9 && s.b === 0) shellBounceFn([s.x, s.y, s.z], sp, kind);
          }
        }
      }
      s.op = s.t > s.life - 1.5 ? (s.life - s.t) / 1.5 : 1;
    }
    for (let i = 0; i < L.length; i++) {
      const s = L[i];
      PM.compose(PV.set(s.x, s.y, s.z), s.q, PS.set(s.sx, s.sy, s.sx));
      pool.mesh.setMatrixAt(i, PM); pool.mesh.setColorAt(i, s.c); pool.op.setX(i, s.op);
    }
    pool.mesh.count = L.length;
    pool.mesh.instanceMatrix.needsUpdate = true;
    if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
    pool.op.needsUpdate = true;
  }
}
function clearFx() {
  clearGlass();
  tracers.length = 0; byBid.clear(); drawStreaks();
  free.push(...parts); parts.length = 0; partMesh.count = 0;
  for (const f of floats) f.el.remove(); floats.length = 0;
  HOLES.clear(); HOLES.flush();
  pending.length = 0;
  for (const pool of SHELL_POOLS) { pool.free.push(...pool.list); pool.list.length = 0; pool.mesh.count = 0; }
}

// one of each mark that is made only in a firefight (a hole, a tracer, a shell), out of the scene: the game's models put them
// into the warm-up of the city (mp.js loadModels), so the first shot does not wait for their shaders and textures
function fxSamples() {
  fenceIdx();   // the fences the bullets meet: built now, not at the first shot
  const shells = SHELL_POOLS.map(({ mesh }) => {
    const sample = new THREE.InstancedMesh(mesh.geometry, mesh.material, 1);
    sample.setColorAt(0, new THREE.Color());   // the same instanceColor shader variant as the pool
    return sample;
  });
  const streak = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]); streak.setAttribute('color', new THREE.Float32BufferAttribute(new Array(8).fill(1), 4));
  const puffs = new THREE.InstancedMesh(partGeo, partMat, 1); puffs.setColorAt(0, new THREE.Color(1, 1, 1));
  return [...glassSamples(), HOLES.sample(), new THREE.LineSegments(streak, STREAKS.material), ...shells, puffs];
}

export { bladeImpact, bodyImpact, fxSamples, tracerShot, bindTracer, hitTracer, tickFx, clearFx, dmgFloat, ejectShell, ejectSpark, onShellBounce, onFencePass, onRico, onPuddleHit, WALL_MAT, hardGround, fenceSight, fenceStop, muzzleSmoke, powderSmoke };

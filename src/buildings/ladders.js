import * as THREE from 'three';
import { BLD, COL, inBuilding, inWater, onRoad } from '../world/data.js';
import { terrainH, walkLift } from '../world/terrain.js';
import { camera, scene } from '../render/renderer.js';
import { LITE } from '../render/device.js';
import { BAKED } from '../render/world-space.js';
import { drawBaked } from '../world/bake.js';
import { std } from '../render/materials.js';
import { GB, polyA } from '../core/geometry.js';
import { due, pause } from '../core/pause.js';
import { edgeN, hash, pip } from '../core/util.js';
import { roofY } from './roofs.js';

/* ---------- fire ladders up to the roofs ----------
   The vertical steel ladder of a Soviet block (П1): two angle rails 0.5 m apart on brackets bolted to the wall through
   plates, a round rung every 0.3 m, on two in three ladders of 12 m and more a safety cage of hoops and strips from 2.8 m over the
   ground to the top, and at the top the rails carried 1.1 m over the parapet, with a grated bridge over it and rails
   down onto the roof.

   Who wants one (src/buildings/buildings.js, series.js): every block of the standard series — in the middle of an end
   wall, where the end has no windows (a gable end of a pitched block: up to the ridge); a generic house of 9 m and more
   to the eaves and 150 m² and more in plan — on a gable end of a pitched roof, else on its shortest free wall (not one
   with balconies or entrances), at a pier between two bays of windows, the middle one first and then the next ones out.
   A block longer than 50 m takes two.

   buildLadders, once the whole city stands, keeps a place only where the body can come to it and leave it: open
   ground in front (no house, water, roadway, fence, lamp or post within reach), the roof behind the wall the house
   registered (src/buildings/roofs.js) and not steeper there than one in one, and the drawn roof agreeing with the
   cadastre height the game server shoots by (server/world.mjs): the server's roof no more than 1 m over the feet of one
   standing at the top (else his shots would start inside the house) and no more than 2 m under them (the server's
   grenades land on its roof). Two ladders stand no nearer than 25 m; the tallest houses choose first.

   The body climbs them in src/game/player.js (ladderGrab here finds the one within reach); the others are seen
   climbing by ladderOn (src/game/mp.js). The model is drawn by a few instance pools around the camera, refilled as it
   moves: the full ladder (sections of 0.9 m, brackets every 2.7 m, the cage, the top) within 230 m, two bare rails out
   to 900 m, nothing farther — five draw calls for the whole city. On a phone and on Intel's built-in graphics (LITE) the
   full ones go out to where a rail is a seventh of a pixel: 100 m for the plain eye, farther through a scope. */
const LAD = [], WANT = [], LG = new Map(), LCELL = 32, SPACING = 25, SEC = 0.9, OFF = 0.19, HALF = 0.25, STAND = 0.6;
const NEAR = 230, FAR = 900, CAGE_H = 12, CAGE_SHARE = 0.65, CAGE_FROM = 2.8;
const OWN = [];   // the ladders a landmark hangs by itself (ladderAdd)
const lkey = (i, j) => (i + 2000) * 4096 + (j + 2000);
const LSTAT = { want: 0, built: 0, cage: 0, pitched: 0, why: {} };
/* a house asks for ladders: opts are the places in order of preference { x, z, nx, nz } (the foot on the face of the
   wall, the outward normal), c0..c1 its own walking-collision segments, n how many it may take */
function ladderWant(bid, opts, c0, c1, n = 1) { if (opts.length) WANT.push({ bid, opts, c0, c1, n }); }
/* the ladder of a landmark, hung where its model has it and not looked for (the TV tower: src/landmarks/tv-tower-plan.mjs):
   the foot x, z, the normal nx, nz, the ground g, the top wt and the floor behind it yr, absolute; over: how far behind it
   the body is set down (0.75 m), paint(y): its colour at the absolute height y. It has a cage and no brackets and no
   bridge over a parapet (the model holds it); its rails and rungs go on 0.9 m over the top, and it does not count among
   the neighbours of the fire ladders nor for the bots (tools/ladders.js) */
function ladderAdd(o) { OWN.push({ ...o, own: true, tx: o.nz, tz: -o.nx, n: Math.max(1, Math.floor((o.wt - o.g - 0.35) / SEC)), cage: true, pitched: false }); }
/* the places of a generic house: on each wall of 4 m or more that is not busy (balconies, entrances: busy holds their
   edge numbers) the piers between bays of windows, the middle first. roof: the house's roof (roofs.js); of a gable
   (k 1) the gable ends come first, at the pier nearest the ridge — the ladder climbs to the top of the gable */
function ladderEdges(outer, bay, busy, roof) {
  const out = [], n = outer.length >> 1, o = roof && roof.k === 1 ? roof.o : null;
  for (let i = 0; i < n; i++) {
    const [nx, nz, L] = edgeN(outer, i); if (L < 4 || (busy && busy.has(i))) continue;
    const j = (i + 1) % n, x1 = outer[2 * i], z1 = outer[2 * i + 1], dx = outer[2 * j] - x1, dz = outer[2 * j + 1] - z1;
    const cnt = Math.max(1, Math.round(L / bay)), gable = o && Math.abs(nx * o.ux + nz * o.uz) > 0.9;
    let us = [];
    if (cnt >= 2) { const m = Math.floor(cnt / 2); for (let k = 0; k < cnt - 1; k++) { const a = m + (k % 2 ? -1 : 1) * Math.ceil(k / 2); if (a >= 1 && a <= cnt - 1) us.push(a / cnt); } }
    else us = [0.5];
    if (gable) {   // nearest the ridge line first: the top of the gable is there
      const ridge = u => Math.abs(-(x1 + dx * u - o.cx) * o.uz + (z1 + dz * u - o.cz) * o.ux);
      us.sort((a, b) => ridge(a) - ridge(b));
    }
    us.slice(0, 3).forEach((u, k) => out.push({ x: x1 + dx * u, z: z1 + dz * u, nx, nz, s: (gable ? 0 : o ? 200 : 0) + (L < 14 ? 0 : 100) + Math.abs(L - 10) + k * 0.01 }));
  }
  return out.sort((a, b) => a.s - b.s);
}
// why the place c of house w cannot take a ladder, or '' if it can; L is filled for it
function place(c, w, L) {
  const b = BLD[w.bid], r = b.rf; if (!r) return 'roof';
  const { x, z, nx, nz } = c, tx = nz, tz = -nx;
  for (const d of [0.5, 1.1]) for (const s of [-0.45, 0, 0.45]) { const px = x + nx * d + tx * s, pz = z + nz * d + tz * s; if (inBuilding(px, pz) || inWater(px, pz)) return 'blocked'; }
  if (onRoad(x + nx * 0.7, z + nz * 0.7, 0)) return 'road';
  let other = false; COL.near(x + nx * 0.5, z + nz * 0.5, 0.75, id => { if (id < w.c0 || id >= w.c1) other = true; }); if (other) return 'obstacle';
  const g = walkLift(x + nx * STAND, z + nz * STAND), g2 = walkLift(x + nx * 1.1, z + nz * 1.1); if (Math.abs(g2 - g) > 0.6) return 'slope';
  const wt = Math.max(r.wt, roofY(r, x, z));   // the top of the wall here: the parapet, the eaves, or the gable's edge
  if (wt - g < 6) return 'low';
  // the roof behind the wall: inside the outline, not a courtyard, not steeper than one in one
  for (const s of [-0.4, 0, 0.4]) { const px = x - nx * 0.8 + tx * s, pz = z - nz * 0.8 + tz * s;
    if (!pip(px, pz, b.ring) || (b.rh && b.rh.some(h => pip(px, pz, h)))) return 'edge'; }
  const dx = x - nx * 0.8, dz = z - nz * 0.8, yr = roofY(r, dx, dz);
  if (yr - wt > 0.8 || wt - yr > 0.8) return 'steep';
  const srv = terrainH(dx, dz) + b.top - yr; if (srv > 1 || srv < -2) return 'cadastre';
  const n = Math.max(1, Math.floor((wt - g - 0.35) / SEC));
  Object.assign(L, { x, z, nx, nz, tx, tz, g, wt, yr, bid: w.bid, n, cage: wt - g >= CAGE_H && hash(Math.round(x * 10) * 131 + Math.round(z * 10)) < CAGE_SHARE, pitched: r.k !== 0 });
  return '';
}
function nearLadder(x, z, d) {
  const i0 = Math.floor((x - d) / LCELL), i1 = Math.floor((x + d) / LCELL), j0 = Math.floor((z - d) / LCELL), j1 = Math.floor((z + d) / LCELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const L of LG.get(lkey(i, j)) || []) if (Math.hypot(L.x - x, L.z - z) < d) return true;
  return false;
}
/* the one within reach of the body at (x, z), its feet at alt, the keys pointing (wx, wz): { L, top } or null.
   From the ground (or the air) it takes the keys pushing at the wall in front of the rungs; on the roof, the keys
   pushing over the edge at the top of it (top: the body goes over the parapet onto the rungs) */
function ladderGrab(x, z, alt, wx, wz) {
  const l = LG.get(lkey(Math.floor(x / LCELL), Math.floor(z / LCELL))); if (!l) return null;
  for (const L of l) {
    const dx = x - L.x, dz = z - L.z, d = dx * L.nx + dz * L.nz, t = dx * L.tx + dz * L.tz; if (Math.abs(t) > 0.55) continue;
    const inN = wx * L.nx + wz * L.nz;
    if (d > 0.02 && d < 0.95 && inN < -0.3 && alt > L.g - 0.6 && alt < L.wt - 1.3) return { L, top: false };
    if (d <= 0.02 && d > -1.05 && inN > 0.3 && Math.abs(alt - L.yr) < 0.9) return { L, top: true };   // 0.9: on a pitched roof the slope by the eaves
  }
  return null;
}
// the ladder a body at (x, z) with its feet at feet hangs on (another player seen climbing), or null
function ladderOn(x, z, feet) {
  const l = LG.get(lkey(Math.floor(x / LCELL), Math.floor(z / LCELL))); if (!l) return null;
  for (const L of l) {
    const dx = x - L.x, dz = z - L.z, d = dx * L.nx + dz * L.nz, t = dx * L.tx + dz * L.tz;
    if (Math.abs(d - STAND) < 0.3 && Math.abs(t) < 0.4 && feet > L.g + 0.15 && feet < L.wt + 0.3) return L;
  }
  return null;
}

/* ---- the model, in the frame of the ladder: x along the wall, y up, z out of it (0 the face of the wall) ---- */
const W = [255, 255, 255];   // one paint per ladder: the instance colour
// a bar between two points, `sides` faces round it (the ends are hidden in what it joins)
function rod(G, a, b, r, sides = 6, rot = 0) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); d[0] /= L; d[1] /= L; d[2] /= L;
  const p = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let e1 = [d[1] * p[2] - d[2] * p[1], d[2] * p[0] - d[0] * p[2], d[0] * p[1] - d[1] * p[0]]; const l1 = Math.hypot(...e1); e1 = e1.map(v => v / l1);
  const e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
  const ring = k => { const t = rot + k / sides * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [e1[0] * c + e2[0] * s, e1[1] * c + e2[1] * s, e1[2] * c + e2[2] * s]; };
  for (let k = 0; k < sides; k++) {
    const n0 = ring(k), n1 = ring(k + 1), nm = ring(k + 0.5), P = (o, n) => [o[0] + n[0] * r, o[1] + n[1] * r, o[2] + n[2] * r];
    polyA(G, [P(a, n0), P(a, n1), P(b, n1), P(b, n0)], W, nm[0], nm[1], nm[2]);
  }
}
// a box, all six faces (ends: false leaves the two faces across u)
function blk(G, cx, cy, cz, hx, hy, hz, ends = true) {
  const P = (sx, sy, sz) => [cx + sx * hx, cy + sy * hy, cz + sz * hz];
  polyA(G, [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], W, 0, 0, 1); polyA(G, [P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1)], W, 0, 0, -1);
  polyA(G, [P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)], W, 0, 1, 0); polyA(G, [P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)], W, 0, -1, 0);
  if (ends) { polyA(G, [P(-1, -1, -1), P(-1, 1, -1), P(-1, 1, 1), P(-1, -1, 1)], W, -1, 0, 0); polyA(G, [P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)], W, 1, 0, 0); }
}
// the angle rails from y0 to y1: a web out of the wall and a flange to the outside at its front
function rails(G, y0, y1) {
  const h = (y1 - y0) / 2, ym = (y0 + y1) / 2;
  for (const s of [-1, 1]) {
    for (const [cx, cz, hx, hz] of [[s * HALF, OFF, 0.003, 0.025], [s * (HALF + 0.017), OFF + 0.022, 0.02, 0.003]]) {
      const P = (sx, sy, sz) => [cx + sx * hx, ym + sy * h, cz + sz * hz];
      polyA(G, [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], W, 0, 0, 1); polyA(G, [P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1)], W, 0, 0, -1);
      polyA(G, [P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)], W, -1, 0, 0); polyA(G, [P(1, -1, -1), P(1, -1, 1), P(1, 1, 1), P(1, 1, -1)], W, 1, 0, 0);
    }
  }
}
const rung = (G, y) => rod(G, [-HALF, y, OFF], [HALF, y, OFF], 0.011, 6);
// the cage: a hoop round the climber (a circle through the two rails, its front 0.62 m out of them) and five strips
const HR = 0.36, HZ = OFF + Math.sqrt(HR * HR - HALF * HALF), HA0 = Math.atan2(OFF - HZ, HALF), HA1 = Math.PI - HA0;
const hoopAt = a => [Math.cos(a) * HR, HZ + Math.sin(a) * HR];
function ladderGeos() {
  const sec = new GB(false), brk = new GB(false), cage = new GB(false), top = new GB(false), far = new GB(false);
  rails(sec, 0, SEC); for (let k = 0; k < 3; k++) rung(sec, 0.15 + 0.3 * k);   // a section: 0.9 m of rails, three rungs
  for (const s of [-1, 1]) { blk(brk, s * HALF, 0, (OFF - 0.025) / 2, 0.003, 0.02, (OFF - 0.025) / 2, false); blk(brk, s * HALF, 0, 0.005, 0.05, 0.07, 0.005); }   // a bracket and its plate on the wall
  for (let k = 0; k < 9; k++) { const a0 = HA0 + (HA1 - HA0) * k / 9, a1 = HA0 + (HA1 - HA0) * (k + 1) / 9, p = hoopAt(a0), q = hoopAt(a1); rod(cage, [p[0], 0.45, p[1]], [q[0], 0.45, q[1]], 0.009, 4, Math.PI / 4); }
  for (const deg of [-15, 35, 90, 145, 195]) { const p = hoopAt(deg * Math.PI / 180); rod(cage, [p[0], 0, p[1]], [p[0], SEC, p[1]], 0.008, 4, Math.PI / 4); }
  // the top: the rails rise 1.1 m over the wall, one more rung, a grated bridge over the parapet, its rails down onto the roof
  rails(top, 0, 1.1); rung(top, 0.3);
  blk(top, 0, -0.015, (OFF - 0.025 - 0.8) / 2, HALF + 0.02, 0.015, (OFF - 0.025 + 0.8) / 2);
  for (let k = 0; k < 6; k++) blk(top, 0, 0.003, -0.8 + 0.155 * (k + 0.5), HALF, 0.003, 0.008);   // the bars of the grating, a shade over the plate
  for (const s of [-1, 1]) { const x = s * HALF;
    rod(top, [x, 1.1, OFF], [x, 1.1, -0.8], 0.016, 6); rod(top, [x, 0.55, OFF], [x, 0.55, -0.8], 0.012, 6); rod(top, [x, -0.6, -0.8], [x, 1.116, -0.8], 0.016, 6); }
  // far: the two rails alone, a unit high (stretched to the ladder)
  for (const s of [-1, 1]) blk(far, s * HALF, 0.5, OFF, 0.02, 0.5, 0.03, false);
  return { sec, brk, cage, top, far };
}
// the paint, dark and matt: grey, green-grey, red lead gone brown, near black, faded brown, rusty
const PAINT = ['#34383b', '#3b4038', '#55372b', '#2b2e30', '#4a443d', '#5b3a26'];
const POOL = {};   // name → { m: InstancedMesh, cap }
function pool(name, G, mat, cap, shadow) {
  const geo = G.mesh(null).geometry; geo.deleteAttribute('color');
  const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.userData.noProbe = true;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
  if (BAKED) drawBaked(m); scene.add(m); POOL[name] = { m, cap }; return m;
}
async function buildLadders() {
  // the tallest first: of two neighbours within SPACING the taller keeps its ladder
  const top = w => BLD[w.bid].rf?.wt ?? 0; WANT.sort((p, q) => top(q) - top(p));
  LSTAT.want = WANT.length;
  for (const w of WANT) {
    if (due()) await pause();
    let got = 0;
    for (const c of w.opts) {
      if (nearLadder(c.x, c.z, SPACING)) { LSTAT.why.spacing = (LSTAT.why.spacing || 0) + 1; continue; }
      const L = {}, why = place(c, w, L); if (why) { LSTAT.why[why] = (LSTAT.why[why] || 0) + 1; continue; }
      L.col = new THREE.Color(PAINT[Math.floor(hash(Math.round(L.x * 10) * 7919 + Math.round(L.z * 10)) * PAINT.length)]);
      L.t0 = BAKED ? 0 : terrainH(L.x, L.z);   // the shaders lift every vertex by the terrain under it: the matrices hold heights over it (BAKED: nothing lifts them)
      LAD.push(L); const k = lkey(Math.floor(L.x / LCELL), Math.floor(L.z / LCELL)); let l = LG.get(k); if (!l) LG.set(k, l = []); l.push(L);
      if (L.cage) LSTAT.cage++; if (L.pitched) LSTAT.pitched++;
      if (++got >= w.n) break;
    }
  }
  LSTAT.built = LAD.length;
  for (const L of OWN) { L.t0 = BAKED ? 0 : terrainH(L.x, L.z); LAD.push(L); const k = lkey(Math.floor(L.x / LCELL), Math.floor(L.z / LCELL)); let l = LG.get(k); if (!l) LG.set(k, l = []); l.push(L); }
  if (!LAD.length) return 0;
  // the reach of a ladder spans the border of a grab cell: list it in the neighbouring cells too
  for (const L of LAD) { const i = Math.floor(L.x / LCELL), j = Math.floor(L.z / LCELL);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { if (!di && !dj) continue; const fx = (i + di + 0.5) * LCELL, fz = (j + dj + 0.5) * LCELL;
      if (Math.abs(fx - L.x) < LCELL / 2 + 1.2 && Math.abs(fz - L.z) < LCELL / 2 + 1.2) { const k = lkey(i + di, j + dj); let l = LG.get(k); if (!l) LG.set(k, l = []); l.push(L); } } }
  const G = ladderGeos(), mat = std({ roughness: 0.75, metalness: 0.1 }, 'ladder');
  pool('sec', G.sec, mat, 9000, true); pool('brk', G.brk, mat, 3200, true); pool('cage', G.cage, mat, 8000, true); pool('top', G.top, mat, 400, true); pool('far', G.far, mat, 4000, false);
  ladTick(true);
  return LAD.length;
}
/* The pools around the camera, refilled when it has moved 12 m: the nearest ladders whole (as many as the pools hold),
   the rest within FAR as two rails. A matrix is a turn about y (the ladder's normal) and a lift. */
let lastX = 1e9, lastZ = 1e9, lastR = 0;
const nearR = () => (LITE ? Math.min(NEAR, 65 * camera.projectionMatrix.elements[5]) : NEAR);
function put(P, L, y, sy = 1) {
  if (P.n >= P.cap) return; const e = P.m.instanceMatrix.array, o = P.n * 16, c = L.nz, s = L.nx;
  e[o] = c; e[o + 1] = 0; e[o + 2] = -s; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = sy; e[o + 6] = 0; e[o + 7] = 0;
  e[o + 8] = s; e[o + 9] = 0; e[o + 10] = c; e[o + 11] = 0; e[o + 12] = L.x; e[o + 13] = y - L.t0; e[o + 14] = L.z; e[o + 15] = 1;
  const k = P.n * 3, ca = P.m.instanceColor.array, col = L.paint ? L.paint(y) : L.col; ca[k] = col.r; ca[k + 1] = col.g; ca[k + 2] = col.b; P.n++;
}
function ladTick(force) {
  if (!LAD.length) return;
  const x = camera.position.x, z = camera.position.z, r = nearR(); if (!force && Math.hypot(x - lastX, z - lastZ) < 12 && Math.abs(r - lastR) < 20) return; lastX = x; lastZ = z; lastR = r;
  const near = [], far = [];
  for (const L of LAD) { const d = Math.hypot(L.x - x, L.z - z); if (d < r) near.push([d, L]); else if (d < FAR) far.push(L); }
  near.sort((a, b) => a[0] - b[0]);
  const S = { sec: { ...POOL.sec, n: 0 }, brk: { ...POOL.brk, n: 0 }, cage: { ...POOL.cage, n: 0 }, top: { ...POOL.top, n: 0 }, far: { ...POOL.far, n: 0 } };
  for (const [, L] of near) {
    if (S.sec.n + L.n > S.sec.cap || S.top.n >= S.top.cap) { far.push(L); continue; }
    for (let k = L.own ? 0 : 1; k <= L.n; k++) { const y0 = L.wt - k * SEC; put(S.sec, L, y0); if (!L.own && (k - 1) % 3 === 0) put(S.brk, L, y0 + SEC / 2); if (k && L.cage && y0 >= L.g + CAGE_FROM) put(S.cage, L, y0); }
    if (!L.own) put(S.top, L, L.wt);
  }
  for (const L of far) { const y0 = L.wt - L.n * SEC; put(S.far, L, y0, L.wt + 1.1 - y0); }
  for (const P of Object.values(S)) {
    const m = P.m; m.count = P.n;
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, P.n * 16); m.instanceMatrix.needsUpdate = true;
    m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, P.n * 3); m.instanceColor.needsUpdate = true;
  }
}

export { LAD, LSTAT, STAND, buildLadders, ladTick, ladderAdd, ladderEdges, ladderGrab, ladderOn, ladderWant };

import * as THREE from 'three';
import { BLD, COL, inBuilding, inWater, onRoad } from '../world/data.js';
import { terrainH, walkLift } from '../world/terrain.js';
import { camera, scene } from '../render/renderer.js';
import { std } from '../render/materials.js';
import { GB, polyA } from '../core/geometry.js';
import { due, pause } from '../core/pause.js';
import { edgeN, hash, pip } from '../core/util.js';
import { roofY } from './roofs.js';

/* ---------- fire ladders up to the roofs of the big tall houses ----------
   The vertical steel ladder of a Soviet block (П1): two flat rails 0.5 m apart on brackets out of the wall, a round
   rung every 0.3 m, the rails carried over the parapet and down onto the roof as a handhold. Every house of the
   standard series with a flat roof (src/buildings/series.js) wants one on an end wall, in the middle where the end
   has no windows (two on a block over 70 m, one at each end); a generic house with a flat roof, 12 m or more to the
   eaves and 250 m² or more in plan, on its shortest free wall at a pier between two bays of windows.

   buildLadders, once the whole city stands, keeps a place only where the body can come to it and leave it: open
   ground in front (no house, water, roadway, fence, lamp or tree within reach), the roof behind the parapet the house
   registered (src/buildings/roofs.js), and the drawn roof within 1.5 m of the cadastre height the game server shoots
   by (server/world.mjs: a body on the roof stays above the server's roof line, so it shoots and is shot as it sees).
   Two ladders stand no nearer than 35 m: a block of several outlines gets one, the tallest part first.

   The body climbs them in src/game/player.js (ladderGrab here finds the one within reach). The model is instanced in
   tiles of 400 m — a section of 0.9 m with three rungs, a pair of brackets every 2.7 m, the handholds on top — and a
   tile beyond 550 m of the camera is not drawn: the rails are thinner than a pixel there. */
const LAD = [], WANT = [], LG = new Map(), LCELL = 32, SPACING = 35, SEC = 0.9, OFF = 0.19, HALF = 0.25;
const lkey = (i, j) => (i + 2000) * 4096 + (j + 2000);
const LSTAT = { want: 0, built: 0, why: {} };
/* a house asks for a ladder: opts are the places in order of preference { x, z, nx, nz } (the foot on the face of
   the wall, the outward normal), c0..c1 its own walking-collision segments, two: a long block may take a second */
function ladderWant(bid, opts, c0, c1, two) { if (opts.length) WANT.push({ bid, opts, c0, c1, two }); }
// the places of a generic house: a point on each wall of 4 m or more, the short walls first (the ends, no balconies
// nor entrances), each at the pier between the two middle bays so the rails pass between the windows
function ladderEdges(outer, bay) {
  const out = [], n = outer.length >> 1;
  for (let i = 0; i < n; i++) {
    const [nx, nz, L] = edgeN(outer, i); if (L < 4) continue;
    const j = (i + 1) % n, cnt = Math.max(1, Math.round(L / bay)), u = cnt >= 2 ? Math.floor(cnt / 2) / cnt : 0.5, x1 = outer[2 * i], z1 = outer[2 * i + 1];
    out.push({ x: x1 + (outer[2 * j] - x1) * u, z: z1 + (outer[2 * j + 1] - z1) * u, nx, nz, s: (L < 14 ? 0 : 100) + Math.abs(L - 10) });
  }
  return out.sort((a, b) => a.s - b.s);
}
// why the place c of house w cannot take a ladder, or '' if it can; L is filled for it
function place(c, w, L) {
  const b = BLD[w.bid], r = b.rf; if (!r || r.k !== 0) return 'roof';
  const { x, z, nx, nz } = c, tx = nz, tz = -nx;
  for (const d of [0.5, 1.1]) for (const s of [-0.45, 0, 0.45]) { const px = x + nx * d + tx * s, pz = z + nz * d + tz * s; if (inBuilding(px, pz) || inWater(px, pz)) return 'blocked'; }
  if (onRoad(x + nx * 0.7, z + nz * 0.7, 0)) return 'road';
  let other = false; COL.near(x + nx * 0.5, z + nz * 0.5, 0.75, id => { if (id < w.c0 || id >= w.c1) other = true; }); if (other) return 'obstacle';
  const g = walkLift(x + nx * 0.5, z + nz * 0.5), g2 = walkLift(x + nx * 1.1, z + nz * 1.1); if (Math.abs(g2 - g) > 0.6) return 'slope';
  if (r.wt - g < 6) return 'low';
  // the roof behind the parapet: inside the outline, not a courtyard, under the top of the wall
  for (const s of [-0.4, 0, 0.4]) { const px = x - nx * 0.8 + tx * s, pz = z - nz * 0.8 + tz * s;
    if (!pip(px, pz, b.ring) || (b.rh && b.rh.some(h => pip(px, pz, h)))) return 'edge'; }
  const dx = x - nx * 0.8, dz = z - nz * 0.8, yr = roofY(r, dx, dz);
  if (Math.abs(yr - (terrainH(dx, dz) + b.top)) > 1.5) return 'cadastre';
  Object.assign(L, { x, z, nx, nz, tx, tz, g, wt: r.wt, yr, bid: w.bid });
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
    if (d <= 0.02 && d > -1.05 && inN > 0.3 && Math.abs(alt - L.yr) < 0.5) return { L, top: true };
  }
  return null;
}

// the parts in the frame of the ladder: x along the wall, y up, z out of it (0 the face of the wall)
function bar(G, x0, x1, y0, y1, z0, z1, col) {   // a bar along one axis: its four long faces, the ends are hidden
  const lx = x1 - x0, ly = y1 - y0, lz = z1 - z0, P = (a, b, c) => [a, b, c];
  if (ly >= lx && ly >= lz) {   // upright
    polyA(G, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], col, 0, 0, 1); polyA(G, [P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)], col, 0, 0, -1);
    polyA(G, [P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)], col, -1, 0, 0); polyA(G, [P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0)], col, 1, 0, 0);
  } else if (lx >= lz) {   // across the wall: a rung
    polyA(G, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], col, 0, 0, 1); polyA(G, [P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)], col, 0, 0, -1);
    polyA(G, [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], col, 0, 1, 0); polyA(G, [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], col, 0, -1, 0);
  } else {   // out of the wall: a bracket, a handhold
    polyA(G, [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], col, 0, 1, 0); polyA(G, [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], col, 0, -1, 0);
    polyA(G, [P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)], col, -1, 0, 0); polyA(G, [P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0)], col, 1, 0, 0);
  }
}
function ladderGeos() {
  const W = [255, 255, 255], sec = new GB(false), brk = new GB(false), top = new GB(false);
  for (const s of [-1, 1]) bar(sec, s * HALF - 0.014, s * HALF + 0.014, 0, SEC, OFF - 0.03, OFF + 0.03, W);   // the rails, bars 60 × 28 mm
  for (let k = 0; k < 3; k++) { const y = 0.15 + 0.3 * k; bar(sec, -HALF, HALF, y - 0.013, y + 0.013, OFF - 0.013, OFF + 0.013, W); }   // the rungs, 26 mm
  for (const s of [-1, 1]) bar(brk, s * HALF - 0.006, s * HALF + 0.006, -0.025, 0.025, 0, OFF - 0.03, W);   // the brackets into the wall
  // over the parapet: the rails rise 1 m, bend over it and come down 0.6 m onto the roof behind it
  for (const s of [-1, 1]) { const x0 = s * HALF - 0.014, x1 = s * HALF + 0.014;
    bar(top, x0, x1, 0, 1.0, OFF - 0.03, OFF + 0.03, W); bar(top, x0, x1, 0.96, 1.0, -0.6, OFF - 0.03, W); bar(top, x0, x1, -0.6, 0.96, -0.63, -0.57, W);
    bar(top, x0 + s * 0.004, x1 - s * 0.004, -0.025, 0.025, 0, OFF - 0.03, W); }
  bar(top, -HALF, HALF, 0.45 - 0.013, 0.45 + 0.013, OFF - 0.013, OFF + 0.013, W);
  return [sec, brk, top].map(g => { const geo = g.mesh(null).geometry; geo.deleteAttribute('color'); return geo; });   // one paint per ladder: the instance colour
}
// the paint, dark and matt: grey, green-grey, red lead gone brown, near black, faded brown
const PAINT = ['#34383b', '#3b4038', '#55372b', '#2b2e30', '#4a443d'];
const MESHES = [];
async function buildLadders() {
  // the tallest first: of two neighbours within SPACING the taller keeps its ladder
  WANT.sort((p, q) => (BLD[q.bid].rf?.wt ?? 0) - (BLD[p.bid].rf?.wt ?? 0));
  LSTAT.want = WANT.length;
  for (const w of WANT) {
    if (due()) await pause();
    let got = 0;
    for (const c of w.opts) {
      if (nearLadder(c.x, c.z, SPACING)) { LSTAT.why.spacing = (LSTAT.why.spacing || 0) + 1; continue; }
      const L = {}, why = place(c, w, L); if (why) { LSTAT.why[why] = (LSTAT.why[why] || 0) + 1; continue; }
      LAD.push(L); const k = lkey(Math.floor(L.x / LCELL), Math.floor(L.z / LCELL)); let l = LG.get(k); if (!l) LG.set(k, l = []); l.push(L);
      if (++got >= (w.two ? 2 : 1)) break;
    }
  }
  LSTAT.built = LAD.length;
  if (!LAD.length) return 0;
  // the reach of a ladder spans the border of a grab cell: list it in the neighbouring cells too
  for (const L of LAD) { const i = Math.floor(L.x / LCELL), j = Math.floor(L.z / LCELL);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { if (!di && !dj) continue; const fx = (i + di + 0.5) * LCELL, fz = (j + dj + 0.5) * LCELL;
      if (Math.abs(fx - L.x) < LCELL / 2 + 1.2 && Math.abs(fz - L.z) < LCELL / 2 + 1.2) { const k = lkey(i + di, j + dj); let l = LG.get(k); if (!l) LG.set(k, l = []); l.push(L); } } }
  const [gSec, gBrk, gTop] = ladderGeos(), mat = std({ roughness: 0.75, metalness: 0.1 }, 'ladder');
  const tiles = new Map();
  for (const L of LAD) { const k = lkey(Math.floor(L.x / 400), Math.floor(L.z / 400)); let t = tiles.get(k); if (!t) tiles.set(k, t = []); t.push(L); }
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), S1 = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), col = new THREE.Color(), bx = new THREE.Box3();
  for (const list of tiles.values()) {
    if (due()) await pause();
    let cx = 0, cz = 0, nS = 0, nB = 0; for (const L of list) { cx += L.x / list.length; cz += L.z / list.length; L.n = Math.max(1, Math.floor((L.wt - L.g - 0.35) / SEC)); nS += L.n; nB += Math.ceil(L.n / 3); }
    const mS = new THREE.InstancedMesh(gSec, mat, nS), mB = new THREE.InstancedMesh(gBrk, mat, nB), mT = new THREE.InstancedMesh(gTop, mat, list.length);
    let iS = 0, iB = 0, iT = 0; bx.makeEmpty();
    for (const L of list) {
      q.setFromAxisAngle(up, Math.atan2(L.nx, L.nz)); col.set(PAINT[Math.floor(hash(Math.round(L.x * 10) * 7919 + Math.round(L.z * 10)) * PAINT.length)]);
      const t0 = terrainH(L.x, L.z), y = L.wt - t0;   // the shaders lift every vertex by the terrain under it
      for (let k = 1; k <= L.n; k++) { M.compose(p.set(L.x - cx, y - k * SEC, L.z - cz), q, S1); mS.setMatrixAt(iS, M); mS.setColorAt(iS++, col);
        if ((k - 1) % 3 === 0) { M.compose(p.set(L.x - cx, y - k * SEC + SEC / 2, L.z - cz), q, S1); mB.setMatrixAt(iB, M); mB.setColorAt(iB++, col); } }
      M.compose(p.set(L.x - cx, y, L.z - cz), q, S1); mT.setMatrixAt(iT, M); mT.setColorAt(iT++, col);
      bx.expandByPoint(p.set(L.x - cx - 2, L.g - 1, L.z - cz - 2)); bx.expandByPoint(p.set(L.x - cx + 2, L.wt + 1.5, L.z - cz + 2));
    }
    const sphere = bx.getBoundingSphere(new THREE.Sphere());
    for (const m of [mS, mB, mT]) { m.position.set(cx, 0, cz); m.boundingSphere = sphere; m.castShadow = m.receiveShadow = true; m.userData.noProbe = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; scene.add(m); }
    MESHES.push({ cx: cx + sphere.center.x, cz: cz + sphere.center.z, r: sphere.radius, ms: [mS, mB, mT] });
  }
  ladTick(true);
  return LAD.length;
}
// a tile far from the camera is not drawn (the shadow passes skip it too)
let lastTick = 0;
function ladTick(now) {
  const t = performance.now(); if (!now && t - lastTick < 300) return; lastTick = t;
  const x = camera.position.x, z = camera.position.z;
  for (const T of MESHES) { const on = Math.hypot(T.cx - x, T.cz - z) - T.r < 550; if (T.ms[0].visible !== on) for (const m of T.ms) m.visible = on; }
}

export { LAD, LSTAT, buildLadders, ladTick, ladderEdges, ladderGrab, ladderWant };

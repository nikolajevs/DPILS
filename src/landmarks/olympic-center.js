import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { LMF, LMWHITE, lmW } from './core.js';
import { lmBar, lmBoxL, lmLathe, lmLit } from './helpers.js';
import { OCF } from './tiles.js';
import { lmFlag } from './university.js';
import { GB, polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { area2, hb, pip, reversed, sh, triangulate } from '../core/util.js';
import { addLight } from '../world/lamp-light.js';
import { COL, M_PAVE } from '../world/data.js';
import { WALL_TAG } from '../world/climb-tags.mjs';
import { OC_RAIL_H, OC_RAIL_L } from '../world/landmark-fences.mjs';
import { wallSegment } from '../buildings/roofs.js';
import { TERR, bridgeOf, subTris, terrainH } from '../world/terrain.js';
import { scene } from '../render/renderer.js';
import { OC_BODY, OC_WALK, ocOffset, ocWalkChain } from '../buildings/passage-holes.mjs';
import { OCP, lmPondBridge } from '../world/olympic-pond.js';
import { standPost } from '../world/street-posts.js';

/* ---- Daugavpils Olimpiskais centrs, Stadiona iela 1 (2009–2010) ----
   The ice arena, the pools, the gyms and the conference hall under one roof, wrapped in a ribbon of brushed
   aluminium cassettes that rises and falls round the whole building with a matrix of LED dots in it (red or cool
   blue at night). Built from the LGIA lidar (2017, the points of the building over the plaza) and the owner's
   photographs:
   - the wave: its top edge measured round the outline (15 m at the low point by the entrance, 18.9 m over the glass
     end and the drum, 20 m at the back corner by the stadium); its lower edge from the photographs — 5.7 m over the
     entrance doors, sweeping up to 12.6 m over the two-storey glass end towards the round corner;
   - the front towards Balvu iela: the curtain wall under the wave, the name in white letters on the glass over the
     doors, glass canopies, and the cantilevered balcony of the upper foyer round the glass end and along the side;
   - the drum over the pond: exposed concrete on a cantilever with a ribbon of windows under the wave. Under it the
     covered walkway (OSM 842382228) runs from the arch on the front to the back corner: open, walkable and shootable
     through (its footprint hole: src/buildings/passage-holes.mjs, the collision: passages.js);
   - the roofs: the arena's barrel vault (crown 18.75 m, the axis 23.5° off the frame, 47 m between the eaves), the
     flat roof of the pools (15.75 m), the low back block (13.6 m), the foyer strip behind the wave (12.6 m);
   - the steel escape stair at the end of the balcony, up to a door at 12 m (the lidar sees its top landing): the
     stair and the balcony are walked on (bridges, src/world/terrain.js).
   Frame oc (LMF.oc): u from the middle of the building towards Balvu iela (NNW), v along the front towards the pond. */

const f = LMF.oc;
const at = (u, v, y) => { const w = lmW(f, u, v); return [w[0], y, w[1]]; };
const wdir = (du, dv) => [du * f[2] - dv * f[3], du * f[3] + dv * f[2]];   // a local direction in the world
const P = OC_BODY, NB = P.length;

// the outline: edges with their length, direction, inward normal (the ring runs clockwise in u, v) and where they start
const E = []; let PER = 0;
for (let i = 0; i < NB; i++) { const a = P[i], b = P[(i + 1) % NB], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; E.push({ L, t, n: [t[1], -t[0]], s0: PER }); PER += L; }
const MIT = P.map((p, i) => { const a = E[(i - 1 + NB) % NB].n, b = E[i].n, den = Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [(a[0] + b[0]) / den, (a[1] + b[1]) / den]; });
// a point of edge i at k (0…1) d metres into the building (mitred at the corners): local, then world at height y
const ptL = (i, k, d) => { const j = (i + 1) % NB, a = P[i], b = P[j], ma = MIT[i], mb = MIT[j]; return [a[0] + d * ma[0] + (b[0] + d * mb[0] - a[0] - d * ma[0]) * k, a[1] + d * ma[1] + (b[1] + d * mb[1] - a[1] - d * ma[1]) * k]; };
const pt = (i, k, d, y) => { const q = ptL(i, k, d); return at(q[0], q[1], y); };
const outN = i => { const w = wdir(-E[i].n[0], -E[i].n[1]); return [w[0], 0, w[1]]; };

// a profile round the perimeter from (s, value) points: linear, then smoothed over ±3 m (cyclic)
function profile(pts) {
  const n = Math.ceil(PER / 0.5), raw = new Float32Array(n);
  for (let k = 0; k < n; k++) { const s = k * 0.5; let j = 0; while (j < pts.length - 2 && pts[j + 1][0] < s) j++; const [s0, a] = pts[j], [s1, b] = pts[j + 1]; raw[k] = a + (b - a) * Math.max(0, Math.min(1, (s - s0) / (s1 - s0))); }
  let cur = raw; for (let pass = 0; pass < 2; pass++) { const o = new Float32Array(n); for (let k = 0; k < n; k++) { let sum = 0; for (let d = -6; d <= 6; d++) sum += cur[(k + d + n) % n]; o[k] = sum / 13; } cur = o; }
  return s => { const x = ((s % PER) + PER) % PER / 0.5, k = Math.floor(x), t = x - k; return cur[k % n] * (1 - t) + cur[(k + 1) % n] * t; };
}
// the top of the wave (lidar, metres over the plaza, s from corner 0 clockwise round the 333 m of the outline)
const TOP = profile([[0, 15.9], [8, 15.6], [16, 16.1], [26, 17.4], [35, 18.8], [45, 19.9], [52, 20.15], [60, 19.7], [70, 18.4], [80, 16.7], [90, 15.4],
  [97, 15.05], [106, 15.7], [118, 17.2], [128, 17.7], [136, 17.6], [146, 16.7], [158, 15.9], [168, 16.0], [178, 16.7], [188, 18.0], [197, 18.9], [212, 18.8],
  [220, 18.3], [232, 16.9], [244, 15.85], [250, 16.0], [260, 17.1], [272, 17.95], [282, 18.65], [290, 18.9], [296, 18.8], [306, 17.9], [318, 16.5],
  [328, 15.7], [PER, 15.8]]);
// its lower edge over the drum, the arch and the glass (photographs): the swoop down to the doors and up to the glass end
const BOT = profile([[0, 8.8], [170, 12.0], [222.1, 12.0], [226.5, 8.6], [230.4, 6.1], [236, 5.75], [243, 5.75], [247.3, 6.0], [255.1, 7.1], [263, 9.4],
  [272.5, 11.8], [279.2, 12.4], [284, 12.6], [290, 12.4], [294.4, 12.0], [304.2, 10.9], [316, 9.7], [PER, 8.8]]);

const PH = 1.35, LIP = 4.4, FOOT = 2.4, DW = OC_WALK.depth, DG = 0.9, DD = 0.7;   // cassette height; the walkway's lip, the foot of its cove, its depth; glass and drum windows set back
const kBack = 1 - OC_WALK.back / E[11].L;   // where the walkway leaves edge 11
const zone = (i, k) => i >= 13 && i <= 20 ? 'drum' : i === 21 ? 'archF' : i === 12 || (i === 11 && k > kBack) ? 'archB' : i >= 22 && i <= 29 ? 'glass' : 'clad';
// the doors on the front (s ranges), the balcony of the upper foyer
const DOORS = [[232.6, 236.6], [248.2, 253.6]], BAL0 = 260, BAL1 = E[30].s0, BAL_Y = 6.05, BAL_OUT = -1.4;

/* ---- roofs: in the frame of the vault, a along its axis, w across ---- */
const TH = 23.5 * Math.PI / 180, CT = Math.cos(TH), STH = Math.sin(TH);
const toAW = (u, v) => [CT * u + STH * v, -STH * u + CT * v], fromAW = (a, w) => [CT * a - STH * w, STH * a + CT * w];
const VAULT = { wc: -15.3, hc: 18.75, k: 0.0068, w0: -39, w1: 8.5 }, H_FLANK = 14.95, H_POOL = 15.75, H_BACK = 13.6, H_LOBBY = 12.6, A_BACK = -13;
const region = (a, w) => w < VAULT.w0 ? 0 : w < VAULT.w1 ? 1 : a > A_BACK ? 2 : 3;
const roofH = (r, a, w) => r === 1 ? VAULT.hc - VAULT.k * (w - VAULT.wc) ** 2 : [H_FLANK, 0, H_POOL, H_BACK][r];

/* ---- the LED dots change colour: red, then a cool blue-white (the two night photographs), fading between ---- */
const LED_A = [1, 0.1, 0.08], LED_B = [0.55, 0.72, 1];
function ocLedTick(m) {
  const t = (Date.now() / 1000) % 40, x = t < 15 ? 0 : t < 20 ? (t - 15) / 5 : t < 35 ? 1 : 1 - (t - 35) / 5, k = x * x * (3 - 2 * x);
  m.emissive.setRGB(LED_A[0] + (LED_B[0] - LED_A[0]) * k, LED_A[1] + (LED_B[1] - LED_A[1]) * k, LED_A[2] + (LED_B[2] - LED_A[2]) * k);
}

function lmOlympic(K) {
  const G = K.plain;
  // the building stands level at the height of the plaza (the lidar's, which the fine patch of the pond lays under the
  // footprint: src/world/olympic-pond.js); its walls reach down to the ground where it lies lower
  let base = 0;
  if (TERR.on) { let lo = 1e9, hi = -1e9; for (const [u, v] of P) { const [x, z] = lmW(f, u, v), t = terrainH(x, z); lo = Math.min(lo, t); hi = Math.max(hi, t); }
    base = OCP.on ? OCP.plaza : Math.min(hi - 0.15, lo + 2.5); STATE.GBC = (x, y, z) => { const t = terrainH(x, z); return y <= 0.05 ? Math.min(base, t) - 0.25 - t - y : base - t; }; }
  const uvT = t => [t.u0, t.v0, t.u1, t.v0, t.u1, t.v1, t.u0, t.v1];
  // a vertical quad on edge i between k0 and k1, d into the building, bottom ya0/ya1 and top yb0/yb1 at the two ends;
  // the tile t is cut to the part of it that shows (vb: the fraction of its height the quad's bottom stands at)
  const wq = (B, i, k0, k1, d, ya0, ya1, yb0, yb1, t, lit = 0, col = LMWHITE, va0 = 0, va1 = 0, vb0 = 1, vb1 = 1, inward = false) => {
    const n = outN(i), N = inward ? [-n[0], 0, -n[2]] : n, dv = t.v1 - t.v0;
    B.q(pt(i, k0, d, ya0), pt(i, k1, d, ya1), pt(i, k1, d, yb1), pt(i, k0, d, yb0), N,
      [t.u0, t.v0 + dv * va0, t.u1, t.v0 + dv * va1, t.u1, t.v0 + dv * vb1, t.u0, t.v0 + dv * vb0], col, lit);
  };
  const pq = (i, k0, k1, d, ya0, ya1, yb0, yb1, col, inward = false) => { const n = outN(i); polyA(G, [pt(i, k0, d, ya0), pt(i, k1, d, ya1), pt(i, k1, d, yb1), pt(i, k0, d, yb0)], col, inward ? -n[0] : n[0], 0, inward ? -n[2] : n[2]); };
  const hq = (i, k0, k1, d0, d1, y0, y1, col, up) => polyA(G, [pt(i, k0, d0, y0), pt(i, k1, d0, y1), pt(i, k1, d1, y1), pt(i, k0, d1, y0)], col, 0, up ? 1 : -1, 0);
  const CONC = hb('#b9b6af'), CONC_D = hb('#a7a49d'), SOFF = hb('#d3d6d8'), MULL = hb('#59616a'), STEEL = hb('#8f979d'), COPE = hb('#c2c6c9'), PLINTH = hb('#6f7377');
  const conc = (i, k0, k1, d, ya0, ya1, yb0, yb1) => { const S = 8, s0 = E[i].s0 + k0 * E[i].L, s1 = E[i].s0 + k1 * E[i].L, n = outN(i);
    K.walls[1].q(pt(i, k0, d, ya0), pt(i, k1, d, ya1), pt(i, k1, d, yb1), pt(i, k0, d, yb0), n, [s0 / S, ya0 / S, s1 / S, ya1 / S, s1 / S, yb1 / S, s0 / S, yb0 / S], CONC); };

  /* ================= the walls, edge by edge in panels of about 1.6 m ================= */
  const segs = [];
  for (let i = 0; i < NB; i++) {
    const cuts = i === 11 ? [[0, kBack], [kBack, 1]] : [[0, 1]];
    for (const [ka, kb] of cuts) { const n = Math.max(1, Math.round((kb - ka) * E[i].L / 1.6)); for (let m = 0; m < n; m++) segs.push({ i, k0: ka + (kb - ka) * m / n, k1: ka + (kb - ka) * (m + 1) / n, m }); }
  }
  let spotN = 0;
  for (const sg of segs) {
    const { i, k0, k1 } = sg, L = E[i].L, s0 = E[i].s0 + k0 * L, s1 = E[i].s0 + k1 * L, sm = (s0 + s1) / 2, z = zone(i, (k0 + k1) / 2);
    const T0 = TOP(s0), T1 = TOP(s1);
    // where the cassettes stop below: the band's lower edge over glass, drum and arch, the back arch's lip, the plinth
    const lo = s => z === 'clad' ? 0.6 : z === 'archB' || z === 'archF' ? LIP : BOT(s), lo0 = lo(s0), lo1 = lo(s1);
    const dotRows = z === 'clad' || z === 'archB' ? 3 : 99, tint = z === 'clad' || z === 'archB' ? [214, 216, 217] : [226, 228, 229];
    // the cassettes, rows hanging from the top edge so the joints follow the wave
    for (let r = 0; r < 20; r++) {
      const ta = T0 - r * PH, tb = T1 - r * PH; if (ta <= lo0 + 0.02 && tb <= lo1 + 0.02) break;
      const yt0 = Math.max(ta, lo0), yt1 = Math.max(tb, lo1), yb0 = Math.max(ta - PH, lo0), yb1 = Math.max(tb - PH, lo1), led = r < dotRows;
      wq(K.ocB, i, k0, k1, 0, yb0, yb1, yt0, yt1, led ? OCF.alu : OCF.aluP, led ? 1 : 0, tint, 1 - (ta - yb0) / PH, 1 - (tb - yb1) / PH, 1 - (ta - yt0) / PH, 1 - (tb - yt1) / PH);
    }
    // the top of the wave: a coping, and its back face over the roofs
    hq(i, k0, k1, 0, 0.35, T0, T1, COPE, true);
    pq(i, k0, k1, 0.35, Math.max(lo0, 11.2), Math.max(lo1, 11.2), T0, T1, sh(COPE, 0.9), true);
    if (z === 'clad') { pq(i, k0, k1, -0.03, 0, 0, 0.6, 0.6, PLINTH); continue; }
    const B0 = BOT(s0), B1 = BOT(s1);
    if (z === 'glass') {
      // the soffit under the wave, downlights in it
      hq(i, k0, k1, 0, DG, B0, B1, SOFF, false);
      if (sg.m % 2 === 0) { const c = (k0 + k1) / 2, dk = 0.12 / L, B = BOT(sm) - 0.01; K.ocF.q(pt(i, c - dk, 0.3, B), pt(i, c + dk, 0.3, B), pt(i, c + dk, 0.55, B), pt(i, c - dk, 0.55, B), [0, -1, 0], uvT(OCF.spot), LMWHITE, 1);
        if (spotN++ % 3 === 0) { const Q = pt(i, c, 0.45, B - 0.2); addLight(Q[0], B - 0.2, Q[2], 2, 0, B - 0.2); } }
      // the curtain wall: the ground floor to the slab at 5.6 m, the upper foyer over it; doors in the ground floor
      const door = DOORS.some(([a, b]) => sm > a && sm < b), g0 = Math.min(B0, 5.6), g1 = Math.min(B1, 5.6);
      wq(K.ocF, i, k0, k1, DG, 0, 0, 2.8, 2.8, door ? OCF.door : OCF.glass, lmLit(door ? 0.8 : 0.6) ? 1 : 0);
      { const t = OCF.glass; wq(K.ocF, i, k0, k1, DG, 2.8, 2.8, g0, g1, t, lmLit(0.6) ? 1 : 0, LMWHITE, 0, 0, (g0 - 2.8) / 2.8, (g1 - 2.8) / 2.8); }
      if (B0 > 6.05 || B1 > 6.05) {
        pq(i, k0, k1, DG - 0.05, 5.6, 5.6, Math.min(6.0, B0), Math.min(6.0, B1), hb('#3c4248'));
        for (let y = 6.0; y < Math.max(B0, B1) - 0.05; y += 3.0) {
          const ya0 = Math.min(y, B0), ya1 = Math.min(y, B1), yb0 = Math.min(y + 3, B0), yb1 = Math.min(y + 3, B1); if (yb0 - ya0 < 0.02 && yb1 - ya1 < 0.02) continue;
          const t = OCF.glass; wq(K.ocF, i, k0, k1, DG, ya0, ya1, yb0, yb1, t, lmLit(0.55) ? 1 : 0, LMWHITE, 0, 0, Math.max(0, yb0 - y) / 3, Math.max(0, yb1 - y) / 3);
        }
      }
      // a mullion cap at the joint of the bays
      const M0 = pt(i, k0, DG - 0.06, 0), M1 = pt(i, k0, DG - 0.06, B0 - 0.02); lmBar(G, M0, M1, 0.07, MULL);
      // the balcony of the upper foyer: a slab out over the plaza, steel brackets under it, a railing with three cables
      if (s1 > BAL0 && s0 < BAL1) {
        const ka = Math.max(k0, (BAL0 - E[i].s0) / L), kb = Math.min(k1, (BAL1 - E[i].s0) / L);
        hq(i, ka, kb, DG, BAL_OUT, BAL_Y, BAL_Y, hb('#b4b8bb'), true); hq(i, ka, kb, DG, BAL_OUT, BAL_Y - 0.28, BAL_Y - 0.28, hb('#9fa5aa'), false);
        pq(i, ka, kb, BAL_OUT, BAL_Y - 0.28, BAL_Y - 0.28, BAL_Y, BAL_Y, hb('#8a9196'));
        const R = BAL_OUT + 0.1; lmBar(G, pt(i, ka, R, BAL_Y + 1.1), pt(i, kb, R, BAL_Y + 1.1), 0.06, STEEL);
        for (const y of [BAL_Y + 0.4, BAL_Y + 0.75]) lmBar(G, pt(i, ka, R, y), pt(i, kb, R, y), 0.02, STEEL);
        lmBar(G, pt(i, ka, R, BAL_Y), pt(i, ka, R, BAL_Y + 1.1), 0.05, STEEL);
        lmBar(G, pt(i, ka, DG - 0.1, BAL_Y - 0.9), pt(i, ka, BAL_OUT + 0.15, BAL_Y - 0.3), 0.08, STEEL);
        if (sg.m % 2 === 1) { const c = (ka + kb) / 2, dk = 0.1 / L, y = BAL_Y - 0.29; K.ocF.q(pt(i, c - dk, -0.5, y), pt(i, c + dk, -0.5, y), pt(i, c + dk, -0.3, y), pt(i, c - dk, -0.3, y), [0, -1, 0], uvT(OCF.spot), LMWHITE, 1);
          if (sg.m % 6 === 1) { const Q = pt(i, c, -0.4, y - 0.15); addLight(Q[0], y - 0.15, Q[2], 2, 0, y - 0.15); } }
      }
      continue;
    }
    // ---- the drum and the arches: concrete on the cantilever, the cove over the walkway, the walkway itself ----
    if (z === 'drum') {
      hq(i, k0, k1, 0, DD, B0, B1, SOFF, false);
      if (sg.m % 2 === 0) { const c = (k0 + k1) / 2, dk = 0.12 / L, B = BOT(sm) - 0.01; K.ocF.q(pt(i, c - dk, 0.25, B), pt(i, c + dk, 0.25, B), pt(i, c + dk, 0.45, B), pt(i, c - dk, 0.45, B), [0, -1, 0], uvT(OCF.spot), LMWHITE, 1); }
      const t = OCF.glass; wq(K.ocF, i, k0, k1, DD, 8.9, 8.9, B0, B1, t, lmLit(0.45) ? 1 : 0, LMWHITE, 0.08, 0.08, 0.92, 0.92);
      hq(i, k0, k1, 0, DD, 8.9, 8.9, CONC_D, true);
      conc(i, k0, k1, 0, LIP, LIP, 8.9, 8.9);
      pq(i, k0, k1, -0.02, 6.55, 6.55, 6.6, 6.6, CONC_D); pq(i, k0, k1, -0.02, 6.75, 6.75, 6.8, 6.8, CONC_D);   // the double groove in the concrete
    }
    // the cove: a quarter-pipe from the lip down into the inner wall
    const NC = 6, cv = j => { const a = j / NC * Math.PI / 2; return [DW * Math.sin(a), FOOT + (LIP - FOOT) * Math.cos(a)]; };
    for (let j = 0; j < NC; j++) {
      const [da, ya] = cv(j), [db, yb] = cv(j + 1), am = (j + 0.5) / NC * Math.PI / 2, n = outN(i), no = (LIP - FOOT) * Math.sin(am), nd = DW * Math.cos(am), nl = Math.hypot(no, nd);
      K.walls[1].q(pt(i, k0, da, ya), pt(i, k1, da, ya), pt(i, k1, db, yb), pt(i, k0, db, yb), [n[0] * no / nl, -nd / nl, n[2] * no / nl], [s0 / 8, j * 0.4, s1 / 8, j * 0.4, s1 / 8, j * 0.4 + 0.4, s0 / 8, j * 0.4 + 0.4], sh(CONC, 0.96));
    }
    // the inner wall with its strip of windows
    conc(i, k0, k1, DW, 0, 0, 0.6, 0.6); conc(i, k0, k1, DW, 1.9, 1.9, FOOT, FOOT);
    { const t = OCF.glass; wq(K.ocF, i, k0, k1, DW, 0.6, 0.6, 1.9, 1.9, t, lmLit(0.5) ? 1 : 0, LMWHITE, 0.3, 0.3, 0.75, 0.75); }
    if (sg.m % 2 === 0) { const c = (k0 + k1) / 2, Q = pt(i, c, DW * 0.6, FOOT + 0.9); if (sg.m % 4 === 0) addLight(Q[0], FOOT + 0.9, Q[2], 2, 0, FOOT + 0.9); }
  }
  // the end walls of the walkway: across it at its back end (on edge 11) and at the foyer (corner 22)
  for (const [i, k, sgn] of [[11, kBack, 1], [21, 1, -1]]) {
    const t = E[i].t, N = wdir(t[0] * sgn, t[1] * sgn), NC = 6;
    for (let j = 0; j < NC; j++) { const a0 = j / NC * Math.PI / 2, a1 = (j + 1) / NC * Math.PI / 2, d0 = DW * Math.sin(a0), d1 = DW * Math.sin(a1), y0 = FOOT + (LIP - FOOT) * Math.cos(a0), y1 = FOOT + (LIP - FOOT) * Math.cos(a1);
      polyA(G, [pt(i, k, d0, 0), pt(i, k, d1, 0), pt(i, k, d1, y1), pt(i, k, d0, y0)], CONC, N[0], 0, N[1]); }
  }
  // the returns where the glass ends: beside the arch (corner 22) and at the stair (corner 30)
  for (const [i, k, sgn, yb] of [[22, 0, -1, BOT(E[22].s0)], [29, 1, 1, BOT(BAL1)]]) { const t = E[i].t, N = wdir(t[0] * sgn, t[1] * sgn); polyA(G, [pt(i, k, 0, 0), pt(i, k, DG, 0), pt(i, k, DG, yb), pt(i, k, 0, yb)], sh(COPE, 0.85), N[0], 0, N[1]); }

  // the name in white letters fixed to the glass over the doors (edge 22, left to right as seen from the plaza)
  { const i = 22, L = E[i].L, ka = 2.2 / L, kb = (L - 0.4) / L; K.ocF.q(pt(i, ka, DG - 0.12, 4.3), pt(i, kb, DG - 0.12, 4.3), pt(i, kb, DG - 0.12, 5.2), pt(i, ka, DG - 0.12, 5.2), outN(i), uvT(OCF.sign), LMWHITE, 1); }
  // glass canopies over the doors, downlights under them
  for (const [a, b] of DOORS) {
    const i = E.findIndex(e => a >= e.s0 && a < e.s0 + e.L), ka = (a - 0.4 - E[i].s0) / E[i].L, kb = (b + 0.4 - E[i].s0) / E[i].L, y = 3.15;
    hq(i, ka, kb, DG, -1.8, y + 0.08, y + 0.08, hb('#a9bcc4'), true); hq(i, ka, kb, DG, -1.8, y, y, hb('#8c9aa1'), false); pq(i, ka, kb, -1.8, y, y, y + 0.08, y + 0.08, STEEL);
    for (const k of [ka, kb]) lmBar(G, pt(i, k, -1.7, y + 0.08), pt(i, k, DG - 0.1, y + 1.5), 0.03, STEEL);
    for (let q = 1; q <= 3; q++) { const k = ka + (kb - ka) * q / 4, dk = 0.1 / E[i].L; K.ocF.q(pt(i, k - dk, -0.9, y - 0.01), pt(i, k + dk, -0.9, y - 0.01), pt(i, k + dk, -0.7, y - 0.01), pt(i, k - dk, -0.7, y - 0.01), [0, -1, 0], uvT(OCF.spot), LMWHITE, 1); const Q = pt(i, k, -0.8, y - 0.2); addLight(Q[0], y - 0.2, Q[2], 2, 0, y - 0.2); }
  }

  // the clad walls: slit windows in groups, steel doors, the loading bay, a staff entrance (on the cassettes, a hair proud)
  const over = (i, k, w, y0, y1, t, lit) => { const L = E[i].L, ka = k - w / 2 / L, kb = k + w / 2 / L; wq(K.ocF, i, ka, kb, -0.02, y0, y0, y1, y1, t, lit); };
  const slits = (i, k, n) => { for (let q = 0; q < n; q++) over(i, k + (q - (n - 1) / 2) * 1.5 / E[i].L, 0.8, 5.4, 9.8, OCF.slot, lmLit(0.5) ? 1 : 0); };
  slits(5, 0.18, 4); slits(5, 0.5, 4); slits(5, 0.82, 4); slits(8, 0.3, 3); slits(8, 0.75, 3); slits(9, 0.45, 4); slits(10, 0.5, 3); slits(2, 0.5, 3);
  over(5, 0.34, 1.0, 0, 2.2, OCF.sdoor, 0); over(5, 0.66, 1.0, 0, 2.2, OCF.sdoor, 0); over(5, 0.93, 4.2, 0, 4.2, OCF.roll, 0); over(1, 0.62, 1.0, 0, 2.2, OCF.sdoor, 0); over(9, 0.85, 1.0, 0, 2.2, OCF.sdoor, 0);
  over(8, 0.52, 2.6, 0, 2.6, OCF.door, 1);
  { const i = 8, k = 0.52, dk = 1.8 / E[i].L; hq(i, k - dk, k + dk, 0, -1.6, 3.0, 3.0, hb('#a9bcc4'), true); hq(i, k - dk, k + dk, 0, -1.6, 2.92, 2.92, hb('#8c9aa1'), false); const Q = pt(i, k, -0.8, 2.75); addLight(Q[0], 2.75, Q[2], 2, 0, 2.75); }

  /* ================= roofs ================= */
  // the foyer strip behind the wave over the doors and the glass, 4.6 m deep from corner 22 to corner 25
  const lobbyIn = ocOffset(P.slice(22, 26), 4.6);
  const inner = [...P.slice(0, 23), ...lobbyIn, ...P.slice(25)];   // the outline with the foyer strip taken out
  const innerAW = inner.map(([u, v]) => toAW(u, v)), innerFlat = new Float32Array(inner.flat());
  const roofCol = [hb('#8b8e90'), hb('#b7bbbe'), hb('#6e7275'), hb('#76797c')];
  {
    let a0 = 1e9, a1 = -1e9, w0 = 1e9, w1 = -1e9; for (const [a, w] of innerAW) { a0 = Math.min(a0, a); a1 = Math.max(a1, a); w0 = Math.min(w0, w); w1 = Math.max(w1, w); }
    const grid = (lo, hi, br) => { const g = []; for (let x = Math.floor(lo / 2) * 2; x <= hi + 2; x += 2) g.push(x); for (const b of br) if (b > lo && b < hi) g.push(b); return [...new Set(g)].sort((p, q) => p - q); };
    const ga = grid(a0, a1, [A_BACK]), gw = grid(w0, w1, [VAULT.w0, VAULT.w1]);
    const clip = (poly, ax, val, keepGreater) => { const o = []; for (let k = 0; k < poly.length; k++) { const A = poly[k], B = poly[(k + 1) % poly.length], ia = keepGreater ? A[ax] >= val : A[ax] <= val, ib = keepGreater ? B[ax] >= val : B[ax] <= val;
      if (ia) o.push(A); if (ia !== ib) { const t = (val - A[ax]) / (B[ax] - A[ax]); o.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } } return o; };
    for (let p = 0; p < ga.length - 1; p++) for (let q = 0; q < gw.length - 1; q++) {
      let poly = innerAW; poly = clip(poly, 0, ga[p], true); if (poly.length < 3) continue; poly = clip(poly, 0, ga[p + 1], false); if (poly.length < 3) continue;
      poly = clip(poly, 1, gw[q], true); if (poly.length < 3) continue; poly = clip(poly, 1, gw[q + 1], false); if (poly.length < 3) continue;
      const reg = region((ga[p] + ga[p + 1]) / 2, (gw[q] + gw[q + 1]) / 2), flat = []; for (const [a, w] of poly) { const [u, v] = fromAW(a, w), x = lmW(f, u, v); flat.push(x[0], x[1]); }
      let ring = new Float32Array(flat); if (Math.abs(area2(ring)) < 1e-3) continue; if (area2(ring) < 0) { ring = reversed(ring); poly = poly.slice().reverse(); }
      const { tris } = triangulate([ring]), col = reg === 1 ? sh(roofCol[1], p % 2 ? 0.95 : 1.02) : roofCol[reg], vs = [];
      for (let k = 0; k < poly.length; k++) {
        const [a, w] = poly[k], y = roofH(reg, a, w); let nx = 0, ny = 1, nz = 0;
        if (reg === 1) { const g = 2 * VAULT.k * (w - VAULT.wc), d = wdir(-STH, CT), l = Math.hypot(g, 1); nx = d[0] * g / l; nz = d[1] * g / l; ny = 1 / l; }
        vs.push(G.vert(ring[2 * k], y, ring[2 * k + 1], nx, ny, nz, col));
      }
      for (let k = 0; k < tris.length; k += 3) G.triUp(vs[tris[k]], vs[tris[k + 1]], vs[tris[k + 2]]);
    }
    // the steps between the roofs: the vault's eave over the back block, the pools over the vault's eave and the back block
    const step = (pa, pb, hOf, nrm) => { const n = Math.ceil(Math.hypot(pb[0] - pa[0], pb[1] - pa[1])); for (let k = 0; k < n; k++) {
      const A = [pa[0] + (pb[0] - pa[0]) * k / n, pa[1] + (pb[1] - pa[1]) * k / n], B = [pa[0] + (pb[0] - pa[0]) * (k + 1) / n, pa[1] + (pb[1] - pa[1]) * (k + 1) / n];
      const [mu, mv] = fromAW((A[0] + B[0]) / 2, (A[1] + B[1]) / 2); if (!pip(mu, mv, innerFlat)) continue;
      const [ya0, yb0] = hOf(A), [ya1, yb1] = hOf(B), U0 = fromAW(A[0], A[1]), U1 = fromAW(B[0], B[1]), d = wdir(...fromAW(nrm[0], nrm[1]));
      polyA(G, [at(U0[0], U0[1], ya0), at(U1[0], U1[1], ya1), at(U1[0], U1[1], yb1), at(U0[0], U0[1], yb0)], hb('#9da1a4'), d[0], 0, d[1]); } };
    const ve = a => roofH(1, a, VAULT.w1);
    step([a0, VAULT.w1], [A_BACK, VAULT.w1], ([a]) => [H_BACK, ve(a)], [0, 1]);
    step([A_BACK, VAULT.w1], [a1, VAULT.w1], ([a]) => [ve(a), H_POOL], [0, -1]);
    step([A_BACK, VAULT.w1], [A_BACK, w1], () => [H_BACK, H_POOL], [-1, 0]);
    // the walls over the foyer strip up to the roofs behind it
    for (let k = 0; k < lobbyIn.length - 1; k++) { const A = lobbyIn[k], Bq = lobbyIn[k + 1], n = Math.ceil(Math.hypot(Bq[0] - A[0], Bq[1] - A[1]) / 1.5), du = Bq[0] - A[0], dv = Bq[1] - A[1], l = Math.hypot(du, dv), d = wdir(-dv / l, du / l);
      for (let m = 0; m < n; m++) { const p0 = [A[0] + du * m / n, A[1] + dv * m / n], p1 = [A[0] + du * (m + 1) / n, A[1] + dv * (m + 1) / n], h = p => { const [a, w] = toAW(p[0] + dv / l * 0.3, p[1] - du / l * 0.3); return roofH(region(a, w), a, w); };
        polyA(G, [at(p0[0], p0[1], H_LOBBY), at(p1[0], p1[1], H_LOBBY), at(p1[0], p1[1], h(p1)), at(p0[0], p0[1], h(p0))], hb('#a3a7aa'), d[0], 0, d[1]); } }
    // the foyer roof: gravel
    { const ring0 = [...P.slice(22, 26), ...lobbyIn.slice().reverse()].map(([u, v]) => lmW(f, u, v)); let r = new Float32Array(ring0.flat()); if (area2(r) < 0) r = reversed(r);
      const { flat, tris } = triangulate([r]), v0 = G.v; G.ensure(flat.length / 2); for (let k = 0; k < flat.length; k += 2) G.vert(flat[k], H_LOBBY, flat[k + 1], 0, 1, 0, hb('#8e8b85'));
      for (let k = 0; k < tris.length; k += 3) G.triUp(v0 + tris[k], v0 + tris[k + 1], v0 + tris[k + 2]); }
    // plant on the flat roofs: air handlers, fans, a duct
    for (const [u, v, w, d, h] of [[-6, 30, 7, 3.4, 2.2], [6, 38, 4, 3, 1.6], [-14, 22, 3, 3, 1.4], [-38, 10, 6, 3.2, 1.8], [-30, 2, 3, 2.4, 1.3]]) {
      const [a, ww] = toAW(u, v), y0 = roofH(region(a, ww), a, ww); lmBoxL(G, f, u - w / 2, u + w / 2, v - d / 2, v + d / 2, y0, y0 + h, hb('#a5aaae'));
      lmBoxL(G, f, u - w / 2 + 0.3, u - w / 2 + 1.1, v - 0.4, v + 0.4, y0 + h, y0 + h + 0.5, hb('#6d7276')); }
  }

  /* ================= the escape stair at the end of the balcony (corner 30), up to a door at 12 m ================= */
  const O = P[30], tS = E[30].t, oS = [-E[30].n[0], -E[30].n[1]];
  const SL = (x, zz) => [O[0] + tS[0] * x + oS[0] * zz, O[1] + tS[1] * x + oS[1] * zz], SW = (x, zz) => lmW(f, ...SL(x, zz)), atS = (x, zz, y) => { const w = SW(x, zz); return [w[0], y, w[1]]; };
  const FS = [...SW(0, 0), ...wdir(tS[0], tS[1])];   // the stair's frame for lmBoxL: x along the wall, the second axis out of it
  const X0 = 1.4, X1 = 6.04, XL = 7.4, ZA = 2.25, ZB = 0.95, HWR = 0.55, LV = [0, 3.0, BAL_Y, 9.0, 12.0];
  const GALV = hb('#9aa1a6'), GRATE = hb('#7d8489');
  for (let q = 0; q < 4; q++) {   // four flights: outer run up and away from the balcony, inner run back
    const ya = LV[q], yb = LV[q + 1], zc = q % 2 ? ZB : ZA, xa = q % 2 ? X1 : X0, xb = q % 2 ? X0 : X1, nst = 17, rise = (yb - ya) / nst, run = (xb - xa) / (nst - 1);
    for (let k = 0; k < nst - 1; k++) { const y = ya + (k + 1) * rise, x0 = xa + k * run, x1 = x0 + run; lmBoxL(G, FS, Math.min(x0, x1), Math.max(x0, x1), zc - HWR, zc + HWR, y - 0.04, y, GRATE); }
    for (const zz of [zc - HWR - 0.04, zc + HWR + 0.04]) lmBar(G, atS(xa, zz, ya + 0.05), atS(xb, zz, yb - 0.05), 0.2, GALV);
    const zr = q % 2 ? zc - HWR - 0.05 : zc + HWR + 0.05; lmBar(G, atS(xa, zr, ya + 1.0), atS(xb, zr, yb + 1.0), 0.05, GALV); lmBar(G, atS(xa, zr, ya + 0.5), atS(xb, zr, yb + 0.5), 0.03, GALV);
    lmBar(G, atS(xa, 1.6, ya + 1.0), atS(xb, 1.6, yb + 1.0), 0.045, GALV);
  }
  for (const [x0, x1, y, zz0] of [[X1, XL, 3.0, 0.35], [-0.6, X0, BAL_Y, 0.0], [X1, XL, 9.0, 0.35], [-0.6, X0, 12.0, 0.15]]) {   // the landings: grating on a frame, a railing round the open sides
    lmBoxL(G, FS, x0, x1, zz0, 2.9, y - 0.08, y, GRATE);
    const xo = x0 < 0 ? x0 : x1, zo = y === BAL_Y ? 1.5 : 0.3;   // the landing by the balcony stays open to it
    lmBar(G, atS(xo, zo, y + 1.05), atS(xo, 2.9, y + 1.05), 0.05, GALV); lmBar(G, atS(x0, 2.9, y + 1.05), atS(x1, 2.9, y + 1.05), 0.05, GALV);
    lmBar(G, atS(x0, 2.9, y + 0.5), atS(x1, 2.9, y + 0.5), 0.03, GALV); lmBar(G, atS(xo, zo, y + 0.5), atS(xo, 2.9, y + 0.5), 0.03, GALV);
  }
  for (const [x, zz] of [[-0.55, 2.85], [X0, 2.85], [X1, 2.85], [XL - 0.05, 2.85], [XL - 0.05, 0.35], [-0.55, 0.25]]) lmBar(G, atS(x, zz, 0), atS(x, zz, 13.1), 0.14, GALV);
  { const L = E[30].L; wq(K.ocF, 30, 0.2 / L, 1.2 / L, -0.03, 12.0, 12.0, 14.2, 14.2, OCF.sdoor, 0); const Q = atS(0.7, 0.4, 14.5); addLight(Q[0], 14.5, Q[2], 2, 0, 2.5); }
  STATE.GBC = null;

  /* ---- walking: the balcony and the stair are decks at their own heights (src/world/terrain.js bridges) ---- */
  if (TERR.on) {
    const abs = y => base + y, deck = (pts, h0, h1, hw) => { const B = bridgeOf(pts.flatMap(p => lmW(f, ...p)), hw); B.H0 = h0; B.H1 = h1; };
    const balc = []; { const i0 = E.findIndex(e => BAL0 >= e.s0 && BAL0 < e.s0 + e.L); balc.push(ptL(i0, (BAL0 - E[i0].s0) / E[i0].L, BAL_OUT / 2)); for (let i = i0 + 1; i <= 30; i++) balc.push(ptL(i, 0, BAL_OUT / 2)); }
    deck(balc, abs(BAL_Y), abs(BAL_Y), 0.65);
    const foot = SW(X0, ZA);
    deck([SL(X0, ZA), SL(X1, ZA)], terrainH(foot[0], foot[1]) + 0.02, abs(3.0), HWR);
    deck([SL(X1, ZB), SL(X0, ZB)], abs(3.0), abs(BAL_Y), HWR); deck([SL(X0, ZA), SL(X1, ZA)], abs(BAL_Y), abs(9.0), HWR); deck([SL(X1, ZB), SL(X0, ZB)], abs(9.0), abs(12.0), HWR);
    for (const y of [3.0, 9.0]) deck([SL((X1 + XL) / 2, ZB), SL((X1 + XL) / 2, ZA)], abs(y), abs(y), 0.68);
    for (const y of [BAL_Y, 12.0]) deck([SL(0.4, 0.9), SL(0.4, 2.3)], abs(y), abs(y), 1.0);
  }

  /* ================= the grounds ================= */
  const WALK = ocWalkChain();
  // the floor of the walkway: concrete slabs under the cove, level at the plaza (by the pond the ground falls away under
  // its outer edge: src/world/olympic-pond.js); as the ground layers do not write depth, a copy that does keeps the water
  // under it from showing through. Walked on as a deck.
  const ground = (ring, col, order, level = false) => {
    let r = new Float32Array(ring.flatMap(([u, v]) => lmW(f, u, v))); if (area2(r) < 0) r = reversed(r);
    const t0 = triangulate([r]), { flat, tris } = TERR.on && !level ? subTris(t0.flat, t0.tris, 0.25) : t0, b = new GB(false); b.ensure(flat.length / 2); const v = b.v; if (level) b.layKind = LAY.SLAB;
    if (level && TERR.on) STATE.GBC = (x, y, z) => base - terrainH(x, z);
    for (let k = 0; k < flat.length; k += 2) b.vert(flat[k], 0, flat[k + 1], 0, 1, 0, col);
    STATE.GBC = null;
    for (let k = 0; k < tris.length; k += 3) b.triUp(v + tris[k], v + tris[k + 1], v + tris[k + 2]);
    const m = b.mesh(M_PAVE); if (m) { m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; scene.add(m);
      if (level) { const d = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ colorWrite: false })); d.renderOrder = order; d.frustumCulled = false; scene.add(d); } } };
  ground([...ocOffset(WALK, 0.05), ...ocOffset(WALK, DW).reverse()], hb('#b3b0aa'), -36.6, true);
  if (TERR.on) { const B = bridgeOf(ocOffset(WALK, DW / 2).flatMap(([u, v]) => lmW(f, u, v)), 1.0); B.H0 = B.H1 = base; }
  // the plaza in front of the arch and the doors, out to the car park: red and grey concrete pavers
  { const front = P.slice(21, 31), dir = ocOffset(front, -1), dist = [1.5, 8, 6.5, 4, 2.5, 1.5, 1.5, 1.5, 1.5, 1.5];
    const out = front.map((p, k) => [p[0] + (dir[k][0] - p[0]) * dist[k], p[1] + (dir[k][1] - p[1]) * dist[k]]);
    ground([...front, ...out.reverse()], hb('#a88e84'), -36.7); }
  // the railing round the drum's walkway over the pond (it stops a walker), the retaining wall under it down to the
  // lowest ground before it along the edge: mostly the water, 2.2 m under the walkway. Over the plaza (y over base): the
  // ground under the edge falls away
  const foot = i => { if (!TERR.on) return -2.2; let lo = 1e9; for (let k = 0; k <= 1.001; k += 0.125) { const [x, z] = lmW(f, ...ptL(i, k, -1.6)); lo = Math.min(lo, terrainH(x, z)); }
    return Math.min(-0.4, lo - 0.3 - base); };
  if (TERR.on) STATE.GBC = (x, y, z) => base - terrainH(x, z);
  for (let i = 13; i <= 20; i++) {
    const n = Math.max(1, Math.round(E[i].L / 1.5)), N = outN(i);
    for (let m = 0; m <= n; m++) { const k = m / n; lmBar(G, pt(i, k, 0.2, 0), pt(i, k, 0.2, 1.05), 0.05, STEEL); }
    lmBar(G, pt(i, 0, 0.2, 1.05), pt(i, 1, 0.2, 1.05), 0.05, STEEL); lmBar(G, pt(i, 0, 0.2, 0.55), pt(i, 1, 0.2, 0.55), 0.025, STEEL);
    { const a = pt(i, 0, 0.2, 0), b = pt(i, 1, 0.2, 0); COL.add(a[0], a[2], b[0], b[2], 0.05, 0); }
    const y0 = foot(i); polyA(G, [pt(i, 0, 0, y0), pt(i, 1, 0, y0), pt(i, 1, 0, 0.12), pt(i, 0, 0, 0.12)], CONC, N[0], 0, N[2]);
    polyA(G, [pt(i, 0, 0, 0.12), pt(i, 1, 0, 0.12), pt(i, 1, 0.3, 0.12), pt(i, 0, 0.3, 0.12)], sh(CONC, 1.05), 0, 1, 0);
  }
  STATE.GBC = null;
  lmPondBridge(G);   // the footbridge over the pond, east of the drum (src/world/olympic-pond.js)
  // flagpoles in front of the arch (five, the national flag on the first), benches by the doors
  for (let q = 0; q < 5; q++) { const w = lmW(f, ...ptL(21, 0.05 + q * 0.22, -5.5));
    standPost(w[0], w[1], { kind: 'flag', h: 11.16, r: 0.08 }, ({ plain: G }) => { if (q === 0) lmFlag(G, w[0], w[1], 0, 11, wdir(E[21].t[0], E[21].t[1]), 2.4); else { lmBar(G, [w[0], 0, w[1]], [w[0], 11, w[1]], 0.09, hb('#d9d9d6')); lmLathe(G, w[0], w[1], 11, [[0, 0], [0.08, 0.04], [0.06, 0.12], [0, 0.16]], 8, hb('#c9c9c4')); } }); }
  for (const s of [239, 244, 257]) { const i = E.findIndex(e => s >= e.s0 && s < e.s0 + e.L), k = (s - E[i].s0) / E[i].L, dk = 0.9 / E[i].L;
    hq(i, k - dk, k + dk, -2.4, -2.9, 0.45, 0.45, hb('#7a5a40'), true); for (const kk of [k - dk + 0.1 / E[i].L, k + dk - 0.1 / E[i].L]) lmBar(G, pt(i, kk, -2.65, 0), pt(i, kk, -2.65, 0.45), 0.08, hb('#55595d')); }
  // the railing of steel frames along Balvu iela (OSM 1213650027, src/world/landmark-fences.mjs) and the tiered flower
  // stands inside it. Every frame is a wall the body meets and climbs over (WALL_TAG), as high as its posts
  { const [A, Bq] = OC_RAIL_L, H = OC_RAIL_H, L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]), n = Math.round(L / 2.6), RAIL = hb('#a3a9ad');
    const p = t => at(A[0] + (Bq[0] - A[0]) * t, A[1] + (Bq[1] - A[1]) * t, 0), py = (t, y) => { const q = p(t); q[1] = y; return q; };
    for (let m = 0; m < n; m++) { const t0 = m / n, t1 = (m + 1) / n, ta = t0 + 0.12 / L, tb = t1 - 0.12 / L;
      lmBar(G, py(t0, 0), py(t0, H), 0.07, RAIL); lmBar(G, py(ta, 0.35), py(tb, 0.35), 0.045, RAIL); lmBar(G, py(ta, 0.95), py(tb, 0.95), 0.045, RAIL); lmBar(G, py(ta, 0.35), py(ta, 0.95), 0.04, RAIL); lmBar(G, py(tb, 0.35), py(tb, 0.95), 0.04, RAIL);
      const a = p(t0), b = p(t1); wallSegment(a[0], a[2], b[0], b[2], 0.05, Math.max(terrainH(a[0], a[2]), terrainH(b[0], b[2])) + H, -Infinity, WALL_TAG); }
    lmBar(G, py(1, 0), py(1, H), 0.07, RAIL);
    const nrm = [-(Bq[1] - A[1]) / L, (Bq[0] - A[0]) / L];   // towards the building
    for (let m = 0; m < 6; m++) { const t = (m + 0.5) / 6, c = [A[0] + (Bq[0] - A[0]) * t + nrm[0] * 1.3, A[1] + (Bq[1] - A[1]) * t + nrm[1] * 1.3], w = lmW(f, ...c);
      lmLathe(G, w[0], w[1], 0, [[0, 0], [1.1, 0], [1.1, 0.35], [0.8, 0.4], [0.8, 0.7], [0.5, 0.75], [0.5, 1.05], [0, 1.1]], 6, hb('#8d8a84'));
      lmLathe(G, w[0], w[1], 0.3, [[0, 0], [1.0, 0.05], [0.95, 0.25], [0.7, 0.35], [0.7, 0.6], [0.45, 0.68], [0.42, 0.95], [0, 1.05]], 7, hb('#3f6a2c'));
      for (let q = 0; q < 14; q++) { const a = q * 2.4, r = [0.95, 0.68, 0.4][q % 3], y = [0.55, 0.9, 1.2][q % 3], x = w[0] + Math.cos(a) * r, zz = w[1] + Math.sin(a) * r; lmBoxL(G, [x, zz, 1, 0], -0.09, 0.09, -0.09, 0.09, y, y + 0.14, q % 4 === 1 ? hb('#f2efe8') : hb('#c3202a')); } }
  }
}

export { lmOlympic, ocLedTick };

import * as THREE from 'three';
import { FORT } from '../fortress/index.js';
import { AREAS, M_ASPH, M_LAND, M_MARK, WATER, WMASK, matBank, waterMask } from './data.js';
import { SMALL_WATER, prepShore, waterDeep, waterDepth, waterMat } from './water.js';
import { AREA_GRP, AREA_HEX, AREA_ORDER } from './palette.js';
import { groundMaterial } from '../render/materials.js';
import { detailTex } from '../render/textures.js';
import { PATCHES, TERR, densify, inPatch, subTrisPaused, terrainH, waterLevel } from './terrain.js';
import { CUT, cutFloor, cutInward, cutTouches } from './cutting.js';
import { VB, vbP } from './bridge-vienibas.js';
import { UP } from './underpass.js';
import { RING_AREAS } from './roundabouts.js';
import { scene } from '../render/renderer.js';
import { due, pause, rest } from '../core/pause.js';
import { GB, polyA } from '../core/geometry.js';
import { bbox, dec, hb, rnd, sh, triangulate } from '../core/util.js';
import { C, HX, HY, WL } from '../core/env.js';

/* ---------- ground: land use, water in its bed ---------- */
/* The ground layers are drawn without writing depth, one over the other in their order; a hill must still hide what lies
   behind it. A grid on the height grid, DEEP under the ground, writes depth first (and casts the shadows of the hills); a
   second one, just under the ground, writes it after them for everything else. Both leave out the water, which lies
   lower, and the fortress, which has its own ground and depth mask. */
const DEEP = 0.5, DEEP_MARGIN = 0.1;
/* The surface grid lies this far under the base ground. The base hugs the terrain (subTris 0.35 m, and the conforming
   pass puts midpoints of shared sides exactly on it), while a street ribbon is a chord that sags up to its densify tol
   (0.15 m) under the terrain: without a clearance the grid would sit above the ribbon and depth-test the street away
   into the grass. groundDepth lowers it further (DIP) wherever a street or a paved ground sags more than this. */
const TOP_CLEAR = 0.2;
let DIP = null;   // per node of the height grid: how much deeper the deep grid goes (noteDips)
let BASESUB = null;   // the subdivided base ground (flat/tris), reused to hug the top depth grid to the visible grass
let VLOW = null;   // per vertex of BASESUB: how much lower the top grid goes there, under a street its chord would hide (groundDepth)
let LANDSUB = null;   // the land-use colour layer (flat/tris), the other half of the visible ground
/* The visible ground as a height field: the base ground and the land-use colour over it, each within its subTris tol of
   the bilinear heights but sagging under them on a crest by up to that tol. A paving ribbon laid on the bilinear heights
   (the sidewalks, the footways) then hangs in the air over the drawn ground wherever no carriageway covers it — the
   floating kerbs of Lielā iela in Grīva. groundSurf interpolates the drawn triangles (the higher of the two layers wins
   the depth test, so it is the one seen) and the paving is laid on it instead. An index of 32 m cells keeps the lookup
   to the few triangles around the point. Keep the base index for the depth grid until all asphalt is laid. */
let baseSurf = null, landSurf = null;
function surfaceIndex({ flat: F, tris: T }) {
  const H = new Float32Array(F.length / 2);
  for (let i = 0; i < F.length; i += 2) H[i >> 1] = terrainH(F[i], F[i + 1]);
  const n = T.length / 3, S = 32, NX = Math.ceil(2 * HX / S) + 1, NZ = Math.ceil(2 * HY / S) + 1;
  const D = new Float32Array(n * 10), cnt = new Int32Array(NX * NZ + 1);
  for (let t = 0; t < n; t++) {
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2], k = t * 10;
    const ax = F[2 * a], az = F[2 * a + 1], bx = F[2 * b], bz = F[2 * b + 1], cx = F[2 * c], cz = F[2 * c + 1];
    D[k] = ax; D[k + 1] = az; D[k + 2] = bx; D[k + 3] = bz; D[k + 4] = cx; D[k + 5] = cz;
    D[k + 6] = Math.min(ax, bx, cx); D[k + 7] = Math.min(az, bz, cz); D[k + 8] = Math.max(ax, bx, cx); D[k + 9] = Math.max(az, bz, cz);
    for (let j = Math.max(0, Math.floor((D[k + 7] + HY) / S)); j <= Math.min(NZ - 1, Math.floor((D[k + 9] + HY) / S)); j++)
      for (let i = Math.max(0, Math.floor((D[k + 6] + HX) / S)); i <= Math.min(NX - 1, Math.floor((D[k + 8] + HX) / S)); i++) cnt[j * NX + i + 1]++;
  }
  for (let c = 0; c < NX * NZ; c++) cnt[c + 1] += cnt[c];
  const idx = new Int32Array(cnt[NX * NZ]), cur = cnt.slice(0, NX * NZ);
  for (let t = 0; t < n; t++) {
    const k = t * 10;
    for (let j = Math.max(0, Math.floor((D[k + 7] + HY) / S)); j <= Math.min(NZ - 1, Math.floor((D[k + 9] + HY) / S)); j++)
      for (let i = Math.max(0, Math.floor((D[k + 6] + HX) / S)); i <= Math.min(NX - 1, Math.floor((D[k + 8] + HX) / S)); i++) idx[cur[j * NX + i]++] = t;
  }
  return { D, H, T, idx, cnt, NX, NZ, S };
}
function surfaceHeight(index, x, z) {
  const { D, H, T, idx, cnt, NX, NZ, S } = index;
  const i = Math.floor((x + HX) / S), j = Math.floor((z + HY) / S);
  if (i < 0 || j < 0 || i >= NX || j >= NZ) return -Infinity;
  const cell = j * NX + i; let best = -Infinity;
  for (let q = cnt[cell]; q < cnt[cell + 1]; q++) {
    const t = idx[q], k = t * 10;
    if (x < D[k + 6] || z < D[k + 7] || x > D[k + 8] || z > D[k + 9]) continue;
    const ax = D[k], az = D[k + 1], bx = D[k + 2], bz = D[k + 3], cx = D[k + 4], cz = D[k + 5];
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(det) < 1e-9) continue;
    const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / det, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det;
    if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2];
    best = Math.max(best, H[a] + u * (H[b] - H[a]) + v * (H[c] - H[a]));
  }
  return best;
}
function groundSurf(x, z) {
  let h = baseSurf ? surfaceHeight(baseSurf, x, z) : -Infinity;
  if (landSurf) h = Math.max(h, surfaceHeight(landSurf, x, z));
  return h === -Infinity ? terrainH(x, z) : h;
}
function releaseGroundSurf() { landSurf = null; LANDSUB = null; }
/* The ground layers lie within their tol of the ground (subTris: 0.35 m), so above a grid DEEP under it. A triangle
   that got as small as subTris cuts (TERR.mt: 3 m on the 5 m grid) can dip deeper under a sharp edge: the grid is
   lowered under it, on the nodes of the cells it touches, by what it dips deeper (dip: per node of the height grid, in
   metres). */
async function noteDips(flat, tris, dip) {
  const nx = TERR.nx, nz = TERR.nz, s = TERR.s, n = 8;
  for (let t = 0; t < tris.length; t += 3) {
    if ((t & 4095) === 0 && due()) await pause();
    const a = tris[t], b = tris[t + 1], c = tris[t + 2], ax = flat[2 * a], az = flat[2 * a + 1], bx = flat[2 * b], bz = flat[2 * b + 1], cx = flat[2 * c], cz = flat[2 * c + 1];
    if (Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - bx, cz - bz), Math.hypot(ax - cx, az - cz)) > TERR.mt + 0.01) continue;
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz); if (inPatch(x0, z0, x1, z1)) continue;
    const ha = terrainH(ax, az), hb = terrainH(bx, bz), hc = terrainH(cx, cz); let e = 0;
    for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const u = i / n, v = j / n; e = Math.max(e, terrainH(ax + (bx - ax) * u + (cx - ax) * v, az + (bz - az) * u + (cz - az) * v) - ha - (hb - ha) * u - (hc - ha) * v); }
    const d = e + DEEP_MARGIN - DEEP; if (d <= 0) continue;
    for (let j = Math.max(0, Math.floor((z0 - TERR.z0) / s)), j1 = Math.min(nz - 1, Math.ceil((z1 - TERR.z0) / s)); j <= j1; j++)
      for (let i = Math.max(0, Math.floor((x0 - TERR.x0) / s)), i1 = Math.min(nx - 1, Math.ceil((x1 - TERR.x0) / s)); i <= i1; i++) if (dip[j * nx + i] < d) dip[j * nx + i] = d;
  }
}
async function terrainDepth(dip) {
  if (!WMASK) waterMask();
  /* On every node DEEP under the ground, each cell cut along the diagonal that keeps both its triangles under the
     bilinear heights (along the other one the twist of the cell would lift a plane over the ground). It used to lie
     0.5 m under the lowest of the neighbours of a node: on a slope metres down, so the streets and the land use behind a
     hummock, drawn after the ground in front of it, showed through its foot (18. novembra iela by the overpass). Beside
     the Latgales cutting it still does, and under the floor of the cutting: the road there runs under the ground. */
  const g = new GB(false), nx = TERR.nx, nz = TERR.nz, s = TERR.s, q = TERR.q, C0 = [0, 0, 0];
  /* Per-node depth offset under the ground: DEEP plus a margin so the grid stays under the land use (which lies within
     0.35 m of the bilinear heights, as does the base ground it is cut from), plus what noteDips/groundDepth lowered (dip),
     plus the extra lowering beside the Latgales cutting so the grid stays under the road that runs there below the ground. */
  const OFF = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = TERR.x0 + i * s, z = TERR.z0 + j * s, k = j * nx + i;
    let off = DEEP + 0.4 + dip[k];
    if (cutTouches([x - s, z - s, x + s, z + s]) && cutInward(x, z)[2] < CUT.BLEND + 2 * s) {
      let m = 1e9; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = Math.min(nx - 1, Math.max(0, i + di)), jj = Math.min(nz - 1, Math.max(0, j + dj)); m = Math.min(m, q[jj * nx + ii]); }
      off = Math.max(off, -((Math.min(m, cutFloor(x, z) * 10) - q[k]) * 0.1 - 0.5));
    }
    OFF[k] = off;
  }
  const offAt = (x, z) => { const fx = Math.min(nx - 1.001, Math.max(0, (x - TERR.x0) / s)), fz = Math.min(nz - 1.001, Math.max(0, (z - TERR.z0) / s));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i;
    return OFF[k] * (1 - u) * (1 - v) + OFF[k + 1] * u * (1 - v) + OFF[k + nx] * (1 - u) * v + OFF[k + nx + 1] * u * v; };
  /* The deep grid still lets what stands just behind a crest show through it (most of all looking up a slope, and a
     player on a hilltop through the hill). Once the ground layers are drawn a second grid writes depth closer under
     them, TOP_GAP under the ground, cut like the deep one. Only what is drawn after the ground meets it, never the ground
     itself. It leaves out what the deep grid leaves out, and the road of the Latgales cutting, which runs under the grid
     (cutY). */
  await rest(); const top = new GB(false);
  const wet = (x, z) => { const W = WMASK, i = Math.floor((x - W.X0) / W.S), j = Math.floor((z - W.Z0) / W.S); return i >= 0 && j >= 0 && i < W.NX && j < W.NZ && W.m[j * W.NX + i] !== 0; };
  /* the cells water touches: the water lies lower, and their grid would hide it. Only those: a cell any part of the 4 m
     margin of the water raster touched was left out, up to 25 m from the water, and through their ground the river
     showed, drawn after everything as it is transparent (over the sidewalk of Daugavas iela on its dam) */
  const touchesWater = (x0, z0, x1, z1) => { const W = WMASK;
    for (let j = Math.max(0, Math.floor((z0 - W.Z0) / W.S)), j1 = Math.min(W.NZ - 1, Math.floor((z1 - W.Z0) / W.S)); j <= j1; j++)
      for (let i = Math.max(0, Math.floor((x0 - W.X0) / W.S)), i1 = Math.min(W.NX - 1, Math.floor((x1 - W.X0) / W.S)); i <= i1; i++) if (W.o[j * W.NX + i]) return true;
    return false; };
  await rest(); const cell = (b, k, tw) => { if (tw) { b.triUp(k, k + 1, k + nx); b.triUp(k + 1, k + nx + 1, k + nx); } else { b.triUp(k, k + 1, k + nx + 1); b.triUp(k, k + nx + 1, k + nx); } };
  /* The deep grid hugs the ground too (it is the base ground lowered offAt), so a crest hides the streets and land use
     behind it: they are drawn after this grid and depth-test against it. The coarse 20 m grid sat metres under the ground
     on embankment slopes (the twist of a cell), letting them show through. Water, fortress and the fine patch are left out. */
  if (BASESUB) {
    const F = BASESUB.flat, T = BASESUB.tris, keep = [];
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2];
      const cx = (F[2 * a] + F[2 * b] + F[2 * c]) / 3, cz = (F[2 * a + 1] + F[2 * b + 1] + F[2 * c + 1]) / 3;
      if (FORT.ok && Math.abs(cx - FORT.cx) < FORT.R + 60 && Math.abs(cz - FORT.cz) < FORT.R + 60) continue;
      if (touchesWater(cx, cz, cx, cz) || inPatch(cx, cz, cx, cz)) continue;
      keep.push(a, b, c);
    }
    g.ensure(F.length / 2);
    for (let i = 0; i < F.length; i += 2) g.vert(F[i], -offAt(F[i], F[i + 1]), F[i + 1], 0, 1, 0, C0);
    for (let t = 0; t < keep.length; t += 3) g.triUp(keep[t], keep[t + 1], keep[t + 2]);
  } else {
    g.ensure(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) g.vert(TERR.x0 + i * s, -OFF[j * nx + i], TERR.z0 + j * s, 0, 1, 0, C0);
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const x = TERR.x0 + i * s, z = TERR.z0 + j * s;
      if (FORT.ok && Math.abs(x + s / 2 - FORT.cx) < FORT.R + 60 && Math.abs(z + s / 2 - FORT.cz) < FORT.R + 60) continue;
      if (touchesWater(x, z, x + s, z + s) || inPatch(x, z, x + s, z + s)) continue;
      const k = j * nx + i, tw = q[k] - q[k + 1] - q[k + nx] + q[k + nx + 1] > 0; cell(g, k, tw);
    }
  }
  /* The top grid hugs the visible grass: it is the base ground (subTris, within 0.35 m of the bilinear heights) lowered
     TOP_GAP, so it lies exactly that far under the drawn ground everywhere and never clips what stands on it, while a
     crest now hides what is behind it. The coarse 20 m grid sat metres under the ground on embankment slopes (the twist
     of a cell), letting trees and rails beyond the crest show through. Water, fortress and fine patches have their own depth.
     Along Latgales keep the surface of the banks above the level walks. The
     conservative depth grid there sits several metres below a steep shoulder
     and would let the lower road show through from the upper paths. A patch with two levels of road one over the other
     (top: Daugavas iela under the end of Vienības tilts, src/world/underpass.js; Lielā iela under the railway bridge,
     src/world/underpass-rail.js) keeps the top grid too: its own 2 m grid
     lies 0.5 m under the lowest ground round each node, by the step of 5 m to the street below that is 5 m under the
     junction for 2-4 m back from the edge, and what lies under the deck (the walls of the box, the street, its lines)
     painted itself over the asphalt of the junction at the end of the bridge (and Lielā iela over the top of the
     railway embankment by the abutment). */
  const topPatch = (x, z) => PATCHES.some(P => P.top && x >= P.bb[0] && x <= P.bb[2] && z >= P.bb[1] && z <= P.bb[3]);
  if (BASESUB) {
    const F = BASESUB.flat, T = BASESUB.tris, keep = [], shoulder = new Uint8Array(F.length / 2);
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2];
      const cx = (F[2 * a] + F[2 * b] + F[2 * c]) / 3, cz = (F[2 * a + 1] + F[2 * b + 1] + F[2 * c + 1]) / 3;
      if (FORT.ok && Math.abs(cx - FORT.cx) < FORT.R + 60 && Math.abs(cz - FORT.cz) < FORT.R + 60) continue;
      if (touchesWater(cx, cz, cx, cz)) continue;
      const lat = cutTouches([cx, cz, cx, cz]);
      if (inPatch(cx, cz, cx, cz) && !topPatch(cx, cz)) {
        if (!lat) continue;
        const d = cutInward(cx, cz)[2];
        if (d < CUT.BLEND + 1 || d > CUT.OUT) continue;
        shoulder[a] = shoulder[b] = shoulder[c] = 1;
      } else if (lat && cutInward(cx, cz)[2] < CUT.BLEND + s) continue;
      keep.push(a, b, c);
    }
    top.ensure(F.length / 2);
    for (let i = 0; i < F.length; i += 2) top.vert(F[i], (shoulder[i >> 1] ? 0 : DEEP + 0.4 - offAt(F[i], F[i + 1])) - TOP_CLEAR - (VLOW ? VLOW[i >> 1] : 0), F[i + 1], 0, 1, 0, C0);
    for (let t = 0; t < keep.length; t += 3) top.triUp(keep[t], keep[t + 1], keep[t + 2]);
  } else {
    top.ensure(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) top.vert(TERR.x0 + i * s, (DEEP + 0.4) - OFF[j * nx + i] - TOP_CLEAR, TERR.z0 + j * s, 0, 1, 0, C0);
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const x = TERR.x0 + i * s, z = TERR.z0 + j * s;
      if (FORT.ok && Math.abs(x + s / 2 - FORT.cx) < FORT.R + 60 && Math.abs(z + s / 2 - FORT.cz) < FORT.R + 60) continue;
      if (touchesWater(x, z, x + s, z + s) || inPatch(x, z, x + s, z + s)) continue;
      const k = j * nx + i, tw = q[k] - q[k + 1] - q[k + nx] + q[k + nx + 1] > 0; cell(top, k, tw);
    }
  }
  // On the level seat at the end of Vienības tilts the deck fascia and the box are
  // closer to the asphalt than TOP_CLEAR. Bring the depth grid up to the joint and
  // taper it back below the regular grid so that its edge casts no dark band.
  if (UP.ok) {
    const seat = (s, d) => {
      const [x, , z] = vbP(VB.L + s, d, 0);
      return [x, UP.D1 - terrainH(x, z) - 0.02 - s * 0.1, z];
    };
    polyA(top, [seat(0, -VB.HW), seat(0, VB.HW), seat(4, VB.HW), seat(4, -VB.HW)], C0, 0, 1, 0);
  }
  /* A fine patch that lays out the bed of its water (bed: the pond of Olimpiskais centrs) has a top grid of its own, a
     1 m lattice tc under the ground itself rather than under the chords of the base ground (with no street lowering it
     there, a path on the ground would sink under those in a hollow), and over its water too: the bed is the surface, the
     grid stays under it. Over a steep bank it keeps the water behind the bank from painting itself over the bank's top
     (the water is drawn last, being transparent). Not where the patch says (skip: across the retaining wall of the drum,
     whose triangles from the walkway down to the water would cut through the wall). */
  for (const P of PATCHES) if (P.bed) {
    const X0 = Math.ceil(P.bb[0]), Z0 = Math.ceil(P.bb[1]), NX = Math.floor(P.bb[2]) - X0 + 1, NZ = Math.floor(P.bb[3]) - Z0 + 1, v0 = top.v;
    top.ensure(NX * NZ);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) top.vert(X0 + i, -(P.tc || TOP_CLEAR), Z0 + j, 0, 1, 0, C0);
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { if (P.skip && P.skip(X0 + i + 0.5, Z0 + j + 0.5)) continue; const k = v0 + j * NX + i; top.triUp(k, k + NX, k + 1); top.triUp(k + 1, k + NX, k + NX + 1); }
  }
  /* The surface grid lies TOP_CLEAR under the grass (base ground lowered by TOP_CLEAR and by dip, which groundDepth
     drops under streets and paved grounds that sag more), and is drawn AFTER the ground colour layers but BEFORE the
     streets: a street/path that runs below the raised ground then depth-tests against the grass and is hidden, instead
     of painting its white lines over the slope; real roads above the grass pass. Objects behind a crest fail it too. */
  await rest(); const tm = top.mesh(new THREE.MeshBasicMaterial({ colorWrite: false })); if (tm) { tm.renderOrder = -37.8; tm.frustumCulled = false; scene.add(tm); }   // after ground colour (last -38), before streets (-37.5)
  /* over the fine patch (src/world/underpass.js) a 2 m grid, each node 0.5 m under the lowest ground around it, over
     the cells of the coarse grid it replaces; the water left out as there. A patch may ask for a finer one (ds, dm: its
     step and depth), and one whose water lies on its bed (bed: the bed at the level of the surface, the pond of
     Olimpiskais centrs) keeps it over the water too: there it stays under the surface, and a steep bank hides the water
     behind it instead of the water painting itself over the bank */
  for (const PATCH of PATCHES) {
    const S = PATCH.ds || 2, DM = PATCH.dm || 0.5, X0 = TERR.x0 + Math.floor((PATCH.bb[0] - TERR.x0) / s) * s, Z0 = TERR.z0 + Math.floor((PATCH.bb[1] - TERR.z0) / s) * s;
    const X1 = TERR.x0 + Math.ceil((PATCH.bb[2] - TERR.x0) / s) * s, Z1 = TERR.z0 + Math.ceil((PATCH.bb[3] - TERR.z0) / s) * s, NX = Math.round((X1 - X0) / S) + 1, NZ = Math.round((Z1 - Z0) / S) + 1, v0 = g.v;
    g.ensure(NX * NZ);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + i * S, z = Z0 + j * S; let m = 1e9; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) m = Math.min(m, terrainH(x + di * S, z + dj * S)); g.vert(x, m - terrainH(x, z) - DM, z, 0, 1, 0, C0); }
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const x = X0 + i * S, z = Z0 + j * S; if (!PATCH.bed && (wet(x, z) || wet(x + S, z) || wet(x, z + S) || wet(x + S, z + S)) || PATCH.skip && PATCH.skip(x + S / 2, z + S / 2)) continue; const k = v0 + j * NX + i; g.triUp(k, k + NX, k + 1); g.triUp(k + 1, k + NX, k + NX + 1); }
  }
  await rest(); const m = g.mesh(new THREE.MeshBasicMaterial({ colorWrite: false })); if (!m) return; m.renderOrder = -60; m.frustumCulled = false; m.castShadow = true; scene.add(m);
}
async function buildGround() {
  const bc = hb('#637048'), matBase = groundMaterial(detailTex(0), 1 / 9, 0.5, 'base');
  // far plane under everything, then a grid on the nodes of the height grid over the city
  const far = new GB(false), FN = 41; for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) far.vert(-30000 + i * 1500, -0.4, -30000 + j * 1500, 0, 1, 0, bc);
  for (let j = 0; j < FN - 1; j++) for (let i = 0; i < FN - 1; i++) { const k = j * FN + i; far.triUp(k, k + FN, k + 1); far.triUp(k + 1, k + FN, k + FN + 1); }
  const fm = far.mesh(matBase); fm.renderOrder = -51; fm.frustumCulled = false; fm.receiveShadow = true; scene.add(fm);
  /* the base ground over the city: a grid of 400 m squares split where the terrain bends, like the other layers. The base
     ground and the land use lie on the ground to within 0.35 m (the test of subTris is exact: about as many triangles as
     the midpoints of the sides gave at 0.25 m, which let them run metres off it), the water to within 0.4 m */
  const base = new GB(false), BX = Math.ceil(2 * HX / 400), BZ = Math.ceil(2 * HY / 400), bf = [], bt = [];
  for (let j = 0; j <= BZ; j++) for (let i = 0; i <= BX; i++) bf.push(-HX + i * 2 * HX / BX, -HY + j * 2 * HY / BZ);
  for (let j = 0; j < BZ; j++) for (let i = 0; i < BX; i++) { const k = j * (BX + 1) + i; bt.push(k, k + BX + 1, k + 1, k + 1, k + BX + 1, k + BX + 2); }
  const bs = TERR.on ? await subTrisPaused(bf, bt, 0.35) : { flat: bf, tris: bt };
  base.ensure(bs.flat.length / 2); for (let i = 0; i < bs.flat.length; i += 2) base.vert(bs.flat[i], 0, bs.flat[i + 1], 0, 1, 0, bc);
  for (let t = 0; t < bs.tris.length; t += 3) base.triUp(bs.tris[t], bs.tris[t + 1], bs.tris[t + 2]);
  const gm0 = base.mesh(matBase); gm0.renderOrder = -50; gm0.frustumCulled = false; gm0.receiveShadow = true; scene.add(gm0);
  if (TERR.on) { BASESUB = bs; DIP = new Float32Array(TERR.nx * TERR.nz); await noteDips(bs.flat, bs.tris, DIP); }
  for (const a of C.a) { const rings = a.slice(1).map(dec); const o = { cls: a[0], rings, bb: bbox(rings[0]) }; AREAS.push(o); if (o.cls === 0) WATER.push(o); }
  AREAS.sort((p, q) => AREA_ORDER.indexOf(p.cls) - AREA_ORDER.indexOf(q.cls));
  await prepShore();   // the distance from the banks that waterDeep and the water read, in parts (src/world/water.js)
  const colors = {}; for (const k in AREA_HEX) colors[k] = hb(AREA_HEX[k]);
  const land = new GB(false), wet = [[[], []], [[], []]], bank = new GB(false);   // the water: [positions, indices] with the field of src/world/water.js, then the small ponds
  let grpN = new Uint8Array(1 << 16);   // the kind of ground of each vertex of the land, for its macro field (AREA_GRP)
  for (let n = 0; n < AREAS.length; n++) {
    if (due()) await pause();
    const a = AREAS[n], tr0 = triangulate(a.rings), { flat, tris } = TERR.on ? await subTrisPaused(tr0.flat, tr0.tris, a.cls === 0 ? 0.4 : 0.35) : tr0;
    if (a.cls === 0) {
      const [wp, wi] = wet[waterDeep(a) ? 0 : 1], v0 = wp.length / 3; for (let i = 0; i < flat.length; i += 2) { if ((i & 4095) === 0 && due()) await pause(); wp.push(flat[i], TERR.on ? waterLevel(flat[i], flat[i + 1]) - 0.1 - terrainH(flat[i], flat[i + 1]) : WL, flat[i + 1]); }
      // in a fine patch that lays out the bed (bed) the outline of OSM runs up the banks here and there: no water where all
      // of a triangle stands on ground 0.2 m or more over the surface (the bank, which then shows as one)
      const onBed = (x, z) => PATCHES.some(P => P.bed && x >= P.bb[0] && x <= P.bb[2] && z >= P.bb[1] && z <= P.bb[3]);
      const dry = k => wp[3 * k + 1] < -0.3 && onBed(wp[3 * k], wp[3 * k + 2]);
      for (let i = 0; i < tris.length; i += 3) { const A = v0 + tris[i], B = v0 + tris[i + 1], Cc = v0 + tris[i + 2]; if (TERR.on && dry(A) && dry(B) && dry(Cc)) continue; const s =(wp[3 * B + 2] - wp[3 * A + 2]) * (wp[3 * Cc] - wp[3 * A]) - (wp[3 * B] - wp[3 * A]) * (wp[3 * Cc + 2] - wp[3 * A + 2]); if (s >= 0) wi.push(A, B, Cc); else wi.push(A, Cc, B); }
      /* the bank down to under the water where the ground stands more than 0.8 m over it; a lower bank is left out: the
         water fades in from it (src/world/water.js), and its wall only drew the straight outline of OSM as a dark line.
         None in a fine patch that lays out the bed (bed): its own ground holds the banks, a wall along the outline stood
         over them as a dark fence (the pond of Olimpiskais centrs) */
      const bcol = hb('#6d6553'), low = (x, z) => TERR.on ? waterLevel(x, z) - 0.5 - terrainH(x, z) : WL - 0.4;
      for (const r0 of a.rings) { const r = TERR.on ? densify(Array.from(r0).concat([r0[0], r0[1]]), 0.3) : r0, m = r.length >> 1; for (let i = 0; i < m; i++) { if ((i & 1023) === 0 && due()) await pause(); const j = (i + 1) % m; const x1 = r[2 * i], z1 = r[2 * i + 1], x2 = r[2 * j], z2 = r[2 * j + 1]; if (Math.hypot(x2 - x1, z2 - z1) < 0.05) continue;
        const b1 = low(x1, z1), b2 = low(x2, z2); if (TERR.on && (Math.max(b1, b2) > -1.3 || onBed(x1, z1) || onBed(x2, z2))) continue;
        polyA(bank, [[x1, 0, z1], [x2, 0, z2], [x2, b2, z2], [x1, b1, z1]], sh(bcol, 0.9 + rnd(n, i) * 0.2), 0, 0, 1); } }
      continue;
    }
    if (TERR.on) await noteDips(flat, tris, DIP);
    if (TERR.on) { const w0 = LANDSUB ? LANDSUB.flat.length / 2 : 0; if (!LANDSUB) LANDSUB = { flat: [], tris: [] };
      for (let i = 0; i < flat.length; i += 2) LANDSUB.flat.push(flat[i], flat[i + 1]);
      for (let i = 0; i < tris.length; i += 3) LANDSUB.tris.push(tris[i] + w0, tris[i + 1] + w0, tris[i + 2] + w0); }
    const v0 = land.v, col = sh(colors[a.cls], 0.94 + rnd(n, 3) * 0.12);
    land.ensure(flat.length / 2);
    if (grpN.length < v0 + flat.length / 2) { const g2 = new Uint8Array(Math.max(grpN.length * 2, v0 + flat.length / 2)); g2.set(grpN); grpN = g2; }
    grpN.fill(AREA_GRP[a.cls] || 0, v0, v0 + flat.length / 2);
    for (let i = 0; i < flat.length; i += 2) land.vert(flat[i], 0, flat[i + 1], 0, 1, 0, col);
    for (let i = 0; i < tris.length; i += 3) land.triUp(v0 + tris[i], v0 + tris[i + 1], v0 + tris[i + 2]);
  }
  const nv = land.v;
  await rest(); const lm = land.mesh(M_LAND); if (lm) { lm.geometry.setAttribute('aGrp', new THREE.BufferAttribute(grpN.slice(0, nv), 1, true)); lm.renderOrder = -40; lm.frustumCulled = false; lm.receiveShadow = true; scene.add(lm); }
  if (BASESUB) baseSurf = surfaceIndex(BASESUB);
  if (LANDSUB) landSurf = surfaceIndex(LANDSUB);
  // before the ground colour layers: the bank writes depth, so the grass drawn over it hides the bank behind a hummock
  const bm = bank.mesh(matBank); if (bm) { bm.renderOrder = -55; bm.frustumCulled = false; scene.add(bm); }
  wet.forEach(([wp, wi], k) => {
    if (!wp.length) return;
    const water = new THREE.BufferGeometry(), uv = [], nrm = [];
    for (let i = 0; i < wp.length; i += 3) { uv.push(wp[i] / 24, wp[i + 2] / 24); nrm.push(0, 1, 0); }
    water.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); water.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); water.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    water.setIndex(wi); const wm = new THREE.Mesh(water, k ? waterMat(SMALL_WATER) : waterMat()); wm.renderOrder = -38; wm.frustumCulled = false; wm.userData.noProbe = true; scene.add(wm);   // the water does not mirror itself in the city cubes
    scene.add(waterDepth(water));   // the depth of its surface, for the screen-space mirror (src/world/water.js)
  });
}

/* After the streets, sidewalks, rails and paved grounds (src/world/streets.js, src/landmarks/), the depth grids. Across
   a street its ribbon is straight while the ground may arch under it (up to 1.5 m on a crowned dam): the grids are
   lowered there (DIP), so that they do not hide the street, with a 0.15 m margin under it. A look at the midpoints of
   the sides and the middle of each triangle picks those that sag more than TOP_CLEAR - 0.15 under the terrain; such a
   triangle is cut into pieces no longer than a cell, and each piece lowers only the nodes under itself by its own sag.
   Lowered over the box of the whole triangle by its deepest sag, as it was, a sidewalk hundreds of metres long sagging
   metres under a bank sank the grids that much over the whole box: every hill, bank and embankment around it let the
   houses and the trees behind show through its slopes. A piece more than DIP_MAX under the ground lowers nothing: it is
   buried, and the grass over it is what is seen there. */
const DIP_MAX = 1.5;
/* In a hollow a base triangle can bridge 0.35 m above the terrain. Compare the actual planes of the base
   and road over their overlap: the largest height difference is at a corner of the clipped polygon, sometimes
   halfway along a long road edge. Clip in x,z carrying the excess height with each corner. A triangle clipped
   by three half-planes has at most six corners; reuse the buffers for the whole city. */
const clipA = new Float64Array(18), clipB = new Float64Array(18);
function clipEdge(src, dst, n, x, z, dx, dz) {
  let m = 0, j = n - 3, prev = dx * (src[j + 1] - z) - dz * (src[j] - x);
  for (let i = 0; i < n; i += 3) {
    const cur = dx * (src[i + 1] - z) - dz * (src[i] - x);
    if ((prev < 0) !== (cur < 0)) {
      const t = prev / (prev - cur);
      for (let k = 0; k < 3; k++) dst[m++] = src[j + k] + t * (src[i + k] - src[j + k]);
    }
    if (cur >= 0) { dst[m++] = src[i]; dst[m++] = src[i + 1]; dst[m++] = src[i + 2]; }
    j = i; prev = cur;
  }
  return m;
}
function clearSurface(ax, az, ya, bx, bz, yb, cx, cz, yc) {
  const det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (Math.abs(det) < 1e-9) return;
  const sign = Math.sign(det), gx = ((yb - ya) * (cz - az) - (yc - ya) * (bz - az)) / det;
  const gz = ((yc - ya) * (bx - ax) - (yb - ya) * (cx - ax)) / det;
  const { D, H, T, idx, cnt, NX, NZ, S } = baseSurf;
  const x0 = Math.min(ax, bx, cx), z0 = Math.min(az, bz, cz), x1 = Math.max(ax, bx, cx), z1 = Math.max(az, bz, cz);
  const i0 = Math.max(0, Math.floor((x0 + HX) / S)), i1 = Math.min(NX - 1, Math.floor((x1 + HX) / S));
  const j0 = Math.max(0, Math.floor((z0 + HY) / S)), j1 = Math.min(NZ - 1, Math.floor((z1 + HY) / S));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const cell = j * NX + i;
    for (let q = cnt[cell]; q < cnt[cell + 1]; q++) {
      const t = idx[q], k = t * 10;
      if (x1 < D[k + 6] || z1 < D[k + 7] || x0 > D[k + 8] || z0 > D[k + 9]) continue;
      for (let w = 0; w < 3; w++) {
        const x = D[k + 2 * w], z = D[k + 2 * w + 1];
        clipA[3 * w] = x; clipA[3 * w + 1] = z;
        clipA[3 * w + 2] = H[T[3 * t + w]] - ya - gx * (x - ax) - gz * (z - az) - (TOP_CLEAR - 0.05);
      }
      if (Math.max(clipA[2], clipA[5], clipA[8]) <= 0) continue;
      let n = clipEdge(clipA, clipB, 9, ax, az, sign * (bx - ax), sign * (bz - az));
      if (n) n = clipEdge(clipB, clipA, n, bx, bz, sign * (cx - bx), sign * (cz - bz));
      if (n) n = clipEdge(clipA, clipB, n, cx, cz, sign * (ax - cx), sign * (az - cz));
      let d = 0;
      for (let p = 2; p < n; p += 3) d = Math.max(d, clipB[p]);
      if (d <= 0 || d > DIP_MAX) continue;
      for (let w = 0; w < 3; w++) { const v = T[3 * t + w]; VLOW[v] = Math.max(VLOW[v], d); }
    }
  }
}
async function groundDepth() {
  if (!TERR.on) return;
  const nx = TERR.nx, nz = TERR.nz, s = TERR.s, H = terrainH, m = 4, list = [], S = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    const mt = o.material; if (!o.isMesh || !(o.renderOrder > -50 && o.renderOrder < -29.5) || o.renderOrder === -40 || !o.geometry.index || !mt || Array.isArray(mt) || mt.colorWrite === false || mt.transparent || mt === M_MARK) return;   // the markings lie on the asphalt and the sidewalks, which have lowered the grid under them
    list.push(o);
  });
  const lower = (x0, z0, x1, z1, d) => {
    for (let j = Math.max(0, Math.floor((z0 - TERR.z0) / s)), j1 = Math.min(nz - 1, Math.ceil((z1 - TERR.z0) / s)); j <= j1; j++)
      for (let i = Math.max(0, Math.floor((x0 - TERR.x0) / s)), i1 = Math.min(nx - 1, Math.ceil((x1 - TERR.x0) / s)); i <= i1; i++) if (DIP[j * nx + i] < d) DIP[j * nx + i] = d; };
  if (baseSurf) VLOW = new Float32Array(baseSurf.H.length);
  const nearRing = (x0, z0, x1, z1) => { for (const [x, z, r] of RING_AREAS) if (x1 > x - r && x0 < x + r && z1 > z - r && z0 < z + r) return true; return false; };
  for (const o of list) {
    const A = o.geometry.attributes.position.array, I = o.geometry.index.array, e = o.matrixWorld.elements, ox = e[12], oy = e[13], oz = e[14];
    for (let t = 0; t < I.length; t += 3) {
      if ((t & 1023) === 0 && due()) await pause();
      const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2], ax = A[a] + ox, az = A[a + 2] + oz, bx = A[b] + ox, bz = A[b + 2] + oz, cx = A[c] + ox, cz = A[c + 2] + oz;
      const x0 = Math.min(ax, bx, cx), z0 = Math.min(az, bz, cz), x1 = Math.max(ax, bx, cx), z1 = Math.max(az, bz, cz);
      const ya = A[a + 1] + oy + H(ax, az), yb = A[b + 1] + oy + H(bx, bz), yc = A[c + 1] + oy + H(cx, cz);
      // Also keep the paving and islands clear at roundabouts, as before.
      if (baseSurf && (o.material === M_ASPH || nearRing(x0, z0, x1, z1)))
        clearSurface(ax, az, ya, bx, bz, yb, cx, cz, yc);
      // A street can straddle a fine patch. Only skip the coarse grid adjustment after clearing the base outside it.
      if (inPatch(x0, z0, x1, z1)) continue;
      const gap = (u, v) => H(ax + (bx - ax) * u + (cx - ax) * v, az + (bz - az) * u + (cz - az) * v) - ya - (yb - ya) * u - (yc - ya) * v;
      if (Math.max(gap(0.5, 0), gap(0.5, 0.5), gap(0, 0.5), gap(1 / 3, 1 / 3)) < TOP_CLEAR - 0.15) continue;
      // pieces: x, z and the ribbon's height at their corners, halved across the longest side down to a cell
      S.length = 0; S.push(ax, az, ya, bx, bz, yb, cx, cz, yc);
      while (S.length) {
        const qy = S.pop(), qz = S.pop(), qx = S.pop(), py = S.pop(), pz = S.pop(), px = S.pop(), ry = S.pop(), rz = S.pop(), rx = S.pop();
        const l0 = (px - rx) ** 2 + (pz - rz) ** 2, l1 = (qx - px) ** 2 + (qz - pz) ** 2, l2 = (rx - qx) ** 2 + (rz - qz) ** 2, L = Math.max(l0, l1, l2);
        if (L > s * s) {
          if (L === l0) { const hx = (rx + px) / 2, hz = (rz + pz) / 2, hy = (ry + py) / 2; S.push(rx, rz, ry, hx, hz, hy, qx, qz, qy, hx, hz, hy, px, pz, py, qx, qz, qy); }
          else if (L === l1) { const hx = (px + qx) / 2, hz = (pz + qz) / 2, hy = (py + qy) / 2; S.push(px, pz, py, hx, hz, hy, rx, rz, ry, hx, hz, hy, qx, qz, qy, rx, rz, ry); }
          else { const hx = (qx + rx) / 2, hz = (qz + rz) / 2, hy = (qy + ry) / 2; S.push(qx, qz, qy, hx, hz, hy, px, pz, py, hx, hz, hy, rx, rz, ry, px, pz, py); }
          continue;
        }
        let d = 0; for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) { const u = i / m, v = j / m;
          d = Math.max(d, H(rx + (px - rx) * u + (qx - rx) * v, rz + (pz - rz) * u + (qz - rz) * v) - ry - (py - ry) * u - (qy - ry) * v); }
        d += 0.15 - TOP_CLEAR; if (d > 0 && d <= DIP_MAX) lower(Math.min(rx, px, qx), Math.min(rz, pz, qz), Math.max(rx, px, qx), Math.max(rz, pz, qz), d);
      }
    }
  }
  baseSurf = null;
  await rest(); await terrainDepth(DIP); VLOW = null;
}

export { buildGround, groundDepth, groundSurf, releaseGroundSurf };

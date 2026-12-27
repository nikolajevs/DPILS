import * as THREE from 'three';
import { FORT } from '../fortress/index.js';
import { fortCut } from '../fortress/ground-height.js';
import { FORT_TOWN } from '../fortress/fort-circle.mjs';
import { fortPond } from '../fortress/works.mjs';
import { AREAS, M_ASPH, M_LAND, M_MARK, WATER, WMASK, matBank, waterMask } from './data.js';
import { bankAt, bankOf, prepShore, waterDepth, waterMat } from './water.js';
import { AREA_GRP, AREA_HEX, AREA_ORDER, AREA_SOFT } from './palette.js';
import { groundMaterial } from '../render/materials.js';
import { detailTex } from '../render/textures.js';
import { PATCHES, TERR, densify, inPatch, terrainH, waterLevel } from './terrain.js';
import { cutGrid, cutMeshes, giveGround, sagOf } from './ground-jobs.js';
import { settled } from './ground-ready.js';
import { DEEP, TOP_CLEAR, surfaceIndex } from './ground-work.mjs';
import { groundCover, shownOf } from './ground-cover.mjs';
import { CUT, cutFloor, cutInward, cutTouches } from './cutting.js';
import { VB, vbP } from './bridge-vienibas.js';
import { UP } from './underpass.js';
import { RING_AREAS } from './roundabouts.js';
import { CLEAR } from '../landmarks/valkas-street.mjs';
import { scene } from '../render/renderer.js';
import { Tris, letGo, sharedBuffers } from '../core/let-go.mjs';
import { due, pause, rest } from '../core/pause.js';
import { GB, polyA } from '../core/geometry.js';
import { mainAxis } from '../core/paving.js';
import { bbox, dec, hb, pip, rnd, sh, triangulate } from '../core/util.js';
import { C, HX, HY, WL } from '../core/env.js';

/* ---------- ground: land use, water in its bed ---------- */
/* The ground layers are drawn without writing depth, one over the other in their order; a hill must still hide what lies
   behind it. A grid on the height grid, DEEP under the ground, writes depth first (and casts the shadows of the hills); a
   second one, just under the ground, writes it after them for everything else. Both leave out the water, which lies
   lower, and the works of the fortress, which have a ground of their own. DEEP: 0.5 m (src/world/ground-work.mjs). */
/* The sheets of the city end at the edge of the works of the fortress (src/fortress/ground.js): what of a sheet lies in
   them is cut away (src/fortress/ground-cut.mjs), and the corners the cut adds lie on the sheet as it was. → sheet(y), the
   F, T, y of what is left of it: both depth grids lie on one sheet, each at its own y(k), how far over the height grid its
   corner k lies. */
function outsideWorks(F, T) {
  const cut = fortCut(), C = cut && cut(F, 2, T); if (!C) return y => ({ F, T, y });
  const left = new Float64Array(F.length + C.add.length); left.set(F); left.set(C.add, F.length);
  return y => {
    const at = k => terrainH(F[2 * k], F[2 * k + 1]) + y(k), up = new Float32Array(C.add.length / 2), M = C.mix;
    for (let i = 0; i < up.length; i++) up[i] = M[6 * i + 3] * at(M[6 * i]) + M[6 * i + 4] * at(M[6 * i + 1]) + M[6 * i + 5] * at(M[6 * i + 2]) - terrainH(C.add[2 * i], C.add[2 * i + 1]);
    return { F: left, T: C.tris, y: k => k < C.n ? y(k) : up[k - C.n] };
  };
}
// the same for a layer that is drawn already: every attribute of a new corner is mixed from those of its triangle; the grass
// (up to −40) meets the edge of the works at its height
function trimLayer(o, cut, shared) {
  const g = o.geometry, I = g.index.array, A = g.attributes.position.array, e = o.matrixWorld.elements, ox = e[12], oz = e[14], B = cut.box, near = []; let m = 0;
  const in_ = t => { const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2]; return Math.max(A[a], A[b], A[c]) + ox > B[0] && Math.min(A[a], A[b], A[c]) + ox < B[2] && Math.max(A[a + 2], A[b + 2], A[c + 2]) + oz > B[1] && Math.min(A[a + 2], A[b + 2], A[c + 2]) + oz < B[3]; };
  for (let t = 0; t < I.length; t += 3) if (in_(t)) near.push(I[t], I[t + 1], I[t + 2]);
  const C = near.length ? cut(A, 3, near, ox, oz) : null; if (!C) return;
  const idx = new Uint32Array(I.length - near.length + C.tris.length); for (let t = 0; t < I.length; t += 3) if (!in_(t)) { idx[m++] = I[t]; idx[m++] = I[t + 1]; idx[m++] = I[t + 2]; } idx.set(C.tris, m);
  const n = C.n, M = C.mix, k = M.length / 6, old = [I];
  for (const name in g.attributes) { const a = g.attributes[name], s = a.itemSize, q = new a.array.constructor((n + k) * s), whole = !(q instanceof Float32Array); q.set(a.array);
    for (let i = 0; i < k; i++) for (let j = 0; j < s; j++) { const v = M[6 * i + 3] * q[M[6 * i] * s + j] + M[6 * i + 4] * q[M[6 * i + 1] * s + j] + M[6 * i + 5] * q[M[6 * i + 2] * s + j]; q[(n + i) * s + j] = whole ? Math.round(v) : v; }
    if (name === 'position') { const h = v => A[3 * v + 1] + terrainH(A[3 * v] + ox, A[3 * v + 2] + oz); for (let i = 0; i < k; i++) { const x = C.add[2 * i], z = C.add[2 * i + 1]; q[3 * (n + i)] = x; q[3 * (n + i) + 2] = z; q[3 * (n + i) + 1] = M[6 * i + 3] * h(M[6 * i]) + M[6 * i + 4] * h(M[6 * i + 1]) + M[6 * i + 5] * h(M[6 * i + 2]) - terrainH(x + ox, z + oz); if (C.on[i] && o.renderOrder < -39.5) q[3 * (n + i) + 1] = 0; } }
    g.setAttribute(name, new THREE.BufferAttribute(q, s, a.normalized)); old.push(a.array); }
  letGo(...old.filter(a => !shared.has(a.buffer)));   // the layer as it was
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingBox = g.boundingSphere = null;
}
async function trimLayers() {
  const cut = fortCut(), list = []; if (!cut) return; scene.updateMatrixWorld(true);
  scene.traverse(o => { const mt = o.material; if (o.isMesh && !o.isInstancedMesh && o.renderOrder > -50.5 && o.renderOrder < -29.5 && o.geometry.index && mt && !Array.isArray(mt) && mt.colorWrite !== false && !Object.values(o.geometry.attributes).some(a => a.isInterleavedBufferAttribute)) list.push(o); });
  const shared = sharedBuffers(scene);
  for (const o of list) { if (due()) await pause(); trimLayer(o, cut, shared); }
}
/* The surface grid lies this far under the base ground. The base hugs the terrain (subTris 0.35 m, and the conforming
   pass puts midpoints of shared sides exactly on it), while a street ribbon is a chord that sags up to its densify tol
   (0.15 m) under the terrain: without a clearance the grid would sit above the ribbon and depth-test the street away
   into the grass. groundDepth lowers it further (DIP) wherever a street or a paved ground sags more than this. */
let DIP = null;   // per node of the height grid: how much deeper the deep grid goes (dig)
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
// the ground as it is seen: no layer of it writes depth, so the land-use colour, drawn last, hides the base wherever it lies
function groundSeen(x, z) {
  let h = landSurf ? surfaceHeight(landSurf, x, z) : -Infinity;
  if (h === -Infinity && baseSurf) h = surfaceHeight(baseSurf, x, z);
  return h === -Infinity ? terrainH(x, z) : h;
}
function releaseGroundSurf() { landSurf = null; LANDSUB = null; }
// the deep grid lowered under a layer cut to the ground, on the nodes it says ([node, metres, …], ground-work.mjs dipsOf)
function dig(dip) { for (let i = 0; i < dip.length; i += 2) if (DIP[dip[i]] < dip[i + 1]) DIP[dip[i]] = dip[i + 1]; }
async function terrainDepth(dip) {
  if (!WMASK) waterMask();
  /* On every node DEEP under the ground, each cell cut along the diagonal that keeps both its triangles under the
     bilinear heights (along the other one the twist of the cell would lift a plane over the ground). It used to lie
     0.5 m under the lowest of the neighbours of a node: on a slope metres down, so the streets and the land use behind a
     hummock, drawn after the ground in front of it, showed through its foot (18. novembra iela by the overpass). Beside
     the Latgales cutting it still does, and under the floor of the cutting: the road there runs under the ground. */
  const g = new GB(false), nx = TERR.nx, nz = TERR.nz, s = TERR.s, q = TERR.q, C0 = [0, 0, 0];
  /* Per-node depth offset under the ground: DEEP plus a margin so the grid stays under the land use (which lies within
     0.35 m of the bilinear heights, as does the base ground it is cut from), plus what dig/groundDepth lowered (dip),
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
  /* The triangles tris of a grid (b, its vertices F, their heights y) without the water: cut along the outline of the
     water, in pieces of some 5 m. Whole triangles were kept or left out by their middle, and the tips of those kept lay
     over the water of every bank as sharp teeth, bare of water. */
  const dryLand = (b, F, y, tris) => {
    const X = [], Z = [], Y = [], D = [], v0 = b.v, n0 = F.length / 2;   // the points added
    const px = k => k < n0 ? F[2 * k] : X[k - n0], pz = k => k < n0 ? F[2 * k + 1] : Z[k - n0], py = k => k < n0 ? y(k) : Y[k - n0], pd = k => k < n0 ? bankAt(F[2 * k], F[2 * k + 1]) : D[k - n0];
    const between = (p, q, t) => { const x = px(p) + (px(q) - px(p)) * t, z = pz(p) + (pz(q) - pz(p)) * t; X.push(x); Z.push(z); Y.push(py(p) + (py(q) - py(p)) * t); D.push(bankAt(x, z)); return n0 + X.length - 1; };
    const out = new Tris(tris.length + 3000), cut = (p, q, r) => {
      const xp = px(p), xq = px(q), xr = px(r), zp = pz(p), zq = pz(q), zr = pz(r);   // (no lists for a triangle on dry land: most of them are)
      if (!touchesWater(Math.min(xp, xq, xr), Math.min(zp, zq, zr), Math.max(xp, xq, xr), Math.max(zp, zq, zr))) { out.push(p, q, r); return; }
      const x = [xp, xq, xr], z = [zp, zq, zr];
      const l = [Math.hypot(x[1] - x[0], z[1] - z[0]), Math.hypot(x[2] - x[1], z[2] - z[1]), Math.hypot(x[0] - x[2], z[0] - z[2])], L = Math.max(...l), V = [p, q, r], d = V.map(pd);
      if (Math.max(...d) > L) return;   // the open water
      if (L > 5) { const i = l.indexOf(L), A = V[i], B = V[(i + 1) % 3], E = V[(i + 2) % 3], m = between(A, B, 0.5); cut(A, m, E); cut(m, B, E); return; }
      const land = d.map(v => v <= 0), n = land.filter(Boolean).length;
      if (n === 3) out.push(p, q, r); if (n === 3 || !n) return;
      const i = land.indexOf(n === 1), A = V[i], B = V[(i + 1) % 3], E = V[(i + 2) % 3], e = between(A, B, d[i] / (d[i] - d[(i + 1) % 3])), f = between(A, E, d[i] / (d[i] - d[(i + 2) % 3]));   // A alone on its side
      if (n === 1) out.push(A, e, f); else { out.push(e, B, E); out.push(e, E, f); }
    };
    for (let t = 0; t < tris.length; t += 3) cut(tris[t], tris[t + 1], tris[t + 2]);
    b.ensure(n0 + X.length);
    for (let k = 0; k < n0 + X.length; k++) b.vert(px(k), py(k), pz(k), 0, 1, 0, C0);
    const O = out.list; for (let t = 0; t < O.length; t += 3) b.triUp(v0 + O[t], v0 + O[t + 1], v0 + O[t + 2]);
    letGo(O);
  };
  await rest(); const cell = (b, k, tw) => { if (tw) { b.triUp(k, k + 1, k + nx); b.triUp(k + 1, k + nx + 1, k + nx); } else { b.triUp(k, k + 1, k + nx + 1); b.triUp(k, k + nx + 1, k + nx); } };
  /* The deep grid hugs the ground too (it is the base ground lowered offAt), so a crest hides the streets and land use
     behind it: they are drawn after this grid and depth-test against it. The coarse 20 m grid sat metres under the ground
     on embankment slopes (the twist of a cell), letting them show through. Water, fortress and the fine patch are left out. */
  const sheet = BASESUB && outsideWorks(BASESUB.flat, BASESUB.tris);
  if (BASESUB) {
    const { F, T, y } = sheet(k => -offAt(BASESUB.flat[2 * k], BASESUB.flat[2 * k + 1])), keep = new Tris(T.length);
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2];
      const cx = (F[2 * a] + F[2 * b] + F[2 * c]) / 3, cz = (F[2 * a + 1] + F[2 * b + 1] + F[2 * c + 1]) / 3;
      if (inPatch(cx, cz, cx, cz)) continue;
      keep.push(a, b, c);
    }
    dryLand(g, F, y, keep.list); letGo(keep.a); await rest();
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
    const F0 = BASESUB.flat, shoulder = new Uint8Array(F0.length / 2);
    const { F, T, y } = sheet(k => (shoulder[k] ? 0 : DEEP + 0.4 - offAt(F0[2 * k], F0[2 * k + 1])) - TOP_CLEAR - (VLOW ? VLOW[k] : 0)), keep = new Tris(T.length);
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2];
      const cx = (F[2 * a] + F[2 * b] + F[2 * c]) / 3, cz = (F[2 * a + 1] + F[2 * b + 1] + F[2 * c + 1]) / 3;
      const lat = cutTouches([cx, cz, cx, cz]);
      if (inPatch(cx, cz, cx, cz) && !topPatch(cx, cz)) {
        if (!lat) continue;
        const d = cutInward(cx, cz)[2];
        if (d < CUT.BLEND + 1 || d > CUT.OUT) continue;
        shoulder[a] = shoulder[b] = shoulder[c] = 1;
      } else if (lat && cutInward(cx, cz)[2] < CUT.BLEND + s) continue;
      keep.push(a, b, c);
    }
    dryLand(top, F, y, keep.list); letGo(keep.a); await rest();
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
/* The land use of the city read, and the ground cut to the relief, started as soon as the heights are final
   (terrainInit): the helpers beside the page cut it (src/world/ground-jobs.js) while the page builds what does not
   stand on it (src/main.js), buildGround takes it over. made: it came cut already (src/world/ground-ready.js); kept: what
   is to go into that file */
const BX = Math.ceil(2 * HX / 400), BZ = Math.ceil(2 * HY / 400);
let baseCut = null, areaCut = null;
/* The ground of the city lies on the heights to within 0.35 m, which grass forgives. Inside the fortress it is paved and
   meets the works, whose triangles lie on the heights to the centimetre (src/fortress/ground.js): there, TOWN metres round
   its middle, it lies to within FINE, and so do the areas of the map within the walls */
const TOWN = 330, FINE = 0.1, inTown = b => FORT.ok && Math.hypot((b[0] + b[2]) / 2 - FORT.cx, (b[1] + b[3]) / 2 - FORT.cz) + Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 < FORT.R;
async function startGround(made = null, kept = null) {
  const own = (get, keep) => async i => { const c = settled(await get(i)); if (kept) keep(c, i); return c; };
  if (TERR.on) { giveGround(); baseCut = made ? () => made.base : own(cutGrid(BX, BZ, 0.35, FORT.ok ? [FORT.cx, FORT.cz, TOWN, FINE] : null), c => { kept.base = c; }); }
  for (const a of C.a) { const rings = a.slice(1).map(dec); if (a[0] === 0 && FORT.ok && fortPond(rings[0])) continue; const o = { cls: a[0], rings, bb: bbox(rings[0]) }; AREAS.push(o); if (o.cls === 0) WATER.push(o); }
  AREAS.sort((p, q) => AREA_ORDER.indexOf(p.cls) - AREA_ORDER.indexOf(q.cls));
  if (made) { if (made.areas.length !== AREAS.length) throw new Error('the finished ground is of another map'); areaCut = i => made.areas[i]; return; }
  const parts = []; for (const a of AREAS) { if (due()) await pause(); parts.push({ ...triangulate(a.rings), tol: a.cls === 0 ? 0.4 : inTown(a.bb) ? FINE : 0.35, dips: a.cls !== 0, soft: AREA_SOFT[a.cls] || 0 }); }
  areaCut = TERR.on ? own(cutMeshes(parts), (c, i) => { kept.areas[i] = c; }) : i => parts[i];
}
const FORT_GRASS = hb('#626e47');
function inFortTown(r) { let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i] * 2 / r.length; z += r[i + 1] * 2 / r.length; } return pip(x, z, FORT_TOWN); }
async function buildGround() {
  const bc = hb('#637048'), matBase = groundMaterial(detailTex(0), 1 / 9, 0.5, 'base');
  // far plane under everything, then a grid on the nodes of the height grid over the city
  const far = new GB(false), FN = 41; for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) far.vert(-30000 + i * 1500, -0.4, -30000 + j * 1500, 0, 1, 0, bc);
  for (let j = 0; j < FN - 1; j++) for (let i = 0; i < FN - 1; i++) { const k = j * FN + i; far.triUp(k, k + FN, k + 1); far.triUp(k + 1, k + FN, k + FN + 1); }
  const fm = far.mesh(matBase); fm.renderOrder = -51; fm.frustumCulled = false; fm.receiveShadow = true; scene.add(fm);
  /* the base ground over the city: a grid of 400 m squares split where the terrain bends, like the other layers. The base
     ground and the land use lie on the ground to within 0.35 m (the test of subTris is exact: about as many triangles as
     the midpoints of the sides gave at 0.25 m, which let them run metres off it), the water to within 0.4 m */
  const base = new GB(false), bf = [], bt = [];
  if (!baseCut) {
    for (let j = 0; j <= BZ; j++) for (let i = 0; i <= BX; i++) bf.push(-HX + i * 2 * HX / BX, -HY + j * 2 * HY / BZ);
    for (let j = 0; j < BZ; j++) for (let i = 0; i < BX; i++) { const k = j * (BX + 1) + i; bt.push(k, k + BX + 1, k + 1, k + 1, k + BX + 1, k + BX + 2); }
  }
  const bs = baseCut ? await baseCut() : { flat: bf, tris: bt }, cover = groundCover(HX, HY);   // drawn below, without what the areas hide of it
  if (TERR.on) { BASESUB = bs; DIP = new Float32Array(TERR.nx * TERR.nz); dig(bs.dip); }
  await prepShore();   // the distance from the banks that bankOf and the water read, in parts (src/world/water.js)
  const colors = {}; for (const k in AREA_HEX) colors[k] = hb(AREA_HEX[k]);
  const land = new GB(false), wp = [], wi = [], wk = [], bank = new GB(false);   // the water: positions, indices, how wide its soft bank is (bankOf, src/world/water.js)
  let grpN = new Uint8Array(1 << 16);   // the kind of ground of each vertex of the land, for its macro field (AREA_GRP)
  for (let n = 0; n < AREAS.length; n++) {
    if (due()) await pause();
    const a = AREAS[n], { flat, tris, dip, rim } = await areaCut(n);
    if (a.cls === 0) {
      const v0 = wp.length / 3, soft = bankOf(a); for (let i = 0; i < flat.length; i += 2) { if ((i & 4095) === 0 && due()) await pause(); wp.push(flat[i], TERR.on ? waterLevel(flat[i], flat[i + 1]) - 0.1 - terrainH(flat[i], flat[i + 1]) : WL, flat[i + 1]); wk.push(soft); }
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
    if (TERR.on) { dig(dip); if (rim) dig(rim.dip); const w0 = LANDSUB ? LANDSUB.flat.length / 2 : 0; if (!LANDSUB) LANDSUB = { flat: [], tris: [] };
      for (let i = 0; i < flat.length; i += 2) LANDSUB.flat.push(flat[i], flat[i + 1]);
      for (let i = 0; i < tris.length; i += 3) LANDSUB.tris.push(tris[i] + w0, tris[i + 1] + w0, tris[i + 2] + w0); }
    // the lawns and the yards of the town in the fortress are one worn grass: OSM maps some of it, and its outlines showed as straight borders
    const yard = (a.cls === 3 || a.cls === 8) && inFortTown(a.rings[0]), cls = yard ? 3 : a.cls;
    const v0 = land.v, col = yard ? FORT_GRASS : sh(colors[cls], 0.94 + rnd(n, 3) * 0.12);
    const nv = (flat.length + (rim ? rim.flat.length : 0)) / 2; land.ensure(nv);
    if (grpN.length < v0 + nv) { const g2 = new Uint8Array(Math.max(grpN.length * 2, v0 + nv)); g2.set(grpN); grpN = g2; }
    grpN.fill(AREA_GRP[cls] || 0, v0, v0 + nv);
    const lay = AREA_GRP[cls] === 8 ? mainAxis(a.rings) : [0, 0];   // a square: the direction of its paving, in the normal (its shader takes that of the terrain)
    for (let i = 0; i < flat.length; i += 2) land.vert(flat[i], 0, flat[i + 1], lay[0], 1, lay[1], col);
    for (let i = 0; i < tris.length; i += 3) land.triUp(v0 + tris[i], v0 + tris[i + 1], v0 + tris[i + 2]);
    cover.add(a.rings, flat, tris);
    if (!rim) continue;
    // its soft edge, painted right after it: under the areas that come later, over those before it
    const F = rim.flat, T = rim.tris, r0 = land.v;
    for (let i = 0; i < F.length; i += 2) land.soft(land.vert(F[i], 0, F[i + 1], lay[0], 1, lay[1], col), rim.t[i >> 1]);
    for (let i = 0; i < T.length; i += 3) land.triUp(r0 + T[i], r0 + T[i + 1], r0 + T[i + 2]);
  }
  await rest(); const shown = shownOf(bs, cover.hides); base.ensure(shown.flat.length / 2);
  for (let i = 0; i < shown.flat.length; i += 2) base.vert(shown.flat[i], 0, shown.flat[i + 1], 0, 1, 0, bc);
  for (let t = 0; t < shown.tris.length; t += 3) base.triUp(shown.tris[t], shown.tris[t + 1], shown.tris[t + 2]);
  const gm0 = base.mesh(matBase); gm0.renderOrder = -50; gm0.frustumCulled = false; gm0.receiveShadow = true; scene.add(gm0);
  const nv = land.v;
  await rest(); const lm = land.mesh(M_LAND); if (lm) { lm.geometry.setAttribute('aGrp', new THREE.BufferAttribute(grpN.slice(0, nv), 1, true)); lm.renderOrder = -40; lm.frustumCulled = false; lm.receiveShadow = true; scene.add(lm); }
  baseCut = areaCut = null;
  if (BASESUB) baseSurf = surfaceIndex(BASESUB, terrainH, HX, HY);
  if (LANDSUB) landSurf = surfaceIndex(LANDSUB, terrainH, HX, HY);
  // before the ground colour layers: the bank writes depth, so the grass drawn over it hides the bank behind a hummock
  const bm = bank.mesh(matBank); if (bm) { bm.renderOrder = -55; bm.frustumCulled = false; scene.add(bm); }
  if (wp.length) {
    const water = new THREE.BufferGeometry(), uv = [], nrm = [];
    for (let i = 0; i < wp.length; i += 3) { uv.push(wp[i] / 24, wp[i + 2] / 24); nrm.push(0, 1, 0); }
    water.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); water.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); water.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); water.setAttribute('aBank', new THREE.Float32BufferAttribute(wk, 1));
    water.setIndex(wi); const wm = new THREE.Mesh(water, waterMat()); wm.renderOrder = -38; wm.frustumCulled = false; wm.userData.noProbe = true; scene.add(wm);   // the water does not mirror itself in the city cubes
    scene.add(waterDepth(water));   // the depth of its surface, for the screen-space mirror (src/world/water.js)
  }
}

/* After the streets, sidewalks, rails and paved grounds (src/world/streets.js, src/landmarks/), the depth grids: lowered
   (DIP, VLOW) under what sags below the ground, so that they do not hide it. How much is worked out beside the page
   (src/world/ground-work.mjs sag): startDepth hands over the layers drawn by now and the page goes on with the trees and
   the transit, groundDepth takes the answer and makes the grids. */
let sagging = null;
async function startDepth() {
  if (!TERR.on) return;
  await trimLayers();
  const list = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    const mt = o.material; if (!o.isMesh || !(o.renderOrder > -50 && o.renderOrder < -29.5) || o.renderOrder === -40 || !o.geometry.index || !mt || Array.isArray(mt) || mt.colorWrite === false || mt.transparent || mt === M_MARK) return;   // the markings lie on the asphalt and the sidewalks, which have lowered the grid under them
    const e = o.matrixWorld.elements; list.push({ pos: o.geometry.attributes.position.array, index: o.geometry.index.array, ox: e[12], oy: e[13], oz: e[14], asph: mt === M_ASPH || o.userData.clear === true });   // clear: a paved street that lies on the ground itself, as the asphalt does (Rīgas iela)
  });
  sagging = sagOf(list, baseSurf && BASESUB, [...RING_AREAS, ...CLEAR]); baseSurf = null;
}
// told(): the sums beside the page are done
async function groundDepth(told) {
  if (!sagging) { told(); return; }
  const { dip, vlow } = await sagging; sagging = null; told();
  for (let k = 0; k < dip.length; k++) if (dip[k] > DIP[k]) DIP[k] = dip[k];
  VLOW = vlow; await rest(); await terrainDepth(DIP); VLOW = BASESUB = DIP = null;   // nothing cuts the ground any more
}

export { buildGround, groundDepth, groundSeen, groundSurf, releaseGroundSurf, startDepth, startGround };

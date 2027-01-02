import * as THREE from 'three';
import { COL, M_PAVE, inBuilding } from '../world/data.js';
import { terrainH } from '../world/terrain.js';
import { standPost } from '../world/street-posts.js';
import { addLight } from '../world/lamp-light.js';
import { WH, walkSlab } from '../world/walkgrid.js';
import { wallTopSet } from '../buildings/roofs.js';
import { scene } from '../render/renderer.js';
import { std } from '../render/materials.js';
import { GB, polyA } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { STUFF, stuffOf } from '../core/stuff.mjs';
import { hb, rnd, sh } from '../core/util.js';
import { bench } from './bench.js';
import { lmBar, lmLathe } from './helpers.js';
import { lmRigasLot, lotFloor } from './rigas-lot.js';
import { ACROSS, BED, BENCH, BIN, BOWL, CANAL, CANAL_WALL, DRAIN, END, LAMP, LID, M_BOX, M_CUBE, M_LAMP, M_RACK, M_TREE, PATCH, RED, SOLO_LENGTH, START, W_NORTH, W_PATH, W_ROAD, W_SOUTH, W_STRIP, W_TREE, YOUNG, at, boxAt, drawn, inLot, mid, off, rgSolids, solo, soloAt, soloDrawn, west } from './rigas-street.mjs';

/* ---------- Rīgas iela ----------
   Its houses are described in src/landmarks/rigas-data.mjs and built with the houses of the city (src/buildings/buildings.js, the walls:
   src/fortress/town.js and town-street.js); here is the street between them, by the plan of src/landmarks/rigas-street.mjs.
   The pedestrian part: a band of red clinker 5.4 m wide laid across the street, a line of grey granite down its middle, an iron drain along
   either side, grey slabs from there to the walls of the houses, patches of old cobbles under the trees and the benches, striped
   paving where the streets go across, raised beds of granite with old chestnuts, young trees in cages, lamps, bowls of flowers and
   two canals before the station. By "Solo": the same band with pale granite, buff pavers and grey setts along the houses, a strip
   of dark red parking, trees on black mats, boxes of flowers. West of Vienības iela, along the park: old cobbles beside the carriageway, a
   kerb, walks of old pavers and of asphalt. */
const LAMP_H = 4.9, ARM = 0.84, BED_H = 0.4;

function lmRigas(K) {
  const G = K.plain; floors(G); lmRigasLot(G);
  for (const b of BED) bed(G, b);
  for (const [s, d, gone] of YOUNG) if (!gone) cage(G, at(s, d));
  for (const [s, d] of LAMP) lamp(at(s, d), off(mid(s), drawn(s, 0)));
  for (const [s, d] of BENCH) streetBench(spot(s, d));
  for (const [s, d] of BIN) bin(G, spot(s, d));
  for (const [s, d] of BOWL) bowl(G, at(s, d), s);
  canals(G);
  for (const s of M_TREE) stakes(G, soloAt(s, -4.7));
  for (const s of M_LAMP) darkLamp(soloAt(s, -4.1), soloAt(s, 0));
  for (const [s, side] of M_BOX) flowerBox(G, soloSpot(s, boxAt(side)), s);
  for (const s of M_RACK) for (const u of [-1, 0, 1]) rack(G, soloAt(s + u, -4.1), soloAt(s + u, -4.9));
  for (const s of M_CUBE) { const o = soloSpot(s, -5.3); block(G, o, -0.25, 0.25, -0.3, 0.3, 0, 0.42, hb('#2b2d30')); block(G, o, -0.26, 0.26, -0.3, 0.3, 0.42, 0.46, hb('#7a4a30')); stand(o, -0.25, 0.25, -0.3, 0.3, 0.4); }
  for (const [x1, z1, x2, z2, half, h] of rgSolids()) solid([x1, z1], [x2, z2], half, h);
}

/* ---- the paving ----
   One mesh, painted in the order it is laid: the slabs from wall to wall, the red band, the drains, the patches, the
   crossings, the irons. Strips follow the street in steps of STEP metres. */
const STEP = 2;
function floors(G) {
  const b = new GB(false), GRAN = hb('#959492'), CLINKER = hb('#7b5c50'), LINE = hb('#62686b'), DRAINC = hb('#35302d'), SILL = hb('#77797a'), SETT = hb('#83776d'), IRON = hb('#3a3836'), RUST = hb('#6b5145');
  const N = q => typeof q === 'number' ? () => q : q;
  // a strip from s0 to s1 between the offsets a and e (city metres off the line, numbers or functions of s); across: its courses run across the street; y(s): its height
  const strip = (line, s0, s1, a, e, col, kind, across = false, step = STEP, y = null) => {
    const n = Math.max(1, Math.ceil((s1 - s0) / step)), A = N(a), B = N(e); let p = null;
    for (let i = 0; i <= n; i++) {
      const s = s0 + (s1 - s0) * i / n, l = line(s), d0 = A(s), d1 = B(s), h = y ? y(s) : 0, parts = Math.max(1, Math.ceil(Math.abs(d1 - d0) / 3)), row = [];
      for (let k = 0; k <= parts; k++) { const d = d0 + (d1 - d0) * k / parts, q = off(l, d), v = b.vert(q[0], h, q[1], 0, 1, 0, col); if (across) b.laid(v, d - d0, s, kind); else b.laid(v, s, d, kind); row.push(v); }
      // two rows of different length are joined as a fan
      if (p) { let i0 = 0, i1 = 0; while (i0 < p.length - 1 || i1 < row.length - 1) { if (i1 === row.length - 1 || (i0 < p.length - 1 && (i0 + 1) / (p.length - 1) <= (i1 + 1) / (row.length - 1))) { b.triUp(p[i0], p[i0 + 1], row[i1]); i0++; } else { b.triUp(p[i0], row[i1 + 1], row[i1]); i1++; } } }
      p = row;
    }
  };
  const disc = (c, r, col) => { const n = 14, v0 = b.vert(c[0], 0, c[1], 0, 1, 0, col); b.laid(v0, 0, 0, LAY.FLAT); for (let k = 0; k < n; k++) { const a = 2 * Math.PI * k / n; b.laid(b.vert(c[0] + Math.cos(a) * r, 0, c[1] + Math.sin(a) * r, 0, 1, 0, col), 0, 0, LAY.FLAT); } for (let k = 0; k < n; k++) b.triUp(v0, v0 + 1 + k, v0 + 1 + (k + 1) % n); };
  const lid = (c, r) => { disc(c, r, sh(RUST, 0.62)); disc(c, r * 0.9, RUST); disc(c, r * 0.62, sh(RUST, 0.8)); disc(c, r * 0.5, RUST); };
  /* how far the walk reaches on a side (sg) at s: into the wall of the house there (a hand's breadth, so that no grass shows at its
     foot), or to lim where none stands */
  const reach = (line, middle, sg, lim, far) => {
    const memo = new Map();
    return s => { const k = Math.round(s * 4); let v = memo.get(k); if (v !== undefined) return v;
      const l = line(s); v = middle(s) + sg * lim;
      for (let d = 3; d < far; d += 0.15) { const p = off(l, middle(s) + sg * d); if (inBuilding(p[0], p[1]) || inLot(p[0], p[1])) { v = middle(s) + sg * (d + 0.15); break; } }
      memo.set(k, v); return v; };
  };
  const c = s => drawn(s, 0), D = d => s => drawn(s, d);

  // the pedestrian part, and first the earth of the vacant lot beside it
  lotFloor(b);
  strip(mid, START, END, reach(mid, c, -1, 8, 11.5), reach(mid, c, 1, 8, 11.5), GRAN, LAY.GRANITE, false, 0.5);
  const cuts = [START, ...ACROSS.flat(), END];
  for (let i = 0; i < cuts.length; i += 2) {
    const s0 = cuts[i] + (i ? 0.5 : 0.35), s1 = cuts[i + 1] - (i + 2 < cuts.length ? 0.5 : 0.3), last = i + 2 >= cuts.length;
    strip(mid, s0, s1, D(-RED), D(RED), CLINKER, LAY.CLINKER, true); strip(mid, s0, s1, D(-0.13), D(0.13), LINE, LAY.GRANITE);
    if (last) { strip(mid, 574.2, s1, reach(mid, c, -1, 8, 11.5), D(-RED), CLINKER, LAY.CLINKER, true); strip(mid, 574.2, s1, D(RED), reach(mid, c, 1, 8, 11.5), CLINKER, LAY.CLINKER, true); }   // before the station the red takes the whole width
    const e = last ? 558.6 : s1;
    for (const g of [-1, 1]) { strip(mid, s0, e, D(g * RED), D(g * 2.97), SILL, LAY.GRANITE); strip(mid, s0 + 1, e - 1, D(g * 2.74), D(g * 2.87), DRAINC, LAY.FLAT); }
  }
  for (const [s0, s1, a, e] of PATCH) strip(mid, s0, s1, D(a), D(e), SETT, LAY.SETT);
  // the crossings: stripes of 0.55 m, dark and light by turns
  for (const [s0, s1] of ACROSS) {
    const n = Math.round((s1 - s0) / 1.1), w = (s1 - s0) / (2 * n + 1), S = D(-8), T = D(8);
    strip(mid, s0, s1, S, T, sh(GRAN, 1.12), LAY.PLATE, true, s1 - s0);
    for (let k = 0; k < n; k++) strip(mid, s0 + (2 * k + 1) * w, s0 + (2 * k + 2) * w, S, T, hb('#6d7274'), LAY.GRANITE, true, w);
  }
  // the grates round the young trees
  for (const [s, d] of YOUNG) { strip(mid, s - 0.55, s + 0.55, x => drawn(x, d) - 0.55, x => drawn(x, d) + 0.55, IRON, LAY.FLAT, false, 1.1); const p = at(s, d); for (const [r, k] of [[0.5, 1.5], [0.44, 1], [0.36, 1.5], [0.3, 1], [0.22, 0.55]]) disc(p, r, sh(IRON, k)); }
  for (const [s, d] of LID) lid(at(s, d), 0.42);
  for (const s of DRAIN) for (const g of [-1, 1]) lid(at(s, g * 2.82), 0.26);

  // by "Solo"; at either end it rises to the walks of the streets across
  const PALE = hb('#c3beb4'), BUFF = hb('#b39d78'), s0 = 2.2, s1 = SOLO_LENGTH - 0.4, m = () => soloDrawn(0), M = d => soloDrawn(d), wall = reach(solo, m, -1, 8.2, 11);
  const rise = s => WH * Math.max(0, Math.min(1, (5 - s) / 1.5), Math.min(1, (s - 122.5) / 1.5)), part = (s2, s3, a, e, col, kind, across = false) => strip(solo, s2, s3, a, e, col, kind, across, 0.5, rise);
  part(s0, s1, wall, M(4), PALE, LAY.PLATE);
  part(s0 + 2, s1 - 2, M(-8.3), M(-6.5), BUFF, LAY.BRICK); part(s0 + 2, s1 - 2, wall, M(-8.3), hb('#8f9294'), LAY.OLD);
  part(s0 + 0.6, s1 - 0.6, M(-RED), M(RED), hb('#8c5443'), LAY.CLINKER, true); part(s0 + 0.6, s1 - 0.6, M(-0.11), M(0.11), sh(PALE, 1.04), LAY.PLATE);
  part(s0 + 6, s1 - 9, M(-2.97), M(-2.8), DRAINC, LAY.FLAT);
  for (const s of [s0 + 0.05, s1 - 0.5]) part(s, s + 0.45, M(-RED), M(RED), hb('#b8964a'), LAY.BRICK, true);   // the ribbed yellow strip at either end
  part(5.8, 20, M(4), 5.55, PALE, LAY.PLATE); part(116, 120.2, M(4), 5.55, PALE, LAY.PLATE); part(20, 116, M(4), 5.55, hb('#6e3a37'), LAY.HERRING); part(s0 + 6, s1 - 6, M(4) - 0.06, M(4) + 0.08, hb('#a9a69e'), LAY.PLATE);   // the parking strip and its flush kerb
  for (const s of M_TREE) part(s - 0.87, s + 0.87, M(-5.6), M(-3.8), hb('#25282b'), LAY.FLAT);
  for (const [s, d] of [[18, 1.9], [29.5, 1.9], [41, 1.8], [54.5, 1.6], [67.5, 1.5], [72.5, 1.5], [98, 1.4], [118.3, -1.2]]) { const p = soloAt(s, d); disc(p, 0.42, hb('#4a4643')); disc(p, 0.36, sh(PALE, 1.02)); }

  // west of Vienības iela: the cobbles level with the carriageway, the kerb, the raised walk to the houses or along the park
  const OLD = hb('#86827a'), TAR = hb('#767573'), KERB = hb('#a9a69e');
  for (const [parts, sg] of [[W_SOUTH, 1], [W_NORTH, -1]]) for (const [s0, s1] of parts) {
    const far = sg > 0 ? reach(west, () => 0, 1, 8.6, 11.6) : () => -W_PATH, D0 = sg * W_ROAD, D1 = sg * W_STRIP, T = 1.4, a = s0 + T, z = s1 - T;
    const y = s => WH * Math.max(0, Math.min(1, (s - s0) / T, (s1 - s) / T)), top = s => y(s) + 0.004, back = sg * 0.14;   // down to the ground at the crossings
    strip(west, a, z, D0, D1, hb('#7f786e'), LAY.FIELD, false, 1);
    for (const [s] of sg > 0 ? W_TREE : []) if (s > a + 1 && s < z - 1) { strip(west, s - 0.75, s + 0.75, 3.35, 4.85, sh(KERB, 0.9), LAY.FLAT, false, 1.5); strip(west, s - 0.67, s + 0.67, 3.43, 4.77, hb('#5d5247'), LAY.FLAT, false, 1.34); }   // the earth round a tree
    strip(west, s0, a, D0, far, sg > 0 ? OLD : TAR, sg > 0 ? LAY.OLD : LAY.FLAT, false, 0.35, y); strip(west, z, s1, D0, far, sg > 0 ? OLD : TAR, sg > 0 ? LAY.OLD : LAY.FLAT, false, 0.35, y);
    strip(west, a, z, D1, far, sg > 0 ? OLD : TAR, sg > 0 ? LAY.OLD : LAY.FLAT, false, 0.5, y);
    const edge = s => far(s) + sg * 0.3; { const n = Math.ceil((s1 - s0) / 0.5); let p = null; for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, l = west(s), q0 = off(l, far(s)), q1 = off(l, edge(s)), v = [b.vert(q0[0], y(s), q0[1], 0, 1, 0, sh(KERB, 0.95)), b.vert(q1[0], 0, q1[1], 0, 1, 0, sh(KERB, 0.8))]; for (const k of v) b.laid(k, 0, 0, LAY.FLAT); if (p) { b.triUp(p[0], p[1], v[1]); b.triUp(p[0], v[1], v[0]); } p = v; } }   // its far edge, sloping down where no house stands
    // the kerb: along the walk, and round both ends of the cobbles
    const kerb = (s2, s3, d, e) => { const n = Math.max(1, Math.round(Math.abs(s3 - s2) / 2)); for (let i = 0; i < n; i++) { const u0 = s2 + (s3 - s2) * i / n, u1 = s2 + (s3 - s2) * (i + 1) / n, l0 = west(u0), l1 = west(u1), A0 = off(l0, d), A1 = off(l1, d), B0 = off(l0, e), B1 = off(l1, e), nx = -Math.sign(e - d) * l0[3], nz = Math.sign(e - d) * l0[2];
      polyA(G, [[A0[0], 0, A0[1]], [A1[0], 0, A1[1]], [A1[0], top(u1), A1[1]], [A0[0], top(u0), A0[1]]], KERB, nx, 0, nz); polyA(G, [[A0[0], top(u0), A0[1]], [A1[0], top(u1), A1[1]], [B1[0], top(u1), B1[1]], [B0[0], top(u0), B0[1]]], sh(KERB, 1.04), 0, 1, 0); } };
    kerb(a, z, D1, D1 + back); kerb(s0, a, D0, D0 + back); kerb(z, s1, D0, D0 + back);
    for (const [s, w] of [[a, -1], [z, 1]]) { const l = west(s), m = west(s + w * 0.14), q = [off(l, D0), off(l, D1 + back), off(m, D1 + back), off(m, D0)]; prism(G, q, 0, WH + 0.004, KERB); }
    // the feet on it
    const slab = (u0, u1, d, h) => walkSlab([off(west(u0), d), off(west(u1), d), off(west(u1), far(u1)), off(west(u0), far(u0))].flat(), h);
    for (let s = a; s < z - 0.1; s += 4) slab(s, Math.min(z, s + 4), D1, WH);
    const slope = (u0, up) => { const l = west(u0); return (x, q) => WH * Math.max(0, Math.min(1, ((x - l[0]) * l[2] + (q - l[1]) * l[3]) * up / T)); };
    slab(s0, a, D0, slope(s0, 1)); slab(z, s1, D0, slope(s1, -1));
  }

  const g = b.mesh(M_PAVE); if (g) { g.renderOrder = -33.95; g.frustumCulled = false; g.receiveShadow = true; g.userData.clear = true; scene.add(g); }   // clear: the depth grid of the ground is lowered under it (startDepth, src/world/ground.js)
}

/* ---- what stands on the street ----
   A spot is a frame at a place of the plan: u along the street towards the station, v away from its middle. */
const frameAt = (p, l, g) => ({ x: p[0], z: p[1], ux: l[2], uz: l[3], vx: g * l[3], vz: -g * l[2] });
const spot = (s, d) => frameAt(at(s, d), mid(s), Math.sign(d) || 1), soloSpot = (s, d) => frameAt(soloAt(s, d), solo(s), Math.sign(d) || 1);
const to = (o, u, v) => [o.x + o.ux * u + o.vx * v, o.z + o.uz * u + o.vz * v];
// a block between corners given as [x, z] round its foot
function prism(G, q, y0, y1, col, top = true) {
  const cx = (q[0][0] + q[2][0]) / 2, cz = (q[0][1] + q[2][1]) / 2, was = G.stuff, far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]); G.stuff = was || stuffOf(col, far(q[0], q[1]), far(q[1], q[2]), y1 - y0);
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; let nx = dz / l, nz = -dx / l; if (nx * ((a[0] + b[0]) / 2 - cx) + nz * ((a[1] + b[1]) / 2 - cz) < 0) { nx = -nx; nz = -nz; }
    polyA(G, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], sh(col, i & 1 ? 0.94 : 1), nx, 0, nz); }
  if (top) polyA(G, q.map(p => [p[0], y1, p[1]]), sh(col, 1.05), 0, 1, 0);
  G.stuff = was;
}
const block = (G, o, u0, u1, v0, v1, y0, y1, col) => prism(G, [to(o, u0, v0), to(o, u1, v0), to(o, u1, v1), to(o, u0, v1)], y0, y1, col);
// a top one steps onto
const stand = (o, u0, u1, v0, v1, h) => walkSlab([to(o, u0, v0), to(o, u1, v0), to(o, u1, v1), to(o, u0, v1)].flat(), h);
// a body up to the height h: no way through it, a jump gets onto it, a shot goes over it
function solid(a, b, r, h) { const k = COL.s.length / 6; COL.add(a[0], a[1], b[0] + 0.01, b[1], r, 0); wallTopSet(k, k + 1, terrainH((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) + h); }

// a tuft of narrow leaves with two flowers over it, at (x, z) from the height y
function tuft(G, x, z, y, h, k, blossom) {
  const a0 = rnd(k, 41) * 6.28, leaf = sh(hb('#4b6a2c'), 0.75 + 0.45 * rnd(k, 47)), P = (a, q, t) => [x + Math.cos(a) * q, y + t, z + Math.sin(a) * q];
  for (let i = 0; i < 5; i++) { const a = a0 + i * 1.257, w = 0.5, q = 0.13 + 0.07 * rnd(k + i, 43); polyA(G, [P(a - w, q * 0.5, 0), P(a + w, q * 0.5, 0), P(a + w * 0.6, q, h * 0.6), P(a, q * 1.5, h * 0.8), P(a - w * 0.6, q, h * 0.6)], sh(leaf, i & 1 ? 0.88 : 1.06), Math.cos(a) * 0.5, 0.85, Math.sin(a) * 0.5); }
  if (blossom) for (let i = 0; i < 2; i++) {
    const a = a0 + 0.6 + i * 3, c = P(a, 0.05, h * (0.95 + 0.15 * i)), r = 0.045 + 0.02 * rnd(k + i, 53), ring = q => [0, 1, 2, 3, 4, 5].map(n => { const b = n * 1.047 + a0; return [c[0] + Math.cos(b) * q, c[1] - (q === r ? 0.018 : 0), c[2] + Math.sin(b) * q]; });
    const out = ring(r), top = ring(r * 0.4); for (let n = 0; n < 6; n++) { const m = (n + 1) % 6; polyA(G, [out[n], out[m], top[m], top[n]], sh(blossom, n & 1 ? 0.86 : 1.1), Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3); }
    polyA(G, top, sh(blossom, 0.6), 0, 1, 0);
  }
}
const GREEN = hb('#39471f'), BLOOM = ['#b3261c', '#c8501d', '#d08a1f', '#a92a3a'].map(hb);

// a raised bed: walls of dark granite under a pale coping, red mulch or flowers within
function bed(G, [s0, s1, a, e, , flowers]) {
  const g = Math.sign(a), WALL = hb('#66645f'), COPE = hb('#b4b2ac'), P = (s, d) => at(s, g * d), n = Math.abs(a), f = Math.abs(e), w = 0.26, H = BED_H - 0.07;
  const Q = (u0, u1, v0, v1) => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
  G.stuff = STUFF.granite;
  for (const [u0, u1, v0, v1] of [[s0, s1, n, n + w], [s0, s1, f - w, f], [s0, s0 + w, n + w, f - w], [s1 - w, s1, n + w, f - w]]) { prism(G, Q(u0, u1, v0, v1), 0, H, WALL, false); prism(G, Q(u0 === s0 ? u0 - 0.03 : u0, u1 === s1 ? u1 + 0.03 : u1, v0 === n ? v0 - 0.03 : v0, v1 === f ? v1 + 0.03 : v1), H, BED_H, COPE); }
  G.stuff = STUFF.stone;
  const mi = (s0 + s1) / 2, half = x => (flowers === 3 || (flowers === 1 && x < mi) || (flowers === 2 && x > mi));
  const lay = (u0, u1, col) => polyA(G, Q(u0, u1, n + w, f - w).map(p => [p[0], H - 0.02, p[1]]), col, 0, 1, 0), MULCH = hb('#5c2c22'), SOIL = GREEN;
  if (!flowers || flowers === 3) lay(s0 + w, s1 - w, flowers ? SOIL : MULCH); else { lay(s0 + w, mi, flowers === 1 ? SOIL : MULCH); lay(mi, s1 - w, flowers === 2 ? SOIL : MULCH); }
  let k = Math.round(s0 * 7); if (flowers) for (let u = s0 + 0.45; u < s1 - 0.4; u += 0.3) if (half(u)) for (let v = n + 0.45; v < f - 0.4; v += 0.3) { const p = P(u + 0.2 * rnd(k, 3) - 0.1, v + 0.2 * rnd(k, 5) - 0.1); tuft(G, p[0], p[1], H - 0.03, 0.26 + 0.14 * rnd(k, 7), k, rnd(k, 9) < 0.7 ? BLOOM[Math.floor(rnd(k, 11) * 2.99)] : null); k++; }
  walkSlab(Q(s0, s1, n, f).flat(), BED_H);
}

// the cage round a young trunk: six bars and three hoops
function cage(G, p) {
  const C = hb('#3d403f'), P = (a, y) => [p[0] + Math.cos(a) * 0.24, y, p[1] + Math.sin(a) * 0.24];
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; lmBar(G, P(a, 0), P(a, 1.9), 0.018, C); for (const y of [0.35, 1.1, 1.85]) lmBar(G, P(a, y), P(a + Math.PI / 3, y), 0.022, C); }
}
// three stakes round a tree of 2020
function stakes(G, p) { const W = hb('#a5814f'); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, x = p[0] + Math.cos(a) * 0.32, z = p[1] + Math.sin(a) * 0.32, a1 = a + 2.094; lmBar(G, [x, 0, z], [x, 1.9, z], 0.06, W); lmBar(G, [x, 1.75, z], [p[0] + Math.cos(a1) * 0.32, 1.75, p[1] + Math.sin(a1) * 0.32], 0.04, W); } }

// the lamp of the pedestrian part: a grey post with a crook and a bowl hanging from it, over the walk's edge
function lamp(p, m) {
  const C = hb('#a3a8a8'), l = Math.hypot(m[0] - p[0], m[1] - p[1]) || 1, ax = (m[0] - p[0]) / l, az = (m[1] - p[1]) / l;
  standPost(p[0], p[1], { kind: 'park', h: LAMP_H + 0.4, r: 0.1 }, ({ plain: G, globe }) => {
    lmLathe(G, p[0], p[1], 0, [[0.16, 0], [0.16, 0.1], [0.085, 0.14], [0.08, 1.1], [0.06, 1.16], [0.045, LAMP_H]], 8, C);
    let q = null; for (let i = 0; i <= 6; i++) { const a = Math.PI * (1 - i / 6), r = ARM / 2, u = r + Math.cos(a) * r, n = [p[0] + ax * u, LAMP_H + Math.sin(a) * r, p[1] + az * u]; if (q) lmBar(G, q, n, 0.055, C); q = n; }
    lmBar(G, [p[0], LAMP_H - 0.5, p[1]], [p[0] + ax * 0.3, LAMP_H + 0.28, p[1] + az * 0.3], 0.03, C);
    const x = p[0] + ax * ARM, z = p[1] + az * ARM;
    lmLathe(G, x, z, LAMP_H - 0.36, [[0.31, 0], [0.3, 0.1], [0.2, 0.24], [0.06, 0.33], [0.04, 0.42]], 10, C);
    lmLathe(globe, x, z, LAMP_H - 0.36, [[0.0, -0.16], [0.17, -0.11], [0.28, 0]], 10, hb('#f2efe6'));
    addLight(x, LAMP_H - 0.5, z, 1);
  });
}
// by "Solo": a slim black post with a flat head
function darkLamp(p, m) {
  const C = hb('#2c2f32'), l = Math.hypot(m[0] - p[0], m[1] - p[1]) || 1, ax = (m[0] - p[0]) / l, az = (m[1] - p[1]) / l, x = p[0] + ax * 0.55, z = p[1] + az * 0.55;
  standPost(p[0], p[1], { kind: 'park', h: 5.1, r: 0.09 }, ({ plain: G, globe }) => {
    lmLathe(G, p[0], p[1], 0, [[0.09, 0], [0.09, 0.9], [0.06, 0.94], [0.05, 5.1]], 8, C); lmBar(G, [p[0], 5.02, p[1]], [x, 5.06, z], 0.05, C);
    lmLathe(G, x, z, 4.95, [[0.26, 0], [0.25, 0.07], [0.05, 0.16]], 10, C); lmLathe(globe, x, z, 4.95, [[0, -0.02], [0.22, 0]], 10, hb('#f2efe6'));
    addLight(x, 4.9, z, 1);
  });
}

// a bench of brown planks on black iron, its back to the house
function streetBench(o) {
  bench(o.x, o.z, Math.atan2(-o.vx, o.vz), { length: 1.9, wood: '#804632' });
  stand(o, -0.95, 0.95, -0.24, 0.26, 0.4);
}
function bin(G, o) { const C = hb('#2f3438'); block(G, o, -0.2, 0.2, -0.2, 0.2, 0.06, 0.78, C); block(G, o, -0.24, 0.24, -0.24, 0.24, 0.84, 0.9, sh(C, 1.2)); for (const u of [-0.17, 0.17]) block(G, o, u - 0.02, u + 0.02, -0.16, 0.16, 0.78, 0.84, C); }
// a round bowl of flowers
function bowl(G, p, s) {
  lmLathe(G, p[0], p[1], 0, [[0.42, 0], [0.5, 0.06], [0.86, 0.36], [0.95, 0.52], [0.9, 0.55], [0.84, 0.48]], 14, hb('#aab0b0')); lmLathe(G, p[0], p[1], 0, [[0.86, 0.5], [0.5, 0.58], [0, 0.62]], 14, GREEN);
  let k = Math.round(s * 13); for (let r = 0.12; r < 0.85; r += 0.2) { const n = Math.max(3, Math.round(r * 18)); for (let i = 0; i < n; i++, k++) { const a = 2 * Math.PI * (i + rnd(k, 3)) / n; tuft(G, p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, 0.5 + 0.16 * (1 - r * r), 0.3, k, rnd(k, 9) < 0.55 ? BLOOM[Math.floor(rnd(k, 11) * 3.99)] : null); } }
}
// a tall grey box of flowers
function flowerBox(G, o, s) {
  const C = hb('#75777a'); block(G, o, -0.45, 0.45, -0.45, 0.45, 0, 1, C);
  for (const u of [-0.15, 0.15]) block(G, o, u - 0.008, u + 0.008, -0.455, 0.455, 0, 1.001, sh(C, 0.75));
  block(G, o, -0.4, 0.4, -0.4, 0.4, 0.98, 1.03, GREEN); let k = Math.round(s * 31); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++, k++) { const p = to(o, -0.36 + i * 0.144, -0.36 + j * 0.144); tuft(G, p[0], p[1], 0.99, 0.14 + 0.16 * rnd(k, 7), k, rnd(k, 9) < 0.5 ? BLOOM[Math.floor(rnd(k, 11) * 3.99)] : null); }
}
// a hoop for bicycles from a to b
function rack(G, a, b) { const C = hb('#26292c'); lmBar(G, [a[0], 0, a[1]], [a[0], 0.8, a[1]], 0.05, C); lmBar(G, [b[0], 0, b[1]], [b[0], 0.8, b[1]], 0.05, C); lmBar(G, [a[0], 0.8, a[1]], [b[0], 0.8, b[1]], 0.05, C); }

// the two canals before the station: three basins each, a step lower one after another, the water between granite walls
function canals(G) {
  const WALL = hb('#5f5c58'), COPE = hb('#bab7af'), w = CANAL_WALL, wp = [], wi = [];
  for (const [s0, s1, a, e] of CANAL) {
    const g = Math.sign(a), n = Math.abs(a), f = Math.abs(e), P = (s, d) => at(s, g * d), Q = (u0, u1, v0, v1) => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], N = 3, L = (s1 - s0) / N;
    for (let i = 0; i < N; i++) {
      const a0 = s0 + i * L, a1 = a0 + L, h = 0.62 - i * 0.11, y = h - 0.24;
      for (const [u0, u1, v0, v1] of [[a0, a1, n, n + w], [a0, a1, f - w, f], [a0, a0 + w, n + w, f - w], ...(i === N - 1 ? [[a1 - w, a1, n + w, f - w]] : [])]) { prism(G, Q(u0, u1, v0, v1), 0, h - 0.07, WALL, false); prism(G, Q(u0, u1, v0 === n ? v0 - 0.03 : v0, v1 === f ? v1 + 0.03 : v1), h - 0.07, h, COPE); }
      const k = wp.length / 3; for (const p of Q(a0 + w, a1, n + w, f - w)) wp.push(p[0], y, p[1]); wi.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(wp.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); m.setIndex(wi);
  const o = new THREE.Mesh(m, std({ color: 0x2f2f1c, roughness: 0.08, metalness: 0, side: THREE.DoubleSide }, 'lm-rg-water')); o.receiveShadow = true; o.frustumCulled = false; scene.add(o);
}

export { lmRigas };

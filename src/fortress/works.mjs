import { area2, bboxOf as bbox, obb, pip } from '../buildings/warehouses.mjs';
import { SegGrid } from '../core/seg-grid.mjs';
import { lmL, lmW } from '../landmarks/frame.mjs';
import { FORT_CIRCLE } from './fort-circle.mjs';
import { fortBldHulls, fortNearBld } from './houses.mjs';
import { KON, konCore, konPoint, konWingPts } from './konstantin.mjs';

/* ---- the earthworks of the fortress: their heights, their walls and their gates ----
   The page draws them (ground.js, gates.js) and walks on them (fortGround in ground-height.js), the server stands its
   bots on them and leads them round the walls (server/world.mjs): both read them here, so nobody online sinks into a
   rampart or hangs over a moat. What the works are made of is told in index.js. */
const FH = { moat: -4.0, cap: 1.6, crest: 5.2, terre: 4.2, bank: 3.6, berm: 2.5, floor: 0.15 };
const inFort = (x, z, m = 0) => { const dx = x - FORT_CIRCLE.cx, dz = z - FORT_CIRCLE.cz, r = FORT_CIRCLE.R + m; return dx * dx + dz * dz < r * r; };
const fss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const inBB = (bb, x, z) => x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3];
/* gates: the passage of each runs along u from the field (u < 0) into the town (u > 0); a = half its length,
   b = half the width of the gate block across it. Recognised by the centre of the OSM tunnel outline.
   pw: half the width of the passage itself. */
const FORT_GATE_KEYS = [['nik', -2754.9, -115.2, 1], ['mih', -2552.7, -97.3, 0], ['ale', -2468.4, -484.5, 0], ['pst', -2505.7, -114.9, 0], ['pst', -2419.6, -180.4, 0], ['pst', -2401.0, -272.8, 0]];
const PASS = { nik: 2.25, mih: 2.0, ale: 2.1, pst: 1.5 };
function gatesOf(FT) {
  const FG = [];
  for (const [, ring] of FT.tunnels) {
    const o = obb(ring); if (!o) continue;
    const k = FORT_GATE_KEYS.find(q => Math.hypot(q[1] - o.cx, q[2] - o.cz) < 6); if (!k) continue;
    let ux = o.ux, uz = o.uz, a = o.a, b = o.b;
    if (k[3]) { ux = -o.uz; uz = o.ux; a = o.b; b = o.a; }          // the Nicholas gate is crossed along its short side
    if ((FORT_CIRCLE.cx - o.cx) * ux + (FORT_CIRCLE.cz - o.cz) * uz < 0) { ux = -ux; uz = -uz; }
    // a2: the town end of the passage. Behind the outer gate block of the Nicholas gate stands the gate house
    // (Nikolaja iela 3A, a building with a passage in OSM); its façade to the town is 14.8 m from the tunnel's axis
    const g = { kind: k[0], f: [o.cx, o.cz, ux, uz], a, a2: k[0] === 'nik' ? 14.8 : a, b, pw: PASS[k[0]], cuts: [], ways: [], W: k[0] === 'nik' ? 13 : k[0] === 'mih' ? 5.8 : k[0] === 'ale' ? 5.6 : Math.min(b + 0.7, 4.5) };
    // flat ground cut through the rampart [u0, u1, half width at u0, at u1] and causeways across the moat
    if (g.kind === 'nik') g.cuts.push([g.a2, g.a2 + 10, 7.8, 9]);
    if (g.kind === 'mih') { g.cuts.push([a, a + 8, 19, 19]); g.ways.push([-a - 32, -a, 3.5]); }
    if (g.kind === 'ale') { g.cuts.push([a, a + 10, 6, 8]); g.ways.push([-a - 34, -a, 4.5]); }
    if (g.kind === 'pst') { g.cuts.push([a, a + 6, 3, 3]); g.ways.push([-a - 26, -a, 2.5]); }
    FG.push(g);
  }
  return FG;
}
// cadastre or OSM buildings standing for a gate are replaced by the gate models
function dropsOf(gates, ring, bb) {
  const cx = (bb[0] + bb[2]) / 2, cz = (bb[1] + bb[3]) / 2; if (!inFort(cx, cz)) return false;
  if (konCore(cx, cz)) return true;   // the walls of the Konstantin gate (two buildings named Konstantīna vārti in OSM)
  // most of its corners on or by a modelled building (the outline of a U has its centre in the courtyard)
  const n = ring.length >> 1; let k = 0; for (let i = 0; i < n; i++) if (fortNearBld(ring[2 * i], ring[2 * i + 1], 2.5)) k++; if (k >= n * 0.6) return true;
  for (const g of gates) { const [u, v] = lmL(g.f, cx, cz); if (u > -g.a - 2 && u < g.a2 + 2 && Math.abs(v) < g.b + 2) return true; }
  return false;
}

/* ---- the height of the ground at a point (used for the mesh, the walls, trees and walking) ---- */
const FS = { segs: [], SEG: null, DSEG: null, RSEG: null, BSEG: null, rings: [], moats: [], bridge: null, gates: [] };
/* FT: window.FORTRESS (fortress.js); rings: the outlines of the houses drawn in the fortress; roads: { pts, w } of the
   streets a car drives (line classes 0–4) */
function fortPrep(FT, rings, roads, gates) {
  Object.assign(FS, { segs: [], rings: [], moats: [], bridge: null, gates });
  const SEG = new SegGrid(16), DSEG = new SegGrid(16), RSEG = new SegGrid(20), segs = FS.segs, lines = [];
  // segs: [x1, z1, x2, z2, kind, line, start is a free end, end is a free end]
  const addLine = (p, kind, open) => { const n = p.length >> 1, line = lines.length; lines.push(p); for (let i = 0; i < n - 1; i++) {
    const x1 = p[2 * i], z1 = p[2 * i + 1], x2 = p[2 * i + 2], z2 = p[2 * i + 3]; if (Math.hypot(x2 - x1, z2 - z1) < 0.05 || !inFort((x1 + x2) / 2, (z1 + z2) / 2)) continue;
    SEG.add(x1, z1, x2, z2, kind, segs.length); segs.push([x1, z1, x2, z2, kind, line, open && i === 0, open && i === n - 2]); } };
  // closed walls under 100 m² are plinths and casemate entrances, not raised works
  for (const [, , p] of FT.rings) { if (Math.abs(area2(p)) < 100) continue; addLine(p, 0, false); const bb = bbox(p); if (inFort((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2)) FS.rings.push({ r: p, bb }); }
  addLine(FT.main, 0, true); for (const p of FT.walls) addLine(p, 0, true);
  for (const [, p] of FT.banks) { let ok = true; for (let i = 0; i < p.length; i += 2) if (!inFort(p[i], p[i + 1], 60)) { ok = false; break; } if (ok) addLine(p, 1, true); }
  // an open end is free unless another line has a vertex within 3 m of it
  for (const s of segs) for (const e of [0, 1]) if (s[6 + e]) { const x = s[2 * e], z = s[2 * e + 1];
    SEG.near(x, z, 3, id => { if (segs[SEG.s[id * 6 + 5]][5] !== s[5]) s[6 + e] = false; }); }
  FS.main = FT.main; FS.mainBB = bbox(FT.main);
  for (const p of FT.ditches) { const n = p.length >> 1; for (let i = 0; i < n - 1; i++) if (inFort(p[2 * i], p[2 * i + 1], 30)) DSEG.add(p[2 * i], p[2 * i + 1], p[2 * i + 2], p[2 * i + 3], 0, 0); }
  for (const [k, p] of FT.moats) { const bb = bbox(p); if (inFort((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2, 40)) FS.moats.push({ k, r: p, bb }); }
  for (const l of roads) { const p = l.pts, n = p.length >> 1;
    for (let i = 0; i < n - 1; i++) if (inFort(p[2 * i], p[2 * i + 1], 40)) RSEG.add(p[2 * i], p[2 * i + 1], p[2 * i + 2], p[2 * i + 3], l.w / 2, 0); }
  for (const [m, p] of FT.bridges) if (m === 'wood') FS.bridge = p;
  // buildings keep the town level around them: houses, sheds and garages built into the ramparts or the moats stand in cuts
  const BSEG = new SegGrid(16);
  FS.brings = rings.concat(fortBldHulls().map(h => h.r));
  FS.brings.forEach((r, id) => { const bb = bbox(r); if (!inFort((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2, 20)) return; const n = r.length >> 1;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; BSEG.add(r[2 * i], r[2 * i + 1], r[2 * j], r[2 * j + 1], id, 0); } });
  Object.assign(FS, { SEG, DSEG, RSEG, BSEG });
}
// h: visible ground; w: where one walks; b: bits 1 raised, 2 moat, 4 wet moat, 8 gate block, 16 berm behind a wall, 32 cut or road
function fortPoint(x, z) {
  const o = { h: 0, w: 0, b: 0 }; if (!FS.SEG || !inFort(x, z, 30)) return o;
  // the nearest wall or bank, and the nearest one that does not end in a free end right there: beyond the free end of
  // a wall the side of its line says little, so the other one is taken when it raises the ground higher
  let best = 1e9, bid = -1, bx = 0, bz = 0, bestI = 1e9, bidI = -1;
  const atEnd = (s, px, pz) => (s[6] && px === s[0] && pz === s[1]) || (s[7] && px === s[2] && pz === s[3]);
  FS.SEG.near(x, z, 32, (id, d, px, pz) => { if (d < best) { best = d; bid = id; bx = px; bz = pz; }
    if (d < bestI && !atEnd(FS.segs[FS.SEG.s[id * 6 + 5]], px, pz)) { bestI = d; bidI = id; } });
  let raised = false, kind = -1, d = best, endF = 1;
  const judge = (id, dd, end) => {
    const s = FS.segs[FS.SEG.s[id * 6 + 5]], r = (s[2] - s[0]) * (z - s[1]) - (s[3] - s[1]) * (x - s[0]) < 0; let e = 1;
    // beyond the free end of a wall or bank the raised ground rounds off instead of running on as a half disc
    if (r && end) e = 1 - fss((dd - 1) / 9);
    // far from any wall, outside the works, the raised ground falls away instead of ending in a cliff
    if (r && s[4] === 0 && dd > 22 && !(inBB(FS.mainBB, x, z) && pip(x, z, FS.main)) && !FS.rings.some(q => inBB(q.bb, x, z) && pip(x, z, q.r))) e = Math.min(e, 1 - fss((dd - 22) / 9));
    return { r, kind: s[4], d: dd, e: r ? e : 0 };
  };
  if (bid >= 0) {
    let J = judge(bid, best, atEnd(FS.segs[FS.SEG.s[bid * 6 + 5]], bx, bz));
    if (J.e < 1 && bidI >= 0 && bidI !== bid) { const J2 = judge(bidI, bestI, false); if (J2.e > J.e) J = J2; }
    raised = J.r; kind = J.kind; d = J.d; endF = J.r ? J.e : 1;
  }
  else for (const r of FS.rings) if (inBB(r.bb, x, z) && pip(x, z, r.r)) { raised = true; kind = 0; d = 30; break; }
  let mt = 0; for (const m of FS.moats) if (inBB(m.bb, x, z) && pip(x, z, m.r)) { mt = m.k; break; }
  let dd = 1e9; FS.DSEG.near(x, z, 24, (id, dist) => { if (dist < dd) dd = dist; });
  const moatF = mt ? 1 : 1 - fss((dd - 16) / 8), base = FH.moat * moatF;
  let h, w;
  if (raised) {
    if (kind === 0) h = d < FH.berm ? FH.cap : d < 7.5 ? FH.cap + (FH.crest - FH.cap) * fss((d - FH.berm) / 5) : d < 8.5 ? FH.crest : d < 11.5 ? FH.crest - (FH.crest - FH.terre) * fss((d - 8.5) / 3) : FH.terre;
    else h = d < 22 ? FH.bank : FH.bank + (base - FH.bank) * fss((d - 22) / 8);
    h = base + (h - base) * endF; w = h; if (endF >= 0.5) o.b |= 1;
    if (kind === 0 && d < FH.berm && endF === 1) { h = base; o.b |= 16; }       // the ground steps down behind the wall; the coping covers the gap
  } else { h = kind === 1 && d < 8 ? FH.bank + (base - FH.bank) * fss(d / 8) : base; w = h; }
  if (moatF > 0.5 && !(o.b & 1)) o.b |= 2; if (mt === 1 && !(o.b & 1)) o.b |= 4;
  // roads keep their level, with earth slopes up the ramparts and down into the moats
  let rd = 1e9; FS.RSEG.near(x, z, 14, (id, dist) => { const e = dist - FS.RSEG.s[id * 6 + 4]; if (e < rd) rd = e; });
  let inB = false; FS.BSEG.near(x, z, 12, (id, dist) => { if (dist + 1 < rd) rd = dist + 1; if (!inB && pip(x, z, FS.brings[FS.BSEG.s[id * 6 + 4]])) inB = true; });
  if (inB) rd = 0;
  // gates: the block over the passage, the flat cut on the town side, causeways across the moat
  for (const g of FS.gates) {
    const [u, v] = lmL(g.f, x, z); if (u < -80 || u > 60 || Math.abs(v) > 40) continue;
    if (u > -g.a - 0.6 && u < g.a2 + 0.6 && Math.abs(v) < g.b + 0.6) { o.b |= 8; h = 0; w = FH.floor; }
    for (const [u0, u1, w0, w1] of g.cuts) { const t = (u - u0) / (u1 - u0), hw = w0 + (w1 - w0) * Math.max(0, Math.min(1, t)) + 2; if (u > u0 - 0.6 && u < u1 && Math.abs(v) < hw) { h = 0; w = 0; o.b |= 32; o.b &= ~(1 | 2 | 16); } }
    for (const [u0, u1, hw] of g.ways) { const du = u < u0 ? u0 - u : u > u1 ? u - u1 : 0, e = Math.hypot(du, Math.max(0, Math.abs(v) - hw)); if (e < rd) rd = e; }
    // the earth behind the curved wing walls of the Michael gate falls with their tops
    if (g.kind === 'mih' && u < g.a - 0.6 && u > g.a - 30 && Math.abs(v) > g.b + 0.6 && Math.abs(v) < 21) {
      const t = Math.min(1, Math.max(0, (Math.abs(v) - 5) / 14)), top = fortWingTop(t) - 0.15 + (g.a - 0.6 - u) * 0.7; if (h > top) h = w = top;
    }
  }
  if (rd < 2.5) { h = 0; w = 0; o.b |= 32; o.b &= ~(2 | 4 | 16); }
  else if (rd < 10.5 && !(o.b & 8)) { const lim = (rd - 2.5) * 0.9; h = Math.max(-lim, Math.min(lim, h)); w = Math.max(-lim, Math.min(lim, w)); }
  if (FS.bridge && pip(x, z, FS.bridge)) w = FH.floor;
  [h, w] = konPoint(x, z, o, h, w);   // the walls of the Konstantin gate and the earth they hold
  o.h = h; o.w = w; return o;
}
const fortWingTop = t => 1.0 + 6.6 * Math.sqrt(Math.max(0, 1 - t * t));
// what is walked on at a point, over the level of the town
const fortWalk = (x, z) => FS.SEG && inFort(x, z, 30) ? fortPoint(x, z).w : 0;

/* The fieldstone retaining walls in pieces of 4 m at most (1 m by a gate, whose façade they stop at): the ends P and Q,
   how far along its line (a, b) of length L, the unit vector (lx, lz) to the high side, the foot y0 and the top y1;
   stop: too high to step up, a body goes round it. */
function fortWallPieces() {
  const gates = FS.gates, out = [];
  const near = (x, z) => { for (const g of gates) { const [u, v] = lmL(g.f, x, z); if (u > -g.a - 40 && u < (g.kind === 'nik' ? -g.a + 3 : g.a2 + 2) && Math.abs(v) < Math.max(g.W, g.b + 0.6) - 0.3) return true; } return false; },
    byGate = (x, z) => gates.some(g => Math.hypot(x - g.f[0], z - g.f[1]) < 70);
  let s0 = 0;
  for (const [x1, z1, x2, z2, kind] of FS.segs) {
    if (kind !== 0) continue;
    const L = Math.hypot(x2 - x1, z2 - z1), tx = (x2 - x1) / L, tz = (z2 - z1) / L, lx = tz, lz = -tx;
    const pieces = Math.max(1, Math.ceil(L / (byGate(x1, z1) || byGate(x2, z2) ? 1 : 4)));
    for (let k = 0; k < pieces; k++) {
      const a = k * L / pieces, b = (k + 1) * L / pieces, mx = x1 + tx * (a + b) / 2, mz = z1 + tz * (a + b) / 2;
      const lo = fortPoint(mx - lx * 1.3, mz - lz * 1.3), hi = fortPoint(mx + lx * 1.3, mz + lz * 1.3), tr = (hi.b & 16) !== 0;
      if (near(mx, mz) || konCore(mx, mz) || (!tr && (!(hi.b & 1) || (lo.b & 1) || (lo.b & 32) || (hi.b & 32)))) continue;
      const y0 = Math.min(lo.h, lo.w, hi.h) - 0.4, y1 = FH.cap + 0.25; if (!tr && y1 - y0 < 1.2) continue;
      out.push({ P: [x1 + tx * a, z1 + tz * a], Q: [x1 + tx * b, z1 + tz * b], a: s0 + a, b: s0 + b, lx, lz, y0, y1, stop: y1 - lo.w > 1.4 });
    }
    s0 += L;
  }
  return out;
}
/* what stops a body at the works: [x1, z1, x2, z2, half its thickness]. The retaining walls; of a gate the sides of its
   passage, its façades beside it, the rails of the wooden bridge, the wings of the Michael gate; what is left of the
   Konstantin gate */
const wallStop = w => [w.P[0] - w.lx * 0.1, w.P[1] - w.lz * 0.1, w.Q[0] - w.lx * 0.1, w.Q[1] - w.lz * 0.1, 0.25];
const NIK_RAIL = 3.7;   // half the width of the wooden bridge
// where the wooden bridge of the Nicholas gate ends in the field (u in the frame of the gate)
const bridgeEnd = g => { if (!FS.bridge) return -g.a - 50; let u = 0; for (let i = 0; i < FS.bridge.length; i += 2) u = Math.min(u, lmL(g.f, FS.bridge[i], FS.bridge[i + 1])[0]); return u; };
function gateStops() {
  const out = [], add = (f, u0, v0, u1, v1, r) => out.push([...lmW(f, u0, v0), ...lmW(f, u1, v1), r]);
  for (const { kind, f, a, a2, pw, W } of FS.gates) for (const s of [-1, 1]) {
    const front = (u, in_, out_) => add(f, u, s * in_, u, s * out_, 0.2);   // a façade beside the passage
    add(f, -a, s * (pw - 0.05), a2, s * (pw - 0.05), 0.1);
    if (kind === 'nik') { front(-a - 0.2, pw, 13); front(a2 + 0.2, pw, 10); add(f, -a, s * NIK_RAIL, bridgeEnd({ f, a }), s * NIK_RAIL, 0.15); }
    else if (kind === 'mih') { front(-a, 2.3, 5); front(a, 2.3, 5); add(f, a + 0.15, s * 5, a + 0.15, s * 19, 0.2); }
    else { front(-a, pw, W); front(a, pw, W); }
  }
  for (const P of KON.sides) {
    const { sg } = P, f = KON.f; add(f, P.u0, sg * KON.pw, P.u1, sg * KON.pw, 0.2);
    for (const [ue, end] of [[P.u0 - 0.15, P.endO], [P.u1 + 0.15, P.endI]]) add(f, ue, sg * KON.pw, ue, sg * end, 0.2);
    const wp = konWingPts(P);
    for (let i = 0; i < wp.length - 1; i++) { const [ua, sa] = wp[i], [ub, sb] = wp[i + 1], l = Math.hypot(ub - ua, sb - sa), nu = -(sb - sa) / l, ns = (ub - ua) / l; add(f, ua - nu * 0.6, sg * (sa - ns * 0.6), ub - nu * 0.6, sg * (sb - ns * 0.6), 0.2); }
  }
  return out;
}
// a point within the block of a gate, beside its passage: earth and masonry, though the ground there reads as its floor
const inGateBlock = (x, z) => FS.gates.some(g => { const [u, v] = lmL(g.f, x, z), s = Math.abs(v); return u > -g.a && u < g.a2 && s > g.pw && s < g.b + 0.6; });
/* the ways through the gates for the routes of the bots, whose cells of 4 m are too coarse for a passage: points along the
   axis with its direction, from the far end of the causeway or the bridge over the moat into the town */
function gateWays() {
  const out = [], line = (f, u0, u1, w) => { const n = Math.ceil((u1 - u0) / 7); for (let k = 0; k <= n; k++) { const [x, z] = lmW(f, u0 + (u1 - u0) * k / n, 0); out.push({ x, z, nx: f[2], nz: f[3], w }); } };
  for (const g of FS.gates) line(g.f, g.kind === 'nik' ? bridgeEnd(g) : g.ways[0][0], g.a2 + 5, 2 * g.pw);
  line(KON.f, KON.sides[0].u0 - 5, KON.sides[0].u1 + 5, 2 * KON.pw);
  return out;
}

export { FH, FS, NIK_RAIL, bridgeEnd, dropsOf, fortPoint, fortPrep, fortWalk, fortWallPieces, fortWingTop, fss, gateStops, gateWays, gatesOf, inBB, inFort, inGateBlock, wallStop };

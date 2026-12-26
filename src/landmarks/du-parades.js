import { flatPlain, vband } from '../buildings/walls.js';
import { polyA } from '../core/geometry.js';
import { STATE } from '../core/state.js';
import { area2, hb, offsetRing, reversed, sh } from '../core/util.js';
import { TERR, terrainH } from '../world/terrain.js';
import { LMF, LMWHITE, lmW } from './core.js';
import { litOp } from './du-in.js';
import { ATTIC, DOME, ENT, GYM, HALL, HALLS, LIFTS, LOW, P1_FLOOR as FLOOR, POSTS, RECESS, SERVICE, STRIP, TH, TOP, TOWER_H, TOWER_V, TV, WING, parades } from './du-parades-plan.mjs';
import { lmBar, lmBoxW, lmLathe, lmWF, lmWall } from './helpers.js';
import { LMT } from './tiles.js';
import { lmSign } from './unity-house.js';
import { lmFlag } from './university.js';

/* ---- The new building of the university, Parādes iela 1 (1980s, its facades renewed) by the Dubrovin park ----
   The outside after its plan (du-parades-plan.mjs): white rendered wings of four storeys with a window every 3 m, a ledge and
   a pale attic under the flat roof; the slanting ends of both wings, the assembly hall, the lecture halls and the gym
   clad in anthracite panels; the low white front of the lobby with the library over the columns of the entrance; the
   dome of the observatory. Photographs: Mapillary, du.lv. Every window and door is cut through the walls: near the eye the
   glass of the plan stands in it and the rooms behind (du-in.js), from farther than OPEN_R a painted pane (K.far). */
const Y = y => y + FLOOR, WHITE = hb('#e9e9e4'), DARK = hb('#4b5055'), PLINTH = hb('#5b5f62'), SILL = hb('#53585c'), CAP = hb('#4a4e52'), ATTIC_C = hb('#c9cdce'), ROOF = hb('#6c6f71'), FELT = hb('#77797a'), STEEL = hb('#a4a9ab'), CONC = hb('#aaa79e'), BAY = hb('#f0f0ec');
const DEEP = 0.14;   // the glass behind the face of the wall, as in the plan

// the outer walls of a plan of the university with their openings; look(w): how a wall is drawn; far(w, o): the painted tile
function planWalls(K, P, FL, look, far, each = null) {
  for (const w of P.plan) {
    if (!w.ext) continue; const st = look(w); if (!st) continue; const at = s => [w.A[0] + w.ux * s, w.A[1] + w.uz * s], A = at(0), B = at(w.L), F = lmWF(A, B);
    lmWall(K, A, B, FL + (w.y0 <= 0 ? w.y0 - 2.4 : w.y0), FL + w.y1, w.ops.map(o => ({ s0: o.a, s1: o.b, y0: FL + o.y0, y1: FL + o.y1, d: DEEP, rcol: st.rcol })), st);
    for (const o of w.ops) {
      const t = LMT[far(w, o)], lit = o.win ? litOp(P, o) : 1; if (st.sill && o.win) lmBoxW(K.plain, F, o.a - 0.05, o.b + 0.05, FL + o.y0 - 0.05, FL + o.y0 + 0.005, -0.06, DEEP, st.sill);
      const n = o.win && o.b - o.a > 2.4 ? 2 : 1; for (let i = 0; i < n; i++) { const a = o.a + (o.b - o.a) * i / n, b = o.a + (o.b - o.a) * (i + 1) / n; K.far.q(F.at(a, FL + o.y0, DEEP), F.at(b, FL + o.y0, DEEP), F.at(b, FL + o.y1, DEEP), F.at(a, FL + o.y1, DEEP), [F.nx, 0, F.nz], [t.u1, t.v0, t.u0, t.v0, t.u0, t.v1, t.u1, t.v1], LMWHITE, lit ? 1 : 0); }
      each?.(F, o, w);
    }
  }
}
const ringOf = (f, pts) => { const r = Float32Array.from(pts.flatMap(p => lmW(f, p[0], p[1]))); return area2(r) > 0 ? r : reversed(r); };
// a flat roof behind a low parapet: the felt, the cap of the wall, the wall's inner side
function flatRoof(G, r, y, top, col, cap) {
  const q = offsetRing(r, -0.3), hole = reversed(q); flatPlain(G, [r], y - 0.03, col, true);   // its underside keeps the sun from the seam of the ceiling and the walls
  flatPlain(G, [r], y, col, false); flatPlain(G, [r, hole], top, cap, false); vband(G, q, y, top, sh(cap, 0.9), -1); vband(G, offsetRing(r, 0.03), top - 0.1, top + 0.005, cap);
}
// the landings before the doors, the steps from them down to the ground
function outerSteps(G, P, FL, col) {
  for (const q of P.lows) if (q.y === 0) { const r = area2(q.ring) > 0 ? Float32Array.from(q.ring) : reversed(Float32Array.from(q.ring)); vband(G, r, FL - 2, FL, col); flatPlain(G, [r], FL, col, false); }
  for (const e of P.entries) {
    if (e.inside) continue; const n = Math.max(2, Math.round((e.y1 - e.y0) / 0.16)), d = 2 * e.ha / n, h = (e.y1 - e.y0) / n, at = (a, s, y) => [e.cx + e.ux * a - e.uz * s * e.hb, FL + y, e.cz + e.uz * a + e.ux * s * e.hb];
    for (let i = 0; i < n; i++) { const a = -e.ha + i * d, b = a + d, y = e.y0 + i * h, y1 = y + h, c = sh(col, i % 2 ? 1.04 : 0.98); polyA(G, [at(a, -1, y1), at(b, -1, y1), at(b, 1, y1), at(a, 1, y1)], c, 0, 1, 0); polyA(G, [at(a, -1, y), at(a, 1, y), at(a, 1, y1), at(a, -1, y1)], sh(col, 0.86), -e.ux, 0, -e.uz); for (const s of [-1, 1]) polyA(G, [at(a, s, e.y0 - 1), at(b, s, e.y0 - 1), at(b, s, y1), at(a, s, y1)], sh(col, 0.9), -e.uz * s, 0, e.ux * s); }
  }
}

// draws what stands level: its heights are absolute, not over the ground at each point
function level(draw) { const was = STATE.GBC; STATE.GBC = TERR.on ? (x, y, z) => -terrainH(x, z) : null; try { draw(); } finally { STATE.GBC = was; } }
const lmDUParades = K => level(() => house(K));
function house(K) {
  const f = LMF.p1, G = K.plain, P = parades(), ring = pts => ringOf(f, pts);
  const white = { tex: 1, col: WHITE, plinth: Y(0.42), pcol: PLINTH, sill: SILL, rcol: WHITE }, dark = { tex: 5, col: DARK, rcol: DARK }, dome = { tex: 1, col: BAY, rcol: BAY };
  const tower = new Set([3, 4, 5, 13, 14, 15]);   // the sides of WING that belong to the end towers
  const look = w => (w.skin === 'dome' ? dome : w.skin === 'dark' || w.len === WING.length && tower.has(w.side) ? dark : white);
  let n = 0; planWalls(K, P, FLOOR, look, (w, o) => (!o.win ? (o.leaf === 'glass' ? 'labDoor' : 'latDoor') : o.win.dark ? 'labRib' : o.b - o.a > 1.6 ? (n++ * 7 % 5 < 2 ? 'p1WinB' : 'p1Win') : 'p1Small'));

  // ---- the slanting fronts: a white field a little out from the panels, the windows of the ends of the corridors in it
  for (const [i, w] of P.plan.filter(w => w.ext && w.len === WING.length && (w.side === 3 || w.side === 15)).entries()) {
    const F = lmWF([w.A[0], w.A[1]], [w.A[0] + w.ux * w.L, w.A[1] + w.uz * w.L]), c = i ? w.L - 7.4 : 7.4, bx = (a, b, y0, y1, d, col) => lmBoxW(G, F, a, b, Y(y0), Y(y1), -d, 0, col), rows = w.ops.filter(o => o.win && Math.abs((o.a + o.b) / 2 - c) < 0.1).sort((p, q) => p.y0 - q.y0);
    for (const s of [-1, 1]) bx(Math.min(c + s * 1.5, c + s * 2.1), Math.max(c + s * 1.5, c + s * 2.1), -0.6, TOP.eave - 0.5, 0.16, BAY); let y = -0.6; for (const o of rows) { bx(c - 1.5, c + 1.5, y, o.y0, 0.1, BAY); y = o.y1; } bx(c - 1.5, c + 1.5, y, TOP.eave - 0.5, 0.1, BAY);
  }

  // ---- the roofs: the ledge over the walls of the wings, the attic with its slope, the end towers, the shafts of the lifts
  const wing = ring(WING), [low, high] = [ATTIC[0], ATTIC[ATTIC.length - 1]].map(([q]) => ring(q)); flatPlain(G, [wing, reversed(low)], Y(TOP.eave), ROOF, false); vband(G, offsetRing(wing, 0.05), Y(TOP.eave - 0.22), Y(TOP.eave) + 0.01, CAP); vband(G, low, Y(TOP.eave), Y(ATTIC[0][1]), ATTIC_C); vband(G, offsetRing(low, 0.06), Y(ATTIC[0][1] - 0.12), Y(ATTIC[0][1]), CAP);
  { const m = low.length >> 1; for (let i = 0; i < m; i++) { const j = (i + 1) % m, p = [low[2 * i], low[2 * i + 1]], q = [low[2 * j], low[2 * j + 1]], a = [high[2 * i], high[2 * i + 1]], b = [high[2 * j], high[2 * j + 1]]; if (Math.hypot(a[0] - p[0], a[1] - p[1]) < 0.1) continue; polyA(G, [[p[0], Y(ATTIC[0][1]), p[1]], [q[0], Y(ATTIC[0][1]), q[1]], [b[0], Y(TOP.flat), b[1]], [a[0], Y(TOP.flat), a[1]]], ATTIC_C, 0, 1, 0); } }
  flatPlain(G, [high], Y(TOP.flat), FELT, false);
  for (const [q, solid] of [[TOWER_V, false], [TOWER_H, true]]) { const r = ring(q); flatPlain(G, [r], Y(TOP.flat), FELT, false); flatPlain(G, [r], Y(TOP.flat) - 0.03, FELT, true); vband(G, offsetRing(r, 0.05), Y(TOP.flat - 0.22), Y(TOP.flat) + 0.01, CAP); if (solid) { const m = r.length >> 1; for (let i = 0; i < m; i++) { const j = (i + 1) % m; lmWall(K, [r[2 * i], r[2 * i + 1]], [r[2 * j], r[2 * j + 1]], Y(TOP.eave), Y(TOP.flat), [], dark); } } }
  for (const q of LIFTS) { const r = ring(q); vband(G, r, Y(TOP.eave), Y(18), ATTIC_C); flatPlain(G, [r], Y(18), CAP, false); }
  // the roofs of the low parts, the assembly hall between them
  for (const [q, y, top] of [[HALL, TOP.hall, TOP.hall + 0.25], [LOW, TOP.low, TOP.low + 0.4], [SERVICE, TOP.service, TOP.service + 0.25], [STRIP, TOP.strip, TOP.strip + 0.2], [HALLS, TOP.halls, TOP.halls + 0.2], [ENT, TOP.ent, TOP.ent + 0.25], [GYM, TOP.gym, TOP.gym + 0.25]]) flatRoof(G, ring(q), Y(y), Y(top), q === HALL ? FELT : ROOF, CAP);
  // the dome of the observatory with the slit for the telescope
  { const [x, z] = lmW(f, DOME.u, DOME.v), r = DOME.r + 0.08, prof = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; prof.push([r * Math.cos(a), r * 0.84 * Math.sin(a)]); } lmLathe(G, x, z, Y(TOP.flat + 2.1), prof, 20, hb('#dfe2e2')); lmLathe(G, x, z, Y(TOP.flat + 1.98), [[r, 0], [r + 0.08, 0.03], [r + 0.08, 0.12], [r, 0.15]], 20, STEEL);
    for (let i = 0; i < 7; i++) { const p = k => { const a = (0.12 + k * 0.2) * Math.PI / 2 * 0.8; return [x + f[2] * r * 1.012 * Math.cos(a), Y(TOP.flat + 2.1) + r * 0.85 * Math.sin(a), z + f[3] * r * 1.012 * Math.cos(a)]; }, a = p(i * 0.7), b = p((i + 1) * 0.7), s = 0.34, q = (c, e) => [c[0] - f[3] * e, c[1], c[2] + f[2] * e]; polyA(G, [q(a, -s), q(a, s), q(b, s), q(b, -s)], CAP, f[2], 0.6, f[3]); } }
  // the steel stair from the ledge onto the roof
  for (const s of P.flights) if (s.style === 'steel') { const m = 17, p = (a, e, y) => [s.cx + s.ux * a - s.uz * e, Y(y), s.cz + s.uz * a + s.ux * e], d = 2 * s.ha / m, h = (s.y1 - s.y0) / m; for (let i = 0; i < m; i++) { const a = -s.ha + i * d, y = s.y0 + (i + 1) * h; for (const n of [1, -1]) polyA(G, [p(a, -s.hb, y), p(a + d, -s.hb, y), p(a + d, s.hb, y), p(a, s.hb, y)], STEEL, 0, n, 0); } for (const e of [-s.hb, s.hb]) lmBar(G, p(-s.ha, e, s.y0), p(s.ha, e, s.y1), 0.12, CAP); }
  { const q = [[24.7, 96.1], [28.4, 96.1], [28.4, 97.4], [24.7, 97.4]]; for (const [dy, down] of [[0, false], [-0.1, true]]) flatPlain(G, [ring(q)], Y(TOP.flat + dy) + (down ? 0 : 0.004), STEEL, down); }
  for (const b of P.bars) if (b.style === 'steel') { const [p, q] = b.slope || [[b.r[0], b.r[1]], [b.r[2], b.r[3]]], ya = Y(b.ya ?? b.y), yb = Y(b.yb ?? b.y), m = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.2)), c = (t, h) => [p[0] + (q[0] - p[0]) * t, ya + (yb - ya) * t + h, p[1] + (q[1] - p[1]) * t]; for (const h of [0.5, 1]) lmBar(G, c(0, h), c(1, h), 0.045, STEEL); for (let i = 0; i <= m; i++) lmBar(G, c(i / m, 0), c(i / m, 1), 0.045, STEEL); }

  // ---- the entrance: the floor of the library over the recess, its columns, the landing and the steps; the name on the wall at the end
  flatPlain(G, [ring(RECESS)], Y(3.05), hb('#dcdcd6'), true);
  for (const [u, v] of POSTS) { const s = 0.2, r = ring([[u - s, v - s], [u + s, v - s], [u + s, v + s], [u - s, v + s]]); vband(G, r, Y(-2.2), Y(3.05), BAY); }
  outerSteps(G, P, FLOOR, CONC);
  for (const [T, L, n0, n1] of [[TV, 17.96, 0.7, 3.3], [TH, 19.94, 0.4, 2.45]]) { const r = ring([[n0, L], [n1, L], [n1, L + 1.3], [n0, L + 1.3]].map(T)); vband(G, r, Y(2.62), Y(2.78), CAP); flatPlain(G, [r], Y(2.78), CAP, false); flatPlain(G, [r], Y(2.62), BAY, true); }
  { const a = [78.3, 90.5], b = [89.6, 84.6], p = t => [a[0] + (b[0] - a[0]) * t + 0.02, a[1] + (b[1] - a[1]) * t + 0.04]; lmSign(K, f, p(0.24), p(0.8), Y(3.65), Y(5.55), 'p1Name', 1); }
  { const [x, z] = lmW(f, 58, 71); lmFlag(G, x, z, Y(TOP.low), Y(13), [f[2], f[3]], 2.2); }
}

export { DEEP, level, lmDUParades, outerSteps, planWalls, ringOf };

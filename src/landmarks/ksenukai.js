import { STATE } from '../core/state.js';
import { GB, box, polyA } from '../core/geometry.js';
import { hb, rnd, sh, triangulate } from '../core/util.js';
import { topSet, wallSegment } from '../buildings/roofs.js';
import { scene } from '../render/renderer.js';
import { M_ASPH } from '../world/data.js';
import { addLight } from '../world/lamp-light.js';
import { TERR, subTris, terrainH } from '../world/terrain.js';
import { LMWHITE } from './core.js';
import { record } from './fuel.js';
import { level } from './fuel-mesh.js';
import { lmBar, lmBoxW, lmLathe, lmWF, lmWall } from './helpers.js';
import { BACK, BAND, DRUM, FACETS, HALL, KS_FRAME, ROOF, STRIP, TOP, W, WALL_H, ksAt as at, ksWorld } from './ksenukai-plan.mjs';

/* ---------- the builders' store K SENUKAI, Kraujas iela 2 ----------
   After street photographs (Mapillary, 2020–2025) and photographs of the owner. The front to the car park: a band of grey
   panels along the top, a ribbon of dark glass under it, a blue band, shop windows in blue frames; the gate of the building
   materials in the west, the blue wall of the desk where orders are handed out, the round blue drum of the entrance with the
   sign of the chain. Round the hall runs a yard behind a wall of panels; over the wall a gap with the posts and the braces
   of the frame, over the gap the same grey band. What stands where: ksenukai-plan.mjs. What is inside:
   src/buildings/shop-diy.mjs layoutKsenukai. */
const GREY = hb('#b1b6ba'), SEAM = hb('#92979b'), BLUE = hb('#182f82'), BLUE2 = hb('#20398c'), NAVY = hb('#1f3f78'), DARK = hb('#2a2e33'), CONC = hb('#b3ab9a'), POST = hb('#d8dadb'), STEEL = hb('#8b9298'), PANE = hb('#8b969b'), WOOD = hb('#a98a5e');
const BLUE_Y = 3.62;   // the lower edge of the blue band

// the frames of the walls (helpers.js lmWF): s runs to the left of who looks at the wall, out of it is −d
const south = (u0, u1, v) => lmWF(at(u1, v), at(u0, v)), north = (u0, u1, v) => lmWF(at(u0, v), at(u1, v)), west = (u, v0, v1) => lmWF(at(u, v1), at(u, v0)), east = (u, v0, v1) => lmWF(at(u, v0), at(u, v1));

function pens({ K, KS, CT, flat }) {
  const G = K.plain;
  // walls of smooth panels: a joint every 6 m
  const panel = (F, y0, y1, col = GREY, s0 = 0, s1 = F.L) => { const a = F.at(s0, 0, 0), b = F.at(s1, 0, 0); lmWall(K, [a[0], a[2]], [b[0], b[2]], y0, y1, [], { tex: 5, col }); };
  const seams = (F, y0, y1, s0 = 0, s1 = F.L, col = SEAM) => { const n = Math.max(1, Math.round((s1 - s0) / 6)); for (let k = 1; k < n; k++) { const s = s0 + (s1 - s0) * k / n; lmBoxW(G, F, s - 0.02, s + 0.02, y0, y1, -0.012, 0, col); } lmBoxW(G, F, s0, s1, (y0 + y1) / 2 - 0.012, (y0 + y1) / 2 + 0.012, -0.01, 0, col); };
  // sheets with small ribs, painted: a face and a thin line of shade every 30 cm
  const ribs = (F, s0, s1, y0, y1, col = BLUE, d = 0.03) => { lmBoxW(G, F, s0, s1, y0, y1, -d, 0, col); for (let y = y0 + 0.3; y < y1 - 0.05; y += 0.3) lmBoxW(G, F, s0, s1, y - 0.012, y + 0.012, -d - 0.012, -d, sh(col, 0.8)); };
  // glass in blue frames between s0 and s1: about 1.5 m a pane, a bar at the height bar
  const glazed = (F, s0, s1, y0, y1, t, col = BLUE, bar = 0) => {
    const n = Math.max(1, Math.round((s1 - s0) / 3)), w = (s1 - s0) / n; for (let k = 0; k < n; k++) flat(F, s0 + k * w, s0 + (k + 1) * w, y0, y1, -0.05, t);
    for (let k = 0; k <= 2 * n; k++) { const s = Math.min(s1 - 0.03, Math.max(s0 + 0.03, s0 + k * w / 2)); lmBoxW(G, F, s - 0.035, s + 0.035, y0, y1, -0.08, 0, col); }
    for (const y of [y0 + 0.03, y1 - 0.03, ...(bar ? [bar] : [])]) lmBoxW(G, F, s0, s1, y - 0.035, y + 0.035, -0.08, 0, col);
  };
  const foot = (F, s0 = 0, s1 = F.L) => lmBoxW(G, F, s0, s1, 0, 0.3, -0.05, 0, CONC), cope = (F, y = TOP, s0 = -0.1, s1 = F.L + 0.1) => lmBoxW(G, F, s0, s1, y - 0.1, y, -0.08, 0.3, SEAM);
  const back = (F, y0, y1) => polyA(G, [F.at(0, y0, 0.3), F.at(F.L, y0, 0.3), F.at(F.L, y1, 0.3), F.at(0, y1, 0.3)], SEAM, -F.nx, 0, -F.nz);
  const board = (F, name, s, y0, y1, w, d = 0.12, edge = DARK) => { if (edge) lmBoxW(G, F, s - w / 2 - 0.05, s + w / 2 + 0.05, y0 - 0.05, y1 + 0.05, -d, 0, edge); flat(F, s - w / 2, s + w / 2, y0, y1, -d - 0.012, CT[name]); };
  // a flood light on two arms over the wall
  const flood = (F, s, y) => { for (const a of [-0.25, 0.25]) lmBar(G, F.at(s + a, y, 0), F.at(s, y + 0.25, -1.1), 0.035, STEEL); lmBoxW(G, F, s - 0.22, s + 0.22, y + 0.16, y + 0.32, -1.35, -1.05, DARK); addLight(...F.at(s, y + 0.1, -1.1), 2); };
  return { G, KS, CT, flat, panel, seams, ribs, glazed, foot, cope, back, board, flood };
}

function front(P) {
  const { G, CT, flat, panel, seams, ribs, glazed, foot, cope, back, board, flood } = P;
  // one frame for all the front: S(u) is its s
  const F = south(HALL[0], HALL[1], 0), S = u => HALL[1] - u, R = (u0, u1, fn, ...a) => fn(F, S(u1), S(u0), ...a);
  for (const [u0, u1] of [[HALL[0], DRUM.u - 4.9], [DRUM.u + 4.95, HALL[1]]]) { panel(F, BAND, TOP, GREY, S(u1), S(u0)); R(u0, u1, (f, a, b) => { seams(f, BAND, TOP, a, b); cope(f, TOP, a, b); }); }
  back(F, ROOF - 0.3, TOP);
  // the building materials: an open bay between white posts, racks in its dark, the gate for the cars in the middle
  R(HALL[0], 16.2, (f, a, b) => { lmBoxW(G, f, a, b, 3.4, BAND, 0.05, 0.1, hb('#1d2125')); lmBoxW(G, f, a, b, 0, 3.4, 0, 0.1, hb('#23282c')); lmBoxW(G, f, a, b, 4.72, WALL_H, -0.08, 0.05, BLUE); });
  for (const u of [8.8, 9.9, 14.75, 16.1]) R(u - 0.13, u + 0.13, (f, a, b) => lmBoxW(G, f, a, b, 0, BAND, -0.12, 0.1, POST));
  for (const [y, c] of [[3.72, '#d0641c'], [5.3, '#d0641c']]) R(8.9, 16.1, (f, a, b) => { lmBoxW(G, f, a, b, y - 0.1, y, -0.01, 0.05, hb(c)); for (let s = a + 0.3, k = 0; s < b - 1; s += 1.2, k++) { const h = 0.35 + 0.5 * rnd(k + 3, Math.round(y)); lmBoxW(G, f, s, s + 1.05, y, y + h, 0, 0.05, hb(['#3c4348', '#8d7a56', '#5c666b', '#b7b2a4'][(k + Math.round(y)) % 4])); } });
  // grey panels, the ribbon of glass, the board of the PROCENTER
  R(16.2, 25.3, (f, a, b) => { foot(f, a, b); panel(f, 0.3, BLUE_Y, GREY, a, b); ribs(f, a, b, BLUE_Y, WALL_H); glazed(f, a, b, WALL_H, BAND, CT.dark, STEEL); });
  // the blue wall of the desk for orders: the doors, the sign, the tall window
  R(25.3, 40.4, (f, a, b) => { foot(f, a, b); ribs(f, a, b, 0.3, WALL_H); for (let s = a + 3; s < b - 1; s += 3) lmBoxW(G, f, s - 0.02, s + 0.02, 0.3, WALL_H, -0.05, 0, sh(BLUE, 0.75)); });
  R(25.3, 31.6, (f, a, b) => glazed(f, a, b, WALL_H, BAND, CT.dark, BLUE)); R(31.6, 40.4, (f, a, b) => ribs(f, a, b, WALL_H, BAND));
  R(26.6, 32.8, (f, a, b) => { glazed(f, a, b, 0.3, 2.75, CT.glass, BLUE, 1.35); lmBoxW(G, f, a - 0.1, b + 0.1, 2.75, 2.95, -0.16, 0, BLUE2); }); R(33.6, 34.9, (f, a, b) => glazed(f, a, b, 2.5, 4.8, CT.dark, BLUE2, 3.7));
  board(F, 'ksPickup', S(29.6), 3.15, 4.15, 6, 0.08, null); board(F, 'ksPro', S(20.9), 0.9, 7.2, 4.7); board(F, 'ksBonus', S(37.7), 1.3, 7.0, 4.6);
  // the shop windows, two rows of glass with the blue band between
  for (const [u0, u1] of [[40.4, DRUM.u - 4.85], [DRUM.u + 4.95, 100.4]]) R(u0, u1, (f, a, b) => { foot(f, a, b); glazed(f, a, b, 0.3, BLUE_Y, CT.glass, BLUE, 2.1); ribs(f, a, b, BLUE_Y, WALL_H); glazed(f, a, b, WALL_H, BAND, CT.dark, BLUE); });
  // blue again under the yellow board, then the building materials: a low door for the cars
  R(100.4, 105.5, (f, a, b) => { foot(f, a, b); ribs(f, a, b, 0.3, WALL_H); glazed(f, a, b, WALL_H, BAND, CT.dark, BLUE); }); board(F, 'ksSale', S(102.9), 2.6, 7.0, 4.4);
  R(105.5, HALL[1], (f, a, b) => { foot(f, a, b); panel(f, 0.3, BLUE_Y, GREY, a, b); ribs(f, a, b, BLUE_Y, WALL_H); glazed(f, a, b, WALL_H, BAND, CT.dark, STEEL); }); R(112.6, 117.6, (f, a, b) => glazed(f, a, b, 1.1, 2.6, CT.dark, DARK));
  board(F, 'ksBuild', S(113), 6.45, 8.2, 10.5, 0.1);
  for (const u of [19.6, 22.2, 36.4, 39, 50, 62, 74, 101.8, 104]) flood(F, S(u), TOP - 0.35);
  for (const u of [12.3, 29.7, 45, 57, 69, 80, 97, 109]) addLight(...F.at(S(u), 3.5, -1.2), 2);
}

/* The drum: below the doors in its flat sides, over them a round wall of 14 panes: two rows of grey glass, blue sheets,
   the sign of the chain bent round it */
function drum(P) {
  const { G, KS, CT, flat, glazed } = P, { u: cu, v: cv, r } = DRUM, a0 = Math.asin(0.22 / r), a1 = Math.PI - a0, N = 14, Y0 = 2.78, Y1 = 5.35, YT = 9.25, D = hb('#152a76');
  const p = (a, y, e = 0) => { const [x, z] = at(cu + (r + e) * Math.cos(a), cv + (r + e) * Math.sin(a)); return [x, y, z]; }, n = a => { const { u, v } = KS_FRAME; return [u[0] * Math.cos(a) + v[0] * Math.sin(a), 0, u[1] * Math.cos(a) + v[1] * Math.sin(a)]; };
  const face = (a, b, y0, y1, e, c) => polyA(G, [p(a, y0, e), p(b, y0, e), p(b, y1, e), p(a, y1, e)], c, ...n((a + b) / 2)), bar = (a, y0, y1) => lmBar(G, p(a, y0, 0.02), p(a, y1, 0.02), 0.09, BLUE2);
  const A = k => a0 + (a1 - a0) * k / N;
  for (let k = 0; k < N; k++) {
    const [a, b] = [A(k), A(k + 1)], mid = k > 4 && k < 9; bar(a, Y0, YT);
    if (!mid) for (const [y0, y1] of [[Y0, 4.05], [4.05, Y1]]) face(a, b, y0, y1, 0, sh(PANE, 0.94 + 0.12 * rnd(k, Math.round(y0)))); else face(a, b, Y0, Y1, 0, BLUE);
    face(a, b, Y1, YT, 0, k % 2 ? BLUE : D);
    for (const y of [Y0, 4.05, Y1, 7.2, YT - 0.05]) lmBar(G, p(a, y, 0.02), p(b, y, 0.02), 0.08, BLUE2);
    polyA(G, [p(a, YT, 0), p(b, YT, 0), p(b, YT, -0.3), p(a, YT, -0.3)], SEAM, 0, 1, 0); { const m = n((a + b) / 2); polyA(G, [p(a, ROOF - 0.3, -0.3), p(b, ROOF - 0.3, -0.3), p(b, YT, -0.3), p(a, YT, -0.3)], SEAM, -m[0], 0, -m[2]); }
    { const c = at(cu, cv); polyA(G, [p(a, Y0, 0), p(b, Y0, 0), [c[0], Y0, c[1]]], BLUE2, 0, -1, 0); }   // the underside over the doors
  }
  bar(a1, Y0, YT);
  // the drum stands higher than the hall: its back
  { const B = north(cu - r, cu + r, cv - 0.1); lmBoxW(G, B, 0, 2 * r, ROOF - 0.3, YT, 0, 0.2, SEAM); }
  // who looks at the drum has the east on the right: the text runs from the large angle to the small one
  const text = (name, w, y0, y1, e) => { const t = CT[name], q = w / (r + e), m = 12; for (let k = 0; k < m; k++) { const a = Math.PI / 2 + q * (0.5 - k / m), b = Math.PI / 2 + q * (0.5 - (k + 1) / m), uf = t.u0 + (t.u1 - t.u0) * k / m, ug = t.u0 + (t.u1 - t.u0) * (k + 1) / m; KS.det.q(p(a, y0, e), p(b, y0, e), p(b, y1, e), p(a, y1, e), n((a + b) / 2), [uf, t.v0, ug, t.v0, ug, t.v1, uf, t.v1], LMWHITE, 1); } };
  text('ksLogo', 8.9, 7.3, 9.5, 0.3); text('ksName', 8.4, 5.75, 7.15, 0.25); text('ksHours', 3.0, 3.0, 5.5, 0.12);
  // the flat sides below: the doors in the slanting ones, a window with posters between
  FACETS.slice(1).forEach((q, k) => { const F = lmWF(at(...FACETS[k]), at(...q)); if (F.L < 0.1) return; if (F.L < 1.5) lmBoxW(G, F, 0, F.L, 0, Y0, -0.02, 0, BLUE); else { lmBoxW(G, F, 0, F.L, 0, 0.3, -0.05, 0, BLUE); glazed(F, 0, F.L, 0.3, Y0, CT.glass, BLUE); if (F.L > 4.2 && k === 2) for (const s of [1.2, F.L - 1.2]) { lmBoxW(G, F, s - 0.42, s + 0.42, 0.95, 2.15, -0.1, -0.08, hb('#e9e7e2')); flat(F, s - 0.38, s + 0.38, 1, 2.1, -0.11, CT.ksBonus); } } });
  for (const u of [84.9, 93]) addLight(...(([x, z]) => [x, 2.6, z])(at(u, 3.6)), 2);
  addLight(...(([x, z]) => [x, 6, z])(at(cu, 7.5)), 2);
}

function hall(P) {
  const { panel, seams, ribs, foot, cope, back, G } = P, [, , b] = HALL;
  // the walls to the yard
  for (const F of [west(HALL[0], -69.6, 0), lmWF(at(HALL[0], -69.6), at(16.7, b)), north(16.7, 113.1, b), lmWF(at(113.1, b), at(118.6, -70)), east(118.65, -70, 0)]) { foot(F); panel(F, 0.3, TOP); seams(F, 0.3, BLUE_Y); seams(F, WALL_H, TOP); ribs(F, 0, F.L, BLUE_Y, WALL_H, NAVY, 0.02); cope(F); back(F, ROOF - 0.3, TOP); }
  // on the roof: lights, vents
  const y = ROOF, put = (u, v, p, q, y0, y1, c) => { const [x, z] = at(u, v); box(G, x, z, ...KS_FRAME.u, p, q, y0, y1, c); };
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { put(19 + i * 13, -14 - j * 16, 1.3, 0.75, y, y + 0.35, SEAM); put(19 + i * 13, -14 - j * 16, 1.15, 0.6, y + 0.35, y + 0.5, hb('#a9b8bb')); }
  for (const [u, v] of [[31, -22], [44, -40], [72, -24], [96, -54], [84, -9]]) put(u, v, 1.3, 0.9, y, y + 1.3, hb('#aab0b4'));
}

const LOOK = {   // the goods: the colours of a stack
  brick: ['#a0452f', '#b2523a', '#8e3d2b'], grey: ['#8d9192', '#9fa3a3', '#7c8081'], white: ['#dfe3e2', '#cfd6d3', '#e9ebe8'], yellow: ['#c9a63e', '#bd9a35', '#d8bd64'], red: ['#d8482c', '#c93f25', '#e25a3a'], brown: ['#8c6d48', '#7a5e3f', '#99805c'], garden: ['#dfe6e0', '#7fae8c', '#d9d2b8'],
  timber: ['#c39a62', '#d2b07c', '#b0884f'], pipe: ['#d9702c', '#cf6322', '#5a6268'], board: ['#b99d74', '#d8d2c2', '#a58a62'], sacks: ['#c9c4b4', '#a7b0b5', '#d2a94c'],
};
function yard(T, P, WORLD) {
  const { G, panel, seams, ribs, board } = P, { base } = WORLD;
  const put = (u, v, p, q, y0, y1, c) => { const [x, z] = at(u, v); box(G, x, z, ...KS_FRAME.u, p, q, y0, y1, c); }, bar = (a, b, w, c) => { const q = ([u, y, v]) => { const [x, z] = at(u, v); return [x, y, z]; }; lmBar(G, q(a), q(b), w, c); };
  const under = (u0, u1, v0, v1, y, c) => polyA(G, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => { const [x, z] = at(u, v); return [x, y, z]; }), c, 0, -1, 0);
  for (const q of WORLD.plates) { record({ ...q, ring: Float32Array.from(q.ring), kind: 12 }); topSet(Float32Array.from(q.ring), q.y, q.y0); }
  level(base, () => {
    // the wall from outside and from inside, the band over it, the posts and the braces in the gap
    for (const [o, i, gap] of [[west(-0.13, BACK, 0), east(0.13, BACK, 0), true], [north(-0.13, W + 0.13, BACK - 0.13), south(0.13, W - 0.13, BACK + 0.13), true], [east(W + 0.13, BACK, 0), west(W - 0.13, BACK, 0), false]]) {
      for (const f of [o, i]) for (let s = 0, n = Math.round(f.L / 9), w = f.L / n, k = 0; k < n; k++, s += w) { lmBoxW(G, f, s, s + w, 0, 0.3, -0.04, 0, CONC); panel(f, 0.3, BLUE_Y, GREY, s, s + w); }
      for (const f of [o, i]) { seams(f, 0.3, BLUE_Y); ribs(f, 0, f.L, BLUE_Y, WALL_H, NAVY, 0.02); } lmBoxW(G, o, 0, o.L, WALL_H, WALL_H + 0.05, -0.05, 0.3, NAVY);
      if (!gap) continue;
      for (const f of [o, i]) { panel(f, BAND, TOP); seams(f, BAND, TOP); } lmBoxW(G, o, -0.05, o.L + 0.05, TOP - 0.08, TOP, -0.06, 0.3, SEAM); polyA(G, [o.at(0, BAND, 0), o.at(o.L, BAND, 0), o.at(o.L, BAND, 0.26), o.at(0, BAND, 0.26)], SEAM, 0, -1, 0);
      const n = Math.round(o.L / 6); for (let k = 0; k <= n; k++) { const s = Math.min(o.L - 0.15, Math.max(0.15, o.L * k / n)); lmBar(G, o.at(s, WALL_H, 0.13), o.at(s, BAND, 0.13), 0.2, POST); if (k % 3 === 1 && k < n) { const s2 = s + o.L / n; lmBar(G, o.at(s, WALL_H, 0.3), o.at(s + 1.9, BAND, 0.3), 0.1, POST); lmBar(G, o.at(s2, WALL_H, 0.3), o.at(s2 - 1.9, BAND, 0.3), 0.1, POST); } }
    }
    // the end of the band in the north-east, the bay of the front over the western gate, the posts by the gates
    for (const f of [east(W + 0.13, BACK, STRIP), south(0, HALL[0], 0), north(0, HALL[0], -0.26)]) { panel(f, BAND, TOP); lmBoxW(G, f, 0, f.L, TOP - 0.08, TOP, -0.06, 0.2, SEAM); } under(0, HALL[0], -0.26, 0, BAND, SEAM);
    for (const [u0, u1] of [[0, 4.4], [124.6, W + 0.13]]) for (const f of [south(u0, u1, 0), north(u0, u1, -0.26)]) { lmBoxW(G, f, 0, f.L, 0, 0.3, -0.04, 0, CONC); panel(f, 0.3, BLUE_Y); ribs(f, 0, f.L, BLUE_Y, WALL_H, BLUE); }
    for (const u of [0.15, 4.5, 8.5]) put(u, -0.13, 0.13, 0.13, 0, BAND, POST); put(4.4 - 2.2, -0.13, 2.2, 0.13, WALL_H, WALL_H + 0.05, BLUE); put(6.5, -0.13, 2, 0.08, 4.72, WALL_H, BLUE);
    // the gate of bars, slid aside behind the wall
    for (const y of [0.12, 1.95]) put(2.3, -0.5, 2, 0.03, y, y + 0.06, POST); for (let u = 0.35; u < 4.3; u += 0.14) put(u, -0.5, 0.012, 0.012, 0.15, 1.95, POST);
    // the roofs: sheets over purlins, trusses every six metres; posts along the open edge
    const CEIL = hb('#9aa0a3'), sheet = hb('#8a9094'), top = (u0, u1, v0, v1, y) => { put((u0 + u1) / 2, (v0 + v1) / 2, (u1 - u0) / 2, (v1 - v0) / 2, y - 0.25, y, sheet); under(u0, u1, v0, v1, y - 0.25, CEIL); };
    top(0.13, HALL[0], STRIP, -0.26, ROOF); top(0.13, W - 0.13, BACK + 0.13, STRIP, ROOF); top(HALL[1], W, -24, 0, WALL_H + 0.3); put((HALL[1] + W) / 2, 0.06, (W - HALL[1]) / 2, 0.06, WALL_H - 0.3, WALL_H + 0.35, BLUE);
    for (let v = -4; v > STRIP; v -= 6) { bar([0.2, 6.5, v], [HALL[0], 6.5, v], 0.12, POST); bar([0.2, 7.8, v], [HALL[0], 7.8, v], 0.12, POST); for (let k = 0; k < 4; k++) bar([0.2 + k * 2.1, k % 2 ? 7.8 : 6.5, v], [0.2 + (k + 1) * 2.1, k % 2 ? 6.5 : 7.8, v], 0.07, POST); if (v % 12 === -4) { const [x, z] = at(4.4, v); addLight(x, 6.3, z, 2); } }
    for (let u = 3; u < W; u += 6) { bar([u, 6.7, STRIP], [u, 6.7, BACK], 0.12, POST); for (let k = 0; k < 4; k++) bar([u, k % 2 ? 7.8 : 6.7, STRIP - k * 1.95], [u, k % 2 ? 6.7 : 7.8, STRIP - (k + 1) * 1.95], 0.07, POST); if (Math.round(u) % 12 === 3) { const [x, z] = at(u, -93); addLight(x, 6.4, z, 2); } }
    bar([0.2, 7.75, STRIP], [W, 7.75, STRIP], 0.25, POST);
    // the sign of the chain and two boards on the wall to the street
    const F = west(-0.13, BACK, 0); T.flat(F, 2.2, 9.4, 6.35, 8.2, -0.16, T.CT.ksLogo); T.flat(F, 2.3, 9.2, 4.98, 6.12, -0.16, T.CT.ksName); for (const s of [3, 5.8, 8.6]) lmBar(G, F.at(s, 5, -0.06), F.at(s, 8, -0.06), 0.07, STEEL);
    board(F, 'ksPro', 12.4, 1.3, 7.6, 4.2); board(F, 'ksSale', 17.2, 1.3, 7.6, 4.6); for (const s of [6, 12.4, 17.2]) P.flood(F, s, TOP - 0.3);
  });
  for (const o of WORLD.solids) {
    record({ ring: Float32Array.from(o.ring), bb: o.bb, kind: 5, top: o.ht, y: o.y, base: 0, prop: true });
    const e = Math.max(0.005, o.ha - o.hb); wallSegment(o.cx - o.ux * e, o.cz - o.uz * e, o.cx + o.ux * e, o.cz + o.uz * e, o.hb, o.y); if (o.k !== 'post' && o.k !== 'cart') topSet(o.ring, o.y);
    if (o.k !== 'wall') level(o.base, () => thing(G, o));
  }
}
function thing(G, o) {
  const turn = Math.abs(o.ux * KS_FRAME.u[0] + o.uz * KS_FRAME.u[1]) < 0.7, a = turn ? o.hb : o.ha, b = turn ? o.ha : o.hb, r = k => rnd(o.no * 131 + 11, k);
  const put = (u, v, p, q, y0, y1, c) => { const [x, z] = at(o.u + u, o.v + v); box(G, x, z, ...KS_FRAME.u, p, q, y0, y1, c); }, C = (LOOK[o.look] || LOOK.grey).map(c => hb(c));
  if (o.k === 'post') {   // a pole with the flag of the chain, hung from an arm
    const [x, z] = at(o.u, o.v); lmLathe(G, x, z, 0, [[0.09, 0], [0.045, o.ht]], 8, hb('#eceeee')); put(0, 0.4, 0.02, 0.42, o.ht - 0.12, o.ht - 0.08, hb('#eceeee')); put(0, 0.44, 0.008, 0.36, o.ht - 3.6, o.ht - 0.12, hb('#f2f3f2'));
    for (const [y, c] of [[1.0, '#1b1e22'], [1.35, '#d2202b'], [1.7, '#f2bd1d']]) put(0, 0.44, 0.012, 0.24, o.ht - y - 0.24, o.ht - y, hb(c)); return;
  }
  if (o.k === 'cart') {   // the shelter of the trolleys: hoops of pipe under a clear vault, two rows of trolleys
    const P = (u, y, v) => { const [x, z] = at(o.u + u, o.v + v); return [x, y, z]; }, W2 = hb('#e6e9ea');
    for (let u = -a; u <= a + 0.01; u += 2 * a / 3) { for (const s of [-1, 1]) lmBar(G, P(u, 0, s * b), P(u, 1.75, s * b), 0.05, W2); for (let k = 0; k < 6; k++) { const f = t => P(u, 1.75 + 0.5 * Math.sin(Math.PI * t), -b * Math.cos(Math.PI * t)); lmBar(G, f(k / 6), f((k + 1) / 6), 0.05, W2); } }
    for (let k = 0; k < 6; k++) { const f = (u, t) => P(u, 1.77 + 0.5 * Math.sin(Math.PI * t), -b * Math.cos(Math.PI * t)), m = Math.PI * (k + 0.5) / 6, n = [-KS_FRAME.v[0] * Math.cos(m), Math.sin(m), -KS_FRAME.v[1] * Math.cos(m)], Q = [f(-a, k / 6), f(a, k / 6), f(a, (k + 1) / 6), f(-a, (k + 1) / 6)]; polyA(G, Q, hb('#c5d2d6'), ...n); polyA(G, Q, hb('#b3c0c4'), ...n.map(q => -q)); }
    for (const v of [-0.5, 0.5]) for (let u = -a + 0.5, k = 0; u < a - 0.3; u += 0.28, k++) { put(u, v, 0.02, 0.24, 0.45, 1.0, STEEL); put(u + 0.1, v, 0.012, 0.26, 0.98, 1.02, BLUE); } for (const v of [-0.5, 0.5]) { put(0, v, a - 0.35, 0.24, 0.42, 0.46, STEEL); for (const s of [-1, 1]) put(0, v + s * 0.24, a - 0.35, 0.012, 0.92, 0.96, STEEL); }
    return;
  }
  if (o.k === 'rack') {   // steel posts, orange beams, long goods or pallets on three levels
    const n = 5, S = [0.1, 1.55, 3.0]; for (let i = 0; i <= n; i++) for (const s of [-1, 1]) put(-a + 0.06 + (2 * a - 0.12) * i / n, s * (b - 0.06), 0.05, 0.05, 0, o.ht, hb('#2f4f8e'));
    for (const y of S.slice(1)) for (const s of [-1, 1]) put(0, s * (b - 0.06), a, 0.03, y - 0.12, y, hb('#d8691e'));
    S.forEach((y, j) => { for (let i = 0; i < n; i++) { const u = -a + (2 * i + 1) * a / n, h = 0.7 + 0.45 * r(i * 3 + j);
      if (o.look === 'sacks' || o.look === 'board') { put(u, 0, a / n - 0.12, b - 0.12, y, y + 0.12, WOOD); const l = Math.round(h / 0.14); for (let q = 0; q < l; q++) put(u, 0, a / n - 0.13 - 0.03 * (q % 2), b - 0.14, y + 0.12 + q * 0.13, y + 0.24 + q * 0.13, sh(C[(i + j) % 3], 0.94 + 0.08 * (q % 2))); }
      else for (let q = 0; q < Math.round(h / 0.17); q++) for (let k = 0; k < 4; k++) put(u, -b + 0.14 + (2 * b - 0.28) * (k + 0.5) / 4, a / n - 0.02, (b - 0.14) / 4 - 0.02, y + q * 0.17, y + q * 0.17 + 0.15, C[(q + k + i) % 3]); } }); return;
  }
  if (o.look === 'plant') {   // a table with pots
    put(0, 0, a, b, 0.5, 0.57, WOOD); for (const s of [-1, 1]) put(s * (a - 0.1), 0, 0.04, b - 0.06, 0, 0.5, WOOD);
    for (let u = -a + 0.22, k = 0; u < a - 0.1; u += 0.38) for (const v of [-0.26, 0.26]) { k++; const [x, z] = at(o.u + u, o.v + v), s = 0.13 + 0.06 * r(k); lmLathe(G, x, z, 0.57, [[0.07, 0], [0.1, 0.16]], 7, hb('#7a4630')); lmLathe(G, x, z, 0.7, [[0.05, 0], [s, 0.1], [s * 0.75, 0.2], [0.01, 0.3]], 7, hb(['#3f6b30', '#567c3b', '#a8434f', '#c9a83a'][Math.floor(r(k + 40) * 4)])); } return;
  }
  const m = Math.max(1, Math.round(2 * a / 1.25)), n = Math.max(1, Math.round(2 * b / 1.05));
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
    const k = i * 7 + j, u = -a + (2 * i + 1) * a / m, v = -b + (2 * j + 1) * b / n, p = a / m - 0.05, q = b / n - 0.04, h = o.ht * (0.72 + 0.28 * r(k)), c = C[Math.floor(r(k + 50) * 3)]; put(u, v, p, q, 0, 0.13, WOOD);
    const l = Math.max(2, Math.round((h - 0.13) / 0.24)); for (let y = 0; y < l; y++) put(u, v, p - (y % 2) * 0.025, q - (y % 2) * 0.02, 0.13 + (h - 0.13) * y / l, 0.13 + (h - 0.13) * (y + 1) / l - 0.012, sh(c, 0.94 + 0.1 * r(k * 5 + y)));
  }
}

// the asphalt of the yard, the paving along the front
function ground() {
  const B = new GB(false), lay = (ring, col) => { const t0 = triangulate([ring.flatMap(([u, v]) => at(u, v))]), { flat, tris } = TERR.on ? subTris(t0.flat, t0.tris, 0.25) : t0, v = B.v; B.ensure(flat.length / 2); for (let i = 0; i < flat.length; i += 2) B.vert(flat[i], 0, flat[i + 1], 0, 1, 0, hb(col)); for (let i = 0; i < tris.length; i += 3) B.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]); };
  lay([[-0.4, 0], [-0.4, BACK - 0.4], [W + 0.4, BACK - 0.4], [W + 0.4, 0], [117, 0], [117, -68], [112, -76], [18, -76], [10, -68], [10, 0]], '#626160'); lay([[0, 0], [W, 0], [W, 10.2], [0, 10.2]], '#938b80');
  const m = B.mesh(M_ASPH); if (m) { m.name = 'ksenukai ground'; m.renderOrder = -37.4; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
}

/* The signs in the atlas of shops.js. t: its pens { R, text, stroke }; the tiles without a ground are cut out by their alpha */
const ksSigns = ({ R, text, line }) => {
  const S3 = (x, y, w, h) => {   // the three S of the chain in one ribbon, h high: black, red, yellow
    const u = w / 4.3, x0 = x + h * 0.14, y0 = y + h * 0.13, H = h * 0.74, q = H / 4, t = h * 0.15, e = h * 0.25;
    const C = (a, b) => [['M', x0 + b, y0], ['L', x0 + a + 2 * q, y0], ['A', x0 + a + 2 * q, y0 + 2 * q, 2 * q, -90, 90, true], ['L', x0 + b * 0.92, y0 + H]];
    const S = a => [['M', x0 + a + u * 1.25, y0], ['L', x0 + a + q, y0], ['A', x0 + a + q, y0 + q, q, -90, 90, true], ['L', x0 + a + u * 0.62, y0 + 2 * q], ['A', x0 + a + u * 0.62, y0 + 3 * q, q, -90, 90, false], ['L', x0 + a - u * 0.35, y0 + H]];
    const D = a => [['M', x0 + a - u * 0.3, y0], ['L', x0 + a, y0], ['A', x0 + a, y0 + 2 * q, 2 * q, -90, 90, false], ['L', x0 + a - u * 0.7, y0 + H]];
    const L = [[C(0, u * 0.95), '#15181c', '#30343a'], [S(u * 0.78), '#15181c', '#30343a'], [S(u * 1.75), '#d2202b', '#ff3a40'], [S(u * 2.72), '#f2bd1d', '#ffd040'], [D(x + w - x0 - h * 0.13 - 2 * q), '#f2bd1d', '#ffd040']];
    for (const [p] of L) line(p, e, '#f4f5f5', '#ffffff'); for (const [p, c, g] of L) line(p, t, c, g);
  };
  const name = (x, y, w, h) => { text('K', x, y, w * 0.13, h, '#ffffff', { wt: 900, glow: '#ffffff' }); text('K', x + w * 0.008, y + h * 0.07, w * 0.114, h * 0.86, '#1c3a9a', { wt: 700, glow: '#1c3a9a' }); text('SENUKAI', x + w * 0.14, y, w * 0.86, h, '#f6bf22', { wt: 900, glow: '#ffd24a' }); };
  const hatch = (w, h, b) => { for (const [x, y, p, q] of [[0, 0, w, b], [0, h - b, w, b], [0, 0, b, h], [w - b, 0, b, h]]) { R(x, y, p, q, '#e2553a'); if (p > q) for (let s = 0; s < p; s += b * 2) R(x + s, y, b, q, '#3b4246'); else for (let s = 0; s < q; s += b * 2) R(x, y + s, p, b, '#3b4246'); } };
  const small = (x, y, w, h) => { R(x, y, w, h, '#f4f5f5'); S3(x + w * 0.05, y + h * 0.08, w * 0.9, h * 0.5); text('K SENUKAI', x + w * 0.05, y + h * 0.6, w * 0.9, h * 0.34, '#2a2e33', { wt: 900 }); };
  return [
    ['ksLogo', 8.0, 2.0, () => S3(0, 0, 8, 2)], ['ksName', 7.5, 1.25, () => name(0, 0, 7.5, 1.25)],
    ['ksHours', 3.0, 2.5, () => { R(0, 0, 3, 2.5, '#1c3a9a', 'gloss', '#0a1540'); R(1.47, 0, 0.05, 2.5, '#2b4fb8'); [['I-V', '8-20'], ['VI', '8-19'], ['VII', '9-18']].forEach(([a, b], i) => { const y = [0.2, 1.2, 1.75][i]; text(a, 0.15, y, 1.2, 0.5, '#ffffff', { wt: 700 }); text(b, 1.62, y, 1.25, 0.5, '#ffffff', { wt: 700 }); }); }],
    ['ksPro', 3.0, 4.2, () => { R(0, 0, 3, 4.2, '#3b4246', 'matte', '#15181a'); hatch(3, 4.2, 0.12); small(0, 0, 1.3, 0.75); text('TAGAD ATVĒRTS!', 0.8, 1.05, 2.0, 0.32, '#ffffff', { wt: 700, glow: '#808080' }); text('PROCENTER', 0.22, 1.75, 2.56, 0.6, '#ffffff', { wt: 900, glow: '#a0a0a0' }); text('APKALPOŠANA PROFESIONĀĻIEM', 0.25, 2.65, 2.5, 0.26, '#ffffff', { wt: 600, glow: '#707070' }); }],
    ['ksBonus', 3.0, 3.7, () => { R(0, 0, 3, 3.7, '#eceeed', 'matte', '#404242'); R(0, 0, 3, 0.62, '#dd5a3e', 'matte', '#602818'); text('BŪVĒ AR BONUSU!', 0.12, 0.08, 2.76, 0.48, '#ffffff', { wt: 900, glow: '#a08080' }); R(1.6, 0.62, 1.4, 3.08, '#4a5157'); for (const [x, y, w, h, c] of [[1.75, 1.0, 1.1, 0.3, '#c9ced0'], [1.75, 1.5, 1.1, 0.35, '#b98f5a'], [1.75, 2.1, 1.1, 0.3, '#d8dcdd'], [0.2, 2.75, 0.5, 0.75, '#2f3438'], [0.8, 2.45, 0.55, 1.05, '#8d9498']]) R(x, y, w, h, c); text('-30%', 0.1, 1.4, 1.45, 0.75, '#dd4a2e', { wt: 900, glow: '#702818' }); }],
    ['ksSale', 3.0, 3.0, () => { R(0, 0, 3, 3, '#f6d21f', 'matte', '#605008'); R(0.2, 0.2, 2.6, 0.42, '#d2202b'); text('TREŠDIENĀS', 0.3, 0.23, 2.4, 0.36, '#ffffff', { wt: 800 }); text('-30%', 0.15, 0.85, 2.7, 1.25, '#1b1e22', { wt: 900, glow: '#181818' }); small(0.75, 2.2, 1.5, 0.7); }],
    ['ksPickup', 6.0, 1.0, () => { R(0, 0, 6, 1, '#f3f4f3', 'gloss', '#d0d0d0'); R(0, 0, 1.15, 1, '#8dbb21', 'gloss', '#90c020'); text('LV', 0.15, 0.1, 0.85, 0.8, '#ffffff', { wt: 900 }); text('PREČU SAŅEMŠANA', 1.3, 0.28, 2.5, 0.42, '#3a4046', { wt: 700 }); R(3.92, 0.32, 0.36, 0.12, '#8dbb21'); R(3.86, 0.54, 0.36, 0.12, '#dd5a3e'); text('ATGRIEŠANA', 4.38, 0.28, 1.5, 0.42, '#3a4046', { wt: 700 }); }],
    ['ksBuild', 6.0, 1.0, () => { R(0, 0, 6, 1, '#f1f1f0', 'gloss', '#b0b0b0'); text('BŪVMATERIĀLI', 0.2, 0.06, 4.0, 0.85, '#a3213a', { wt: 700, glow: '#902038' }); R(4.4, 0.3, 1.4, 0.42, '#a3213a'); text('DRIVE-IN', 4.45, 0.33, 1.3, 0.36, '#ffffff', { wt: 800 }); }],
  ];
};

/* T: { K, KS, CT, flat }: the builders of the landmarks and the atlas of shops.js; part: the building it claimed */
function ksenukaiStore(T, part) {
  const P = pens(T); STATE.GBC = part.gbc; front(P); drum(P); hall(P); STATE.GBC = null;
  yard(T, P, ksWorld(TERR.on ? terrainH : () => 0)); ground(); STATE.GBC = null;
}

export { ksSigns, ksenukaiStore };

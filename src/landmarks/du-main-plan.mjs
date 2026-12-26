import { pip } from '../buildings/warehouses.mjs';
import { furnish, parse, rowOf } from './du-rooms.mjs';
import { lmL, lmW } from './frame.mjs';
import { WALL, box4, door, gap, inRing, pane, planKit } from './plan-kit.mjs';

/* ---------- the main building of the university, Vienības iela 13, from the inside ----------
   One plan for the page (src/buildings/buildings.js, du-main.js, du-in.js) and for the game server (server/world.mjs), through
   hand-plans.mjs. The frame is LMF.du: u into the building from its main front, v along the front; heights over the floor of
   the ground floor (FLOOR, absolute: six steps over the drive before the doors).

   The outline is the cadastre's, the heights are the lidar's and the photographs': storeys of 3.95 m over a basement, a pair of
   windows in every bay between the pilasters, three doors in the middle ones. Of the inside the photographs of du.lv show
   the stairs (white stone, white balusters, an oak handrail), the corridors, the lift; no plan of its floors is public, so the
   rooms are laid out here after the windows: the front block with a corridor in its middle, a wing at each end with its
   own corridor and stairs, the wing in the middle behind the main stairs with the library, the great hall of two storeys over
   it and two large lecture rooms at the top. */
const F = [-1497.7, 1537.4, -0.8604, 0.5097], ID = 5206, FLOOR = 2;
const LV = [0, 3.95, 7.9, 11.85], SLAB = 0.35, CEIL = 15.4, ROOF = 16.1, T = 0.25, GROUND = -2.4;   // GROUND: how far down its walls stand
const FRONT = { v0: 8.4, bay: 59.9 / 11, n: 11, mid: 38.35 }, bay = k => FRONT.v0 + (k + 0.5) * FRONT.bay, SILL = 1.07, WH = 2.05, WW = 1.1, PAIR = 0.88;
const YARD = -1.9;   // the landings of the back doors

const BODY = [[0, 0], [34.5, 0], [34.5, 17.2], [28.7, 17.2], [28.7, 14.6], [16.4, 14.6], [16.4, 29.8], [34, 29.8], [34, 46.2], [17.5, 46.2], [17.5, 60.6], [28.8, 60.6], [28.8, 57.9], [35, 57.9], [35, 76.7], [0, 76.7]];
const WALLS = [...BODY, [0, 68.3], [0.4, 68.3], [0.4, 8.4], [0, 8.4]];   // the bays between the corner pavilions stand back
const PORCH = box4(-2.6, 0.4, 29.2, 47.5);
const OUTER = [...BODY, [0, 47.5], [-2.6, 47.5], [-2.6, 29.2], [0, 29.2]];

// ---- the rooms, storey by storey: along the front, behind its corridor, along the two wings (metres along each)
const NORTH = ['office!:8.4 class:19.29 office:24.74 cloak:30.18', 'office!:8.4 office:13.85 class:24.74 office:30.18 gate:46.52 office:51.96 class:62.85 office:68.3 office=:76.2', 'office!:8.4 class:19.29 class:30.18 lab:41.07 class:51.96 office:57.41 class:68.3 office=:76.2', 'office!:8.4 class:19.29 office:24.74 office:30.18 gate:46.52 class:57.41 pc:68.3 office=:76.2'].map(parse);
const NORTH0 = parse('shop:51.96 class:62.85 office:68.3 office=:76.2');
const BACK_L = ['wc:14.35 class:22.2 office:30.05', 'wc:14.35 office:22.2 class:30.05', 'wc:14.35 class:22.2 pc:30.05', 'wc:14.35 class:22.2 office:30.05'].map(parse), BACK_R = ['class:53.4 office:60.85 wc:67.9', 'pc:53.4 class:60.85 wc:67.9', 'office:53.4 class:60.85 wc:67.9', 'class:53.4 class:60.85 wc:67.9'].map(parse);
const LEFT = ['class:16.9 class:26.05 office:34', 'class:16.9 office:26.05 class:34', 'lab:16.9 class:26.05 office:34', 'class:16.9 class:26.05 lab:34'].map(parse), LEFT_IN = ['office:20.5 class:29.1', 'store:20.5 class:29.1', 'office:20.5 pc:29.1', 'office:20.5 class:29.1'].map(parse);
const RIGHT = ['class:17 office:26.2 class:34.5', 'class:17 class:26.2 office:34.5', 'class:17 lab:26.2 class:34.5', 'office:17 class:26.2 class:34.5'].map(parse), RIGHT_IN = ['store:21.2 class:29.2', 'office:21.2 class:29.2', 'office:21.2 class:29.2', 'store:21.2 lab:29.2'].map(parse);

let PLAN = null;
function build() {
  const kit = planKit(F, LV, SLAB), P = kit.P, U = kit.view(), fv = kit.view(([v, u]) => [u, v]), storeys = [0, 1, 2, 3], upper = [1, 2, 3], top = k => (k === 3 ? CEIL : LV[k + 1] - SLAB), bank = rowOf(P, LV, top), high = 2.3;

  // ======== the outer walls: at each side the openings along it, measured in the frame (a: u or v; t: the way from the start of the side to it) ========
  const look = { tint: [74, 58, 44] }, win = (s, y) => pane(s - WW / 2, s + WW / 2, y, y + WH, look), rows = (t, list, ks = storeys, up = SILL) => list.flatMap(a => ks.map(k => win(t(a), LV[k] + up)));
  const even = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * (i + 0.5) / n), pairs = list => list.flatMap(a => [a - PAIR, a + PAIR]), ENDS = pairs([4.6, 11.8, 22.6, 29.8]), HALF = LV[1] / 2 + 0.95;   // windows of the stairs: over their half landings
  const out = s => door(s - 0.7, YARD, 1.4, 'out', 2.2), side = [
    () => rows(u => u, ENDS), () => [...rows(v => v, [2, 4.6, 7.1, 9.6]), ...rows(v => v, [15.4], [0, 1, 2], HALF)], () => [out(34.5 - 31.6), ...rows(u => 34.5 - u, [31.6], [0, 1, 2], HALF)], null,
    () => rows(u => 28.7 - u, even(16.4, 28.7, 3)), () => rows(v => v - 14.6, even(14.6, 29.8, 4)), () => rows(u => u - 16.4, even(16.4, 34, 5)), () => rows(v => v - 29.8, even(29.8, 46.2, 4)), () => rows(u => 34 - u, even(17.5, 34, 5)),
    () => rows(v => v - 46.2, even(46.2, 60.6, 4)), () => rows(u => u - 17.5, even(17.5, 28.8, 3)), null, () => [out(31.9 - 28.8), ...rows(u => u - 28.8, [31.9], [0, 1, 2], HALF)], () => [...rows(v => v - 57.9, [66.4, 69.1, 72.2, 74.7]), ...rows(v => v - 57.9, [59.7], [0, 1, 2], HALF)],
    () => rows(u => 35 - u, ENDS), null, null,
    () => [...[4, 5, 6].map(k => door(68.3 - bay(k) - 0.9, 0, 1.8, 'oak', 3.3)), ...rows(v => 68.3 - v, pairs([0, 1, 2, 3, 7, 8, 9, 10].map(bay)), [0]), ...rows(v => 68.3 - v, pairs(Array.from({ length: 11 }, (_, k) => bay(k))), upper)]
  ];
  U.shell(WALLS, GROUND, CEIL, { t: T, skin: 'du', ops: i => side[i]?.() || [] });
  for (let k = 1; k < FRONT.n; k++) { const v = FRONT.v0 + k * FRONT.bay; U.stopAt([0.15, v - 0.6], [0.15, v + 0.6], GROUND, CEIL, 0.15); }   // the pilasters

  // ======== the landing before the doors and its steps, the steps at the back ========
  P.lows.push({ ring: kit.ring(PORCH), y: 0 }); U.slab(-3, 0, PORCH); U.steps(-2.6, FRONT.mid, -1, 0, 18.3, 2.1, -1);
  for (const v of [28.95, 47.75]) U.stopAt([-4.7, v], [0.2, v], GROUND, 0.3, 0.25);
  U.steps(31.6, 17.2, 0, 1, 2, 1.2, YARD - 0.45, YARD); U.steps(31.9, 57.9, 0, -1, 2, 1.2, YARD - 0.45, YARD); U.low(YARD, box4(30.9, 32.3, 16.6, 17.2)); U.low(YARD, box4(31.2, 32.6, 57.9, 58.5));   // and the way through the wall there

  // ======== the stairs, the slabs ========
  const main = { a0: 34.5, a1: 41.5, foot: 11.7, head: 15.3, end: 17.35 };
  const wells = [fv.stairs({ ...main, lv: LV, style: 'white', open: true }), U.stairs({ a0: 29.2, a1: 33.98, foot: 10.7, head: 14.3, end: 16.68, lv: LV, down: YARD }), U.stairs({ a0: 29.32, a1: 34.48, foot: 65, head: 61.4, end: 58.42, lv: LV, down: YARD })];
  const VOID = box4(20.8, 33.5, 30.3, 45.7);   // the great hall goes through two storeys behind its gallery
  for (const k of upper) { U.slab(LV[k] - SLAB, LV[k], BODY, k === 2 ? [...wells, VOID] : wells); fv.trim([main.a0, main.foot], [main.a1, main.foot], LV[k] - SLAB, LV[k], 'white', 0.06); for (const a of [main.a0, main.a1]) fv.trim([a, main.foot], [a, main.end], LV[k] - SLAB, LV[k], 'white', 0.06); }
  U.slab(CEIL, ROOF, BODY); U.slab(ROOF, 18.8, box4(0, 5.5, 0, 76.7)); U.slab(ROOF, 18.8, box4(5.5, 34.5, 0, 5)); U.slab(ROOF, 18.8, box4(5.5, 35, 71.7, 76.7));

  // ======== the rooms along the corridors ========
  const corner = b => box4(0.5, b, 0.5, 7.3), corner1 = a => box4(a, 76.2, 0.5, 7.3);
  for (const k of storeys) {
    const y0 = LV[k], y1 = top(k), ch = y1 - y0, full = k < 3;
    bank(fv, k, 0.9, 7.3, 0.5, NORTH[k], { bare: [1, k > 0], high, first: corner, last: k ? corner1 : null }); if (!k) bank(fv, k, 0.9, 7.3, 46.52, NORTH0, { bare: [0, 1], high, last: corner1 });
    bank(fv, k, 15.9, 9.9, 8.35, BACK_L[k], { high }); bank(fv, k, 17, 9.9, 45.95, BACK_R[k], { high });
    // the wing towards Lāčplēša iela and the one towards Saules iela, each with its stairs
    bank(U, k, 0.5, 5.85, 7.3, LEFT[k], { bare: [1, 1], high }); bank(U, k, 14.1, 8.35, 15.98, LEFT_IN[k], { bare: [1, 1], high });
    bank(U, k, 76.2, 70.3, 7.3, RIGHT[k], { bare: [1, 1], high }); bank(U, k, 61.1, 67.9, 17.08, RIGHT_IN[k], { bare: [1, 1], high });
    U.wall([15.98, 8.35], [15.98, 14.35], y0, y1, [], WALL); U.wall([17.08, 60.85], [17.08, 67.9], y0, y1, [], WALL);
    U.wall([29.1, 8.35], [29.1, 14.35], k ? y0 : YARD, y1, [], WALL); U.wall([29.22, 60.85], [29.22, 67.9], k ? y0 : YARD, y1, [], WALL);
    U.wall([29.1, 8.35], [34, 8.35], y0, y1, [gap(1.2, 3.6, y0, 2.6)], WALL); U.wall([29.22, 67.9], [34.5, 67.9], y0, y1, [gap(1.3, 3.7, y0, 2.6)], WALL);
    U.room(k, box4(29.18, 34, 8.43, 16.7), 'cage', { ch, full, land: [[29.18, 10.7], [34, 10.7], [34, 8.43], [29.18, 8.43]], down: !k }); U.room(k, box4(29.3, 34.5, 58.4, 67.82), 'cage', { ch, full, land: [[29.3, 65], [34.5, 65], [34.5, 67.82], [29.3, 67.82]], down: !k });
    U.room(k, box4(7.38, 9.9, 5.93, 70.22), 'cor', { ch }); U.room(k, box4(9.9, 34, 5.93, 8.27), 'cor', { ch }); U.room(k, box4(9.9, 34.5, 70.22, 67.98), 'cor', { ch });
    // round the main stairs, before the doors of the middle wing
    U.room(k, box4(9.9, 17.37, 30.13, 45.87), 'grand', { ch, n: 0, well: k ? wells[0] : null, up: k < 3 ? wells[0] : null });
    U.wall([17.45, 30.3], [17.45, 45.7], y0, y1, [door(1.2, y0, 1.6, 'oak', 2.5), door(12.6, y0, 1.6, 'oak', 2.5)], WALL);
    U.thing(k, 'sign', 10.1, 10.16, 36, 40, 0.42, { up: 2.75, face: [-1, 0] }); U.thing(k, 'lift', 12.2, 13.4, 45.82, 45.87, 2.2, { face: [0, -1] });
    for (const [u, v, f] of [[9.45, 24.9, -1], [7.75, 34.6, 1], [9.45, 50.6, -1], [9.45, 57.6, -1]]) if (k || v !== 34.6) U.thing(k, 'chairs', u - 0.25, u + 0.25, v - 1.1, v + 1.1, 0.46, { face: [f, 0] });
    U.thing(k, 'chairs', 20.6, 22.8, 5.98, 6.44, 0.46, { face: [0, 1] }); U.thing(k, 'chairs', 20.6, 22.8, 69.7, 70.16, 0.46, { face: [0, -1] }); U.thing(k, 'plant', 16.4, 17, 30.6, 31.2, 1.6); U.thing(k, 'plant', 33.3, 33.8, 7.7, 8.2, 1.5); U.thing(k, 'plant', 33.8, 34.3, 68.05, 68.55, 1.5);
  }

  // ======== the vestibule behind the three doors ========
  U.wall([7.3, 30.18], [7.3, 46.52], 0, top(0), [4, 5, 6].map(k => door(bay(k) - 30.18 - 1.1, 0, 2.2, 'glass', 2.7)), WALL); U.room(0, box4(0.9, 7.22, 30.25, 46.45), 'vest', {});
  for (const v of [35.62, 41.08]) U.thing(0, 'column', 3.7, 4.2, v - 0.25, v + 0.25, top(0)); U.thing(0, 'counter', 3, 5.4, 31.2, 31.9, 1.1, { face: [0, 1], desk: true }); U.thing(0, 'notice', 2.6, 5.6, 45.7, 45.9, 2.1, { face: [0, -1] });

  // ======== the middle wing: the library; the great hall with its stage and gallery; two lecture rooms over it ========
  U.room(0, box4(17.53, 33.5, 30.3, 45.7), 'lib', { n: 1 }); for (const u of [22.6, 28]) for (const v of [35.4, 40.6]) U.thing(0, 'column', u - 0.2, u + 0.2, v - 0.2, v + 0.2, top(0));
  U.thing(0, 'counter', 19.6, 20.3, 36.2, 39.8, 1.05, { face: [-1, 0], desk: true }); for (let i = 0; i < 6; i++) { U.thing(0, 'books', 23.4 + i * 1.6, 23.9 + i * 1.6, 41.4, 45, 2.1, {}); U.thing(0, 'table', 23 + i * 1.75, 23.9 + i * 1.75, 31.2, 32.8, 0.75, { chairs: 4 }); } for (let i = 0; i < 3; i++) for (const v of [36, 38.4]) U.thing(0, 'table', 24 + i * 3, 25.6 + i * 3, v, v + 0.9, 0.75, { chairs: 4 });
  const [h0, h1] = [LV[1], LV[2]]; U.room(1, box4(17.53, 33.5, 30.3, 45.7), 'great', { n: 2, ch: top(2) - h0 }); U.room(2, box4(17.53, 20.8, 30.3, 45.7), 'great', { n: 2, bare: true, ghost: true });
  P.halves.push({ ring: kit.ring(box4(17.53, 20.8, 30.3, 45.7)), y: h1, edge: [U.at([20.8, 30.3]), U.at([20.8, 45.7])], th: SLAB, wood: true }); U.rail([20.8, 30.3], [20.8, 45.7], h1, 'white');
  for (const v of [34.2, 41.8]) U.thing(1, 'column', 20.3, 20.7, v - 0.2, v + 0.2, h1 - SLAB - h0);
  U.deck(h0, h0 + 0.9, box4(29.6, 33.5, 30.3, 45.7)); U.stopAt([29.6, 32], [29.6, 44], h0, h0 + 0.9, 0.02); for (const [a, b] of [[30.5, 32], [44, 45.5]]) { fv.ramp(a, b, 28, 29.6, h0, h0 + 0.9, { stair: true, style: 'wood' }); }
  for (const [p, q] of [[30.3, 30.5], [45.5, 45.7]]) U.stopAt([29.6, p], [29.6, q], h0, h0 + 0.9, 0.02); for (const v of [32, 44]) U.stopAt([28, v], [29.6, v], h0, h0 + 0.9, 0.02);
  for (let i = 0; i < 4; i++) for (const [a, b] of [[32.9, 37.4], [38.6, 43.1]]) U.thing(1, 'seats', 21.6 + i * 1.45, 22.1 + i * 1.45, a, b, 0.92, { face: [1, 0] });
  U.thing(1, 'piano', 30.6, 32, 41.6, 43.1, 1.05, { y: h0 + 0.9 }); U.thing(1, 'lectern', 30.2, 30.7, 35.4, 36, 1.15, { y: h0 + 0.9, face: [-1, 0] });
  { const k = 3, y0 = LV[3], y1 = CEIL; U.room(k, box4(17.53, 20.3, 30.3, 45.7), 'cor', {}); U.wall([20.38, 30.3], [20.38, 45.7], y0, y1, [door(6, y0, 1.1, 'oak', high), door(8.3, y0, 1.1, 'oak', high)], WALL); U.wall([20.38, 38], [33.5, 38], y0, y1, [], WALL);
    for (const [w, e, n] of [[30.3, 1, 401], [45.7, -1, 402]]) furnish(U, U.room(k, box4(20.46, 33.5, w, 38), 'class', { n, ch: y1 - y0 }), { a0: 20.38, a1: 33.5, w, c: 38, e, flip: true, k }); }

  // ======== the bots ========
  for (const k of [4, 5, 6]) { U.way(0.65, bay(k), 1, 0, 1.5); U.way(7.3, bay(k), 1, 0, 1.8); } for (const v of [8, 14, 20, 26, 32, 38.35, 44.6, 50, 56, 62, 68]) U.way(8.6, v, 0, 1); for (const u of [12, 18, 24, 30]) { U.way(u, 7.1, 1, 0); U.way(u, 69.1, 1, 0); }
  for (const v of [32.3, 43.7]) { U.way(10.8, v, 1, 0); U.way(17.45, v, 1, 0, 1.4); } for (const u of [22, 27, 32]) U.way(u, 34.2, 1, 0); U.way(21.3, 38, 0, 1); U.way(21.3, 41.6, 0, 1);
  U.way(31.5, 8.35, 0, 1, 2); U.way(31.72, 67.9, 0, 1, 2); U.way(30.35, 12.5, 0, 1, 1.8); U.way(30.6, 63.2, 0, 1, 1.8); U.way(31.6, 17, 0, 1, 1.2); U.way(31.9, 58.1, 0, 1, 1.2);
  // two marksmen go up the main stairs to the middle window over the doors
  for (const topmost of [1, 3]) {
    const v = FRONT.mid, path = [[-6, v, -1], [-1.4, v, 0], [0.65, v, 0], [7.3, v, 0], [8.6, 39.8, 0], [11, 39.8, 0]];
    for (let k = 0; k < topmost; k++) { const y = (LV[k] + LV[k + 1]) / 2; if (k) path.push([11, 39.8, LV[k]]); path.push([11.7, 39.8, LV[k]], [15.3, 39.8, y], [16.3, 39.8, y], [16.3, 36.2, y], [15.3, 36.2, y], [11.7, 36.2, LV[k + 1]], [11, 36.2, LV[k + 1]]); }
    U.post([...path, [8.6, v, LV[topmost]], [7.3, v, LV[topmost]], [1.5, v - PAIR, LV[topmost]]], [-1, 0]);
  }

  const outer = kit.ring(OUTER), rings = [[box4(0, 5.5, 0, 76.7), 18.8], [box4(5.5, 34.5, 0, 5), 18.8], [box4(5.5, 35, 71.7, 76.7), 18.8], [BODY, ROOF]].map(([q, y]) => ({ ring: q.flat(), y }));
  return {
    id: ID, key: 'du', house: true, hand: true, landmark: true, bare: true, tight: true, f: F, floor: FLOOR, yb: 0, lv: LV, floors: LV.length, fh: 3.95, slab: SLAB, h: 20, ceil: 60, outer, inner: outer, drop: [],
    doors: [], gaps: [], wins: P.wins, parts: P.parts, stops: P.stops, furn: P.furn, rails: [], bars: P.rails, decks: P.decks, trims: P.trims, halves: P.halves, flights: P.flights, entries: P.entries, pits: P.pits, lows: P.lows, slabs: P.slabs, holes: LV.map(() => []), navs: P.navs, posts: P.posts, rooms: P.rooms, plan: P.walls,
    botWalls: () => P.stops.filter(s => s.y0 < 0.3 && s.y1 > 0.5).map(s => s.r),
    roof(x, z) { const q = inRing(rings, ...lmL(F, x, z)); return q && FLOOR + q.y; }
  };
}
const mainBuilding = () => PLAN ||= build();
// the plan of the building; null when the data no longer has it under its number
function duPlan(records, dec) {
  const r = records[ID]?.[7] && dec(records[ID][7]), [x, z] = lmW(F, 8, 38); if (!r || !pip(x, z, r)) return null;
  return mainBuilding();
}

export { BODY, CEIL as DU_CEIL, F as DU_FRAME, FLOOR as DU_FLOOR, FRONT, LV as DU_LV, PORCH, YARD, bay, duPlan, mainBuilding };

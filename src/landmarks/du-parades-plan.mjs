import { pip } from '../buildings/warehouses.mjs';
import { lmL, lmW } from './frame.mjs';
import { box4, door, gap, inRing, pane, planKit } from './plan-kit.mjs';
import { furnish } from './du-rooms.mjs';

/* ---------- the new building of the university, Parādes iela 1, from the inside ----------
   One plan for the page (src/buildings/buildings.js, university.js, du-in.js) and for the game server (server/world.mjs),
   through hand-plans.mjs. The frame is LMF.p1: u along the wing to the north-east, v along the one towards Parādes iela;
   heights over the floor of the ground floor (FLOOR, absolute).

   The outline is the cadastre's, the heights of the parts and the shape of the roofs are the lidar's of 2021; the rooms of
   the ground floor follow the plan of the university (du.lv: the rooms 101–130, the lecture halls 111–118, the assembly
   hall, the way to the gym), those of the storeys over it lie on the same grid of 3 m that the windows show. The library
   over the entrance, the observatory in the tower and its dome on the roof stand where the photographs have them.

   Three wings with a corridor in the middle: V along v, D across the bend, H along u. Each has its own coordinates: a along
   the wing (v, metres from the bend, u), d across it from the outer wall (0) to the inner one (16). D goes on to both
   sides: d < 0 the lecture halls, d > 16 the lobby, the assembly hall, the library. */
const F = [-2088.2, 1366.8, 0.8607, -0.5090], ID = 243, FLOOR = 0.6;
const LV = [0, 3.3, 6.6, 9.9, 14.35], SLAB = 0.25, CEIL = 12.95;   // the last: the room of the observatory over the end tower
const Q = Math.SQRT1_2, C0 = 6.9, C1 = 10.3;   // the two walls of the corridor
const V = ([v, d]) => [13.5 + d, v], D = ([a, d]) => [13.5 + (a + d) * Q, 53.5 + (d - a) * Q], H = ([u, d]) => [u, 17.5 + d];
const TV = ([n, e]) => [13.5 + (e + n) * Q, 102 + (e - n) * Q], TH = ([n, e]) => [96.1 + (e - n) * Q, 17.5 + (e + n) * Q];   // the end towers: e along the slanting front, n into the house
const TOP = { eave: 14.35, flat: 17.2, hall: 7.5, low: 6.05, strip: 4.2, halls: 6.45, service: 4.1, ent: 2.35, gym: 3.35, dome: 21.4 };
const PIT = -1.35, YARD = -5;   // the floor of the gym; under the open sky
const SILL = 1, HEAD = 2.4, WIDE = 2.1;   // the windows of the wings

// ---- the outlines of the parts, in the frame of the house
const WING = [[13.5, 102], [13.5, 53.5], [49.5, 17.5], [96.1, 17.5], [110.2, 31.6], [108.4, 33.4], [96.1, 33.4], [75.7, 33.4], [69.6, 33.4], [56.2, 33.4], D([24.75, 16]), [29.5, 60.1], [29.5, 73.8], [29.5, 102.7], [29.5, 111.5], [26.2, 114.7]];
const HALL = [D([24.75, 16]), D([24.75, 51.76]), [76, 71.2], [78.7, 68.8], [78.7, 57.7], [69.6, 48.6], [69.6, 33.4], [56.2, 33.4]];   // the assembly hall and the cafe
const LOW = [[29.5, 73.8], [61.3, 73.7], [78.3, 90.5], [89.6, 84.6], [76, 71.2], D([24.75, 51.76]), D([24.75, 16]), [29.5, 60.1]];   // the lobby and the library over the entrance
const SERVICE = [[69.6, 33.4], [75.7, 33.4], [75.7, 41.5], [78.7, 44.2], [78.7, 57.7], [69.6, 48.6]];
const STRIP = [[0.5, 0], [1.06, -11.1], [3.54, -13.6], [7, -13.7], [7, -7.5], [43.75, -7.5], [43.75, -13.8], [46.4, -13.7], [49.3, -11.8], [49.35, 0]].map(D);   // the low part before the lecture halls
const HALLS = [[7, -7.5], [7, -13.7], [6.8, -18.6], [10.3, -21.65], [19.3, -21.7], [21.6, -24.3], [28.6, -24.7], [31.3, -21.7], [40.1, -21.85], [43.5, -18.7], [43.75, -13.8], [43.75, -7.5]].map(D);
const ENT = [[78.3, 90.5], [89.6, 84.6], [103.6, 84.4], [103.7, 95.2], [103.7, 96.9], [92.3, 96.9], [85.6, 90.7]], GYM = [[103.5, 43.9], [116.2, 43.7], [116.4, 85], [114.2, 84.8], [103.7, 95.2], [103.6, 84.4]];
const SET = D([24.75, 41.1]), BACK = D([24.75, 73.55]);   // the wall of the ground floor under the library stands back behind the columns: from the entrance to the end of the wing
const RECESS = [[50.5, 73.8], [61.3, 73.7], [78.3, 90.5], BACK, SET, [54.5, 70], [50.5, 70]];
const TOWER_V = [[13.5, 102], [14.2, 102.7], [29.5, 102.7], [29.5, 111.5], [26.2, 114.7]], TOWER_H = [[96.1, 17.5], [110.2, 31.6], [108.4, 33.4], [96.1, 33.4]];
const OUTER = [[13.5, 102], [13.5, 53.5], ...STRIP.slice(0, 4), ...HALLS.slice(2, 11), ...STRIP.slice(7), [49.5, 17.5], [96.1, 17.5], [110.2, 31.6], [108.4, 33.4], [75.7, 33.4], [75.7, 41.5], [78.7, 44.2], [78.7, 68.8], [76, 71.2], [89.6, 84.6], [103.6, 84.4], ...GYM.slice(0, 5), [103.7, 96.9], [92.3, 96.9], [85.6, 90.7], [78.3, 90.5], [61.3, 73.7], [29.5, 73.8], [29.5, 111.5], [26.2, 114.7]];
// the attic behind the ledge of the roof and its slope: the wings' outline drawn in by w, up to the end towers
const attic = w => { const q = w * Math.tan(Math.PI / 8); return [[13.5 + w, 102.7], [13.5 + w, 53.5 + q], [49.5 + q, 17.5 + w], [96.1, 17.5 + w], [96.1, 33.4 - w], [56.2 - q, 33.4 - w], [29.5 - w, 60.1 - q], [29.5 - w, 102.7]]; };
const ATTIC = Array.from({ length: 6 }, (_, i) => [attic(2.3 + 0.46 * i), 15.4 + 0.36 * i]);   // its slope in steps one walks up: [outline, height]
const DOME = { u: 19.3, v: 100.6, r: 2.5, n: 12 }, domeRing = (r = DOME.r) => Array.from({ length: DOME.n }, (_, i) => { const a = (i + 0.5) / DOME.n * 2 * Math.PI; return [DOME.u + r * Math.cos(a), DOME.v + r * Math.sin(a)]; });
const LIFTS = [[[23.8, 57.77], [23.8, 60.1], [29.5, 60.1], D([6.65, C1])], [[53.77, 27.8], [56.2, 27.8], [56.2, 33.4], D([44.4, C1])]];   // the shafts in the two bends
// the columns of the open ground floor and those under the library
const COLUMNS = [...[13, 19, 25, 31, 37].map(a => [a, 0.2]), ...[7.2, 13, 19, 25, 31, 37, 43].flatMap(a => [[a, C0], [a, C1]]), ...[12.6, 18.7, 31, 37.4].map(a => [a, 15.8])].map(D);
const POSTS = [[51.4, 73.4], [56.4, 73.4], ...[0.4, 4.8, 9.2, 13.6, 18, 22.4].map(s => [61.2 + s * 0.711 + 0.25, 73.7 + s * 0.703 - 0.25])];

/* ---- the rooms along the corridors, storey by storey: what each is and the coordinate it ends at (metres along the wing) */
const parse = s => s.split(' ').map(q => { const [kind, end] = q.split(':'); return [kind, +end]; });
const VW = ['cloak:69.6 class:78.6 office:81.6 class:90.6 office:96.6', 'class:69.6 class:75.6 office:78.6 class:87.6 class:96.6', 'class:66.6 lab:78.6 office:81.6 class:90.6 class:96.6', 'class:69.6 office:72.6 class:81.6 pc:90.6 office:96.6'].map(parse);
const VE = ['wc:66.6 shop:73.8 class:81.6 office:84.6 class:93.6 office:96.6 wc:102.7', 'wc:66.6 gate:73.8 class:81.6 office:84.6 class:93.6 class:102.7', 'wc:66.6 class:75.6 office:78.6 class:87.6 pc:96.6 office:102.7', 'wc:66.6 lab:75.6 lab:84.6 office:87.6 class:96.6 office:102.7'].map(parse);
const DO = [null, 'class:9 office:12 class:21 pc:27 office:30 class:39 class:48', 'class:12 class:21 office:24 office:27 class:36 class:48', 'lab:12 office:15 lab:24 class:33 office:36 class:48'].map(q => q && parse(q));
const DI = [null, 'store:28.2 pc:37.2 store:44.4', 'class:16.2 office:19.2 class:28.2 office:34.2 class:44.4', 'office:13.2 class:22.2 pc:31.2 office:34.2 class:44.4'].map(q => q && parse(q));
const HO = ['class:65.7 office:71.7 class:80.7 office:86.7 office:92.7', 'class:65.7 class:74.7 office:77.7 class:86.7 office:92.7', 'office:62.7 class:71.7 lab:83.7 class:92.7', 'class:65.7 pc:74.7 office:77.7 class:86.7 office:92.7'].map(parse);
const HI = ['office:62.7 store:65.7 pass:69.45 class:77.7 class:86.7 wc:95.7', 'store:65.7 pc:74.7 class:83.7 wc:89.7 office:95.7', 'class:65.7 office:71.7 class:80.7 wc:86.7 class:95.7', 'lab:68.7 office:74.7 class:83.7 wc:89.7 office:95.7'].map(parse);

let PLAN = null;
function build() {
  const kit = planKit(F, LV, SLAB), P = kit.P, U = kit.view(), v = kit.view(V), d = kit.view(D), h = kit.view(H), tv = kit.view(TV), th = kit.view(TH), storeys = [0, 1, 2, 3], upper = [1, 2, 3];
  const top = k => (k === 3 ? CEIL : LV[k + 1] - SLAB);

  // ======== the outer walls ========
  const win = (c, w, y, y1 = y + HEAD - SILL, o = {}) => pane(c - w / 2, c + w / 2, y, y1, { split: 2, ...o }), narrow = (c, w, k, o = {}) => win(c, w, LV[k] + SILL, LV[k] + HEAD, { split: 1, ...o });
  const cells = (from, n) => Array.from({ length: n }, (_, i) => from + (i + 0.5) * 3), rows = (list, ks, at) => ks.flatMap(k => list.map(c => win(at(c), WIDE, LV[k] + SILL)));
  const ribbon = (a, n, y, y1, w = 1.35, o = {}) => Array.from({ length: n }, (_, i) => pane(a + i * w + 0.03, a + (i + 1) * w - 0.03, y, y1, o));
  const dark = { dark: true }, landing = c => upper.map(k => win(c, 1.5, LV[k] - 0.55, LV[k] + 0.85)), front = c => [win(c, 3, 0.75, 2.55, dark), ...upper.map(k => win(c, 3, LV[k] + 0.75, LV[k] + 2.55, dark))];
  const wing = [
    () => [...rows([...cells(60.6, 12), 98.1], storeys, c => 102 - c), ...landing(102 - 58.5), ...upper.map(k => narrow(102 - 55, 1.5, k))],
    () => rows(cells(3, 15), upper, c => c),
    () => [...rows([...cells(56.7, 12), 94.2], storeys, c => c - 49.5), ...landing(5), ...upper.map(k => narrow(1.6, 1.5, k))],
    L => [...front(7.4), ...upper.map(k => narrow(L - 2.6, 1.4, k, dark))],
    () => [door(0.45, 0, 1.4, 'out', 2.3), ...upper.map(k => narrow(1.15, 1.4, k, dark))],
    () => storeys.map(k => narrow(108.4 - 99, 1.2, k, dark)),
    () => [...rows(cells(80.7, 5), [0], c => 96.1 - c), ...rows(cells(77.7, 6), upper, c => 96.1 - c)],
    () => rows([73.2], upper, c => 75.7 - c),
    () => rows(cells(56.7, 4), [2, 3], c => 69.6 - c),
    L => rows(cells(25.2, 6), [2, 3], c => L + 24.75 - c),
    () => rows(cells(7.2, 6), [2, 3], c => 24.75 - c),
    () => rows(cells(60.6, 4), [2, 3], c => c - 60.1),
    () => [...rows(cells(75.6, 9), storeys, c => c - 73.8), ...rows([74.95], [2, 3], c => c - 73.8)],
    () => storeys.map(k => narrow(3.6, 1.2, k, dark)),
    () => [door(1.65, 0, 1.4, 'out', 2.3), ...upper.map(k => narrow(2.35, 1.6, k, dark))],
    L => [...front(L - 7.4), ...upper.map(k => narrow(1.7, 1.4, k, dark))]
  ];
  U.shell(WING, 0, TOP.eave, { foot: i => ({ 1: 3.95, 7: 3.85, 8: 7.4, 9: 7.4, 10: 5.8, 11: 5.8 })[i], ops: (i, L) => wing[i](L) });
  // the assembly hall over the low roofs round it, its court side down to the ground
  U.shell(HALL, 0, TOP.hall + 0.25, { skin: 'dark', foot: i => ({ 0: 5.8, 1: 5.8, 4: 3.85, 5: 3.85 })[i], skip: i => i > 5, ops: i => (i === 3 ? [door(1.4, 0, 1.5, 'out', 2.3)] : []) });
  // the upper floor over the entrance: the ribbons of windows of the lobby front and of the library
  U.shell(LOW, 3.05, TOP.low + 0.4, { foot: i => (i === 2 ? 2.35 : undefined), skip: i => i > 3, ops: i => (i === 0 ? [2, 11.8, 21.6].flatMap(a => ribbon(a, 6, 4.15, 5.4)) : i === 1 ? [1.4, 8.8, 16.2].flatMap(a => ribbon(a, 5, 4.15, 5.4)) : i === 3 ? [1.4, 10.2].flatMap(a => ribbon(a, 5, 4.15, 5.4)) : []) });
  // the ground floor under it: the front of the lobby, the recess with the glass doors, the rooms beside the way to the gym
  const G = [[29.5, 73.8], [50.5, 73.8], [50.5, 70], [54.5, 70], SET, BACK, [89.6, 84.6], [76, 71.2], [60, 60]], GL = Math.hypot(SET[0] - 54.5, SET[1] - 70), glass = a => ({ a, b: a + 1.8, y0: 0, y1: 2.35, pass: true, leaf: 'glass' });
  U.shell(G, 0, 3.05, {
    skip: i => i === 5 || i > 6, ops: i => [() => [...ribbon(2.5, 5, 0.9, 1.75, 1.5), ...ribbon(11.5, 5, 0.9, 1.75, 1.6)], () => [], () => [pane(0.5, 3.5, 0.1, 2.5, { split: 2, ...dark })],
      () => [pane(0.15, 1.35, 0.1, 2.5, dark), glass(1.45), pane(3.35, GL - 3.35, 0.1, 2.5, dark), glass(GL - 3.25), pane(GL - 1.35, GL - 0.15, 0.1, 2.5, dark)],
      () => [2.5, 11.2, 20].flatMap(a => ribbon(a, 5, 1, 2.35)), () => [], () => [1.6, 7.2, 12.8].flatMap(a => ribbon(a, 3, 1, 2.35))][i]()
  });
  U.shell(SERVICE, 0, TOP.service + 0.25, { skin: 'dark', skip: i => i === 0 || i > 3, ops: i => (i === 1 ? ribbon(1.5, 3, 1.1, 2.3) : i === 3 ? [door(2.2, 0, 1.2, 'out'), ...ribbon(6, 3, 1.1, 2.3)] : []) });
  // the lecture halls on the outer corner: the low part along the wing, the three halls behind it
  U.shell(STRIP, 0, TOP.strip + 0.2, { skin: 'dark', skip: i => i > 2 && i < 6 || i === 9, ops: i => (i === 0 || i === 8 ? ribbon(3, 4, 1.2, 2.5) : i === 7 ? [door(1.1, 0, 1.3, 'out')] : []) });
  U.shell(HALLS, 0, TOP.halls + 0.2, { skin: 'dark', foot: i => (i === 0 || i > 9 ? 3.95 : undefined), ops: i => ({ 1: () => ribbon(0.8, 2, 4.6, 5.8), 3: () => ribbon(1.8, 4, 4.6, 5.8), 5: () => ribbon(0.8, 4, 4.6, 5.8), 7: () => ribbon(1.8, 4, 4.6, 5.8) })[i]?.() || [] });
  // the low back entrance and the gym, both 1.35 m lower
  const pass = { a: 5, b: 6.8, y0: PIT, y1: 0.95, pass: true, leaf: 'glass' };
  U.shell(ENT, PIT, TOP.ent + 0.25, { skin: 'dark', skip: i => i === 0 || i === 2, ops: i => (i === 1 ? ribbon(2, 7, 0.3, 1.5) : i === 4 ? [...ribbon(1, 2, 0.1, 1.4), pass, ...ribbon(7.6, 2, 0.1, 1.4)] : i === 5 ? ribbon(2.6, 3, 0.1, 1.4) : []) });
  U.face(ENT[0], BACK, [76, 84], PIT, 2.35, [], { skin: 'dark' });   // its end in the recess
  const high = (n, a, step) => Array.from({ length: n }, (_, j) => win(a + j * step, 2.4, 1.6, 2.7));
  U.shell(GYM, PIT, TOP.gym + 0.25, { skin: 'dark', foot: i => (i === 4 ? 2.35 : undefined), ops: i => (i === 1 ? high(11, 3.4, 3.45) : i === 5 ? [...high(9, 4.6, 4), door(19.4, PIT, 1.4, 'out')] : []) });

  // ======== under the open sky and lower than the ground floor; the steps before the doors ========
  const nu = (70 - SET[1]) / GL, nv = (SET[0] - 54.5) / GL, out = (s, o) => [(54.5 + SET[0]) / 2 + nv * s + nu * o, (70 + SET[1]) / 2 - nu * s + nv * o], porch = [out(-3.4, 0), out(3.4, 0), out(3.4, 1.5), out(-3.4, 1.5)];   // before the glass doors: s along them, o out from them
  P.lows.push({ ring: kit.ring(porch), y: 0 }); U.slab(-3, 0, porch); for (const [p, q] of [[1, 2], [3, 0]]) U.rail(porch[p], porch[q], 0);
  U.steps(...out(0, 1.5), nu, nv, 6.8, 2.1, -1.2);
  U.low(YARD, RECESS); U.low(PIT, ENT); U.low(PIT, GYM);
  tv.steps(1.93, 17.96, 0, 1, 2, 3.2, -1.6); th.steps(1.4, 19.94, 0, 1, 1.8, 3.2, -1.6);
  U.steps(78.7, 66.65, 1, 0, 2, 3, -1.55); U.steps(78.7, 47, 1, 0, 1.7, 3, -1.55); d.steps(47.86, -12.74, 0.548, -0.836, 1.6, 0.9, -0.4);
  d.steps(25.72, 73.75, 0, 1, 1.7, 3, PIT, 0, { inside: true, stair: true, style: 'brick' });   // down to the gym

  // ======== the stairs, the lifts, the slabs, the roofs ========
  for (const q of LIFTS) U.mass(0, 18, q);
  const cage = { foot: 15.7, head: 12.1, end: 10.6, a0: 0.35, a1: 4.4 }, small = { foot: 5.3, head: 1.9, end: 0.3, lv: LV.slice(0, 4) };
  const wells = [tv.stairs({ ...cage, lv: LV }), th.stairs({ ...cage, lv: LV.slice(0, 4) }), v.stairs({ ...small, a0: 56.58, a1: 60.42, first: -1 }), h.stairs({ ...small, a0: 52.58, a1: 56.42 })];
  for (const k of upper) U.slab(LV[k] - SLAB, LV[k], WING, wells);
  U.slab(CEIL, TOP.eave, WING, [wells[0]]);
  ATTIC.forEach(([q, y], i) => (i ? U.slab(ATTIC[i - 1][1], y, q) : U.mass(TOP.eave, y, q))); U.mass(TOP.eave, TOP.flat, TOWER_H);
  U.shell(TOWER_V, TOP.eave, TOP.flat, { skin: 'dark', attic: true, ops: (i, L) => (i === 1 ? [door(12.95, LV[4], 1.2, 'out', 2.05)] : i === 4 ? [win(L - 7.4, 3, LV[4] + 0.75, LV[4] + 2.2, dark)] : i === 2 ? [win(4.4, 2.4, LV[4] + 0.8, LV[4] + 2.2, dark)] : []) });
  U.slab(TOP.flat - SLAB, TOP.flat, TOWER_V);
  const ledge = kit.view(([e, w]) => [13.5 + e, w]);   // the steel stair from the ledge onto the flat roof
  ledge.ramp(13.8, 14.9, 101.7, 97.4, TOP.eave, TOP.flat, { th: 0.12, stair: true, style: 'steel' }); ledge.slab(TOP.flat - 0.12, TOP.flat, box4(11.2, 14.9, 96.1, 97.4));
  ledge.rail([13.8, 101.7], [13.8, 97.5], TOP.flat, 'none'); ledge.rail([14.9, 97.4], [14.9, 96.1], TOP.flat); ledge.rail([14.9, 96.1], [11.5, 96.1], TOP.flat); ledge.stopAt([13.8, 101.7], [13.8, 97.4], TOP.eave, TOP.flat + 1, 0.03); ledge.stopAt([14.9, 101.7], [14.9, 97.4], TOP.eave, TOP.flat + 1, 0.03);
  P.rails.push({ style: 'steel', slope: [ledge.at([14.9, 101.7]), ledge.at([14.9, 97.4])], ya: TOP.eave, yb: TOP.flat });
  U.shell(domeRing(), TOP.flat, TOP.flat + 2.1, { skin: 'dome', t: 0.06, ops: (i, L) => (i === 9 ? [door(0.12, TOP.flat, L - 0.24, 'out', 1.95)] : []) });
  U.slab(TOP.flat + 2.1, TOP.flat + 3.4, domeRing()); U.slab(TOP.flat + 3.4, TOP.dome, domeRing(1.6));
  U.slab(TOP.hall - 0.3, TOP.hall, HALL); U.slab(TOP.low - 0.25, TOP.low, LOW); U.slab(TOP.service - 0.25, TOP.service, SERVICE); U.slab(TOP.strip - 0.25, TOP.strip, STRIP); U.slab(TOP.halls - 0.25, TOP.halls, HALLS); U.slab(TOP.ent - 0.25, TOP.ent, ENT); U.slab(TOP.gym - 0.25, TOP.gym, GYM);
  U.slab(3.05, TOP.hall, [D([24.75, 16]), D([43.13, 16]), D([43.13, 19.2]), D([26.8, 19.2]), D([26.8, 53.2]), D([24.75, 51.76])]); U.slab(3.55, TOP.hall, [[56.2, 33.4], [69.6, 33.4], [69.6, 48.6], D([43.13, 19.2]), D([43.13, 16])]);   // over the foyer and the corridor beside the hall, over the cafe
  U.slab(3.05, 3.3, [[29.5, 73.8], [61.3, 73.7], [78.3, 90.5], [89.6, 84.6], [76, 71.2], D([24.75, 51.76]), [61.6, 66.6], [29.5, 66.6]]);   // the floor of the library

  // ======== the rooms along the corridors ========
  const EDGE = 0.3, INNER = 15.7;
  /* A row of rooms of the storey k along the corridor wall c, the windows at w; from: where it starts; ends: outlines of
     the first and the last room where they are no rectangles; bare: no wall at its start, at its end */
  const bank = (view, k, w, c, from, list, { first, last, bare = [], tail = 0, more = [] } = {}) => {
    const y0 = LV[k], y1 = top(k), ops = more.slice(); let a = from;
    list.forEach(([kind, b], i) => {
      const e = Math.sign(c - w), flip = (i + k) % 2 === 1, n = k * 100 + P.rooms.length % 90 + 1, at = flip ? b - 0.45 - 1.1 : a + 0.45;
      if (i ? true : !bare[0]) view.wall([a, w], [a, c], y0, y1, [], 0.07);
      if (kind === 'pass') ops.push(gap(a + 0.9 - from, a + 2.5 - from, y0, 2.4)); else if (kind === 'gate') ops.push(gap((a + b) / 2 - 1.1 - from, (a + b) / 2 + 1.1 - from, y0, 2.4)); else if (kind === 'cloak') ops.push(gap(a + 0.6 - from, a + 1.8 - from, y0, 2.4), { a: a + 2.6 - from, b: b - 0.8 - from, y0: y0 + 1.05, y1: y0 + 2.4 });
      else ops.push(door(at - from, y0, 1.1, kind === 'wc' ? 'plain' : 'oak'));
      const pts = i === 0 && first ? first(b) : i === list.length - 1 && last ? last(a) : box4(a, b, w, c), r = view.room(k, pts, kind, { n, ch: y1 - y0 });
      furnish(view, r, { a0: a, a1: b, w, c, e, flip, k }); a = b;
    });
    if (!bare[1]) view.wall([a, w], [a, c], y0, y1, [], 0.07);
    view.wall([from, c], [a + tail, c], y0, y1, ops, 0.08);
    return a;
  };
  for (const k of storeys) {
    const y0 = LV[k], y1 = top(k);
    // the wing towards Parādes iela, its end tower
    v.wall([56.5, EDGE], [56.5, C0], y0, y1, [], 0.08); v.wall([60.5, EDGE], [60.5, C0], y0, y1, [], 0.08); v.wall([k ? 56.36 : 56.5, C0], [60.5, C0], y0, y1, [gap(0.9, 3.3, y0, 2.45)], 0.08);
    bank(v, k, EDGE, C0, 60.5, [...VW[k], [k ? 'office' : 'class', 102]], { bare: [1, 1], tail: 6.75, last: a => [[a, EDGE], [a, C0], [108.7, C0], [102.1, EDGE]] });
    bank(v, k, INNER, C1, 60.1, VE[k], { bare: [1, 0] });
    tv.wall([0.3, 10.52], [4.5, 10.52], y0, y1, [], 0.08); tv.wall([4.48, 10.5], [4.48, 17.7], y0, y1, [gap(5.3, 6.9, y0, 2.45)], 0.08);
    tv.room(k, [[0.3, 10.6], [4.4, 10.6], [4.4, 17.7], [0.3, 17.7]], 'cage', { ch: y1 - y0, land: [[0.3, 15.7], [4.4, 15.7], [4.4, 17.7], [0.3, 17.7]], full: true });
    v.room(k, [[60.1, C0], [60.1, C1], [102.7, C1], [102.7, INNER], [111.2, INNER], [105.9, C1], [106.2, 10.6], [109.2, 7.64], [108.7, C0]], 'cor', { ch: y1 - y0 });
    v.room(k, box4(56.58, 60.42, EDGE, C0), 'cage', { ch: y1 - y0, land: box4(56.58, 60.42, 5.3, C0), full: k < 3 });
    // the wing to the north-east
    h.wall([52.5, EDGE], [52.5, C0], y0, y1, [], 0.08); h.wall([56.5, EDGE], [56.5, C0], y0, y1, [], 0.08); h.wall([k ? 52.36 : 52.5, C0], [56.5, C0], y0, y1, [gap(0.9, 3.3, y0, 2.45)], 0.08);
    bank(h, k, EDGE, C0, 56.5, [...HO[k], [k === 2 ? 'class' : 'office', 96.1]], { bare: [1, 1], tail: 6.8, last: a => [[a, EDGE], [a, C0], [102.9, C0], [96.2, EDGE]] });
    bank(h, k, INNER, C1, 56.2, HI[k], { bare: [1, 0] });
    th.wall([0.3, 10.52], [4.5, 10.52], y0, y1, [], 0.08); th.wall([4.48, 10.5], [4.48, 17.45], y0, y1, [gap(5.25, 6.75, y0, 2.45)], 0.08);
    th.room(k, [[0.3, 10.6], [4.4, 10.6], [4.4, 17.5], [2.3, 19.7], [0.3, 19.7]], 'cage', { ch: y1 - y0, land: [[0.3, 15.7], [4.4, 15.7], [4.4, 17.5], [2.3, 19.7], [0.3, 19.7]], full: k < 3 });
    h.room(k, [[56.2, C0], [102.9, C0], [103.3, 7.64], [100.4, 10.6], [100.1, C1], [105.3, 15.6], [95.7, INNER], [95.7, C1], [56.2, C1]], 'cor', { ch: y1 - y0 });
    h.room(k, box4(52.58, 56.42, EDGE, C0), 'cage', { ch: y1 - y0, land: box4(52.58, 56.42, 5.3, C0), full: k < 3 });
    if (!k) continue;
    // the wing across the bend: over the lobby and the lecture halls
    const [bx, bz] = [2.86, 48.05];
    bank(d, k, EDGE, C0, bx, DO[k].map(([q, b], i, l) => [q, i === l.length - 1 ? bz : b]), { bare: [1, 1], first: b => [[0.2, 0.25], [-2.02, 2.27], [2.6, 6.9], [b, C0], [b, EDGE]], last: a => [[a, EDGE], [a, C0], [48.3, 6.9], [52.9, 2.27], [50.7, 0.25]] });
    d.room(k, k === 1 ? [[bx, C0], [bz, C0], [46.65, C1], [24.75, C1], [24.75, INNER], [6.65, INNER], [6.65, C1], [4.26, C1]] : [[bx, C0], [bz, C0], [46.65, C1], [4.26, C1]], 'cor', { ch: y1 - y0 });
    U.room(k, [[20.4, 56.36], [23.8, 57.77], [23.8, 60.1], [20.4, 60.1]], 'cor', { ch: y1 - y0 }); U.room(k, [[52.36, 24.4], [56.2, 24.4], [56.2, 27.8], [53.77, 27.8]], 'cor', { ch: y1 - y0 });
    bank(d, k, INNER, C1, k === 1 ? 24.75 : 6.65, DI[k], { bare: [k > 1, 1] });
  }
  // the inner faces under the walls that start over a low roof
  v.wall([60.1, 15.85], [73.8, 15.85], 0, 5.8, [door(9.4, 3.3, 1.5, 'glass', 2.2)], 0.15); h.wall([56.2, 15.75], [69.6, 15.75], 0, 7.4, [gap(10.35, 11.95, 0, 2.4)], 0.15); h.wall([69.6, 15.75], [75.7, 15.75], 0, 3.85, [], 0.15);
  d.wall([24.75, 15.85], [44.4, 15.85], 3.05, 7.4, [], 0.15); d.rail([6.65, 15.85], [24.68, 15.85], 3.3, 'brick'); d.trim([6.65, 15.9], [24.75, 15.9], 3.05, 3.3, 'white', 0.24); d.trim([24.75, 15.9], [43, 15.9], 2.95, 3.06, 'white', 0.24);

  // ======== the lobby and the library over it ========
  const lobbyH = TOP.low - 0.25;
  U.room(0, [[13.65, 56.42], [13.65, 53.56], [49.56, 17.65], [52.42, 17.65], [52.42, 24.4], [56.2, 24.4], [56.2, 27.8], [53.77, 27.8], D([44.4, C1]), [56.2, 33.4], [29.5, 60.1], D([6.65, C1]), [23.8, 57.77], [23.8, 60.1], [20.4, 60.1], [20.4, 56.42]], 'lobby', { n: 1, ch: 3.05 });
  U.room(0, [[29.5, 60.1], D([24.75, 16]), D([24.75, 43.03]), [29.5, 66.6]], 'lobby', { n: 2, ch: lobbyH }); U.room(0, [[50.4, 66.6], D([24.75, 43.03]), SET, [54.5, 70], [50.4, 70]], 'lobby', { n: 3, ch: 3.05 });
  d.wall([24.9, 16], [24.9, 41.1], 0, 5.8, [gap(3.7, 6.2, 0, 2.5)], 0.15); d.wall([24.9, 41.1], [24.9, 51.76], 3.05, 5.8, [], 0.15);
  U.wall([29.5, 66.6], [50.35, 66.6], 0, 3.05, [door(0.6, 0, 1.1, 'oak'), door(19.2, 0, 1.1, 'oak')], 0.1); U.wall([40, 66.7], [40, 73.5], 0, 3.05, [], 0.07); U.wall([50.35, 66.5], [50.35, 70], 0, 3.05, [], 0.15);
  for (const [a, b, n] of [[29.65, 40, 1], [40, 50.35, 2]]) { const r = U.room(0, box4(a, b, 66.6, 73.5), 'class', { n }); furnish(U, r, { a0: a, a1: b, w: 73.5, c: 66.6, e: -1, flip: n === 2, k: 0 }); }
  { const g = [], t = [[29.7, 9], [44.95, 11]]; for (const [a, n] of t) g.push(...ribbon(a - 29.5, n, 4.2, 5.55, 1.45)); U.wall([29.5, 66.6], [61.5, 66.6], 3.3, lobbyH, [...g, gap(13.85, 15.35, 3.3, 2.3)], 0.06, { skin: 'oak' }); }
  const up = kit.view(([w, u]) => [u, w]); up.ramp(64.2, 66.2, 36, 43.3, 0, 3.3, { stair: true, style: 'brick', full: true }); U.slab(3.05, 3.3, box4(43.3, 45.1, 64.2, 66.6)); U.wall([43.3, 64.2], [43.3, 66.2], 0, 3.05, [], 0.06);
  for (const w of [64.2, 66.2]) { U.stopAt([36, w], [43.3, w], 0, 4.3, 0.04); P.rails.push({ style: 'brick', slope: [U.at([36, w]), U.at([43.3, w])], ya: 0, yb: 3.3 }); }
  U.rail([43.3, 64.2], [45.1, 64.2], 3.3, 'brick'); U.rail([45.1, 64.2], [45.1, 66.54], 3.3, 'brick');
  U.room(1, [[29.65, 73.5], [61.2, 73.4], [78.3, 90.2], [89.2, 84.5], [76, 71.2], D([24.75, 51.76]), [61.6, 66.6], [29.65, 66.6]], 'lib', { n: 0, ch: lobbyH - 3.3 });
  const T = (kind, a0, a1, d0, d1, ht, o = {}, k = 0) => U.thing(k, kind, a0, a1, d0, d1, ht, o), TD = (kind, a0, a1, d0, d1, ht, o = {}, k = 0) => d.thing(k, kind, a0, a1, d0, d1, ht, o);
  for (const c of COLUMNS) { const [a, e] = [(c[0] - 13.5 - c[1] + 53.5) * Q, (c[0] - 13.5 + c[1] - 53.5) * Q]; TD('column', a - 0.2, a + 0.2, e - 0.2, e + 0.2, 3.05); }
  for (const [a, w] of POSTS) T('post', a - 0.2, a + 0.2, w - 0.2, w + 0.2, 4.6, { y: -1.55, out: true });
  for (const u of [52.4, 57.6]) T('column', u - 0.2, u + 0.2, 66.4, 66.8, 3.05);
  TD('counter', 15.2, 19.4, 4.6, 5.3, 1.1, { face: [0, 1], desk: true }); TD('notice', 27.6, 31.6, 7.4, 7.6, 2.1, { face: [0, 1] }); for (const a of [9.4, 21, 33.4, 39.2]) TD('sofa', a, a + 2.2, 13.2, 14, 0.8, { face: [0, 1] }); for (const a of [10.2, 34.6]) TD('unit', a, a + 0.9, 0.5, 1.3, 1.85, { face: [0, 1] });
  T('sofa', 31, 33.4, 61.4, 62.2, 0.8, { face: [0, 1] }); T('plant', 33.6, 34.2, 65.6, 66.2, 1.7); T('plant', 51, 51.6, 69, 69.6, 1.6); T('sofa', 45.9, 48.3, 65.4, 66.2, 0.8, { face: [0, -1] }); TD('notice', 23.9, 24.1, 27, 31, 2.1, { face: [-1, 0] });
  // the library: the desk by the way in, the shelves along the front, the tables under the windows of the wing over the entrance
  T('counter', 31.2, 34.6, 68.6, 69.3, 1.05, { face: [0, 1], desk: true }, 1); for (let i = 0; i < 9; i++) T('books', 47.2 + i * 1.5, 47.7 + i * 1.5, 67.6, 71.6, 2, {}, 1); for (let i = 0; i < 4; i++) T('desk', 36.6 + i * 2.3, 37.8 + i * 2.3, 71.6, 72.2, 0.75, { face: [0, 1], chairs: 2 }, 1);
  for (let i = 0; i < 6; i++) TD('books', 26.4, 30.6, 56.9 + i * 1.5, 57.4 + i * 1.5, 2, {}, 1); for (let i = 0; i < 5; i++) for (const a of [20.6, 23.4]) TD('table', a, a + 1.5, 57.4 + i * 3, 58.3 + i * 3, 0.75, { chairs: 4 }, 1); for (let i = 0; i < 2; i++) TD('table', 27.4, 28.9, 67.6 + i * 3, 68.5 + i * 3, 0.75, { chairs: 4 }, 1);

  // ======== the lecture halls ========
  d.wall([0.6, 0.15], [7.15, 0.15], 0, 3.95, [], 0.15); d.wall([43.6, 0.15], [49.3, 0.15], 0, 3.95, [], 0.15); d.wall([7.15, 0.15], [43.6, 0.15], 3.05, 3.95, [], 0.15);
  d.wall([7, 0], [7, -7.35], 0, 3.95, [door(1.6, 0, 1.2, 'oak')], 0.1); d.wall([7, -7.65], [7, -13.6], 0, 3.95, [], 0.15); d.wall([43.75, 0], [43.75, -7.35], 0, 3.95, [door(2.4, 0, 1.4, 'oak')], 0.1); d.wall([43.75, -7.65], [43.75, -13.7], 0, 3.95, [], 0.15);
  d.wall([6.9, -7.5], [43.85, -7.5], 0, 3.95, [door(1.1, 0, 1.4, 'oak'), door(10.4, 0, 1.4, 'oak'), door(13.2, 0, 1.4, 'oak'), door(22.4, 0, 1.4, 'oak'), door(25.4, 0, 1.4, 'oak'), door(34.8, 0, 1.4, 'oak')], 0.15);
  d.room(0, [[7.1, -7.4], [43.65, -7.4], [43.65, 0], [7.1, 0]], 'foyer', { ch: 3.95 }); d.room(0, [[0.7, 0], [1.3, -11], [3.6, -13.4], [6.9, -13.45], [6.9, 0]], 'class', { n: 111, ch: 3.95 }); d.room(0, [[43.85, 0], [43.85, -13.5], [46.3, -13.4], [49, -11.7], [49.1, 0]], 'cor', { n: 120, ch: 3.95 });
  for (let i = 0; i < 4; i++) for (const a of [1.6, 3.9]) TD('desk', a, a + 1.3, -4.6 - i * 1.6, -4.05 - i * 1.6, 0.75, { face: [0, 1], chairs: 2, n: 5 }); TD('board', 2, 5, -0.12, -0.02, 1.2, { up: 0.9, face: [0, -1] }); TD('case', 44, 44.5, -11.6, -8.4, 2, { face: [1, 0] });
  for (const [a0, a1, e0, e1, end, rise, n] of [[7.15, 19.15, -11, -19.6, -21.5, 2.2, 112], [19.45, 31.15, -11, -22.2, -24.5, 2.8, 115], [31.45, 43.6, -11, -19.6, -21.6, 2.2, 118]]) {
    if (n > 112) d.wall([a0 - 0.15, -7.65], [a0 - 0.15, -21.55], 0, TOP.halls - 0.25, [], 0.12);
    d.ramp(a0, a1, e0, e1, 0, rise, { rake: true }); d.deck(rise - 0.1, rise, box4(a0, a1, end - 0.4, e1));
    const m = (a0 + a1) / 2, side = n === 112 ? [0.9, 1.1] : n === 118 ? [1.1, 0.9] : [1.2, 1.2];
    for (let i = 0, e = e0 - 0.3; e - 0.5 > e1 - 0.4; i++, e -= 1.42) { const y = Math.max(0, (e0 - e) / (e0 - e1) * rise); for (const [s, q] of [[a0 + side[0], m - 0.6], [m + 0.6, a1 - side[1]]]) TD('row', s, q, e - 0.5, e, 0.82 + 0.12, { y: y - 0.06, face: [0, 1] }); }
    d.room(0, n === 112 ? [[7.15, -7.65], [7.15, -18.5], [10.4, -21.4], [19.2, -21.5], [19.2, -7.65]] : n === 115 ? [[19.4, -7.65], [19.4, -21.6], [21.7, -24.1], [28.5, -24.5], [31.2, -21.6], [31.2, -7.65]] : [[31.4, -7.65], [31.4, -21.5], [40, -21.6], [43.3, -18.6], [43.55, -7.65]], 'hall', { n, ch: TOP.halls - 0.25 });
    TD('board', m - 2.4, m + 2.4, -7.78, -7.68, 1.3, { up: 0.95, face: [0, -1] }); TD('desk', m - 1.1, m + 0.3, -9.6, -9, 0.75, { face: [0, -1] }); TD('lectern', m + 1.4, m + 2, -9.5, -9, 1.15, { face: [0, -1] });
  }

  // ======== the assembly hall, the foyer before it, the corridor beside it ========
  const AULA = TOP.hall - 0.3;
  d.wall([24.9, 19.2], [43, 19.2], 0, AULA, [gap(0.25, 1.7, 0, 2.5), door(3, 0, 1.6, 'oak'), door(15.6, 0, 1.6, 'oak')], 0.12); d.wall([26.8, 19.2], [26.8, 53.1], 0, AULA, [door(19.9, 0, 1.2, 'oak'), door(30.6, 0, 1.2, 'oak')], 0.1);
  d.wall([42.98, 16], [42.98, 19.2], 0, 3.05, [gap(0.75, 2.75, 0, 2.5)], 0.15); d.wall([42.98, 19.2], [42.98, 36.2], 0, AULA, [], 0.15); d.wall([42.98, 36.2], [42.98, 48.95], 0, 3.85, [], 0.15);
  { const p = D([24.75, 51.76]), q = [76, 71.2], n = [-(q[1] - p[1]), q[0] - p[0]], L = Math.hypot(...n), o = 0.15 / L; U.wall([p[0] - n[0] * o, p[1] - n[1] * o], [q[0] - n[0] * o, q[1] - n[1] * o], 0, 5.8, [gap(0.2, 2, 0, 2.5)], 0.15); }
  d.room(0, [[24.9, 16], [42.9, 16], [42.9, 19.2], [24.9, 19.2]], 'foyer', { ch: 3.05 }); d.room(0, [[24.9, 19.2], [26.8, 19.2], [26.8, 74.2], [24.9, 73.6]], 'cor', { ch: 3.05 });
  d.room(0, [[26.8, 19.2], [42.9, 19.2], [42.9, 48.5], [26.8, 48.5]], 'aula', { n: 110, ch: AULA }); d.room(0, [[26.8, 48.5], [42.9, 48.5], [42.9, 48.9], [35.2, 56.6], [31.7, 56.5], [26.8, 53.1]], 'stage', { ch: AULA });
  d.ramp(29.2, 40.6, 35.6, 21.6, 0, 1.5, { rake: true }); for (const a of [29.2, 40.6]) d.stopAt([a, 35.6], [a, 21.6], 0, 1.5, 0.03);
  for (let i = 0; i < 13; i++) { const e = 22 + i * 1.42, y = Math.max(0, (35.6 - e) / 14 * 1.5); for (const [a, b] of [[29.3, 34.2], [35.6, 40.5]]) TD('seats', a, b, e, e + 0.5, 0.92, { y: Math.max(0, y - 0.06), face: [0, 1] }); }
  const podium = [[26.9, 48.45], [26.9, 43.4], [29, 43.4], [29.4, 42.3], [40.4, 42.3], [40.8, 43.4], [42.83, 43.4], [42.83, 48.45]]; d.deck(0, 0.9, podium);
  for (const [p, q] of [[[29, 43.4], [29.4, 42.3]], [[29.4, 42.3], [40.4, 42.3]], [[40.4, 42.3], [40.8, 43.4]], [[28.5, 43.4], [29, 43.4]], [[40.8, 43.4], [41.3, 43.4]]]) d.stopAt(p, q, 0, 0.9, 0.02);
  for (const [a, b] of [[27, 28.5], [41.3, 42.8]]) d.ramp(a, b, 41.4, 43.4, 0, 0.9, { stair: true, style: 'wood' });
  d.wall([26.9, 48.5], [42.9, 48.5], 0, AULA, [{ a: 6.4, b: 7.8, y0: 0.9, y1: 3.2, pass: true, leaf: 'oak' }], 0.08); d.ramp(33.2, 34.8, 50.9, 48.58, 0, 0.9, { stair: true, style: 'wood' }); for (const a of [33.2, 34.8]) d.stopAt([a, 50.9], [a, 48.6], 0, 1.9, 0.03);
  TD('piano', 38, 39.5, 45.2, 46.8, 1.05, { y: 0.9 }); TD('lectern', 31, 31.6, 43.6, 44.1, 1.15, { y: 0.9, face: [0, -1] }); TD('store', 27.2, 29.4, 48.8, 49.5, 1.9); TD('store', 37.4, 40.6, 48.8, 49.5, 1.9);
  // the rooms 3, 4, 5 beside the way to the gym
  d.wall([26.8, 53.1], [26.8, 74.1], 0, 3.05, [door(1.4, 0, 1.1, 'oak'), door(10, 0, 1.1, 'oak'), door(16, 0, 1.1, 'oak')], 0.08); for (const e of [62.3, 68.2]) d.wall([26.85, e], [31.55, e], 0, 3.05, [], 0.07);
  { const end = t => { const [p, q] = [BACK, [89.6, 84.6]]; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }; U.wall(end(0), end(1), PIT, 2.9, [{ a: 0.2, b: 2, y0: 0, y1: 2.05, pass: true }], 0.08); }
  for (const [pts, n] of [[[[26.8, 53.2], [31.6, 56.8], [31.6, 62.3], [26.8, 62.3]], 3], [box4(26.8, 31.6, 62.3, 68.2), 4], [[[26.8, 68.2], [31.6, 68.2], [31.6, 75.6], [26.8, 74.1]], 5]]) { d.room(0, pts, 'office', { n, ch: 3.05 }); const e = n === 3 ? 58 : n === 4 ? 63 : 69; for (const s of [0, 2.4]) TD('desk', 29.6, 30.3, e + s, e + s + 1.4, 0.75, { face: [-1, 0], chairs: 1, pc: true }); TD('shelf', 28.2, 30.8, n === 3 ? 61.8 : n === 4 ? 67.7 : 73.2, n === 3 ? 62.2 : n === 4 ? 68.1 : 73.6, 2); }

  // ======== the cafe and its kitchen ========
  U.room(0, [[56.2, 33.4], [69.6, 33.4], [69.6, 48.6], D([42.98, 16])], 'cafe', { ch: 3.55 });
  U.wall([69.6, 33.4], [69.6, 48.4], 0, 3.85, [{ a: 1.4, b: 4.6, y0: 1.05, y1: 2.5 }, door(6, 0, 1.1)], 0.1); U.wall([69.7, 48.5], [78.4, 48.5], 0, 3.85, [door(5.6, 0, 1.1)], 0.08);
  T('counter', 68, 68.7, 34, 38.6, 1.1, { face: [-1, 0], bar: true }); for (const [a, w] of [[60, 34.6], [62.8, 34.8], [63.4, 37.8], [66, 41.4], [67.2, 44], [64.6, 35.2]].slice(0, 5)) T('table', a, a + 0.8, w, w + 0.8, 0.75, { chairs: 4 });
  U.room(0, [[69.6, 33.4], [75.5, 33.4], [75.5, 41.6], [78.5, 44.3], [78.5, 48.5], [69.6, 48.5]], 'kitchen', { ch: 3.85 }); T('range', 71.6, 72.4, 34.2, 38.4, 0.9); T('range', 74.7, 75.4, 34.2, 39.6, 0.9); T('fridge', 70, 71, 43.4, 46.6, 2);
  U.room(0, [[69.75, 48.5], [78.5, 48.5], [78.5, 57.3]], 'store', { ch: 3.85 }); T('shelf', 77.9, 78.4, 50, 52.6, 2);

  // ======== the back entrance and the gym ========
  const K1 = D([26.85, 74.3]), K2 = [88.05, 90.1];
  U.wall(K1, K2, PIT, 2.1, [], 0.08); U.wall(K2, [103.5, 90.1], PIT, 2.1, [door(1.6, PIT, 1.1), door(6.6, PIT, 1.1), door(12.4, PIT, 1.1)], 0.08); for (const u of [93.4, 98.6]) U.wall([u, 84.7], [u, 90.1], PIT, 2.1, [], 0.07);
  U.wall([103.6, 84.5], [103.68, 95.1], PIT, 2.35, [gap(6.4, 8.6, PIT, 2.4)], 0.1);
  const low = (pts, kind, o) => U.room(0, pts, kind, { y: PIT, ch: 3.45, ...o });
  low([[83.2, 88.2], [84.9, 87.2], K2, [103.6, 90.1], [103.6, 96.7], [92.4, 96.7], [85.7, 90.5], [80, 90.3]], 'ent', {}); low([[84.9, 87.1], [89.6, 84.7], [93.4, 84.7], [93.4, 90.1], K2], 'change', { n: 1 }); low(box4(93.4, 98.6, 84.7, 90.1), 'change', { n: 2 }); low(box4(98.6, 103.5, 84.6, 90.1), 'store', { n: 3 });
  for (const [a, b, w] of [[90, 93, 85.2], [94, 98, 85.2]]) T('lockers', a, b, w - 0.25, w + 0.25, 1.8, { y: PIT, face: [0, 1] }); T('shelf', 99.2, 102.8, 84.8, 85.3, 2, { y: PIT }); T('bench', 96.3, 98.6, 90.3, 90.7, 0.46, { y: PIT, face: [0, 1] }); T('plant', 93.2, 93.8, 95.4, 96, 1.5, { y: PIT });
  low([[103.7, 44.1], [116, 43.9], [116.2, 84.8], [114.1, 84.6], [103.85, 94.8]], 'gym', { ch: TOP.gym - 0.25 - PIT });
  for (const [a, w] of [[109.2, 46.2], [109.2, 82.6]]) T('goal', a - 1.5, a + 1.5, w - 0.5, w + 0.5, 2, { y: PIT, face: [0, w < 60 ? 1 : -1] }); for (let i = 0; i < 4; i++) T('bench', 115.4, 115.8, 50 + i * 7, 54 + i * 7, 0.4, { y: PIT, face: [-1, 0] }); T('bars', 104, 104.15, 48, 60, 2.6, { y: PIT, face: [1, 0] }); T('mats', 105, 107, 90, 91.6, 0.9, { y: PIT });

  // ======== the observatory: the room in the tower, the dome ========
  { const y0 = LV[4], y1 = TOP.flat - SLAB, r = U.room(4, [[14.2, 102.5], [29.2, 102.85], [29.2, 111.4], [26.2, 114.4], [13.9, 102.1]], 'obs', { ch: y1 - y0, well: wells[0] }); r.y = y0;
    tv.wall([0.3, 10.52], [4.5, 10.52], y0, y1, [], 0.08); tv.wall([4.48, 10.5], [4.48, 17.7], y0, y1, [gap(5.3, 6.9, y0, 2.3)], 0.08);
    T('globe', 19, 20, 103.8, 104.8, 1.3, {}, 4); T('table', 23, 24.6, 104, 104.9, 0.75, { chairs: 4 }, 4); T('shelf', 16.4, 18.4, 102.95, 103.35, 2, {}, 4);
    U.room(4, domeRing(DOME.r - 0.06), 'obs', { y: TOP.flat, ch: 2.1 }); T('telescope', DOME.u - 0.5, DOME.u + 0.5, DOME.v - 0.5, DOME.v + 0.5, 1.5, { y: TOP.flat, up: 0 }, 4); }

  // ======== the bots ========
  U.way(...out(-2.5, 0), nu, nv, 1.8); U.way(...out(2.5, 0), nu, nv, 1.8); tv.way(2.35, 17.9, 0, 1, 1.4); th.way(1.15, 19.9, 0, 1, 1.4); tv.way(4.48, 16.6, 1, 0, 1.6); th.way(4.48, 16.5, 1, 0, 1.5);
  for (const w of [60, 67, 74, 81, 88, 95, 102]) v.way(w, 8.6, 1, 0); for (const w of [57, 64, 71, 78, 85, 92, 98]) h.way(w, 8.6, 1, 0); for (const a of [6, 12, 18, 24, 30, 36, 42, 47]) d.way(a, 8.6, 1, 0);
  for (const a of [10, 16, 22]) d.way(a, 15.8, 0, 1); for (const a of [10, 22, 34]) d.way(a, 0.2, 0, 1); for (const a of [8.7, 21, 33]) d.way(a, -7.5, 0, 1, 1.4); d.way(34, 15.8, 0, 1); d.way(42.98, 17.8, 1, 0, 1.8); d.way(28.7, 19.2, 0, 1, 1.6); d.way(41.3, 19.2, 0, 1, 1.6); d.way(24.9, 20.9, 1, 0);
  for (const e of [24, 31, 38, 45, 52, 59, 66, 73]) d.way(25.85, e, 0, 1, 1.6); d.way(25.75, 78, 0, 1, 1.6); U.way(93, 92.5, 1, 0); U.way(103.65, 92, 1, 0, 2); U.way(98, 96.9, 0, 1, 1.8); U.way(103.5, 63.8, 1, 0, 1.4); for (const w of [52, 60, 68, 76, 84]) U.way(109.5, w, 0, 1); h.way(67.35, 15.7, 0, 1, 1.6); U.way(69.6, 39.9, 1, 0, 1.1); U.way(78.6, 47, 1, 0, 1.2);
  // two marksmen go up the end stairs to the window over the door
  for (const [view, L, n, topmost] of [[tv, 17.7, 1.93, 3], [th, 19.7, 1.4, 2]]) {
    const path = [[n, L + 3.8, -1.6], [n, L + 0.3, 0], [n, 16.6, 0]]; for (let k = 0; k < topmost; k++) { const y0 = LV[k], y = (LV[k] + LV[k + 1]) / 2; path.push([3.4, 16.4, y0], [3.4, 15.7, y0], [3.4, 12.1, y], [3.4, 11.3, y], [1.35, 11.3, y], [1.35, 12.1, y], [1.35, 15.7, LV[k + 1]], [1.35, 16.4, LV[k + 1]]); }
    view.post([...path, [n, L - 0.75, LV[topmost]]], [0, 1]);
  }

  const outer = kit.ring(OUTER), rings = [[domeRing(), TOP.dome], [TOWER_V, TOP.flat], [TOWER_H, TOP.flat], ...ATTIC.slice().reverse(), [WING, TOP.eave], [HALL, TOP.hall], [LOW, TOP.low], [SERVICE, TOP.service], [HALLS, TOP.halls], [STRIP, TOP.strip], [ENT, TOP.ent], [GYM, TOP.gym]].map(([q, y]) => ({ ring: q.flat(), y }));
  return {
    id: ID, key: 'p1', house: true, hand: true, landmark: true, bare: true, tight: true, f: F, floor: FLOOR, yb: 0, lv: LV, floors: LV.length, fh: 3.3, slab: SLAB, h: TOP.dome, ceil: 60, outer, inner: outer, drop: [],
    doors: [], gaps: [], wins: P.wins, parts: P.parts, stops: P.stops, furn: P.furn, rails: [], bars: P.rails, decks: P.decks, trims: P.trims, halves: P.halves, flights: P.flights, entries: P.entries, pits: P.pits, lows: P.lows, slabs: P.slabs, holes: LV.map(() => []), navs: P.navs, posts: P.posts, rooms: P.rooms, plan: P.walls,
    botWalls: () => P.stops.filter(s => s.y0 < 0.3 && s.y1 > 0.5).map(s => s.r),
    roof(x, z) { const q = inRing(rings, ...lmL(F, x, z)); return q && FLOOR + q.y; }
  };
}
const parades = () => PLAN ||= build();
// the plan of the building; null when the data no longer has it under its number
function paradesPlan(records, dec) {
  const r = records[ID]?.[7] && dec(records[ID][7]), [x, z] = lmW(F, 20, 80); if (!r || !pip(x, z, r)) return null;
  return parades();
}

export { ATTIC, C0, C1, COLUMNS, D, DOME, ENT, FLOOR as P1_FLOOR, F as P1_FRAME, GYM, H, HALL, HALLS, LIFTS, LOW, LV as P1_LV, OUTER, PIT, POSTS, RECESS, SERVICE, STRIP, TH, TOP, TOWER_H, TOWER_V, TV, V, WING, domeRing, parades, paradesPlan };

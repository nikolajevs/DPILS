import { bboxOf } from '../buildings/warehouses.mjs';
import { boxRing, edges, holds, slopeY, voidHouse } from '../landmarks/void-kit.mjs';
import { SOLIDS } from './square-plan.mjs';

/* ---------- the church of St Peter in Chains: the plan (Rīgas iela 39; Alexander Staubert, 1845–48; rebuilt by the
   engineer V. Kozlovskis for the priest Ādams Vizulis, 1924–34, after St Peter's in Rome) ----------
   One plan for the page and the game server, as that of Vienības nams (src/unity/plan.mjs), with the same kit
   (src/landmarks/void-kit.mjs): the facade cuts its windows and doors by it (church.js), the inside is drawn by it
   (inside.js), the body, the shots, the grenades and the bots go by it.

   The frame: u from the front (Rīgas iela) along the axis to the apse, v to the east (Mihoelsa iela), metres; heights
   absolute. Outline: OSM way 130286513; every height of the outside: the laser scan of LGIA (LAS 2443-42-53): the terrace
   before the portico 2.53, the eaves 11.0, the ridge 14.6, the attics 12.9 and 13.3, the drum 19.4, the dome 25, its lantern
   29.5, the cross 34.8.

   Inside, by the photographs (lsm.lv, 2017): a hall under the dome on four piers with double columns, a barrel vault before
   and behind it and an arch to either side, the aisles beyond; the choir loft with the organ over the glazed doors of the
   narthex, the pulpit on the left, the chancel with the high altar in the apse. The stairs to the loft, the chapels behind the
   piers and the two sacristies are laid out by the windows: no plan of the house was found. */
const ID = 9610, F = [-1274.15, 1115.3, -0.5095, -0.8606];
const FL = 2.7, LO = 6.8, CH = 3.14, TER = 2.53, YARD = 2.05;   // the floors: the church, its loft, the chancel; the terrace before it, the ground round it
const CU = 17.3, RC = 5.4, SQ = 5.6, SP = 8.4, AISLE = 10.2;   // the middle of the dome, half the width of the vaults, of the square under the dome (= the radius of the drum); where the vaults spring, the ceiling of the aisles
const DRUM = 19.6, RISE = 4.6, AP = 32, AX = 30.4, AR = 8.07;   // the inside: where the dome springs, how high it is; the apse: its middle inside, outside, its radius outside
const W = 13.65, P0 = -5.6, PV = 7.9, WALL = 5, BACK = 29.2, CW = 7.6, SAC = 13.4, SU = 33.1;   // the outline: half its width, the front and half the width of the portico, the wall behind the porch, the end of the aisles, half the width of the chancel, of the sacristies, their end
const PORCH = 10, DEEP = 0.35;   // the ceiling of the porch; how deep in the walls the glass stands

const arc = Array.from({ length: 15 }, (_, i) => { const a = Math.asin(CW / AR) * (i / 7 - 1); return [AX + AR * Math.cos(a), AR * Math.sin(a)]; });
const OUTER = [[P0, -PV], [0, -PV], [0, -W], [BACK, -W], [BACK, -SAC], [SU, -SAC], ...arc, [SU, SAC], [BACK, SAC], [BACK, W], [0, W], [0, PV], [P0, PV]];

/* ---------- the roofs ---------- */
const lerp = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [a, p] = T[i - 1], [b, q] = T[i]; return p + (q - p) * (x - a) / (b - a); } return T[T.length - 1][1]; };
const DOME = [[0, 30], [1.9, 29.4], [1.9, 26.8], [2.6, 26.8], [2.6, 25], [3, 24.86], [3.5, 24.46], [4, 23.99], [4.5, 23.52], [5, 22.95], [5.5, 22.22], [6, 21.42], [6.5, 20.47], [6.9, 19.6], [7.05, 19.5]];   // [from the axis, height]
const DOME_R = DOME.slice(4).reverse().slice(1);   // the same as an outline from its foot up
const ridge = a => 14.62 - 0.265 * a;   // the roof of the nave and the aisles, a from the ridge
const SIDE = [[0, 14.62], [7, 12.76], [CW, 11.1]], END = [[0, 14.6], [2.6, 14.35], [3.6, 14.1], [4.6, 13.5], [5.6, 12.6], [6.6, 11.45], [AR, 10.9]];   // the roof of the chancel at its sides, round the apse
function roofAt(u, v) {
  const a = Math.abs(v), r = Math.hypot(u - CU, v); if (r < 7.05) return lerp(DOME, r); if (r < 7.35) return 14.2;
  if (u < 0) return 13.58 - 0.305 * a; if (u < 0.9) return Math.max(ridge(a), a < 7.5 ? 14.05 : 12.9);
  if (u < BACK) return u > 27.9 && a > 5 ? Math.max(ridge(a), 13.3) : ridge(a); if (u < 31 && a < CW) return lerp(SIDE, a);
  const q = Math.hypot(u - AX, v); if (u >= 31 && q < AR && a < CW) { const k = ((u - AX) / (q || 1)) ** 2; return lerp(SIDE, q * CW / AR) * (1 - k) + lerp(END, q) * k; }
  return 8.3 - 0.2 * (a - CW);
}

const KIT = voidHouse({ name: 'St Peter', F, OUTER, roofAt, floor: FL, deep: DEEP, low: -2, high: 36 }), { voids, things, ramps, rooms, doors, wins, walks, world, hollow, room, thing, block, post, slope, stairs, door, win, isOpen, faces, stops, pane, rec, upTo, rampRec } = KIT;
const SD = [-1, 1];   // the two sides

/* ---------- the porch: open to the street between its piers ---------- */
hollow(boxRing(P0 - 0.05, 0.05, -PV - 0.05, PV + 0.05), FL, PORCH, { kind: 'porch' }); hollow(boxRing(-0.05, WALL, -W - 0.05, W + 0.05), FL, PORCH, { kind: 'porch' });
const PIERS = [];   // [u, v, half its side]
for (const v of [3.05, 7.35]) for (const s of SD) PIERS.push([-5.1, s * v, 0.45]); for (const s of SD) PIERS.push([0.05, s * 7.35, 0.45], [0.6, s * 13.05, 0.55]);
for (const [u, v, h] of PIERS) block(u - h, u + h, v - h, v + h, FL, PORCH, { pier: true });

/* ---------- the rooms ---------- */
room('narthex', 'narthex', [[6.2, 9.3, -7.6, 7.6]], FL, FL + 3.8);
stairs('stW', 'v', -1, -8, 0.95, 2.6, 1.1, 6.2, 9.3, [FL, LO], AISLE); stairs('stE', 'v', 1, 8, 0.95, 2.6, 1.1, 6.2, 9.3, [FL, LO], AISLE);
room('loft', 'loft', [[6.2, 9.3, -7.6, 7.6]], LO, AISLE);
// the hall: the vault from the narthex to the chancel, the arches to the aisles, the pendentives, the drum with the dome
const barrel = v => SP + Math.sqrt(Math.max(0, RC * RC - v * v)), ROOT = SQ * Math.SQRT2;
const pendentive = (u, v) => { const r = Math.hypot(u - CU, v); return r < SQ ? SP + SQ + 0.02 : SP + Math.sqrt(Math.max(0, ROOT * ROOT - r * r)); };
const domeIn = r => DRUM + RISE * Math.sqrt(Math.max(0, 1 - (r / SQ) ** 2));
hollow(boxRing(9.8, 28.95, -RC, RC), FL, SP + RC, { kind: 'room', room: 'nave', top: (u, v) => barrel(v) });
hollow(boxRing(CU - RC, CU + RC, -6.65, 6.65), FL, SP + RC, { kind: 'room', room: 'nave', top: u => barrel(u - CU) });
hollow(boxRing(CU - SQ, CU + SQ, -SQ, SQ), SP, SP + SQ + 0.02, { kind: 'vault', top: pendentive });
hollow(Array.from({ length: 40 }, (_, i) => [CU + SQ * Math.cos(i * Math.PI / 20), SQ * Math.sin(i * Math.PI / 20)]), SP + SQ - 0.05, DRUM + RISE, { kind: 'vault', top: (u, v) => domeIn(Math.hypot(u - CU, v)) });
for (const s of SD) {
  room(s < 0 ? 'aisleW' : 'aisleE', 'nave', [[9.8, 22.7, Math.min(6.6 * s, 12.65 * s), Math.max(6.6 * s, 12.65 * s)]], FL, AISLE);
  room(s < 0 ? 'chapelW' : 'chapelE', 'nave', [[23.2, 28.4, Math.min(6.6 * s, 12.65 * s), Math.max(6.6 * s, 12.65 * s)]], FL, AISLE);
  room(s < 0 ? 'sacW' : 'sacE', 'sacristy', [[29.5, 32.5, Math.min(8.2 * s, 12.8 * s), Math.max(8.2 * s, 12.8 * s)]], FL, 6.4);
}
// the chancel: the vault goes on, the half-dome of the apse ends it
hollow(boxRing(28.94, AP + 0.01, -RC, RC), CH, SP + RC, { kind: 'room', room: 'nave', top: (u, v) => barrel(v) });
hollow([[AP, -RC], ...Array.from({ length: 13 }, (_, i) => { const a = (i + 1) * Math.PI / 14 - Math.PI / 2; return [AP + RC * Math.cos(a), RC * Math.sin(a)]; }), [AP, RC]], CH, SP + RC, { kind: 'room', room: 'nave', top: (u, v) => barrel(Math.hypot(u - AP, v)) });

/* ---------- the doors ---------- */
const FRONT = [[0, 2.4, 3.4], [-5.2, 1.6, 3.1], [5.2, 1.6, 3.1]];   // from the porch: [v, width, height of the leaves]; a fanlight over each
for (const [v, w, h] of FRONT) door('u', 5.6, v, w, FL, h, { leaf: 'front' });
for (const [v, w] of [[0, 2.2], [-4, 1.9], [4, 1.9]]) door('u', 9.55, v, w, FL, 3.2, { leaf: 'glazed' });
for (const s of SD) {
  door('v', 7.8 * s, 7.75, 1.3, FL, 2.3); door('v', 7.8 * s, 7.75, 1.2, LO, 2.2);
  door('u', 9.55, 3.9 * s, 1.9, LO, 2.75, { leaf: null, arch: 0.95 });
  door('u', 22.95, 10.9 * s, 2, FL, 4, { leaf: null, arch: 1 }); door('v', 6 * s, 25.7, 2, FL, 4, { leaf: null, arch: 1 });
  door('u', 29, 10.4 * s, 1.1, FL, 2.2); door('v', 6.8 * s, 30.9, 1.1, CH, 2.1, { reach: 3 });
  door('v', 13.1 * s, 31, 1.1, FL, 2.2, { leaf: 'street', g: YARD });
}
// the arch over the loft where the organ stands
door('u', 9.55, 0, 3.7, LO, 3.35, { leaf: null, arch: 1.35 });

/* ---------- the windows: round heads, small panes in dark frames ---------- */
const BAYS = [8.3, 12.8, 17.3, 21.8, 26.3];
for (const s of SD) {
  for (const u of BAYS) win('v', W * s, s, u, 1.5, 4, 9.2, 'aisle', [3, 8], { arch: 0.75 });
  win('u', WALL, -1, 10.6 * s, 1.2, 4, 7.7, 'porch', [3, 6], { arch: 0.6 }); win('u', SU, 1, 10.6 * s, 0.9, 3.95, 5.75, 'sacristy', [2, 4], { arch: 0.45 });
}
// a window in a curved wall: its middle (u, v) in the outer face, the way out (nu, nv), t to the room behind it
function curved(u, v, nu, nv, w, y0, y1, t, look, grid, o) {
  const h = w / 2, spring = y1 - h, P = (s, d) => [u - nv * s - nu * d, v + nu * s - nv * d], w1 = { ax: null, c: 0, w, y0, y1, look, grid, deep: 0.35, t, u, v, nu, nv, room: 'nave', arch: h, ...o };
  hollow([P(-h, -0.2), P(h, -0.2), P(h, t + 0.25), P(-h, t + 0.25)], y0, y1, { kind: 'win', win: w1, top: (a, b) => { const s = (b - v) * nu - (a - u) * nv; return spring + Math.sqrt(Math.max(0, h * h - s * s)); } }); wins.push(w1); return w1;
}
const DRUM_R = 7;   // the outer face of the drum
for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, c = Math.cos(a), s = Math.sin(a); curved(CU + DRUM_R * c, DRUM_R * s, c, s, 1.25, 15.2, 17.9, 1.4, 'drum', [3, 4]); }
for (const s of SD) { const a = 50 * Math.PI / 180, c = Math.cos(a), q = s * Math.sin(a); curved(AX + AR * c, AR * q, c, q, 1.4, 4.3, 8.1, 1.78, 'apse', [3, 6]); }

/* ---------- what stands in the church ----------
   stuff: a note of each for the drawing (inside.js) */
const stuff = [], note = (type, o) => stuff.push({ type, ...o });
// the columns: a pair at each pier of the dome, two pairs in the chancel [u, v, radius, floor]
const COLUMNS = [];
for (const a of SD) for (const s of SD) COLUMNS.push([CU + a * 6.15, s * 4.72, 0.5, FL], [CU + a * 4.72, s * 6.1, 0.5, FL]);
for (const u of [29.4, 31.6]) for (const s of SD) COLUMNS.push([u, s * 4.82, 0.42, CH]);
for (const [u, v, r, y] of COLUMNS) post(u, v, r, y, SP - 0.1);
// the steps up to the chancel, down into the sacristies; the platform of the high altar
for (const [u, y] of [[27.7, FL + 0.15], [28.05, FL + 0.3], [28.4, CH]]) block(u, 28.95, -RC, RC, FL, y, { low: true }); for (const s of SD) block(30.2, 31.6, Math.min(8.2 * s, 8.75 * s), Math.max(8.2 * s, 8.75 * s), FL, FL + 0.24, { low: true });
block(34.1, 36.8, -2.3, 2.3, CH, CH + 0.16, { low: true });
// the loft: its floor goes on into the hall, a balcony in the middle; the parapet
const EDGE = [[11.75, -RC], [11.75, -2.35], [12.6, -2.35], [12.6, 2.35], [11.75, 2.35], [11.75, RC]];
block(9.8, 11.75, -RC, RC, LO - 0.3, LO, { plate: true }); block(11.75, 12.6, -2.35, 2.35, LO - 0.3, LO, { plate: true });
for (let i = 0; i + 1 < EDGE.length; i++) { const [p, q] = [EDGE[i], EDGE[i + 1]], m = 0.07; thing(boxRing(Math.min(p[0], q[0]) - m, Math.max(p[0], q[0]) + m, Math.min(p[1], q[1]) - m, Math.max(p[1], q[1]) + m), LO - 0.3, LO + 1.02, { line: [p, q], kind: 5 }); }
block(8, 9.5, -1.75, 1.75, LO, LO + 2.9, { kind: 5 }); note('organ', { u0: 8, u1: 9.5, v0: -1.75, v1: 1.75, y: LO });
// pews: the back of each stops a body and a bullet, between two rows one squeezes through
const PITCH = 0.95; function pews(u0, n, v0, v1) { for (let i = 0; i < n; i++) { const u = u0 + PITCH * i; block(u - 0.05, u + 0.05, v0, v1, FL, FL + 0.95, { kind: 5, line: [[u, v0], [u, v1]] }); } note('pews', { u0, n, v0, v1, y: FL }); }
for (const s of SD) { const f = (a, b) => [Math.min(a * s, b * s), Math.max(a * s, b * s)]; pews(13.3, 9, ...f(1.9, 5)); pews(14.2, 7, ...f(7.4, 11.4)); }
// the communion rail, the pulpit, the altars, the font, the confessionals
for (const s of SD) { const [a, b] = [Math.min(1.3 * s, 4.1 * s), Math.max(1.3 * s, 4.1 * s)]; block(27.35, 27.55, a, b, FL, FL + 0.85, { rail: true }); note('rail', { u: 27.45, v0: a, v1: b, y: FL }); }
post(21.85, -7.35, 0.72, FL + 1.75, FL + 3, { kind: 5 }); post(21.95, -7.35, 0.2, FL, FL + 1.75, { kind: 5 }); note('pulpit', { u: 21.85, v: -7.35, y: FL });
block(35, 35.9, -1.55, 1.55, CH, CH + 1.2); block(35.9, 36.6, -1.45, 1.45, CH, CH + 1.75); note('altar', { u: 35, y: CH + 0.16 });
block(32.5, 33.2, -1.1, 1.1, CH, CH + 1); note('table', { u: 32.85, v: 0, y: CH }); block(30, 30.4, 1.95, 2.45, CH, CH + 1.2, { kind: 5 }); note('ambo', { u: 30.2, v: 2.2, y: CH });
block(22.05, 22.65, 7.2, 8.6, FL, FL + 1.1); note('side', { u: 22.65, v: 7.9, y: FL, saint: 'mary' });
for (const s of SD) { block(27.7, 28.35, 9.5 * s - 0.9 - 0, 9.5 * s + 0.9, FL, FL + 1.1); note('side', { u: 28.35, v: 9.5 * s, y: FL, saint: s < 0 ? 'heart' : 'anthony' }); }
for (const s of SD) { const v = 12.12 * s; block(14.25, 15.85, v - 0.5, v + 0.5, FL, FL + 2.25, { kind: 5 }); note('confess', { u: 15.05, v, s, y: FL }); }
post(24.4, 9.6, 0.45, FL, FL + 1.05); note('font', { u: 24.4, v: 9.6, y: FL });
for (const [u, v] of [[6.9, -2.6], [6.9, 2.6]]) { post(u - 0.4, v, 0.22, FL, FL + 1); note('stoup', { u: u - 0.4, v, y: FL }); }
// the sacristies: a press for the vestments, a table, a cupboard
for (const s of SD) { const f = (a, b) => [Math.min(a * s, b * s), Math.max(a * s, b * s)], [a, b] = f(9.6, 12.2), [c, d] = f(11.6, 12.7); block(31.95, 32.45, a, b, FL, FL + 1.05, { kind: 5 }); note('press', { u0: 31.95, u1: 32.45, v0: a, v1: b, y: FL }); block(29.55, 30, c, d, FL, FL + 2.1, { kind: 5 }); note('cupboard', { u0: 29.55, u1: 30, v0: c, v1: d, y: FL }); }

/* ---------- before the church ----------
   the terrace of concrete slabs, its steps; what is solid out there: the colonnades from the corners of the church to the two
   houses by the gate, the bell tower [the frame of the church, absolute heights] */
const { treads, ways } = KIT.approaches();
const TERRACE = [[-11.7, P0, -7, 7, TER], [-12.05, -11.7, -7, 7, TER - 0.13], [-12.4, -12.05, -7, 7, TER - 0.26], ...SD.flatMap(s => [[-0.4, 0, Math.min(PV * s, 12 * s), Math.max(PV * s, 12 * s), FL - 0.17], [-0.8, -0.4, Math.min(PV * s, 12 * s), Math.max(PV * s, 12 * s), FL - 0.34]])];
const QUAD = { u: -16, v: 10.45, r: 14.5 }, HALF = 0.42, COL_Y = [YARD - 0.1, 7.85, 8.77];   // the quarter circles; half the width of the beam; the feet of the columns, the beam
const arcAt = (s, a, d = 0) => [QUAD.u + (QUAD.r + d) * Math.cos(a), s * (QUAD.v + (QUAD.r + d) * Math.sin(a))];
const COLONNADE = SD.flatMap(s => [10, 22.5, 35, 47.5, 60, 72.5, 85].map(a => [...arcAt(s, a * Math.PI / 180), s, a]));   // [u, v, side, degrees]
const BELL = { u: -5.68, v: 23.54, h: 1.65, y: [YARD - 0.15, 5.3, 10.5] };   // the tower: its middle, half its side; the foot, the string course, the cornice
const SOLID = [...COLONNADE.map(([u, v]) => ({ ring: world(boxRing(u - 0.32, u + 0.32, v - 0.32, v + 0.32)), y: COL_Y[1], round: [u, v, 0.4] })), { ring: world(boxRing(BELL.u - BELL.h, BELL.u + BELL.h, BELL.v - BELL.h, BELL.v + BELL.h)), y: BELL.y[2] }, ...SOLIDS];

/* ---------- the plan as the city takes it (src/landmarks/hand-plans.mjs) ---------- */
const outer = world(OUTER), low = d => d.y0 < CH + 0.1, gap = (u, v, w, out) => rec({ ax: 'u', lo: u - 0.05, hi: u + 0.05, c: v, w, y0: 0, y1: 0, out });
const PLAN = {
  id: ID, key: 'petera', house: true, hand: true, landmark: true, tight: true, f: F, floor: FL, yb: 0, h: 14.6, ceil: FL + 3.8, fh: 4.1, floors: 2, outer, inner: outer, drop: [9727], solids: SOLID,
  doors: [gap(P0, 0, 5, -1), ...SD.map(s => gap(P0, 5.2 * s, 3.2, -1)), ...doors.filter(d => d.out && low(d)).map(rec)], navs: doors.filter(d => !d.out && low(d)).map(rec).concat([gap(27.45, 0, 2.4), ...SD.map(s => rec({ ax: 'v', lo: 8 * s - 0.05, hi: 8 * s + 0.05, c: 2.5, w: 4, y0: 0, y1: 0 }))]),   // before the altar; along the porch to either side
  wins: wins.map(pane), parts: [], furn: [], flights: [], rails: [], pits: []
};
PLAN.botWalls = KIT.botWalls;
PLAN.ways = [...ways.map(KIT.wayRamp), rampRec([-12.2, 0], [1, 0], 0.5, 7, YARD + 0.15, TER), rampRec([-8.65, 0], [1, 0], 3.05, 7, TER, TER), ...SD.map(s => rampRec([-0.4, 9.95 * s], [1, 0], 0.4, 2.05, YARD + 0.1, FL))];
PLAN.wh = () => ({ inner: outer, ib: bboxOf(outer), rooms: [outer], ceil: FL + 3.8, doors: [], props: [], pf: null, fh: 4.1, slabs: [], ramps: PLAN.ways, ways: PLAN.ways, top: 14.6, floor: FL, house: true, at: KIT.at, stand: KIT.stand, over: KIT.over, roof: KIT.roof, wins: PLAN.wins, gb: 0, ser: true });
/* where a marksman of the bots goes up to (server/world.mjs stairPosts), [u, v, over the floor]: the landing of the western
   stair, at its window to the square with the heart; the choir loft */
const H = LO - FL, climb = s => [[-7, 0, 0], [-4.5, 0, 0], [4.4, 0, 0], [7.75, 0, 0], [7.75, 8.4 * s, 0], [6.95, 8.5 * s, 0], [6.95, 8.95 * s, 0], [6.95, 11.55 * s, H / 2], [6.95, 12.1 * s, H / 2]];
PLAN.posts = [
  upTo([...climb(-1), [8.3, -12.1, H / 2]], [0, -1]),
  upTo([...climb(1), [8.55, 12.1, H / 2], [8.55, 11.55, H / 2], [8.55, 8.95, H], [8.55, 8.45, H], [7.75, 8.4, H], [7.75, 3.9, H], [10.9, 3.4, H], [11.3, 2, H], [12.1, 1.4, H]], [1, 0])
];
// the plan of the house in the data (records: those of citydata.js), or null when they have another one there
function peteraPlan(records, dec) { const r = records && records[ID]; if (records && !(r && r[7])) return null; const p = r && dec(r[7]); return p && !(Math.abs(p[0] - outer[0]) < 30 && Math.abs(p[1] - outer[1]) < 30) ? null : PLAN; }

export { AISLE, AP, AR, AX, BACK, DEEP, BAYS, BELL, CH, COLONNADE, COLUMNS, COL_Y, CU, CW, DOME_R, DRUM, DRUM_R, EDGE, F, FL, FRONT, HALF, ID, LO, OUTER, P0, PIERS, PITCH, PORCH, PV, QUAD, RC, RISE, SAC, SIDE, END, SOLID, SP, SQ, SU, TER, TERRACE, W, WALL, YARD, arcAt, barrel, boxRing, domeIn, doors, edges, faces, holds, isOpen, lerp, pane, pendentive, peteraPlan, ramps, ridge, roofAt, rooms, slopeY, stops, stuff, things, treads, voids, walks, wins, world };

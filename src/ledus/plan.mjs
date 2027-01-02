import { bboxOf } from '../buildings/warehouses.mjs';
import { boxRing, edges, holds, inRing, slopeY, voidHouse } from '../landmarks/void-kit.mjs';
import { SOLIDS } from './yard-plan.mjs';

/* ---------- the ice hall of Daugavpils: the plan (Stacijas iela 45A, opened on 16 November 1999) ----------
   One plan for the page and the game server, as those of Vienības nams and St Peter's church, with the same kit
   (src/landmarks/void-kit.mjs): the front cuts its glass and doors by it (hall.js), the inside is drawn by it (inside.js),
   the body, the shots, the grenades and the bots go by it.

   The frame: u from the curved glass front (the square) to the back (Stacijas iela), v to the south (the kindergarten),
   metres; heights absolute. Outline: the cadastre; every height of the outside: the laser scan of LGIA (heights over
   93.4 m): the ridge 14.6, the eaves 9.3, the parapets of the front block 9.2, the curved glass 7.15, the glass bays at its
   sides 7.7, the canopies of the outside stairs 7.15, the annex at the back 6. The stairs, the doors, the rows of glass:
   photographs (Mapillary 2020–2021, the press).

   Inside, by the photographs of matches (chayka.lv, grani.lv, gorod.lv): white boards with a yellow foot and a blue rail,
   glass on steel posts, yellow seats in six rows on a stand of grey blocks along both sides, a walk with a railing over them
   with the doors to the outside stairs. No plan of the house was found: the size of the rink, the rooms of the front block, the
   gallery behind the goal and the annex are laid out by the outline, the doors and the windows. */
const ID = 45, F = [-655.7, 1178.3, 0.848, -0.52996];
const LOW = 1.18, FL = 1.58, UP = 4.42;   // the floors: of the front block, of the hall with its ice, of the gallery, the walks over the stands and the upper rooms
const HU = 70.6, HV = 21.4, WALL = 0.4;   // the hall: its length, half its width, its walls
const BF = -12.3, BV = 17, IN = 6.5;   // the front block: its front, half its width; half the width of the low middle between its two wings
const CU = 11.07, CR = 28.07, CV = 11.78, BAYS = 15, CA = Math.asin(CV / CR);   // the curved glass: the middle of its circle, the radius, where it ends at the sides, its bays
const CURVE = 7.15, GLASS = [LOW + 0.06, 6.55];   // its top, its glass from … to …
const AU = 76.1, AV = [-7.1, 13];   // the annex at the back
const BU = -6, BW = 20.05;   // the glass bays with the stairs, between the front block and the hall
const STAIR = { us: [9, 26, 44], land: 4, run: 4.9, n: 19, v: 23.4, top: 7.15 };   // the outside stairs: where each landing begins, how long it and the flight are, the steps, how far out they reach, their canopies
const DEEP = 0.06;   // how deep the glass stands in the walls
const SD = [-1, 1], lerp = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [a, p] = T[i - 1], [b, q] = T[i]; return p + (q - p) * (x - a) / (b - a); } return T[T.length - 1][1]; };
const ord = (a, b) => (a < b ? [a, b] : [b, a]);

/* ---------- the outline and the roofs ---------- */
const onCurve = (a, r = CR) => [CU - r * Math.cos(a), r * Math.sin(a)];   // a: from the axis, to the south
const CORNERS = Array.from({ length: BAYS + 1 }, (_, i) => onCurve(-CA + 2 * CA * i / BAYS));
const sideOf = s => STAIR.us.flatMap(u => [[u, HV * s], [u, STAIR.v * s], [u + STAIR.land + STAIR.run, STAIR.v * s], [u + STAIR.land + STAIR.run, HV * s]]);
const OUTER = [[0, -HV], [0, -BW], [BU, -BW], [BU, -BV], [BF, -BV], [BF, -CV], ...CORNERS, [BF, CV], [BF, BV], [BU, BV], [BU, BW], [0, BW], [0, HV], ...sideOf(1), [HU, HV], [HU, AV[1]], [AU, AV[1]], [AU, AV[0]], [HU, AV[0]], [HU, -HV], ...sideOf(-1).reverse()];
const GABLE = [[0, 14.6], [12, 13.6], [HV, 9.3]], BAY_ROOF = [[BU, 5.5], [-3.6, 7.7], [0, 7.7]], LOW_ROOF = [[BF, 6.95], [0, 8]];
const PYRAMID = { u: -7, v: -0.6, h: 2.7, y0: 7.3, top: 10.3 };   // the pyramid of glass on the low middle: its middle, half its side, its foot, its top
const gable = v => lerp(GABLE, Math.abs(v)), pyramid = (u, v) => { const d = Math.max(Math.abs(u - PYRAMID.u), Math.abs(v - PYRAMID.v)) / PYRAMID.h; return d < 1 ? PYRAMID.y0 + 0.35 + (PYRAMID.top - PYRAMID.y0 - 0.35) * (1 - d) : -9; };
function roofAt(u, v) {
  const a = Math.abs(v);
  if (u >= 0) return a > HV ? STAIR.top : u > HU ? 6 - (u - HU) * 0.09 : gable(v);
  if (a > BV) return lerp(BAY_ROOF, u);
  if (u < BF - 0.01) return CURVE; if (a < IN) return Math.max(lerp(LOW_ROOF, u), pyramid(u, v));
  return u < BF + 0.3 || a > BV - 0.3 ? 9.2 : 8.5;
}

const KIT = voidHouse({ name: 'the ice hall', F, OUTER, roofAt, ROOFS: [[BF, BF + 0.3, -BV, BV, 9.2]], floor: FL, deep: DEEP, low: -2, high: 16 }), { voids, things, ramps, rooms, doors, wins, walks, world, hollow, room, thing, block, post, slope, stairs, door, win, isOpen, faces, stops, pane, dir, upTo, rampRec } = KIT;
const walk = (u0, v0, u1, v1, y0, y1) => walks.push([u0, v0, u1, v1, y0, y1]);   // what stops the body alone: a railing, glass
const rails = [];   // the railings, for the drawing: [u0, v0, y0, u1, v1, y1]
const rail = (u0, v0, u1, v1, y, y1 = y, h = 1.05) => { rails.push([u0, v0, y, u1, v1, y1]); const n = y === y1 ? 1 : 5; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, p = y + (y1 - y) * a, q = y + (y1 - y) * b; walk(u0 + (u1 - u0) * a, v0 + (v1 - v0) * a, u0 + (u1 - u0) * b, v0 + (v1 - v0) * b, Math.min(p, q) - 0.15, Math.max(p, q) + h); } };

/* ---------- the rooms ---------- */
const HALL = [WALL, HU - WALL, -HV + WALL, HV - WALL], ceil = v => gable(v) - 0.45;
hollow(boxRing(...HALL), FL, 14.15, { kind: 'room', room: 'hall', look: 'hall', top: (u, v) => ceil(v) }); rooms.set('hall', { id: 'hall', look: 'hall', y0: FL, y1: 14.15, parts: [voids[voids.length - 1]] });
// the foyer: behind the curved glass, under the low roof with the pyramid; the podium before the doors to the ice
const IR = CR - 0.32, ARCH = Array.from({ length: BAYS + 1 }, (_, i) => onCurve(-CA + 2 * CA * i / BAYS, IR)), EV = CV - 0.32;   // the inner face, its flat bays parallel to the outer ones; where its sides are
for (const [i, j] of [[0, 1], [BAYS, BAYS - 1]]) { const [p, q] = [ARCH[i], ARCH[j]], t = (Math.sign(p[1]) * EV - p[1]) / (q[1] - p[1]); ARCH[i] = [p[0] + (q[0] - p[0]) * t, Math.sign(p[1]) * EV]; }
hollow([...ARCH, [BF + 0.2, EV], [BF + 0.2, -EV]], LOW, 6.6, { kind: 'room', room: 'foyer', look: 'foyer' });
const inner = u => lerp(LOW_ROOF, u) - 0.35;
hollow(boxRing(BF + 0.19, -0.4, -IN + 0.2, IN - 0.2), LOW, 7.65, { kind: 'room', room: 'foyer', look: 'foyer', top: inner, open: true });
hollow(boxRing(PYRAMID.u - PYRAMID.h + 0.15, PYRAMID.u + PYRAMID.h - 0.15, PYRAMID.v - PYRAMID.h + 0.15, PYRAMID.v + PYRAMID.h - 0.15), 6.9, PYRAMID.top, { kind: 'vault', top: (u, v) => pyramid(u, v) - 0.15 });
rooms.set('foyer', { id: 'foyer', look: 'foyer', y0: LOW, y1: 6.6, parts: voids.filter(a => a.room === 'foyer') });
block(-2.9, -0.4, -IN + 0.2, IN - 0.2, LOW, FL, { low: true, podium: true }); block(-3.25, -2.9, -IN + 0.2, IN - 0.2, LOW, LOW + 0.2, { low: true, podium: true });
// the wings, two storeys: to the north the tickets and the café, to the south the skates; lobbies behind them, by the stairs in the glass bays
const MID = -6.3, CEIL1 = UP - 0.25, CEIL2 = 8.1;
for (const s of SD) {
  const side = s < 0 ? 'N' : 'S', v = ord((IN + 0.2) * s, (BV - 0.35) * s);
  room('front' + side, s < 0 ? 'cafe' : 'skates', [[BF + 0.3, MID - 0.15, ...v]], LOW, CEIL1); room('lobby' + side, 'lobby', [[MID + 0.15, -0.4, ...v]], LOW, CEIL1);
  room('upper' + side, s < 0 ? 'office' : 'gym', [[BF + 0.3, MID - 0.15, ...v]], UP, CEIL2); room('over' + side, 'lobby', [[MID + 0.15, -0.4, ...v]], UP, CEIL2);
  const c = ord((BV + 0.35) * s, (BW - 0.3) * s), R = stairs('bay' + side, 'u', -1, -0.35, 1.3, 2.7, 1.2, ...c, [LOW, UP], 7.5, 'bay'); R.parts[0].top = u => lerp(BAY_ROOF, u) - 0.15;
}
// the annex: the machine for the ice, the cooling plant, a store
const SHED = 5.1; room('garage', 'shed', [[HU + 0.35, AU - 0.35, 0.4, 7.6]], FL, SHED); room('plant', 'shed', [[HU + 0.35, AU - 0.35, AV[0] + 0.35, 0]], FL, SHED); room('store', 'shed', [[HU + 0.35, AU - 0.35, 8, AV[1] - 0.35]], FL, SHED);

/* ---------- the doors ---------- */
for (const v of [-3.6, 0, 3.6]) door('u', 0, v, 1.8, FL, 2.3, { leaf: 'glazed' });
for (const s of SD) {
  door('v', IN * s, -4.7, 1.3, LOW, 2.2, { leaf: 'white' }); door('v', IN * s, -9.3, 3.4, LOW, 2.6, { leaf: null, hatch: true });   // from the foyer: into the lobby, the open front of the café and of the skates
  door('u', MID, 14.5 * s, 1.1, LOW, 2.15, { leaf: 'white' }); door('v', BV * s, -1, 1.1, LOW, 2.15, { leaf: 'white' });
  door('v', (BW - 0.15) * s, -1, 1.1, LOW, 2.2, { leaf: 'red' });
  door('v', BV * s, -1, 1.1, UP, 2.15, { leaf: 'white' }); door('u', MID, 14.5 * s, 1.1, UP, 2.15, { leaf: 'white' }); door('v', IN * s, -1.6, 1.6, UP, 2.2, { leaf: null });
  door('u', 0, 11.5 * s, 1.6, UP, 2.15, { leaf: 'white' }); door('u', 0, 11.5 * s, 1.6, FL, 2.15, { leaf: 'white' });
}
door('u', HU, 4, 3.2, FL, 2.9, { leaf: 'roll' }); door('u', AU - 0.15, 4, 3, FL, 2.8, { leaf: 'roll' }); door('v', 7.8, 73.4, 1.1, FL, 2.1, { leaf: 'steel' }); door('u', AU - 0.15, -3.4, 1.1, FL, 2.1, { leaf: 'steel' });
door('u', HU - 0.2, 16.6, 3.2, FL, 3.2, { leaf: 'roll' });   // the gate to the yard
door('v', 0.2 - HV, 4.6, 1.7, FL, 2.15, { leaf: 'street', g: 1.2 }); door('v', 0.2 - HV, 67.6, 1.7, FL, 2.15, { leaf: 'street', g: 1.35 }); door('v', HV - 0.2, 67.6, 1.7, FL, 2.15, { leaf: 'street', g: 1.35 });

/* ---------- the glass ---------- */
// the curved front: a bay is a flat pane of wall between two corners; at(s, d, y): s along it, d into it
const BAY = Array.from({ length: BAYS }, (_, i) => { const [p, q] = [CORNERS[i], CORNERS[i + 1]], w = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (p[0] + q[0]) / 2, v = (p[1] + q[1]) / 2, a = -CA + 2 * CA * (i + 0.5) / BAYS, nu = -Math.cos(a), nv = Math.sin(a); return { i, u, v, nu, nv, w, at: (s, d) => [u - nv * s - nu * d, v + nu * s - nv * d] }; });
const FRONT = [3, 7, 11], DOOR_H = 2.2, THICK = 0.32 * Math.cos(CA / BAYS);
for (const b of BAY) {
  const ring = h => [b.at(-h, 0), b.at(h, 0), b.at(h, THICK), b.at(-h, THICK)], y0 = FRONT.includes(b.i) ? LOW + DOOR_H + 0.06 : GLASS[0];
  if (y0 > GLASS[0]) { const d = { ax: null, u: b.u, v: b.v, nu: b.nu, nv: b.nv, c: b.v, lo: 0, hi: THICK, w: 1.5, y0: LOW, y1: LOW + DOOR_H, out: 1, leaf: 'front', bay: b }; hollow(ring(0.75), LOW, LOW + DOOR_H, { kind: 'door', door: d }); doors.push(d); }
  const w = { ax: null, c: 0, u: b.u, v: b.v, nu: b.nu, nv: b.nv, w: b.w - 0.02, y0, y1: GLASS[1], look: 'front', grid: [1, y0 > GLASS[0] ? 3 : 5], deep: DEEP, t: THICK, room: 'foyer', bay: b }; hollow(ring(w.w / 2), y0, GLASS[1], { kind: 'win', win: w }); wins.push(w);
}
for (const s of SD) {
  win('v', CV * s, s, (onCurve(CA)[0] + BF) / 2 + 0.08, 1.5, ...GLASS, 'front', [1, 5]);   // the short glass sides of the curve
  // the strips of glass round the corners of the front block
  for (const [y0, y1, n] of [[LOW + 0.1, CEIL1 - 0.05, 3], [UP + 0.1, 8, 4]]) { win('u', BF, -1, (BV - 0.9) * s, 1.05, y0, y1, 'corner', [1, n]); win('v', BV * s, s, BF + 0.92, 1.05, y0, y1, 'corner', [1, n]); }
  // the bays with the stairs: red bars, green glass
  win('v', BW * s, s, -3.65, 3.3, LOW + 0.2, 5.5, 'bay', [3, 4]); win('v', BW * s, s, -1, 1.25, LOW + 2.35, 7.2, 'bay', [1, 4]); win('u', BU, -1, 18.55 * s, 2, LOW + 0.2, 5.1, 'bay', [2, 4]);
}
// the blue window in the gable, over the pyramid
win('u', 0, -1, 0, 7.2, 10.4, 13.1, 'gable', [7, 3]);

/* ---------- the outside stairs: open porches of steel at both long sides ---------- */
const FOOT = 1;   // under the lowest ground at them
for (const s of SD) for (const u of STAIR.us) {
  const [v0, v1] = ord(HV * s, (STAIR.v + 0.05) * s), [a, b] = ord(HV * s, STAIR.v * s), m = u + STAIR.land, e = m + STAIR.run, g = 1.17 + 0.0035 * (e - 10);
  hollow(boxRing(u - 0.05, e + 0.05, v0, v1), FOOT, STAIR.top - 0.12, { kind: 'porch' }); door('v', (HV - 0.2) * s, u + 2, 1.7, UP, 2.15, { leaf: 'street' });
  block(u, m, a, b, UP - 0.16, UP, { plate: true, steel: true }); slope(m, e, a, b, 'u', -1, g, UP, { th: 0.22, steps: STAIR.n, steel: true });
  const o = (STAIR.v - 0.06) * s; rail(u + 0.05, o, m, o, UP); rail(u + 0.05, HV * s, u + 0.05, o, UP); rail(m, o, e, o, UP, g); rail(m, (HV + 0.1) * s, e, (HV + 0.1) * s, UP, g);
  walk(e - 3.1, HV * s, e - 3.1, o, 0.5, g + 1.55);   // too low to go on under the flight
  for (const [p, q] of [[u + 0.1, o], [m, o]]) post(p, q, 0.07, FOOT, UP - 0.16, { kind: 6 });
}

/* ---------- the hall ----------
   stuff: a note of each thing for the drawing (inside.js) */
const stuff = [], note = (type, o) => stuff.push({ type, ...o });
const RINK = { u: 35.2, v: 0, a: 30, b: 14, r: 8, h: 1.12, glass: 2.5 };   // the ice: its middle, half its length and width, the radius of its corners; the height of the boards, of the glass on them
// the boards: the line of their inner face, [u, v] every step along, the straight parts and the four corners
const boards = (() => { const { u, v, a, b, r } = RINK, P = []; for (const [su, sv, t0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 8; i++) { const t = (t0 + i / 8) * Math.PI / 2; P.push([u + su * (a - r) + r * Math.cos(t), v + sv * (b - r) + r * Math.sin(t)]); } return P; })();
// the openings in them [u or v, half its width]: the doors of the players' and the penalty benches, of the skaters, the gate of the machine
const GATES = [{ side: 'v-', c: 29, w: 0.5 }, { side: 'v-', c: 41.4, w: 0.5 }, { side: 'v+', c: 32, w: 0.5 }, { side: 'v+', c: 38.4, w: 0.5 }, { side: 'u-', c: -3.6, w: 0.75 }, { side: 'u+', c: 4, w: 1.7 }, { side: 'v+', c: 17, w: 0.75 }];
const WALLS = [];   // the pieces of the boards between the gates: [u0, v0, u1, v1, along: the metres from the start]
{
  const n = boards.length; for (let i = 0; i < n; i++) {
    const p = boards[i], q = boards[(i + 1) % n], flat = Math.abs(p[1] - q[1]) < 1e-6 ? 'v' : Math.abs(p[0] - q[0]) < 1e-6 ? 'u' : null, L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.01) continue; let cuts = [[0, L]];
    if (flat) for (const g of GATES) { if (g.side !== flat + ((flat === 'v' ? p[1] : p[0] - RINK.u) > 0 ? '+' : '-')) continue; const k = flat === 'v' ? 0 : 1, c = (g.c - p[k]) * Math.sign(q[k] - p[k]); cuts = cuts.flatMap(([a, b]) => (c > a && c < b ? [[a, c - g.w], [c + g.w, b]] : [[a, b]])); }
    for (const [a, b] of cuts) WALLS.push([p[0] + (q[0] - p[0]) * a / L, p[1] + (q[1] - p[1]) * a / L, p[0] + (q[0] - p[0]) * b / L, p[1] + (q[1] - p[1]) * b / L]);
  }
}
const THICK_B = 0.22;
for (const [u0, v0, u1, v1] of WALLS) {
  const L = Math.hypot(u1 - u0, v1 - v0), nu = (v1 - v0) / L, nv = -(u1 - u0) / L, k = Math.sign((u0 + u1 - 2 * RINK.u) * nu + (v0 + v1) * nv) * THICK_B, m = k / 2;   // out of the rink
  thing([[u0, v0], [u1, v1], [u1 + nu * k, v1 + nv * k], [u0 + nu * k, v0 + nv * k]], FL, FL + RINK.h, { kind: 5, askew: true, line: [[u0 + nu * m, v0 + nv * m], [u1 + nu * m, v1 + nv * m]], board: true }); walk(u0 + nu * m, v0 + nv * m, u1 + nu * m, v1 + nv * m, FL, FL + RINK.h + RINK.glass);
}
// the glass over the boards: panes that break, for the page alone (the drones look in at the windows of the street only)
const SHIELD = [];
for (const [u0, v0, u1, v1] of WALLS) {
  const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / 2.4)), nu = (v1 - v0) / L, nv = -(u1 - u0) / L, k = Math.sign((u0 + u1 - 2 * RINK.u) * nu + (v0 + v1) * nv), end = Math.min(Math.abs(u0 - RINK.u), Math.abs(u1 - RINK.u)) > RINK.a - RINK.r - 0.5;
  const bench = !end && v0 < 0 && Math.abs((u0 + u1) / 2 - RINK.u) < 6; if (bench) continue;   // none before the players' benches
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, w = L / n; SHIELD.push({ ax: null, c: i, u: u0 + (u1 - u0) * t + nu * k * 0.1, v: v0 + (v1 - v0) * t + nv * k * 0.1, nu: nu * k, nv: nv * k, w, y0: FL + RINK.h, y1: FL + RINK.h + (end ? RINK.glass : 1.6), look: 'shield', grid: [1, 1], deep: 0, t: 0.02, room: 'hall' }); }
}
// the stands: six rows on a block of masonry, the walk over them; aisles at the doors to the outside stairs
const STAND = { u0: 7, u1: 61, v: 15.8, n: 6, d: 0.67, y: FL + 0.62, rise: 0.37, aisle: 0.6 }, WALKV = STAND.v + STAND.n * STAND.d, AISLES = STAIR.us.map(u => u + 2);
const rowY = i => (i < STAND.n ? STAND.y + STAND.rise * i : UP);
const SEATS = [];   // [the u of the first seat, how many, how far apart, the row, the side]
for (const s of SD) {
  for (let i = 0; i < STAND.n; i++) block(STAND.u0, STAND.u1, ...ord((STAND.v + STAND.d * i) * s, (HV - WALL) * s), i ? rowY(i) - STAND.rise - 0.05 : FL, rowY(i), { low: true, stand: i });
  block(STAND.u0, STAND.u1, ...ord(WALKV * s, (HV - WALL) * s), UP - 0.42, UP, { low: true, stand: STAND.n });
  const cuts = [STAND.u0 + 0.1, ...AISLES.flatMap(c => [c - STAND.aisle, c + STAND.aisle]), STAND.u1 - 0.1], count = [7, 33, 34, 29];
  for (let i = 0; i < STAND.n; i++) count.forEach((n, k) => { const a = cuts[2 * k], p = (cuts[2 * k + 1] - a) / n; SEATS.push([a + p / 2, n - (s < 0 && i === STAND.n - 1 && k === 2 ? 2 : 0), p, i, s]); });   // two places short at the table of the judges: 1 234 in all
  const f = (STAND.v - 0.06) * s; rail(STAND.u0, f, STAND.u1, f, STAND.y, STAND.y, 0.95);   // along the front of the stand
  // the steps up to it at its ends, from the floor to the first row
  for (const [a, b] of [[STAND.u0 - 0.6, STAND.u0], [STAND.u1, STAND.u1 + 0.6]]) block(a, b, ...ord(STAND.v * s, (STAND.v + 1.4) * s), FL, FL + 0.31, { low: true, step: true });
  for (const u of [STAND.u0, STAND.u1]) { rail(u, (STAND.v + 2 * STAND.d) * s, u, (STAND.v + 4 * STAND.d) * s, rowY(3)); rail(u, (STAND.v + 4 * STAND.d) * s, u, WALKV * s, rowY(5)); }
  // the walk goes on over the floor to the gallery behind the goal; at the far end a flight down
  block(WALL, STAND.u0, ...ord(WALKV * s, (HV - WALL) * s), UP - 0.25, UP, { plate: true }); rail(2.6, WALKV * s, STAND.u0, WALKV * s, UP);
  slope(STAND.u1, STAND.u1 + 4.6, ...ord(WALKV * s, (HV - WALL) * s), 'u', -1, FL, UP, { steps: 17 }); rail(STAND.u1, WALKV * s, STAND.u1 + 4.6, WALKV * s, UP, FL);
  post(6.8, (WALKV + 0.1) * s, 0.1, FL, UP - 0.25);
}
// the gallery behind the goal
block(WALL, 2.6, -WALKV, WALKV, UP - 0.25, UP, { plate: true }); rail(2.6, -WALKV, 2.6, WALKV, UP); for (const v of [-17, -12, -6.5, -1.8, 1.8, 6.5, 12, 17]) post(2.45, v, 0.11, FL, UP - 0.25);
// and the one in the foyer, between the upper storeys of the wings
block(-2.9, -0.4, -IN + 0.2, IN - 0.2, UP - 0.25, UP, { plate: true }); rail(-2.85, -IN + 0.2, -2.85, IN - 0.2, UP); for (const v of [-4, 4]) post(-2.75, v, 0.13, LOW, UP - 0.25); for (const v of [-6.1, -2.05, 2.05, 6.1]) post(BF + 0.25, v, 0.15, LOW, 6.6);
// the frames of glued timber every 5.8 m, each on two columns
const FRAMES = Array.from({ length: 12 }, (_, i) => 3.3 + 5.8 * i); for (const u of FRAMES) for (const s of SD) { const [a, b] = ord(20.8 * s, 21 * s), y = u > STAND.u0 && u < STAND.u1 + 4.6 ? UP : FL; block(u - 0.13, u + 0.13, a, b, y, 8.8, { kind: 5, column: true }); }
// the benches: of the players on the north side, of the punished and the judges' table on the south; benches to put the skates on
for (const [u0, u1] of [[24.4, 34.2], [36.2, 46]]) { block(u0, u1, -15.65, -15.3, FL, FL + 0.46, { kind: 5 }); note('bench', { u0, u1, v0: -15.65, v1: -15.3, y: FL }); } note('ads', { u0: 23, u1: 47.4, v: -15.72, y: FL });
for (const [u0, u1] of [[29.6, 33], [37.4, 40.8]]) { block(u0, u1, 15.25, 15.6, FL, FL + 0.46, { kind: 5 }); note('bench', { u0, u1, v0: 15.25, v1: 15.6, y: FL }); } block(34, 36.4, 15.1, 15.6, FL, FL + 0.76, { kind: 5 }); note('table', { u0: 34, u1: 36.4, v0: 15.1, v1: 15.6, y: FL });
// the goals
const GOALS = [[RINK.u - RINK.a + 4, -1], [RINK.u + RINK.a - 4, 1]]; for (const [u, s] of GOALS) { for (const v of [-0.94, 0.94]) { post(u, v, 0.05, FL, FL + 1.22); walk(u, v, u + 1.05 * s, v * 0.9, FL, FL + 1.2); } walk(u + 1.05 * s, -0.85, u + 1.05 * s, 0.85, FL, FL + 1.1); note('goal', { u, s, y: FL }); }
// the four ducts of the heating behind the far goal, the machine for the ice in its garage, the plant
for (let i = 0; i < 4; i++) { const v = -17.6 + 1.5 * i; post(69.3, v, 0.42, FL, 8.6, { kind: 6 }); note('duct', { u: 69.3, v, y: FL }); }
block(71.3, 75, 0.55, 2.3, FL, FL + 2, { kind: 6 }); note('machine', { u0: 71.3, u1: 75, v0: 0.55, v1: 2.3, y: FL });
for (const [u0, v0] of [[71.3, -6.4], [71.3, -4.3]]) { block(u0, u0 + 1.5, v0, v0 + 1.7, FL, FL + 1.8, { kind: 6 }); note('cooler', { u0, u1: u0 + 1.5, v0, v1: v0 + 1.7, y: FL }); } block(71.2, 71.7, 8.3, 12.4, FL, FL + 2.1, { kind: 5 }); note('shelf', { u0: 71.2, u1: 71.7, v0: 8.3, v1: 12.4, y: FL });

/* ---------- the front block ---------- */
// the tickets: a counter in the open front of the north wing, the café behind it; the skates: a counter, racks, the grinder
for (const s of SD) { const [a, b] = ord(6.9 * s, 7.45 * s); block(-10.95, -8.9, a, b, LOW, LOW + 1.1, { kind: 5 }); note('counter', { u0: -10.95, u1: -8.9, v0: a, v1: b, y: LOW, s }); }
block(-7, -6.5, -12.6, -8.2, LOW, LOW + 2.2, { kind: 5 }); note('bar', { u0: -7, u1: -6.5, v0: -12.6, v1: -8.2, y: LOW });
for (const [u, v] of [[-10.6, -14.6], [-10.6, -10.9], [-8.4, -15.3]]) { post(u, v, 0.38, LOW, LOW + 0.76, { kind: 5 }); note('cafe', { u, v, y: LOW }); }
for (const v of [9.6, 11.4, 13.2]) { block(-11.4, -8.6, v - 0.28, v + 0.28, LOW, LOW + 2, { kind: 5 }); note('racks', { u0: -11.4, u1: -8.6, v0: v - 0.28, v1: v + 0.28, y: LOW }); } block(-11.9, -11.1, 15.2, 16.3, LOW, LOW + 1, { kind: 5 }); note('grinder', { u0: -11.9, u1: -11.1, v0: 15.2, v1: 16.3, y: LOW });
// the lobbies: benches to change the shoes
for (const s of SD) for (const c of [9.6, 12.4]) { const [a, b] = ord((c - 0.95) * s, (c + 0.95) * s); block(-3.75, -3.3, a, b, LOW, LOW + 0.45, { kind: 5 }); note('bench', { u0: -3.75, u1: -3.3, v0: a, v1: b, y: LOW }); const [p, q] = ord((c - 0.95) * s, (c + 0.95) * s); note('hooks', { u: MID + 0.15, v0: p, v1: q, y: LOW }); }
// the podium ends at the lobbies, which lie lower: a step at each of their doors to the hall
for (const s of SD) block(-1.1, -0.4, ...ord(10.5 * s, 12.5 * s), LOW, LOW + 0.2, { low: true, step: true });
// upstairs: an office with desks, a room to train in
for (const v of [-9, -12.5]) { block(-11, -9.4, v - 0.4, v + 0.4, UP, UP + 0.75, { kind: 5 }); note('desk', { u0: -11, u1: -9.4, v0: v - 0.4, v1: v + 0.4, y: UP }); } block(-7, -6.5, -12.4, -8, UP, UP + 1.9, { kind: 5 }); note('bookcase', { u0: -7, u1: -6.5, v0: -12.4, v1: -8, y: UP });
for (const v of [8.6, 11.4]) { block(-10.9, -9.1, v - 0.35, v + 0.35, UP, UP + 0.45, { kind: 5 }); note('press', { u0: -10.9, u1: -9.1, v0: v - 0.35, v1: v + 0.35, y: UP }); } note('mats', { u0: -11.4, u1: -7.4, v0: 13.2, v1: 16, y: UP });
// the foyer: two benches
for (const [u, v] of [[-13.4, -4.9], [-13.4, 4.9]]) { block(u - 0.24, u + 0.24, v - 1, v + 1, LOW, LOW + 0.45, { kind: 5 }); note('bench', { u0: u - 0.24, u1: u + 0.24, v0: v - 1, v1: v + 1, y: LOW }); }

/* ---------- the plan as the city takes it (src/landmarks/hand-plans.mjs) ---------- */
const { treads, ways } = KIT.approaches();
const outer = world(OUTER), low = d => d.y0 < FL + 0.1;
const rec = d => { if (d.ax !== null) return KIT.rec(d); const [nx, nz] = dir(d.nu, d.nv), [x, z] = KIT.world([[d.u, d.v]]); return { x, z, nx, nz, tx: -nz, tz: nx, w: d.w, tight: true, t: THICK, ht: d.y1 - d.y0, d }; };
const gap = (ax, at, c, w) => rec({ ax, lo: at - 0.05, hi: at + 0.05, c, w, y0: 0, y1: 0, out: 0 });
const PLAN = {
  id: ID, key: 'ledus', house: true, hand: true, landmark: true, tight: true, f: F, floor: FL, yb: 0, h: 14.6, ceil: 2.6, fh: UP - FL, floors: 2, outer, inner: outer, drop: [], solids: SOLIDS.map(r => ({ ring: world(r.ring), y: r.y })),
  doors: doors.filter(d => d.out && low(d)).map(rec), navs: [...doors.filter(d => !d.out && low(d)).map(rec), gap('u', 5.2, -3.6, 1.3), gap('u', 65.2, 4, 3), gap('v', -14.1, 29, 0.9), gap('v', 14.1, 17, 1.3), ...SD.flatMap(s => [gap('u', 4.2, 17.6 * s, 3.5), gap('u', 64, 17.6 * s, 3.5), gap('u', 4, 14.8 * s, 1.3), gap('u', 66.5, 14.8 * s, 1.3)])],
  wins: wins.map(pane), parts: [], furn: [], flights: [], rails: [], pits: []
};
const PANES = SHIELD.map(pane);
PLAN.botWalls = KIT.botWalls;
PLAN.ways = ways.map(KIT.wayRamp);
PLAN.wh = () => ({ inner: outer, ib: bboxOf(outer), rooms: [outer], ceil: 2.6, doors: [], props: [], pf: null, fh: UP - FL, slabs: [], ramps: PLAN.ways, ways: PLAN.ways, top: 14.6, floor: FL, house: true, at: KIT.at, stand: KIT.stand, over: KIT.over, roof: KIT.roof, wins: [...PLAN.wins, ...PANES], gb: 0, ser: true });
/* where a marksman of the bots goes up to (server/world.mjs stairPosts), [u, v, over the floor]: up the outside stairs to the
   walks over the stands, from where the whole ice lies open; the top row at the other side */
const H = UP - FL, climb = (s, u) => { const e = u + STAIR.land + STAIR.run, v = 22.4 * s; return [[e + 1.6, v, 0], [e + 0.2, v, 1.25 - FL], [u + STAIR.land, v, H], [u + 2, v, H], [u + 2, 20.3 * s, H]]; };
PLAN.posts = [upTo([...climb(-1, 26), [33, -20.25, H]], [0, 1]), upTo([...climb(1, 44), [40, 20.25, H]], [0, -1])];
// the plan of the house in the data (records: those of citydata.js), or null when they have another one there
function ledusPlan(records, dec) { const r = records && records[ID]; if (records && !(r && r[7])) return null; const p = r && dec(r[7]); return p && !(Math.abs(p[0] - outer[0]) < 90 && Math.abs(p[1] - outer[1]) < 90) ? null : PLAN; }

export { AISLES, AU, AV, BAY, BAYS, BAY_ROOF, BF, BU, BV, BW, CA, CEIL1, CEIL2, CR, CU, CURVE, CV, DEEP, F, FL, FRAMES, FRONT, GABLE, GATES, GLASS, GOALS, HALL, HU, HV, ID, IN, LOW, LOW_ROOF, MID, OUTER, PANES, PLAN, PYRAMID, RINK, SD, SEATS, SHED, SHIELD, STAIR, STAND, THICK, THICK_B, UP, WALKV, WALL, WALLS, boards, boxRing, ceil, doors, edges, faces, gable, holds, inRing, inner, isOpen, ledusPlan, lerp, onCurve, ord, pane, rails, ramps, roofAt, rooms, rowY, slopeY, stops, stuff, things, treads, voids, walks, wins, world };

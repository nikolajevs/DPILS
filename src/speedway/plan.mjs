import { bboxOf } from '../buildings/warehouses.mjs';
import { SPW_AXIS } from '../landmarks/speedway-axis.mjs';
import { boxRing } from '../landmarks/void-kit.mjs';
import { FL, FLOOR, G0, SKY, WALL, Y, makeStand } from './stand-kit.mjs';
import { solidsOf } from './yard-plan.mjs';

/* ---------- the two stands of the stadium «Lokomotīve» (Jelgavas iela 54) ----------
   One plan for the page and the game server (src/landmarks/hand-plans.mjs): the rows, the ways in from below, the rooms, the
   roof and the cabins are drawn by it (stands.js, rooms.js), the body, the shots and the bots go by it.

   Stand A, by Jelgavas iela: 14 rows on raking beams of concrete every 6.03 m, over the middle a roof of eleven vaults on
   trusses; three ways in, rooms under the rows that open onto the yard behind, a ramp for wheelchairs at its left end.
   Stand B, across the track: 15 rows, open from below, cars stand there. Where they stand, their rows, aisles and ways in:
   the orthophoto and the laser scan of LGIA; the looks: Mapillary 2019–2023, the photographs and the plan of the club.
   No plan of the rooms was found: their row, their doors and the inside of the cabins are laid out by the walls seen. */
const F = SPW_AXIS.f;

/* ========== stand A ========== */
const AU = [-60.3, 54], AV = 47.15, BAY = 6.03, ROOF = { u0: -36.18, u1: 30.15, v0: 52, v1: 61.6, n: 11, front: 14.4, back: 13, rise: 0.4 };
const frameU = k => Math.max(AU[0] + 0.2, Math.min(AU[1] - 0.2, -60.3 + BAY * k));
const valley = v => ROOF.front + (ROOF.back - ROOF.front) * (v - ROOF.v0) / (ROOF.v1 - ROOF.v0);
const vault = (u, v) => { const t = (u - ROOF.u0) / BAY % 1; return valley(v) + ROOF.rise * 4 * t * (1 - t); };
const roofA = (u, v) => (u > ROOF.u0 && u < ROOF.u1 && v > ROOF.v0 && v < ROOF.v1 ? Y(vault(u, v)) : SKY);
const OUT_A = [[-70, AV], [55.7, AV], [55.7, 63.45], [-60.5, 63.45], [-60.5, 57.4], [-70, 57.4]];
const VOM_A = [[-35, -31.6], [-4.9, -1.5], [25.2, 28.6]];
const A = makeStand({
  name: 'stand A', F, v0: AV, s: 1, u0: AU[0], u1: AU[1], OUTER: OUT_A, roofAt: roofA, top: 14.8, walkH: 1.6, walkD: 2.2, n: 15, rise: 0.4667, pitch: 0.743, topD: 1.35, voms: VOM_A, cut: 3,
  aisles: [[-60.3, -58.9], [-36.4, -35], [-31.6, -30.1], [-6.4, -4.9], [-1.5, 0.1], [24, 25.2], [28.6, 30], [52.5, 54]], skip: [[-0.3, 4.2, 12, 13], [-4.9, -1.5, 5, 5], [-4.9, -1.5, 11, 11]]
});
const CUT = A.dOf(3), ROOMS = [4.7, 8.65], HALL = 8.9, CEIL = 2.75, LID = 2.95, TOP = A.hOf(14);   // the rooms: their depth, the front of the yard behind, their ceiling, its top; the walk along the top
// the open air over the walk and the first rows; over the rooms; the yard behind; the ramp at the left end
A.hollow(A.box(...AU, 0, CUT), Y(A.walkH), SKY, A.openTop({ kind: 'air' }));
A.hollow(A.box(...AU, CUT, HALL), Y(LID), SKY, A.openTop({ kind: 'air' })); A.hollow(boxRing(-60.5, 55.7, AV + HALL, 63.45), FL, SKY, A.openTop({ kind: 'room', room: 'yard', look: 'yard' }));
A.endStair(1);
A.hollow(boxRing(-70, AU[0], AV, 57.4), FL, SKY, { kind: 'air' });
for (const [a, b] of VOM_A) A.hollow(A.box(a, b, CUT, HALL), FL, Y(A.lintel), { kind: 'room', room: 'way', look: 'way' });
A.rail(AU[0], 0.08, 55.5, 0.08, A.walkH); A.sideRail(AU[0]); A.sideRail(AU[1]);

/* the ramp: along the front to the left, round half a ring and back to the yard */
const RAMP = { u: -65, v: 52.2, R: 4.75, r: 3.05, n0: 5, n1: 13 };
const rampLine = (() => {   // [outer point, inner point, height] along it
  const P = [], L0 = AU[0] - RAMP.u, m = (RAMP.R + RAMP.r) / 2, L = L0 + Math.PI * m, h = s => A.walkH + (FLOOR - A.walkH) * s / L;
  for (let i = 0; i <= RAMP.n0; i++) { const s = L0 * i / RAMP.n0; P.push([[AU[0] - s, RAMP.v - RAMP.R], [AU[0] - s, RAMP.v - RAMP.r], h(s)]); }
  for (let i = 1; i <= RAMP.n1; i++) { const a = Math.PI * i / RAMP.n1, at = r => [RAMP.u - r * Math.sin(a), RAMP.v - r * Math.cos(a)]; P.push([at(RAMP.R), at(RAMP.r), h(L0 + m * a)]); }
  return P;
})();
for (let i = 0; i + 1 < rampLine.length; i++) {
  const [[p, q, h0], [p1, q1, h1]] = [rampLine[i], rampLine[i + 1]], h = (h0 + h1) / 2; A.thing([p, p1, q1, q], FL, Y(h), { low: true, askew: true, ramp: true });
  for (const [a, b] of [[p, p1], [q, q1]]) { A.walks.push([...a, ...b, FL, Y(h)]); A.rail(a[0], a[1] - AV, b[0], b[1] - AV, h0, h1, 'ramp'); }
}

/* the back of it: the breast along the top walk, the beams with their columns, the posts of the roof, the siding over the rooms */
const VIP = { u0: 0, u1: 12, d0: A.BACK, d1: 16.15, h: TOP, top: 11.75 }, JURY = { u0: 35.5, u1: 52, d0: A.dOf(14), d1: 15.75, h: TOP, top: 12.05 }, TALK = { u0: -6, u1: 0, d0: 5.85, d1: 10.85, h: 10.3, top: 12.8 };
for (const [a, b] of [[AU[0], VIP.u0], [VIP.u1, JURY.u0], [JURY.u1, AU[1]]]) A.block(a, b, ...A.across(A.BACK, A.BACK + WALL), Y(TOP - A.drop), Y(TOP + 1), { breast: true });
const FRAMES = Array.from({ length: 20 }, (_, k) => frameU(k)), COL = 10.6, POSTS = [];
for (const u of FRAMES) { A.beam(u, HALL - 0.1, 14.9); A.block(u - 0.2, u + 0.2, ...A.across(COL - 0.2, COL + 0.2), FL, Y(A.under(COL) - 0.55), { column: true }); }
for (let k = 4; k <= 15; k++) { const u = ROOF.u0 + BAY * (k - 4), on = u > VIP.u0 - 0.2 && u < VIP.u1 + 0.2 ? VIP.top : TOP - A.drop; POSTS.push([u, 14.35, on, valley(AV + 14.35) - 0.05]); A.block(u - 0.11, u + 0.11, ...A.across(14.24, 14.46), Y(on), Y(valley(AV + 14.35) - 0.05), { post: true }); }
A.block(...AU, ...A.across(HALL - WALL, HALL), Y(LID), Y(A.under(HALL) - 0.3), { siding: true });

/* the cabins: of the judges on the walk along the top, of the guests behind it, of the commentators under the roof.
   sides: [side, [[from, to, 'wall' | 'glass' | 'door'], …]]; a band of glass from G0 to G1 over the floor */
const GLASS = [0.95, 2.25], DOOR = 2.1, CABINS = [], PANES = [];
function cabin(key, o, sides) {
  const { u0, u1, d0, d1, h, top } = o, roof = 0.2, put = (a, b, c, e, h0, h1, k) => A.block(a, b, ...A.across(c, e), Y(h0), Y(h1), { cabin: key, kind: 5, ...k });
  put(u0, u1, d0, d1, top - roof, top, { plate: true, lid: true }); CABINS.push({ key, ...o, sides });
  for (const [side, parts] of sides) for (const [a, b, what] of parts) {
    const ax = side[0], lo = side[1] === '-', at = ax === 'u' ? (lo ? [u0, u0 + WALL] : [u1 - WALL, u1]) : lo ? [d0, d0 + WALL] : [d1 - WALL, d1], piece = (h0, h1) => (ax === 'u' ? put(...at, a, b, h0, h1) : put(a, b, ...at, h0, h1));
    if (what === 'wall') piece(h, top - roof); else if (what === 'door') piece(h + DOOR, top - roof); else {
      piece(h, h + GLASS[0]); piece(h + GLASS[1], top - roof); const m = (at[0] + at[1]) / 2, c = (a + b) / 2, n = lo ? -1 : 1, N = Math.max(1, Math.round((b - a) / 1.5));
      if (ax === 'u') A.walk(m, a, m, b, h, h + GLASS[1]); else A.walk(a, m, b, m, h, h + GLASS[1]);
      PANES.push({ ax: null, c, u: ax === 'u' ? m : c, v: A.D(ax === 'u' ? c : m), nu: ax === 'u' ? n : 0, nv: ax === 'u' ? 0 : n, w: b - a, y0: Y(h + GLASS[0]), y1: Y(h + GLASS[1]), look: 'cabin', grid: [N, 1], deep: 0.02, t: 0.04, cabin: key });
    }
  }
}
A.block(JURY.u0, JURY.u1, ...A.across(A.BACK, JURY.d1), Y(TOP - 0.3), Y(TOP), { low: true, deck: true }); A.block(VIP.u0, VIP.u1, ...A.across(A.BACK, VIP.d1), Y(TOP - 0.3), Y(TOP), { low: true, deck: true }); A.block(TALK.u0, TALK.u1, ...A.across(TALK.d0, TALK.d1), Y(TALK.h - 0.2), Y(TALK.h), { plate: true, deck: true });
cabin('jury', JURY, [['v-', [[35.5, 35.9, 'wall'], [35.9, 51.6, 'glass'], [51.6, 52, 'wall']]], ['v+', [[35.5, 52, 'wall']]], ['u-', [[12.8, 13.9, 'door'], [13.9, 15.55, 'wall']]], ['u+', [[12.8, 13.9, 'door'], [13.9, 15.55, 'wall']]]]);
cabin('vip', VIP, [['v-', [[0, 0.7, 'wall'], [0.7, 1.8, 'door'], [1.8, 2, 'wall'], [2, 11.7, 'glass'], [11.7, 12, 'wall']]], ['v+', [[0, 12, 'wall']]], ['u-', [[14.15, 15.95, 'wall']]], ['u+', [[14.15, 15.95, 'wall']]]]);
cabin('talk', TALK, [['v-', [[-6, -5.8, 'wall'], [-5.8, -0.2, 'glass'], [-0.2, 0, 'wall']]], ['u-', [[6.05, 8.6, 'glass'], [8.6, 10.65, 'wall']]], ['u+', [[6.05, 8.6, 'glass'], [8.6, 10.65, 'wall']]], ['v+', [[-6, -1.25, 'wall'], [-1.25, -0.2, 'door'], [-0.2, 0, 'wall']]]]);
// the stair to the commentators: a landing by the top walk, a flight along the rows, a landing at their door
const ST = { d0: 10.95, d1: 12.05, a: 0.1, b: 2.9, c: 4 };
A.block(ST.b, ST.c, ...A.across(ST.d0, A.dOf(14)), Y(A.hOf(12) - 0.3), Y(TOP), { low: true, deck: true }); A.slope(ST.a, ST.b, ...A.across(ST.d0, ST.d1), 'u', -1, Y(TOP), Y(TALK.h), { th: 0.22, steps: 10, steel: true }); A.block(-1.4, ST.a, ...A.across(TALK.d1, ST.d1), Y(TALK.h - 0.2), Y(TALK.h), { plate: true, deck: true });
A.rail(ST.b, ST.d0, ST.c, ST.d0, TOP); A.rail(ST.c, ST.d0, ST.c, A.dOf(14), TOP); A.rail(ST.b, ST.d1, ST.b, A.dOf(14), TOP); for (const d of [ST.d0, ST.d1]) A.rail(ST.b, d, ST.a, d, TOP, TALK.h); A.rail(-1.4, ST.d1, ST.a, ST.d1, TALK.h); A.rail(-1.4, TALK.d1, -1.4, ST.d1, TALK.h); A.walk(0.5, 11.1, 0.5, ST.d1, A.hOf(12), A.hOf(12) + 1.6);
for (const u of [-4.6, -1.8]) for (const d of [6.55, 10.74]) { const i = Math.floor((d - A.walkD) / A.pitch); A.block(u - 0.07, u + 0.07, ...A.across(d - 0.07, d + 0.07), Y(A.hOf(i)), Y(TALK.h - 0.2), { post: true, talk: true }); }

/* the rooms under the rows: [key, look, u0, u1, [the middles of their doors], [of their windows]] */
const stuffA = [], ROOM_A = [
  ['wcM', 'wc', -59, -52, [-53.25], [-57.4, -55.6]], ['wcW', 'wc', -51.7, -45, [-46.25], [-50.2, -48.4]], ['store', 'store', -44.7, -35.4, [-37.25], [-42.6, -40]],
  ['shop', 'shop', -31.2, -24.1, [-29], [-26.4]], ['office', 'office', -23.8, -16.1, [-22.5], [-20.2, -17.8]], ['cups', 'cups', -15.8, -5.3, [-14.5], [-11.4, -8.6]],
  ['cafe', 'cafe', -1.1, 8, [1.25], [3.8, 6.2]], ['kitchen', 'kitchen', 8.25, 13, [11.75], [9.6]], ['guests', 'guests', 13.25, 24.8, [14.75], [17.6, 20.2, 22.8]],
  ['power', 'power', 29, 34, [32.25], []], ['aid', 'aid', 34.25, 41, [35.5], [37.6, 39.6]], ['press', 'press', 41.25, 53.6, [42.75], [45.6, 48.4, 51.2]]];
for (const [key, look, a, b, ds, ws] of ROOM_A) {
  A.room(key, look, [[a, b, ...A.across(...ROOMS)]], FL, Y(CEIL)); for (const c of ds) A.door('v', A.D(8.78), c, 1.1, FL, 2.1, { leaf: 'steel', room: key });
  for (const c of ws) A.win('v', A.D(HALL), 1, c, 1.3, Y(1.45), Y(2.25), 'slot', [2, 1]);
}
/* what stands in them: [type, u0, u1, d0, d1, height, kind (5 wood, 6 stone)]; the drawing takes them by their type (rooms.js) */
const put = (type, u0, u1, d0, d1, h, kind = 5, o = {}) => { A.block(u0, u1, ...A.across(d0, d1), FL + (o.at || 0), FL + (o.at || 0) + h, { kind }); stuffA.push({ type, u0, u1, d0, d1, h, ...o }); };
for (const [a, n] of [[-59, 4], [-51.7, 4]]) { for (let i = 0; i <= n; i++) put('partition', a + 1.1 * i, a + 1.1 * i + 0.05, 4.7, 6.15, 2); for (let i = 0; i < n; i++) put('toilet', a + 1.1 * i + 0.38, a + 1.1 * i + 0.77, 4.72, 5.3, 0.42, 6); }
put('basins', -53.9, -52.05, 4.7, 5.2, 0.85, 6); put('basins', -46.9, -45.05, 4.7, 5.2, 0.85, 6);
put('shelf', -44.6, -39.2, 4.72, 5.25, 2.1); put('cones', -38.4, -37.2, 4.8, 5.8, 0.9); put('rolls', -36.6, -35.6, 4.8, 7.4, 0.8);
put('shirts', -31.1, -25.2, 4.72, 5.05, 2.2); put('counter', -25.9, -25.3, 5.9, 8.0, 1); put('rack', -30.4, -28.4, 6.4, 6.9, 1.35);
put('desk', -23.5, -21.9, 4.9, 5.7, 0.75); put('desk', -20.9, -19.3, 4.9, 5.7, 0.75); put('files', -16.65, -16.15, 4.9, 8.2, 2);
put('case', -15.6, -10.4, 4.72, 5.15, 2.1); put('case', -9.9, -5.5, 4.72, 5.15, 2.1); put('bike', -9.4, -7.5, 6.3, 7.1, 1.05);
put('counter', 2.2, 7.9, 5.9, 6.5, 1.1); put('shelf', 2.4, 7.8, 4.72, 5.05, 2.1); for (const u of [3.4, 5.4, 7.3]) put('tall', u - 0.33, u + 0.33, 7.55, 8.21, 1.08);
put('stove', 8.4, 10.6, 4.72, 5.4, 0.9, 6); put('fridge', 12.2, 12.95, 4.75, 5.45, 1.95, 6); put('counter', 8.35, 8.95, 6.2, 8.1, 0.95);
for (const u of [14.2, 17.6, 21]) { put('sofa', u, u + 2.1, 4.75, 5.6, 0.8); put('low', u + 0.5, u + 1.6, 6.15, 6.75, 0.45); } put('bar', 23.9, 24.5, 5.2, 7.8, 1.1);
put('cabinet', 29.2, 33.8, 4.72, 5.3, 2, 6);
put('couch', 37.3, 39.3, 4.9, 5.6, 0.75); put('glass', 39.9, 40.95, 4.72, 5.1, 1.9); put('desk', 34.4, 35.6, 4.9, 5.6, 0.75);
put('table', 51.2, 51.9, 5.2, 7.8, 0.75); put('wallad', 53.35, 53.55, 5, 8.2, 2.3); for (const u of [45.2, 46.5, 47.8, 49.1]) for (const d of [5.2, 5.85, 7.1, 7.75]) put('chair', u - 0.22, u + 0.22, d - 0.22, d + 0.22, 0.45);
// in the cabins, over the walk along the top
const up = (type, u0, u1, d0, d1, h, H, kind = 5) => { A.block(u0, u1, ...A.across(d0, d1), Y(H), Y(H + h), { kind }); stuffA.push({ type, u0, u1, d0, d1, h, H }); };
up('deskline', 37.6, 50, 12.85, 13.35, 0.75, TOP); for (const [a, b] of [[41.6, 41.8], [46.2, 46.4]]) up('divider', a, b, 14.5, 15.5, 2.3, TOP); up('deskline', -5.7, -0.3, 6.1, 6.6, 0.75, TALK.h); for (const u of [3, 6, 9]) up('sofa', u - 0.9, u + 0.9, 15.05, 15.85, 0.8, TOP); up('bar', 10.6, 11.2, 14.9, 15.9, 1.1, TOP);

/* ========== stand B ========== */
const BU = [-58.5, 55.5], BV = -48.4, OUT_B = boxRing(BU[0] - 1.7, BU[1] + 1.7, BV - 15.8, BV), VOM_B = [[-3.4, 0], [26.5, 30]];
const B = makeStand({
  name: 'stand B', F, v0: BV, s: -1, u0: BU[0], u1: BU[1], OUTER: OUT_B, top: 13.2, walkH: 1.7, walkD: 2.1, n: 16, rise: 0.4625, pitch: 0.765, topD: 1.425, voms: VOM_B, cut: 4,
  aisles: [[-58.5, -57.2], [-32.4, -30.9], [-4.7, -3.4], [0, 1.2], [25.2, 26.5], [30, 31.2], [53.5, 55.5]]
});
const CUT_B = B.dOf(4), TOP_B = B.hOf(15), FRAMES_B = Array.from({ length: 20 }, (_, k) => BU[0] + 0.2 + 5.979 * k), COL_B = [7.6, 13.2];
B.hollow(B.box(...BU, 0, CUT_B), Y(B.walkH), SKY, { kind: 'air' }); B.hollow(B.box(...BU, CUT_B, 15.8), FL, SKY, { kind: 'room', room: 'under', look: 'yard' });
for (const e of [-1, 1]) { B.endStair(e); const [a, b] = e < 0 ? [BU[0] - 1.7, BU[0]] : [BU[1], BU[1] + 1.7]; B.hollow(B.box(a, b, B.BACK + 0.1, 15.8), FL, SKY, { kind: 'air' }); }
for (const [a, b] of [[BU[0], VOM_B[0][0]], [VOM_B[0][1], VOM_B[1][0]], [VOM_B[1][1], BU[1]]]) B.block(a, b, ...B.across(CUT_B - 0.2, CUT_B), Y(B.walkH) - 0.05, Y(B.hOf(3) - B.drop), { shut: true, low: true });   // what closes the space under the first rows from behind
B.rail(BU[0] - 1.5, 0.08, BU[1] + 1.5, 0.08, B.walkH); for (const u of BU) B.sideRail(u);
for (const u of FRAMES_B) { B.beam(u, CUT_B + 0.05, 15.1); for (const d of COL_B) B.block(u - 0.2, u + 0.2, ...B.across(d - 0.2, d + 0.2), FL, Y(B.under(Math.min(d, B.dOf(15))) - 0.55), { column: true }); }
B.block(...BU, ...B.across(B.BACK, B.BACK + WALL), Y(TOP_B - B.drop), Y(TOP_B + 1), { breast: true });
// the tall boards behind the top walk, on posts: [u0, u1, their foot, their top]
const BOARDS = [[-56, -44, 10.3, 13.1], [-38, -26, 10.3, 13.1], [-18, -6, 10.3, 13.1], [3, 15, 10.3, 13.1], [34, 46, 10.3, 13.1]];
for (const [a, b, h0, h1] of BOARDS) { B.block(a, b, ...B.across(15.3, 15.5), Y(h0), Y(h1), { board: true }); for (const u of [a + 0.6, (a + b) / 2, b - 0.6]) B.block(u - 0.08, u + 0.08, ...B.across(15.3, 15.46), Y(TOP_B - B.drop), Y(h0), { post: true }); }

/* ========== the plans as the city takes them (src/landmarks/hand-plans.mjs) ========== */
const gap = (K, ax, at, c, w) => K.rec({ ax, lo: at - 0.05, hi: at + 0.05, c, w, y0: 0, y1: 0, out: 0 });
const roofOf = (K, roofAt) => (x, z) => { const [u, v] = [(x - F[0]) * F[2] + (z - F[1]) * F[3], -(x - F[0]) * F[3] + (z - F[1]) * F[2]], r = roofAt ? roofAt(u, v) : SKY; if (r < SKY) return r; const y = K.stand(x, z, Infinity); return y > -Infinity ? y : null; };
function planOf(id, key, K, { outline, roofAt, panes = [], navs, posts }) {
  const outer = K.world(outline), wins = K.wins.map(K.pane), glass = panes.map(K.pane), PL = {
    id, key, house: true, hand: true, landmark: true, tight: true, f: F, floor: FL, yb: 0, h: Y(K.top), ceil: 2.6, fh: 3, floors: 1, outer, inner: outer, drop: [], solids: [],
    doors: [], navs, wins, glass, parts: [], furn: [], flights: [], rails: [], pits: [], botWalls: K.botWalls, stops: K.stops, ways: [], posts
  };
  PL.wh = () => ({ inner: outer, ib: bboxOf(outer), rooms: [outer], ceil: 2.6, doors: [], props: [], pf: null, fh: 3, slabs: [], ramps: [], ways: [], top: Y(K.top), floor: FL, house: true, at: K.at, stand: K.stand, over: K.over, roof: roofOf(K, roofAt), wins: [...wins, ...glass], gb: 0, ser: true });
  return PL;
}
/* where a marksman of the bots goes up (server/world.mjs stairPosts): [u, d, over the floor]: in by a way from below, along the
   front to an aisle, up it to the walk along the top */
const climb = (K, u, aisle, back, spot, look) => { const w = K.walkH - FLOOR, t = K.hOf(K.n - 1) - FLOOR; return K.upTo([[u, back, 0], [u, K.foot + 0.3, 0], [u, K.walkD - 0.1, w], [u, 1.1, w], [aisle, 1.1, w], [aisle, K.dOf(0) - 0.4, w], [aisle, K.dOf(K.n - 1) + 0.5, t], [spot, K.dOf(K.n - 1) + 0.5, t]].map(([a, d, h]) => [a, K.D(d), h]), look); };
const PLAN_A = planOf(608, 'standA', A, {
  outline: OUT_A, roofAt: roofA, panes: PANES, navs: [...A.doors.map(A.rec), ...VOM_A.map(([a, b]) => gap(A, 'v', A.D(HALL), (a + b) / 2, b - a)), ...VOM_A.map(([a, b]) => gap(A, 'v', A.D(A.foot + 0.6), (a + b) / 2, b - a))],
  posts: [climb(A, -33.3, -35.7, 10, -44, [0, -1]), climb(A, 26.9, 24.6, 10, 18, [0, -1])]
});
// under stand B the cells of the bots' routes hold a column each: ways along the middle of it and in between the columns from the car park
const UNDER_B = [...Array.from({ length: 11 }, (_, i) => gap(B, 'u', -50 + 10 * i, B.D(10.4), 4)), gap(B, 'u', BU[0] - 0.9, B.D(9), 3), gap(B, 'u', BU[1] + 0.9, B.D(9), 3), ...Array.from({ length: 10 }, (_, i) => gap(B, 'v', B.D(COL_B[1]), (FRAMES_B[2 * i] + FRAMES_B[2 * i + 1]) / 2, 5))];
const PLAN_B = planOf(604, 'standB', B, { outline: OUT_B, navs: [...VOM_B.map(([a, b]) => gap(B, 'v', B.D(B.foot + 0.6), (a + b) / 2, b - a)), ...UNDER_B], posts: [climb(B, -1.7, 0.6, 12, 9, [0, 1]), climb(B, 28.2, 25.8, 12, 16, [0, 1])] });
PLAN_A.solids = solidsOf(); PLAN_A.drop = [4668, 6006, 6007, 6008];   // what stands round the track, the pits and the canopies drawn with it (yard-plan.mjs)
// the plan of a stand, or null when its record in the data (citydata.js) is another house
const taker = (PL, name) => { const make = (records, dec) => { const r = records && records[PL.id]; if (records && !(r && r[7])) return null; const p = r && dec(r[7]); return p && !(Math.abs(p[0] - PL.outer[0]) < 160 && Math.abs(p[1] - PL.outer[1]) < 160) ? null : PL; }; Object.defineProperty(make, 'name', { value: name }); return make; };
const standAPlan = taker(PLAN_A, 'standAPlan'), standBPlan = taker(PLAN_B, 'standBPlan');

export { A, AU, AV, B, BAY, BOARDS, BU, BV, CABINS, CEIL, COL, COL_B, CUT, CUT_B, F, FL, FLOOR, FRAMES, FRAMES_B, G0, GLASS, HALL, JURY, LID, PANES, PLAN_A, PLAN_B, POSTS, RAMP, ROOF, ROOMS, ROOM_A, SKY, ST, TALK, TOP, TOP_B, VIP, VOM_A, VOM_B, Y, rampLine, standAPlan, standBPlan, stuffA, taker, valley, vault };

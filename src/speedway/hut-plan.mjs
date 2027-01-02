import { bboxOf } from '../buildings/warehouses.mjs';
import { boxRing, voidHouse } from '../landmarks/void-kit.mjs';
import { F, taker } from './plan.mjs';
import { G0, Y } from './stand-kit.mjs';

/* ---------- the small houses of the stadium ----------
   The ticket house and the house of the jury by Jelgavas iela, the workshop and the house of the technical commission in the
   paddock: each a solid with its rooms cut out of it, in the frame of the stands (plan.mjs). Their outlines and roofs: the laser
   scan; the walls, windows and gates: Mapillary 2019–2023; the rooms are laid out by the doors and the windows.

   hut({ id, key, name, at: [u0, u1, v0, v1], roof(u, v): the height of it over the track, top, lift: the floor over the paving,
     skin: [the colours of the walls, the roof, the plinth] for the drawing }) */
const IN = 0.25, BIT = 0.2;   // the outer walls, the walls between the rooms
function hut({ id, key, name, at, roof, top, lift = 0.1, ...o }) {
  const KIT = voidHouse({ name, F, OUTER: boxRing(...at), roofAt: (u, v) => Y(roof(u, v)), floor: Y(lift), deep: 0.06, low: G0 - 2, high: Y(top + 1) }), stuff = [];
  // a room of one box, its ceiling level or under the slope of the roof
  const place = (rid, look, box, ceil = 99) => { const r = KIT.room(rid, look, [box], Y(lift), Y(Math.min(top, ceil))); for (const a of r.parts) a.top = (u, v) => Y(Math.min(roof(u, v) - 0.22, ceil)); return r; };
  const put = (type, u0, u1, v0, v1, h, kind = 5, x = {}) => { KIT.block(u0, u1, v0, v1, Y(lift), Y(lift) + h, { kind }); stuff.push({ type, u0, u1, v0, v1, h, ...x }); };
  return { ...KIT, id, key, name, box: at, roofOf: roof, top, lift, floorY: Y(lift), stuff, place, put, ...o };
}
function planOf(K) {
  const outer = K.world(boxRing(...K.box)), wins = K.wins.map(K.pane), PL = {
    id: K.id, key: 'spwHut', hut: K.key, house: true, hand: true, landmark: true, tight: true, f: F, floor: K.floorY, yb: 0, h: Y(K.top), ceil: 2.6, fh: 3, floors: 1, outer, inner: outer, drop: [], solids: [],
    doors: K.doors.filter(d => d.out).map(K.rec), navs: K.doors.filter(d => !d.out).map(K.rec), wins, parts: [], furn: [], flights: [], rails: [], pits: [], botWalls: K.botWalls, stops: K.stops, ways: []
  };
  PL.wh = () => ({ inner: outer, ib: bboxOf(outer), rooms: [outer], ceil: 2.6, doors: [], props: [], pf: null, fh: 3, slabs: [], ramps: [], ways: [], top: Y(K.top), floor: K.floorY, house: true, at: K.at, stand: K.stand, over: K.over, roof: K.roof, wins, gb: 0, ser: true });
  return PL;
}

/* the ticket house: yellow painted brick under a roof that falls to the street; five small windows to it, the door from the yard */
const KASSA = hut({ id: 383, key: 'kassa', name: 'the ticket house', at: [56, 64.5, 63.7, 69], roof: (u, v) => 2.85 - (v - 63.7) * 0.07, top: 2.9, skin: ['#dcb65a', '#5c5f62', '#8d8a83'] });
KASSA.place('till', 'till', [56.25, 61.4, 63.95, 68.75]); KASSA.place('safe', 'office', [61.6, 64.25, 63.95, 68.75]);
KASSA.door('v', 63.82, 58.25, 1.1, KASSA.floorY, 2.05, { leaf: 'steel' }); KASSA.door('u', 61.5, 65.25, 1.05, KASSA.floorY, 2.05, { leaf: 'white' });
for (const c of [57.1, 58.5, 59.9, 62.9]) KASSA.win('v', 69, 1, c, 0.8, Y(1), Y(1.9), 'hatch', [1, 1]); KASSA.win('u', 64.5, 1, 66.4, 1, Y(1), Y(1.95), 'white', [2, 1]);
KASSA.put('counter', 56.4, 60.9, 68.05, 68.6, 0.85); for (const u of [57.1, 58.5, 59.9]) KASSA.put('chair', u - 0.22, u + 0.22, 67.2, 67.64, 0.45); KASSA.put('shelf', 56.3, 56.75, 64.2, 66.6, 1.9); KASSA.put('safe', 63.6, 64.2, 64, 64.6, 1.1, 6); KASSA.put('desk', 62.2, 63.9, 67.9, 68.6, 0.75);

/* the house of the jury and the race office: white panels, the roof rises to Puškina iela, a corridor through its length with the
   rooms on both sides, the hall at the door to the street and the one to the yard in its middle */
const JO = { u0: 88.3, u1: 101.2, v0: 28.5, v1: 64.1, c0: 93.9, c1: 95.7 };
const OFFICE = hut({ id: 454, key: 'office', name: 'the house of the jury', at: [JO.u0, JO.u1, JO.v0, JO.v1], roof: u => 3.55 + (u - JO.u0) * 0.5 / 12.9, top: 4.1, lift: 0.15, skin: ['#e6e4dc', '#54585c', '#9b978e'] });
const JC = 2.9, CUTS = [28.75, 35, 41.2, 47.6, 53.4, 58.6, 63.85], WEST = ['dress', 'dress', 'back', 'store', 'aid', 'media'], EAST = ['jury', 'race', 'hall', 'office', 'office', 'jury'];
OFFICE.place('corridor', 'corridor', [JO.c0, JO.c1, JO.v0 + IN, JO.v1 - IN], JC);
CUTS.slice(1).forEach((q, i) => {
  const p = CUTS[i] + (i ? BIT / 2 : 0), e = q - (i < 5 ? BIT / 2 : 0), m = (p + e) / 2;
  OFFICE.place('w' + i, WEST[i], [JO.u0 + IN, JO.c0 - BIT, p, e], JC); OFFICE.place('e' + i, EAST[i], [JO.c1 + BIT, JO.u1 - IN, p, e], JC);
  for (const [u, hall] of [[JO.c0 - 0.1, WEST[i] === 'back'], [JO.c1 + 0.1, EAST[i] === 'hall']]) OFFICE.door('u', u, hall ? m : Math.ceil((p + 0.75) * 4) / 4, hall ? 2.2 : 1.05, OFFICE.floorY, hall ? 2.4 : 2.1, { leaf: hall ? null : 'white' });
  for (const [u, n, hall] of [[JO.u0, -1, WEST[i] === 'back'], [JO.u1, 1, EAST[i] === 'hall']]) {
    if (hall) { OFFICE.door('u', u - n * 0.12, m, 1.7, OFFICE.floorY, 2.15, { leaf: 'glazed' }); for (const c of [m - 2, m + 2]) OFFICE.win('u', u, n, c, 1.5, Y(0.95), Y(2.5), 'white', [2, 1]); }
    else for (const c of e - p > 5.4 ? [m - 1.4, m + 1.4] : [m]) OFFICE.win('u', u, n, c, 1.9, Y(1.05), Y(2.5), 'white', [2, 1]);
  }
});
for (const c of [89.9, 91.9, 97.2, 99.4]) OFFICE.win('v', JO.v1, 1, c, 1.5, Y(1.05), Y(2.5), 'blind', [2, 1]);
for (const i of [0, 1]) { const p = CUTS[i] + 0.1 * i; OFFICE.put('locker', 89, 91.4, p, p + 0.5, 1.9); OFFICE.put('bench', 90.9, 91.35, p + 1.6, p + 4.8, 0.45); OFFICE.put('hooks', 93.5, 93.7, p + 1.9, p + 5, 1.8); }
OFFICE.put('shelf', 89.6, 90.1, 48.9, 52.3, 2); OFFICE.put('shelf', 91.6, 92.1, 48.9, 52.3, 2); OFFICE.put('couch', 88.7, 89.4, 54.4, 56.4, 0.75); OFFICE.put('glass', 92.9, 93.65, 57.9, 58.35, 1.9); OFFICE.put('desk', 89.8, 91.2, 57.7, 58.4, 0.75);
for (const v of [59.6, 61.4]) for (const u of [89.3, 91.5]) OFFICE.put('desk', u - 0.7, u + 0.7, v, v + 0.7, 0.75);
OFFICE.put('table', 97.4, 99.8, 30.6, 32.2, 0.75); for (const u of [97.9, 99.2]) for (const v of [30, 32.8]) OFFICE.put('chair', u - 0.22, u + 0.22, v - 0.22, v + 0.22, 0.45); OFFICE.put('files', 100.45, 100.9, 31.4, 32.2, 2);
for (const v of [36.4, 38.6]) OFFICE.put('desk', 98.4, 100, v, v + 0.75, 0.75); OFFICE.put('files', 96.1, 96.55, 37.4, 40.6, 2); OFFICE.put('sofa', 96.1, 96.9, 41.5, 43, 0.8); OFFICE.put('cups', 96.05, 96.5, 45.9, 47.3, 2);
for (const v of [49.2, 51.5, 54.6, 56.9]) OFFICE.put('desk', 98.6, 100.2, v - 0.37, v + 0.37, 0.75); OFFICE.put('table', 97.4, 99.8, 60.8, 62.1, 0.75);

/* the workshop: white brick under a blue gable; a wide gate to the paddock, at its left end the first aid and the wash room */
const WS = [-104.9, -89.4, 48.1, 55.8], RIDGE = 51.95;
const WORK = hut({ id: 653, key: 'work', name: 'the workshop', at: WS, roof: (u, v) => 5.95 - Math.abs(v - RIDGE) * 1.45 / 3.85, top: 6, ridge: RIDGE, skin: ['#e9e7e1', '#2f5fa8', '#8f8c86'] });
WORK.place('bay', 'bay', [-99.5, WS[1] - IN, WS[2] + IN, WS[3] - IN]); WORK.place('aid', 'aid', [WS[0] + IN, -99.7, WS[2] + IN, 52.1], 2.9); WORK.place('wash', 'wc', [WS[0] + IN, -99.7, 52.3, WS[3] - IN], 2.9);
WORK.door('v', 48.22, -94.2, 3.4, WORK.floorY, 3.1, { leaf: 'roll' }); WORK.door('v', 48.22, -102.5, 1.1, WORK.floorY, 2.1, { leaf: 'steel' }); WORK.door('u', -99.6, 53.75, 1.05, WORK.floorY, 2.1, { leaf: 'white' }); WORK.door('u', WS[1] - 0.12, 50, 1.1, WORK.floorY, 2.1, { leaf: 'steel' }); WORK.door('u', -99.6, 50, 1.05, WORK.floorY, 2.1, { leaf: 'white' });
for (const c of [-97.6, -90.8]) WORK.win('v', WS[2], -1, c, 1.6, Y(1.4), Y(2.6), 'white', [2, 1]); for (const c of [-97.4, -94.4, -91.4]) WORK.win('v', WS[3], 1, c, 1.6, Y(1.9), Y(2.9), 'white', [2, 1]); WORK.win('v', WS[2], -1, -100.9, 1, Y(1.2), Y(2.3), 'white', [1, 1]);
WORK.put('bench2', -98.9, -93.2, 54.75, 55.45, 0.9); WORK.put('shelf', -90.15, -89.7, 52, 55.3, 2.1); WORK.put('bike', -96.1, -94.1, 51.3, 51.95, 1.05); WORK.put('bike', -96.1, -94.1, 52.7, 53.35, 1.05); WORK.put('tyres', -92.2, -91, 54.2, 55.4, 1.3); WORK.put('press', -99.3, -98.7, 51.2, 52, 1.9, 6);
WORK.put('couch', -104.5, -103.8, 49.4, 51.4, 0.75); WORK.put('glass', -101.6, -100.4, 51.6, 52, 1.9); WORK.put('basins', -104.6, -104.1, 53, 55, 0.85, 6); for (const u of [-103.2, -101.9]) WORK.put('toilet', u - 0.2, u + 0.2, 54.9, 55.5, 0.42, 6);

/* the house of the technical commission, in line with the pits: three garages with gates to the paddock */
const TS = [-110, -104, 18.6, 37.5], TECH = hut({ id: 659, key: 'tech', name: 'the technical house', at: TS, roof: (u, v) => (v > 32.7 ? 3.75 : 4.05), top: 4.1, skin: ['#dfe3e6', '#4a5058', '#8f8c86'] });
for (const [rid, a, b, c] of [['check', 18.85, 23, 20.9], ['store', 23.2, 32.6, 25.6], ['oil', 32.8, 37.25, 35]]) { TECH.place(rid, 'bay', [TS[0] + IN, TS[1] - IN, a, b]); TECH.door('u', TS[1] - 0.12, c, 2.6, TECH.floorY, 2.6, { leaf: 'roll' }); }
TECH.door('v', 23.1, -108.5, 1.05, TECH.floorY, 2.1, { leaf: 'white' }); TECH.win('u', TS[1], 1, 29.9, 2.2, Y(1.3), Y(2.5), 'white', [2, 1]);
TECH.put('bench2', -109.7, -109, 19.1, 21.9, 0.9); TECH.put('scales', -107.2, -105.3, 20.5, 21.4, 0.25, 6); TECH.put('shelf', -109.7, -109.2, 24.4, 31.8, 2.1); TECH.put('bike', -106.9, -104.9, 29, 29.65, 1.05); TECH.put('bike', -106.9, -104.9, 30.6, 31.25, 1.05); TECH.put('tyres', -109.6, -108.2, 33.1, 34.5, 1.5); TECH.put('drums', -109.6, -108.2, 35.6, 37, 0.9, 6);

const HUTS = [KASSA, OFFICE, WORK, TECH];
const HUT_PLANS = HUTS.map(planOf), hutMakers = HUT_PLANS.map((p, i) => taker(p, HUTS[i].key + 'Plan'));

export { HUTS, HUT_PLANS, KASSA, OFFICE, TECH, WORK, hutMakers };

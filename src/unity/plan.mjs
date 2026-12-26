import { bboxOf } from '../buildings/warehouses.mjs';
import { lmL, lmW } from '../landmarks/frame.mjs';
import { furnish } from './things.mjs';

/* ---------- Vienības nams from the inside: the plan (Rīgas iela 22a; Verners Vitands, 1936–37) ----------
   One plan for the page and the game server: the facade cuts its windows and doors by it (src/landmarks/unity-house.js), the
   rooms are drawn by it (draw.js), the body, the bullets, the looks, the grenades and the bots go by it.

   The house is a solid with rooms cut out of it. A void is a prism: a ring in the frame of the house (u from the portico to
   Ģimnāzijas iela, v from Rīgas iela to Saules iela, metres; LMF.vn) between two heights; what lies in no void, under the roof
   over it (roofAt), is masonry. Rooms, stair wells, doors, windows and the gateway into the courtyard are voids; what
   stands in them (balconies, landings, the stage, furniture) are things, the flights are ramps. All heights are absolute: the
   house stands level on a slope of a metre, its ground floor on the stylobate of the portico.

   The theatre (foyer, mirror hall, gallery, two balconies) has storeys of 4.93 m, the wings of 3.5 m. What is known: the
   theatre hall 530 seats, the concert hall 449 m² with a stage of 100 m² and 400 seats, a media hall, a small hall, a mirror
   hall, the library, the visitors' centre, the moonshine museum (docs/city-places.md); the rest of the rooms are laid out by
   the windows. */
const ID = 9578, F = [-1488, 1328.7, 0.8678, -0.4969];
const FL = [1.07, 4.57, 8.07, 11.57], CE = [4.25, 7.75, 11.25, 14.4];   // the wings: the floors, the ceilings
const TH = [1.07, 6.0, 10.6], TC = [5.55, 10.2, 13.9];   // the theatre
const PIT = 0.72, STAGE = 1.75;

const OUTER = [[0, 0], [2.6, 0], [2.6, -3.6], [11.5, -3.6], [11.5, -3], [30, -3], [30, -15], [48.5, -15], [48.5, -16.8], [86.7, -16.8], [86.7, -2.7], [87.8, -2.7],
  [87.8, 41.8], [87.34, 43.5], [86.1, 44.74], [84.4, 45.2], [39.5, 45.2], [39.5, 44.5], [26.2, 44.5], [26.2, 31.2], [12.6, 31.2], [12.6, 32.5], [2.9, 32.5], [2.9, 29.4], [0, 29.4]];
const COURT = [[58, 2.3], [74, 2.3], [74, 30.4], [58, 30.4]];
// the top of the masonry: [u0, u1, v0, v1, top], the first that holds the point
const ROOFS = [[0, 26.2, -3, 31.2, 18.2], [2.6, 12.6, -3.6, 32.5, 16.55], [37.3, 56, 2.3, 27.5, 24], [26.2, 37.3, 2.3, 27.5, 16], [26.2, 38, -3, 31.2, 12.6], [30.5, 39.5, 33.5, 42.5, 15.2], [26.2, 39.5, 31.2, 44.5, FL[3]], [30, 87.8, -16.8, 45.2, 16.2]];
const roofAt = (u, v) => { for (const r of ROOFS) if (u >= r[0] && u <= r[1] && v >= r[2] && v <= r[3]) return r[4]; return 16.2; };

const inRing = (r, u, v) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > v) !== (r[j][1] > v) && u < (r[j][0] - r[i][0]) * (v - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const boxRing = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const indoors = (u, v) => inRing(OUTER, u, v) && !inRing(COURT, u, v);

const voids = [], things = [], ramps = [], rooms = new Map(), doors = [], wins = [], porches = [], walks = [];   // walks: walls for the body alone [u0, v0, u1, v1, y0, y1]
function hollow(ring, y0, y1, o) {
  const us = ring.map(p => p[0]), vs = ring.map(p => p[1]), a = { ring, box: ring.length === 4 && new Set(us).size === 2 && new Set(vs).size === 2, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs), y0, y1, ...o };
  voids.push(a); return a;
}
const holds = (a, u, v) => u > a.u0 && u < a.u1 && v > a.v0 && v < a.v1 && (a.box || inRing(a.ring, u, v));
// a room of one or more boxes that touch (or a ring)
function room(id, look, boxes, y0, y1, o = {}) {
  const r = { id, look, y0, y1, ...o, parts: boxes.map(b => hollow(b.length === 4 && typeof b[0] === 'number' ? boxRing(...b) : b, y0, y1, { kind: 'room', room: id, look })) };
  rooms.set(id, r); return r;
}
/* A thing in the house: a ring, from y0 to y1. low: one steps onto it; plate: nothing stops the body at its edges; soft: no
   obstacle at all (a curtain); kind: what a bullet strikes (6 stone, 5 wood) */
function thing(ring, y0, y1, o = {}) { const us = ring.map(p => p[0]), vs = ring.map(p => p[1]), t = { ring, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs), y0, y1, kind: 6, ...o }; things.push(t); return t; }
const block = (u0, u1, v0, v1, y0, y1, o) => thing(boxRing(u0, u1, v0, v1), y0, y1, o);
const post = (u, v, r, y0, y1, o) => thing(Array.from({ length: 10 }, (_, i) => [u + r * Math.cos(i * Math.PI / 5), v + r * Math.sin(i * Math.PI / 5)]), y0, y1, { round: [u, v, r], ...o });
// a slope from the height y0 at its foot to y1 at its head along the axis ax ('u' or 'v'), dir its way up; th: how thick it is (none: solid down to the floor)
function slope(u0, u1, v0, v1, ax, dir, y0, y1, o = {}) { const r = { u0, u1, v0, v1, ax, dir, y0, y1, kind: 6, ...o }; ramps.push(r); return r; }
const slopeY = (r, u, v) => { const [a, b, p] = r.ax === 'u' ? [r.u0, r.u1, u] : [r.v0, r.v1, v], t = Math.max(0, Math.min(1, (p - a) / (b - a))); return r.y0 + (r.y1 - r.y0) * (r.dir > 0 ? t : 1 - t); };

/* A stair well: from the floor landing at a (L0 long) along ax the way dir, a run, the landing halfway (L1). The flight up
   goes on the side of c0, the next one back on that of c1; levels: the floors it serves; top: the ceiling over it */
function stairs(id, ax, dir, a, L0, run, L1, c0, c1, levels, top, look = 'stairs') {
  const at = s => a + dir * s, box = (s0, s1, p, q) => { const [m, n] = [at(s0), at(s1)].sort((x, y) => x - y); return ax === 'u' ? [m, n, p, q] : [p, q, m, n]; };
  const S = L0 + run + L1, w = (c1 - c0 - 0.16) / 2, mid = (c0 + c1) / 2, last = levels.length - 1, line = (s0, p, s1, q, y0, y1) => walks.push(ax === 'u' ? [at(s0), p, at(s1), q, y0, y1] : [p, at(s0), q, at(s1), y0, y1]);
  const R = room(id, look, [box(0, S, c0, c1)], levels[0], top, { stairs: { ax, dir, a, L0, run, L1, c0, c1, w, levels } });
  for (let k = 0; k < last; k++) {
    const y0 = levels[k], y1 = levels[k + 1], ym = (y0 + y1) / 2, n = Math.round((ym - y0) / 0.165);
    block(...box(L0 + run, S, c0, c1), ym - 0.22, ym, { plate: true, land: id }); block(...box(0, L0, c0, c1), y1 - 0.22, y1, { plate: true, land: id });
    slope(...box(L0, L0 + run, c0, c0 + w), ax, dir, y0, ym, { th: 0.3, steps: n, stair: id }); slope(...box(L0, L0 + run, c1 - w, c1), ax, -dir, ym, y1, { th: 0.3, steps: n, stair: id });
  }
  block(...box(L0, L0 + 0.1, mid - 0.08, c1), levels[0], levels[1] - 0.34, { panel: id });   // the closet under the first flight back
  line(L0 + 0.05, mid, L0 + run - 0.05, mid, levels[0], levels[last] + 1); line(L0, c0, L0, mid, levels[last] - 0.1, levels[last] + 1);
  return R;
}

/* ---------- the rooms ---------- */
const P0 = 3.6;   // the face of the foyers behind the loggia
hollow(boxRing(-0.01, 3, 5.55, 23.85), FL[0], 14.6, { kind: 'loggia' });
for (let k = 0; k < 6; k++) post(1, 6.6 + 3.22 * k, 0.72, FL[0], 14.6, { made: true });
// the theatre: foyers over one another, corridors and stairs at their ends
room('foyer', 'foyer', [[P0, 12, 0.8, 28.9]], TH[0], TC[0]);
room('mirror', 'mirror', [[P0, 12, 4.4, 25]], TH[1], TC[1]);
room('lobbyN', 'foyer2', [[P0, 12, 0.8, 4]], TH[1], TC[1]); room('lobbyS', 'foyer2', [[P0, 12, 25.4, 28.9]], TH[1], TC[1]);
room('gallery', 'gallery', [[P0, 12, 0.8, 28.9]], TH[2], TC[2]);
room('box', 'office', [[3.2, 10.9, -3, 0.2]], TH[0], 4.3); room('cloak', 'cloak', [[3.5, 12, 29.5, 31.9]], TH[0], 4.3);
stairs('stN', 'u', 1, 12.6, 3.2, 3.8, 1.4, -2.4, 0.6, TH, TC[2], 'stone'); stairs('stS', 'u', 1, 12.9, 3.2, 3.8, 1.4, 27.4, 30.4, TH, TC[2], 'stone');
for (let k = 0; k < 3; k++) room('side' + k, 'foyer2', [[12.6, 21, 1, 3.2]], TH[k], k ? TC[k] - 0.6 : 4.25);
room('hall', 'theatre', [[12.9, 37.2, 4, 26]], PIT, 14.4);
hollow(boxRing(37.2, 38, 8, 22), STAGE, 9.6, { kind: 'arch', room: 'hall', look: 'theatre' });
room('stage', 'stage', [[38, 55.4, 3, 26.9]], STAGE, 22);
// the lower strips along the hall: three storeys
['sideN', 'bar', 'wardrobe'].forEach((id, k) => room(id, ['foyer2', 'bar', 'work'][k], [[21.5, 37.2, -2.4, 3.2]], FL[k], CE[k]));
['sideS', 'props', 'sewing'].forEach((id, k) => room(id, ['foyer2', 'work', 'work'][k], [[21.9, 37.2, 26.6, 30.4]], FL[k], CE[k]));
room('back', 'corridor', [[37.8, 57.4, 28, 30.2]], FL[0], CE[0]);
// the wing of the concert hall: its foyer, the exhibition with the round windows, the museum
stairs('stK', 'v', -1, -9, 1.3, 2.9, 1.2, 30.6, 33.6, FL.slice(0, 3), 13.4, 'stone');
room('konc', 'konc', [[30.6, 47.9, -8.7, -3.6]], FL[0], CE[0]); room('show', 'show', [[34, 41.2, -14.4, -9.1]], FL[0], CE[0]); room('museum', 'museum', [[41.6, 47.9, -14.4, -9.1]], FL[0], CE[0]);
room('lounge', 'konc', [[30.6, 47.9, -8.7, -3.6], [34, 47.9, -14.4, -8.7]], FL[1], CE[1]);
room('landK', 'konc', [[30.6, 33.6, -8.7, -3.6]], FL[2], CE[2]); room('small', 'small', [[34, 47.9, -14.4, -3.6]], FL[2], 13);
room('dress', 'dress', [[38, 47.9, -3, 1.7]], FL[0], CE[0]); room('dress2', 'dress', [[38, 47.9, -3, 1.7]], FL[1], CE[1]);
// the concert hall over the shops of Rīgas iela, its stage at the end by Ģimnāzijas iela
room('concert', 'concert', [[49.1, 74.2, -16.2, -2], [74.2, 86.1, -16.2, -6.3]], FL[1], 14.3);
room('shopA', 'flowers', [[49.1, 57.2, -16.2, -6.4]], FL[0], CE[0]); room('shopB', 'books', [[57.6, 69.9, -16.2, -6.4]], FL[0], CE[0]); room('bank', 'bank', [[70.3, 86.1, -16.2, -6.4]], FL[0], CE[0]);
room('storeA', 'store', [[49.1, 57.2, -6, -1.4]], FL[0], CE[0]); room('storeB', 'store', [[57.6, 69.9, -6, -1.4]], FL[0], CE[0]); room('storeC', 'store', [[70.3, 74.2, -6, -1.4]], FL[0], CE[0]);
// the corridors round the courtyard, the stairs of the wings
room('ringN0', 'corridor', [[49.1, 74.6, -1, 1.7], [74.6, 77.4, -5.9, 30]], FL[0], CE[0]); room('ringW0', 'corridor', [[56.2, 57.4, 2, 27.7]], FL[0], CE[0]);
for (const k of [1, 2, 3]) room('ring' + k, 'corridor', [[49.1, 74.6, -1.6, 1.7], [74.6, 77.4, -5.9, 31.2], [56.2, 57.4, 1.7, 31.2], [46.5, 77.4, 31.2, 33.4]], FL[k], CE[k]);
room('ringE0', 'corridor', [[66.6, 77.4, 31.2, 33.4]], FL[0], CE[0]); room('ringS0', 'corridor', [[46.5, 61.4, 31.2, 33.4]], FL[0], CE[0]);
stairs('stE', 'u', 1, 77.8, 1.6, 3.2, 3.5, -5.9, -2.9, FL, CE[3]); stairs('stS2', 'v', 1, 36.2, 1.5, 3.2, 3.7, 67, 70, FL, CE[3]); stairs('stW', 'v', 1, 37.4, 1.5, 3.2, 2.5, 40.1, 43.1, FL, CE[3]);
for (let k = 0; k < 4; k++) {
  room('lobbyE' + k, 'corridor', k ? [[67, 73.4, 33.8, 35.8]] : [[67, 73.4, 33.8, 35.8], [70.4, 73.4, 35.8, 44.6]], FL[k], CE[k]);
  room('lobbyW' + k, 'corridor', [[43.5, 46.1, 31.2, 44.6], [40.1, 43.5, 31.2, 37]], FL[k], CE[k]);
}
for (const k of [1, 2, 3]) room('cell' + k, 'office', [[70.4, 73.4, 36.2, 44.6]], FL[k], CE[k]);
// the rounded corner of Ģimnāzijas and Saules iela: 0.6 m within the outline
const ROUND = [[87.2, 41.72], [86.8, 43.2], [85.8, 44.22], [84.32, 44.6]];
const corner = (v0, u0 = 73.8) => [[77.8, v0], [87.2, v0], ...ROUND, [u0, 44.6], ...(u0 < 77.8 ? [[u0, 33.8], [77.8, 33.8]] : [])];
room('info', 'info', [[77.8, 87.2, -2.4, 7.36]], FL[0], CE[0]); room('vita', 'vita', [[77.8, 87.2, 7.76, 17.62]], FL[0], CE[0]); room('read', 'library', [[77.8, 87.2, 18.02, 31.3]], FL[0], CE[0]); room('market', 'market', [corner(31.7)], FL[0], CE[0]);
room('digital', 'digital', [[77.8, 87.2, -2.4, 10.8]], FL[1], CE[1]); room('usa', 'usa', [[77.8, 87.2, 11.2, 17.62]], FL[1], CE[1]); room('library', 'library', [corner(18.02)], FL[1], CE[1]);
room('offA', 'office', [[77.8, 87.2, -2.4, 7.36]], FL[2], CE[2]); room('class', 'class', [[77.8, 87.2, 7.76, 17.62]], FL[2], CE[2]); room('art', 'art', [[77.8, 87.2, 18.02, 28.1]], FL[2], CE[2]); room('tradition', 'tradition', [corner(28.5)], FL[2], CE[2]);
room('offB', 'office', [[77.8, 87.2, -2.4, 7.36]], FL[3], CE[3]); room('offC', 'office', [[77.8, 87.2, 7.76, 17.62]], FL[3], CE[3]); room('choir', 'class', [corner(18.02)], FL[3], CE[3]);
room('cafe', 'cafe', [[46.5, 53, 33.8, 44.6]], FL[0], CE[0]); room('youth', 'class', [[53.4, 61.4, 33.8, 44.6]], FL[0], CE[0]);
room('media', 'media', [[46.5, 56.4, 33.8, 44.6]], FL[1], CE[1]); room('radio', 'office', [[56.8, 66.6, 33.8, 44.6]], FL[1], CE[1]);
room('offD', 'office', [[46.5, 56.4, 33.8, 44.6]], FL[2], CE[2]); room('offE', 'office', [[56.8, 66.6, 33.8, 44.6]], FL[2], CE[2]); room('dance', 'dance', [[46.5, 66.6, 33.8, 44.6]], FL[3], CE[3]);
// the south-west wing and the top floor on its terrace
['canteen', 'folk', 'studio'].forEach((id, k) => room(id, ['cafe', 'class', 'art'][k], [[26.8, 38.9, 31.8, 43.9]], FL[k], k < 2 ? CE[k] : 11.2)); room('roofcafe', 'cafe', [[31.1, 38.9, 34.1, 41.9]], FL[3], 14.4);
hollow(boxRing(62, 66, 30.39, 45.21), -2, 4.2, { kind: 'gate' });   // the gateway into the courtyard: the street goes through

/* ---------- the doors ----------
   door(ax, at, c, w, y0, h): through the wall that crosses the axis ax at about at, c along the wall; it finds the faces of
   the rooms, or of the house, on either side itself */
const inside1 = (a, ax, c) => (ax === 'u' ? c > a.v0 && c < a.v1 : c > a.u0 && c < a.u1);
// where the line at c across the wall crosses a ring, in order
const crossings = (R, ax, c) => { const k = ax === 'u' ? 0 : 1; return R.flatMap((p, i) => { const q = R[(i + 1) % R.length]; return (p[1 - k] > c) !== (q[1 - k] > c) ? [p[k] + (q[k] - p[k]) * (c - p[1 - k]) / (q[1 - k] - p[1 - k])] : []; }).sort((a, b) => a - b); };
function facesAt(ax, at, c, y, reach) {
  let lo = -1e9, hi = 1e9, outLo = false, outHi = false;
  for (const a of voids) {
    if (a.kind === 'door' || a.kind === 'win' || !(y > a.y0 && y < a.y1) || !inside1(a, ax, c)) continue;
    const X = crossings(a.ring, ax, c); for (let i = 0; i + 1 < X.length; i += 2) { if (X[i + 1] <= at + 0.02 && X[i + 1] > lo) lo = X[i + 1]; if (X[i] >= at - 0.02 && X[i] < hi) hi = X[i]; }
  }
  for (const R of [OUTER, COURT]) for (const s of crossings(R, ax, c)) { if (s <= at + 0.02 && s > lo) { lo = s; outLo = true; } if (s >= at - 0.02 && s < hi) { hi = s; outHi = true; } }
  if (hi - lo > reach || hi - lo < 0.05) throw new Error(`Vienības nams: no wall at ${ax} ${at}, ${c}, ${y}: ${lo} … ${hi}`);
  return { lo, hi, out: outLo ? -1 : outHi ? 1 : 0 };
}
function door(ax, at, c, w, y0 = FL[0], h = 2.25, o = {}) {
  const { lo, hi, out } = o.span || facesAt(ax, at, c, y0 + 1, 2.2), box = ax === 'u' ? [lo, hi, c - w / 2, c + w / 2] : [c - w / 2, c + w / 2, lo, hi], d = { ax, lo, hi, c, w, y0, y1: y0 + h, out, leaf: 'wood', ...o };
  hollow(boxRing(...box), y0, y0 + h, { kind: 'door', door: d }); doors.push(d);
  if (out && o.g != null) porches.push({ d, n: Math.max(0, Math.ceil((y0 - o.g) / 0.17 - 1e-6) - 1), g: o.g });
  return d;
}
const main = { leaf: 'bronze', h: 1 };
for (const v of [8.21, 14.65, 21.09]) door('u', 3.3, v, 1.62, TH[0], 4.08, main);
door('u', 2.9, -1.8, 1.3, TH[0], 2.3, { leaf: 'street', g: 0.1 }); door('u', 3.2, 30.7, 1.3, TH[0], 2.3, { leaf: 'street', g: 0.27 });
door('v', -2.7, 13.8, 1.5, TH[0], 2.6, { leaf: 'street', g: 0.18 }); door('v', 30.8, 14.2, 1.5, TH[0], 2.6, { leaf: 'street', g: 0.46 });
door('v', 30.8, 24.9, 1.2, FL[0], 2.3, { leaf: 'street', g: 0.49 });
door('v', 0.5, 7.4, 1.8); door('v', 29.2, 7.4, 2.2); door('u', 11.7, -1, 1.3); 
for (const v of [9, 15, 21]) { door('u', 12.4, v, 1.9, TH[0], 2.7, { leaf: 'velvet' }); if (v !== 15) door('u', 12.4, v, 1.7, TH[1], 2.4, { leaf: 'velvet' }); }
for (const v of [9, 21]) door('u', 12.4, v, 1.6, TH[2], 2.3, { leaf: 'velvet' });
for (let k = 0; k < 3; k++) { door('u', 12.3, 2.1, 1.6, TH[k], 2.4); door('v', 0.8, 14.2, 2, TH[k], 2.4, { leaf: null }); door('u', 12.4, 28.1, 1.3, TH[k], 2.4); if (k) { door('v', 3.6, 17, 1.4, TH[k], 2.3, { leaf: 'velvet' }); door('v', 26.7, 14.6, 1.4, TH[k], 2.3, { leaf: 'velvet' }); } }
door('v', 4.2, 7.8, 1.8, TH[1], 2.4); door('v', 25.2, 7.8, 1.8, TH[1], 2.4);
door('u', 21.2, 2.1, 1.6); door('v', 3.6, 31, 1.6, FL[0], 2.4, { leaf: 'velvet' }); door('v', 26.3, 31, 1.6, FL[0], 2.4, { leaf: 'velvet' });
door('u', 37.5, 29.2, 1.6); door('v', 27.4, 50, 2.2, STAGE, 2.4); door('v', 2.4, 46, 1.6, STAGE, 2.3);
for (let k = 0; k < 3; k++) { door('v', -3.3, 35, 1.6, FL[k]); door('v', 31.1, 33, 1.6, FL[k]); door('u', 39.5, 34.2, 1.6, FL[k]); }
door('u', 30.3, -6.2, 3.4, FL[0], 2.75, { leaf: 'glass', g: 0.3 }); door('v', -14.7, 46.4, 1.3, FL[0], 2.35, { leaf: 'street', g: 0.65 });
for (let k = 0; k < 3; k++) door('v', -8.85, 32.1, 2.6, FL[k], 2.5, { leaf: null });
door('v', -8.9, 37.6, 3, FL[0], 2.6, { leaf: null }); door('v', -8.9, 44.7, 1.4); door('u', 33.8, -6.2, 1.8, FL[2]);
door('v', -3.3, 44, 1.5); door('v', -3.3, 44, 1.5, FL[1]); door('u', 48.5, -5.2, 1.4); door('u', 48.5, 0.2, 1.4); door('u', 48.5, 0.2, 1.4, FL[1]);
for (const v of [-13, -10, -7]) door('u', 48.5, v, 1.7, FL[1], 2.6, { leaf: 'dark' }); door('u', 48.5, -4.4, 1.3, FL[2], 2.2, { leaf: 'dark' });
door('v', -16.5, 51.6, 1.5, FL[0], 2.6, { leaf: 'glass', g: 0.6 }); door('v', -16.5, 64.35, 1.5, FL[0], 2.6, { leaf: 'glass', g: 0.6 }); door('v', -16.5, 81.3, 1.8, FL[0], 2.6, { leaf: 'glass', g: 0.6 });
door('v', -6.2, 53, 1.3); door('v', -6.2, 63.4, 1.3); door('v', -6.2, 72.2, 1.3); door('v', -1.2, 53, 1.3); door('v', -1.2, 63.4, 1.3); door('v', -1.2, 72.2, 1.3);
for (const u of [53, 64]) door('v', -1.8, u, 1.7, FL[1], 2.5, { leaf: 'dark' }); for (const u of [52, 66]) door('v', -1.8, u, 1.4, FL[2], 2.3, { leaf: 'dark' });
door('v', 2, 66, 1.7, FL[0], 2.4, { leaf: 'glass', g: 1 }); door('u', 74.3, 24.2, 1.7, FL[0], 2.4, { leaf: 'glass', g: 1 });
door('v', 1.85, 56.8, 1.1, FL[0], 2.3, { leaf: null }); door('v', 27.85, 56.8, 1.1, FL[0], 2.3, { leaf: null }); door('v', 30.7, 44.8, 1.6); door('v', 30.6, 76, 2.2, FL[0], 2.5, { leaf: null });
for (let k = 0; k < 4; k++) { door('u', 77.6, -4.4, 2, FL[k], 2.4, { leaf: null }); door('u', 46.3, 32.3, 1.7, FL[k], 2.4, { leaf: null }); door('v', 37.2, 41.6, 2.4, FL[k], 2.4, { leaf: null }); door('v', 33.6, 70.2, 2.4, FL[k], 2.5, { leaf: null }); door('v', 36, 68.5, 2.6, FL[k], 2.5, { leaf: null }); }
door('u', 61.7, 32.3, 1.5, FL[0], 2.3, { leaf: 'street', gate: true }); door('u', 66.3, 32.3, 1.5, FL[0], 2.3, { leaf: 'street', gate: true });
door('u', 87.5, 2.43, 1.5, FL[0], 2.6, { leaf: 'glass', g: 0.83 }); door('u', 87.5, 12.69, 1.5, FL[0], 2.6, { leaf: 'glass', g: 0.91 }); door('u', 87.5, 26.37, 1.5, FL[0], 2.6, { leaf: 'glass', g: 0.97 }); door('u', 87.5, 36.63, 1.5, FL[0], 2.6, { leaf: 'glass', g: 1 });
door('v', 44.9, 71.9, 2.1, FL[0], 2.7, { leaf: 'street', g: 0.83 }); door('v', 44.9, 44.8, 1.5, FL[0], 2.6, { leaf: 'street', g: 0.67 });
for (const v of [2.4, 12.7, 24.6]) door('u', 77.6, v, 1.3); door('u', 77.6, 32.45, 1.1, FL[0], 2.2); door('u', 73.6, 39, 1.5);
door('v', 33.6, 49.8, 1.5); door('v', 33.6, 57.4, 1.5);
for (const v of [4.2, 13.4, 24.6]) door('u', 77.6, v, 1.5, FL[1]); for (const v of [2.4, 12.7, 23, 30]) door('u', 77.6, v, 1.4, FL[2]); for (const v of [2.4, 12.7, 23]) door('u', 77.6, v, 1.4, FL[3]);
door('v', 33.6, 52, 1.8, FL[1]); door('v', 33.6, 62.6, 1.4, FL[1]); door('v', 33.6, 50.6, 1.4, FL[2]); door('v', 33.6, 61, 1.4, FL[2]); door('v', 33.6, 56.5, 1.8, FL[3]);
for (const k of [1, 2, 3]) door('v', 36, 71.9, 1.3, FL[k]);
door('u', 39.5, 35.4, 1.4, FL[3]); door('u', 30.8, 38, 1.7, FL[3], 2.3, { leaf: 'glass', span: { lo: 30.5, hi: 31.1, out: -1 } });   // out onto the terrace

/* ---------- the windows ----------
   win(ax, at, n, c, w, y0, y1): in the outer face at of a wall that crosses the axis ax, its outside towards n; look: how it
   is glazed, [columns, rows] of panes in bars of steel. Where no room lies behind it, it is only a picture (blind) */
const DEEP = 0.26;
function win(ax, at, n, c, w, y0, y1, look, grid, o = {}) {
  let q = null; if (!o.blind) for (const a of voids) {
    if (a.kind !== 'room' || y0 < a.y0 || y1 > a.y1 || !inside1(a, ax, c - w / 2) || !inside1(a, ax, c + w / 2)) continue;
    const p = ax === 'u' ? (n > 0 ? a.u1 : a.u0) : n > 0 ? a.v1 : a.v0, d = (at - p) * n; if (d > 0.2 && d < 2.2 && (!q || d < q.d)) q = { d, a };
  }
  const W = { ax, at, n, c, w, y0, y1, look, grid, deep: DEEP, t: q ? q.d : 0, room: q && q.a.room, u: ax === 'u' ? at : c, v: ax === 'u' ? c : at, nu: ax === 'u' ? n : 0, nv: ax === 'u' ? 0 : n, ...o };
  if (!q && !o.blind) throw new Error(`Vienības nams: a window onto no room at ${ax} ${at}, ${c}, ${y0}`);
  if (q) { const [p, r] = [at, at - n * q.d].sort((x, y) => x - y); hollow(ax === 'u' ? boxRing(p, r, c - w / 2, c + w / 2) : boxRing(c - w / 2, c + w / 2, p, r), y0, y1, { kind: 'win', win: W }); }
  wins.push(W); return W;
}
const ROWS = [[1.95, 3.95], [5.5, 7.6], [9, 11.1], [12.4, 14.2]], G = [2, 3], SHOP = [1.4, 3.92];
for (const v of [8.21, 11.43, 14.65, 17.87, 21.09]) { win('u', 3, -1, v, 1.55, 7.2, 9.6, 'lace', [3, 4]); win('u', 3, -1, v, 1.85, 11.55, 13.25, 'steel', [3, 2]); }
for (const v of [11.43, 17.87]) win('u', 3, -1, v, 1.62, 1.35, 5.15, 'bronze', [2, 3]);
// the sides of the theatre
win('v', -3, -1, 19.5, 0.95, 2.4, 13.6, 'strip', [2, 20]); win('v', 31.2, 1, 19.8, 0.95, 2.4, 13.6, 'strip', [2, 20]);
for (const u of [22.9, 25.7, 28.4]) for (const [a, b] of [[3, 4.1], [5.6, 7.4], [9.1, 10.9]]) win('v', -3, -1, u, 1.9, a, b, 'steel', [3, a < 4 ? 1 : 2]);
win('v', 31.2, 1, 22.9, 0.9, 2.3, 3.7, 'steel', G); for (const u of [23.1, 25.1]) for (const [a, b] of [[5.5, 7.5], [9, 11]]) win('v', 31.2, 1, u, 1.4, a, b, 'steel', [3, 3]);
// the wing of the concert hall
win('u', 30, -1, -12, 1.3, 5.2, 13, 'tall', [3, 12]); for (const v of [-13.4, -11.7, -10.1]) win('u', 30, -1, v, 0.75, 2, 2.75, 'steel', [2, 2]);
for (const v of [-7.9, -6.15, -4.4]) { win('u', 30, -1, v, 1.15, 5.5, 7.6, 'steel', G); win('u', 30, -1, v, 1.15, 9.1, 11.1, 'steel', G); }
for (const u of [35.6, 37.6, 39.6]) win('v', -15, -1, u, 1.1, 2.35, 3.45, 'port', [2, 2], { round: true });
for (const u of [36, 39.4, 42.8, 46.2]) { win('v', -15, -1, u, 1.75, 5.45, 7.6, 'steel', [3, 3]); win('v', -15, -1, u, 1.75, 9.35, 11.65, 'steel', [3, 3]); }
// Rīgas iela: the tall windows of the concert hall over the shops
for (let k = 0; k < 9; k++) {
  const c = 48.5 + 4.2444 * (k + 0.5), way = k === 0 || k === 3 || k === 7; win('v', -16.8, -1, c, 1.7, 5.9, 13.9, 'tall', [3, 13]);
  if (way) win('v', -16.8, -1, c - 0.7, 1.5, ...SHOP, 'shop', [1, 1]); else win('v', -16.8, -1, c, 2.85, ...SHOP, 'shop', [2, 1]);
}
// Ģimnāzijas iela
for (const v of [-14.2, -11, -7.9]) { win('u', 86.7, 1, v, 2.4, ...SHOP, 'shop', [2, 1]); for (const [a, b] of ROWS.slice(1)) win('u', 86.7, 1, v, 1.5, a, b, 'steel', G, { blind: true }); }
win('u', 86.7, 1, -4.4, 1.4, 3.2, 14, 'strip', [2, 18]);
for (let k = 0; k < 13; k++) { const v = -2.7 + 3.423 * (k + 0.5); for (const [a, b] of ROWS.slice(1)) win('u', 87.8, 1, v, 1.5, a, b, 'steel', G); if (![1, 4, 8, 11].includes(k)) win('u', 87.8, 1, v, k ? 2.5 : 2.4, ...SHOP, 'shop', [2, 1]); }
// the rounded corner: a window in each of its three facets
for (let i = 12; i < 15; i++) {
  const [p, q] = [OUTER[i], OUTER[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], nr = [t[1], -t[0]], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], hw = 0.62;
  for (const [y0, y1] of [SHOP, ...ROWS.slice(1)]) {
    const P = (s, d) => [m[0] + t[0] * s - nr[0] * d, m[1] + t[1] * s - nr[1] * d], W = { ax: null, c: 0, w: 2 * hw, y0, y1, look: y0 < 2 ? 'shop' : 'steel', grid: y0 < 2 ? [1, 1] : G, deep: DEEP, t: 0.6, u: m[0], v: m[1], nu: nr[0], nv: nr[1], room: ['market', 'library', 'tradition', 'choir'][[SHOP, ...ROWS.slice(1)].findIndex(r => r[0] === y0)] };
    hollow([P(-hw, 0), P(hw, 0), P(hw, 0.62), P(-hw, 0.62)], y0, y1, { kind: 'win', win: W }); wins.push(W);
  }
}
// Saules iela
for (const u of [75.6, 78.9, 82.2]) { win('v', 45.2, 1, u, 2.2, ...SHOP, 'shop', [2, 1]); for (const [a, b] of ROWS.slice(1)) win('v', 45.2, 1, u, 1.5, a, b, 'steel', G); }
for (const u of [44.8, 71.9, 48.2, 51.5, 54.8, 58.4, 61.7, 65]) for (const [a, b] of ROWS.slice(1)) win('v', 45.2, 1, u, 1.5, a, b, 'steel', G);
for (const u of [48.2, 51.5, 55.2, 59]) win('v', 45.2, 1, u, 1.9, ...ROWS[0], 'steel', [3, 3]);
win('v', 45.2, 1, 68.5, 1.3, 3.2, 14, 'strip', [2, 18]); win('v', 45.2, 1, 41.6, 1.2, 3.2, 14, 'strip', [2, 18]);
// the south-west wing, the top floor on its terrace
for (const [a, b] of [ROWS[0], ROWS[1], [9, 11]]) { for (const u of [28.3, 31.3, 34.3, 37.3]) win('v', 44.5, 1, u, 1.5, a, b, 'steel', G); for (const v of [33.2, 36.3, 39.4, 42.4]) win('u', 26.2, -1, v, 1.5, a, b, 'steel', G); }
for (const v of [35.4, 40.6]) win('u', 30.5, -1, v, 1.2, 12.5, 14.1, 'steel', G); for (const u of [33, 36.4]) { win('v', 42.5, 1, u, 1.3, 12.5, 14.1, 'steel', G); win('v', 33.5, -1, u, 1.3, 12.5, 14.1, 'steel', G); }
// the courtyard
ROWS.forEach(([a, b], k) => {
  for (const u of k ? [60, 64, 68, 72] : [60, 63, 69.4, 72.2]) win('v', 2.3, 1, u, 1.45, a, b, 'steel', G);
  for (const u of k ? [60, 64, 68, 72] : [59.8, 68.5, 72]) win('v', 30.4, -1, u, 1.45, a, b, 'steel', G);
  for (let i = 0; i < 8; i++) { const v = 4.05 + 3.5 * i; if (k || i !== 6) win('u', 74, -1, v, 1.45, a, b, 'steel', G); if (k || i < 7) win('u', 58, 1, v, 1.45, a, b, 'steel', G); }
});

/* ---------- what stands in the house ---------- */
const stuff = furnish({ F, FL, CE, TH, PIT, STAGE, block, post, thing, slope, walks, rooms, roofs: ROOFS });

/* ---------- the index: the voids, things and slopes of every two metres ---------- */
const CELL = 2, KEY = (i, j) => (i + 64) * 256 + j + 64, CELLS = new Map(), cellAt = (u, v) => CELLS.get(KEY(Math.floor(u / CELL), Math.floor(v / CELL)));
function index(list, name, m) {
  for (const a of list) for (let i = Math.floor((a.u0 - m) / CELL); i <= Math.floor((a.u1 + m) / CELL); i++) for (let j = Math.floor((a.v0 - m) / CELL); j <= Math.floor((a.v1 + m) / CELL); j++) {
    const k = KEY(i, j); let c = CELLS.get(k); if (!c) CELLS.set(k, c = { voids: [], near: [], things: [], ramps: [] }); c[name].push(a);
  }
}
index(voids, 'voids', 0); index(voids, 'near', 1.2); index(things.filter(t => !t.soft), 'things', 0); index(ramps, 'ramps', 0);
const isOpen = (u, v, y, wins = true) => { if (!indoors(u, v) || y >= roofAt(u, v)) return true; const c = cellAt(u, v); return !!c && c.voids.some(a => (wins || a.kind !== 'win') && y > a.y0 && y < a.y1 && holds(a, u, v)); };
const world = ring => ring.flatMap(([u, v]) => lmW(F, u, v));

/* ---------- the faces of the masonry ----------
   The edge p → q of a ring, the solid beyond it (out: the side towards which the wall lies): [{ s0, s1, y0, y1 }] of what is
   wall there between lo and hi; wins: a window is an opening */
function faces(p, q, out, lo, hi, wins = true) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], S = [0, L], Y = [lo, hi], m = 0.06, res = [];
  const u0 = Math.min(p[0], q[0]) - m, u1 = Math.max(p[0], q[0]) + m, v0 = Math.min(p[1], q[1]) - m, v1 = Math.max(p[1], q[1]) + m;
  for (const a of voids) {
    if (a.u0 > u1 || a.u1 < u0 || a.v0 > v1 || a.v1 < v0 || a.y0 >= hi || a.y1 <= lo || !wins && a.kind === 'win') continue;
    let on = false; for (const [u, v] of a.ring) { const s = (u - p[0]) * t[0] + (v - p[1]) * t[1], d = Math.abs((u - p[0]) * t[1] - (v - p[1]) * t[0]); if (d < m) { on = true; if (s > 0.005 && s < L - 0.005) S.push(s); } }
    if (on) for (const y of [a.y0, a.y1]) if (y > lo + 0.005 && y < hi - 0.005) Y.push(y);
  }
  for (const r of ROOFS) { for (const [k, c] of [[0, r[0]], [0, r[1]], [1, r[2]], [1, r[3]]]) if (Math.abs(t[k]) > 0.9) { const s = (c - p[k]) / t[k]; if (s > 0.02 && s < L - 0.02) S.push(s); } if (r[4] > lo + 0.01 && r[4] < hi - 0.01) Y.push(r[4]); }
  const uniq = l => l.sort((a, b) => a - b).filter((x, i) => !i || x - l[i - 1] > 0.004), ss = uniq(S), ys = uniq(Y);
  let last = null;
  for (let i = 0; i + 1 < ss.length; i++) {
    const c = (ss[i] + ss[i + 1]) / 2, u = p[0] + t[0] * c + out[0] * 0.04, v = p[1] + t[1] * c + out[1] * 0.04, col = [];
    for (let j = 0; j + 1 < ys.length; j++) if (!isOpen(u, v, (ys[j] + ys[j + 1]) / 2, wins)) { const b = col[col.length - 1]; if (b && Math.abs(b.y1 - ys[j]) < 1e-6) b.y1 = ys[j + 1]; else col.push({ s0: ss[i], s1: ss[i + 1], y0: ys[j], y1: ys[j + 1] }); }
    if (last && last.length === col.length && col.every((b, k) => b.y0 === last[k].y0 && b.y1 === last[k].y1)) last.forEach(b => { b.s1 = ss[i + 1]; }); else { res.push(...col); last = col; }
  }
  return res;
}
const area = r => r.reduce((s, [u, v], i) => { const q = r[(i + 1) % r.length]; return s + u * q[1] - q[0] * v; }, 0) / 2;
// every edge of a ring with the way out of it: [p, q, [nu, nv]]
const edges = ring => { const k = Math.sign(area(ring)); return ring.map((p, i) => { const q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p, q, [(q[1] - p[1]) / L * k, -(q[0] - p[0]) / L * k]]; }); };

/* ---------- what stops the body: [ax, az, bx, bz, r, top, bottom] ---------- */
let STOPS = null;
function stops() {
  if (STOPS) return STOPS; STOPS = [];
  const put = (p, q, y0, y1, r = 0) => STOPS.push([...lmW(F, ...p), ...lmW(F, ...q), r, y1, y0]), along = ([p, q], a) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), P = s => [p[0] + (q[0] - p[0]) * s / L, p[1] + (q[1] - p[1]) * s / L]; return [P(a.s0), P(a.s1)]; };
  for (const a of voids) if (a.kind !== 'win') for (const e of edges(a.ring)) for (const f of faces(e[0], e[1], e[2], a.y0, a.y1, false)) put(...along(e, f), f.y0, f.y1);
  // the outer walls, from the street and from the courtyard: the ways in left open; over the roof nothing stops it
  for (const [R, k] of [[OUTER, -1], [COURT, 1]]) for (const [p, q, n] of edges(R)) for (const f of faces(p, q, [n[0] * k, n[1] * k], -4, 24, false)) put(...along([p, q], f), f.y0 < -3.9 ? -Infinity : f.y0, f.y1 <= FL[0] + 0.01 ? f.y1 - 0.42 : f.y1);   // (the plinth under a door is a step up for the body at the foot of it, no wall)
  for (const t of things) {
    if (t.soft || t.low || t.plate) continue; if (t.round) { put([t.round[0], t.round[1]], [t.round[0], t.round[1]], t.y0, t.y1, t.round[2]); continue; }
    if (t.line) { put(...t.line, t.y0, t.y1); continue; } for (const [p, q] of edges(t.ring)) put(p, q, t.y0, t.panel ? t.y1 - 0.42 : t.y1);   // (over the wall under a landing the last treads lead)
  }
  for (const [u0, v0, u1, v1, y0, y1] of walks) put([u0, v0], [u1, v1], y0, y1);
  return STOPS;
}

/* ---------- the ways up to the doors: steps of granite ----------
   d: its door, n: how many steps under the floor, g: the ground there. → the treads as rings with their heights, the way for a bot */
const STEP = 0.3, treads = [], ways = [];
function tread(d, a, b, m, y) { const p = d.out > 0 ? [d.hi + a, d.hi + b] : [d.lo - b, d.lo - a], c = [d.c - d.w / 2 - m, d.c + d.w / 2 + m]; treads.push({ ring: d.ax === 'u' ? boxRing(...p, ...c) : boxRing(...c, ...p), y, d }); }
for (const { d, n, g } of porches) {
  const h = (d.y0 - g) / (n + 1), lead = 0.9; if (!n) continue; tread(d, 0, lead, 0.5, d.y0); for (let i = 1; i <= n; i++) tread(d, lead + STEP * (i - 1), lead + STEP * i, 0.5, d.y0 - h * i);
  ways.push({ d, a: lead, b: lead + STEP * (n + 0.5), y0: g, y1: d.y0 }); ways.push({ d, a: 0, b: lead, y0: d.y0, y1: d.y0 });
}
const FRONT = { u0: -2.8, v0: -0.4, v1: 29.8, n: 7, run: 0.4, rise: 0.153 };   // the stairs of the portico
const wayRamp = ({ d, a, b, y0, y1 }) => { const s = d.out > 0 ? 1 : -1, face = s > 0 ? d.hi : d.lo, m = face + s * (a + b) / 2, c = d.ax === 'u' ? [m, d.c] : [d.c, m], q = d.ax === 'u' ? [-s, 0] : [0, -s]; return rampRec(c, q, (b - a) / 2, d.w / 2 + 0.5, y0, y1); };
function rampRec([u, v], [qu, qv], ha, hb, y0, y1) { const [cx, cz] = lmW(F, u, v), o = lmW(F, 0, 0), e = lmW(F, qu, qv), ring = [[-ha, -hb], [ha, -hb], [ha, hb], [-ha, hb]].flatMap(([a, b]) => lmW(F, u + qu * a - qv * b, v + qv * a + qu * b)); return { ring, bb: bboxOf(ring), cx, cz, ux: e[0] - o[0], uz: e[1] - o[1], ha, y0, y1, entry: true, prop: true, kind: 6, base: 0 }; }

/* ---------- the house for the shots, the looks, the body ----------
   at(b, x, z, y): what is solid at a point of its outline (src/buildings/warehouses.mjs whAt): a thing, a flight, a floor, the
   wall (as the ring of the room one looks from: its nearest edge is the face struck), or null where it is open. y null: for a body standing on
   the ground floor. stand: the highest floor under (x, z) not over lim; over: the lowest ceiling over the feet */
for (const a of voids) a.hit = { ring: world(a.ring), kind: 1, prop: true, base: 0, y: 24 };
for (const t of things) { t.hit = { ring: world(t.ring), kind: t.kind, prop: true, base: 0, y0: t.y0, y: t.y1 }; t.hit.bb = bboxOf(t.hit.ring); }
const away = (a, u, v) => Math.hypot(Math.max(a.u0 - u, 0, u - a.u1), Math.max(a.v0 - v, 0, v - a.v1));
function solid(c, u, v, y) {   // the masonry at (u, v, y)
  let lo = -1e9, hi = 1e9, best = null, bd = 1e9;
  for (const a of c.near) {
    if (holds(a, u, v)) { if (a.y1 <= y && a.y1 > lo) lo = a.y1; if (a.y0 >= y && a.y0 < hi) hi = a.y0; }
    if (y > a.y0 - 0.02 && y < a.y1 + 0.02) { const d = away(a, u, v); if (d > 0 && d < bd) { bd = d; best = a; } }
  }
  const up = hi - y, down = y - lo; if (Math.min(up, down) < bd) return { slab: true, y0: lo > -1e8 ? lo : hi - 0.4, y: hi < 1e8 ? hi : roofAt(u, v), base: 0, prop: true, kind: 6 };
  if (best) return best.hit; const top = roofAt(u, v); return { slab: true, y0: top - 1, y: top, base: 0, prop: true, kind: 6 };
}
function at(b, x, z, y) {
  const [u, v] = lmL(F, x, z), c = cellAt(u, v), h = y == null ? FL[0] + 1 : y; if (h >= roofAt(u, v) || inRing(COURT, u, v)) return null; if (!c) return { slab: true, y0: -9, y: roofAt(u, v), base: 0, prop: true, kind: 6 };
  for (const t of c.things) if (u > t.u0 && u < t.u1 && v > t.v0 && v < t.v1 && (y == null ? !t.low && !t.plate && t.y0 < FL[0] + 1.6 && t.y1 > FL[0] + 0.5 : h >= t.y0 && h < t.y1) && (t.ring.length === 4 || inRing(t.ring, u, v))) return t.hit;
  for (const r of c.ramps) if (u > r.u0 && u < r.u1 && v > r.v0 && v < r.v1) { const ry = slopeY(r, u, v); if (y == null ? r.th && r.y0 < FL[0] + 1.6 : h < ry && (r.th ? h >= ry - r.th : h > r.y0 - 0.1)) return { ring: r.ring ||= world(boxRing(r.u0, r.u1, r.v0, r.v1)), y0: ry - (r.th || 1), y: ry, prop: true, base: 0, kind: 6 }; }
  for (const a of c.voids) if ((y != null || a.kind !== 'win') && h >= a.y0 && h < a.y1 && holds(a, u, v)) return null;
  return solid(c, u, v, h);
}
function stand(x, z, lim) {
  const [u, v] = lmL(F, x, z); let best = -Infinity; if (!indoors(u, v)) return best;
  const c = cellAt(u, v), put = y => { if (y <= lim && y > best) best = y; }; put(roofAt(u, v)); if (!c) return best;
  for (const a of c.voids) if (a.y0 <= lim && a.y0 > best && holds(a, u, v)) best = a.y0;
  for (const t of c.things) if (t.y1 <= lim && t.y1 > best && u > t.u0 && u < t.u1 && v > t.v0 && v < t.v1 && (t.ring.length === 4 || inRing(t.ring, u, v))) best = t.y1;
  for (const r of c.ramps) if (u >= r.u0 && u <= r.u1 && v >= r.v0 && v <= r.v1) put(slopeY(r, u, v));
  return best;
}
function over(x, z, feet) {
  const [u, v] = lmL(F, x, z), c = cellAt(u, v); let best = Infinity; if (!c || !indoors(u, v)) return best;
  for (const a of c.voids) if (a.kind !== 'win' && feet + 0.5 > a.y0 && feet + 0.5 < a.y1 && a.y1 < best && holds(a, u, v)) best = a.y1;
  for (const t of c.things) if (t.y0 > feet + 0.5 && t.y0 < best && u > t.u0 && u < t.u1 && v > t.v0 && v < t.v1 && (t.ring.length === 4 || inRing(t.ring, u, v))) best = t.y0;
  return best;
}
const roof = (x, z) => roofAt(...lmL(F, x, z));

/* ---------- the plan as the city takes it (src/landmarks/hand-plans.mjs) ---------- */
const outer = world(OUTER), dir = (a, b) => { const o = lmW(F, 0, 0), p = lmW(F, a, b); return [p[0] - o[0], p[1] - o[1]]; };
// a window for the glass (src/game/glass.js): the frame of its wall, the panes between its bars; heights absolute
function pane(w) {
  const [nx, nz] = dir(w.nu, w.nv), [x1, z1] = lmW(F, w.u, w.v), tx = -nz, tz = nx, s0 = -w.w / 2, s1 = w.w / 2, [n, m] = w.grid, e = 0.05, b = 0.02, sash = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const cw = (w.w - 2 * e) / n, ch = (w.y1 - w.y0 - 2 * e) / m; sash.push([s0 + e + cw * i + (i ? b : 0), s0 + e + cw * (i + 1) - (i < n - 1 ? b : 0), w.y0 + e + ch * j + (j ? b : 0), w.y0 + e + ch * (j + 1) - (j < m - 1 ? b : 0)]); }
  return { x1, z1, tx, tz, nx, nz, s0, s1, y0: w.y0, y1: w.y1, wt: w.t, deep: w.deep, panes: 1, rail: 0, bar: 2, sash, w };
}
const rec = d => { const m = (d.lo + d.hi) / 2, s = d.out || 1, face = s > 0 ? d.hi : d.lo, [u, v] = d.ax === 'u' ? [d.out ? face : m, d.c] : [d.c, d.out ? face : m], [nx, nz] = d.ax === 'u' ? dir(s, 0) : dir(0, s), [x, z] = lmW(F, u, v); return { x, z, nx, nz, tx: -nz, tz: nx, w: d.w, tight: true, t: d.hi - d.lo, ht: d.y1 - d.y0, d }; };
const ground = d => d.y0 < STAGE + 0.1;
const PLAN = { id: ID, key: 'unity', house: true, hand: true, landmark: true, tight: true, f: F, floor: FL[0], yb: 0, h: 18.2, ceil: CE[0], fh: 3.5, floors: 4, outer, inner: outer, doors: doors.filter(d => d.out && ground(d)).map(rec), navs: doors.filter(d => !d.out && ground(d)).map(rec).concat([{ ...rec({ ax: 'u', lo: 0, hi: 0.1, c: 14.65, w: 2.4, y0: 0, y1: 0 }) }, { ...rec({ ax: 'v', lo: 36, hi: 39, c: 64, w: 3.6, y0: 0, y1: 0 }) }]), wins: wins.filter(w => w.room).map(pane), parts: [], furn: [], flights: [], rails: [], pits: [] };
PLAN.botWalls = () => stops().filter(w => w[6] < FL[0] + 1.6 && w[5] > FL[0] + 0.45).map(w => w.slice(0, 4));
PLAN.ways = [...ways.map(wayRamp), rampRec([(FRONT.u0 + 0.1) / 2, 14.7], [1, 0], (0.1 - FRONT.u0) / 2, 15.1, 0.1, FL[0])];
PLAN.wh = () => ({ inner: outer, ib: bboxOf(outer), rooms: [outer], ceil: CE[0], doors: [], props: [], pf: null, fh: 3.5, slabs: [], ramps: PLAN.ways, ways: PLAN.ways, top: 18.2, floor: FL[0], house: true, at, stand, over, roof, wins: PLAN.wins, gb: 0, ser: true });
/* where a marksman of the bots goes up to (server/world.mjs stairPosts): from the street by a stair to a window of the first floor, [u, v, over the ground floor]:
   the mirror hall by the portico, the concert hall by the foyer of Rīgas iela, the library by Ģimnāzijas iela */
const UP = TH[1] - TH[0], H = FL[1] - FL[0], upTo = (pts, [nu, nv]) => { const [nx, nz] = dir(nu, nv), [u, v, y] = pts[pts.length - 1], [x, z] = lmW(F, u, v); return { path: pts.map(([a, b, h]) => [...lmW(F, a, b), h]), y, spot: { x, z, yaw: Math.atan2(-nx, -nz) } }; };
PLAN.posts = [
  upTo([[-4, 14.65, 0], [-2.8, 14.65, -0.92], [-0.4, 14.65, 0], [5.6, 14.65, 0], [5.6, 3, 0], [11, 2.1, 0], [14.2, 2.1, 0], [14.2, -1.7, 0], [15.8, -1.7, 0], [19.6, -1.7, UP / 2], [20.3, -1.7, UP / 2], [20.3, -0.1, UP / 2], [19.6, -0.1, UP / 2], [15.8, -0.1, UP], [14.2, -0.1, UP], [14.2, 2.1, UP], [8, 2.1, UP], [7.8, 5, UP], [5.4, 8, UP], [4.8, 11.43, UP]], [-1, 0]),
  upTo([[27, -6.2, 0], [28.6, -6.2, -0.4], [29.2, -6.2, 0], [31.4, -6.2, 0], [31.9, -8.85, 0], [31.3, -9.8, 0], [31.3, -10.3, 0], [31.3, -13.2, H / 2], [31.3, -13.8, H / 2], [32.9, -13.8, H / 2], [32.9, -13.2, H / 2], [32.9, -10.3, H], [32.9, -9.7, H], [32.1, -8.85, H], [33.2, -7, H], [50.6, -7, H], [50.6, -15, H]], [0, -1]),
  upTo([[90, 2.43, 0], [88.6, 2.43, 0], [76, 2.43, 0], [76, -4.4, 0], [78.6, -4.4, 0], [78.6, -5.2, 0], [79.4, -5.2, 0], [82.6, -5.2, H / 2], [83.6, -5.2, H / 2], [83.6, -3.6, H / 2], [82.6, -3.6, H / 2], [79.4, -3.6, H], [78.6, -3.6, H], [77.6, -4.4, H], [75.8, -4.4, H], [75.8, 24.6, H], [79, 24.6, H], [79, 26.5, H], [86.1, 26.5, H]], [1, 0])
];
// the plan of the house in the data (records: those of citydata.js), or null when they have another one there
function unityPlan(records, dec) { const r = records && records[ID]; if (records && !(r && r[7])) return null; const p = r && dec(r[7]); return p && !(Math.abs(p[0] - outer[0]) < 160 && Math.abs(p[1] - outer[1]) < 160) ? null : PLAN; }

export { CE, COURT, DEEP, F, FL, FRONT, ID, OUTER, PIT, ROOFS, STAGE, STEP, TC, TH, doors, edges, faces, holds, indoors, isOpen, pane, porches, ramps, roofAt, rooms, slopeY, stops, stuff, things, treads, unityPlan, voids, walks, wins, world };

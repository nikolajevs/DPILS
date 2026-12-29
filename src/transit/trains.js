import { LINES } from '../world/data.js';
import { bridgeY, terrainH } from '../world/terrain.js';
import { RAIL_TOP, railTop } from '../world/tracks.js';
import { buildNet, laneRoute, matchShape } from './route-match.js';
import { FLEET, KINDS } from './fleet.mjs';
import { placeVehicle } from './fleet-place.js';

/* ---------- passenger trains through Daugavpils on their real timetable ----------
   trains.js (tools/trains.js, from the GTFS feed of the domestic trains) keeps each trip through Daugavpils as its run in
   from the stop before and out to the stop after, and the time it stands at the station. Only the station lies on the
   map: the two lines out of it ("legs", to the edge of the map: the Riga line north-west, the Krāslava line east) are laid
   on the drawn tracks once (route-match.js) and joined at the stop position into one line across the map. A train runs on
   it: from the stop before it speeds up, runs and slows down to stand with its middle at the stop position (glide, at
   0.5 m/s², as the trams and buses), and the same way out; where it is past the edge of the map it is not drawn.
   The trains: three-car diesel units DR1AM of Vivi, 24.5 m a car, a cab at each end, as the Daugavpils line is not
   electrified; their model and what they are — fleet.mjs, tools/transit. */
const TN = window.TRAINS || null;
const LEN = KINDS.train.secs.reduce((s, q) => s + q[1] + q[3], 0), ACC = 0.5;
const TRN = { ok: false, path: null, sSt: 0, len: 0, trips: [], svc: [], dayMin: 0, dayMax: 0, rowOf: () => 0 };
function effDay(d) { if (d > TRN.dayMax) d -= Math.ceil((d - TRN.dayMax) / 7) * 7; if (d < TRN.dayMin) d += Math.ceil((TRN.dayMin - d) / 7) * 7; return d; }
const dec = a => { const o = []; let x = 0, z = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push(x / 10, z / 10); } return o; };

// the line across the map: the Riga leg backwards, then the Krāslava leg, both laid on the tracks from the stop position
function trainPath() {
  const rails = LINES.filter(l => l.cls === 8).map(l => ({ pts: l.pts, bridge: !!l.bridge })), net = buildNet(rails), st = TN.S.stop;
  const legs = TN.legs.map(enc => {
    const p = dec(enc), pts = [st[0], st[1]];   // from the stop position, then every 40 m of the leg
    for (let i = 2; i < p.length; i += 2) { const l = pts.length; if (Math.hypot(p[i] - pts[l - 2], p[i + 1] - pts[l - 1]) >= 40 || i >= p.length - 2) pts.push(p[i], p[i + 1]); }
    const m = matchShape(net, pts, { reach: 30, maxTurn: 35 * Math.PI / 180, max: 8 });
    return laneRoute(m, () => 0, 2, 0);
  });
  const [W, E] = legs, n0 = W.pts.length >> 1, pts = [];
  for (let i = n0 - 1; i >= 0; i--) pts.push(W.pts[2 * i], W.pts[2 * i + 1]);
  for (let i = 2; i < E.pts.length; i += 2) pts.push(E.pts[i], E.pts[i + 1]);
  const n = pts.length >> 1, cum = new Float32Array(n); for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
  TRN.path = { pts: Float32Array.from(pts), cum, len: cum[n - 1] }; TRN.sSt = W.len; TRN.dir = [-1, 1];   // out along leg 0 is towards smaller s
}
function buildTrains() {
  if (!TN || !TN.legs || TN.legs.length < 2 || !TN.S || !TN.S.stop) return 0;
  trainPath();
  TRN.svc = TN.services.map(a => new Set(a)); let mn = 1e9, mx = -1e9; for (const a of TN.services) for (const d of a) { mn = Math.min(mn, d); mx = Math.max(mx, d); } TRN.dayMin = mn; TRN.dayMax = mx;
  // the same train under two names on different days (Rīga – Krāslava and Rīga – Indra): one trip, both calendars
  const seen = new Map();
  for (const t of TN.trips) { const [name, dest, svc, inLeg, prev, prevDep, inDist, arr, dep, outLeg, next, nextArr, outDist] = t, key = [inLeg, prevDep, arr, dep, outLeg, nextArr].join();
    let o = seen.get(key); if (!o) { seen.set(key, o = { name, dest, svc: [], inLeg, prev, prevDep, inDist, arr, dep, outLeg, next, nextArr, outDist }); TRN.trips.push(o); } o.svc.push(svc); }
  /* a train that ends here stands at the platform until the next one leaves back the way it came (within 4 hours, over
     the night too): the unit turns round */
  for (const t of TRN.trips) { if (t.outLeg >= 0 || t.inLeg < 0) continue; let best = Infinity;
    for (const u of TRN.trips) if (u.inLeg < 0 && u.outLeg === t.inLeg) for (const d of [u.dep, u.dep + 86400]) if (d >= t.arr && d - t.arr <= 4 * 3600 && d < best) best = d;
    t.until = best < Infinity ? best : t.arr + 300; }
  TRN.ok = true; return TRN.trips.length;
}
// where a trip is at the given second of its day: { s (the middle of the train along the path), dir (+1 towards larger s) } or null
function tripAt(t, sec) {
  const D = TRN.dir, at = (leg, d) => TRN.sSt + (leg === 0 ? -d : d);
  if (t.inLeg >= 0 && sec >= t.prevDep && sec < t.arr) { const T = t.arr - t.prevDep, left = t.inDist - glide(t.inDist, T, sec - t.prevDep); return { s: at(t.inLeg, left), dir: -D[t.inLeg] }; }
  if (sec >= t.arr && sec <= (t.outLeg < 0 ? t.until : t.dep)) return { s: TRN.sSt, dir: t.outLeg >= 0 ? D[t.outLeg] : t.inLeg >= 0 ? -D[t.inLeg] : 1 };
  if (t.outLeg >= 0 && sec > t.dep && sec <= t.nextArr) { const T = t.nextArr - t.dep; return { s: at(t.outLeg, glide(t.outDist, T, sec - t.dep)), dir: D[t.outLeg] }; }
  return null;
}
// as glide in transit.js, the rate of a train
function glide(D, T, t) {
  if (D <= 0) return 0; const disc = T * T - 6 * D / ACC, v = disc > 0 ? ACC * (T - Math.sqrt(disc)) / 3 : 2 * D / T, ta = disc > 0 ? 1.5 * v / ACC : T / 2, rise = x => x * x * x - x * x * x * x / 2;
  if (t < ta) return v * ta * rise(t / ta); if (t > T - ta) return D - v * ta * rise((T - t) / ta); return v * ta / 2 + v * (t - ta);
}
// where the trains go, for their boards
const trainEnds = () => [...new Set(TRN.trips.map(t => t.dest))];
const DO = { s: 0, v: 0, doors: 0, brake: false, leaves: false, comes: false };   // the platforms are on either side of them: their doors stay shut
// the trains on the map at that second of that day; the ones drawn go into placed (for the labels and the map), the box
// of each car of a moving one into hits (transitHit of transit.js: a train knocks a body down), of every car into solid (the cars meet it); sp: the clock's rate
function updateTrains(sec, day, placed, hits, sp = 1, solid = null) {
  if (!TRN.ok) return 0;
  const P = TRN.path; let n = 0;
  for (const t of TRN.trips) {
    let q = null, at = sec;
    for (let back = 0; back < 2 && !q; back++) { at = sec + back * 86400; if (!t.svc.some(v => TRN.svc[v].has(effDay(day - back)))) continue; q = tripAt(t, at); }
    if (!q || q.s < -LEN || q.s > P.len + LEN) continue;
    n++;
    const q2 = tripAt(t, at + 0.25); DO.v = q2 && q2.dir === q.dir ? Math.abs(q2.s - q.s) * 4 : 0; DO.s = q.s + q.dir * LEN / 2;
    const cars = placeVehicle(FLEET.train[0], P, DO, TRN.rowOf(t.dest), (x, z, dx, dz) => terrainH(x, z) + bridgeY(x, z, dx, dz) + (railTop(x, z, 8) || RAIL_TOP), q.dir);
    placed.push({ x: cars[0].x, z: cars[0].z, kind: 2, route: 'Поезд', dest: t.dest, dx: cars[0].fx, dz: cars[0].fz });
    for (const c of cars) {
      const box = { x: c.x, y: c.y, z: c.z, fx: c.fx, fz: c.fz, hl: c.L / 2, hw: KINDS.train.hw, h: 4, v: DO.v * sp, k: 2 };
      if (solid) solid.push(box); if (box.v > 1.5) hits.push(box);
    }
  }
  return n;
}
// the next departures from the station within a day of that second of that day: [{ at (seconds from that midnight), dest, name }]
function trainDepartures(sec, day, max) {
  const out = [];
  for (const t of TRN.trips) { if (t.outLeg < 0) continue;
    for (let sd = day - 1; sd <= day + 1; sd++) { const at = (sd - day) * 86400 + t.dep; if (at < sec - 30 || at > sec + 86400 || !t.svc.some(v => TRN.svc[v].has(effDay(sd)))) continue; out.push({ at, dest: t.dest, name: t.name }); } }
  return out.sort((a, b) => a.at - b.at).slice(0, max);
}

// by the station: within 60 m of its building or of the stop position of the trains
TRN.near = (x, z) => { const st = TN && TN.S && TN.S.stop; return !!st && (Math.hypot(x - st[0], z - st[1]) < 60 || Math.hypot(x + 806.8, z - 870.2) < 60); };

export { TRN, buildTrains, trainDepartures, trainEnds, updateTrains };

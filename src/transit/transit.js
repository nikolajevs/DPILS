import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { ask } from '../core/helpers.js';
import { due, pause, rest } from '../core/pause.js';
import { TOD } from '../render/lighting.js';
import { P } from '../game/player.js';
import { vbGround } from '../world/bridge-vienibas.js';
import { upUnder } from '../world/underpass.js';
import { CARROAD, LINES, inBuilding } from '../world/data.js';
import { LINE } from '../world/palette.js';
import { laneRoute, nearOn, routeAt } from './route-match.js';
import { routes } from './route-work.mjs';
import { TRN, buildTrains, trainEnds, updateTrains } from './trains.js';
import { assign } from './blocks.mjs';
import { buildFleet, fetchFleet, fleetBegin, fleetEnd } from './fleet.js';
import { FLEET } from './fleet.mjs';
import { ROWS } from './fleet-material.js';
import { placeVehicle } from './fleet-place.js';
import { AO } from '../landmarks/autoosta.js';
import { bridgeY, terrainH, vbLift } from '../world/terrain.js';
import { railTop } from '../world/tracks.js';
import { camera } from '../render/renderer.js';
import { SegGrid } from '../core/geometry.js';
import { $, hide } from '../core/env.js';
import { buildStops, updateStopBoard } from './stops.js';

/* ---------- public transport on the real timetable (GTFS of Daugavpils satiksme) ----------
   The clock runs in Riga time. Each trip is a pattern (shape, stops, times relative to the start) plus a start time
   and a service calendar. A vehicle stands at a stop for part of each leg, then speeds up, runs and slows down to the
   next one (glide), so it passes every stop exactly at the scheduled minute. The shapes of the feed cut from stop to
   stop; each is laid once on the tracks or the roads of the model (route-match.js), and every vehicle runs along that
   route: a tram on its right-hand track, a bus in the right-hand lane, both bogies of a car on the same line. */
/* the city's own feed and, after it, the regional and intercity buses (intercity.js, tools/intercity.js: in the same
   format, their routes marked as coaches, their runs cut at the edge of the map) */
function mergeFeeds(a, b) {
  if (!a || !b || b.day0 !== a.day0) return a ? { ...a, cityStops: a.stops.length, cityServices: a.services.length } : null;
  const nR = a.routes.length, nS = a.stops.length, nH = a.heads.length, nSh = a.shapes.length, nSv = a.services.length, nP = a.patterns.length;
  return { ...a, cityStops: nS, cityServices: nSv, routes: a.routes.concat(b.routes), stops: a.stops.concat(b.stops), heads: a.heads.concat(b.heads), shapes: a.shapes.concat(b.shapes), services: a.services.concat(b.services),
    patterns: a.patterns.concat(b.patterns.map(p => [p[0] + nR, p[1] + nSh, p[2] + nH, p[3].map(x => x + nS), p[4], p[5], p[6]])), trips: a.trips.concat(b.trips.map(t => [t[0] + nP, t[1], t[2] + nSv])) };
}
const TR = mergeFeeds(window.TRANSIT || null, window.INTERCITY || null);
const DAY0 = Date.UTC(2026, 0, 1) / 864e5;
const TRAMGRID = new SegGrid(20);   // CARROAD: src/world/data.js
const SPEEDS = [1, 10, 60];   // the clock of the live schedule runs at ×1; the faster steps belonged to the removed walk
const TX = { hits: [], solid: [], ok: false, day: 0, sec: 0, si: 0, live: true, scan: 0, resync: 0, shapes: [], pats: [], trips: [], svc: [], period: [], stopRefs: [], act: [], placed: [], trams: 0, buses: 0, glow: [], tick: 0 };
function rigaNow() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Riga', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const g = t => +parts.find(p => p.type === t).value;
  return { day: Date.UTC(g('year'), g('month') - 1, g('day')) / 864e5 - DAY0, sec: g('hour') * 3600 + g('minute') * 60 + g('second') };
}
// outside the published period, use the same weekday inside it. Each feed has a period of its own: that of the coaches is
// half a year, and when it was over they were gone from the roads while the city's own went on
function effDay(d, [lo, hi]) { if (d > hi) d -= Math.ceil((d - hi) / 7) * 7; if (d < lo) d += Math.ceil((lo - d) / 7) * 7; return d; }
const svcOn = (s, d) => TX.svc[s].has(effDay(d, TX.period[s < TR.cityServices ? 0 : 1]));

function prepTransit() {
  TX.shapes = TR.shapes.map(enc => {
    const n = enc.length >> 1, pts = new Float32Array(n * 2), cum = new Float32Array(n); let x = 0, z = 0, L = 0;
    for (let i = 0; i < n; i++) { x += enc[2 * i]; z += enc[2 * i + 1]; pts[2 * i] = x / 10; pts[2 * i + 1] = z / 10; if (i) L += Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]); cum[i] = L; }
    return { pts, cum, len: L };
  });
  TX.svc = TR.services.map(a => new Set(a)); TX.period = [[1e9, -1e9], [1e9, -1e9]];
  TR.services.forEach((a, i) => { const r = TX.period[i < TR.cityServices ? 0 : 1]; for (const d of a) { r[0] = Math.min(r[0], d); r[1] = Math.max(r[1], d); } });
  TX.pats = TR.patterns.map(p => {
    const [route, shape, head, stops, alongDm, arr, dep] = p, along = alongDm.map(v => v / 10), n = stops.length;
    // timetables give whole minutes: stops listed in the same minute are spread, by distance, over the time to the next one
    const mt = arr.slice(); let i = 0;
    while (i < n) {
      let j = i; while (j + 1 < n && arr[j + 1] === arr[i]) j++;
      if (j > i) { const tN = j + 1 < n ? arr[j + 1] : arr[i] + 60, aN = j + 1 < n ? along[j + 1] : along[j] + 1, span = Math.max(0.1, aN - along[i]); for (let k = i + 1; k <= j; k++) mt[k] = arr[i] + (tN - arr[i]) * 0.999 * (along[k] - along[i]) / span; }
      i = j + 1;
    }
    return { route, shape, head, stops, along, arr, dep, mt, end: Math.max(dep[n - 1], mt[n - 1]), kind: TR.routes[route][2], coach: TR.routes[route][3] === 1, trips: [] };
  });
  TX.trips = TR.trips.map(([p, start, svc], id) => { const t = { p, start, svc, end: start + TX.pats[p].end, id }; TX.pats[p].trips.push(t); return t; });
  TX.stopRefs = TR.stops.map(() => []);
  TX.pats.forEach((p, pi) => p.stops.forEach((s, k) => { if (k < p.stops.length - 1) TX.stopRefs[s].push([pi, k]); }));
  const now = rigaNow(); TX.day = now.day; TX.sec = now.sec; TX.ok = true;
}
// where a pattern goes: its last stop; a coach's: where its whole trip ends (its head), as its run is cut at the map's edge
// a city bus cut there too: the end of the name of its line; a stop laid out for a time says so in its name («PAGAIDU»)
const destOf = p => p.coach ? TR.heads[p.head] : (TR.stops[p.stops[p.stops.length - 1]][0] || TR.heads[p.head].split(/ [-–] /).pop()).replace(/ PAGAIDU$/, '');
// where a trip is (metres along its route) rel seconds after its start: standing at a stop, then on to the next one
function tripAlong(t, rel) {
  const p = TX.pats[t.p], mt = p.mt, n = mt.length, a = p.alongU;
  if (rel <= 0) return a[0]; if (rel >= mt[n - 1]) return a[n - 1];
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (mt[m] <= rel) lo = m; else hi = m; }
  const T = mt[hi] - mt[lo], dwell = T > 40 ? Math.min(20, T * 0.3) : 0, run = Math.max(1e-3, T - dwell), tt = rel - mt[lo] - dwell;
  if (tt <= 0) return a[lo]; if (tt >= run) return a[hi];
  return a[lo] + glide(a[hi] - a[lo], run, tt, p.kind ? 1.1 : 0.9);
}
/* how far a vehicle has come t seconds into a run of D metres in T seconds: it speeds up and slows down at no more than
   acc m/s² (smoothly: the speed rises as 3x² − 2x³) and runs at an even speed between; where the time is too short for
   that, it speeds up for half of it and slows down for the other half */
function glide(D, T, t, acc) {
  if (D <= 0) return 0;
  const disc = T * T - 6 * D / acc, v = disc > 0 ? acc * (T - Math.sqrt(disc)) / 3 : 2 * D / T, ta = disc > 0 ? 1.5 * v / acc : T / 2;
  const rise = x => x * x * x - x * x * x * x / 2;   // ∫ (3x² − 2x³)
  if (t < ta) return v * ta * rise(t / ta);
  if (t > T - ta) return D - v * ta * rise((T - t) / ta);
  return v * ta / 2 + v * (t - ta);
}
/* the routes: each shape laid on the network of its kind (src/transit/route-work.mjs): a bus in the right-hand lane, its
   turns rounded over ±7 m, a tram on the track. Per route the points every 2–2.5 m with their distance along (cum), and
   per vertex of the shape its distance along the route (vu).
   startRoutes, once the streets and the rails are laid (LINES), hands the search over to the helpers beside the page:
   buildRoutes takes the answer when the vehicles come out, or searches itself */
let finding = null;
function startRoutes() {
  if (!TR) return;
  prepTransit(); fetchFleet();
  const tw = [], bw = [], bInfo = [];
  for (const l of LINES) {
    if (l.cls === 9) tw.push({ pts: l.pts });
    else if (l.cls <= 4) {
      const hw = l.zone || LINE[l.cls][0] / 2, side = l.side || 0, pair = side !== 0 || l.one || !!l.ring;   // a roundabout: one way round, anticlockwise as its points run (src/world/roundabouts.js)
      // the buses' driveway along the bus station's platform: one way (south), the buses standing at the platform
      const p = l.pts, n = p.length, ao = Math.hypot(p[0] - AO.lane[0][0], p[1] - AO.lane[0][1]) < 2 && Math.hypot(p[n - 2] - AO.lane[1][0], p[n - 1] - AO.lane[1][1]) < 2;
      bw.push({ pts: l.pts, bridge: !!l.bridge, cf: side > 0 ? 4 : 1, cb: side < 0 || l.one ? 4 : 1, back: ao || l.ring ? false : undefined, ao, curve: !!l.raw });
      const off = ao ? AO.laneOff : pair ? Math.max(0.3, hw - 1.7) : Math.max(1.4, Math.min(3.0, hw / 2)); bInfo.push({ off, hw, dp: l.isDual && l.dp !== l.pts ? l.dp : null });
    }
  }
  const aoWay = bw.findIndex(w => w.ao), bay = aoWay >= 0 ? { x: AO.stopXZ[0], z: AO.stopXZ[1], way: aoWay } : null, seen = new Set(), ids = [[], []];
  for (const p of TX.pats) if (!seen.has(p.shape)) { seen.add(p.shape); ids[p.kind ? 1 : 0].push([p.shape, p.coach]); }
  finding = ids.map((l, kind) => {
    const m = { kind, ways: kind ? bw : tw, shapes: l.map(([si, coach]) => ({ pts: TX.shapes[si].pts, coach })), bay };
    return { kind, ids: l.map(e => e[0]), bInfo, m, got: ask({ do: 'routes', ...m }).then(r => r.out, () => null) };
  });
}
async function buildRoutes() {
  TX.routes = TX.shapes.map(() => null); TX.stopAt = TX.shapes.map(() => null);
  for (const { kind, ids, bInfo, m: work, got } of finding) {
    const found = await got || routes(work); let n = 0;
    for (const m of found) {
      if (due()) await pause();
      const si = ids[n++], offAt = w => kind && w >= 0 ? bInfo[w].off : 0;
      /* a carriageway of a pair is drawn along its own line where the two split off a single road (laid straight on over
         the last 30–55 m, see dualOf in streets.js): the route keeps to the drawn one */
      const drawn = (w, x, z) => { const dp = kind && w >= 0 ? bInfo[w].dp : null; return dp ? nearOn(dp, x, z) : [x, z]; };
      if (kind) for (let i = 0; i < m.way.length; i++) { const [x, z] = drawn(m.way[i], m.pts[2 * i], m.pts[2 * i + 1]); m.pts[2 * i] = x; m.pts[2 * i + 1] = z; }
      TX.routes[si] = laneRoute({ pts: m.pts, at: m.at, de: m.way }, offAt, kind ? 2.5 : 2, kind ? 3 : 0);
      // where each vertex (a stop, almost always) lies on the network: the point on the road's middle or the track, which
      // way the vehicle goes there and the half width of the road
      TX.stopAt[si] = m.place.map(q => { if (!q) return null; const [x, z] = drawn(q.way, q.x, q.z); return { x, z, dx: q.dx, dz: q.dz, hw: kind ? bInfo[q.way].hw : 0 }; });
    }
  }
  finding = null;
  TX.pats.forEach(p => { const sh = TX.shapes[p.shape], R = TX.routes[p.shape]; p.alongU = p.along.map(a => shapeToRoute(sh, R, a)); });
  /* at the bus station the coaches stand end to end along the platform, at three bays: in the order they are there, one
     bay after the other (by the first time each pattern is there), so that the next one does not stand in the same place */
  const atAO = []; TX.pats.forEach(p => { if (!p.coach) return; const k = p.stops.findIndex(s => TR.stops[s][0] === AO.stop); if (k < 0 || !p.trips.length) return;
    atAO.push([Math.min(...p.trips.map(t => t.start)) + p.arr[k], p, k]); });
  atAO.sort((a, b) => a[0] - b[0]).forEach(([, p, k], i) => { const a = p.alongU, lo = k ? a[k - 1] + 1 : 0, hi = k < a.length - 1 ? a[k + 1] - 1 : TX.routes[p.shape].len;
    a[k] = Math.max(lo, Math.min(hi, a[k] + AO.bays[i % AO.bays.length])); });
}
// a distance along a shape of the feed → along its route (between the vertices in proportion)
function shapeToRoute(sh, R, a) {
  const c = sh.cum, n = c.length; if (a <= 0) return R.vu[0]; if (a >= c[n - 1]) return R.vu[n - 1];
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= a) lo = m; else hi = m; }
  return R.vu[lo] + (R.vu[hi] - R.vu[lo]) * (a - c[lo]) / ((c[hi] - c[lo]) || 1);
}
/* what the boards of the vehicles show: a row for every number and the place it goes to, the first one dark. A tram and a
   city bus show their number and their last stop, a coach where its whole trip ends */
const boards = [['', '']], rowOf = new Map();
function boardRow(num, dest) {
  const k = num + '|' + dest; let r = rowOf.get(k); if (r !== undefined) return r;
  r = boards.length; if (r >= ROWS) { console.warn('transit: no row left for the board ' + k); r = 0; } else boards.push([num, dest]); rowOf.set(k, r); return r;
}
/* which vehicle makes which run of a day: the trams, the city buses and the coaches of the fleet (fleet.mjs) dealt out as a
   depot does it (blocks.mjs). Kept for the day on and the one before it (a run past midnight) */
const dealt = new Map();
function carOf(t, day) {
  let m = dealt.get(day);
  if (!m) {
    m = new Map(); const pools = { tram: [], bus: [], coach: [] };
    for (const q of TX.trips) if (svcOn(q.svc, day)) { const p = TX.pats[q.p], S = TR.stops, a = S[p.stops[0]], b = S[p.stops[p.stops.length - 1]]; pools[p.pool].push({ id: q.id, start: q.start, end: q.end, from: [a[1] / 10, a[2] / 10], to: [b[1] / 10, b[2] / 10] }); }
    for (const k in pools) for (const [id, car] of assign(pools[k], FLEET[k].length, day)) m.set(id, FLEET[k][car]);
    dealt.set(day, m); for (const d of dealt.keys()) if (Math.abs(d - day) > 1) dealt.delete(d);
  }
  return m.get(t.id);
}
async function buildTransit() {
  if (!TR) return 0;
  if (!finding) startRoutes();
  await rest(); const t0 = performance.now(); await buildRoutes(); await rest(); TX.routeMs = performance.now() - t0;
  for (const p of TX.pats) { p.pool = p.kind === 0 ? 'tram' : p.coach ? 'coach' : 'bus'; if (p.trips.length) p.row = boardRow(p.coach ? '' : String(TR.routes[p.route][0]), destOf(p)); }
  await rest(); TX.trainTrips = buildTrains(); const trainRow = Object.fromEntries(trainEnds().map(d => [d, boardRow('', d)])); TRN.rowOf = d => trainRow[d] || 0;   // the passenger trains through the station (trains.js)
  await buildFleet(boards);
  await rest(); buildStops({ TR, TX, glow: TX.glow, departures }); await rest();   // the stops (stops.js)
  for (const g of TX.glow) g.visible = TOD.lamps > 0;
  scanActive();
  return TR.trips.length + TX.trainTrips;
}
/* the next departures from stop si and the others at the same place (extra: the regional buses' own stops): up to max
   of the next hour and a half, soonest first — { route, kind (0 a bus, 1 a tram, 2 a coach), dest, sec (to go) }. A
   vehicle standing at the stop (its time passed less than 20 s ago) still counts. The last stop of a run is not one. */
function departures(si, extra = [], max = 4) {
  const out = [], seen = new Set();
  for (const s of [si, ...extra]) for (const [pi, k] of TX.stopRefs[s]) {
    const p = TX.pats[pi], at = p.mt[k], kind = p.kind === 0 ? 1 : p.coach ? 2 : 0, route = TR.routes[p.route][0], dest = destOf(p);
    for (const t of p.trips) for (let back = -1; back <= 1; back++) {
      const sec = t.start + at + back * 86400 - TX.sec;
      if (sec < -20 || sec > 5400 || !svcOn(t.svc, TX.day + back)) continue;
      const key = route + '|' + dest + '|' + Math.round(sec / 30); if (seen.has(key)) continue; seen.add(key);
      out.push({ route, kind, dest, sec: Math.max(0, sec) });
    }
  }
  return out.sort((a, b) => a.sec - b.sec).slice(0, max);
}
function scanActive() {
  const s = TX.sec, act = []; let trams = 0, buses = 0, coaches = 0;
  for (const t of TX.trips) {
    for (let back = 0; back < 2; back++) {
      const tt = s + back * 86400; if (tt < t.start - 90 || tt > t.end + 20) continue;
      if (!svcOn(t.svc, TX.day - back)) continue;
      act.push({ t, off: back * 86400 }); const q = TX.pats[t.p]; if (q.kind === 0) trams++; else if (q.coach) coaches++; else buses++; break;
    }
  }
  TX.act = act; TX.trams = trams; TX.buses = buses; TX.coaches = coaches;
}
/* what a trip does rel seconds after its start: how far along its route it is, its speed (m a second), whether its doors
   are open (0…1) and which of its lamps are lit. It stands with open doors at every stop it waits at (tripAlong), at the
   first one till it leaves, at the last one after it has come; the doors open when it stands and are shut before it goes */
function tripDoes(t, rel, a) {
  const p = TX.pats[t.p], mt = p.mt, n = mt.length, s = tripAlong(t, rel), s1 = tripAlong(t, rel + 0.25), s2 = tripAlong(t, rel + 0.5), v = (s1 - s) * 4;
  let lo = 0; while (lo < n - 1 && mt[lo + 1] <= rel) lo++;
  const T = lo < n - 1 ? mt[lo + 1] - mt[lo] : Infinity, dwell = T > 40 ? Math.min(20, T * 0.3) : 0, came = lo ? rel - mt[lo] : 99, goes = lo < n - 1 ? mt[lo] + dwell - rel : 99;   // seconds since it came to the stop, till it leaves it
  const ease = x => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  return { t, off: a.off, s, v, doors: Math.min(ease((came - 1) / 1.6), ease((goes - 1.2) / 1.8)), brake: v < 0.15 || s2 - s1 < s1 - s - 0.01,
    leaves: !!p.kind && goes < 3.5 && goes > -3, comes: !!p.kind && lo < n - 1 && mt[lo + 1] - rel < 6 && T > 40,   // a bus shows that it pulls out, and in
    idle: rel < 0 ? 2 : rel > mt[n - 1] ? 1 : 0, out: false, back: 0, x: 0, z: 0, dx: 0, dz: 0, len: 0 };
}
/* The timetable gives whole minutes: three buses come to one stop at the same second, and a run begins where another ends.
   Nobody stands in anybody: of two that run one behind the other in one lane the one behind keeps its distance (back:
   metres it hangs back, let in and out gradually, so that it does not jump), and at the ends of the lines one that has
   ended its run goes when another needs the place, one that waits for its time comes when the place is free. */
const PQ = [0, 0, 0, 0], GAP = 1.6;
function queue(run, dt) {
  for (const q of run) {
    const p = TX.pats[q.t.p], car = carOf(q.t, TX.day - Math.round(q.off / 86400)); routeAt(TX.routes[p.shape], q.s, PQ); const l = Math.hypot(PQ[2], PQ[3]) || 1;
    q.x = PQ[0]; q.z = PQ[1]; q.dx = PQ[2] / l; q.dz = PQ[3] / l; q.len = car ? car.kind.secs.reduce((a, c) => a + c[1] + c[3], 0) : 12; q.rail = !p.kind; q.want = 0;
  }
  const pairs = [];
  for (let i = 0; i < run.length; i++) for (let j = i + 1; j < run.length; j++) {
    const a = run[i], b = run[j], x = a.x - b.x, z = a.z - b.z; if (a.rail !== b.rail || x * x + z * z > 3600 || a.dx * b.dx + a.dz * b.dz < 0.7) continue;
    if (Math.abs(x * b.dz - z * b.dx) > 2.2) continue; const d = x * b.dx + z * b.dz;   // a ahead of b by d
    if (a.idle !== b.idle && (a.idle || b.idle)) { const [busy, free, ahead] = a.idle < b.idle ? [a, b, d] : [b, a, -d]; if (ahead > -free.len - GAP && ahead < busy.len + GAP) free.out = true; continue; }
    const first = Math.abs(d) < 0.5 ? a.t.id < b.t.id : d > 0; pairs.push(first ? [a, b, Math.abs(d)] : [b, a, Math.abs(d)]);
  }
  for (let k = 0; k < 4; k++) for (const [a, b, d] of pairs) if (!a.out && !b.out) b.want = Math.max(b.want, a.want + a.len + GAP - d);
  for (const q of run) {
    const t = q.t, k = Math.max(0, dt); t.back = t.seen === TX.tick ? t.back + Math.max(-2.5 * k, Math.min(5 * k, q.want - t.back)) : q.want; t.seen = TX.tick + 1;   // (as it should be, when it was not on the line a moment ago)
    q.s -= t.back; if (t.back > 0.3 && q.s < -0.5) q.out = true;   // no room behind the first stop of a line: it comes out when the one before it has gone
  }
  TX.tick++;
}
function updateTransit(dt) {
  if (!TX.ok) return;
  const sp = SPEEDS[TX.si];
  TX.sec += dt * sp;
  if (TX.live && (TX.resync -= dt) <= 0) { TX.resync = 20; const n = rigaNow(); TX.day = n.day; TX.sec = n.sec; }
  while (TX.sec >= 86400) { TX.sec -= 86400; TX.day++; } while (TX.sec < 0) { TX.sec += 86400; TX.day--; }
  if ((TX.scan -= dt * Math.max(1, sp / 10)) <= 0) { TX.scan = 0.5; scanActive(); }
  const placed = [], hits = TX.hits, solid = TX.solid; hits.length = 0; solid.length = 0; fleetBegin();
  const run = TX.act.map(a => tripDoes(a.t, TX.sec + a.off - a.t.start, a)); queue(run, dt * sp);
  for (const does of run) {
    const t = does.t, p = TX.pats[t.p], car = carOf(t, TX.day - Math.round(does.off / 86400)); if (!car || does.out) continue;
    // a tram stands on the heads of its rails (src/world/tracks.js); over a bridge the deck stands above the ground under it: up Vienības tilts nose up or down
    const secs = placeVehicle(car, TX.routes[p.shape], does, p.row, (x, z, dx, dz) => terrainH(x, z) + (upUnder(x, z, dx, dz) ? 0 : vbGround(x, z) + vbLift(x, z)) + bridgeY(x, z, dx, dz) + (p.kind ? 0 : railTop(x, z, 9)));
    placed.push({ x: secs[0].x, z: secs[0].z, kind: p.coach ? 3 : p.kind ? 1 : 0, route: TR.routes[p.route][0], dest: destOf(p), dx: secs[0].fx, dz: secs[0].fz });
    for (const q of secs) {
      const box = { x: q.x, y: q.y, z: q.z, fx: q.fx, fz: q.fz, hl: q.L / 2, hw: car.kind.hw, h: p.coach ? 3.6 : 3.3, v: does.v * sp, k: p.kind ? 1 : 0 };
      solid.push(box); if (box.v > HIT_MINV) hits.push(box);   // solid: every section, standing too — the players' cars meet it (carCollide)
    }
  }
  TX.trainsOn = updateTrains(TX.sec, TX.day, placed, hits, sp, solid);
  fleetEnd(TX.sec / 3600); TX.placed = placed;
}
/* the public transport hits the bodies in its way (server/game.mjs transitHit): TX.hits holds the box of every moving
   section drawn this frame (a tram, a bus or a coach, a train's car) — its middle on the ground (the terrain plus the lift
   of a bridge: the meshes ride the terrain in their shader, hook of renderer.js), its way (fx, fz), half
   its length and width, its height and speed. transitHit gives the one whose box (and pad metres round it) holds a
   body standing at x, y (its feet), z, h tall: { v, fx, fz, s (the side it met the body on: +1 towards (fz, −fx), −1 the other),
   k (0 a tram, 1 a bus, 2 a train) }, or null */
const HIT_MINV = 1.5;   // TRANSIT_HIT.minV of server/combat.mjs: a slower vehicle only touches
function transitHit(x, y, z, h, pad = 0.3) {
  for (const b of TX.hits) {
    const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > 20 || Math.abs(dz) > 20) continue;
    const along = dx * b.fx + dz * b.fz, side = dx * b.fz - dz * b.fx;   // side: along (fz, −fx)
    if (Math.abs(along) > b.hl + pad || Math.abs(side) > b.hw + pad || y > b.y + b.h || y + h < b.y + 0.1) continue;
    return { v: b.v, fx: b.fx, fz: b.fz, s: side < 0 ? -1 : 1, k: b.k };
  }
  return null;
}
// small labels over vehicles near the camera
const tagEls = [], TAGV = new THREE.Vector3();
function updateTags() {
  const host = $('tags'); if (!TX.ok || !STATE.started || !$('start').hidden) { for (const e of tagEls) hide(e); updateStopBoard(false); return; }
  updateStopBoard(true);
  const cx = camera.position.x, cz = camera.position.z, near = [];
  for (const v of TX.placed) { const d = Math.hypot(v.x - cx, v.z - cz); if (d < 160) near.push([d, v]); }
  near.sort((a, b) => a[0] - b[0]);
  const w = window.innerWidth, h = window.innerHeight; let k = 0;
  const testWalls = !(P.fly && P.y > 30);
  for (const [d, v] of near) {
    if (k >= 10) break;
    if (testWalls) { // hide the label when a building stands between us and the vehicle
      let hidden = false; const n = Math.floor((d - 8) / 3);
      for (let i = 1; i <= n && !hidden; i++) { const f = i * 3 / d; hidden = inBuilding(cx + (v.x - cx) * f, cz + (v.z - cz) * f); }
      if (hidden) continue;
    }
    TAGV.set(v.x, (v.kind === 0 ? 4.9 : v.kind === 2 ? 5.2 : v.kind === 3 ? 4.3 : 3.7) + terrainH(v.x, v.z) + bridgeY(v.x, v.z, v.dx || 0, v.dz || 0), v.z).project(camera);
    if (TAGV.z > 1 || TAGV.z < -1 || Math.abs(TAGV.x) > 1.05 || Math.abs(TAGV.y) > 1.05) continue;
    let e = tagEls[k];
    if (!e) { e = document.createElement('div'); e.className = 'vtag'; e.innerHTML = '<span class="rt"></span><span></span>'; host.append(e); tagEls[k] = e; }
    const key = v.kind + v.route + v.dest;
    if (e.dataset.key !== key) { e.dataset.key = key; e.firstChild.textContent = v.route; e.firstChild.className = 'rt' + (v.kind === 0 ? ' tram' : v.kind === 2 ? ' train' : v.kind === 3 ? ' coach' : ''); e.lastChild.textContent = '→ ' + v.dest; }
    hide(e, false); e.style.opacity = String(Math.max(0.35, 1 - d / 170));
    e.style.transform = `translate(${((TAGV.x + 1) / 2 * w).toFixed(1)}px, ${((1 - TAGV.y) / 2 * h).toFixed(1)}px) translate(-50%, -100%)`;
    k++;
  }
  for (; k < tagEls.length; k++) hide(tagEls[k]);
}
function setClock(sec, live) { TX.sec = sec; TX.live = live; while (TX.sec >= 86400) { TX.sec -= 86400; TX.day++; } while (TX.sec < 0) { TX.sec += 86400; TX.day--; } TX.scan = 0; }
function drawVehicles(ctx, ox, oz, ppm, w, h, r) {
  if (!TX.ok) return;
  for (const v of TX.placed) {
    const x = w / 2 + (v.x - ox) * ppm, y = h / 2 + (v.z - oz) * ppm; if (x < -5 || y < -5 || x > w + 5 || y > h + 5) continue;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fillStyle = v.kind === 0 ? '#c0262d' : v.kind === 2 ? '#2f7d4f' : v.kind === 3 ? '#e0782b' : '#1d5ca6'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = '#fff'; ctx.stroke();
  }
}

export { CARROAD, TRAMGRID, TX, buildTransit, drawVehicles, rigaNow, setClock, startRoutes, transitHit, updateTags, updateTransit };

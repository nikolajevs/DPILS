import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { ask } from '../core/helpers.js';
import { due, pause, rest } from '../core/pause.js';
import { TOD } from '../render/lighting.js';
import { P } from '../game/player.js';
import { vbGround } from '../world/bridge-vienibas.js';
import { upUnder } from '../world/underpass.js';
import { CARROAD, LINES, inBuilding, matPlain } from '../world/data.js';
import { LINE } from '../world/palette.js';
import { laneRoute, nearOn, routeAt } from './route-match.js';
import { routes } from './route-work.mjs';
import { TRN, buildTrains, updateTrains } from './trains.js';
import { TRAM_LEN, tramModel } from './tram-models.js';
import { AO } from '../landmarks/autoosta.js';
import { BUS, busModel } from './bus-model.js';
import { std } from '../render/materials.js';
import { coverMovers } from '../render/culling.js';
import { addMoverInstances } from '../render/lamp-shadows.js';
import { worldSpace } from '../render/world-space.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { bridgeY, terrainH, vbLift } from '../world/terrain.js';
import { railTop } from '../world/tracks.js';
import { camera, scene } from '../render/renderer.js';
import { GB, SegGrid, box } from '../core/geometry.js';
import { hb } from '../core/util.js';
import { $ } from '../core/env.js';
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
  if (!a || !b || b.day0 !== a.day0) return a ? { ...a, cityStops: a.stops.length } : null;
  const nR = a.routes.length, nS = a.stops.length, nH = a.heads.length, nSh = a.shapes.length, nSv = a.services.length, nP = a.patterns.length;
  return { ...a, cityStops: nS, routes: a.routes.concat(b.routes), stops: a.stops.concat(b.stops), heads: a.heads.concat(b.heads), shapes: a.shapes.concat(b.shapes), services: a.services.concat(b.services),
    patterns: a.patterns.concat(b.patterns.map(p => [p[0] + nR, p[1] + nSh, p[2] + nH, p[3].map(x => x + nS), p[4], p[5], p[6]])), trips: a.trips.concat(b.trips.map(t => [t[0] + nP, t[1], t[2] + nSv])) };
}
const TR = mergeFeeds(window.TRANSIT || null, window.INTERCITY || null);
const DAY0 = Date.UTC(2026, 0, 1) / 864e5;
const TRAMGRID = new SegGrid(20);   // CARROAD: src/world/data.js
const SPEEDS = [1, 10, 60];   // the clock of the live schedule runs at ×1; the faster steps belonged to the removed walk
const TX = { hits: [], solid: [], ok: false, day: 0, sec: 0, si: 0, live: true, scan: 0, resync: 0, shapes: [], pats: [], trips: [], svc: [], dayMin: 0, dayMax: 0, stopRefs: [], act: [], placed: [], trams: 0, buses: 0, glow: [] };
function rigaNow() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Riga', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const g = t => +parts.find(p => p.type === t).value;
  return { day: Date.UTC(g('year'), g('month') - 1, g('day')) / 864e5 - DAY0, sec: g('hour') * 3600 + g('minute') * 60 + g('second') };
}
// outside the published period, use the same weekday inside it
function effDay(d) { if (d > TX.dayMax) d -= Math.ceil((d - TX.dayMax) / 7) * 7; if (d < TX.dayMin) d += Math.ceil((TX.dayMin - d) / 7) * 7; return d; }
const svcOn = (s, d) => TX.svc[s].has(effDay(d));

function prepTransit() {
  TX.shapes = TR.shapes.map(enc => {
    const n = enc.length >> 1, pts = new Float32Array(n * 2), cum = new Float32Array(n); let x = 0, z = 0, L = 0;
    for (let i = 0; i < n; i++) { x += enc[2 * i]; z += enc[2 * i + 1]; pts[2 * i] = x / 10; pts[2 * i + 1] = z / 10; if (i) L += Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]); cum[i] = L; }
    return { pts, cum, len: L };
  });
  TX.svc = TR.services.map(a => new Set(a)); let mn = 1e9, mx = -1e9;
  for (const a of TR.services) for (const d of a) { if (d < mn) mn = d; if (d > mx) mx = d; }
  TX.dayMin = mn; TX.dayMax = mx;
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
const destOf = p => p.coach ? TR.heads[p.head] : TR.stops[p.stops[p.stops.length - 1]][0];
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
  prepTransit();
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
/* vehicle models, front towards +z; "glow" holds lit windows and lamps. The model's index: 0 the tram 71-623, 1 the
   city bus (the solo Scania Citywide, bus-model.js), 2 a coach, 3 the tram RVZ-6 (tram-models.js), 4 and 5 the front
   and the back section of the articulated city bus; each is drawn at its own length */
const MODEL_LEN = [TRAM_LEN.t623, 12, 12.4, TRAM_LEN.rvz, BUS.artF.len, BUS.artB.len];
const MODEL_HW = [1.25, 1.27, 1.27, 1.3, 1.27, 1.27];   // their half-widths (the hit boxes below)
const BUS_OF = { 1: BUS.solo, 4: BUS.artF, 5: BUS.artB };
// the articulated buses: about a third of the city's runs, the same run always (the timetable names no vehicle)
const isArtic = t => (t.id * 2654435761 >>> 0) % 100 < 32;
function vehicleModel(kind) {
  if (kind === 0 || kind === 3) { const [b, g] = tramModel(kind ? 'rvz' : 't623'); return [b.mesh(matPlain).geometry, g.mesh(matPlain).geometry]; }
  if (BUS_OF[kind]) { const [body, glow] = busModel(BUS_OF[kind]); return [body.mesh(matPlain).geometry, glow.mesh(matPlain).geometry]; }
  const body = new GB(false), glow = new GB(false);
  const WARM = hb('#d9b27c'), WHITE = hb('#fffaf0'), REDL = hb('#ff2a18'), AMBER = hb('#ffb422'), BLACK = hb('#1c1c1c');
  const L = MODEL_LEN[kind] / 2, W = MODEL_HW[kind];
  if (kind === 2) {   // a coach: high floor, tinted windows all along, a coloured band, the luggage lockers below, one door at the front
    const SILVER = hb('#dfe3e6'), BAND = hb('#e0782b'), LOCK = hb('#b9bec2'), GREY = hb('#9aa0a4');
    box(body, 0, 0, 0, 1, L, W, 0.35, 1.45, SILVER);
    for (const z of [-3.2, -0.6, 2.0]) box(body, 0, z, 0, 1, 1.15, W + 0.006, 0.45, 1.35, LOCK);   // locker doors
    box(body, 0, 0, 0, 1, L + 0.004, W + 0.004, 1.45, 1.62, BAND);
    box(body, 0, 0, 0, 1, L - 0.02, W - 0.01, 1.62, 2.95, hb('#1f272e')); box(body, 0, 0, 0, 1, L, W, 2.95, 3.55, SILVER);
    for (const z of [-4.9, -3.0, -1.1, 0.8, 2.7]) box(body, 0, z, 0, 1, 0.08, W + 0.006, 1.62, 2.95, SILVER);
    box(body, -W - 0.004, L - 1.35, 0, 1, 0.55, 0.01, 0.4, 2.9, GREY);   // the door (on the right, towards the kerb)
    box(body, 0, -0.5, 0, 1, 3.2, 0.95, 3.55, 3.75, GREY);
    for (const z of [3.9, -3.0]) box(body, 0, z, 0, 1, 0.6, 1.3, 0.0, 1.0, BLACK);
    for (let k = -5; k < 4; k++) box(glow, 0, k * 0.95 + 0.5, 0, 1, 0.42, W + 0.012, 1.75, 2.85, WARM, false);
    box(glow, 0, L + 0.012, 0, 1, 0.012, W - 0.12, 1.55, 3.1, WARM, false);
    for (const x of [-0.95, 0.95]) { box(glow, x, L + 0.025, 0, 1, 0.012, 0.18, 0.6, 0.75, WHITE, false); box(glow, x, -L - 0.025, 0, 1, 0.012, 0.1, 0.6, 1.4, REDL, false); }
    box(glow, 0, L + 0.03, 0, 1, 0.012, 0.95, 3.15, 3.45, AMBER, false);
  }
  return [body.mesh(matPlain).geometry, glow.mesh(matPlain).geometry];
}
function shadowBlobTex() {
  const cv = mkCanvas(64, 128), g = cv.getContext('2d');
  for (let i = 0; i < 12; i++) { const k = i / 12; g.fillStyle = `rgba(0,0,0,${0.09})`; g.beginPath(); g.roundRect ? g.roundRect(4 + k * 10, 4 + k * 12, 56 - k * 20, 120 - k * 24, 14) : g.rect(4 + k * 10, 4 + k * 12, 56 - k * 20, 120 - k * 24); g.fill(); }
  return toTex(cv, false, false);
}
const VCAP = [48, 140, 40, 64, 60, 60];
async function buildTransit() {
  if (!TR) return 0;
  if (!finding) startRoutes();
  await rest(); const t0 = performance.now(); await buildRoutes(); await rest(); TX.routeMs = performance.now() - t0;
  // placed in true world coordinates, rigid: lifted per vertex by the terrain, a bus bent over every step of the ground
  // under it (at the north end of Vienības tilts the street under the deck lies 5 m below it). std's own hook keeps its
  // key and compile step, so the lift is switched off here by hand (else it was added twice: the buses flew)
  const bodyMat = worldSpace(std({ vertexColors: true, roughness: 0.4, metalness: 0.15 }, 'vehicle'));
  { const bc = bodyMat.onBeforeCompile, off = { value: new THREE.Vector4(0, 0, 0, 0) }; bodyMat.onBeforeCompile = (s, r) => { bc(s, r); s.uniforms.uTerrA = off; }; bodyMat.customProgramCacheKey = () => 'vehicle-rigid'; }
  const glowMat = worldSpace(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.15, 1.15, 1.15), toneMapped: true }));
  const blobMat = new THREE.MeshBasicMaterial({ map: shadowBlobTex(), color: 0x000000, transparent: true, depthWrite: false, opacity: 0.7 });
  const blobGeo = new THREE.PlaneGeometry(1, 1); blobGeo.rotateX(-Math.PI / 2);
  TX.mesh = [0, 1, 2, 3, 4, 5].map(kind => {
    const [bg, gg] = vehicleModel(kind);
    const b = new THREE.InstancedMesh(bg, bodyMat, VCAP[kind]), g = new THREE.InstancedMesh(gg, glowMat, VCAP[kind]), s = new THREE.InstancedMesh(blobGeo, blobMat, VCAP[kind]);
    for (const m of [b, g, s]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.userData.noProbe = true; scene.add(m); }
    for (const m of [b, g, s]) coverMovers(m, 9, -1, 7);   // drawn when one of them is in view (src/render/culling.js)
    b.receiveShadow = true; s.renderOrder = 3; TX.glow.push(g);
    addMoverInstances(b, 24, 9);   // the ones near the eye cast shadows from the sun and the lamps (src/render/lamp-shadows.js)
    return { b, g, s };
  });
  await rest(); TX.trainTrips = buildTrains(); TX.glow.push(...TRN.glow);   // the passenger trains through the station (trains.js)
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
const T623 = [[0, MODEL_LEN[0], 0]], RVZ1 = [[3, MODEL_LEN[3], 0]], RVZ2 = [[3, MODEL_LEN[3], 0.7], [3, MODEL_LEN[3], 0]], SOLO = [[1, 12, 0]], COACH = [[2, 12.4, 0]], ARTIC = [[4, BUS.artF.len, BUS.artB.bellows], [5, BUS.artB.len, 0]];
const PA = [0, 0, 0, 0], PB2 = [0, 0, 0, 0], MX = new THREE.Matrix4(), QY = new THREE.Quaternion(), VUP = new THREE.Vector3(0, 1, 0), VP = new THREE.Vector3(), VS = new THREE.Vector3(), VE = new THREE.Euler();
function updateTransit(dt) {
  if (!TX.ok) return;
  const sp = SPEEDS[TX.si];
  TX.sec += dt * sp;
  if (TX.live && (TX.resync -= dt) <= 0) { TX.resync = 20; const n = rigaNow(); TX.day = n.day; TX.sec = n.sec; }
  while (TX.sec >= 86400) { TX.sec -= 86400; TX.day++; } while (TX.sec < 0) { TX.sec += 86400; TX.day--; }
  if ((TX.scan -= dt * Math.max(1, sp / 10)) <= 0) { TX.scan = 0.5; scanActive(); }
  const cnt = [0, 0, 0, 0, 0, 0], placed = [], hits = TX.hits, solid = TX.solid; hits.length = 0; solid.length = 0;
  for (const a of TX.act) {
    const t = a.t, p = TX.pats[t.p], kind = p.kind ? (p.coach ? 2 : 1) : 0, R = TX.routes[p.shape];
    const rel = TX.sec + a.off - t.start, s = tripAlong(t, rel), v = (tripAlong(t, rel + 0.25) - s) * 4 * sp;   // its speed, m/s of the eye's time
    /* its sections, front first: [model, length, the gap to the next]. A tram: an RVZ-6, alone or a pair (3 runs in 10),
       else a 71-623; a city bus: the articulated one (its back section starts behind the bellows, which stand out ahead
       of its model) or the solo */
    const rvz = kind === 0 && t.id % 20 < 6;
    const secs = kind === 0 ? (rvz ? (t.id % 20 < 4 ? RVZ2 : RVZ1) : T623) : kind === 1 ? (isArtic(t) ? ARTIC : SOLO) : COACH;
    let front = s, first = true;
    for (const [mi, L, gap] of secs) {
      if (cnt[mi] >= VCAP[mi]) break;
      const M = TX.mesh[mi];
      routeAt(R, front - 0.3, PA); routeAt(R, front - L + 0.3, PB2);   // the two bogies on the same line
      const cx = (PA[0] + PB2[0]) / 2, cz = (PA[1] + PB2[1]) / 2, yaw = Math.atan2(PA[0] - PB2[0], PA[1] - PB2[1]);
      // over a bridge the deck stands above the ground under it: up Vienības tilts nose up or down
      const hdx = PA[0] - PB2[0], hdz = PA[1] - PB2[1], lift = (x, z) => (upUnder(x, z, hdx, hdz) ? 0 : vbGround(x, z) + vbLift(x, z)) + bridgeY(x, z, hdx, hdz), ya = lift(PA[0], PA[1]), yb = lift(PB2[0], PB2[1]), gy = (ya + yb) / 2;
      const up = (x, z) => kind ? 0 : railTop(x, z, 9);   // a tram stands on the heads of its rails (src/world/tracks.js)
      const wa = terrainH(PA[0], PA[1]) + ya + up(PA[0], PA[1]), wb = terrainH(PB2[0], PB2[1]) + yb + up(PB2[0], PB2[1]);   // the bogies in world heights: the body rigid between them
      QY.setFromEuler(VE.set(-Math.atan2(wa - wb, L), yaw, 0, 'YXZ'));
      MX.compose(VP.set(cx, (wa + wb) / 2, cz), QY, VS.set(1, 1, L / MODEL_LEN[mi])); M.b.setMatrixAt(cnt[mi], MX); M.g.setMatrixAt(cnt[mi], MX);
      QY.setFromAxisAngle(VUP, yaw);
      MX.compose(VP.set(cx, gy + 0.035, cz), QY, VS.set(3.6, 1, L + 1.6)); M.s.setMatrixAt(cnt[mi], MX);
      if (first) placed.push({ x: cx, z: cz, kind: kind === 2 ? 3 : kind, route: TR.routes[p.route][0], dest: destOf(p), dx: hdx, dz: hdz });
      const hl = Math.hypot(hdx, hdz) || 1, box = { x: cx, y: terrainH(cx, cz) + gy, z: cz, fx: hdx / hl, fz: hdz / hl, hl: L / 2, hw: MODEL_HW[mi], h: kind === 2 ? 3.6 : 3.3, v, k: kind ? 1 : 0 };
      solid.push(box); if (v > HIT_MINV) hits.push(box);   // solid: every section, standing too — the players' cars meet it (carCollide)
      cnt[mi]++; front -= L + gap; first = false;
    }
  }
  for (const mi of [0, 1, 2, 3, 4, 5]) { const M = TX.mesh[mi]; for (const m of [M.b, M.g, M.s]) { m.count = cnt[mi]; m.instanceMatrix.needsUpdate = true; } }
  TX.trainsOn = updateTrains(TX.sec, TX.day, placed, hits, sp, solid);
  TX.placed = placed;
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
  const host = $('tags'); if (!TX.ok || !STATE.started || !$('start').hidden) { for (const e of tagEls) e.hidden = true; updateStopBoard(false); return; }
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
    e.hidden = false; e.style.opacity = String(Math.max(0.35, 1 - d / 170));
    e.style.transform = `translate(${((TAGV.x + 1) / 2 * w).toFixed(1)}px, ${((1 - TAGV.y) / 2 * h).toFixed(1)}px) translate(-50%, -100%)`;
    k++;
  }
  for (; k < tagEls.length; k++) tagEls[k].hidden = true;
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

/* The road swarm, the part that runs inside the page (tools/road-swarm.mjs loads the city in a headless browser and drives
   this module). It looks for what a driver would curse: a bump, a wall or a kerb that is not seen, a place where the
   car shakes, is thrown up, or is turned off its way. Everything is asked of the game's own code: driveStep of
   server/vehicles.mjs with carEnv of src/game/vehicles.js (the rendered asphalt, the kerbs, the walls, the poles, the
   houses). Four passes:
   1. graph — the net of the carriageways (CARROAD, the classes 0–4 of src/world/streets.js): dead ends and islands;
   2. feel  — a finger along every carriageway, 10 cm a step, in lines FEEL m apart across its whole width: every step
      of the ground under a tyre, every climb too steep;
   3. squeeze — a car stood on every carriageway each 2 m, side by side from kerb to kerb: everything that pushes it out;
   4. drive — many cars drive every street both ways, at a walk, at the speed of the town and fast, and each judges
      by its senses (tools/road-swarm-sense.mjs: a twin of the car on an ideal road) what the city did to it. A car goes
      where its speed has not been yet, until REACH of the streets have been driven.
   Then replay — the places found are driven again on purpose, by four cars at four speeds both ways: what comes
   back every time is a fault of the road, what does not was the car's own.
   The cars are ghosts: not in VEH, so they meet neither each other nor the player. */
import * as THREE from 'three';
import { CAR_SPEC, toLocal, toWorld } from '../server/vehicles.mjs';
import { wallBottom, wallTop } from '../src/buildings/roofs.js';
import { carEnv as envOf } from '../src/game/vehicles.js';
import { frame } from '../src/game/loop.js';
import { trunksNear } from '../src/game/solids.js';
import { beyond } from '../src/landmarks/border-plan.mjs';
import { TX } from '../src/transit/transit.js';
import { CARROAD, COL, LINES, POLE_DOWN, POLE_TAG, buildingAt, inBuilding, inWater, onCarriage } from '../src/world/data.js';
import { lazyLeft } from '../src/landmarks/lazy-tiles.js';
import { renderer, scene, camera } from '../src/render/renderer.js';
import { roadHeightAt } from '../src/world/road-surface.js';
import { rigasArchRoadLift } from '../src/world/rigas-arch.js';
import { BRIDGES, BRSEG, bridgeY, terrainH, vbLift, walkLift } from '../src/world/terrain.js';
import { upUnder } from '../src/world/underpass.js';
import { walkH } from '../src/world/walkgrid.js';

// with the same ?query as this module: the tool loads a changed swarm into a city that stands already
const { Sense, steerAlong } = await import('./road-swarm-sense.mjs' + new URL(import.meta.url).search);

const DT = 1 / 30, EDGE = 70, CELL = 12;
// the posts of the quarantine and its fence across every road out of the city (src/landmarks/border.js) are meant to stop a car
let AREA = null;   // [x, z, r]: only the streets there
const inside = (x, z) => (!AREA || Math.hypot(x - AREA[0], z - AREA[1]) < (AREA[2] || 150)) && beyond(x, z) < -EDGE;
let carEnv, asphalt;   // the env of src/game/vehicles.js, taken once the city is built; the asphalt under a point

// what each kind of finding means, by severity (the report sorts by it)
export const KINDS = {
  nan: [0, 'физика машины дала NaN'],
  fall: [1, 'машина провалилась сквозь дорогу'],
  house: [2, 'дом на проезжей части'],
  wall: [3, 'стена или предмет на проезжей части'],
  pole: [3.5, 'столб на проезжей части'],
  stuck: [4, 'машина застряла: газ есть, хода нет'],
  jolt: [5, 'машину переносит рывком'],
  roll: [6, 'машина переворачивается'],
  launch: [7, 'машину подбрасывает'],
  swerve: [8, 'машину уводит с её пути'],
  brake: [9, 'машина теряет скорость ни обо что'],
  shake: [10, 'тряска'],
  step: [11, 'ступенька под колесом'],
  steep: [12, 'слишком крутой уклон'],
  water: [13, 'вода на проезжей части'],
  offroad: [14, 'машина не удержалась на дороге'],
  deadend: [15, 'главная улица обрывается'],
  island: [16, 'кусок улицы не связан с остальными'],
};

let rnd = Math.random;
function seed(s) { let a = s >>> 0; rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const kmh = v => Math.round(Math.abs(v) * 3.6);

/* ---------- the findings: one of a kind in a cell of the map ---------- */
let found = new Map();
function note(kind, x, z, val = 0, info = '', car = null, y = null) {
  if (!inside(x, z)) return null;
  const k = kind + ':' + Math.floor(x / CELL) + ':' + Math.floor(z / CELL);
  let f = found.get(k);
  if (!f) found.set(k, f = { kind, x, z, y, n: 0, by: 0, cars: [], worst: 0, info, slowest: Infinity });
  f.n++;
  if (car) { f.by |= 1 << car.pace; const sp = Math.hypot(car.c.v || 0, car.c.vl || 0); f.slowest = Math.min(f.slowest, sp); if (!f.cars.includes(car.id)) f.cars.push(car.id); }
  if (Math.abs(val) > Math.abs(f.worst)) { f.worst = val; f.x = x; f.z = z; f.y = y; f.info = info; f.yaw = car?.c.yaw; }
  return f;
}

/* ---------- 1. the net ---------- */
const G = { nodes: [], adj: [], key: new Map(), cls: [], edge: new Map() };
const eKey = (a, b) => a * 1048576 + b;
function node(x, z) {
  const k = Math.round(x * 2) + ',' + Math.round(z * 2); let i = G.key.get(k);
  if (i === undefined) { i = G.nodes.length; G.key.set(k, i); G.nodes.push([x, z]); G.adj.push([]); G.cls.push(9); }
  return i;
}
/* the level a road lies on here: the deck of a bridge for a road that the map carries over it (DECK, by the number of the
   segment in CARROAD), the ground for every other, whatever crosses over it */
let DECK = new Uint8Array(0);
// a deck that runs on the way of the road: the overpass of 18. novembra iela is longer than the bridge of the map
function alongDeck(x, z, dx, dz) {
  let on = false; const l = Math.hypot(dx, dz), S = BRSEG.s;
  if (l) BRSEG.near(x, z, 16, (id, d) => { const o = id * 6, B = BRIDGES[S[o + 4]], ex = S[o + 2] - S[o], ez = S[o + 3] - S[o + 1]; if (d < (B.hws ? B.hws[S[o + 5]] : B.hw) && Math.abs(ex * dx + ez * dz) > 0.93 * l * Math.hypot(ex, ez)) on = true; });
  return on;
}
function levelOf(x, z, dx = 0, dz = 0, deck = false) {
  if (deck || alongDeck(x, z, dx, dz)) return carEnv.ground(x, z, walkLift(x, z, null));   // asked without a height to stand at, the ground is the top of the bridge
  const t = terrainH(x, z), up = rigasArchRoadLift(x, z, dx, dz, null) !== null ? bridgeY(x, z, dx, dz) : 0, vb = vbLift(x, z);
  return carEnv.ground(x, z, up > 0.5 ? t + up : vb > 1 && !upUnder(x, z, dx, dz) ? t + vb : t + 0.5);
}
function findDecks() {
  const s = CARROAD.s; DECK = new Uint8Array(s.length / 6);
  for (const { cls, bridge, pts } of LINES) if (bridge && cls <= 4) for (let i = 0; i + 3 < pts.length; i += 2) {
    const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], l = Math.hypot(dx, dz) || 1;
    for (let d = Math.min(1, l / 2); d < l; d += 3) CARROAD.near(pts[i] + dx * d / l, pts[i + 1] + dz * d / l, 4, id => { const o = id * 6, ex = s[o + 2] - s[o], ez = s[o + 3] - s[o + 1]; if (Math.abs(ex * dx + ez * dz) > 0.97 * l * Math.hypot(ex, ez)) DECK[id] = 1; });
  }
}
function buildGraph() {
  const s = CARROAD.s; G.nodes = []; G.adj = []; G.key.clear(); G.cls = []; G.edge.clear();
  findDecks();
  const join = (a, b, hw, cls, deck) => {
    if (a === b) return;
    if (!G.adj[a].includes(b)) { G.adj[a].push(b); G.adj[b].push(a); }
    const e = G.edge.get(eKey(a, b)); if (!e || e.hw < hw) { const v = { hw, cls, deck: !!deck, len: Math.hypot(G.nodes[a][0] - G.nodes[b][0], G.nodes[a][1] - G.nodes[b][1]) }; G.edge.set(eKey(a, b), v); G.edge.set(eKey(b, a), v); }
  };
  for (let o = 0; o < s.length; o += 6) {
    const a = node(s[o], s[o + 1]), b = node(s[o + 2], s[o + 3]); G.cls[a] = Math.min(G.cls[a], s[o + 5]); G.cls[b] = Math.min(G.cls[b], s[o + 5]);
    join(a, b, s[o + 4], s[o + 5], DECK[o / 6]);
  }
  /* the junctions the data do not share a node at: an end of a street on the side of another (a T) or a metre from its
     end. Such an end is joined to the nearer end of the segment it touches, not across a level */
  const hOf = i => levelOf(...G.nodes[i]);
  for (let i = 0, n = G.nodes.length; i < n; i++) {
    if (G.adj[i].length !== 1) continue; const [x, z] = G.nodes[i];
    CARROAD.near(x, z, 6, (id, d) => {
      if (d > s[id * 6 + 4] + 2) return; const o = id * 6, a = G.key.get(Math.round(s[o] * 2) + ',' + Math.round(s[o + 1] * 2)), b = G.key.get(Math.round(s[o + 2] * 2) + ',' + Math.round(s[o + 3] * 2));
      if (a === i || b === i || G.adj[i].includes(a) && G.adj[i].includes(b)) return;
      const t = Math.hypot(s[o] - x, s[o + 1] - z) < Math.hypot(s[o + 2] - x, s[o + 3] - z) ? a : b;
      if (Math.abs(hOf(i) - hOf(t)) < 1) join(i, t, s[o + 4], s[o + 5]);
    });
  }
  // the islands: all the pieces of the net but the largest, with their length
  const comp = new Int32Array(G.nodes.length).fill(-1), sizes = [];
  for (let i = 0; i < G.nodes.length; i++) {
    if (comp[i] >= 0) continue; const id = sizes.length, st = [i]; comp[i] = id; let len = 0;
    while (st.length) { const u = st.pop(); for (const v of G.adj[u]) { len += G.edge.get(eKey(u, v)).len / 2; if (comp[v] < 0) { comp[v] = id; st.push(v); } } }
    sizes.push({ len, at: i });
  }
  const main = sizes.reduce((m, c, i) => c.len > sizes[m].len ? i : m, 0);
  sizes.forEach((c, i) => { if (i !== main && c.len > 40) { const [x, z] = G.nodes[c.at]; note('island', x, z, c.len, `кусок ${c.len.toFixed(0)} м не связан с сетью`); } });
  let edge = 0; for (const [x, z] of G.nodes) edge = Math.max(edge, Math.abs(x), Math.abs(z));
  for (let i = 0; i < G.nodes.length; i++) if (G.adj[i].length === 1 && G.cls[i] <= 2) {   // a residential or service street ends in a yard by nature
    const [x, z] = G.nodes[i]; if (Math.abs(x) > edge - 150 || Math.abs(z) > edge - 150) continue;
    note('deadend', x, z, 1, KINDS.deadend[1]);
  }
  let all = 0; for (const e of G.edge.values()) all += e.len / 2;
  return { nodes: G.nodes.length, km: +(all / 1000).toFixed(1), islands: sizes.length - 1 };
}

/* ---------- what stands or changes at a place ---------- */
// the thing of the collision grid nearest to a point, as the car meets it: its kind, its height over the road
function whatAt(x, z, y) {
  let best = null; COL.near(x, z, 1.2, (id, d, px, pz) => {
    const o = id * 6, tg = COL.s[o + 5]; if (tg === POLE_DOWN || wallTop(id) <= y + 0.1 || wallBottom(id) >= y + 1.9) return;
    const e = d - COL.s[o + 4]; if (!best || e < best.e) best = { e, id, tg, px, pz };
  });
  let trunk = null; trunksNear(x, z, 1.5, (tx, tz, r) => { const e = Math.hypot(tx - x, tz - z) - r; if (!trunk || e < trunk.e) trunk = { e, tx, tz, r }; });
  const b = buildingAt(x, z);
  if (b && (!best || best.e > 0.3)) return { what: 'дом', text: `дом ${b.id ?? ''}`.trim() };
  if (trunk && (!best || trunk.e < best.e)) return { what: 'дерево', text: `ствол дерева ${trunk.r.toFixed(2)} м у ${trunk.tx.toFixed(1)}, ${trunk.tz.toFixed(1)}` };
  if (!best) return { what: 'ничего', text: 'рядом нет ни стены, ни дерева' };
  const o = best.id * 6, s = COL.s, L = Math.hypot(s[o + 2] - s[o], s[o + 3] - s[o + 1]), top = wallTop(best.id) - y, low = wallBottom(best.id) - y;
  return { what: best.tg === POLE_TAG ? 'столб' : 'стена', id: best.id, tag: best.tg, seg: [s[o], s[o + 1], s[o + 2], s[o + 3]].map(v => +v.toFixed(2)), r: s[o + 4], top: Number.isFinite(top) ? +top.toFixed(2) : null, low: Number.isFinite(low) ? +low.toFixed(2) : null,
    text: `${best.tg === POLE_TAG ? 'столб' : 'стена'} №${best.id}${best.tg ? ` (вид ${best.tg})` : ''}, ${L < 0.05 ? 'точка' : L.toFixed(1) + ' м'}, верх ${Number.isFinite(top) ? top.toFixed(1) + ' м' : 'без предела'}${Number.isFinite(low) ? `, низ ${low.toFixed(1)} м` : ''}` };
}
/* what a standing car stands in: the piece of wall or the trunk nearest to the middle of its body among those that reach
   the body, as [x, z, the way from it to the car]. The point of the push is a mean of all that met the body and may lie far
   from any wall; the look for the unseen ones (seen) has to be aimed at the thing itself */
function aimOf(c, y) {
  const S = CAR_SPEC[c.kind]; let best = null;
  const put = (x, z, r) => { const [l, t] = toLocal(c, x, z), off = Math.hypot(Math.max(S.x0 - l, 0, l - S.x1), Math.max(0, Math.abs(t) - S.hw)) - r; if (off > 0.12) return; const d = Math.hypot(Math.max(0, Math.abs(l) - 1.5), t); if (!best || d < best.d) best = { d, x, z }; };
  COL.near(c.x, c.z, 3.2, id => { const o = id * 6, s = COL.s, tg = s[o + 5]; if (tg === POLE_DOWN || tg === POLE_TAG || wallTop(id) <= y + 0.2 || wallBottom(id) >= y + 1.5) return;
    const dx = s[o + 2] - s[o], dz = s[o + 3] - s[o + 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2)); for (let i = 0; i <= n; i++) put(s[o] + dx * i / n, s[o + 1] + dz * i / n, s[o + 4]); });
  trunksNear(c.x, c.z, 3, (x, z, r) => put(x, z, r));
  if (!best) return null; const l = Math.hypot(c.x - best.x, c.z - best.z); if (l < 0.05) return null;
  return [best.x, best.z, (c.x - best.x) / l, (c.z - best.z) / l].map(v => +v.toFixed(3));
}
// the layers of the ground under a wheel: which of them jumps between two points
function layers(x, z, y) { const t = terrainH(x, z), a = roadHeightAt(x, z, walkLift(x, z, y)); return { земля: t, асфальт: a === null ? null : a - t, мост: bridgeY(x, z, 0, 0, y), тротуар: walkH(x, z), рельс: carEnv.rail(x, z, a ?? walkLift(x, z, y)), 'земля города': walkLift(x, z, y) - t - bridgeY(x, z, 0, 0, y) - walkH(x, z) }; }
function whyStep(x0, z0, x1, z1, y) {
  const a = layers(x0, z0, y), b = layers(x1, z1, y); let best = '', most = 0.03;
  for (const k of ['тротуар', 'рельс', 'мост', 'земля города', 'земля']) { const d = Math.abs((b[k] || 0) - (a[k] || 0)); if (d > most) { most = d; best = k; } }
  if (best) return best;
  if ((a.асфальт === null) !== (b.асфальт === null)) return a.асфальт === null ? 'край асфальта: начинается' : 'край асфальта: кончается';
  return Math.abs((b.асфальт || 0) - (a.асфальт || 0)) > 0.015 ? 'асфальт' : 'не ясно';
}
/* why a car felt something here: the worst step of the ground under its wheels within four metres of the place, along the
   way it went (yaw) */
function because(x, z, y, yaw) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw); let best = null;
  for (const t of [-0.75, 0.75]) { let px = null, pz, ph = y; for (let l = -4; l <= 4; l += 0.1) {
    const wx = x + fx * l - fz * t, wz = z + fz * l + fx * t, h = carEnv.ground(wx, wz, ph);
    if (px !== null && Math.abs(h - ph) > 0.035 && (!best || Math.abs(h - ph) > Math.abs(best.d))) best = { d: h - ph, x: wx, z: wz, why: [px, pz, wx, wz, ph] }; px = wx; pz = wz; ph = h; } }
  return best && { step: +best.d.toFixed(3), x: +best.x.toFixed(1), z: +best.z.toFixed(1), what: whyStep(...best.why) };
}

/* ---------- 2. the finger along the road ---------- */
const FEEL = 0.1;
export function feel(from = 0, count = Infinity, across = 1.2) {
  const s = CARROAD.s, end = Math.min(s.length / 6, from + count); let pts = 0;
  for (let id = from; id < end; id++) {
    const o = id * 6, x1 = s[o], z1 = s[o + 1], L = Math.hypot(s[o + 2] - x1, s[o + 3] - z1); if (L < 0.3) continue;
    const dx = (s[o + 2] - x1) / L, dz = (s[o + 3] - z1) / L; if (!inside(x1, z1)) continue;
    const half = Math.max(0, s[o + 4] - 0.5), lines = Math.max(1, Math.round(2 * half / across)), n = Math.max(2, Math.round(L / FEEL)), st = L / n;
    const y0 = levelOf(x1 + dx * 0.05, z1 + dz * 0.05, dx, dz, DECK[id]);
    for (let q = 0; q <= lines; q++) {
      const t = -half + 2 * half * q / lines, ox = x1 - dz * t, oz = z1 + dx * t; let p2 = null, p1 = null, prev = y0, was = null, wasAt = 0;
      for (let i = 0; i <= n; i++) {
        const x = ox + dx * st * i, z = oz + dz * st * i, h = carEnv.ground(x, z, prev); pts++;
        if (!asphalt(x, z, h) || inBuilding(x, z)) { p1 = p2 = was = null; prev = h; continue; }   // a house on the road is the business of squeeze
        if (p1 !== null && p2 !== null) {
          // a step: more than the slope before it goes on to
          const d = h - p1, slope = clamp(p1 - p2, -0.03, 0.03); if (Math.abs(d - slope) > 0.04) { note('step', x, z, d - slope, `ступенька ${(100 * (d - slope)).toFixed(0)} см (${whyStep(x - dx * st, z - dz * st, x, z, p1)})`, null, h); was = null; }
        }
        if (was === null) { was = h; wasAt = i; } else if ((i - wasAt) * st >= 2) { const g = Math.abs(h - was) / ((i - wasAt) * st); if (g > 0.2) note('steep', x, z, g, `уклон ${Math.round(100 * g)} %`, null, h); was = h; wasAt = i; }
        p2 = p1; p1 = prev = h;
      }
    }
    for (const t of [-half, 0, half]) for (let d = 0; d <= L; d += 3) { const x = x1 + dx * d - dz * t, z = z1 + dz * d + dx * t; if (inWater(x, z) && !DECK[id] && asphalt(x, z, levelOf(x, z, dx, dz)) && levelOf(x, z, dx, dz) < terrainH(x, z) - 0.1) note('water', x, z, 1, KINDS.water[1]); }
  }
  return { at: end, of: s.length / 6, pts };
}

/* ---------- 3. a car stood from kerb to kerb ---------- */
export function squeeze(from = 0, count = Infinity, step = 2) {
  const s = CARROAD.s, end = Math.min(s.length / 6, from + count), kind = 'car_gaz24', S = CAR_SPEC[kind]; let pts = 0; quiet();   // the widest of the garage
  for (let id = from; id < end; id++) {
    const o = id * 6, x1 = s[o], z1 = s[o + 1], L = Math.hypot(s[o + 2] - x1, s[o + 3] - z1); if (L < 0.3) continue;
    const dx = (s[o + 2] - x1) / L, dz = (s[o + 3] - z1) / L, yaw = Math.atan2(-dx, -dz), most = Math.max(0, s[o + 4] - S.hw - 0.15), side = Math.max(0, Math.ceil(2 * most / 0.9)), n = Math.max(1, Math.round(L / step));
    for (let i = 0; i <= n; i++) for (let q = 0; q <= side; q++) {
      const t = side ? -most + 2 * most * q / side : 0, x = x1 + dx * L * i / n - dz * t, z = z1 + dz * L * i / n + dx * t; if (!inside(x, z)) continue;
      {
        const y = levelOf(x, z, dx, dz, DECK[id]), c = { kind, x, z, y, yaw, v: 0, vl: 0, r: 0, pitch: 0, roll: 0 }; pts++;
        // the whole car on the asphalt, or its corner is over a kerb by the bend of the street
        if (![[S.x1, -S.hw], [S.x1, S.hw], [S.x0, -S.hw], [S.x0, S.hw]].every(([a, b]) => { const [wx, wz] = toWorld(c, a, b); return asphalt(wx, wz, y); })) continue;
        if (carEnv.blocked(c)) { const w = whatAt(x, z, y); note(w.what === 'дерево' ? 'wall' : 'house', x, z, 1, w.what === 'ничего' ? 'здание не пускает стоящую машину' : w.text, null, y); continue; }
        const aim = aimOf(c, y), p = carEnv.collide(c); if (!p) continue;
        const m = Math.hypot(p[0], p[1]), px = p[2] ?? x, pz = p[3] ?? z; if (m < 0.05 || !asphalt(px, pz, y)) continue;
        const f = note('wall', px, pz, m, `сдвигает стоящую машину на ${(100 * m).toFixed(0)} см`, null, y); if (f && f.worst === m) { f.push = [+p[0].toFixed(3), +p[1].toFixed(3)]; f.aim = aim; }
      }
    }
  }
  if (from === 0) for (let id = 0, c = COL.s; id < c.length / 6; id++) {   // the poles: a car knocks them down, so they push nobody; more than a hand inside the kerb
    if (c[id * 6 + 5] !== POLE_TAG) continue; const x = c[id * 6], z = c[id * 6 + 1]; if (!onCarriage(x, z, -0.3)) continue;
    let in_ = 0; CARROAD.near(x, z, 16, (k, d) => { in_ = Math.max(in_, s[k * 6 + 4] - d); }); const y = levelOf(x, z); if (asphalt(x, z, y)) note('pole', x, z, in_, `в ${in_.toFixed(1)} м от края, высота ${(wallTop(id) - y).toFixed(1)} м`, null, y);
  }
  return { at: end, of: s.length / 6, pts };
}

/* ---------- 4. the drive ---------- */
const PACE = [12, 27];   // m/s: 43 and 97 km/h — what a car wants on a straight
const S = { cars: [], t: 0, steps: 0, ms: 0, cellMs: new Map(), seen: PACE.map(() => new Map()), left: PACE.map(() => []), all: 0, got: [] };
const quiet = () => { TX.solid.length = 0; };   // the trams and the buses of the page stand somewhere by chance: not a fault of a road
const RESET = ['v', 'vl', 'r', 'ws', 'wd', 'steer', 'key', 'pitch', 'roll', 'vy', 'pitchRate', 'rollRate', 'ax', 'ay', 'slip', 'spin', 'spinR', 'shiftT', 'dq', 'bc', 'wy', 'loads', 'air', 'gear', 'brakePedal', 'wheelSpin', 'brakeRim', 'brakeSlip', 'clutch', 'tumble', 'over', 'rest', 'up', 'rollW', 'kerbDrop', 'held', 'rev', 'shaft', 'shaftV', 'gas', 'rpm', 'stood', 'calm', 'wear', 'dmg'];
function place(c, x, z, yaw, v, deck) { for (const k of RESET) delete c[k]; c.x = x; c.z = z; c.yaw = yaw; c.y = levelOf(x, z, -Math.sin(yaw), -Math.cos(yaw), deck); c.v = v || 0; if (v) { const g = CAR_SPEC[c.kind]; c.gear = Math.min(g.gears.length - 1, v < 6 ? 0 : v < 13 ? 1 : v < 20 ? 2 : 3); c.clutch = 1; } }

// the lane of a car along an edge: how far to the right of the line it goes
const laneOf = (hw, f) => (hw < 2.5 ? 0 : Math.min(hw * f, hw - 1.35));
/* the points of a way through the nodes, in the car's lane: along an edge they run beside it, at a corner they meet
   where the two lanes cross, set back so the car has room to turn */
function lanePath(way, f) {
  const out = [], P = way.map(i => G.nodes[i]), dir = [], off = [];
  for (let i = 0; i + 1 < P.length; i++) { const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], l = Math.hypot(dx, dz) || 1; dir.push([dx / l, dz / l, l]); off.push(laneOf(G.edge.get(eKey(way[i], way[i + 1]))?.hw ?? 3, f)); }
  const at = (i, k) => [P[i][0] - dir[k][1] * off[k], P[i][1] + dir[k][0] * off[k]];
  out.push(at(0, 0));
  for (let i = 1; i + 1 < P.length; i++) {
    const a = dir[i - 1], b = dir[i], cross = a[0] * b[1] - a[1] * b[0], dot = a[0] * b[0] + a[1] * b[1], [ax, az] = at(i, i - 1), [bx, bz] = at(i, i);
    if (dot > 0.9) { out.push([(ax + bx) / 2, (az + bz) / 2]); continue; }
    if (Math.abs(cross) < 0.15) { out.push([ax, az], [bx, bz]); continue; }
    const t = ((bx - ax) * b[1] - (bz - az) * b[0]) / cross, x = ax + a[0] * t, z = az + a[1] * t, r = dot > 0.5 ? 1.5 : 4;   // where the two lanes cross
    out.push([x - a[0] * Math.min(r, a[2] / 2), z - a[1] * Math.min(r, a[2] / 2)], [x + b[0] * Math.min(r, b[2] / 2), z + b[1] * Math.min(r, b[2] / 2)]);
  }
  out.push(at(P.length - 1, P.length - 2));
  return out;
}
// on to the next node: not back, rather where this pace has not been, else straight on
function nextNode(a, prev, cur) {
  const opts = G.adj[cur].filter(v => v !== prev); if (!opts.length) return -1; if (opts.length === 1) return opts[0];
  const [px, pz] = G.nodes[prev], [cx, cz] = G.nodes[cur], h0 = Math.atan2(cx - px, cz - pz), seen = S.seen[a.pace];
  let best = -1, cost = Infinity;
  for (const v of opts) { const [vx, vz] = G.nodes[v], turn = Math.abs(wrap(Math.atan2(vx - cx, vz - cz) - h0)), k = 3 * (seen.get(eKey(cur, v)) || 0) + turn + (turn > 2 ? 4 : 0) + rnd() * 0.8; if (k < cost) { cost = k; best = v; } }
  return best;
}
// a fresh start: on a street nobody of this pace has driven yet, some way before it
function spawn(a) {
  const seen = S.seen[a.pace], L = S.left[a.pace]; let e = null;
  while (L.length && !e) { const i = Math.floor(rnd() * L.length), k = L[i]; L[i] = L[L.length - 1]; L.pop(); if (!seen.has(k)) e = k; }
  if (e === null) { a.done = true; return; }
  let u = Math.floor(e / 1048576), v = e % 1048576; const way = [u, v];
  for (let d = 0, k = 0; d < 20 + 2 * PACE[a.pace] && k < 40; k++) { const p = G.adj[way[0]].filter(w => w !== way[1]); if (!p.length) break; const [x0, z0] = G.nodes[way[0]], [x1, z1] = G.nodes[way[1]], w = p.reduce((m, q) => { const b = G.nodes[q], t = Math.abs(wrap(Math.atan2(x0 - b[0], z0 - b[1]) - Math.atan2(x1 - x0, z1 - z0))); return t < m[1] ? [q, t] : m; }, [-1, 0.9])[0]; if (w < 0) break; way.unshift(w); d += Math.hypot(G.nodes[w][0] - x0, G.nodes[w][1] - z0); }
  route(a, way);
}
// the car put at the start of a way, its route on from there
function route(a, way) {
  a.way = way; a.fresh = 0; a.end = false; a.mark = 0; grow(a); a.i = 0;
  const [x, z] = a.path[0], k = Math.min(a.path.length - 1, 1), [tx, tz] = a.path[k];
  place(a.c, x, z, Math.atan2(-(tx - x), -(tz - z)), Math.min(PACE[a.pace], 6), G.edge.get(eKey(way[0], way[1]))?.deck); a.sense.reset(); a.stuckT = a.offT = a.lostT = 0; a.y1 = a.c.y; a.y1T = 0;
}
function grow(a) {   // the way kept a hundred metres and more ahead
  let d = 0; for (let i = a.way.length - 1; i > 0 && i > a.mark; i--) d += G.edge.get(eKey(a.way[i - 1], a.way[i]))?.len ?? 1;
  while (d < 220 && !a.end) { const n = a.way.length, v = nextNode(a, a.way[n - 2], a.way[n - 1]); if (v < 0) { a.end = true; break; } a.way.push(v); d += G.edge.get(eKey(a.way[n - 1], v)).len; }
  a.path = lanePath(a.way, a.lane);
}
// which edges of its way the car has driven: counted once it is nearer to the next node than to this
function tick(a) {
  const c = a.c;
  while (a.mark < a.way.length - 1) {
    const [x1, z1] = G.nodes[a.way[a.mark]], [x2, z2] = G.nodes[a.way[a.mark + 1]], dx = x2 - x1, dz = z2 - z1, t = ((c.x - x1) * dx + (c.z - z1) * dz) / (dx * dx + dz * dz || 1); if (t < 1) break;
    const k = eKey(a.way[a.mark], a.way[a.mark + 1]), seen = S.seen[a.pace], len = G.edge.get(k)?.len ?? 0; if (!seen.has(k) && S.want.has(k)) { S.got[a.pace] += len; a.fresh = 0; } else a.fresh += len; seen.set(k, (seen.get(k) || 0) + 1); a.mark++;
  }
  if (a.mark > 30 && !a.end) {   // the way behind is forgotten, a longer one laid ahead
    const cut = a.mark - 3; a.way.splice(0, cut); a.mark -= cut; grow(a);
    let best = Infinity; for (let i = 0; i + 1 < Math.min(a.path.length, 24); i++) { const [x1, z1] = a.path[i], [x2, z2] = a.path[i + 1], dx = x2 - x1, dz = z2 - z1, t = clamp(((c.x - x1) * dx + (c.z - z1) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x1 + dx * t - c.x, z1 + dz * t - c.z); if (d < best) { best = d; a.i = i; } }
  }
}
const KIN = ['car_vaz2107', 'car_uaz469', 'car_e60', 'car_m3', 'car_gaz24', 'car_niva'];   // soft and low, tall, heavy and stiff, the lowest
function newCar(id, pace, kind, lane) {
  const a = { id, pace, lane, c: { kind, x: 0, z: 0, yaw: 0, y: 0 }, dist: 0, path: [], i: 0 };
  a.sense = new Sense(carEnv, (k, x, z, v, info) => { a.felt?.(k, x, z, v, info); if (!a.mute) note(k, x, z, v, info, a, a.c.y); });
  return a;
}
export function start(n = 60, sd = 1) {
  seed(sd); quiet(); S.cars = []; S.t = S.steps = S.ms = 0; S.cellMs.clear(); S.got = PACE.map(() => 0); S.all = 0;
  S.seen = PACE.map(() => new Map());
  const keys = []; for (const [k, e] of G.edge) { const [x, z] = G.nodes[Math.floor(k / 1048576)]; if (inside(x, z)) { keys.push(k); S.all += e.len; } }
  S.want = new Set(keys); S.left = PACE.map(() => keys.slice());
  for (let i = 0; i < n; i++) { const a = newCar(i, i % PACE.length, KIN[Math.floor(i / PACE.length) % KIN.length], [0.5, 0.35, 0.65][i % 7 % 3]); spawn(a); S.cars.push(a); }
  return { cars: S.cars.length, km: +(S.all / 1000).toFixed(1) };
}
function drive(a) {
  const c = a.c, x0 = c.x, z0 = c.z, sp = Math.hypot(c.v || 0, c.vl || 0), inp = steerAlong(a, PACE[a.pace]); if (a.over) return spawn(a);
  const t0 = performance.now(); a.sense.step(c, inp, DT); const ms = performance.now() - t0; S.ms += ms; S.steps++;
  const ck = Math.floor(c.x / 50) + ':' + Math.floor(c.z / 50); let cm = S.cellMs.get(ck); if (!cm) S.cellMs.set(ck, cm = [0, 0, c.x, c.z]); cm[0] += ms; cm[1]++;
  if (![c.x, c.y, c.z, c.v, c.yaw].every(Number.isFinite)) { note('nan', x0, z0, 1, KINDS.nan[1]); return spawn(a); }
  a.dist += Math.hypot(c.x - x0, c.z - z0);
  a.y1T += DT; if (a.y1T > 1) { if (a.sense.clean > 1 && a.y1 - c.y > 4.5 + 0.2 * sp) note('fall', c.x, c.z, a.y1 - c.y, `вниз на ${(a.y1 - c.y).toFixed(1)} м за секунду`, a, c.y); a.y1 = c.y; a.y1T = 0; }
  const at = terrainH(c.x, c.z); if (c.y < at - 2.5 && asphalt(c.x, c.z, at) && !asphalt(c.x, c.z, c.y)) { note('fall', c.x, c.z, at - c.y, 'под землёй', a, c.y); return spawn(a); }
  // it does not go: the gas is down, it stands
  if (inp.thr > 0.1 && sp < 0.5) a.stuckT += DT; else a.stuckT = Math.max(0, a.stuckT - DT);
  if (a.stuckT > 2.5) { if (onCarriage(c.x, c.z, 0.5) && a.sense.hits > a.hits0 && asphalt(c.x, c.z, c.y)) { const w = whatAt(...toWorld(c, CAR_SPEC[c.kind].x1, 0), c.y); note('stuck', c.x, c.z, 1, `${w.text}`, a, c.y); } return spawn(a); }
  if (a.stuckT === 0) a.hits0 = a.sense.hits;
  // the car lost its lane: by itself or thrown out of it; it starts elsewhere
  if (a.off > 7 || !onCarriage(c.x, c.z, 3)) { a.offT += DT; if (a.offT > 0.7) { note('offroad', c.x, c.z, a.off, `ушла с полосы на ${a.off.toFixed(0)} м, хотела ${kmh(PACE[a.pace])} км/ч`, a, c.y); return spawn(a); } } else a.offT = 0;
  if (c.tumble || c.sub > 0) return spawn(a);
  tick(a);
  if (a.fresh > (AREA ? 60 : 900)) spawn(a);
}
// the swarm for so many milliseconds of the processor
export function run(budget = 2000) {
  const until = performance.now() + budget; quiet();
  while (performance.now() < until && S.cars.some(a => !a.done)) { for (let k = 0; k < 30; k++) { for (const a of S.cars) if (!a.done) drive(a); S.t += DT; } }
  return progress();
}
const progress = () => ({ t: S.t, steps: S.steps, ms: S.ms, km: +(S.cars.reduce((s, a) => s + a.dist, 0) / 1000).toFixed(1), reach: S.got.map(g => +(g / S.all).toFixed(4)), busy: S.cars.filter(a => !a.done).length, found: found.size });

/* ---------- a place driven again on purpose ----------
   Along the streets that pass within 9 m of it, both ways, in two lanes, by four cars at four speeds. Returns how many
   of the runs felt something within R of the place, and what. */
const deckAt = (x, z) => { let on = false; CARROAD.near(x, z, 2.5, id => { if (DECK[id]) on = true; }); return on; };
const AGAIN = [5, 10, 17, 27], FOUR = ['car_vaz2107', 'car_uaz469', 'car_e60', 'car_gaz24'];
export function replay(x, z, { R = 14, kinds = FOUR, speeds = AGAIN, lanes = [0.5, 0] } = {}) {
  quiet();
  const near = new Map(); CARROAD.near(x, z, 9, (id, d) => { const o = id * 6, s = CARROAD.s, a = node(s[o], s[o + 1]), b = node(s[o + 2], s[o + 3]); if (a === b || d > s[o + 4] + 1.5) return; const w = Math.round(wrap(2 * Math.atan2(s[o + 2] - s[o], s[o + 3] - s[o + 1])) / 0.7), e = near.get(w); if (!e || d < e.d) near.set(w, { a, b, d }); });
  const out = { runs: 0, felt: 0, by: {}, worst: {}, log: [] };
  const on = (way, far) => { let d = 0; while (d < far) { const n = way.length, [x0, z0] = G.nodes[way[n - 2]], [x1, z1] = G.nodes[way[n - 1]], h = Math.atan2(x1 - x0, z1 - z0); let b = -1, t = 0.8; for (const v of G.adj[way[n - 1]]) { if (v === way[n - 2]) continue; const q = Math.abs(wrap(Math.atan2(G.nodes[v][0] - x1, G.nodes[v][1] - z1) - h)); if (q < t) { t = q; b = v; } } if (b < 0) break; d += Math.hypot(G.nodes[b][0] - x1, G.nodes[b][1] - z1); way.push(b); } return way; };
  for (const { a, b } of near.values()) for (const [u, v] of [[a, b], [b, a]]) {
    const back = on([v, u], 130), way = [...back.reverse(), ...on([u, v], 60).slice(2)];
    for (const lane of lanes) for (const kind of kinds) for (const top of speeds) {
      const c = newCar(0, 0, kind, lane); c.mute = true; c.path = lanePath(way, lane); const got = {}, P = c.path; let from = 0, left = 0;
      for (let i = P.length - 1, near = false; i > 0; i--) { if (Math.hypot(P[i][0] - x, P[i][1] - z) < 12) near = true; if (near) { left += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (left > 18 + 2.6 * top) { from = i - 1; break; } } }
      c.felt = (k, fx, fz, val, info) => { if (Math.hypot(fx - x, fz - z) > R) return; if (!(k in got) || Math.abs(val) > Math.abs(got[k][0])) got[k] = [val, info]; };
      c.path = P.slice(from); c.i = 0; const [sx, sz] = c.path[0], [tx, tz] = c.path[1] ?? c.path[0];
      place(c.c, sx, sz, Math.atan2(-(tx - sx), -(tz - sz)), Math.min(top, 20), deckAt(sx, sz));
      let been = false;
      for (let t = 0; t < 25; t += DT) { c.sense.step(c.c, steerAlong(c, top), DT); const d = Math.hypot(c.c.x - x, c.c.z - z); if (d < 8) been = true; if (been && d > R + 6 || c.over || c.c.tumble) break; if (t > 6 && Math.hypot(c.c.v, c.c.vl) < 0.3) { got.stuck ??= [1, whatAt(...toWorld(c.c, CAR_SPEC[kind].x1, 0), c.c.y).text]; break; } }
      if (!been && !got.stuck) continue;
      out.runs++; const ks = Object.keys(got); if (!ks.length) continue; out.felt++;
      for (const k of ks) { out.by[k] = (out.by[k] || 0) + 1; if (!out.worst[k] || Math.abs(got[k][0]) > Math.abs(out.worst[k][0])) out.worst[k] = [+got[k][0].toFixed(2), got[k][1], kind]; }
    }
  }
  return out;
}

/* ---------- is the obstacle seen? ----------
   The camera stands where the car came from, 5 m before the place, at the eyes of its driver, and the video card draws
   the city into a depth texture: whether anything drawn stands there, from a hand over the road to the roof of a car,
   is counted in the pixels. A wall with nothing in them is a wall nobody sees. f: a finding with aim (the wall, the way
   from it to the car). Returns the share of its pixels that hold something (0 — an invisible wall), the most of
   three looks: straight and from either side, each from a place outside the houses; null — there is none. */
export async function seen(f) {
  if (!f.aim) return null; const [x, z, nx, nz] = f.aim, a0 = Math.atan2(nx, nz); let most = null;
  for (const turn of [0, 1, -1]) { const a = a0 + turn, dx = Math.sin(a), dz = Math.cos(a); if (inBuilding(x + dx * 5, z + dz * 5) || inBuilding(x + dx * 2.5, z + dz * 2.5)) continue; most = Math.max(most ?? 0, await look({ ...f, x, z, push: [dx, dz] }) ?? 0); if (most > 0.25) break; }
  return most;
}
let RT = null, FLAT = null;
async function look({ x, z, y, push, what }) {
  const c = window.__city, st = c.STATE, l = Math.hypot(...push) || 1, px = push[0] / l, pz = push[1] / l, FAR = 5, W = 64, tick = () => new Promise(r => requestAnimationFrame(r));
  c.P.fly = true; c.P.x = x + px * FAR; c.P.z = z + pz * FAR; c.P.y = y + 1.3; c.P.yaw = Math.atan2(px, pz); c.P.pitch = Math.atan2(-0.6, FAR); st.lodTimer = 0;
  for (let calm = 0, until = performance.now() + 4000; calm < 3 && performance.now() < until;) { await tick(); calm = lazyLeft() ? 0 : calm + 1; }
  st.lodTimer = 0; const still = st.still; st.still = false; try { frame(performance.now(), false); } finally { st.still = still; }
  RT ??= new THREE.WebGLRenderTarget(W, W, { depthTexture: new THREE.DepthTexture(W, W, THREE.UnsignedIntType) });
  FLAT ??= { cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), to: new THREE.WebGLRenderTarget(W, W, { type: THREE.FloatType }), scene: new THREE.Scene().add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { d: { value: RT.depthTexture } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D d; varying vec2 u; void main() { gl_FragColor = vec4(texture2D(d, u).r, 0.0, 0.0, 1.0); }', depthTest: false, depthWrite: false }))) };
  const fov = camera.fov, asp = camera.aspect, old = renderer.getRenderTarget(); camera.fov = 40; camera.aspect = 1; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const out = new Float32Array(W * W * 4);
  renderer.setRenderTarget(RT); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(FLAT.to); renderer.render(FLAT.scene, FLAT.cam); renderer.readRenderTargetPixels(FLAT.to, 0, 0, W, W, out); renderer.setRenderTarget(old);
  const inv = new THREE.Matrix4().multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse), v = new THREE.Vector3(), top = Math.min(what?.top ?? 2, 2); let hit = 0, all = 0;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const a = (i + 0.5) / W * 2 - 1, b = (j + 0.5) / W * 2 - 1; v.set(a, b, 0).applyMatrix4(inv);
    // where the look through this pixel meets the wall, and where it meets what is drawn
    const ex = c.P.x, ez = c.P.z, dx = v.x - camera.position.x, dz = v.z - camera.position.z, dy = v.y - camera.position.y, t = FAR / -(dx * px + dz * pz), wy = camera.position.y + dy * t, side = (ex + dx * t - x) * -pz + (ez + dz * t - z) * px;
    if (Math.abs(side) > 0.35 || wy < y + 0.15 || wy > y + Math.max(0.35, top)) continue; all++;
    v.set(a, b, out[4 * (j * W + i)] * 2 - 1).applyMatrix4(inv); const far = -((v.x - ex) * px + (v.z - ez) * pz); if (far < FAR + 0.8 && far > 0.3) hit++;
  }
  camera.fov = fov; camera.aspect = asp; camera.updateProjectionMatrix();
  return all ? +(hit / all).toFixed(3) : null;
}

/* where to photograph a place from: on the asphalt, eight to twelve metres off, no house and no wall between; rather the way
   the cars came (yaw) */
export function standpoint({ x, z, y, yaw = 0 }) {
  for (const far of [11, 8, 5]) for (let k = 0; k < 16; k++) {
    const a = yaw + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * Math.PI / 8, cx = x + Math.sin(a) * far, cz = z + Math.cos(a) * far; let clear = asphalt(cx, cz, carEnv.ground(cx, cz, y + 0.5));
    for (let d = 1.5; clear && d <= far; d += 0.5) { const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (inBuilding(px, pz)) clear = false; else COL.near(px, pz, 0.3, id => { if (COL.s[id * 6 + 5] !== POLE_DOWN && wallTop(id) > y + 1.2 && wallBottom(id) < y + 2) clear = false; }); }
    if (clear) return [+cx.toFixed(1), +cz.toFixed(1)];
  }
  return [x + Math.sin(yaw) * 11, z + Math.cos(yaw) * 11];
}

/* ---------- the report ---------- */
function streetAt(x, z) {
  let best = null, bd = 25; for (const l of LINES) { if (l.cls > 7 || x < l.bb[0] - 25 || x > l.bb[2] + 25 || z < l.bb[1] - 25 || z > l.bb[3] + 25) continue; const p = l.pts; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = clamp(((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(p[i] + dx * t - x, p[i + 1] + dz * t - z) + (window.CITY.names[l.name] ? 0 : 4); if (d < bd) { bd = d; best = l; } } }
  return best ? window.CITY.names[best.name] || 'проезд без названия' : '';
}
export function graph(area = null) {
  AREA = area; carEnv = envOf(); asphalt = (x, z, y) => carEnv.road(x, z, y) === 1; found = new Map(); S.cars = []; const g = buildGraph();
  let near = 0; for (const [k, e] of G.edge) if (inside(...G.nodes[Math.floor(k / 1048576)])) near += e.len / 2; return { ...g, near: +(near / 1000).toFixed(1) };
}
export const standpoints = list => list.map(standpoint);
export async function seenAll(list) { const out = []; for (const f of list) out.push(await seen(f)); return out; }
export const replayAll = list => list.map(([x, z]) => replay(x, z, { kinds: ['car_vaz2107', 'car_e60'], speeds: [8, 15, 27], lanes: [0.5] }));
const DRIVEN = new Set(['jolt', 'roll', 'launch', 'swerve', 'brake', 'shake', 'step', 'offroad', 'stuck']);
export function findings() {
  return [...found.values()].map(f => {
    const y = f.y ?? levelOf(f.x, f.z), r = { ...f, x: +f.x.toFixed(1), z: +f.z.toFixed(1), y: +y.toFixed(2), worst: +f.worst.toFixed(3), cars: f.cars.length, slowest: Number.isFinite(f.slowest) ? kmh(f.slowest) : null, street: streetAt(f.x, f.z) };
    if (f.kind === 'wall' || f.kind === 'stuck') r.what = whatAt(f.x, f.z, y);
    if (DRIVEN.has(f.kind) && f.yaw !== undefined) r.why = because(f.x, f.z, y, f.yaw);
    return r;
  });
}
export function summary() {
  const hot = [...S.cellMs.values()].filter(c => c[1] > 60).map(c => ({ x: Math.round(c[2]), z: Math.round(c[3]), ms: +(c[0] / c[1]).toFixed(3), n: c[1] })).sort((a, b) => b.ms - a.ms).slice(0, 15);
  const s = CARROAD.s, roads = []; for (let o = 0; o < s.length; o += 6) roads.push(Math.round(s[o]), Math.round(s[o + 1]), Math.round(s[o + 2]), Math.round(s[o + 3]));
  return { ...progress(), hot, roads, stepMs: S.steps ? +(S.ms / S.steps).toFixed(4) : 0, cars: S.cars.length, pace: PACE.map(kmh) };
}

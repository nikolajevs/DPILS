/* The road swarm, the part that runs inside the page (tools/road-swarm.mjs loads the city in a headless Chromium and
   drives this module). Many cars drive the carriageways of the city with the very physics of the player's car
   (driveStep of server/vehicles.mjs with carEnv of src/game/vehicles.js: the rendered asphalt, the kerbs, the walls,
   the poles, the houses) and note every place where something goes wrong. Two passes:
   1. the scan: every carriageway (CARROAD, the classes 0–4 of src/world/streets.js) is walked every SCAN metres by a
      standing car — a wall or a house in the middle of the road, a step, a steep slope, water (a point with no street
      mesh is no finding: a pedestrian zone, an unpaved stretch, the fill of a junction, where the car meets the ground
      it sees); and the graph of the carriageways — its dead ends and its islands;
   2. the drive: N cars follow the carriageways (a random route that prefers to go straight on, a pursuit autopilot,
      each car its own pace) and every step is checked — stuck, pushed by a wall, blocked by a house, a wheel jump, a
      flight, a fall, a tilt, water, a NaN, a slow physics step (the lag of the collision), off the road.
   The cars are ghosts: not in VEH, so they neither meet each other nor the player. A pole they hit is knocked down as
   by a player (the training only, nothing is sent). */
import { CAR_SPEC, driveStep } from '../server/vehicles.mjs';
import { HX, HY } from '../src/core/env.js';
import { carEnv as envOf } from '../src/game/vehicles.js';
import { CARROAD, inBuilding, inWater, onCarriage } from '../src/world/data.js';
import { roadHeightAt } from '../src/world/road-surface.js';
import { terrainH } from '../src/world/terrain.js';
import { walkH } from '../src/world/walkgrid.js';

const DT = 1 / 30, CELL = 15, EDGE = 40;
// near the edge of the world carCollide holds the car inside it: no finding there
const inside = (x, z) => Math.abs(x) < HX - EDGE && Math.abs(z) < HY - EDGE;
let carEnv;   // the env of src/game/vehicles.js, taken once the city is built
// what each kind of finding means, by severity (the report sorts by it)
export const KINDS = {
  nan: [0, 'физика машины дала NaN'],
  fall: [1, 'машина провалилась сквозь дорогу'],
  house: [2, 'дом на проезжей части (машину не пускает здание)'],
  stuck: [3, 'машина застряла: газ есть, хода нет'],
  wall: [4, 'стена или препятствие на проезжей части'],
  step: [6, 'ступенька на дороге (скачок высоты под колесом)'],
  water: [7, 'вода на проезжей части'],
  air: [8, 'машина взлетает (трамплин, горб)'],
  tilt: [9, 'сильный крен или тангаж'],
  steep: [10, 'слишком крутой уклон дороги'],
  slow: [11, 'медленный шаг физики (лаг коллизии)'],
  offroad: [12, 'автопилот вылетел с дороги (крутой поворот или кривая геометрия)'],
  deadend: [13, 'тупик проезжей части не у края карты'],
  island: [14, 'кусок проезжей части, не связанный с остальной сетью'],
};

let rnd = Math.random;
function seed(s) { let a = s >>> 0; rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- the findings ---------- */
const found = new Map();
function note(kind, x, z, val = 0, info = '', car = -1) {
  if (!inside(x, z)) return;
  const k = kind + ':' + Math.floor(x / CELL) + ':' + Math.floor(z / CELL);
  let f = found.get(k);
  if (!f) found.set(k, f = { kind, x: +x.toFixed(1), z: +z.toFixed(1), n: 0, cars: [], worst: val, info });
  f.n++; if (car >= 0 && !f.cars.includes(car) && f.cars.length < 20) f.cars.push(car);
  if (Math.abs(val) > Math.abs(f.worst)) { f.worst = +val.toFixed(3); f.x = +x.toFixed(1); f.z = +z.toFixed(1); if (info) f.info = info; }
}

/* ---------- the graph of the carriageways ---------- */
const G = { nodes: [], adj: [], key: new Map(), cls: [] };
function node(x, z) {
  const k = Math.round(x * 2) + ',' + Math.round(z * 2); let i = G.key.get(k);
  if (i === undefined) { i = G.nodes.length; G.key.set(k, i); G.nodes.push([x, z]); G.adj.push([]); G.cls.push(9); }
  return i;
}
function buildGraph() {
  const s = CARROAD.s;
  for (let o = 0; o < s.length; o += 6) {
    const a = node(s[o], s[o + 1]), b = node(s[o + 2], s[o + 3]); if (a === b) continue;
    G.cls[a] = Math.min(G.cls[a], s[o + 5]); G.cls[b] = Math.min(G.cls[b], s[o + 5]);
    G.adj[a].push(b); G.adj[b].push(a);
  }
  /* the junctions the data do not share a node at: an end of a street on the side of another (a T) or a metre from its
     end. Such an end is joined to the nearer end of the segment it touches */
  // not across a level: two carriageways of one street at different heights (18. novembra iela) are not a junction
  const hOf = i => { const [x, z] = G.nodes[i]; return carEnv.ground(x, z, terrainH(x, z) + 1); };
  const link = (a, b) => { if (a !== b && !G.adj[a].includes(b) && Math.abs(hOf(a) - hOf(b)) < 1) { G.adj[a].push(b); G.adj[b].push(a); } };
  for (let i = 0, n = G.nodes.length; i < n; i++) {
    if (G.adj[i].length !== 1) continue; const [x, z] = G.nodes[i];
    CARROAD.near(x, z, 6, (id, d) => {
      if (d > s[id * 6 + 4] + 2) return; const o = id * 6, a = G.key.get(Math.round(s[o] * 2) + ',' + Math.round(s[o + 1] * 2)), b = G.key.get(Math.round(s[o + 2] * 2) + ',' + Math.round(s[o + 3] * 2));
      if (a === i || b === i || G.adj[i].includes(a) && G.adj[i].includes(b)) return;
      link(i, Math.hypot(s[o] - x, s[o + 1] - z) < Math.hypot(s[o + 2] - x, s[o + 3] - z) ? a : b);
    });
  }
  // the islands: components of the graph; all but the largest one are reported with their length
  const comp = new Int32Array(G.nodes.length).fill(-1), sizes = [];
  for (let i = 0; i < G.nodes.length; i++) {
    if (comp[i] >= 0) continue; const id = sizes.length, st = [i]; comp[i] = id; let len = 0, n = 0;
    while (st.length) { const u = st.pop(); n++; for (const v of G.adj[u]) { len += Math.hypot(G.nodes[u][0] - G.nodes[v][0], G.nodes[u][1] - G.nodes[v][1]) / 2; if (comp[v] < 0) { comp[v] = id; st.push(v); } } }
    sizes.push({ n, len, at: i });
  }
  const main = sizes.reduce((m, c, i) => c.len > sizes[m].len ? i : m, 0);
  sizes.forEach((c, i) => { if (i !== main && c.len > 40) { const [x, z] = G.nodes[c.at]; note('island', x, z, c.len, `кусок ${c.len.toFixed(0)} м не связан с сетью`); } });
  // the dead ends: a node with one neighbour, not at the edge of the map and not a short spur
  let edge = 0; for (const [x, z] of G.nodes) edge = Math.max(edge, Math.abs(x), Math.abs(z));
  for (let i = 0; i < G.nodes.length; i++) if (G.adj[i].length === 1 && G.cls[i] <= 2) {   // a residential or service street ends in a yard by nature
    const [x, z] = G.nodes[i]; if (Math.abs(x) > edge - 150 || Math.abs(z) > edge - 150) continue;
    note('deadend', x, z, 1, 'главная улица (primary–tertiary) обрывается');
  }
  G.main = comp.map(c => c === main);
  return { nodes: G.nodes.length, islands: sizes.length - 1, mainLen: Math.round(sizes[main].len) };
}

/* ---------- a car standing or driving ---------- */
function newCar(kind, x, z, yaw) { return { kind, x, z, yaw, y: carEnv.ground(x, z, terrainH(x, z) + 1) }; }
const RESET = ['v', 'vl', 'r', 'ws', 'wd', 'steer', 'pitch', 'roll', 'vy', 'pitchRate', 'rollRate', 'ax', 'ay', 'slip', 'spin', 'spinR', 'shiftT', 'dq', 'bc', 'wy', 'loads', 'air', 'gear', 'brakePedal', 'wheelSpin', 'brakeRim', 'brakeSlip', 'clutch'];
function place(c, x, z, yaw) { for (const k of RESET) delete c[k]; c.x = x; c.z = z; c.yaw = yaw; c.y = carEnv.ground(x, z, terrainH(x, z) + 1); }
const inner = (x, z) => onCarriage(x, z, -1.2);   // well inside the carriageway, not on its edge by the kerb

/* ---------- 1. the scan ---------- */
export function scan(step = 3) {
  const s = CARROAD.s, kinds = Object.keys(CAR_SPEC), probe = newCar(kinds[0], 0, 0, 0); let pts = 0;
  for (let o = 0; o < s.length; o += 6) {
    const x1 = s[o], z1 = s[o + 1], dx = s[o + 2] - x1, dz = s[o + 3] - z1, L = Math.hypot(dx, dz); if (L < 0.5) continue;
    const yaw = Math.atan2(-dx, -dz), n = Math.max(1, Math.round(L / step)); let prevH = null;
    if (!inside(x1, z1) && !inside(x1 + dx, z1 + dz)) continue;
    for (let i = 0; i <= n; i++) {
      const x = x1 + dx * i / n, z = z1 + dz * i / n; pts++;
      if (walkH(x, z) > 0) { prevH = null; continue; }   // a platform or a raised pavement over the road: its own surface
      const tg = terrainH(x, z), h = carEnv.ground(x, z, prevH ?? tg + 1);   // from the height before: a deck stays a deck
      const deck = h - tg > 0.5;   // a bridge's own deck (the landmark bridges draw it outside the street mesh), over the ground or the water
      if (!deck && inWater(x, z)) note('water', x, z, 1);
      if (prevH !== null && Math.abs(h - prevH) > 0.3 * step / 3 + 0.25) note('step', x, z, h - prevH, `скачок ${(h - prevH).toFixed(2)} м на ${(L / n).toFixed(1)} м`);
      if (prevH !== null && Math.abs(h - prevH) / (L / n) > 0.22) note('steep', x, z, (h - prevH) / (L / n), `уклон ${Math.round(100 * Math.abs(h - prevH) / (L / n))} %`);
      prevH = h;
      if (i % 2 === 0) {   // a standing car on the axis of the road: a wall or a house there pushes or blocks it
        place(probe, x, z, yaw); probe.y = h;
        if (carEnv.blocked(probe)) note('house', x, z, 1, 'здание на оси дороги');
        else { const p = carEnv.collide(probe); if (p) { const m = Math.hypot(p[0], p[1]); if (m > 0.05) note('wall', x, z, m, `стоящую машину сдвигает на ${m.toFixed(2)} м`); } }
      }
    }
  }
  return pts;
}

/* ---------- 2. the drive ---------- */
const S = { cars: [], t: 0, steps: 0, ms: 0, slowMs: 6, cellMs: new Map(), env: null, cur: null };
function nextNode(prev, cur) {
  const adj = G.adj[cur]; if (!adj.length) return prev;
  if (adj.length === 1) return adj[0];
  const [px, pz] = G.nodes[prev], [cx, cz] = G.nodes[cur], h0 = Math.atan2(cx - px, cz - pz);
  const opts = adj.filter(v => v !== prev).map(v => { const [vx, vz] = G.nodes[v]; return [v, Math.abs(wrap(Math.atan2(vx - cx, vz - cz) - h0))]; });
  if (!opts.length) return prev;
  const fair = opts.filter(o => o[1] < 1.9); const pool = fair.length ? fair : opts;
  // mostly straight on, sometimes a turn: the swarm spreads over the whole network
  if (rnd() < 0.55) return pool.reduce((a, b) => b[1] < a[1] ? b : a)[0];
  return pool[Math.floor(rnd() * pool.length)][0];
}
function extend(a) { while (a.path.length < a.i + 40) { const n = nextNode(a.prevN, a.curN); a.prevN = a.curN; a.curN = n; a.path.push(G.nodes[n]); } if (a.i > 200) { a.path.splice(0, 150); a.i -= 150; } }
function spawn(a) {
  let u = 0; for (let k = 0; k < 50; k++) { u = Math.floor(rnd() * G.nodes.length); if (G.main[u] && G.adj[u].length) break; }
  const v = G.adj[u][Math.floor(rnd() * G.adj[u].length)], [x, z] = G.nodes[u], [vx, vz] = G.nodes[v];
  a.path = [G.nodes[u], G.nodes[v]]; a.i = 1; a.prevN = u; a.curN = v; extend(a);
  place(a.c, x, z, Math.atan2(-(vx - x), -(vz - z)));
  a.stuckT = 0; a.offT = 0; a.airT = 0; a.y1 = a.c.y; a.y1T = 0; a.wy = null;
}
function respawnAhead(a) {   // after a finding that stops the car: on, a few points further along its route
  a.i = Math.min(a.path.length - 2, a.i + 3); extend(a);
  const [x, z] = a.path[a.i - 1], [tx, tz] = a.path[a.i];
  place(a.c, x, z, Math.atan2(-(tx - x), -(tz - z))); a.stuckT = 0; a.offT = 0; a.airT = 0; a.wy = null; a.y1 = a.c.y; a.y1T = 0;
}
export function start(n = 60, s = 1) {
  seed(s); const kinds = Object.keys(CAR_SPEC);
  S.env = {
    ground: carEnv.ground, road: carEnv.road,
    collide: c => { const p = carEnv.collide(c); const a = S.cur; if (p && a && inner(c.x, c.z) && S.t - (a.wallT ?? -9) > 0.5) { const m = Math.hypot(p[0], p[1]); if (m > 0.04) a.wallT = S.t; if (m > 0.04) note('wall', c.x, c.z, m, `толкает ${m.toFixed(2)} м на ${Math.abs(c.v).toFixed(0)} м/с`, a.id); } return p; },
    blocked: c => { const b = carEnv.blocked(c), a = S.cur; if (b && a && inner(c.x, c.z) && S.t - (a.houseT ?? -9) > 1) { a.houseT = S.t; note('house', c.x, c.z, 1, 'дом не пускает едущую машину', a.id); } if (b && a) a.blockT = (a.blockT || 0) + DT; return b; },
  };
  for (let i = 0; i < n; i++) { const a = { id: i, c: newCar(kinds[i % kinds.length], 0, 0, 0), pace: 0.6 + rnd() * 0.8, dist: 0 }; spawn(a); S.cars.push(a); }
  return S.cars.length;
}
function drive(a) {
  const c = a.c, sp = Math.abs(c.v || 0);
  // the pursuit: the point of the route some metres ahead
  const look = 5 + 0.45 * sp;
  while (a.i < a.path.length - 1 && Math.hypot(a.path[a.i][0] - c.x, a.path[a.i][1] - c.z) < look) a.i++;
  extend(a);
  const [tx, tz] = a.path[a.i], err = wrap(Math.atan2(-(tx - c.x), -(tz - c.z)) - c.yaw);
  let turn = 0; for (let k = a.i; k < Math.min(a.path.length - 2, a.i + 4); k++) {   // the sharpest bend ahead slows the car
    const [x0, z0] = a.path[k], [x1, z1] = a.path[k + 1], [x2, z2] = a.path[k + 2];
    turn = Math.max(turn, Math.abs(wrap(Math.atan2(x2 - x1, z2 - z1) - Math.atan2(x1 - x0, z1 - z0))));
  }
  const vT = (turn > 1.2 ? 4 : turn > 0.6 ? 7 : turn > 0.3 ? 11 : 16) * a.pace;
  const thr = Math.abs(err) > 1.4 && sp < 3 ? 0.5 : sp < vT ? 1 : sp > vT + 2 ? -0.7 : 0.1;
  const inp = { thr, str: clamp(err * 2.2, -1, 1), hand: false };
  const x0 = c.x, z0 = c.z, y0 = c.y;
  S.cur = a; const t0 = performance.now();
  driveStep(c, inp, DT, S.env);
  const ms = performance.now() - t0; S.cur = null; S.ms += ms; S.steps++;
  const ck = Math.floor(c.x / 50) + ':' + Math.floor(c.z / 50); let cm = S.cellMs.get(ck); if (!cm) S.cellMs.set(ck, cm = [0, 0, c.x, c.z]); cm[0] += ms; cm[1]++;
  if (ms > S.slowMs) note('slow', c.x, c.z, ms, `шаг ${ms.toFixed(1)} мс`, a.id);
  if (![c.x, c.y, c.z, c.v, c.yaw].every(Number.isFinite)) { note('nan', x0, z0, 1, '', a.id); place(c, x0, z0, 0); respawnAhead(a); return; }
  a.dist += Math.hypot(c.x - x0, c.z - z0);
  const on = inner(c.x, c.z), onRoadNear = onCarriage(c.x, c.z, 2);
  // a wheel jump: the height under a wheel changes more in a step than the road allows
  if (a.wy && c.wy && !c.air && on) for (let k = 0; k < 4; k++) { const d = c.wy[k] - a.wy[k]; if (Math.abs(d) > 0.22) { note('step', c.x, c.z, d, `колесо ${k}: ${d.toFixed(2)} м на ${sp.toFixed(0)} м/с`, a.id); break; } }
  a.wy = c.wy ? c.wy.slice() : null;
  // a flight off the road: a ramp, a hump, the end of a deck
  if (c.air && on) { a.airT += DT; if (a.airT > 0.3) { note('air', c.x, c.z, a.airT, `в воздухе ${a.airT.toFixed(1)} с на ${sp.toFixed(0)} м/с`, a.id); } } else a.airT = 0;
  // a fall: the body far below the asphalt it drove on a second ago
  a.y1T += DT; if (a.y1T > 1) { if (on && a.y1 - c.y > 2.5) note('fall', c.x, c.z, a.y1 - c.y, `вниз на ${(a.y1 - c.y).toFixed(1)} м за 1 с`, a.id); a.y1 = c.y; a.y1T = 0; }
  if (on && c.y < terrainH(c.x, c.z) - 2.5 && roadHeightAt(c.x, c.z, c.y) === null) { note('fall', c.x, c.z, terrainH(c.x, c.z) - c.y, 'под землёй', a.id); respawnAhead(a); return; }
  if (on && (Math.abs(c.roll) > 0.35 || Math.abs(c.pitch) > 0.35)) note('tilt', c.x, c.z, Math.max(Math.abs(c.roll), Math.abs(c.pitch)), `крен ${(c.roll * 57.3).toFixed(0)}°, тангаж ${(c.pitch * 57.3).toFixed(0)}°`, a.id);
  if (on && c.y - terrainH(c.x, c.z) < 0.5 && inWater(c.x, c.z)) { note('water', c.x, c.z, 1, '', a.id); respawnAhead(a); return; }
  // stuck: the gas on, the car does not go
  if (thr > 0.5 && sp < 0.4) a.stuckT += DT; else a.stuckT = Math.max(0, a.stuckT - DT);
  if ((a.blockT || 0) > 2) { a.blockT = 0; note('stuck', c.x, c.z, 1, 'упёрлась в дом', a.id); respawnAhead(a); return; }
  a.blockT = Math.max(0, (a.blockT || 0) - DT / 2);
  if (a.stuckT > 3) { if (onRoadNear) note('stuck', c.x, c.z, 1, `${c.kind}, ${Math.round(a.dist)} м пути`, a.id); respawnAhead(a); return; }
  // off the road: the autopilot or the road's own geometry
  if (!onRoadNear) { a.offT += DT; if (a.offT > 3) { note('offroad', c.x, c.z, 1, '', a.id); respawnAhead(a); } } else a.offT = 0;
  if (c.y < y0 - 40) respawnAhead(a);
}
export function run(steps) { for (let s = 0; s < steps; s++) { for (const a of S.cars) drive(a); S.t += DT; } return { t: S.t, steps: S.steps, ms: S.ms, km: S.cars.reduce((s, a) => s + a.dist, 0) / 1000 }; }

/* ---------- the report ---------- */
export function graph() { carEnv = envOf(); return buildGraph(); }
export function report() {
  const hot = [...S.cellMs.values()].filter(c => c[1] > 30).map(c => ({ x: Math.round(c[2]), z: Math.round(c[3]), ms: +(c[0] / c[1]).toFixed(3), n: c[1] })).sort((a, b) => b.ms - a.ms).slice(0, 15);
  const s = CARROAD.s, roads = []; for (let o = 0; o < s.length; o += 6) roads.push(Math.round(s[o]), Math.round(s[o + 1]), Math.round(s[o + 2]), Math.round(s[o + 3]), s[o + 5]);
  return { findings: [...found.values()], hot, roads, stepMs: S.steps ? +(S.ms / S.steps).toFixed(4) : 0, cars: S.cars.length, simS: +S.t.toFixed(1), km: +(S.cars.reduce((t, a) => t + a.dist, 0) / 1000).toFixed(1) };
}

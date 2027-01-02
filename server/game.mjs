/* The game itself: everybody against everybody — the only allies are the members of one team of the players
   (teams.mjs: they spare each other, share the team chat, win the storm and the race together) — with or without an
   arena (a play area whose base points are the spawn points of everybody), with or without bots. On the server (opts.match) the fight is a match of two
   hours — the day of the game — with the door open for its first half hour and the «Шторм» for its last twenty
   minutes (storm.mjs): the shrinking circle and one life find the winner. With MATCH=off the rounds go
   to the kill target. A connection provides send(string) and close(). The Node server (index.mjs) supplies WebSockets.
   Players move on their own machines (the game
   limits their speed and keeps them in the arena); the game owns health, shots, kills, scores and respawns. It reads the
   city through `world` (freePath, ground, walkable, buildingAt, stepNade): a shot that would pass through a building does
   not hit, and its tracer stops at the wall. Bullets are real projectiles: they fly at the weapon's muzzle velocity
   (WEAPONS.vel) and the damage lands when the bullet arrives, not at the click. The hit is still judged against the target
   as the shooter saw it at the click (the position rewound by the shooter's lag, frozen for the flight), so “shoot where
   you see” holds while the bullet takes its time to get there. */
import { monitor } from './anticheat.mjs';
import { movement, correction, fell, repeated } from './ac-movement.mjs';
import { fire, validRay, observeHit, settle } from './ac-aim.mjs';
import { visible } from './ac-visibility.mjs';
import { PING, budget, honestPing, lookBack, validPacket } from './ac-network.mjs';
import { FIRST, FLOW, isFrame, loudness, relay } from './voice.mjs';
import { evenPath, sentClock } from './even.mjs';
import { snapFlow, tableChanges } from './wire.mjs';
import { AMMO_BOX, CARGO, DRONES, ECON, FALL, GL, HIT, HOLY, INV, ITEMS, KNIFE, LOADOUT, MUSKET, NADE, NADE_KINDS, NADE_STEP, NAPALM, PACK, QUIET, REGEN, RESERVE, RULES as R, SIEGE, SIGHT_KEYS, SMOKE, BOT_FAR, SPAWN, SPAWN_CITY, THRU, TRANSIT_HIT as TH, WEAPONS, W_BUS, W_CAR, W_CRASH, W_EDGE, W_DRONE, W_FALL, W_TRAIN, W_TRAM, W_FIRE, W_GL, W_NADE, W_STORM, ammoKey, ammoOf, armOf, armOfKey, bulletAt, bulletDir, domeFront, dragDist, dragTime, fireUnder, handFlags, isKnife, isSightKey, napalmCells, rayHit, rayToSegment, smokeCore, zoneDmg, regenRate } from './combat.mjs';
import { FEED, byRound, magMost, reloadMs } from './gunplay.mjs';
import { BACK, outside, stormBody } from './comeback.mjs';
import { MATCH as MATCHC, STORM as STORMC, inStormHeal, matchAt, pickFinal, stageCircle, stormField, stormHealRadius, stormPlan } from './storm.mjs';
import { LEVELS, botName, createBrain } from './bots.mjs';
import { GUARD, dutiesOf } from './garrison.mjs';
import { PLACES } from '../src/ui/places.mjs';
import { createRaid } from './drones.mjs';
import { BLAST_MS } from './drone-sweep.mjs';
import { createBorder } from './border.mjs';
import { createMelee } from './melee.mjs';
import { lootWeapon, mapLoot } from './loot.mjs';
import { packLoot } from '../src/game/loot-list.mjs';
import { DAY_MS, dayPhase } from './daycycle.mjs';
import { PETROL, pumpAt } from './petrol.mjs';
import { BODY, REPAIR, jobPrice, jobTime, nextJob, serviceAt, wearOf } from './repair.mjs';
import { blastWear, crashWear, fireWear, kept, packWear, readWear, shotWear, worsen, WEAR } from './breakdown.mjs';
import { brokenFences } from './fences.mjs';
import { PANE_BLAST, createPanes } from './panes.mjs';
import { CITY, createCityCars } from './city-cars.mjs';
import { CRASH, FIRE_IN, blastThrough, crashHurt, crashLaw, forgetMotion, jolt, platesOn, rammer, throughMetal } from './crew.mjs';
import { CAR_SPEC, RUN, bodyRay, SLOW, carDrowned, carImpulse, carRay, carsMeet, carVel, flatSag, freeSeats, hitBody, inBody, isCarKind, nearDoor, newRiders, occupied, pushOut, seatOf, settleParkedCar, toLocal, toWorld, waterStep, wheelShot, wheelSpots, wheelStroke } from './vehicles.mjs';

const HX = 3500, HY = 3500;   // the city: a square of 7 × 7 km round the origin (hx, hy of citydata.js, cut by tools/crop-city.js)
const num = (v, lim) => (typeof v === 'number' && isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0);
const okWeapon = w => Number.isInteger(w) && w >= 0 && w < WEAPONS.length, okArm = w => okWeapon(w) || isKnife(w);   // a gun; a gun or a knife
// how far the bots hear (bots.mjs SEE): a gunshot, the launcher's thump, a blast
const SEE_HEAR = { shot: 150, gl: 110, blast: 220, horn: 60 };
const RELOAD_HEAR = 22;   // how far a magazine is heard going in (the 'rl' message)
export const MUZZLE = 0.6;   // the barrel stands this far along the ray from the eye; a wall nearer rests the muzzle on it (keep src/game/mp.js in step)
// the metres a bullet covers in dt seconds of flight from the geometric distance s0: the drag slows it (v(s) = v0·e^(−k·s),
// combat.mjs), and every punched wall cuts the speed by its factor at the exit face (the chord spent of the budget).
// Most shots punch nothing: then it is one closed form, dragDist from the time already flown.
function flightSeg(b, s0, dt) {
  const k = b.k, v0 = b.speed;
  if (!k && !b.walls.length) return v0 * dt;
  let s = s0, rem = dt, f = 1, i = 0;
  for (; i < b.walls.length; i++) { if (b.walls[i].at <= s0 + 1e-9) f = b.walls[i].f; else break; }
  let va = v0 * Math.exp(-k * s0) * f;
  while (rem > 1e-9) {
    const w = b.walls[i], lim = w ? w.at : Infinity;
    const dc = dragDist(rem, va, k);
    if (s + dc <= lim) { s += dc; break; }
    rem -= dragTime(Math.max(0, lim - s), va, k);
    s = lim; va = v0 * Math.exp(-k * s) * w.f; i++;
  }
  return s - s0;
}

export function createGame(opts) {
  const history = opts.history, serverId = opts.id || 1;
  const sessions = opts.sessions || new Map(), archive = new Map();
  const world = opts.world.own ? opts.world.own() : opts.world, MODE = 'ffa', NAME = opts.name || 'Даугавпилс', MAX = opts.maxPlayers || R.maxPlayers, BOT_MAX = opts.maxBots || MAX;
  // the match of the server (storm.mjs): its length (the day of the game), the door of its first half hour, the grace of
  // a restart; no kill target — the storm of the last twenty minutes decides it. null: endless rounds (MATCH=off)
  // off: the shift of the schedule — the servers of one process start their matches one after another (index.mjs SERVERS)
  const MATCH = opts.match ? { len: Math.max(60000, +opts.match.len || MATCHC.lenMs), grace: opts.match.graceMs ?? MATCHC.bootGraceMs, off: +opts.match.offset || 0 } : null;
  const WIN = MATCH ? Infinity : opts.win || 20;
  const now = opts.now || (() => Date.now()), players = new Map();
  // the day of the game (daycycle.mjs): its length; null — no clock, the page keeps the time of day it has
  const DAY = opts.day ? { len: Math.max(60000, +opts.day.len || DAY_MS), off: +opts.day.offset || 0 } : null;   // off: the midnight of this server, with its match
  const dayNow = () => DAY && { f: +dayPhase(now(), DAY.len, DAY.off).toFixed(6), len: DAY.len };
  // the light the bots see by (bots.mjs SEE): 1 by day, 0.75 at sunrise and sunset, down to 0.45 at night — the server's
  // day, or fixed light (opts.light); no clock and none given: the day
  const lightNow = () => { if (opts.light != null) return opts.light; if (!DAY) return 1; const s = Math.sin((dayPhase(now(), DAY.len, DAY.off) - 0.25) * 2 * Math.PI); return Math.max(0.45, Math.min(1, 0.75 + s * 1.5)); };
  let nextId = 1, roundOver = false, nextNade = 1, nextBid = 1;
  const nades = new Map(), bullets = new Map(), zones = new Map(), timers = [];   // zones: the smoke screens and the burning patches left by the special grenades
  // the arena: its bases stood on something walkable; without an arena bots roam round the square
  const walkSpot = (x, z) => { if (world.walkable(x, z)) return [x, z]; for (let r = 4; r < 80; r += 4) for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r; if (world.walkable(nx, nz)) return [nx, nz]; } return [x, z]; };
  const arena = opts.arena ? { ...opts.arena, bases: opts.arena.bases.map(b => b.map(([x, z]) => walkSpot(x, z))) } : null;
  const area = arena || (opts.area ? { cx: opts.area.cx ?? -1487, cz: opts.area.cz ?? 1263, r: opts.area.r ?? 450 } : { cx: -1487, cz: 1263, r: 450 });   // a centre alone keeps the default radius
  // the districts of the bots (BOT_HUBS in combat.mjs, given by the server): only in the open city
  // spots: the places of the district the bots come up at and walk to (world.spots); a district with no filling station, car
  // service, shop or landmark is a backwater: a quarter of its share
  const DISTRICTS = !arena && Array.isArray(opts.hubs) && opts.hubs.length ? opts.hubs.map(h => { const spots = (world.spots || []).filter(s => Math.hypot(s.x - h.cx, s.z - h.cz) < h.r - 45); return { ...h, spots, w: h.w * (!world.spots || spots.some(s => s.k !== 'stop') ? 1 : 0.25) }; }) : null;
  // the fortress has a guard of its own (garrison.mjs) instead of its share of the bots
  const inFortress = h => Math.hypot(h.cx - world.garrison.area.cx, h.cz - world.garrison.area.cz) < world.garrison.area.r - 60, FORT = DISTRICTS && world.garrison && DISTRICTS.some(inFortress) ? { name: 'Крепость', spots: [], w: 0, ...world.garrison.area } : null, DUTIES = FORT ? dutiesOf(world.garrison) : [];
  const HUBS = FORT ? DISTRICTS.filter(h => !inFortress(h)) : DISTRICTS, FIELDS = FORT ? [FORT, ...HUBS] : HUBS;
  const send = (p, m) => { if (p.conn) p.conn.send(JSON.stringify(m)); };
  // a body thrown by a blast or a blow: his page adds the velocity to the walk, the anticheat lets him rise
  const push = (p, vx, vy, vz) => { if (p.dac) p.dac.pushedAt = now(); send(p, { t: 'push', vx: +vx.toFixed(2), vy: +vy.toFixed(2), vz: +vz.toFixed(2) }); };
  /* ---- the cars of the players (server/vehicles.mjs): the car of the garage (p.car) waits by its owner ----
     The page parks it beside him at his spawn ('park': the page knows the walls, the kerbs and the streets), E gets
     a player in ('enter': the car's id and the seat he asks for) and out ('exit'); inside he moves over to a free seat
     ('seat'). Everybody may take any free seat of any car, the wheel too: a friend, a stranger, an enemy. The one at the
     wheel (p.drive) drives it on his page and reports it with his state (c): the server checks its speed, seats the
     driver and the passengers in it, judges the run-over and stops the bullets at its metal. A passenger (p.ride, his id
     in c.riders) goes where the car goes, whatever place his page tells. The car stays where it stood when its driver
     dies; it goes when its owner leaves the fight — with somebody in it, once the last of them is out (c.orphan). */
  const cars = new Map();   // the owner's id → his car: { id, kind, x, y, z, yaw, pitch, roll, v, steer, driver, riders }
  const broken = brokenFences(world, players, now);   // the fences the cars went through (fences.mjs)
  const panes = createPanes(world);   // the windows shot out and blown out, for the drones of a raid (panes.mjs)
  // dmg, dents: the damage the pages reported ('dent', src/game/car-damage.js) — a page that comes later dents the car alike
  const carPub = c => [c.id, c.kind, +c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2), +c.yaw.toFixed(3), +(c.pitch || 0).toFixed(3), +(c.roll || 0).toFixed(3), c.driver || 0, c.dmg || 0, c.dents || [], c.riders, +(c.v || 0).toFixed(2), +(c.vl || 0).toFixed(2), +(c.r || 0).toFixed(3), c.by || 0, +(c.fuel ?? 0).toFixed(2), packWear(c)];
  /* two driven cars that met here: each page sees the other's car a moment in the past, so of two that cross only one may
     notice the meeting. Both are told the knock of the two bodies ('bump': the change of the speed and of the turn), and
     a page that has already taken it by itself lets it pass (src/game/vehicles.js carBump). Nobody is moved from here:
     put back to the place the server knows, a car at speed jumped metres back */
  const meetAt = new Map();
  function meetCars(car, t0) {
    for (const o of cars.values()) {
      if (o === car || !o.driver || Math.hypot(o.x - car.x, o.z - car.z) > 10) continue;
      const hit = carsMeet(car, o); if (!hit) continue;
      const key = car.id < o.id ? car.id + ':' + o.id : o.id + ':' + car.id;
      if (t0 - (meetAt.get(key) || 0) < 600) continue;
      const J = carImpulse(car, carVel(car), o, carVel(o), hit.px, hit.pz, hit.nx, hit.nz); if (!J) continue;
      meetAt.set(key, t0);
      for (const [c, other, d, s] of [[car, o, J.c, 1], [o, car, J.o, -1]]) {
        const q = players.get(c.driver); if (!q) continue;
        send(q, { t: 'bump', id: other.id, d: d.map(v => +v.toFixed(3)), h: [hit.px, hit.pz, s * hit.nx, s * hit.nz, J.k].map(v => +v.toFixed(2)) });
      }
    }
  }
  const carMsg = c => sendAll({ t: 'car', c: carPub(c) });
  /* the petrol (server/petrol.mjs): the driver's page burns it and says what is left ('gas'), only downwards; a car that stands
     by a pump with its driver in it is filled here, and he pays when the filling ends (with what he has: nobody is left
     without petrol for his last coins). What is left in the car of an account waits for its next arrival (tanks) */
  const tanks = new Map(), tankKey = p => (p.acct || p.name || p.id) + '|' + p.car;
  function setFuel(c, l) { c.fuel = Math.max(0, Math.min(CAR_SPEC[c.kind].tank, l)); if (c.tank) tanks.set(c.tank, c.fuel); }
  function fillStep(c, t, dt) {
    const p = players.get(c.driver), room = CAR_SPEC[c.kind].tank - c.fuel;
    if (p && !p.bot && Math.hypot(c.v || 0, c.vl || 0) < PETROL.still && room > 0.02 && (c.fill || room > 1) && pumpAt(c)) {
      if (!c.fill) { c.fill = { t: t + 700, l: 0 }; return; }   // the hose first
      if (t < c.fill.t) return;
      const l = Math.min(room, PETROL.flow * dt); c.fill.l += l; setFuel(c, c.fuel + l);
      if (t - (c.fill.said || 0) > 240 && room - l > 0.02) { c.fill.said = t; send(p, { t: 'gas', id: c.id, l: +c.fuel.toFixed(2), cost: Math.round(c.fill.l * PETROL.price) }); }
      return;
    }
    const f = c.fill; if (!f) return; c.fill = null; if (!p || !f.l) return;
    const cost = Math.round(f.l * PETROL.price), had = stash && p.acct ? stash.coinsOf(p.acct) : 0, add = -Math.min(had, cost);
    send(p, { t: 'gas', id: c.id, l: +c.fuel.toFixed(2), cost: stash && p.acct ? -add : cost, done: 1 });
    if (add) send(p, { t: 'coins', coins: stash.earn(p.acct, add), add, why: 'petrol' });
  }
  /* the breakdowns (server/breakdown.mjs): c.wear, the wear of the engine, the radiator, the steering, the brakes, the tank and
     the tyres. The knocks come with the dents ('dent'), the boiling engine and the hard landings from the driver's page
     ('worn', only for the worse); the bullets, the blasts and the fire are judged here (woundCar, blastCars, burnCars)
     and told to all a few times a second ('wear'). A car that goes from the field leaves its wear on the shelf: brought
     anew it is patched up, not whole (kept) — the car services make it whole */
  const shelf = new Map(), shelve = c => { if (c.tank) shelf.set(c.tank, { wear: c.wear || null, dmg: c.dmg || 0, dents: c.dents || [] }); };
  function patched(key) {
    const o = shelf.get(key); if (!o) return { wear: null, dmg: 0, dents: [] };
    return { wear: kept(o.wear), dmg: Math.min(o.dmg, WEAR.keepBody), dents: o.dmg > 0 ? o.dents : [] };
  }
  const hurtCar = c => { c.wearNew = true; };
  // the tyres of a standing car let go or were changed: it settles on them anew (the step of the parked cars below)
  const resettle = (c, was) => { if (!c.driver && !c.by && !c.wy && (flatSag(c) || []).join() !== was) c.wy = standing(c); };
  const sagOf = c => (flatSag(c) || []).join();
  function wearStep(c, t) {
    if (!c.wearNew || t - (c.wearSaid || 0) < 150) return;
    c.wearNew = false; c.wearSaid = t; sendAll({ t: 'wear', id: c.id, w: packWear(c), dmg: +(c.dmg || 0).toFixed(3) });
  }
  // a bullet of p from o along d, stopped by the city at len: the car whose metal or wheel it strikes first
  function woundCar(p, o, d, len, W) {
    let best = null;
    for (const c of carsAlong(o, d, len)) {
      if (c === inCar(p)) continue;
      const q = players.get(c.driver); if (q && (spares(p, q) || now() <= q.protectUntil)) continue;   // the own side's car, a car just come up
      const ray = carRay(c, o, d), t = bodyRay(c, o, d, len), wheel = wheelShot(c, ray, Math.min(len, t + 0.35)), at = Math.min(t, wheel.at);
      if (at < len && (!best || at < best.at)) best = { c, ray, t, wheel, at };
    }
    if (!best) return;
    const { c, ray: { p: o1, v }, t, wheel } = best, was = sagOf(c);
    if (shotWear(c, CAR_SPEC[c.kind], t < len ? o1.map((x, i) => x + v[i] * t) : null, wheel.hit, W.dmg)) { hurtCar(c); resettle(c, was); }
  }
  // a blast at o that reaches R metres: the cars it finds (power: how hard; a wall between shields the car)
  function blastCars(o, R, power = 1) {
    for (const c of cars.values()) {
      if (Math.hypot(c.x - o[0], c.z - o[2]) > R + 4) continue;
      const S = CAR_SPEC[c.kind], [lx, up, lz] = carRay(c, o, [0, 0, 0]).p;
      const far = Math.hypot(Math.max(S.x0 - lx, 0, lx - S.x1), Math.max(0, Math.abs(lz) - S.hw), Math.max(0, up - S.h)), q = (1 - far / (0.7 * R)) * power; if (!(q > 0)) continue;
      const a = [o[0], o[1] + 0.3, o[2]], b = [c.x - a[0], c.y + 0.7 - a[1], c.z - a[2]], l = Math.hypot(...b);
      if (l > 0.6 && world.freePath(a, b.map(v => v / l), l) < l - 0.7) continue;
      const was = sagOf(c), d = blastWear(c, S, [lx, up, lz], q); hurtCar(c); resettle(c, was);
      if (d && (c.dents ??= []).length < 12) { c.dents.push(d); sendAll({ t: 'dent', id: c.id, d, dmg: +c.dmg.toFixed(3) }); }
    }
  }
  // a tick of the napalm z, age ms old: the tyres that stand in it, the nose, the tail
  function burnCars(z, age) {
    for (const c of cars.values()) {
      if (Math.hypot(c.x - z.x, c.z - z.z) > z.r + 3.5) continue;
      const was = sagOf(c);
      if (fireWear(c, CAR_SPEC[c.kind], (lx, lz) => { const [x, zz] = toWorld(c, lx, lz), k = fireUnder(z.cells, age, x, c.y + 0.1, zz); return k < NAPALM.hot ? 0 : k; })) { hurtCar(c); resettle(c, was); }
    }
  }
  /* the car services (server/repair.mjs): the car stands in a bay with its driver at the wheel, the parts are mended one after
     another, and he pays when it is over — all of it done, or he drove off — for what was done, with what he has */
  function repairStep(c, t, dt) {
    const p = players.get(c.driver), job = nextJob(c), say = (o = {}) => sendAll({ t: 'wear', id: c.id, w: packWear(c), dmg: +(c.dmg || 0).toFixed(3), set: 1, fix: c.fix.job, k: +c.fix.k.toFixed(2), cost: Math.round(c.fix.cost), ...o });
    if (p && !p.bot && job >= 0 && Math.hypot(c.v || 0, c.vl || 0) < REPAIR.still && serviceAt(c)) {
      if (!c.fix) { c.fix = { t: t + REPAIR.wait, job: -1, k: 0, cost: 0, said: t }; say(); return; }
      const f = c.fix; if (t < f.t) return;
      if (f.job !== job) { f.job = job; f.from = wearOf(c, job); f.said = 0; }
      const w = wearOf(c, job), d = Math.min(w, dt / jobTime(job)), left = w - d; f.cost += d * jobPrice(job); f.k = f.from ? 1 - left / f.from : 1; let whole;
      if (job === BODY) { c.dmg = left > 0.001 ? left : 0; if (!c.dmg) { c.dents = []; whole = 1; } }
      else c.wear[job] = left > 0.004 ? Math.sign(c.wear[job]) * left : 0;
      if (whole || t - f.said > 200) { f.said = t; say({ whole }); }
      if (nextJob(c) >= 0) return;
    }
    const f = c.fix; if (!f) return;
    if (nextJob(c) < 0) c.wear = null;
    const cost = Math.round(f.cost), had = stash && p?.acct ? stash.coinsOf(p.acct) : 0, add = -Math.min(had, cost);
    say({ done: 1, whole: c.wear || c.dmg ? undefined : 1, cost: stash && p?.acct ? -add : cost }); c.fix = null; c.fixedAt = t;
    if (add) send(p, { t: 'coins', coins: stash.earn(p.acct, add), add, why: 'repair' });
  }
  /* of the hundreds of cars that stand about the city (city-cars.mjs) only a few matter to one bot or one bullet: those within
     BY metres of the bot, looked for anew every BY_MS, and those whose middle lies within 4 m of the bullet's way */
  const BY = 70, BY_MS = 300;
  function carsBy(p) {
    const t = now(), b = p.carsBy; if (b && t >= b.t && t - b.t < BY_MS && b.n === cars.size) return b.l;
    const l = []; for (const c of cars.values()) if (Math.abs(c.x - p.x) < BY && Math.abs(c.z - p.z) < BY) l.push(c);
    p.carsBy = { t, n: cars.size, l }; return l;
  }
  function carsAlong(o, d, len) {
    const l = [], q = Math.hypot(d[0], d[2]) || 1e-9, ux = d[0] / q, uz = d[2] / q, end = len * q + 4;
    for (const c of cars.values()) { const x = c.x - o[0], z = c.z - o[2], s = x * ux + z * uz; if (s > -4 && s < end && Math.abs(x * uz - z * ux) < 4) l.push(c); }
    return l;
  }
  const inCar = p => p.drive || p.ride || null;   // the car he sits in, at the wheel or not
  const together = (a, b) => !!inCar(a) && inCar(a) === inCar(b);   // in one car: their shots out of its windows pass each other by
  const seatNo = p => p.ride ? p.ride.riders.indexOf(p.id) + 1 : 0;
  /* his place in it is free again. A car let go on the move (its driver stepped out or was killed) is taken to its stop by
     his page (c.by, 'shove'): the pages know the decks of the bridges, the kerbs and the asphalt, the ground of the
     server has none of them — rolled here, a car whose driver died on a bridge fell through it into the river */
  function vacate(p) {
    const c = inCar(p), wheel = !!p.drive;
    p.drive = p.ride = null;
    if (!wheel) { c.riders = c.riders.map(id => id === p.id ? 0 : id); return; }
    Object.assign(c, { driver: 0, steer: 0, slip: 0, brakeCode: null, spinCode: null, ax: 0, ay: 0 });
    if (Math.hypot(c.v || 0, c.vl || 0) > 0.3 && p.conn) { c.by = p.id; c.byT = now(); } else letStand(c);
  }
  const letStand = c => { Object.assign(c, { by: 0, v: 0, vl: 0, r: 0, rise: 0 }); forgetMotion(c); };
  // the wheels of a car nobody holds: the ground under them, on a deck the server's ground does not know — where the car stands
  const standing = c => wheelSpots(c).map(([x, z], i) => {
    const g = world.ground(x, z, c.y), S = CAR_SPEC[c.kind];
    const down = c.wear ? WEAR.sag * S.wheelR * c.wear[5 + i] : 0;   // on a flat tyre it sits lower
    return (g < c.y - 1.5 && Math.abs(c.roll || 0) < 1 ? c.y + (i < 2 ? 0.5 : -0.5) * S.wb * Math.tan(c.pitch || 0) + (i % 2 ? 0.5 : -0.5) * S.track * Math.tan(c.roll || 0) : g) - down;
  });
  // the seats changed: a new driver (or none) comes with the car's pose, the passengers alone leave a moving car's motion as it is
  const seatsMsg = (c, wheel) => (wheel ? carMsg(c) : sendAll({ t: 'riders', id: c.id, r: c.riders }));
  function leaveCar(p) {
    const c = inCar(p), wheel = !!p.drive; if (!c) return;
    vacate(p); if (p.dac && !wheel) p.dac.move = p.dac.drop = null;   // carried until now: his own steps are counted anew
    if (c.orphan && !occupied(c)) { shelve(c); cars.delete(c.id); sendAll({ t: 'carGone', id: c.id }); } else seatsMsg(c, wheel);
  }
  function sitDown(p, c, i) {   // i: 0 the wheel, 1… a passenger's place
    const wheel = !!p.drive || !i;
    if (inCar(p)) vacate(p);
    if (i) { c.riders = c.riders.map((id, k) => k === i - 1 ? p.id : id); p.ride = c; } else { c.driver = p.id; p.drive = c; c.by = 0; }
    if (p.dac) p.dac.move = p.dac.drop = null;
    p.free = true; p.eye = 1.1; carry(p, c, i); p.fallTop = p.y; seatsMsg(c, wheel);
  }
  function carry(p, c, i) { [p.x, p.y, p.z] = seatOf(c, i); }
  // the way of a car on the move, and where a snapshot made at t has it (even.mjs)
  const carPath = (c, t, made) => (c.path ||= evenPath([3, 5])).add(t, [c.x, c.y, c.z, c.yaw, c.pitch || 0, c.roll || 0, c.v || 0, c.steer || 0, c.slip || 0, c.vl || 0, c.r || 0], made);
  function carTold(c, t) {
    const a = c.path?.at(t); if (!a) return c;
    const [x, y, z, yaw, pitch, roll, v, steer, slip, vl, r] = a; return { kind: c.kind, x, y, z, yaw, pitch, roll, v, steer, slip, vl, r };
  }
  const carryRiders = c => c.riders.forEach((id, k) => { const q = id && players.get(id); if (q) carry(q, c, k + 1); });
  // a car lost to the water: its middle where the bed lies deeper than most of its height (src/world/water-depth.mjs,
  // the page's own judge in src/game/vehicles.js) — its owner may call a new one from the garage beside him
  const drowned = c => !!world.waterDepth && isCarKind(c.kind) && carDrowned(c, world.water?.(c.x, c.z), world.waterDepth(c.x, c.z));
  // the plain cars that stand about the open city, nobody's (city-cars.mjs); opts.city: their places
  const city = opts.city && !arena ? createCityCars({ cars, players, now, say: carMsg, drowned, places: opts.city }) : null;
  if (city) timers.push(setInterval(city.step, CITY.stepMs));
  function dropCar(p) {
    leaveCar(p); const c = cars.get(p.id); if (!c) return;
    if (occupied(c)) { c.orphan = true; return; }   // others sit in it: they are not put out on the road
    shelve(c); cars.delete(p.id); sendAll({ t: 'carGone', id: p.id });
  }
  // the run-over: the bodies the moving car met (its whole box and 0.3 m round it, at the knees) take (v − 3)·7 and a throw
  function runOver(p, c, t0, way = p.dac ? p.dac.speed * 1.3 + 2 : Infinity) {
    // the speed is the page's word: a standing car that says 60 m/s hurts nobody. The way it covered is the server's own
    const sp = Math.min(Math.abs(c.v), way); if (sp < RUN.minV || (MATCH && roundOver)) return;
    const dir = Math.sign(c.v), fx = -Math.sin(c.yaw) * dir, fz = -Math.cos(c.yaw) * dir, rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
    for (const q of players.values()) {
      if (q === p || !q.alive || inCar(q) || ally(p, q) || t0 <= q.protectUntil || t0 - (q.runAt || 0) < RUN.gapMs) continue;
      if (!inBody(c, q.x, q.y - q.eye + 0.3, q.z, 0.3)) continue;
      q.runAt = t0;
      hurt(p, q, Math.round(Math.min(RUN.max, (sp - 3) * RUN.k)), 0, W_CAR, [c.x, c.y + 0.6, c.z], [fx, 0, fz]);
      hitBody(c, q.x, q.z);
      if (!q.alive) continue;
      const side = Math.sign(toLocal(c, q.x, q.z)[1] || 1);   // thrown along the car and off the side it was met by, a little up
      const vx = (fx * 0.7 + rx * side * 0.5) * sp, vz = (fz * 0.7 + rz * side * 0.5) * sp, vy = Math.min(7, 2 + sp * 0.2);
      if (q.bot) { q.bot.kx += vx; q.bot.kz += vz; q.bot.vy = (q.bot.vy || 0) + vy; }
      else push(q, vx, vy, vz);
    }
  }
  /* the crash: the car c has told its motion, and the change of its speed no tyre could make hurts everybody in it by his seat
     (crew.mjs). It is nobody's, unless another driver ran into them: then it is his — his own team is spared, as by his
     bullets. Not in the water: it takes the car softly, as it takes a man who falls into it */
  function crash(c, t0) {
    const J = jolt(c, t0); if (!J || Math.hypot(...J.d) <= CRASH.safe || (MATCH && roundOver)) return;
    const ws = world.water ? world.water(c.x, c.z) : null; if (ws != null && c.y < ws) return;
    const o = rammer(c, J, cars.values(), t0); J.by = (o && (o.driver || o.by)) || J.by;
    const by = players.get(J.by), l = Math.hypot(J.d[0], J.d[2]) || 1;
    [c.driver, ...c.riders].forEach((id, i) => {
      const v = id && players.get(id); if (!v || !v.alive || t0 <= v.protectUntil || (by && by !== v && spares(by, v))) return;
      const all = crashHurt(c, J.d, i), dmg = all - (J.done[id] || 0); if (dmg < 1) return;
      J.done[id] = all; hurt(by || v, v, dmg, 0, W_CRASH, [v.x - 3 * J.d[0] / l, v.y, v.z - 3 * J.d[2] / l]);   // from the side that was struck
    });
  }
  /* knocked down by the public transport of the timetable: the trams, the buses and the trains run on the pages
     (src/transit), the page that saw one meet a body reports it — its own player, or a bot it sees (the bots are nobody's,
     so a lying page gains nothing by them; another human is judged by his own page). The body must stand near where the
     page saw it; it takes (v − 1)·30 from nobody (as a fall: no kill credited) and is thrown along the vehicle and off
     its side, a little up. k: 0 a tram, 1 a bus, 2 a train; f: the vehicle's way; s: the side the body was met on, ±(fz, −fx) */
  function transitHit(p, m, t0) {
    const q = players.get(m.id); if (!q || (q !== p && !q.bot) || !q.alive || inCar(q) || (MATCH && roundOver)) return;
    if (t0 <= q.protectUntil || t0 - (q.runAt || 0) < TH.gapMs) return;
    const sp = Math.max(0, num(m.v, TH.vMax)); if (sp < TH.minV) return;
    if (Math.hypot(num(m.x, HX) - q.x, num(m.z, HY) - q.z) > TH.near) return;
    let fx = num(m.fx, 1), fz = num(m.fz, 1); const l = Math.hypot(fx, fz); if (l < 0.5) return; fx /= l; fz /= l;
    const side = num(m.s, 1) < 0 ? -1 : 1, rx = fz * side, rz = -fx * side, w = m.k === 2 ? W_TRAIN : m.k === 1 ? W_BUS : W_TRAM;
    q.runAt = t0;
    hurt(q, q, Math.round(Math.min(TH.max, (sp - 1) * TH.k)), 0, w, [q.x - fx, q.y - 0.6, q.z - fz], [fx, 0, fz]);
    if (!q.alive) return;
    const vx = (fx * 0.8 + rx * 0.5) * sp, vz = (fz * 0.8 + rz * 0.5) * sp, vy = Math.min(7, 2 + sp * 0.2);
    if (q.bot) { q.bot.kx += vx; q.bot.kz += vz; q.bot.vy = (q.bot.vy || 0) + vy; }
    else push(q, vx, vy, vz);
  }
  const sendAll = m => { const s = JSON.stringify(m); for (const p of players.values()) if (p.conn) p.conn.send(s); };
  // the chat feed of the admin panel (opts.onChat, admin.mjs): the players' lines, the team lines, the server's own lines
  // and the admin's
  const chatOut = (kind, line) => { if (opts.onChat) try { opts.onChat({ srv: opts.id || 1, kind, ...line }); } catch (e) { /* the feed never breaks the fight */ } };
  const all = m => { sendAll(m); if (m.t === 'chat') chatOut('sys', { text: m.text }); };
  // how long a ban or a mute still holds, for the player's line: minutes, hours, days
  const spanRu = ms => { const m = Math.max(1, Math.ceil(ms / 60000)); return m < 120 ? m + ' мин' : m < 2880 ? Math.round(m / 60) + ' ч' : Math.round(m / 1440) + ' дн'; };
  const humans = () => [...players.values()].filter(p => !p.bot);
  const nameBase = s => String(s || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 16) || 'Игрок';
  const taken = n => [...players.values()].some(p => p.name === n);
  function cleanName(s) {
    let n = nameBase(s), base = n, k = 2;
    while (taken(n)) n = base.slice(0, 13) + '#' + k++;
    return n;
  }
  const validKey = k => typeof k === 'string' && /^[0-9a-f]{16,64}$/i.test(k), lb = opts.board || null;   // the leaderboard (leaderboard.mjs): only the humans who sent a key are in it
  const acc = opts.accounts || null;   // accounts (accounts.mjs): when on, a join whose key is not an account key is refused — guests are not let in
  // the teams of the players (teams.mjs, social.mjs): clans(nick) gives the team of an account — {id, tag, name} or null.
  // There are no sides: everybody fights for himself, and the members of one team are the only allies — their bullets,
  // grenades and fire spare each other, the team chat reaches them, they appear together, the storm is won by the last
  // team standing and a temple of the «Царь горы» is held for the whole team. The tag rides the board: [DVN] Nick.
  const clans = opts.clans || null;
  const sameClan = (a, b) => !!(a.clan && b.clan && a.clan.id === b.clan.id);
  // who is spared: the own team of the players. The siege draws its own lines: the
  // participants of one side spare each other whatever their teams, and the bystanders are spared by the event (and
  // spare it) — the reconstruction is a closed battle (siegeFight below)
  const ally = (a, b) => {
    if (a === b) return false;
    if (siegeFight()) { const sa = a.siege, sb = b.siege; if (sa && sb) return sa === sb; if (sa || sb) return true; }
    return sameClan(a, b);
  };
  // who is on one radio wave: the own team; in the siege the own side, whatever the teams
  const onAir = (a, b) => (siegeFight() && a.siege && b.siege ? a.siege === b.siege : sameClan(a, b));
  const clanOf = p => { const c = clans && p.acct ? clans(p.acct) : null; return c ? { id: c.id, tag: c.tag, name: c.name } : null; };
  // the chosen character rides the board: a key of CHARS in src/game/avatar.js; empty — the operator
  const CHARS = ['soldier', 'spartan', 'alien', '2b', 'stalker', 'gunslinger', 'ninja', 'striker', 'fox'];
  const cleanChar = s => (typeof s === 'string' && CHARS.includes(s) ? s : '');
  // the bots wear their own figures, never one a player can pick (bot: true in CHARS of avatar.js): a bot is told at a glance
  const BOT_CHARS = ['mask', 'bw'];
  const GUARD_CHAR = 'guard', MUSKET_GUN = { ...WEAPONS[MUSKET.w], ...MUSKET }, wepOf = (p, w) => (p && p.musket && w === MUSKET.w ? MUSKET_GUN : WEAPONS[w]);   // the guard of the fortress (garrison.mjs)
  const botChar = () => BOT_CHARS[Math.random() * BOT_CHARS.length | 0];
  // the Tab scoreboard reads more than the score: the round's damage and accuracy, the ping of a human (a bot has none),
  // and who is on their feet — so the held table shows the live round, not only the kills
  const board = () => [...players.values()].map(p => ({ id: p.id, name: p.name, kills: p.kills, deaths: p.deaths, bot: !!p.bot, char: p.char, dmg: Math.round(p.st.dmg), acc: p.st.shots ? Math.round(100 * p.st.hitShots / p.st.shots) : 0, ping: p.bot ? undefined : Math.round(p.rtt), alive: p.alive, mark: p.markUntil > now() || undefined, tag: p.clan ? p.clan.tag : undefined, clan: p.clan ? p.clan.id : undefined, side: (siegeFight() && p.siege) || undefined }));   // side: of the siege while it is fought — the page marks his own side green and the other red
  // whole to who has none yet and to a page of before 26.12.2026, to the others what changed since the last time (wire.mjs)
  const changes = tableChanges();
  function sendBoard() {
    const rows = board(), m = changes(rows), short = m && JSON.stringify(m); let whole = '';
    for (const p of players.values()) if (p.conn) {
      if (p.table) { if (short) p.conn.send(short); continue; }
      p.conn.send(whole ||= JSON.stringify({ t: 'board', board: rows })); p.table = p.wire;
    }
  }
  // a spot next to a living teammate of p's team (who passes ok), facing as he faces: the team appears together
  function besideMate(p, ok = () => true) {
    if (!p.clan) return null;
    const q = [...players.values()].find(q => q !== p && q.alive && sameClan(p, q) && ok(q)); if (!q) return null;
    const a = Math.random() * 6.283, r = 3 + Math.random() * 5, [x, z] = walkSpot(q.x + Math.cos(a) * r, q.z + Math.sin(a) * r);
    return [x, z, q.yaw];
  }
  // the teams changed (social.mjs): every human takes his team again; the board carries the new tags
  function refreshClans() {
    let changed = false;
    for (const p of players.values()) {
      if (p.bot || !p.acct) continue;
      const c = clanOf(p), was = p.clan ? p.clan.id + '/' + p.clan.tag : '', is = c ? c.id + '/' + c.tag : '';
      if (was !== is) { p.clan = c; changed = true; }
    }
    if (changed) sendBoard();
  }
  const newPlayer = () => ({ id: nextId++, conn: null, bot: null, name: '', char: '', joined: false, joinedAt: 0, x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0, hp: 0, alive: false, kills: 0, deaths: 0, st: { shots: 0, hitShots: 0, dmg: 0, heads: 0 }, wep: 0, lastShot: 0, lastNade: 0, nades: 0, smokes: 0, napalms: 0, lastChat: 0, eye: 1.7, rtt: 80, hist: [], shown: [], path: evenPath([3]), made: sentClock(), diedAt: 0, knifeAt: 0, knifeNext: 0, flags: 0, protectUntil: 0, t: 0, msgs: 0, win: now(),
    mag: WEAPONS.map(w => w.mag), reserve: RESERVE.slice(), meds: 0, reloadDone: 0, reloadW: 0, lastMed: 0, markUntil: 0,
    attach: WEAPONS.map(() => null),
    loadout: LOADOUT.slice(), pack: PACK.slice(),   // two equipped guns + the backpack (guns and stored items); one sight mounted per weapon
    issued: {}, kitted: false, hurtAt: 0, woundAt: 0, healAcc: 0, car: null, quiet: null, quietAt: 0 });   // issued: the free kit lent by the fight (key → count, ECON in combat.mjs); kitted: the body carries its kit (false after a death: the next spawn lends the free one); hurtAt: the last blow of another; woundAt: the last damage of any kind, healAcc: the part of a hp grown since (stepRegen)
  // where the player stood at time t (the shooter saw the target in the past: lookBack in ac-network.mjs);
  // the eye height, the heading and the aim's pitch (the arms swing with the gun) are rewound with the position, so a
  // crouch or a turn back then counts as it looked
  // from his own states, or (h = p.shown) from the snapshots, exactly as the pages draw him: a snapshot tells where he was
  // a little before it (even.mjs), and at a run that is half a metre and more
  function poseAt(p, t, h = p.hist) {
    const cur = { x: p.x, y: p.y, z: p.z, eye: p.eye, yaw: p.yaw, pitch: p.pitch || 0 };
    if (!h.length || (t >= h[h.length - 1][0] && h === p.hist)) return cur;
    const at = e => ({ x: e[1], y: e[2], z: e[3], eye: e[4] ?? 1.7, yaw: e[5] ?? 0, pitch: e[6] ?? 0 });
    if (t <= h[0][0]) return at(h[0]);
    for (let i = h.length - 1; i > 0; i--) if (h[i - 1][0] <= t) {
      const a = h[i - 1], b = h[i], k = (t - a[0]) / Math.max(1, b[0] - a[0]), l = (u, v) => u + (v - u) * k;
      let dy = (b[5] ?? 0) - (a[5] ?? 0); dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      return { x: l(a[1], b[1]), y: l(a[2], b[2]), z: l(a[3], b[3]), eye: l(a[4] ?? 1.7, b[4] ?? 1.7), yaw: (a[5] ?? 0) + dy * k, pitch: l(a[6] ?? 0, b[6] ?? 0) };
    }
    return at(h[h.length - 1]);
  }
  // ---- where somebody appears: away from the others. It was a random spot of the field for a bot (a step from the
  // player as likely as anywhere) and, in an arena, the one base point farthest from the enemies within twelve metres
  // (five points for the whole arena: the bots of a squad came up in heaps of three or four, the player among them).
  // Now a few candidate spots are judged by their nearest living foe (p's allies do not count; p may be null):
  // a pair with a human in it keeps SPAWN.human apart, two bots SPAWN.gap — a spot nearer is the last resort; past
  // SPAWN.far every spot is as good (the random jitter picks among them, so the bots spread over the field rather than
  // heap in its farthest corner); and of the best few a spot no foe within SPAWN.seen can see wins (the humans always
  // look; the bots only for a human who appears — they would open fire on him once his protection is off).
  // the eyes of a player who has just appeared are not reported yet (spawn stands him at 1.7): his ground plus the height
  const seesSpot = (q, x, z) => { const ey = !q.bot && q.free ? world.ground(q.x, q.z) + 1.7 : q.y, ty = world.ground(x, z) + 1.6, dx = x - q.x, dy = ty - ey, dz = z - q.z, d = Math.hypot(dx, dy, dz); return d < 2 || (world.sightPath || world.freePath)([q.x, ey, q.z], [dx / d, dy / d, dz / d], d) >= d - 1.5; };
  // cands: [x, z, bonus]; fieldR: the radius of the field — a small one caps far at its half, or everybody would come up
  // on its rim, as far from the fight as it goes; null when there is no candidate
  function spawnPick(p, cands, fieldR) {
    if (!cands.length) return null;
    const duty = !!p?.bot?.guard, foes = [...players.values()].filter(q => q.alive && q !== p && (!p || !ally(p, q)) && !(duty && q.bot?.guard)), me = !!p && !p.bot, city = HUBS && !!p?.bot, far = Math.min(SPAWN.far, (fieldR || Infinity) / 2);
    const rated = cands.map(([x, z, bonus]) => {
      let dmin = Infinity, close = false; const eyes = [];
      for (const q of foes) {
        const d = Math.hypot(q.x - x, q.z - z), withHuman = me || !q.bot;
        if (d < dmin) dmin = d;
        if (d < (withHuman ? city ? SPAWN_CITY.human : SPAWN.human : SPAWN.gap)) close = true;
        if (withHuman && d < (city ? SPAWN_CITY.seen : SPAWN.seen)) eyes.push(q);
      }
      return { x, z, eyes, close, s: (close ? -1000 : 0) + Math.min(dmin, far) + (bonus || 0) + Math.random() * SPAWN.jitter };
    }).sort((a, b) => b.s - a.s);
    for (const c of rated.slice(0, SPAWN.looks)) if (!c.close && !c.eyes.some(q => seesSpot(q, c.x, c.z))) return [c.x, c.z];
    return [rated[0].x, rated[0].z];
  }
  // where somebody appears in an arena: a spot of a base (the bases are everybody's; each is a disc round its point,
  // a tenth of the arena radius), the one farthest from the foes; a bot, when every base is crowded, comes up in the
  // open arena instead (between its middle and its edge). Facing the middle of the arena
  function basePoint(p) {
    const A = fieldArena(), pts = A.bases.flat(), zr = Math.max(SPAWN.zone[1], Math.min(SPAWN.zone[2], A.r * SPAWN.zone[0]));
    const inside = (x, z) => Math.hypot(x - A.cx, z - A.cz) < A.r - 8 && world.walkable(x, z), cands = [];
    for (const [bx, bz] of pts) {
      cands.push([bx, bz, SPAWN.baseBonus]);   // the point itself stands on something walkable (walkSpot at the start)
      for (let k = 0; k < 6; k++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * zr, x = bx + Math.cos(a) * r, z = bz + Math.sin(a) * r; if (inside(x, z)) cands.push([x, z, SPAWN.baseBonus]); }
    }
    if (p && p.bot) for (let k = 0; k < SPAWN.tries; k++) { const a = Math.random() * 6.283, r = A.r * (0.15 + 0.7 * Math.sqrt(Math.random())), x = A.cx + Math.cos(a) * r, z = A.cz + Math.sin(a) * r; if (inside(x, z)) cands.push([x, z, 0]); }
    const [x, z] = spawnPick(p, cands, A.r) || pts[Math.floor(Math.random() * pts.length)];
    return [x, z, Math.atan2(A.cx - x, A.cz - z) + Math.PI];   // facing the middle of the arena
  }
  // where a bot appears in the open city (and anybody the game itself puts back on his feet): a walkable spot of the
  // field, the best of SPAWN.tries by spawnPick. A bot of a district: by one of its places (a filling station, a car
  // service, a shop, a stop), in no closed yard it could not leave, and rather not where the people come up
  const crowded = (x, z) => PLACES.some(q => Math.abs(q[2] - x) < SPAWN_CITY.place && Math.abs(q[3] - z) < SPAWN_CITY.place && Math.hypot(q[2] - x, q[3] - z) < SPAWN_CITY.place);
  function areaPoint(p = null) {
    const hub = p && p.bot && p.bot.hub, A = hub || area, cands = [], spots = hub?.spots || [], sum = spots.reduce((a, s) => a + s.w, 0);
    if (hub && hub === FORT && p.bot.guard) { const G = p.bot.guard, s = G.k === 'post' ? world.garrison.posts[G.i] : world.garrison.beat[Math.floor(G.i * world.garrison.beat.length / 4) % world.garrison.beat.length]; cands.push([s.x, s.z, 120]); }   // on his post, if nobody is by to see him appear
    for (let k = 0; k < SPAWN.tries; k++) {
      const a = Math.random() * 6.283; let x, z;
      if (sum && k < SPAWN.tries * 0.75) { let u = Math.random() * sum, i = 0; while (i < spots.length - 1 && (u -= spots[i].w) > 0) i++; const s = spots[i], r = 5 + Math.random() * s.r; x = s.x + Math.cos(a) * r; z = s.z + Math.sin(a) * r; }
      else { const r = Math.sqrt(Math.random()) * (A.r - 20); x = A.cx + Math.cos(a) * r; z = A.cz + Math.sin(a) * r; }
      if (world.walkable(x, z) && (!hub || !world.waterAt?.(x, z)) && (!hub || brain.roomy(x, z, A, true))) cands.push([x, z, hub ? (sum && k < SPAWN.tries * 0.75 ? 40 : 0) - (crowded(x, z) ? 80 : 0) : 0]);
    }
    const best = spawnPick(p, cands, A.r);
    return best ? [best[0], best[1], Math.random() * 6.283] : [...walkSpot(A.cx, A.cz), 0];
  }
  // the duty of a bot in the guard of the fortress, null: there are guards enough. Who has one keeps it past his death
  const guardShare = n => Math.min(GUARD.max, Math.round(n * GUARD.share));   // of a population of n
  function dutyFor(p) {
    if (!FORT) return null;
    const bots = [...players.values()].filter(q => q.bot && q !== p), on = bots.map(q => q.bot.guard).filter(Boolean);
    if (on.length >= guardShare(Math.max(botTarget, bots.length + 1))) return null;   // of the population asked for, not of the bots left: players do not thin the guard out
    if (p.bot.guard) return { k: p.bot.guard.k, i: p.bot.guard.i };
    const free = DUTIES.find(d => !on.some(G => G.k === d.k && G.i === d.i)); return free ? { ...free } : null;
  }
  // the soldier of the guard and his musket, nothing else; a bot whose duty is over is one of the others again
  function armGuard(p) {
    const on = !!p.bot.guard, was = p.char; if (on === !!p.musket) { if (on) load(); return; }
    p.musket = on; p.char = on ? GUARD_CHAR : botChar();
    if (on) { p.bot.gun = p.bot.role; p.bot.role = p.wep = MUSKET.w; load(); } else { p.bot.role = p.wep = p.bot.gun; newKit(p); }
    if (was !== p.char && p.joined) boardDue = true;
    function load() { p.loadout = [MUSKET.w, 3]; p.pack.fill(null); p.attach.fill(null); p.mag.fill(0); p.reserve.fill(0); p.mag[MUSKET.w] = MUSKET.mag; p.reserve[MUSKET.w] = MUSKET.rounds; p.nades = p.smokes = p.napalms = 0; }
  }
  let boardDue = false;
  // the district of a bot that appears (HUBS): the one with the fewest bots against its share of all of them; a tie
  // goes to chance. Each death draws anew, so a district emptied by a fight is filled again first
  function hubFor(p) {
    const bots = [...players.values()].filter(q => q.bot && q !== p), n = bots.length + 1, sum = HUBS.reduce((a, h) => a + h.w, 0);
    let best = null, bs = -Infinity;
    for (const h of HUBS) { const s = h.w / sum * n - bots.filter(q => q.bot.hub === h).length + Math.random() * 0.1; if (s > bs) { bs = s; best = h; } }
    return best;
  }
  const floorOf = (x, z) => world.floorAt ? world.floorAt(x, z) : world.ground(x, z);   // where a bot is put: on the floor of a house, not on the ground under it
  // a human who appears (where he chose, by a teammate, at a base): the idle bots round him are sent elsewhere — the
  // bots were there before him. Only a
  // bot out of any fight (no target, no threat and no hit for a few seconds) that no other human stands near enough to
  // watch it go; the guard of the fortress, the pilgrims of the race and the sides of the siege keep their places, and the storm keeps everybody's
  function clearAround(p) {
    if (stormFight() || siegeFight()) return;
    const t = now();
    for (const b of players.values()) {
      const k = b.bot;
      if (!k || !b.alive || k.pilgrim || k.guard || b.siege || ally(p, b) || Math.hypot(b.x - p.x, b.z - p.z) >= (HUBS && !fieldArena() ? SPAWN_CITY.clear : SPAWN.clear)) continue;
      if (k.target || t - k.threatAt < 4000 || t - k.hurtAt < 4000) continue;
      if ([...players.values()].some(q => !q.bot && q !== p && q.joined && Math.hypot(q.x - b.x, q.z - b.z) < SPAWN.seen)) continue;
      const [x, z, yaw] = fieldArena() ? basePoint(b) : areaPoint(b);
      b.x = x; b.z = z; b.y = floorOf(x, z) + 1.7; b.eye = 1.7; b.yaw = yaw; b.fallTop = b.y; b.hist.length = b.shown.length = 0; b.path.clear();
      k.vy = 0; k.fallTop = 0; k.kx = k.kz = 0; k.lad = null; k.gl = null; k.path = null; k.cover = null; k.alertCover = null; k.lastSeen = null; k.alert = null; k.crouch = false; k.rest = null; k.goal = null;
      all({ t: 'alive', id: b.id });   // the page drops its interpolation of the bot: it stands at the new spot at once
    }
  }
  /* A page that measures its video card (src/game/gpu-test.js) stands still for a minute with parts of the picture left
     out, and the bots shot its player meanwhile. He asks for the protection of a spawn for that time, and has it while he
     does nothing with it: a step, a shot, a grenade or a car ends it at once. Not from the middle of a fight, not in the
     storm or the siege, and not again and again (QUIET, combat.mjs). */
  function quiet(p, on, t) {
    if (!on) { endQuiet(p, t, QUIET.afterMs); return; }
    const calm = QUIET.calmMs - (t - Math.max(p.woundAt, p.lastShot, p.lastNade)), again = p.quietAt ? QUIET.againMs - (t - p.quietAt) : 0;
    const why = inCar(p) ? 'car' : stormFight() || siegeFight() || p.siege ? 'event' : calm > 0 ? 'hurt' : again > 0 ? 'again' : '';
    if (!why) { p.quietAt = t; p.quiet = { x: p.x, z: p.z }; p.protectUntil = t + QUIET.ms; }
    send(p, { t: 'measure', on: !why, why: why || undefined, left: why === 'hurt' ? calm : why === 'again' ? again : undefined });
  }
  function endQuiet(p, t, after = 0) { if (p.quiet) { p.quiet = null; p.protectUntil = Math.min(p.protectUntil, t + after); } }
  function stepQuiet(t) {
    for (const p of players.values()) if (p.quiet && (!p.alive || inCar(p) || t > p.protectUntil || Math.hypot(p.x - p.quiet.x, p.z - p.quiet.z) > QUIET.step)) endQuiet(p, t);
  }
  timers.push(setInterval(() => stepQuiet(now()), 200));
  function spawn(p, x, z, yaw, exact, body) {   // exact: the point stands (the circle of the storm), not the arena base or the bot's own pick; body: he comes back into it (comeback.mjs), its health and rounds
    if (p.bot && p.bot.pilgrim && (!holy || p.bot.pilgrim !== holy.id)) p.bot.pilgrim = 0;   // the race is over: the pilgrim is a bot of the city again
    leaveCar(p);   // put somewhere else while in a car: the car stays where it was
    if (exact) { /* as given */ } else if (fieldArena()) [x, z, yaw] = basePoint(p); else if (p.bot) { if (HUBS && !p.bot.pilgrim) { p.bot.guard = dutyFor(p); p.bot.hub = p.bot.guard ? FORT : hubFor(p); } [x, z, yaw] = p.bot.pilgrim ? hillSpot(p) : areaPoint(p); }   // a pilgrim of the race comes back by the hill
    p.x = num(x, HX); p.z = num(z, HY); p.y = p.bot ? floorOf(p.x, p.z) + 1.7 : p.dac ? world.ground(p.x, p.z) + 1.7 : 1.7; p.yaw = num(yaw, 10); p.pitch = 0; p.flags = 0; p.hp = body ? body.hp : R.hp; p.woundAt = 0; p.healAcc = 0; p.alive = true; p.burnUntil = 0; p.quiet = null; p.protectUntil = now() + R.protectMs; p.t = now(); p.free = true; p.hist.length = p.shown.length = 0; p.path.clear(); if (!p.kitted) newKit(p); p.eye = 1.7; p.fallTop = p.y; if (p.bot) { p.bot.vy = 0; p.bot.fallTop = 0; p.bot.lad = null; p.bot.gl = null; }
    if (p.dac) { p.dac.reset(); p.dac.lifeStart = now(); }
    p.mag = WEAPONS.map(w => w.mag); p.reserve = RESERVE.slice(); p.reloadDone = 0; p.lastMed = 0;
    if (body?.carry) { p.mag = body.carry.mag.slice(); p.reserve = body.carry.reserve.slice(); }
    refill(p, 'med'); refill(p, 'nade'); refill(p, 'smoke'); refill(p, 'napalm');   // the kits and grenades stored in the pack top the ready belt up at once
    send(p, { t: 'spawn', back: body ? 1 : undefined, x: p.x, z: p.z, yaw: p.yaw, hp: p.hp, nades: p.nades, smokes: p.smokes, napalms: p.napalms, mag: p.mag, reserve: p.reserve, meds: p.meds, sights: looseSights(p), attach: p.attach, loadout: p.loadout, pack: p.pack, issued: p.issued }); all({ t: 'alive', id: p.id });   // a living body keeps what it carries; after a death it comes up with the free kit (newKit)
    if (p.bot && HUBS) armGuard(p);
    if (!p.bot) clearAround(p);   // the idle bots that stood on his spot go elsewhere
  }
  // damage dmg from attacker p to v (weapon w; zone 1 head, 0 torso, 2 legs, 3 arms; from = where it came from): the hit and
  // the hurt messages, and the kill
  const r3 = a => a && [+a[0].toFixed(3), +a[1].toFixed(3), +a[2].toFixed(3)];
  // the side a hidden shooter fired from, to ten degrees and without the distance: enough for the red arc on the screen,
  // too little to draw him behind the wall
  const bearing = (dx, dz) => { const k = Math.PI / 18, a = Math.round(Math.atan2(dx, dz) / k) * k; return [+Math.sin(a).toFixed(3), +Math.cos(a).toFixed(3)]; };
  function hurt(p, v, dmg, zone, w, from, bd, vf) {
    if (!v.alive || dmg <= 0) return; const t0 = now(), head = zone === 1;
    if (v.bot && p !== v) v.bot.hurtFrom = { x: p.x, z: p.z, at: t0, id: p.id };   // the bot turns on an attacker it cannot see (think in bots.mjs)
    v.hp -= dmg; v.woundAt = t0; v.healAcc = 0; if (p !== v) { v.hurtAt = t0; const d = dmg + Math.min(0, v.hp); p.st.dmg += d; if (p.prof) p.prof.add('dmg', d); } const side = bd && v.dac && p !== v && !v.dac.seen.has(p.id) ? bearing(from[0] - v.x, from[2] - v.z) : null; send(v, { t: 'hurt', by: p.id, hp: Math.max(0, v.hp), dx: side ? side[0] : from[0] - v.x, dz: side ? side[1] : from[2] - v.z, bd: side ? [-side[0], 0, -side[1]] : r3(bd), vf: vf == null ? undefined : +vf.toFixed(3), fall: w === W_FALL ? 1 : undefined, fire: w === W_FIRE ? 1 : undefined, storm: w === W_STORM ? 1 : undefined, drone: w === W_DRONE ? 1 : undefined, crash: w === W_CRASH ? 1 : undefined, edge: w === W_EDGE ? 1 : undefined, knife: isKnife(w) ? 1 : undefined, z: bd ? zone : undefined }); if (p !== v) send(p, { t: 'hit', id: v.id, head, zone, knife: isKnife(w) ? 1 : undefined, kill: v.hp <= 0, dmg: Math.min(dmg, dmg + Math.min(0, v.hp)) });
    if (v.hp > 0) return;
    if (v.dac) {
      v.dac.killer = p.id;
      history?.capture(p, v, serverId, armOf(w)?.name || 'Другое');
      if (v.dac.incident) send(v, { t: 'reportReady' });
    }
    v.alive = false; v.deaths++; v.diedAt = t0; v.streak = 0; if (v.prof) v.prof.add('deaths');
    leaveCar(v);   // the dead driver lets go: the car stops where he fell
    if (stormFight()) {   // the storm keeps the order of the fallen: the dead man's place goes to his page, and he is out of the match
      storm.deaths.push({ id: v.id, at: t0 }); if (v.mkey) match.out.add(v.mkey);
      if (v.conn) send(v, { t: 'stormDead', place: [...players.values()].filter(q => q.alive).length + 1, total: players.size, by: p === v ? (w === W_STORM ? 'storm' : '') : p.name, w });
    }
    if (v.markUntil) { v.markUntil = 0; all({ t: 'unmark', id: v.id }); }   // the cargo mark dies with its carrier
    if (p !== v) { p.kills++; earn(p, (v.bot ? ECON.botKill : ECON.kill) + (head ? ECON.head : 0), 'kill'); if (head) p.st.heads++; if (p.prof) { p.prof.add('kills'); if (head) p.prof.add('heads'); p.streak = (p.streak || 0) + 1; p.prof.max('best', p.streak); } }
    const killed = { t: 'kill', killer: p.id, victim: v.id, kn: p.name, vn: v.name, head, w, mus: p.musket && w === MUSKET.w ? 1 : undefined, zone: bd ? zone : undefined, bd: r3(bd), vf: vf == null ? undefined : +vf.toFixed(3) }, way = { dx: +(from[0] - v.x).toFixed(2), dz: +(from[2] - v.z).toFixed(2) };
    if (opts.dac && bd) for (const q of players.values()) send(q, q === p || q === v ? { ...killed, ...way } : killed);   // the way from the body to the shooter is for the two of them; the others' pages lay the body along bd
    else all({ ...killed, ...way });   // dx/dz: where the blow came from; bd: the bullet's own way at the hit — the body falls along it (ragdoll.js)
    dropBag(v, t0, p !== v && !p.bot);   // what he carried falls in a backpack where he fell, the gun out of his hands beside it (a bot killed by a human adds a little loot)
    if (siegeFight() && v.siege) siegeDrop(v);   // send the kill before the spawn: the client must not mark a freshly spawned player dead again
    sendBoard();   // after the siege let the fallen go: the table no longer counts him to a side
    if (p !== v && p.kills >= WIN) endRound(p);
  }
  // a fall from above the safe height hurts (FALL): the client reports the height it landed from — it knows the true
  // ground (the fortress ramparts, the bridges), the server's raw lidar does not. The report is capped by the drop the
  // server saw itself in the state stream (fallTop, the highest point since the last landing), so a number out of thin
  // air cannot kill; the bots fall in think() and report here the same way
  function fall(p, h) {
    if (!p.alive || (MATCH && roundOver)) return;   // the match is decided: no hurt until the next one
    const seen = Math.max(0, (p.fallTop ?? p.y) - p.y + 1);   // +1 m: the eye lowers on a crouch
    p.fallTop = p.y;
    const hh = Math.min(FALL.maxH, Math.max(0, h), seen);
    if (hh > FALL.safe) hurt(p, p, Math.round((hh - FALL.safe) * FALL.k), 0, W_FALL, [p.x, p.y, p.z]);
  }
  // the smoke and the napalm go off into a zone lying on the surface under them (the ground, or the roof they reached);
  // the zone lives in `zones` until its time is out — the fire burns whoever stands in its cells (stepZones), the smoke hides
  // the street from the bots' eyes (bots.mjs; its shape at a moment is smokeCore of combat.mjs, by t0 and dur). The page
  // draws both from the 'zone' message (src/game/nades.js); a late joiner gets durMs and what is left in 'hello'.
  // The fire's patch is its cells (napalmCells of combat.mjs: spread over the surface, stopped by the walls), sent as
  // [dx, dy, dz, on, off] from the burst; a cell a smoke puts out gets an earlier off ('fireOut' to the page).
  const surfaceAt = (x, y, z) => { const g = world.ground(x, z, y), b = world.buildingAt(x, z, y), top = b && (b.y ?? g + (b.top || 12)); return b && y > top - 0.6 ? top : g; };
  const cellsMsg = z => z.cells.map(c => [+(c.x - z.x).toFixed(2), +(c.y - z.y).toFixed(2), +(c.z - z.z).toFixed(2), c.on, c.off]);
  const zoneMsg = z => ({ id: z.id, kind: z.kind, x: z.x, y: z.y, z: z.z, r: z.r, durMs: z.dur, by: z.kind === 'fire' ? z.by : undefined, cells: z.cells ? cellsMsg(z) : undefined });
  function layZone(n) {
    const K = n.kind === 'smoke' ? SMOKE : NAPALM, y = surfaceAt(n.p[0], n.p[1], n.p[2]);
    const t0 = now(), z = { id: n.id, kind: n.kind === 'smoke' ? 'smoke' : 'fire', x: n.p[0], y, z: n.p[2], r: K.radius, t0, dur: K.durMs, until: t0 + K.durMs, by: n.by, lastTick: 0 };
    if (z.kind === 'fire') {
      z.cells = napalmCells(world, z.x, y, z.z);
      z.dur = Math.max(...z.cells.map(c => c.off)); z.until = t0 + z.dur;
    }
    zones.set(z.id, z);
    all({ t: 'zone', ...zoneMsg(z) });
    raid.lure(z.x, z.y + 0.5, z.z, z.dur);   // the drones of a raid turn to it (drones.mjs)
    douse(t0);   // a screen laid into a burning patch starts putting it out at once, a patch laid into a screen fizzles at once
  }
  // the smoke puts the fire out: a cell under a screen's dense core (smokeCore, as it stands now — it swells out of the
  // canister, so a smoke thrown into the fire quenches it from the canister outward) goes out in douseMs and never
  // lights again; a cell not lit yet does not light. The patch ends when its last cell is out.
  function smokeCoresAt(t) {
    const cores = [];
    for (const s of zones.values()) if (s.kind === 'smoke') { const c = smokeCore(s.r, t - s.t0, s.dur); if (c) cores.push({ x: s.x, y: s.y, z: s.z, rc: c.rc, hc: c.hc }); }
    return cores;
  }
  function douse(t) {
    const cores = smokeCoresAt(t);
    if (!cores.length) return;
    for (const z of zones.values()) {
      if (z.kind !== 'fire' || !z.cells) continue;
      const age = t - z.t0, out = [];
      z.cells.forEach((c, i) => {
        if (c.off <= age + NAPALM.douseMs) return;   // out already, or going out
        if (!cores.some(k => c.y > k.y - 1 && c.y < k.y + k.hc && Math.hypot(c.x - k.x, c.z - k.z) < k.rc + 0.3)) return;
        c.off = age < c.on ? c.on : Math.round(age + NAPALM.douseMs); out.push([i, c.off]);
      });
      if (!out.length) continue;
      z.dur = Math.max(...z.cells.map(c => c.off)); z.until = z.t0 + z.dur;
      all({ t: 'fireOut', id: z.id, cells: out });
    }
  }
  let lastDouse = 0;
  function stepZones() {
    const t = now();
    if (t - lastDouse >= NAPALM.tickMs) { lastDouse = t; douse(t); }
    for (const z of [...zones.values()]) {
      if (t >= z.until) { zones.delete(z.id); all({ t: 'zoneEnd', id: z.id }); continue; }
      if (z.kind !== 'fire' || roundOver || t - z.lastTick < NAPALM.tickMs) continue;
      z.lastTick = t;
      const thrower = players.get(z.by);   // a thrower who left: the fire burns on, the burnt is his own killer (as in a fall)
      const age = t - z.t0;
      burnCars(z, age);
      for (const v of players.values()) {
        if (!v.alive) continue;
        if (thrower && spares(thrower, v)) continue;   // teammates walk through their own napalm unburnt
        if (v !== thrower && t <= v.protectUntil) continue;
        if (Math.hypot(v.x - z.x, v.z - z.z) >= z.r + NAPALM.cellR) continue;
        const c = inCar(v), shut = !!c && !CAR_SPEC[c.kind].saddle;   // in a closed car the fire is under its floor: less of it, and it does not stick
        if (fireUnder(z.cells, age, v.x, c ? c.y : v.y - v.eye, v.z) < NAPALM.hot) continue;   // the feet in a burning cell, on its surface, not above it
        hurt(thrower || v, v, Math.round(NAPALM.dps * NAPALM.tickMs / 1000 * (shut ? FIRE_IN : 1)), 0, W_FIRE, [z.x, z.y + 0.3, z.z]);
        if (v.alive && !shut) { v.burnUntil = t + NAPALM.stickMs; v.burnBy = z.by; v.burnT = t; }   // the napalm sticks: it burns on out of the fire (stepBurns)
      }
    }
    stepBurns(t);
  }
  // the napalm stuck to a body burns on out of the fire (NAPALM.stickMs after its last tick in it, stickDps), credited to
  // the thrower; the water (the feet in a river or a pond) or a smoke's dense core puts it out at once — 'burnOut' tells
  // the pages (the flames on the body go out in a puff of steam, the own orange edge goes). A death or a new life ends it.
  let lastBurn = 0;
  function stepBurns(t) {
    if (t - lastBurn < NAPALM.tickMs) return; lastBurn = t;
    let cores = null;
    for (const v of players.values()) {
      if (!v.burnUntil) continue;
      if (!v.alive || roundOver || t >= v.burnUntil) { v.burnUntil = 0; continue; }
      if (t - v.burnT < NAPALM.tickMs) continue;   // still in the fire: its own burn is counted there
      const feet = v.y - v.eye, ws = world.water ? world.water(v.x, v.z) : null;
      cores ??= smokeCoresAt(t);
      const out = ws != null && feet < ws + 0.4 ? 'w' : cores.some(k => feet > k.y - 1 && feet < k.y + k.hc && Math.hypot(v.x - k.x, v.z - k.z) < k.rc) ? 's' : '';
      if (out) { v.burnUntil = 0; all({ t: 'burnOut', id: v.id, w: out }); continue; }
      const by = players.get(v.burnBy);
      hurt(by || v, v, Math.round(NAPALM.stickDps * NAPALM.tickMs / 1000), 0, W_FIRE, [v.x, feet, v.z]);
    }
  }
  function explode(n) {
    nades.delete(n.id);
    if (n.kind === 'smoke' || n.kind === 'napalm') { layZone(n); return; }
    // the frag's blast, or the smaller one of the launcher's round (GL): its reach, its blow, its push, its line in the kill feed
    const K = n.kind === 'gl' ? GL : NADE, W = n.kind === 'gl' ? W_GL : W_NADE;
    brain.noise(players.get(n.by) || null, n.p[0], n.p[1], n.p[2], SEE_HEAR.blast);   // a blast is heard far: the bots turn to it
    if (!n.wet) panes.blast(n.p[0], n.p[1], n.p[2], n.kind === 'gl' ? PANE_BLAST.gl : PANE_BLAST.nade);
    raid.lure(n.p[0], n.p[1], n.p[2], BLAST_MS);   // and so do the drones of a raid
    // under water (n.wet): the page throws a column of water (w: the surface) and the water takes the fragments — no blow
    all({ t: 'boom', id: n.id, x: n.p[0], y: n.p[1], z: n.p[2], w: n.wet ? +n.ws.toFixed(2) : undefined, k: n.kind === 'gl' ? 'gl' : undefined });
    if (roundOver || n.wet) return; const thrower = players.get(n.by);
    const blocked = (o, pt) => { const bx = pt[0] - o[0], by = pt[1] - o[1], bz = pt[2] - o[2], l = Math.hypot(bx, by, bz); return l > 0.6 && world.freePath(o, [bx / l, by / l, bz / l], l) < l - 0.7; };
    blastCars(n.p, K.radius, K.dmg / 100);
    for (const v of players.values()) {
      if (!v.alive || !thrower) continue; if (spares(thrower, v)) continue;   // the own side (the own team in the free-for-all) is spared
      const c = [v.x, v.y - 0.41 * v.eye, v.z], o = [n.p[0], n.p[1] + 0.3, n.p[2]], dx = c[0] - o[0], dy = c[1] - o[1], dz = c[2] - o[2], d = Math.hypot(dx, dy, dz);
      if (d >= K.radius || (v !== thrower && now() <= v.protectUntil)) continue;
      // two rays, chest and head: a corner that hides one leaves the other half the blow; only both closed is a bunker
      // (and the metal of the car he sits in holds the most of each)
      const head = [v.x, v.y - HIT.headDrop, v.z], open = ((blocked(o, c) ? 0 : blastThrough(inCar(v), o, c)) + (blocked(o, head) ? 0 : blastThrough(inCar(v), o, head))) / 2;
      if (!open) continue;
      const k = (1 - d / K.radius) * open, self = v === thrower ? K.self : 1;
      hurt(thrower, v, Math.round(K.dmg * k * self), 0, W, n.p);
      if (!v.alive || inCar(v)) continue;   // the dead stay where they fell, and nobody is thrown out of his seat
      // the blast throws too: a velocity away from the blast, fading with the damage, plus a kick up (NADE.push).
      // The player's client adds it to the jump and a decaying slide ('push'), a bot slides here on the server.
      // Right at the blast the direction is undefined — throw up and aside at random.
      let ux, uy, uz;
      if (d < 0.5) { const a = Math.random() * 6.283, l = Math.hypot(1, 0.8); ux = Math.cos(a) / l; uz = Math.sin(a) / l; uy = 0.8 / l; }
      else { ux = dx / d; uy = dy / d; uz = dz / d; }
      const s = K.push * k * self, vx = ux * s, vz = uz * s, vy = Math.max(0, uy) * s + K.pushUp * k * self;
      if (v.bot) { v.bot.kx += vx; v.bot.kz += vz; v.bot.vy = (v.bot.vy || 0) + vy; }
      else push(v, vx, vy, vz);
    }
  }
  // ---- the inventory: the server keeps the magazines and the reserve; a reload takes time and fills from the reserve ----
  const invMsg = p => send(p, { t: 'inv', mag: p.mag, reserve: p.reserve, nades: p.nades, smokes: p.smokes, napalms: p.napalms, meds: p.meds, sights: looseSights(p), attach: p.attach, loadout: p.loadout, pack: p.pack, issued: p.issued });
  // the sights ride in the backpack until mounted: the loose count the panel shows is what the pack holds
  const looseSights = p => Object.fromEntries(SIGHT_KEYS.map(s => [s, p.pack.filter(k => k === s).length]));
  // the ready belt (med kits, grenades of each kind) refills from the pack as it is spent, up to the cap of its kind
  const beltOf = { med: ['meds', INV.medMax], nade: ['nades', INV.nadeMax], smoke: ['smokes', INV.nadeMax], napalm: ['napalms', INV.nadeMax] };
  function refill(p, kind) {
    const [field, cap] = beltOf[kind];
    let n = p[field];
    for (let i = 0; i < p.pack.length && n < cap; i++) if (p.pack[i] === kind) { p.pack[i] = null; n++; }
    p[field] = n;
  }
  // ---- the kit, the stash and the dropped backpack (ECON in combat.mjs, stash.mjs). What a body carries is its own
  // (won, bought, brought from the stash) or lent by the fight (p.issued: the free kit — key → count, spent first, never
  // dropped and never banked). With the stash a human is lent the rifle and the pistol; without it (STASH=off) and every bot the full kit (PACK). A death drops the own things in a
  // backpack where the body fell; leaving the fight alive puts them back into the stash of the account.
  const stash = opts.stash || null;
  const FREE_FULL = { loadout: LOADOUT, pack: PACK }, FREE_SLIM = { loadout: LOADOUT, pack: PACK.map(() => null) };
  const freeOf = p => (stash && !p.bot ? FREE_SLIM : FREE_FULL);
  const gk = w => 'g' + w, gunOf = armOfKey;
  function newKit(p) {   // the free kit, all of it lent: the guns of the slots (and the pack), the starting grenades
    const F = freeOf(p);
    p.loadout = F.loadout.slice(); p.pack = F.pack.slice(); while (p.pack.length < INV.packSlots) p.pack.push(null);
    p.attach = WEAPONS.map(() => null);
    p.nades = NADE.count; p.smokes = SMOKE.count; p.napalms = NAPALM.count; p.meds = 0;
    p.issued = { nade: NADE.count, smoke: SMOKE.count, napalm: NAPALM.count };
    for (const w of [...p.loadout, ...p.pack]) if (typeof w === 'number') p.issued[gk(w)] = 1;
    p.kitted = true;
  }
  // the kit taken from the stash (stash.take) over the free one: its guns take their slots — a free gun it names becomes
  // the own one, a free gun it pushes out goes back to the fight — its sights go on them, its things into the pack
  function wearKit(p, kit) {
    if (!kit) return;
    const lo = p.loadout.slice();
    for (let s = 0; s < 2; s++) {
      const w = kit.guns[s]; if (!okArm(w)) continue;
      const at = lo.indexOf(w); if (at >= 0 && at !== s) lo[at] = lo[s];
      lo[s] = w; delete p.issued[gk(w)];
      const pi = p.pack.indexOf(w); if (pi >= 0) p.pack[pi] = null;
    }
    for (const w of p.loadout) if (!lo.includes(w) && p.issued[gk(w)]) { delete p.issued[gk(w)]; const pi = p.pack.indexOf(w); if (pi < 0) continue; p.pack[pi] = null; }
    p.loadout = lo;
    kit.guns.forEach((w, s) => { const a = kit.attach[s]; if (okWeapon(w) && isSightKey(a)) p.attach[w] = a; });
    for (const k of kit.pack) {
      const w = gunOf(k);
      if (w >= 0) { if (held(p, w)) { delete p.issued[k]; continue; } const pi = p.pack.indexOf(w); if (pi >= 0) { delete p.issued[k]; continue; } }
      const fi = p.pack.indexOf(null); if (fi < 0) break;
      p.pack[fi] = w >= 0 ? w : k;
    }
    for (const k of ['med', 'nade', 'smoke', 'napalm']) refill(p, k);
  }
  // the own things a body carries, { key: n }: the guns of the slots and the pack, the sights, the belt — less the lent
  function ownItems(p) {
    const out = {}, add = (k, n = 1) => { if (n > 0) out[k] = (out[k] || 0) + n; };
    for (const w of p.loadout) if (okArm(w)) add(gk(w));
    for (const it of p.pack) if (it != null) add(typeof it === 'number' ? gk(it) : it);
    for (const k of p.attach) if (k) add(k);
    add('med', p.meds); add('nade', p.nades); add('smoke', p.smokes); add('napalm', p.napalms);
    for (const [k, n] of Object.entries(p.issued)) if (out[k]) { out[k] -= n; if (out[k] <= 0) delete out[k]; }
    return out;
  }
  const spendIssued = (p, k) => { if (p.issued[k] > 0) p.issued[k]--; };   // the lent grenade or kit goes first
  // the coins of a kill or a prize: straight into the stash of the account, the page hears the new balance
  function earn(p, n, why) {
    if (!stash || p.bot || !p.acct || !(n > 0)) return;
    const coins = stash.earn(p.acct, n);
    send(p, { t: 'coins', coins, add: n, why });
  }
  // leaving the fight alive: the own things go back into the stash
  function bank(p) {
    if (!stash || p.bot || !p.acct) return null;
    const got = stash.put(p.acct, ownItems(p));
    newKit(p); p.kitted = false;
    return got;
  }
  /* ---- away and back in the same match (comeback.mjs) ----
     keepBack, before his things go to the stash or to the ground: the score, and of the living the body with what it
     carries (carry: only when nothing is dropped). wearBack: the same things again, taken out of the stash — not when it
     has them no more, nor when he has put another kit together in the lobby meanwhile: then the kit goes on, as for anyone */
  const kitOf = p => (stash && p.acct ? JSON.stringify(stash.view(p.acct).kit) : '');
  const CARRY = ['loadout', 'pack', 'attach', 'nades', 'smokes', 'napalms', 'meds', 'issued', 'mag', 'reserve'];
  function keepBack(p, t, dropped) {
    if (!match || !p.mkey) return;
    const b = { at: t, kills: p.kills, deaths: p.deaths, st: p.st, body: null };
    if (p.alive && !roundOver) b.body = {
      x: p.x, z: p.z, yaw: p.yaw, hp: p.hp, streak: p.streak || 0, storm: stormFight(), burning: stormFight() && outside(p.x, p.z, storm.cur) > 0,
      siege: siege && p.siege ? { id: siege.id, side: p.siege, back: p.siegeBack } : null, holy: p.holyIn || 0,
      carry: dropped ? null : { ...structuredClone(Object.fromEntries(CARRY.map(k => [k, p[k]]))), own: ownItems(p), kit: kitOf(p) },
    };
    match.back.set(p.mkey, b);
  }
  // the body he comes back into, where it stands now; null: a new life, as for anyone; undefined: the storm has burnt it
  function bodyBack(b, t) {
    const o = b && b.body; if (!o) return null;
    if (stormFight()) {
      if (!o.storm && t - b.at > BACK.bodyMs) return null;
      const s = stormBody(o, storm.cur, storm.dps, R.runSpeed); if (!s) return undefined;
      const [x, z] = walkSpot(s.x, s.z); return { ...o, x, z, hp: s.hp };
    }
    if (o.storm || t - b.at > BACK.bodyMs) return null;
    const S = o.siege, there = S && siege && siege.id === S.id, at = S && !there && S.back;   // the siege is over without him: back in the city, where it took him from
    const [x, z] = at ? walkSpot(at[0], at[1]) : walkSpot(o.x, o.z), A = there ? null : fieldArena();
    return A && Math.hypot(x - A.cx, z - A.cz) > A.r - 8 ? null : { ...o, x, z, siege: there ? S : null };
  }
  function wearBack(p, c) {
    if (!c || c.kit !== kitOf(p) || (stash && p.acct && !stash.takeBack(p.acct, c.own))) return false;
    for (const k of CARRY) p[k] = structuredClone(c[k]);
    return p.kitted = true;
  }
  // a little loot of a bot a human killed (ECON.botDrop): 'ammo' is a box for the gun it held
  function botLoot(p) {
    const out = {};
    for (const [k, ch] of ECON.botDrop) if (Math.random() < ch) { const key = k === 'ammo' ? ammoKey(okWeapon(p.wep) && !WEAPONS[p.wep].launcher ? p.wep : 0) : k; out[key] = (out[key] || 0) + 1; }
    return out;
  }
  // the dropped backpacks: id → { id, x, y, z, own, name, items: { key: n }, until }. y: the feet of the fallen.
  // A gun out of the hands of the fallen is one of them with gun (its index) and nothing but the gun in items; lent: it
  // stays lent in the next hands; spare: a bot's or a lent one (ECON.gunMs, gunMax); from: it has reached the ground
  const bags = new Map(); let nextBag = 1;
  const bagMsg = b => ({ t: 'bag', id: b.id, x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +b.z.toFixed(2), own: b.own, name: b.name, items: b.items, gun: b.gun, lent: b.lent, left: Math.max(0, b.until - now()) });
  function dropBag(p, t, loot) {
    const items = ownItems(p);
    dropGun(p, t, loot, items);
    if (loot && p.bot) for (const [k, n] of Object.entries(botLoot(p))) items[k] = (items[k] || 0) + n;
    newKit(p); p.kitted = false;   // the body carries nothing of its own now; the next spawn lends the free kit again
    if (p.conn) invMsg(p);
    if (!Object.keys(items).length) return null;
    return layBag({ x: p.x, y: p.y - (p.eye || 1.7), z: p.z, own: p.id, name: p.name, items, until: t + ECON.bagMs });
  }
  function layBag(b) {
    b.id = nextBag++; bags.set(b.id, b);
    const kin = [...bags.values()].filter(q => !q.spare === !b.spare);   // the guns of the bots do not push out what the players lost
    for (const old of kin.slice(0, Math.max(0, kin.length - (b.spare ? ECON.gunMax : ECON.bagMax)))) { bags.delete(old.id); all({ t: 'bagEnd', id: old.id }); }
    all(bagMsg(b));
    return b;
  }
  /* The gun in the hands of the fallen lies on the ground a step before him, taken out of the things of his backpack
     (items). A bot's falls when a human killed it (loot): with every bot shot by a bot the city would be strewn with them;
     its launcher does not, as it is not found for free on the map either (loot.mjs) — its favourite gun falls instead. The
     musket of the guard is no thing to carry off. Without the stash everybody has every gun: nothing to pick up. */
  function dropGun(p, t, loot, items) {
    if (!stash || p.musket || (p.bot && !loot)) return;
    const w = p.bot ? (WEAPONS[p.wep]?.launcher ? p.bot.role : p.wep) : held(p, p.wep) ? p.wep : p.loadout[0];
    if (!okArm(w)) return;
    const k = gk(w), own = items[k] > 0, y = p.y - (p.eye || 1.7), floor = (x, z) => surfaceAt(x, y + 0.3, z);
    if (own && !--items[k]) delete items[k];
    const a = p.yaw + (Math.random() - 0.5) * 1.6;
    let x = p.x - Math.sin(a) * 0.8, z = p.z - Math.cos(a) * 0.8;
    if (world.wallCut?.(p.x, p.z, x, z) || Math.abs(floor(x, z) - floor(p.x, p.z)) > 0.5) { x = p.x; z = p.z; }   // a wall, the edge of a roof: at his feet
    layBag({ x, y, z, own: p.id, name: p.name, items: { [k]: 1 }, gun: w, lent: own || p.bot ? undefined : 1, spare: !own, from: t + ECON.gunFallMs, until: t + (own ? ECON.bagMs : ECON.gunMs) });
  }
  // one thing of a bag into a body: a gun it has not (into a free cell) or holds only lent (now its own), a sight within
  // the cap, a grenade or a kit to the belt or a free cell, a box of rounds to a free cell (with the pack full, straight
  // into the reserve of its gun when the body carries that gun and the reserve has room). false: it does not fit;
  // 'pack' / 'belt': where it went. lent: a gun the fight had lent to the fallen (dropGun) is lent to him too
  function putIn(p, k, lent) {
    const aw = ammoOf(k);
    if (aw >= 0) {
      const fi = p.pack.indexOf(null); if (fi >= 0) { p.pack[fi] = k; return 'pack'; }
      if ((held(p, aw) || p.pack.includes(aw)) && p.reserve[aw] + AMMO_BOX[aw] <= RESERVE[aw] * INV.reserveCap) { p.reserve[aw] += AMMO_BOX[aw]; return 'belt'; }
      return false;
    }
    const w = gunOf(k);
    if (w >= 0) {
      if (held(p, w) || p.pack.includes(w)) { if (lent || !p.issued[k]) return false; delete p.issued[k]; return held(p, w) ? 'belt' : 'pack'; }
      const fi = p.pack.indexOf(null); if (fi < 0) return false; p.pack[fi] = w; if (lent) p.issued[k] = 1; return 'pack';
    }
    if (isSightKey(k)) {
      const owned = p.pack.filter(x => x === k).length + p.attach.filter(a => a === k).length;
      if (owned >= INV[k + 'Max']) return false;
      const fi = p.pack.indexOf(null); if (fi < 0) return false; p.pack[fi] = k; return 'pack';
    }
    if (!beltOf[k]) return false;
    const [field, cap] = beltOf[k];
    if (p[field] < cap) { p[field]++; return 'belt'; }
    const fi = p.pack.indexOf(null); if (fi < 0) return false; p.pack[fi] = k; return 'pack';
  }
  function lootBag(p, b) {
    const got = {};
    for (const k of Object.keys(b.items)) {
      let n = b.items[k];
      while (n > 0 && putIn(p, k, b.lent)) { n--; got[k] = (got[k] || 0) + 1; }
      if (n > 0) b.items[k] = n; else delete b.items[k];
    }
    return got;
  }
  function stepBags(t) {
    for (const b of [...bags.values()]) {
      if (t >= b.until) { bags.delete(b.id); all({ t: 'bagEnd', id: b.id }); continue; }
      if (t < b.from) continue;
      for (const p of players.values()) {
        if (!p.alive || (b.gun != null && p.bot) || Math.hypot(p.x - b.x, p.z - b.z) > ECON.bagR || Math.abs((p.y - (p.eye || 1.7)) - b.y) > 2.5) continue;
        const had = b.gun != null && (held(p, b.gun) || p.pack.includes(b.gun)), got = lootBag(p, b);   // had: the gun he held only lent is his now
        if (!Object.keys(got).length) continue;   // nothing of it fits: the bag stays for someone else
        if (p.conn) { send(p, { t: 'bagTook', id: b.id, items: got, name: b.name, own: b.own === p.id ? 1 : undefined, gun: b.gun, lent: b.lent, had: had ? 1 : undefined }); invMsg(p); }
        if (p.bot) for (const k of SIGHT_KEYS) if (p.pack.includes(k)) setSight(p, p.wep, k);
        if (Object.keys(b.items).length) all(bagMsg(b)); else { bags.delete(b.id); all({ t: 'bagEnd', id: b.id }); }
        break;
      }
    }
  }
  function clearBags() { for (const b of bags.values()) all({ t: 'bagEnd', id: b.id }); bags.clear(); }
  // ---- the loadout: two equipped weapons (loadout: guns or knives) and a backpack of 30 cells (pack). A weapon index lives in exactly one
  // place. A human swaps a pack cell with a loadout slot ('swap'); a bot equips a gun by pulling it into a slot (equip).
  const held = (p, w) => p.loadout.includes(w);
  function swapWeapon(p, w, slot) {
    if (!p.alive || !okArm(w) || slot !== 0 && slot !== 1) return false;
    const pi = p.pack.indexOf(w);
    if (pi < 0 || held(p, w)) return false;   // the gun must ride in the pack, not already be equipped
    const old = p.loadout[slot];
    p.loadout[slot] = w; p.pack[pi] = old;   // the old gun takes the pack cell the new one left
    invMsg(p); return true;
  }
  // make sure w is equipped (for bots, which may fight with any of the guns they own): if it is in the pack, pull it
  // into slot 0; the gun that was there drops into the pack cell w left. Returns the slot w now occupies, or -1.
  function equip(p, w) {
    if (held(p, w)) return p.loadout.indexOf(w);
    const pi = p.pack.indexOf(w); if (pi < 0) return -1;
    const slot = 0, old = p.loadout[slot];
    p.loadout[slot] = w; p.pack[pi] = old; return slot;
  }
  // mounting a sight from the backpack on a weapon (kind null takes it off): the pack cell the sight rode in is freed —
  // the old mounted sight, if any, takes that cell back (a swap needs no extra room); taking off needs a free cell of
  // its own, and a full pack refuses it
  function setSight(p, wi, kind) {
    if (!p.alive || !okWeapon(wi) || kind === p.attach[wi]) return;
    if (p.conn && !held(p, wi)) return;   // a human mounts only on an equipped gun
    if (kind) {
      const pi = p.pack.indexOf(kind);
      if (pi < 0) return;   // no such sight in the backpack
      p.pack[pi] = p.attach[wi];   // the freed cell takes the old sight (null when there was none)
      p.attach[wi] = kind;
    } else {
      const fi = p.pack.indexOf(null);
      if (fi < 0) { if (p.conn) send(p, { t: 'chat', text: 'Рюкзак полон — прицел некуда снять' }); return; }
      p.pack[fi] = p.attach[wi]; p.attach[wi] = null;
    }
    invMsg(p); all({ t: 'attach', id: p.id, attach: p.attach });
  }
  // the boxes of a gun's rounds riding in the pack are opened into its reserve when a reload needs them: as many as
  // fill the magazine (the rest stay boxed — things to drop, bank or sell). true: a box was opened
  function openAmmo(p, wi) {
    const need = magMost(wi, p.mag[wi]) - p.mag[wi], k = ammoKey(wi);
    let opened = false;
    for (let i = 0; i < p.pack.length && p.reserve[wi] < need; i++) if (p.pack[i] === k) { p.pack[i] = null; p.reserve[wi] += AMMO_BOX[wi]; opened = true; }
    return opened;
  }
  /* The reload (gunplay.mjs FEED): a gun changed before it is empty keeps the round in its chamber and is quick, one run
     dry takes longer; the shotgun and the drum of the RG-6 take their rounds one by one, and a shot breaks that off.
     reloadDone: when the next rounds are in the gun (0: no reload on). */
  function beginReload(p, wi, t0) {
    dropReload(p, wi, t0);
    if (!p.alive || !okWeapon(wi) || p.reloadDone > t0 || p.mag[wi] >= (p.musket ? MUSKET.mag : magMost(wi, p.mag[wi]))) return false;
    if (p.conn && !held(p, wi)) return false;   // a human reloads only an equipped gun
    if (openAmmo(p, wi) && p.conn) invMsg(p);   // the page hears the opened box: its reserve and its pack
    if (p.reserve[wi] <= 0) return false;
    p.reloadDone = t0 + (p.musket ? MUSKET.reloadMs : reloadMs(wi, p.mag[wi])) * reloadMul(p); p.reloadW = wi;
    const m = { t: 'rl', id: p.id, w: wi, mus: p.musket ? 1 : undefined, dry: p.mag[wi] ? undefined : 1 };   // who stands near and sees him hears the magazine
    for (const q of players.values()) if (q.conn && q !== p && Math.hypot(q.x - p.x, q.z - p.z) < RELOAD_HEAR && (!opts.dac || q.dac?.seen.has(p.id) || ally(p, q))) send(q, m);
    return true;
  }
  function settleReload(p, t) {   // the rounds whose time has come go from the reserve into the gun
    if (!p.reloadDone || t < p.reloadDone) return;
    const wi = p.reloadW;
    if (byRound(wi)) while (p.reloadDone && t >= p.reloadDone) {
      if (p.reserve[wi] > 0 && p.mag[wi] < WEAPONS[wi].mag) { p.mag[wi]++; p.reserve[wi]--; }
      p.reloadDone = p.mag[wi] < WEAPONS[wi].mag && p.reserve[wi] > 0 ? p.reloadDone + FEED[wi].each * reloadMul(p) : 0;
    } else {
      const k = Math.min((p.musket ? MUSKET.mag : magMost(wi, p.mag[wi])) - p.mag[wi], p.reserve[wi]);
      p.mag[wi] += k; p.reserve[wi] -= k; p.reloadDone = 0;
    }
    if (p.conn && !p.reloadDone) invMsg(p);
  }
  // the hands went to another gun (wi) in the middle of a reload: it is off, only the rounds already in stay
  function dropReload(p, wi, t) {
    settleReload(p, t);
    if (p.reloadDone && p.reloadW !== wi) { p.reloadDone = 0; if (p.conn) invMsg(p); }
  }
  function useMed(p, t0) {
    if (!p.alive || p.meds <= 0 || p.hp >= R.hp || t0 - p.lastMed < INV.medGapMs) return false;
    p.lastMed = t0; p.meds--; spendIssued(p, 'med'); p.hp = Math.min(R.hp, p.hp + ITEMS.med.heal);
    refill(p, 'med');   // a stored kit takes the spent one's place on the belt
    send(p, { t: 'heal', hp: p.hp, meds: p.meds }); invMsg(p); return true;
  }
  // the health that comes back by itself (REGEN, combat.mjs): only the time past the wait after the last damage counts,
  // and it is sent by whole points
  let regenAt = now();
  function stepRegen(t) {
    const from = regenAt; regenAt = t;
    const ring = stormFight() ? stormHealRadius(storm.cur, storm.final) : 0;
    for (const p of players.values()) {
      if (!p.alive || p.hp >= R.hp) continue;
      const ms = Math.min(1000, t - Math.max(from, p.woundAt + REGEN.delayMs)); if (ms <= 0) continue;
      const boosted = ring > 0 && inStormHeal(p, storm.final, ring, world.ground);
      p.healAcc += regenRate(p.hp) * (boosted ? 2 : 1) * ms / 1000;
      const add = Math.floor(p.healAcc); if (!add) continue;
      p.healAcc -= add; p.hp = Math.min(R.hp, p.hp + add);
      send(p, { t: 'heal', hp: p.hp, meds: p.meds, quiet: 1, regen: 1 });
    }
  }
  timers.push(setInterval(() => stepRegen(now()), 200));
  // the quarantine at the edge of the city: a warning behind its line, then a swarm of drones (they fly in drones.mjs)
  const border = createBorder({ players, now, send, over: () => !!(MATCH && roundOver), guard: (...a) => raid.guard(...a), drones: () => raid.drones });
  timers.push(setInterval(() => border.step(), 200));
  // ---- the bullets in the air: a shot is no longer applied at the click, it flies. Each pellet is a projectile stepped
  // forward in game time (advanceBullets, called by the 30 Hz clock and before every new shot). The geometry of the hit is
  // frozen at the click — every living enemy as the shooter saw them then (poseAt rewound by the shooter's lag), the same
  // lag compensation the instant shot used — so “shoot where you see” holds; but the damage and the report land only when
  // the bullet gets there. The path is the ballistic arc of combat.mjs (bulletAt/bulletDir): gravity pulls the bullet down
  // ½·g·t² while it flies, so a 400 m sniper shot sinks ~1.17 m and needs holdover. Each substep tests the body along the
  // arc's tangent at its start (over one 60 Hz substep the arc bends less than 2 mm — well inside HIT.grace). A wall or the
  // ground (freePath along the same arc at the muzzle) ends the flight. Pellets of one shot that hit the same body are
  // summed and reported once (the shotgun reads as one blow).
  // The siege shield uses the same squashed hemisphere and rising front as the page (domeFront in combat.mjs: the
  // plates lock from the foot up). Test each short flight segment so in-flight rounds stop only where the visible shell
  // has formed, then report that impact to every client.
  function siegeDomeHit(a, b, time0, time1) {
    if (!siege || siege.phase !== 'prep') return null;
    const r = SIEGE.domeR, ry = r * SIEGE.domeSquash, y0 = world.ground(SIEGE.cx, SIEGE.cz) - 3;
    const px = (a[0] - SIEGE.cx) / r, py = (a[1] - y0) / ry, pz = (a[2] - SIEGE.cz) / r;
    const dx = (b[0] - a[0]) / r, dy = (b[1] - a[1]) / ry, dz = (b[2] - a[2]) / r;
    const A = dx * dx + dy * dy + dz * dz; if (A < 1e-12) return null;
    const B = 2 * (px * dx + py * dy + pz * dz), C = px * px + py * py + pz * pz - 1;
    const disc = B * B - 4 * A * C; if (disc < 0) return null;
    const sq = Math.sqrt(disc);
    for (const t of [(-B - sq) / (2 * A), (-B + sq) / (2 * A)]) {
      if (t < 0 || t > 1 || py + dy * t < 0) continue;
      if (py + dy * t > domeFront(time0 + (time1 - time0) * t - siege.t0)) continue;   // bullets meet only the plates already locked
      return { t, at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] };
    }
    return null;
  }
  function advanceBullets(to) {
    if (!bullets.size) return;
    const touched = new Set();
    for (const b of [...bullets.values()]) {
      const shooter = players.get(b.by);
      if (!shooter) { bullets.delete(b.bid); b.shot.pending--; touched.add(b.shot); continue; }   // the shooter left: the bullet dies with him
      const W = wepOf(shooter, b.w);
      let t = b.last, dist = b.dist, gone = false;
      while (t < to - 1e-4 && !gone) {   // the 1e-4 ms slack eats the float residual of the last substep, so it is not mistaken for the wall
        const nt = Math.min(to, t + 1000 / 60), seg = flightSeg(b, dist, (nt - t) / 1000), rawReach = Math.min(seg, b.max - dist);
        if (rawReach <= 1e-6) { gone = true; break; }
        const o = bulletAt(b.o, b.d, dist, b.speed, b.k, [0, 0, 0], b.walls), dir = bulletDir(b.d, dist, b.speed, b.k, [0, 0, 0], b.walls);   // where the arc is now, and the way it goes
        const shieldStart = siege && siege.phase === 'prep' && t < siege.t0 ? flightSeg(b, dist, Math.max(0, (Math.min(nt, siege.t0) - t) / 1000)) : 0;
        const shield = shieldStart < rawReach ? siegeDomeHit(
          bulletAt(b.o, b.d, dist + shieldStart, b.speed, b.k, [0, 0, 0], b.walls), bulletAt(b.o, b.d, dist + rawReach, b.speed, b.k, [0, 0, 0], b.walls),
          t + (nt - t) * shieldStart / seg, t + (nt - t) * rawReach / seg,
        ) : null;
        const reach = shield ? shieldStart + (rawReach - shieldStart) * shield.t : rawReach, grace = shield ? 0 : HIT.grace;
        let best = null;
        if (!roundOver) {
          for (const { v, pose } of b.shot.poses) {   // the poses the shooter saw at the click, frozen
            if (!v.alive || nt <= v.protectUntil || b.pierced === v || (shooter.bot && v.bot && spares(shooter, v))) continue;   // the event may have ended in flight
            const h = rayHit(o, dir, reach + grace, pose);
            if (h && h.t <= reach + grace && (!best || h.t < best.t)) best = { t: Math.min(h.t, reach), zone: h.zone, v };
          }
          for (const n of nades.values()) {   // a grenade in the air can be shot down: the bullet detonates it where they meet
            if (n.wet) continue;   // under water: the bullet does not reach it
            const ta = (t - b.nadeLag - n.simT) / 1000, tb = (nt - b.nadeLag - n.simT) / 1000;   // rewound by the shooter's lag and swept over the substep
            const a = [n.p[0] + n.v[0] * ta, n.p[1] + n.v[1] * ta, n.p[2] + n.v[2] * ta];
            const c = [n.p[0] + n.v[0] * tb, n.p[1] + n.v[1] * tb, n.p[2] + n.v[2] * tb];
            const h = rayToSegment(o, dir, reach + grace, a, c);
            if (h.dist <= NADE.hitR && h.t <= reach + grace && (!best || h.t < best.t)) best = { t: Math.min(h.t, reach), nade: n };
          }
          for (const dr of raid.drones.values()) {   // an FPV drone of the raid (drones.mjs): met where the shooter saw it, swept over the substep
            const h = rayToSegment(o, dir, reach + grace, raid.shownAt(dr, t - (b.lag || 0)), raid.shownAt(dr, nt - (b.lag || 0)));
            if (h.dist <= DRONES.hitR * dr.K.hitR && h.t <= reach + grace && (!best || h.t < best.t)) best = { t: Math.min(h.t, reach), drone: dr };
          }
        }
        if (best && best.drone) {   // the drone is down: it blows up where it was hit, the shooter's hitmarker and coins
          const along = dist + best.t, total = (b.base || 0) + along, at = bulletAt(b.o, b.d, along, b.speed, b.k, [0, 0, 0], b.walls), s = b.shot;
          if (!s.hit) { s.hit = true; shooter.st.hitShots++; if (shooter.prof) shooter.prof.add('hits'); }
          let f = 1; for (const w of b.walls) if (w.at <= along + 1e-6) f = w.f;
          const vf = (b.speed / (b.vMuzzle || b.speed)) * Math.exp(-b.k * along) * f;
          all({ t: 'dshot', bid: b.bid, by: b.by, d: +total.toFixed(2), at });   // the page cuts the tracer here and strikes sparks; the blast ('dboom') follows at once, if it was enough (the heavy one stands a few)
          send(shooter, { t: 'hit', id: 0, head: false, zone: 0, kill: raid.shot(best.drone, at, shooter, W.dmg * vf * vf), dmg: 0, drone: true });
          gone = true;
        } else if (best && best.nade) {
          const along = dist + best.t, total = (b.base || 0) + along, at = bulletAt(b.o, b.d, along, b.speed, b.k, [0, 0, 0], b.walls), s = b.shot;
          if (!s.hit) { s.hit = true; shooter.st.hitShots++; if (shooter.prof) shooter.prof.add('hits'); }
          all({ t: 'nshot', bid: b.bid, by: b.by, id: best.nade.id, d: +total.toFixed(2), at });   // the page cuts the tracer here and strikes sparks
          send(shooter, { t: 'hit', id: 0, head: false, zone: 0, kill: false, dmg: 0, nade: true });   // the shooter's hitmarker: the grenade is down
          best.nade.p = [at[0], at[1], at[2]];
          explode(best.nade);   // the blast stays the thrower's: the bullet only lit the fuse early
          gone = true;
        } else if (best) {
          const along = dist + best.t, total = (b.base || 0) + along;
          let f = 1; for (const w of b.walls) if (w.at <= along + 1e-6) f = w.f;   // the walls punched before this body
          const vf = (b.speed / (b.vMuzzle || b.speed)) * Math.exp(-b.k * along) * f;   // the speed fraction left: the air, the stone and a ricochet; damage goes as its square
          const dmg = zoneDmg(W, best.zone) * vf * vf * dmgMul(shooter);
          const at = bulletAt(b.o, b.d, along, b.speed, b.k, [0, 0, 0], b.walls), bd = bulletDir(b.d, along, b.speed, b.k, [0, 0, 0], b.walls), s = b.shot;
          if (!s.hit) { s.hit = true; shooter.st.hitShots++; if (shooter.prof) shooter.prof.add('hits'); }
          const h = s.hits.get(best.v.id) || { v: best.v, dmg: 0, head: false, zone: 0, top: 0, bd: null, vf: 1 };
          h.dmg += dmg; h.head = h.head || best.zone === 1; if (dmg > h.top) { h.top = dmg; h.zone = best.zone; h.bd = bd; h.vf = vf; } s.hits.set(best.v.id, h);
          const bhit = { t: 'bhit', bid: b.bid, by: b.by, d: +total.toFixed(2), v: best.v.id, zone: best.zone, at, bd: [+bd[0].toFixed(3), +bd[1].toFixed(3), +bd[2].toFixed(3)], vf: +vf.toFixed(3) };
          // a rifle's bullet goes on through the first body, slower and tumbling, and may meet whoever stands behind it
          const thru = W.thru && !b.pierced && !b.bounce && vf >= THRU.minF && b.max - along > 0.6;
          if (thru) bhit.thru = 1;
          if (!opts.dac) all(bhit);
          else for (const q of players.values()) if (q === shooter || q.dac?.seen.has(best.v.id) || q.dac?.seen.has(b.by) || (q !== best.v && Math.hypot(q.x - at[0], q.z - at[2]) < 40)) send(q, bhit);   // where a body was hit is for who sees it, or stands near enough to hear the blow (40 m, mp.js): the rest would read hidden players off it
          // the page cuts the tracer here, shows the blood and flinches the body along bd
          if (!thru) gone = true;
          else {
            const at0 = along + 0.02;
            b.pierced = best.v; s.report = true;   // the first body's blow is told at once, not when the bullet lands
            b.walls = [...b.walls.filter(w => w.at <= along), { at: along, f: f * THRU.keep }, ...b.walls.filter(w => w.at > along).map(w => ({ at: w.at, f: w.f * THRU.keep }))];
            b.max = Math.min(b.max, along + THRU.far); touched.add(s);
            t += (nt - t) * Math.min(1, best.t / seg); dist = at0;
            continue;
          }
        } else if (shield) {
          const along = dist + reach, total = (b.base || 0) + along, at = bulletAt(b.o, b.d, along, b.speed, b.k, [0, 0, 0], b.walls);
          all({ t: 'domeHit', bid: b.bid, by: b.by, d: +total.toFixed(2), at: at.map(x => +x.toFixed(3)) });
          gone = true;
        } else {
          dist += seg;
          if (dist >= b.max) {
            if (b.bounce) {   // the first leg ended on a hard face: the ricochet flies the second
              const nx = b.bounce;
              b.base = (b.base || 0) + b.max; b.o = nx.o; b.d = nx.d; b.speed = nx.speed; b.walls = nx.walls; b.max = nx.dist; b.bounce = null; dist = 0;
            } else gone = true;
          }
        }
        t = nt;
      }
      if (gone) { b.shot.pending--; touched.add(b.shot); bullets.delete(b.bid); } else { b.last = to; b.dist = dist; }
    }
    for (const s of touched) if ((s.pending <= 0 || s.report) && s.hits.size) {   // every pellet of the shot has landed: report the summed blow
      const shooter = players.get(s.by);
      if (shooter) for (const { v, dmg, zone, bd, vf, head } of s.hits.values()) {
        if (s.aim) observeHit(shooter, v, s, head, now());
        hurt(shooter, v, Math.round(dmg), zone, s.w, s.o, bd, vf);
      }
      s.hits.clear(); s.report = false;
    }
  }
  // a shot of p with weapon wi: rays [[dx, dy, dz], ...] (the page no longer claims a hit — the bullet judges for itself);
  // lagMs: how far back the targets are looked at along the flight (0 for a bot). The ray leaves the barrel, MUZZLE along
  // the view, not the eye: a wall nearer than that rests the muzzle on it and the shot dies at the face. The 'shot'
  // message carries the eye, the wall distance from the barrel and a bullet id per ray so the page can fly its tracer
  // from the muzzle and cut it at the body when 'bhit' comes.
  // nadeLag: the same for the grenades in the air — the page flies its copy without the delay the bodies are drawn with,
  // so it is seen a round trip in the past. drawn: lagMs is the moment his page named (lookBack)
  function shoot(p, wi, rays, lagMs, stops = null, { nadeLag = 0, drawn = false } = {}) {   // stops: per ray, a car or a trunk the shooter's page met (metres from the eye, 0 none)
    const W = wepOf(p, wi), t0 = now(); if (!W || !Array.isArray(rays) || !rays.length || !p.alive) return;
    if (MATCH && roundOver) return;   // the guns are cold after the storm, until the next match
    if (siege && siege.phase === 'prep' && p.siege) return;   // the dome's minutes: the guns are cold
    if (p.conn && !held(p, wi)) return;   // a human fires only an equipped gun
    if (p.drive) return;   // the driver's hands are on the wheel; the passengers shoot (fire in src/game/mp.js)
    if (t0 - p.knifeAt < KNIFE.lockMs) return;   // the hand is still on the knife
    endQuiet(p, t0);
    if (t0 - p.lastShot < W.gapMs * rateMul(p)) return;
    dropReload(p, wi, t0);
    let broke = false;
    if (t0 < p.reloadDone) {   // still reloading; a gun filled round by round fires what it has
      if (!byRound(wi) || p.mag[wi] <= 0) return;
      p.reloadDone = 0; broke = true;
    }
    if (p.mag[wi] <= 0) { if (p.bot) beginReload(p, wi, t0); return; }   // a bot reloads by itself; a player asks with 'reload'
    let aim;
    if (p.dac) {
      if (!validRay(rays[0])) { p.dac.flag('packet', t0); return; }
      aim = fire(p, wi, rays[0], t0);
      rays = aim.rays; stops = null;
    }
    p.mag[wi]--; p.lastShot = t0; if (broke && p.conn) invMsg(p);
    brain.noise(p, p.x, p.y, p.z, W.launcher ? SEE_HEAR.gl : SEE_HEAR.shot);   // the bots round about hear it (bots.mjs)
    if (W.launcher) { launch(p, rays[0], t0); return; }   // the grenade launcher: a round, not a bullet
    advanceBullets(t0);   // land the bullets already in the air before loosing new ones
    // a passenger is carried on while his shot travels here: it left the place where his page showed him
    const then = v => poseAt(v, t0 - lagMs, drawn ? v.shown : v.hist), from = p.ride ? then(p) : p, eye = [from.x, from.y, from.z], out = [];
    // every living enemy as the shooter saw them at the click (lag-compensated), frozen for the whole flight: the page
    // aims at the same past, and a claim that drifted (lag, a crouch) must not cost a hit that was really there
    const foes = roundOver ? [] : [...players.values()].filter(v => v !== p && v.alive && !spares(p, v) && !together(p, v) && t0 > v.protectUntil);
    const shot = { aim, by: p.id, w: wi, o: eye, hit: false, hits: new Map(), pending: 0, poses: foes.map(v => ({ v, pose: then(v) })) };
    for (const [ri, ray] of rays.slice(0, W.pellets).entries()) {   // a rifle shot is one ray, a shotgun shot is up to eight pellets
      if (!Array.isArray(ray)) continue;
      const d = [num(ray[0], 1), num(ray[1], 1), num(ray[2], 1)], l = Math.hypot(...d); if (l < 0.5) continue; d.forEach((x, i) => d[i] = x / l);
      const vel = W.vel || 560, drag = W.drag || 0;
      const sp = world.shotFlight ? world.shotFlight(eye, d, W.range, vel, drag, W.pen || 0) : world.shotPath(eye, d, W.range, vel, drag, W.pen || 0);   // the wall along the falling arc, thin walls punched, one ricochet off a hard glance
      let wallEye = world.trunkPath?.(eye, d, sp.dist, vel, drag) ?? sp.dist;
      const stop = Array.isArray(stops) ? stops[ri] : 0; if (typeof stop === 'number' && stop > 0 && stop < wallEye) wallEye = stop;   // a parked car or a tree trunk the shooter's page met first (src/game/mp.js fire): the server knows neither; a page can only shorten its own shot
      woundCar(p, eye, d, wallEye, W);   // what it breaks in the car it meets (server/breakdown.mjs)
      // the metal of the cars below the beltline: a door slows the bullet as a thin wall does, the engine stops it (the glass lets it through)
      const plates = []; for (const c of carsAlong(eye, d, wallEye)) if (c !== inCar(p)) plates.push(...platesOn(c, eye, d, wallEye) || []);
      const met = plates.length ? throughMetal(sp.walls, plates, W.pen || 0, wallEye) : { end: wallEye, walls: sp.walls, k: 1 }; wallEye = met.end;
      const mz = Math.min(MUZZLE, wallEye); panes.shot(eye, d, wallEye, wi);
      const o = [eye[0] + d[0] * mz, eye[1] + d[1] * mz, eye[2] + d[2] * mz], wall = wallEye - mz, bid = nextBid++;
      const walls = met.walls.filter(w => w.at < wallEye).map(w => ({ at: w.at - mz, f: w.f, car: w.car }));   // the exit faces from the barrel, and the speed left after each (car: a plate of a car)
      let bounce = null;
      if (sp.bounce && wallEye >= sp.dist - 0.05 && sp.bounce.at > mz) {
        const bnc = sp.bounce; let len2 = bnc.dist;
        for (const c of carsAlong(bnc.o, bnc.d, len2)) if (c !== inCar(p)) { const t = bodyRay(c, bnc.o, bnc.d, len2); if (t < len2) len2 = t; }
        bounce = { o: bnc.o, d: bnc.d, speed: bnc.speed * met.k, walls: bnc.walls || [], dist: len2, keep: bnc.speed * met.k / Math.max(1, vel) };
      }
      bullets.set(bid, { bid, by: p.id, w: wi, o, d, speed: vel, vMuzzle: vel, k: drag, walls, last: t0, dist: 0, max: wall, base: 0, bounce, shot, nadeLag, lag: lagMs });
      shot.pending++;
      const pack = [+d[0].toFixed(4), +d[1].toFixed(4), +d[2].toFixed(4), +wall.toFixed(1), bid];
      if (walls.length) pack.push(walls.map(w => (w.car ? [+w.at.toFixed(2), +w.f.toFixed(3), 1] : [+w.at.toFixed(2), +w.f.toFixed(3)]))); else if (bounce) pack.push([]);
      if (bounce) pack.push([+bounce.d[0].toFixed(4), +bounce.d[1].toFixed(4), +bounce.d[2].toFixed(4), +bounce.dist.toFixed(1), +bounce.speed.toFixed(1), bounce.o.map(x => +x.toFixed(2)), (bounce.walls || []).map(w => [+w.at.toFixed(2), +w.f.toFixed(3)])]);
      out.push(pack);
    }
    if (!out.length) return;
    p.st.shots++; if (p.prof) p.prof.add('shots');
    const mus = p.musket ? 1 : undefined, msg = { t: 'shot', id: p.id, w: wi, mus, o: eye, rays: out };
    if (!opts.dac) all(msg);
    else {
      // Keep directional audio for hidden shooters without reporting exact origins.
      const sound = { t: 'shot', id: 0, w: wi, mus, o: eye.map(x => Math.round(x / 12) * 12), rays: [] };
      for (const q of players.values()) if (q.conn) {
        if (q === p || q.dac.seen.has(p.id) || ally(p, q)) send(q, msg);
        else if (Math.hypot(q.x-p.x, q.z-p.z) < 610) send(q, sound);
      }
    }
  }
  // the knife (melee.mjs): under the same rules as a shot
  const strike = createMelee({
    now, players, hurt, send, poseOf: (v, t, drawn) => poseAt(v, t, drawn ? v.shown : v.hist),
    foesOf: p => (roundOver ? [] : [...players.values()].filter(v => v !== p && v.alive && !spares(p, v) && now() > v.protectUntil && !(inCar(v) && !CAR_SPEC[inCar(v).kind].saddle))),   // who sits in a closed car is out of its reach
    open: (o, d, len) => Math.min(world.freePath(o, d, len), ...carsAlong(o, d, len).map(c => bodyRay(c, o, d, len))),
    sees: (q, p) => !opts.dac || q.dac.seen.has(p.id) || ally(p, q),
  });
  function stab(p, w, heavy, dir, lag, drawn) {
    const t0 = now(); if (!isKnife(w) || !held(p, w)) return; if (!validRay(dir)) { p.dac?.flag('packet', t0); return; }
    if ((MATCH && roundOver) || inCar(p) || (siege && siege.phase === 'prep' && p.siege)) return;
    endQuiet(p, t0); dropReload(p, -1, t0);
    strike(p, w, heavy, dir, lag, drawn);
  }
  const crewOf = p => (p.ride ? [p.ride.driver, ...p.ride.riders] : null);   // thrown out of a car, a grenade does not touch those who sit beside the thrower
  // the launcher's round (GL): out of the barrel along the aim the client sent (its spread already in it), at the
  // round's speed, no loft. It starts MUZZLE along the aim, or at the wall or the fence that stands nearer (then it
  // strikes at once, unarmed: a dud). The 'nade' message is its shot too: the page draws the round, the flash and the
  // thump from it.
  function launch(p, ray, t0) {
    if (!Array.isArray(ray)) return;
    const d = [num(ray[0], 1), num(ray[1], 1), num(ray[2], 1)], l = Math.hypot(...d); if (l < 0.5) return; d.forEach((x, i) => d[i] = x / l);
    const eye = [p.x, p.y, p.z], wall = world.freePath(eye, d, MUZZLE + 0.3), mz = Math.max(0, Math.min(MUZZLE, wall - 0.15)), id = nextNade++;
    const m = [eye[0] + d[0] * mz, eye[1] + d[1] * mz, eye[2] + d[2] * mz], o = world.nadeStart ? world.nadeStart(eye, m) : m;
    const n = { id, by: p.id, crew: crewOf(p), kind: 'gl', p: o, o: o.slice(), v: d.map(x => x * GL.speed), t: t0 + GL.maxMs, simT: t0, g: GL.g, drag: GL.drag, impact: true };
    nades.set(id, n); all({ t: 'nade', id, by: p.id, kind: 'gl', p: n.p, v: n.v, fuse: GL.maxMs });
  }
  function throwNade(p, u, sp = NADE.speed, kind = 'nade') {
    if (!NADE_KINDS.includes(kind)) kind = 'nade';
    const [field] = beltOf[kind], t0 = now();
    if (!p.alive || p.drive || p[field] <= 0 || t0 - p.lastNade < NADE.cooldownMs || roundOver || (siege && siege.phase === 'prep' && p.siege)) return;
    endQuiet(p, t0); p[field]--; spendIssued(p, kind); p.lastNade = t0; refill(p, kind); invMsg(p);   // a stored grenade takes the thrown one's place on the belt
    sp = Math.max(NADE.minSpeed, Math.min(NADE.maxSpeed, sp)); const id = nextNade++;   // the charged throw: the client sends the speed it gathered holding the mouse
    const fuse = kind === 'smoke' ? SMOKE.fuseMs : kind === 'napalm' ? NAPALM.fuseMs : NADE.fuseMs;
    const h = [p.x, p.y - 0.2, p.z], s0 = [h[0] + u[0] * 0.6, h[1] + u[1] * 0.6, h[2] + u[2] * 0.6];   // 0.6 m out of the hand, or off the fence it is thrown from against
    const n = { id, by: p.id, crew: crewOf(p), kind, p: world.nadeStart ? world.nadeStart(h, s0) : s0, v: [u[0] * sp, u[1] * sp + NADE.loft * sp, u[2] * sp], t: t0 + fuse, simT: t0 };
    nades.set(id, n); all({ t: 'nade', id, by: p.id, kind, p: n.p, v: n.v, fuse });
  }
  // the end of a round: the table of the round goes to everybody, ten seconds later the scores are cleared and the next round starts
  function endRound(winner) {
    if (holy) endHoly(now(), null, 'round');   // the race steps aside for the round's end
    if (siege) endSiege(now(), null, 'round');   // the siege steps aside too
    roundOver = true;
    for (const p of players.values()) if (p.prof) { p.prof.add('rounds'); if (p === winner) p.prof.add('wins'); }
    const rows = [...players.values()].map(p => ({ id: p.id, name: p.name, tag: p.clan ? p.clan.tag : undefined, kills: p.kills, deaths: p.deaths, heads: p.st.heads, dmg: Math.round(p.st.dmg), acc: p.st.shots ? Math.round(100 * p.st.hitShots / p.st.shots) : 0 }));
    rows.sort((a, b) => b.kills - a.kills || b.dmg - a.dmg || a.deaths - b.deaths);
    all({ t: 'win', mode: MODE, name: winner.name, rows, mvp: rows.length ? rows[0].id : 0, nextMs: 10000 });
    timers.push(setTimeout(() => { for (const p of players.values()) { p.kills = p.deaths = 0; p.st = { shots: 0, hitShots: 0, dmg: 0, heads: 0 }; if (p.markUntil) { p.markUntil = 0; all({ t: 'unmark', id: p.id }); } } roundOver = false; sendBoard(); newRound(); all({ t: 'chat', text: 'Новый раунд' }); clearBags(); for (const z of zones.values()) all({ t: 'zoneEnd', id: z.id }); zones.clear(); if (cargo) { all({ t: 'cargoEnd', id: cargo.id }); cargo = null; } nextCargoAt = now() + CARGO.firstMs; }, 10000));
  }
  // ---- the match (storm.mjs): two hours by the wall clock — the day of the game. The fight with respawns; the door open
  // for the first half hour (a reload or a dropped connection of one who already plays in it gets back in later); the
  // «Шторм» of the last twenty minutes: the circle that begins beyond the whole field and shrinks to a random point of
  // open ground, the burn outside, one life, the last one standing wins. The victory table stands until the next match;
  // at its start everybody still here is back on his feet with the scores cleared. The cycle is clock-driven
  // (tickMatch every 500 ms), so a restart of the server keeps the schedule.
  let match = null, storm = null;
  // the «Царь горы» event (HOLY, combat.mjs): Church Hill is called for a few minutes — four bell-tower altars, a buff
  // per taken temple, the grand prize for holding all. Nobody is carried there: the field stays as it was
  let holy = null, nextHolyAt = now() + HOLY.firstMs, holySeq = 1, areaRev = 0, holyWarned = false;
  let siege = null, siegeSeq = 1, nextSiegeAt = now() + SIEGE.firstMs, siegeWarned = false;   // the «Штурм Динабурга» event (SIEGE, combat.mjs)
  const fieldArena = () => arena;   // the arena in force: the chosen one, or none (the open city)
  const HILL_AREA = HOLY.hill;   // the field of the bots sent to the race (the pilgrims): the hill and its slopes
  const inHill = p => Math.hypot(p.x - HILL_AREA.cx, p.z - HILL_AREA.cz) < HILL_AREA.r;
  const onHill = p => !!(p && p.bot && p.bot.pilgrim && inHill(p));   // a pilgrim on the hill fights there until he is brought home
  const arenaPub = a => a && { name: a.name, cx: a.cx, cz: a.cz, r: a.r, bases: a.bases };
  const bootAt = now();
  const fmtMin = ms => { const m = Math.round(ms / 60000); return m >= 60 && m % 60 === 0 ? m / 60 + ' ч' : m + ' мин'; };
  const fmtSpan = ms => ms < 60000 ? Math.round(ms / 1000) + ' с' : fmtMin(ms);   // an event's span in the chat: seconds under a minute
  const evOn = kind => !opts.events || opts.events.enabled(kind);   // the event's auto-run: the admin panel can pause the schedule (events.mjs)
  const stormFight = () => !!storm && (storm.phase === 'play' || storm.phase === 'sudden');
  const SIEGE_AREA = { name: 'Динабургская крепость', cx: SIEGE.cx, cz: SIEGE.cz, r: SIEGE.r };   // the field of the siege: the fortress and its approaches
  const siegeFight = () => !!siege && (siege.phase === 'prep' || siege.phase === 'assault');   // the dome is up or the assault runs
  const siegeCounts = () => { const c = { a: 0, d: 0 }; for (const p of players.values()) if (p.siege) c[p.siege]++; return c; };
  const stormAlive = () => [...players.values()].filter(p => p.alive);
  // the storm and the race are fought by units: a team of the players is one, everybody else is his own
  const unitOf = p => (p.clan ? 'c' + p.clan.id : 'p' + p.id);
  const units = list => new Set(list.map(unitOf)).size;
  let access = opts.access || 'auto';
  const joinUntil = () => access === 'closed' ? 0 : access === 'open' ? match.stormAt : Math.max(match.joinUntil, bootAt + MATCH.grace);   // a restart opens the door for a few minutes: the players it dropped come back
  function matchPublic() {
    if (!match) return null;
    const t = now(), ju = joinUntil();
    return { n: match.n, phase: !storm ? 'fight' : storm.phase === 'end' ? 'over' : 'storm', len: match.len, left: Math.max(0, match.end - t), stormIn: Math.max(0, match.stormAt - t), stormMs: match.stormMs, joinLeft: Math.max(0, ju - t), joinMs: match.joinUntil - match.start, open: t < ju };
  }
  const broadcastMatch = () => all({ t: 'match', ...matchPublic() });
  function stormPublic() {
    if (!storm) return null;
    const t = now(), roundLeft = storm.phase === 'play' ? Math.max(0, storm.suddenAt + storm.suddenMs - t) : storm.phase === 'sudden' ? Math.max(0, storm.t1 - t) : 0;
    return { phase: storm.phase, pi: storm.pi, stages: storm.plan.length, kind: storm.kind, left: Math.max(0, storm.t1 - t), roundLeft, t0: storm.t0, t1: storm.t1, from: storm.from, to: storm.to, cur: storm.cur, dps: storm.dps, final: storm.final, alive: stormAlive().length, total: players.size, cycle: match.n };
  }
  const broadcastStorm = () => all({ t: 'storm', ...(stormPublic() || { phase: 'off' }) });   // 'off': the new match, the page takes the storm down
  function stormSpawnPoint() {   // a walkable spot inside the current circle: the late join appears in the fight, facing its middle
    const c = storm.cur;
    for (let k = 0; k < 40; k++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * Math.max(6, c.r * 0.8), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; if (world.walkable(x, z)) return [x, z, Math.atan2(c.x - x, c.z - z) + Math.PI]; }
    const [x, z] = walkSpot(c.x, c.z); return [x, z, Math.random() * 6.283];
  }
  function startMatch(s) {
    const first = !match;
    match = { ...s, roster: new Set(), out: new Set(), back: new Map(), warned: new Set(), lastBeat: now(), closedSaid: false };   // roster: the keys that play this match; out: the keys the storm took; back: what those who left will find (comeback.mjs)
    storm = null; roundOver = false;
    if (first) return;   // the server's first match: nobody to bring back yet
    nades.clear(); bullets.clear();
    for (const z of zones.values()) all({ t: 'zoneEnd', id: z.id }); zones.clear();
    if (cargo) { all({ t: 'cargoEnd', id: cargo.id }); cargo = null; } nextCargoAt = now() + CARGO.firstMs;
    if (holy) { holy = null; all({ t: 'holyEnd', reason: 'match', arena: arenaPub(arena) }); } nextHolyAt = now() + HOLY.firstMs; holyWarned = false;
    if (siege) endSiege(now(), null, 'match'); nextSiegeAt = now() + SIEGE.firstMs; siegeWarned = false;
    raid.reset();   // the raid of the last match is over with it
    clearBags();   // the backpacks of the last match are gone with it
    city?.reset();
    for (const p of players.values()) {
      p.kills = p.deaths = 0; p.streak = 0; p.st = { shots: 0, hitShots: 0, dmg: 0, heads: 0 };
      if (p.markUntil) { p.markUntil = 0; all({ t: 'unmark', id: p.id }); }
      if (p.mkey) match.roster.add(p.mkey);   // whoever is here plays the new match: a reload brings him back after the door closes
      const [x, z, yaw] = besideMate(p, q => q.matchSeat === match.n) || areaPoint(p); spawn(p, x, z, yaw); p.matchSeat = match.n;   // a team gathers in one place
    }
    fillBots(); sendBoard(); newRound(); broadcastStorm(); broadcastMatch();
    all({ t: 'chat', text: 'Новый раунд: ' + fmtMin(match.len) + ', вход открыт ' + fmtMin(match.joinUntil - match.start) + ', в конце — шторм на ' + fmtMin(match.stormMs) });
  }
  function startStorm(t) {
    const f = stormField(arena, HX, HY), final = pickFinal(world, f.fin), k = match.stormMs / STORMC.windowMs, plan = stormPlan(f.c, final, match.stormAt, undefined, f.r0, k), last = plan[plan.length - 1];
    storm = { phase: 'play', pi: 0, kind: 'hold', lastKind: 'hold', plan, final, k, suddenAt: last.tEnd, suddenMs: Math.round(STORMC.suddenMs * k), playStart: t, t0: plan[0].t0, t1: plan[0].tEnd, from: plan[0].from, to: plan[0].to, cur: { ...plan[0].from }, dps: plan[0].dps, deaths: [], lastTick: t, lastBeat: t, units0: 0 };
    // the fallen of the fight stand up for the storm: from here everybody has one life
    for (const p of players.values()) if (!p.alive) { if (p.bot) spawn(p); else { const [x, z] = walkSpot(p.x, p.z); spawn(p, x, z, p.yaw); } }
    storm.units0 = units(stormAlive());
    all({ t: 'chat', text: '⚡ Шторм! Осталось ' + fmtMin(match.stormMs) + '. Одна жизнь, побеждает последний выживший. Зона сужается к золотому лучу. В круге у его основания HP восстанавливаются вдвое быстрее.' });
    broadcastStorm(); broadcastMatch();
  }
  function endStorm() {
    const t = now(), alive = stormAlive(), dead = [...players.values()].filter(p => !p.alive).sort((a, b) => b.diedAt - a.diedAt);
    const order = [...alive, ...dead], winner = order[0] || null;   // the last fallen is the last survivor when the storm takes everybody
    const won = p => !!winner && unitOf(p) === unitOf(winner);   // the winner's whole team wins, the fallen members too
    const place = new Map(order.map((p, i) => [p.id, i + 1]));
    Object.assign(storm, { phase: 'end', kind: 'hold', t0: t, t1: match.end, dps: 0 });
    roundOver = true;
    const contest = storm.units0 >= 2;   // a win needs somebody to win against: alone (or one team alone) nobody takes a win
    for (const p of players.values()) { if (p.prof) { p.prof.add('rounds'); if (contest && won(p)) p.prof.add('wins'); } if (contest && won(p)) earn(p, ECON.win, 'win'); }
    const rows = order.map(p => ({ id: p.id, name: p.name, tag: p.clan ? p.clan.tag : undefined, kills: p.kills, deaths: p.deaths, heads: p.st.heads, dmg: Math.round(p.st.dmg), acc: p.st.shots ? Math.round(100 * p.st.hitShots / p.st.shots) : 0, place: place.get(p.id), alive: p.alive }));
    const squad = winner && winner.clan && [...players.values()].filter(won).length > 1 ? winner.clan : null;   // a team of the players won together
    const name = !winner ? 'Шторм' : squad ? '[' + squad.tag + '] ' + squad.name : winner.name;
    all({ t: 'win', mode: 'storm', name, clan: squad ? squad.id : undefined, rows, mvp: winner ? winner.id : 0, nextMs: Math.max(0, match.end - t) });
    all({ t: 'chat', text: !winner ? 'Шторм завершён: выживших нет' : squad ? 'Раунд завершён: победила команда [' + squad.tag + '] ' + squad.name + ' — последние выжившие' : 'Раунд завершён: победил ' + winner.name + ' — последний выживший' });
    broadcastStorm(); broadcastMatch();
  }
  function tickStorm(t) {
    if (storm.phase === 'end') return;
    if (storm.phase === 'play') {
      const plan = storm.plan;
      while (storm.pi < plan.length && t >= plan[storm.pi].tEnd) storm.pi++;
      if (storm.pi >= plan.length) {   // the stages are out: the last circle closes to nothing
        storm.cur = { ...plan[plan.length - 1].to };
        Object.assign(storm, { phase: 'sudden', kind: 'shrink', from: { ...storm.cur }, to: { x: storm.final.x, z: storm.final.z, r: 0 }, t0: storm.suddenAt, t1: storm.suddenAt + storm.suddenMs, dps: STORMC.suddenDps });
        all({ t: 'chat', text: 'Шторм: финал — зона исчезает!' }); broadcastStorm();
      } else {
        const ph = plan[storm.pi];
        storm.kind = t < ph.tShrink ? 'hold' : 'shrink';
        storm.t0 = ph.t0; storm.t1 = ph.tEnd; storm.from = ph.from; storm.to = ph.to; storm.dps = ph.dps;
        storm.cur = stageCircle(ph, t);
        if (storm.kind !== storm.lastKind) { storm.lastKind = storm.kind; if (storm.kind === 'shrink') all({ t: 'chat', text: 'Шторм: зона сужается — бегите в круг!' }); broadcastStorm(); }
      }
    }
    if (storm.phase === 'sudden') {
      const k = Math.max(0, Math.min(1, (t - storm.t0) / storm.suddenMs));
      storm.cur = { x: storm.from.x + (storm.to.x - storm.from.x) * k, z: storm.from.z + (storm.to.z - storm.from.z) * k, r: storm.from.r * (1 - k) };
    }
    if (t - storm.lastTick >= STORMC.tickMs) {   // the burn outside, twice a second — the napalm's own rhythm (stepZones)
      storm.lastTick = t; const c = storm.cur, dmg = Math.max(1, Math.round(storm.dps * STORMC.tickMs / 1000));
      for (const v of players.values()) {
        if (!v.alive || t <= v.protectUntil) continue;
        if (Math.hypot(v.x - c.x, v.z - c.z) < c.r) continue;
        hurt(v, v, dmg, 0, W_STORM, [c.x, v.y, c.z]);
      }
    }
    if (t - storm.lastBeat >= 2000) { storm.lastBeat = t; broadcastStorm(); }
    if (t > storm.playStart + 5000 && units(stormAlive()) <= 1) endStorm();   // the last survivor (the last team standing) takes the match
  }
  function tickMatch() {
    const t = now(), s = matchAt(t, MATCH.len, MATCH.off);
    if (!match || s.n !== match.n) {
      if (opts.match.joinShare != null) s.joinUntil = Math.min(s.stormAt, s.start + Math.round(s.len * opts.match.joinShare));
      startMatch(s);
    }
    if (!storm) {
      for (const w of MATCHC.warnMs) if (!match.warned.has(w) && t < match.stormAt && t >= match.stormAt - w && match.stormAt - w > match.start) {
        match.warned.add(w); all({ t: 'chat', text: '⚡ Шторм через ' + fmtMin(w) + ': последние ' + fmtMin(match.stormMs) + ' раунда — одна жизнь, зона сужается' }); broadcastMatch();
      }
      if (t >= match.stormAt) { if (holy) endHoly(t, null, 'storm'); if (siege) endSiege(t, null, 'storm'); startStorm(t); }
    }
    if (storm) tickStorm(t);
    if (!match.closedSaid && t >= joinUntil()) { match.closedSaid = true; all({ t: 'chat', text: 'Вход в раунд закрыт: новые игроки — в следующем' }); broadcastMatch(); }
    if (t - match.lastBeat >= 10000) { match.lastBeat = t; broadcastMatch(); }
  }
  // ---- bots
  // Use the same perimeter for heading to the crate and fighting over it. The hill and the drop
  // are local events: a pair elsewhere in town still ignores one another.
  const nearCargo = p => cargo && Math.hypot(p.x - cargo.x, p.z - cargo.z) < (cargo.state === 'landed' ? 280 : 90);
  // A truce for targeting and damage only. Bots still spawn apart and count as separate contestants.
  function spares(a, b) {
    if (a === b || !a.bot || !b.bot || siegeFight()) return ally(a, b);
    if (stormFight() || (holy && inHill(a) && inHill(b)) || (nearCargo(a) && nearCargo(b))) return false;
    // Once the crate is gone, only the marked carrier and its pursuers fight each other.
    return !(a.markUntil || b.markUntil) || Math.max(a.markUntil, b.markUntil) <= now();
  }
  const enemyBase = () => { const A = fieldArena(); if (!A) return null; const pts = A.bases.flat(); return pts[Math.floor(Math.random() * pts.length)]; };   // any base point: the spawns are everybody's
  // a players' car at (x, z) for a bot's step (radius 0.45 m, its feet below the roof): it walks round, as a player is pushed out (src/game/veh-col.js vehPush)
  const carAt = (x, z, p) => {
    for (const c of carsBy(p)) if (Math.abs(c.x - x) < 6 && Math.abs(c.z - z) < 6 && pushOut(c, x, z, 0.45, p.y - (p.eye || 1.7))
      && !(Math.hypot(x - c.x, z - c.z) > Math.hypot(p.x - c.x, p.z - c.z) && pushOut(c, p.x, p.z, 0.45))) return true;   // who came up in one walks out of it
    return false;
  };
  const brain = createBrain({ get slice() { return opts.sliceMs ?? (stormFight() ? 10 : 4); }, wepOf, players, now, world, carAt, carsBy, get area() { return siegeFight() ? SIEGE_AREA : (fieldArena() || area); }, areaOf: p => (siegeFight() ? SIEGE_AREA : fieldArena() || (onHill(p) ? HILL_AREA : (p.bot && p.bot.hub) || area)), get field() { return !fieldArena(); }, get areaRev() { return areaRev; }, WEAPONS, R, shoot, throwNade, spawn, fall, roundOver: () => roundOver, enemyBase, reload: beginReload, equip, light: () => lightNow(), get items() { return items; }, get zones() { return zones; }, get cargo() { return cargo; }, get holy() { return holy; }, holyUnit: p => unitOf(p), speedMul: p => speedMul(p), spares, nearCargo, get siege() { return siegeFight() ? siege : null; }, get dome() { return siege && siege.phase === 'prep' ? { cx: SIEGE.cx, cz: SIEGE.cz, r: SIEGE.domeR } : null; }, get storm() { return stormFight() ? { ...storm.cur, next: storm.phase === 'play' ? storm.to : null } : null; } });   // the safe circle and the next one: the bots roam towards where the storm is going   // items and cargo are declared below: getters read them once the game is built; storm: the safe circle the bots run into
  let botN = 0, botTarget = 0, botLevel = opts.level;   // population to fill with bots when there are fewer humans
  function addBot(level) {
    if (players.size >= BOT_MAX) return null;
    const p = newPlayer(); let nm = botName(botN++); while ([...players.values()].some(q => q.name === nm)) nm = botName(botN++); p.name = nm; p.char = botChar(); p.joined = true; p.joinedAt = now(); brain.make(level || botLevel, p); players.set(p.id, p);
    botTarget = Math.max(botTarget, players.size);
    spawn(p);
    if (siegeFight()) { const c = siegeCounts(); p.siege = c.a <= c.d ? 'a' : 'd'; siegeTeleport(p); }   // a bot added mid-siege joins the smaller side at once
    sendBoard(); all({ t: 'chat', text: p.name + ' в игре' }); return p;
  }
  // who gives his place up: the last bot come that is not of the guard. A player who joins never takes a guard's place
  // (with nobody else left he comes on top of them); the admin who asks for fewer bots gets the guard too, last of all
  const spareBot = () => [...players.values()].reverse().find(p => p.bot && !p.bot.guard), lastBot = () => spareBot() || [...players.values()].reverse().find(p => p.bot);
  function detachBot(b = lastBot()) {
    if (!b || !b.bot || !players.delete(b.id)) return false;
    for (const q of players.values()) { q.dac?.seen.delete(b.id); q.dac?.los.delete(b.id); }
    all({ t: 'left', id: b.id });
    return true;
  }
  function removeBot(b) {
    if (!detachBot(b)) return false;
    botTarget--; sendBoard(); return true;
  }
  function fillBots() {
    // No fresh lives during the storm. Reconnects use the vacant seats first.
    while (players.size < botTarget && addBot()) {}
  }
  function setBotTarget(n) {
    botTarget = Math.min(BOT_MAX, n);
    const guards = () => [...players.values()].filter(p => p.bot && p.bot.guard);
    while (players.size > botTarget && detachBot(guards().length > guardShare(botTarget) ? guards().at(-1) : lastBot())) {}   // the guard grows smaller with the population asked for
    fillBots();
    sendBoard();
    return players.size - humans().length;
  }
  // the admin panel (admin.mjs): a player is put out of the fight (a bot simply goes), and the server says a line to everybody
  const cleanWhy = why => String(why || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  function kick(id, why) {
    const p = players.get(+id); if (!p) return false;
    if (p.bot) return removeBot(p);
    const w = cleanWhy(why);
    all({ t: 'chat', text: p.name + ' исключён администратором' + (w ? ': ' + w : '') });
    send(p, { t: 'kicked', why: w || undefined });   // the player's own screen says why the connection went
    if (p.conn) p.conn.close();   // the close of the connection takes him out (handle.close below)
    return true;
  }
  // the ban of an account (moderation.mjs): whoever plays with it now goes, with the term and the reason on his screen
  function banOut(acct, ban) {
    const out = [...players.values()].filter(p => !p.bot && p.acct && p.acct.toLowerCase() === String(acct).toLowerCase());
    for (const p of out) {
      all({ t: 'chat', text: p.name + ' заблокирован администратором' + (ban.why ? ': ' + ban.why : '') });
      send(p, { t: 'banned', left: ban.until ? Math.max(0, ban.until - now()) : 0, why: ban.why || undefined });
      if (p.conn) p.conn.close();
    }
    return out.length;
  }
  // a line to the players of one account only (the admin's mute: «чат закрыт на …»)
  // the admin panel changed the coins of an account: whoever plays with it hears the new balance
  function coinsTo(acct, coins, add) {
    let n = 0;
    for (const p of players.values()) if (!p.bot && p.acct && p.acct.toLowerCase() === String(acct).toLowerCase()) { send(p, { t: 'coins', coins, add, why: 'admin' }); n++; }
    return n;
  }
  function tell(acct, text) {
    let n = 0;
    for (const p of players.values()) if (!p.bot && p.acct && p.acct.toLowerCase() === String(acct).toLowerCase()) { send(p, { t: 'chat', text }); n++; }
    return n;
  }
  function say(text) {
    const s = String(text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!s) return false;
    sendAll({ t: 'chat', text: s }); chatOut('admin', { text: s }); return true;
  }
  // ---- messages of a player
  function attach(conn) {
    const p = newPlayer(); p.conn = conn;
    let closed = false;
    if (opts.dac) p.dac = monitor(p);
    const handle = {
      get joined() { return p.joined; }, get player() { return p; },
      close() {
        closed = true;
        if (!p.joined || !players.delete(p.id)) return;
        if (sessions.get(p.acct) === p) sessions.delete(p.acct);
        for (const q of players.values()) { q.dac?.seen.delete(p.id); q.dac?.los.delete(p.id); }
        p.dac?.disconnect?.();
        if (!p.dac?.historyKey && p.dac?.events.length) {
          archive.set(p.id, { row: { ...p.dac.row(now()), offline: true }, frames: p.dac.evidence || p.dac.frames(now()) });
          if (archive.size > 64) archive.delete(archive.keys().next().value);
        }
        dropCar(p);   // his car leaves the field with him
        // leaving alive puts the own things back into the stash; leaving in the middle of a fight (hurt within ECON.logoutMs) drops them as a death would
        const hot = now() - p.hurtAt < ECON.logoutMs; keepBack(p, now(), hot);
        if (p.alive) { if (hot) dropBag(p, now(), false); else bank(p); }
        all({ t: 'left', id: p.id }); if (!storm) fillBots(); sendBoard(); all({ t: 'chat', text: p.name + ' вышел' });
      },
      // a frame of the radio (voice.mjs): to the own team at any distance, to everybody else within HEAR metres, quieter
      // with the distance. The first frame of a transmission is answered with who of the team is there to hear it
      voice(raw) {
        if (closed || !p.joined || !isFrame(raw)) return;
        const t0 = now(); if (!(p.air ||= budget(FLOW.rate, FLOW.burst, t0))(t0)) return;
        const start = raw[1] & FIRST;
        if (p.acct && opts.mod && opts.mod.silenced(p.acct)) { if (start) send(p, { t: 'air', mute: 1 }); return; }   // the closed chat closes the radio too
        const mates = []; let radio = null;
        for (const q of players.values()) {
          if (q === p || q.bot || !q.conn) continue;
          const mate = onAir(p, q), gain = mate ? 1 : loudness(Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z));
          if (mate) mates.push(q.id);
          if (gain < 0.01 || q.conn.lag > FLOW.lag || q.flow.behind()) continue;
          q.conn.send(mate ? radio ||= relay(raw, p.id, true, 1) : relay(raw, p.id, false, gain));
        }
        if (start) send(p, { t: 'air', mates });
      },
      message(raw) {
        if (closed) return;
        const t0 = now(); if (t0 - p.win > 1000) { p.win = t0; p.msgs = 0; }
        let m; try { m = typeof raw === 'string' ? JSON.parse(raw) : JSON.parse(String(raw)); } catch { return; }
        if (p.dac && !validPacket(p, m)) { p.dac.flag('packet', t0); return; }
        if (!m || typeof m !== 'object') return;
        if (++p.msgs > 90) { p.dac?.flag('packet', t0); return; }
        if (m.t === 'join' && !p.joined) {
          const who = acc ? acc.byKey(m.key) : null;
          if (acc && !who) { send(p, { t: 'auth-required' }); conn.close(); return; }   // an account is mandatory: the key must belong to an account of this server
          if (who && !who.name) { send(p, { t: 'nick-required' }); conn.close(); return; }   // signed in, but the nick is not chosen yet
          const key = who?.key || m.key;   // the key of the results: the page may hold another one (rekey in accounts.mjs)
          const ban = who && opts.mod ? opts.mod.banOf(who.name) : null;   // a banned account stays out (moderation.mjs): the term and the reason go to its screen
          if (ban) { send(p, { t: 'banned', left: ban.until ? Math.max(0, ban.until - t0) : 0, why: ban.why || undefined }); conn.close(); return; }
          // the same page comes back while its dead connection is still open here (a phone after a call, another network): the
          // old body leaves by the usual rules, then the new one comes. Another page of the account is a 'duplicate' below
          const old = who && sessions.get(who.name);
          p.sid = /^[0-9a-f]{24}$/.test(m.sid || '') ? m.sid : ''; p.leave = () => { handle.close(); conn.close(); };
          if (old && p.sid && old.sid === p.sid) old.leave();
          if (humans().length >= MAX) { send(p, { t: 'full' }); conn.close(); return; }
          const mkey = MATCH && validKey(key) ? key : '', out = !!mkey && stormFight() && match.out.has(mkey);
          if (access === 'closed' && !match?.roster.has(mkey)) { send(p, { t: 'maintenance' }); conn.close(); return; }
          if (MATCH && (out || (now() >= joinUntil() && !match.roster.has(mkey)))) { send(p, { t: 'closed', out: out ? 1 : undefined, ...matchPublic() }); conn.close(); return; }   // the door of the match: its first half hour; later only who plays in it comes back — not the one the storm took
          const was = mkey && match.back.get(mkey), body = bodyBack(was, t0);   // he has played in this match: the score, and the body if it still stands (comeback.mjs)
          if (body === undefined) { match.out.add(mkey); send(p, { t: 'closed', out: 1, ...matchPublic() }); conn.close(); return; }
          if (p.dac) {
            if (m.dac !== 1) { send(p, { t: 'update' }); conn.close(); return; }
            if (who && sessions.has(who.name)) { send(p, { t: 'duplicate' }); conn.close(); return; }
            if (who) sessions.set(who.name, p);
            p.dac.sequenced = true;
          }
          p.mkey = mkey; if (mkey) match.roster.add(mkey);
          if (lb && m.board !== false && validKey(key) && ![...players.values()].some(q => q.key === key)) { p.key = key; const r = lb.identify(key, nameBase(m.name), n => !taken(n)); p.name = r.name; p.prof = r.prof; } else p.name = cleanName(m.name);
          p.acct = who ? who.name : ''; p.clan = clanOf(p);
          if (p.dac && who) history?.connect(p, key, serverId);
          if (players.size >= botTarget) detachBot(spareBot() || null);
          p.wire = m.net === 1; p.flow = snapFlow(p.wire); p.char = cleanChar(m.char); p.joined = true; p.joinedAt = t0; players.set(p.id, p);
          if (was) { match.back.delete(mkey); p.kills = was.kills; p.deaths = was.deaths; p.st = was.st; }
          if (body) { p.streak = body.streak; if (body.siege) { p.siege = body.siege.side; p.siegeBack = body.siege.back; } if (holy && body.holy === holy.id) p.holyIn = holy.id; }
          if (!body || !wearBack(p, body.carry)) { newKit(p); if (stash && p.acct) wearKit(p, stash.take(p.acct)); if (body) body.carry = null; }
          if (stash && p.acct) p.car = stash.car(p.acct); else if (!stash && isCarKind(m.car)) p.car = m.car;   // Servers with STASH=off accept a valid car from the client.
          send(p, { t: 'hello', mode: MODE, id: p.id, car: p.car || undefined, cars: [...cars.values()].map(carPub), fences: broken.list(), server: NAME, srv: opts.id || 1, name: p.name, win: WIN, back: was ? (body ? 2 : 1) : undefined, clan: p.clan || undefined, now: now(), arena: arenaPub(fieldArena()), holy: holyPublic() || undefined, siege: siegePublic() || undefined, drones: raid.pub() || undefined, mySide: p.siege || undefined, rules: { hp: R.hp, range: R.range }, tuning: opts.settings?.rules, day: dayNow() || undefined, board: board(), loot: activeItems(), zones: [...zones.values()].map(z => ({ ...zoneMsg(z), left: Math.max(0, z.until - now()) })), bags: [...bags.values()].map(bagMsg), cargo: cargoMsg(), marks: marks(), attach: Object.fromEntries([...players.values()].map(q => [q.id, q.attach])), match: matchPublic() || undefined, storm: stormPublic() || undefined });
          p.table = p.wire;   // he has the table now: what changed since the last one the others got is laid over it (sendBoard below)
          const mate = body ? null : besideMate(p);   // a team appears together: next to a living teammate (in an arena the base decides)
          if (body) spawn(p, body.x, body.z, body.yaw, true, body);
          else if (stormFight()) { const [sx, sz, syaw] = mate || stormSpawnPoint(); spawn(p, sx, sz, syaw, true); }   // a join in the storm appears inside the circle
          else if (mate && !fieldArena()) spawn(p, mate[0], mate[1], mate[2]); else spawn(p, m.x, m.z, m.yaw);
          sendBoard(); all({ t: 'chat', text: (p.clan ? '[' + p.clan.tag + '] ' : '') + p.name + (was ? ' снова' : '') + (stormFight() ? ' в шторме' : ' в игре') });
          return;
        }
        if (!p.joined) return;
        p.flow.got(m.s, t0);   // how many snapshots have come to him (wire.mjs): in his states, or alone in an 'ack' when none go (dead, a hidden page)
        if (m.t === 'report' && p.dac && history && !p.alive) {
          send(p, { t: 'reportAck', result: history.report(p.dac) }); return;
        }
        if (m.t === 'state' && p.alive) {
          const dt = Math.max(0.02, Math.min(0.5, (t0 - p.t) / 1000)), made = p.made(t0, m.n); p.t = t0;
          let x = num(m.x, HX), z = num(m.z, HY), y = Math.max(-50, Math.min(400, num(m.y, 400)));
          // what the state tells besides the place: the look, the crouch, the gun in the hands
          const look = () => {
            p.yaw = num(m.yaw, 100); p.pitch = num(m.pitch, 1.6); p.eye = Math.max(0.9, Math.min(1.8, num(m.h, 1.8) || 1.7)); p.wep = okArm(m.w) && held(p, m.w) ? m.w : p.loadout[0];   // the weapon in hand must be one of the two equipped
            p.flags = p.drive || p.ride ? 0 : handFlags(num(m.f, 255));
            if (p.reloadDone) dropReload(p, p.wep, t0);
            if (p.dac) { p.dac.record(t0); settle(p, t0); }
            p.hist.push([t0, p.x, p.y, p.z, p.eye, p.yaw, p.pitch]); while (p.hist.length > 2 && t0 - p.hist[0][0] > 1000) p.hist.shift();
            p.path.add(t0, [p.x, p.y, p.z, p.yaw, p.pitch, p.eye], made);
          };
          if (p.ride) { carry(p, p.ride, seatNo(p)); p.free = false; p.fallTop = p.y; if (p.dac) p.dac.ads = m.ads === true; look(); return; }   // a passenger is where his seat is
          const car = p.drive; let nc = null;
          if (car) {   // at the wheel: the state carries the car, and the driver sits where his car is (not where his page says he is)
            if (!Array.isArray(m.c)) return;   // a state sent before the page knew it was driving
            const speedLimit = CAR_SPEC[car.kind].maxV * 1.3;
            nc = { kind: car.kind, x: num(m.c[0], HX), y: Math.max(-50, Math.min(400, num(m.c[1], 400))), z: num(m.c[2], HY), yaw: num(m.c[3], 100), pitch: num(m.c[4], 1.2), roll: num(m.c[5], 3.15), v: Math.max(-15, num(m.c[6], speedLimit)), steer: num(m.c[7], 1), slip: Math.max(0, Math.min(1, num(m.c[8], 1))), vl: num(m.c[12], speedLimit), r: num(m.c[13], 8), rise: num(m.c[14], 40) };   // slip: how hard the tyres slide (the smoke and the squeal for the others); vl, r: the side speed and the yaw, for a meeting of two cars; rise: up and down, for a landing
            // These are the rendered road/deck heights at this exact pose. Older clients omit them.
            const hs = m.c[9], spec = CAR_SPEC[car.kind];
            nc.brakeCode = Number.isInteger(m.c[10]) && m.c[10] >= 0 && m.c[10] <= 0xffff ? m.c[10] : null;
            // the slip of the two driven rear tyres (4 bits each, the left one low): a wheel spinning alone on the grass
            nc.spinCode = Number.isInteger(m.c[11]) && m.c[11] >= 0 && m.c[11] <= 0xff ? m.c[11] : null;
            nc.wy = Array.isArray(hs) && hs.length === 4 && hs.every((h, i) =>
              Number.isFinite(h) && h >= -50 && h <= 400 && wheelStroke(nc, spec, i, h) <= spec.step + 0.1) ? hs : null;
            [x, y, z] = seatOf(nc);
          }
          const back = extra => { if (car) forgetMotion(car, t0 + CRASH.calmMs); send(p, { t: 'correct', x: p.x, y: p.y, z: p.z, ...extra, c: car ? carPub(car) : undefined }); };   // put back; a car goes back whole, standing (its speed was cut by no wall)
          const crew = car ? [p, ...car.riders.map(id => players.get(id)).filter(Boolean)] : [p];   // a car goes no farther than everybody in it may
          for (const q of crew) {
            const FA = siegeFight() && q.siege ? SIEGE_AREA : fieldArena();   // the siege keeps its own fighters within the fortress field
            if (FA && Math.hypot(x - FA.cx, z - FA.cz) > FA.r) { back({ out: true }); return; }   // beyond the edge of the arena
          }
          if (siege && siege.phase === 'prep') {   // the dome lets nobody across, in or out — the bystanders too
            const d0 = Math.hypot(p.x - SIEGE.cx, p.z - SIEGE.cz), d1 = Math.hypot(x - SIEGE.cx, z - SIEGE.cz);
            if ((d0 < SIEGE.domeR) !== (d1 < SIEGE.domeR)) { back({ dome: true }); return; }
          }
          const far = Math.hypot(x - p.x, z - p.z), first = p.free && far < 80;   // right after a spawn the client may nudge itself off a wall or out of the water
          const cap = car ? CAR_SPEC[car.kind].maxV * 1.3 : R.runSpeed * speedMul(p) * 1.6;   // the car's own top speed for a driver
          if (p.dac) {
            const eye = Math.max(0.9, Math.min(1.8, num(m.h, 1.8) || 1.7));
            const reason = movement(p, { x, y, z, eye }, world, t0, cap, nc, R.runSpeed * speedMul(p));
            if (reason) { if (!repeated(p, reason)) p.dac.flag(reason, t0, correction(p, x, y, z, t0)); back({ vertical: true }); return; }
            p.dac.ads = m.ads === true;
          }
          p.free = false;
          if (!p.dac && !first && far > cap * dt + 3) back({});   // too fast: put back
          else { p.x = x; p.z = z; p.y = y; if (car) { Object.assign(car, nc); carPath(car, t0, made); carryRiders(car); runOver(p, car, t0); meetCars(car, t0); crash(car, t0); } }
          p.fallTop = Math.max(p.fallTop ?? p.y, p.y);   // the highest point since the last landing: the fall report is capped by it
          look();
        } else if (m.t === 'shoot' && p.alive) shoot(p, okArm(m.w) && held(p, m.w) ? m.w : p.loadout[0], p.dac ? [m.aim] : m.rays, lookBack(m.at, t0, p.rtt, p.dac ? conn : null), m.stop, { nadeLag: Math.min(p.dac ? 2 * PING.rewind : 600, p.rtt), drawn: Number.isFinite(m.at) });
        else if (m.t === 'knife' && p.alive) stab(p, m.w, m.k === 1, m.aim, lookBack(m.at, t0, p.rtt, p.dac ? conn : null), Number.isFinite(m.at));
        else if (m.t === 'throw') { const d = [num(m.dx, 1), num(m.dy, 1), num(m.dz, 1)], l = Math.hypot(...d); if (l >= 0.5) throwNade(p, d.map(x => x / l), m.sp == null ? NADE.speed : num(m.sp, NADE.maxSpeed), m.kind); }
        else if (m.t === 'reload' && p.alive) beginReload(p, okWeapon(m.w) ? m.w : p.wep, t0);
        else if (m.t === 'use' && m.kind === 'med') useMed(p, t0);
        else if (m.t === 'measure' && p.alive) quiet(p, m.on === true, t0);
        else if (m.t === 'ready' && p.alive && Object.hasOwn(beltOf, m.kind)) {   // a stored item takes a free place on the ready belt
          const [field, cap] = beltOf[m.kind], pi = p.pack.indexOf(m.kind);
          if (pi >= 0 && p[field] < cap) { p.pack[pi] = null; p[field]++; invMsg(p); }
        }
        else if (m.t === 'fall' && p.alive && !inCar(p)) { if (p.dac) fell(p, num(m.h, FALL.maxH), t0); fall(p, num(m.h, FALL.maxH)); }
        else if (m.t === 'traffic') transitHit(p, m, t0);   // a tram, a bus or a train met a body on the page: its own player or a bot   // the client landed from a height: the damage is the server's
        else if (m.t === 'park' && p.alive && p.car && !inCar(p)) {   // the car waits by its owner: the page found it a place beside his spawn
          const x = num(m.x, HX), z = num(m.z, HY), c0 = cars.get(p.id);
          if (Math.hypot(x - p.x, z - p.z) > 30 || (p.dac && Math.abs(m.y - p.y) > 8)) return;
          if (c0 && (occupied(c0) || (Math.hypot(c0.x - p.x, c0.z - p.z) < 120 && !drowned(c0)))) return;   // it stands near already: no car out of thin air for a wall — unless it lies under the water
          if (c0) shelve(c0);
          const c = c0 || { id: p.id, driver: 0, riders: newRiders(p.car) };
          Object.assign(c, { kind: p.car, x, z, y: Math.max(-50, Math.min(400, num(m.y, 400))), yaw: num(m.yaw, 100), pitch: num(m.pitch, 1.2), roll: num(m.roll, 1.2), v: 0, vl: 0, r: 0, by: 0, steer: 0, wy: null, tank: tankKey(p), ...patched(tankKey(p)), wearNew: false }); c.path?.clear();   // brought anew: patched up (kept)
          { const T = CAR_SPEC[c.kind].tank; setFuel(c, Math.max(T * PETROL.spare, tanks.get(c.tank) ?? T * PETROL.start)); }
          cars.set(p.id, c); carMsg(c);
        }
        else if (m.t === 'enter' && p.alive && !inCar(p)) {   // into any car from beside it: the seat he asks for, or the first free one if somebody was quicker (id left out: the own car)
          const c = cars.get(m.id == null ? p.id : Number(m.id)); if (!c || Math.abs(c.v) > SLOW || !nearDoor(c, p.x, p.y - p.eye, p.z, 1.5)) return;
          const free = freeSeats(c); if (free.length) sitDown(p, c, free.includes(m.s) ? m.s : free[0]);
        }
        else if (m.t === 'seat' && p.alive && inCar(p)) {   // over to another free seat inside; the wheel is not left on the move
          const c = inCar(p); if ((p.drive && Math.abs(c.v) > SLOW) || !freeSeats(c).includes(m.s)) return;
          sitDown(p, c, m.s);
        }
        else if (m.t === 'gas' && p.drive) { if (Number.isFinite(m.l) && !p.drive.fill) setFuel(p.drive, Math.min(p.drive.fuel, m.l)); }   // the petrol his engine has burnt
        else if (m.t === 'worn' && p.drive) { const c = p.drive; if (!c.fix && t0 - (c.fixedAt || 0) > 1500 && worsen(c, readWear(m.w))) hurtCar(c); }   // the engine boiled, a hard landing (src/game/breakdown.js): only for the worse
        else if (m.t === 'knock' && p.drive) {   // his car struck a pole of the street (src/world/poles.js; e: the energy it took, v: how fast it was broken off, −1: only bent): the others' pages bend or fell the same one; nothing of the fight depends on it
          if (t0 - (p.knockT || 0) > 1000) { p.knockT = t0; p.knockN = 0; }
          const k = String(m.k || '');
          if (p.knockN++ < 20 && /^-?\d{1,6},-?\d{1,6}$/.test(k)) {
            const s = JSON.stringify({ t: 'knock', k, dx: +num(m.dx, 1).toFixed(2), dz: +num(m.dz, 1).toFixed(2), v: +Math.max(-1, num(m.v, 60)).toFixed(1), e: Number.isFinite(m.e) ? +Math.max(0, num(m.e, 1000)).toFixed(1) : undefined });
            for (const q of players.values()) if (q !== p && q.conn) q.conn.send(s);
          }
        }
        else if (m.t === 'horn' && p.drive) {   // the driver sounds the horn, or lets it go: all hear it, the bots before the car jump aside (bots.mjs carDodge)
          const c = p.drive, on = !!m.on; if (on && t0 - (p.hornT || 0) < 80) return; if (on) p.hornT = t0;
          c.hornOn = on ? t0 : 0; if (on) { c.hornAt = t0; brain.noise(p, c.x, c.y + 1, c.z, SEE_HEAR.horn); }
          const s = JSON.stringify({ t: 'horn', id: c.id, on: on ? 1 : 0 }); for (const q of players.values()) if (q !== p && q.conn) q.conn.send(s);
        }
        else if (m.t === 'fence') {   // a car his page moves went through a bay of a fence (server/fences.mjs): the others see it fall, the bullets pass there
          if (t0 - (p.fenceT || 0) > 1000) { p.fenceT = t0; p.fenceN = 0; }
          const k = String(m.k || ''), up = (p.fenceN = (p.fenceN || 0) + 1) <= 30 ? broken.hit(k, [...cars.values()].filter(c => c === p.drive || c.by === p.id)) : null;
          if (up) {
            const s = JSON.stringify({ t: 'fence', k, dx: +num(m.dx, 1).toFixed(2), dz: +num(m.dz, 1).toFixed(2), v: +Math.max(0, num(m.v, 60)).toFixed(1), at: +num(m.at, 2).toFixed(1) });
            for (const q of players.values()) if (q !== p && q.conn) q.conn.send(s);
            if (up.length) all({ t: 'fence', up });
          }
        }
        /* a car near the driver's own, shoved by it ('shove': an empty car — his page moves it till it stops and reports
           where it is and how it goes; the car he let go on the move the same way, c.by) or dented ('dent': his own or
           the one it met). A few metres a report, only cars within 15 m of his */
        else if (m.t === 'shove' || m.t === 'dent') {
          const c = cars.get(Number(m.id)), me = p.drive;
          if (!c || (c.by !== p.id && (!me || (c !== me && Math.hypot(c.x - me.x, c.z - me.z) > 15)))) return;
          if (t0 - (p.bumpT || 0) > 1000) { p.bumpT = t0; p.bumpN = 0; }
          if (p.bumpN++ > 30) return;
          if (m.t === 'shove') {
            if (c.driver || !Array.isArray(m.c)) return;
            if (c.by && c.by !== p.id && !m.take) return;   // another's page holds it now: only a new knock takes it over
            const x = num(m.c[0], HX), z = num(m.c[2], HY), way = Math.hypot(x - c.x, z - c.z), lim = CAR_SPEC[c.kind].maxV * 1.3; if (way > 6.5) return;
            const took = c.by !== p.id, v = num(m.c[6], lim), vl = num(m.c[7], lim), moving = Math.hypot(v, vl) > 0.15, hs = m.c[9], sp = took ? 0 : way / Math.max(0.08, (t0 - c.byT) / 1000);
            Object.assign(c, { x, z, y: Math.max(-50, Math.min(400, num(m.c[1], 400))), yaw: num(m.c[3], 100), pitch: num(m.c[4], 1.2), roll: num(m.c[5], 3.15), v, vl, r: num(m.c[8], 8), by: moving ? p.id : 0, byT: t0, rise: num(m.c[10], 40) });   // roll: a car over on its side or roof (tumbleStep)
            c.wy = Array.isArray(hs) && hs.length === 4 && hs.every(h => Number.isFinite(h) && Math.abs(h - c.y) < 3) ? hs : null; carPath(c, t0, p.made(t0, m.n)); carryRiders(c);
            if (moving) runOver(p, c, t0, sp * 1.3);
            crash(c, t0);   // a car without a driver may still carry passengers
            if (moving && !took) return;   // on the move it is in the snapshots
            const s = JSON.stringify({ t: 'car', c: carPub(c) });
            for (const q of players.values()) if (q !== p && q.conn) q.conn.send(s);
          } else {
            const d = Array.isArray(m.d) && (m.d.length === 5 || m.d.length === 6) ? m.d.map((v, i) => +num(v, i === 4 ? 40 : 3).toFixed(2)) : null; if (!d) return;
            c.dmg = Math.max(c.dmg || 0, Math.min(1, num(m.dmg, 1)));
            crashWear(c, CAR_SPEC[c.kind], d);
            c.dents ??= []; if (c.dents.length < 12) c.dents.push(d);
            const s = JSON.stringify({ t: 'dent', id: c.id, d, dmg: c.dmg, w: packWear(c) });
            for (const q of players.values()) if (q !== p && q.conn) q.conn.send(s);
          }
        }
        else if (m.t === 'exit' && inCar(p)) {   // out at his door (the page found the spot free), at most a few metres from the car; a passenger may jump out on the move, where his page saw the car a moment ago
          const c = inCar(p), reach = 6 + (p.ride ? Math.abs(c.v) * 0.6 : 0), x = num(m.x, HX), z = num(m.z, HY), sp = Math.hypot(c.v || 0, c.vl || 0); leaveCar(p);
          if (Math.hypot(x - c.x, z - c.z) < reach && (!p.dac || Math.abs(m.y - p.y) < 4)) { p.x = x; p.z = z; p.y = Math.max(-50, Math.min(400, num(m.y, 400))); }
          else send(p, { t: 'correct', x: p.x, y: p.y, z: p.z, vertical: true });
          p.runAt = t0;   // the car he left does not run him over at once
          p.free = true; p.fallTop = p.y; p.eye = 1.7;
          if (sp > CRASH.safe && !(MATCH && roundOver) && !(p.y - 1.7 < (world.water?.(p.x, p.z) ?? -Infinity) + 0.5)) hurt(p, p, Math.round(crashLaw(sp)), 0, W_CRASH, [p.x, p.y, p.z]);   // out on the move: the road takes him at the car's speed
        }
        else if (m.t === 'attach') setSight(p, okWeapon(m.w) ? m.w : p.wep, isSightKey(m.kind) ? m.kind : null);
        else if (m.t === 'swap' && p.alive) swapWeapon(p, m.w, m.slot);   // exchange a backpack gun with an equipped slot
        else if (m.t === 'siegeJoin') {   // the registration of the siege: a side by hand, the balance keeps the sides even
          if (!siege || siege.phase !== 'reg') { send(p, { t: 'siegeDeny', reason: 'closed' }); return; }
          const side = m.side === 'a' || m.side === 'd' ? m.side : null;
          if (side && side !== p.siege) {   // the balance counts the sides without him: a switch moves one from the other side
            const c = siegeCounts(); if (p.siege) c[p.siege]--;
            if (c[side] - c[side === 'a' ? 'd' : 'a'] >= SIEGE.balance) { send(p, { t: 'siegeDeny', reason: 'balance' }); return; }
          }
          p.siege = side; send(p, { t: 'siegeYou', side }); all({ t: 'siege', ...siegePublic() });
        }
        else if (m.t === 'chat') {
          const text = String(m.text || '').replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
          if (!text || t0 - p.lastChat < 700) return; p.lastChat = t0;
          const mu = p.acct && opts.mod ? opts.mod.silenced(p.acct) : null;   // the admin closed the chat of this account (a ban closes it too)
          if (mu) { send(p, { t: 'chat', text: '🔇 Чат для вас закрыт администратором' + (mu.until ? ' ещё на ' + spanRu(mu.until - t0) : '') + (mu.why ? ': ' + mu.why : '') }); return; }
          const say = { t: 'say', id: p.id, name: p.name, tag: p.clan ? p.clan.tag : undefined, text, teamOnly: !!m.team };
          if (m.team && p.clan) { for (const q of players.values()) if (q === p || ally(p, q)) send(q, say); } else all(say);   // the team chat: the own team of the players (without a team the line goes to everybody)
          chatOut(m.team && p.clan ? 'team' : 'say', { id: p.id, name: p.name, acct: p.acct || '', tag: p.clan ? p.clan.tag : '', text });
        } else if (m.t === 'ping') { p.rtt = Math.max(0, Math.min(1000, num(m.rtt, 1000))); if (p.dac) p.rtt = honestPing(p.rtt, conn.rtt); send(p, { t: 'pong', c: m.c });
        } else if (m.t === 'respawn' && !p.alive && !stormFight() && t0 - p.diedAt >= R.respawnMs) {   // the storm does not respawn: one life, the dead watch the end of the match
          const mates = m.mate ? [...players.values()].filter(q => q.alive && ally(p, q)) : [], own = mates.filter(q => sameClan(p, q)), mate = own.length ? own : mates;   // the own team first
          if (m.hill && holy && p.holyIn === holy.id && !hillOut()) { const [x, z, yaw] = hillSpot(p); spawn(p, x, z, yaw, true); }   // enlisted in the race: back beside the hill
          else if (mate.length) { const q = mate[Math.floor(Math.random() * mate.length)], a = Math.random() * 6.283, r = 6 + Math.random() * 8; spawn(p, q.x + Math.cos(a) * r, q.z + Math.sin(a) * r, q.yaw); }   // next to a teammate
          else spawn(p, m.x, m.z, m.yaw);
        }
      },
    };
    return handle;
  }
  // ---- map loot: one layout per round, the same for every player including late joiners ----
  const scatterItems = () => mapLoot(world, area, arena, HUBS, opts.itemCount);
  let items = scatterItems();
  const itemPub = it => ({ id: it.id, kind: it.kind, w: it.w, x: +it.x.toFixed(2), z: +it.z.toFixed(2), rise: it.rise == null ? undefined : +it.rise.toFixed(2) });   // rise: only in a building, 0 on its ground floor
  const activeItems = () => packLoot([...items.values()].filter(it => it.active));
  function newRound() {
    items = scatterItems(); broken.clear(); panes.clear();   // the fences stand again and the windows are whole (the pages: 'round')
    all({ t: 'round', loot: activeItems() });
  }
  function tickItems(t) {
    stepBags(t);   // the dropped backpacks: walked over, emptied, gone after ECON.bagMs
    // only the things in the squares of 8 m the living are in or beside: there are thousands
    const near = new Set(), sq = (x, z) => (Math.floor(x / 8) + 5000) * 10000 + Math.floor(z / 8) + 5000, r = INV.pickR;
    for (const p of players.values()) if (p.alive) for (const dx of [-r, r]) for (const dz of [-r, r]) near.add(sq(p.x + dx, p.z + dz));
    for (const it of items.values()) {
      if (!it.active) {
        if (t >= it.respawnAt) { it.active = true; it.w = lootWeapon(it.kind); all({ t: 'item', ...itemPub(it) }); }
        continue;
      }
      if (!near.has(sq(it.x, it.z))) continue;
      for (const p of players.values()) {
        if (!p.alive || Math.abs(p.x - it.x) > INV.pickR || (it.kind === 'gun' && p.bot) || (p.musket && it.kind !== 'med')) continue;   // a guard of the fortress takes a kit, nothing else
        const dx = it.x - p.x, dz = it.z - p.z;
        if (dx * dx + dz * dz > INV.pickR ** 2) continue;
        if (it.y != null) {
          // Indoors: same storey and a clear reach past the walls and shelves.
          if (Math.abs(p.y - p.eye - it.y) > INV.pickR) continue;
          const dy = it.y + 0.3 - p.y, d = Math.hypot(dx, dy, dz);
          if (d && world.freePath([p.x, p.y, p.z], [dx / d, dy / d, dz / d], d) < d) continue;
        } else if (world.wallCross?.(p.x, p.z, it.x, it.z)) continue;   // open sky: the page models bridges and ramparts over the lidar
        const got = putIn(p, it.kind === 'ammo' ? ammoKey(it.w) : it.kind === 'gun' ? gk(it.w) : it.kind);
        if (!got) continue;   // the belt and the pack are full: the item stays for someone else
        it.active = false; it.respawnAt = t + ITEMS[it.kind].respawnMs;
        all({ t: 'took', id: it.id, kind: it.kind, w: it.w, to: p.id, where: got === 'pack' ? 'pack' : undefined });
        if (p.conn) invMsg(p);
        if (p.bot) for (const k of SIGHT_KEYS) if (p.pack.includes(k)) setSight(p, p.wep, k);   // a bot mounts what it picked, on the weapon in hand
        break;
      }
    }
    for (const p of players.values()) {
      if (p.bot && p.alive && p.hp < 0.45 * R.hp && p.meds > 0) useMed(p, t);   // a bot heals itself when hurt and having a kit
      settleReload(p, t);
    }
  }
  timers.push(setInterval(() => tickItems(now()), 100));
  // ---- the cargo event: a supply crate parachutes into an open spot, a smoke beacon marks the landing, the loot goes
  // to whoever reaches it first — and that one is marked for everyone for a minute (CARGO, combat.mjs). The bait is the
  // fight around the crate: the bots converge on it too (bots.mjs) and hunt the marked carrier afterwards.
  let cargo = null, nextCargoAt = now() + CARGO.firstMs, cargoSeq = 1;
  const marks = () => [...players.values()].filter(p => p.markUntil > now()).map(p => ({ id: p.id, until: p.markUntil }));
  const cargoMsg = () => cargo && { id: cargo.id, x: cargo.x, z: cargo.z, y0: cargo.y0, gy: cargo.gy, t0: cargo.t0, landAt: cargo.landAt, speed: CARGO.speed, state: cargo.state, until: cargo.until };
  // an open spot: walkable ground with nothing overhead (no roof, no canopy) and not right under someone's feet —
  // the race to the crate is the point, so it lands at least 25 m from every living player
  function cargoSpot() {
    for (let k = 0; k < 80; k++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * (area.r - 30), x = area.cx + Math.cos(a) * r, z = area.cz + Math.sin(a) * r;
      if (!world.walkable(x, z) || world.buildingAt(x, z, 200)) continue;
      if ([...players.values()].some(p => p.alive && Math.hypot(p.x - x, p.z - z) < 25)) continue;
      return [x, z];
    }
    const [x, z] = areaPoint(); return [x, z];
  }
  function dropCargo() {
    const [x, z] = cargoSpot(), gy = world.ground(x, z), t0 = now();
    cargo = { id: cargoSeq++, x, z, gy, y0: gy + CARGO.alt, t0, landAt: t0 + CARGO.alt / CARGO.speed * 1000, state: 'fall', until: 0, zoneId: 0, tookBy: 0, tookName: '' };
    all({ t: 'cargo', ...cargoMsg() });
    all({ t: 'chat', text: '📦 Груз сброшен с парашютом — ищите дым-маяк' });
  }
  // the loot into the belt and the pack (the pickup rules of tickItems): what was given, empty when all is full. The
  // rounds: CARGO.ammo boxes for each of the two guns in the hands
  function cargoLoot(p) {
    const got = [];
    for (const w of p.loadout) if (okWeapon(w)) for (let n = 0; n < CARGO.ammo; n++) if (putIn(p, ammoKey(w))) got.push(ammoKey(w));
    for (const [kind, n] of CARGO.loot) for (let k = 0; k < n; k++) {
      if (isSightKey(kind)) {
        const owned = p.pack.filter(x => x === kind).length + p.attach.filter(a => a === kind).length;
        if (owned >= INV[kind + 'Max']) continue;
        const fi = p.pack.indexOf(null); if (fi < 0) continue;
        p.pack[fi] = kind; got.push(kind);
      } else {
        const [field, cap] = beltOf[kind];
        if (p[field] < cap) { p[field]++; got.push(kind); }
        else { const fi = p.pack.indexOf(null); if (fi < 0) continue; p.pack[fi] = kind; got.push(kind); }
      }
    }
    return got;
  }
  function cargoGone(t, why) {
    if (!cargo) return;
    if (cargo.zoneId) { zones.delete(cargo.zoneId); all({ t: 'zoneEnd', id: cargo.zoneId }); }
    all({ t: why === 'took' ? 'cargoTook' : 'cargoEnd', id: cargo.id, to: cargo.tookBy || undefined, name: cargo.tookName || undefined });
    if (why === 'admin') all({ t: 'chat', text: '📦 Груз убран администратором' });
    cargo = null; nextCargoAt = t + CARGO.gapMs;
  }
  function stepCargo(t) {
    for (const p of players.values()) if (p.markUntil && t >= p.markUntil) { p.markUntil = 0; all({ t: 'unmark', id: p.id }); }
    if (roundOver) return;
    if (!cargo) { if (evOn('cargo') && t >= nextCargoAt && players.size && !storm && !holy && !siege && !raid.raid) dropCargo(); return; }   // the storm, the race and the siege run their own fight: no new crate while they hold the field
    if (cargo.state === 'fall') {
      if (t < cargo.landAt) return;
      cargo.state = 'landed'; cargo.until = t + CARGO.groundMs;
      const z = { id: nextNade++, kind: 'beacon', x: cargo.x, y: cargo.gy, z: cargo.z, r: CARGO.beaconR, until: cargo.until, by: 0, lastTick: 0 };
      cargo.zoneId = z.id; zones.set(z.id, z);
      all({ t: 'zone', id: z.id, kind: 'beacon', x: z.x, y: z.y, z: z.z, r: z.r, durMs: CARGO.groundMs });
      all({ t: 'cargoLand', id: cargo.id });
      all({ t: 'chat', text: '📦 Груз приземлился — дым-маяк виден издалека' });
      return;
    }
    if (t >= cargo.until) { cargoGone(t, 'end'); all({ t: 'chat', text: 'Груз исчез — никто не забрал' }); return; }
    for (const p of players.values()) {
      if (!p.alive || Math.hypot(p.x - cargo.x, p.z - cargo.z) > CARGO.pickR) continue;
      if (Math.abs((p.y - p.eye) - cargo.gy) > 3) continue;   // on the ground next to the crate, not flying over it
      const got = cargoLoot(p);
      if (!got.length) continue;   // the belt and the pack are full: the crate stays for someone else
      cargo.tookBy = p.id; cargo.tookName = p.name; earn(p, ECON.cargo, 'cargo');
      p.markUntil = t + CARGO.markMs;
      if (p.bot) for (const k of SIGHT_KEYS) if (p.pack.includes(k)) setSight(p, p.wep, k);   // a bot mounts the rare sight at once
      if (p.conn) invMsg(p);
      all({ t: 'marked', id: p.id, until: p.markUntil, name: p.name });
      cargoGone(t, 'took');
      all({ t: 'chat', text: '🎯 ' + p.name + ' забрал груз — теперь он мишень для всех (' + Math.round(CARGO.markMs / 1000) + ' с)' });
      sendBoard();
      return;
    }
  }
  timers.push(setInterval(() => stepCargo(now()), 200));
  // ---- the «Царь горы» event (HOLY, combat.mjs): the four temples of Church Hill become capture points. Nobody is
  // carried there: the field stays as it was, and the players make their own way to the beams over the hill. A taken
  // temple rings its bell across the city and grants its buff to the holding side; all four held three minutes win the
  // grand prize. The first altar a player takes enlists him (p.holyIn): after a death he may come back beside the hill.
  // Part of the bots (HOLY.hill.pilgrims) go there too: each is brought to the hill unseen or on his next respawn, and
  // home the same way after the race (bots.mjs fights within the hill while he is there). The page draws the altars,
  // the beams, the bells and the HUD (src/game/holy.js).
  const holyBuffs = p => {
    if (!holy) return null;
    const u = unitOf(p); let b = null;
    for (const pt of holy.points) if (pt.owner === u) (b = b || {})[HOLY.temples[pt.i].buff] = true;
    return b;
  };
  function dmgMul(p) { return holyBuffs(p)?.dmg ? HOLY.buffs.dmg : 1; }
  function speedMul(p) { return holyBuffs(p)?.speed ? HOLY.buffs.speed : 1; }
  function reloadMul(p) { return holyBuffs(p)?.reload ? HOLY.buffs.reload : 1; }
  function rateMul(p) { return holyBuffs(p)?.reload ? HOLY.buffs.rate : 1; }
  const plural = u => String(u).startsWith('c');   // a team of the players: «захватили», one player alone: «захватил»
  const sideName = u => {
    const p = [...players.values()].find(q => unitOf(q) === u);
    return p ? (p.clan ? p.clan.name : p.name) : u;
  };
  const holyPublic = () => {
    if (!holy) return null;
    const t = now(), H = HOLY.hill;
    return {
      id: holy.id, t0: holy.t0, until: holy.until, left: Math.max(0, holy.until - t), capMs: HOLY.capMs, capR: HOLY.capR, holdMs: HOLY.holdMs, buffs: { ...HOLY.buffs }, buffName: { ...HOLY.buffName },
      points: holy.points.map(pt => ({ i: pt.i, x: pt.x, z: pt.z, gy: pt.gy, owner: pt.owner, name: pt.name, prog: +pt.prog.toFixed(3), progSide: pt.progSide, ringAt: pt.ringAt, contest: pt.contest || undefined })),
      hold: holy.holdSide ? { side: holy.holdSide, name: sideName(holy.holdSide), left: Math.max(0, holy.holdStart + HOLY.holdMs - t) } : null,
      hill: { name: H.name, cx: H.cx, cz: H.cz, r: H.r },
    };
  };
  const hillOut = () => !!arena && Math.hypot(arena.cx - HOLY.hill.cx, arena.cz - HOLY.hill.cz) > arena.r - 40;   // an arena that leaves the hill out has no way there
  // the feet of p in the ring of the altar pt: on the ground by the temple, not flying over it
  const inRing = (p, pt) => p.alive && Math.hypot(p.x - pt.x, p.z - pt.z) <= HOLY.capR && Math.abs((p.y - p.eye) - pt.gy) <= 4;
  // where the race's own come back: a walkable spot in the ring round the middle of the hill, clear of the altars, the
  // farthest of a few from the foes — the fight is near, not on the spawn. Facing the middle
  function hillSpot(p) {
    const H = HOLY.hill, foes = p ? [...players.values()].filter(q => q.alive && q !== p && !ally(p, q)) : [];
    let best = null, bd = -1;
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * 6.283, r = H.spawn[0] + Math.random() * (H.spawn[1] - H.spawn[0]), x = H.cx + Math.cos(a) * r, z = H.cz + Math.sin(a) * r;
      if (!world.walkable(x, z) || HOLY.temples.some(tp => Math.hypot(tp.x - x, tp.z - z) < HOLY.capR + 15)) continue;
      const d = foes.length ? Math.min(...foes.map(q => Math.hypot(q.x - x, q.z - z))) : Math.random() * 100;
      if (d > bd) { bd = d; best = [x, z]; }
      if (best && k >= 12) break;
    }
    const [x, z] = best || walkSpot(H.cx, H.cz);
    return [x, z, Math.atan2(H.cx - x, H.cz - z) + Math.PI];
  }
  function startHoly(t) {
    if (holy) return 'active';
    if (siege) return 'siege';
    if (raid.raid) return 'drones';
    if (storm) return 'storm';
    if (roundOver) return 'round';
    if (!players.size) return 'no-players';
    if (hillOut()) return 'arena';
    if (cargo) cargoGone(t, 'end');   // the crate steps aside: the bells are the fight now
    holy = { id: holySeq++, t0: t, until: t + HOLY.durMs, lastStep: t, lastBeat: t, holdSide: null, holdStart: 0,
      points: HOLY.temples.map((tp, i) => ({ i, x: tp.x, z: tp.z, gy: world.ground(tp.x, tp.z), owner: null, name: '', prog: 0, progSide: null, ringAt: 0 })) };
    // the pilgrims: a share of the bots goes to the hill, the rest keep the city, the guard its fortress
    const bots = [...players.values()].filter(p => p.bot && !p.bot.guard && !p.siege);
    for (let i = bots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bots[i], bots[j]] = [bots[j], bots[i]]; }
    const nPil = Math.round(bots.length * HOLY.hill.pilgrims);
    bots.forEach((p, i) => { if (i < nPil) p.bot.pilgrim = holy.id; });
    all({ t: 'holy', ...holyPublic() });
    all({ t: 'chat', text: '🔔 Царь горы на Церковной горке! Доберитесь туда сами — по лучам над храмами. Захватите четыре алтаря-колокольни и удержите все ' + fmtSpan(HOLY.holdMs) + ' — главный приз, хватит и одного игрока' });
    return 'ok';
  }
  // the first altar taken enlists the player in the race: from now on a death may bring him back beside the hill
  function enlist(p) {
    if (!holy || p.bot || p.holyIn === holy.id) return;
    p.holyIn = holy.id;
    send(p, { t: 'holyIn', id: holy.id });
  }
  function capture(pt, side, byName, t) {
    pt.owner = side.u; pt.name = side.name; pt.prog = 1; pt.progSide = side.u; pt.ringAt = t;
    for (const p of players.values()) if (unitOf(p) === side.u && inRing(p, pt)) enlist(p);   // whoever stood in the ring for his side
    all({ t: 'bell', i: pt.i, side: side.u, name: side.name, by: byName });
    all({ t: 'chat', text: '🔔 ' + side.name + (plural(side.u) ? ' захватили ' : ' захватил ') + HOLY.temples[pt.i].name + ' — ' + HOLY.buffName[HOLY.temples[pt.i].buff] });
  }
  function holyPrize(u, t) {
    const winners = [...players.values()].filter(p => unitOf(p) === u);
    for (const p of winners) {
      p.kills += HOLY.prizeKills; earn(p, ECON.holy, 'holy');
      p.hp = R.hp; p.nades = NADE.count; p.smokes = SMOKE.count; p.napalms = NAPALM.count; p.meds = INV.medMax; p.reserve = RESERVE.slice(); p.mag = WEAPONS.map(w => w.mag); p.reloadDone = 0;
      if (!p.alive) { const [x, z, yaw] = hillSpot(p); spawn(p, x, z, yaw, true); }   // the fallen of the winning side stand up on the hill for the prize
      else { send(p, { t: 'heal', hp: p.hp, meds: p.meds, quiet: 1 }); invMsg(p); }
    }
    all({ t: 'holyWin', side: u, name: sideName(u) });
    all({ t: 'chat', text: '🏆 ' + sideName(u) + (plural(u) ? ' удержали все храмы ' + fmtSpan(HOLY.holdMs) + ' — главный приз! +' + HOLY.prizeKills + ' очков каждому, все живы и снаряжены' : ' удержал все храмы ' + fmtSpan(HOLY.holdMs) + ' в одиночку — главный приз! +' + HOLY.prizeKills + ' очков, полное здоровье и снаряжение') });
    sendBoard();
    endHoly(t, u, 'win');
    for (const p of winners) if (p.kills >= WIN) { endRound(p); break; }
  }
  function endHoly(t, winner, reason) {
    if (!holy) return;
    holy = null; holyWarned = false;
    nextHolyAt = t + HOLY.gapMs;
    for (const p of players.values()) p.holyIn = 0;   // nobody is carried anywhere: the players stay where the race left them
    all({ t: 'holyEnd', reason, winner: winner || undefined, arena: arenaPub(arena) });
    if (reason === 'time') all({ t: 'chat', text: 'Царь горы завершён — никто не удержал все храмы' });
    else if (reason === 'storm') all({ t: 'chat', text: 'Царь горы прерван штормом' });
    else if (reason === 'admin') all({ t: 'chat', text: 'Царь горы остановлен администратором' });
  }
  // the pilgrim bots: once a second those still away are brought where they belong — to the hill during the race, home
  // to the city after it — but only unseen: no player near where the bot stands nor where he appears. The rest get
  // there on their next respawn (spawn above). Their brains drop the old way and the old foe
  let pilgrimsAt = 0;
  const unseen = (x, z, r) => ![...players.values()].some(q => !q.bot && q.joined && Math.hypot(q.x - x, q.z - z) < r);
  function stepPilgrims(t) {
    if (t - pilgrimsAt < 1000 || stormFight() || siegeFight()) return;
    pilgrimsAt = t;
    for (const p of players.values()) {
      if (!p.bot || !p.bot.pilgrim || !p.alive) continue;
      const there = inHill(p), wanted = !!holy && p.bot.pilgrim === holy.id;
      if (!wanted && !there) { p.bot.pilgrim = 0; continue; }   // a pilgrim of a past race already in the city
      if (wanted === there || !unseen(p.x, p.z, 160)) continue;
      const [x, z, yaw] = wanted ? hillSpot(p) : areaPoint(p);
      if (!unseen(x, z, 200)) continue;
      if (!wanted) p.bot.pilgrim = 0;
      spawn(p, x, z, yaw, true);
      const b = p.bot; b.path = null; b.target = 0; b.cover = null; b.alertCover = null; b.lastSeen = null; b.alert = null; b.hurtFrom = null; b.lad = null; b.gl = null; b.heard = null;
    }
  }
  function stepHoly(t) {
    if (roundOver) return;
    stepPilgrims(t);
    if (!holy) {
      if (!evOn('holy') || hillOut()) { holyWarned = false; return; }   // the schedule is paused by the admin panel, or the arena has no hill
      if (!holyWarned && t >= nextHolyAt - HOLY.warnMs && t < nextHolyAt && players.size && !storm && !siege && !raid.raid) { holyWarned = true; all({ t: 'chat', text: '⛪ Царь горы через ' + fmtSpan(HOLY.warnMs) + ' на Церковной горке — выдвигайтесь заранее, туда никого не переносят' }); }
      if (t >= nextHolyAt && players.size && !storm && !cargo && !siege && !raid.raid) startHoly(t);
      return;
    }
    const dt = Math.max(0, Math.min(1, (t - holy.lastStep) / 1000)); holy.lastStep = t;
    for (const pt of holy.points) {
      const sides = new Map();
      for (const p of players.values()) {
        if (!inRing(p, pt)) continue;
        const u = unitOf(p);
        if (!sides.has(u)) sides.set(u, { u, name: p.clan ? p.clan.name : p.name, by: p.name });
      }
      // one side alone in the ring: an altar of another is first drained to nothing (it falls neutral, its buff with it),
      // then filled for the newcomer; the holder standing in his own ring brings a drained bar back. Two sides or more
      // stall it; left alone, the bar of a holder comes back by itself and the half-filled bar of nobody fades
      const rate = dt * 1000 / HOLY.capMs;
      pt.contest = sides.size > 1;
      if (sides.size === 1) {
        const s = [...sides.values()][0];
        if (pt.owner === s.u) { pt.prog = Math.min(1, pt.prog + rate); pt.progSide = s.u; }
        else if (pt.progSide && pt.progSide !== s.u && pt.prog > 0) {
          pt.prog = Math.max(0, pt.prog - rate);
          if (pt.prog <= 0) { if (pt.owner) { all({ t: 'chat', text: '⛪ ' + HOLY.temples[pt.i].name + ': алтарь снят — ' + pt.name + (plural(pt.owner) ? ' его потеряли' : ' его потерял') }); pt.owner = null; pt.name = ''; } pt.progSide = s.u; }
        } else {
          pt.progSide = s.u; pt.prog = Math.min(1, pt.prog + rate);
          if (pt.prog >= 1) capture(pt, s, s.by, t);
        }
      } else if (!sides.size) {
        if (pt.owner) { pt.prog = Math.min(1, pt.prog + rate * 0.5); pt.progSide = pt.owner; }
        else pt.prog = Math.max(0, pt.prog - rate);
      }
    }
    // all four in one hand: the three-minute hold begins
    const owned = holy.points.every(pt => pt.owner), one = owned && new Set(holy.points.map(pt => pt.owner)).size === 1 ? holy.points[0].owner : null;
    if (one) {
      if (holy.holdSide !== one) { holy.holdSide = one; holy.holdStart = t; all({ t: 'chat', text: '⛪ ' + sideName(one) + (plural(one) ? ' держат' : ' держит') + ' все храмы — пошёл отсчёт ' + fmtSpan(HOLY.holdMs) + '!' }); all({ t: 'holy', ...holyPublic() }); holy.lastBeat = t; }
      else if (t - holy.holdStart >= HOLY.holdMs) { holyPrize(one, t); return; }
    } else if (holy.holdSide) { holy.holdSide = null; all({ t: 'chat', text: 'Удержание прервано — храмы снова врозь' }); all({ t: 'holy', ...holyPublic() }); holy.lastBeat = t; }
    // the catholic regen: a little health each tick to the living of the holding side
    for (const p of players.values()) {
      if (!p.alive || p.hp >= R.hp || !holyBuffs(p)?.regen) continue;
      p.regenAcc = (p.regenAcc || 0) + HOLY.buffs.regen * dt;
      if (p.regenAcc >= 1) { const add = Math.floor(p.regenAcc); p.regenAcc -= add; p.hp = Math.min(R.hp, p.hp + add); send(p, { t: 'heal', hp: p.hp, meds: p.meds, quiet: 1 }); }
    }
    if (t >= holy.until) { endHoly(t, null, 'time'); return; }
    if (t - holy.lastBeat >= 1000) { holy.lastBeat = t; all({ t: 'holy', ...holyPublic() }); }
  }
  timers.push(setInterval(() => stepHoly(now()), 200));
  // ---- the «Штурм Динабурга» event (SIEGE, combat.mjs): the reconstruction of the 1812 siege — Napoleon besieged the
  // fortress and never took it. Registration opens regMs ahead (the sides by hand, the balance keeps them within
  // SIEGE.balance); then the registered are teleported in — the garrison inside the walls, the attackers to the staging
  // ground north of them — and the dome goes up for prepMs: nobody crosses it, the guns are cold. Then it falls and the
  // assault runs durMs. The altar is the cannon fountain in the garden: the attackers hold its ring alone holdMs to win;
  // the garrison wins by holding out (the historical outcome) or by wiping the attackers. The fallen teleport back to
  // the city at once; the survivors of the winning side take the rare loot. The page draws the dome, the altar ring and
  // the HUD (src/game/siege.js); the bots fight for the altar too (bots.mjs).
  const siegePublic = () => {
    if (!siege) return null;
    const t = now();
    return {
      id: siege.id, phase: siege.phase, left: Math.max(0, siege.until - t), end: siege.end, t0: siege.t0,
      counts: siegeCounts(), prog: +siege.prog.toFixed(3), contest: siege.contest, holdMs: SIEGE.holdMs, capR: SIEGE.capR, balance: SIEGE.balance,
      names: { ...SIEGE.names }, altar: { x: SIEGE.altar.x, z: SIEGE.altar.z, gy: world.ground(SIEGE.altar.x, SIEGE.altar.z) },
      area: { cx: SIEGE.cx, cz: SIEGE.cz, r: SIEGE.r }, dome: siege.phase === 'prep' ? { cx: SIEGE.cx, cz: SIEGE.cz, r: SIEGE.domeR, age: Math.max(0, t - siege.t0) } : null,   // age: ms since it went up, so a late joiner sees the rise where it stands
    };
  };
  // a place a route leads from to the altar: not on an outwork beyond its moat and walls, not in a closed yard (bots.mjs)
  let siegeLand = null;
  const siegeReach = () => siegeLand || (siegeLand = brain.reachFrom(SIEGE.altar.x, SIEGE.altar.z, SIEGE_AREA));
  // where a participant appears: the garrison by the altar and round the fortress inside the dome, the attackers on the
  // staging ground outside it (the north annulus — z grows to the south — the dry land side; the Daugava runs south of the fortress). The spot must keep its side of the dome
  function siegeSpot(side) {
    const inside = (x, z) => Math.hypot(x - SIEGE.cx, z - SIEGE.cz) < SIEGE.domeR - 6;
    const outside = (x, z) => { const d = Math.hypot(x - SIEGE.cx, z - SIEGE.cz); return d > SIEGE.domeR + 6 && d < SIEGE.r - 10; };
    const reach = siegeReach(), ok = (x, z) => (side === 'd' ? inside : outside)(x, z) && reach(x, z);
    // the staging ground: flat ground underfoot and an open sight towards the fortress — the dome must be seen, not a wall
    const open = (x, z) => {
      const g0 = world.ground(x, z);
      for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (Math.abs(world.ground(x + dx, z + dz) - g0) > 2) return false;
      const dx = SIEGE.cx - x, dz = SIEGE.cz - z, l = Math.hypot(dx, dz) || 1;
      return world.freePath([x, g0 + 1.6, z], [dx / l, 0, dz / l], 30) >= 29;
    };
    if (side === 'd' && Math.random() < 0.45) {   // near the altar: the garden is the heart of the defence
      for (let k = 0; k < 24; k++) { const a = Math.random() * 6.283, r = 5 + Math.random() * 40, x = SIEGE.altar.x + Math.cos(a) * r, z = SIEGE.altar.z + Math.sin(a) * r; if (world.walkable(x, z) && ok(x, z)) return [x, z]; }
    }
    for (let k = 0; k < 60; k++) {
      const a = side === 'd' ? Math.random() * 6.283 : -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
      const r = side === 'd' ? 50 + Math.sqrt(Math.random()) * (SIEGE.domeR - 90) : SIEGE.domeR + 18 + Math.random() * (SIEGE.r - SIEGE.domeR - 43);
      const x = SIEGE.cx + Math.cos(a) * r, z = SIEGE.cz + Math.sin(a) * r;
      if (world.walkable(x, z) && ok(x, z) && (side === 'd' || open(x, z))) return [x, z];
    }
    const [x, z] = side === 'd' ? walkSpot(SIEGE.altar.x + 18, SIEGE.altar.z) : walkSpot(SIEGE.cx, SIEGE.cz + SIEGE.domeR + 30);
    return ok(x, z) ? [x, z] : [SIEGE.cx, SIEGE.cz + (side === 'd' ? 60 : SIEGE.domeR + 30)];
  }
  function startSiege(t) {
    if (siege) return 'active';
    if (storm) return 'storm';
    if (holy) return 'holy';
    if (raid.raid) return 'drones';
    if (roundOver) return 'round';
    if (!humans().length) return 'no-players';   // the bots alone do not call a siege: nobody would sign up for it
    if (cargo) cargoGone(t, 'end');   // the crate steps aside: the fortress is the whole fight now
    siege = { id: siegeSeq++, phase: 'reg', t0: t, until: t + SIEGE.regMs, end: 0, prog: 0, contest: null, lastStep: t, lastBeat: t, a0: 0, d0: 0 };
    all({ t: 'siege', ...siegePublic() });
    all({ t: 'chat', text: '🏰 Штурм Динабурга: регистрация открыта на ' + fmtSpan(SIEGE.regMs) + ' — выберите сторону в панели наверху: штурмующие или гарнизон' });
    return 'ok';
  }
  function siegeTeleport(p) {
    p.siegeBack = [p.x, p.z, p.yaw];   // where the siege found him: he goes back there when it ends (or falls)
    const [x, z] = siegeSpot(p.siege);
    const yaw = p.siege === 'a' ? Math.atan2(x - SIEGE.cx, z - SIEGE.cz) : Math.atan2(SIEGE.cx - x, SIEGE.cz - z);   // the attackers face the fortress, the garrison faces out
    spawn(p, x, z, yaw, true);
  }
  function startPrep(t) {
    // nobody signed up: the call is cancelled — the bots alone would lock the fortress, pull every bot out of the city
    // and hold the cargo and the race off for half an hour of a battle nobody watches
    if (!humans().some(p => p.siege)) { all({ t: 'chat', text: '🏰 Штурм Динабурга отменён: никто не записался. Следующий — через ' + fmtSpan(SIEGE.gapMs) }); endSiege(t, null, 'empty'); return; }
    for (const p of players.values()) if (p.bot) { const c = siegeCounts(); p.siege = c.a <= c.d ? 'a' : 'd'; }   // the bots even the sides out
    const c = siegeCounts();
    if (!c.a || !c.d) { all({ t: 'chat', text: '🏰 Штурм Динабурга отменён: ' + (c.a ? 'гарнизон' : 'штурмующие') + ' — никого, биться не с кем. Следующий — через ' + fmtSpan(SIEGE.gapMs) }); endSiege(t, null, 'empty'); return; }   // one side only: no battle
    for (const p of players.values()) if (p.siege) siegeTeleport(p);   // the registered appear in one place, each side its own
    siege.phase = 'prep'; siege.t0 = t; siege.until = t + SIEGE.prepMs; siege.lastStep = t; areaRev++;
    all({ t: 'siege', ...siegePublic() });
    all({ t: 'chat', text: '🛡 Гарнизон занимает крепость, штурмующие — исходные позиции: защитный купол поднят на ' + fmtSpan(SIEGE.prepMs) + ', оружие на замке' });
    sendBoard();   // the sides at once: the markers of the two sides, not two seconds later
  }
  function startAssault(t) {
    siege.phase = 'assault'; siege.t0 = t; siege.until = t + SIEGE.durMs; siege.end = siege.until; siege.prog = 0; siege.contest = null; siege.lastStep = t;
    const c = siegeCounts(); siege.a0 = c.a; siege.d0 = c.d;
    all({ t: 'siege', ...siegePublic() });
    all({ t: 'chat', text: '⚔ Купол пал — штурм Динабурга начался! ' + fmtSpan(SIEGE.durMs) + ' на штурм. Алтарь — пушка в саду крепости: штурмующим удержать его ' + fmtSpan(SIEGE.holdMs) + ', гарнизону — выстоять' });
  }
  function siegeDrop(p) {   // the fallen leaves the event at once: the human teleports back to the city, the bot waits out the event dead
    const back = p.siegeBack; p.siege = null; p.siegeBack = null;
    if (p.bot) return;
    send(p, { t: 'siegeOut', reason: 'dead' });
    const [x, z] = back && world.walkable(back[0], back[1]) ? [back[0], back[1]] : areaPoint(p);
    spawn(p, x, z, back ? back[2] : Math.random() * 6.283, true);
  }
  // the rare loot of the survivors: the 8× optic and the red dot (if not owned and the pack has room), double reserve,
  // the full belt and the full magazines — and prizeKills each
  function siegePrize(winners) {
    const got = new Set();
    for (const p of winners) {
      p.hp = R.hp; p.mag = WEAPONS.map(w => w.mag); p.reserve = RESERVE.map(r => r * INV.reserveCap);
      p.meds = INV.medMax; p.nades = INV.nadeMax; p.smokes = INV.nadeMax; p.napalms = INV.nadeMax; p.reloadDone = 0;
      for (const k of ['optic', 'sight']) {
        const owned = p.pack.filter(x => x === k).length + p.attach.filter(a => a === k).length;
        if (owned >= INV[k + 'Max']) continue;
        const fi = p.pack.indexOf(null); if (fi < 0) continue;
        p.pack[fi] = k; got.add(k);
      }
      p.kills += SIEGE.prizeKills; earn(p, ECON.siege, 'siege');
      send(p, { t: 'heal', hp: p.hp, meds: p.meds, quiet: 1 }); invMsg(p);
    }
    return { winners: winners.length, loot: [...got] };
  }
  function siegeWin(side, reason, t) {
    const winners = [...players.values()].filter(p => p.siege === side && p.alive);
    endSiege(t, side, 'win');   // everyone goes back to his place first (the spawn tops the belt up anew)
    const prize = siegePrize(winners);   // the rare loot lands on top, so the teleport does not wipe it
    const line = side === 'a' ? (reason === 'wipe' ? 'Гарнизон выбит — крепость пала!' : 'Штурмующие удержали алтарь ' + fmtSpan(SIEGE.holdMs) + ' — пушка Динабурга их!') : (reason === 'wipe' ? 'Штурмующие выбиты — крепость выстояла!' : 'Гарнизон выстоял все ' + fmtSpan(SIEGE.durMs) + ' — Динабург не взят, как в 1812-м!');
    all({ t: 'siegeWin', side, name: SIEGE.names[side], reason, survivors: prize.winners, loot: prize.loot, prizeKills: SIEGE.prizeKills });
    all({ t: 'chat', text: '🏆 ' + line + ' Выжившие (' + prize.winners + ') получают редкий лут и +' + SIEGE.prizeKills + ' очков' });
    sendBoard();
    const w = [...players.values()].find(p => p.kills >= WIN); if (w) endRound(w);
  }
  function endSiege(t, winner, reason) {
    if (!siege) return;
    siege = null; areaRev++; siegeWarned = false;
    nextSiegeAt = t + SIEGE.gapMs;
    for (const p of players.values()) {
      const was = p.siege; p.siege = null;
      if (!was || !p.alive) { p.siegeBack = null; continue; }
      const back = p.siegeBack; p.siegeBack = null;
      if (!back) continue;   // signed up but never teleported (the call was cancelled): he stays where he is
      if (world.walkable(back[0], back[1])) spawn(p, back[0], back[1], back[2], true);
      else { const [x, z] = areaPoint(p); spawn(p, x, z, Math.random() * 6.283, true); }
    }
    all({ t: 'siegeEnd', reason, winner: winner || undefined }); sendBoard();   // the sides are gone from the table with it
    if (reason === 'storm') all({ t: 'chat', text: 'Штурм Динабурга прерван штормом' });
    else if (reason === 'admin') all({ t: 'chat', text: 'Штурм Динабурга остановлен администратором' });
    else if (reason === 'match') all({ t: 'chat', text: 'Штурм Динабурга прерван новым раундом' });
    else if (reason === 'round') all({ t: 'chat', text: 'Штурм Динабурга прерван концом раунда' });
  }
  function stepSiege(t) {
    if (roundOver) return;
    if (!siege) {
      if (!evOn('siege')) { siegeWarned = false; return; }   // the schedule is paused by the admin panel
      if (!siegeWarned && t >= nextSiegeAt - SIEGE.warnMs && t < nextSiegeAt && humans().length && !storm && !holy && !raid.raid) { siegeWarned = true; all({ t: 'chat', text: '🏰 Штурм Динабурга через ' + fmtSpan(SIEGE.warnMs) + ' — откроется регистрация сторон' }); }
      if (t >= nextSiegeAt && humans().length && !storm && !holy && !raid.raid) startSiege(t);
      return;
    }
    if (siege.phase === 'reg') { if (t >= siege.until) { startPrep(t); if (!siege) return; } }   // the call may be cancelled there (nobody signed up)
    else if (siege.phase === 'prep') { if (t >= siege.until) startAssault(t); }
    else {
      const dt = Math.max(0, Math.min(1, (t - siege.lastStep) / 1000)); siege.lastStep = t;
      const ax = SIEGE.altar.x, az = SIEGE.altar.z, gy = world.ground(ax, az);
      let na = 0, nd = 0;
      for (const p of players.values()) {
        if (!p.alive || !p.siege || Math.hypot(p.x - ax, p.z - az) > SIEGE.capR) continue;
        if (Math.abs((p.y - p.eye) - gy) > 4) continue;   // on the ground by the fountain, not flying over it
        if (p.siege === 'a') na++; else nd++;
      }
      const was = siege.prog;
      if (na && !nd) { siege.prog = Math.min(1, siege.prog + dt * 1000 / SIEGE.holdMs); siege.contest = 'a'; }   // the attackers alone: the minute fills
      else if (nd) { siege.prog = Math.max(0, siege.prog - dt * 1000 / SIEGE.holdMs * 2); siege.contest = 'd'; }   // the garrison in the ring: the hold is beaten back twice as fast
      else { siege.prog = Math.max(0, siege.prog - dt * 1000 / SIEGE.holdMs); siege.contest = null; }   // left alone: the progress fades
      if (was > 0.02 && siege.prog <= 0 && siege.contest === 'd') all({ t: 'chat', text: '🛡 Гарнизон отбил алтарь — удержание прервано' });
      if (siege.prog >= 1) { siegeWin('a', 'hold', t); return; }
      let la = 0, ld = 0; for (const p of players.values()) { if (p.alive && p.siege === 'a') la++; else if (p.alive && p.siege === 'd') ld++; }
      if (siege.d0 > 0 && ld === 0) { siegeWin('a', 'wipe', t); return; }   // the garrison wiped: the fortress falls
      if (siege.a0 > 0 && la === 0) { siegeWin('d', 'wipe', t); return; }   // the attackers wiped: the fortress stands
      if (t >= siege.until) { siegeWin('d', 'time', t); return; }   // the historical outcome: the siege runs out
    }
    if (t - siege.lastBeat >= 1000) { siege.lastBeat = t; all({ t: 'siege', ...siegePublic() }); }
  }
  timers.push(setInterval(() => stepSiege(now()), 200));
  // ---- the «Горячие небеса» event (DRONES, combat.mjs; the raid itself in drones.mjs): a minute's warning, then five
  // minutes of FPV kamikaze drones by one of the plans, hunting the bodies they see. Their blast is nobody's
  // (W_DRONE), the bullets bring them down (advanceBullets), the snapshot carries them to the pages (src/game/drones.js)
  const raid = createRaid({
    world, players, now, all, fmtSpan, area,
    hurt: (v, dmg, at, w = W_DRONE) => hurt(v, v, dmg, 0, w, at),
    through: (v, o, pt) => blastThrough(inCar(v), o, pt),
    knock: (v, vx, vy, vz) => { if (inCar(v)) return; if (v.bot) { v.bot.kx += vx; v.bot.kz += vz; v.bot.vy = (v.bot.vy || 0) + vy; } else push(v, vx, vy, vz); },
    earn: (p, n, why) => earn(p, n, why), tell: send,
    noise: (x, y, z) => brain.noise(null, x, y, z, SEE_HEAR.blast), cars: blastCars, smoke: smokeCoresAt, panes,
    evOn: () => evOn('drones'),
    busy: () => (storm ? 'storm' : siege ? 'siege' : holy ? 'holy' : roundOver ? 'round' : ''),
  });
  timers.push(setInterval(() => raid.step(now()), raid.STEP));
  // ---- the clock of the game: snapshots of the world, the grenades in the air, the bots
  // The servers of one process (index.mjs) tick out of step: opts.phase (0…1, the share of a period) delays the start of
  // each of these clocks. Made at once, the clocks of all the servers fell due together and ran in one batch — the bots of
  // four servers thought one after another, and the players' messages waited out all of it (the ping jumped by the sum);
  // apart, the network is served between the servers' ticks
  const PHASE = Math.max(0, Math.min(1, +opts.phase || 0));
  const clock = (fn, ms) => { if (!PHASE) { timers.push(setInterval(fn, ms)); return; } timers.push(setTimeout(() => timers.push(setInterval(fn, ms)), PHASE * ms)); };
  let last = now();
  clock(() => {
    const t = now(), cl = [], crews = [], told = new Map();   // the cars on the move, who sits in each, and where each is told
    for (const c of cars.values()) if (c.driver || Math.hypot(c.v || 0, c.vl || 0) > 0.15 || Math.abs(c.r || 0) > 0.05) {
      const q = carTold(c, t); told.set(c, q);
      const pose = [c.id, +q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2), +q.yaw.toFixed(3), +q.pitch.toFixed(3), +q.roll.toFixed(3), +q.v.toFixed(2), +q.steer.toFixed(3), +(q.slip || 0).toFixed(2)];
      if (c.brakeCode != null || c.spinCode != null || c.vl || c.r) pose.push(c.brakeCode ?? null);
      if (c.spinCode != null || c.vl || c.r) pose.push(c.spinCode ?? null);
      if (c.vl || c.r) { pose.push(+(q.vl || 0).toFixed(2)); pose.push(+(q.r || 0).toFixed(3)); }
      cl.push(pose); crews.push([c.driver, ...c.riders]);
    }
    const list = [];   // everybody alive, each where he was a moment before (even.mjs); who sits in a car, in his seat of the car as it is told
    for (const p of players.values()) if (p.alive) {
      let [x, y, z, yaw, pitch, eye] = p.path.at(t) || [p.x, p.y, p.z, p.yaw, p.pitch || 0, p.eye];
      const car = inCar(p); if (car) [x, y, z] = seatOf(told.get(car) || car, seatNo(p));
      const row = [p.id, +x.toFixed(2), +y.toFixed(2), +z.toFixed(2), +yaw.toFixed(3), +pitch.toFixed(3), +eye.toFixed(2), p.wep]; if (p.flags) row.push(p.flags);
      list.push(row);
      p.shown.push([t, x, y, z, eye, yaw, pitch]); if (p.shown.length > 16) p.shown.shift();   // a second of them (poseAt)
    }
    const smoke = smokeCoresAt(t), d = raid.snap(t);
    let everybody = '';   // the snapshot without the anticheat: the same for each
    for (const p of players.values()) if (p.conn && p.flow.ready(t, p.conn.lag)) {   // his line is behind: he waits for a newer one (wire.mjs)
      p.flow.sent(t);
      if (!opts.dac) { p.conn.send(everybody ||= JSON.stringify({ t: 'snap', now: t, p: list, c: cl.length ? cl : undefined, d })); continue; }
      const a = p.dac;
      for (const id of a.seen.keys()) if (!players.get(id)?.alive) a.seen.delete(id);
      for (const id of a.los.keys()) if (!players.get(id)?.alive) a.los.delete(id);
      const focus = p.alive ? p : players.get(a.killer);
      const rows = list.filter(([id]) => {
        const v = players.get(id);
        const ok = p.alive ? visible(p, v, world, smoke, t, ally)
          : ally(p, v) || v === focus || (!focus?.alive && id === list[0][0]);
        if (!ok) a.seen.delete(id);
        else if (!a.seen.has(id)) a.seen.set(id, t);
        return ok;
      });
      const moving = cl.filter((_, i) => !crews[i].some(Boolean) || crews[i].some(id => id && a.seen.has(id)));   // seen with anybody in it, whoever owns it; a coasting empty car stays in the snap
      send(p, { t: 'snap', now: t, p: rows, c: moving.length ? moving : undefined, d: raid.near(d, p.x, p.z) });
    }   // d: the drones in the air, of the raid and of the quarantine (near the player)
  }, 1000 / R.tickHz);
  timers.push(setInterval(() => { for (const p of players.values()) if (p.prof) p.prof.add('secs'); }, 1000));   // the time played
  timers.push(setInterval(() => { if (players.size) sendBoard(); }, 2000));   // the held Tab keeps living: damage, accuracy, ping and the fallen refresh between kills
  // the flight goes by the clock, not by the ticks: each grenade is stepped by NADE_STEP as many times as the time since
  // its last step holds (n.simT: the time its state is at), so a late or bunched timer neither slows nor speeds it, and it
  // flies exactly as the page's copy and the aim arc fly it (they step by NADE_STEP too). At most 8 steps at once: after
  // a stall the grenade catches up over a few ticks rather than in one long burst
  const STEP_MS = NADE_STEP * 1000;
  function stepNades() {
    const t = now();
    for (const n of [...nades.values()]) {
      for (let k = 0; k < 8 && t - n.simT >= STEP_MS - 1e-6; k++) {
        const bodies = n.wet ? null : [...players.values()].filter(v => v.alive && v.id !== n.by && !n.crew?.includes(v.id)).map(v => ({ x: v.x, y: v.y, z: v.z, eye: v.eye }));   // the thrower's own body does not stop their grenade
        const was = n.p; world.stepNade(n, NADE_STEP, n.g || NADE.g, bodies); n.simT += STEP_MS; if (!n.wet) panes.flew(was, n.p);
        if (n.impact && n.touch) { n.struck = true; break; }   // the launcher's round struck: it goes off there (or is a dud)
        if (n.bounce && n.bounce.kind === 'body') all({ t: 'nbounce', id: n.id, p: n.p, v: n.v, s: n.s.map(q => +q.toFixed(3)) });   // the page resyncs its copy onto the bounced flight (and its spin)
      }
      if (n.struck) {
        // armed only past GL.arm metres of flight: nearer it is a dud that clinks and lies dead (the page drops its copy)
        if (Math.hypot(n.p[0] - n.o[0], n.p[1] - n.o[1], n.p[2] - n.o[2]) >= GL.arm || n.wet) explode(n);
        else { nades.delete(n.id); all({ t: 'dud', id: n.id, x: +n.p[0].toFixed(2), y: +n.p[1].toFixed(2), z: +n.p[2].toFixed(2) }); }
      } else if (t >= n.t) explode(n);
    }
  }
  const tickNades = () => { stepNades(); stepZones(); };   // the grenades in the air and the zones they left, one clock
  clock(tickNades, 1000 / 30);
  clock(() => { const up = broken.tick(); if (up.length) all({ t: 'fence', up }); }, 5000);
  clock(() => advanceBullets(now()), 1000 / 30);   // the bullets in the air fly on the same clock
  // far: nobody near enough to meet the bot and nothing on its mind (BOT_FAR)
  function farBot(p, t) {
    const k = p.bot;
    if (k.target || k.alert || k.kx || k.kz || k.vy || t - k.hurtAt < 4000 || (k.heard && t - k.heard.at < 3000) || p.siege || k.pilgrim || nearCargo(p)) return false;
    if (t - (k.farAt || 0) >= BOT_FAR.look) { k.farAt = t; k.far = true; for (const q of players.values()) if (!q.bot && q.joined && Math.hypot(q.x - p.x, q.z - p.z) < BOT_FAR.away) { k.far = false; break; } }
    return k.far;
  }
  let botTick = 0;
  function stepBots(dt) {
    const t = now(), calm = HUBS && !stormFight() && !siegeFight(); botTick++;
    if (HUBS) brain.warm(FIELDS, opts.warmMs ?? 2);
    if (boardDue) { boardDue = false; sendBoard(); }   // somebody took up a duty or left it: he looks another
    for (const p of [...players.values()]) if (p.bot) {
      const k = p.bot; k.owed = (k.owed || 0) + dt; k.idle = !!calm && farBot(p, t);
      if (k.idle && (botTick + p.id) % BOT_FAR.every) continue;
      const d = Math.min(0.25, k.owed); k.owed = 0;
      brain.think(p, d); if (p.alive) p.path.add(t, [p.x, p.y, p.z, p.yaw, p.pitch || 0, p.eye]);
    }
  }
  clock(() => {
    const t = now(), dt = Math.min(0.2, (t - last) / 1000); last = t; stepBots(dt);
    for (const c of cars.values()) { if (c.driver || c.fill) fillStep(c, t, dt); if (c.driver || c.fix) repairStep(c, t, dt); wearStep(c, t); }
    for (const c of cars.values()) if (!c.driver) {   // a car left without a driver: held by a page till it stops, then it settles; in the water it goes down onto the bed
      if (c.by) { if (t - c.byT < 1500 && players.has(c.by)) continue; letStand(c); }   // the page that held it is gone
      else if (!c.wy) continue;
      c.wy ??= standing(c);
      const rest = settleParkedCar(c, dt), ws = world.water ? world.water(c.x, c.z) : null;
      if (waterStep(c, dt, ws) ? !c.air && Math.abs(c.vy) + Math.abs(c.pitchRate) + Math.abs(c.rollRate) < 0.003 : rest) { c.wy = null; letStand(c); carMsg(c); }   // sleeping pose for collisions, spectators and late joins
    }
  }, 50);
  if (MATCH) { tickMatch(); timers.push(setInterval(tickMatch, STORMC.tickMs)); }
  return {
    dacForget: key => history?.remove(key),
    dacReport(id, evidence, incident) {
      if (id != null) {
        const a = players.get(id)?.dac;
        if (incident) {
          const clip = history?.clip(serverId, id, a);
          if (!clip) return { frames: [] };
          const { frames, other, attacker, victim, at, weapon } = clip;
          return { frames, other, attacker, victim, at, weapon };
        }
        return { frames: a ? (evidence && a.evidence || a.frames(now())) : archive.get(id)?.frames || [] };
      }
      const rows = [...players.values()].filter(p => p.dac).map(p => ({
        ...p.dac.row(now()), ...history?.summary(p.dac)
      })).concat([...archive.values()].map(item => item.row), history?.rows(serverId) || []);
      return { enabled: !!opts.dac, storage: history?.status() || 'memory', rows };
    },
    get botTarget() { return botTarget; },
    configureBots(c) {
      botLevel = c.level; brain.tune(c);
      for (const p of players.values()) if (p.bot) p.bot.level = botLevel;
      return setBotTarget(c.target);
    },
    configureAccess(value) {
      if (access === value) return;
      access = value;
      if (match) { match.closedSaid = now() >= joinUntil(); broadcastMatch(); }
    },
    sendRules() { all({ t: 'tuning', tuning: opts.settings.rules }); },
    attach, addBot, removeBot, setBotTarget, kick, banOut, tell, coinsTo, say, players, arena, world, mode: MODE, equip, refreshClans,   // refreshClans: the teams changed (social.mjs)   // world: the city's physics (freePath, shotPath, stepNade) — the tools and the headless checks probe it
    get items() { return items; },   // the map pickups: the tests place them at a player's feet
    get bags() { return bags; },   // the dropped backpacks: the tests walk over them
    stepBags: () => stepBags(now()),   // and pick them up by the test clock
    hurt,   // a blow without a shot: the tests fell whom they choose
    bankAll() { let n = 0; for (const p of players.values()) if (p.alive && !p.bot && p.acct && stash) { bank(p); n++; } return n; },   // the server stops (index.mjs): whoever is alive keeps his things in the stash
    get zones() { return zones; },   // the smoke screens and burning patches: the tests probe them too
    get nades() { return nades; },   // the grenades in the air: the admin panel's debug picture counts them
    get bullets() { return bullets; },   // and the bullets in flight
    get cars() { return cars; },   // the cars of the players on the field: the tests park and drive them
    get doorAt() { return MATCH ? joinUntil() : 0; },   // when the door of the match closes (with the restart grace)
    get cargo() { return cargo; },   // the supply drop in flight or on the ground: the tests drive it by their own clock
    stepCargo: () => stepCargo(now()),   // the drop, the landing, the pickup and the mark's minute, for the tests
    cargoDrop: () => dropCargo(),   // and a drop on demand, without waiting out the first minute
    cargoRemove: () => { if (!cargo) return false; cargoGone(now(), 'admin'); return true; },   // the admin takes the crate away
    cargoNext: ms => { if (cargo) return false; nextCargoAt = now() + Math.max(0, ms); return true; },   // the next drop rescheduled by the admin
    get cargoNextAt() { return nextCargoAt; },   // when the next crate is due: the admin panel's countdown
    cargoState: () => cargoMsg(),   // the public picture of the crate: the panel reads its state and place
    get holy() { return holy; },   // the race on the hill: the tests read the points and the hold
    stepHoly: () => stepHoly(now()),   // the capture, the bell, the buff and the prize, for the tests
    spawn: p => spawn(p),   // a respawn where the game itself would put him (a bot of the race comes back by the hill), for the tests
    holyStart: () => startHoly(now()),   // the call to the hill on demand: 'ok', or the reason it refused ('active', 'siege', 'storm', 'round', 'no-players', 'arena')
    holyStop: () => { if (!holy) return false; endHoly(now(), null, 'admin'); return true; },   // the admin ends the race: everyone stays where he is
    holyNext: ms => { if (holy) return false; nextHolyAt = now() + Math.max(0, ms); holyWarned = false; return true; },   // the next call rescheduled by the admin
    get holyNextAt() { return nextHolyAt; },   // when the next race is due: the admin panel's countdown
    holyState: () => holyPublic(),   // the public picture of the race: the panel reads the points and the hold
    siegeReady: siegeReach,   // the ground of the siege read ahead, at the start of the server (~0.4 s the first time in a process)
    get siege() { return siege; },   // the siege of the fortress: the tests read the phase, the counts and the altar progress
    stepSiege: () => stepSiege(now()),   // the registration, the dome, the assault and the prize, for the tests
    siegeStart: () => startSiege(now()),   // the call to registration on demand: 'ok', or the reason it refused ('active', 'storm', 'holy', 'round', 'no-players')
    siegeStop: () => { if (!siege) return false; endSiege(now(), null, 'admin'); return true; },   // the admin ends the siege: everyone goes back to his place
    siegeNext: ms => { if (siege) return false; nextSiegeAt = now() + Math.max(0, ms); siegeWarned = false; return true; },   // the next call rescheduled by the admin
    get siegeNextAt() { return nextSiegeAt; },   // when the next siege is due: the admin panel's countdown
    siegeState: () => siegePublic(),   // the public picture of the siege: the panel reads the phase and the altar
    get raid() { return raid; },   // the «Горячие небеса» raid (drones.mjs): the tests read the drones and drive the flight
    stepDrones: () => raid.step(now()),   // the warning, the waves, the flight and the blasts, for the tests
    get panes() { return panes; },   // the windows broken in this game (panes.mjs), for the tests
    dronesStart: kind => raid.start(now(), kind),   // the warning on demand, by the plan `kind` or by lot (the raid follows it): 'ok', or the reason it refused ('active', 'storm', 'siege', 'holy', 'round', 'no-players')
    dronesStop: () => raid.stop(),   // the admin ends the raid: the drones fly home
    dronesNext: ms => raid.next(ms),   // the next raid rescheduled by the admin
    get dronesNextAt() { return raid.nextAt; },   // when the next raid is due: the admin panel's countdown
    dronesState: () => raid.pub(),   // the public picture of the raid
    stepBullets: () => advanceBullets(now()), stepNades,   // the tests drive the flight by their own clock
    stepNades: tickNades,   // the tests drive the fuse and the zones by their own clock too
    warmBots: ms => !!HUBS && brain.warm(FIELDS, ms),   // the ground of the districts judged ahead: true while there is more
    stepBots,   // and the bots' think by the test clock, for the fall test
    stepBorder: () => border.step(now()),   // the quarantine at the edge of the city, by the test clock
    stepRegen: () => stepRegen(now()),   // the health that comes back by itself, by the test clock
    stepItems: () => tickItems(now()),   // and the pickups and reload completion, for the bot-tactics tests
    stepMatch: () => { if (MATCH) tickMatch(); },   // the match's own clock: the door, the storm's stages, the burn outside and the end, for the tests
    get match() { return match; },   // the schedule of the match, its roster and the fallen of its storm
    get storm() { return storm; },   // the storm's state: the tests read the circle and the phase
    stop() { for (const t of timers) { clearInterval(t); clearTimeout(t); } timers.length = 0; },
    health() { return { ok: true, mode: MODE, id: opts.id || 1, name: NAME, closed: access === 'closed', players: humans().length, bots: players.size - humans().length, max: MAX, win: WIN === Infinity ? null : WIN, round: roundOver ? 'end' : 'play', arena: fieldArena() ? fieldArena().name : null, holy: holy ? { left: Math.max(0, holy.until - now()), held: holy.points.filter(pt => pt.owner).length, hold: holy.holdSide ? Math.max(0, holy.holdStart + HOLY.holdMs - now()) : 0 } : undefined, siege: siege ? { phase: siege.phase, left: Math.max(0, siege.until - now()), counts: siegeCounts(), prog: +siege.prog.toFixed(3) } : undefined, drones: raid.raid ? { phase: raid.raid.phase, air: raid.drones.size } : undefined, leaderboard: !!lb, day: dayNow(), match: matchPublic() || undefined, storm: storm ? { phase: storm.phase, pi: storm.pi, stages: storm.plan.length, kind: storm.kind, left: Math.max(0, storm.t1 - now()), alive: stormAlive().length, total: players.size } : undefined }; },
  };
}
export { LEVELS };

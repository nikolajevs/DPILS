/* Bots run on the server as players without a connection. Every bot sees what a player could see (an enemy within its sight and no house between), turns to it at the
   speed of its level, waits its reaction time, and fires in bursts with the error of its level; the server then judges
   its shots as it judges everybody's. It walks to waypoints round the arena, goes round houses and keeps out of the water.
   Each bot is born with a favourite gun (a role) and fights by it: a shotgunner rushes in, a sniper holds the far side
   and crouches, a gunner suppresses from the middle, a rifleman and a pistolero keep the middle distances. It keeps its
   distance, dances in a fight (irregular strafe, diagonal jukes, brief stops, a dodge hop now and then), falls back to
   cover when hurt or reloading a slow gun, crouches behind the wall and peeks out, chases an enemy that broke the line
   of sight to where it was last seen, turns on an unseen attacker that hit it, picks up the kits and ammo it needs,
   reloads when safe, throws a grenade at a cluster and a napalm at an enemy who sits still, keeps out of the fire
   and comes back after the death by itself.
   It notices as a man does, not at once (SEE below): it sees sharp only where it looks, a little to the sides, nothing
   behind and seldom above the eaves; what it looks at it takes in over a time that grows with the distance, faster
   for a body that runs or shoots, slower for one that crouches or holds still, in the dark, half behind a wall or in
   the leaves (foliage.mjs: a bush, a hedge, a crown, the woods hide without stopping a bullet). A half-noticed shape
   makes it stop and look; a shot or running feet it hears turn it round. Roaming, it glances about. A marksman climbs a
   fire ladder (ladders.js at the root) onto a flat roof, holds its edge crouched
   for a while and climbs down; and a bot of the normal and hard levels fires the RG-6 grenade launcher at an enemy on
   a roof, in a bunch, sitting still or gone behind cover — aimed by the launcher's own flight. */
import { AMMO_BOX, FALL, F_LIGHT, GL, HIT, HOLY, INV, MUSKET, NADE, NADE_STEP, NAPALM, SIEGE, SMOKE, ammoKey, bulletDrop, fireHeat, smokeCore, smokeDepth } from './combat.mjs';
import { GUARD } from './garrison.mjs';
import { byRound } from './gunplay.mjs';
import { CAR_SPEC, carVel } from './vehicles.mjs';
const NAMES = ['Андрис', 'Янис', 'Артур', 'Лиена', 'Виктор', 'Ольга', 'Эдгар', 'Дайна', 'Максим', 'Илзе', 'Роман', 'Кристап', 'Анна', 'Игорь', 'Мартиньш', 'Светлана'];
// sigma: the aim error in radians — tuned for the small hitboxes (a torso 0.42 m wide, a head 0.26 m), so the
// error is about half of what it was against the old metre-wide capsule; head: the share of shots aimed at the head —
// cut by ~0.6 when a rifle headshot became lethal (combat.mjs: the heads at ~5× the body), so a bot kills as fast as before
// notice: how quickly it takes in what it sees (SEE); gl: its will to fire the grenade launcher; roof: to climb onto one
/* A car coming at a bot (carDodge): seen from `far` metres and `t` seconds away, from `horn` and `tHorn` when its driver
   sounds the horn; the bot takes `slow` of its reaction time (none after a horn) and runs out of its way at v, unless it
   has not noticed it (miss: by level the share of the cars that catch it unaware; a horn wakes everyone) */
export const DODGE = { far: 16, horn: 45, t: 1.8, tHorn: 3, slow: 1, v: 5.5, minV: 4, wide: 0.75, miss: { easy: 0.45, normal: 0.25, hard: 0.1 } };
export const LEVELS = {
  easy: { react: 0.75, sigma: 0.018, turn: 3.2, burst: [2, 3], pause: 0.9, sight: 70, nades: 0, head: 0.3, notice: 0.6, gl: 0, roof: 0.4 },
  normal: { react: 0.4, sigma: 0.008, turn: 6, burst: [3, 5], pause: 0.55, sight: 100, nades: 0.003, head: 0.12, notice: 1, gl: 0.6, roof: 1 },
  hard: { react: 0.2, sigma: 0.004, turn: 10, burst: [4, 8], pause: 0.3, sight: 130, nades: 0.006, head: 0.06, notice: 1.45, gl: 1, roof: 1.3 },
};
/* The noticing. aware (0…1, per enemy) grows while the bot sees him by rate = exposure · view · motion · light · notice /
   (base + perM · distance) a second and fades by forget a second when it does not; at 1 he is noticed (the target,
   after the reaction time of the level). exposure: the share of the body the eye has a free line to — head, chest and
   legs, each through the leaves by exp(−τ), a crouch the smaller; view: 1 within fov of where it looks, side out to
   side (more for a moving body), nothing behind; a body more than up above the eye's level (a roof, a window) is
   taken in by upK. A known target is held while keep of him shows, wherever he goes round the bot.
   A shot is heard far (game.mjs SEE_HEAR: a launcher's thump nearer, a blast farther), its place guessed with hearErr of the distance;
   running feet to stepRun, walking ones to stepWalk.
   An enemy farther than near and wholly behind a wall is looked for again after unseen ms at most: in a siege or a storm
   thirty of them are in range, and a look at each costs some 0.1 ms. */
const SEE = { fov: 0.9, side: 1.75, sideK: 0.28, up: 0.42, upK: 0.3, base: 0.3, perM: 0.024, forget: 0.22, keep: 0.1, flashMs: 1200,
  hearErr: 0.14, stepRun: 14, stepWalk: 4.5, near: 25, unseen: 700 };   // how far a shot is heard: SEE_HEAR of game.mjs
// the climb: the player's own speeds on a fire ladder (src/game/player.js CLIMB), the body 0.6 m off the wall (STAND)
const CLIMB = { up: 2.4, down: 3.4, over: 0.55, stand: 0.6, cool: [40000, 90000], hold: [35000, 80000] };
const STAIR = { up: 2.2, down: 3.0 };   // a walk up the stairs of a house to its window, a quicker one down (m/s along the path)
// the roles that like a roof: the chance a route out of a fight goes up a ladder instead (by the favourite gun)
const ROOF_ROLE = [0.25, 0.02, 0.6, 0.04, 0.2, 0.14, 0.16, 0.16];
const rnd = (a, b) => a + Math.random() * (b - a), gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += Math.random(); return (s - 2) * 1.7; };
// the server holds up to 64 players and the name list is shorter: past the first cycle a number keeps the names
// unique ("Андрис 2 (бот)"), so addBot never loops forever looking for a free one
export const botName = i => NAMES[i % NAMES.length] + (i < NAMES.length ? '' : ' ' + (1 + (i / NAMES.length | 0))) + ' (бот)';

// ---- the guns and how each is fought (indices of WEAPONS: 0 rifle, 1 shotgun, 2 sniper, 3 pistol, 4 machine gun,
// 5 M4A1, 6 SCAR-L, 7 AR-15; 8, the RG-6 grenade launcher, is no gun for the distance — selectWeapon skips it, the
// bot takes it up for a reason of its own: glWant below)
// want: the distance the gun likes to keep; core: where it is at its best; outer: past this it is a poor choice.
const WANT = [28, 8, 90, 14, 55, 26, 32, 45];
const CORE = [[12, 90], [0, 14], [60, 250], [4, 25], [25, 90], [10, 85], [12, 95], [20, 140]];
const OUTER = [[4, 150], [0, 30], [35, 400], [0, 60], [10, 140], [4, 140], [5, 150], [8, 190]];
// how well the gun fits the distance: 1 in its core, fading to 0.08 at the outer edge and past it
function fit(w, d) {
  const [a, b] = CORE[w], [c, e] = OUTER[w];
  if (d >= a && d <= b) return 1;
  if (d < a) return d <= c ? 0.08 : 0.08 + 0.92 * (d - c) / Math.max(1e-6, a - c);
  return d >= e ? 0.08 : 0.08 + 0.92 * (e - d) / Math.max(1e-6, e - b);
}
// the role a bot is born with: its favourite gun. The level leans the mix — recruits favour the simple guns, veterans
// take the sniper and the machine gun more often. Everybody still carries and can fall back on every weapon.
function pickRole(level) {
  const r = Math.random();
  if (level === 'easy') return r < 0.4 ? 0 : r < 0.6 ? 1 : r < 0.75 ? 3 : r < 0.88 ? 5 : 4;
  if (level === 'hard') return r < 0.2 ? 0 : r < 0.35 ? 4 : r < 0.5 ? 2 : r < 0.62 ? 6 : r < 0.74 ? 7 : r < 0.86 ? 1 : r < 0.95 ? 5 : 3;
  return r < 0.28 ? 0 : r < 0.42 ? 1 : r < 0.54 ? 2 : r < 0.66 ? 4 : r < 0.78 ? 5 : r < 0.88 ? 6 : r < 0.96 ? 7 : 3;
}
// the metres a second the bot moves: a jog between fights, a sprint when the coast is clear, a measured step in one,
// a sprint away from danger; a crouched bot creeps at the player's own crouch speed (JUMP.crouchSpeed in src/game/player.js)
const SPD = { roam: 7.5, sprint: 10, approach: 5.5, strafe: 4.6, retreat: 9.5, crouch: 1.8 };
// in deep water a bot swims as a player does (src/game/player.js SWIM): the feet 1.4 m under the surface, the stroke 2.2 m/s (3.3 the crawl),
// and a route goes over the water only at that price (a metre of it costs as much as SWIM_COST metres of the ground)
const SWIM = { sub: 1.4, speed: 2.2, fast: 3.3 }, SWIM_COST = 3.4;
/* How it carries itself, after a man at the keys. ACCEL: the most its velocity changes in a second (the player's own MOVE,
   src/game/player.js: 40 to speed up, 55 to brake), so it leans into a turn and slides to a stop. GAIT_RUN, GAIT_JOG: how
   long it sprints and how long it gets its breath back; near the place it goes to it slows down. REST: by a place (a shop,
   a filling station) it stops for a while, looks round one way and another, crouches now and then, shifts a few steps.
   A bot never stood still outside a fight and ran at one speed from the first minute to the last */
const ACCEL = 45, GAIT_RUN = [3500, 9000], GAIT_JOG = [1500, 4500], REST = { share: 0.7, ms: [5000, 22000], look: [900, 3200], crouch: 0.22, shift: 0.3 };
const JUMP_V = 6.4;   // the dodge hop lifts the bot at the player's own jump speed (JUMP.v), gravity FALL.g brings it down
const ROUTE_GAP = 700;   // ms: a bot plans its next roaming route no sooner than this after its last one (the slot is shared)
const POST_GAP = 6000;   // ms: the garrison on its post by the altar looks about for a kit or ammo this often: at ROUTE_GAP twenty of them took every slot, and the attackers stood without a route
/* The bots keep apart (they spare one another outside the events, so nothing else would part a heap). way: a place to roam
   to is the best of so many, the farthest from the other bots and from where they are going, `far` metres are far enough;
   hunt: so many at once go looking for the same enemy, hear: and to the same noise (within `spot` metres of it); the rest
   roam on; ring: those that hunt come from [from, to] metres round him; side: in a fight a bot nearer than this to another
   steps aside from it; file: one that walks this close behind another falls back; crate, altar: so many go to the crate
   and to an altar of the race itself, the others keep the ground round it. The siege keeps its own order: spread out
   round the one altar, the attackers took it in three minutes in 3 trials of 6, against 1 of 6 without it */
const APART = { way: 6, far: 160, hunt: 3, hear: 2, spot: 40, ring: [30, 85], side: 14, file: 16, crate: 4, altar: 4 };
const LEG = 400;   // m: in the storm a bot plans no farther ahead than this; the next leg is planned where this one ends
// a planning turn stops after so many nodes of the searches; what one moment may cost in judging the ground for the first
// time is given in ms by the game (g.slice, game.mjs: more of it in the storm, when all of them run at once; none given: no limit): whoever is cut short tries again at his next
// turn, and what is judged so far is kept
// NODES: a search that has not found its goal by then has none to find (the longest found, 830 m round the city, took 20 thousand)
const NODES = 30000, TURN_NODES = 20000, GAIN = 8;   // GAIN, cells: a way cut short is worth going when it leads this much nearer

/* The cells of the routes, 4 m each, judged once and for all: 0 not yet, else DRY or WET (free; its middle on the ground or
   in the water) or SHUT, DOOR when a way through a wall goes by it, and NARROW when there is no room for the whole cell but
   a body can stand in it, in the gate of a fence, a passage, a small yard: a route goes by that place (NOOK, its number is
   in the high four bits). The city does not change, so all the games over
   one world share the judgement; a field of its own (a district, an arena) only cuts it by its edge. SIDE cells a side
   round the origin (±4 km; the city is ±3.5 km), nothing beyond is free. NODE_AT, the node of a cell in the search that
   runs now, is one for the process: the searches run one at a time, and a value under the search's own base is left over
   from an earlier one. */
const GAIT = 0.5;   // m: the places a body's way is looked at are no farther apart
const CELL = 4, SIDE = 2048, HALF = SIDE / 2, DRY = 1, WET = 2, SHUT = 3, DOOR = 4, NARROW = 8, NARROW_COST = 1.5;
const NOOK = [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [1.2, 1.2], [-1.2, 1.2], [1.2, -1.2], [-1.2, -1.2]];   // from the middle of the cell, m
const cellKey = (i, j) => (i + HALF) * SIDE + j + HALF;
const inGrid = (i, j) => i >= -HALF && i < HALF && j >= -HALF && j < HALF;
const GRIDS = new WeakMap();   // world → its judged cells
const gridOf = w => { const world = w.city || w; let c = GRIDS.get(world); if (!c) GRIDS.set(world, c = { cells: new Uint8Array(SIDE * SIDE), edges: new Uint8Array(SIDE * SIDE), fields: new Map(), warm: { f: 0, k: 0 } }); return c; };   // fields: what is known of the parts of a field (fieldMemo)
/* The steps between the cells, judged once too: a fence or a wall may stand between two free cells, or slip between the
   samples of one. EDGE[(di + 1) * 3 + dj + 1]: the bit of the step from a cell to its neighbour, −1 when the neighbour keeps
   it (a step is the same both ways); the low four bits of edges say it is judged, the high four that it is shut */
const EDGE = [-1, -1, -1, -1, -1, 0, 1, 2, 3];
let NODE_AT = null, nodeBase = 1;

// g: the game's own tools: players, now(), world (freePath, ground, walkable), area { cx, cz, r }, bases, spares(a, b), WEAPONS,
// R, shoot(p, w, rays, lagMs), throwNade(p, dir), spawn(p), roundOver(), reload(p, w, t0), items (the map pickups)
export function createBrain(g) {
  // Per game, including the sharper fortress guards. Recompute once on edit, never per bot tick.
  let levels = LEVELS;
  function tune(c) {
    levels = Object.fromEntries(Object.entries(LEVELS).map(([name, v]) => [name, {
      ...v, sigma: v.sigma * 100 / c.accuracy, react: v.react * 100 / c.reaction,
      sight: v.sight * c.vision / 100, notice: v.notice * c.notice / 100,
      pause: v.pause * 100 / c.aggression, nades: v.nades * c.grenades / 100, gl: v.gl * c.grenades / 100,
    }]));
  }
  const world = g.world;
  // the storm of the match (game.mjs) opens the whole field to the bots of the open city: they follow the circle wherever
  // its final point lies; an arena keeps its edge (the circle lies inside it). The area is read live and per bot
  // (g.areaOf, else g.area): the pilgrims of the «Царь горы» fight within Church Hill while they are there (game.mjs),
  // the rest keep the field of the game. think() sets the bot's own field (cur) before it walks or plans a route
  let fixed = false;   // the question is about one field, whatever the storm does (reachFrom)
  const roam = () => !fixed && !!(g.field && g.storm);
  let cur = null; const { cells, edges, fields } = gridOf(world);
  const areaFor = p => (g.areaOf ? g.areaOf(p) : g.area);
  const inArea = (x, z) => { const a = cur || g.area; return roam() || Math.hypot(x - a.cx, z - a.cz) < a.r - 8; };
  // ---- routes: A* over a grid of 4 m cells; a cell is free when its centre and its four corners can be stood on (about
  // 4 m clear of a wall), the route is then pulled straight where the straight line is free.
  // The cost (it is the server's hottest code: all the bots of 4 servers in one process, and a long search stalls the
  // whole process — every player's ping jumps by it): a cell is judged once for the life of the process (GRIDS), the
  // search keeps its nodes in typed arrays, and an unreachable goal is not searched for over NODES cells. Most failed
  // routes are a goal in a closed pocket (a yard, an island, a strip between a house and the water): the search from the
  // goal's side runs out of cells in a few hundred steps, and the pocket is remembered (its cells, with the field's memo),
  // so the next goal in it is refused at once. In the storm the bots roam the whole city: they plan it by legs (LEG).
  // A route across it was 60000 cells for nothing, four goals a turn, and the server stood still for up to 17 s
  let lastRoute = 0;
  /* the memo of the field the bot stands in, one for all the games over one world, since the walls are the same: its edge
     squared (r2; r2in, r2out: a cell surely within it and surely beyond it, whatever point of the cell stands for it), and
     lab, the parts it falls into: cell → the number of its part, 0 not asked yet. A part is a closed pocket (shut) or
     open ground; two numbers found to be one ground are joined (up), two between which a search found no way are kept
     (apart). There were 16 memos a game for 48 districts: they were thrown away and flooded anew all the time, a fifth of
     all the bots' thinking */
  function fieldMemo() {
    const a = cur || g.area, all = roam(), mk = all ? 'roam' : a.cx + ',' + a.cz + ',' + a.r;
    let m = fields.get(mk);
    if (!m) {
      const r = a.r - 8, i0 = all ? -HALF : Math.max(-HALF, Math.floor((a.cx - a.r) / CELL)), j0 = all ? -HALF : Math.max(-HALF, Math.floor((a.cz - a.r) / CELL)), n = all ? SIDE : Math.min(SIDE, Math.ceil(2 * a.r / CELL) + 2);
      if (fields.size > 80) fields.clear();   // the arenas and the hills come and go
      fields.set(mk, m = { roam: all, a: { cx: a.cx, cz: a.cz, r: a.r }, i0, j0, n, lab: new Uint16Array(n * n), up: [0], shut: [false], apart: new Set(), r2: r * r, r2in: Math.max(0, r - CELL) ** 2, r2out: (r + CELL) ** 2 });
    }
    return m;
  }
  const at = (m, i, j) => (i - m.i0) * m.n + j - m.j0, inMemo = (m, i, j) => i >= m.i0 && j >= m.j0 && i < m.i0 + m.n && j < m.j0 + m.n;
  const partOf = (m, k) => { let id = m.lab[k]; while (m.up[id] !== id) id = m.up[id]; return id; };
  let fm = null;   // the memo of the route being planned (route sets it); cellOK outside a route finds its own
  /* the gates and doors of the hollow warehouses (src/buildings/warehouses.mjs): a cell is too coarse to see a way through
     a wall, so the cells along the line through each opening (from 5 m out to 5 m in) are free whatever the samples say,
     and a route through such a cell goes by its point on that line (DOORS: cell → [x, z]) */
  const DOORS = new Map();
  for (const d of world.navDoors || []) for (const t of [5, 3.5, 2, 0.8, 0, -0.8, -2, -3.5, -5]) {
    const x = d.x + d.nx * t, z = d.z + d.nz * t, k = cellKey(Math.floor(x / CELL), Math.floor(z / CELL)), o = DOORS.get(k);
    if (!o || Math.abs(t) < o[2]) DOORS.set(k, [x, z, Math.abs(t)]);
  }
  const wet = (x, z) => !!(world.swimmable && world.swimmable(x, z));   // open water a bot may swim (not the ground: walkable)
  const standOrSwim = (x, z) => world.walkable(x, z) || wet(x, z);
  // the time for judging the ground: from the first question of a moment on, all the searches of that moment together
  let sliceAt = -1, sliceEnd = Infinity;
  const slice = () => { if (!g.slice) return; const t = g.now(); if (t !== sliceAt) { sliceAt = t; sliceEnd = performance.now() + g.slice; } };
  const late = () => sliceEnd !== Infinity && performance.now() > sliceEnd;
  const stand = world.openAt || world.walkable;   // the point alone, without the room of a body round it: the corners of a cell
  const corner = (x, z) => stand(x, z) || wet(x, z);
  function judge(i, j, k) {
    const x = i * CELL + CELL / 2, z = j * CELL + CELL / 2, h = 1.8, dp = DOORS.get(k), kind = (px, pz) => (wet(px, pz) ? WET : DRY);
    if (dp) return cells[k] = (world.walkable(dp[0], dp[1]) ? kind(dp[0], dp[1]) : SHUT) | DOOR;
    if (world.wallBy && world.wallBy(x, z, CELL / 2 + 0.05)) return cells[k] = SHUT;
    if (standOrSwim(x, z) && corner(x + h, z + h) && corner(x - h, z + h) && corner(x + h, z - h) && corner(x - h, z - h)) return cells[k] = kind(x, z);
    const n = world.clearLine ? NOOK.findIndex(([a, b]) => world.walkable(x + a, z + b)) : -1;   // a city that cannot say whether the way between two such places is clear has none
    return cells[k] = n < 0 ? SHUT : DRY | NARROW | n << 4;
  }
  const cellAt = (i, j) => { const k = cellKey(i, j); return cells[k] || judge(i, j, k); };
  function within(m, i, j) {   // inside the edge of the field
    const a = m.a, x = i * CELL + CELL / 2 - a.cx, z = j * CELL + CELL / 2 - a.cz, d = x * x + z * z;
    if (d < m.r2in) return true; if (d > m.r2out) return false;
    const dp = DOORS.get(cellKey(i, j)); return dp ? (dp[0] - a.cx) ** 2 + (dp[1] - a.cz) ** 2 < m.r2 : d < m.r2;
  }
  const cellFree = (m, i, j) => inGrid(i, j) && inMemo(m, i, j) && (m.roam || within(m, i, j)) && (cellAt(i, j) & 3) !== SHUT;
  const cellOK = (i, j) => cellFree(fm || fieldMemo(), i, j);
  // a body can walk the straight line: a place to stand on every 2 m of it, and no wall, fence or tree in its way
  // (world.clearLine; a world without it is looked at every GAIT metres). swim: open water will do too
  const lineFree = (x0, z0, x1, z1, swim = false) => {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 2), land = world.clearLine && world.landAt || world.walkable, on = swim ? (x, z) => land(x, z) || wet(x, z) : land;   // the walls are clearLine's to see
    for (let i = 1; i < n; i++) if (!on(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return false;
    if (world.clearLine) return world.clearLine(x0, z0, x1, z1);
    for (let m = Math.ceil(d / GAIT), i = 1; i < m; i++) if (!on(x0 + (x1 - x0) * i / m, z0 + (z1 - z0) * i / m)) return false;
    return !(world.wallCross && world.wallCross(x0, z0, x1, z1));
  };
  function nearestFree(i, j) { if (cellOK(i, j)) return [i, j]; for (let r = 1; r <= 4; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) if (Math.max(Math.abs(di), Math.abs(dj)) === r && cellOK(i + di, j + dj)) return [i + di, j + dj]; return null; }
  // the place one steps to a guard's post from: a post by a rail lies in a cell nobody walks through, and the nearest free one may be over the rail
  function besidePost(x, z) {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL); let best = null, bd = 1e9;
    for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) if (cellOK(i + di, j + dj)) { const [a, b] = spot(i + di, j + dj), d = Math.hypot(a - x, b - z); if (d < bd && lineFree(a, b, x, z)) { bd = d; best = [a, b]; } }
    return best;
  }
  // the cell a route from (x, z) starts in: the nearest free one with no wall between, else the nearest free one
  function startCell(x, z) {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL); let best = null, bd = 1e9;
    for (let r = 0; r <= 2 && !best; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !cellOK(i + di, j + dj)) continue;
      const [a, b] = spot(i + di, j + dj), d = Math.hypot(a - x, b - z); if (d < bd && lineFree(x, z, a, b, true)) { bd = d; best = [i + di, j + dj]; }
    }
    return best || nearestFree(i, j);
  }
  // the step from (i, j) to (i + di, j + dj) can be made: the cell is free, and nothing stands between the two (shut). The same
  // both ways, so a pocket the flood from one side closes is closed from the other too
  const spot = (i, j) => { const d = DOORS.get(cellKey(i, j)); if (d) return d; const [a, b] = NOOK[cellAt(i, j) >> 4]; return [i * CELL + CELL / 2 + a, j * CELL + CELL / 2 + b]; };
  // one leg of a step. Through a door the jambs are nearer than a body likes: only what stands across counts
  const leg = (x0, z0, x1, z1, door) => (door && world.wallCut ? !world.wallCut(x0, z0, x1, z1) || wet(x1, z1) : world.clearLine ? world.clearLine(x0, z0, x1, z1) : lineFree(x0, z0, x1, z1, true));   // (the ground between two dry cells is dry)
  /* the point a step goes round by, when a column, a piece of furniture or a corner stands on the straight line: beside its
     middle, both halves clear; by a door the choice is wider. null: there is no way round */
  const BEND = [2, -2], BEND_DOOR = [1, -1, 2, -2, 3, -3];   // m
  function bend(ax, az, bx, bz, doorA, doorB) {
    const L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (const k of doorA | doorB ? BEND_DOOR : BEND) { const x = (ax + bx) / 2 + nx * k, z = (az + bz) / 2 + nz * k; if (standOrSwim(x, z) && leg(ax, az, x, z, doorA) && leg(x, z, bx, bz, doorB)) return [x, z]; }
    return null;
  }
  function shut(i, j, di, dj) {   // no way from the cell to its neighbour: a wall or a fence between them
    const e = EDGE[(di + 1) * 3 + dj + 1]; if (e < 0) return shut(i + di, j + dj, -di, -dj);
    const k = cellKey(i, j), v = edges[k]; if (v & 1 << e) return !!(v & 16 << e);
    const [ax, az] = spot(i, j), [bx, bz] = spot(i + di, j + dj), dA = cellAt(i, j) & DOOR, dB = cellAt(i + di, j + dj) & DOOR;
    const no = !leg(ax, az, bx, bz, dA | dB) && !bend(ax, az, bx, bz, dA, dB);
    edges[k] |= (no ? 17 : 1) << e; return no;
  }
  const stepOK = (m, i, j, di, dj) => cellFree(m, i + di, j + dj) && !shut(i, j, di, dj) && (!di || !dj || (cellFree(m, i + di, j) && cellFree(m, i, j + dj)) || !!(cellAt(i, j) & cellAt(i + di, j + dj) & DOOR));
  // the part of the field (i, j) lies in: flooded until it meets a part known already, runs out of cells (a closed pocket)
  // or has POCKET of them (open ground, a part of its own till the ways join it to another); 0 when the time is up
  const POCKET = 1500;
  function pocketOf(m, i0, j0) {
    const k0 = at(m, i0, j0); if (m.lab[k0]) return partOf(m, k0);
    const seen = new Set([k0]), q = [i0, j0]; let id = 0;
    flood: for (let h = 0; h < q.length && seen.size < POCKET; h += 2) {
      const i = q[h], j = q[h + 1]; if (late()) return 0;   // what is judged is kept, the next turn goes on
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const nk = at(m, i + di, j + dj); if (seen.has(nk) || !stepOK(m, i, j, di, dj)) continue;   // the step last: it is the dear part
        if (m.lab[nk]) { id = partOf(m, nk); break flood; }
        seen.add(nk); q.push(i + di, j + dj);
      }
    }
    if (!id) { if (m.up.length > 65000) { m.lab.fill(0); m.up.length = m.shut.length = 1; m.apart.clear(); } id = m.up.length; m.up.push(id); m.shut.push(seen.size < POCKET); }
    for (const k of seen) m.lab[k] = id; return id;
  }
  /* a place from which a bot can go somewhere: open ground of the field, no closed yard. For the spawns (game.mjs) and for
     the places the bots choose; null: not known yet, the time for the searches of this moment is up */
  function roomy(x, z, field = cur, whole = false) {   // whole: however long it takes (a spawn)
    const was = cur, end = sliceEnd; cur = field; try {
      const m = fieldMemo(); if (whole) sliceEnd = Infinity; else slice();
      const i = Math.floor(x / CELL), j = Math.floor(z / CELL); if (!cellFree(m, i, j)) return false;
      const id = pocketOf(m, i, j); return id ? !m.shut[id] : null;
    } finally { cur = was; if (whole) sliceEnd = end; }
  }
  /* The ground of the districts judged ahead, a little at every tick (ms) until it is all known, by all the games of the
     process together: some 12 s of work for the whole city, which the first minutes after a start used to pay in hitches of
     up to 100 ms, whenever a bot set out somewhere new. true: there is more to do */
  const WARM = gridOf(world).warm;
  function warm(list, ms) {
    if (WARM.f >= list.length) return false;
    const was = cur, end = performance.now() + ms, keep = sliceEnd; sliceEnd = end;
    for (let q = 0; WARM.f < list.length; q++) {
      cur = list[WARM.f]; const m = fieldMemo();
      if (WARM.k >= m.n * m.n) { WARM.f++; WARM.k = 0; continue; }
      const i = m.i0 + Math.floor(WARM.k / m.n), j = m.j0 + WARM.k % m.n;
      if (cellFree(m, i, j)) {
        for (const [di, dj] of [[0, 1], [1, -1], [1, 0], [1, 1]]) if (cellFree(m, i + di, j + dj)) shut(i, j, di, dj);
        if (!m.lab[WARM.k] && !pocketOf(m, i, j)) break;   // the time is up in the middle of a flood: the same place next time
      }
      WARM.k++; if (!(q & 7) && performance.now() > end) break;
    }
    cur = was; sliceEnd = keep; return true;
  }
  /* the cells of a field a bot can walk to from (x, z): (x, z) → whether the point lies in one of them. The siege puts its
     fighters only where a route leads to the altar (game.mjs siegeSpot): the outer works of the fortress and closed yards
     are pockets of their own. One flood for all of them */
  function reachFrom(x, z, field) {
    const was = cur; cur = field; fixed = true; const m = fieldMemo(), s0 = nearestFree(Math.floor(x / CELL), Math.floor(z / CELL)), seen = new Set();
    if (s0) {
      seen.add(cellKey(s0[0], s0[1])); const q = [s0[0], s0[1]];
      for (let h = 0; h < q.length; h += 2) for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const k = cellKey(q[h] + di, q[h + 1] + dj); if (!seen.has(k) && stepOK(m, q[h], q[h + 1], di, dj)) { seen.add(k); q.push(q[h] + di, q[h + 1] + dj); }
      }
    }
    cur = was; fixed = false;
    return (px, pz) => seen.has(cellKey(Math.floor(px / CELL), Math.floor(pz / CELL)));
  }
  // the nodes of the search: the cell, the cost so far, where it came from, closed; the heap: the estimate and the node.
  // Shared by all the routes (one runs at a time) and grown when a search needs more
  let nCap = 0, nI, nJ, nG, nFrom, nClosed, hCap = 0, hF, hN;
  const growNodes = need => { if (need <= nCap) return; const c = Math.max(need, nCap * 2, 4096), o = [nI, nJ, nG, nFrom, nClosed]; nI = new Int32Array(c); nJ = new Int32Array(c); nG = new Float64Array(c); nFrom = new Int32Array(c); nClosed = new Uint8Array(c); if (nCap) { nI.set(o[0]); nJ.set(o[1]); nG.set(o[2]); nFrom.set(o[3]); nClosed.set(o[4]); } nCap = c; };
  const growHeap = need => { if (need <= hCap) return; const c = Math.max(need, hCap * 2, 8192), oF = hF, oN = hN; hF = new Float64Array(c); hN = new Int32Array(c); if (hCap) { hF.set(oF); hN.set(oN); } hCap = c; };
  function route(sx, sz, gx, gz) {   // a list of points [x, z] from here to the goal, or null
    const m = fm = fieldMemo();
    try { return search(m, sx, sz, gx, gz); } finally { fm = null; }
  }
  let spent = 0;   // the nodes the searches of this planning turn went through (TURN_NODES)
  function search(m, sx, sz, gx, gz) {
    slice();
    const s0 = startCell(sx, sz), g0 = nearestFree(Math.floor(gx / CELL), Math.floor(gz / CELL)); if (!s0 || !g0) return null;
    const gi = g0[0], gj = g0[1];
    if (s0[0] !== gi || s0[1] !== gj) {   // a goal in a closed pocket the start is not in: no route, and no search
      const pg = pocketOf(m, gi, gj), ps = partOf(m, at(m, s0[0], s0[1]));   // the part of the start as far as it is known: out of a closed one the search runs dry by itself
      if (pg && pg !== ps && (m.shut[pg] || m.shut[ps] || m.apart.has(pg + ',' + ps))) return null;
    }
    if (!NODE_AT) NODE_AT = new Int32Array(SIDE * SIDE); else if (nodeBase > 2e9) { NODE_AT.fill(0); nodeBase = 1; }
    const base = nodeBase; let nn = 0, hn = 0;
    const node = (i, j, k) => { growNodes(nn + 1); nI[nn] = i; nJ[nn] = j; nG[nn] = 1e9; nFrom[nn] = -1; nClosed[nn] = 0; NODE_AT[k] = base + nn; return nn++; };
    const push = (f, v) => { growHeap(hn + 1); let c = hn++; hF[c] = f; hN[c] = v; while (c > 0) { const p = (c - 1) >> 1; if (hF[p] <= hF[c]) break; const tf = hF[p], tn = hN[p]; hF[p] = hF[c]; hN[p] = hN[c]; hF[c] = tf; hN[c] = tn; c = p; } };
    const pop = () => { const top = hN[0]; hn--; if (hn) { hF[0] = hF[hn]; hN[0] = hN[hn]; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let mm = c; if (l < hn && hF[l] < hF[mm]) mm = l; if (r < hn && hF[r] < hF[mm]) mm = r; if (mm === c) break; const tf = hF[mm], tn = hN[mm]; hF[mm] = hF[c]; hN[mm] = hN[c]; hF[c] = tf; hN[c] = tn; c = mm; } } return top; };
    const hh = (i, j) => Math.hypot(i - gi, j - gj);
    const st = node(s0[0], s0[1], cellKey(s0[0], s0[1])); nG[st] = 0; push(hh(s0[0], s0[1]), st);
    let n = 0, goal = -1, near = st, nearH = hh(s0[0], s0[1]) - GAIN;   // near: the node nearest to the goal, once it is GAIN cells nearer than the start
    while (hn && n++ < NODES && !((n & 15) === 0 && late())) {
      const v = pop(); if (nClosed[v]) continue; nClosed[v] = 1;
      const i = nI[v], j = nJ[v], gv = nG[v];
      if (i === gi && j === gj) { goal = v; break; }
      const h = hh(i, j); if (h < nearH) { nearH = h; near = v; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const ni = i + di, nj = j + dj, nk = cellKey(ni, nj); if ((!di && !dj) || !cellFree(m, ni, nj)) continue;
        const ng = gv + (di && dj ? 1.41 : 1) * ((cells[nk] & 3) === WET ? SWIM_COST : cells[nk] & NARROW ? NARROW_COST : 1);
        let u = NODE_AT[nk] - base; if (u >= 0 && ng >= nG[u] || !stepOK(m, i, j, di, dj)) continue;   // the step is judged only if it leads there cheaper: it is the dear part
        if (u < 0) u = node(ni, nj, nk);
        nG[u] = ng; nFrom[u] = v; push(ng + hh(ni, nj), u);
      }
    }
    nodeBase = base + nn; spent += n;
    const ps = goal < 0 && !hn ? pocketOf(m, s0[0], s0[1]) : partOf(m, at(m, s0[0], s0[1])), pg = partOf(m, at(m, gi, gj));
    if (goal < 0 && !hn) { if (ps && pg && ps !== pg) { m.apart.add(pg + ',' + ps); m.apart.add(ps + ',' + pg); } return null; }
    if (goal < 0 && near === st) return null;
    if (goal < 0) goal = near;   // cut short, by the time or by NODES: the way as far as it is known, the rest is planned from there
    else if (ps && pg && ps !== pg) m.up[ps] = pg;
    const way = [];   // from the goal back to the start, with the points the steps go round by
    for (let v = goal, next = null, nextDoor = 0; v >= 0; v = nFrom[v]) {
      const [x, z] = spot(nI[v], nJ[v]), door = cellAt(nI[v], nJ[v]) & DOOR;
      if (next && !leg(x, z, ...next, door | nextDoor)) { const c = bend(x, z, ...next, door, nextDoor); if (c) way.push(c); }
      way.push(next = [x, z]); nextDoor = door;
    }
    way.reverse(); const out = []; let from = [sx, sz], idx = 0;   // pulled straight: from where we stand, jump far along the way as long as a line is free: 1, 2, 4… points on, then halving what is between
    const sees = t => lineFree(from[0], from[1], way[t][0], way[t][1]);
    while (idx < way.length) {
      let far = idx, no = way.length;
      for (let d = 1; idx + d < way.length; d *= 2) { if (sees(idx + d)) far = idx + d; else { no = idx + d; break; } }
      while (no - far > 1) { const t = (far + no) >> 1; if (sees(t)) far = t; else no = t; }
      out.push(way[far]); from = way[far]; idx = far + 1;
    }
    return out;
  }
  // the rounds of a gun at hand: its reserve and the boxes of it in the pack (a reload opens them, game.mjs openAmmo)
  const spare = (p, w) => p.reserve[w] + p.pack.filter(k => k === ammoKey(w)).length * AMMO_BOX[w];
  const lowAmmo = p => (p.musket ? false : spare(p, p.wep) <= 0 || g.WEAPONS.reduce((a, W, i) => a + (W.launcher ? 0 : spare(p, i)), 0) < 40);   // the launcher's rounds are not the bots' ammo
  // a pickup the bot wants and can reach: a kit when hurt and the belt not full, ammo when dry, a grenade when the belt
  // is short, a smoke when it has none to cover a retreat with, a napalm when it has none to smoke a camper out with.
  // The nearest within 45 m.
  function needItem(p) {
    if (!g.items) return null; let best = null, bd = 45 ** 2; const others = rest(p);
    for (const it of g.items.values()) {
      if (it.home || !it.active || it.rise) continue;   // ground routes cannot lead to a window upstairs; what lies in a home is left for the players
      const d = (it.x - p.x) ** 2 + (it.z - p.z) ** 2;
      if (d >= bd) continue;   // only count ammo for crates within reach
      const want = (it.kind === 'med' && p.hp < 65 * g.R.hp / 100 && p.meds < INV.medMax) || !p.musket && ((it.kind === 'ammo' && lowAmmo(p) && !(g.WEAPONS[it.w] || {}).launcher) || (it.kind === 'nade' && p.nades < INV.nadeMax) || (it.kind === 'smoke' && !(p.smokes > 0)) || (it.kind === 'napalm' && !(p.napalms > 0)));   // a guard of the fortress has his musket and nothing else: he does not leave his post for a grenade
      if (!want) continue;
      if (inArea(it.x, it.z) && world.walkable(it.x, it.z) && !bound(others, it.x, it.z, 2)) { bd = d; best = [it.x, it.z]; }   // one bot to a pickup
    }
    return best;
  }
  // ---- keeping apart (APART)
  // the other living bots (fellows: those it has no fight with), and how many of a list are on their way to within r of (x, z)
  const rest = p => [...g.players.values()].filter(q => q !== p && q.bot && q.alive);
  const fellows = p => rest(p).filter(q => g.spares(p, q));
  const bound = (list, x, z, r) => { let n = 0; for (const q of list) { const t = q.bot.path && q.bot.goal; if (t && Math.hypot(t[0] - x, t[1] - z) < r) n++; } return n; };
  // how free of the others a place is: the distance to the nearest of them, or to where one is going
  function freeOf(list, x, z) {
    let m = APART.far;
    for (const q of list) { m = Math.min(m, Math.hypot(q.x - x, q.z - z)); const t = q.bot.path && q.bot.goal; if (t) m = Math.min(m, Math.hypot(t[0] - x, t[1] - z)); }
    return m;
  }
  // a spot of its own in the ring of an altar or round the crate: by the number of the bot, not all in the middle
  const ringSpot = (p, x, z, r0, r1) => { const a = (p.id * 2.399) % 6.283, r = r0 + (r1 - r0) * ((p.id * 0.618) % 1); for (let k = r; k > 1; k -= 2) { const px = x + Math.cos(a) * k, pz = z + Math.sin(a) * k; if (inArea(px, pz) && world.walkable(px, pz)) return [px, pz]; } return [x + rnd(-1.5, 1.5), z + rnd(-1.5, 1.5)]; };
  // the push away from the bots close by (not from a foe): the sum of the ways off them, 1 for one at arm's length
  function pushOff(p, r) {
    let x = 0, z = 0; if (g.siege) return [0, 0];
    for (const q of g.players.values()) {
      if (q === p || !q.bot || !q.alive || !g.spares(p, q)) continue;
      const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d >= r) continue;
      const a = d > 0.01 ? 1 / d : 0; x += dx * a * (1 - d / r); z += dz * a * (1 - d / r);
    }
    return [x, z];
  }
  // somebody walks the same way close ahead: the one behind falls back, so two on one street do not go as a pair
  function inFile(p, hx, hz) {
    const d = Math.hypot(hx - p.x, hz - p.z) || 1, ux = (hx - p.x) / d, uz = (hz - p.z) / d;
    for (const q of g.players.values()) {
      if (q === p || !q.bot || !q.alive || !q.bot.moving || !g.spares(p, q)) continue;
      const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); if (l >= APART.file) continue;
      const nx = q.bot.path && q.bot.path[q.bot.pi]; if (!nx) continue;
      const ql = Math.hypot(nx[0] - q.x, nx[1] - q.z) || 1, same = ((nx[0] - q.x) * ux + (nx[1] - q.z) * uz) / ql; if (same < 0.5) continue;
      const ahead = dx * ux + dz * uz; if (ahead > 0.5 || (ahead > -0.5 && q.id < p.id)) return true;
    }
    return false;
  }
  const filed = (p, b, hx, hz, now) => { if (now - (b.fileAt || 0) >= 250) { b.fileAt = now; b.file = inFile(p, hx, hz); } return b.file; };
  // a place to go to in the field of the bot (world.spots): not the one it stands by, rather one nobody is at
  function pickSpot(p, others) {
    const a = cur || g.area, list = (a.spots || []).filter(s => Math.hypot(s.x - p.x, s.z - p.z) > 45); if (!list.length) return null;
    let best = null, bs = -1;
    for (let k = 0; k < 5; k++) { const s = list[Math.floor(Math.random() * list.length)], v = Math.random() * s.w * Math.min(1, freeOf(others, s.x, s.z) / 60); if (v > bs) { bs = v; best = s; } }
    for (let k = 0; k < 8; k++) { const t = rnd(0, 6.283), r = rnd(4, best.r), x = best.x + Math.cos(t) * r, z = best.z + Math.sin(t) * r; if (inArea(x, z) && world.walkable(x, z) && !wet(x, z) && roomy(x, z)) return [x, z, undefined, best]; }
    return null;
  }
  // ---- the guard of the fortress (garrison.mjs). guard: { k: 'post' | 'walk', i: which, s: the station a patrol goes to,
  // dir: which way round, at: when he took his post, tries }
  let alarmAt = -1e9;
  function alarm(p, q, now) {   // he has noticed an enemy: the nearest who are free come and look
    if (!q || g.siege || now - alarmAt < GUARD.callMs) return; alarmAt = now;
    const free = rest(p).filter(o => o.bot.guard && !o.bot.target && !(o.bot.lad && o.bot.lad.ph !== 'go')).map(o => [Math.hypot(o.x - p.x, o.z - p.z), o]).filter(e => e[0] < GUARD.call).sort((a, c) => a[0] - c[0]);
    for (const [, o] of free.slice(0, GUARD.help)) { o.bot.lastSeen = { id: q.id, x: q.x, y: q.y, z: q.z, at: now, heard: true }; o.bot.path = null; o.bot.rest = null; }
  }
  function guardGoal(p) {
    const G = p.bot.guard, W = world.garrison, n = W.beat.length;
    if (G.k === 'post') { const s = W.posts[G.i]; return [s.x, s.z, undefined, s]; }
    G.dir ??= G.i % 2 ? -1 : 1; G.s ??= Math.floor(G.i * n / 4) % n;
    if ((G.tries = (G.tries || 0) + 1) > 2) { G.s = (G.s + G.dir + n) % n; G.tries = 0; }   // no way to it now: the next one
    const s = W.beat[G.s]; return [s.x, s.z, undefined, s];
  }
  // at his place: a guard on his post stands, a patrol stops for a moment, relieves whoever has stood long, and goes on
  function guardStop(p, now) {
    const b = p.bot, W = world.garrison, n = W.beat.length; let G = b.guard;
    if (G.k === 'walk') {
      const s = W.beat[G.s ?? 0]; G.s = ((G.s ?? 0) + (G.dir || 1) + n) % n; G.tries = 0;
      const o = s.gate < 0 ? null : rest(p).find(q => q.bot.rest && q.bot.guard && q.bot.guard.k === 'post' && W.posts[q.bot.guard.i].gate === s.gate && now - q.bot.guard.at > GUARD.reliefMs);
      if (!o) return { until: now + rnd(GUARD.stop[0], GUARD.stop[1]), next: 0, yaw: p.yaw, pitch: 0 };
      b.guard = { k: 'post', i: o.bot.guard.i, at: now }; o.bot.guard = { k: 'walk', i: G.i, s: G.s, dir: G.dir }; o.bot.rest = null; return null;
    }
    G.at ||= now;
    return { until: now + rnd(60000, 120000), next: 0, yaw: p.yaw, pitch: 0, face: W.posts[G.i].yaw };
  }
  // the stop at a place: a look one way, then another (the farthest it can see of a few), a crouch, a few steps aside
  function idle(p, b, now, dt) {
    const R = b.rest;
    if (now >= R.next) {
      R.next = now + rnd(REST.look[0], REST.look[1]); let far = -1;
      if (R.face !== undefined) { R.next += 1500; R.yaw = R.face + rnd(-0.8, 0.8); R.pitch = rnd(-0.05, 0.05); b.moving = false; b.crouch = false; return; }   // on guard: his eyes on the road
      for (let k = 0; k < (b.idle ? 1 : 3); k++) { const y = p.yaw + rnd(-2.4, 2.4), d = b.idle ? 1 : (world.sightPath || world.freePath)([p.x, p.y, p.z], [-Math.sin(y), 0, -Math.cos(y)], 45) * rnd(0.6, 1); if (d > far) { far = d; R.yaw = y; } }
      R.pitch = rnd(-0.06, 0.09); R.crouch = Math.random() < REST.crouch;
      if (Math.random() < REST.shift) for (let k = 0; k < 4; k++) { const a = rnd(0, 6.283), r = rnd(1.5, 6), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (inArea(x, z) && lineFree(p.x, p.z, x, z)) { R.to = [x, z]; break; } }
    }
    b.crouch = R.crouch;
    if (R.to) { const d = Math.hypot(R.to[0] - p.x, R.to[1] - p.z); if (d < 0.5 || now > R.next + 2500) R.to = null; else { b.crouch = false; walk(p, R.to[0], R.to[1], Math.min(3.4, 1 + d * 2), dt); if (!b.moving) R.to = null; } } else b.moving = false;
  }
  // somewhere to walk: mostly towards the enemy half of the arena, sometimes anywhere — the place freest of the others
  function waypoint(p) {
    const sz = g.storm, others = fellows(p); let best = null, bs = -1, n = 0;
    const offer = (x, z, id) => { const s = freeOf(others, x, z) + Math.random() * 20; if (s > bs) { bs = s; best = [x, z, id]; } return ++n >= (g.siege ? 1 : APART.way); };
    if (sz) {   // the storm: roam inside the next circle (it lies inside the safe one), towards its middle — the fight comes to you
      const c = sz.next || sz;
      for (let k = 0; k < 24; k++) {
        const a = rnd(0, 6.283), r = Math.sqrt(Math.random()) * Math.max(8, c.r * 0.75); let x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        const d = Math.hypot(x - p.x, z - p.z); if (d > LEG) { x = p.x + (x - p.x) / d * LEG; z = p.z + (z - p.z) / d * LEG; }   // far: a leg of the way there
        if (inArea(x, z) && world.walkable(x, z) && offer(x, z)) break;
      }
      if (best) return best;
      const d = Math.hypot(c.x - p.x, c.z - p.z), k = d > LEG ? LEG / d : 1;
      return [p.x + (c.x - p.x) * k, p.z + (c.z - p.z) * k];
    }
    // no bases: go where an enemy is — one that not too many are after already
    const prey = !g.enemyBase(p) && Math.random() < 0.7 ? [...g.players.values()].filter(q => q !== p && q.alive && !g.spares(p, q) && (g.siege || others.filter(o => o.bot.target === q.id || (o.bot.path && o.bot.pathTarget === q.id)).length < APART.hunt)) : [];
    const hunted = prey.length ? prey[Math.floor(Math.random() * prey.length)] : null;
    if (!hunted && !g.siege && Math.random() < 0.75) { const s = pickSpot(p, others); if (s) return s; }
    for (let k = 0; k < 24; k++) {
      let x, z, id;
      if (hunted && k < 12) { const a = rnd(0, 6.283), r = rnd(APART.ring[0], APART.ring[1]); id = hunted.id; x = hunted.x + Math.cos(a) * r; z = hunted.z + Math.sin(a) * r; }
      else if (Math.random() < 0.6 && g.enemyBase(p)) { const b = g.enemyBase(p); x = b[0] + rnd(-90, 90); z = b[1] + rnd(-90, 90); }
      else { const ar = cur || g.area, a = rnd(0, 6.283), r = Math.sqrt(Math.random()) * (ar.r - 30); x = ar.cx + Math.cos(a) * r; z = ar.cz + Math.sin(a) * r; }
      if (inArea(x, z) && world.walkable(x, z) && roomy(x, z) !== false && offer(x, z, id)) break;
      if (hunted && k === 11 && best) break;   // the way to the enemy: no place elsewhere beats it
    }
    return best || [p.x, p.z];
  }
  // a walkable spot near the bot that the threat at (tx, tz) cannot see: a wall between. The nearest ring first, so the
  // bot ducks behind the closest cover rather than running far. null when nothing hides it (an open square).
  function findCover(p, tx, tz) {
    const te = world.ground(tx, tz) + 1.6;
    for (const r of [5, 10, 15]) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * 6.283 + (p.id % 8) * 0.4;
        const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        if (!inArea(x, z) || !world.walkable(x, z) || !lineFree(p.x, p.z, x, z)) continue;
        const ce = world.ground(x, z) + 1.6, dx = x - tx, dy = ce - te, dz = z - tz, d = Math.hypot(dx, dy, dz);
        if (d < 6) continue;   // not right next to the enemy
        if ((world.sightPath || world.freePath)([tx, te, tz], [dx / d, dy / d, dz / d], d) < d - 1) return [x, z];   // hidden: a wall, or a fence of sheet or boards (fence-shots.mjs)
      }
    }
    return null;
  }
  // the gun for the distance and the bot's role, with ammo. The role is preferred (×2) and the gun in hand is kept a
  // little longer (×1.2) so the choice does not flicker at a band edge; a switch takes a moment (switchAt). A dry gun
  // is dropped at once for one that has rounds.
  function selectWeapon(p, dist, now) {
    const b = p.bot, ammo = w => p.mag[w] > 0 || spare(p, w) > 0;
    // the gun in hand must be one of the two equipped: if a role or a test put a pack gun there, pull it into a slot first
    if (!p.loadout.includes(p.wep)) g.equip(p, p.wep);
    let best = -1, bs = -1;
    for (let w = 0; w < g.WEAPONS.length; w++) {
      if (!ammo(w) || g.WEAPONS[w].launcher) continue;   // the grenade launcher (RG-6) is taken up for its own reasons (glWant), not by the distance
      const s = fit(w, dist) * (w === b.role ? 2 : 1) * (w === p.wep ? 1.2 : 1);
      if (s > bs) { bs = s; best = w; }
    }
    if (best >= 0 && best !== p.wep && now >= b.switchAt) {
      const dry = !ammo(p.wep);
      if (!p.loadout.includes(best)) {   // the better gun rides in the pack: exchange it with the slot the current gun holds
        const slot = p.loadout.indexOf(p.wep); if (slot >= 0) g.equip(p, best);   // equip drops the old gun into the pack cell best left
      }
      p.wep = best; b.switchAt = now + (dry ? 250 : 420 + rnd(0, 180));   // a dry gun is dropped quicker
    }
  }
  // a step towards (hx, hz) at speed v: the heading is turned aside until the point ahead can be stood on. Bodies pressed
  // against the bot nudge it apart so a squad does not stack into one man; the wider offsets let it slip round a corner.
  function walk(p, hx, hz, v, dt) {
    const b = p.bot; let ox = 0, oz = 0;
    v *= g.speedMul ? g.speedMul(p) : 1;   // the Lutheran bell hastens the holding side
    if (wet(p.x, p.z) && (world.waterDepth ? world.waterDepth(p.x, p.z) : 9) > SWIM.sub) v = Math.min(v, v >= SPD.sprint ? SWIM.fast : SWIM.speed);   // afloat: the stroke
    for (const q of g.players.values()) {
      if (q === p || !q.alive) continue;
      const dx = p.x - q.x, dz = p.z - q.z, d2 = dx * dx + dz * dz;
      if (d2 < 1.44 && d2 > 1e-6) { const d = Math.sqrt(d2); ox += dx / d * (1.2 - d); oz += dz / d * (1.2 - d); }
    }
    if (b.dodge) { hx = p.x + b.dodge[0] * 10; hz = p.z + b.dodge[1] * 10; v = Math.max(v, DODGE.v); b.stepped = true; } else { hx += ox * 2; hz += oz * 2; }   // out of the way of a car first
    const want = Math.atan2(hz - p.z, hx - p.x);
    const dm = g.dome;   // the siege's dome: no step across it, in or out (the players are held by the server's 'state' check)
    const dSide = dm ? Math.hypot(p.x - dm.cx, p.z - dm.cz) < dm.r : false;
    const burnt = !!fireAt(p);   // out of the fire, no step goes into it (the bot walks round the patch); in it, any step out will do
    // it looks ahead 2.5 steps and turns aside in time; where that much is not free on any side, the step itself will do
    const step = Math.min(v * dt, Math.max(0.05, Math.hypot(hx - p.x, hz - p.z)));
    for (const ahead of [Math.max(step, Math.min(v * dt * 2.5, 1.25)), step]) for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, 3, -3]) {
      const a = want + off, nx = p.x + Math.cos(a) * ahead, nz = p.z + Math.sin(a) * ahead;
      if (dm && (Math.hypot(nx - dm.cx, nz - dm.cz) < dm.r) !== dSide) continue;
      const sx = p.x + Math.cos(a) * step, sz = p.z + Math.sin(a) * step;
      if (!burnt && (fireAt(p, nx, nz, 0.35) || ahead > step && fireAt(p, sx, sz, 0.35))) continue;
      if (inArea(nx, nz) && stepFree(p.x, p.z, nx, nz, ahead > step) && (ahead <= step || stepFree(p.x, p.z, sx, sz)) && !(g.carAt && g.carAt(nx, nz, p))) {
        b.moving = b.walked = true;
        // the velocity turns to the new one as fast as ACCEL lets it; where that would run into something, and out of a fire, the straight step
        const [ux, uz] = lean(b, Math.cos(a) * step / dt, Math.sin(a) * step / dt, dt), lx = p.x + ux * dt, lz = p.z + uz * dt;
        if (!burnt && Math.hypot(lx - sx, lz - sz) > 0.02 && inArea(lx, lz) && stepFree(p.x, p.z, lx, lz) && !(g.carAt && g.carAt(lx, lz, p)) && !fireAt(p, lx, lz, 0.35) && !(dm && (Math.hypot(lx - dm.cx, lz - dm.cz) < dm.r) !== dSide)) { p.x = lx; p.z = lz; }
        else { p.x = sx; p.z = sz; }
        return;
      }
    }
    b.moving = false;
  }
  // the velocity a body at b.vx, b.vz has after dt on its way to (vx, vz)
  function lean(b, vx, vz, dt) {
    const dx = vx - (b.vx || 0), dz = vz - (b.vz || 0), d = Math.hypot(dx, dz), k = d > ACCEL * dt ? ACCEL * dt / d : 1;
    return [(b.vx || 0) + dx * k, (b.vz || 0) + dz * k];
  }
  // it did not walk at this tick: it slides to a stop
  function coast(p, dt) {
    const b = p.bot, [ux, uz] = lean(b, 0, 0, dt); if (Math.hypot(ux, uz) < 0.5) return;
    const x = p.x + ux * dt, z = p.z + uz * dt; if (inArea(x, z) && stepFree(p.x, p.z, x, z) && !(g.carAt && g.carAt(x, z, p)) && !fireAt(p, x, z, 0.35) && !g.dome) { p.x = x; p.z = z; b.moving = true; }
  }
  // the body can go straight from (x, z) to (nx, nz): every GAIT metres of the way it can stand. One that is too near to a
  // wall already (a blast, a spawn) may go anywhere but through it, best of all (out) where it can stand
  function stepFree(x, z, nx, nz, out = false) {
    if (!standOrSwim(x, z) && world.wallCut) return (!out || standOrSwim(nx, nz)) && (!world.wallCut(x, z, nx, nz, true) || !!world.buildingAt(x, z));   // in the wall itself: out of it
    if (world.clearLine) return standOrSwim(nx, nz) && world.clearLine(x, z, nx, nz, true);
    for (let n = Math.ceil(Math.hypot(nx - x, nz - z) / GAIT), i = n; i > 0; i--) if (!standOrSwim(x + (nx - x) * i / n, z + (nz - z) * i / n)) return false;
    return true;
  }
  // a smoke screen between the eyes hides what is beyond it: the sight line goes through SMOKE.hide metres or more of
  // the screens' dense cores as they stand now (smokeCore of combat.mjs — the page draws the same screen, src/game/nades.js,
  // and hides the name tags by the same rule). A bot inside the screen is as blind as one looking into it
  function smokeCores(now) {
    const out = [];
    for (const z of g.zones.values()) {
      if (z.kind !== 'smoke') continue;
      const c = smokeCore(z.r, now - (z.t0 ?? now), z.dur ?? SMOKE.durMs);
      if (c) out.push({ x: z.x, y: z.y, z: z.z, rc: c.rc, hc: c.hc });
    }
    return out;
  }
  const smoked = (cores, ax, ay, az, bx, by, bz) => cores.length > 0 && smokeDepth(cores, [ax, ay, az], [bx, by, bz]) >= SMOKE.hide;
  // the napalm's fire at the bot's feet (game.mjs stepZones: the burning cells of the patch, napalmCells in combat.mjs):
  // the middle of the cells burning within reach of (x, z) — or about to catch, the spread is coming — weighted by their
  // heat, and the patch they belong to; null out of the fire. margin: how far past a cell's own reach it still counts
  function fireAt(p, x = p.x, z = p.z, margin = 0.6) {
    const now = g.now(), feet = p.y - (p.eye || 1.7), reach = NAPALM.cellR + margin;
    let sx = 0, sz = 0, sw = 0, zone = null;
    for (const f of g.zones.values()) {
      if (f.kind !== 'fire' || !f.cells || Math.hypot(x - f.x, z - f.z) > f.r + reach) continue;
      const age = now - f.t0;
      for (const c of f.cells) {
        if (feet < c.y - NAPALM.under || feet > c.y + NAPALM.over || (x - c.x) ** 2 + (z - c.z) ** 2 >= reach * reach) continue;
        const k = age < c.off && c.on - age < 400 ? Math.max(0.3, fireHeat(c, age)) : 0; if (!k) continue;
        sx += c.x * k; sz += c.z * k; sw += k; zone = f;
      }
    }
    return sw ? { x: sx / sw, z: sz / sw, zone } : null;
  }
  // where a throw from p along u (unit) at speed sp is when its fuse runs out: the server's own flight (physics.mjs,
  // by its own step) — { p, wet } (wet: it went into the water)
  function landing(p, u, sp, fuseMs) {
    const n = { p: [p.x + u[0] * 0.6, p.y - 0.2 + u[1] * 0.6, p.z + u[2] * 0.6], v: [u[0] * sp, u[1] * sp + NADE.loft * sp, u[2] * sp] };
    for (let t = 0; t < fuseMs - 1e-6; t += NADE_STEP * 1000) { world.stepNade(n, NADE_STEP, NADE.g); if (n.rest) break; }
    return n;
  }
  // the speed of a throw along u that comes to rest nearest (x, z) when the fuse runs out, by the server's own flight: a
  // coarse sweep, then closer round the best. ok(n) may refuse a throw (into the water, onto the bot itself). { sp, d }
  // or null
  function sweepThrow(p, u, x, z, fuseMs, ok) {
    let best = null, bd = 1e9;
    const tryAt = sp => { const n = landing(p, u, sp, fuseMs), d = Math.hypot(n.p[0] - x, n.p[2] - z); if (d < bd && ok(n)) { bd = d; best = sp; } };
    for (let sp = NADE.minSpeed; sp <= NADE.maxSpeed; sp += 1.5) tryAt(sp);
    for (const h of [0.75, 0.375]) { const c = best; if (c != null) { tryAt(Math.max(NADE.minSpeed, c - h)); tryAt(Math.min(NADE.maxSpeed, c + h)); } }
    return best == null ? null : { sp: best, d: bd };
  }
  // ---- the noticing (SEE above) ----
  const light = () => (g.light ? g.light() : 1);   // 1 by day, lower at dusk and at night (game.mjs lightNow)
  // the speed of a body over the last quarter second or so, from its history ([t, x, y, z, eye, yaw])
  function speedOf(q, now) {
    const h = q.hist; if (!h || h.length < 2) return 0;
    const a = h[h.length - 1]; if (now - a[0] > 700) return 0;   // no news of him for a while: he stands
    let b = h[h.length - 2];
    for (let i = h.length - 2; i >= 0; i--) { b = h[i]; if (a[0] - b[0] >= 200) break; }
    const dt = (a[0] - b[0]) / 1000; return dt > 0.03 ? Math.hypot(a[1] - b[1], a[3] - b[3]) / dt : 0;
  }
  // the share of q that the eye of p has a free line to (0…1): the head, the chest and, standing, the legs, each seen
  // through the leaves by exp(−τ); a smoke screen hides the point. quick: stop once a known target shows enough
  function exposure(p, q, cores, quick) {
    const eye = [p.x, p.y, p.z], ce = q.eye || 1.7, crouch = ce < 1.5, feet = q.y - ce, F = world.foliage;
    const pts = crouch ? [[q.y - 0.1, 0.45], [q.y - 0.5, 0.55]] : [[q.y - 0.12, 0.3], [q.y - 0.62, 0.45], [feet + 0.55, 0.25]];
    let e = 0, shut = 0;
    for (const [y, w] of pts) {
      if (shut === 2) break;   // neither the head nor the chest: the legs alone tell little, and a look at them costs as much
      const dx = q.x - p.x, dy = y - p.y, dz = q.z - p.z, d = Math.hypot(dx, dy, dz);
      if (d < 0.5) { e += w; continue; }
      if ((world.sightPath || world.freePath)(eye, [dx / d, dy / d, dz / d], d) < d - 1) { shut++; continue; }   // a wall, or a fence one cannot see through
      if (smoked(cores, p.x, p.y, p.z, q.x, y, q.z)) continue;
      e += w * (F ? Math.exp(-F.depth(eye, [q.x, y, q.z])) : 1);
      if (quick && e >= SEE.keep * 2) break;
    }
    return e * (crouch ? 0.75 : 1);
  }
  // a sound the bot heard at (x, y, z): it turns that way and may go to see. err: how far off its guess may be
  function hearAt(p, x, y, z, err, now, id) {
    const b = p.bot; if (b.target || (b.heard && now - b.heard.at < 400)) return;
    b.heard = { id, x: x + gauss() * err * 0.6, y, z: z + gauss() * err * 0.6, at: now };
  }
  // a shot, a launcher's thump or a blast at (x, y, z), heard to r metres by the bots not on the side of src
  function noise(src, x, y, z, r) {
    const now = g.now();
    for (const p of g.players.values()) {
      if (!p.bot || !p.alive || p === src || (src && g.spares(p, src))) continue;
      const d = Math.hypot(x - p.x, z - p.z); if (d > r) continue;
      hearAt(p, x, y, z, d * SEE.hearErr, now, src && src.id);
    }
  }
  const b0 = p => levels[p.bot.guard ? GUARD.level[p.bot.level] : p.bot.level] || levels.normal;   // the guard of the fortress: a level sharper
  const safeReload = (p, now) => { const W = g.WEAPONS[p.wep]; if (W && g.reload && p.reloadDone <= now && p.mag[p.wep] < W.mag * 0.4 && spare(p, p.wep) > 0) g.reload(p, p.wep, now); };

  // ---- the fire ladders and the roofs ----
  // world.ladders comes from ladders.js (server/world.mjs).
  // The flat roofs only, in cells of 64 m, each with the house behind its top (the roof a bot walks on)
  let LADS = null, ladSrc = null; const NO_LADDERS = [];
  function ladders() {
    const src = (typeof world.ladders === 'function' ? world.ladders() : world.ladders) || NO_LADDERS;
    if (src !== ladSrc || (LADS && src && LADS.n !== src.length)) { ladSrc = src; LADS = null; }
    if (LADS) return LADS;
    const grid = new Map();
    for (const L of src) {
      if (L.pitched || !(L.wt - L.g > 5)) continue;
      const bld = world.buildingAt(L.x - L.nx * 1.2, L.z - L.nz * 1.2); if (!bld) continue;
      const k = (Math.floor(L.x / 64) + 2000) * 4096 + Math.floor(L.z / 64) + 2000; let l = grid.get(k); if (!l) grid.set(k, l = []);
      l.push({ L, bld });
    }
    // the stairs of the hollow houses up to a window (world.stairPosts): the same, their L a path to walk (stairStep)
    for (const e of (world.stairPosts && world.stairPosts()) || []) { const k = (Math.floor(e.L.x / 64) + 2000) * 4096 + Math.floor(e.L.z / 64) + 2000; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(e); }
    LADS = { grid, n: src.length }; return LADS;
  }
  const foot = L => [L.x + L.nx * 1.3, L.z + L.nz * 1.3];   // where the bot stands to take hold of the ladder
  const topIn = L => L.stairs ? [L.spot.x, L.spot.z] : [L.x - L.nx * 0.9, L.z - L.nz * 0.9];   // where it steps onto the roof over the parapet (up the stairs: the window)
  const inside = (x, z, bld) => world.buildingAt(x, z) === bld;
  const onRoof = (x, z, bld) => inside(x, z, bld) && inside(x + 0.7, z, bld) && inside(x - 0.7, z, bld) && inside(x, z + 0.7, bld) && inside(x, z - 0.7, bld);
  // a ladder for a marksman out of the fight: not in an event, not too soon after the last, by the role's liking; the
  // nearest free flat roof within 170 m whose foot is in the field
  function pickLadder(p, now) {
    const b = p.bot, Lv = b0(p);
    if (now < (b.ladCool || 0) || g.storm || g.siege || g.holy || g.cargo || g.dome) return null;
    if (Math.random() >= (ROOF_ROLE[b.role] || 0) * Lv.roof) return null;
    const LS = ladders(); if (!LS) return null;
    const busy = new Set(); for (const q of g.players.values()) if (q !== p && q.bot && q.bot.lad) busy.add(q.bot.lad.bld);
    let best = null, bs = 1e9; const i0 = Math.floor(p.x / 64), j0 = Math.floor(p.z / 64);
    for (let i = i0 - 3; i <= i0 + 3; i++) for (let j = j0 - 3; j <= j0 + 3; j++) for (const e of LS.grid.get((i + 2000) * 4096 + j + 2000) || []) {
      const [fx, fz] = foot(e.L), d = Math.hypot(fx - p.x, fz - p.z), s = d * rnd(0.7, 1.3);
      if (d > 170 || s >= bs || busy.has(e.bld) || !inArea(fx, fz) || !world.walkable(fx, fz)) continue;
      bs = s; best = e;
    }
    return best ? { L: best.L, bld: best.bld, ph: 'go', at: now } : null;
  }
  // the rungs and the parapet: up at the climbing speed facing the wall, over the parapet onto the roof (and back), down
  // again; the page shows the climb by the body's place on the ladder (src/buildings/ladders.js ladderOn). The feet
  function climbStep(p, dt, now) {
    if (p.bot.lad.L.stairs) return stairStep(p, dt, now);
    const b = p.bot, c = b.lad, L = c.L, sx = L.x + L.nx * CLIMB.stand, sz = L.z + L.nz * CLIMB.stand, [rx, rz] = topIn(L), hand = L.wt - 1.0;
    b.crouch = false; b.moving = true;
    if (c.ph === 'up') {
      p.x = sx; p.z = sz; p.yaw = Math.atan2(L.nx, L.nz);   // facing the wall
      c.feet = Math.min(hand, c.feet + CLIMB.up * dt);
      if (c.feet >= hand) { c.ph = 'over'; c.t = 0; }
    } else if (c.ph === 'over' || c.ph === 'back') {
      c.t = Math.min(1, c.t + dt / CLIMB.over); const u = c.ph === 'over' ? c.t : 1 - c.t, top = Math.max(L.wt, L.yr) + 0.1;
      p.x = sx + (rx - sx) * u; p.z = sz + (rz - sz) * u;
      c.feet = u < 0.5 ? hand + (top - hand) * u * 2 : top + (L.yr - top) * (u - 0.5) * 2;
      if (c.t >= 1) {
        if (c.ph === 'over') { c.ph = 'roof'; c.feet = L.yr; c.until = now + rnd(CLIMB.hold[0], CLIMB.hold[1]); c.spot = null; c.leave = 0; }
        else c.ph = 'down';
      }
    } else if (c.ph === 'down') {
      p.x = sx; p.z = sz; p.yaw = Math.atan2(L.nx, L.nz);
      c.feet = Math.max(L.g, c.feet - CLIMB.down * dt);
      if (c.feet <= L.g) { const [fx, fz] = foot(L); p.x = fx; p.z = fz; b.lad = null; b.ladCool = now + rnd(CLIMB.cool[0], CLIMB.cool[1]); b.path = null; return L.g; }
    }
    return c.feet;
  }
  // up the stairs of a house to its window (world.stairPosts), at a walk along the path through the door, the flights
  // and the landings; down it again the same way
  function stairStep(p, dt, now) {
    const b = p.bot, c = b.lad, L = c.L, P = L.path; b.crouch = false; b.moving = true;
    if (c.ph === 'back' || c.ph === 'over') { c.ph = c.ph === 'back' ? 'down' : 'up'; c.i = c.ph === 'down' ? P.length - 1 : 0; c.t = 0; }
    if (c.i == null) { c.i = 0; c.t = 0; }
    const dir = c.ph === 'down' ? -1 : 1; let step = (dir > 0 ? STAIR.up : STAIR.down) * dt;
    while (step > 0 && P[c.i + dir]) { const A = P[c.i], B = P[c.i + dir], len = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) || 1e-3, rem = (1 - c.t) * len; if (step < rem) { c.t += step / len; step = 0; } else { step -= rem; c.i += dir; c.t = 0; } }
    const A = P[c.i], B = P[c.i + dir] || A, t = c.t;
    p.x = A[0] + (B[0] - A[0]) * t; p.z = A[1] + (B[1] - A[1]) * t; c.feet = A[2] + (B[2] - A[2]) * t;
    if (B !== A) p.yaw = Math.atan2(-(B[0] - A[0]), -(B[1] - A[1]));
    if (!P[c.i + dir]) {
      if (dir > 0) { c.ph = 'roof'; c.feet = L.yr; c.until = now + rnd(CLIMB.hold[0], CLIMB.hold[1]); c.spot = null; c.leave = 0; }
      else { b.lad = null; b.ladCool = now + rnd(CLIMB.cool[0], CLIMB.cool[1]); b.path = null; return L.g; }
    }
    return c.feet;
  }
  // a place by the edge of the roof (1.2–3 m in from it), looking out over the field — the best of a few tries; up the
  // stairs, the window
  function roofSpot(p, c) {
    if (c.L.stairs) return c.L.spot;
    const L = c.L, a = cur || g.area, bld = c.bld, [rx, rz] = topIn(L); let best = null, bs = -1e9;
    const lx = p.bot.lastSeen ? p.bot.lastSeen.x : a.cx, lz = p.bot.lastSeen ? p.bot.lastSeen.z : a.cz;   // the side to watch: where the fight was, else the middle of the field
    for (let k = 0; k < 40; k++) {
      const ang = rnd(0, 6.283), r = rnd(2, 32), x = rx + Math.cos(ang) * r, z = rz + Math.sin(ang) * r;
      if (!onRoof(x, z, bld)) continue;
      let edge = -1, ed = 1e9;
      for (let i = 0; i < 8; i++) { const ea = i * 0.7854; for (let s = 1; s <= 6; s += 0.5) if (!inside(x + Math.cos(ea) * s, z + Math.sin(ea) * s, bld)) { if (s < ed) { ed = s; edge = ea; } break; } }
      if (edge < 0 || ed < 1.2 || ed > 3) continue;
      const ox = Math.cos(edge), oz = Math.sin(edge), tx = lx - x, tz = lz - z, tl = Math.hypot(tx, tz) || 1, s = (ox * tx + oz * tz) / tl + Math.random() * 0.4;
      if (s > bs) { bs = s; best = { x, z, yaw: Math.atan2(-ox, -oz) }; }
    }
    return best || { x: rx, z: rz, yaw: Math.atan2(L.nx, L.nz) + Math.PI };
  }
  // the way out from under a car that comes at the bot: [x, z] (unit, across the car's way), or null
  function carDodge(p, b, L, now) {
    if (!g.carsBy || p.drive || p.ride) return null;
    let best = null, bt = 1e9;
    for (const c of g.carsBy(p)) {
      if (!c.v && !c.vl) continue;
      const [vx, vz] = carVel(c), sp = Math.hypot(vx, vz), honk = now - (c.hornAt || -1e9) < 1500 || !!c.hornOn && now - c.hornOn < 6000; if (sp < DODGE.minV) continue;
      const dx = p.x - c.x, dz = p.z - c.z, along = (dx * vx + dz * vz) / sp, S = CAR_SPEC[c.kind], front = along - S.x1;
      if (along < -S.x1 || front > (honk ? DODGE.horn : DODGE.far) || Math.abs(p.y - (p.eye || 1.7) - c.y) > 2.5) continue;
      const t = Math.max(0, front) / sp, off = (dx * -vz + dz * vx) / sp; if (t > (honk ? DODGE.tHorn : DODGE.t) || Math.abs(off) > S.hw + DODGE.wide || t >= bt) continue;   // off: how far beside its middle line, to the right of its way
      // noticed once for each time it comes: who has missed it stands there till the horn
      const k1 = Math.min(along, S.x1) / sp; if (!lineFree(c.x + vx * k1, c.z + vz * k1, p.x, p.z)) continue;   // a house or a fence stands between them
      let w = b.carW; if (!w || w.id !== c.id || now - w.at > 2500) w = b.carW = { id: c.id, t0: now, miss: Math.random() < (DODGE.miss[b.level] ?? 0.25), react: L.react * DODGE.slow * 1000 * rnd(0.7, 1.3), side: 0 };
      w.at = now; if (!honk && (w.miss || now - w.t0 < w.react)) continue;
      if (!w.side) {   // to the nearer edge of its way; a wall there — the other one
        const s = Math.abs(off) > 0.25 ? Math.sign(off) : Math.random() < 0.5 ? 1 : -1, open = k => lineFree(p.x, p.z, p.x - vz / sp * 2.6 * k, p.z + vx / sp * 2.6 * k); w.side = open(s) || !open(-s) ? s : -s;
      }
      bt = t; best = [-vz / sp * w.side, vx / sp * w.side];
    }
    return best;
  }
  // a step on the roof: kept 0.7 m in from its edge where it can be, else anywhere on the roof (by the ladder's top)
  function roofWalk(p, hx, hz, v, dt) {
    const b = p.bot, bld = b.lad.bld, want = Math.atan2(hz - p.z, hx - p.x), d = Math.hypot(hx - p.x, hz - p.z);
    if (d < 0.2) { b.moving = false; return; }
    const st = Math.min(v * dt, d);
    for (const ok of [onRoof, inside]) for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const a = want + off, nx = p.x + Math.cos(a) * st, nz = p.z + Math.sin(a) * st;
      if (ok(nx, nz, bld)) { p.x = nx; p.z = nz; b.moving = true; return; }
    }
    b.moving = false;
  }

  // ---- the grenade launcher (the RG-6 of WEAPONS) ----
  const GLW = () => g.WEAPONS.findIndex(W => W.launcher);
  const glRounds = p => { const w = GLW(); return w < 0 ? 0 : p.mag[w] + spare(p, w); };
  // where a round fired from p's eye along u strikes, by the server's own flight (physics.mjs stepNade with the round's
  // gravity and air, game.mjs launch): the point, or null if it flies past maxD first
  function glStrike(p, u, maxD) {
    const n = { p: [p.x + u[0] * 0.6, p.y + u[1] * 0.6, p.z + u[2] * 0.6], v: [u[0] * GL.speed, u[1] * GL.speed, u[2] * GL.speed], drag: GL.drag, impact: true };
    for (let t = 0; t < GL.maxMs; t += NADE_STEP * 1000) {
      world.stepNade(n, NADE_STEP, GL.g, null);
      if (n.touch || n.wet) return n.p;
      if (Math.hypot(n.p[0] - p.x, n.p[2] - p.z) > maxD) return null;
    }
    return null;
  }
  // the aim that lands the round nearest (tx, ty, tz): straight at it in the turn, the lift swept from a flat shot up
  // (the flat one taken when it lands close; a higher one clears a low wall or a parapet, or strikes its top beside
  // him), then refined. A true lob over a house is out of the round's reach: at 76 m/s it would self-destruct in the
  // air. null if none comes within the blast's reach of him, or the best would go off too near the bot itself
  function glAim(p, tx, ty, tz) {
    const dx = tx - p.x, dz = tz - p.z, dh = Math.hypot(dx, dz) || 1, ux = dx / dh, uz = dz / dh, maxD = dh + 25;
    let best = null, be = 1e9;
    const tryAt = a => {
      const u = [ux * Math.cos(a), Math.sin(a), uz * Math.cos(a)], s = glStrike(p, u, maxD); if (!s) return;
      if (Math.hypot(s[0] - p.x, s[1] - p.y, s[2] - p.z) < GL.radius + 4) return;   // not into the bot's own blast (nor a dud at the muzzle)
      const e = Math.hypot(s[0] - tx, (s[1] - ty) * 0.7, s[2] - tz); if (e < be) { be = e; best = a; }
    };
    for (let a = -0.2; a <= 1.25; a += 0.06) { tryAt(a); if (be < 1.2) break; }
    for (const h of [0.03, 0.015]) { const c = best; if (c != null) { tryAt(c - h); tryAt(c + h); } }
    return best == null || be > GL.radius * 0.6 ? null : { a: best, ux, uz, e: be, at: g.now(), tx, tz, px: p.x, py: p.y, pz: p.z };
  }
  // the launcher picked up for a reason (b.gl: { pt or id, shots, until }): raise it, aim it, fire; true while it is busy
  // with it (the guns wait)
  function glFire(p, tx, ty, tz, now, L) {
    const b = p.bot, w = GLW(), G = b.gl;
    if (w < 0 || now > G.until || G.shots <= 0 || glRounds(p) <= 0) { glDone(p, now); return false; }
    if (p.wep !== w) { if (!p.loadout.includes(w)) g.equip(p, w); p.wep = w; b.switchAt = now + 650; }
    const S0 = G.sol;   // a flat shot is touchy: aimed anew when the target or the bot's own eye has moved
    if (!S0 || Math.hypot(S0.tx - tx, S0.tz - tz) > 1.5 || Math.hypot(S0.px - p.x, S0.pz - p.z) > 0.4 || Math.abs(S0.py - p.y) > 0.1 || now - S0.at > 1500) { G.sol = glAim(p, tx, ty, tz); if (!G.sol) { glDone(p, now); return false; } }
    if (now < b.switchAt || now < b.nextShot || (p.reloadDone > now && !(byRound(p.wep) && p.mag[p.wep] > 1))) return true;   // a tube half filled is broken off for an enemy (game.mjs shoot)
    if (p.mag[w] <= 0) { g.reload && g.reload(p, w, now); G.until = Math.max(G.until, now + 4500); return true; }
    // the lift is set by the sight's ladder, steadier than the turn
    const s = G.sol, a = s.a + gauss() * L.sigma * 0.8, yw = gauss() * L.sigma * 1.5, cy = Math.cos(yw), sy = Math.sin(yw);
    const hx = s.ux * cy - s.uz * sy, hz = s.ux * sy + s.uz * cy;
    g.shoot(p, w, [[hx * Math.cos(a), Math.sin(a), hz * Math.cos(a)]], 0);
    G.shots--; b.nextShot = now + g.WEAPONS[w].gapMs * 2.5 + rnd(0, 400);
    return true;
  }
  const glDone = (p, now) => { const b = p.bot; b.gl = null; b.glAt = now + rnd(9000, 16000); b.switchAt = Math.min(b.switchAt, now); };
  // should the bot take the launcher to q? Up on a roof or a window, in a bunch, sitting still, or hardly to be seen
  // (behind the leaves, half behind a wall) — a few times a minute at most, by the level's will
  function glWant(p, q, dist, now, L) {
    const b = p.bot;
    if (!L.gl || b.gl || now < (b.glAt || 0) || now < (b.glCheck || 0) || dist < 24 || dist > 160 || glRounds(p) <= 0) return false;
    b.glCheck = now + 1200;
    const up = (q.y - (q.eye || 1.7)) - world.ground(q.x, q.z, q.y - (q.eye || 1.7)) > 2.5;
    let cluster = 0; for (const r of g.players.values()) if (r !== p && r.alive && !g.spares(p, r) && Math.hypot(r.x - q.x, r.z - q.z) < 6) cluster++;
    const cs = b.camp, still = cs && cs.id === q.id && now - cs.at > 3000 && Math.hypot(q.x - cs.x, q.z - cs.z) < 1.5;
    const ch = L.gl * (up ? 0.6 : cluster >= 2 ? 0.55 : still ? 0.4 : (b.tExpo ?? 1) < 0.45 ? 0.3 : 0.03);
    if (Math.random() >= ch) return false;
    b.gl = { id: q.id, shots: 1 + Math.floor(Math.random() * 3), until: now + 7000 };
    return true;
  }
  // the place to aim the launcher at a body: its feet (the blast), a little up so the round does not dig in short
  const feetOf = q => q.y - (q.eye || 1.7) + 0.3;

  // An event can end (or a bot can leave its area) between looks. Drop the pursuit
  // immediately, including routes, sounds and delayed attacks at a remembered position.
  function sparedNow(p, id) {
    if (!id) return false;
    const q = g.players.get(id);
    return !q || g.spares(p, q);
  }
  function forgetSpared(p, b) {
    if (sparedNow(p, b.target)) { b.aware.delete(b.target); b.target = 0; b.look = 0; b.cover = null; }
    if (b.path && sparedNow(p, b.pathTarget)) b.path = null;
    if (b.lastSeen && sparedNow(p, b.lastSeen.id)) b.lastSeen = null;
    if (b.gl && sparedNow(p, b.gl.id)) b.gl = null;
    if (b.heard && sparedNow(p, b.heard.id)) b.heard = null;
    if (b.suspect && sparedNow(p, b.suspect.id)) b.suspect = null;
    if (b.hurtFrom && sparedNow(p, b.hurtFrom.id)) b.hurtFrom = null;
    if (b.alert && sparedNow(p, b.alert.id)) { b.alert = null; b.alertCover = null; }
  }

  // the point of the route is passed: within 3 m of it, but the corner is cut only where the way to the next one is free
  function reached(p, b, at) {
    const d = Math.hypot(at[0] - p.x, at[1] - p.z), next = b.path[b.pi + 1]; if (d >= 3) return false;
    if (d < 0.5) return true;
    return next ? lineFree(p.x, p.z, next[0], next[1], true) : !b.lad && !(b.goal && b.goal[3] && b.goal[3].yaw !== undefined);   // a guard stands on his very post
  }
  // the post of a bot of the garrison: they spread round the garden
  function siegePost(p) { const a = (p.id * 2.399) % 6.283, r = 9 + (p.id % 4) * 5; return [SIEGE.altar.x + Math.cos(a) * r, SIEGE.altar.z + Math.sin(a) * r]; }

  function think(p, dt) {
    const b = p.bot, L = b0(p), now = g.now();
    cur = areaFor(p);   // the bot's own field: the city, the hill of the race, an arena
    if (!p.alive) {   // back to the game after the respawn time, the favourite gun in hand again
      b.lad = null; b.gl = null;
      if (g.storm || g.siege) return;   // the storm and the siege do not respawn: the fallen wait out the event
      if (!g.roundOver() && now - p.diedAt >= g.R.respawnMs + b.respawnExtra + (b.guard ? GUARD.backMs : 0)) { g.spawn(p); b.target = 0; b.rest = null; b.goal = null; b.path = null; b.cover = null; b.lastSeen = null; b.alert = null; b.heard = null; b.suspect = null; b.aware.clear(); b.unseen.clear(); g.equip(p, b.role); p.wep = b.role; b.switchAt = now + 400; b.lastHp = p.hp; b.respawnExtra = rnd(0, 2500); }
      return;
    }
    if (g.roundOver()) return;
    const was = [p.x, p.z]; b.walked = false;
    forgetSpared(p, b);
    const lad = b.lad && b.lad.ph !== 'go' ? b.lad : null, roof = lad && lad.ph === 'roof';
    if (b.kx || b.kz) {   // the blast knockback (explode in game.mjs): a decaying slide away from the explosion, over the bot's own walk
      const nx = p.x + b.kx * dt, nz = p.z + b.kz * dt;
      if (!lad && world.walkable(nx, nz) && stepFree(p.x, p.z, nx, nz) && inArea(nx, nz) && !(g.carAt && g.carAt(nx, nz, p))) { p.x = nx; p.z = nz; } else if (roof && inside(nx, nz, lad.bld)) { p.x = nx; p.z = nz; } else { b.kx = b.kz = 0; }
      const kd = Math.exp(-5 * dt); b.kx *= kd; b.kz *= kd;
      if (Math.hypot(b.kx, b.kz) < 0.05) b.kx = b.kz = 0;
    }
    const fz = lad && !roof ? null : fireAt(p);
    if (fz) {   // napalm underfoot: run out of the fire before anything else — the fight waits. Away from the heart of
      // the burning cells round the feet; standing right on it, away from the burst; on the burst itself, anywhere
      let dx = p.x - fz.x, dz = p.z - fz.z;
      if (Math.hypot(dx, dz) < 0.3) { dx = p.x - fz.zone.x; dz = p.z - fz.zone.z; }
      if (Math.hypot(dx, dz) < 0.3) { const a = Math.random() * 6.283; dx = Math.cos(a); dz = Math.sin(a); }
      const d = Math.hypot(dx, dz);
      if (roof) { roofWalk(p, p.x + dx / d * 12, p.z + dz / d * 12, SPD.retreat, dt); lad.leave = lad.leave || now; }   // on a roof: away over it, and down the ladder after
      else walk(p, p.x + dx / d * 12, p.z + dz / d * 12, SPD.retreat, dt);
      p.yaw = Math.atan2(-dx / d, -dz / d);
      b.path = null; b.cover = null; b.target = 0;
      if (roof) p.y = lad.L.yr + p.eye;
      return;
    }
    b.dodge = lad ? null : carDodge(p, b, L, now); b.stepped = false;
    // the storm outside the safe circle: run in before anything else — the fight waits (the «Шторм» event, storm.mjs)
    const sz = g.storm;
    const stormRun = !!sz && !lad && Math.hypot(p.x - sz.x, p.z - sz.z) > sz.r * 0.9;
    if (stormRun) { b.target = 0; b.cover = null; b.alertCover = null; b.crouch = false; b.gl = null; if (b.lad) b.lad = null; }
    // a hit taken: remember the moment (the dodge hop comes sooner), snap the strafe the other way, and turn on an
    // attacker we cannot see — hurtFrom is written by the game when the blow lands (hurt in game.mjs)
    if (b.lastHp == null) b.lastHp = p.hp;   // make() runs before the first spawn (hp 0): take the real hp on the first think
    if (p.hp < b.lastHp) {
      b.hurtAt = now; b.strafe = -b.strafe;
      if (b.hurtFrom && b.hurtFrom.id !== b.target && now - b.hurtFrom.at < 600) b.alert = { id: b.hurtFrom.id, x: b.hurtFrom.x, z: b.hurtFrom.z, at: now };
    }
    b.lastHp = p.hp;
    // look round (not every tick): each enemy is taken in by how much of him shows, where the bot looks, how he moves,
    // the light (SEE); the nearest noticed one is the target. Where a known one was last seen is kept to chase him round
    // a corner; a half-noticed one is looked at (suspect), running feet close by are heard
    if (!stormRun && (b.look -= dt) <= 0) {   // the storm run ignores the fight: the circle first
      const ldt = Math.min(1, 0.25 - b.look); b.look = 0.25;
      const cores = smokeCores(now), lt = light(), sightR = L.sight * (0.6 + 0.4 * lt), fx = -Math.sin(p.yaw), fzz = -Math.cos(p.yaw);
      let best = 0, bd = 1e9, markedAt = null, sus = null, sa = 0, bestE = 1;
      for (const q of g.players.values()) {
        if (q === p || !q.alive || g.spares(p, q) || now <= q.protectUntil) { b.aware.delete(q.id); continue; }   // also skip other bots outside event fights
        const dx = q.x - p.x, dz = q.z - p.z, dh = Math.hypot(dx, dz), d = Math.hypot(dx, q.y - p.y, dz);
        let aw = b.aware.get(q.id) || 0;
        if (q.id === b.target && aw < 1) aw = 1;   // a target in hand (a fight already on) is known
        const marked = q.markUntil > now;   // the cargo carrier is marked for everyone: the position is known even through walls
        if (marked && dh < L.sight * 1.8) markedAt = { id: q.id, x: q.x, y: q.y, z: q.z, at: now };
        const known = aw >= 1, flash = now - (q.lastShot || 0) < SEE.flashMs, sp = speedOf(q, now), lamp = lt < 0.8 && !!(q.flags & F_LIGHT), sight = lamp ? L.sight : sightR;   // lamp: his flashlight is on in the dark, it hides him no more
        let view = 1;
        if (dh > 1.5) { const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fzz) / dh))); view = a < SEE.fov ? 1 : a < SEE.side ? SEE.sideK * (sp > 3 || flash ? 2.5 : 1) : 0; }
        if (!known && b.target !== q.id && ((dh < SEE.stepWalk && sp > 1) || (dh < SEE.stepRun && sp > 7))) hearAt(p, q.x, q.y, q.z, dh * 0.1, now, q.id);   // steps close by
        let e = 0;
        const hid = !known && b.unseen.get(q.id) > now;   // wholly behind a wall a moment ago, and not close
        if (!hid && d < (known ? sight * 1.3 : flash ? sight * 1.6 : sight) && (known || view > 0)) { e = exposure(p, q, cores, known); if (!e && !known && d > SEE.near) b.unseen.set(q.id, now + rnd(0.6, 1) * SEE.unseen); }
        if (e > 0.02) {
          let rate = L.notice * (known ? 3 : 1) / (SEE.base + SEE.perM * d) * e * (known ? 1 : view);
          rate *= sp > 7 ? 1.5 : sp > 3 ? 1.2 : sp > 0.6 ? 0.9 : 0.55;   // a still body is hard to pick out, a running one jumps to the eye
          rate *= flash ? 3 : lamp ? 1.3 : 0.35 + 0.65 * lt;   // the dark hides, a muzzle flash does not
          if (!known && Math.atan2(q.y - p.y, Math.max(1, dh)) > SEE.up) rate *= SEE.upK;   // up on a roof or in a window: seldom looked at
          aw = Math.min(1.6, aw + rate * ldt);
        } else aw = Math.max(0, aw - SEE.forget * ldt);
        if (aw > 0) b.aware.set(q.id, aw); else b.aware.delete(q.id);
        if (aw >= 1 && e >= SEE.keep) {
          const dd = d * (q.id === b.target ? 0.8 : 1) * (marked ? 0.5 : 1);   // the one in hand is kept a little longer; the mark doubles the priority
          if (dd < bd) { bd = dd; best = q.id; bestE = e; }
        } else if (aw > 0.25 && e > 0.02 && aw > sa) { sa = aw; sus = { id: q.id, x: q.x, y: q.y, z: q.z, at: now }; }
      }
      if (markedAt) b.lastSeen = markedAt;   // the mark tells where the carrier is: chase it round the corners
      if (sus) b.suspect = sus;
      b.tExpo = bestE;
      if (best !== b.target) { b.target = best; if (best) { if (b.guard) alarm(p, g.players.get(best), now); b.react = now + L.react * 1000 * rnd(0.7, 1.3) * (b.alert && now - b.alert.at < 2200 ? 0.5 : 1); b.heard = null; b.suspect = null; } }   // an alerted bot snaps round quicker
    }
    let q = b.target && g.players.get(b.target);
    if (q && !q.alive) { b.target = 0; q = null; }
    const engaged = !!(q && b.target) && !(lad && !roof);   // on the rungs: no fight
    if (engaged || (b.alert && now - b.alert.at < 2200)) b.threatAt = now;
    if (engaged && b.lad && b.lad.ph === 'go') b.lad = null;   // the fight first: the roof another time
    let aimYaw = p.yaw, aimPitch = 0, dist = 0;
    // the aim at the target: the turn, and the barrel above it by the bullet's drop (the launcher: its own lift)
    const aimAt = () => {
      const dx = q.x - p.x, dz = q.z - p.z; dist = Math.hypot(dx, dz);
      b.lastSeen = { id: q.id, x: q.x, y: q.y, z: q.z, at: now };
      const W = g.WEAPONS[p.wep] || {};
      aimYaw = Math.atan2(-dx, -dz);
      aimPitch = b.gl && b.gl.sol && W.launcher ? b.gl.sol.a : Math.atan2((q.y - 0.4) - p.y + bulletDrop(dist, W.vel || 560, W.drag || 0), dist);
      if (!b.gl) selectWeapon(p, dist, now);
    };
    if (lad && !roof) {   // on the rungs or going over the parapet: nothing else
      // (handled with the feet below)
    } else if (stormRun) {   // the sprint into the circle: the route is chained (A* reaches ~600 m), the walk slips round the houses
      const dx = sz.x - p.x, dz = sz.z - p.z, d = Math.hypot(dx, dz) || 1;
      const gx = sz.x - dx / d * sz.r * 0.5, gz = sz.z - dz / d * sz.r * 0.5;   // the goal: well inside, on our side of the middle
      // a new route every 2.5 s, or when the last one is walked; a failed one is tried again in 2.5 s too (meanwhile the
      // walk goes straight at the goal). It was tried again every tick: a goal past a lake or the river, a full search
      // each time, and the shared slot taken from the other bots
      const fresh = now - (b.stormRouteAt || 0) > 2500;
      if ((b.path ? b.pi >= b.path.length || fresh : fresh) && now - lastRoute >= 45) {
        lastRoute = now; b.stormRouteAt = now; b.pi = 0;
        const far = d > 600, tx = far ? p.x + dx / d * 500 : gx, tz = far ? p.z + dz / d * 500 : gz;
        b.path = route(p.x, p.z, tx, tz); b.pathTarget = 0; b.goal = null;
      }
      const nx = b.path && b.path[b.pi];
      const hx = nx ? nx[0] : gx, hz = nx ? nx[1] : gz;
      walk(p, hx, hz, SPD.sprint, dt);
      if (nx && Math.hypot(nx[0] - p.x, nx[1] - p.z) < 3) b.pi++;
      aimYaw = Math.atan2(-(hx - p.x), -(hz - p.z)); aimPitch = 0;
      safeReload(p, now);
    } else if (roof) {   // holding a roof: by its edge crouched, looking out; up to shoot, down in the pauses; then down again
      const [rx, rz] = topIn(lad.L);
      if (!lad.leave && (now > lad.until || p.hp < 40 * g.R.hp / 100 || lowAmmo(p) || g.storm || g.siege || g.holy || g.cargo)) lad.leave = now;
      if (!lad.spot) lad.spot = roofSpot(p, lad);
      if (engaged) {
        aimAt();
        if (p.hp < 40 * g.R.hp / 100 && !lad.leave) lad.leave = now;
        if (lad.leave) roofWalk(p, rx, rz, SPD.strafe, dt); else b.moving = false;
        b.crouch = !lad.leave && (now < b.react || now < b.pauseUntil || p.reloadDone > now || now < b.switchAt);   // up over the parapet to fire, down behind it between the bursts
      } else {
        safeReload(p, now);
        const tx = lad.leave ? rx : lad.spot.x, tz = lad.leave ? rz : lad.spot.z, far = Math.hypot(tx - p.x, tz - p.z);
        roofWalk(p, tx, tz, lad.leave ? SPD.strafe : SPD.crouch * 1.6, dt);
        b.crouch = !lad.leave;
        if (b.alert && now - b.alert.at < 2200) aimYaw = Math.atan2(-(b.alert.x - p.x), -(b.alert.z - p.z));
        else if (b.heard && now - b.heard.at < 2500) aimYaw = Math.atan2(-(b.heard.x - p.x), -(b.heard.z - p.z));
        else if (b.suspect && now - b.suspect.at < 1500) aimYaw = Math.atan2(-(b.suspect.x - p.x), -(b.suspect.z - p.z));
        else if (far > 1 && b.moving) aimYaw = Math.atan2(-(tx - p.x), -(tz - p.z));
        else aimYaw = lad.spot.yaw + Math.sin(now / 1900 + p.id) * 0.7;   // the watch: a slow sweep of the sector below
        if (lad.leave && far < 0.6) { lad.ph = 'back'; lad.t = 0; }
      }
    } else if (engaged) {
      b.path = null;   // after the fight a new route from the new place (the cover is kept while we fall back to it)
      aimAt();
      const dx = q.x - p.x, dz = q.z - p.z;
      // fall back to cover when hurt, or when a slow gun is reloading with the enemy close: duck behind a wall, crouch,
      // reload and heal, then come back out. With no cover nearby it is the old straight retreat.
      if (b.retreatUntil < now && ((p.hp < 35 * g.R.hp / 100 && Math.random() < 0.02) || (p.reloadDone > now && dist < 40 && (p.wep === 2 || p.wep === 4)))) {
        b.retreatUntil = now + (p.hp < 35 * g.R.hp / 100 ? 3000 : 2500); b.retreatAt = now; b.cover = findCover(p, q.x, q.z);
        if (p.hp < 35 * g.R.hp / 100) coverSmoke(p, q, dist, now, L);
      }
      if (b.retreatUntil > now) {
        if (b.cover) {
          walk(p, b.cover[0], b.cover[1], SPD.retreat, dt);
          b.crouch = Math.hypot(b.cover[0] - p.x, b.cover[1] - p.z) < 2.5;   // crouched behind the wall
          if (b.crouch) safeReload(p, now);
          if (p.hp >= 55 * g.R.hp / 100 && p.reloadDone <= now && now - b.retreatAt > 1200) b.retreatUntil = now;   // recovered and loaded: peek back out
        } else { walk(p, p.x - dx, p.z - dz, SPD.retreat, dt); b.crouch = false; }
      } else if (b.gl) {   // the launcher up: stand and lob, steady
        b.crouch = false; b.moving = false;
      } else {
        b.cover = null;   // back in the fight: the cover is left behind
        const want = WANT[p.wep] ?? 40, [ox, oz] = pushOff(p, APART.side);   // and step aside from the others that shoot at him from here
        if (dist > want + 8) {   // close in — from an angle when far, so a squad spreads round the target instead of conga-lining into it
          b.crouch = false;
          let hx = q.x, hz = q.z;
          if (dist > want + 22) {
            if ((b.flankT -= dt) <= 0) { b.flankT = rnd(3, 6); b.flankSide = Math.random() < 0.5 ? 1 : -1; const s = ox * -dz + oz * dx; if (Math.abs(s) > 0.2 * dist) b.flankSide = Math.sign(s); }   // round the side the others leave free
            const px = -dz / dist, pz = dx / dist, off = (g.siege ? Math.min(20, dist * 0.3) : Math.min(30, dist * 0.4)) * b.flankSide;
            hx = q.x + px * off; hz = q.z + pz * off;
            if (!lineFree(p.x, p.z, hx, hz) && now - lastRoute >= 45) { lastRoute = now; const r = route(p.x, p.z, hx, hz); if (r && r.length) { hx = r[0][0]; hz = r[0][1]; } }
          }
          const hd = Math.hypot(hx - p.x, hz - p.z) || 1; walk(p, p.x + ((hx - p.x) / hd + ox) * 10, p.z + ((hz - p.z) / hd + oz) * 10, SPD.approach, dt);
        } else if (dist < want - 8) { b.crouch = false; walk(p, p.x - dx / dist * 10 + ox * 10, p.z - dz / dist * 10 + oz * 10, SPD.approach, dt); }
        else {   // at the gun's distance: dance. The sniper and the gunner hold and crouch to steady the aim, the rest juke
          const hold = p.wep === 2 || p.wep === 4;
          b.crouch = hold && dist > (p.wep === 2 ? 45 : 48);
          if ((b.strafeT -= dt) <= 0) { b.strafeT = rnd(0.5, 1.6); b.strafe = -b.strafe; }
          // the footwork mode changes on its own clock: mostly lateral, sometimes a diagonal step in or out, sometimes a
          // brief stop to steady the shot — never the same metronome slide
          if ((b.danceT -= dt) <= 0) {
            b.danceT = rnd(0.45, 1.3);
            const r = Math.random(), inW = p.wep === 1 ? 0.4 : 0.18, outW = p.wep === 2 ? 0.08 : 0.17, stopW = p.wep === 2 ? 0.3 : 0.1;
            b.dance = r < stopW ? 3 : r < stopW + inW ? 1 : r < stopW + inW + outW ? 2 : 0;
          }
          const px = -dz / dist, pz = dx / dist, rx = dx / dist, rz = dz / dist;
          const sf = p.wep === 2 ? 0.35 : p.wep === 4 ? 0.5 : p.wep === 1 ? 1.2 : 1;
          const sv = (b.crouch ? SPD.crouch : SPD.strafe) * sf;
          if (b.dance === 3 && !b.crouch) b.moving = false;   // a planted shot: still, and steadier for it
          else {
            const radial = b.dance === 1 ? 5 : b.dance === 2 ? -5 : 0;
            walk(p, p.x + px * b.strafe * 10 + rx * radial + ox * 12, p.z + pz * b.strafe * 10 + rz * radial + oz * 12, sv, dt);
          }
          // a dodge hop now and then — sooner when just hit, rarely for a planted sniper: the player's own jump, the
          // gravity below brings it down, the page shows the air pose. A crouched gunner stands up into the hop.
          const hopW = (p.wep === 2 ? 0.3 : p.wep === 4 ? 0.6 : 1) * (now - b.hurtAt < 1200 ? 0.04 : 0.012);
          if (!b.vy && dist < 65 && now > b.jumpAt && Math.random() < hopW) { b.crouch = false; b.vy = JUMP_V; b.jumpAt = now + rnd(1800, 3800); }
        }
      }
    } else if (b.retreatUntil > now && b.cover) {   // fallen back behind a wall, the enemy out of sight: stay down there, reload, watch his side
      walk(p, b.cover[0], b.cover[1], SPD.retreat, dt);
      b.crouch = Math.hypot(b.cover[0] - p.x, b.cover[1] - p.z) < 2.5;
      if (b.crouch) safeReload(p, now);
      if (b.lastSeen) aimYaw = Math.atan2(-(b.lastSeen.x - p.x), -(b.lastSeen.z - p.z));
    } else {   // no enemy in sight: turn on an unseen attacker, look at what was heard or half seen, chase the last seen, pick up what is needed, otherwise roam
      b.crouch = false; b.cover = null;
      const ls = b.lastSeen, lsAge = ls ? now - ls.at : 1e9;
      // the launcher over the wall: an enemy just gone behind cover, a lob onto where he was
      if (!b.gl && ls && !ls.heard && lsAge > 600 && lsAge < 3500 && L.gl && now >= (b.glAt || 0) && now >= (b.glCheck || 0) && glRounds(p) > 0) {
        b.glCheck = now + 1200; const d = Math.hypot(ls.x - p.x, ls.z - p.z);
        if (d > 24 && d < 140 && Math.random() < L.gl * 0.4) b.gl = { id: ls.id, pt: [ls.x, ls.y - 1.7 + 0.3, ls.z], shots: 1 + Math.floor(Math.random() * 2), until: now + 6000 };
      }
      if (b.gl && b.gl.pt) {
        const [tx, ty, tz] = b.gl.pt, dh = Math.hypot(tx - p.x, tz - p.z) || 1;
        aimYaw = Math.atan2(-(tx - p.x), -(tz - p.z)); aimPitch = b.gl.sol ? b.gl.sol.a : Math.atan2(ty - p.y, dh); b.moving = false;
        let dyw = aimYaw - p.yaw; dyw = Math.atan2(Math.sin(dyw), Math.cos(dyw));
        if (Math.abs(dyw) < 0.2) glFire(p, tx, ty, tz, now, L); else if (now > b.gl.until) glDone(p, now);
        if (!b.gl) selectWeapon(p, Math.max(30, dh), now);
      } else if (b.alert && now - b.alert.at < 2200) {   // shot from somewhere we cannot see: face it and duck behind the nearest cover
        safeReload(p, now);
        const ax = b.alert.x - p.x, az = b.alert.z - p.z; aimYaw = Math.atan2(-ax, -az);
        if (!b.alertCover) b.alertCover = findCover(p, b.alert.x, b.alert.z);
        if (b.alertCover) { walk(p, b.alertCover[0], b.alertCover[1], SPD.retreat, dt); b.crouch = Math.hypot(b.alertCover[0] - p.x, b.alertCover[1] - p.z) < 2.5; }
        else { const d = Math.hypot(ax, az) || 1; walk(p, p.x + (-az / d) * b.strafe * 10, p.z + (ax / d) * b.strafe * 10, SPD.strafe, dt); }
        aimPitch = 0;
      } else if (b.suspect && now - b.suspect.at < 1500) {   // something half seen: stop and look at it
        safeReload(p, now);
        const s = b.suspect; aimYaw = Math.atan2(-(s.x - p.x), -(s.z - p.z)); aimPitch = Math.atan2(s.y - 0.5 - p.y, Math.max(1, Math.hypot(s.x - p.x, s.z - p.z))) * 0.7; b.moving = false;
        if (b.lad && b.lad.ph === 'go') b.lad = null;
      } else if (b.heard && now - b.heard.at < 1600) {   // a shot or steps heard: turn that way and listen; then perhaps go and see
        safeReload(p, now);
        const h = b.heard; aimYaw = Math.atan2(-(h.x - p.x), -(h.z - p.z)); aimPitch = 0; b.moving = false;
        if (!h.gone) {   // the guess may fall in a house or a closed yard: the nearest open ground towards the bot (a route into a yard no one reaches searches the whole field)
          h.gone = true; const d = Math.hypot(h.x - p.x, h.z - p.z);
          if (d < 130 && Math.random() < (b.role === 2 ? 0.25 : 0.5) && (!ls || lsAge > 6000) && now - (b.investAt || 0) > 8000) {
            let gx = h.x, gz = h.z; for (let k = 0; k < 12 && !(world.walkable(gx, gz) && inArea(gx, gz)); k++) { gx += (p.x - h.x) / d * 3; gz += (p.z - h.z) / d * 3; }
            const going = fellows(p).filter(q => q.bot.lastSeen && q.bot.lastSeen.heard && now - q.bot.lastSeen.at < 6000 && Math.hypot(q.bot.lastSeen.x - gx, q.bot.lastSeen.z - gz) < APART.spot).length;   // a couple go and see, not all who heard it
            if ((g.siege || going < APART.hear) && world.walkable(gx, gz) && inArea(gx, gz)) { b.investAt = now; b.lastSeen = { id: h.id, x: gx, y: h.y, z: gz, at: now, heard: true }; b.path = null; if (b.lad && b.lad.ph === 'go') b.lad = null; }
          }
        }
      } else {
        safeReload(p, now);
        b.alertCover = null;
        const hl = g.holy, sg = g.siege;
        if (hl && now - (b.holyAt || 0) > 4000) { b.holyAt = now; b.path = null; }   // the race: rethink the point every few seconds (it may have changed hands)
        // the siege: the hold of the altar calls the garrison to it and lets it go again. The bot plans anew at its turn and
        // walks on along the old route till then; the attackers' goal is the altar all the time
        if (sg && p.siege === 'd' && b.siegeHold !== sg.prog > 0.12) { b.siegeHold = sg.prog > 0.12; b.wpAt = -1e9; }
        const post = sg && p.siege === 'd' && !b.siegeHold ? siegePost(p) : null, atPost = !!post && Math.hypot(post[0] - p.x, post[1] - p.z) < 4;
        if (b.lad) {   // on the way to a ladder: at its foot, take hold; too long on the way, give it up
          const [fx, fz] = foot(b.lad.L);
          if (Math.hypot(fx - p.x, fz - p.z) < 1.1) { b.lad.ph = 'up'; b.lad.feet = Math.max(b.lad.L.g, p.y - (p.eye || 1.7)); b.path = null; }
          else if (now - b.lad.at > 60000) b.lad = null;
        }
        // it has come to the place it set out for: a stop there, unless something is on
        const event = !!(g.storm || sg || hl || (g.nearCargo && g.nearCargo(p)));
        const short = b.path && b.pi >= b.path.length && b.goal && Math.hypot(b.goal[0] - p.x, b.goal[1] - p.z) > 16;   // the search was cut short of the place: on to it from here
        if (short && b.goal[3] && !b.lad && !event) { b.path = null; if (!b.guard) b.again = b.goal; b.goal = null; }
        if (b.path && b.pi >= b.path.length && b.goal && b.goal[3] && !b.lad && !event) { b.path = null; if (b.guard && b.goal[3].gate !== undefined) b.rest = guardStop(p, now); else if (Math.random() < REST.share) b.rest = { until: now + rnd(REST.ms[0], REST.ms[1]), next: 0, yaw: p.yaw, pitch: 0 }; b.goal = null; }
        if (b.rest && (now > b.rest.until || event || b.path || now - b.hurtAt < 3000)) b.rest = null;
        if (b.rest && b.guard && b.guard.k === 'post') { const s = world.garrison.posts[b.guard.i]; if (Math.hypot(s.x - p.x, s.z - p.z) > 1) b.rest = null; }   // shoved off his post: back to it
        if (b.guard && b.guard.k === 'post' && !b.rest && !b.path && !event && now - b.hurtAt >= 3000) { const s = world.garrison.posts[b.guard.i]; if (Math.hypot(s.x - p.x, s.z - p.z) < 0.8) b.rest = guardStop(p, now); }   // on his post already
        const stale = !b.rest && (!b.path || b.pi >= b.path.length || now - b.wpAt > 60000);
        // one route a tick for the whole field, and each bot waits its own turn: the bots think in one fixed order, so
        // a bot that reaches its goal every tick (the garrison on its post by the altar, routed to where it already
        // stands) took the slot every time and the bots after it never got a route — the attackers stood the whole siege
        if (!(b.lad && b.lad.ph !== 'go') && stale && now - lastRoute >= 45 && now - (b.routeAt || 0) >= (atPost ? POST_GAP : ROUTE_GAP)) {
          lastRoute = now; b.routeAt = now; b.path = null;
          let goal = needItem(p);   // a kit or ammo first
          if (!goal && sg) {   // the siege: the attackers storm the cannon fountain, the garrison holds the garden round it
            const ax = SIEGE.altar.x, az = SIEGE.altar.z;
            if (sg.phase === 'prep' && p.siege === 'a') goal = [p.x + rnd(-20, 20), p.z + rnd(-20, 20)];   // wait out the dome at the staging ground
            else if (p.siege === 'a' || sg.prog > 0.12) goal = [ax + rnd(-4, 4), az + rnd(-4, 4)];   // the hold is on: retake the altar
            else goal = post;
          }
          if (!goal && hl) {   // the bell towers draw in the bots whose field holds them (the pilgrims): take what is not ours, hold what is, spread round the hill
            const my = g.holyUnit(p), others = rest(p); let best = null, bs = -1e9;
            for (const pt of hl.points) {
              if (!inArea(pt.x, pt.z)) continue;   // a bot of the city does not set out across it
              const away = Math.hypot(pt.x - p.x, pt.z - p.z); if (others.filter(q => q.bot.altar === pt.i && Math.hypot(q.x - pt.x, q.z - pt.z) < away).length >= APART.altar) continue;   // enough of them are nearer: this one takes another, or roams the hill
              const d = Math.hypot(pt.x - p.x, pt.z - p.z);
              let s = -d * 0.01 + (pt.owner !== my ? 3 : 1) + (pt.owner && pt.owner !== my ? 1.5 : 0) + ((p.id * 7 + pt.i * 3) % 5) * 0.3;
              if (s > bs) { bs = s; best = pt; }
            }
            b.altar = best ? best.i : -1;
            if (best) goal = ringSpot(p, best.x, best.z, 3, HOLY.capR - 3);
          }
          const cg = g.cargo;
          if (!goal && g.nearCargo(p)) {   // the nearest few go for the crate, the others keep the ground round it
            const d = Math.hypot(cg.x - p.x, cg.z - p.z), nearer = rest(p).filter(q => Math.hypot(cg.x - q.x, cg.z - q.z) < d).length;
            goal = nearer < APART.crate ? [cg.x + rnd(-1.5, 1.5), cg.z + rnd(-1.5, 1.5)] : ringSpot(p, cg.x, cg.z, 20, 70);
          }
          if (!goal && b.lastSeen && now - b.lastSeen.at < 6000) goal = [b.lastSeen.x, b.lastSeen.z, b.lastSeen.id];   // then where the enemy went (or the shot was heard)
          if (!goal && b.guard && g.field && !g.storm) goal = guardGoal(p);
          if (!goal && !b.lad) b.lad = pickLadder(p, now);   // a marksman: up onto a roof
          const ladGoal = !goal && b.lad ? foot(b.lad.L) : null; if (ladGoal) goal = ladGoal;
          spent = 0;
          for (let k = 0; k < 4 && !b.path && spent < TURN_NODES; k++) { 
            const t = k === 0 && (goal || b.again) || waypoint(p), at = b.guard && t[3] && t[3].yaw !== undefined && besidePost(t[0], t[1]) || t; b.path = route(p.x, p.z, at[0], at[1]); b.pathTarget = t[2]; b.goal = t;
            const tried = b.again === t ? b.tries : 0; b.again = null;
            if (!b.path && late()) { if (!goal && !t[2] && tried < 3) { b.again = t; b.tries = tried + 1; } break; }   // cut short: the same place next time, the ground on the way is known by then
          }
          if (ladGoal) {   // the route ends in the cell by the foot: the last steps to it straight, or the ladder is given up
            const last = b.path && b.path[b.path.length - 1];
            if (last && Math.hypot(last[0] - ladGoal[0], last[1] - ladGoal[1]) < 6 && lineFree(last[0], last[1], ladGoal[0], ladGoal[1])) b.path.push(ladGoal); else b.lad = null;
          }
          if (b.guard && b.path && b.goal && b.goal[3] && b.goal[3].yaw !== undefined) { const last = b.path[b.path.length - 1]; if (last && lineFree(last[0], last[1], b.goal[0], b.goal[1])) b.path.push([b.goal[0], b.goal[1]]); }   // and to the very post
          b.pi = 0; b.wpAt = now;
        }
        // a clear coast: a sprint, and a jog now and then for the breath; near a fight: a jog
        if (now >= b.gaitAt) { b.run = event || !b.run; b.gaitAt = now + (b.run ? rnd(GAIT_RUN[0], GAIT_RUN[1]) : rnd(GAIT_JOG[0], GAIT_JOG[1])); }
        const nx = b.path && b.path[b.pi], last = nx && b.pi === b.path.length - 1;
        if (nx) {
          const d = Math.hypot(nx[0] - p.x, nx[1] - p.z), next = b.path[b.pi + 1];
          let v = (now - b.threatAt > 5000 && b.run && !b.lad ? SPD.sprint : SPD.roam) * b.pace * (!sg && filed(p, b, nx[0], nx[1], now) ? 0.45 : 1);
          if (b.guard && b.guard.k === 'walk' && b.goal && b.goal[3] && now - b.threatAt > 5000) v = Math.min(v, GUARD.v * b.pace);   // the rounds at a walk
          if (last ? b.lad || b.goal && b.goal[3] : d < 3) v = Math.min(v, 2.2 + d * (last ? 0.9 : 2.2));   // up to the place, and round a corner it must not cut, slower
          walk(p, nx[0], nx[1], v, dt); if (reached(p, b, nx)) b.pi++;
          // it looks where it goes, round the next corner before it is there
          const k = next && d < 7 ? 1 - d / 7 : 0; aimYaw = Math.atan2(-(nx[0] + (k ? (next[0] - nx[0]) * k : 0) - p.x), -(nx[1] + (k ? (next[1] - nx[1]) * k : 0) - p.z));
        } else if (b.rest) { idle(p, b, now, dt); aimYaw = b.rest.yaw; }
        // the glance: walking, it looks about now and then — to the side for a moment, then ahead again
        if ((b.glanceT -= dt) <= 0) { b.glanceT = rnd(2.2, 5.5); b.glanceOff = (Math.random() < 0.5 ? -1 : 1) * rnd(0.5, 1.3); b.glanceUntil = now + rnd(500, 1200); }
        if (now < b.glanceUntil && !b.rest) aimYaw += b.glanceOff;
        // the hand on the mouse is never quite still
        aimYaw += 0.05 * Math.sin(now / 830 + p.id) + 0.03 * Math.sin(now / 310 + p.id * 2.4);
        aimPitch = (b.rest ? b.rest.pitch : -0.02) + 0.03 * Math.sin(now / 1130 + p.id * 1.7);
        if ((b.stuckT -= dt) <= 0) { b.stuckT = 1.5; if (Math.hypot(p.x - b.sx, p.z - b.sz) < 0.6 && !(b.lad && b.lad.ph !== 'go')) b.path = null; b.sx = p.x; b.sz = p.z; }
      }
    }
    if (!b.walked && !b.lad && (b.vx || b.vz)) coast(p, dt);
    if (b.dodge && !b.stepped) { b.crouch = false; walk(p, p.x, p.z, DODGE.v, dt); }   // it stood
    // turn towards where we look, at the speed of the level
    let dy = aimYaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    if (!(lad && !roof)) { const step = Math.min(L.turn, 0.6 + Math.abs(dy) * 11) * dt; p.yaw += Math.max(-step, Math.min(step, dy)); }
    p.pitch += (aimPitch - p.pitch) * Math.min(1, dt * 6);
    // the ground under the feet: a slope is walked as before, but an edge (or a blast's kick up, or a dodge hop) is a
    // real fall with gravity, and a landing from above the safe height hurts (g.fall — the same rule as for the players).
    // A crouch lowers the eyes (1.1 m, the player's JUMP.eyeCrouch); a fall stands the bot back up. On a ladder the
    // feet are the climb's, on a roof its height
    let feet, landed = 0;
    if (b.lad && b.lad.ph !== 'go') {
      feet = b.lad.ph === 'roof' ? b.lad.L.yr : climbStep(p, dt, now);
      b.vy = 0; b.fallTop = 0;
      if (b.lad && b.lad.ph !== 'roof') b.crouch = false;
    } else {
      feet = p.y - (p.eye || 1.7); let gNow = world.floorAt ? world.floorAt(p.x, p.z, feet) : world.ground(p.x, p.z, feet);   // in a hall or a home: its floor
      if (wet(p.x, p.z)) gNow -= Math.min(SWIM.sub, world.waterDepth ? world.waterDepth(p.x, p.z) : SWIM.sub);   // in the water: on the bed of the shallows, afloat (the eyes 0.3 m over the surface) where it is deeper
      if (b.vy || feet - gNow > 0.5 + 12 * dt) {
        b.crouch = false;
        b.fallTop = Math.max(b.fallTop || feet, feet);
        b.vy = (b.vy || 0) - FALL.g * dt; feet += b.vy * dt;
        if (feet <= gNow) { landed = Math.max(0, b.fallTop - gNow); feet = gNow; b.vy = 0; b.fallTop = 0; }
      } else { feet = gNow; b.vy = 0; b.fallTop = 0; }
    }
    p.eye = b.crouch ? 1.1 : 1.7;
    // its own velocity, for the next step: what a blast threw it by is none, nor is a climb
    if (b.lad && b.lad.ph !== 'go' || b.kx || b.kz) b.vx = b.vz = 0;
    else { b.vx = (p.x - was[0]) / dt; b.vz = (p.z - was[1]) / dt; }
    p.y = feet + p.eye;
    p.fallTop = b.lad && b.lad.ph !== 'go' ? p.y : Math.max(p.fallTop ?? p.y, p.y);
    if (landed > FALL.safe) g.fall(p, landed);
    p.hist.push([now, p.x, p.y, p.z, p.eye, p.yaw, p.pitch || 0]); while (p.hist.length > 2 && now - p.hist[0][0] > 1000) p.hist.shift();
    if (!engaged || now < b.react || Math.abs(dy) > 0.25) return;
    fight(p, q, dist, now, L);
  }
  // a hurt bot falling back covers itself with a smoke (the normal and hard levels, if it has one): thrown towards the
  // enemy so that it lands a little under half the way there, the screen between them while the bot runs for cover.
  // The flight is the server's (g 18, loft 0.17): aimed 20° up, a throw of speed sp carries ≈ 0.053·sp² metres
  function coverSmoke(p, q, dist, now, L) {
    if (!L.nades || !(p.smokes > 0) || dist < 8 || dist > 55 || now - p.lastNade < NADE.cooldownMs) return false;
    const X = Math.min(14, dist * 0.42), sp = Math.max(NADE.minSpeed, Math.min(NADE.maxSpeed, Math.sqrt(X / 0.053) * 0.9));   // short of the mark: it bounces on
    const dx = (q.x - p.x) / dist, dz = (q.z - p.z) / dist, l = Math.hypot(1, 0.36);
    g.throwNade(p, [dx / l, 0.36 / l, dz / l], sp, 'smoke');
    return true;
  }
  // a napalm at an enemy who sits still (a camper at a corner or a window, a sniper lying in wait — the normal and hard
  // levels, if the bot has one): the fire drives him out of his spot. The bot tries the throw at a few speeds through the
  // server's own flight and takes the one that comes to rest nearest his feet; none within 2.5 m of them, or one that would
  // burn the bot itself, and it does not throw. Once in 9 s at most.
  function napalmCamper(p, q, now, L) {
    const b = p.bot, cs = b.camp;
    if (!cs || cs.id !== q.id || Math.hypot(q.x - cs.x, q.z - cs.z) > 1.5) { b.camp = { id: q.id, x: q.x, z: q.z, at: now }; return false; }
    const hd = Math.hypot(q.x - p.x, q.z - p.z);
    if (!L.nades || !(p.napalms > 0) || now - cs.at < 2500 || hd < 10 || hd > 26 || now - p.lastNade < NADE.cooldownMs || now < (b.napalmAt || 0)) return false;
    b.napalmAt = now + 9000;   // tried: not again for a while, thrown or not
    const l = Math.hypot(1, 0.36), u = [(q.x - p.x) / hd / l, 0.36 / l, (q.z - p.z) / hd / l], fy = q.y - (q.eye || 1.7);
    const t = sweepThrow(p, u, q.x, q.z, NAPALM.fuseMs, n => Math.abs(n.p[1] - 0.12 - fy) < 1.5 && Math.hypot(n.p[0] - p.x, n.p[2] - p.z) > NAPALM.radius + 2);
    if (!t || t.d > 2.5) return false;
    g.throwNade(p, u, t.sp, 'napalm');
    return true;
  }
  function fight(p, q, dist, now, L) {
    const b = p.bot;
    // the grenade launcher: a lob already on (at him, or over the wall where he was — that one is dropped now he shows),
    // or one he calls for
    if (b.gl && b.gl.pt) glDone(p, now);
    if (b.gl || glWant(p, q, dist, now, L)) { if (glFire(p, q.x, feetOf(q), q.z, now, L)) return; }
    const w = p.wep, W = p.musket ? g.wepOf(p, w) : g.WEAPONS[w];
    if (now < b.switchAt || W.launcher) return;   // still bringing the new gun up (the launcher put away)
    // a grenade at a cluster of enemies (or now and then at one), never into one's own feet
    if (L.nades && p.nades > 0 && dist > 10 && dist < 28 && now - p.lastNade > NADE.cooldownMs) {
      let cluster = 0; for (const r of g.players.values()) if (r !== p && r.alive && !g.spares(p, r) && Math.hypot(r.x - q.x, r.z - q.z) < 6) cluster++;
      // aimed by the server's own flight (the bounces and the roll), at the target with a miss of the bot's level, so it
      // lies there when it goes off; none that ends in the water or within the bot's own reach of the blast
      if (cluster >= 2 || Math.random() < L.nades * 3) {
        const miss = L.sigma * 300 * Math.sqrt(Math.random()), ma = Math.random() * 6.283, tx = q.x + Math.cos(ma) * miss, tz = q.z + Math.sin(ma) * miss;
        const hd = Math.hypot(tx - p.x, tz - p.z) || 1, l = Math.hypot(1, 0.36), u = [(tx - p.x) / hd / l, 0.36 / l, (tz - p.z) / hd / l];
        const t = sweepThrow(p, u, tx, tz, NADE.fuseMs, n => !n.wet && Math.hypot(n.p[0] - p.x, n.p[2] - p.z) > NADE.radius * 0.8);
        if (t && t.d < 4) { g.throwNade(p, u, t.sp); return; }
      }
    }
    if (napalmCamper(p, q, now, L)) return;
    if (now < b.pauseUntil || now < b.nextShot) return;
    const aimY = q.y - (Math.random() < L.head ? HIT.headDrop : 0.56 * (q.eye / 1.7));   // the head centre, otherwise the chest (lower on a crouched target)
    const dx = q.x - p.x, dz = q.z - p.z, dy2 = aimY - p.y, d3 = Math.hypot(dx, dy2, dz);
    // the hit is judged at the click (the bullet only delays the damage), so no lead is needed — but the bullet falls, so
    // the aim is lifted by its drop. Crouching steadies it, moving and a dodge hop spoil it; the machine gun is hard to hold on the move.
    const sig = L.sigma * (1 + 0.8 * Math.max(0, 1 - (b.tExpo ?? 1) / 0.6)) * (b.moving ? 1.3 : 1) * (b.crouch ? 0.6 : 1) * (b.vy ? 1.6 : 1) * (p.musket ? MUSKET.spread * 0.5 : w === 2 ? 0.5 : 1) * (w === 4 && b.moving ? 1.2 : 1) * (1 + dist / 150);
    const hold = bulletDrop(d3, W.vel || 560, W.drag || 0);   // the same arc the server flies (combat.mjs, drag included): aim this much above the target
    const rays = [];
    for (let i = 0; i < W.pellets; i++) {
      const e1 = gauss() * sig + (W.pellets > 1 ? gauss() * 0.03 : 0), e2 = gauss() * sig + (W.pellets > 1 ? gauss() * 0.03 : 0);
      const yaw = Math.atan2(-dx, -dz) + e1, pitch = Math.asin(Math.max(-1, Math.min(1, (dy2 + hold) / d3))) + e2, cp = Math.cos(pitch);
      rays.push([-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp, d3, q.id]);
    }
    g.shoot(p, w, rays, 0);
    b.nextShot = now + W.gapMs * (W.auto === false ? 1.3 : 1.1) + (w === 2 ? 400 : 0);
    // the burst and the pause are the gun's: the sniper takes one or two measured shots, the shotgun a quick pair, the
    // machine gun a long burst, the rifle and the pistol the level's own
    const burstMul = w === 2 ? 0.35 : w === 1 ? 0.5 : w === 4 ? 2.5 : w === 3 ? 0.8 : 1;
    const pauseMul = w === 2 ? 1.6 : w === 1 ? 0.7 : w === 4 ? 0.6 : 1;
    if (--b.burstLeft <= 0) { b.burstLeft = Math.max(1, Math.round(rnd(L.burst[0], L.burst[1]) * burstMul)); b.pauseUntil = now + L.pause * 1000 * rnd(0.6, 1.4) * pauseMul; }
  }
  const make = (level, p) => {
    const lv = LEVELS[level] ? level : 'normal', role = pickRole(lv);
    g.equip(p, role); p.wep = role;   // born with the favourite gun equipped and in hand, so the variety shows from the first step
    p.bot = { level: lv, role, target: 0, react: 0, look: rnd(0, 0.25), nextShot: 0, pauseUntil: 0, burstLeft: 3, path: null, pi: 0, wpAt: 0, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 1, dance: 0, danceT: rnd(0.2, 1), stuckT: 1.5, sx: 0, sz: 0, moving: false, retreatUntil: 0, retreatAt: 0, respawnExtra: rnd(0, 2000), kx: 0, kz: 0, vy: 0, fallTop: 0, crouch: false, cover: null, alertCover: null, lastSeen: null, alert: null, hurtFrom: null, hurtAt: -1e9, lastHp: null, threatAt: -1e9, jumpAt: 0, flankSide: Math.random() < 0.5 ? 1 : -1, flankT: rnd(1, 4), switchAt: 0,
      aware: new Map(), unseen: new Map(), heard: null, suspect: null, tExpo: 1, glanceT: rnd(1, 4), glanceOff: 0, glanceUntil: 0, rest: null, pace: rnd(0.93, 1.04), run: Math.random() < 0.6, gaitAt: 0, vx: 0, vz: 0, lad: null, ladCool: 0, gl: null, glAt: 0, glCheck: 0, goal: null, altar: -1 };
  };
  return { think, make, route, reachFrom, roomy, warm, noise, tune };
}

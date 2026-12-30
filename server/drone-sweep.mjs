/* The low flight of the raid's drones (drones.mjs): the search of a house storey by storey, and the turn to a grenade.

   The house. A swarm that circles over a man who sits in a house of several storeys goes down to look for him: up to
   DRONES.sweepMax drones at once (fewer at a small house) leave the circle one by one, share the storeys (from the top, each new one to the
   storey with the fewest at it) and fly along the facades from window to window, HOVER metres out, looking into every
   room they pass. They do not know where in the house he is, nor on which storey: they see him by the same line of sight
   as from above (scan of drones.mjs), so the depth of a room, a partition or the wall under the sill hides him. Whom a
   drone sees it hangs before for AIM_MS — the time to shoot it down through the window — and dives. A house searched to
   the last window is left alone for REST_MS (they circle over it again), then searched anew. A house without a man (he
   left it, he fell) is given up at the next look round, every CHECK_MS. They fly outside; into a room only in the dive, or

   In through the broken glass. A drone before a window with its glass gone (panes.mjs) now and then (DRONES.inShare of
   them, one in a house at a time and not oftener than every IN_REST_MS; not a heavy one, nor the quarantine's) flies in and goes round the
   rooms of the storey as far as the doorways let it (drone-rooms.mjs), at IN_PASS m/s: from room to room to the nearest
   place it has not been near yet, a moment's look round in each. Whom it sees it hangs before for AIM_IN_MS, then throws
   itself at him. Seen all, or IN_MS gone, it leaves by the same window and goes on with the search. Caught in a corner it
   goes off.

   The lure. The blast of a grenade (the launcher's round too), a smoke and a napalm turn every drone within DRONES.lureR
   that is not diving already (the scouts are not deceived): it leaves its formation, its circle or its house, flies there,
   flits low round the spot and sees only what is within LURE_SEE metres of it, for as long as the smoke stands or the
   fire burns (a blast: BLAST_MS), then it is back at its search. Gone off in a room of a house of several storeys, it
   sends them to the windows of that house, first of all those of that storey. A new one draws them over from the last.

   The ways (route): straight if nothing stands there, else round the outline of the house HOVER metres out, else up over
   the roofs and down again. The step itself, with what it touches, is made in drones.mjs. */
import { DRONES } from './combat.mjs';
import { grow, roomsOf, wayTo } from './drone-rooms.mjs';
import { offsetRing } from '../src/buildings/warehouses.mjs';

const HOVER = 3.6, NEARER = [HOVER, 2.4, 1.5];   // m: how far out of a window a drone hangs; where a neighbour or a slope is in the way, nearer
const PASS = 6, HOLD_MS = 800;   // m/s along the facade, the look into one window
const LOOK_MS = 200, SEE_LOW = 45, AIM_MS = 1000, LOST_MS = 900;   // how often it looks, how far (there are walls all round), how long it hangs before the one it sees, how long it waits for him to show again
const REST_MS = 15000, CHECK_MS = 5000;
const LURE_SEE = 25, FLIT_MS = 1300;   // round a lure: how far off it a body is seen, how often a drone moves to another place there
const IN_PASS = 3.2, AIM_IN_MS = 800, IN_MS = 25000, IN_REST_MS = 45000, NEAR_BY = 3, PEEK_MS = 450, FEW = 14;   // the rooms; NEAR_BY: metres round it a place counts as looked into; FEW: so few points of the net are a closet or a landing, nothing to fly into for
export const BLAST_MS = 8000;

/* g: the raid's side of it — world, drones (the Map), players, under(x, y, z), sky(x, z), indoor(p),
   scan(d, t, see, by) (the nearest body it sees), dive(d, v, t), steer(d, vx, vy, vz, acc, dt), boom(d, at), tell(p, msg),
   all(msg), panes (the broken windows, panes.mjs), ended() (the raid is over: they go home) */
export function createSweep({ world, drones, players, under, sky, indoor, scan, dive, steer, boom, tell, all, panes, ended }) {
  const houses = new Map();   // the facade (world.facadeAt) → { f, seen: when each window was looked into, by: the drone at it, from: the start of this search, restAt }

  // ---- the ways ----
  // nothing between a and b: no wall, no ground, and no room either (a line through two windows of a house is no way)
  function open(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); if (l < 0.05) return true;
    for (let s = 0, n = Math.ceil(l); s <= n; s++) if (under(a[0] + dx * s / n, a[1] + dy * s / n, a[2] + dz * s / n)) return false;
    return world.freePath(a, [dx / l, dy / l, dz / l], l) > l - 0.05;
  }
  // over the roofs: up, across and down
  function over(a, b) {
    let top = b[1]; const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(l / 4));
    for (let i = 0; i <= n; i++) top = Math.max(top, sky(a[0] + (b[0] - a[0]) * i / n, a[2] + (b[2] - a[2]) * i / n) + 4);
    return [...(a[1] < top - 2 ? [[a[0], top, a[2]]] : []), [b[0], Math.max(top, Math.min(a[1], top + 6)), b[2]], b];
  }
  // round the house: along its outline HOVER metres out, the shorter way first; null if something stands there
  function round(f, a, b) {
    const R = f.walk ||= offsetRing(f.ring, HOVER), r = f.ring, n = r.length >> 1;
    const at = p => { let best = 0, bd = 1e9; for (let i = 0; i < n; i++) { const j = (i + 1) % n, ex = r[2 * j] - r[2 * i], ez = r[2 * j + 1] - r[2 * i + 1], k = Math.max(0, Math.min(1, ((p[0] - r[2 * i]) * ex + (p[2] - r[2 * i + 1]) * ez) / (ex * ex + ez * ez || 1))), q = Math.hypot(p[0] - r[2 * i] - ex * k, p[2] - r[2 * i + 1] - ez * k); if (q < bd) { bd = q; best = i; } } return best; };
    const i = at(a), j = at(b), y = b[1], ways = [[], []];
    if (i === j) return null;   // the same side: the straight line was the way
    for (let k = i; k !== j; k = (k + 1) % n) ways[0].push([R[2 * ((k + 1) % n)], y, R[2 * ((k + 1) % n) + 1]]);
    for (let k = i; k !== j; k = (k - 1 + n) % n) ways[1].push([R[2 * k], y, R[2 * k + 1]]);
    const long = w => w.reduce((s, q, k) => s + Math.hypot(q[0] - (k ? w[k - 1] : a)[0], q[2] - (k ? w[k - 1] : a)[2]), 0);
    for (const w of ways.map(w => [...w, b]).sort((p, q) => long(p) - long(q))) if (long(w) < 90 && w.every((q, k) => open(k ? w[k - 1] : a, q))) return w;
    return null;
  }
  function route(d, to, f) {
    const a = [d.x, d.y, d.z], l = Math.hypot(to[0] - a[0], to[1] - a[1], to[2] - a[2]);
    if (l < 40 && open(a, to)) return [to];
    return f && Math.abs(a[1] - to[1]) < 8 && round(f, a, to) || over(a, to);
  }

  // ---- the house ----
  // where a drone hangs to look into the window w: straight out of it; null: something stands right before it
  function spot(w) {
    if (w.spot !== undefined) return w.spot;
    w.spot = null;
    for (const k of NEARER) {
      const x = w.x + w.nx * k, z = w.z + w.nz * k;
      if (under(x, w.y, z) || w.y < world.ground(x, z, w.y) + 0.8 || world.freePath([x, w.y, z], [-w.nx, 0, -w.nz], k + 0.6) < k + 0.55) continue;
      w.spot = [x, w.y, z]; break;
    }
    return w.spot;
  }
  const crew = H => { const o = []; for (const d of drones.values()) if (d.job && d.job.H === H) o.push(d); return o; };
  function houseOf(f) { let H = houses.get(f); if (!H) houses.set(f, H = { f, seen: new Float64Array(f.wins.length).fill(-1), by: new Int32Array(f.wins.length), from: 0, restAt: 0 }); return H; }
  const taken = (H, i, d) => { const o = H.by[i] && H.by[i] !== d.id && drones.get(H.by[i]); return !!o && o.job?.H === H && o.job.win === i; };
  // the next window of the search for d: on its own storey while one there is not looked into, else on the storey with
  // the fewest drones, the top one first; −1: the house is searched
  function pick(H, d) {
    const { f } = H, j = d.job, left = Array.from({ length: f.floors }, () => []);
    f.wins.forEach((w, i) => { if (H.seen[i] < H.from && !taken(H, i, d)) left[w.f].push(i); });
    const others = crew(H).filter(o => o !== d), at = k => others.filter(o => o.job.fl === k).length;
    for (;;) {
      if (j.fl == null || !left[j.fl].length) {
        let best = -1; for (let k = f.floors - 1; k >= 0; k--) if (left[k].length && (best < 0 || at(k) < at(best))) best = k;
        if (best < 0) return -1;
        j.fl = best;
      }
      // the nearest one, on the same side of the house rather than round the corner
      const was = f.wins[j.win]; let best = -1, bd = 1e9;
      for (const i of left[j.fl]) { const w = f.wins[i], q = Math.hypot(w.x + w.nx * HOVER - d.x, w.y - d.y, w.z + w.nz * HOVER - d.z) + (was && was.nx * w.nx + was.nz * w.nz < 0.9 ? 6 : 0); if (q < bd) { bd = q; best = i; } }
      if (spot(f.wins[best])) return best;
      H.seen[best] = Infinity; left[j.fl].splice(left[j.fl].indexOf(best), 1);   // no way to hang before it
    }
  }
  function next(d, t) {
    const j = d.job, { H } = j;
    if (j.win >= 0) { H.seen[j.win] = t; H.by[j.win] = 0; }
    const i = pick(H, d); j.win = i; j.hold = 0;
    if (i < 0) {   // nothing left for it here; the last one ends the search
      if (crew(H).length < 2) { H.restAt = t + REST_MS; H.from = H.restAt; }
      leave(d, t); return;
    }
    const w = H.f.wins[i]; H.by[i] = d.id; j.face = Math.atan2(-w.nx, -w.nz); j.way = route(d, spot(w), H.f); j.legAt = t;
  }
  function start(d, t, job) { d.mode = 'look'; d.grp = null; d.way = null; d.low = 0; d.lock = null; d.scanAt = t + LOOK_MS; d.job = { H: null, win: -1, fl: null, way: null, hold: 0, face: 0, legAt: t, checkAt: t + CHECK_MS, until: Infinity, bumps: 0, ...job }; }
  // d circles over the man p: if he is in a house of several storeys that is due for a search, d goes down to it. true: it did
  function house(d, p, t) {
    if (!(DRONES.sweepMax > 0) || !world.facadeAt || !indoor(p)) return false;
    const f = world.facadeAt(p.x, p.z); if (!f) return false;
    const H = houseOf(f), n = crew(H).length; if (t < H.restAt || n >= Math.min(DRONES.sweepMax, 2 + (f.wins.length >> 3))) return false;   // a small house has no room for them all
    if (!n && t - (H.lastAt || 0) > REST_MS) H.from = t;   // the last search was broken off long ago: from the start
    H.lastAt = t; start(d, t, { H }); next(d, t);
    if (d.mode !== 'look') return false;
    if (!p.bot && tell && t >= (p.sweptAt || 0) + 60000) { p.sweptAt = t; tell(p, { t: 'dsweep' }); }
    return true;
  }

  // ---- the lure ----
  // what goes off at (x, y, z) draws the drones for ms once they are there; how many turned to it
  function lure(x, y, z, ms, t) {
    const R = DRONES.lureR; if (!(R > 0)) return 0;
    const inside = under(x, y + 0.3, z), f = inside && world.facadeAt ? world.facadeAt(x, z) : null, H = f && DRONES.sweepMax > 0 ? houseOf(f) : null; let n = 0, k = null;
    if (H) { let bd = 1e9; for (const w of f.wins) { const q = Math.abs(w.y - y - 1); if (q < bd) { bd = q; k = w.f; } } H.from = t; H.restAt = 0; }   // gone off on the storey k: all of its windows are to be looked into again
    const near = []; for (const d of drones.values()) { if (d.job?.in) continue; const q = Math.hypot(d.x - x, d.y - y, d.z - z); if (q < R && d.K.k !== 'scout' && (d.mode === 'search' || d.mode === 'look' && !d.lock)) near.push([q, d]); }
    near.sort((a, b) => a[0] - b[0]);
    for (const [q, d] of near) {
      const until = t + q / (DRONES.speed * d.K.speed) * 1000 + ms;
      if (H && n < DRONES.sweepMax) { start(d, t, { H, fl: k, until, lured: true, goAt: t + Math.random() * 500 }); }
      else start(d, t, { at: [x, inside ? sky(x, z) : y, z], until, lured: true, goAt: t + Math.random() * 500 });   // not all at the same tick: a way over the city takes a look at every roof of it
      n++;
    }
    return n;
  }
  // another place round the lure to hang at: 3 to 9 m aside, 4 to 9 m over it, in its sight
  function flit(d, t) {
    const j = d.job, [x, y, z] = j.at; let to = null;
    for (let i = 0; i < 6 && !to; i++) { const a = Math.random() * 6.283, r = 3 + Math.random() * 6, q = [x + Math.cos(a) * r, y + 4 + Math.random() * 5, z + Math.sin(a) * r]; if (open([x, y + 1.2, z], q)) to = q; }
    to ||= [x, sky(x, z) + 6, z];
    j.way = route(d, to, null); j.hold = 0; j.legAt = t; j.face = null;
  }

  // ---- the flight ----
  // the end of it: straight up over the roofs round about, then the old search
  function leave(d, t) {
    if (d.job?.win >= 0) d.job.H.by[d.job.win] = 0;
    d.mode = 'search'; d.job = null; d.lock = null; d.grp = null; d.seekAt = 0; d.scanAt = t + 600; d.sweepAt = t + 2000 + Math.random() * 3000; rise(d);
  }

  // ---- the rooms ----
  // before the window it has looked into: its glass is gone and the lot falls on it — it goes in. true: it does
  function enter(d, t) {
    const j = d.job, { H } = j, w = H.f.wins[j.win];
    if (!w || !(DRONES.inShare > 0) || !panes?.open(H.f, j.win) || d.K.k === 'heavy' || d.duty || t < (H.inAt || 0) || crew(H).some(o => o.job.in) || Math.random() >= DRONES.inShare) return false;
    j.in = { R: roomsOf(H.f, w), at: -1, seen: null, way: [], out: false, hold: 0, until: t + IN_MS, stuck: 0 }; return true;
  }
  function inside(d, t, dt) {
    const j = d.job, { H } = j, I = j.in, { R } = I, w = R.w, A = DRONES.accel * d.K.turn * 1.4, sp = IN_PASS * Math.sqrt(d.K.speed), out = spot(w);
    // it flies to the point q, metres; true: it is there
    const to = (q, v = sp, near = 0.3) => {
      const dx = q[0] - d.x, dy = q[1] - d.y, dz = q[2] - d.z, l = Math.hypot(dx, dy, dz); if (l < near) return true;
      const s = Math.min(v, Math.sqrt(1.2 * A * l)); steer(d, dx / l * s, dy / l * s, dz / l * s, A * 1.6, dt); if (Math.hypot(dx, dz) > 0.4) j.face = Math.atan2(dx, dz); return false;
    };
    const P = i => [R.pts[i].x, w.y, R.pts[i].z];
    if (I.at < 0) {   // still outside: it hangs there till the way in is known
      if (!R.done) { grow(world, under, R, 14); steer(d, 0, 0, 0, A, dt); return; }
      if (R.pts.length < FEW || ended()) { j.in = null; next(d, t); return; }
      if (!to(P(0))) { if (!I.told && under(d.x, d.y, d.z)) { I.told = true; H.inAt = t + IN_REST_MS; all({ t: 'dpane', x: +w.x.toFixed(2), y: +w.y.toFixed(2), z: +w.z.toFixed(2) }); if (tell) for (const p of players.values()) if (!p.bot && p.alive && indoor(p) && world.facadeAt(p.x, p.z) === H.f) tell(p, { t: 'din' }); } return; }
      I.at = 0; I.seen = new Uint8Array(R.pts.length); I.hold = t + PEEK_MS;
    }
    if (t > I.until + 25000) { boom(d, [d.x, d.y, d.z]); return; }   // it has lost its way out
    // the eyes, as outside
    if (t >= d.scanAt) {
      d.scanAt = t + LOOK_MS;
      const v = scan(d, t, SEE_LOW);
      if (v) {
        if (d.lock?.id !== v.p.id) d.lock = { id: v.p.id, at: t + AIM_IN_MS, seen: t };
        d.lock.seen = t; j.face = Math.atan2(v.p.x - d.x, v.p.z - d.z);
        if (t >= d.lock.at) { H.by[j.win] = 0; d.job = null; d.lock = null; dive(d, v, t); d.strike = 'body'; d.aim = v.pt; return; }
      } else if (d.lock && t - d.lock.seen > LOST_MS) d.lock = null;
    }
    if (d.lock) { steer(d, 0, 0, 0, A * 1.5, dt); return; }
    if (I.gone) { if (to(out, sp * 1.5, 0.6)) { j.in = null; if (ended()) home(d, t); else next(d, t); } return; }   // out through the window
    if (I.way.length) {
      if (!to(P(I.way[0]), sp, I.way.length > 1 ? 0.45 : 0.3)) { if (t - I.legAt > 6000) stuck(d, t); return; }
      I.at = I.way.shift(); I.legAt = t; I.stuck = Math.max(0, I.stuck - 0.5); if (!I.way.length) I.hold = t + PEEK_MS;
      const p = R.pts[I.at]; R.pts.forEach((q, i) => { if (!I.seen[i] && Math.hypot(q.x - p.x, q.z - p.z) < NEAR_BY && wayTo(R, I.at, k => k === i).length * 0.75 < NEAR_BY * 1.5) I.seen[i] = 1; });
      return;
    }
    steer(d, 0, 0, 0, A, dt); if (t < I.hold) { j.face += dt * 2.4; return; }   // it turns on the spot, looking round
    I.out ||= t >= I.until || ended(); I.legAt = t;
    const way = I.out ? null : wayTo(R, I.at, i => !I.seen[i] && i !== I.at);
    if (way) I.way = way; else if (I.at === 0) I.gone = true; else { I.out = true; I.way = wayTo(R, I.at, i => i === 0) || []; if (!I.way.length) boom(d, [d.x, d.y, d.z]); }
  }
  // it touched something in a room, or does not get on: from the nearest point of the net again; in the end it goes off there
  function stuck(d, t) {
    const I = d.job.in, { R } = I; d.vx = d.vy = d.vz = 0; I.legAt = t;
    if (++I.stuck > 8) { boom(d, [d.x, d.y, d.z]); return; }
    if (I.at < 0 || I.gone) return;
    let best = I.at, bd = 1e9; R.pts.forEach((q, i) => { const l = Math.hypot(q.x - d.x, q.z - d.z); if (l < bd && (l < 0.1 || world.freePath([d.x, d.y, d.z], [(q.x - d.x) / l, (R.w.y - d.y) / l, (q.z - d.z) / l], l) >= l)) { bd = l; best = i; } });
    I.at = best; I.way = [best];
  }
  function home(d, t) { if (d.job?.win >= 0) d.job.H.by[d.job.win] = 0; rise(d); d.job = d.lock = null; d.mode = 'leave'; d.leaveAt = t; }
  function rise(d) { d.low = sky(d.x, d.z) + 4; for (let k = 0; k < 8; k++) for (const r of [6, 14]) d.low = Math.max(d.low, sky(d.x + Math.cos(k * 0.785) * r, d.z + Math.sin(k * 0.785) * r) + 4); }
  function fly(d, t, dt) {
    const j = d.job, A = DRONES.accel * d.K.turn;
    if (j.in) { inside(d, t, dt); return; }
    if (j.goAt) { if (t < j.goAt) { steer(d, 0, 0, 0, A, dt); return; } j.goAt = 0; if (j.H) next(d, t); else flit(d, t); if (d.mode !== 'look') return; }
    let gone = t >= j.until;
    if (!gone && !j.lured && t >= j.checkAt) { j.checkAt = t + CHECK_MS; const p = players.get(d.seek); gone = !p || !p.alive || d.duty && !d.duty.on(p) || !indoor(p) || world.facadeAt(p.x, p.z) !== j.H.f; }
    if (gone && !d.lock) { leave(d, t); return; }
    // the eyes: whom it sees it hangs before, then dives
    if (t >= d.scanAt) {
      d.scanAt = t + LOOK_MS;
      const v = scan(d, t, SEE_LOW, j.at ? p => Math.hypot(p.x - j.at[0], p.z - j.at[2]) < LURE_SEE : null);
      if (v) {
        if (d.lock?.id !== v.p.id) d.lock = { id: v.p.id, at: t + AIM_MS, seen: t };
        d.lock.seen = t; j.face = Math.atan2(v.p.x - d.x, v.p.z - d.z);
        if (t >= d.lock.at) { if (j.win >= 0) j.H.by[j.win] = 0; d.job = null; d.lock = null; dive(d, v, t); return; }
      } else if (d.lock && t - d.lock.seen > LOST_MS) d.lock = null;
    }
    if (d.lock) { steer(d, 0, 0, 0, A * 1.5, dt); return; }
    const q = j.way[0];
    if (!q) { steer(d, 0, 0, 0, A, dt); if (t >= j.hold) { if (!j.H) flit(d, t); else if (!enter(d, t)) next(d, t); } return; }
    const dx = q[0] - d.x, dy = q[1] - d.y, dz = q[2] - d.z, l = Math.hypot(dx, dy, dz) || 1e-3, last = j.way.length < 2;
    if (l < (last ? 0.5 : 1.6)) { j.way.shift(); if (last) j.hold = t + (j.H ? HOLD_MS : FLIT_MS * Math.random()); return; }
    const v = Math.min(l > 14 ? DRONES.speed * d.K.speed : PASS * Math.sqrt(d.K.speed), Math.sqrt(1.1 * A * l) + (last ? 0 : 2));
    steer(d, dx / l * v, dy / l * v, dz / l * v, A * 1.4, dt);
    if (t - j.legAt > 25000) bump(d, t);   // it does not get there
  }
  // it met something on its way (or does not get on): over the roofs; again and again — another window, then away
  function bump(d, t) {
    const j = d.job; if (!j) return;
    if (j.in) { stuck(d, t); return; }
    j.legAt = t;
    if (++j.bumps > 6) { leave(d, t); return; }
    const to = j.way?.[j.way.length - 1]; if (to) j.way = over([d.x, d.y, d.z], to);
  }
  return { house, lure, fly, bump, rise, clear: () => houses.clear() };
}

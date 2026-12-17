/* The «Горячие небеса» event: a raid of FPV kamikaze drones on the city (DRONES in combat.mjs holds the numbers; the
   page draws it in src/game/drones.js). The game (game.mjs) owns the bodies, the damage and the sockets; this module
   owns the raid: its schedule, the warning, the swarm and every drone's flight, sight, dive and blast.

   The schedule: DRONES.warnMs before the raid the siren sounds on every page and the chat names the side of the city
   the drones come from (one of eight, at random); the raid lasts durMs. Like the other events it waits while another
   one holds the field (the storm, the race on the hill, the siege) and never runs with the bots alone.

   The swarm: countMin…countMax drones, launched in `waves` over the first waveShare of the raid (the first wave the
   biggest). Each is sent to where a player is (a human draws humanW times a bot's share, and a player already sought
   by many draws fewer) and appears enterR metres out from him on the side of the raid, high over the roofs, flying in.

   A drone's flight, every STEP: 'search' — it cruises to the spot of the player it seeks (the spot is refreshed every
   few seconds, a few dozen metres off), circles it at `alt` metres over the highest roof ahead and scans for a victim
   twice a second: any living body within `see` metres it has a clear line to (the walls stop the line, the leaves of
   foliage.mjs hide by their depth). It never flies into a room: the cruise keeps over the roofs, and a body under a
   roof (roofOver of world.mjs) is seen only through a window or a door — then it dives either through that opening
   into him (throughShare) or into the window itself, the facade's point where the line enters the house. A body in
   the open it dives into straight. 'dive' — it flies at the aim at diveSpeed, turning no harder than diveAccel
   (a sidestep at the last moment can make it miss), re-sights its victim every 150 ms and follows him; it goes off on
   touching anything (a wall, the ground) or within proxR of any body. A victim lost from sight for 3 s sends it back
   to the search. 'leave' — the raid is over: it climbs away to where it came from and is gone.

   The blast is a grenade's (walls shield, two rays — chest and head), dmg at the heart falling to 0 at `radius`; it
   kills for nobody (W_DRONE: the kill feed names the drone) and sets off the drones close by. A bullet brings a drone
   down: the game's bullets meet it (posAt: its place rewound by the shooter's lag, as the page draws it) and it blows
   up where it is hit; the shooter earns ECON.drone. */
import { DRONES, ECON } from './combat.mjs';

const STEP = 50;   // ms: the flight's clock (game.mjs runs step on it)
const SIDES = ['севера', 'северо-востока', 'востока', 'юго-востока', 'юга', 'юго-запада', 'запада', 'северо-запада'];
const EDGE = 3400;   // the city is a square of ±3500 m: the drones appear within it

/* g: the game's side of it — world (freePath, ground, roofOver, foliage), players, now(), all(msg), hurt(v, dmg, at)
   (a drone's blow: nobody's), knock(v, vx, vy, vz) (the blast's push), earn(p, coins, why), noise(x, y, z) (the bots
   hear the blast), evOn() (the admin's auto-run), busy() (the reason another event holds the field, or ''), fmtSpan(ms),
   area {cx, cz} (where to go with nobody on the field) */
export function createRaid(g) {
  const { world, players, now, all } = g;
  const drones = new Map();
  let raid = null, seq = 1, did = 1, nextAt = now() + DRONES.firstMs;
  const r1 = v => Math.round(v * 10) / 10;
  const sky = (x, z) => { const gr = world.ground(x, z), r = world.roofOver ? world.roofOver(x, z) : null; return r != null && r > gr ? r : gr; };
  const sideVec = k => [Math.sin(k * Math.PI / 4), -Math.cos(k * Math.PI / 4)];   // toward where they come from: north is −z, east +x

  function pub(t = now()) {
    if (!raid) return null;
    const until = raid.phase === 'warn' ? raid.t0 : raid.until;
    return { id: raid.id, phase: raid.phase, left: Math.max(0, until - t), side: raid.side, from: SIDES[raid.side], total: raid.total, air: drones.size, launched: raid.launched, downs: raid.downs, kills: raid.kills, durMs: DRONES.durMs };
  }
  const beat = t => { raid.beat = t; all({ t: 'drones', ...pub(t) }); };

  // the warning: the raid itself follows it warnMs later. 'ok', or why not ('active', 'storm', 'siege', 'holy', 'round', 'no-players')
  function start(t) {
    if (raid) return 'active';
    const b = g.busy(); if (b) return b;
    if (![...players.values()].some(p => !p.bot)) return 'no-players';   // the bots alone are not raided: nobody would see it
    raid = { id: seq++, phase: 'warn', t0: t + DRONES.warnMs, until: 0, side: Math.random() * 8 | 0, total: 0, launched: 0, downs: 0, kills: 0, plan: [], pi: 0, beat: t };
    beat(t);
    all({ t: 'chat', text: '🚨 Горячие небеса: через ' + g.fmtSpan(DRONES.warnMs) + ' с ' + SIDES[raid.side] + ' налетят FPV-дроны камикадзе. Уходите под крышу и держитесь подальше от окон' });
    return 'ok';
  }
  function begin(t) {
    raid.phase = 'raid'; raid.t0 = t; raid.until = t + DRONES.durMs;
    const n = DRONES.countMin + Math.floor(Math.random() * (Math.max(DRONES.countMin, DRONES.countMax) - DRONES.countMin + 1));
    const W = Math.max(1, Math.round(DRONES.waves)), span = DRONES.durMs * DRONES.waveShare, wsum = W * (W + 1) / 2;
    let left = n;
    for (let i = 0; i < W; i++) {
      const k = i === W - 1 ? left : Math.min(left, Math.round(n * (W - i) / wsum)); left -= k;
      const at = t + (W > 1 ? span * i / (W - 1) : 0);
      for (let j = 0; j < k; j++) raid.plan.push(at + j * 500 + Math.random() * 400);   // a wave comes in a string, half a second apart
    }
    raid.plan.sort((a, b) => a - b); raid.total = n;
    beat(t);
    all({ t: 'chat', text: '🚨 Горячие небеса: налёт! ' + n + ' FPV-дронов с ' + SIDES[raid.side] + ' — ' + g.fmtSpan(DRONES.durMs) + '. Дрон можно сбить выстрелом' });
  }
  // the raid is over (its time, the admin, the storm): the drones left fly home; the event ends once they are gone
  function finish(t, why) {
    if (!raid || raid.phase === 'end') return;
    const was = raid.phase; raid.phase = 'end'; raid.until = t;
    for (const d of drones.values()) { d.mode = 'leave'; d.leaveAt = t; }
    beat(t);
    if (was === 'warn') all({ t: 'chat', text: '🚨 Горячие небеса: налёт отменён' });
    else all({ t: 'chat', text: '🚨 Горячие небеса: отбой тревоги — сбито дронов: ' + raid.downs + (raid.kills ? ', погибших: ' + raid.kills : '') + (why === 'admin' ? ' (остановлено администрацией)' : '') });
  }
  function close(t) {
    drones.clear(); raid = null; nextAt = t + DRONES.gapMs;
    all({ t: 'dronesEnd' });
  }

  // ---- the victims: who a drone is sent to, and who it sees ----
  const divers = id => { let n = 0; for (const d of drones.values()) if (d.mode === 'dive' && d.target === id) n++; return n; };
  const free = (p, t) => p.alive && t > p.protectUntil && !p.siege;
  function pickSeek(t) {
    const cnt = new Map(); for (const d of drones.values()) if (d.seek) cnt.set(d.seek, (cnt.get(d.seek) || 0) + 1);
    const c = []; let tot = 0;
    for (const p of players.values()) { if (!p.alive || p.siege) continue; const w = (p.bot ? 1 : DRONES.humanW) / (1 + (cnt.get(p.id) || 0)); c.push([p, w]); tot += w; }
    let r = Math.random() * tot; for (const [p, w] of c) if ((r -= w) <= 0) return p;
    return c.length ? c[c.length - 1][0] : null;
  }
  // the body part a drone at d sees: the chest, else the head (a body crouched behind a low wall), or null
  function seenPart(d, p) {
    for (const pt of [[p.x, p.y - 0.45 * (p.eye || 1.7), p.z], [p.x, p.y - 0.12, p.z]]) {
      const dx = pt[0] - d.x, dy = pt[1] - d.y, dz = pt[2] - d.z, l = Math.hypot(dx, dy, dz);
      if (l > DRONES.see) return null;
      if (l > 1 && world.freePath([d.x, d.y, d.z], [dx / l, dy / l, dz / l], l) < l - 0.5) continue;
      if (world.foliage) { const tau = world.foliage.depth([d.x, d.y, d.z], pt); if (tau > 0.05 && Math.random() > Math.exp(-tau)) continue; }   // the leaves hide: the deeper, the likelier unseen
      return pt;
    }
    return null;
  }
  const indoor = p => { const r = world.roofOver ? world.roofOver(p.x, p.z) : null; return r != null && r > p.y + 0.2; };
  // the facade's point where the line from the drone to pt (a body in a room) enters the house: walked back from the body
  // until the line is out of the outline, then a little out in front of the wall — the window the drone flies into
  function facade(d, pt) {
    const dx = d.x - pt[0], dy = d.y - pt[1], dz = d.z - pt[2], l = Math.hypot(dx, dy, dz); if (l < 1) return null;
    for (let s = 0.25; s < l; s += 0.25) {
      const x = pt[0] + dx / l * s, y = pt[1] + dy / l * s, z = pt[2] + dz / l * s, r = world.roofOver(x, z);
      if (r == null || r <= y) { const k = Math.min(l, s + 0.3) / l; return [pt[0] + dx * k, pt[1] + dy * k, pt[2] + dz * k]; }
    }
    return null;
  }
  // the nearest free bodies within sight: the first one seen (and not already dived on by maxDive) is the victim
  function scan(d, t) {
    const c = [];
    for (const p of players.values()) { if (!free(p, t)) continue; const dd = Math.hypot(p.x - d.x, p.y - d.y, p.z - d.z); if (dd < DRONES.see) c.push([dd, p]); }
    c.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < c.length && i < 3; i++) { const p = c[i][1]; if (divers(p.id) >= DRONES.maxDive) continue; const pt = seenPart(d, p); if (pt) return { p, pt }; }
    return null;
  }
  function dive(d, v, t) {
    d.mode = 'dive'; d.target = v.p.id; d.seenAt = t; d.checkAt = t + 150;
    d.strike = indoor(v.p) && Math.random() >= DRONES.throughShare ? 'window' : 'body';   // in a room: through the window into him, or into the window
    d.aim = d.strike === 'window' ? facade(d, v.pt) || v.pt : v.pt;
  }
  const toSearch = (d, t) => { d.mode = 'search'; d.target = 0; d.scanAt = t + 600; d.seekAt = 0; };
  const under = (x, y, z) => { const r = world.roofOver ? world.roofOver(x, z) : null; return r != null && y < r; };   // the point is in a room (or a passage under a house)

  // ---- the blast: a grenade's, nobody's ----
  function boom(d, at, by = null) {
    if (!drones.delete(d.id)) return;
    const t = now();
    all({ t: 'dboom', id: d.id, x: +at[0].toFixed(2), y: +at[1].toFixed(2), z: +at[2].toFixed(2), by: by ? by.id : undefined, bn: by ? by.name : undefined });
    if (g.noise) g.noise(at[0], at[1], at[2]);
    const blocked = (o, p) => { const bx = p[0] - o[0], by2 = p[1] - o[1], bz = p[2] - o[2], l = Math.hypot(bx, by2, bz); return l > 0.6 && world.freePath(o, [bx / l, by2 / l, bz / l], l) < l - 0.7; };
    const o = [at[0], at[1], at[2]];
    for (const v of players.values()) {
      if (!v.alive || t <= v.protectUntil || v.siege) continue;
      const c = [v.x, v.y - 0.41 * (v.eye || 1.7), v.z], dx = c[0] - o[0], dy = c[1] - o[1], dz = c[2] - o[2], dist = Math.hypot(dx, dy, dz);
      if (dist >= DRONES.radius) continue;
      const cover = (blocked(o, c) ? 1 : 0) + (blocked(o, [v.x, v.y - 0.1, v.z]) ? 1 : 0);
      if (cover === 2) continue;
      const k = (1 - dist / DRONES.radius) * (cover ? 0.5 : 1);
      g.hurt(v, Math.round(DRONES.dmg * k), o);
      if (!v.alive) { if (raid) raid.kills++; continue; }
      let ux, uy, uz;
      if (dist < 0.5) { const a = Math.random() * 6.283; ux = Math.cos(a) * 0.78; uz = Math.sin(a) * 0.78; uy = 0.62; } else { ux = dx / dist; uy = dy / dist; uz = dz / dist; }
      const s = DRONES.push * k; g.knock(v, ux * s, Math.max(0, uy) * s + DRONES.pushUp * k, uz * s);
    }
    for (const o2 of drones.values()) if (Math.hypot(o2.x - at[0], o2.y - at[1], o2.z - at[2]) < 3.5) o2.fuse = true;   // the drones close by go off with it
  }

  // ---- the flight ----
  function launch(t) {
    const seek = pickSeek(t), ax = seek ? seek.x : g.area.cx, az = seek ? seek.z : g.area.cz, [sx, sz] = sideVec(raid.side);
    const back = DRONES.enterR * (0.85 + Math.random() * 0.3), lat = (Math.random() - 0.5) * 320;
    const x = Math.max(-EDGE, Math.min(EDGE, ax + sx * back - sz * lat)), z = Math.max(-EDGE, Math.min(EDGE, az + sz * back + sx * lat));
    const d = { id: did++, x, y: sky(x, z) + DRONES.alt + 25 + Math.random() * 25, z, vx: -sx * DRONES.speed, vy: 0, vz: -sz * DRONES.speed, mode: 'search',
      seek: seek ? seek.id : 0, sx: ax, sz: az, seekAt: t + 6000, alt: DRONES.alt * (0.8 + Math.random() * 0.45), orbit: Math.random() * 6.283, odir: Math.random() < 0.5 ? 1 : -1,
      scanAt: t + 1500 + Math.random() * 500, target: 0, strike: 'body', aim: null, seenAt: 0, checkAt: 0, hist: [], fuse: false, leaveAt: 0 };
    drones.set(d.id, d); raid.launched++;
  }
  function steer(d, vx, vy, vz, acc, dt) {
    let ax = vx - d.vx, ay = vy - d.vy, az = vz - d.vz; const a = Math.hypot(ax, ay, az), m = acc * dt;
    if (a > m) { ax *= m / a; ay *= m / a; az *= m / a; }
    d.vx += ax; d.vy += ay; d.vz += az;
  }
  // the height over the roofs ahead along the heading (hx, hz)
  function cruiseY(d, hx, hz) { let fl = -1e9; for (const s of [0, 12, 28, 48]) fl = Math.max(fl, sky(d.x + hx * s, d.z + hz * s)); return fl + d.alt; }
  function fly(d, t, dt) {
    if (d.fuse) { boom(d, [d.x, d.y, d.z]); return; }
    if (d.mode === 'dive') {
      const p = players.get(d.target);
      if (!p || !p.alive || t <= p.protectUntil) toSearch(d, t);
      else if (t >= d.checkAt) {
        d.checkAt = t + 150;
        const pt = seenPart(d, p);
        if (pt) {
          d.seenAt = t;
          if (d.strike === 'body') d.aim = pt;
          else if (Math.hypot(p.x - d.aim[0], p.z - d.aim[2]) > 6) { const f = facade(d, pt); if (f) d.aim = f; }   // he went off from that window: another one near him
        } else if (t - d.seenAt > 3000) toSearch(d, t);
      }
    }
    if (d.mode === 'dive') {
      const ax = d.aim[0] - d.x, ay = d.aim[1] - d.y, az = d.aim[2] - d.z, l = Math.hypot(ax, ay, az) || 1;
      if (d.strike === 'window' && l < Math.max(0.9, Math.hypot(d.vx, d.vy, d.vz) * dt)) { boom(d, d.aim); return; }   // at the glass, or past it with this very step (2 m at full speed)
      if (t - d.seenAt > 600 && l < 1.2) toSearch(d, t);   // at the spot he was last seen, and he is not there: up again
      else steer(d, ax / l * DRONES.diveSpeed, ay / l * DRONES.diveSpeed, az / l * DRONES.diveSpeed, DRONES.diveAccel, dt);
    }
    if (d.mode !== 'dive' && under(d.x, d.y, d.z)) { boom(d, [d.x, d.y, d.z]); return; }   // the dive through a window was broken off in the room (the victim is gone): it goes off there, a room is no place to search
    if (d.mode === 'search') {
      let p = players.get(d.seek);
      if (!p || !p.alive) { p = pickSeek(t); d.seek = p ? p.id : 0; d.seekAt = 0; }
      if (p && t >= d.seekAt) { d.sx = p.x + (Math.random() - 0.5) * 70; d.sz = p.z + (Math.random() - 0.5) * 70; d.seekAt = t + 5000 + Math.random() * 3000; }
      const dx = d.sx - d.x, dz = d.sz - d.z, dh = Math.hypot(dx, dz);
      let hx, hz, sp = DRONES.speed;
      if (dh > 90) { hx = dx / dh; hz = dz / dh; }
      else {   // over the spot: circles round it, 50 m out, looking down into the streets
        d.orbit += d.odir * dt * sp * 0.7 / 50;
        const ox = d.sx + Math.cos(d.orbit) * 50 - d.x, oz = d.sz + Math.sin(d.orbit) * 50 - d.z, ol = Math.hypot(ox, oz) || 1; hx = ox / ol; hz = oz / ol; sp *= 0.7;
      }
      steer(d, hx * sp, Math.max(-5, Math.min(8, (cruiseY(d, hx, hz) - d.y) * 0.9)), hz * sp, DRONES.accel, dt);
      if (t >= d.scanAt) { d.scanAt = t + 500; const v = scan(d, t); if (v) dive(d, v, t); }
    } else if (d.mode === 'leave') {
      const [sx, sz] = sideVec(raid ? raid.side : 0);
      steer(d, sx * DRONES.speed * 1.2, Math.max(-2, Math.min(8, (cruiseY(d, sx, sz) + 30 - d.y) * 0.5)), sz * DRONES.speed * 1.2, DRONES.accel, dt);
    }
    // the move: a dive ends on what it touches; the cruise never throws itself on a wall — it rises over it
    const sp = Math.hypot(d.vx, d.vy, d.vz), len = sp * dt;
    if (len > 1e-3) {
      const dir = [d.vx / sp, d.vy / sp, d.vz / sp], f = world.freePath([d.x, d.y, d.z], dir, len + 0.35);
      if (f < len + 0.35) {
        if (d.mode === 'dive') { const s = Math.max(0, f - 0.3); boom(d, [d.x + dir[0] * s, d.y + dir[1] * s, d.z + dir[2] * s]); return; }
        d.vx *= 0.3; d.vz *= 0.3; d.vy = Math.max(d.vy, 6); d.y += f > 0 ? d.vy * dt : 4;   // up over it (stuck in stone: lifted out)
      } else {
        const x = d.x + d.vx * dt, y = d.y + d.vy * dt, z = d.z + d.vz * dt;
        if (d.mode !== 'dive' && under(x, y, z)) { boom(d, [d.x, d.y, d.z]); return; }   // broken off at the very glass, too fast to turn away: it goes off in the window
        d.x = x; d.y = y; d.z = z;
      }
    }
    d.hist.push([t, d.x, d.y, d.z]); if (d.hist.length > 24) d.hist.shift();
    // the proximity fuse of a dive: any body within proxR of it (the capsule from the knees to the head)
    if (d.mode === 'dive') for (const v of players.values()) {
      if (!v.alive || t <= v.protectUntil || v.siege) continue;
      const top = v.y - 0.1, bot = v.y - (v.eye || 1.7) + 0.4, cy = Math.max(bot, Math.min(top, d.y));
      if (Math.hypot(v.x - d.x, cy - d.y, v.z - d.z) < DRONES.proxR) { boom(d, [d.x, d.y, d.z]); return; }
    }
  }
  // where a drone was at time T (the bullets judge it as the shooter saw it: the page draws it a lag behind)
  function posAt(d, T) {
    const h = d.hist; if (!h.length) return [d.x, d.y, d.z];
    if (T >= h[h.length - 1][0]) { const s = Math.min(0.3, (T - h[h.length - 1][0]) / 1000); return [d.x + d.vx * s, d.y + d.vy * s, d.z + d.vz * s]; }
    if (T <= h[0][0]) return [h[0][1], h[0][2], h[0][3]];
    for (let i = h.length - 1; i > 0; i--) if (h[i - 1][0] <= T) { const a = h[i - 1], b = h[i], k = (T - a[0]) / Math.max(1, b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; }
    return [d.x, d.y, d.z];
  }

  // ---- the clock ----
  let last = now();
  function step(t = now()) {
    const dt = Math.min(0.2, Math.max(0, (t - last) / 1000)); last = t;
    if (!raid) {
      if (g.evOn() && t >= nextAt - DRONES.warnMs && !g.busy() && [...players.values()].some(p => !p.bot)) start(t);
      return;
    }
    if (raid.phase !== 'end' && g.busy() === 'storm') finish(t, 'storm');   // the storm takes the field: the drones go home
    if (raid.phase === 'warn') { if (t >= raid.t0) begin(t); else if (t - raid.beat >= 1000) beat(t); return; }
    if (raid.phase === 'raid') {
      while (raid.pi < raid.plan.length && raid.plan[raid.pi] <= t) { raid.pi++; launch(t); }
      if (t >= raid.until) finish(t, 'time');
    }
    for (const d of [...drones.values()]) {
      fly(d, t, dt);
      if (d.mode === 'leave' && drones.has(d.id) && t - d.leaveAt > 25000) drones.delete(d.id);
    }
    if (raid.phase === 'end' && (!drones.size || t - raid.until > 30000)) { close(t); return; }
    if (t - raid.beat >= 1000) beat(t);
  }

  return {
    step, start, drones, posAt, pub,
    get raid() { return raid; },
    get nextAt() { return nextAt; },
    stop() { if (!raid) return false; const t = now(); if (raid.phase === 'warn') { finish(t, 'admin'); close(t); } else finish(t, 'admin'); return true; },
    next(ms) { if (raid) return false; nextAt = now() + Math.max(0, ms); return true; },
    reset() { const t = now(); if (raid) close(t); nextAt = t + DRONES.firstMs; },   // a new match: the schedule from its start
    // a bullet met drone d at `at`: it blows up there, the shooter earns his coins
    shotDown(d, at, by) { if (!drones.has(d.id)) return; if (raid) raid.downs++; if (by && g.earn) g.earn(by, ECON.drone, 'drone'); boom(d, at, by); },
    // the drones in the air for the snapshot: [id, x, y, z, heading, mode] (0 search, 1 dive, 2 leave)
    snap() { if (!drones.size) return undefined; const o = []; for (const d of drones.values()) o.push([d.id, r1(d.x), r1(d.y), r1(d.z), +Math.atan2(d.vx, d.vz).toFixed(2), d.mode === 'dive' ? 1 : d.mode === 'leave' ? 2 : 0]); return o; },
    STEP,
  };
}

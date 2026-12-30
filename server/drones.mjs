/* The «Горячие небеса» event: a raid of FPV kamikaze drones on the city (DRONES in combat.mjs holds the numbers; the
   page draws it in src/game/drones.js). The game (game.mjs) owns the bodies, the damage and the sockets; this module
   owns the raid: its schedule, the warning, the swarm and every drone's flight, sight, dive and blast.

   The schedule: DRONES.warnMs before the raid the siren sounds on every page and the chat names its plan and the sides of
   the city the drones come from; the raid lasts durMs. Like the other events it waits while another one holds the field
   (the storm, the race on the hill, the siege) and never runs with the bots alone.

   The plan (planRaid: all of it is drawn at the warning): countMin…countMax drones by one of RAID_PLANS — the odds are the
   admin's, the last plan does not come twice in a row — cut into waves, each with its moment, its sides, its formation,
   its height (low over the roofs, plain, high) and its crew: mixed, or as many of one kind as the deck has. A wave flies
   in groups. A group appears enterR metres out from a player on its side, high over the roofs, and holds its formation
   (the speed of its slowest, some of them round by a flank) until it is over him; there it breaks up and every drone
   hunts by itself. Who a group is sent to: the first one of a wave to the human sought by the fewest, the rest by lot (a
   human draws humanW times a bot's share, a player already sought by many draws fewer); in a hunt the whole wave goes
   after one. With airMax drones in the air the next groups wait for room.

   A drone's flight, every STEP: 'search' — it cruises to the spot of the player it seeks (the spot is refreshed every
   few seconds, a few dozen metres off), circles it at `alt` metres over the highest roof ahead and scans for a victim
   twice a second: any living body within `see` metres it has a clear line to (the walls stop the line, the leaves of
   foliage.mjs hide by their depth). Over a man in a house of several storeys the swarm goes down and searches it window by
   window, storey by storey, and a grenade, a smoke or a napalm draws the drones to itself: 'look', the low flight
   (drone-sweep.mjs). The cruise keeps over the roofs, the search outside the walls, but for the few that fly in through a
   broken window (inShare); a smoke hides a body from them all (SMOKE.hide, as from the players and the bots), and a body
   under a roof (roofOver of world.mjs) is seen only through a window or a door — then it dives either through that opening
   into him (throughShare) or into the window itself, the facade's point where the line enters the house. A body in
   the open it dives into straight. 'dive' — it flies at the aim at diveSpeed, turning no harder than diveAccel
   (a sidestep at the last moment can make it miss), re-sights its victim every 150 ms and follows him; it goes off on
   touching anything (a wall, the ground) or within proxR of any body. A victim lost from sight for 3 s sends it back
   to the search. 'leave' — the raid is over: it climbs away to where it came from and is gone.

   The kinds (DRONE_KINDS): the fast one and the heavy one fly the same with other numbers; the heavy one takes heavyHp of
   damage before it falls. The scout never dives: over the spot it hangs higher and sees farther, and a body it sees is
   called out — up to CALL drones near by turn to it, and a human is told he has been spotted.

   The blast is a grenade's (walls shield, two rays — chest and head), dmg at the heart falling to 0 at `radius`; it
   kills for nobody (W_DRONE: the kill feed names the drone) and sets off the drones close by. A bullet brings a drone
   down: the game's bullets meet it (shownAt: its place rewound by the shooter's lag, as the page draws it) and it blows
   up where it is hit; the shooter earns ECON.drone.

   The swarm of the quarantine (guard) comes for who crosses the line round the city, raid or no raid: border.mjs sends it
   and gives it its orders, `duty` — whom it may hit, whom it flies to, when it goes home. It flies, looks and goes off by
   the rules above, but it is no part of the raid: not among its numbers, not sent home by its end, worth no coins. */
import { DRONES, DRONE_KINDS, ECON, RAID_FORMS, RAID_PLANS, SMOKE, smokeDepth } from './combat.mjs';
import { createSweep } from './drone-sweep.mjs';
import { PANE_BLAST } from './panes.mjs';

const STEP = 50;   // ms: the flight's clock (game.mjs runs step on it)
const SIDES = ['севера', 'северо-востока', 'востока', 'юго-востока', 'юга', 'юго-запада', 'запада', 'северо-запада'];
const EDGE = 3300;   // the city is a square of ±3500 m: the groups appear within it
const SEND_R = 500;   // metres round a player within which his snapshots carry the drones: the page draws them to 450 (src/game/drones.js SHOW)
const CALL = 5, CALL_R = 700, CALL_MS = 4000;   // a scout's call: how many drones turn to the body it sees, from how far, how often
const LEVELS = { low: { name: ' на бреющем', k: 0.45 }, mid: { name: '', k: 1 }, high: { name: ' с большой высоты', k: 1.9 } };   // the height of a wave over the roofs, the share of DRONES.alt

const many = (n, one, few, lots) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : lots);
const CREW = { mix: ['', ''], fast: ['скоростной ', 'скоростных '], heavy: ['тяжёлый ', 'тяжёлых '] };
const swarmText = (n, lead = 'mix') => n + ' ' + many(n, ...CREW[lead], CREW[lead][1]) + many(n, 'дрон', 'дрона', 'дронов');
// «с севера», «с севера и юга», «со всех сторон»
export function fromText(sides) {
  if (!sides.length) return 'с разных сторон';
  if (sides.length > 4) return 'со всех сторон';
  const n = sides.map(k => SIDES[k]);
  return 'с ' + (n.length > 1 ? n.slice(0, -1).join(', ') + ' и ' + n[n.length - 1] : n[0]);
}

/* The plan of one raid: { kind, sides (announced; none: unknown), total, waves: [{ at (ms from the start), sides, form,
   level, lead, crew: [[side, [the kind of each drone]], …] (the groups), hunt, quiet (not announced) }] }.
   kind: one of RAID_PLANS, else it is drawn by the odds of cfg.plans, `last` left out while there is another. */
export function planRaid(cfg = DRONES, kind = '', last = '', rnd = Math.random) {
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[Math.floor(rnd() * a.length)], shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  if (!Object.hasOwn(RAID_PLANS, kind)) {
    let odds = Object.keys(RAID_PLANS).map(k => [k, cfg.plans[k] || 0]).filter(o => o[1] > 0);
    if (odds.length > 1) odds = odds.filter(o => o[0] !== last);
    let r = rnd() * odds.reduce((s, o) => s + o[1], 0); kind = odds.length ? odds[odds.length - 1][0] : 'waves';
    for (const [k, w] of odds) if ((r -= w) <= 0) { kind = k; break; }
  }
  const n = int(cfg.countMin, Math.max(cfg.countMin, cfg.countMax)), side = int(0, 7), span = cfg.durMs * cfg.waveShare;
  let W = Math.min(n, int(cfg.wavesMin, Math.max(cfg.wavesMin, cfg.wavesMax)));
  // the deck: the kinds of all the drones of the raid, their shares a little off the settings each time
  const some = share => Math.round(n * share * (0.6 + rnd() * 0.8)), deck = { heavy: some(cfg.mixHeavy), fast: some(cfg.mixFast), scout: some(cfg.mixScout), fpv: 0 };
  const extra = deck.heavy + deck.fast + deck.scout - n; if (extra > 0) for (const k of ['fast', 'heavy', 'scout']) deck[k] = Math.floor(deck[k] * n / (n + extra));
  deck.fpv = n - deck.heavy - deck.fast - deck.scout;
  const draw = () => { let r = rnd() * (deck.fpv + deck.fast + deck.heavy); for (const k of ['fast', 'heavy', 'fpv']) if (deck[k] && (r -= deck[k]) <= 0) { deck[k]--; return k; } return deck.fpv ? (deck.fpv--, 'fpv') : null; };
  // the waves by the plan: [the weight of its size, its moment 0…1, its sides]
  const even = (k, m) => (m > 1 ? k / (m - 1) : 0), opp = (side + 4) % 8; let sides = [side], rows;
  if (kind === 'growth') rows = Array.from({ length: W }, (_, i) => [i + 1, 1 - (1 - even(i, W)) ** 1.4, [side]]);   // the waves grow, the pauses shrink
  else if (kind === 'pincer') { sides = [side, rnd() < 0.7 ? opp : (side + pick([2, 3, 5, 6])) % 8]; rows = Array.from({ length: W }, (_, i) => [1, even(i, W), sides]); }
  else if (kind === 'ring') { sides = [0, 1, 2, 3, 4, 5, 6, 7]; W = Math.max(1, Math.min(W, Math.ceil(n / 8))); rows = Array.from({ length: W }, (_, i) => [1, even(i, W), shuffle([...sides])]); }
  else if (kind === 'stream') { W = Math.ceil(n / 2); rows = Array.from({ length: W }, (_, i) => [1, even(i, W), [(side + int(7, 9)) % 8]]); }
  else if (kind === 'strike') { W = Math.min(n, 3); rows = [[0.12, 0, [side]], [0.63, 0.3, [side]], [0.25, 1, [rnd() < 0.5 ? side : opp]]].slice(0, W); }
  else if (kind === 'hunt') rows = Array.from({ length: W }, (_, i) => [1, even(i, W), [(side + int(7, 9)) % 8]]);
  else if (kind === 'chaos') { sides = []; rows = Array.from({ length: W }, (_, i) => [0.4 + rnd() * 1.6, i ? Math.min(1, (i + (rnd() - 0.5) * 0.9) / Math.max(1, W - 1)) : 0, shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, pick([1, 1, 2, 3]))]); }
  else rows = Array.from({ length: W }, (_, i) => [W - i, even(i, W), [side]]);   // 'waves'
  // the sizes: one drone a wave at least, the rest by the weights
  const wsum = rows.reduce((s, r) => s + r[0], 0), size = rows.map(r => 1 + Math.floor((n - W) * r[0] / wsum));
  for (let left = n - size.reduce((s, k) => s + k, 0), i = 0; left > 0; left--, i = (i + 1) % W) size[kind === 'growth' ? W - 1 - i : i]++;
  let form = '';
  const waves = rows.map(([, at, ss], i) => {
    const quiet = kind === 'stream';
    form = pick((quiet ? ['string', 'pairs'] : Object.keys(RAID_FORMS)).filter(f => quiet || f !== form));
    const level = pick(['mid', 'mid', 'mid', 'low', 'low', 'high']);
    // the crew: the scouts are dealt over the first waves, then as many of the leading kind as there are, then by lot
    const crew = []; let lead = 'mix';
    const sc = kind === 'strike' ? (i ? 0 : deck.scout) : Math.ceil(deck.scout / Math.max(1, Math.ceil(W / 2) - i));
    for (let k = Math.min(sc, deck.scout, size[i]); k > 0; k--) { deck.scout--; crew.push('scout'); }
    const led = rnd() < 0.45 ? pick(['fast', 'fast', 'heavy']) : ''; let got = 0;
    if (led) while (crew.length < size[i] && deck[led]) { deck[led]--; crew.push(led); got++; }
    if (got > size[i] * 0.6) lead = led;
    while (crew.length < size[i]) { let k = draw(); if (!k) { deck.scout--; k = 'scout'; } crew.push(k); }
    // the groups: the crew dealt over the sides of the wave, each side's share cut to the size of the formation
    const groups = [], most = Math.max(1, Math.min(RAID_FORMS[form].max, Math.ceil(cfg.airMax / 4))), on = ss.slice(0, size[i]);   // most: with few allowed in the air the groups are small, or the scouts hanging there would leave them no room
    on.forEach((sd, j) => { const part = crew.filter((_, c) => c % on.length === j); const cut = Math.ceil(part.length / most); for (let c = 0; c < cut; c++) groups.push([sd, part.slice(Math.floor(part.length * c / cut), Math.floor(part.length * (c + 1) / cut))]); });
    return { at: Math.round(at * span), n: size[i], sides: on, form, level, lead, groups, hunt: kind === 'hunt', quiet };
  });
  return { kind, sides, total: n, waves: waves.sort((a, b) => a.at - b.at) };
}

/* g: the game's side of it — world (freePath, ground, roofOver, foliage), players, now(), all(msg), hurt(v, dmg, at)
   (a drone's blow: nobody's; the 4th: the weapon, if not W_DRONE), tell(p, msg) (a word to one player), knock(v, vx, vy, vz) (the blast's push), earn(p, coins, why), noise(x, y, z) (the bots
   hear the blast), evOn() (the admin's auto-run), busy() (the reason another event holds the field, or ''), fmtSpan(ms),
   cars(o, R, power) (what the blast does to the cars), smoke(t) (the cores of the smoke screens), panes (the broken windows, panes.mjs), area {cx, cz} (where to go with nobody on the field) */
export function createRaid(g) {
  const { world, players, now, all } = g;
  const drones = new Map();
  let fog = [];   // the smoke screens at this step
  let raid = null, lastPlan = '', seq = 1, did = 1, nextAt = now() + DRONES.firstMs;
  const r1 = v => Math.round(v * 10) / 10;
  const own = () => { let n = 0; for (const d of drones.values()) if (!d.duty) n++; return n; };   // the raid's own drones in the air
  const sight = d => (d.duty ? d.duty.see : DRONES.see) * d.K.see;
  const sky = (x, z) => { const gr = world.ground(x, z), r = world.roofOver ? world.roofOver(x, z) : null; return r != null && r > gr ? r : gr; };
  const sideVec = k => [Math.sin(k * Math.PI / 4), -Math.cos(k * Math.PI / 4)];   // toward where they come from: north is −z, east +x

  function pub(t = now()) {
    if (!raid) return null;
    const until = raid.phase === 'warn' ? raid.t0 : raid.until, w = raid.wave, sides = w && raid.phase === 'raid' ? w.sides : raid.plan.sides, P = RAID_PLANS[raid.plan.kind];
    return { id: raid.id, phase: raid.phase, left: Math.max(0, until - t), plan: raid.plan.kind, name: P.name, hint: P.hint, sides, from: fromText(sides), total: raid.total, air: own(), launched: raid.launched, downs: raid.downs, kills: raid.kills, durMs: DRONES.durMs,
      wave: w && !w.quiet ? { i: w.i, of: raid.plan.waves.length, text: w.text } : undefined };
  }
  const beat = t => { raid.beat = t; all({ t: 'drones', ...pub(t) }); };

  // the warning: the raid itself follows it warnMs later; kind: the plan the admin chose ('' — by lot). 'ok', or why not ('active', 'storm', 'siege', 'holy', 'round', 'no-players')
  function start(t, kind = '') {
    if (raid) return 'active';
    const b = g.busy(); if (b) return b;
    if (![...players.values()].some(p => !p.bot)) return 'no-players';   // the bots alone are not raided: nobody would see it
    const plan = planRaid(DRONES, kind, lastPlan); lastPlan = plan.kind;
    raid = { id: seq++, phase: 'warn', t0: t + DRONES.warnMs, until: 0, plan, total: plan.total, launched: 0, downs: 0, kills: 0, queue: [], wave: null, beat: t };
    beat(t);
    all({ t: 'chat', text: '🚨 Горячие небеса: через ' + g.fmtSpan(DRONES.warnMs) + ' налетят FPV-дроны камикадзе ' + fromText(plan.sides) + '. «' + RAID_PLANS[plan.kind].name + '» — ' + RAID_PLANS[plan.kind].hint + '. Уходите под крышу и держитесь подальше от окон' });
    return 'ok';
  }
  function begin(t) {
    raid.phase = 'raid'; raid.t0 = t; raid.until = t + DRONES.durMs;
    raid.plan.waves.forEach((w, i) => {
      w.i = i + 1; w.text = swarmText(w.n, w.lead) + ' ' + fromText(w.sides) + ', ' + RAID_FORMS[w.form].name + LEVELS[w.level].name;
      w.groups.forEach(([side, crew], j) => raid.queue.push({ at: t + w.at + (j ? Math.random() * 4000 : 0), w, side, crew, lead: !j }));   // the groups of a wave come within a few seconds
    });
    raid.queue.sort((a, b) => a.at - b.at);
    beat(t);
    all({ t: 'chat', text: '🚨 Горячие небеса: налёт! ' + swarmText(raid.total) + ' ' + fromText(raid.plan.sides) + ' — ' + g.fmtSpan(DRONES.durMs) + '. Дрон можно сбить выстрелом, отвлечь — гранатой, дымом или напалмом' });
  }
  // the raid is over (its time, the admin, the storm): the drones left fly home; the event ends once they are gone
  function finish(t, why) {
    if (!raid || raid.phase === 'end') return;
    const was = raid.phase; raid.phase = 'end'; raid.until = t;
    for (const d of drones.values()) { if (d.duty || d.job?.in) continue; if (d.mode === 'look') sweep.rise(d); d.job = d.lock = null; d.mode = 'leave'; d.leaveAt = t; }
    beat(t);
    if (was === 'warn') all({ t: 'chat', text: '🚨 Горячие небеса: налёт отменён' });
    else all({ t: 'chat', text: '🚨 Горячие небеса: отбой тревоги — сбито дронов: ' + raid.downs + (raid.kills ? ', погибших: ' + raid.kills : '') + (why === 'admin' ? ' (остановлено администрацией)' : '') });
  }
  function close(t) {
    for (const d of drones.values()) if (!d.duty) drones.delete(d.id); sweep.clear(); raid = null; nextAt = t + DRONES.gapMs;
    all({ t: 'dronesEnd' });
  }

  // ---- the victims: who a drone is sent to, and who it sees ----
  const divers = id => { let n = 0; for (const d of drones.values()) if (d.mode === 'dive' && d.target === id) n++; return n; };
  const free = (p, t) => p.alive && t > p.protectUntil && !p.siege;
  // human: the human sought by the fewest, if there is one in the field
  function pickSeek(human = false) {
    const cnt = new Map(); for (const d of drones.values()) if (d.seek) cnt.set(d.seek, (cnt.get(d.seek) || 0) + 1);
    if (human) {
      let best = null, least = 1e9;
      for (const p of players.values()) { if (p.bot || !p.alive || p.siege) continue; const n = (cnt.get(p.id) || 0) + Math.random(); if (n < least) { least = n; best = p; } }
      if (best) return best;
    }
    const c = []; let tot = 0;
    for (const p of players.values()) { if (!p.alive || p.siege) continue; const w = (p.bot ? 1 : DRONES.humanW) / (1 + (cnt.get(p.id) || 0)); c.push([p, w]); tot += w; }
    let r = Math.random() * tot; for (const [p, w] of c) if ((r -= w) <= 0) return p;
    return c.length ? c[c.length - 1][0] : null;
  }
  // the body part a drone at d sees: the chest, else the head (a body crouched behind a low wall), or null
  // (a smoke in the way hides both, by the rule of the bots: SMOKE.hide metres of its dense core)
  function seenPart(d, p) {
    for (const pt of [[p.x, p.y - 0.45 * (p.eye || 1.7), p.z], [p.x, p.y - 0.12, p.z]]) {
      const dx = pt[0] - d.x, dy = pt[1] - d.y, dz = pt[2] - d.z, l = Math.hypot(dx, dy, dz);
      if (l > sight(d)) return null;
      if (l > 1 && world.freePath([d.x, d.y, d.z], [dx / l, dy / l, dz / l], l) < l - 0.5) continue;
      if (fog.length && smokeDepth(fog, [d.x, d.y, d.z], pt) >= SMOKE.hide) continue;
      if (world.foliage && !d.duty) { const tau = world.foliage.depth([d.x, d.y, d.z], pt); if (tau > 0.05 && Math.random() > Math.exp(-tau)) continue; }   // the leaves hide: the deeper, the likelier unseen; the quarantine sees through them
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
  // see: how far, by(p): whom alone it looks at (the low flight)
  function scan(d, t, see = sight(d), by = null) {
    const c = [];
    for (const p of players.values()) { if (!free(p, t) || by && !by(p) || d.duty && !d.duty.prey(p, t)) continue; const dd = Math.hypot(p.x - d.x, p.y - d.y, p.z - d.z); if (dd < see) c.push([dd, p]); }
    c.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < c.length && i < 3; i++) { const p = c[i][1]; if (d.duty ? !d.duty.may(p, t, divers(p.id)) : d.K.k !== 'scout' && divers(p.id) >= DRONES.maxDive) continue; const pt = seenPart(d, p); if (pt) { d.duty?.saw(p, t); return { p, pt }; } }
    return null;
  }
  // a scout sees a body: the nearest drones still searching turn to it, and a human is told
  function callOut(d, p, t) {
    const near = [...drones.values()].filter(o => o.mode === 'search' && !o.duty && o.K.k !== 'scout' && o.seek !== p.id && Math.hypot(o.x - p.x, o.z - p.z) < CALL_R).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, CALL);
    for (const o of near) { o.grp = null; o.seek = p.id; o.sx = p.x + (Math.random() - 0.5) * 30; o.sz = p.z + (Math.random() - 0.5) * 30; o.seekAt = t + 8000; }
    d.seek = p.id; d.sx = p.x; d.sz = p.z; d.seekAt = t + 8000;
    if (!p.bot && near.length && g.tell && t >= (p.spottedAt || 0) + 12000) { p.spottedAt = t; g.tell(p, { t: 'dspot', n: near.length }); }
  }
  function dive(d, v, t) {
    d.mode = 'dive'; d.target = v.p.id; d.seenAt = t; d.checkAt = t + 150;
    d.strike = indoor(v.p) && Math.random() >= DRONES.throughShare ? 'window' : 'body';   // in a room: through the window into him, or into the window
    if (d.blind = !!v.blind) d.strike = 'window';
    d.aim = d.strike === 'window' ? facade(d, v.pt) || v.pt : v.pt; d.duty?.dived(v.p, t);
  }
  const toSearch = (d, t) => { d.mode = 'search'; d.target = 0; d.blind = false; d.scanAt = t + 600; d.seekAt = 0; sweep.rise(d); };
  const under = (x, y, z) => { const r = world.roofOver ? world.roofOver(x, z) : null; return r != null && y < r; };   // the point is in a room (or a passage under a house)

  const sweep = createSweep({ world, drones, players, under, sky, indoor, scan, dive, steer, boom: (d, at) => boom(d, at), tell: g.tell, all, panes: g.panes, ended: () => raid?.phase !== 'raid' });   // the low flight: the houses, the lures, the rooms

  // ---- the blast: a grenade's, nobody's ----
  function boom(d, at, by = null) {
    if (!drones.delete(d.id)) return;
    const t = now(), R = DRONES.radius * d.K.radius;
    all({ t: 'dboom', id: d.id, k: DRONE_KINDS.indexOf(d.K) || undefined, x: +at[0].toFixed(2), y: +at[1].toFixed(2), z: +at[2].toFixed(2), by: by ? by.id : undefined, bn: by ? by.name : undefined });
    if (g.noise) g.noise(at[0], at[1], at[2]);
    const blocked = (o, p) => { const bx = p[0] - o[0], by2 = p[1] - o[1], bz = p[2] - o[2], l = Math.hypot(bx, by2, bz); return l > 0.6 && world.freePath(o, [bx / l, by2 / l, bz / l], l) < l - 0.7; };
    const o = [at[0], at[1], at[2]], power = (d.duty ? d.duty.dmg : DRONES.dmg) * d.K.dmg, w = d.duty?.w; let missed = d.blind && !by ? d.target : 0;
    g.panes?.blast(at[0], at[1], at[2], PANE_BLAST.drone * d.K.radius);
    g.cars?.(o, R, d.K.dmg);   // the cars by it (game.mjs blastCars)
    for (const v of players.values()) {
      if (!v.alive || t <= v.protectUntil || v.siege) continue;
      const c = [v.x, v.y - 0.41 * (v.eye || 1.7), v.z], dx = c[0] - o[0], dy = c[1] - o[1], dz = c[2] - o[2], dist = Math.hypot(dx, dy, dz);
      if (dist >= R) continue;
      const head = [v.x, v.y - 0.1, v.z], through = g.through || (() => 1);   // through: the metal of the car he sits in (crew.mjs)
      const open = ((blocked(o, c) ? 0 : through(v, o, c)) + (blocked(o, head) ? 0 : through(v, o, head))) / 2;
      if (!open) continue;
      const k = (1 - dist / R) * open;
      if (v.id === missed) missed = 0;
      g.hurt(v, Math.round(power * k), o, w);
      if (!v.alive) { if (raid && !d.duty) raid.kills++; continue; }
      let ux, uy, uz;
      if (dist < 0.5) { const a = Math.random() * 6.283; ux = Math.cos(a) * 0.78; uz = Math.sin(a) * 0.78; uy = 0.62; } else { ux = dx / dist; uy = dy / dist; uz = dz / dist; }
      const s = DRONES.push * k; g.knock(v, ux * s, Math.max(0, uy) * s + DRONES.pushUp * k, uz * s);
    }
    const hid = players.get(missed); if (hid && d.duty.prey(hid, t)) g.hurt(hid, d.duty.blind, o, w);   // struck at the house he hides in: he feels it wherever he is there
    for (const o2 of drones.values()) if (Math.hypot(o2.x - at[0], o2.y - at[1], o2.z - at[2]) < 3.5) o2.fuse = true;   // the drones close by go off with it
  }

  // ---- the flight ----
  // a group flies in: in its formation, enterR out from the one it is sent to, some of them round by a flank
  function launch(e, t) {
    const { w, crew } = e, hunted = w.hunt && w.prey && players.get(w.prey), seek = hunted && hunted.alive && !hunted.siege ? hunted : pickSeek(e.lead);
    if (w.hunt && seek) w.prey = seek.id;
    if (raid.wave !== w) { raid.wave = w; raid.fresh = true; }
    const ax = seek ? seek.x : g.area.cx, az = seek ? seek.z : g.area.cz, [sx, sz] = sideVec(e.side), clamp = v => Math.max(-EDGE, Math.min(EDGE, v));
    const back = DRONES.enterR * (0.85 + Math.random() * 0.45), lat = (Math.random() - 0.5) * 320, x0 = clamp(ax + sx * back - sz * lat), z0 = clamp(az + sz * back + sx * lat);
    const bend = Math.random() < 0.4 ? (Math.random() < 0.5 ? 1 : -1) * (120 + Math.random() * 160) : 0;   // by a flank: over a point aside of the straight way
    const kinds = crew.map(k => DRONE_KINDS.find(K => K.k === k)), alt = DRONES.alt * LEVELS[w.level].k * (0.85 + Math.random() * 0.3), F = RAID_FORMS[w.form];
    const grp = { seek: seek ? seek.id : 0, x: ax, z: az, at: t + 6000, sp: DRONES.speed * Math.min(...kinds.map(K => K.speed)), way: bend ? [ax + sx * back * 0.45 - sz * bend, az + sz * back * 0.45 + sx * bend] : null };
    release(kinds, F, x0, z0, sx, sz, alt, { side: e.side, grp }, t); raid.launched += kinds.length;
  }
  // the drones of a group in the air: its first one over (x0, z0), the others in their places of the formation F behind it;
  // (sx, sz): to where they come from
  function release(kinds, F, x0, z0, sx, sz, alt, { side, grp, duty = null }, t) {
    kinds.forEach((K, i) => {
      const [f, s, up] = F.at(i, kinds.length), ox = -sx * f - sz * s + (Math.random() - 0.5) * 2, oz = -sz * f + sx * s + (Math.random() - 0.5) * 2, x = x0 + ox, z = z0 + oz, a = Math.max(10, alt * K.alt) + up;
      const d = { id: did++, K, hp: K.k === 'heavy' ? DRONES.heavyHp : 1, x, y: sky(x, z) + a + 15, z, vx: -sx * grp.sp, vy: 0, vz: -sz * grp.sp, mode: 'search', side, grp, ox, oz, way: grp.way,
        seek: grp.seek, sx: grp.x, sz: grp.z, seekAt: 0, alt: a, orbit: Math.random() * 6.283, odir: Math.random() < 0.5 ? 1 : -1,
        scanAt: t + 1500 + Math.random() * 500, target: 0, strike: 'body', aim: null, seenAt: 0, checkAt: 0, hist: [], fuse: false, leaveAt: 0, floor: 0, floorAt: 0,
        job: null, lock: null, sweepAt: 0, low: 0,   // the low flight (drone-sweep.mjs); low: the height it climbs to straight up before it flies on
        duty, blind: false, idleAt: 0 };   // of the quarantine: its orders, a strike at a house without seeing him, till when it waits over the line
      drones.set(d.id, d);
    });
  }
  // the swarm of the quarantine: crew (the kinds) out of [x, z], alt metres over the ground, to the player p
  function guard(duty, crew, [x0, z0], alt, p, t = now()) {
    const l = Math.hypot(x0 - p.x, z0 - p.z) || 1, sx = (x0 - p.x) / l, sz = (z0 - p.z) / l, kinds = crew.map(k => DRONE_KINDS.find(K => K.k === k));
    release(kinds, RAID_FORMS.swarm, x0, z0, sx, sz, alt, { side: (Math.round(Math.atan2(sx, -sz) / (Math.PI / 4)) + 8) % 8, duty, grp: { seek: p.id, x: p.x, z: p.z, at: t + 2000, sp: DRONES.speed * Math.min(...kinds.map(K => K.speed)), way: null } }, t);
  }
  function steer(d, vx, vy, vz, acc, dt) {
    let ax = vx - d.vx, ay = vy - d.vy, az = vz - d.vz; const a = Math.hypot(ax, ay, az), m = acc * dt;
    if (a > m) { ax *= m / a; ay *= m / a; az *= m / a; }
    d.vx += ax; d.vy += ay; d.vz += az;
  }
  // the height over the roofs ahead along the heading (hx, hz)
  function cruiseY(d, hx, hz, t) {
    if (t >= d.floorAt) { d.floorAt = t + 3 * STEP; d.floor = -1e9; for (const s of [0, 12, 28, 48]) d.floor = Math.max(d.floor, sky(d.x + hx * s, d.z + hz * s)); }   // the roofs ahead: every third step is enough
    return d.floor + d.alt;
  }
  function fly(d, t, dt) {
    if (d.fuse) { boom(d, [d.x, d.y, d.z]); return; }
    const hid = d.duty && (d.mode === 'search' || d.mode === 'look') && !d.low && d.duty.lost(d, t);
    if (hid) { d.job = d.lock = d.grp = null; dive(d, { p: hid, pt: [hid.x, hid.y - 0.45 * (hid.eye || 1.7), hid.z], blind: true }, t); }
    if (d.mode === 'dive') {
      const p = players.get(d.target);
      if (!p || !p.alive || t <= p.protectUntil || d.duty && !d.duty.prey(p, t)) toSearch(d, t);
      else if (d.blind) d.seenAt = t;   // to the wall nearest him, seen or not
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
      else { const v = DRONES.diveSpeed * d.K.dive; steer(d, ax / l * v, ay / l * v, az / l * v, DRONES.diveAccel * d.K.turn, dt); }
    }
    if (d.mode !== 'dive' && !d.job?.in && under(d.x, d.y, d.z)) { boom(d, [d.x, d.y, d.z]); return; }   // the dive through a window was broken off in the room (the victim is gone): it goes off there, a room is no place to search
    if (d.mode === 'look') { sweep.fly(d, t, dt); if (!drones.has(d.id)) return; }
    else if (d.low && d.mode !== 'dive') { if (d.y > d.low - 1) d.low = 0; steer(d, 0, 9, 0, DRONES.accel * d.K.turn, dt); }   // out from between the houses first
    else if (d.mode === 'search') {
      const q = d.grp, scout = d.K.k === 'scout'; let hx, hz, sp = DRONES.speed * d.K.speed;
      if (q) {   // in the formation: the group's spot (or the point of the flank first), its own place in it, the speed of the slowest
        if (t >= q.at) { const p = players.get(q.seek); q.at = t + 5000 + Math.random() * 3000; if (p && p.alive && (!d.duty || d.duty.on(p))) { q.x = p.x + (Math.random() - 0.5) * 60; q.z = p.z + (Math.random() - 0.5) * 60; } }
        const dx = (d.way ? d.way[0] : q.x) + d.ox - d.x, dz = (d.way ? d.way[1] : q.z) + d.oz - d.z, dh = Math.hypot(dx, dz) || 1;
        if (d.way && dh < 50) d.way = null; else if (!d.way && dh < 110) { d.grp = null; d.sx = q.x; d.sz = q.z; d.seekAt = t + 3000 + Math.random() * 3000; }
        hx = dx / dh; hz = dz / dh; sp = q.sp;
      } else {
        let p = players.get(d.seek);
        if (d.duty) {   // nobody behind the line any more: it waits over the spot a little, then home
          if (!p || !d.duty.on(p)) { p = d.duty.near(d); if (p) { d.seek = p.id; d.seekAt = 0; } else if (!d.idleAt) d.idleAt = t + d.duty.hold; else if (t >= d.idleAt) { d.mode = 'leave'; d.leaveAt = t; } }
          if (p) d.idleAt = 0;
        } else if (!p || !p.alive) { p = pickSeek(); d.seek = p ? p.id : 0; d.seekAt = 0; }
        if (p && t >= d.seekAt) { const k = d.duty ? 0.3 : 1; d.sx = p.x + (Math.random() - 0.5) * 70 * k; d.sz = p.z + (Math.random() - 0.5) * 70 * k; d.seekAt = t + (5000 + Math.random() * 3000) * k; }
        const dx = d.sx - d.x, dz = d.sz - d.z, dh = Math.hypot(dx, dz), R = scout ? 75 : d.duty ? d.duty.orbit : 50;
        if (dh > R + 40) { hx = dx / dh; hz = dz / dh; }
        else {   // over the spot: circles round it, R metres out, looking down into the streets
          d.orbit += d.odir * dt * sp * 0.7 / R;
          if (p && !scout) { if (!d.sweepAt) d.sweepAt = t + 500 + Math.random() * 4000; else if (t >= d.sweepAt) { d.sweepAt = t + 1000; if (sweep.house(d, p, t)) return; } }   // one by one down to the windows of his house
          const ox = d.sx + Math.cos(d.orbit) * R - d.x, oz = d.sz + Math.sin(d.orbit) * R - d.z, ol = Math.hypot(ox, oz) || 1; hx = ox / ol; hz = oz / ol; sp *= 0.7;
        }
      }
      steer(d, hx * sp, Math.max(-5, Math.min(8, (cruiseY(d, hx, hz, t) - d.y) * 0.9)), hz * sp, DRONES.accel * d.K.turn, dt);
      if (t >= d.scanAt) { d.scanAt = t + 500; const v = scan(d, t); if (v) { if (scout) { callOut(d, v.p, t); d.scanAt = t + CALL_MS; } else { d.grp = null; dive(d, v, t); } } }
    } else if (d.mode === 'leave') {
      const [sx, sz] = sideVec(d.side);
      steer(d, sx * DRONES.speed * 1.2, Math.max(-2, Math.min(8, (cruiseY(d, sx, sz, t) + 30 - d.y) * 0.5)), sz * DRONES.speed * 1.2, DRONES.accel, dt);
    }
    // the move: a dive ends on what it touches; the cruise never throws itself on a wall — it rises over it
    const sp = Math.hypot(d.vx, d.vy, d.vz), len = sp * dt;
    if (len > 1e-3) {
      const dir = [d.vx / sp, d.vy / sp, d.vz / sp], nose = d.job?.in ? 0.12 : 0.35, f = world.freePath([d.x, d.y, d.z], dir, len + nose);   // in a room it creeps past the jambs
      if (f < len + nose) {
        if (d.mode === 'dive') { const s = Math.max(0, f - 0.3); boom(d, [d.x + dir[0] * s, d.y + dir[1] * s, d.z + dir[2] * s]); return; }
        if (d.job?.in) { sweep.bump(d, t); return; }   // in a room there is no way up
        d.vx *= 0.3; d.vz *= 0.3; d.vy = Math.max(d.vy, 6); d.y += f > 0 ? d.vy * dt : 4;   // up over it (stuck in stone: lifted out)
        if (d.mode === 'look') sweep.bump(d, t);
      } else {
        const x = d.x + d.vx * dt, y = d.y + d.vy * dt, z = d.z + d.vz * dt;
        if (d.mode !== 'dive' && !d.job?.in && under(x, y, z)) { boom(d, [d.x, d.y, d.z]); return; }   // broken off at the very glass, too fast to turn away: it goes off in the window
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

  // where the snapshots of the moment T have it: a step before, between two steps of its flight and not at the last one
  // (the even step, even.mjs). The bullets judge it there
  const shownAt = (d, T) => posAt(d, T - STEP);

  // ---- the clock ----
  let last = now();
  // guards: those of the quarantine, or those of the raid
  function flight(t, dt, guards) {
    for (const d of [...drones.values()]) {
      if (!!d.duty !== guards) continue;
      fly(d, t, dt);
      if (d.mode === 'leave' && drones.has(d.id) && t - d.leaveAt > 25000) drones.delete(d.id);
    }
  }
  function step(t = now()) {
    const dt = Math.min(0.2, Math.max(0, (t - last) / 1000)); last = t;
    if (drones.size) flight(t, dt, true);
    if (!raid) {
      if (g.evOn() && t >= nextAt - DRONES.warnMs && !g.busy() && [...players.values()].some(p => !p.bot)) start(t);
      return;
    }
    if (raid.phase !== 'end' && g.busy() === 'storm') finish(t, 'storm');   // the storm takes the field: the drones go home
    if (raid.phase === 'warn') { if (t >= raid.t0) begin(t); else if (t - raid.beat >= 1000) beat(t); return; }
    if (raid.phase === 'raid') {
      while (raid.queue.length && raid.queue[0].at <= t && (!own() || own() + raid.queue[0].crew.length <= DRONES.airMax)) launch(raid.queue.shift(), t);
      if (t >= raid.until) finish(t, 'time');
    }
    fog = g.smoke ? g.smoke(t) : [];
    flight(t, dt, false);
    if (raid.phase === 'end' && (!own() || t - raid.until > 30000)) { close(t); return; }
    if (raid.fresh || t - raid.beat >= 1000) { raid.fresh = false; beat(t); }   // a new wave is called out at once
  }

  return {
    step, start, guard, drones, posAt, shownAt, pub,
    get raid() { return raid; },
    get nextAt() { return nextAt; },
    stop() { if (!raid) return false; const t = now(); if (raid.phase === 'warn') { finish(t, 'admin'); close(t); } else finish(t, 'admin'); return true; },
    next(ms) { if (raid) return false; nextAt = now() + Math.max(0, ms); return true; },
    reset() { const t = now(); lastPlan = ''; if (raid) close(t); drones.clear(); nextAt = t + DRONES.firstMs; },   // a new match: the schedule from its start
    // a bullet of dmg met drone d at `at`: a heavy one stands the first few; downed, it blows up there and the shooter earns his coins. true: it is down
    shot(d, at, by, dmg = Infinity) {
      if (!drones.has(d.id)) return false;
      if (d.K.k === 'heavy' && (d.hp -= dmg) > 0) return false;
      if (raid && !d.duty) raid.downs++; if (by && g.earn && !d.duty) g.earn(by, Math.round(ECON.drone * d.K.coins), 'drone'); boom(d, at, by); return true;
    },
    // a grenade, a smoke or a napalm went off there: the drones near by turn to it for ms (drone-sweep.mjs); how many
    lure(x, y, z, ms) { return drones.size ? sweep.lure(x, y, z, ms, now()) : 0; },
    // the drones in the air for the snapshot: [id, x, y, z, heading, mode (0 search, 1 dive or about to, 2 leave, 3 looks into the windows: turned to them by the heading), kind (DRONE_KINDS)]
    snap(t = now()) { if (!drones.size) return undefined; const o = []; for (const d of drones.values()) o.push([d.id, ...shownAt(d, t).map(r1), +(d.job?.face ?? Math.atan2(d.vx, d.vz)).toFixed(2), d.mode === 'dive' || d.lock ? 1 : d.mode === 'leave' ? 2 : d.job?.face != null ? 3 : 0, DRONE_KINDS.indexOf(d.K)]); return o; },
    // the rows of that list a page at (x, z) can draw or hear: with a hundred in the air the rest is only traffic
    near(rows, x, z) { return rows && rows.filter(r => Math.abs(r[1] - x) < SEND_R && Math.abs(r[3] - z) < SEND_R); },
    STEP,
  };
}

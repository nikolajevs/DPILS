/* The combat tests, no browser needed: node tools/combat-test.mjs (CI runs it after npm run check).
   1. The hitbox geometry (rayHit from server/combat.mjs): the zones, the crouch, the legs apart, the heading.
   2. The server rules (createGame over a fake flat world with a controlled clock): damage by zone, the shotgun,
      walls and hill slopes (the refined freePath), the spawn protection, teammates (a team of the players — there
      are no sides), and the lag compensation of
      the position, the eye height and the heading. The bullets fly (g.stepBullets drives them by the test clock),
      so each shot is given the time to reach its target before the hit is read.
   2c. The blast push (g.stepNades drives the fuse by the test clock): the explosion throws the living away and up,
      the push fades with distance, stops at walls, spares teammates and the dead; a bot slides on the server.
   2d. The grenade meets the players and the bullets: it bounces off a body (enemy or teammate, not the thrower)
      without hurting, and a bullet that meets it in the air detonates it — the blast stays the thrower's.
   2e. The fall damage: the client reports the height it landed from, the server caps it by the drop it saw itself;
      a jump is free, a long fall kills, the spawn protection does not shield from one's own fall; a bot walks off
      an edge and falls for real (g.stepBots drives its think by the test clock), a slope is walked without damage.
   2e'. The public transport (traffic): the page reports a tram, a bus or a train meeting its own player or a bot it
      sees; the server hurts by the speed (no killer credited), throws the body off, keeps the pause, refuses another
      human, a body far from the reported place, a crawling vehicle and the spawn protection.
   2f. The wall chord (shotPath): a thin shed is punched through by the weapon's budget, the speed cut by the chord
      spent; a thick wall stays solid; the budget carries across houses; the kill carries the bullet's own vector.
   2f'. The fences (src/world/fence-shots.mjs): concrete, brick, a plinth and a pier stop the bullet at the face;
      profiled sheet, boards and slats are punched at their cost of the budget, the shotgun dies at the sheet; mesh
      passes; a look (sightPath) stops at the sheet and the boards, not at slats or mesh; a target behind the sheet
      takes the punched damage, behind a brick wall nothing.
   2f''. The grenades and the fences: thrown at brick it bounces back (the touch is the fence's, of brick), a lob
      clears a 2 m fence, the wire mesh gives (a weaker spring), a hedge catches it at its leaves, a rolling one stays
      on its side, the top of a wall holds it and the thin edge of a sheet tips it off, a pier throws it back, the
      launcher's round strikes at the face, a throw from against the fence starts off it (in the game too: it goes
      off on the thrower's side), the wire of a dog park; a bullet and a look pass a hedge.
   2g. The grenade bounces about the normal of the outline edge it crossed (a 45° bastion face), not the world axes.
   2h. The blast judges two rays, chest and head: one hidden is half the blow, both hidden is a bunker.
   2i. The drag: v(s) = v0·e^(−k·s), damage as v²/v0², the longer flight time, one formula for server, page and bots.
   2j. The player cap: 64 places for the people only, the bots have a cap of their own beside them, bot names stay
      unique past the name list, a human joins a server full of bots and no bot goes, the 65th human is refused.
   2l. The ready belt and the backpack stores: three kits and two grenades of a kind are ready, the surplus rides
      in the pack and refills the belt as it is spent (also on respawn); the sights live in the pack — mounting
      frees the cell, a swap returns the old sight to it, a full pack refuses the take-off.
   2l'. The health comes back by itself (g.stepRegen by the test clock): nothing before the wait is over, then point by
      point up to the full, the nearer the slower; new damage starts the wait again; a bot heals the same, the dead do not.
   2m. The match of the server and its «Шторм» (opts.match, storm.mjs): two hours from a whole multiple, the door
      open for 30 minutes (then only the players of the match come back), the storm in the last 20 — its first
      circle holds the whole field, nine nested stages and the sudden death fit the window, the final point is
      random open ground, never a house; the fallen of the fight stand up for it, the burn outside hurts (no kill
      credit), no respawn, the one it took cannot come back, the last survivor (the last team) wins and the guns
      go cold until the next match, which brings everybody back with the door open; a bot outside runs in.
   3. Bots spare each other outside events. A real cargo fight on a flat arena (12 s of the virtual clock)
      checks that bots still see, shoot and kill each other in the event.
   3d. The bots' eyes: noticing takes a moment (field of view, distance, stillness, a crouch), a shot is heard, leaves
      hide (server/foliage.mjs); a marksman climbs a fire ladder onto a roof and down; the RG-6 at a man on a roof and
      behind a wall. */
import { smokeFill, smokeLay, smokeTable } from '../src/render/smoke-fog.mjs';
import { ARMS, DRONE_KINDS, RAID_FORMS, RAID_PLANS, BOT_HUBS, BULLET_G, CARGO, DOME_RISE, DRONES, FALL, GL, HIT, HOLY, INV, WEAPONS, NADE, NADE_STEP, NAPALM, REGEN, RELOAD_MS, regenRate, RESERVE, RICO, SIEGE, SMOKE, SPAWN, TRANSIT_HIT, W_BUS, W_DRONE, W_FALL, W_GL, W_TRAIN, W_TRAM, armOf, bulletAt, bulletDir, bulletDrop, canRicochet, dragDist, dragTime, dragVel, fireHeat, fireUnder, flightDist, flightTime, napalmCells, rayHit, ricochetDir, smokeCore, smokeDepth, zoneDmg } from '../server/combat.mjs';
import { fromText, planRaid } from '../server/drones.mjs';
import { createGame, MUZZLE } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';
import { FEED, GUN, coneOf, kickOf, magMost, reloadAll, reloadMs, sightOf, wallCost } from '../server/gunplay.mjs';
import { fenceIndex } from '../src/world/fence-shots.mjs';
import { OC_RAIL, OC_RAIL_H } from '../src/world/landmark-fences.mjs';
import { canopyPlate } from '../src/buildings/warehouses.mjs';
import { makeFoliage } from '../server/foliage.mjs';
import { MATCH as MATCHC, STORM as STORMC, matchAt, pickFinal, stageCircle, stormField, stormPlan, stormRadii } from '../server/storm.mjs';
import { dayPhase } from '../server/daycycle.mjs';
import { mapLoot } from '../server/loot.mjs';
import { packLoot, unpackLoot } from '../src/game/loot-list.mjs';
import { PLACES } from '../src/ui/places.mjs';
import { tableAfter } from '../server/wire.mjs';
import { wait } from './clock.mjs';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const near = (a, b, eps) => Math.abs(a - b) <= eps;
// one pellet's damage at s metres from the barrel: the drag takes v²/v0² = e^(−2k·s), a punched wall its factor squared
const dmgAt = (w, s, zone = 0, f = 1) => Math.round(zoneDmg(WEAPONS[w], zone) * Math.exp(-2 * (WEAPONS[w].drag || 0) * s) * f * f);

/* ---------- 1. the geometry ---------- */
console.log('hitbox geometry (rayHit):');
{
  const stand = { x: 0, y: 1.7, z: 0, eye: 1.7, yaw: 0 }, o = [0, 1.7, 20];
  const at = (tx, ty, tz) => { const dx = tx - o[0], dy = ty - o[1], dz = tz - o[2], l = Math.hypot(dx, dy, dz); return [dx / l, dy / l, dz / l]; };
  const hit = (p, tx, ty, tz, len = 100) => rayHit(o, at(tx, ty, tz), len, p);
  ok(hit(stand, 0, 1.6, 0)?.zone === 1, 'the head centre is a head hit');
  ok(hit(stand, 0, 1.1, 0)?.zone === 0, 'the chest is a torso hit');
  ok(hit(stand, HIT.legOff, 0.4, 0)?.zone === 2, 'the leg is a leg hit');
  ok(hit(stand, 0, 0.4, 0) === null, 'between the legs the ray passes');
  ok(hit(stand, 0.45, 1.1, 0) === null, '0.45 m beside the chest misses (the old capsule hit)');
  ok(hit(stand, 0.2, 1.1, 0)?.zone === 0, '0.2 m beside the chest still hits');
  ok(hit(stand, 0, 2.0, 0) === null, 'above the head misses');
  ok(hit(stand, 0, 1.1, 0, 5) === null, 'a ray shorter than the distance misses');
  const crouch = { x: 0, y: 1.1, z: 0, eye: 1.1, yaw: 0 };
  ok(hit(crouch, 0, 1.0, 0)?.zone === 1, 'the crouched head is lower and still a head');
  ok(hit(crouch, 0, 1.6, 0) === null, 'the standing head height misses a crouched player');
  ok(hit(crouch, 0, 0.7, 0)?.zone === 0, 'the crouched torso is shorter');
  const turned = { x: 0, y: 1.7, z: 0, eye: 1.7, yaw: Math.PI / 2 };
  ok(hit(turned, 0, 0.4, HIT.legOff)?.zone === 2, 'the legs turn with the heading');
  ok(hit(turned, HIT.legOff, 0.4, 0) === null, 'the old leg line is now the gap');
}

/* ---------- the helpers for the game tests ---------- */
// Only for synchronous decisions. Restore the random source even if the scenario throws.
function withRandom(random, run) {
  const saved = Math.random;
  Math.random = random;
  try { return run(); } finally { Math.random = saved; }
}

function flatWorld(buildingAt = () => null, ground = () => 0, water = null) {
  const phys = makePhysics(buildingAt, ground, water);
  return { ...phys, ground, buildingAt, walkable: (x, z) => !buildingAt(x, z) && ground(x, z) > -2 };
}
function conn() {
  const msgs = [];
  return { msgs, send: m => msgs.push(JSON.parse(m)), close() {}, last: t => [...msgs].reverse().find(m => m.t === t), all: t => msgs.filter(m => m.t === t) };
}
const msg = (c, m) => c.handle.message(JSON.stringify(m));
const seat = (g, c) => { c.handle = g.attach(c); return c; };
// equip a gun for the test: only two weapons ride on the player (loadout), the rest in the pack — swap the wanted one in
const arm = (c, w, slot = 0) => { if (!c.handle.player.loadout.includes(w)) msg(c, { t: 'swap', w, slot }); };
const base = (cx, cz, r) => [[cx - r, cz - r], [cx + r, cz - r], [cx + r, cz + r], [cx - r, cz + r]];
// the teams of the players: there are no sides — the only allies are the members of one team (ally in game.mjs). A test
// game gets fake accounts (the key is the account's nick) and the clans lookup of server/index.mjs; with the accounts on,
// every join of that game carries its key. teams: { nick: 'TAG' } — the unit of a team is 'c' + TAG (unitOf)
const teamed = teams => ({ accounts: { byKey: k => (typeof k === 'string' && k ? { name: k } : null) }, clans: n => (teams[n] ? { id: teams[n], tag: teams[n], name: 'Команда ' + teams[n] } : null) });

/* ---------- 2. the server rules ---------- */
console.log('server rules (createGame, controlled clock):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'test', ...teamed({ shooter: 'DVN', mate: 'DVN' }) });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', key: 'shooter', name: 'РЎС‚СЂРµР»РѕРє', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', key: 'target', name: 'РњРёС€РµРЅСЊ', x: 0, z: -20, yaw: 0 });
  const bid = B.handle.player.id;
  ok(!('team' in B.handle.player) && !('teams' in A.last('hello')), 'no sides: nobody is put on a red or a blue team');
  clock += 3000;   // past the spawn protection
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -20, yaw: 0, pitch: 0 });
  const aim = (tx, ty, tz) => { const dx = tx, dy = ty - 1.7, dz = tz, l = Math.hypot(dx, dy, dz); return [dx / l, dy / l, dz / l, +l.toFixed(2), bid]; };
  const shootAt = (tx, ty, tz, w = 0) => { const n = A.all('hit').length; msg(A, { t: 'shoot', w, rays: [aim(tx, ty, tz)] }); clock += 120; g.stepBullets(); const h = A.all('hit'); return h.length > n ? h[h.length - 1] : null; };
  const hp = () => B.handle.player.hp;

  const s20 = 20 - MUZZLE, dH = dmgAt(0, s20, 1), dB = dmgAt(0, s20), dL = dmgAt(0, s20, 2), dA = dmgAt(0, s20, 3);
  ok(dH >= 100, 'an AK headshot at 20 m kills by itself (no helmets): ' + dH);
  let h = shootAt(0, 1.1, -20);
  ok(h && !h.head && h.zone === 0 && h.dmg === dB && hp() === 100 - dB, 'torso shot: 22 at the muzzle, less downrange', JSON.stringify(h));
  h = shootAt(HIT.legOff, 0.4, -20);
  ok(h && h.zone === 2 && h.dmg === dL && hp() === 100 - dB - dL, 'leg shot: 75 % of the body damage', JSON.stringify(h));
  h = shootAt(0.3, 1.25, -20);   // the right elbow, out beside the chest (the target faces away: its right is +x)
  ok(h && h.zone === 3 && h.dmg === dA && hp() === 100 - dB - dL - dA, 'arm shot: 80 % of the body damage', JSON.stringify(h));
  ok(shootAt(0.45, 1.1, -20) === null && hp() === 100 - dB - dL - dA, '0.45 m beside the body misses');
  { const n = A.all('hit').length; msg(A, { t: 'shoot', w: 0, rays: [aim(0, 1.1, -20)], stop: [10] }); clock += 120; g.stepBullets();
    ok(A.all('hit').length === n && hp() === 100 - dB - dL - dA, 'a parked car or a trunk the page met first (stop) takes the bullet'); }
  ok(shootAt(0, 0.4, -20) === null, 'between the legs misses');
  const left = hp();
  h = shootAt(0, 1.6, -20);
  ok(h && h.head && h.zone === 1 && h.kill && h.dmg === left && hp() <= 0, 'head shot: one AK bullet kills, the hit reports the hp it took', JSON.stringify(h));
  ok(B.all('kill').some(m => m.victim === bid && m.head), 'the kill went to everybody, a headshot');
  clock += 3000;   // the respawn cooldown
  msg(B, { t: 'respawn' });
  ok(shootAt(0, 1.1, -20) === null, 'the spawn protection holds');
  clock += 3000;
  msg(B, { t: 'state', x: 0, y: 1.7, z: -20, yaw: 0, pitch: 0 });
  ok(shootAt(0, 1.1, -20) !== null, 'after the protection the hit counts');

  // the crouch: the server takes the eye height from the state and shrinks the boxes with it
  msg(B, { t: 'state', x: 0, y: 1.1, z: -20, h: 1.1, yaw: 0, pitch: 0 });
  clock += 300;   // let the lag-compensation window pass the crouch, so the shots see the crouched target
  ok(shootAt(0, 1.6, -20) === null, 'the standing head height misses the crouched target');
  h = shootAt(0, 1.0, -20);
  ok(h && h.head && h.kill, 'the crouched head is hit at 1.0 m (and the headshot kills)');
  clock += 3000; msg(B, { t: 'respawn' }); clock += 3000;   // up again, past the protection
  msg(B, { t: 'state', x: 0, y: 1.7, z: -20, h: 1.7, yaw: 0, pitch: 0 });

  // the arms swing with the aim: aiming 60° up lifts the left hand off the line of the chest
  clock += 300;
  const armAt = (pitch, tx, ty) => { msg(B, { t: 'state', x: 0, y: 1.7, z: -20, h: 1.7, yaw: Math.PI, pitch }); clock += 300; return shootAt(tx, ty, -19.5); };
  h = armAt(0, -0.05, 1.46);   // facing the shooter: the left hand on the handguard, half a metre ahead of the chest
  ok(h && h.zone === 3, 'the left hand on the handguard is an arm hit', JSON.stringify(h));
  clock += 3000; msg(B, { t: 'respawn' }); clock += 3000;
  h = armAt(1.0, -0.05, 1.46);
  ok(!h || h.zone !== 3, 'aiming up the hand is no longer there', JSON.stringify(h));
  clock += 3000; msg(B, { t: 'respawn' }); clock += 3000;
  msg(B, { t: 'state', x: 0, y: 1.7, z: -20, h: 1.7, yaw: 0, pitch: 0 });

  // a member of the shooter's team between him and the target does not stop the bullet
  const C = seat(g, conn());
  msg(C, { t: 'join', key: 'mate', name: 'РЎРІРѕР№', x: 0, z: -10, yaw: 0 });
  clock += 3000;
  h = shootAt(0, 1.1, -20);
  ok(h && h.id === bid, 'the bullet passes through a teammate');
  g.stop();
}
{
  // the wall: the refined freePath stops the ray at the face, the grace is 5 cm
  let clock = 1e6;
  const house = (x, z) => (Math.abs(x) < 3 && z > -13 && z < -7) ? { top: 12 } : null;
  const g = createGame({ world: flatWorld(house), area: { cx: 0, cz: 0 }, now: () => clock, name: 'wall' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'РЎС‚СЂРµР»РѕРє', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'РњРёС€РµРЅСЊ', x: 0, z: -20, yaw: 0 });
  const bid = B.handle.player.id;
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  const aim = (tx, ty, tz) => { const dx = tx, dy = ty - 1.7, dz = tz, l = Math.hypot(dx, dy, dz); return [dx / l, dy / l, dz / l, +l.toFixed(2), bid]; };
  const shootAt = (tx, ty, tz) => { const n = A.all('hit').length; msg(A, { t: 'shoot', w: 0, rays: [aim(tx, ty, tz)] }); clock += 120; g.stepBullets(); const h = A.all('hit'); return h.length > n ? h[h.length - 1] : null; };
  ok(shootAt(0, 1.1, -20) === null, 'the house stops the hit');
  const len = A.last('shot').rays[0][3];
  ok(near(len, 7 - MUZZLE, 0.15), 'the tracer stops at the wall face, measured from the barrel (~6.4 m)', String(len));
  msg(B, { t: 'state', x: 0, y: 1.7, z: -6.8, yaw: 0, pitch: 0 });
  ok(shootAt(0, 1.1, -6.8) !== null, 'a target just in front of the wall is hit');
  msg(B, { t: 'state', x: 0, y: 1.7, z: -7.4, yaw: 0, pitch: 0 });
  clock += 300;   // let the lag-compensation window pass the move, so the shot sees the target behind the wall
  ok(shootAt(0, 1.1, -7.4) === null, 'a target just behind the wall is not');
  g.stop();
}
{
  // point-blank: the shooter leans on the wall (the face 0.4 m from the eye, nearer than the 0.6 m barrel).
  // The old scan started at 2 m and let such a wall shoot through; now the muzzle rests on the face and the flight is zero.
  let clock = 1e6;
  const house = (x, z) => (Math.abs(x) < 3 && z > -6 && z < -0.4) ? { top: 12 } : null;
  const g = createGame({ world: flatWorld(house), area: { cx: 0, cz: 0 }, now: () => clock, name: 'lean' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Мишень', x: 0, z: -2, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -2, yaw: 0, pitch: 0 });
  const n = A.all('hit').length;
  msg(A, { t: 'shoot', w: 0, rays: [[0, 0, -1]] });
  const len = A.last('shot').rays[0][3];
  clock += 120; g.stepBullets();
  ok(A.all('hit').length === n, 'leaning on the wall: the target behind it is not hit');
  ok(near(len, 0, 0.05), 'leaning on the wall: the muzzle rests on the face, the flight is zero', String(len));
  ok(near(makePhysics(house, () => 0).freePath([0, 1.7, 0], [0, 0, -1], 160), 0.4, 0.05), 'freePath: the near face to 5 cm');
  g.stop();
}
{
  // the corner clip: a 0.7 m slab the ray enters at 0.5 m and leaves at 1.2 m — both before the old first sample at 2 m,
  // so the old scan saw open air past it and shot straight through. The near scan must stop at the 0.5 m face.
  let clock = 1e6;
  const slab = (x, z) => (Math.abs(x) < 3 && z > -1.2 && z < -0.5) ? { top: 12 } : null;
  const g = createGame({ world: flatWorld(slab), area: { cx: 0, cz: 0 }, now: () => clock, name: 'clip' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Мишень', x: 0, z: -3, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -3, yaw: 0, pitch: 0 });
  const n = A.all('hit').length;
  msg(A, { t: 'shoot', w: 0, rays: [[0, 0, -1]] });
  const len = A.last('shot').rays[0][3];
  clock += 120; g.stepBullets();
  ok(A.all('hit').length === n, 'the corner clip no longer shoots through the slab');
  ok(near(len, 0, 0.05), 'the clip: the 0.6 m barrel is past the 0.5 m face, the flight is zero', String(len));
  ok(near(makePhysics(slab, () => 0).freePath([0, 1.7, 0], [0, 0, -1], 160), 0.5, 0.05), 'freePath: the slab face to 5 cm');
  ok(makePhysics(slab, () => 0).freePath([0, 1.7, -0.8], [0, 0, -1], 160) === 0, 'freePath: an origin inside stone dies at once');
  g.stop();
}
{
  // the hill slope: the ground itself stops the ray now, and a target on top of the hill can be hit
  let clock = 1e6;
  const hill = (x, z) => z < -10 ? (-z - 10) * 0.5 : 0;
  const g = createGame({ world: flatWorld(() => null, hill), area: { cx: 0, cz: 0 }, now: () => clock, name: 'hill' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'РЎС‚СЂРµР»РѕРє', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'РњРёС€РµРЅСЊ', x: 0, z: -20, yaw: 0 });
  const bid = B.handle.player.id;
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  const aim = (tx, ty, tz) => { const dx = tx, dy = ty - 1.7, dz = tz, l = Math.hypot(dx, dy, dz); return [dx / l, dy / l, dz / l, +l.toFixed(2), bid]; };
  const shootAt = (tx, ty, tz) => { const n = A.all('hit').length; msg(A, { t: 'shoot', w: 0, rays: [aim(tx, ty, tz)] }); clock += 120; g.stepBullets(); const h = A.all('hit'); return h.length > n ? h[h.length - 1] : null; };
  ok(shootAt(0, 1.1, -20) === null, 'the hill slope stops a flat shot');
  const len = A.last('shot').rays[0][3];
  ok(near(len, 12.64 - MUZZLE, 0.2), 'the tracer stops on the slope (~12 m from the barrel for the slightly downward aim)', String(len));
  msg(B, { t: 'state', x: 0, y: hill(0, -20) + 1.7, z: -20, yaw: 0, pitch: 0 });
  ok(shootAt(0, hill(0, -20) + 1.1, -20) !== null, 'a target on top of the hill is hit over the slope');
  g.stop();
}
{
  // the lag compensation: the position, the eye height and the heading are rewound, not taken as of now
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'lag' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'РЎС‚СЂРµР»РѕРє', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'РњРёС€РµРЅСЊ', x: 0, z: -20, yaw: 0 });
  const bid = B.handle.player.id;
  msg(A, { t: 'ping', rtt: 60 });   // the lag becomes 120 + 30 = 150 ms
  clock += 3000;
  const aim = (tx, ty, tz) => { const dx = tx, dy = ty - 1.7, dz = tz, l = Math.hypot(dx, dy, dz); return [dx / l, dy / l, dz / l, +l.toFixed(2), bid]; };
  const shootAt = (tx, ty, tz) => { const n = A.all('hit').length; msg(A, { t: 'shoot', w: 0, rays: [aim(tx, ty, tz)] }); clock += 120; g.stepBullets(); const h = A.all('hit'); return h.length > n ? h[h.length - 1] : null; };
  const two = (r1, r2) => { const n = A.all('hit').length; msg(A, { t: 'shoot', w: 0, rays: [r1, r2] }); clock += 120; g.stepBullets(); const h = A.all('hit'); return h.length > n ? h[h.length - 1] : null; };
  const t0 = clock;
  msg(B, { t: 'state', x: 0, y: 1.7, z: -20, yaw: 0, pitch: 0 });
  clock = t0 + 100;
  msg(B, { t: 'state', x: 3, y: 1.7, z: -20, yaw: 0, pitch: 0 });
  clock = t0 + 200;   // the shot looks back to t0 + 50: the target stood at x = 1.5
  let h = two(aim(1.5, 1.1, -20), aim(3, 1.1, -20));
  const dLag = dmgAt(0, Math.hypot(1.5, 0.6, 20) - MUZZLE);
  ok(h && h.dmg === dLag && B.handle.player.hp === 100 - dLag, 'only the ray at the rewound position hits, the one at the current position misses', JSON.stringify(h));
  // the eye height is rewound too: the target crouched back then, stands now
  const t1 = clock;
  msg(B, { t: 'state', x: 3, y: 1.1, z: -20, h: 1.1, yaw: 0, pitch: 0 });
  clock = t1 + 100;
  msg(B, { t: 'state', x: 3, y: 1.7, z: -20, h: 1.7, yaw: 0, pitch: 0 });
  clock = t1 + 200;   // back then the eye was at ~1.4: the head centre at ~1.3
  h = two(aim(3, 1.3, -20), aim(3, 1.6, -20));
  ok(h && h.head && h.kill && h.dmg === 100 - dLag && dmgAt(0, Math.hypot(3, 0.4, 20) - MUZZLE, 1) >= 100 - dLag, 'the crouch of 150 ms ago is honoured: the head at 1.3 m hits, the standing head height of now misses', JSON.stringify(h));
  g.stop();
}
{
  // the shotgun: every pellet is judged by itself, the falloff applies, the damages add up
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'shotgun' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'РЎС‚СЂРµР»РѕРє', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'РњРёС€РµРЅСЊ', x: 0, z: -20, yaw: 0 });
  const bid = B.handle.player.id;
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -20, yaw: 0, pitch: 0 });
  const W = WEAPONS[1], l = Math.hypot(0.6, 20), d = [0, -0.6 / l, -20 / l];
  arm(A, 1);   // the shotgun rides in the pack by default: equip it first
  msg(A, { t: 'shoot', w: 1, rays: Array.from({ length: W.pellets }, () => [d[0], d[1], d[2], +l.toFixed(2), bid]) });
  clock += 120; g.stepBullets();   // let the pellets fly the 20 m and land
  const h = A.last('hit');
  const want = Math.round(W.pellets * W.dmg * Math.exp(-2 * W.drag * (l - MUZZLE)));
  ok(h && h.dmg === want && B.handle.player.hp === 100 - want, `eight pellets at 20 m: ${want} damage (the drag replaces the linear falloff)`, JSON.stringify(h));
  g.stop();
}
{
  // the flight time: nothing lands at the click; the bhit and the damage come when the bullet arrives (55.4 m from the barrel at 715 m/s ≈ 80 ms)
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'flight' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Мишень', x: 0, z: -56, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -56, yaw: 0, pitch: 0 });
  const L = Math.hypot(0.6, 56), d = [0, -0.6 / L, -56 / L];   // aim at the chest, not the head
  msg(A, { t: 'shoot', w: 0, rays: [d] });
  ok(A.all('hit').length === 0 && B.all('hurt').length === 0 && A.all('bhit').length === 0, 'at the click nothing has landed yet');
  clock += 50; g.stepBullets();   // 36 m of the 56
  ok(A.all('hit').length === 0 && A.all('bhit').length === 0, 'at 50 ms the bullet is still in the air');
  clock += 60; g.stepBullets();   // past the 80 ms of flight
  const h = A.last('hit'), b = A.last('bhit');
  const dFly = dmgAt(0, L - MUZZLE);
  ok(h && h.dmg === dFly && B.handle.player.hp === 100 - dFly, 'the damage lands when the bullet arrives, weakened by the drag', JSON.stringify(h));
  ok(b && near(b.d, 56 - MUZZLE, 0.5) && b.v === B.handle.player.id, 'bhit reports the body at ~55.4 m from the barrel', JSON.stringify(b));
  g.stop();
}
/* ---------- 2a. the bullet's fall: gravity on the arc, holdover, the ground catching a long flat shot ---------- */
console.log('bullet drop (gravity, holdover, determinism):');
{
  // the arc itself: a bullet at 400 m (820 m/s, 0.49 s) sinks ~1.17 m, and the tangent bends down with it
  ok(near(bulletDrop(400, 820), 0.5 * BULLET_G * (400 / 820) ** 2, 1e-9) && near(bulletDrop(400, 820), 1.167, 0.01), 'the sniper bullet falls ~1.17 m at 400 m', String(bulletDrop(400, 820)));
  const p = bulletAt([0, 1.7, 0], [0, 0, -1], 400, 820);
  ok(near(p[1], 1.7 - 1.167, 0.01) && p[2] === -400, 'bulletAt rides the arc, not the straight line', JSON.stringify(p));
  const t = bulletDir([0, 0, -1], 400, 820);
  ok(t[1] < -0.005 && near(Math.hypot(...t), 1, 1e-9), 'the tangent at 400 m points down and stays unit', JSON.stringify(t));
  ok(bulletDrop(20, 560) < 0.01, 'at 20 m the rifle drop is under a centimetre — close fights unchanged');
}
{
  // the sniper at 400 m: a flat aim at the chest hits the dirt; the same aim lifted by the drop hits the chest
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'drop' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Мишень', x: 0, z: -400, yaw: 0 });
  const bid = B.handle.player.id;
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -400, yaw: 0, pitch: 0 });
  const aim = (tx, ty, tz) => { const dx = tx, dy = ty - 1.7, dz = tz, l = Math.hypot(dx, dy, dz); return [dx / l, dy / l, dz / l]; };
  const fly = (ray, w, ms) => { arm(A, w); const n = A.all('bhit').length; msg(A, { t: 'shoot', w, rays: [ray] }); clock += ms; g.stepBullets(); const b = A.all('bhit'); return b.length > n ? b[b.length - 1] : null; };
  ok(fly(aim(0, 1.1, -400), 2, 600) === null, 'a flat sniper aim at 400 m misses: the bullet is ~1.17 m low');
  const wall = A.last('shot').rays[0][3];
  ok(wall < 400, 'the fallen bullet meets the ground before 400 m', String(wall));
  clock += 1400;   // past the sniper's gapMs
  const hold = bulletDrop(400, WEAPONS[2].vel, WEAPONS[2].drag);
  const b = fly(aim(0, 1.1 + hold, -400), 2, 600);
  ok(b && b.v === bid && near(b.d, 400, 1) && near(b.at[1], 1.1, 0.06), 'the holdover aim hits the chest at 400 m', JSON.stringify(b));
  const h = A.last('hit');
  ok(h && h.dmg === dmgAt(2, 400 - MUZZLE), 'the sniper body damage at 400 m: ~90 % left after the drag', JSON.stringify(h));
  clock += 1400;
  const hb = fly(aim(0, 1.6 + bulletDrop(400, WEAPONS[2].vel, WEAPONS[2].drag), -400), 2, 600);
  ok(hb && hb.zone === 1 && A.last('hit').kill, 'the head holdover at 400 m kills', JSON.stringify(hb));
  g.stop();
}
{
  // the bot's formula: aim lifted by the drop of the straight distance hits at the hard bot's sniper range (130 m)
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'bothold' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Мишень', x: 0, z: -130, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -130, yaw: 0, pitch: 0 });
  const aimY = 1.7 - 0.56, dy2 = aimY - 1.7, d3 = Math.hypot(130, dy2), hold = bulletDrop(d3, WEAPONS[2].vel, WEAPONS[2].drag);
  const pitch = Math.asin((dy2 + hold) / d3), cp = Math.cos(pitch);
  arm(A, 2);
  msg(A, { t: 'shoot', w: 2, rays: [[0, Math.sin(pitch), -cp]] });
  clock += 300; g.stepBullets();
  ok(A.last('hit') && A.last('hit').dmg === dmgAt(2, d3 - MUZZLE), 'the bots\' holdover formula (drag included) lands the 130 m chest shot', JSON.stringify(A.last('hit')));
  g.stop();
}
{
  // a long flat shot from low: the ground catches the arc sooner than the straight line (eye 1.0 m, 820 m/s → ~370 m)
  const phys = makePhysics(() => null, () => 0);
  const straight = phys.freePath([0, 1.0, 0], [0, 0, -1], 500);
  const arc = phys.freePath([0, 1.0, 0], [0, 0, -1], 500, 820);
  ok(straight === 500, 'the straight sight line stays open');
  ok(near(arc, 820 * Math.sqrt(2 * 1.0 / BULLET_G), 1.5), 'the falling arc meets the ground at ~370 m', String(arc));
}
{
  // determinism: the same shot in two identical games lands at the same point to the millimetre
  const run = () => {
    let clock = 1e6;
    const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'det' });
    const A = seat(g, conn()), B = seat(g, conn());
    msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
    msg(B, { t: 'join', name: 'Мишень', x: 2, z: -300, yaw: 0.4 });
    clock += 3000;
    msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
    msg(B, { t: 'state', x: 2, y: 1.7, z: -300, yaw: 0.4, pitch: 0 });
    const ty = 1.2 + bulletDrop(300, WEAPONS[2].vel, WEAPONS[2].drag), l = Math.hypot(2, ty - 1.7, 300);
    arm(A, 2);
    msg(A, { t: 'shoot', w: 2, rays: [[2 / l, (ty - 1.7) / l, -300 / l]] });
    for (let i = 0; i < 12; i++) { clock += 50; g.stepBullets(); }   // the same 30 Hz-ish stepping both times
    const b = A.last('bhit'); g.stop(); return b && JSON.stringify(b);
  };
  const r1 = run(), r2 = run();
  ok(r1 && r1 === r2, 'two identical games land the bullet at the identical point', r1 + ' / ' + r2);
}
{
  // the refined freePath on its own
  const house = (x, z) => (Math.abs(x) < 3 && z > -13 && z < -7) ? { top: 12 } : null;
  const hill = (x, z) => z < -10 ? (-z - 10) * 0.5 : 0;
  ok(near(makePhysics(house, () => 0).freePath([0, 1.7, 0], [0, 0, -1], 160), 7, 0.05), 'freePath: the wall face to 5 cm');
  ok(near(makePhysics(() => null, hill).freePath([0, 1.7, 0], [0, 0, -1], 160), 13.4, 0.05), 'freePath: the slope to 5 cm');
  ok(makePhysics(() => null, () => 0).freePath([0, 1.7, 0], [0, 0, -1], 160) === 160, 'freePath: an open field stays open');
}
{
  // the contour is solid at a height: a canopy on posts is open at the ground (a shot and a walker pass under),
  // its plate stops what comes at it, at any height of the ground; a passage cut out of a footprint is walkable and shootable
  for (const g of [0, 20, -3]) {
    const plate = { ring: [-3, -13, 3, -13, 3, -7, -3, -7], top: 5, ...canopyPlate(5, g) }, at = `canopy, the ground at ${g} m: `;
    const C = makePhysics((x, z, y = null) => (Math.abs(x) < 3 && z > -13 && z < -7 && y != null && y >= plate.y0 ? plate : null), () => g);
    ok(C.freePath([0, g + 1.7, 0], [0, 0, -1], 160) === 160, at + 'a shot at 1.7 m passes under the open roof');
    ok(C.walkable(0, -10) === g > -2, at + 'the ground under it is walkable');
    ok(near(C.freePath([0, g + 8, -10], [0, -1, 0], 20), 3, 0.02) && near(C.freePath([0, g + 1.7, -10], [0, 1, 0], 20), 3.05, 0.02), at + 'its plate stops a look from above and from below');
    ok(C.shotPath([0, g + 8, -10], [0, -1, 0], 7, 560, 0.0012, 0.45).walls.length === 1 && C.shotPath([0, g + 8, -10], [0, -1, 0], 7, 430, 0.002, 0.2).dist < 3.1, at + 'a rifle punches the plate, a pistol does not');
    const toss = (p, v) => { const n = { p, v }; for (let i = 0; i < 60; i++) { C.stepNade(n, 1 / 30, 18); if (n.bounce) return { ...n.bounce, y: n.p[1] - g }; } return null; };
    const dn = toss([0, g + 6, -10], [0, -5, 0]), up = toss([0, g + 1.7, -10], [0, 14, 0]);
    ok(dn && dn.kind === 'roof' && near(dn.y, 5.15, 0.06), at + 'a grenade from above lands on the roof', JSON.stringify(dn));
    ok(up && up.kind === 'wall' && up.y < 4.75 && up.y > 4, at + 'a grenade from below knocks on it and falls back', JSON.stringify(up));
  }
  const passage = (x, z, y = 1) => (Math.abs(x) < 3 && z > -13 && z < -7 && Math.abs(x) >= 1) ? { top: 12 } : null;
  const P = makePhysics(passage, () => 0);
  ok(P.freePath([0, 1.7, 0], [0, 0, -1], 160) === 160, 'passage: a shot down the hole passes');
  ok(P.walkable(0, -10), 'passage: the hole is walkable');
  ok(!P.walkable(2, -10), 'passage: the wall beside the hole is not');
}

/* ---------- 2b. the grenade step (stepNade): bounces, slopes, rolling, the touch events ---------- */
console.log('grenade physics (stepNade):');
{
  const run = (phys, n, steps) => { let ev = null; for (let i = 0; i < steps; i++) { phys.stepNade(n, 1 / 30, 18); if (n.bounce && !ev) ev = n.bounce; } return ev; };
  // flat: it bounces, reports the touch, and settles on the ground as before
  const F = makePhysics(() => null, () => 0);
  const f = { p: [0, 3, 0], v: [2, 0, 0] };
  const fe = run(F, f, 240);
  ok(fe && fe.kind === 'ground', 'flat: the touch reports a ground bounce', JSON.stringify(fe));
  ok(f.v[1] === 0 && Math.abs(f.v[0]) < 0.05 && near(f.p[1], 0.12, 0.01), 'flat: it settles on the ground', JSON.stringify(f.p));
  // a slope: the bounce reflects about the normal and the settled grenade rolls downhill
  const S = makePhysics(() => null, (x) => 0.5 * x);
  const s = { p: [2, 3, 2], v: [0, 0, 0] };
  const se = run(S, s, 90);
  ok(se && se.kind === 'ground', 'slope: the touch reports a ground bounce', JSON.stringify(se));
  ok(s.p[0] < 2 && s.v[0] <= 0.001, 'slope: it bounces and rolls downhill (-x)', JSON.stringify(s.p));
  // a wall turns the way back and reports a wall touch
  const W = makePhysics((x, z) => (x > 1 && x < 3 && z > -1 && z < 1) ? { top: 12 } : null, () => 0);
  const w = { p: [0, 1, 0], v: [10, 0, 0] };
  const we = run(W, w, 30);
  ok(we && we.kind === 'wall', 'wall: the touch reports a wall', JSON.stringify(we));
  ok(w.v[0] < 0, 'wall: the way is turned back');
  // a roof reports a roof touch
  const R = makePhysics((x, z) => (Math.abs(x) < 2 && Math.abs(z) < 2) ? { top: 12 } : null, () => 0);
  const r = { p: [0, 13, 0], v: [0, -5, 0] };
  const re = run(R, r, 30);
  ok(re && re.kind === 'roof', 'roof: the touch reports a roof', JSON.stringify(re));
  // no tunnelling: the strongest throw (0.8 m a step) meets a 0.4 m fence wall instead of jumping it, at any height and offset
  const fence = { top: 3, ring: [5, -3, 5.4, -3, 5.4, 3, 5, 3] }, FW = makePhysics((x, z) => (x > 5 && x < 5.4 && Math.abs(z) < 3) ? fence : null, () => 0);
  let through = 0;
  for (let k = 0; k < 40; k++) { const t = { p: [0, 1.2, (k - 20) * 0.1], v: [NADE.maxSpeed, 1 + k * 0.05, 0] }; run(FW, t, 30); if (t.p[0] > 5.4) through++; }
  ok(through === 0, 'sub-steps: no full-speed throw passes a 0.4 m wall', String(through));
  // the roll: a grenade thrown along flat ground lands, rolls on a few metres past its first touch, and lies still
  const fl = { p: [0, 1.5, 0], v: [10, 2, 0] }, F2 = makePhysics(() => null, () => 0);
  let land = null; for (let i = 0; i < 150 && !fl.rest; i++) { F2.stepNade(fl, NADE_STEP, NADE.g); if (fl.touch && land == null) land = fl.p[0]; }
  ok(land != null && fl.p[0] - land > 1.5 && fl.p[0] - land < 8, 'roll: it rolls on 1.5–8 m past its first touch', JSON.stringify({ land, end: fl.p[0] }));
  ok(fl.rest && fl.v[0] === 0 && near(fl.p[1], 0.12, 0.001), 'roll: then it lies still on the ground', JSON.stringify(fl));
  ok(fl.s && Math.abs(fl.s[2]) < 1e-9, 'roll: the spin is gone with the speed', JSON.stringify(fl.s));
  // a rolling grenade turns as it rolls: right after the touch its spin matches its speed (no skid)
  const sk = { p: [0, 0.3, 0], v: [6, -3, 0] }, F3 = makePhysics(() => null, () => 0);
  for (let i = 0; i < 6; i++) F3.stepNade(sk, NADE_STEP, NADE.g);
  ok(near(-sk.s[2], sk.v[0], 0.05), 'roll: after the touch the spin rolls with the speed (s = N × v)', JSON.stringify({ v: sk.v, s: sk.s }));
  // gentle ground holds it, a rampart rolls it down, faster the steeper
  const settle = tn => { const P = makePhysics(() => null, x => -tn * x), n = { p: [0, 0.2, 0], v: [0, 0, 0] }; run(P, n, 90); return n.p[0]; };
  ok(settle(0.12) < 0.05, 'slope: a 7° slope holds a grenade put on it', String(settle(0.12)));
  ok(settle(0.5) > 2 && settle(0.8) > settle(0.5), 'slope: it rolls down a rampart, farther down a steeper one', settle(0.5) + ' ' + settle(0.8));
  // the air: a long throw comes down short of the airless arc
  const air = { p: [0, 1.5, 0], v: [20, 8, 0] }, F4 = makePhysics(() => null, () => 0); let lx = null;
  for (let i = 0; i < 90 && lx == null; i++) { F4.stepNade(air, NADE_STEP, NADE.g); if (air.touch) lx = air.p[0]; }
  const tf = (8 + Math.sqrt(64 + 2 * NADE.g * 1.38)) / NADE.g;
  ok(lx != null && lx < 20 * tf - 0.3 && lx > 20 * tf - 3, 'drag: a 20 m/s throw lands a little short of the airless arc', JSON.stringify({ lx, airless: 20 * tf }));
  // the water: it plunges in (a 'water' touch), sinks no faster than NADE.water.sink and lies at NADE.water.depth
  const WP = makePhysics(() => null, () => -5, (x) => x > 3 ? -5 : null);
  const wn = { p: [0, -3, 0], v: [6, 2, 0] }; let we2 = null, vmax = 0;
  for (let i = 0; i < 75; i++) { WP.stepNade(wn, NADE_STEP, NADE.g); if (wn.bounce && !we2) we2 = wn.bounce; if (wn.wet && i > 10) vmax = Math.max(vmax, -wn.v[1]); }
  ok(we2 && we2.kind === 'water' && wn.wet, 'water: it plunges in', JSON.stringify(we2));
  ok(vmax <= NADE.water.sink + 0.3, 'water: it sinks no faster than the water lets it', String(vmax));
  ok(wn.rest && near(wn.p[1], -5 - NADE.water.depth, 0.001), 'water: it lies on the bottom', JSON.stringify(wn.p));
  const bank = makePhysics(() => null, x => x > 3 ? -4.5 : -5, x => x > 3 ? -5 : null), bn = { p: [0, -3, 0], v: [6, 2, 0] };   // a bank the outline runs up (0.5 m over the water): ground
  run(bank, bn, 75); ok(!bn.wet, 'water: a bank inside the outline stays ground', JSON.stringify(bn.p));
}

/* ---------- 2b'. the server flies the grenade by the clock; a frag under water hurts nobody ---------- */
console.log('grenade: the clock of the flight, the water:');
{
  // late, early and bunched ticks (a stall of 300 ms among them) fly it exactly as even ones: it lies on the same spot
  const fly = ticks => {
    let clock = 1e6;
    const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'nadeclock' });
    const A = seat(g, conn()), B = seat(g, conn());
    msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 }); msg(B, { t: 'join', name: 'Мишень', x: 40, z: 40, yaw: 0 });
    clock += 3000; msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
    msg(A, { t: 'throw', dx: 0, dy: 0.3, dz: -1, sp: 8 });
    for (const dt of ticks) { clock += dt; g.stepNades(); }
    g.stop(); return A.last('boom');
  };
  const even = fly(Array(96).fill(1000 / 30)), jit = [];
  for (let s = 0, i = 0; s < 3200; i++) { const dt = [12, 61, 33, 5, 48, 300, 20, 41][i % 8]; jit.push(dt); s += dt; }
  const odd = fly(jit);
  ok(even && odd && Math.abs(even.x - odd.x) < 1e-9 && Math.abs(even.z - odd.z) < 1e-9, 'the flight goes by the clock, not by the ticks', JSON.stringify({ even, odd }));
}
{
  // a frag that plunges into the water throws a column of water ('boom' with the surface) and hurts nobody;
  // the same throw onto dry ground hurts the player beside it
  const blow = wet => {
    let clock = 1e6;
    const g = createGame({ world: flatWorld(() => null, () => 0, wet ? ((x, z) => z < -4 ? 0 : null) : null), area: { cx: 0, cz: 0 }, now: () => clock, name: 'nadewet' });
    const A = seat(g, conn()), B = seat(g, conn());
    msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 }); msg(B, { t: 'join', name: 'Мишень', x: 3, z: -3, yaw: 0 });
    clock += 3000;
    msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 }); msg(B, { t: 'state', x: 3, y: 1.7, z: -3, yaw: 0, pitch: 0 });
    msg(A, { t: 'throw', dx: 0, dy: 0.2, dz: -1, sp: 9 });
    for (let i = 0; i < 90; i++) { clock += 1000 / 30; g.stepNades(); }
    g.stop(); return { boom: A.last('boom'), hp: B.handle.player.hp, push: B.all('push').length };
  };
  const w = blow(true), d = blow(false);
  ok(w.boom && w.boom.w === 0 && w.boom.y < -NADE.water.depth + 0.2, 'water: the frag goes off on the bottom, the surface in the message', JSON.stringify(w.boom));
  ok(w.hp === 100 && w.push === 0, 'water: the blast under water hurts and throws nobody', JSON.stringify(w));
  ok(d.boom && d.boom.w === undefined && d.hp < 100, 'water: the same throw onto dry ground hurts', JSON.stringify(d));
}

/* ---------- 2c. the blast push: the explosion throws the living ---------- */
console.log('blast push (explode):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'push', ...teamed({ thrower: 'DVN', mate: 'DVN' }) });
  const A = seat(g, conn()), B = seat(g, conn()), E = seat(g, conn()), T = seat(g, conn());
  msg(A, { t: 'join', key: 'thrower', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', key: 'target', name: 'Мишень', x: 0, z: -3, yaw: 0 });
  msg(E, { t: 'join', key: 'far', name: 'Далеко', x: 0, z: -6.5, yaw: 0 });
  msg(T, { t: 'join', key: 'mate', name: 'Свой', x: 1, z: -1, yaw: 0 });
  clock += 3000;   // past the spawn protection
  for (const [c, x, z] of [[A, 0, 0], [B, 0, -3], [E, 0, -6.5], [T, 1, -1]]) msg(c, { t: 'state', x, y: 1.7, z, yaw: 0, pitch: 0 });
  msg(A, { t: 'throw', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });   // straight down: it settles at the thrower's feet
  for (let i = 0; i < 90; i++) { clock += 1000 / 30; g.stepNades(); }   // 3 s: past the 2.5 s fuse
  const pb = B.last('push'), pa = A.last('push'), pe = E.last('push');
  ok(pb && pb.vz < -5 && pb.vy > 1, 'the blast 3 m away throws away and up', JSON.stringify(pb));
  ok(pa && pa.vy > 4, 'the thrower is thrown up too (the self blast, half force)', JSON.stringify(pa));
  ok(pe && Math.hypot(pe.vx, pe.vy, pe.vz) < Math.hypot(pb.vx, pb.vy, pb.vz), 'the push fades with distance', JSON.stringify(pe));
  ok(T.all('push').length === 0 && T.all('hurt').length === 0, 'the teammate is not pushed');
  ok(B.handle.player.hp > 0 && B.handle.player.hp < 100, 'the blast at 3 m hurts but does not kill', String(B.handle.player.hp));
  g.stop();
}
{
  // the wall shields from the push as from the damage
  let clock = 1e6;
  const house = (x, z) => (Math.abs(x) < 4 && z > -4 && z < -2) ? { top: 12 } : null;
  const g = createGame({ world: flatWorld(house), area: { cx: 0, cz: 0 }, now: () => clock, name: 'pushwall' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Мишень', x: 0, z: -6, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -6, yaw: 0, pitch: 0 });
  msg(A, { t: 'throw', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });
  for (let i = 0; i < 90; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(B.all('push').length === 0 && B.all('hurt').length === 0, 'the wall shields from the push as from the damage');
  g.stop();
}
{
  // the dead are not thrown: a pre-damaged target dies to the blast and gets no push
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'pushdead' });
  const A = seat(g, conn()), D = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(D, { t: 'join', name: 'Мишень', x: 0, z: -1, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(D, { t: 'state', x: 0, y: 1.7, z: -1, yaw: 0, pitch: 0 });
  const L = Math.hypot(0.6, 1);
  msg(A, { t: 'shoot', w: 0, rays: [[0, -0.6 / L, -1 / L]] });
  clock += 120; g.stepBullets();
  ok(D.handle.player.hp === 100 - WEAPONS[0].dmg, 'the pre-damage landed', String(D.handle.player.hp));
  msg(A, { t: 'throw', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });
  for (let i = 0; i < 90; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(!D.handle.player.alive && D.all('push').length === 0, 'the dead are not thrown');
  g.stop();
}
{
  // a bot slides on the server: the knockback lands in its brain and decays as it slides
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, arena: { cx: 0, cz: 0, r: 60, bases: [base(0, -25, 4), base(0, 25, 4)] }, now: () => clock, name: 'pushbot' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  const bot = g.addBot('easy');   // easy: no grenades of its own
  bot.x = 0; bot.z = -3; bot.y = 1.7;
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(A, { t: 'throw', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });
  for (let i = 0; i < 90; i++) { clock += 1000 / 30; g.stepNades(); }
  const k0 = Math.hypot(bot.bot.kx, bot.bot.kz);
  ok(bot.alive && k0 > 2, 'the bot got the knockback', String(k0));
  clock += 300;   // the think tick takes dt 0.2 of it: the bot slides and the push decays
  await wait(250);   // let the real think clock fire
  ok(Math.hypot(bot.bot.kx, bot.bot.kz) < k0, 'the bot slide decays');
  g.stop();
}

/* ---------- 2c'. the hand grenade launcher (RG-6, WEAPONS[8]) ---------- */
console.log('the grenade launcher (RG-6: the round, the impact, the dud, the self-destruct):');
{
  // an equipped RG-6 fires a round, not a bullet: it flies the grenade's step and goes off where it strikes
  let clock = 1e6;
  const house = (x, z) => (x > 10 && x < 14 && z > -22 && z < -18) ? { top: 12 } : null;   // a house to the side: the round goes off at its wall
  const g = createGame({ world: flatWorld(house), area: { cx: 0, cz: 0 }, now: () => clock, name: 'gl' });
  const A = seat(g, conn()), B = seat(g, conn()), C = seat(g, conn());
  msg(A, { t: 'join', name: 'Гранатомётчик', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Мишень', x: 0, z: -30, yaw: 0 });
  msg(C, { t: 'join', name: 'За домом', x: 12, z: -26, yaw: 0 });
  clock += 3000;   // past the spawn protection
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -30, yaw: 0, pitch: 0 });
  msg(C, { t: 'state', x: 12, y: 1.7, z: -26, yaw: 0, pitch: 0 });
  const fly = ms => { for (let t = 0; t < ms; t += 1000 / 30) { clock += 1000 / 30; g.stepNades(); } };
  const fire = (dx, dy, dz) => { const l = Math.hypot(dx, dy, dz); msg(A, { t: 'shoot', w: 8, rays: [[dx / l, dy / l, dz / l]] }); return A.last('nade'); };
  ok(WEAPONS[8].launcher && WEAPONS[8].name === 'РГ-6', 'the ninth gun is the RG-6 grenade launcher');
  ok(fire(0, 0.5, -1) === undefined && A.all('shot').length === 1, 'the RG-6 fires only when equipped (it rides in the backpack at the start): the gun in hand fires instead');
  arm(A, 8);
  ok(A.handle.player.loadout.includes(8), 'the RG-6 is swapped into a loadout slot', A.handle.player.loadout.join());
  clock += 400; g.stepBullets();
  const nm = fire(0, -0.02, -1);
  ok(nm && nm.kind === 'gl' && near(Math.hypot(...nm.v), GL.speed, 0.01) && nm.v[2] < -70, 'the shot is a round at the RG-6 muzzle speed along the aim', JSON.stringify(nm));
  ok(A.all('shot').length === 1 && A.handle.player.mag[8] === WEAPONS[8].mag - 1, 'no bullet flies, the drum gives one round', String(A.handle.player.mag[8]));
  fly(1000);
  const bm = A.last('boom'), hp1 = B.handle.player.hp;
  ok(bm && bm.k === 'gl' && near(bm.z, -30, 1.5) && bm.y < 1.8, 'the round strikes the target (30 m off) and goes off there', JSON.stringify(bm));
  ok(hp1 > 0 && hp1 < 100 - GL.dmg * 0.7, 'a round at the feet takes most of the blow but does not kill', String(hp1));
  fire(0, -0.02, -1); fly(1000);
  const km = A.all('kill').find(m => m.victim === B.handle.player.id);
  ok(km && km.w === W_GL && W_GL === 8, 'the second round kills: the kill feed names the RG-6 (w 8)', JSON.stringify(km));

  // the wall: the round goes off at the face it struck, the one behind the house is not touched
  clock += 400;
  const hc = C.handle.player.hp;
  fire(12, -0.2, -18); fly(800);
  const bw = A.last('boom');
  ok(bw && near(bw.z, -18, 0.6) && bw.x > 10 && bw.x < 14, 'the round goes off at the wall it struck', JSON.stringify(bw));
  ok(C.handle.player.hp === hc, 'the one behind the house is shielded');

  // nearer than GL.arm the fuse is not armed: a dud that only clinks
  clock += 400;
  const nb = A.all('boom').length;
  fire(0, -1, -1.2); fly(600);
  const dud = A.last('dud');
  ok(dud && A.all('boom').length === nb && Math.hypot(dud.x, dud.z) < GL.arm, 'a round that strikes within 10 m is a dud: no blast', JSON.stringify(dud));
  ok(A.handle.player.hp === 100, 'the dud does not hurt the shooter');

  // straight up: still in the air after GL.maxMs, it blows itself up there
  clock += 400;
  const nb2 = A.all('boom').length;
  fire(0, 1, 0.001); fly(GL.maxMs - 500);
  ok(A.all('boom').length === nb2, 'the round fired up is still flying before the self-destruct');
  fly(800);
  const bu = A.last('boom');
  ok(A.all('boom').length === nb2 + 1 && bu.y > 50, 'after 12 s the round blows itself up in the air', JSON.stringify(bu));

  // the gap between rounds and the drum: 6 rounds, then the reload from the reserve of 18
  clock += 400;
  const p = A.handle.player, left = p.mag[8], n0 = A.all('nade').length;
  fire(0, 0.3, -1); fire(0, 0.3, -1);
  ok(A.all('nade').length === n0 + 1, 'the rounds are 300 ms apart: a second pull at once does nothing');
  for (let i = 1; i < left; i++) { clock += WEAPONS[8].gapMs; fire(0, 0.3, -1); }
  ok(p.mag[8] === 0 && A.all('nade').length === n0 + left, 'the drum empties after its rounds', String(p.mag[8]));
  clock += WEAPONS[8].gapMs; fire(0, 0.3, -1);
  ok(A.all('nade').length === n0 + left, 'an empty drum fires nothing');
  msg(A, { t: 'reload', w: 8 }); clock += RELOAD_MS[8] + 50; g.stepItems();   // the reload lands on the item tick
  ok(p.mag[8] === WEAPONS[8].mag && p.reserve[8] === RESERVE[8] - WEAPONS[8].mag, 'the reload refills the drum from the reserve', p.mag[8] + ' / ' + p.reserve[8]);
  g.stop();
}

/* ---------- 2d. the grenade meets the players and the bullets ---------- */
console.log('grenade: the body bounce and the shot-down:');
{
  // the thrown grenade bounces off the player it meets, without hurting or pushing them
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'nadebody' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Thrower', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Target', x: 0, z: -6, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -6, yaw: 0, pitch: 0 });
  msg(A, { t: 'throw', dx: 0, dy: 0, dz: -1, sp: 15 });
  let nb = null;
  for (let i = 0; i < 30 && !nb; i++) { clock += 1000 / 30; g.stepNades(); nb = A.last('nbounce'); }
  ok(nb && nb.v[2] > 2, 'the grenade bounces back off the body', JSON.stringify(nb));
  ok(nb && nb.p[2] > -6.5, 'it stopped at the body, not inside it', JSON.stringify(nb && nb.p));
  ok(B.handle.player.hp === 100 && B.all('hurt').length === 0 && B.all('push').length === 0, 'the touch neither hurts nor pushes');
  for (let i = 0; i < 90; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(A.all('boom').length === 1, 'the bounced grenade still goes off on its fuse');
  g.stop();
}
{
  // a teammate's body bounces it too, and the thrower's own body never stops their own grenade
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'nadeteam', ...teamed({ thrower: 'DVN', mate: 'DVN' }) });
  const A = seat(g, conn()), T = seat(g, conn());
  msg(A, { t: 'join', key: 'thrower', name: 'Thrower', x: 0, z: 0, yaw: 0 });
  msg(T, { t: 'join', key: 'mate', name: 'Mate', x: 0, z: -6, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(T, { t: 'state', x: 0, y: 1.7, z: -6, yaw: 0, pitch: 0 });
  msg(A, { t: 'throw', dx: 0, dy: 0, dz: -1, sp: 15 });
  for (let i = 0; i < 30; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(A.last('nbounce'), 'a teammate\'s body bounces it too');
  g.stop();
}
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'nadeself' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Thrower', x: 0, z: 0, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(A, { t: 'throw', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });   // straight down at own feet: the old feel must hold
  for (let i = 0; i < 90; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(A.all('nbounce').length === 0 && A.all('boom').length === 1, 'the thrower\'s own body does not stop the grenade');
  g.stop();
}
{
  // the shot-down: a bullet that meets the grenade in the air detonates it at once
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'nadeshot' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Shooter', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Far', x: 0, z: -40, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -40, yaw: 0, pitch: 0 });
  msg(A, { t: 'ping', rtt: 0, c: 1 });   // no lag: the test aims at the live grenade
  msg(A, { t: 'throw', dx: 0, dy: 0, dz: -1, sp: 15 });
  let gy = 1.5, gv = NADE.loft * 15, gz = -0.6;
  for (let i = 0; i < 9; i++) { clock += 1000 / 30; g.stepNades(); gv -= NADE.g / 30; gy += gv / 30; gz -= 15 / 30; }   // 0.3 s of flight, mirrored step by step
  const L = Math.hypot(gy - 1.7, gz);
  msg(A, { t: 'shoot', w: 0, rays: [[0, (gy - 1.7) / L, gz / L]] });
  clock += 60; g.stepBullets();
  const ns = A.last('nshot');
  ok(ns && near(ns.d, L - MUZZLE, 0.3), 'the bullet met the grenade in the air', JSON.stringify(ns));
  ok(A.all('boom').length === 1, 'the shot-down grenade detonates at once');
  ok(A.last('hit') && A.last('hit').nade === true, 'the shooter gets the hitmarker');
  ok(B.handle.player.hp === 100, 'the far player is untouched');
  for (let i = 0; i < 90; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(A.all('boom').length === 1, 'the grenade is gone: no second blast on the fuse');
  g.stop();
}
{
  // a bullet a metre aside misses: the grenade lives out its fuse
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'nademiss' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Shooter', x: 0, z: 0, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(A, { t: 'ping', rtt: 0, c: 1 });
  msg(A, { t: 'throw', dx: 0, dy: 0, dz: -1, sp: 15 });
  let gy = 1.5, gv = NADE.loft * 15, gz = -0.6;
  for (let i = 0; i < 9; i++) { clock += 1000 / 30; g.stepNades(); gv -= NADE.g / 30; gy += gv / 30; gz -= 15 / 30; }
  const L = Math.hypot(1, gy - 1.7, gz);
  msg(A, { t: 'shoot', w: 0, rays: [[1 / L, (gy - 1.7) / L, gz / L]] });
  clock += 60; g.stepBullets();
  ok(A.all('nshot').length === 0, 'a bullet a metre aside misses the grenade');
  for (let i = 0; i < 90; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(A.all('boom').length === 1, 'the missed grenade lives out its fuse');
  g.stop();
}
{
  // the shotgun: the first pellet detonates the grenade, the rest fly on — one blast, not eight
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'nadeshotgun' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Shooter', x: 0, z: 0, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(A, { t: 'ping', rtt: 0, c: 1 });
  msg(A, { t: 'throw', dx: 0, dy: 0, dz: -1, sp: 15 });
  let gy = 1.5, gv = NADE.loft * 15, gz = -0.6;
  for (let i = 0; i < 9; i++) { clock += 1000 / 30; g.stepNades(); gv -= NADE.g / 30; gy += gv / 30; gz -= 15 / 30; }
  const L = Math.hypot(gy - 1.7, gz), dir = [0, (gy - 1.7) / L, gz / L];
  arm(A, 1);
  msg(A, { t: 'shoot', w: 1, rays: Array.from({ length: 8 }, () => dir) });
  clock += 60; g.stepBullets();
  ok(A.all('nshot').length === 1 && A.all('boom').length === 1, 'one pellet detonates it, the rest fly on');
  g.stop();
}
{
  // the blast of a shot-down grenade stays the thrower's: a third player's bullet only lights the fuse early
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'nadecredit' });
  const A = seat(g, conn()), B = seat(g, conn()), C = seat(g, conn());
  msg(A, { t: 'join', name: 'Thrower', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Victim', x: 0, z: -6, yaw: 0 });
  msg(C, { t: 'join', name: 'Shooter', x: 8, z: -3, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -6, yaw: 0, pitch: 0 });
  msg(C, { t: 'state', x: 8, y: 1.7, z: -3, yaw: 0, pitch: 0 });
  msg(C, { t: 'ping', rtt: 0, c: 1 });
  const L0 = Math.hypot(0.6, 6);
  msg(A, { t: 'shoot', w: 0, rays: [[0, -0.6 / L0, -6 / L0]] });   // pre-damage the victim so the blast kills
  clock += 120; g.stepBullets();
  ok(B.handle.player.hp === 100 - WEAPONS[0].dmg, 'the pre-damage landed', String(B.handle.player.hp));
  msg(A, { t: 'throw', dx: 0, dy: 0, dz: -1, sp: 15 });
  let gy = 1.5, gv = NADE.loft * 15, gz = -0.6;
  for (let i = 0; i < 9; i++) { clock += 1000 / 30; g.stepNades(); gv -= NADE.g / 30; gy += gv / 30; gz -= 15 / 30; }
  const dx = 0 - 8, dy = gy - 1.7, dz = gz - (-3), L = Math.hypot(dx, dy, dz);
  msg(C, { t: 'shoot', w: 0, rays: [[dx / L, dy / L, dz / L]] });
  clock += 60; g.stepBullets();
  ok(C.last('nshot'), 'the third player shot the grenade down');
  const kill = A.all('kill').find(m => m.victim === B.handle.player.id);
  ok(kill && kill.killer === A.handle.player.id && kill.w === 9, 'the kill is the thrower\'s, by grenade', JSON.stringify(kill));
  g.stop();
}

/* ---------- 2e. the fall damage: a landing from above the safe height hurts ---------- */
console.log('fall damage (fall):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), now: () => clock, name: 'fall' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Прыгун', x: 0, z: 0, yaw: 0 });
  clock += 3000;   // past the spawn protection
  const p = A.handle.player, st = y => msg(A, { t: 'state', x: 0, y, z: 0, yaw: 0, pitch: 0 });
  // up on a 10 m wall (the server accepts the height: the ramparts are the client's knowledge), then the fall and the landing
  st(11.7);
  for (const y of [10.5, 8, 4.5, 1.7]) { clock += 100; st(y); }
  msg(A, { t: 'fall', h: 10 });
  ok(p.hp === 100 - Math.round((10 - FALL.safe) * FALL.k), 'a 10 m fall costs 56 hp', String(p.hp));
  const hu = A.last('hurt');
  ok(hu && hu.fall === 1 && hu.by === p.id, 'the hurt is marked as a fall, from oneself', JSON.stringify(hu));
  msg(A, { t: 'fall', h: 10 });
  ok(p.hp === 44, 'a second report without a new drop is free', String(p.hp));
  st(2.6); clock += 80; st(1.7);
  msg(A, { t: 'fall', h: 0.9 });
  ok(p.hp === 44, 'a jump landing (under 3 m) is free', String(p.hp));
  msg(A, { t: 'fall', h: 50 });
  ok(p.hp === 44, 'a fall report without a seen drop cannot hurt', String(p.hp));
  st(21.7);
  for (const y of [18, 12, 6, 1.7]) { clock += 120; st(y); }
  msg(A, { t: 'fall', h: 20 });
  ok(!p.alive && p.hp <= 0, 'a 20 m fall kills', String(p.hp));
  const k = A.last('kill');
  ok(k && k.w === W_FALL && k.killer === k.victim, 'the kill feed calls it a fall, no killer credited', JSON.stringify(k));
  // the spawn protection shields from the enemy, not from one's own fall (as the self blast)
  const B = seat(g, conn());
  msg(B, { t: 'join', name: 'Новичок', x: 5, z: 0, yaw: 0 });
  msg(B, { t: 'state', x: 5, y: 11.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 5, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'fall', h: 10 });
  ok(B.handle.player.hp === 44, 'the spawn protection does not shield from one\'s own fall', String(B.handle.player.hp));
  g.stop();
}
{
  // a bot walks off a 10 m edge and falls for real: gravity in think(), the landing hurts by the same rule
  let clock = 1e6;
  const cliff = (x, z) => (x < 0 ? 10 : 0);
  const g = createGame({ world: flatWorld(() => null, cliff), arena: { cx: 0, cz: 0, r: 60, bases: [base(0, -25, 4), base(0, 25, 4)] }, now: () => clock, name: 'fallbot' });
  const bot = g.addBot('easy');
  bot.x = -2; bot.z = 0; bot.y = 11.7; bot.fallTop = 11.7;
  bot.bot.path = [[30, 0]]; bot.bot.pi = 0; bot.bot.wpAt = clock;   // far past the edge: the goal is not reached mid-fall (a reached goal picks a random new one)
  for (let i = 0; i < 60; i++) { clock += 50; g.stepBots(0.05); }
  ok(bot.alive && bot.hp === 44, 'the bot walked off the 10 m edge, fell and took 56', String(bot.hp));
  ok(Math.abs(bot.y - 1.7) < 0.01, 'the bot stands on the ground below the edge', String(bot.y));
  g.stop();
}
{
  // a bot swims: a river (x 5…45) it may cross is open water, the feet 1.4 m under the surface, at the stroke's 2.2 m/s
  let clock = 1e6;
  const river = (x, z) => x > 5 && x < 45, w = flatWorld();
  w.walkable = (x, z) => !river(x, z); w.swimmable = river; w.waterAt = river; w.waterDepth = (x, z) => (river(x, z) ? 3 : 0);
  const g = createGame({ world: w, arena: { cx: 0, cz: 0, r: 200, bases: [base(-60, 0, 4), base(60, 0, 4)] }, now: () => clock, name: 'swimbot' });
  const bot = g.addBot('easy');
  bot.x = 10; bot.z = 0; bot.y = 1.7;
  bot.bot.path = [[60, 0]]; bot.bot.pi = 0; bot.bot.wpAt = clock;
  let wet = 0, sp = 0; const x0 = bot.x;
  for (let i = 0; i < 40; i++) { clock += 50; g.stepBots(0.05); if (river(bot.x, bot.z)) { wet++; sp = Math.max(sp, bot.y); } }
  ok(wet === 40 && Math.abs(bot.y - 0.3) < 0.05, 'a bot in deep water swims, its eyes 0.3 m over the surface', String(bot.y));
  ok(bot.x - x0 > 3 && bot.x - x0 < 2 * 3.3 * 1.05, 'it swims at the stroke (the crawl at most), not at a run', (bot.x - x0).toFixed(2) + ' m in 2 s');
  g.stop();
}
{
  // a slope is walked down as before: no false fall, no damage
  let clock = 1e6;
  const slope = (x, z) => -0.25 * x;
  const g = createGame({ world: flatWorld(() => null, slope), arena: { cx: 0, cz: 0, r: 60, bases: [base(0, -25, 4), base(0, 25, 4)] }, now: () => clock, name: 'fallslope' });
  const bot = g.addBot('easy');
  bot.x = -2; bot.z = 0; bot.y = slope(-2, 0) + 1.7; bot.fallTop = bot.y;
  bot.bot.path = [[6, 0]]; bot.bot.pi = 0; bot.bot.wpAt = clock;
  for (let i = 0; i < 60; i++) { clock += 50; g.stepBots(0.05); }
  ok(bot.hp === 100, 'a slope is walked down without fall damage', String(bot.hp));
  g.stop();
}

/* ---------- 2e'. the public transport knocks the bodies down ---------- */
console.log('public transport (traffic):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), arena: { cx: 0, cz: 0, r: 60, bases: [base(0, -25, 4), base(0, 25, 4)] }, now: () => clock, name: 'traffic' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Пешеход', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Сосед', x: 10, z: 0, yaw: 0 });
  const p = A.handle.player, q = B.handle.player, tram = (c, id, v, x, z, k = 0) => msg(c, { t: 'traffic', id, k, v, fx: 0, fz: 1, s: 1, x, z });
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 }); msg(B, { t: 'state', x: 10, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  tram(A, p.id, 10, 0, 0);
  ok(p.hp === 100, 'the spawn protection shields from a tram', String(p.hp));
  clock += 3000;
  tram(A, p.id, 3, 0, 0);
  ok(p.hp === 100 - (3 - 1) * TRANSIT_HIT.k, 'a tram pulling off at 3 m/s costs 60 hp', String(p.hp));
  const pu = A.last('push');
  ok(pu && pu.vz > 1 && pu.vx > 0.5 && pu.vy > 2, 'the body is thrown along the tram and off the side it was met on, a little up', JSON.stringify(pu));
  const hu = A.last('hurt');
  ok(hu && hu.by === p.id && hu.dz < 0, 'the hurt is from nobody, the blow from where the tram came', JSON.stringify(hu));
  tram(A, p.id, 10, 0, 0);
  ok(p.hp === 40, 'the same body once in the pause', String(p.hp));
  clock += 1000;
  tram(A, p.id, 1.2, 0, 0);
  ok(p.hp === 40, 'a crawling tram only touches', String(p.hp));
  tram(A, p.id, 10, 0, 20);
  ok(p.hp === 40, 'a report far from where the body stands is refused', String(p.hp));
  tram(A, q.id, 10, 10, 0);
  ok(q.hp === 100, 'a page cannot report another human', String(q.hp));
  tram(A, p.id, 500, 0, 0, 2);
  ok(!p.alive, 'a train at speed kills', String(p.hp));
  const k = A.last('kill');
  ok(k && k.w === W_TRAIN && k.killer === k.victim && p.kills === 0, 'the kill feed calls it a train, no killer credited', JSON.stringify(k));
  // a bot the page sees: reported by any page, thrown by its knockback
  const bot = g.addBot('easy'); bot.x = 20; bot.z = 20; bot.y = 1.7; bot.protectUntil = 0;
  tram(B, bot.id, 6, 21, 20, 1);
  ok(!bot.alive, 'a bus at 6 m/s kills a bot, reported by a page that sees it', String(bot.hp));
  const kb = B.all('kill').find(m => m.victim === bot.id);
  ok(kb && kb.w === W_BUS && kb.killer === bot.id && q.kills === 0, 'the bot\'s death is the bus\'s, nobody is credited', JSON.stringify(kb));
  const bot2 = g.addBot('easy'); bot2.x = -20; bot2.z = 20; bot2.y = 1.7; bot2.protectUntil = 0;
  tram(B, bot2.id, 2.5, -20, 20);
  ok(bot2.hp === 55 && Math.hypot(bot2.bot.kx, bot2.bot.kz) > 1, 'a slow tram hurts a bot and throws it', bot2.hp + ' ' + bot2.bot.kx + ',' + bot2.bot.kz);
  ok(W_TRAM !== W_BUS && W_BUS !== W_TRAIN, 'three kinds in the feed');
  g.stop();
}

/* ---------- 2f. the wall chord: thin walls are punched through, thick ones stay solid ---------- */
console.log('wall chord (shotPath penetration):');
{
  // a 0.3 m shed at z −10…−10.3: the rifle (budget 0.45) punches it, the shotgun (0) does not, the sniper (1.2) spends less
  const shed = (x, z) => (Math.abs(x) < 3 && z > -10.3 && z < -10) ? { top: 12 } : null;
  const P = makePhysics(shed, () => 0);
  const sp = P.shotPath([0, 1.7, 0], [0, 0, -1], 160, 560, 0.0012, 0.45);
  ok(sp.dist > 20 && sp.dist < 160 && sp.hit === 'ground' && sp.walls.length === 1 && near(sp.walls[0].f, 1 - 0.3 / 0.45, 0.03), 'the rifle punches the 0.3 m shed: the chord is spent, the slowed bullet meets the ground before its range', JSON.stringify(sp));
  ok(near(sp.walls[0].at, 10.3, 0.05), 'the exit face is the far side of the shed', String(sp.walls[0] && sp.walls[0].at));
  const sp0 = P.shotPath([0, 1.7, 0], [0, 0, -1], 160, 380, 0.01, 0);
  ok(near(sp0.dist, 10, 0.05) && !sp0.walls.length, 'the shotgun (budget 0) dies at the entry face', String(sp0.dist));
  const sp2 = P.shotPath([0, 1.7, 0], [0, 0, -1], 160, 820, 0.00013, 1.2);
  ok(sp2.dist === 160 && near(sp2.walls[0].f, 1 - 0.3 / 1.2, 0.03), 'the sniper spends less of its bigger budget', JSON.stringify(sp2.walls));
  ok(near(P.freePath([0, 1.7, 0], [0, 0, -1], 160), 10, 0.05), 'the sight line (no budget) still sees a solid wall');
  // a 0.6 m wall is past the rifle budget, 0.7 m past the machine gun's — both die at the face; 0.5 m the MG punches
  const thick = (x, z) => (Math.abs(x) < 3 && z > -10.6 && z < -10) ? { top: 12 } : null;
  ok(near(makePhysics(thick, () => 0).shotPath([0, 1.7, 0], [0, 0, -1], 160, 560, 0.0012, 0.45).dist, 10, 0.05), 'a 0.6 m wall is past the rifle budget: dies at the face');
  const over = (x, z) => (Math.abs(x) < 3 && z > -10.7 && z < -10) ? { top: 12 } : null;
  ok(near(makePhysics(over, () => 0).shotPath([0, 1.7, 0], [0, 0, -1], 140, 560, 0.001, 0.6).dist, 10, 0.05), 'a 0.7 m wall is past the machine gun budget too');
  const half = (x, z) => (Math.abs(x) < 3 && z > -10.5 && z < -10) ? { top: 12 } : null;
  const spm = makePhysics(half, () => 0).shotPath([0, 1.7, 0], [0, 0, -1], 140, 560, 0.001, 0.6);
  ok(spm.dist > 20 && spm.dist < 140 && spm.walls.length === 1 && near(spm.walls[0].f, 1 - 0.5 / 0.6, 0.03), 'the machine gun punches 0.5 m of its 0.6 budget, then the slowed bullet meets the ground', JSON.stringify(spm));
  // the budget carries across two sheds: 0.2 + 0.2 = 0.4 of 0.45 — through both, barely; a third stops the bullet
  const two = (x, z) => ((Math.abs(x) < 3 && z > -8.2 && z < -8) || (Math.abs(x) < 3 && z > -12.2 && z < -12)) ? { top: 12 } : null;
  const spt = makePhysics(two, () => 0).shotPath([0, 1.7, 0], [0, 0, -1], 160, 560, 0.0012, 0.45);
  ok(spt.dist > 20 && spt.dist < 160 && spt.walls.length === 2 && near(spt.walls[1].f, 1 - 0.4 / 0.45, 0.04), 'two thin sheds: the budget carries, the factors multiply down, the slowed bullet meets the ground', JSON.stringify(spt));
}
{
  // the game: a target behind the shed is hit, weakly and later; the kill carries the bullet's own vector
  let clock = 1e6;
  const shed = (x, z) => (Math.abs(x) < 3 && z > -10.3 && z < -10) ? { top: 12 } : null;
  const g = createGame({ world: flatWorld(shed), area: { cx: 0, cz: 0 }, now: () => clock, name: 'chord' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Мишень', x: 0, z: -20, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -20, yaw: 0, pitch: 0 });
  const L = Math.hypot(0.6, 20), d = [0, -0.6 / L, -20 / L];
  msg(A, { t: 'shoot', w: 0, rays: [d] });
  const len = A.last('shot').rays[0][3];
  ok(len > 30, 'the tracer flies through the shed: the downward aim ends on the ground far beyond, not at the shed face', String(len));
  clock += 50; g.stepBullets();
  ok(A.all('bhit').length === 0, 'at 50 ms the punched bullet is still in the air (the wall cut its speed)');
  clock += 100; g.stepBullets();
  const f = 1 - 0.3 / 0.45, want = dmgAt(0, 20 - MUZZLE, 0, f);
  const h = A.last('hit'), bh = A.last('bhit');
  ok(h && h.dmg === want && want > 0 && want < dmgAt(0, 20 - MUZZLE), `the target behind the shed takes the punched damage (${want})`, JSON.stringify(h));
  ok(bh && bh.bd && near(Math.hypot(...bh.bd), 1, 0.01) && bh.bd[2] < -0.9, 'bhit carries the bullet tangent at the hit', JSON.stringify(bh && bh.bd));
  ok(bh && bh.vf < 0.4 && bh.vf > 0.2, 'bhit carries the speed fraction left after drag and stone', String(bh && bh.vf));
  const hu = B.last('hurt');
  ok(hu && hu.bd && hu.vf != null, 'the hurt tells the victim the blow\'s vector too', JSON.stringify(hu && hu.bd));
  // the kill: pre-damage the target, one sniper shot through the shed finishes it — the kill feed carries bd and zone
  B.handle.player.hp = 5;
  clock += 1400;
  arm(A, 2);
  msg(A, { t: 'shoot', w: 2, rays: [d] });
  clock += 300; g.stepBullets();
  const kill = A.all('kill').find(m => m.victim === B.handle.player.id);
  ok(kill && kill.bd && kill.zone === 0 && near(Math.hypot(...kill.bd), 1, 0.01), 'the kill carries the bullet vector and the zone for the ragdoll', JSON.stringify(kill && kill.bd));
  g.stop();
}

/* ---------- 2f'. the fences: concrete and brick stop the bullet, sheet and boards are punched, mesh passes ---------- */
console.log('fences (fence-shots.mjs in shotPath and sightPath):');
{
  // a fence of the city (YARDS.city: [kind, h, points, colour, pier, plinth]) across the shot at z −10, 2 m high, flat ground
  const decd = a => a;
  const fenced = (...city) => makePhysics(() => null, () => 0, null, fenceIndex({ YARDS: { city }, lines: [], dec: decd }, () => 0));
  const run = (kind, h = 2, pier = null, plinth = null) => [kind, h, [-3, -10, 3, -10], '#888888', pier, plinth];
  const AK = [560, 0.0012, 0.45], SG = [380, 0.01, 0], SV = [820, 0.00013, 1.2];
  const shot = (P, w, y = 1.2) => P.shotPath([0, y, 0], [0, 0, -1], 160, ...w);
  const brick = fenced(run('brick')), euro = fenced(run('euro'));
  let sp = shot(brick, AK);
  ok(near(sp.dist, 10, 0.01) && !sp.walls.length && sp.fence && sp.fence.mat === 'brick', 'a brick fence stops the rifle at its face', JSON.stringify(sp));
  ok(near(shot(brick, SV).dist, 10, 0.01), 'and the sniper too: cover, whatever the budget');
  sp = shot(euro, AK);
  ok(near(sp.dist, 10, 0.01) && sp.fence && sp.fence.mat === 'conc', 'concrete sections stop it, concrete dust on the page', JSON.stringify(sp));
  ok(shot(brick, AK, 2.4).dist === 160, 'over the top of the 2 m wall the shot flies on');
  ok(near(brick.freePath([0, 1.2, 0], [0, 0, -1], 160), 10, 0.01) && near(brick.sightPath([0, 1.2, 0], [0, 0, -1], 160), 10, 0.01), 'the wall stops the free path and the look');
  const sheet = fenced(run('sheet'));
  sp = shot(sheet, AK);
  ok(sp.dist === 160 && sp.walls.length === 1 && near(sp.walls[0].at, 10, 0.01) && near(sp.walls[0].f, 1 - 0.03 / 0.45, 0.001) && sp.walls[0].mat === 'metal', 'the rifle punches the profiled sheet: 0.03 m of its budget', JSON.stringify(sp.walls));
  sp = shot(sheet, SG);
  ok(near(sp.dist, 10, 0.01) && sp.fence && sp.fence.mat === 'metal', 'the shotgun pellets (budget 0) stop at the sheet', JSON.stringify(sp));
  ok(near(sheet.sightPath([0, 1.2, 0], [0, 0, -1], 160), 10, 0.01) && sheet.freePath([0, 1.2, 0], [0, 0, -1], 160) === 160, 'the sheet hides what is behind (sightPath) but stops no free path');
  const boards = fenced(run('boards'), [...run('boards')].map((v, i) => i === 2 ? [-3, -20, 3, -20] : v));
  sp = shot(boards, AK);
  ok(sp.dist === 160 && sp.walls.length === 2 && near(sp.walls[0].f, 1 - 0.06 / 0.45, 0.001) && near(sp.walls[1].f, 1 - 0.12 / 0.45, 0.001), 'two board fences: the budget carries, the factors fall', JSON.stringify(sp.walls));
  const slats = fenced(run('slats')), mesh = fenced(run('chain'), run('weld'), run('bars'), run('pickets'));
  sp = shot(slats, AK);
  ok(sp.dist === 160 && near(sp.walls[0].f, 1 - 0.04 / 0.45, 0.001) && slats.sightPath([0, 1.2, 0], [0, 0, -1], 160) === 160, 'slats: punched, and seen through');
  sp = shot(mesh, AK);
  ok(sp.dist === 160 && !sp.walls.length && mesh.sightPath([0, 1.2, 0], [0, 0, -1], 160) === 160, 'mesh, weld, bars and pickets: the bullet and the look pass', JSON.stringify(sp));
  const plinth = fenced(run('bars', 1.8, null, [0.4, 'brick']));
  sp = shot(plinth, AK, 0.2);
  ok(near(sp.dist, 10 - 0.14, 0.01) && sp.fence && sp.fence.mat === 'brick', 'a low shot stops at the face of the brick plinth under the bars', JSON.stringify(sp));
  ok(shot(plinth, AK, 1.0).dist === 160, 'over the plinth the bars let it pass');
  const piers = fenced(run('chain', 2, ['brick', '#a05a3c']));   // piers at the bay starts: x −3, 0 (bays of 2.6 m → 2), +3
  sp = P0 => P0.shotPath([0.05, 1.2, 0], [0, 0, -1], 160, ...AK);
  const ps = sp(piers);
  ok(near(ps.dist, 10 - 0.19, 0.02) && ps.fence && ps.fence.mat === 'brick', 'a brick pier in a mesh fence stops the shot at its face', JSON.stringify(ps));
  ok(piers.shotPath([1.5, 1.2, 0], [0, 0, -1], 160, ...AK).dist === 160, 'between the piers the mesh lets it pass');
}
{
  // the game: the target 20 m off behind the sheet takes the punched damage; behind the brick wall nothing
  const decd = a => a;
  const game = kind => {
    const phys = makePhysics(() => null, () => 0, null, fenceIndex({ YARDS: { city: [[kind, 2.2, [-3, -10, 3, -10], '#888888', null, null]] }, lines: [], dec: decd }, () => 0));
    let clock = 1e6;
    const g = createGame({ world: { ...phys, ground: () => 0, buildingAt: () => null, walkable: () => true }, area: { cx: 0, cz: 0 }, now: () => clock, name: 'fence' });
    const A = seat(g, conn()), B = seat(g, conn());
    msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
    msg(B, { t: 'join', name: 'Мишень', x: 0, z: -20, yaw: 0 });
    clock += 3000;
    msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
    msg(B, { t: 'state', x: 0, y: 1.7, z: -20, yaw: 0, pitch: 0 });
    const L = Math.hypot(0.6, 20);
    msg(A, { t: 'shoot', w: 0, rays: [[0, -0.6 / L, -20 / L]] });
    const len = A.last('shot').rays[0][3];
    for (let i = 0; i < 6; i++) { clock += 50; g.stepBullets(); }
    const h = A.last('hit'); g.stop();
    return { len, h };
  };
  const s = game('sheet'), want = dmgAt(0, 20 - MUZZLE, 0, 1 - 0.03 / 0.45);
  ok(s.h && s.h.dmg === want && want < dmgAt(0, 20 - MUZZLE), `behind the sheet the target takes the punched damage (${want})`, JSON.stringify(s.h));
  const b = game('brick');
  ok(!b.h && near(b.len, 10 * Math.hypot(0.6, 20) / 20 - MUZZLE, 0.06), 'behind the brick wall: no hit, the tracer ends at the wall face', String(b.len));
}

/* ---------- 2f''. the grenades and the fences: every fence throws them back, by what it is ---------- */
console.log('grenades and fences (fence-shots.mjs nade in stepNade):');
{
  // a fence of the city across the throw at z −10 (x −3…3) on flat ground; the hedges, the walls, the dog parks by their own data
  const decd = a => a;
  const phys = data => makePhysics(() => null, () => 0, null, fenceIndex({ lines: [], dec: decd, ...data }, () => 0));
  const city = (kind, h = 2, pier = null, plinth = null) => phys({ YARDS: { city: [[kind, h, [-3, -10, 3, -10], '#888888', pier, plinth]] } });
  // flies the steps: the touches it reported, the farthest north it got
  const fly = (P, p, v, steps = 60, o = {}) => {
    const n = { p: p.slice(), v: v.slice(), ...o }, ev = []; let minZ = Infinity;
    for (let i = 0; i < steps; i++) { P.stepNade(n, NADE_STEP, o.g || NADE.g); if (n.bounce) ev.push(n.bounce); minZ = Math.min(minZ, n.p[2]); if (o.impact && n.touch) break; }
    return { n, ev, minZ };
  };
  const face = -10 + 0.02 + NADE.r;   // where the centre stops at an infill drawn as a plane
  const brick = city('brick');
  let f = fly(brick, [0, 1.2, -5], [0, 1, -14]);
  ok(f.minZ > face - 0.01 && f.n.p[2] > -9.5, 'a grenade thrown at a brick fence does not pass: it bounces back', `${f.minZ} ${f.n.p}`);
  const fb = f.ev.find(b => b.kind === 'fence');
  ok(fb && fb.mat === 'brick' && fb.sp > 10, "the touch is the fence's, of brick", JSON.stringify(f.ev));
  f = fly(brick, [0, 1.5, 0], [0, 11, -10], 90);
  ok(f.n.p[2] < -10.5 && !f.ev.some(b => b.kind === 'fence'), 'a lob over the 2 m fence lands beyond it', `${f.n.p}`);
  const back = P => { const n = { p: [0, 1.2, -8], v: [0, 0, -12] }; for (let i = 0; i < 8; i++) P.stepNade(n, NADE_STEP, NADE.g); return n.v[2]; };
  const vb = back(brick), vm = back(city('chain'));
  ok(vb > 3 && vm > 0 && vm < vb * 0.5, `the wire mesh gives: back at ${vm.toFixed(2)} m/s, off brick at ${vb.toFixed(2)}`);
  f = fly(city('chain'), [0, 1.2, -8], [0, 0, -12], 10);
  ok(f.ev.some(b => b.kind === 'fence' && b.mat === 'mesh') && f.minZ > -10, 'it rattles the wire and does not pass it', JSON.stringify(f.ev));
  const hedge = phys({ YARDS: { hedges: [['clip', 1.5, [-3, -10, 3, -10], 1.0]] } });
  f = fly(hedge, [0, 1.0, -7], [0, 0, -12], 60);
  ok(f.minZ > -10 + 0.5 + NADE.r - 0.02 && f.n.p[2] < -8.5 && near(f.n.p[1], 0.12, 0.05), 'a hedge catches it at the leaves: it drops at the face', `${f.minZ} ${f.n.p}`);
  ok(f.ev.some(b => b.kind === 'fence' && b.mat === 'hedge'), 'with the rustle of the leaves', JSON.stringify(f.ev));
  f = fly(brick, [0, 0.12, -8], [0, 0, -6], 150);
  ok(f.minZ > face - 0.01 && f.n.p[2] < -6, 'a grenade rolling into the fence stays on its side', `${f.minZ} ${f.n.p}`);
  const wall = phys({ lines: [[12, '', [-3, -10, 3, -10], 0]] });
  f = fly(wall, [0.5, 4, -10], [0, -1, 0], 90);
  ok(near(f.n.p[1], 2 + NADE.r, 0.02) && near(f.n.p[2], -10, 0.05) && f.n.rest && f.n.on === 'roof', 'dropped onto the top of a 2 m wall it lies there', `${f.n.p} ${f.n.on} ${f.n.rest}`);
  f = fly(city('sheet'), [0.5, 4, -9.995], [0, -1, 0], 90);
  ok(f.n.p[1] < 0.2 && f.n.p[2] > -9.9, 'dropped onto the thin edge of a sheet fence it is tipped off to the side it came down on', `${f.n.p}`);
  f = fly(city('chain', 2, ['brick', '#a05a3c']), [0.05, 1.2, -8], [0, 0, -12], 12);
  ok(f.ev.some(b => b.kind === 'fence' && b.mat === 'brick') && f.minZ > -10 + 0.19, 'a brick pier in a mesh fence throws it back at its face', JSON.stringify(f.ev));
  f = fly(city('sheet'), [0, 1.2, 0], [0, 0, -GL.speed], 30, { g: GL.g, drag: GL.drag, impact: true });
  ok(f.n.touch && near(f.n.p[2], face, 0.02), "the launcher's round strikes at the face of the sheet", `${f.n.p}`);
  const st = city('sheet').nadeStart([0, 1.5, -9.65], [0, 1.5, -10.25]);
  ok(near(st[2], face, 0.01), 'a throw from against the fence starts off its face, not beyond it', `${st}`);
  // a dog park: its outline is a fence of the city (tools/city-fences.js: chain-link 1.5 m on a dog park's ground)
  const dogs = phys({ YARDS: { city: [['chain', 1.5, [-3, -10, 3, -10, 3, -14, -3, -14, -3, -10], '#8a8f8c']] } });
  f = fly(dogs, [0, 0.12, -7], [0, 0, -6], 120);
  ok(f.n.p[2] > -10, 'the wire of a dog park stops a rolling grenade', `${f.n.p}`);
  f = fly(dogs, [0, 1.5, -6], [0, 8, -5], 60);
  ok(f.n.p[2] < -10.2, 'and a throw clears its 1.5 m', `${f.n.p}`);
  const sp = hedge.shotPath([0, 1.2, 0], [0, 0, -1], 160, 560, 0.0012, 0.45);
  ok(sp.dist === 160 && !sp.walls.length && hedge.sightPath([0, 1.2, 0], [0, 0, -1], 160) === 160, 'a bullet and a look pass the hedge');
  // the low stone wall of a park (src/world/landmark-fences.mjs: 0.6 m, 0.4 m thick); the same barrier=wall as a grey
  // wall of OSM (class 12, 2 m) is the park's: the grey one is not there
  const parkWall = { PARKS: { fences: [['wall', 0, [-3, -10, 3, -10]]] } }, low = phys(parkWall), both = phys({ ...parkWall, lines: [[12, '', [-3, -10, 3, -10], 0]] });
  f = fly(low, [0, 0.12, -7], [0, 0, -6], 120);
  ok(f.n.p[2] > -10 + 0.2, 'a grenade rolling into the low wall of a park stays on its side', `${f.n.p}`);
  ok(near(low.shotPath([0, 0.4, 0], [0, 0, -1], 160, 560, 0.0012, 0.45).dist, 9.8, 0.01) && low.shotPath([0, 1.0, 0], [0, 0, -1], 160, 560, 0.0012, 0.45).dist === 160, 'its stone stops a bullet at its face, over its 0.6 m the bullet flies on');
  ok(both.shotPath([0, 1.5, 0], [0, 0, -1], 160, 560, 0.0012, 0.45).dist === 160 && near(wall.shotPath([0, 1.5, 0], [0, 0, -1], 160, 560, 0.0012, 0.45).dist, 9.8, 0.01), 'a grey wall on the low wall of a park is not a 2 m wall: the shot at 1.5 m passes');
  // the railing before the Olympic centre (olympic-center.js, 1 m of steel frames): a bullet passes, a grenade does not
  const oc = phys({}), [rax, raz, rbx, rbz] = OC_RAIL, rl = Math.hypot(rbx - rax, rbz - raz), rnx = -(rbz - raz) / rl, rnz = (rbx - rax) / rl, rmx = (rax + rbx) / 2, rmz = (raz + rbz) / 2;
  f = fly(oc, [rmx - rnx * 3, 0.6, rmz - rnz * 3], [rnx * 10, 0, rnz * 10], 30);
  ok(f.ev.some(b => b.kind === 'fence' && b.mat === 'metal') && (f.n.p[0] - rmx) * rnx + (f.n.p[2] - rmz) * rnz < 0, 'a grenade thrown at the railing of the Olympic centre bounces back off it', `${f.n.p} ${JSON.stringify(f.ev)}`);
  f = fly(oc, [rmx - rnx * 3, OC_RAIL_H + 0.6, rmz - rnz * 3], [rnx * 10, 2, rnz * 10], 40);
  ok((f.n.p[0] - rmx) * rnx + (f.n.p[2] - rmz) * rnz > 0.5, 'and a throw over its 1 m clears it', `${f.n.p}`);
  ok(oc.shotPath([rmx - rnx * 3, 0.6, rmz - rnz * 3], [rnx, 0, rnz], 160, 560, 0.0012, 0.45).dist === 160, 'a bullet passes between its bars');
}
{
  // the game: a grenade thrown from against a sheet fence bounces back off it and goes off on the thrower's side
  const decd = a => a;
  const phys = makePhysics(() => null, () => 0, null, fenceIndex({ YARDS: { city: [['sheet', 2, [-3, -10, 3, -10], '#888888', null, null]] }, lines: [], dec: decd }, () => 0));
  let clock = 1e6;
  const g = createGame({ world: { ...phys, ground: () => 0, buildingAt: () => null, walkable: () => true }, area: { cx: 0, cz: 0 }, now: () => clock, name: 'fence-nade' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Гранатомётчик', x: 0, z: -9.6, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: -9.6, yaw: 0, pitch: 0 });
  msg(A, { t: 'throw', dx: 0, dy: 0.1, dz: -1, sp: NADE.maxSpeed });
  const thrown = A.last('nade');
  let maxZ = -Infinity, minZ = Infinity; const end = clock + NADE.fuseMs + 200;
  while (clock < end) { clock += 1000 / 30; g.stepNades(); for (const n of g.nades.values()) { minZ = Math.min(minZ, n.p[2]); maxZ = Math.max(maxZ, n.p[2]); } }
  const boom = A.last('boom');
  ok(thrown && thrown.p[2] > -10 && minZ > -10 && boom && boom.z > -10, 'thrown from against a sheet fence: it starts on this side, bounces back and goes off there', `${thrown && thrown.p} ${minZ} ${boom && boom.z}`);
  g.stop();
}

/* ---------- 2g. the grenade bounces about the crossed edge's normal, not the world axes ---------- */
console.log('grenade: the edge normal bounce:');
{
  // a 45° face: the diamond |x−2| + |z| < 1; a grenade along +x at z 0.2 meets the face (1,0)→(2,1)
  const ring = new Float32Array([2, -1, 3, 0, 2, 1, 1, 0]);
  const dia = (x, z) => (Math.abs(x - 2) + Math.abs(z) < 1) ? { top: 12, ring } : null;
  const P = makePhysics(dia, () => 0);
  const n = { p: [0, 1, 0.2], v: [10, 0, 0] };
  let ev = null;
  for (let i = 0; i < 30 && !ev; i++) { P.stepNade(n, 1 / 30, 18); if (n.bounce) ev = n.bounce; }
  ok(ev && ev.kind === 'wall', 'the diagonal face reports a wall bounce', JSON.stringify(ev));
  ok(n.v[2] > 2 && n.v[0] > 0, 'the bounce slides along the 45° face (+z), not back along −x', JSON.stringify(n.v));
  ok(!dia(n.p[0], n.p[2]), 'the grenade stands outside the outline after the bounce', JSON.stringify(n.p));
  // the normal takes 0.4, the tangent keeps 0.7: |v'| = sqrt((0.7·vt)² + (0.4·vn)²) of the 45° hit
  ok(near(Math.hypot(n.v[0], n.v[2]), Math.hypot(5 / 7 * NADE.scuff * 7.071, NADE.wallBounce * 7.071), 0.35), 'the bounce keeps the numbers (wallBounce normal; the grip to rolling, 5/7, and the scuff along the face)', String(Math.hypot(n.v[0], n.v[2])));
}

/* ---------- 2h. the blast judges two rays: chest and head ---------- */
console.log('blast: two rays, chest and head:');
{
  // a low wall hides the chest but not the head: half the blow and half the push, not a bunker
  let clock = 1e6;
  const low = (x, z) => (Math.abs(x) < 4 && z > -5.5 && z < -5) ? { top: 2.2 } : null;   // solid under gr + 1.2 m: the chest ray (0.91…0.96 m there) is hidden, the head ray (1.40…1.50 m) passes over
  const g = createGame({ world: flatWorld(low), area: { cx: 0, cz: 0 }, now: () => clock, name: 'cover' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Мишень', x: 0, z: -6, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -6, yaw: 0, pitch: 0 });
  msg(A, { t: 'throw', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });
  for (let i = 0; i < 90; i++) { clock += 1000 / 30; g.stepNades(); }
  const d = Math.hypot(1.7 - 0.41 * 1.7 - 0.42, 6), want = Math.round(NADE.dmg * (1 - d / NADE.radius) * 0.5);
  const hu = B.last('hurt');
  ok(hu && hu.hp === 100 - want, `the corner hides the chest only: half the damage (${want})`, JSON.stringify(hu));
  ok(B.last('push'), 'the half-covered target is still pushed');
  g.stop();
}

/* ---------- 2i. the drag: v²/v0² damage, longer flight, one formula ---------- */
console.log('bullet drag (v(s), damage, flight time):');
{
  ok(near(dragVel(160, 560, 0.0012), 560 * Math.exp(-0.0012 * 160), 1e-9), 'v(s) = v0·e^(−k·s) — the integral of v0/(1+k·v0·t)');
  ok(near(dragDist(dragTime(100, 560, 0.0012), 560, 0.0012), 100, 1e-6), 'dragDist and dragTime are inverses');
  ok(near(bulletDrop(20, 560), bulletDrop(20, 560, 0), 1e-12) && near(bulletDrop(20, 560, 0), 0.5 * BULLET_G * (20 / 560) ** 2, 1e-12), 'k = 0 keeps the old no-drag arc');
  ok(bulletDrop(400, 820, 0.00013) > bulletDrop(400, 820), 'the drag lengthens the flight and deepens the drop');
  const t = bulletDir([0, 0, -1], 400, 820, 0.00013);
  ok(t[1] < -0.006 && near(Math.hypot(...t), 1, 1e-9), 'the tangent bends down by g·t(s)/v(s) and stays unit', JSON.stringify(t));
  ok(near(Math.exp(-2 * WEAPONS[0].drag * 160), 0.68, 0.02), 'the rifle keeps ~68 % damage at its 160 m range');
  ok(near(Math.exp(-2 * WEAPONS[1].drag * 45), 0.4, 0.02), 'the shotgun keeps ~40 % at 45 m, as the old falloff did');
  ok(near(Math.exp(-2 * WEAPONS[3].drag * 90), 0.7, 0.02), 'the pistol keeps ~70 % at 90 m');
  ok(near(Math.exp(-2 * WEAPONS[4].drag * 140), 0.75, 0.02), 'the machine gun keeps ~75 % at 140 m');
}
{
  // the flight time: the drag makes the 56 m rifle shot land later than a constant speed would
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'dragtime' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Мишень', x: 0, z: -56, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -56, yaw: 0, pitch: 0 });
  const L = Math.hypot(0.6, 56), d = [0, -0.6 / L, -56 / L];
  msg(A, { t: 'shoot', w: 0, rays: [d] });
  const plain = (56 - MUZZLE) / WEAPONS[0].vel * 1000, slowed = flightTime(56 - MUZZLE, WEAPONS[0].vel, WEAPONS[0].drag) * 1000;
  clock += (plain + slowed) / 2; g.stepBullets();
  ok(slowed > plain && A.all('bhit').length === 0, 'when a bullet of a constant speed would be there the dragged one has not reached 56 m yet');
  clock += 30; g.stepBullets();
  ok(A.all('bhit').length === 1, 'a moment later it has');
  g.stop();
}

/* ---------- 2j2. the handling of the guns (server/gunplay.mjs): the scatter, the kick, the reload, a bullet through a body ---------- */
console.log('the handling of the guns:');
{
  for (let w = 0; w < WEAPONS.length; w++) {
    if (WEAPONS[w].launcher) continue;
    const mode = sightOf(w, null), still = { bloom: 0 }, name = WEAPONS[w].name;
    ok(mode && coneOf(w, { ...still, mode }) < coneOf(w, still), name + ': tighter over the sights than from the hip');
    ok(coneOf(w, { ...still, mode, move: 1 }) > coneOf(w, { ...still, mode }) && coneOf(w, { ...still, mode, crouch: true }) < coneOf(w, { ...still, mode }), name + ': a step spreads the shots, a crouch gathers them');
    let up = 0, side = 0; for (let n = 0; n < 12; n++) { const k = kickOf(w, n, {}, () => 0.5); up += k.p; side = Math.max(side, Math.abs(k.y)); }
    ok(up > 0 && side <= GUN[w].side && kickOf(w, 9, {}, () => 0.5).p < kickOf(w, 1, {}, () => 0.5).p, name + ': the view climbs, less after the eighth shot');
  }
  ok(wallCost({ kind: 5 }) < wallCost({ kind: 1 }) && wallCost({ kind: 1 }) < wallCost({ kind: 0 }) && wallCost({ kind: 0, prop: true }) === 1, 'boards cost a bullet less than brick, brick less than concrete panels, a crate its size');
}
{
  // the chamber: a gun changed before it is empty holds one more and is ready sooner than one run dry
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'chamber' });
  const A = seat(g, conn()); msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 }); clock += 3000;
  const p = A.handle.player; arm(A, 0); p.reserve[0] = 200;
  p.mag[0] = 10; msg(A, { t: 'reload', w: 0 }); clock += reloadMs(0, 10) + 5; g.stepItems();
  ok(p.mag[0] === WEAPONS[0].mag + 1 && p.reserve[0] === 200 - 21, 'a changed magazine keeps the round in the chamber: 31 in the gun', p.mag[0] + ' / ' + p.reserve[0]);
  p.mag[0] = 0; msg(A, { t: 'reload', w: 0 }); clock += reloadMs(0, 10) + 5; g.stepItems();
  ok(p.mag[0] === 0, 'run dry, the bolt takes longer');
  clock += FEED[0].empty - reloadMs(0, 10); g.stepItems();
  ok(p.mag[0] === WEAPONS[0].mag, 'and the full magazine is all there is');
  // the hands go to the other gun: the reload is off
  p.mag[0] = 5; msg(A, { t: 'reload', w: 0 }); clock += 300;
  const other = p.loadout.find(w => w !== 0); msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0, w: other });
  clock += 5000; g.stepItems();
  ok(p.wep === other && p.mag[0] === 5 && !p.reloadDone, 'a switch of the gun breaks the reload off', p.mag[0] + ' ' + p.reloadDone);
  // the shotgun: round by round, a shot breaks the filling off
  arm(A, 1); p.mag[1] = 1; p.reserve[1] = 20; msg(A, { t: 'reload', w: 1 });
  clock += FEED[1].first + FEED[1].each + 5; g.stepItems();
  ok(p.mag[1] === 3 && p.reserve[1] === 18, 'the shotgun takes its rounds one by one', p.mag[1] + ' / ' + p.reserve[1]);
  msg(A, { t: 'shoot', w: 1, rays: Array.from({ length: WEAPONS[1].pellets }, () => [0, 0, -1]) });
  ok(p.mag[1] === 2 && !p.reloadDone, 'a shot breaks the filling off and fires what is in');
  clock += 1500; msg(A, { t: 'reload', w: 1 }); clock += reloadAll(1, 2) + 5; g.stepItems();
  ok(p.mag[1] === WEAPONS[1].mag && !p.reloadDone, 'left alone it is filled to the last', String(p.mag[1]));
  g.stop();
}
{
  // a bullet through a body strikes the one behind, weaker; a pistol's stays in
  const line = w => {
    let clock = 1e6;
    const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'thru' });
    const [A, B, C] = [0, -20, -24].map(z => { const c = seat(g, conn()); msg(c, { t: 'join', name: 'Б' + -z, x: 0, z, yaw: 0 }); return c; });
    clock += 3000; [A, B, C].forEach((c, i) => msg(c, { t: 'state', x: 0, y: 1.7, z: [0, -20, -24][i], yaw: 0, pitch: 0 }));
    arm(A, w); const l = Math.hypot(0.6, 20); msg(A, { t: 'shoot', w, rays: [[0, -0.5 / l, -20 / l]] }); clock += 300; g.stepBullets();
    const r = [100 - B.handle.player.hp, 100 - C.handle.player.hp, A.all('bhit')]; g.stop(); return r;
  };
  const [b, c, hits] = line(0);
  ok(b > 0 && c > 0 && c < b, 'a rifle bullet goes through the first and hurts the second less', b + ' ' + c);
  ok(hits.length === 2 && hits[0].thru === 1 && !hits[1].thru, 'the pages hear that it flew on, and where it stopped', JSON.stringify(hits));
  const [pb, pc] = line(3);
  ok(pb > 0 && pc === 0, 'the pistol bullet stays in the first', pb + ' ' + pc);
}

/* ---------- 2k. the loadout: two equipped guns, a 30-cell backpack, swapping ---------- */
console.log('the loadout (two guns + the backpack):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'loadout' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  const p = A.handle.player;
  ok(p.loadout.length === 2 && p.loadout.join() === '0,3', 'the player spawns with two guns equipped (rifle + pistol)', p.loadout.join());
  ok(p.pack.length === 30 && p.pack.filter(w => w !== null).length === 11 && p.pack.filter(w => w === null).length === 19, 'the backpack has 30 cells: seven guns (the RG-6 among them), four knives and 19 free', JSON.stringify(p.pack));
  const sp = A.last('spawn');
  ok(sp && Array.isArray(sp.loadout) && Array.isArray(sp.pack), 'the spawn message carries the loadout and the pack');
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0, w: 1 });
  ok(p.wep === p.loadout[0], 'a state claiming a pack gun falls back to an equipped one', String(p.wep));
  // swap the shotgun (pack) into slot 0: the rifle drops into the cell the shotgun left
  msg(A, { t: 'swap', w: 1, slot: 0 });
  ok(p.loadout[0] === 1 && p.pack.includes(0) && !p.pack.includes(1), 'the swap exchanges the pack gun with the equipped slot', p.loadout.join() + ' / ' + JSON.stringify(p.pack));
  ok(A.last('inv') && A.last('inv').loadout[0] === 1, 'the swap is reported in the inv message');
  ok(new Set([...p.loadout, ...p.pack.filter(w => w !== null)]).size === ARMS.length, 'every weapon lives in exactly one place after the swap');
  msg(A, { t: 'swap', w: 1, slot: 1 });   // already equipped: ignored
  ok(p.loadout[1] === 3, 'swapping an already-equipped gun does nothing', p.loadout.join());
  msg(A, { t: 'swap', w: 9, slot: 0 });   // not a weapon: ignored
  ok(p.loadout[0] === 1, 'swapping an unknown index does nothing');
  // a death lends the free kit anew (ECON in combat.mjs): the swapped guns were lent, so nothing of them drops
  p.fallTop = p.y + 50; msg(A, { t: 'fall', h: 50 });   // a long fall kills
  ok(!p.alive && g.bags.size === 0, 'a death with only the lent kit drops no backpack', String(g.bags.size));
  clock += 3100;
  msg(A, { t: 'respawn' });
  ok(p.alive && p.loadout.join() === '0,3' && p.pack.filter(w => typeof w === 'number').length === ARMS.length - 2, 'the respawn lends the free kit again: the rifle and the pistol, the other weapons in the pack', p.loadout.join());
  g.stop();
}

console.log('map supplies and indoor loot:');
{
  const world = flatWorld();
  world.waterAt = x => Math.abs(x) < 20;
  world.roofOver = (x, z) => Math.abs(z) < 20 ? 5 : null;
  // forty houses of two storeys in a row under the roof and a warehouse: find() as in server/loot-rooms.mjs
  const house = i => ({ id: i, kind: 'house', x: 100 + 20 * i, z: 0, slots: 2, floors: 2 }), list = [...Array(40).keys()].map(house); list.push({ id: 40, kind: 'hall', x: -100, z: 0, slots: 3, floors: 1 });
  world.lootRooms = () => ({ list, find: (h, k) => ({ x: h.x + (h.kind === 'hall' ? 40 * Math.random() - 20 : 0), z: 0, y: 3 * k, rise: 3 * k }) });
  let seed = 25;
  withRandom(() => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2 ** 32, () => {
    const city = [...mapLoot(world, BOT_HUBS[0], null, BOT_HUBS).values()], open = city.filter(it => it.rise == null), rooms = city.filter(it => it.rise != null);
    ok(PLACES.every(([, , x, z]) => open.some(it => Math.hypot(it.x - x, it.z - z) < 80)), 'there are supplies near every named place, including the outskirts');
    ok(open.every((s, i) => !world.waterAt(s.x) && !world.roofOver(s.x, s.z) && open.slice(0, i).every(t => Math.hypot(s.x - t.x, s.z - t.z) >= 18)), 'items in the open are spaced apart on dry land');
    ok(rooms.every((s, i) => rooms.slice(0, i).every(t => s.y !== t.y || Math.hypot(s.x - t.x, s.z - t.z) >= 5)), 'two things in one room do not lie together');
    const guns = city.filter(it => it.kind === 'gun'), full = list.filter(h => h.kind === 'house' && rooms.some(it => it.x === h.x)).length;
    ok(full > 25 && full < 40 && rooms.some(it => it.rise > 0) && rooms.some(it => it.rise === 0), 'most houses hold something, on both storeys, and some are empty', full);
    ok(guns.length > rooms.length / 8 && guns.length < rooms.length / 2 && guns.every(it => armOf(it.w) && it.rise != null), 'the weapons are in the buildings, a good part of what lies there', guns.length + ' of ' + rooms.length);
    ok(rooms.every(it => it.home === (it.x > 0 || undefined)), 'what lies in the homes is not for the bots');
    const back = unpackLoot(packLoot(city));
    ok(back.length === city.length && back.every((b, i) => { const c = city[i]; return b.id === c.id && b.kind === c.kind && b.w === c.w && Math.abs(b.x - c.x) < 0.051 && Math.abs(b.z - c.z) < 0.051 && (c.rise == null ? b.rise === undefined : Math.abs(b.rise - c.rise) < 0.006); }), 'the flat list of the loot reads back as it was sent');
    const arena = { cx: 0, cz: 0, r: 260, bases: [[[60, 30]], [[-60, -30]]] };
    const field = [...mapLoot(world, arena, arena, null).values()];
    ok(field.length === INV.itemCount && field.every(it => Math.hypot(it.x, it.z) < arena.r), 'arena loot stays within its own field and count');
    ok(mapLoot(world, arena, arena, null, 0).size === 0, 'a game without pickups has none at bases or indoors either');
  });
}

/* ---------- 2l. the ready belt and the backpack stores ---------- */
console.log('the ready belt and the backpack stores:');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'belt' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  const p = A.handle.player;
  clock += 3000;
  ok(INV.medMax === 3 && INV.nadeMax === 2, 'the belt caps: three kits, two grenades of a kind');
  ok(p.nades === 2 && p.meds === 0, 'the spawn belt: two grenades ready, no kits', p.nades + '/' + p.meds);
  // place an item at the player's feet and let the pickup tick take it
  const pick = kind => { const it = [...g.items.values()].find(i => i.kind === kind); it.x = p.x; it.z = p.z; it.active = true; g.stepItems(); return it; };
  pick('med'); pick('med'); pick('med');
  ok(p.meds === 3, 'three kits are ready (the belt cap)', String(p.meds));
  pick('med'); pick('med');
  ok(p.meds === 3 && p.pack.filter(k => k === 'med').length === 2, 'the surplus kits ride in the pack', JSON.stringify(p.pack));
  ok(A.all('took').some(m => m.kind === 'med' && m.where === 'pack'), 'a stored pickup is reported as going to the pack');
  p.hp = 40;
  msg(A, { t: 'use', kind: 'med' });
  ok(p.hp === 90 && p.meds === 3 && p.pack.filter(k => k === 'med').length === 1, 'a spent kit is replaced from the pack at once', p.hp + '/' + p.meds);
  pick('nade'); pick('nade');   // the belt is full: both go to the pack
  ok(p.nades === 2 && p.pack.filter(k => k === 'nade').length === 2, 'the surplus grenades ride in the pack', JSON.stringify(p.pack));
  msg(A, { t: 'throw', dx: 0, dy: 0.3, dz: -1 });
  ok(p.nades === 2 && p.pack.filter(k => k === 'nade').length === 1, 'a thrown grenade is replaced from the pack', p.nades + ' / ' + JSON.stringify(p.pack));
  ok(A.last('inv') && A.last('inv').nades === 2 && A.last('inv').pack.filter(k => k === 'nade').length === 1, 'the throw reports the refilled belt and the pack');
  clock += 1000;   // the throw cooldown (NADE.cooldownMs)
  msg(A, { t: 'throw', dx: 0, dy: 0.3, dz: -1 });   // the second stored grenade goes too: its cell frees up for the kits below
  ok(p.nades === 2 && p.pack.filter(k => k === 'nade').length === 0, 'the last stored grenade is thrown and its cell frees', JSON.stringify(p.pack));
  // the sights ride in the pack: mounting frees the cell, taking off returns the sight
  const free0 = p.pack.filter(k => k === null).length;
  pick('sight');
  ok(p.pack.includes('sight') && p.attach[0] === null, 'the picked sight rides in the pack');
  ok(A.last('inv').sights.sight === 1, 'the inv message counts the loose sight from the pack');
  msg(A, { t: 'attach', w: 0, kind: 'sight' });
  ok(p.attach[0] === 'sight' && !p.pack.includes('sight') && p.pack.filter(k => k === null).length === free0, 'mounting takes the sight out of the pack and frees the cell');
  msg(A, { t: 'attach', w: 0, kind: null });
  ok(p.attach[0] === null && p.pack.includes('sight'), 'taking off returns the sight to the pack');
  msg(A, { t: 'attach', w: 0, kind: 'sight' });
  pick('optic');
  msg(A, { t: 'attach', w: 0, kind: 'optic' });
  ok(p.attach[0] === 'optic' && p.pack.includes('sight') && !p.pack.includes('optic'), 'swapping the sight returns the old one to the cell the new one left');
  const s2 = pick('sight');   // two of a kind may be owned — one for each equipped gun
  ok(!s2.active && p.pack.filter(k => k === 'sight').length === 2, 'a second collimator is taken (one for each gun)');
  const s3 = pick('sight');   // the third is refused while two are owned
  ok(s3.active && p.pack.filter(k => k === 'sight').length === 2, 'a third collimator is refused while two are owned');
  pick('mro');
  ok(p.pack.includes('mro') && A.last('inv').sights.mro === 1, 'the other red dot (the MRO) is a kind of its own: taken with two 510C at hand');
  msg(A, { t: 'attach', w: 0, kind: 'mro' });
  ok(p.attach[0] === 'mro' && p.pack.includes('optic') && !p.pack.includes('mro'), 'the MRO goes on the gun as any sight');
  msg(A, { t: 'attach', w: 0, kind: 'optic' });
  p.pack[p.pack.indexOf('mro')] = null;   // the kits below fill the pack as before
  // a full pack refuses the take-off
  let guard = 0;
  while (p.pack.includes(null) && guard++ < 40) pick('med');
  ok(!p.pack.includes(null), 'the pack is full of stored kits', JSON.stringify(p.pack));
  msg(A, { t: 'attach', w: 0, kind: null });
  ok(p.attach[0] === 'optic' && A.last('chat') && /Рюкзак полон/.test(A.last('chat').text), 'a full pack refuses the take-off with a notice');
  // the ready message takes a stored item when the belt has room
  const mBefore = p.pack.filter(k => k === 'med').length;
  p.meds = 1;
  msg(A, { t: 'ready', kind: 'med' });
  ok(p.meds === 2 && p.pack.filter(k => k === 'med').length === mBefore - 1, 'the ready message moves a stored kit to the belt');
  // a death drops the own things in a backpack where the body fell (the lent grenades of the start do not drop);
  // the respawn lends the free kit, and walking over the backpack gives the things back
  const medsOwn = p.meds + p.pack.filter(k => k === 'med').length;
  p.fallTop = p.y + 50; msg(A, { t: 'fall', h: 50 });
  const bag = [...g.bags.values()].find(b => b.own === p.id);
  ok(!p.alive && bag && bag.items.optic === 1 && bag.items.sight === 2 && bag.items.med === medsOwn, 'the death drops the own things in a backpack', JSON.stringify(bag && bag.items));
  ok(bag && bag.items.nade === 2 && !bag.items.smoke && !bag.items.g0, 'the picked grenades drop, the lent smoke and guns do not', JSON.stringify(bag && bag.items));
  ok(A.last('bag') && A.last('bag').own === p.id, 'everybody hears of the backpack');
  clock += 3100;
  msg(A, { t: 'respawn' });
  ok(p.alive && p.meds === 0 && p.nades === 2 && p.attach[0] === null && !p.pack.includes('sight'), 'the respawn lends the free kit: the own things lie in the backpack', p.meds + '/' + p.nades);
  p.x = bag.x; p.z = bag.z; g.stepBags();
  ok(p.pack.includes('optic') && p.pack.filter(k => k === 'sight').length === 2 && p.meds === 3 && !p.pack.includes(null), 'walking over the backpack gives back what fits', JSON.stringify(p.pack));
  ok(g.bags.size === 1 && Object.keys(bag.items).length > 0 && A.last('bag').id === bag.id, 'what does not fit stays in the backpack', JSON.stringify(bag.items));
  ok(A.last('bagTook') && A.last('bagTook').own === 1, 'the pickup of the own backpack is reported');
  g.stop();
}

/* ---------- 2l'. the health comes back by itself ---------- */
console.log('the health comes back by itself:');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'regen' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Раненый', x: 0, z: 0, yaw: 0 });
  const p = A.handle.player, bot = g.addBot('easy');
  // a fall the server has seen: up at once (the ramparts are the page's knowledge), then down in steps
  const drop = h => { const st = y => msg(A, { t: 'state', x: 0, y, z: 0, yaw: 0, pitch: 0 }); st(1.7 + h); for (const k of [0.7, 0.3, 0]) { clock += 120; st(1.7 + h * k); } msg(A, { t: 'fall', h }); };
  const run = ms => { for (let t = 0; t < ms; t += 200) { clock += 200; g.stepRegen(); } };
  clock += 3000; g.stepRegen();
  drop(10);
  const hurt = p.hp;
  ok(hurt < 60 && hurt > 0, 'a fall wounds', String(hurt));
  run(REGEN.delayMs);
  ok(p.hp === hurt && !A.last('heal'), 'nothing heals while the wait lasts', String(p.hp));
  run(4000);
  const grown = p.hp;
  ok(near(grown, hurt + 4 * regenRate(hurt), 1), 'then the health grows by its rate', grown + ' from ' + hurt);
  ok(A.last('heal')?.hp === p.hp && A.last('heal').quiet === 1 && A.last('heal').regen === 1, 'and the page is told', JSON.stringify(A.last('heal')));
  drop(5);
  const again = p.hp;
  ok(again > 0 && again < grown, 'new damage takes some of it back', String(again));
  run(REGEN.delayMs);
  ok(p.hp === again, 'and starts the wait again', String(p.hp));
  bot.hp = 50; bot.woundAt = clock;
  run(REGEN.delayMs + 4000);
  ok(near(bot.hp, 50 + 4 * regenRate(50), 1), 'a bot heals the same', String(bot.hp));
  // the pace: quick at first, slower and slower towards the full
  const secs = to => { let n = 0; while (p.hp < to && n < 600) { run(200); n++; } return n / 5; };
  p.hp = 10; const low = secs(40), mid = secs(70), top = secs(100);
  ok(low < mid && mid < top && near(low, 13, 2) && near(mid, 19, 2) && near(top, 36, 3), 'each third to the full takes longer than the one before', [low, mid, top].join(' / ') + ' s');
  run(60000);
  ok(p.hp === 100 && bot.hp === 100, 'up to the full and not over', p.hp + ' / ' + bot.hp);
  drop(30);
  run(REGEN.delayMs + 2000);
  ok(!p.alive && p.hp <= 0, 'the dead do not heal', String(p.hp));
  g.stop();
}

/* ---------- 2m. the smoke and the napalm: zones, belts, the fire's damage, the bots' reactions ---------- */
console.log('smoke and napalm (zones):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'zones', ...teamed({ shooter: 'DVN', mate: 'DVN' }) });
  const A = seat(g, conn()), B = seat(g, conn()), C = seat(g, conn());
  msg(A, { t: 'join', key: 'shooter', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', key: 'target', name: 'Мишень', x: 0, z: -2, yaw: 0 });
  msg(C, { t: 'join', key: 'mate', name: 'Товарищ', x: 2, z: 0, yaw: 0 });
  const p = A.handle.player, q = B.handle.player, r = C.handle.player;
  clock += 3000;
  for (const c of [A, B, C]) msg(c, { t: 'state', x: c.handle.player.x, y: 1.7, z: c.handle.player.z, yaw: 0, pitch: 0 });
  ok(p.nades === 2 && p.smokes === 1 && p.napalms === 1, 'the spawn belt: two frags, one smoke, one napalm', p.nades + '/' + p.smokes + '/' + p.napalms);
  // the smoke: a screen of radius 6, no damage, out after its 15 s
  msg(A, { t: 'throw', kind: 'smoke', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });
  ok(p.smokes === 0, 'the smoke throw spends the smoke');
  ok(A.last('nade') && A.last('nade').kind === 'smoke' && A.last('nade').fuse === 2000, 'the smoke flies with its own kind and fuse');
  for (let i = 0; i < 70; i++) { clock += 1000 / 30; g.stepNades(); }   // past the 2 s fuse
  const sz = A.last('zone');
  ok(sz && sz.kind === 'smoke' && sz.r === 6 && g.zones.size === 1, 'the smoke lays a screen of radius 6', JSON.stringify(sz));
  ok(q.hp === 100 && r.hp === 100 && !A.all('boom').length, 'the smoke neither hurts nor blasts');
  const late = seat(g, conn()); msg(late, { t: 'join', key: 'late', name: 'Опоздавший', x: 5, z: 5, yaw: 0 });
  const hz = late.last('hello') && late.last('hello').zones.find(z => z.kind === 'smoke');
  ok(hz && hz.durMs === SMOKE.durMs && hz.left > 0 && hz.left <= SMOKE.durMs, 'a late joiner gets the screen with its whole time and what is left of it', JSON.stringify(hz));
  clock += SMOKE.durMs + 100; g.stepNades();
  ok(g.zones.size === 0 && A.last('zoneEnd'), 'the screen is out after its 15 s');
  // the napalm: a burning patch of radius 4 — the enemy and the thrower burn, the teammate does not
  msg(A, { t: 'throw', kind: 'napalm', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });
  ok(p.napalms === 0, 'the napalm throw spends the napalm');
  for (let i = 0; i < 70; i++) { clock += 1000 / 30; g.stepNades(); }
  const fz = A.last('zone');
  ok(fz && fz.kind === 'fire' && fz.r === 4, 'the napalm lays a burning patch of radius 4', JSON.stringify(fz));
  ok(fz && Array.isArray(fz.cells) && fz.cells.length >= 15 && fz.cells.every(c => c.length === 5 && Math.hypot(c[0], c[2]) <= 4.01), 'the patch comes as its burning cells, all within the radius', fz && fz.cells && fz.cells.length);
  const lateF = seat(g, conn()); msg(lateF, { t: 'join', key: 'late2', name: 'Опоздавший 2', x: 30, z: 30, yaw: 0 });
  const hf = lateF.last('hello') && lateF.last('hello').zones.find(z => z.kind === 'fire');
  ok(hf && hf.cells && hf.cells.length === fz.cells.length && hf.by === p.id, 'a late joiner gets the patch with its cells and its thrower');
  const hpB = q.hp, hpA = p.hp;
  for (let i = 0; i < 30; i++) { clock += 1000 / 30; g.stepNades(); }   // a second in the fire
  ok(q.hp < hpB && q.hp >= hpB - 40, 'the enemy standing in the fire burns (~30 HP/s)', hpB + '->' + q.hp);
  ok(p.hp < hpA, 'the thrower burns in their own napalm too', hpA + '->' + p.hp);
  ok(r.hp === 100, 'the teammate walks through the fire unburnt');
  ok(B.all('hurt').some(m => m.fire), 'the burn is reported as fire (the page shows the orange edge, no aim punch)');
  for (let i = 0; i < 240; i++) { clock += 1000 / 30; g.stepNades(); }   // the rest of the 8 s
  ok(!q.alive && A.all('kill').some(m => m.w === 11), 'the fire kills and the kill feed names the napalm (w 11)');
  ok(g.zones.size === 0, 'the patch is out after its 8 s');
  // the belts of the new kinds: pickup, surplus in the pack, refill, the ready message
  // (the thrower burnt in their own fire above — come back to life to pick the items up)
  if (!p.alive) { p.diedAt = clock; clock += 3100; msg(A, { t: 'respawn' }); clock += 3000; }
  const pick = kind => { const it = [...g.items.values()].find(i => i.kind === kind); it.x = p.x; it.z = p.z; it.active = true; g.stepItems(); return it; };
  p.smokes = 0;
  pick('smoke'); pick('smoke'); pick('smoke');
  ok(p.smokes === 2 && p.pack.filter(k => k === 'smoke').length === 1, 'the smoke belt caps at 2, the surplus rides in the pack', JSON.stringify(p.pack));
  msg(A, { t: 'throw', kind: 'smoke', dx: 0, dy: 0.3, dz: -1 });
  ok(p.smokes === 2 && p.pack.filter(k => k === 'smoke').length === 0, 'a thrown smoke is replaced from the pack');
  p.napalms = 0; pick('napalm');
  ok(p.napalms === 1, 'the napalm pickup goes to the belt');
  msg(A, { t: 'ready', kind: 'napalm' });
  ok(p.napalms === 1, 'the ready message refuses a full belt');
  g.stop();
}
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'zonebots' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  const bot = g.addBot('easy');
  bot.x = 0; bot.z = -15; bot.y = 1.7; bot.hist = []; bot.yaw = Math.PI;   // looking his way (+z)
  const p = A.handle.player;
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  for (let i = 0; i < 40 && bot.bot.target !== p.id; i++) { clock += 250; bot.x = 0; bot.z = -15; g.stepBots(0.25); }   // the noticing takes a moment
  ok(bot.bot.target === p.id, 'the bot sees the enemy across the open square');
  msg(A, { t: 'throw', kind: 'smoke', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });
  for (let i = 0; i < 70; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(g.zones.size === 1, 'the screen lies between the bot and the enemy');
  clock += SMOKE.growMs;   // grown over his head: a puff just lit still shows the top of it
  bot.bot.look = 0; g.stepBots(0.3); bot.bot.look = 0; g.stepBots(0.3);
  ok(bot.bot.target === 0, 'the smoke hides the enemy from the bot');
  clock += 1000;
  msg(A, { t: 'throw', kind: 'napalm', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });   // into the standing screen
  const hpIn = p.hp;
  for (let i = 0; i < 70; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(A.last('fireOut') && A.last('fireOut').cells.length > 0, 'a napalm thrown into a standing smoke fizzles: the screen puts its cells out', JSON.stringify(A.last('fireOut')));
  for (let i = 0; i < 30; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(p.hp === hpIn && ![...g.zones.values()].some(z => z.kind === 'fire'), 'the fizzled napalm burns no one and is gone in a moment', hpIn + '->' + p.hp);
  clock += SMOKE.durMs; g.stepNades();   // the screen is gone
  ok(g.zones.size === 0, 'the screen is out');
  p.napalms = 1; msg(A, { t: 'throw', kind: 'napalm', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });
  p.x = 0; p.z = 12;   // the thrower steps out of their own fire
  for (let i = 0; i < 70; i++) { clock += 1000 / 30; g.stepNades(); }
  ok([...g.zones.values()].some(z => z.kind === 'fire'), 'the napalm burns at the square');
  bot.x = 0.5; bot.z = 0.5; bot.y = 1.7; bot.bot.target = 0;
  g.stepBots(0.1);
  ok(Math.hypot(bot.x, bot.z) > 0.6, 'the bot runs out of the fire before anything else', bot.x.toFixed(2) + '/' + bot.z.toFixed(2));
  const hp0 = bot.hp;
  for (let i = 0; i < 30; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(bot.hp < hp0, 'the fire burns the bot too');
  g.stop();
}

console.log('the napalm: the patch of burning cells, the walls and roofs, the spread, the smoke that puts it out, the bots:');
{
  // the shape alone (napalmCells over a fake world): the seeded jitter keeps it the same run to run
  const seeded = (k = 7) => () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
  const flat = flatWorld();
  const cells = napalmCells(flat, 0, 0, 0, seeded());
  ok(cells.length >= 18 && cells.length <= 40, 'a patch on open ground is a couple of dozen cells', cells.length);
  ok(cells.every(c => Math.hypot(c.x, c.z) <= NAPALM.radius + 0.01 && c.y === 0), 'all within the radius, on the ground');
  ok(cells[0].x === 0 && cells[0].z === 0 && cells[0].on === 0, 'the burst itself catches first');
  const rim = cells.filter(c => Math.hypot(c.x, c.z) > 2.5), heart = cells.filter(c => Math.hypot(c.x, c.z) < 1.4);
  ok(rim.length > 0 && rim.every(c => c.on > 250 && c.on <= NAPALM.spreadMs * 1.15), 'the fire spreads out to the rim over the spread time', rim.map(c => c.on).join(','));
  const mean = a => a.reduce((s, c) => s + c.off, 0) / a.length;
  ok(mean(rim) < mean(heart) && Math.max(...cells.map(c => c.off)) <= NAPALM.durMs, 'the rim burns out first, the heart last, all within the burn time', Math.round(mean(rim)) + ' < ' + Math.round(mean(heart)));
  const lob = napalmCells(flat, 0, 0, 0, seeded(99)), far = a => Math.max(...a.map(c => Math.hypot(c.x, c.z)));
  ok(lob.length !== cells.length || far(lob) !== far(cells), 'the rim is ragged, not the same disc every time');
  ok(fireHeat(cells[0], 0) === 0 && fireHeat(cells[0], NAPALM.inMs) === 1 && fireHeat(cells[0], cells[0].off) === 0, 'a cell catches, burns, goes out');
  ok(fireUnder(cells, 1000, 0.3, 0, 0.2) === 1 && fireUnder(cells, 1000, 0.3, 3, 0.2) === 0 && fireUnder(cells, 1000, 6, 0, 0) === 0, 'the heat is under the feet on the surface, not above it or out of the patch');
  // a wall beside the burst: the fire stops at it, nothing on the far side
  const wall = (x, z) => (x >= 1.6 && x <= 2.0 && Math.abs(z) < 20 ? { top: 6, ring: base(1.8, 0, 0.2) } : null);
  const wc = napalmCells(flatWorld(wall), 0, 0, 0, seeded());
  ok(wc.length > 5 && wc.every(c => c.x < 1.6), 'a wall stops the fire: no cell beyond it', wc.filter(c => c.x >= 1.6).length);
  // an arch through the wall: the fire flows through the gap, not through the stone round it
  const arch = (x, z) => (x >= 1.6 && x <= 2.0 && Math.abs(z) < 20 && Math.abs(z) > 0.9 ? { top: 6 } : null);
  const ac = napalmCells(flatWorld(arch), 0, 0, 0, seeded());
  ok(ac.some(c => c.x > 2.0) && ac.filter(c => c.x > 2.0).every(c => c.on > 200), 'through an arch the fire flows on, a little later', ac.filter(c => c.x > 2.0).length);
  // a roof: the burst on it keeps the fire on that roof; near the edge none spills into the air
  const house = (x, z) => (Math.abs(x) <= 10 && Math.abs(z) <= 10 ? { top: 6 } : null);
  const rc = napalmCells(flatWorld(house), 8.5, 6, 0, seeded());
  ok(rc.length > 5 && rc.every(c => c.y === 6 && c.x <= 10), 'on a roof the fire stays on the roof, none over its edge', rc.filter(c => c.x > 10).length);
  // a kerb is climbed, a terrace wall is not
  const kerb = napalmCells(flatWorld(() => null, x => (x > 1 ? 0.15 : 0)), 0, 0, 0, seeded());
  ok(kerb.some(c => c.x > 1.3 && c.y === 0.15), 'the fire runs over a kerb onto the pavement');
  const terrace = napalmCells(flatWorld(() => null, x => (x > 1 ? 2 : 0)), 0, 0, 0, seeded());
  ok(terrace.every(c => c.x <= 1), 'a terrace two metres high stops it', terrace.filter(c => c.x > 1).length);
}
{
  // in the game: a wall between the fire and a player spares him; the spread reaches the rim later than the heart
  let clock = 1e6;
  const wall = (x, z) => (x >= 1.6 && x <= 2.0 && Math.abs(z) < 20 ? { top: 6, ring: base(1.8, 0, 0.2) } : null);
  const g = createGame({ world: flatWorld(wall), area: { cx: 0, cz: 0 }, now: () => clock, name: 'napalm-wall' });
  const A = seat(g, conn()), B = seat(g, conn()), C = seat(g, conn());
  msg(A, { t: 'join', name: 'Поджигатель', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'За стеной', x: 2.8, z: 0, yaw: 0 });
  msg(C, { t: 'join', name: 'На открытом', x: -2.2, z: 0, yaw: 0 });
  const p = A.handle.player, q = B.handle.player, r = C.handle.player;
  clock += 3000;
  for (const c of [A, B, C]) msg(c, { t: 'state', x: c.handle.player.x, y: 1.7, z: c.handle.player.z, yaw: 0, pitch: 0 });
  msg(A, { t: 'throw', kind: 'napalm', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });
  p.x = -12; p.z = 0;   // the thrower steps away
  for (let i = 0; i < 61; i++) { clock += 1000 / 30; g.stepNades(); }   // just past the fuse
  const z = [...g.zones.values()].find(f => f.kind === 'fire');
  ok(z && z.cells.every(c => c.x < 1.6), 'the patch lies on the thrower’s side of the wall');
  ok(r.hp === 100, 'the rim has not caught yet the moment the napalm bursts', r.hp);
  for (let i = 0; i < 45; i++) { clock += 1000 / 30; g.stepNades(); }
  ok(r.hp < 100, 'the spread reaches the player on the open side');
  ok(q.hp === 100, 'the player behind the wall, 2.8 m from the burst, does not burn', q.hp);
  g.stop();
}
{
  // a smoke thrown into the fire puts it out: from its canister outward, the cells under its core go out, the burning stops,
  // the patch ends before its time
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'douse', ...teamed({ shooter: 'DVN', mate: 'DVN' }) });
  const A = seat(g, conn()), B = seat(g, conn()), C = seat(g, conn());
  msg(A, { t: 'join', key: 'shooter', name: 'Поджигатель', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', key: 'target', name: 'Мишень', x: 15, z: 0, yaw: 0 });
  msg(C, { t: 'join', key: 'mate', name: 'Пожарный', x: 0, z: -15, yaw: 0 });
  const p = A.handle.player, q = B.handle.player, r = C.handle.player;
  clock += 3000;
  for (const c of [A, B, C]) msg(c, { t: 'state', x: c.handle.player.x, y: 1.7, z: c.handle.player.z, yaw: 0, pitch: 0 });
  const t0 = clock;
  msg(A, { t: 'throw', kind: 'napalm', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });
  p.x = -15; p.z = 0;
  const run = ms => { const end = clock + ms; while (clock < end) { clock += 1000 / 30; g.stepNades(); } };
  run(2600);
  const f = [...g.zones.values()].find(z => z.kind === 'fire');
  r.x = f.x; r.z = f.z; r.hist.length = 0;   // the teammate walks into the heart of the fire (its burst, wherever it lay)
  run(300);
  ok(r.hp === 100, 'the teammate stands in the fire unburnt');
  msg(C, { t: 'throw', kind: 'smoke', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });   // the teammate drops a smoke into it
  run(1500);
  q.x = f.x + 1; q.z = f.z; q.hist.length = 0;   // the enemy walks into the fire just before the smoke goes off
  run(500);
  ok(q.hp < 100, 'the enemy in the fire burns', q.hp);
  run(1200);
  const out = A.all('fireOut');
  ok(out.length > 0 && out[0].cells.every(([i, off]) => Number.isInteger(i) && off > 0), 'the smoke puts the cells out and tells the page which', out.length);
  const h1 = q.hp;
  run(1500);
  ok(q.hp === h1, 'under the smoke the fire burns no more', h1 + '->' + q.hp);
  const end = A.all('zoneEnd').length;
  ok(end >= 1 && ![...g.zones.values()].some(f => f.kind === 'fire') && clock - t0 < 2000 + NAPALM.durMs - 1000, 'the doused patch ends before its time', (clock - t0) + ' ms');
  g.stop();
}
{
  // the napalm sticks: out of the fire the body burns on for NAPALM.stickMs, then stops; the water puts it out at once
  let clock = 1e6;
  const wat = (x, z) => x > 30 ? 0 : null, world = flatWorld(undefined, undefined, wat); world.water = wat;   // a river east of x 30
  const g = createGame({ world, area: { cx: 0, cz: 0 }, now: () => clock, name: 'stick' });
  const A = seat(g, conn()), B = seat(g, conn()), C = seat(g, conn());
  msg(A, { t: 'join', key: 'shooter', name: 'Поджигатель', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', key: 'dry', name: 'Сухой', x: 15, z: 0, yaw: 0 });
  msg(C, { t: 'join', key: 'wet', name: 'Мокрый', x: 0, z: 15, yaw: 0 });
  const p = A.handle.player, q = B.handle.player, r = C.handle.player;
  clock += 3000;
  for (const c of [A, B, C]) msg(c, { t: 'state', x: c.handle.player.x, y: 1.7, z: c.handle.player.z, yaw: 0, pitch: 0 });
  msg(A, { t: 'throw', kind: 'napalm', dx: 0, dy: -1, dz: 0, sp: NADE.minSpeed });
  p.x = -15; p.z = 0;
  const run = ms => { const end = clock + ms; while (clock < end) { clock += 1000 / 30; g.stepNades(); } };
  run(2600);
  const f = [...g.zones.values()].find(z => z.kind === 'fire');
  for (const v of [q, r]) { v.x = f.x; v.z = f.z; v.hist.length = 0; }
  run(500);
  ok(q.hp < 100 && r.hp < 100, 'both stand in the fire and burn', q.hp + ' ' + r.hp);
  q.x = f.x - 10; r.x = 31; r.z = f.z; q.hist.length = r.hist.length = 0;   // one runs out onto dry ground, one into the river
  const hq = q.hp, hr = r.hp;
  run(1000);
  ok(q.hp < hq - 5 && B.all('hurt').at(-1).fire, 'out of the fire the napalm burns on (fire, no aim punch)', hq + '->' + q.hp);
  ok(r.hp === hr && A.all('burnOut').some(m => m.id === r.id && m.w === 'w'), 'the water puts it out at once and tells the pages', hr + '->' + r.hp);
  run(1200);
  const hq2 = q.hp;
  run(1000);
  ok(q.hp === hq2 && hq - hq2 >= 15 && hq - hq2 <= 30, 'the stuck napalm burns out after NAPALM.stickMs (~24 HP)', hq + '->' + hq2 + '->' + q.hp);
  g.stop();
}
{
  // the bots: one out of the fire does not step into it; a camper holding still gets a napalm under his feet
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'napalm-bots' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Сидит в углу', x: 0, z: 0, yaw: 0 });
  const p = A.handle.player;
  const bot = g.addBot('hard');
  clock += 3000;
  bot.x = 0; bot.z = -18; bot.y = 1.7; bot.hist = []; bot.nades = 0; bot.napalms = 1; bot.protectUntil = 0; bot.bot.role = 0; bot.wep = 0; bot.yaw = Math.PI;   // a rifleman (a sniper would hold the far side, out of a throw), looking his way
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  p.hp = 1e6;   // the camper outlives the shooting: the test waits for the napalm
  let thrown = null;
  for (let i = 0; i < 80 && !thrown; i++) {
    // Keep the camper in view while awareness builds. Even with its position fixed a roaming bot can turn away.
    clock += 100; bot.x = 0; bot.z = -18; bot.yaw = Math.PI; g.stepBots(0.1);
    msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
    thrown = A.all('nade').find(m => m.by === bot.id && m.kind === 'napalm');
  }
  ok(thrown, 'the bot throws a napalm at an enemy who holds still');
  let land = null;
  if (thrown) {
    bot.x = 30; bot.z = -18;   // out of the way of its own flight
    for (let i = 0; i < 70 && !land; i++) { clock += 1000 / 30; g.stepNades(); land = [...g.zones.values()].find(z => z.kind === 'fire'); }
  }
  ok(land && Math.hypot(land.x, land.z) < 2.5, 'the napalm comes to rest at the camper’s feet', land ? land.x.toFixed(1) + ',' + land.z.toFixed(1) : 'none');
  ok(bot.napalms === 0, 'the bot spends its napalm');
  // a bot beside the patch, out of it, fighting: it keeps its feet out of the fire
  if (land) {
    bot.x = land.x - 5.2; bot.z = land.z; bot.y = 1.7; bot.hp = 100; bot.bot.target = 0; bot.bot.path = null;
    p.x = land.x + 12; p.z = land.z; msg(A, { t: 'state', x: p.x, y: 1.7, z: p.z, yaw: 0, pitch: 0 });
    let burnt = 0;
    for (let i = 0; i < 40; i++) { clock += 50; g.stepBots(0.05); g.stepNades(); if (fireUnder(land.cells, clock - land.t0, bot.x, bot.y - bot.eye, bot.z) >= NAPALM.hot) burnt++; }
    ok(burnt === 0, 'a bot out of the fire does not step into it', burnt + ' steps in the fire');
  }
  g.stop();
}

console.log('the smoke screen: its shape in time, the depth of smoke on a sight line, the bots behind it:');
{
  const R = SMOKE.radius, D = SMOKE.durMs;
  const c0 = smokeCore(R, 0, D), cg = smokeCore(R, SMOKE.growMs, D), ch = smokeCore(R, D / 2, D), ce = smokeCore(R, D - 300, D);
  ok(c0 && Math.abs(c0.rc - R * 0.85 * 0.25) < 1e-9 && c0.hc < SMOKE.height * 0.4, 'the screen starts as a puff a quarter of its width', JSON.stringify(c0));
  ok(cg && Math.abs(cg.rc - R * 0.85) < 1e-9 && Math.abs(cg.hc - SMOKE.height) < 1e-9 && ch.rc === cg.rc, 'it stands full by growMs and holds', JSON.stringify(cg));
  ok(ce && ce.rc < 0.5 && smokeCore(R, D, D) === null && smokeCore(R, -1, D) === null, 'it thins away over fadeMs and is out at the end', JSON.stringify(ce));
  const full = [{ x: 0, y: 0, z: 0, ...ch }];
  const across = smokeDepth(full, [-20, 1.5, 0], [20, 1.5, 0]);
  ok(Math.abs(across - 2 * ch.rc * Math.sqrt(1 - (1.5 / ch.hc) ** 2)) < 1e-6, 'a sight line across the middle goes through the whole chord', across.toFixed(2));
  ok(smokeDepth(full, [-20, ch.hc + 0.3, 0], [20, ch.hc + 0.3, 0]) === 0, 'a sight line over the dome sees over it');
  ok(smokeDepth(full, [-20, 1.5, ch.rc - 0.1], [20, 1.5, ch.rc - 0.1]) < SMOKE.hide, 'one grazing its edge goes through too little to be hidden');
  ok(smokeDepth(full, [0, 1.5, 0], [0, 1.5, 0.5]) < SMOKE.hide && smokeDepth(full, [0, 1.5, 0], [0, 1.5, 3]) >= SMOKE.hide, 'inside it you see a step ahead, not the far side');
  ok(smokeDepth(full, [-20, -1, 0], [20, -1, 0]) === 0, 'under the surface there is no smoke');
  { // the smoke the pages draw (src/render/smoke-fog.mjs) hides what the rule hides, for the whole life of a screen, and dims nothing beside it
    let seed = 3; const rnd = (a, b) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a), bad = [];
    for (const age of [300, 1000, 2500, 8000, 13000, 14700]) {
      const c = { x: 0, y: 0, z: 0, ...smokeCore(SMOKE.radius, age, SMOKE.durMs) }, t = smokeTable(); smokeFill(t, [c], c); let light = 0, hidden = 0, dim = 0, clear = 0;
      for (let i = 0; i < 20000; i++) {
        const a = [rnd(-14, 14), rnd(0.1, 6), rnd(-14, 14)], b = [rnd(-7, 7), rnd(0, 3), rnd(-7, 7)], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), q = smokeLay(t, a, a.map((v, k) => (b[k] - v) / L), L), m = smokeDepth([c], a, b);
        if (m >= SMOKE.hide) { hidden++; light += Math.exp(-q); } else if (m === 0) { clear++; if (q > 1) dim++; }
      }
      if (light > 0.06 * hidden || dim > 0.12 * clear) bad.push([age, light / hidden, dim / clear]);
    }
    ok(!bad.length, 'the smoke drawn hides what the rule hides', JSON.stringify(bad));
  }
  ok(smokeDepth(full, [-20, 1.5, 0], [-12, 1.5, 0]) === 0, 'a sight line that stops short of the screen is clear');
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'smokebots' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  const bot = g.addBot('normal'), p = A.handle.player;
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  const place = () => { bot.x = 0; bot.z = -20; bot.y = 1.7; bot.hist = []; bot.bot.kx = bot.bot.kz = 0; bot.yaw = Math.PI; };   // looking his way (+z)
  for (let i = 0; i < 40 && bot.bot.target !== p.id; i++) { clock += 250; place(); bot.bot.look = 0; g.stepBots(0.05); }   // the noticing takes a moment
  ok(bot.bot.target === p.id, 'the bot sees the enemy 20 m away across the open square');
  // a screen laid half way: a fresh puff the bot sees over, the grown screen it does not
  g.zones.set(990, { id: 990, kind: 'smoke', x: 0, y: 0, z: -10, r: SMOKE.radius, t0: clock, dur: SMOKE.durMs, until: clock + SMOKE.durMs, by: p.id, lastTick: 0 });
  place(); bot.bot.look = 0; g.stepBots(0.05);
  ok(bot.bot.target === p.id, 'a screen just lit is still a puff: the bot sees over it');
  clock += SMOKE.growMs; place(); bot.bot.look = 0; g.stepBots(0.05);
  ok(bot.bot.target === 0, 'grown, the screen between them hides the enemy from the bot');
  clock += SMOKE.durMs - SMOKE.growMs - 200; place(); bot.bot.look = 0; g.stepBots(0.05);
  ok(bot.bot.target === p.id, 'a screen running out thins and the bot sees through it again');
  g.zones.delete(990);
  // a hurt bot falling back throws a smoke between itself and the enemy
  place(); bot.bot.look = 0; g.stepBots(0.05); clock += 1000; place(); g.stepBots(0.05);
  bot.hp = 20; bot.bot.lastHp = 20; bot.bot.retreatUntil = 0; bot.smokes = 1; bot.lastNade = 0;
  place(); withRandom(() => 0.01, () => g.stepBots(0.05));   // the 2 % chance of falling back, now
  const sm = A.all('nade').find(m => m.kind === 'smoke' && m.by === bot.id);
  ok(sm && bot.smokes === 0 && bot.bot.retreatUntil > clock, 'a hurt bot falling back covers itself with a smoke', JSON.stringify(sm));
  for (let i = 0; i < 70; i++) { clock += 1000 / 30; g.stepNades(); }
  const bz = [...g.zones.values()].find(z => z.kind === 'smoke');
  ok(bz && bz.z > -19 && bz.z < -4 && Math.abs(bz.x) < 2, 'it lands between them, short of the enemy', bz && bz.x.toFixed(1) + '/' + bz.z.toFixed(1));
  g.stop();
}

/* ---------- 2j. the player cap ---------- */
console.log('the player cap (64):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'cap' });
  ok(g.health().max === 64, 'the server holds up to 64 players');
  const bots = [];
  for (let i = 0; i < 64; i++) bots.push(g.addBot('easy'));
  ok(bots.every(b => b), '64 bots fit');
  ok(g.addBot('easy') === null, 'the 65th bot is refused');
  ok(new Set(bots.map(b => b.name)).size === 64, 'the bot names stay unique past the 16-name list');
  const H = seat(g, conn());
  msg(H, { t: 'join', name: 'Игрок', x: 0, z: 0, yaw: 0 });
  ok(H.last('hello') && g.health().players === 1 && g.health().bots === 63 && H.last('hello').board.length === 64, 'the first human replaces one bot before hello');
  H.handle.close();
  ok(g.health().bots === 64, 'the vacant seat is filled again');
  g.stop();
  // a small server of two places: two bots initially, the third human is refused
  const g2 = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'full', maxPlayers: 2 });
  for (let i = 0; i < 2; i++) g2.addBot('easy');
  const A = seat(g2, conn()), B = seat(g2, conn()), C = seat(g2, conn());
  msg(A, { t: 'join', name: 'Первый', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Второй', x: 0, z: 0, yaw: 0 });
  ok(A.last('hello') && B.last('hello') && g2.health().bots === 0 && A.last('left'), 'two humans join a server whose bots fill its two places');
  msg(C, { t: 'join', name: 'Третий', x: 0, z: 0, yaw: 0 });
  ok(C.last('full') && !C.last('hello') && g2.health().bots === 0, 'a refused join leaves the roster unchanged');
  ok(g2.addBot('easy') === null && g2.health().bots === 0, 'no bot fits beside a full team');
  g2.setBotTarget(1);
  A.handle.close();
  ok(g2.health().bots === 0, 'one human still fills the reduced target');
  B.handle.close(); B.handle.close();
  ok(g2.health().bots === 1, 'one bot returns even after a repeated close');
  g2.stop();
}

/* ---------- 3. bot truce and event fights ---------- */
console.log('bot truce (controlled clock):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, match: {}, itemCount: 0 });
  g.stop();
  const bots = [g.addBot('hard'), g.addBot('hard'), g.addBot('hard')];
  const [, b, c] = bots;
  // Three in a line. The first sees both others, with the second closer. Keep them
  // in view for several looks, before any of them can move away or end the fight.
  const face = (x, z) => {
    for (let i = 0; i < 10; i++) {
      bots.forEach((p, k) => {
        Object.assign(p, { x, y: 1.7, z: z - 4 * k, yaw: p === c ? Math.PI : 0, protectUntil: 0 });
        p.bot.look = 0; p.bot.nextShot = clock + 1000;
      });
      clock += 50; g.stepBots(0.05);
    }
    return bots.map(p => p.bot.target);
  };
  const quiet = () => bots.every(p => !p.bot.target && !p.bot.lastSeen && !p.bot.heard && !p.bot.suspect && !p.bot.aware.size);
  face(0, 0);
  ok(quiet() && bots.every(p => !p.bot.pathTarget), 'bots neither notice nor route towards other bots in ordinary play');
  g.cargoDrop();
  const { x, z, landAt } = g.cargo;
  face(x + 350, z);
  ok(quiet(), 'a distant cargo drop does not start a fight elsewhere');
  ok(face(x, z)[0] === b.id, 'bots fight for the falling crate');
  clock = landAt; g.stepCargo();
  ok(face(x + 150, z)[0] === b.id, 'bots approaching the landed crate fight for it');
  c.x = x; c.z = z; g.stepCargo();
  ok(!g.cargo && c.markUntil > clock && face(x, z)[0] === c.id && b.bot.target === c.id, 'the marked bot is hunted while its pursuers spare each other');
  clock = c.markUntil; g.stepBots(0.05);
  ok(quiet(), 'the mark expires between looks and the bots forget their chase immediately');
  g.stepCargo();
  g.holyStart();
  face(0, 0);
  ok(quiet(), 'bots away from Church Hill keep the truce');
  ok(face(HOLY.hill.cx, HOLY.hill.cz)[0] === b.id, 'bots fight on Church Hill during the race');
  g.holyStop(); g.stepBots(0.05);
  ok(quiet(), 'the race ends while the bots are still on the hill and the fight stops');

  g.addBot('hard');   // the joining human replaces this bot, keeping the three under test
  const H = seat(g, conn()); msg(H, { t: 'join', name: 'Test', x: 900, z: 900, yaw: 0 });
  g.siegeStart(); msg(H, { t: 'siegeJoin', side: 'a' });
  face(0, 0);
  ok(quiet(), 'siege registration alone does not start bot fights');
  clock += SIEGE.regMs; g.stepSiege(); clock += SIEGE.prepMs; g.stepSiege();
  const targets = face(SIEGE.cx, SIEGE.cz);
  ok(g.siege?.phase === 'assault' && targets.every((id, i) => id && g.players.get(id).siege !== bots[i].siege), 'siege bots only target the opposing side');
  g.siegeStop(); face(0, 0);
  ok(quiet(), 'bots back in town forget siege enemies');
  clock = g.match.stormAt; g.stepMatch();
  ok(face(0, 0)[0] === b.id, 'the storm makes bots rivals across the city');
}
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, itemCount: 0 });
  g.stop();
  const H = seat(g, conn()); msg(H, { t: 'join', name: 'Test', x: 0, z: -9, yaw: 0 });
  const a = g.addBot('hard'), b = g.addBot('hard');
  clock += 3000;
  b.bot.look = 10;   // the second bot is listening only, between the first and the player
  for (let i = 0; i < 80 && H.handle.player.hp === 100; i++) {
    Object.assign(a, { x: 0, y: 1.7, z: 0, yaw: 0 });
    Object.assign(b, { x: 0, y: 1.7, z: -4, yaw: 0 });
    clock += 50; g.stepBots(0.05); g.stepBullets();
  }
  ok(a.bot.target === H.handle.player.id && H.handle.player.hp < 100, 'an ordinary bot still targets and hits the player past another bot');
  ok(b.hp === 100 && !b.bot.heard && !b.bot.hurtFrom, 'a bot in the way takes no damage and ignores the other bot’s shots');
}

/* ---------- a real fight over the cargo ---------- */
console.log('cargo fight (8 hard bots, 12 s of the virtual clock):');
{
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, arena: { cx: 0, cz: 0, r: 60, bases: [base(0, -25, 4), base(0, 25, 4)] }, level: 'hard', name: 'bots' });
  const S = seat(g, conn());
  msg(S, { t: 'join', name: 'Р—СЂРёС‚РµР»СЊ', x: 0, z: 0, yaw: 0 });
  for (let i = 0; i < 8; i++) g.addBot();
  g.cargoDrop();   // the whole arena fits within the approach to the falling crate
  await wait(12000);
  const kills = S.all('kill').filter(m => m.killer !== m.victim && g.players.get(m.killer).bot && g.players.get(m.victim).bot), heads = kills.filter(m => m.head).length, shots = S.all('shot').length;
  g.stop();
  console.log(`  bots: ${shots} shots, ${kills.length} kills (${heads} headshots)`);
  ok(shots > 20, 'the bots shoot');
  ok(kills.length >= 2, 'the bots kill with the small hitboxes', String(kills.length));
  const gl = S.all('nade').filter(m => m.kind === 'gl').length;
  ok(gl <= shots / 4, 'the bots fight with the guns, the RG-6 only now and then', gl + ' rounds, ' + shots + ' shots');
}

/* ---------- 3b. bot tactics: roles, weapons, footwork, cover, reaction (controlled clock) ---------- */
console.log('bot tactics (roles, weapons, footwork, cover, reaction):');
{
  // roles: a squad is born with different favourite guns, each in hand from the first step
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, arena: { cx: 0, cz: 0, r: 80, bases: [base(0, -40, 5), base(0, 40, 5)] }, now: () => clock, name: 'roles' });
  // Sample the role distribution evenly instead of hoping for a varied squad in 24 draws.
  const bots = Array.from({ length: 24 }, (_, i) =>
    withRandom(() => (i + 0.5) / 24, () => g.addBot(i % 2 ? 'hard' : 'normal')));
  const roles = new Set(bots.map(b => b.bot.role));
  ok(roles.size >= 3, 'a squad carries at least three different favourite guns', [...roles].join(','));
  ok(bots.every(b => b.wep === b.bot.role), 'every bot spawns holding its favourite gun');
  g.stop();
}
// Exercise each role in a fresh game. In a free fight a bot can spend the whole round
// outside its preferred range or lose its first opponent before it gets a turn.
for (const [role, distance] of [28, 8, 90, 14, 55, 26, 32, 45].entries()) {
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'roles' });
  const E = seat(g, conn()); msg(E, { t: 'join', name: 'Мишень', x: 0, z: -distance, yaw: 0 });
  const bot = g.addBot('hard');
  // Start with a different choice so the bot has to select its own favourite.
  Object.assign(bot, { x: 0, y: 1.7, z: 0, yaw: 0, wep: role === 0 ? 1 : 0 });
  Object.assign(bot.bot, { role, target: E.handle.player.id });
  clock += 3000;
  withRandom(() => 0.5, () => {
    // Allow time to switch, without a random hop or special action interrupting the turn.
    for (let i = 0; i < 20 && !E.last('shot'); i++) { clock += 50; g.stepBots(0.05); }
  });
  const shot = E.last('shot');
  ok(shot?.id === bot.id && shot.w === role, `the ${WEAPONS[role].name} role fires its own gun`, JSON.stringify(shot));
  if (role === 2 || role === 4) ok(bot.eye < 1.5, `the ${WEAPONS[role].name} role crouches to steady a long gun`);
  g.stop();
}
{
  // No threats, lingering effects or round ending from a previous fight.
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'reload' });
  const bot = g.addBot('hard'), w = bot.wep;
  bot.mag[w] = 1; bot.reserve[w] = 100;
  clock += 3000; g.stepBots(0.05);
  ok(bot.reloadW === w && bot.reloadDone > clock, 'a bot reloads when safe with a nearly empty magazine');
  clock += reloadAll(w, 1); g.stepItems();
  ok(bot.mag[w] === magMost(w, 1), 'the safe reload fills the magazine');
  g.stop();
}
{
  let clock = 1e6, hopAir = 0;
  const h = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'hop' });
  const E = seat(h, conn()); msg(E, { t: 'join', name: 'Мишень', x: 0, z: 0, yaw: 0 });
  const hb = h.addBot('hard');
  Object.assign(hb, { x: 28, y: 1.7, z: 0, yaw: Math.PI / 2, wep: 0 });
  clock += 3000;
  // Start engaged and sample the hurt bot's 4% hop chance once.
  Object.assign(hb.bot, { role: 0, target: E.handle.player.id, look: 1, react: clock + 1000, hurtAt: clock });
  withRandom(() => 0.02, () => h.stepBots(0.05));
  for (let i = 0; i < 12; i++) { clock += 50; h.stepBots(0.05); if (hb.y - hb.eye > 0.3) hopAir++; }
  ok(hopAir > 0, 'a bot dodge-hops in a fight (air time)', String(hopAir));
  h.stop();
}
{
  // an unseen attacker: a bot shot from beyond its sight remembers the blow, turns on it and is alerted
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'alert' });
  const S = seat(g, conn()); msg(S, { t: 'join', name: 'Р—СЂРёС‚РµР»СЊ', x: 300, z: 300, yaw: 0 });   // the spectator stands aside, out of the line of fire
  const B = seat(g, conn()); msg(B, { t: 'join', name: 'РЎС‚СЂРµР»РѕРє', x: 0, z: 140, yaw: 0 });
  const bot = g.addBot('hard'); bot.x = 0; bot.z = 0; bot.y = 1.7; bot.yaw = 0;   // looks toward -z; the shooter is behind at +z, 140 m > sight 130
  clock += 3000;
  for (let i = 0; i < 4; i++) { clock += 50; g.stepBots(0.05); }   // let the bot settle and take its full hp into lastHp before the blow
  bot.x = 0; bot.z = 0; bot.y = 1.7; bot.hist.length = 0;   // pin it back: the settle ticks may roam, and the ray below aims at the origin
  msg(B, { t: 'state', x: 0, y: 1.7, z: 140, yaw: 0, pitch: 0 });
  const bid = bot.id, L = 140;
  msg(B, { t: 'shoot', w: 0, rays: [[0, (1.1 - 1.7) / L, -140 / L, L, bid]] });
  for (let i = 0; i < 12; i++) { clock += 50; g.stepBullets(); }   // the bullet flies the 140 m (~0.25 s)
  ok(bot.bot.hurtFrom && bot.bot.hurtFrom.id === B.handle.player.id, 'the bot remembers who hit it');
  ok(bot.hp < 100, 'the unseen shot lands', String(bot.hp));
  const yaw0 = bot.yaw;
  for (let i = 0; i < 30; i++) { clock += 50; g.stepBots(0.05); }   // 1.5 s: the bot turns on the alert
  ok(bot.bot.alert, 'the bot is alerted by the unseen attacker');
  ok(Math.abs(bot.yaw - yaw0) > 0.5, 'the bot turns toward the blow', `${yaw0.toFixed(2)} -> ${bot.yaw.toFixed(2)}`);
  g.stop();
}
{
  // reloading a slow gun with the enemy close: the bot falls back behind the nearest wall and crouches there
  let clock = 1e6;
  const house = (x, z) => (x > 2 && x < 10 && z > -3 && z < 3) ? { top: 9 } : null;   // a wall to the side: the bot can step behind it straight on
  // No spectator or random arena spawns: the only target is on the open side of the wall.
  const g = createGame({ world: flatWorld(house), area: { cx: 0, cz: 0, r: 60 }, now: () => clock, name: 'cover' });
  const E = seat(g, conn()); msg(E, { t: 'join', name: 'Враг', x: 0, z: -20, yaw: 0 });
  const bot = g.addBot('hard');
  Object.assign(bot, { x: 0, y: 1.7, z: 0, yaw: 0, wep: 4 });
  bot.mag[4] = 1;
  clock += 3000;
  Object.assign(bot.bot, { role: 4, target: E.handle.player.id, look: 1 });
  let retreated = false, covered = false, crouched = false;
  withRandom(() => 0.5, () => {
    for (let i = 0; i < 140; i++) {
      clock += 50; g.stepBots(0.05); g.stepItems();
      if (bot.bot.retreatUntil > clock) retreated = true;
      if (bot.bot.cover) covered = true;
      if (bot.bot.cover && bot.eye < 1.5) crouched = true;
    }
  });
  ok(retreated, 'the bot falls back while its slow gun reloads with the enemy close');
  ok(covered, 'the bot finds a wall to hide behind');
  ok(crouched, 'the bot crouches behind the cover');
  g.stop();
}

/* ---------- 3d. the bots' eyes, the roofs and the launcher: noticing takes a moment, leaves hide, a marksman climbs a
   fire ladder onto a flat roof and down again, the RG-6 is fired at a man on a roof and lobbed over a wall ---------- */
console.log('the bots\' eyes (SEE), the ladders and the RG-6:');
// a tree of lidar-trees.js as its 6 bytes (x, z in 0.2 m from −6600, the height in 0.2 m, the crown 0.8 m << 4 | kind)
const treeBytes = list => { const b = new Uint8Array(list.length * 6); list.forEach(([x, z, h, r, k], i) => { const X = Math.round((x + 6600) * 5), Z = Math.round((z + 6600) * 5); b.set([X & 255, X >> 8, Z & 255, Z >> 8, Math.round(h * 5), (Math.round(r / 0.8) << 4) | k], i * 6); }); return b; };
{
  // the field of view and the ear: an enemy standing still behind the bot is not seen; his shot is heard, the bot turns and sees him
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'eyes' });
  const A = seat(g, conn()); msg(A, { t: 'join', name: 'Сзади', x: 0, z: 0, yaw: 0 }); const p = A.handle.player;
  const bot = g.addBot('hard'); bot.bot.role = 0; bot.wep = 0;
  clock += 3000; msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  const pin = () => { bot.x = 0; bot.z = -25; bot.y = 1.7; bot.yaw = 0; bot.bot.path = [[0, -200]]; bot.bot.pi = 0; bot.bot.wpAt = clock; bot.bot.glanceT = 99; };   // walking away from him, looking ahead (−z)
  for (let i = 0; i < 12; i++) { clock += 250; pin(); g.stepBots(0.25); }
  ok(bot.bot.target === 0 && !(bot.bot.aware.get(p.id) > 0), 'a man standing behind the bot is not seen', String(bot.bot.aware.get(p.id)));
  msg(A, { t: 'shoot', w: 0, rays: [[1, 0, 0, 100, 0]] });   // a shot into the air beside him
  let turned = -1;
  for (let i = 0; i < 40 && !bot.bot.target; i++) { clock += 100; bot.x = 0; bot.z = -25; g.stepBots(0.1); if (turned < 0 && Math.cos(bot.yaw - Math.PI) > 0.7) turned = i; }
  ok(turned >= 0 && bot.bot.target === p.id, 'his shot is heard: the bot turns round and sees him', `turned at ${turned * 100} ms, target ${bot.bot.target}`);
  g.stop();
}
{
  // the time to notice grows with the distance and the stillness: near and running at once, far and crouched still a while
  const timeTo = (d, crouch, moving, level = 'normal', world = flatWorld()) => {
    let clock = 1e6;
    const g = createGame({ world, area: { cx: 0, cz: 0, r: 400 }, now: () => clock, name: 'notice' });
    const A = seat(g, conn()); msg(A, { t: 'join', name: 'Цель', x: 0, z: 0, yaw: 0 }); const p = A.handle.player;
    const bot = g.addBot(level); clock += 3000;
    let t = 0, x = 0;
    for (; t < 12000 && bot.bot.target !== p.id; t += 100) {
      clock += 100; if (moving) x += 0.6;   // 6 m/s across his view
      msg(A, { t: 'state', x: moving ? (x % 20) - 10 : 0, y: crouch ? 1.1 : 1.7, z: 0, yaw: 0, pitch: 0, crouch: !!crouch });
      p.eye = crouch ? 1.1 : 1.7;
      bot.x = 0; bot.z = -d; bot.y = 1.7; bot.yaw = Math.PI; bot.bot.path = null; bot.bot.wpAt = clock; bot.bot.routeAt = clock; bot.bot.glanceT = 99; g.stepBots(0.1);
    }
    g.stop(); return t;
  };
  const near = timeTo(12, false, true), far = timeTo(90, true, false), mid = timeTo(40, false, false);
  ok(near <= 800, 'a man running 12 m in front of the bot is noticed at once', near + ' ms');
  ok(mid > near && mid <= 3000, 'one standing still at 40 m in a second or two', mid + ' ms');
  ok(far >= 3000, 'one crouched still at 90 m takes long', far + ' ms');
  // a bush round a crouched man hides him; the same man in the open is seen
  const bushW = { ...flatWorld(), foliage: makeFoliage({ trees: treeBytes([[0, 0, 2.4, 2.4, 1]]), ground: () => 0 }) };
  const open = timeTo(25, true, false), bush = timeTo(25, true, false, 'normal', bushW);
  ok(open < 4000, 'a crouched man 25 m off in the open is seen', open + ' ms');
  ok(bush >= 12000, 'the same man in a bush is not', bush + ' ms');
  const depth = bushW.foliage.depth([0, 1.7, -25], [0, 0.8, 0]);
  ok(depth > 2, 'the bush\'s leaves on the line', depth.toFixed(2));
  // the hedges of the parks and the crowns above: a hedge hides a crouch behind it, a crown up high hides nothing at eye level
  const F = makeFoliage({ trees: treeBytes([[0, 0, 14, 4, 0]]), hedges: [[-5, -2, 5, -2]], ground: () => 0 });
  ok(F.depth([0, 1.7, -25], [0, 0.6, 0]) > 1.2, 'a hedge between hides a crouched man', F.depth([0, 1.7, -25], [0, 0.6, 0]).toFixed(2));
  ok(F.depth([0, 1.7, -25], [0, 1.5, 3]) === 0, 'a pine\'s crown up high does not hide a man walking under it', String(F.depth([0, 1.7, -25], [0, 1.5, 3])));
  ok(F.depth([0, 30, 0.5], [0, 0.5, 0]) > 2, 'seen from a roof, the crown does hide him', F.depth([0, 30, 0.5], [0, 0.5, 0]).toFixed(2));
}
{
  // a marksman climbs the fire ladder onto a flat roof, holds its edge crouched, and comes down again
  let clock = 1e6;
  const house = (x, z) => (x > 10 && x < 40 && z > -12 && z < 12) ? { top: 12 } : null;
  const L = { x: 10, z: 0, nx: -1, nz: 0, g: 0, wt: 12.6, yr: 12, pitched: false };
  const w = { ...flatWorld(house), ladders: [L] };
  const g = createGame({ world: w, area: { cx: 0, cz: 0, r: 300 }, now: () => clock, name: 'roof' });
  const bot = g.addBot('hard'); bot.bot.role = 2; bot.wep = 2; bot.x = -30; bot.z = 5; bot.y = 1.7; bot.protectUntil = 0;
  let picked = false, onLadder = 0, onRoof = 0, crouchRoof = 0, down = false, maxFeet = 0;
  for (let i = 0; i < 40 * 20; i++) {
    clock += 50;
    if (!bot.bot.lad && !picked) {
      bot.bot.path = null; bot.bot.routeAt = 0;
      withRandom(() => 0.05, () => g.stepBots(0.05));
    } else g.stepBots(0.05);
    const c = bot.bot.lad; if (c) picked = true;
    const feet = bot.y - bot.eye; maxFeet = Math.max(maxFeet, feet);
    if (c && (c.ph === 'up' || c.ph === 'down') && Math.abs(bot.x - 9.4) < 0.05 && feet > 0.5 && feet < 12) onLadder++;
    if (c && c.ph === 'roof') { onRoof++; if (bot.eye < 1.5) crouchRoof++; if (onRoof === 200) c.until = clock; }   // held long enough: time to come down
    if (picked && !c && onRoof) { down = true; break; }
  }
  ok(picked, 'a marksman out of the fight sets out for the fire ladder');
  ok(onLadder > 20, 'it climbs the rungs (its body on the ladder, as the page shows a climber)', onLadder + ' ticks');
  ok(onRoof >= 200 && Math.abs(maxFeet - 12) < 0.7, 'it gets onto the roof and stands on it', `${onRoof} ticks, feet up to ${maxFeet.toFixed(2)}`);
  ok(crouchRoof > 50, 'it holds the edge crouched', String(crouchRoof));
  ok(down && Math.abs(bot.y - bot.eye) < 0.3 && bot.hp === 100, 'and climbs down again, unhurt', `${down} ${(bot.y - bot.eye).toFixed(2)} hp ${bot.hp}`);
  g.stop();
}
{
  // a marksman goes up the stairs of a hollow block to a window (world.stairPosts), holds it, and comes down the same way
  let clock = 1e6;
  const path = [[10, 0, 0], [11.3, 0, 0.9], [12, 0, 0.9], [16, 0, 3.7], [16.6, 0, 3.7], [16.6, 1.1, 3.7], [12, 1.1, 3.7], [8, 1.1, 6.5], [7.4, 1.1, 6.5], [7.4, 3, 6.5], [6, 5, 6.5]];
  const P = { L: { stairs: true, path, x: 8.7, z: 0, nx: -1, nz: 0, g: 0, yr: 6.5, wt: 6.5, spot: { x: 6, z: 5, yaw: 0 } }, bld: {} };
  const w = { ...flatWorld(() => null), ladders: [], stairPosts: () => [P] };
  const g = createGame({ world: w, area: { cx: 0, cz: 0, r: 300 }, now: () => clock, name: 'stairs' });
  const bot = g.addBot('hard'); bot.bot.role = 2; bot.wep = 2; bot.x = -30; bot.z = 5; bot.y = 1.7; bot.protectUntil = 0;
  let picked = false, climbing = 0, atWin = 0, down = false, maxFeet = 0;
  for (let i = 0; i < 40 * 20; i++) {
    clock += 50;
    if (!bot.bot.lad && !picked) { bot.bot.path = null; bot.bot.routeAt = 0; withRandom(() => 0.05, () => g.stepBots(0.05)); } else g.stepBots(0.05);
    const c = bot.bot.lad; if (c) picked = true;
    const feet = bot.y - bot.eye; maxFeet = Math.max(maxFeet, feet);
    if (c && c.ph === 'up' && feet > 0.5 && feet < 6.4) climbing++;
    if (c && c.ph === 'roof') { if (Math.hypot(bot.x - 6, bot.z - 5) < 0.3 && Math.abs(feet - 6.5) < 0.05) atWin++; if (atWin === 100) c.until = clock; }
    if (picked && !c && atWin) { down = true; break; }
  }
  ok(picked, 'a marksman out of the fight sets out for the stairs of a block');
  ok(climbing > 20 && Math.abs(maxFeet - 6.5) < 0.05, 'it walks up the flights', `${climbing} ticks, feet up to ${maxFeet.toFixed(2)}`);
  ok(atWin >= 100, 'it stands at the window of the storey', String(atWin));
  ok(down && Math.hypot(bot.x - 10, bot.z) < 0.3 && Math.abs(bot.y - bot.eye) < 0.3 && bot.hp === 100, 'and walks down again to the door, unhurt', `${down} ${bot.x.toFixed(2)},${bot.z.toFixed(2)} feet ${(bot.y - bot.eye).toFixed(2)} hp ${bot.hp}`);
  g.stop();
}
{
  // the RG-6: a hard bot fires it at a man on a roof, and at one gone behind a wall
  let clock = 1e6;
  const wall = { on: false }, house = (x, z) => (x > 10 && x < 40 && z > -12 && z < 12) ? { top: 12 } : (wall.on && x > 61 && x < 62 && z > -6 && z < 6) ? { top: 3 } : null;
  const g = createGame({ world: flatWorld(house), area: { cx: 0, cz: 0, r: 300 }, now: () => clock, name: 'gl' });
  const E = seat(g, conn()); msg(E, { t: 'join', name: 'На крыше', x: 12.5, z: 0, yaw: 0 }); const e = E.handle.player;
  const bot = g.addBot('hard'); bot.bot.role = 0; bot.wep = 0; bot.protectUntil = 0;
  clock += 3000;
  const put = (x, y, z) => { e.x = x; e.y = y; e.z = z; e.hp = 100; msg(E, { t: 'state', x, y, z, yaw: 0, pitch: 0 }); };
  put(12.5, 13.7, 0);
  bot.x = -30; bot.z = 0; bot.y = 1.7; bot.yaw = -Math.PI / 2; bot.bot.target = e.id; bot.bot.react = 0;
  const strikes = () => E.all('boom').filter(m => m.k === 'gl'), fired = () => E.all('nade').filter(m => m.kind === 'gl' && m.by === bot.id);
  // The roof decision accepts 0.5, the ordinary flat-ground decision rejects it. Keep random spread centred too.
  withRandom(() => 0.5, () => {
    for (let i = 0; i < 160 && !strikes().length; i++) { clock += 50; bot.x = -30; bot.z = 0; e.hp = 100; g.stepBots(0.05); g.stepNades(); }
  });
  const s1 = strikes()[0];
  ok(fired().length > 0, 'a hard bot takes up the RG-6 for a man on a roof', String(fired().length));
  ok(s1 && Math.hypot(s1.x - 12.5, s1.z) < GL.radius && s1.y > 11, 'its round goes off on the roof by him', s1 && `${s1.x.toFixed(1)}/${s1.y.toFixed(1)}/${s1.z.toFixed(1)}`);
  // over the cover: the man is gone behind a low wall, the bot sends a round onto where he went (the wall's top or past it)
  for (let i = 0; i < 100; i++) { clock += 50; g.stepNades(); }
  wall.on = true; put(64, 1.1, 0); e.eye = 1.1; bot.bot.target = 0; bot.bot.aware.clear(); bot.bot.gl = null; bot.bot.glAt = 0; bot.bot.glCheck = 0; bot.wep = 0; bot.bot.switchAt = 0;
  bot.bot.lastSeen = { x: 64, y: 1.7, z: 0, at: clock - 1000 }; bot.bot.heard = null; bot.bot.suspect = null; bot.bot.alert = null;
  const n0 = strikes().length;
  const pin = () => { bot.x = 10; bot.z = 30; bot.y = 1.7; bot.eye = 1.7; bot.bot.crouch = false; };   // off the house's side: the wall is the only cover
  clock += 50; pin(); withRandom(() => 0.02, () => g.stepBots(0.05));
  withRandom(() => 0.5, () => {
    for (let i = 0; i < 200 && strikes().length === n0; i++) { clock += 50; pin(); g.stepBots(0.05); g.stepNades(); }
  });
  const s2 = strikes()[n0];
  ok(s2 && Math.hypot(s2.x - 64, s2.z) < GL.radius * 1.5, 'it sends a round onto the man gone behind a wall (the wall\'s face, its top or the ground by it)', s2 && `${s2.x.toFixed(1)}/${s2.y.toFixed(1)}/${s2.z.toFixed(1)}`);
  g.stop();
}

/* ---------- 3c. the spawns: the bots come up apart, away from the player, never on his spot ---------- */
console.log('spawns (SPAWN: apart, away from the player, the idle bots off his spot):');
const gaps = list => { let m = Infinity; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) m = Math.min(m, Math.hypot(list[i].x - list[j].x, list[i].z - list[j].z)); return m; };
const nearest = (p, list) => Math.min(...list.filter(q => q !== p && q.alive).map(q => Math.hypot(q.x - p.x, q.z - p.z)));
{
  // an arena of the real size with five base points: 24 bots used to heap on them, three or four within twelve metres
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, arena: { cx: 0, cz: 0, r: 300, bases: [[[-200, 0], [-190, 25], [-130, 90]], [[200, 0], [180, -60]]] }, now: () => clock, name: 'spawns' });
  const bots = []; for (let i = 0; i < 24; i++) bots.push(g.addBot('normal'));
  ok(gaps(bots) >= SPAWN.gap, 'the bots of an arena come up apart, not in a heap at a base', gaps(bots).toFixed(1) + ' m');
  const S = seat(g, conn()); msg(S, { t: 'join', name: 'Игрок', x: 0, z: 0, yaw: 0 }); const me = S.handle.player;
  const remaining = bots.filter(b => g.players.has(b.id));
  ok(nearest(me, remaining) >= SPAWN.clear, 'the player of an arena comes up with no bot round him', nearest(me, remaining).toFixed(1) + ' m');
  let worst = Infinity; for (let i = 0; i < 12; i++) { const b = bots[i]; b.alive = false; g.spawn(b); worst = Math.min(worst, Math.hypot(b.x - me.x, b.z - me.z)); }
  ok(worst >= SPAWN.human, 'a bot respawns away from the player', worst.toFixed(1) + ' m');
  g.stop();
}
{
  // the open city: the training puts the bots on the field first, then the player appears where he chose
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0, r: 450 }, now: () => clock, name: 'spawns-city' });
  const bots = []; for (let i = 0; i < 40; i++) bots.push(g.addBot('normal'));
  bots[0].x = 15; bots[0].z = 0;   // idle, on the player's spot: it goes
  const busy = bots[1]; busy.x = -20; busy.z = 5; busy.bot.target = bots[2].id;   // in a fight with another bot: it stays
  const S = seat(g, conn()); msg(S, { t: 'join', name: 'Игрок', x: 0, z: 0, yaw: 0 }); const me = S.handle.player;
  const remaining = bots.filter(b => g.players.has(b.id));
  ok(me.x === 0 && me.z === 0, 'the player of the open city appears where he chose');
  ok(Math.hypot(bots[0].x, bots[0].z) >= SPAWN.clear && S.all('alive').some(m => m.id === bots[0].id), 'an idle bot on the player\'s spot is moved off it (and the page told)', Math.hypot(bots[0].x, bots[0].z).toFixed(1) + ' m');
  ok(busy.x === -20 && busy.z === 5, 'a bot in a fight keeps its place');
  ok(remaining.filter(b => b !== busy).every(b => Math.hypot(b.x, b.z) >= SPAWN.clear), 'no idle bot is left round the player');
  let worst = Infinity; for (let i = 3; i < 23; i++) { const b = bots[i]; b.alive = false; g.spawn(b); worst = Math.min(worst, Math.hypot(b.x, b.z)); }
  ok(worst >= SPAWN.human, 'a bot of the open city respawns away from the player', worst.toFixed(1) + ' m');
  ok(gaps(remaining.filter(b => b !== busy)) >= SPAWN.gap * 0.5, 'the bots of the open city stay spread', gaps(remaining.filter(b => b !== busy)).toFixed(1) + ' m');
  g.stop();
}

/* ---------- 3d. the roaming bots keep apart (APART in bots.mjs): no heaps, and only a few after one player ---------- */
console.log('the roaming bots keep apart (APART):');
{
  let seed = 7, clock = 1e6;
  withRandom(() => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2 ** 32, () => {
    const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0, r: 450 }, now: () => clock, name: 'apart', sliceMs: 0 });   // no limit of real time: the same course at every run
    const bots = []; for (let i = 0; i < 24; i++) bots.push(g.addBot('normal'));
    const S = seat(g, conn()); msg(S, { t: 'join', name: 'Игрок', x: 0, z: 0, yaw: 0 }); const me = S.handle.player;
    let n = 0, close = 0, most = 0, hunted = 0;
    for (let i = 0; i < 90 * 20; i++) {
      clock += 50; me.protectUntil = clock + 1000; g.stepBots(0.05);   // nobody notices the player: only the hunt leads to him
      const live = [...g.players.values()].filter(q => q.bot), after = live.filter(q => q.bot.path && q.bot.pathTarget === me.id).length; most = Math.max(most, after); if (after) hunted++;
      if (i > 400 && i % 20 === 0) for (const b of live) { n++; if (nearest(b, live) < 20) close++; }
    }
    ok(hunted > 0 && most <= 3, 'no more than three bots at once go looking for one player, the rest roam on', most + ' at most');
    ok(close / n < 0.1, 'the roaming bots do not gather: few have another within 20 m (a heap round the player: a quarter of them)', (close / n * 100).toFixed(1) + '%');
    g.stop();
  });
  const sum = BOT_HUBS.reduce((a, h) => a + h.w, 0), most = Math.max(...BOT_HUBS.map(h => h.w / sum * 64));
  ok(most < 8 && BOT_HUBS.length > 40 && new Set(BOT_HUBS.map(h => h.name)).size === BOT_HUBS.length, 'of 64 bots no district of the city holds eight', most.toFixed(1));
}

/* ---------- 2m. the match and its «Шторм»: two hours, the door of the first half hour, the storm of the last twenty minutes ---------- */
console.log('the match and the storm (createGame match, controlled clock):');
{
  const s = matchAt(5 * MATCHC.lenMs + 1000);
  ok(s.start === 5 * MATCHC.lenMs && s.end - s.start === 7200000 && s.joinUntil - s.start === 1800000 && s.end - s.stormAt === 1200000, 'the match: two hours from a whole multiple, the door 30 min, the storm the last 20 min');
  // the list of servers (index.mjs SERVERS): the next server shifts its whole schedule by 30 minutes (two hours over four)
  const Q = 1800000, sh = matchAt(5 * MATCHC.lenMs + 1000, MATCHC.lenMs, Q), sh2 = matchAt(5 * MATCHC.lenMs + Q, MATCHC.lenMs, Q);
  ok(sh.start === 4 * MATCHC.lenMs + Q && sh.end === 5 * MATCHC.lenMs + Q && sh.n === s.n - 1, 'a shifted server: at the first one\'s start its own match still runs for 30 minutes');
  ok(sh2.start === 5 * MATCHC.lenMs + Q && sh2.n === s.n && sh2.joinUntil - sh2.start === 1800000 && sh2.end - sh2.stormAt === 1200000, 'a shifted server: its next match starts 30 minutes later, with the same door and storm');
  ok(matchAt(5 * MATCHC.lenMs + Q, MATCHC.lenMs, 0).joinUntil === sh2.start, 'with the step of the door the next door opens as the one before closes');
  ok(dayPhase(5 * MATCHC.lenMs + Q, MATCHC.lenMs, Q) === 0 && Math.abs(dayPhase(5 * MATCHC.lenMs, MATCHC.lenMs, Q) - 0.75) < 1e-9, 'its day starts with its match: midnight 30 minutes later');
  const f = stormField(null, 3500, 3500);
  ok(f.r0 > Math.hypot(3500, 3500) && f.c.x === 0 && f.c.z === 0, 'the first circle holds every corner of the field', String(f.r0));
  const fa = stormField({ cx: 10, cz: 20, r: 300 });
  ok(fa.r0 > 300 && fa.c.x === 10 && fa.c.z === 20 && fa.fin.r < 300, 'an arena: the circle over the arena, the final point in its middle');
  const R = stormRadii(f.r0);
  ok(R.length === 10 && R[0] === f.r0 && R[9] === STORMC.rEnd && R.every((r, i) => !i || r < R[i - 1]), 'ten circles from the field down to the last courtyard');
  const cF = { x: -1487, z: 1263 }, plan = stormPlan(f.c, cF, 0, 7, f.r0, 1), dur = plan[8].tEnd + STORMC.suddenMs;
  ok(plan.length === 9 && dur <= STORMC.windowMs - 45000 && dur >= STORMC.windowMs - 90000, 'nine stages and the sudden death within the twenty minutes, the last minute for the table', String(dur));
  let nested = true;
  for (const ph of plan) {
    if (Math.hypot(ph.to.x - ph.from.x, ph.to.z - ph.from.z) + ph.to.r > ph.from.r + 1e-6) nested = false;
    const mid = stageCircle(ph, ph.tShrink + ph.shrinkMs / 2);
    if (!(mid.r < ph.from.r && mid.r > ph.to.r)) nested = false;
  }
  ok(nested, 'every next circle lies inside the current one, the shrink walks between them');
  ok(plan[8].to.x === cF.x && plan[8].to.z === cF.z && plan[8].to.r === STORMC.rEnd, 'the last stage lands on the final point');
  // the farthest final point the open city can draw: the edge of the city disc away from the field's middle
  const cl = Math.hypot(f.fin.x, f.fin.z), far = { x: f.fin.x + f.fin.x / cl * f.fin.r, z: f.fin.z + f.fin.z / cl * f.fin.r };
  ok([1, 3, 7, 11].every(seed => stormPlan(f.c, far, 0, seed, f.r0, 1).every(ph => Math.hypot(ph.to.x - ph.from.x, ph.to.z - ph.from.z) + ph.to.r <= ph.from.r + 1e-6)), 'the nesting holds at the farthest final point');
  const half = stormPlan(f.c, cF, 0, 7, f.r0, 0.5);
  ok(Math.abs(half[8].tEnd - plan[8].tEnd / 2) < 10, 'a shorter match scales the stages');
  // the final point: random, open ground — never in a house
  const blocks = (x, z) => (((x % 50) + 50) % 50 < 30 && ((z % 50) + 50) % 50 < 30 ? { top: 10 } : null);
  const bw = flatWorld(blocks), picks = Array.from({ length: 40 }, () => pickFinal(bw, f.fin));
  ok(picks.every(p => !blocks(p.x, p.z) && Math.hypot(p.x - f.fin.x, p.z - f.fin.z) <= f.fin.r + 1e-6), 'the final point is never in a building and lies in the city disc');
  ok(new Set(picks.map(p => Math.round(p.x) + ',' + Math.round(p.z))).size > 30, 'the final point is random');
}
const LEN = MATCHC.lenMs, KA = 'a'.repeat(32), KB = 'b'.repeat(32), KC = 'c'.repeat(32), KD = 'd'.repeat(32);
{
  // The gold ring doubles the current HP-dependent rate, even as the last wall closes over it.
  let clock = 3 * LEN + 1000;
  const g = createGame({ world: flatWorld(), match: { len: LEN, graceMs: 0 }, now: () => clock, name: 'storm-heal' });
  g.stop();
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Один', key: KA });
  msg(B, { t: 'join', name: 'Два', key: KB });
  const p = A.handle.player, q = B.handle.player;
  clock = g.match.stormAt; g.stepMatch(); g.stepRegen();
  const { final, suddenAt, suddenMs } = g.storm;
  const rate = regenRate(50);
  const measure = (distance, height = 0) => {
    Object.assign(p, { x: final.x + distance, z: final.z, y: p.eye + height, hp: 50, healAcc: 0, woundAt: 0 });
    clock += 1000; g.stepRegen();
    return p.hp - 50 + p.healAcc;
  };
  ok(near(measure(STORMC.healR - 0.01), 2 * rate, 1e-6) && A.last('heal')?.regen === 1, 'double regeneration inside the gold ring');
  ok(near(measure(STORMC.healR + 0.01), rate, 1e-6), 'stepping out restores the normal rate');
  ok(near(measure(0, 6), rate, 1e-6), 'no bonus on a roof above the beacon');
  Object.assign(p, { ...final, y: p.eye, hp: 50, healAcc: 0, woundAt: clock });
  clock += REGEN.delayMs; g.stepRegen();
  ok(p.hp === 50 && !p.healAcc, 'the gold ring respects the delay after damage');
  p.hp = 99; clock += 1000; g.stepRegen();
  ok(p.hp === 100, 'even the last HP grows at double speed');
  Object.assign(q, final);
  clock = suddenAt + Math.round(0.9 * suddenMs); g.stepMatch();
  ok(near(measure(1), 2 * rate, 1e-6) && near(measure(4), rate, 1e-6), 'only the part left inside the last wall still heals twice as fast');
  clock = suddenAt + suddenMs; g.stepMatch();
  ok(g.storm.cur.r === 0 && near(measure(0), rate, 1e-6), 'no bonus when the safe zone disappears');
}
{
  let clock = 3 * LEN + 1000;   // a second into a match
  const g = createGame({ world: flatWorld(), match: { len: LEN, graceMs: 0 }, now: () => clock, name: 'match', itemCount: 8 });
  g.stop();   // the test drives every clock itself
  const A = seat(g, conn()), B = seat(g, conn()), D = seat(g, conn());
  msg(A, { t: 'join', name: 'Один', key: KA, x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Два', key: KB, x: 0, z: 0, yaw: 0 });
  msg(D, { t: 'join', name: 'Три', key: KD, x: 0, z: 0, yaw: 0 });
  const h = A.last('hello');
  ok(h.match && h.match.phase === 'fight' && h.match.open && h.match.left > LEN - 2000 && !h.storm, 'hello carries the match: the fight, the door open, no storm yet');
  ok(h.win == null, 'a match has no kill target');
  clock = 3 * LEN + 1800000 + 1000; g.stepMatch();
  ok(A.all('chat').some(m => /Вход в раунд закрыт/.test(m.text)), 'the door closes after thirty minutes (the chat says it)');
  const C = seat(g, conn()); msg(C, { t: 'join', name: 'Поздний', key: KC, x: 0, z: 0, yaw: 0 });
  ok(C.last('closed') && !C.handle.joined && C.last('closed').left > 0 && !C.last('closed').open, 'a new player is refused after thirty minutes, with the time to the next match');
  A.handle.close();
  const A2 = seat(g, conn()); msg(A2, { t: 'join', name: 'Один', key: KA, x: 0, z: 0, yaw: 0 });
  ok(A2.handle.joined && A2.handle.player.alive, 'a player of this match comes back after the door closes (a reload)');
  clock = 3 * LEN + LEN - 1200000 - 300000; g.stepMatch();
  ok(A2.all('chat').some(m => /Шторм через 5 мин/.test(m.text)), 'the chat warns of the storm five minutes ahead');
  B.handle.player.alive = false; B.handle.player.diedAt = clock;   // fallen in the fight just before the storm
  clock = 3 * LEN + LEN - 1200000; g.stepMatch();
  const st = g.storm, field = stormField(null, 3500, 3500);
  ok(st && st.phase === 'play' && g.match.n === 3 && A2.last('match').phase === 'storm', 'the storm starts twenty minutes before the end of the match');
  ok(Math.abs(st.cur.r - field.r0) < 1e-6 && st.cur.x === 0 && st.cur.z === 0, 'the first circle covers the whole field', String(st.cur.r));
  ok(A2.last('storm') && A2.last('storm').phase === 'play' && A2.last('storm').final, 'the page gets the storm and its final point');
  ok(B.handle.player.alive, 'the fallen of the fight stand up for the storm');
  B.handle.player.x = 3500; B.handle.player.z = 3500;   // the far corner of the field (7 × 7 km): inside the first circle
  clock += 2600; g.stepMatch();
  ok(B.handle.player.hp === 100, 'the far corner of the field is inside the first circle');
  B.handle.player.x = st.cur.r + 50; B.handle.player.z = 0;   // set directly: a 5 km teleport is no legal 'state'
  for (const p of [A2, D]) { p.handle.player.x = 0; p.handle.player.z = 0; }
  const hp0 = B.handle.player.hp; clock += 500; g.stepMatch();
  ok(B.handle.player.hp < hp0 && A2.handle.player.hp === 100, 'the storm burns outside the circle, inside is safe', hp0 + ' -> ' + B.handle.player.hp);
  ok(B.last('hurt').storm === 1 && B.last('hurt').by === B.handle.player.id, 'the burn is marked and self-inflicted (no kill credit)');
  clock = st.plan[0].tShrink + 1; g.stepMatch(); const r1 = g.storm.cur.r;
  clock = st.plan[0].tShrink + st.plan[0].shrinkMs / 2; g.stepMatch();
  ok(g.storm.cur.r < r1 && g.storm.kind === 'shrink', 'the circle shrinks through the stage', r1 + ' -> ' + g.storm.cur.r);
  B.handle.player.hp = 1; clock += 500; g.stepMatch();
  ok(!B.handle.player.alive && B.last('stormDead') && B.last('stormDead').place === 3, 'the storm kills, the dead gets his place');
  clock += 10000; msg(B, { t: 'respawn' });
  ok(!B.handle.player.alive, 'no respawn in the storm');
  B.handle.close();
  const B2 = seat(g, conn()); msg(B2, { t: 'join', name: 'Два', key: KB, x: 0, z: 0, yaw: 0 });
  ok(B2.last('closed') && B2.last('closed').out === 1 && !B2.handle.joined, 'the one the storm took cannot come back for another life');
  A2.handle.close();
  const A3 = seat(g, conn()); msg(A3, { t: 'join', name: 'Один', key: KA, x: 0, z: 0, yaw: 0 });
  const c = g.storm.cur, ap = A3.handle.player;
  ok(A3.handle.joined && Math.hypot(ap.x - c.x, ap.z - c.z) < c.r, 'a dropped player of the match comes back inside the circle');
  ap.x = c.x; ap.z = c.z; D.handle.player.x = c.x + c.r + 30; D.handle.player.z = c.z; D.handle.player.hp = 1;
  clock += 3000; g.stepMatch();
  const win = A3.last('win');
  ok(win && win.mode === 'storm' && win.name === 'Один' && win.rows[0].place === 1 && win.nextMs > 0, 'the last survivor wins the match, the table carries the places', JSON.stringify(win && { n: win.name, r: win.rows.map(r => r.name + r.place) }));
  ok(g.storm.phase === 'end' && A3.last('match').phase === 'over', 'the match is decided: the table stands until the next one');
  msg(A3, { t: 'shoot', w: 0, rays: [[0, 0, -1, 20, 1]] });
  ok(!A3.last('shot'), 'the guns are cold after the storm');
  clock = 4 * LEN + 500; g.stepMatch();
  ok(!g.storm && g.match.n === 4 && A3.last('storm').phase === 'off' && A3.last('match').phase === 'fight', 'the next match starts: the storm is gone');
  ok(A3.handle.player.alive && D.handle.player.alive && A3.handle.player.kills === 0, 'everybody still here is back on his feet, the scores cleared');
  const E = seat(g, conn()); msg(E, { t: 'join', name: 'Новый', key: KC, x: 0, z: 0, yaw: 0 });
  ok(E.handle.joined, 'the door of the new match is open again');
  const fresh = unpackLoot(A3.last('round').loot), first = unpackLoot(h.loot);
  ok(fresh.length === 8 && fresh[0].x !== first[0].x && JSON.stringify(fresh) === JSON.stringify(unpackLoot(E.last('hello').loot)), 'the next match scatters a new layout, the same for returning and new players');
}
{
  // the last team of the players standing wins the match: A and C are one team, B is alone
  let clock = 7 * LEN + 1000;
  const g = createGame({ world: flatWorld(), match: { len: LEN, graceMs: 0 }, now: () => clock, name: 'match-team', itemCount: 4, ...teamed({ [KA]: 'RED', [KC]: 'RED' }) });
  g.stop();
  const A = seat(g, conn()), B = seat(g, conn()), C = seat(g, conn());
  msg(A, { t: 'join', name: 'Красный', key: KA, x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Синий', key: KB, x: 0, z: 0, yaw: 0 });
  msg(C, { t: 'join', name: 'Красный2', key: KC, x: 0, z: 0, yaw: 0 });
  ok([A, B, C].every(c => !('team' in c.handle.player)) && A.last('hello').clan && A.last('hello').clan.tag === 'RED' && !B.last('hello').clan, 'no sides: A and C are one team of the players, B is alone');
  clock = 7 * LEN + LEN - 1200000; g.stepMatch(); clock += 2600; g.stepMatch();
  const c = g.storm.cur;
  for (const p of [A, C]) { p.handle.player.x = c.x; p.handle.player.z = c.z; }
  B.handle.player.x = c.x + c.r + 30; B.handle.player.z = c.z; B.handle.player.hp = 1;
  clock += 3000; g.stepMatch();
  const win = A.last('win');
  ok(win && win.mode === 'storm' && win.clan === 'RED' && win.name === '[RED] Команда RED' && !('side' in win) && g.storm.phase === 'end', 'the last team standing wins the match', JSON.stringify(win && { clan: win.clan, name: win.name }));
}
{
  // the bot outside the circle sprints into it: the storm of the brain (bots.mjs) over the flat city
  let clock = 9 * LEN + 1000;
  const g = createGame({ world: flatWorld(), match: { len: LEN, graceMs: 0 }, area: { cx: 0, cz: 0, r: 3300 }, now: () => clock, name: 'storm-bot', itemCount: 4 });
  g.stop();
  const A = seat(g, conn()); msg(A, { t: 'join', name: 'Один', key: KA, x: 0, z: 0, yaw: 0 });
  const bot = g.addBot('normal');
  clock = 9 * LEN + LEN - 1200000; g.stepMatch();   // the storm starts
  const c = g.storm.cur;
  bot.x = 3450; bot.z = 3450; bot.y = 1.7;   // beyond the 0.9·r edge, inside the field: the run begins
  A.handle.player.x = c.x; A.handle.player.z = c.z;
  const d0 = Math.hypot(bot.x - c.x, bot.z - c.z);
  for (let i = 0; i < 200; i++) { clock += 50; g.stepMatch(); g.stepBots(0.05); }   // ten seconds of the sprint
  const d1 = Math.hypot(bot.x - g.storm.cur.x, bot.z - g.storm.cur.z);
  ok(d1 < d0 - 40, 'the bot outside the circle runs in', d0.toFixed(0) + ' -> ' + d1.toFixed(0));
  ok(bot.alive, 'the bot survives the run (the first stage burns slowly)');
  g.stop();
}
{
  // the storm opens the whole city to 64 bots at once, half of their goals past a wall with no way round: a tick of the
  // bots stays small (all the servers share one process: a long one is everybody's ping), and they still find their ways
  let clock = 11 * LEN + 1000, asked = 0;
  const w = flatWorld(x => (Math.abs(x - 300) < 6 ? { top: 12 } : null)), free = w.walkable; w.walkable = (x, z) => { asked++; return free(x, z); };
  w.clearLine = (x0, z0, x1, z1) => { asked++; return Math.min(Math.abs(x0 - 300), Math.abs(x1 - 300)) >= 6 && (x0 < 300) === (x1 < 300); };   // the city answers for a whole line at once (world.mjs)
  const g = createGame({ world: w, match: { len: LEN, graceMs: 0 }, area: { cx: 0, cz: 0, r: 3300 }, now: () => clock, name: 'storm-routes', itemCount: 4 });
  g.stop();
  for (let i = 0; i < 64; i++) g.addBot('normal');
  clock = 11 * LEN + LEN - 1200000; g.stepMatch();
  let most = 0; const routed = new Set();
  for (let i = 0; i < 120; i++) { clock += 50; asked = 0; g.stepBots(0.05); most = Math.max(most, asked); for (const p of g.players.values()) if (p.bot.path) routed.add(p.id); }
  ok(most < 150000, 'the storm: no tick of 64 bots searches the whole city', most + ' points of the ground asked at most');
  ok(routed.size > 48, 'and the bots have their routes', routed.size + ' of 64');
  g.stop();
}
/* ---------- 2n. the cargo event: the drop, the beacon, the loot, the mark ---------- */
console.log('cargo event (createGame, controlled clock):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), now: () => clock, name: 'cargo' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Носитель', x: 0, z: 0, yaw: 0 });
  const p = A.handle.player;
  clock += 3000;
  ok(!g.cargo, 'no crate before the first drop is due');
  clock += CARGO.firstMs; g.stepCargo();
  ok(g.cargo && g.cargo.state === 'fall', 'the first drop is in the air');
  const c0 = g.cargo;
  ok(A.last('cargo') && A.last('cargo').id === c0.id, 'the drop went to everybody');
  ok(c0.y0 === c0.gy + CARGO.alt && c0.landAt === c0.t0 + CARGO.alt / CARGO.speed * 1000, 'the altitude and the landing time of the descent');
  clock = c0.landAt - 1; g.stepCargo();
  ok(g.cargo.state === 'fall', 'still falling a moment before the landing');
  clock = c0.landAt; g.stepCargo();
  ok(g.cargo.state === 'landed', 'the crate lands on time');
  const bz = [...g.zones.values()].find(z => z.kind === 'beacon');
  ok(bz && bz.x === c0.x && bz.z === c0.z, 'the smoke beacon stands at the landing');
  ok(A.last('cargoLand') && A.last('cargoLand').id === c0.id, 'the landing went to everybody');
  ok(A.last('zone') && A.last('zone').kind === 'beacon', 'the beacon went to everybody as a zone');
  // the pickup: stand next to the crate — the loot goes to the belt and the pack, the carrier is marked
  p.x = c0.x + 1; p.z = c0.z; p.y = 1.7;
  g.stepCargo();
  ok(!g.cargo, 'the crate is taken');
  ok(p.markUntil === clock + CARGO.markMs, 'the carrier is marked for a minute');
  ok(A.last('marked') && A.last('marked').id === p.id, 'the mark went to everybody');
  ok(p.pack.includes('optic'), 'the rare optic rides in the pack');
  ok(p.meds >= 2 && p.nades >= 1, 'the kits and the grenades topped the belt');
  ok(A.last('inv'), 'the inventory update was sent');
  ok(A.last('cargoTook') && A.last('cargoTook').to === p.id, 'the pickup went to everybody');
  ok(![...g.zones.values()].some(z => z.kind === 'beacon'), 'the beacon dies with the taken crate');
  ok(A.last('board').board.find(e => e.id === p.id).mark, 'the Tab board shows the mark');
  clock += CARGO.markMs; g.stepCargo();
  ok(p.markUntil === 0 && A.last('unmark') && A.last('unmark').id === p.id, 'the mark expires after its minute');
  ok(!g.cargo, 'no crate right after the pickup');
  clock += CARGO.gapMs; g.stepCargo();
  ok(g.cargo && g.cargo.state === 'fall', 'the next drop comes after the gap');
  // a late joiner gets the crate in flight with hello
  const C = seat(g, conn());
  msg(C, { t: 'join', name: 'Поздний', x: 0, z: 0, yaw: 0 });
  ok(C.last('hello').cargo && C.last('hello').cargo.id === g.cargo.id, 'a late joiner gets the crate in flight');
  // the mark dies with its carrier: the second drop is taken, then the carrier is shot
  const c1 = g.cargo; clock = c1.landAt; g.stepCargo();
  p.x = c1.x; p.z = c1.z; p.y = 1.7; g.stepCargo();
  ok(p.markUntil > clock, 'the second pickup marks again');
  const B = seat(g, conn());
  msg(B, { t: 'join', name: 'Охотник', x: p.x + 10, z: p.z, yaw: 0 });
  clock += 3000;
  msg(B, { t: 'state', x: p.x + 10, y: 1.7, z: p.z, yaw: 0, pitch: 0 });
  const bp = B.handle.player, dx = p.x - bp.x, dz = p.z - bp.z, l = Math.hypot(dx, dz);
  for (let i = 0; i < 8 && p.alive; i++) { msg(B, { t: 'shoot', w: 0, rays: [[dx / l, -0.6 / l, dz / l]] }); clock += 120; g.stepBullets(); }
  ok(!p.alive, 'the marked carrier can be killed');
  ok(p.markUntil === 0 && A.all('unmark').some(m => m.id === p.id), 'the mark dies with the carrier');
  // the untaken crate expires on its own
  clock += CARGO.gapMs; g.stepCargo();
  const c2 = g.cargo;
  ok(c2 && c2.state === 'fall', 'the third drop comes');
  clock = c2.landAt; g.stepCargo();
  ok(g.cargo && g.cargo.state === 'landed', 'the third crate lands');
  clock += CARGO.groundMs; g.stepCargo();
  ok(!g.cargo && A.last('cargoEnd') && A.last('cargoEnd').id === c2.id, 'the untaken crate expires');
  ok(![...g.zones.values()].some(z => z.kind === 'beacon'), 'its beacon is out too');
  g.stop();
}

/* ---------- 2o. the «Царь горы» event: the call to the hill (no teleport), the capture alone or by a team, the bell,
   the buff, the enlistment and the respawn by the hill, the prize, the pilgrim bots ---------- */
console.log('king of the hill event (createGame, controlled clock):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), now: () => clock, name: 'holy', itemCount: 4, ...teamed({ red: 'RED', red2: 'RED' }) });
  const tick = ms => { const n = Math.max(1, Math.ceil(ms / 200)); for (let k = 0; k < n; k++) { clock += ms / n; g.stepHoly(); } };   // the race ticks every 200 ms, as on the server
  const A = seat(g, conn()); msg(A, { t: 'join', key: 'red', name: 'Красный', x: 0, z: 0, yaw: 0 });
  const B = seat(g, conn()); msg(B, { t: 'join', key: 'blue', name: 'Синий', x: 50, z: 50, yaw: 0 });
  const p = A.handle.player, q = B.handle.player;
  const stand = (pl, pt) => { pl.x = pt.x; pl.z = pt.z; pl.y = pt.gy + 1.7; };
  const away = pl => { pl.x = 56; pl.z = 1214; pl.y = 1.7; };   // the middle of the hill, out of every ring
  clock += 3000;
  ok(!g.holy, 'no race before the first call is due');
  tick(HOLY.firstMs - HOLY.warnMs - 3000);
  ok(A.all('chat').some(m => /Царь горы через 1 мин/.test(m.text)), 'the chat warns of the race a minute ahead');
  tick(HOLY.warnMs + 100);
  ok(g.holy && g.holy.points.length === 4, 'the race begins with four bell towers');
  ok(A.last('holy') && A.last('holy').hill && A.last('holy').hill.name === 'Церковная горка' && !A.last('holy').arena, 'the call went to everybody with the hill, no arena');
  ok(g.health().arena === null, 'the field stays the open city during the race');
  ok(p.x === 0 && p.z === 0 && q.x === 50 && q.z === 50, 'nobody is carried to the hill: the players make their own way', p.x + ',' + p.z);
  // one unit alone in the ring takes the point: the cathedral falls to the team RED
  const pt0 = g.holy.points[0];
  stand(p, pt0); away(q);
  tick(HOLY.capMs - 200);
  ok(!pt0.owner && pt0.prog > 0.9, 'the ring fills while one side stands in it', 'prog ' + pt0.prog);
  tick(400);
  ok(pt0.owner === 'cRED' && pt0.name === 'Команда RED' && !('team' in pt0), 'the cathedral is taken by the team of the players RED');
  ok(A.last('bell') && A.last('bell').i === 0 && A.last('bell').side === 'cRED', 'the bell went to everybody');
  ok(A.last('holyIn') && A.last('holyIn').id === g.holy.id && p.holyIn === g.holy.id && !B.last('holyIn'), 'the first altar taken enlists the one who stood in the ring, nobody else');
  // the enlisted comes back beside the hill after a death; the one not enlisted where he chose
  const H = HOLY.hill, offRings = pl => HOLY.temples.every(tp => Math.hypot(tp.x - pl.x, tp.z - pl.z) >= HOLY.capR + 15);
  p.alive = false; p.diedAt = clock - 4000; msg(A, { t: 'respawn', hill: true, x: 0, z: 0, yaw: 0 });
  const dh = Math.hypot(p.x - H.cx, p.z - H.cz);
  ok(p.alive && dh >= H.spawn[0] - 1 && dh <= H.spawn[1] + 1 && offRings(p), 'the enlisted respawns by the hill, off the altar rings', 'at ' + dh.toFixed(0) + ' m');
  q.alive = false; q.diedAt = clock - 4000; msg(B, { t: 'respawn', hill: true, x: 300, z: 300, yaw: 0 });
  ok(q.alive && q.x === 300 && q.z === 300, 'the one not enlisted cannot ask for the hill: he appears where he chose');
  stand(p, pt0); away(q);
  clock += 3000;   // past the spawn protection of both
  ok(A.all('chat').some(m => /захватили Собор/.test(m.text)), 'the chat names the taken temple and its buff');
  // the cathedral buff: +25% damage. A body shot at 20 m deals ~26 against the plain ~21 (a head would be ~38)
  q.x = p.x + 20; q.z = p.z; q.y = p.y;
  const ql = Math.hypot(20, 0.6);
  msg(A, { t: 'shoot', w: 0, rays: [[20 / ql, -0.6 / ql, 0]] }); clock += 120; g.stepBullets();
  const dealt = 100 - q.hp;
  ok(dealt >= 25 && dealt <= 29, 'the cathedral buff raises the body damage', 'dealt ' + dealt);
  // a taken altar is not snatched at once: a rival alone first drains it to nothing (neutral, the buff gone), then fills it
  g.stepHoly();   // the race's own clock catches up with the shots above
  stand(q, pt0); away(p); tick(HOLY.capMs * 0.5);
  ok(pt0.owner === 'cRED' && pt0.prog > 0.4 && pt0.prog < 0.6, 'a rival in the ring drains the altar first, the holder keeps it meanwhile', 'prog ' + pt0.prog);
  tick(HOLY.capMs * 0.5 + 400);
  ok(!pt0.owner && pt0.progSide === 'p' + q.id, 'drained to nothing, the altar falls neutral');
  const pr0 = pt0.prog; stand(p, pt0); tick(1000);
  ok(pt0.contest && pt0.prog === pr0, 'two sides in the ring: contested, the bar stalls');
  away(p); tick(HOLY.capMs + 200);
  ok(pt0.owner === 'p' + q.id, 'then the rival takes it');
  stand(p, pt0); away(q); tick(HOLY.capMs * 2 + 600);
  ok(pt0.owner === 'cRED', 'and RED takes it back the same way: drain, then fill');
  // any one member takes a point for the whole team: a second member of RED takes the catholic church alone
  const C = seat(g, conn()); msg(C, { t: 'join', key: 'red2', name: 'Красный2', x: 0, z: 0, yaw: 0 });
  const r = C.handle.player, pt1 = g.holy.points[1];
  stand(r, pt1); away(p); away(q);
  tick(HOLY.capMs + 200);
  ok(pt1.owner === 'cRED', 'any one member takes the point for the whole team');
  // the remaining two fall to RED: the lutheran speed and the old believers' reload
  for (const idx of [2, 3]) { const tp = g.holy.points[idx]; stand(p, tp); away(q); away(r); tick(HOLY.capMs + 200); ok(tp.owner === 'cRED', 'temple ' + idx + ' taken by the team'); }
  // the old believers' buff: the reload is 30% quicker
  p.reloadDone = 0; p.mag[0] = 5;
  msg(A, { t: 'reload', w: 0 });
  ok(p.reloadDone === clock + Math.round(1800 * HOLY.buffs.reload), 'the old believers hasten the reload');
  // all four in one hand: the three-minute hold begins
  ok(g.holy.holdSide === 'cRED', 'holding all four starts the three-minute hold');
  ok(A.last('holy').hold && A.last('holy').hold.side === 'cRED', 'the hold went to everybody');
  tick(HOLY.holdMs - 1000);
  ok(g.holy, 'still racing a moment before the prize');
  tick(1500);
  ok(!g.holy, 'the race ends with the grand prize');
  ok(A.last('holyWin') && A.last('holyWin').side === 'cRED', 'the prize went to everybody');
  ok(p.kills >= HOLY.prizeKills && C.handle.player.kills >= HOLY.prizeKills && q.kills < HOLY.prizeKills, 'every member of the winning team got the prize kills, the rival none', p.kills + ' / ' + C.handle.player.kills + ' / ' + q.kills);
  ok(p.hp === 100 && p.reserve[0] === RESERVE[0] && p.nades === NADE.count, 'the winners are healed and re-armed');
  ok(g.health().arena === null, 'the field is still the open city after the race');
  ok(A.last('holyEnd') && A.last('holyEnd').reason === 'win', 'the end went to everybody with the reason');
  ok(!p.holyIn, 'the enlistment ends with the race');
  // the next race comes after the gap; a late joiner gets it in hello
  tick(HOLY.gapMs + 100);
  ok(g.holy, 'the next race comes after the gap');
  const D = seat(g, conn()); msg(D, { t: 'join', key: 'late', name: 'Поздний', x: 0, z: 0, yaw: 0 });
  ok(D.last('hello').holy && D.last('hello').holy.id === g.holy.id, 'a late joiner gets the race in hello');
  ok(!D.last('hello').arena && D.last('hello').holy.hill, 'a late joiner gets no arena, only the hill to go to');
  // an untaken race expires on its own
  tick(HOLY.durMs + 200);
  ok(!g.holy && A.last('holyEnd') && A.last('holyEnd').reason === 'time', 'the untaken race expires');
  // one player alone takes all four altars and holds them: the prize is his
  ok(g.holyStart() === 'ok', 'the admin calls the hill again');
  const lone = D.handle.player;
  for (const pl of [p, q, r]) away(pl);
  for (const tp of g.holy.points) { stand(lone, tp); tick(HOLY.capMs + 200); ok(tp.owner === 'p' + lone.id, 'the lone player takes temple ' + tp.i); }
  ok(D.last('holyIn') && lone.holyIn === g.holy.id, 'the lone player is enlisted by his first altar');
  ok(g.holy.holdSide === 'p' + lone.id, 'one player alone starts the hold');
  away(lone); tick(HOLY.holdMs + 500);
  ok(!g.holy && D.last('holyWin') && D.last('holyWin').side === 'p' + lone.id && lone.kills >= HOLY.prizeKills, 'one player alone wins the grand prize');
  g.stop();
}
{   // the pilgrim bots: a share of the bots is brought to the hill unseen, and home after the race
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), now: () => clock, name: 'holy-bots', itemCount: 0 });
  const A = seat(g, conn()); msg(A, { t: 'join', name: 'Далёкий', x: 2500, z: -2500, yaw: 0 });
  for (let k = 0; k < 4; k++) g.addBot();
  const H = HOLY.hill, bots = [...g.players.values()].filter(pl => pl.bot), onHill = () => bots.filter(pl => Math.hypot(pl.x - H.cx, pl.z - H.cz) < H.r).length;
  ok(onHill() === 0, 'the bots begin in the city');
  ok(g.holyStart() === 'ok', 'the race starts');
  clock += 1100; g.stepHoly();
  ok(onHill() === Math.round(bots.length * H.pilgrims), 'half the bots are brought to the hill out of sight, the rest keep the city', onHill() + ' of ' + bots.length);
  const pil = bots.find(pl => pl.bot.pilgrim);
  pil.alive = false; pil.diedAt = clock;
  g.spawn(pil);
  ok(Math.hypot(pil.x - H.cx, pil.z - H.cz) < H.r, 'a pilgrim respawns by the hill during the race');
  g.holyStop(); clock += 1100; g.stepHoly();
  ok(onHill() === 0 && bots.every(pl => !pl.bot.pilgrim), 'after the race the pilgrims go home out of sight');
  // a player standing by the hill: the pilgrims are not moved in front of him
  const B = seat(g, conn()); msg(B, { t: 'join', name: 'Свидетель', x: H.cx, z: H.cz, yaw: 0 });
  ok(g.holyStart() === 'ok', 'the next race starts');
  clock += 1100; g.stepHoly();
  ok(onHill() === 0, 'nobody appears on the hill before the eyes of a player there: the pilgrims wait for a respawn');
  g.stop();
}

/* ---------- 2p. the «Штурм Динабурга» event: the registration, the dome, the assault, the altar, the loot ---------- */
console.log('siege of Dinaburg event (createGame, controlled clock):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), now: () => clock, name: 'siege', itemCount: 4 });
  const tick = ms => { const n = Math.max(1, Math.ceil(ms / 200)); for (let k = 0; k < n; k++) { clock += ms / n; g.stepSiege(); } };   // the siege ticks every 200 ms, as on the server
  const A = seat(g, conn()); msg(A, { t: 'join', name: 'Штурмовик', x: -2700, z: -200, yaw: 0 });
  const B = seat(g, conn()); msg(B, { t: 'join', name: 'Гарнизонный', x: -2700, z: -200, yaw: 0 });
  const p = A.handle.player, q = B.handle.player, altar = SIEGE.altar;
  const stand = (pl, x, z) => { pl.x = x; pl.z = z; pl.y = 1.7; };
  const sides = () => { const t = A.all('board').reduce(tableAfter, []); return [p, q, X.handle.player].map(v => t.find(e => e.id === v.id).side || ''); };   // as the page of the attacker reads the table
  ok(!g.siege, 'no siege before the first call is due');
  msg(A, { t: 'siegeJoin', side: 'a' });
  ok(A.last('siegeDeny') && A.last('siegeDeny').reason === 'closed', 'the registration is closed before the call');
  ok(g.siegeStart() === 'ok', 'the admin opens the registration');
  ok(g.siege && g.siege.phase === 'reg', 'the registration phase begins');
  ok(A.last('siege') && A.last('siege').phase === 'reg' && A.last('siege').counts.a === 0, 'the call went to everybody with the counts');
  // the sides by hand, the balance keeps them even
  msg(A, { t: 'siegeJoin', side: 'a' });
  ok(p.siege === 'a' && A.last('siegeYou').side === 'a', 'the side is chosen by hand');
  msg(B, { t: 'siegeJoin', side: 'd' });
  ok(q.siege === 'd', 'the other side too');
  const extras = [];
  for (let i = 0; i < SIEGE.balance; i++) { const c = seat(g, conn()); msg(c, { t: 'join', name: 'Лишний' + i, x: -2700, z: -200, yaw: 0 }); extras.push(c); msg(c, { t: 'siegeJoin', side: 'a' }); }
  const X = seat(g, conn()); msg(X, { t: 'join', name: 'Отказник', x: -2700, z: -200, yaw: 0 });
  msg(X, { t: 'siegeJoin', side: 'a' });
  ok(X.last('siegeDeny') && X.last('siegeDeny').reason === 'balance' && !X.handle.player.siege, 'the balance refuses the overfull side');
  msg(X, { t: 'siegeJoin', side: 'd' });
  ok(X.handle.player.siege === 'd', 'the smaller side takes him');
  msg(X, { t: 'siegeJoin', side: null });
  ok(!X.handle.player.siege, 'the registration can be withdrawn');
  ok(sides().every(s => !s), 'no sides in the table while the registration runs: everybody is still for himself');
  // the prep: the teleport each side its own place, the dome up, the guns cold
  tick(SIEGE.regMs + 100);
  ok(g.siege && g.siege.phase === 'prep', 'the prep begins after the registration');
  ok(Math.hypot(p.x - SIEGE.cx, p.z - SIEGE.cz) > SIEGE.domeR, 'the attacker stands outside the dome');
  ok(Math.hypot(q.x - SIEGE.cx, q.z - SIEGE.cz) < SIEGE.domeR, 'the defender stands inside the dome');
  ok(p.siegeBack && q.siegeBack, 'the way back is remembered');
  ok(sides().join() === 'a,d,', 'the table tells the sides at once: the markers of the own side and of the other', sides().join());
  ok(A.last('siege').dome && A.last('siege').dome.r === SIEGE.domeR, 'the dome went to everybody');
  q.x = SIEGE.cx; q.z = SIEGE.cz + SIEGE.domeR - 1; q.y = 1.7;   // the defender at the inner edge tries to step out
  msg(B, { t: 'state', x: SIEGE.cx, y: 1.7, z: SIEGE.cz + SIEGE.domeR + 5, yaw: 0, pitch: 0 });
  ok(B.last('correct') && B.last('correct').dome && q.z === SIEGE.cz + SIEGE.domeR - 1, 'the dome lets nobody out');
  msg(A, { t: 'shoot', w: 0, rays: [[1, 0, 0]] });
  ok(!A.all('shot').length, 'the guns are cold under the dome');
  // the assault: the dome falls, the altar ring fills while the attackers hold it alone
  tick(SIEGE.prepMs + 100);
  ok(g.siege && g.siege.phase === 'assault', 'the dome falls: the assault begins');
  ok(A.last('siege').dome === null, 'the dome is down in the message');
  stand(p, altar.x, altar.z); stand(q, SIEGE.cx, SIEGE.cz);
  tick(SIEGE.holdMs - 500);
  ok(g.siege && g.siege.prog > 0.9, 'the ring fills while the attackers hold it alone', 'prog ' + g.siege.prog);
  stand(q, altar.x + 2, altar.z);   // the garrison steps in: the hold is beaten back twice as fast
  tick(4000);
  ok(g.siege && g.siege.prog < 0.9 && g.siege.contest === 'd', 'the garrison in the ring beats the hold back', 'prog ' + g.siege.prog);
  stand(q, SIEGE.cx, SIEGE.cz);
  tick(SIEGE.holdMs + 500);
  ok(!g.siege, 'the minute held wins the siege');
  ok(A.last('siegeWin') && A.last('siegeWin').side === 'a' && A.last('siegeWin').reason === 'hold', 'the win went to everybody');
  ok(p.kills >= SIEGE.prizeKills, 'the survivor got the prize kills');
  ok(p.reserve[0] === RESERVE[0] * INV.reserveCap && p.meds === INV.medMax && p.nades === INV.nadeMax, 'the survivor got the double reserve and the full belt');
  ok(p.pack.includes('optic') || p.attach.includes('optic'), 'the rare optic came with the loot');
  ok(A.last('siegeEnd') && A.last('siegeEnd').reason === 'win', 'the end went to everybody with the reason');
  ok(Math.hypot(p.x - -2700, p.z - -200) < 3, 'the survivor was teleported back to his place');
  ok(!p.siege && !p.siegeBack, 'the siege let him go');
  ok(sides().every(s => !s), 'the sides are gone from the table with the siege');
  g.stop();
}
{
  let clock = 2e6;
  const g = createGame({ world: flatWorld(), now: () => clock, name: 'siege2', itemCount: 4 });
  const tick = ms => { const n = Math.max(1, Math.ceil(ms / 200)); for (let k = 0; k < n; k++) { clock += ms / n; g.stepSiege(); } };   // the siege ticks every 200 ms, as on the server
  const C = seat(g, conn()); msg(C, { t: 'join', name: 'Защитник', x: -2700, z: -200, yaw: 0 });
  const D = seat(g, conn()); msg(D, { t: 'join', name: 'Атакующий', x: -2700, z: -200, yaw: 0 });
  const E = seat(g, conn()); msg(E, { t: 'join', name: 'Зевака', x: -2700, z: -200, yaw: 0 });   // a bystander: not registered
  const c = C.handle.player, d = D.handle.player, e = E.handle.player, altar = SIEGE.altar;
  const stand = (pl, x, z) => { pl.x = x; pl.z = z; pl.y = 1.7; };
  g.siegeStart(); msg(C, { t: 'siegeJoin', side: 'd' }); msg(D, { t: 'siegeJoin', side: 'a' });
  tick(SIEGE.regMs + SIEGE.prepMs + 200);
  ok(g.siege && g.siege.phase === 'assault', 'the second siege reaches the assault');
  ok(!e.siege, 'the bystander is not in the siege');
  // the bystander is spared by the event: the attacker's shot does not hurt him
  stand(d, altar.x, altar.z); stand(e, altar.x + 3, altar.z); stand(c, SIEGE.cx, SIEGE.cz);
  const el = Math.hypot(3, 0.6);
  msg(D, { t: 'shoot', w: 0, rays: [[3 / el, -0.6 / el, 0]] }); clock += 150; g.stepBullets();
  ok(e.hp === 100, 'the event spares the bystander');
  // the fallen leaves at once: the teleport back to the city, no respawn in the siege
  stand(c, altar.x + 10, altar.z); d.hp = 1;
  const cl = Math.hypot(10, 0.6);
  msg(C, { t: 'shoot', w: 0, rays: [[-10 / cl, -0.6 / cl, 0]] }); clock += 150; g.stepBullets();
  ok(!d.alive || d.siege === null, 'the fallen attacker is out of the siege');
  ok(D.last('siegeOut') && D.last('siegeOut').reason === 'dead', 'the fall went to him');
  ok(d.alive && Math.hypot(d.x - -2700, d.z - -200) < 3, 'the fallen was teleported back to the city at once');
  { const t = C.all('board').reduce(tableAfter, []); ok(!t.find(r => r.id === d.id).side && t.find(r => r.id === c.id).side === 'd', 'the table of the kill no longer counts the fallen to a side'); }
  tick(400);
  ok(!g.siege && C.last('siegeWin') && C.last('siegeWin').side === 'd' && C.last('siegeWin').reason === 'wipe', 'the wiped attackers lose the fortress');
  // the historical outcome: nobody holds the altar, the garrison wins by holding out
  g.siegeStart(); msg(C, { t: 'siegeJoin', side: 'd' }); msg(D, { t: 'siegeJoin', side: 'a' });
  tick(SIEGE.regMs + SIEGE.prepMs + 200);
  ok(g.siege && g.siege.phase === 'assault', 'the third siege reaches the assault');
  const F = seat(g, conn()); msg(F, { t: 'join', name: 'Поздний', x: -2700, z: -200, yaw: 0 });
  ok(F.last('hello').siege && F.last('hello').siege.phase === 'assault', 'a late joiner gets the siege in hello');
  stand(c, SIEGE.cx, SIEGE.cz); stand(d, SIEGE.cx, SIEGE.cz + SIEGE.domeR + 30);
  tick(SIEGE.durMs + 500);
  ok(!g.siege && C.last('siegeWin') && C.last('siegeWin').side === 'd' && C.last('siegeWin').reason === 'time', 'the garrison wins by holding out to the last second');
  ok(C.last('siegeEnd') && C.last('siegeEnd').winner === 'd', 'the end names the winning side');
  g.stop();
}
{   // the call nobody answers, the call of one side only, and a side switch held to the balance
  let clock = 2.5e6;
  const g = createGame({ world: flatWorld(), now: () => clock, name: 'siege3', itemCount: 4 });
  const tick = ms => { const n = Math.max(1, Math.ceil(ms / 200)); for (let k = 0; k < n; k++) { clock += ms / n; g.stepSiege(); } };
  g.addBot(); g.addBot();
  ok(g.siegeStart() === 'no-players', 'the bots alone do not call the siege');
  const H = seat(g, conn()); msg(H, { t: 'join', name: 'Одиночка', x: -2700, z: -200, yaw: 0 });
  const h = H.handle.player;
  ok(g.siegeStart() === 'ok', 'a human on the server: the registration opens');
  tick(SIEGE.regMs + 100);
  ok(!g.siege && H.last('siegeEnd') && H.last('siegeEnd').reason === 'empty', 'nobody signed up: the call is cancelled, not a battle of bots');
  ok(![...g.players.values()].some(p => p.siege), 'the bots are let go with it');
  ok(g.siegeNextAt >= clock + SIEGE.gapMs - 1000, 'the next call waits the usual gap');
  g.removeBot();
  ok(g.siegeStart() === 'ok', 'the admin calls it again');
  msg(H, { t: 'siegeJoin', side: 'a' });
  tick(SIEGE.regMs + 100);
  ok(!g.siege && H.last('siegeEnd').reason === 'empty' && H.all('chat').some(m => /гарнизон — никого/.test(m.text)), 'one side alone and no bots to fill the other: no battle');
  ok(Math.hypot(h.x - -2700, h.z - -200) < 3 && !h.siege && !h.siegeBack, 'the signed-up attacker stays where he stood');
  // a switch moves one from the other side: 3 attackers against him alone, his move would make it 4 to none
  g.siegeStart(); msg(H, { t: 'siegeJoin', side: 'd' });
  const others = [];
  for (let i = 0; i < SIEGE.balance; i++) { const c = seat(g, conn()); msg(c, { t: 'join', name: 'Боец' + i, x: -2700, z: -200, yaw: 0 }); msg(c, { t: 'siegeJoin', side: 'a' }); others.push(c); }
  ok(others.every(c => c.handle.player.siege === 'a'), 'three attackers against one defender is within the balance');
  msg(H, { t: 'siegeJoin', side: 'a' });
  ok(h.siege === 'd' && H.last('siegeDeny') && H.last('siegeDeny').reason === 'balance', 'the switch is counted without him: 4 to 0 is refused');
  msg(others[0], { t: 'siegeJoin', side: 'd' });
  ok(others[0].handle.player.siege === 'd', 'a switch towards the smaller side is let through');
  g.siegeStop();
  g.stop();
}

/* ---------- 2q. the siege dome stops bullets from either side and releases them when it falls ---------- */
console.log('siege dome ballistics (createGame, controlled clock):');
{
  let clock = 3e6;
  const g = createGame({ world: flatWorld(), now: () => clock, name: 'dome', itemCount: 4 });
  const tick = ms => { const n = Math.max(1, Math.ceil(ms / 200)); for (let k = 0; k < n; k++) { clock += ms / n; g.stepSiege(); } };
  const outside = seat(g, conn()), highOutside = seat(g, conn()), inside = seat(g, conn());
  const zOut = SIEGE.cz + 510, zIn = SIEGE.cz + 400, CHEST = [0, -0.004, -0.999992];   // at the chest over the 110 m between them: a bullet in the head would end the test
  msg(outside, { t: 'join', name: 'Снаружи', x: SIEGE.cx, z: zOut, yaw: Math.PI });
  msg(highOutside, { t: 'join', name: 'Высота', x: SIEGE.cx + 35, z: zOut, yaw: Math.PI });
  msg(inside, { t: 'join', name: 'Внутри', x: SIEGE.cx, z: zIn, yaw: 0 });
  g.siegeStart();
  // two who signed up (a siege nobody answers is cancelled); the three of the test watch it as bystanders
  const fighters = ['a', 'd'].map(side => { const c = seat(g, conn()); msg(c, { t: 'join', name: 'Боец-' + side, x: SIEGE.cx + 300, z: SIEGE.cz, yaw: 0 }); msg(c, { t: 'siegeJoin', side }); return c.handle.player; });
  clock += SIEGE.regMs - 20; g.stepSiege();
  ok(g.siege && g.siege.phase === 'reg', 'the registration stays open up to its deadline');
  clock += 40; g.stepSiege();
  ok(g.siege && g.siege.phase === 'prep', 'the dome is active before the assault');
  for (const f of fighters) { f.x = SIEGE.cx + 300; f.z = SIEGE.cz + (f.siege === 'a' ? -560 : 0); }   // off the line of fire of the test
  const t0 = g.siege.t0, at = s => { clock = t0 + s * 1000; };   // the dome's own clock: seconds since it went up
  at(0.5); g.stepBullets();
  ok(Math.abs(g.siegeState().dome.age - 500) < 1, 'the dome snapshot carries its age: a late joiner sees the rise where it stands');
  // the fuse and the ribs: no plate has locked yet, a round passes the shell
  msg(outside, { t: 'shoot', w: 0, rays: [CHEST] }); at(0.8); g.stepBullets();
  ok(!outside.all('domeHit').length && inside.handle.player.hp < 100, 'before the first plates lock a round passes the shell');
  inside.handle.player.hp = 100;
  // the plates lock from the foot up (domeFront): the low round meets the locked foot, the high one crosses the shell
  // higher than the front and passes the still-open crown
  at(DOME_RISE.t0 + DOME_RISE.jit + 0.15);
  msg(outside, { t: 'shoot', w: 0, rays: [CHEST] });
  msg(highOutside, { t: 'shoot', w: 0, rays: [[0, 0.25, -0.96825]] }); clock += 500; g.stepBullets();
  ok(inside.handle.player.hp === 100 && outside.all('domeHit').length === 1 && inside.all('domeHit').length === 1, 'a low round is stopped by the locked foot of the rising shell, while the high round passes through the still-open crown');
  msg(outside, { t: 'shoot', w: 0, rays: [CHEST] }); clock += 500; g.stepBullets();
  ok(inside.handle.player.hp === 100 && outside.all('domeHit').length === 2 && inside.all('domeHit').length === 2, 'an outside shot ends in a shield ripple, not on the defender');
  msg(inside, { t: 'shoot', w: 0, rays: [[0, CHEST[1], -CHEST[2]]] }); clock += 500; g.stepBullets();
  ok(outside.handle.player.hp === 100 && outside.all('domeHit').length === 3 && inside.all('domeHit').length === 3, 'the same shield stops a shot from the inside');
  at(DOME_RISE.t0 + DOME_RISE.span + DOME_RISE.jit + 0.2);
  msg(highOutside, { t: 'shoot', w: 0, rays: [[0, 0.25, -0.96825]] }); clock += 500; g.stepBullets();
  ok(outside.all('domeHit').length === 4 && inside.all('domeHit').length === 4, 'the fully raised shell now stops fire aimed over the ramparts');
  tick(SIEGE.prepMs + 100);
  ok(g.siege && g.siege.phase === 'assault', 'the shield drops at the start of the assault');
  msg(outside, { t: 'shoot', w: 0, rays: [CHEST] }); clock += 500; g.stepBullets();
  ok(inside.handle.player.hp < 100, 'the same line of fire reaches the defender after the dome falls');
  g.stop();
}

/* ---------- 2r. the «Горячие небеса» raid: the warning, the swarm from one side, the open street, a sealed house, a
   window, a drone shot down (server/drones.mjs), the search of a house by storeys, the lures (drone-sweep.mjs) ---------- */
console.log('drone raid event (createGame, controlled clock):');
{
  const IN = [-5, -5, 5, 5], TOP = 4;   // a house of 10 × 10 m, 4 m high, walls 0.4 m; win: a window 2 m wide in every wall
  const house = win => {
    const inside = (x, z) => x > IN[0] && x < IN[2] && z > IN[1] && z < IN[3];
    const w = flatWorld((x, z, y) => {
      if (!inside(x, z)) return null;
      const wall = x < IN[0] + 0.4 || x > IN[2] - 0.4 || z < IN[1] + 0.4 || z > IN[3] - 0.4;
      if (wall && !(win && y > 0.8 && y < 2.4 && (Math.abs(x) < 1 || Math.abs(z) < 1))) return { y: TOP };
      return y > TOP - 0.3 ? { y: TOP } : null;   // the roof slab over the room
    });
    return { ...w, walkable: () => true, roofOver: (x, z) => (inside(x, z) ? TOP : null) };
  };
  const make = (world, n = 1) => {
    const s = { clock: 5e6 };
    s.g = createGame({ world, area: { cx: 0, cz: 0 }, now: () => s.clock, name: 'raid', itemCount: 0 });
    s.c = Array.from({ length: n }, (_, i) => { const c = seat(s.g, conn()); msg(c, { t: 'join', name: 'Цель' + i, x: i * 400, z: 0, yaw: 0 }); return c; });
    s.p = s.c.map(c => c.handle.player);
    s.run = (ms, each) => { for (let k = 0; k < ms / 50; k++) { s.clock += 50; s.g.stepDrones(); if (each && each() === false) break; } };
    s.place = (p, x, z) => { p.alive = true; p.hp = 100; p.x = x; p.z = z; p.y = 1.7; p.eye = 1.7; p.protectUntil = 0; };
    return s;
  };

  { // the schedule and the warning
    const s = make({ ...flatWorld(), roofOver: () => null }), { g } = s, A = s.c[0];
    s.run(DRONES.firstMs - DRONES.warnMs - 1000);
    ok(!g.raid.raid, 'no raid before the warning is due');
    s.run(1100);
    const w = A.last('drones');
    ok(g.raid.raid?.phase === 'warn' && w && w.phase === 'warn' && near(w.left, DRONES.warnMs, 200), 'a minute before the raid everybody gets the warning', JSON.stringify(w));
    ok(A.all('chat').some(m => /Горячие небеса/.test(m.text) && m.text.includes(w.from)), 'the chat names the event and the side the drones come from');
    ok(g.dronesStart() === 'active' && g.siegeStart() === 'drones' && g.holyStart() === 'drones', 'no second raid, and no other event over this one');
    ok(!g.raid.drones.size, 'no drone in the air during the warning');
    const vecs = g.raid.raid.plan.waves.flatMap(w => w.sides).map(k => [Math.sin(k * Math.PI / 4), -Math.cos(k * Math.PI / 4)]), first = [];
    s.run(DRONES.warnMs + 3000, () => { for (const d of g.raid.drones.values()) if (!first.some(f => f.id === d.id)) first.push({ id: d.id, x: d.x, z: d.z }); });
    const r = g.raid.raid;
    ok(r.phase === 'raid' && r.total >= DRONES.countMin && r.total <= DRONES.countMax, 'the raid follows: the swarm of the settings', 'total ' + r?.total);
    ok(first.length && first.every(f => vecs.some(([sx, sz]) => f.x * sx + f.z * sz > DRONES.enterR * 0.6)), 'the drones come in from the sides of the waves', JSON.stringify(first.slice(0, 2)));
    // the rest of the raid with the target out of it: the swarm is all launched, flies home, the next raid is scheduled
    const t0 = r.t0; let hiLaunched = 0, until = 0;
    s.p[0].siege = 'x';
    s.run(DRONES.durMs + 40000, () => { if (!g.raid.raid) return false; hiLaunched = g.raid.raid.launched; if (g.raid.raid.phase === 'raid') until = s.clock; });
    s.p[0].siege = null;
    ok(near(until - t0, DRONES.durMs, 200), 'the raid lasts five minutes', String(until - t0));
    ok(hiLaunched === r.total && !g.raid.raid && !g.raid.drones.size && A.last('dronesEnd'), 'the whole swarm was launched, and after the all-clear the sky is empty');
    ok(near(g.dronesNextAt - s.clock, DRONES.gapMs, 200), 'the next raid waits the gap');
    g.stop();
  }
  { // a man in the open street
    const s = make({ ...flatWorld(), roofOver: () => null }), { g } = s, A = s.c[0], p = s.p[0];
    s.place(p, 0, 0); g.dronesStart('waves');
    s.run(DRONES.warnMs + 120000, () => p.alive);
    const h = A.all('hurt').filter(m => m.drone), k = A.last('kill');
    ok(!p.alive && h.length, 'a man in the open is hunted down', 'hp ' + p.hp);
    ok(k && k.w === W_DRONE && k.killer === p.id && k.victim === p.id, 'the kill is nobody else\'s: the feed names the drone', JSON.stringify(k));
    ok(A.last('dboom') && Math.hypot(A.last('dboom').x - p.x, A.last('dboom').z - p.z) < DRONES.radius, 'the blast was by him');
    g.stop();
  }
  // a house: the drones never fly into the room but for the strike at the man they saw in a window
  // (he stands by the east wall: at its window, when there is one)
  const inHouse = (win, seed) => withRandom(() => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), () => {
    const s = make(house(win)), { g } = s, A = s.c[0], p = s.p[0]; let inRoom = 0, dives = 0, strikes = new Set(), deaths = 0;
    s.place(p, 4, 0); g.dronesStart('waves');
    s.run(DRONES.warnMs + DRONES.durMs, () => {
      if (!p.alive) { deaths++; s.place(p, 4, 0); }
      for (const d of g.raid.drones.values()) {
        if (d.mode === 'dive') { dives++; strikes.add(d.strike); }
        if (Math.abs(d.x) < 4.6 && Math.abs(d.z) < 4.6 && d.y < TOP && !(d.mode === 'dive' && d.strike === 'body')) inRoom++;
      }
    });
    const booms = A.all('dboom'); g.stop();
    return { inRoom, dives, strikes, deaths, booms, hurt: A.all('hurt').length };
  });
  const shut = inHouse(false, 7);
  ok(!shut.dives && !shut.hurt && !shut.booms.length, 'a man behind blank walls is never found', JSON.stringify({ dives: shut.dives, hurt: shut.hurt, booms: shut.booms.length }));
  const open = inHouse(true, 7);
  ok(open.dives && open.hurt && open.strikes.has('window') && open.strikes.has('body'), 'a man seen in a window is struck: some through it at him, some at the window', JSON.stringify({ dives: open.dives, hurt: open.hurt, strikes: [...open.strikes] }));
  ok(!open.inRoom, 'no drone is in the room but on the strike at the man himself', open.inRoom + ' steps');
  ok(open.booms.every(b => Math.hypot(b.x, b.z) < 9.5), 'every blast is at the house he was seen in (a drone next to the one that struck goes off with it, up to 3.5 m out)', JSON.stringify(open.booms.find(b => Math.hypot(b.x, b.z) >= 9.5)));
  { // a drone brought down by a bullet
    const s = make({ ...flatWorld(), roofOver: () => null }), { g } = s, A = s.c[0], p = s.p[0];
    s.place(p, 0, 0); p.siege = 'x';   // not a target: the drone hangs where the test puts it
    g.dronesStart(); s.run(DRONES.warnMs + 1500, () => !g.raid.drones.size);
    const d = [...g.raid.drones.values()][0]; s.place(p, 0, 0);
    Object.assign(d, { x: 0, y: 21.7, z: -30, vx: 0, vy: 0, vz: 0, hist: [[s.clock - 2000, 0, 21.7, -30], [s.clock, 0, 21.7, -30]] });
    const l = Math.hypot(20, 30);
    msg(A, { t: 'shoot', w: 0, rays: [[0.1, 20 / l, -30 / l]] }); s.clock += 150; g.stepBullets();
    ok(g.raid.drones.has(d.id) && !A.last('dshot'), 'a shot wide of the drone leaves it in the air');
    msg(A, { t: 'shoot', w: 0, rays: [[0, 20 / l, -30 / l]] }); s.clock += 150; g.stepBullets();
    const b = A.last('dboom'), hit = A.all('hit').find(m => m.drone);
    ok(!g.raid.drones.has(d.id) && A.last('dshot') && b && b.by === p.id && near(b.z, -30, 1), 'a bullet brings a drone down: it blows up where it hung', JSON.stringify(b));
    ok(hit && hit.kill && g.raid.raid.downs === 1 && p.hp === 100, 'the shooter gets the hitmarker, the raid counts the drone, the far blast hurts nobody');
    ok(g.dronesStop() && g.raid.raid?.phase === 'end', 'the admin calls the raid off');
    g.stop();
  }
  { // the plans: every one of them sums up to its swarm, in waves, by the settings
    const bad = [], span = DRONES.durMs * DRONES.waveShare, seen = new Set();
    for (const kind of Object.keys(RAID_PLANS)) for (let k = 0; k < 60; k++) {
      const cfg = { ...DRONES, countMin: 1 + k * 5, countMax: 1 + k * 5, wavesMin: 1 + k % 9, wavesMax: 1 + k % 9, mixFast: k % 3 / 2, mixHeavy: k % 4 / 3, mixScout: k % 5 / 4 };
      const p = planRaid(cfg, kind), crew = p.waves.map(w => w.groups.flatMap(e => e[1]));
      if (p.kind !== kind || p.total !== 1 + k * 5 || crew.flat().length !== p.total || p.waves.some((w, i) => crew[i].length !== w.n || !w.n || w.at < 0 || w.at > span || w.groups.some(([s, c]) => !c.length || c.length > RAID_FORMS[w.form].max || !w.sides.includes(s)) || crew[i].some(c => !DRONE_KINDS.some(K => K.k === c)))) bad.push(kind + ' ' + k);
    }
    ok(!bad.length, 'every plan at 1 to 296 drones: the waves add up, their groups fit their formations', bad.slice(0, 5).join(', '));
    let last = '', twice = 0; for (let k = 0; k < 300; k++) { const p = planRaid(DRONES, '', last); if (p.kind === last) twice++; last = p.kind; seen.add(p.kind); }
    ok(!twice && seen.size === Object.keys(RAID_PLANS).length, 'by lot all the plans come, none twice in a row', [...seen].join(' '));
    const only = { ...DRONES, plans: { ...Object.fromEntries(Object.keys(RAID_PLANS).map(k => [k, 0])), ring: 1 } };
    ok(planRaid(only, '', 'ring').kind === 'ring' && planRaid({ ...only, plans: {} }).kind === 'waves', 'the odds of the settings: only the ring; with none of them the waves');
    const g1 = planRaid({ ...DRONES, countMin: 60, countMax: 60, wavesMin: 5, wavesMax: 5 }, 'growth').waves.map(w => w.n), pin = planRaid(DRONES, 'pincer'), ring = planRaid({ ...DRONES, countMin: 60, countMax: 60 }, 'ring'), pure = planRaid({ ...DRONES, mixFast: 0, mixHeavy: 0, mixScout: 0 }, 'chaos');
    ok(g1.every((n, i) => !i || n >= g1[i - 1]) && g1[4] > g1[0], 'the growth: every wave is bigger', g1.join(' '));
    ok(pin.sides.length === 2 && pin.waves.every(w => w.n < 2 || w.sides.length === 2) && ring.waves.every(w => w.sides.length === 8), 'the pincer comes from two sides at once, the ring from all eight');
    ok(pure.waves.every(w => w.groups.every(e => e[1].every(c => c === 'fpv'))) && !pure.sides.length && fromText(pure.sides) === 'с разных сторон', 'no shares of the kinds: plain drones only; the chaos does not say from where');
    ok(fromText([0]) === 'с севера' && fromText([0, 4]) === 'с севера и юга' && fromText(ring.sides) === 'со всех сторон', 'the sides in words');
  }
  { // the most in the air at once: the next groups wait for room
    const s = make({ ...flatWorld(), roofOver: () => null }), { g } = s, keep = { airMax: DRONES.airMax, countMin: DRONES.countMin, countMax: DRONES.countMax }; let most = 0;
    Object.assign(DRONES, { airMax: 20, countMin: 200, countMax: 200 }); g.dronesStart('strike'); s.run(DRONES.warnMs + 100000, () => { s.p[0].hp = 100; most = Math.max(most, g.raid.drones.size); });
    ok(g.raid.raid.total === 200 && most > 12 && most <= 20, 'two hundred drones, no more than twenty of them in the air', 'most ' + most); Object.assign(DRONES, keep); g.stop();
  }
  { // the first group of a wave goes to a human, the hunt after one
    const s = make({ ...flatWorld(), roofOver: () => null }, 2), { g } = s; for (let i = 0; i < 20; i++) g.addBot?.();
    for (const p of s.p) p.protectUntil = 1e12;   // sought, but not struck
    g.dronesStart('hunt'); const seek = new Map(), at = new Map(); s.run(DRONES.warnMs + DRONES.durMs * DRONES.waveShare + 5000, () => { for (const d of g.raid.drones.values()) if (d.grp && !at.has(d.id)) { at.set(d.id, d.grp.seek); const i = g.raid.raid.wave.i; seek.set(i, (seek.get(i) || new Set()).add(d.grp.seek)); } });
    ok(seek.size >= DRONES.wavesMin && [...seek.values()].every(q => q.size === 1 && s.p.some(p => q.has(p.id))), 'a hunt: every wave after one human', JSON.stringify([...seek].map(([i, q]) => [i, [...q]])));
    const w = s.c[0].all('drones').filter(m => m.wave).map(m => m.wave.i); ok(new Set(w).size === g.raid.raid.plan.waves.length, 'every wave is called out to the pages', [...new Set(w)].join(' '));
    g.stop();
  }
  { // the kinds: the heavy one stands the first bullets, the scout calls the others and does not dive
    const s = make({ ...flatWorld(), roofOver: () => null }), { g } = s, A = s.c[0], p = s.p[0], keep = { mixFast: DRONES.mixFast, mixHeavy: DRONES.mixHeavy, mixScout: DRONES.mixScout };
    const kind = k => DRONE_KINDS.find(K => K.k === k); s.place(p, 0, 0); p.siege = 'x';
    const heavy = () => [...g.raid.drones.values()].find(q => q.K.k === 'heavy');   // the shares of the kinds are a little off each time: the first of the wave can be a plain one
    Object.assign(DRONES, { mixFast: 0, mixHeavy: 1, mixScout: 0 }); g.dronesStart('waves'); s.run(DRONES.warnMs + DRONES.durMs, () => !heavy()); Object.assign(DRONES, keep);
    const d = heavy(), hang = () => Object.assign(d, { x: 0, y: 21.7, z: -30, vx: 0, vy: 0, vz: 0, hist: [[s.clock - 2000, 0, 21.7, -30], [s.clock, 0, 21.7, -30]] }); s.place(p, 0, 0);
    const l = Math.hypot(20, 30); let shots = 0;
    while (g.raid.drones.has(d.id) && shots < 20) { hang(); msg(A, { t: 'shoot', w: 0, rays: [[0, 20 / l, -30 / l]] }); s.clock += 150; g.stepBullets(); shots++; }
    ok(shots >= 6 && shots <= 9 && A.all('hit').filter(m => m.drone && !m.kill).length === shots - 1 && A.last('dboom').k === DRONE_KINDS.indexOf(kind('heavy')), 'the heavy drone falls to the seventh or so bullet of a rifle', 'shots ' + shots);
    const [sc, near] = [...g.raid.drones.values()]; p.siege = null; g.raid.drones.clear();
    Object.assign(sc, { K: kind('scout'), x: 0, y: 60, z: 60, vx: 0, vy: 0, vz: 0, grp: null, mode: 'search', seek: 0, scanAt: 0 }); Object.assign(near, { x: 400, y: 60, z: 0, grp: null, mode: 'search', seek: 0, sx: 900, sz: 0, seekAt: 1e12, scanAt: 1e12 });
    g.raid.drones.set(sc.id, sc); g.raid.drones.set(near.id, near); p.protectUntil = 0; g.raid.raid.queue.length = 0; s.run(100);
    ok(near.seek === p.id && Math.hypot(near.sx - p.x, near.sz - p.z) < 30 && A.last('dspot')?.n === 1, 'a scout that sees a man turns the drones near by to him, and he is told');
    let dived = false; s.run(20000, () => { dived ||= sc.mode === 'dive'; p.hp = 100; }); ok(!dived && g.raid.drones.has(sc.id), 'the scout itself never dives');
    const rows = [[1, 0, 0, 0], [2, 499, 0, 0], [3, 501, 0, 0], [4, 0, 0, -2000]]; ok(g.raid.near(rows, 0, 0).length === 2 && g.raid.near(undefined, 0, 0) === undefined, 'a page gets only the drones round its player');
    g.stop();
  }
  // a house of three storeys, a window 2 m wide in every wall of each: the swarm comes down and looks into them storey by storey
  const S3 = 3, tall = () => {
    const inside = (x, z) => Math.abs(x) < 5 && Math.abs(z) < 5, H = 9.3, wins = [];
    for (let f = 0; f < 3; f++) for (const [nx, nz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) wins.push({ x: nx * 5, y: f * S3 + 1.6, z: nz * 5, nx, nz, f, hw: 1, hh: 0.8 });
    const facade = { ring: [-5, -5, 5, -5, 5, 5, -5, 5], floors: 3, wins };
    const w = flatWorld((x, z, y) => {
      if (!inside(x, z)) return null; const up = y % S3, wall = Math.abs(x) > 4.6 || Math.abs(z) > 4.6;
      if (y > H) return null; if (wall && !(y < 9 && up > 0.8 && up < 2.4 && (Math.abs(x) < 1 || Math.abs(z) < 1))) return { y: H };
      return y > 8.7 || (y > 2 && up < 0.3) ? { y: H } : null;   // the slabs between the storeys, the roof
    });
    return { ...w, walkable: () => true, roofOver: (x, z) => (inside(x, z) ? H : null), facadeAt: (x, z) => (inside(x, z) ? facade : null), facadesNear: (x, z, R) => (Math.hypot(x, z) < R + 7.1 ? [facade] : []) };
  };
  // a man deep in a corner of the storey k, no window's middle opposite; each(d): of every drone at every step
  const search = (k, each, secs = 120) => { let seed = 5; return withRandom(() => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296), () => {
    const s = make(tall()), { g } = s, p = s.p[0], put = () => { s.place(p, 3.4, 0.6); p.y = k * S3 + 0.3 + 1.7; };
    put(); g.dronesStart('waves'); s.run(DRONES.warnMs + secs * 1000, () => { put(); for (const d of g.raid.drones.values()) each(d, s); }); const A = s.c[0]; g.stop(); return A;
  }); };
  const inShare = DRONES.inShare; DRONES.inShare = 0;   // the search from outside; the flight into the rooms has checks of its own below
  for (const k of [0, 2]) {
    const at = new Set(), told = { hung: 0, ms: 0 }; let inRoom = 0, most = 0, now = 0, tick = 0;
    const A = search(k, (d, s) => {
      if (s.clock !== tick) { most = Math.max(most, now); now = 0; tick = s.clock; }
      if (d.mode === 'look') { now++; if (d.job.win >= 0 && !d.job.way.length) at.add(Math.floor(d.y / S3)); if (d.lock) told.hung++; }
      if (Math.abs(d.x) < 4.6 && Math.abs(d.z) < 4.6 && d.y < 9.3 && d.mode !== 'dive') inRoom++;
    });
    ok(at.size === 3, `a man on the storey ${k + 1} of three: the drones look into the windows of every storey`, [...at].join(' '));
    ok(most > 1 && most <= Math.min(DRONES.sweepMax, 3), 'several at once, a small house no more than it has room for', String(most));
    ok(!inRoom, 'they look from outside: none in a room but in the dive', inRoom + ' steps');
    ok(told.hung && A.all('hurt').some(m => m.drone) && A.all('dsweep').length, 'whom they see they hang before, then dive at him; he is told of the search');
  }
  { // it hangs before the window long enough to be shot down through it; searched from the top; with sweepMax 0 they only circle
    let d0 = null, from = 0, held = 0, first = null; const keep = DRONES.sweepMax;
    search(1, (d, s) => { if (d.mode === 'look' && first == null && d.job.win >= 0) first = d.job.fl; if (d.lock && !d0) { d0 = d; from = s.clock; } if (d === d0 && d.mode === 'dive' && !held) held = s.clock - from; });
    ok(first === 2 && held >= 800 && held <= 1500, 'the search begins at the top storey; about a second passes from the look to the dive', `${first} ${held}`);
    DRONES.sweepMax = 0; let low = 0; search(1, d => { if (d.mode === 'look') low++; }); DRONES.sweepMax = keep;
    ok(!low, 'the search turned off by the settings');
  }
  DRONES.inShare = inShare;
  { // a smoke hides a man from the drones: over it none dives at him, when it is gone they do
    const s = make({ ...flatWorld(), roofOver: () => null }), { g } = s, A = s.c[0], p = s.p[0], keep = DRONES.lureR; DRONES.lureR = 0;
    s.place(p, 0, 0); p.siege = 'x'; g.dronesStart('waves'); s.run(DRONES.warnMs + 1500, () => !g.raid.drones.size); g.raid.raid.queue.length = 0;
    const d = [...g.raid.drones.values()][0]; g.raid.drones.clear(); p.smokes = 1; msg(A, { t: 'throw', dx: 0, dy: -1, dz: 0, sp: 1, kind: 'smoke' });
    for (let i = 0; i < 150 && !A.last('zone'); i++) { s.clock += 1000 / 30; g.stepNades(); } const z = A.last('zone'); s.clock += SMOKE.growMs; g.raid.drones.set(d.id, d);
    const sees = () => { s.place(p, z.x, z.z); Object.assign(d, { K: DRONE_KINDS[0], x: z.x + 20, y: 14, z: z.z, vx: 0, vy: 0, vz: 0, grp: null, way: null, mode: 'search', job: null, lock: null, low: 0, seek: p.id, seekAt: 1e12, scanAt: 0, sweepAt: 1e12 }); s.run(100); return d.mode === 'dive'; };
    p.siege = null; ok(z && !sees(), 'a drone twenty metres off does not see a man in the smoke'); s.clock += SMOKE.durMs; ok(sees(), 'the smoke gone, it dives at him'); DRONES.lureR = keep; g.stop();
  }
  { // through the broken glass into the rooms: only where it is broken, one at a time, all over the storey, and out again; never with inShare 0
    const run = (share, mend) => {
      const keep = DRONES.inShare, st = { in: 0, most: 0, spots: new Set(), hit: 0, back: 0, shut: 0 }; DRONES.inShare = share; let tick = 0, now = 0, was = new Set();
      const A = search(1, (d, s) => {
        const { g } = s;
        if (s.clock !== tick) { st.most = Math.max(st.most, now); now = 0; tick = s.clock; if (mend) g.panes.clear(); else for (const n of [0, S3, 2 * S3]) g.panes.blast(7, n + 1.6, 0, 3); s.p[0].protectUntil = 1e12; }   // only the windows of one side, x = 5; the man is sought, but not struck
        const room = Math.abs(d.x) < 4.6 && Math.abs(d.z) < 4.6 && d.y < 9.3; if (!room) { if (was.delete(d.id) && d.mode === 'look') st.back++; return; }
        now++; st.in++; was.add(d.id); st.spots.add(Math.round(d.x / 3) + ' ' + Math.round(d.z / 3));
      }, 100); DRONES.inShare = keep; st.told = A.all('dpane').length; st.side = A.all('dpane').every(m => m.x === 5); return st;
    };
    const st = run(1, false); ok(st.in > 100 && st.told && st.side && st.most === 1, 'through a broken window a drone flies into the rooms, one at a time, and the pages hear which', JSON.stringify({ ...st, spots: st.spots.size }));
    ok(st.spots.size >= 8 && st.back > 0, 'it goes round the whole storey and leaves by the window again', `${st.spots.size} ${st.back}`);
    ok(!run(1, true).in && !run(0, false).in, 'never through a whole pane, nor with inShare 0');
  }
  { // the lures: a grenade, a smoke and a napalm thrown by a player turn the drones near by, not the ones far off, nor a scout
    const s = make({ ...flatWorld(), roofOver: () => null }), { g } = s, A = s.c[0], p = s.p[0], kind = k => DRONE_KINDS.find(K => K.k === k);
    s.place(p, 0, 0); p.siege = 'x'; g.dronesStart('waves'); s.run(DRONES.warnMs + 1500, () => g.raid.drones.size < 4); g.raid.raid.queue.length = 0;
    const [a, b, far, sc] = [...g.raid.drones.values()]; g.raid.drones.clear(); for (const d of [a, b, far, sc]) g.raid.drones.set(d.id, d);
    const hang = (d, x, k) => Object.assign(d, { K: kind(k), x, y: 40, z: 0, vx: 0, vy: 0, vz: 0, grp: null, way: null, mode: 'search', job: null, lock: null, low: 0, seek: p.id, sx: x, sz: 0, seekAt: 1e12, scanAt: 1e12, sweepAt: 1e12 });
    const near = d => Math.hypot(d.x - at.x, d.y - at.y, d.z - at.z); let at = null;
    for (const [k, name] of [['frag', 'a grenade'], ['smoke', 'a smoke'], ['napalm', 'a napalm']]) {
      hang(a, 90, 'fpv'); hang(b, -120, 'fast'); hang(far, DRONES.lureR + 60, 'fpv'); hang(sc, 60, 'scout'); p.nades = p.smokes = p.napalms = 1; s.clock += 5000;
      A.msgs.length = 0; msg(A, { t: 'throw', dx: 0, dy: 0.3, dz: -1, sp: 12, kind: k }); for (let i = 0; i < 90; i++) { s.clock += 1000 / 30; g.stepNades(); }
      at = A.last('boom') || A.last('zone'); ok(at && a.job?.at && b.job?.at && far.mode === 'search' && !far.job && !sc.job, name + ' turns the drones near by to it, not the far one, nor the scout', JSON.stringify({ at, a: a.mode, b: b.mode, far: far.mode, sc: sc.mode }));
      let close = 0, low = 1e9; s.run(9000, () => { if (near(a) < 14 && near(b) < 14) close++; low = Math.min(low, a.y); }); ok(close > 20 && low > 2, 'both flit round it, off the ground', `${close} steps, ${low.toFixed(1)} m`);
      s.run(30000, () => a.mode === 'look' || b.mode === 'look'); ok(a.mode === 'search' && b.mode === 'search' && !a.job, 'then they are back at their search');
    }
    hang(a, 60, 'fpv'); a.mode = 'dive'; a.target = p.id; const keep = DRONES.lureR; ok(g.raid.lure(0, 0, 0, 5000) === 1 && a.mode === 'dive', 'a drone in its dive is not turned');
    DRONES.lureR = 0; ok(g.raid.lure(0, 0, 0, 5000) === 0, 'the lures turned off by the settings'); DRONES.lureR = keep;
    g.dronesStop(); ok(g.raid.lure(0, 0, 0, 5000) === 0, 'the raid over: nothing turns them back'); g.stop();
  }
  { // a grenade in a room of the house sends them to its windows, the storey of the blast first
    const s = make(tall()), { g } = s, p = s.p[0]; s.place(p, 0, 40); p.siege = 'x'; g.dronesStart('waves'); s.run(DRONES.warnMs + 1500, () => !g.raid.drones.size); g.raid.raid.queue.length = 0;
    const d = [...g.raid.drones.values()].find(q => q.K.k !== 'scout'); g.raid.drones.clear(); g.raid.drones.set(d.id, d); Object.assign(d, { x: 40, y: 30, z: 0, vx: 0, vy: 0, vz: 0, grp: null, mode: 'search' });
    ok(g.raid.lure(0, S3 + 0.5, 0, 8000) === 1 && d.job.H, 'a blast in a room of a house: the drone goes to its windows'); let k = null; s.run(9000, () => { if (d.job?.win >= 0 && !d.job.way.length) k = Math.floor(d.y / S3); return k == null; }); ok(k === 1, 'first of all to those of the storey of the blast', String(k)); g.stop();
  }
}

/* ---------- 2n. the slowed bullet after a punched wall, and the ricochet ---------- */
console.log('ballistics after a wall, ricochet:');
{
  const walls = [{ at: 10.3, f: 1 - 0.3 / 0.45 }];
  const t0 = flightTime(90, 560, 0.0012), t1 = flightTime(90, 560, 0.0012, walls);
  ok(t1 > t0 + 0.15, 'a punched wall lengthens the flight', t0.toFixed(3) + ' → ' + t1.toFixed(3));
  ok(near(flightTime(40, 560, 0.0012, []), dragTime(40, 560, 0.0012), 1e-9), 'no walls: flightTime is the old dragTime');
  ok(near(flightDist(flightTime(55, 560, 0.0012, walls), 560, 0.0012, walls), 55, 1e-4), 'flightDist inverts flightTime through a wall');
  const drop0 = bulletDrop(90, 560, 0.0012), drop1 = bulletDrop(90, 560, 0.0012, walls);
  ok(drop1 > drop0 + 0.4, 'the slowed bullet falls farther over the same metres', drop0.toFixed(3) + ' → ' + drop1.toFixed(3));
  const y0 = bulletAt([0, 1.7, 0], [0, 0, -1], 90, 560, 0.0012)[1];
  const y1 = bulletAt([0, 1.7, 0], [0, 0, -1], 90, 560, 0.0012, [0, 0, 0], walls)[1];
  ok(y1 < y0 - 0.4, 'bulletAt rides the deeper arc after the wall', y0.toFixed(3) + ' → ' + y1.toFixed(3));
  ok(canRicochet([0, 0, -1], [0, 0, 1], 500) === false, 'a head-on hit does not ricochet');
  ok(canRicochet([0.98, 0, -0.2], [0, 0, 1], 500), 'a glance off a wall can ricochet');
  ok(!canRicochet([0.98, 0, -0.2], [0, 0, 1], 80), 'a slow bullet embeds instead of glancing');
  const rd = ricochetDir([0.2, 0, -1], [0, 0, 1]);
  ok(rd[2] > 0.5 && near(Math.hypot(...rd), 1, 1e-6), 'the ricochet leaves the face', JSON.stringify(rd));
}
{
  // a thick wall along z, the shot glances along it: the first face throws the bullet back out
  const wall = (x, z) => (x > 2 && x < 8 && z < 4 && z > -40) ? { top: 12 } : null;
  const P = makePhysics(wall, () => 0);
  const head = P.shotFlight([0, 1.7, 0], [1, 0, 0], 40, 560, 0.0012, 0.45);
  ok(!head.bounce && head.dist < 3, 'a square hit on the wall stops there', JSON.stringify({ dist: head.dist, bounce: !!head.bounce }));
  const glance = P.shotFlight([0, 1.7, 0], [0.22, 0, -0.975], 80, 560, 0.0012, 0.45);
  ok(glance.bounce && glance.bounce.d[0] < 0, 'a glance ricochets back off the wall', JSON.stringify(glance.bounce && glance.bounce.d));
  ok(glance.bounce && glance.bounce.speed < 560 * RICO.keep + 1 && glance.bounce.speed > 200, 'the ricochet keeps a share of the speed', String(glance.bounce && glance.bounce.speed));
}
{
  // water: a steep shot splashes in, a flat one skips
  const water = (x, z) => z < -8 ? 0 : null;
  const P = makePhysics(() => null, () => 0, water);
  const steep = P.shotFlight([0, 1.7, 0], [0, -0.7, -0.714], 40, 560, 0.0012, 0.45);
  ok(!steep.bounce, 'a steep shot into the water does not skip', JSON.stringify({ hit: steep.hit, bounce: !!steep.bounce }));
  const skip = P.shotFlight([0, 1.2, 0], [0, -0.08, -0.997], 80, 820, 0.00013, 1.2);
  ok(skip.bounce && skip.bounce.d[1] > 0, 'a flat shot skips off the water', JSON.stringify(skip.bounce && skip.bounce.d));
}
{
  // the game: a target behind the shed is still hit, and the punched bullet arrives lower than the muzzle arc
  let clock = 1e6;
  const shed = (x, z) => (Math.abs(x) < 3 && z > -10.3 && z < -10) ? { top: 12 } : null;
  const g = createGame({ world: flatWorld(shed), area: { cx: 0, cz: 0 }, now: () => clock, name: 'slowdrop' });
  const A = seat(g, conn()), B = seat(g, conn());
  msg(A, { t: 'join', name: 'Стрелок', x: 0, z: 0, yaw: 0 });
  msg(B, { t: 'join', name: 'Мишень', x: 0, z: -28, yaw: 0 });
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  msg(B, { t: 'state', x: 0, y: 1.7, z: -28, yaw: 0, pitch: 0 });
  const L = Math.hypot(0.55, 28), d = [0, -0.55 / L, -28 / L];
  msg(A, { t: 'shoot', w: 0, rays: [d] });
  clock += 250; g.stepBullets();
  const bh = A.last('bhit');
  ok(bh && bh.v === B.handle.player.id, 'the punched shot still reaches the target behind the shed', JSON.stringify(bh));
  ok(bh && bh.at[1] < 1.25, 'after the shed the bullet is lower than a full-speed arc would put it', String(bh && bh.at[1]));
  g.stop();
}

console.log(fail ? `\n${fail} FAILED, ${pass} passed` : `\nall ${pass} tests passed`);
process.exit(fail ? 1 : 0);

/* The knife (server/melee.mjs) and the flashlight's flag, no browser needed: node tools/knife-test.mjs (npm test runs it).
   1. the blows: the damage, the reach, the pace, the back, the wall, the teammate, the car; one body a blow; each of the four knives by its own numbers;
   2. the lag: he is struck where the attacker's page drew him;
   3. a knife is a weapon like the guns: it strikes only from a slot, is swapped, wears no sight, fires nothing, breaks a reload off, is dropped, picked up, bought;
   4. the flags of the hands in the snapshot; a bot notices a lit man in the dark sooner. */
import { ECON, F_LIGHT, KNIFE, KNIVES, WEAPONS, W_KNIFE, cleanKit } from '../server/combat.mjs';
import { lootWeapon } from '../server/loot.mjs';
import { createStash } from '../server/stash.mjs';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';

let fail = 0;
const ok = (c, name, extra = '') => { console.log((c ? '  ok   ' : '  FAIL ') + name + (c || extra === '' ? '' : ' — ' + extra)); if (!c) fail++; };
const flat = (buildingAt = () => null) => ({ ...makePhysics(buildingAt, () => 0, null), ground: () => 0, buildingAt, walkable: (x, z) => !buildingAt(x, z) });
let clock = 1e6;
const A = KNIVES[0];   // the bayonet of the AKM in the hands of everybody here, the pistol beside it
const teams = { me: 'DVN', mate: 'DVN' };
function fight(opts, run) {
  const g = createGame({ world: flat(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'knife', accounts: { byKey: k => (k ? { name: k } : null) }, clans: n => (teams[n] ? { id: teams[n], tag: teams[n], name: teams[n] } : null), ...opts });
  const enter = (key, x, z, yaw = 0) => {
    const msgs = [], c = { msgs, send: m => msgs.push(JSON.parse(m)), close() {}, all: t => msgs.filter(m => m.t === t) }, h = g.attach(c); let seq = 0;
    c.p = h.player; c.msg = m => h.message(JSON.stringify(opts.dac ? { seq: ++seq, ...m } : m)); c.at = { x, y: 1.7, z, yaw, pitch: 0, w: 0 };
    c.state = m => { Object.assign(c.at, m); c.msg({ t: 'state', ...c.at }); };
    c.msg({ t: 'join', dac: 1, key, name: key, x, z, yaw }); clock += 3000; c.state(); if (opts.stash) return c; c.msg({ t: 'swap', w: W_KNIFE, slot: 0 }); c.state({ w: W_KNIFE }); return c;
  };
  try { return run(enter, g); } finally { g.stop(); }
}
const F = [0, 0, -1], calm = (...cs) => { clock += 1500; for (const c of cs) if (c.p.alive) c.state(); clock += 400; };   // the rewound poses settle
const blow = (a, k, aim = F, more = {}) => { const n = a.all('hit').length; a.msg({ t: 'knife', w: a.p.wep, k: k ? 1 : 0, aim, ...more }); return a.all('hit').slice(n); };

for (const dac of [false, true]) {
  console.log(dac ? 'with the anticheat:' : 'the blows:');
  fight({ dac }, enter => {
    const a = enter('me', 0, 0), b = enter('foe', 0, -1.3, Math.PI);   // face to face
    calm(a, b);
    let h = blow(a, false);
    ok(h.length === 1 && h[0].dmg === A.slash.dmg && !h[0].head && b.p.hp === 100 - A.slash.dmg, `a slash takes ${A.slash.dmg}, in the face no more`, JSON.stringify(h));
    ok(a.all('knife').at(-1)?.v === b.p.id && b.all('hurt').at(-1)?.knife === 1, 'the pages hear of the blow and of the wound');
    ok(!blow(a, false).length, 'no second blow at once');
    clock += A.slash.gapMs; h = blow(a, false);
    ok(h.length === 1 && b.p.hp === 100 - 2 * A.slash.dmg, 'the next one after the pause of the arm', b.p.hp);
    clock += A.slash.gapMs; h = blow(a, false);
    const k = b.all('kill').at(-1); ok(h[0]?.kill && k.w === W_KNIFE && k.killer === a.p.id && a.p.kills === 1, 'the third kills: the kill feed says the knife', JSON.stringify(k));
  });
  fight({ dac }, enter => {
    const a = enter('me', 0, 0), b = enter('foe', 0, -1.3, Math.PI); calm(a, b);
    ok(blow(a, true)[0]?.dmg === A.stab.dmg && b.p.alive, `a stab takes ${A.stab.dmg}`);
    clock += A.slash.gapMs; ok(!blow(a, true).length, 'and the arm is slower after it');
    clock += A.stab.gapMs; ok(blow(a, false)[0]?.kill, 'a stab and a slash kill');
  });
  fight({ dac }, enter => {
    const a = enter('me', 0, 0), b = enter('foe', 0, -1.3, 0.6); calm(a, b);
    ok(blow(a, false)[0]?.kill && !b.p.alive, 'a slash into the back kills');
  });
  fight({ dac }, enter => {
    const a = enter('me', 0, 0), b = enter('foe', 0, -1.3, Math.PI / 2); calm(a, b);
    ok(blow(a, false)[0]?.dmg === A.slash.dmg && b.p.alive, 'from the side it does not');
  });
}
console.log('what it reaches:');
fight({}, enter => {
  const a = enter('me', 0, 0), b = enter('foe', 0, -2.6, Math.PI); calm(a, b);
  ok(!blow(a, false).length, 'nobody at 2.6 m'); clock += 1000; b.state({ z: -1.9 }); calm(a, b); ok(blow(a, false).length === 1, 'at 1.9 m he is reached');
  b.state({ x: 0.75, z: -1.2 }); calm(a, b); ok(blow(a, false).length === 1, 'a slash sweeps aside'); b.p.hp = 100; clock += 1500; ok(!blow(a, true).length, 'a stab goes straight');
  b.state({ x: 0, z: -1.2, y: 1.1, h: 1.1 }); calm(a, b); clock += 1500; ok(blow(a, true).length === 1, 'who has crouched is struck without looking down'); b.p.hp = 100;
  b.state({ y: 1.7, h: 1.7, z: 1.2 }); calm(a, b); ok(!blow(a, false).length, 'nobody behind the own back');
  ok(!blow(a, false, [0, 0, 'x']).length && !blow(a, false, null).length, 'nonsense strikes nobody');
});
fight({}, enter => {
  const a = enter('me', 0, 0), m = enter('mate', 0, -0.9), b = enter('foe', 0.35, -1.5, Math.PI); calm(a, m, b);
  const h = blow(a, false); ok(h.length === 1 && h[0].id === b.p.id && m.p.hp === 100, 'the teammate is spared', JSON.stringify(h));
  const c = enter('foe2', -0.3, -1.2, Math.PI); calm(a, m, b, c); const n = a.all('hit').length; blow(a, false); ok(a.all('hit').length === n + 1, 'one body a blow');
});
fight({ world: flat((x, z) => (Math.abs(x) < 3 && z < -0.7 && z > -0.95 ? { top: 3 } : null)) }, enter => {
  const a = enter('me', 0, 0), b = enter('foe', 0, -1.3, Math.PI); calm(a, b); ok(!blow(a, false).length && !blow(a, true).length && b.p.hp === 100, 'not through a wall');
  { const k = a.all('knife').at(-1); ok(!k.v && k.at?.length === 3 && Math.abs(k.at[2]) < 1.3 && k.bd?.length === 3, 'the pages hear where the wall stopped the blade', JSON.stringify(k)); }
});
fight({}, (enter, g) => {
  const a = enter('me', 0, 0), b = enter('foe', 0, -1.3, Math.PI); calm(a, b);
  b.p.ride = { id: 77, kind: 'car_e39', x: 0, z: -1.3, y: 0, yaw: 0, pitch: 0, roll: 0, v: 0, driver: 0, riders: [b.p.id] }; ok(!blow(a, false).length, 'not into a closed car'); b.p.ride = null;
});
console.log('the lag:');
fight({}, enter => {
  const a = enter('me', 0, 0), b = enter('foe', 0, -1.3, Math.PI); calm(a, b); const seen = clock; b.p.shown.length = 0; b.p.shown.push([seen - 100, 0, 1.7, -1.3, 1.7, Math.PI, 0], [seen, 0, 1.7, -1.3, 1.7, Math.PI, 0], [seen + 60, 0, 1.7, -3.4, 1.7, Math.PI, 0]);
  a.p.rtt = 100; clock += 60; b.state({ z: -3.4 }); clock += 60; ok(blow(a, false, F, { at: seen }).length === 1, 'he is struck where he was drawn');
  clock += 1500; ok(!blow(a, false, F, { at: clock }).length, 'not where he was long ago');
});
console.log('each by its own numbers:');
KNIVES.forEach((K, i) => fight({}, enter => {
  const a = enter('me', 0, 0), b = enter('foe', 0, -1.3, Math.PI); if (i) a.msg({ t: 'swap', w: W_KNIFE + i, slot: 0 }); a.state({ w: W_KNIFE + i }); calm(a, b);
  const s = blow(a, false)[0]?.dmg; b.p.hp = 100; clock += K.slash.gapMs; const t = blow(a, true)[0]?.dmg; b.p.hp = 1; clock += K.stab.gapMs; blow(a, false);
  ok(s === K.slash.dmg && t === K.stab.dmg && b.all('kill').at(-1)?.w === W_KNIFE + i && a.all('knife').at(-1)?.w === W_KNIFE + i, `${K.name}: ${s} and ${t}, the kill feed names it`, JSON.stringify([s, t, b.all('kill').at(-1)]));
}));
console.log('a weapon like the others:');
fight({}, enter => {
  const a = enter('me', 0, 0), b = enter('foe', 0, -1.3, Math.PI); calm(a, b);
  a.msg({ t: 'knife', w: W_KNIFE + 1, k: 0, aim: F }); a.msg({ t: 'knife', w: 3, k: 0, aim: F }); a.msg({ t: 'knife', k: 0, aim: F }); ok(b.p.hp === 100, 'a knife left in the pack, a pistol or none strikes nobody');
  a.msg({ t: 'swap', w: W_KNIFE + 1, slot: 0 }); ok(a.p.loadout[0] === W_KNIFE + 1 && a.p.pack.includes(W_KNIFE) && !a.p.pack.includes(W_KNIFE + 1), 'another knife changes places with it');
  const mag = JSON.stringify([a.p.mag, a.p.reserve]); a.state({ w: W_KNIFE + 1 }); a.msg({ t: 'shoot', w: W_KNIFE + 1, rays: [F], aim: F }); a.msg({ t: 'reload', w: W_KNIFE + 1 }); a.msg({ t: 'reload' }); ok(JSON.stringify([a.p.mag, a.p.reserve]) === mag && !a.p.reloadDone && b.p.hp === 100, 'it neither fires nor reloads');
  a.p.pack[a.p.pack.indexOf(null)] = 'sight'; a.msg({ t: 'attach', w: W_KNIFE + 1, kind: 'sight' }); a.msg({ t: 'attach', kind: 'sight' }); ok(a.p.pack.includes('sight') && a.p.attach.length === WEAPONS.length && !a.p.attach.some(Boolean), 'and wears no sight');
});
fight({}, enter => {
  const a = enter('me', 0, 0), b = enter('foe', 0, -30, Math.PI); calm(a, b); const mag = a.p.mag[3], shoot = () => a.msg({ t: 'shoot', w: 3, rays: [F], aim: F });
  blow(a, false); shoot(); ok(a.p.mag[3] === mag, 'no shot in the same moment as a blow'); clock += KNIFE.lockMs + 10; shoot(); ok(a.p.mag[3] === mag - 1, 'then the gun fires');
  a.state({ w: 3 }); a.msg({ t: 'reload', w: 3 }); ok(a.p.reloadDone > clock, 'a reload runs'); a.state({ w: W_KNIFE }); ok(!a.p.reloadDone, 'the knife in the hand breaks it off'); clock += WEAPONS[3].gapMs + 5000; a.state({ w: 3 }); ok(a.p.mag[3] === mag - 1, 'and no rounds came');
  ok(a.p.flags === 0 && (a.state({ f: 255 }), a.p.flags === F_LIGHT) && (a.state({ f: 'x' }), a.p.flags === 0), 'only the known flags are taken');
});
{
  const st = createStash({ now: () => clock }), k = 'g' + (W_KNIFE + 2); st.earn('me', 1000);
  ok(st.buy('me', k).ok && st.view('me').coins === ECON.start.coins + 1000 - ECON.price[k] && KNIVES.every((K, i) => ECON.price['g' + (W_KNIFE + i)] > 0), 'the shop sells each');
  const kit = cleanKit({ guns: [5, W_KNIFE + 2], attach: [null, 'sight'], pack: [k, 'g99', 'g' + W_KNIFE] }); ok(kit.guns[1] === W_KNIFE + 2 && !kit.attach[1] && kit.pack.join() === 'g' + W_KNIFE, 'the kit takes it to a slot, once, without a sight', JSON.stringify(kit));
  st.setKit('me', kit); st.view('me');
  fight({ stash: st }, (enter, g) => {
    const a = enter('me', 0, 0), b = enter('foe', 0, -30, Math.PI); ok(a.p.loadout.join() === '5,' + (W_KNIFE + 2) && !a.p.issued[k] && !b.p.loadout.concat(b.p.pack).some(w => w >= W_KNIFE), 'it is brought to the fight, his own; the free kit has none', JSON.stringify([a.p.loadout, b.p.loadout]));
    a.state({ w: W_KNIFE + 2 }); calm(a, b); g.hurt(b.p, a.p, 500, 0, 0, [0, 1.7, -30]); const bag = b.all('bag').find(m => m.gun === W_KNIFE + 2); ok(bag && !bag.lent, 'it falls out of the hand of the dead', JSON.stringify(b.all('bag')));
    clock += ECON.gunFallMs; b.p.x = bag.x; b.p.z = bag.z; g.stepBags(); ok(b.p.pack.includes(W_KNIFE + 2) && !b.p.issued[k], 'and goes to who picks it up');
  });
  const got = Array.from({ length: 4000 }, () => lootWeapon('gun')); ok(KNIVES.every((K, i) => got.includes(W_KNIFE + i)) && got.filter(w => w < WEAPONS.length).length > 2800, 'the open buildings hold every one of them among the guns');
}
console.log('the flags:');
await new Promise(done => {
  const g = createGame({ world: flat(), area: { cx: 0, cz: 0 }, name: 'flags' }), msgs = [[], []], hs = msgs.map(l => g.attach({ send: m => l.push(JSON.parse(m)), close() {} })), say = (i, m) => hs[i].message(JSON.stringify(m));
  say(0, { t: 'join', name: 'a', x: 0, z: 0, yaw: 0 }); say(1, { t: 'join', name: 'b', x: 3, z: 0, yaw: 0 });
  say(0, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0, w: 0, f: F_LIGHT }); say(1, { t: 'state', x: 3, y: 1.7, z: 0, yaw: 0, pitch: 0, w: 0 });
  setTimeout(() => { const s = msgs[1].filter(m => m.t === 'snap').at(-1), row = i => s?.p.find(r => r[0] === hs[i].player.id); ok(row(0)?.[8] === F_LIGHT && row(1)?.length === 8, 'the snapshot tells of the light; who has neither costs nothing more', JSON.stringify(s?.p)); g.stop(); done(); }, 300);
});
{
  // a bot twenty-five metres off, a man standing still in the dark at the edge of its sight: how long until it is sure of him
  const time = f => { let sum = 0; for (let n = 0; n < 12; n++) fight({ light: 0.45 }, (enter, g) => {
    const a = enter('me', 0, 0); g.addBot?.('bot'); g.addBot?.('bot'); const bot = [...g.players.values()].find(p => p.bot); if (!bot) { sum = NaN; return; }
    for (const p of [...g.players.values()]) if (p.bot && p !== bot) g.players.delete(p.id);
    let t = 0; for (; t < 20 && !bot.bot.target; t += 0.05) { clock += 50; a.state({ f }); Object.assign(bot, { x: 12, z: -26, y: 1.7, yaw: Math.PI - 0.5, pitch: 0 }); bot.bot.goal = null; g.stepBots(0.05); } sum += t; }); return sum / 12; };
  fight({}, (enter, g) => {   // bots never take a knife; one put into the hands all the same must not stop the server
    const a = enter('me', 0, 0); g.addBot('bot'); const bot = [...g.players.values()].find(p => p.bot); let err = '';
    try { for (let t = 0; t < 6; t += 0.05) { clock += 50; a.state({}); Object.assign(bot, { x: 0, z: -9, y: 1.7, yaw: Math.PI, pitch: 0, hp: 100 }); if (t < 3) bot.wep = W_KNIFE + 1; g.stepBots(0.05); } } catch (e) { err = e.stack; }
    ok(!err && bot.wep < WEAPONS.length, 'a bot with a knife in its hands goes back to a gun', err + ' ' + bot.wep);
  });
  const dark = time(0), lit = time(F_LIGHT); ok(lit < dark * 0.75, `a bot notices a lit man in the dark sooner: ${lit.toFixed(1)} s against ${dark.toFixed(1)}`, `${lit} ${dark}`);
}
process.exit(fail ? 1 : 0);

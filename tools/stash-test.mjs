/* The stash tests, no browser needed: node tools/stash-test.mjs (npm test runs it).
   1. The book (server/stash.mjs): a new stash has the starting coins, things and kit; the kit is cleaned (distinct
      guns, a sight on a filled slot, the sight caps, the pack cells); the shop buys at the price and sells back at
      ECON.sell; take moves out of the stash what of the kit it holds and leaves the kit as it was; put and earn; save.
   2. The fight with the stash (server/game.mjs, opts.stash): the join takes the kit out of the stash over the free kit
      (the free gun fills the slot the kit leaves empty, the lent things are marked); leaving alive puts the own things
      back and never the lent ones; leaving right after a blow drops the backpack; a death drops the own things where
      the body fell, the killer earns coins, another player walks over the backpack and takes them — a gun he holds
      only lent becomes his own; the bag goes after ECON.bagMs; a bot a human killed may drop a little loot. The gun out
      of the hands of the fallen lies beside the backpack: a bot's and an own one for good, a lent one lent again.
   3. The rounds of each gun: the boxes 'a0'…'a8' are sold in the shop and ride in the pack of the kit; a reload short
      of rounds opens the boxes of its gun only; a crate on the map names its gun and goes into the pack as a box (the
      pack full — into the reserve of a gun at hand); the unopened boxes go back to the stash. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unpackLoot } from '../src/game/loot-list.mjs';
import { AMMO_BOX, ARMS, ECON, INV, ITEMS, ITEM_KEYS, PACK, RELOAD_MS, RESERVE, WEAPONS } from '../server/combat.mjs';
import { reloadMs } from '../server/gunplay.mjs';
import { cleanKit, createStash, kitCounts } from '../server/stash.mjs';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };

/* ---------- 1. the book ---------- */
console.log('the stash book:');
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpils-stash-')), file = path.join(dir, 'stash.json');
  const st = createStash({ file });
  const v = st.view('Тест');
  const before = st.view('Заказ');
  for (const n of [0, -1, 1.5, '2', null, Infinity]) {
    ok(st.buy('Заказ','med',n).error === 'bad-count' && st.sell('Заказ','med',n).error === 'bad-count', 'invalid quantity refused');
  }
  const order = 'transaction-123';
  ok(st.trade('Заказ','buy','med',1,order).ok, 'valid order accepted');
  st.save();
  const restored = createStash({file});
  ok(restored.trade('Заказ','buy','med',1,order).repeated && restored.view('Заказ').coins === before.coins-ECON.price.med, 'retry after restart charged once');
  ok(restored.trade('Заказ','sell','med',1,order).error === 'bad-order', 'order cannot change meaning');
  restored.setCoins('Заказ',{set:1e9});
  ok(restored.sell('Заказ','med',1).error === 'coin-limit' && restored.view('Заказ').items.med === before.items.med+1, 'full account keeps the item');
  ok(v.coins === ECON.start.coins && v.items.g5 === 1 && v.items.sight === 1 && v.items.med === 2, 'a new stash has the starting coins and things', JSON.stringify(v));
  ok(v.kit.guns[0] === 5 && v.kit.attach[0] === 'sight' && v.kit.pack.join() === 'med,med' && !Object.keys(v.short).length, 'and the starting kit, filled from the stash', JSON.stringify(v.kit));
  ok(st.view('тест').coins === v.coins, 'the stash is the account\'s whatever the case of the nick');
  ok(v.items.car_vaz2107 === 1 && v.kit.car === 'car_vaz2107' && st.car('Тест') === 'car_vaz2107', 'a new stash has a «семёрка» in the garage, chosen for the fight', JSON.stringify(v.kit));
  // the kit is cleaned
  const k = cleanKit({ guns: [2, 2], attach: ['optic', 'sight'], pack: ['g2', 'g0', 'g0', 'sight', 'sight', 'sight', 'med', 'junk', 5] });
  ok(k.guns.join() === '2,' && k.attach[0] === 'optic' && k.attach[1] === null, 'the kit keeps distinct guns and sights on the filled slots', JSON.stringify(k));
  ok(k.pack.join() === 'g0,sight,sight,med', 'the pack drops a gun of the slots, a repeated gun, the sights over the cap and the unknown keys', k.pack.join());
  ok(cleanKit({ pack: Array(40).fill('med') }).pack.length === INV.packSlots, 'the pack fits its cells');
  ok(JSON.stringify(kitCounts(k)) === JSON.stringify({ g2: 1, optic: 1, g0: 1, sight: 2, med: 1 }), 'the kit counts its things', JSON.stringify(kitCounts(k)));
  const k2 = cleanKit({ guns: [5, 6], attach: ['mro', 'sight'], pack: ['mro', 'mro', 'sight'] });
  ok(k2.attach.join() === 'mro,sight' && k2.pack.join() === 'mro,sight', 'the two red dots are kinds of their own, two of each', JSON.stringify(k2));
  ok(ITEM_KEYS.includes('mro') && ITEMS.mro && ECON.price.mro === ECON.price.sight, 'the MRO is sold at the price of the 510C');
  // the shop
  ok(st.buy('Тест', 'optic').ok && st.view('Тест').coins === ECON.start.coins - ECON.price.optic && st.view('Тест').items.optic === 1, 'buying takes the price and adds the thing');
  ok(st.buy('Тест', 'g4', 5).error === 'coins', 'buying past the coins is refused');
  ok(st.buy('Тест', 'rocket').error === 'bad-item', 'an unknown thing is not sold');
  const c0 = st.view('Тест').coins;
  ok(st.sell('Тест', 'optic').ok && st.view('Тест').coins === c0 + Math.floor(ECON.price.optic * ECON.sell) && !st.view('Тест').items.optic, 'selling gives back the share of the price');
  ok(st.sell('Тест', 'optic').error === 'none', 'a thing the stash has not cannot be sold');
  // the garage
  st.earn('Гараж', 10000);
  ok(st.buy('Гараж', 'car_uaz469').ok && st.view('Гараж').items.car_uaz469 === 1, 'a car is bought into the garage');
  ok(st.buy('Гараж', 'car_uaz469').error === 'have', 'the garage keeps one car of a model');
  ok(st.setKit('Гараж', { ...st.view('Гараж').kit, car: 'car_uaz469' }).ok && st.car('Гараж') === 'car_uaz469', 'the kit takes the chosen car to the fight');
  ok(cleanKit({ car: 'car_tank' }).car === null && cleanKit({ car: 'car_gaz24' }).car === 'car_gaz24', 'the kit keeps only a known car');
  st.setKit('Гараж', { car: 'car_gaz24' });
  ok(st.view('Гараж').short.car_gaz24 === 1 && st.car('Гараж') === null, 'a car the garage has not is short and goes to no fight');
  st.setKit('Гараж', { car: 'car_uaz469' }); st.take('Гараж');
  ok(st.view('Гараж').items.car_uaz469 === 1 && st.car('Гараж') === 'car_uaz469', 'the join leaves the car in the garage');
  ok(JSON.stringify(st.put('Гараж', { car_gaz24: 1 })) === '{}', 'the fight cannot put a car into the garage');
  const c1 = st.view('Гараж').coins;
  ok(st.sell('Гараж', 'car_uaz469').ok && st.view('Гараж').coins === c1 + Math.floor(ECON.price.car_uaz469 * ECON.sell) && st.view('Гараж').kit.car === null, 'a sold car leaves the garage and the kit');
  // the kit and the take
  ok(st.setKit('Тест', { guns: [5, 3], attach: ['sight', 'optic'], pack: ['med', 'med', 'med', 'nade'] }).ok, 'the kit is set');
  const v2 = st.view('Тест');
  ok(v2.short.g3 === 1 && v2.short.optic === 1 && v2.short.med === 1 && v2.short.nade === 1, 'the view says what the stash lacks for the kit', JSON.stringify(v2.short));
  const got = st.take('Тест'), v3 = st.view('Тест');
  ok(got.guns.join() === '5,' && got.attach[0] === 'sight' && got.attach[1] === null && got.pack.join() === 'med,med', 'take moves out what of the kit the stash holds', JSON.stringify(got));
  ok(!v3.items.g5 && !v3.items.sight && !v3.items.med && v3.kit.guns.join() === '5,3', 'the things leave the stash, the kit stays as it was', JSON.stringify(v3));
  ok(JSON.stringify(st.put('Тест', { g5: 1, sight: 1, med: 3, rocket: 4 })) === JSON.stringify({ g5: 1, sight: 1, med: 3 }), 'put stores the known things back');
  ok(st.earn('Тест', 25) === v3.coins + 25, 'earn adds the coins');
  st.save();
  const again = createStash({ file });
  ok(again.view('Тест').coins === v3.coins + 25 && again.view('Тест').items.med === 3, 'the stash is kept in its file');
  ok(again.remove('Тест') && again.view('Тест').coins === ECON.start.coins, 'a removed stash starts anew');
  fs.rmSync(dir, { recursive: true, force: true });
}

/* ---------- 2. the fight with the stash ---------- */
function flatWorld() {
  const buildingAt = () => null, ground = () => 0;
  return { ...makePhysics(buildingAt, ground, null), ground, buildingAt, walkable: () => true };
}
function conn() {
  const msgs = [];
  return { msgs, send: m => msgs.push(JSON.parse(m)), close() {}, last: t => [...msgs].reverse().find(m => m.t === t), all: t => msgs.filter(m => m.t === t) };
}
const msg = (c, m) => c.handle.message(JSON.stringify(m));
const seat = (g, c) => { c.handle = g.attach(c); return c; };
// the accounts of the test: the key is the nick padded to 32 hex
const keyOf = n => Buffer.from(n).toString('hex').padEnd(32, '0').slice(0, 32);
const accounts = { byKey: k => { for (const n of ['Анна', 'Борис', 'Вера']) if (keyOf(n) === k) return { name: n }; return null; } };

console.log('the fight with the stash:');
{
  let clock = 1e6;
  const st = createStash({});
  st.earn('Анна', 5000); st.buy('Анна', 'g6'); st.buy('Анна', 'optic'); st.buy('Анна', 'nade');
  st.setKit('Анна', { guns: [6, null], attach: ['optic', null], pack: ['med', 'med', 'nade'], car: 'car_vaz2107' });
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'stash', accounts, stash: st });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Анна', key: keyOf('Анна'), x: 0, z: 0, yaw: 0 });
  const p = A.handle.player;
  ok(p.loadout.join() === '6,3' && p.attach[6] === 'optic', 'the join puts the kit on: the SCAR-L with the optic in the first slot', p.loadout.join());
  ok(p.issued.g3 === 1 && !p.issued.g6 && !p.issued.g0, 'the free pistol fills the empty slot and is lent; the rifle the kit pushed out is gone', JSON.stringify(p.issued));
  ok(p.pack.filter(x => x !== null).length === 1 && p.meds === 2 && p.nades === 2, 'with the stash the pack carries only the kit (the stored grenade waits, the belt holds the lent ones)', JSON.stringify(p.pack) + ' ' + p.meds);
  ok(!st.view('Анна').items.g6 && !st.view('Анна').items.optic && !st.view('Анна').items.med, 'the kit left the stash', JSON.stringify(st.view('Анна').items));
  ok(A.last('spawn').issued && A.last('spawn').issued.g3 === 1, 'the spawn message marks the lent things');
  ok(p.car === 'car_vaz2107' && A.last('hello').car === 'car_vaz2107' && st.view('Анна').items.car_vaz2107 === 1, 'the car of the kit goes to the fight with the player and stays in the garage');
  // a grenade thrown is a lent one first
  clock += 3000;
  msg(A, { t: 'throw', dx: 0, dy: 0.3, dz: -1 });
  ok(p.issued.nade === 1 && p.nades === 2 && !p.pack.includes('nade'), 'a thrown grenade is a lent one; the own one refills the belt', JSON.stringify(p.issued));
  // leaving alive: the own things go back, the lent ones do not
  A.handle.close();
  const v = st.view('Анна');
  ok(v.items.g6 === 1 && v.items.optic === 1 && v.items.med === 2 && v.items.nade === 1 && !v.items.g3 && !v.items.smoke, 'leaving alive puts the own things back into the stash, never the lent ones', JSON.stringify(v.items));
  ok(g.bags.size === 0, 'no backpack is left behind');
  // join again: the same kit comes back out of the stash
  const A2 = seat(g, conn());
  msg(A2, { t: 'join', name: 'Анна', key: keyOf('Анна'), x: 0, z: 0, yaw: 0 });
  const p2 = A2.handle.player;
  ok(p2.loadout[0] === 6 && p2.attach[6] === 'optic', 'the next join takes the same kit again');
  // a blow, then leaving at once: the backpack drops as a death would
  const B = seat(g, conn());
  msg(B, { t: 'join', name: 'Борис', key: keyOf('Борис'), x: 5, z: 0, yaw: 0 });
  const q = B.handle.player;
  clock += 3000;
  msg(A2, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 }); msg(B, { t: 'state', x: 5, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  q.protectUntil = 0; p2.protectUntil = 0;
  // B shoots A2 once with his pistol
  msg(B, { t: 'shoot', w: 3, rays: [[-1, 0, 0]] }); clock += 100; g.stepBullets();
  ok(p2.hp < 100 && p2.hurtAt > 0, 'the pistol hurts', String(p2.hp));
  A2.handle.close();
  const bag = [...g.bags.values()][0];
  const pack = [...g.bags.values()].find(b => b.gun == null);
  ok(bag && bag.gun === 6 && bag.items.g6 === 1 && !bag.lent && pack && pack.items.optic === 1 && !pack.items.g6 && pack.name === 'Анна', 'leaving right after a blow drops the gun in hand and the backpack', JSON.stringify([...g.bags.values()]));
  ok(!st.view('Анна').items.g6, 'and nothing goes back into the stash');
  // Борис walks over it: the SCAR-L and the optic are his now
  q.x = bag.x; q.z = bag.z; g.stepBags();
  ok(!q.pack.includes(6) && g.bags.has(bag.id), 'the gun is nobody\'s while it falls');
  clock += ECON.gunFallMs; g.stepBags();
  ok(q.pack.includes(6) && q.pack.includes('optic') && !g.bags.size, 'another player takes the backpack by walking over it', JSON.stringify(q.pack));
  ok(B.all('bagTook').some(m => m.gun === 6 && m.items.g6 === 1 && m.name === 'Анна'), 'the pickup tells him what and whose');
  B.handle.close();
  ok(st.view('Борис').items.g6 === 1 && st.view('Борис').items.optic === 1, 'he leaves alive: the trophies are in his stash', JSON.stringify(st.view('Борис').items));
  g.stop();
}

console.log('the kill, the coins and the bot loot:');
{
  let clock = 1e6;
  const st = createStash({});
  st.setKit('Вера', { guns: [5, null], attach: ['sight', null], pack: [] });
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'coins', accounts, stash: st });
  const V = seat(g, conn()), A = seat(g, conn());
  msg(V, { t: 'join', name: 'Вера', key: keyOf('Вера'), x: 0, z: 0, yaw: 0 });
  msg(A, { t: 'join', name: 'Анна', key: keyOf('Анна'), x: 3, z: 0, yaw: 0 });
  const v = V.handle.player, a = A.handle.player;
  clock += 3000;
  msg(V, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 }); msg(A, { t: 'state', x: 3, y: 1.7, z: 0, yaw: 0, pitch: 0 });
  v.protectUntil = a.protectUntil = 0;
  const coins0 = st.view('Анна').coins;
  for (let k = 0; k < 12 && v.alive; k++) { msg(A, { t: 'shoot', w: 3, rays: [[-1, 0, 0]] }); clock += 200; g.stepBullets(); }
  ok(!v.alive, 'Вера falls', String(v.hp));
  const got = st.view('Анна').coins - coins0;
  ok(got === ECON.kill || got === ECON.kill + ECON.head, 'the killer earns the coins of a kill', String(got));
  ok(A.last('coins') && A.last('coins').why === 'kill' && A.last('coins').coins === st.view('Анна').coins, 'the page hears the new balance');
  const bag = [...g.bags.values()].find(b => b.own === v.id && b.gun == null), arm = [...g.bags.values()].find(b => b.own === v.id && b.gun != null);
  ok(bag && bag.items.sight === 1 && !bag.items.g5 && !bag.items.g3, 'her backpack holds the kit, not the lent pistol', JSON.stringify(bag && bag.items));
  ok(arm && arm.gun === 5 && arm.items.g5 === 1 && !arm.lent && A.all('bag').some(m => m.gun === 5), 'the M4A1 out of her hands lies by itself, everybody hears of it', JSON.stringify(arm));
  clock += ECON.gunFallMs;
  // Анна came with the starting kit — her own M4A1: a gun she already owns stays in the bag
  const before = a.pack.slice();
  a.x = bag.x; a.z = bag.z; g.stepBags();
  ok(a.pack.includes('sight'), 'the sight is taken', JSON.stringify(a.pack));
  ok(arm.items.g5 === 1 && g.bags.size === 1 && g.bags.has(arm.id), 'a gun she already owns stays on the ground', JSON.stringify(arm.items) + ' ' + JSON.stringify(before));
  // the bag goes after ECON.bagMs
  clock += ECON.bagMs + 1; g.stepBags();
  ok(g.bags.size === 0 && A.last('bagEnd'), 'the gun of a player is gone after the time of a backpack');
  // a gun held only lent is made the own one by a bag that has it
  const b2 = { id: 999, x: a.x, y: 0, z: a.z, own: 0, name: 'x', items: { g3: 1 }, until: clock + 1000 };
  ok(a.issued.g3 === 1, 'the free pistol is lent');
  g.bags.set(999, b2); g.stepBags();
  ok(!a.issued.g3 && !g.bags.size, 'a pistol from a backpack makes the lent one her own');
  // a bot a human killed may drop loot; the chances are rolled, so roll many
  const r0 = Math.random; let seq = 0; Math.random = () => (seq++ % 2 ? 0.001 : 0.002);   // every chance passes
  const bot = g.addBot('easy'); bot.protectUntil = 0; bot.x = a.x - 3; bot.z = a.z; bot.y = 1.7; bot.hist.length = 0; bot.bot.target = 0;
  for (let k = 0; k < 20 && bot.alive; k++) { msg(A, { t: 'state', x: a.x, y: 1.7, z: a.z, yaw: 0, pitch: 0 }); msg(A, { t: 'shoot', w: 3, rays: [[-1, 0, 0]] }); clock += 200; g.stepBullets(); bot.x = a.x - 3; bot.z = a.z; }
  Math.random = r0;
  const bb = [...g.bags.values()].find(b => b.own === bot.id && b.gun == null), bg = [...g.bags.values()].find(b => b.own === bot.id && b.gun != null);
  ok(!bot.alive && bb && bb.items.med >= 1 && bb.items.optic >= 1, 'a bot a human killed drops a little loot', JSON.stringify(bb && bb.items));
  ok(bb && !Object.keys(bb.items).some(k => /^g\d$/.test(k)) && bg && bg.gun === bot.wep && !bg.lent, 'the gun it held lies beside the backpack, its other lent guns stay with it', JSON.stringify([bb && bb.items, bg]));
  ok(bb && Object.keys(bb.items).some(k => k === 'a' + bot.wep), 'and a box of rounds for the gun it held', JSON.stringify(bb && bb.items) + ' wep ' + bot.wep);
  ok(A.last('coins').why === 'kill', 'a bot kill earns coins too');
  g.bags.clear();
  // what falls out of whose hands: every case ends with the guns on the ground
  const down = (who, wep, by, prep) => { who.alive = true; who.hp = 1; who.protectUntil = 0; who.wep = wep; prep && prep(); g.hurt(by, who, 50, 0, 0, [who.x + 1, who.y, who.z]); const l = [...g.bags.values()].filter(b => b.gun != null); g.bags.clear(); return l; };
  ok(down(bot, 2, a)[0]?.gun === 2, 'a sniper of the bots drops the SVD');
  const other = g.addBot('easy');
  ok(!down(bot, 2, other).length, 'a bot shot by a bot drops nothing');
  bot.bot.role = 6; ok(down(bot, 8, a)[0]?.gun === 6, 'the launcher of a bot does not fall: its favourite gun does');
  ok(!down(bot, 2, a, () => { bot.musket = true; }).length, 'nor does the musket of the guard'); bot.musket = false;
  // a bot does not pick a gun up, a player does; the pack full, it stays
  const lay = o => { const b = { id: 5000 + g.bags.size, x: a.x, y: a.y - a.eye, z: a.z, own: 0, name: 'x', items: { ['g' + o.gun]: 1 }, from: 0, until: clock + 1000, ...o }; g.bags.set(b.id, b); return b; };
  a.alive = true; a.pack = a.pack.map(k => (typeof k === 'number' ? null : k)); other.x = a.x + 0.1; other.z = a.z; other.y = a.y; a.x += 50;
  lay({ gun: 2, x: other.x }); g.stepBags(); ok(g.bags.size === 1, 'a bot walks past a gun'); g.bags.clear(); a.x -= 50;
  const keep = a.pack; a.pack = keep.map(k => k ?? 'med'); lay({ gun: 2 }); g.stepBags(); ok(g.bags.size === 1, 'the pack full, the gun stays'); a.pack = keep;
  g.stepBags(); ok(a.pack.includes(2) && !a.issued.g2 && !g.bags.size, 'the gun of a bot is his own');
  // a gun lent to a player stays lent in the next hands
  ok(a.loadout.includes(3), 'the pistol is in hand'); const lentDrop = down(v, 0, a, () => { v.loadout = [0, 3]; v.issued = { g0: 1, g3: 1 }; })[0];
  ok(lentDrop && lentDrop.gun === 0 && lentDrop.lent === 1, 'the lent rifle of a player falls as a lent one', JSON.stringify(lentDrop));
  a.loadout = [5, 3]; a.pack = a.pack.map(k => (k === 0 ? null : k)); delete a.issued.g0;
  lay({ gun: 0, lent: 1 }); g.stepBags(); ok(a.pack.includes(0) && a.issued.g0 === 1 && A.last('bagTook').lent === 1, 'he takes it for the fight only', JSON.stringify(a.issued));
  lay({ gun: 0, lent: 1 }); g.stepBags(); ok(a.issued.g0 === 1 && g.bags.size === 1, 'a second lent one does not make it his'); g.bags.clear();
  lay({ gun: 0 }); g.stepBags(); ok(!a.issued.g0 && A.last('bagTook').had === 1, 'the rifle of a bot does');
  // the field keeps ECON.gunMax of the bots' guns, and they do not push out what a player lost
  const mine = down(v, 5, a, () => { v.loadout = [5, 3]; v.issued = { g3: 1 }; })[0]; g.bags.set(mine.id, mine); a.x += 90;
  for (let k = 0; k < ECON.gunMax + 5; k++) { bot.alive = true; bot.hp = 1; bot.wep = 0; g.hurt(a, bot, 50, 0, 0, [0, 1, 0]); }
  ok([...g.bags.values()].filter(b => b.spare).length === ECON.gunMax && g.bags.has(mine.id), 'the oldest guns of the bots go first', String(g.bags.size));
  clock += ECON.gunMs + 1; g.stepBags(); ok(![...g.bags.values()].some(b => b.spare) && g.bags.has(mine.id), 'they lie for a shorter time than his own gun');
  g.stop();
}

console.log('the rounds of each gun:');
{
  let clock = 1e6;
  const st = createStash({});
  ok(WEAPONS.every((w, i) => ITEM_KEYS.includes('a' + i) && ECON.price['a' + i] > 0 && AMMO_BOX[i] > 0), 'every gun has its box of rounds in the shop');
  st.earn('Анна', 1000);
  const c0 = st.view('Анна').coins;
  ok(st.buy('Анна', 'a5', 3).ok && st.buy('Анна', 'a3').ok && st.view('Анна').items.a5 === 3 && st.view('Анна').coins === c0 - 3 * ECON.price.a5 - ECON.price.a3, 'the boxes are bought at their price');
  ok(st.sell('Анна', 'a5').ok && st.view('Анна').items.a5 === 2, 'and sold back');
  ok(cleanKit({ guns: [5, null], pack: ['a5', 'a5', 'a3', 'a9', 'ammo'] }).pack.join() === 'a5,a5,a3', 'the kit takes the boxes of the guns into the pack, nothing else');
  st.setKit('Анна', { guns: [5, null], attach: [null, null], pack: ['a5', 'a5', 'a3'] });
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'ammo', accounts, stash: st });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Анна', key: keyOf('Анна'), x: 0, z: 0, yaw: 0 });
  const p = A.handle.player, boxes = k => p.pack.filter(x => x === k).length;
  ok(boxes('a5') === 2 && boxes('a3') === 1 && p.reserve[5] === RESERVE[5], 'the boxes of the kit ride in the pack; the free reserve is lent as before', JSON.stringify(p.pack));
  clock += 3000;
  msg(A, { t: 'state', x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0, w: 5 });
  // the M4A1 dry: the reload opens one of its boxes, the pistol's box stays
  p.mag[5] = 0; p.reserve[5] = 0;
  msg(A, { t: 'reload', w: 5 });
  ok(boxes('a5') === 1 && boxes('a3') === 1 && p.reserve[5] === AMMO_BOX[5], 'a dry reload opens one box of its own gun', p.reserve[5] + ' ' + JSON.stringify(p.pack));
  ok(A.last('inv') && A.last('inv').reserve[5] === AMMO_BOX[5] && A.last('inv').pack.filter(x => x === 'a5').length === 1, 'the page hears the opened box');
  clock += reloadMs(5, 0) + 50; g.stepItems();
  ok(p.mag[5] === WEAPONS[5].mag && p.reserve[5] === AMMO_BOX[5] - WEAPONS[5].mag, 'the magazine fills from the opened box', p.mag[5] + ' / ' + p.reserve[5]);
  // a reload with rounds enough in the reserve opens nothing
  p.mag[5] = 20; msg(A, { t: 'reload', w: 5 });
  ok(boxes('a5') === 1, 'a reload the reserve covers leaves the boxes shut');
  clock += RELOAD_MS[5] + 50; g.stepItems();
  // a crate on the map: a box of its gun into the pack
  const crate = [...g.items.values()].find(i => i.kind === 'ammo');
  ok(crate && Number.isInteger(crate.w) && crate.w >= 0 && crate.w < WEAPONS.length, 'a crate on the map names its gun', JSON.stringify(crate));
  crate.w = 3; crate.x = p.x; crate.z = p.z; crate.active = true; g.stepItems();
  ok(boxes('a3') === 2 && !crate.active, 'the crate goes into the pack as a box of its gun', JSON.stringify(p.pack));
  const took = A.last('took');
  ok(took && took.kind === 'ammo' && took.w === 3 && took.where === 'pack', 'everybody hears which gun\'s crate was taken', JSON.stringify(took));
  // the pack full: a crate of a gun at hand goes straight into its reserve, of a gun not carried it stays
  const free = p.pack.map((x, i) => (x === null ? i : -1)).filter(i => i >= 0);
  for (const i of free) p.pack[i] = 'med';
  const r5 = p.reserve[5];
  clock += ECON.bagMs; crate.w = 5; crate.active = true; g.stepItems();
  ok(!crate.active && p.reserve[5] === r5 + AMMO_BOX[5], 'the pack full, a crate of a gun at hand fills its reserve', r5 + ' -> ' + p.reserve[5]);
  crate.w = 2; crate.active = true; g.stepItems();
  ok(crate.active, 'the pack full, a crate of a gun not carried stays on the map');
  for (const i of free) p.pack[i] = null;
  // leaving alive: the unopened boxes go back to the stash
  A.handle.close();
  const v = st.view('Анна').items;
  ok(v.a5 === 1 && v.a3 === 2, 'the unopened boxes go back to the stash', JSON.stringify(v));
  g.stop();
}

console.log('a gun upstairs:');
{
  let clock = 1e6;
  const st = createStash({}), world = flatWorld();
  const wall = x => x > 0.4 && x < 0.8 ? { top: 10 } : null;
  world.freePath = makePhysics(wall, world.ground).freePath;
  const g = createGame({ world, now: () => clock, accounts, stash: st, itemCount: 0 });
  g.stop();
  const gun = { id: 1, kind: 'gun', w: 6, x: 0, z: 0, rise: 3, y: 3, active: true };
  g.items.set(gun.id, gun);
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Анна', key: keyOf('Анна'), x: 0, z: 0, yaw: 0 });
  const p = A.handle.player;
  const told = unpackLoot(A.last('hello').loot)[0];
  ok(told.rise === 3 && told.w === 6 && told.kind === 'gun', 'the client knows the floor and the weapon model');
  g.stepItems();
  ok(gun.active, 'a player directly below cannot take the weapon');
  p.y = 4.7; p.x = 1; g.stepItems();
  ok(gun.active, 'nor can a player within reach behind a wall');
  p.x = 0; const pack = p.pack; p.pack = Array(INV.packSlots).fill('med'); g.stepItems();
  ok(gun.active, 'a full backpack leaves the gun on its spot');
  p.pack = pack; g.stepItems();
  ok(!gun.active && p.pack.includes(6) && A.last('took').where === 'pack' && A.last('took').w === 6, 'a free cell takes the SCAR-L and the pickup tells the player');
  const B = seat(g, conn());
  msg(B, { t: 'join', name: 'Борис', key: keyOf('Борис'), x: 0, z: 0, yaw: 0 });
  ok(!unpackLoot(B.last('hello').loot).length, 'a late joiner sees no gun during the cooldown');
  clock += ITEMS.gun.respawnMs - 1; g.stepItems();
  ok(!gun.active, 'the gun waits out its longer timer');
  clock++; g.stepItems();
  ok(gun.active && B.last('item').w === gun.w && B.last('item').rise === 3, 'the returning gun names its model and floor');
  gun.w = 6; g.stepItems();
  ok(gun.active && p.pack.filter(k => k === 6).length === 1, 'a duplicate stays for somebody else');
  A.handle.close(); B.handle.close();
  ok(st.view('Анна').items.g6 === 1, 'the found weapon goes to the stash on a live exit');
}

console.log('without the stash (the training):');
{
  let clock = 1e6;
  const g = createGame({ world: flatWorld(), area: { cx: 0, cz: 0 }, now: () => clock, name: 'train' });
  const A = seat(g, conn());
  msg(A, { t: 'join', name: 'Ученик', x: 0, z: 0, yaw: 0 });
  const p = A.handle.player;
  ok(p.loadout.join() === '0,3' && p.pack.filter(w => typeof w === 'number').length === PACK.filter(w => w != null).length && Object.keys(p.issued).filter(k => /^g/.test(k)).length === ARMS.length, 'the full free kit of every gun and knife, all lent', JSON.stringify(p.issued));
  A.handle.close();
  ok(g.bags.size === 0 && !A.last('coins'), 'leaving banks nothing and earns nothing');
  g.stop();
}

console.log((fail ? fail + ' FAILED, ' : 'all ') + pass + (fail ? ' passed' : ' tests passed'));
process.exit(fail ? 1 : 0);

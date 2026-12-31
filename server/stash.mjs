/* The stash of an account (ECON in combat.mjs): the coins, the things owned between the fights and the kit the player
   put together in the lobby. Kept in a file (server/data/stash.json by default, STASH=<file> in the environment,
   STASH=off disables the stash — the fights then lend everybody the full free kit as before). One stash per account,
   by its nick in lower case; one book for all the servers of the process (server/index.mjs).
   The kit is a template, not a reservation: { guns: [w|null, w|null], attach: [kind|null, kind|null], pack: [key…] }.
   It stays as it was set, and the join takes out of the stash what of it the stash still holds (take); what the fight
   gives back (put) lands in the stash, so the same kit is ready for the next join. The page reads and changes the
   stash through POST /stash (index.mjs): get, kit, buy, sell.
   The garage (CARS of combat.mjs) is a part of it: the cars are keys of the same stash, at most one of each, bought and
   sold in the same shop; kit.car names the car for the fight, and the join only reads it (car) — a car never leaves the
   garage and is never lost with the bag. */
import fs from 'node:fs';
import path from 'node:path';
import { ECON, STASH_KEYS, cleanKit, isCarKey, kitCounts } from './combat.mjs';

const KEYS = new Set(STASH_KEYS);
const maxOf = k => (isCarKey(k) ? 1 : ECON.itemMax);   // the garage keeps one car of each model
const validCount = n => Number.isSafeInteger(n) && n > 0 && n <= ECON.itemMax;
export const COIN_MAX = 1e9;   // the most coins a stash holds: the admin panel credits up to it
export { cleanKit, kitCounts };   // the shared rules of the kit live in combat.mjs: the page cleans and counts by the same code

export function createStash({ file, now = Date.now } = {}) {
  let data = { v: 1, users: {} }, dirty = false;
  if (file) { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (j && j.users) data = j; } catch (e) { /* no file yet, or a broken one: start empty */ } }
  data.users = Object.assign(Object.create(null), data.users);
  const lower = s => String(s || '').toLowerCase();
  // the stash of an account, made with the starting coins, things and kit on its first use
  function rec(name) {
    const k = lower(name); if (!k) return null;
    let u = data.users[k];
    if (!u) { u = data.users[k] = { name: String(name), coins: ECON.start.coins, items: { ...ECON.start.items }, kit: cleanKit(ECON.start.kit), created: now(), seen: now() }; dirty = true; }
    if (!u.items || typeof u.items !== 'object') u.items = {};
    u.kit = cleanKit(u.kit);
    return u;
  }
  const count = (u, k) => Math.max(0, u.items[k] | 0);
  function addItem(u, k, n) {
    if (!KEYS.has(k) || !(n > 0)) return 0;
    const was = count(u, k), now = Math.min(maxOf(k), was + n);
    if (now > 0) u.items[k] = now; else delete u.items[k];
    return now - was;
  }
  function takeItem(u, k, n) { const have = count(u, k), got = Math.min(have, n); if (have - got > 0) u.items[k] = have - got; else delete u.items[k]; return got; }

  // what the page shows: the coins, the things, the kit, and how much of the kit the stash can fill now
  function view(name) {
    const u = rec(name); if (!u) return null;
    const need = kitCounts(u.kit), short = {};
    for (const [k, n] of Object.entries(need)) if (count(u, k) < n) short[k] = n - count(u, k);
    if (u.kit.car && !count(u, u.kit.car)) short[u.kit.car] = 1;
    return { name: u.name, coins: u.coins, items: { ...u.items }, kit: u.kit, short };
  }
  function setKit(name, kit) { const u = rec(name); if (!u) return { error: 'no-user' }; u.kit = cleanKit(kit); u.seen = now(); dirty = true; return { ok: true }; }
  // Keep the receipt and balance in the same atomic snapshot. A retry of the
  // same order returns its original result, with today's balance from view().
  function trade(name, op, key, n = 1, order, unitPrice) {
    if (op !== 'buy' && op !== 'sell') return { error: 'bad-request' };
    if (typeof order !== 'string' || !/^[a-zA-Z0-9-]{12,64}$/.test(order)) return { error: 'bad-order' };
    const u = rec(name); if (!u) return { error: 'no-user' };
    const prior = u.receipts?.find(r => r.order === order);
    if (prior) return prior.op === op && prior.key === key && prior.n === n ? { ...prior.result, repeated: true } : { error: 'bad-order' };
    // A changed price requires a new confirmation. Receipts above still replay at the original price.
    if (unitPrice !== undefined && KEYS.has(key) && unitPrice !== (op === 'buy' ? ECON.price[key] : Math.floor(ECON.price[key] * ECON.sell))) return { error: 'price-changed' };
    const result = op === 'buy' ? buy(name, key, n) : sell(name, key, n);
    if (result.ok) {
      u.receipts ??= [];
      u.receipts.unshift({ order, op, key, n, result, at: now() });
      if (u.receipts.length > 32) u.receipts.pop();
    }
    return result;
  }
  function buy(name, key, n = 1) {
    const u = rec(name); if (!u) return { error: 'no-user' };
    if (!KEYS.has(key)) return { error: 'bad-item' };
    if (!validCount(n)) return { error: 'bad-count' };
    const cost = ECON.price[key] * n;
    if (u.coins < cost) return { error: 'coins' };
    if (count(u, key) + n > maxOf(key)) return { error: isCarKey(key) ? 'have' : 'full' };
    u.coins -= cost; addItem(u, key, n); u.seen = now(); dirty = true;
    return { ok: true, cost };
  }
  function sell(name, key, n = 1) {
    const u = rec(name); if (!u) return { error: 'no-user' };
    if (!KEYS.has(key)) return { error: 'bad-item' };
    if (!validCount(n)) return { error: 'bad-count' };
    if (count(u, key) < n) return { error: 'none' };
    const gain = Math.floor(ECON.price[key] * ECON.sell) * n;
    if (u.coins + gain > COIN_MAX) return { error: 'coin-limit' };
    takeItem(u, key, n); u.coins += gain; u.seen = now(); dirty = true;
    if (u.kit.car === key && !count(u, key)) u.kit = cleanKit({ ...u.kit, car: null });   // the sold car leaves the kit too
    return { ok: true, gain };
  }
  /* the join: what of the kit the stash holds now leaves the stash into the fight — { guns, attach, pack } in the kit's
     own shape, with null where the stash had none (a missing gun leaves its slot to the free kit, a missing sight leaves
     the gun bare, a missing pack thing is simply not there) */
  function take(name) {
    const u = rec(name); if (!u) return null;
    const kit = u.kit, out = { guns: [null, null], attach: [null, null], pack: [] };
    kit.guns.forEach((w, s) => {
      if (w == null || !takeItem(u, 'g' + w, 1)) return;
      out.guns[s] = w;
      const a = kit.attach[s]; if (a && takeItem(u, a, 1)) out.attach[s] = a;
    });
    for (const k of kit.pack) if (takeItem(u, k, 1)) out.pack.push(k);
    u.seen = now(); dirty = true;
    return out;
  }
  // back in the same match (game.mjs wearBack): the very things he left it with, all of them or none
  function takeBack(name, items) {
    const u = rec(name), list = Object.entries(items || {}); if (!u || list.some(([k, n]) => count(u, k) < n)) return false;
    for (const [k, n] of list) takeItem(u, k, n);
    u.seen = now(); dirty = true;
    return true;
  }
  // the car of the kit, if the garage has it: the join reads it into the player (it stays in the garage)
  function car(name) { const u = rec(name); return u && u.kit.car && count(u, u.kit.car) ? u.kit.car : null; }
  // the fight gives things back (leaving alive): { key: n }; returns what was stored
  function put(name, items) {
    const u = rec(name); if (!u || !items) return {};
    const got = {};
    for (const [k, n] of Object.entries(items)) { if (isCarKey(k)) continue; const a = addItem(u, k, Math.round(+n) || 0); if (a > 0) got[k] = a; }
    u.seen = now(); dirty = true;
    return got;
  }
  // the coins earned in a fight (a kill, a prize): the new balance
  function earn(name, n) {
    const u = rec(name); if (!u) return 0;
    n = Math.round(+n) || 0; if (n) { u.coins = Math.min(COIN_MAX, Math.max(0, u.coins + n)); dirty = true; }
    return u.coins;
  }
  // the admin panel: the balance of an account without making its stash (no stash yet — it starts with the starting coins)
  function coinsOf(name) { const u = data.users[lower(name)]; return u ? u.coins : ECON.start.coins; }
  // the admin panel credits or takes coins (add) or sets the balance (set): { coins, add } — the new balance and the real change
  function setCoins(name, { add = 0, set = null } = {}) {
    const u = rec(name); if (!u) return null;
    const was = u.coins, v = set != null ? +set : was + (+add || 0);
    u.coins = Math.max(0, Math.min(COIN_MAX, Math.round(v) || 0)); u.seen = now(); dirty = true;
    return { coins: u.coins, add: u.coins - was };
  }
  /* the admin panel gives or takes a thing (add, below zero — takes) or sets how many of it the stash holds (set):
     { key, n, add } — the new count and the real change; a car stays at most one, a removed car leaves the kit */
  function setItem(name, key, { add = 0, set = null } = {}) {
    const u = rec(name); if (!u) return { error: 'no-user' };
    if (!KEYS.has(key)) return { error: 'bad-item' };
    const was = count(u, key), v = set != null ? +set : was + (+add || 0);
    const n = Math.max(0, Math.min(maxOf(key), Math.round(v) || 0));
    if (n > 0) u.items[key] = n; else delete u.items[key];
    if (!n && u.kit.car === key) u.kit = cleanKit({ ...u.kit, car: null });
    u.seen = now(); dirty = true;
    return { ok: true, key, n, add: n - was };
  }
  // the admin panel removed the account: its stash goes with it
  function remove(name) { const k = lower(name); if (!data.users[k]) return false; delete data.users[k]; dirty = true; return true; }
  function save() {
    if (!file || !dirty) return; dirty = false;
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, file); } catch (e) { dirty = true; console.error('stash not saved:', e.message); }
  }
  return { view, setKit, trade, buy, sell, take, takeBack, car, put, earn, coinsOf, setCoins, setItem, remove, save, count: () => Object.keys(data.users).length };
}

/* The stash of an account (ECON in combat.mjs): the coins, the things owned between the fights and the kit the player
   put together in the lobby. Kept in a file (server/data/stash.json by default, STASH=<file> in the environment,
   STASH=off disables the stash — the fights then lend everybody the full free kit as before). One stash per account,
   by its nick in lower case; one book for all the servers of the process (server/index.mjs).
   The kit is a template, not a reservation: { guns: [w|null, w|null], attach: [kind|null, kind|null], pack: [key…] }.
   It stays as it was set, and the join takes out of the stash what of it the stash still holds (take); what the fight
   gives back (put) lands in the stash, so the same kit is ready for the next join. The page reads and changes the
   stash through POST /stash (index.mjs): get, kit, buy, sell. */
import fs from 'node:fs';
import path from 'node:path';
import { ECON, INV, ITEM_KEYS, WEAPONS } from './combat.mjs';

const KEYS = new Set(ITEM_KEYS);
const isGunKey = k => /^g\d$/.test(k) && +k.slice(1) < WEAPONS.length;
const isSight = k => k === 'sight' || k === 'optic';
const clampN = n => Math.max(1, Math.min(ECON.itemMax, Math.round(+n) || 1));

/* a kit from the page, cleaned: two gun slots (distinct guns or empty), a sight on a filled slot only, the pack of known
   keys that fit its cells — a gun of the pack not one of the slots and not twice, the sights of a kind (mounted and
   stored) within INV.sightMax / opticMax. What does not fit is dropped, so a stale page cannot store a broken kit */
export function cleanKit(k) {
  const out = { guns: [null, null], attach: [null, null], pack: [] };
  if (!k || typeof k !== 'object') return out;
  const guns = Array.isArray(k.guns) ? k.guns : [];
  for (let s = 0; s < 2; s++) { const w = guns[s]; if (Number.isInteger(w) && w >= 0 && w < WEAPONS.length && !out.guns.includes(w)) out.guns[s] = w; }
  const owned = { sight: 0, optic: 0 }, cap = kind => INV[kind + 'Max'];
  const att = Array.isArray(k.attach) ? k.attach : [];
  for (let s = 0; s < 2; s++) { const a = att[s]; if (out.guns[s] != null && isSight(a) && owned[a] < cap(a)) { out.attach[s] = a; owned[a]++; } }
  const seen = new Set(out.guns.filter(w => w != null).map(w => 'g' + w));
  for (const key of Array.isArray(k.pack) ? k.pack : []) {
    if (out.pack.length >= INV.packSlots) break;
    if (typeof key !== 'string' || !KEYS.has(key)) continue;
    if (isGunKey(key)) { if (seen.has(key)) continue; seen.add(key); }
    if (isSight(key)) { if (owned[key] >= cap(key)) continue; owned[key]++; }
    out.pack.push(key);
  }
  return out;
}
// how many of each key the kit names: the guns of the slots, the mounted sights and the pack
export function kitCounts(kit) {
  const c = {};
  const add = k => { c[k] = (c[k] || 0) + 1; };
  kit.guns.forEach((w, s) => { if (w != null) add('g' + w); if (kit.attach[s]) add(kit.attach[s]); });
  for (const k of kit.pack) add(k);
  return c;
}

export function createStash({ file, now = Date.now } = {}) {
  let data = { v: 1, users: {} }, dirty = false;
  if (file) { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (j && j.users) data = j; } catch (e) { /* no file yet, or a broken one: start empty */ } }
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
    const was = count(u, k), now = Math.min(ECON.itemMax, was + n);
    if (now > 0) u.items[k] = now; else delete u.items[k];
    return now - was;
  }
  function takeItem(u, k, n) { const have = count(u, k), got = Math.min(have, n); if (have - got > 0) u.items[k] = have - got; else delete u.items[k]; return got; }

  // what the page shows: the coins, the things, the kit, and how much of the kit the stash can fill now
  function view(name) {
    const u = rec(name); if (!u) return null;
    const need = kitCounts(u.kit), short = {};
    for (const [k, n] of Object.entries(need)) if (count(u, k) < n) short[k] = n - count(u, k);
    return { name: u.name, coins: u.coins, items: { ...u.items }, kit: u.kit, short };
  }
  function setKit(name, kit) { const u = rec(name); if (!u) return { error: 'no-user' }; u.kit = cleanKit(kit); u.seen = now(); dirty = true; return { ok: true }; }
  function buy(name, key, n = 1) {
    const u = rec(name); if (!u) return { error: 'no-user' };
    if (!KEYS.has(key)) return { error: 'bad-item' };
    n = clampN(n);
    const cost = ECON.price[key] * n;
    if (u.coins < cost) return { error: 'coins' };
    if (count(u, key) + n > ECON.itemMax) return { error: 'full' };
    u.coins -= cost; addItem(u, key, n); u.seen = now(); dirty = true;
    return { ok: true, cost };
  }
  function sell(name, key, n = 1) {
    const u = rec(name); if (!u) return { error: 'no-user' };
    if (!KEYS.has(key)) return { error: 'bad-item' };
    n = clampN(n);
    if (count(u, key) < n) return { error: 'none' };
    const gain = Math.floor(ECON.price[key] * ECON.sell) * n;
    takeItem(u, key, n); u.coins += gain; u.seen = now(); dirty = true;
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
  // the fight gives things back (leaving alive): { key: n }; returns what was stored
  function put(name, items) {
    const u = rec(name); if (!u || !items) return {};
    const got = {};
    for (const [k, n] of Object.entries(items)) { const a = addItem(u, k, Math.round(+n) || 0); if (a > 0) got[k] = a; }
    u.seen = now(); dirty = true;
    return got;
  }
  // the coins earned in a fight (a kill, a prize): the new balance
  function earn(name, n) {
    const u = rec(name); if (!u) return 0;
    n = Math.round(+n) || 0; if (n) { u.coins = Math.max(0, u.coins + n); dirty = true; }
    return u.coins;
  }
  // the admin panel removed the account: its stash goes with it
  function remove(name) { const k = lower(name); if (!data.users[k]) return false; delete data.users[k]; dirty = true; return true; }
  function save() {
    if (!file || !dirty) return; dirty = false;
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, file); } catch (e) { dirty = true; console.error('stash not saved:', e.message); }
  }
  return { view, setKit, buy, sell, take, put, earn, remove, save, count: () => Object.keys(data.users).length };
}

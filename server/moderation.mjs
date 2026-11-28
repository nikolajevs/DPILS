/* The moderation book of the server: the bans and the chat mutes of the accounts, set from the admin panel (admin.mjs).
   Kept in a file (server/data/moderation.json by default, MODERATION=<file>, MODERATION=off — in memory only), so a
   restart keeps them. An entry is held by the nick of the account (any case): a ban keeps the account out of every
   fight of the process (game.mjs refuses the join and the admin's ban puts out whoever plays with it now), a mute
   closes the fight chat and the team chat (game.mjs, social.mjs) — the player gets a line why and for how long.
   until 0 is forever; an entry whose time is up goes by itself at the next look. The removal of an account leaves its
   ban in place: the nick stays closed until the admin lifts it. The history keeps the last actions
   (who, what, how long, why) for the «Модерация» tab; the audit of the panel's journal keeps them too, until the ring
   of the journal forgets. */
import fs from 'node:fs';
import path from 'node:path';

const low = s => String(s || '').toLowerCase();
export const MOD_WHY = 120, MOD_HISTORY = 200, MOD_MAX_MS = 3650 * 86400000;   // a reason's length; the history kept; ten years — longer is «forever»
const cleanWhy = s => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MOD_WHY);

export function createModeration({ file = null, now = Date.now } = {}) {
  let data = { v: 1, bans: {}, mutes: {}, history: [] }, dirty = false;
  if (file) { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (j && j.bans && j.mutes) data = { v: 1, bans: j.bans, mutes: j.mutes, history: Array.isArray(j.history) ? j.history : [] }; } catch (e) { /* no file yet, or a broken one: start empty */ } }

  // the live entry of a book, or null; one past its time is dropped (and the drop is remembered for the file)
  function live(book, name) {
    const k = low(name), e = book[k];
    if (!e) return null;
    if (e.until && e.until <= now()) { delete book[k]; dirty = true; return null; }
    return e;
  }
  const note = (act, name, extra = {}) => { data.history.push({ t: now(), act, name, ...extra }); if (data.history.length > MOD_HISTORY) data.history.splice(0, data.history.length - MOD_HISTORY); dirty = true; };
  // ms: the length (0 or anything not positive — forever); why: the reason the player reads
  function put(book, act, name, { ms = 0, why = '' } = {}) {
    name = String(name || '').trim();
    if (!name) return { error: 'no-user' };
    const t = now(), len = Number.isFinite(+ms) && +ms > 0 ? Math.min(MOD_MAX_MS, Math.round(+ms)) : 0;
    const e = { name, at: t, until: len ? t + len : 0, why: cleanWhy(why) };
    book[low(name)] = e; note(act, name, { ms: len, why: e.why });
    return { entry: e };
  }
  function drop(book, act, name) {
    if (!live(book, name)) return false;
    const e = book[low(name)]; delete book[low(name)]; note(act, e.name); return true;
  }
  const listOf = book => Object.keys(book).map(k => live(book, k)).filter(Boolean).sort((a, b) => b.at - a.at);

  function save() {
    if (!file || !dirty) return; dirty = false;
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, file); } catch (e) { dirty = true; console.error('moderation not saved:', e.message); }
  }
  return {
    ban: (name, o) => put(data.bans, 'ban', name, o),
    unban: name => drop(data.bans, 'unban', name),
    banOf: name => live(data.bans, name),
    mute: (name, o) => put(data.mutes, 'mute', name, o),
    unmute: name => drop(data.mutes, 'unmute', name),
    muteOf: name => live(data.mutes, name),
    // a banned account may not chat either: whoever is silenced for any reason
    silenced: name => live(data.mutes, name) || live(data.bans, name),
    list: () => ({ bans: listOf(data.bans), mutes: listOf(data.mutes) }),
    history: (limit = 100) => data.history.slice(-Math.max(1, Math.min(MOD_HISTORY, limit))).reverse(),
    count: () => ({ bans: listOf(data.bans).length, mutes: listOf(data.mutes).length }),
    save,
  };
}

/* Accounts of a server, kept in a file (server/data/accounts.json by default, ACCOUNTS=<file> in the environment,
   ACCOUNTS=off disables them). A player signs in by an email and a password, or by Google; the nick comes later, in the
   game: until it is chosen the account has none and may not play (setNick, once and for good: the teams, the stash and
   the bans are kept by it). The accounts made before the emails have a nick and a password and no email: they sign in by
   the nick as before and may add an email (attach).
   The password is stored only as a scrypt hash with a random salt. On registration the server makes a secret key for the
   account — the one the leaderboard knows a player by (leaderboard.mjs) — and the page sends a key at the join, so the
   results follow the account to any browser. The key of the results never changes; the key of the page (tok) is the same
   one until the password is recovered: then the page gets a new one and whoever was signed in with the old is out.
   An account is mandatory: with accounts on, the game refuses a join whose key is not an account key (game.mjs). The
   HTTP routes (/auth/…), the letters with the codes and the way through Google are in auth.mjs. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { idOf } from './leaderboard.mjs';

export const validKey = k => typeof k === 'string' && /^[0-9a-f]{32}$/i.test(k);
// the nick rules of the game (nameBase in game.mjs): letters, digits, space, _ . - ; 2 to 16 characters
export const cleanName = s => String(s || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 16);
// an email in the lower case, '' when it is none: what matters is that a letter can go there, the code in it proves the rest
export const cleanEmail = s => { s = String(s || '').trim().toLowerCase(); return s.length <= 254 && /^[^\s@<>()[\]\\,;:"]{1,64}@(?:[\p{L}\p{N}-]+\.)+[\p{L}\p{N}-]{2,}$/u.test(s) ? s : ''; };
export const okPass = p => typeof p === 'string' && p.length >= 6 && p.length <= 128;
// hashing takes tens of milliseconds: off the thread of the fights, except where the admin sets a password by hand
const scrypt = promisify(crypto.scrypt);
export async function hashPass(pass) { const salt = crypto.randomBytes(16); return { salt: salt.toString('hex'), hash: (await scrypt(pass, salt, 32)).toString('hex') }; }
const NOBODY = { salt: '00'.repeat(16), hash: '00'.repeat(32) };   // hashed against when there is no such account, so the answer takes as long

export function createAccounts({ file, now = Date.now } = {}) {
  let data = { v: 1, users: {} }, dirty = false;
  if (file) { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (j && j.users) data = j; } catch (e) { /* no file yet, or a broken one: start empty */ } }
  const codes = data.codes ||= {};   // the letters under way (auth.mjs): kept with the accounts, a restart of the server does not spoil a code
  const lower = s => s.toLowerCase(), newKey = () => crypto.randomBytes(16).toString('hex');
  // the place in the book: the nick in the lower case, as it always was; '#…' (no nick has one) until the nick is chosen
  const slot = u => u.name ? lower(u.name) : '#' + idOf(u.key);
  const tokOf = u => u.tok || u.key;
  const byTok = new Map(), byMail = new Map(), bySub = new Map();
  const index = u => { byTok.set(tokOf(u), u); if (u.email) byMail.set(u.email, u); if (u.google) bySub.set(u.google, u); };
  Object.values(data.users).forEach(index);

  const named = name => { const k = lower(cleanName(name)); return k && Object.hasOwn(data.users, k) ? data.users[k] : null; };
  const lookup = s => (String(s || '').includes('@') ? byMail.get(cleanEmail(s)) : named(s)) || null;   // by the nick or by the email
  // what the page keeps of the account: the nick ('' — not chosen yet), its key, the id in the leaderboard, the email
  const view = u => ({ name: u.name || '', key: tokOf(u), id: idOf(u.key), email: u.email || '', verified: !!u.verified });
  const touch = u => { u.seen = now(); dirty = true; return u; };
  const rekey = u => { byTok.delete(tokOf(u)); u.tok = newKey(); byTok.set(u.tok, u); };

  // a new account of an email, or of a Google one; the password comes hashed (hashPass)
  function create({ email, verified = false, salt, hash, google }) {
    if (byMail.has(email)) return { error: 'email-taken' };
    const u = { name: '', email, verified, salt, hash, google, key: newKey(), created: now() };
    data.users[slot(u)] = touch(u); index(u);
    return view(u);
  }

  async function login(who, pass) {
    const u = lookup(who), ok = typeof pass === 'string' && pass.length <= 128;
    if (u && !u.hash) return { error: 'google-only' };   // made through Google: it has no password until one is set by the recovery
    const at = u || NOBODY, got = await scrypt(ok ? pass : '', Buffer.from(at.salt, 'hex'), 32);
    if (!u || !ok || !crypto.timingSafeEqual(got, Buffer.from(at.hash, 'hex'))) return { error: 'bad-login' };   // one answer for a wrong nick and a wrong password
    return view(touch(u));
  }

  // whose key it is: the nick ('' — not chosen yet) and the key of the results, which the page may not know (rekey)
  function byKey(key) {
    const u = validKey(key) ? byTok.get(key) : null;
    return u ? { ...view(touch(u)), key: u.key } : null;
  }

  // the nick of an account, chosen once: free, and by the rules of the game
  function setNick(key, name) {
    const u = validKey(key) ? byTok.get(key) : null;
    if (!u) return { error: 'no-account' };
    if (u.name) return view(u);
    const nick = cleanName(name);
    if (nick.length < 2 || nick !== String(name).trim() || !/[\p{L}\p{N}]/u.test(nick)) return { error: 'bad-name' };
    if (lower(nick) in data.users) return { error: 'taken' };   // «in»: the names every object has («constructor») are taken too
    delete data.users[slot(u)]; u.name = nick; data.users[slot(u)] = touch(u);
    return view(u);
  }

  // the password is recovered by a letter: the email is proved by it, and whoever was signed in before is out
  function recover(email, { salt, hash }) {
    const u = byMail.get(email); if (!u) return { error: 'no-email' };
    u.salt = salt; u.hash = hash; u.verified = true; rekey(touch(u));
    return view(u);
  }

  // a proved email for the account of the key. Who signed in by the email first and has the nick on an old account has
  // two: the one without a nick owns nothing yet, it goes into the other
  function attach(key, email) {
    const u = validKey(key) ? byTok.get(key) : null, other = byMail.get(email);
    if (!u) return { error: 'no-account' };
    if (other && other !== u) {
      if (other.name) return { error: 'email-taken' };
      if (other.google && !u.google) u.google = other.google;
      drop(other);
    }
    if (u.email && u.email !== email) byMail.delete(u.email);
    u.email = email; u.verified = true; index(touch(u));
    return view(u);
  }

  /* In through Google: sub is Google's own id of the person, the email is proved by Google. An account with this email is
     the same person's. But an email nobody has proved may have been typed in by anyone, and that one knows the password:
     the password and the key he has go. */
  function google({ sub, email }) {
    let u = bySub.get(sub);
    if (!u && (u = byMail.get(email))) {
      if (u.google) return { error: 'email-taken' };   // another Google account had this address before
      if (!u.verified) { delete u.salt; delete u.hash; rekey(u); }
      u.google = sub; u.verified = true; bySub.set(sub, u);
    }
    return u ? view(touch(u)) : create({ email, verified: true, google: sub });
  }

  // the nick of an account as it was registered (the teams invite by nick, any case): null when there is no such account
  function find(name) { const u = named(name); return u ? u.name : null; }

  // the admin panel (admin.mjs): the accounts as a list — the nick, the email, when it was made and last seen, and the id
  // the leaderboard knows it by (never the key itself); the last activity first, q searches the nick and the email
  function list({ q = '', limit = 200 } = {}) {
    const needle = lower(String(q).trim());
    let rows = Object.values(data.users).map(u => ({ name: u.name || '', email: u.email || '', verified: !!u.verified, google: !!u.google, created: u.created, seen: u.seen, id: idOf(u.key) }));
    if (needle) rows = rows.filter(r => lower(r.name).includes(needle) || r.email.includes(needle));
    rows.sort((a, b) => b.seen - a.seen);
    return { total: rows.length, rows: rows.slice(0, Math.max(1, Math.min(500, limit))) };
  }
  // a new password for an account (the admin resets a lost one): the key stays, so the results stay with it too
  function setPass(who, pass) {
    const u = lookup(who);
    if (!u) return { error: 'no-user' };
    if (!okPass(pass)) return { error: 'bad-pass' };
    const salt = crypto.randomBytes(16);
    u.salt = salt.toString('hex'); u.hash = crypto.scryptSync(pass, salt, 32).toString('hex'); dirty = true;
    return { name: u.name };
  }
  function drop(u) {
    delete data.users[slot(u)]; byTok.delete(tokOf(u)); dirty = true;
    if (byMail.get(u.email) === u) byMail.delete(u.email);
    if (bySub.get(u.google) === u) bySub.delete(u.google);
  }
  // the account goes (the admin): its key comes back so the fight can put out whoever plays with it now
  function remove(who) {
    const u = lookup(who); if (!u) return null;
    drop(u);
    return { name: u.name, key: u.key };
  }

  function save() {
    if (!file || !dirty) return; dirty = false;
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 }); fs.renameSync(tmp, file); } catch (e) { dirty = true; console.error('accounts not saved:', e.message); }
  }
  return { create, login, byKey, setNick, recover, attach, google, hasEmail: email => byMail.has(email), codes, changed: () => { dirty = true; }, find, list, setPass, remove, save, count: () => Object.keys(data.users).length };
}

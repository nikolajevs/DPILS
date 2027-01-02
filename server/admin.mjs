/* The admin panel of the server: the page /admin (admin.html) and its JSON doors — /admin/login, /admin/logout and
   /admin/api/*. It is off until ADMIN_PASS is set in the environment: without the password /admin answers as any
   unknown path, and nothing here runs. The password opens a session: a random token, twelve hours, kept in memory
   only (a restart of the server asks to log in again); every api call carries it in the x-admin-token header.
   The panel reads the fight (who plays, the match, the storm), puts a player out, says a line to everybody, sets the
   number of bots, drops the cargo on demand, and keeps the books: the accounts (a list, a new password, removal with
   the results and the team seat), the leaderboard (a list, a reset of one or all, removal) and the teams (a list, a
   member out, disband). The answers never carry a key, a password hash or a salt — only the public id of the results.
   The login is limited per address (10 tries in 10 minutes); the answers stay same-origin (no CORS headers), so a
   page on another address cannot read them.
   Debug side (the «Отладка» and «Журнал» tabs): while the panel is on it keeps a ring of the server's own console
   (log/info/warn/error, the last 1000 lines), the process warnings and the uncaught errors, and an audit line for
   every admin action and every refused login; /admin/api/logs reads the ring (incrementally, by id), /logs/clear
   empties it. /admin/api/debug is the live picture of the process: cpu and memory, the event-loop lag (a 500 ms
   probe), the http counters (index.mjs calls note() on every answered request), the WebSocket crowd, the insides of
   the fight (grenades and bullets in the air, the zones, the cargo, the marks, the match roster, the storm circles)
   and the whitelisted environment (never ADMIN_PASS itself). /admin/api/player?id= is the full safe dump of one
   player: the inventory, the reload and protection timers, the pose history length, the message rate.
   Events side (the «Ивенты» tab): /admin/api/events reads the settings and the live state of the three events — the
   «Царь горы» race, the cargo drop and the storm; /events/<kind> tunes the rules and the auto-run flag (events.mjs
   keeps them in server/data/events.json), /events/holy/start|stop|next and /events/cargo/drop|remove|next drive the
   events by hand, /events/reset restores the defaults. The storm settings apply to the next match.
   Servers: one process holds the list of servers (index.mjs SERVERS); every door that reads or drives the fight
   works on the server named by ?srv=<n> (the first one without it), the overview lists them all, and the books
   (the accounts, the teams) reach every server at once.
   Chat and moderation (the «Чат» and «Модерация» tabs): the fights and the team chat write every line into a ring of
   the panel (chat(): the last 600 — the players' lines, the team lines, the server's own lines and the admin's), and
   /admin/api/chat reads it incrementally like the journal, by kind, server and text. The bans and the mutes of the
   accounts are a book of their own (moderation.mjs): /ban puts out whoever plays with the account on every server and
   keeps it out, /mute closes its fight and team chat; both for a term or forever, with a reason the player reads;
   /unban and /unmute lift them, /moderation lists the live ones and the history.
   Keys (the «Вход и почта» tab): /admin/api/auth reads and saves the keys of the sign-in with Google and of the SMTP
   server, and who answers for the site on /privacy and /terms (auth-settings.mjs, legal.mjs), /auth/test sends a trial letter. A saved secret never comes back: only that it is there.
   Restart: POST /admin/api/restart saves the books, warns the fight in the chat and lets the process exit (code 0)
   after a short grace — the supervisor brings it back (pm2 autorestart, systemd Restart=always); a bare `node
   server/index.mjs` without a supervisor just stops. The sessions and the login tries live in the process memory,
   so the panel asks to log in again once the new process is up. A second restart while one is pending is refused.
   The stash and the garage (the «Склад» of an account, stash.mjs): /admin/api/accounts/stash?name= reads what the
   account owns between the fights — the coins, the guns, the sights, the supplies, the boxes of rounds of each gun, the
   cars of the garage, the kit of the lobby and what of it the stash cannot fill — with the catalog of the keys (names,
   prices, the most a stash holds); /accounts/items gives or takes a thing or sets its count (a car: 0 or 1). What a
   player carries in a fight is outside the stash until he leaves alive (/player shows it). The debug picture adds the
   backpacks on the field (the dead's things, 5 minutes) and the bots by district (BOT_HUBS). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import util from 'node:util';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { idOf } from './leaderboard.mjs';
import { cleanEmail } from './accounts.mjs';
import { sendMail, trialLetter } from './mail.mjs';
import { CARGO, CARS, DRONES, ECON, HOLY, SIEGE } from './combat.mjs';
import { catalog } from './settings.mjs';
import { MOD_MAX_MS } from './moderation.mjs';
import { addressOf } from './ac-network.mjs';

const TTL = 12 * 3600 * 1000, MAX_SESSIONS = 64, LOG_CAP = 1000, CHAT_CAP = 600;
const ENV_KEYS = ['PORT', 'SERVER_NAME', 'SERVERS', 'SERVER_STEP_MIN', 'ARENA', 'BOTS', 'BOTS_MIN', 'BOT_LEVEL', 'WIN_SCORE', 'MATCH', 'DAY_MIN', 'LEADERBOARD', 'ACCOUNTS', 'TEAMS', 'EVENTS', 'MODERATION', 'STASH', 'STATIC', 'NODE_ENV'];
const CHAT_KINDS = ['say', 'team', 'squad', 'sys', 'admin'];
const mb = b => Math.round(b / 1048576 * 10) / 10;

export function createAdmin({ pass, game: one = null, games = one ? [one] : [], stepMin = 0, bots: botsN = +process.env.BOTS || 0, accounts = null, board = null, teams = null, social = null, settings = null, events = null, mod = null, stash = null, auth = null, clients = () => 0, sockets = () => [], files = [] }) {
  if (!pass) return { route: () => false, note: () => {}, chat: () => {} };   // no password — no panel: the paths fall through to the usual 404, the chat is not kept
  const page = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'admin.html'), 'utf8');
  const want = crypto.createHash('sha256').update(String(pass)).digest();
  const sessions = new Map();   // token → { at, ip }
  const hits = new Map();       // ip → { n, t } — the login tries
  const bootAt = Date.now();
  let restarting = false;       // a restart is pending: the process exits in a moment, the second ask is refused

  /* ---- the journal: the server's console, the process warnings, the audit of the panel ---- */
  const logs = []; let logSeq = 1;
  const totals = { log: 0, info: 0, warn: 0, error: 0 };
  function push(level, text) {
    logs.push({ id: logSeq++, t: Date.now(), level, text: String(text).slice(0, 4000) });
    if (logs.length > LOG_CAP) logs.splice(0, logs.length - LOG_CAP);
    totals[level]++;
  }
  const fmt = args => args.map(x => typeof x === 'string' ? x : x instanceof Error ? (x.stack || x.message) : util.inspect(x, { depth: 3, breakLength: 140 })).join(' ');
  for (const level of ['log', 'info', 'warn', 'error']) {
    const orig = console[level].bind(console);
    console[level] = (...a) => { push(level, fmt(a)); orig(...a); };
  }
  process.on('warning', w => push('warn', 'process warning: ' + (w.stack || w.message)));
  process.on('uncaughtExceptionMonitor', e => push('error', 'uncaughtException: ' + (e && e.stack || e)));
  process.on('unhandledRejection', r => { push('error', 'unhandledRejection: ' + (r && r.stack || r)); throw r; });   // logged, then the usual crash

  /* ---- the chat feed: every line of the fights and of the team chat (index.mjs passes chat() to them) ---- */
  const chatLog = []; let chatSeq = 1, chatPlayers = 0;   // chatPlayers: the players' lines ever said — the panel's «new in the chat» badge
  function chat(line) {
    if (!line || !CHAT_KINDS.includes(line.kind)) return;
    if (line.kind === 'say' || line.kind === 'team' || line.kind === 'squad') chatPlayers++;
    chatLog.push({ id: chatSeq++, t: Date.now(), srv: +line.srv || 0, kind: line.kind, pid: line.id || undefined, name: line.name || '', acct: line.acct || '', tag: line.tag || '', text: String(line.text || '').slice(0, 300) });
    if (chatLog.length > CHAT_CAP) chatLog.splice(0, chatLog.length - CHAT_CAP);
  }

  /* ---- the event-loop probe and the cpu meter ---- */
  let lagLast = 0, lagMax = 0, lagPrev = Date.now(); const lagRing = [];
  const lagTimer = setInterval(() => {
    const t = Date.now(), lag = Math.max(0, t - lagPrev - 500); lagPrev = t;
    lagLast = lag; if (lag > lagMax) lagMax = lag;
    lagRing.push(lag); if (lagRing.length > 120) lagRing.shift();
  }, 500);
  if (lagTimer.unref) lagTimer.unref();
  let cpuPrev = process.cpuUsage(), cpuPrevT = Date.now();
  function cpuPct() {
    const u = process.cpuUsage(cpuPrev), t = Date.now(), dt = Math.max(1, t - cpuPrevT);
    cpuPrev = process.cpuUsage(); cpuPrevT = t;
    return Math.round((u.user + u.system) / 1000 / dt * 100);   // percent of one core
  }

  /* ---- the http counters (index.mjs notes every answered request) ---- */
  const http = { total: 0, s2: 0, s3: 0, s4: 0, s5: 0, buckets: new Map() };
  function note(code) {
    http.total++; const k = 's' + Math.floor(code / 100); if (k in http) http[k]++;
    const sec = Math.floor(Date.now() / 1000);
    http.buckets.set(sec, (http.buckets.get(sec) || 0) + 1);
    if (http.buckets.size > 90) for (const s of http.buckets.keys()) if (s < sec - 60) http.buckets.delete(s);
  }
  function perMin() { const sec = Math.floor(Date.now() / 1000); let n = 0; for (const [s, c] of http.buckets) if (s > sec - 60) n += c; return n; }

  function rateOk(ip) {
    const t = Date.now(); let h = hits.get(ip);
    if (!h || t - h.t > 600000) { h = { n: 0, t }; hits.set(ip, h); }
    if (hits.size > 4096) for (const [k, v] of hits) if (t - v.t > 600000) hits.delete(k);
    return ++h.n <= 10;
  }
  function reply(res, code, obj) {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    res.end(JSON.stringify(obj));
  }
  function sessionOf(req) {
    const s = sessions.get(String(req.headers['x-admin-token'] || ''));
    if (!s) return null;
    if (Date.now() - s.at > TTL) { sessions.delete(String(req.headers['x-admin-token'])); return null; }
    return s;
  }
  function body(req) {
    return new Promise(resolve => {
      let b = '';
      req.on('data', c => { b += c; if (b.length > 65536) { resolve(null); req.destroy(); } });
      req.on('end', () => { if (!b) return resolve({}); try { const m = JSON.parse(b); resolve(m && typeof m === 'object' ? m : null); } catch (e) { resolve(null); } });
      req.on('error', () => resolve(null));
    });
  }
  // the server the request works on (?srv=<n>, the first by default): set by route() before the handler runs
  let game = games[0];
  const pick = q => games[(+q.get('srv') || 1) - 1] || games[0];
  const refreshAll = () => { for (const g of games) g.refreshClans(); };
  const humans = () => games.flatMap(g => [...g.players.values()].filter(p => !p.bot));
  const saveAll = () => { if (accounts) accounts.save(); if (board) board.save(); if (teams) teams.save(); if (mod) mod.save(); };
  const srvNo = g => games.indexOf(g) + 1;
  // the public view of a ban or a mute: the time left goes with it (0 — forever)
  const modView = e => e && { name: e.name, at: e.at, until: e.until, left: e.until ? Math.max(0, e.until - Date.now()) : 0, why: e.why };
  // the minutes of a term from the panel: 0 or nothing — forever; longer than ten years — forever too
  const termMs = min => { const n = +min; return Number.isFinite(n) && n > 0 && n * 60000 < MOD_MAX_MS ? Math.round(n * 60000) : 0; };
  const termRu = ms => !ms ? 'навсегда' : ms % 86400000 === 0 ? 'на ' + ms / 86400000 + ' дн' : ms % 3600000 === 0 ? 'на ' + ms / 3600000 + ' ч' : 'на ' + Math.round(ms / 60000) + ' мин';
  // the nick of the account as it was registered; without the accounts book any nick goes as it is
  const acctName = name => { const s = String(name || '').trim().slice(0, 32); return !s ? null : accounts ? accounts.find(s) : s; };
  const rowOf = (g, p) => ({
    id: p.id, srv: srvNo(g), name: p.name, acct: p.acct || '', tag: p.clan ? p.clan.tag : '', bot: !!p.bot, char: p.char,
    kills: p.kills, deaths: p.deaths, dmg: Math.round(p.st.dmg), acc: p.st.shots ? Math.round(100 * p.st.hitShots / p.st.shots) : 0,
    ping: p.bot ? null : Math.round(p.rtt), hp: Math.max(0, Math.round(p.hp)), alive: p.alive, x: Math.round(p.x), z: Math.round(p.z),
    wep: p.wep, mark: p.markUntil > Date.now(), since: p.joinedAt || 0, hub: (p.bot && p.bot.hub && p.bot.hub.name) || '', car: p.car ? (CARS.find(c => c.key === p.car) || { name: p.car }).name : '', muted: !!(mod && p.acct && mod.muteOf(p.acct)),
  });
  const envView = () => { const e = {}; for (const k of ENV_KEYS) if (process.env[k] !== undefined) e[k] = String(process.env[k]); e.ADMIN_PASS = '(задан)'; return e; };
  const circle = c => c && { x: Math.round(c.x), z: Math.round(c.z), r: c.r == null ? 0 : Math.round(c.r) };

  // the doors: 'METHOD /name' → handler(body, query); a plain object is a 200, { code, error } is the refusal
  const api = {
    'GET /overview': () => {
      const mem = process.memoryUsage(), active = settings?.get('server', srvNo(game)), bots = settings?.get('bots', srvNo(game));
      return {
        server: game.health(), botTarget: game.botTarget, bags: game.bags.size, servers: games.map(g => { const h = g.health(); return { id: h.id, name: h.name, players: h.players, bots: h.bots, match: h.match || null, storm: h.storm ? { alive: h.storm.alive } : null }; }), uptime: Math.round(process.uptime()), boot: bootAt, node: process.version,
        mem: Math.round(mem.rss / 1048576), heap: Math.round(mem.heapUsed / 1048576), clients: clients(),
        loop: { last: lagLast, max: lagMax }, journal: { errors: totals.error, warns: totals.warn, held: logs.length }, chat: { players: chatPlayers, last: chatSeq - 1 },
        http: { total: http.total, perMin: perMin(), s4: http.s4, s5: http.s5 },
        counts: { accounts: accounts ? accounts.count() : null, board: board ? board.count() : null, teams: teams ? teams.count() : null, online: social ? social.online() : null, bans: mod ? mod.count().bans : null, mutes: mod ? mod.count().mutes : null, stash: stash ? stash.count() : null },
        files: files.map(f => { try { const st = fs.statSync(f.path); return { name: f.name, size: st.size, mtime: st.mtimeMs }; } catch (e) { return { name: f.name, size: 0, mtime: 0 }; } }),
        env: { name: process.env.SERVER_NAME || 'Даугавпилс', arena: game.arena?.name || '', bots: String(bots?.target ?? botsN), level: bots?.level || 'normal', match: active?.mode === 'score' ? 'off' : 'on', day: String(active?.minutes ?? 120), servers: games.length, step: String(stepMin), offset: active?.offset, win: active?.win },
      };
    },
    // the fight of the chosen server, or (?all=1) the people of every server at once — the bots stay on their own servers
    'GET /dac': (m, q) => game.dacReport?.(q.has('id') ? Number(q.get('id')) : null, q.get('evidence') === '1', q.get('clip') === '1') || { enabled: false, rows: [] },
    'GET /players': (m, q) => {
      const all = q.get('all') === '1';
      const rows = all ? games.flatMap(g => [...g.players.values()].filter(p => !p.bot).map(p => rowOf(g, p))) : [...game.players.values()].map(p => rowOf(game, p));
      return { all, moderation: !!mod, rows: rows.sort((a, b) => (a.bot ? 1 : 0) - (b.bot ? 1 : 0) || b.kills - a.kills || a.srv - b.srv || a.id - b.id) };
    },
    'POST /kick': m => game.kick(m.id, String(m.why || '')) ? { ok: true } : { code: 404, error: 'no-player' },
    // a line in the chat of the chosen server, or (all) of every server
    'POST /say': m => {
      const t = String(m.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!t) return { code: 400, error: 'empty' };
      const to = m.all ? games : [game];
      for (const g of to) g.say('🛡 Админ: ' + t);
      return { ok: true, servers: to.length };
    },
    // the chat feed: incremental by id (?after=), by kind (?kind=say,team,…), by server (?in=<n>, 0 — all) and by text
    'GET /chat': (m, q) => {
      const after = +q.get('after') || 0, inSrv = +q.get('in') || 0, needle = (q.get('q') || '').toLowerCase();
      const kinds = (q.get('kind') || '').split(',').filter(k => CHAT_KINDS.includes(k));
      let rows = chatLog.filter(e => e.id > after);
      if (kinds.length) rows = rows.filter(e => kinds.includes(e.kind));
      if (inSrv) rows = rows.filter(e => e.srv === inSrv || e.kind === 'squad');   // the team chat lives above the servers
      if (needle) rows = rows.filter(e => (e.name + ' ' + e.text).toLowerCase().includes(needle));
      return { entries: rows.slice(-300), last: chatSeq - 1, held: chatLog.length, cap: CHAT_CAP, servers: games.length };
    },
    'POST /chat/clear': () => { chatLog.length = 0; return { ok: true }; },
    // the moderation: the live bans and mutes (with where the player is now) and the history of the actions
    'GET /moderation': () => {
      if (!mod) return { code: 501, error: 'off' };
      const l = mod.list(), here = name => ({ where: social ? social.whereOf(name) : null, fight: humans().filter(p => p.acct && p.acct.toLowerCase() === name.toLowerCase()).length });
      return { bans: l.bans.map(e => ({ ...modView(e), ...here(e.name) })), mutes: l.mutes.map(e => ({ ...modView(e), ...here(e.name) })), history: mod.history(100) };
    },
    'POST /ban': m => {
      if (!mod) return { code: 501, error: 'off' };
      const name = acctName(m.name); if (!name) return { code: 404, error: 'no-user' };
      const r = mod.ban(name, { ms: termMs(m.min), why: m.why });
      if (r.error) return { code: 400, error: r.error };
      let out = 0; for (const g of games) out += g.banOut(name, r.entry);   // whoever plays with it now goes, on any server
      mod.save(); return { ok: true, ban: modView(r.entry), out };
    },
    'POST /unban': m => {
      if (!mod) return { code: 501, error: 'off' };
      if (!mod.unban(String(m.name || ''))) return { code: 404, error: 'no-ban' };
      mod.save(); return { ok: true };
    },
    'POST /mute': m => {
      if (!mod) return { code: 501, error: 'off' };
      const name = acctName(m.name); if (!name) return { code: 404, error: 'no-user' };
      const r = mod.mute(name, { ms: termMs(m.min), why: m.why });
      if (r.error) return { code: 400, error: r.error };
      const line = '🔇 Администратор закрыл вам чат ' + termRu(r.entry.until ? r.entry.until - r.entry.at : 0) + (r.entry.why ? ': ' + r.entry.why : '');
      let told = 0; for (const g of games) told += g.tell(name, line);
      mod.save(); return { ok: true, mute: modView(r.entry), told };
    },
    'POST /unmute': m => {
      if (!mod) return { code: 501, error: 'off' };
      const e = mod.muteOf(String(m.name || ''));
      if (!mod.unmute(String(m.name || ''))) return { code: 404, error: 'no-mute' };
      for (const g of games) g.tell(e.name, '🔈 Администратор снова открыл вам чат');
      mod.save(); return { ok: true };
    },
    'GET /settings': (m, q) => settings ? settings.view(q.get('kind'), srvNo(game)) : { code: 501, error: 'off' },
    'POST /settings': m => {
      if (!Number.isInteger(m.revision)) return { code: 400, error: 'bad-cfg' };
      return changeSettings(m.kind, m);
    },
    'POST /bots': m => {
      const r = changeSettings('bots', { patch: { target: m.n } });
      return r.code ? r : { bots: game.health().bots };
    },
    'POST /cargo': () => game.cargo ? { code: 409, error: 'active' } : (game.cargoDrop(), { ok: true }),
    // the restart: the books are saved, the fight hears the warning, the process goes — pm2/systemd raises it again
    'POST /restart': () => {
      if (restarting) return { code: 409, error: 'busy' };
      restarting = true;
      saveAll();
      for (const g of games) g.say('🛡 Админ: сервер перезагружается — зайдите снова через несколько секунд');
      setTimeout(() => {
        for (const g of games) g.bankAll();
        stash?.save(); saveAll(); process.exit(0);
      }, 1500);   // the answer and the chat line reach the clients first
      return { ok: true, inMs: 1500 };
    },
    // the events: the settings and the auto-run flag (events.mjs), the live state from the game
    'GET /events': () => {
      if (!events) return { code: 501, error: 'off' };
      const t = Date.now(), h = game.holyState(), c = game.cargoState(), sg = game.siegeState(), dr = game.dronesState(), hs = game.health();
      return {
        ...events.view(),
        state: {
          holy: h ? { active: true, id: h.id, left: h.left, until: h.until, held: h.points.filter(p => p.owner).length, hold: h.hold, points: h.points.map(p => ({ i: p.i, temple: HOLY.temples[p.i].short, owner: p.owner, name: p.name, prog: p.prog })) } : { active: false, nextIn: Math.max(0, game.holyNextAt - t) },
          cargo: c ? { active: true, id: c.id, state: c.state, x: Math.round(c.x), z: Math.round(c.z), left: Math.max(0, (c.until || c.landAt) - t) } : { active: false, nextIn: Math.max(0, game.cargoNextAt - t) },
          storm: { match: hs.match || null, live: hs.storm || null },
          siege: sg ? { active: true, id: sg.id, phase: sg.phase, left: sg.left, counts: sg.counts, prog: sg.prog, contest: sg.contest } : { active: false, nextIn: Math.max(0, game.siegeNextAt - t) },
          drones: dr ? { active: true, id: dr.id, phase: dr.phase, left: dr.left, plan: dr.plan, name: dr.name, wave: dr.wave, from: dr.from, total: dr.total, air: dr.air, launched: dr.launched, downs: dr.downs, kills: dr.kills } : { active: false, nextIn: Math.max(0, game.dronesNextAt - t) },
        },
      };
    },
    'POST /events/holy': m => evSet('holy', m),
    'POST /events/cargo': m => evSet('cargo', m),
    'POST /events/storm': m => evSet('storm', m),
    'POST /events/siege': m => evSet('siege', m),
    'POST /events/drones': m => evSet('drones', m),
    'POST /events/drones/start': m => { const r = game.dronesStart(String(m.plan || '')); return r === 'ok' ? { ok: true } : { code: 409, error: r }; },   // plan: one of RAID_PLANS, else by lot
    'POST /events/drones/stop': () => game.dronesStop() ? { ok: true } : { code: 409, error: 'idle' },
    'POST /events/drones/next': m => game.dronesNext(clampMs(m.inMs, DRONES.gapMs)) ? { ok: true } : { code: 409, error: 'active' },
    'POST /events/siege/start': () => { const r = game.siegeStart(); return r === 'ok' ? { ok: true } : { code: 409, error: r }; },
    'POST /events/siege/stop': () => game.siegeStop() ? { ok: true } : { code: 409, error: 'idle' },
    'POST /events/siege/next': m => game.siegeNext(clampMs(m.inMs, SIEGE.gapMs)) ? { ok: true } : { code: 409, error: 'active' },
    'POST /events/holy/start': () => { const r = game.holyStart(); return r === 'ok' ? { ok: true } : { code: 409, error: r }; },
    'POST /events/holy/stop': () => game.holyStop() ? { ok: true } : { code: 409, error: 'idle' },
    'POST /events/holy/next': m => game.holyNext(clampMs(m.inMs, HOLY.gapMs)) ? { ok: true } : { code: 409, error: 'active' },
    'POST /events/cargo/drop': () => game.cargo ? { code: 409, error: 'active' } : (game.cargoDrop(), { ok: true }),
    'POST /events/cargo/remove': () => game.cargoRemove() ? { ok: true } : { code: 409, error: 'idle' },
    'POST /events/cargo/next': m => game.cargoNext(clampMs(m.inMs, CARGO.gapMs)) ? { ok: true } : { code: 409, error: 'active' },
    'POST /events/reset': m => { const k = ['holy', 'cargo', 'storm', 'siege', 'drones', 'all'].includes(m.kind) ? m.kind : 'all'; events.reset(k); return { ok: true, kind: k }; },
    'GET /accounts': (m, q) => {
      if (!accounts) return { code: 501, error: 'off' };
      const r = accounts.list({ q: q.get('q') || '', limit: +q.get('limit') || 200 });
      const inFight = new Set(humans().map(p => p.acct));
      return { total: r.total, moderation: !!mod, stash: !!stash, rows: r.rows.map(u => !u.name ? { ...u, coins: null, tag: '', fight: false, where: null, ban: null, mute: null } : ({ ...u, coins: stash ? stash.coinsOf(u.name) : null, tag: teams ? (teams.of(u.name) || {}).tag || '' : '', fight: inFight.has(u.name), where: social ? social.whereOf(u.name) : null, ban: mod ? modView(mod.banOf(u.name)) || null : null, mute: mod ? modView(mod.muteOf(u.name)) || null : null })) };
    },
    // the keys of the sign-in (auth-settings.mjs): what is set, never the secrets; a change works at once
    'GET /auth': () => auth ? auth.view() : { code: 501, error: 'off' },
    'POST /auth': m => {
      if (!auth) return { code: 501, error: 'off' };
      const r = auth.update(m);
      return r.error ? { code: 400, error: r.error } : auth.view();
    },
    // a trial letter: the answer of the SMTP server comes back in words when it does not go
    'POST /auth/test': async m => {
      const to = cleanEmail(m.to);
      if (!auth || !auth.smtp) return { code: 409, error: 'mail-off' };
      if (!to) return { code: 400, error: 'bad-email' };
      try { await sendMail(auth.smtp, to, trialLetter()); } catch (e) { return { code: 502, error: 'mail-failed', why: String(e.message).slice(0, 300) }; }
      return { ok: true, to };
    },
    'POST /accounts/pass': m => {
      if (!accounts) return { code: 501, error: 'off' };
      const r = accounts.setPass(m.name, m.pass);
      if (r.error) return { code: r.error === 'no-user' ? 404 : 400, error: r.error };
      accounts.save(); return { ok: true, name: r.name };
    },
    // the coins of an account: {name, add} credits (or takes, below zero) coins, {name, set} sets the balance (0…COIN_MAX)
    'POST /accounts/coins': m => {
      if (!accounts || !stash) return { code: 501, error: 'off' };
      const name = accounts.find(m.name); if (!name) return { code: 404, error: 'no-user' };
      const set = m.set != null && m.set !== '' ? +m.set : null, add = +m.add;
      if (set != null ? !Number.isFinite(set) || set < 0 : !Number.isFinite(add) || !Math.round(add)) return { code: 400, error: 'bad-coins' };
      const r = stash.setCoins(name, set != null ? { set } : { add });
      stash.save();
      for (const g of games) if (g.coinsTo) g.coinsTo(name, r.coins, r.add);   // the player in a fight sees it at once
      return { ok: true, name, coins: r.coins, add: r.add };
    },
    // the stash of an account: what it owns, its kit, what of the kit is missing, and the catalog of the keys
    'GET /accounts/stash': (m, q) => {
      if (!accounts || !stash) return { code: 501, error: 'off' };
      const name = accounts.find(q.get('name') || ''); if (!name) return { code: 404, error: 'no-user' };
      const fight = humans().filter(p => p.acct && p.acct.toLowerCase() === name.toLowerCase()).map(p => ({ id: p.id, srv: srvNo(games.find(g => g.players.get(p.id) === p)), alive: p.alive }));
      return { ...stash.view(name), fight, where: social ? social.whereOf(name) : null, catalog: catalog(), sell: ECON.sell };
    },
    // a thing of the stash: {name, key, add} gives (or takes, below zero), {name, key, set} sets the count (0…999, a car 0…1)
    'POST /accounts/items': m => {
      if (!accounts || !stash) return { code: 501, error: 'off' };
      const name = accounts.find(m.name); if (!name) return { code: 404, error: 'no-user' };
      const set = m.set != null && m.set !== '' ? +m.set : null, add = +m.add;
      if (set != null ? !Number.isFinite(set) || set < 0 : !Number.isFinite(add) || !Math.round(add)) return { code: 400, error: 'bad-count' };
      const r = stash.setItem(name, String(m.key || ''), set != null ? { set } : { add });
      if (r.error) return { code: r.error === 'no-user' ? 404 : 400, error: r.error };
      stash.save();
      return { ok: true, name, key: r.key, n: r.n, add: r.add, ...stash.view(name) };
    },
    'POST /accounts/delete': m => {
      if (!accounts) return { code: 501, error: 'off' };
      const r = accounts.remove(m.name);
      if (!r) return { code: 404, error: 'no-user' };
      for (const g of games) for (const p of [...g.players.values()]) if (p.key === r.key) g.kick(p.id, 'аккаунт удалён');   // whoever plays with it now goes too, on any server
      if (teams && r.name && teams.of(r.name)) teams.leave(r.name);   // the team seat goes, the lead passes on
      games[0]?.dacForget?.(idOf(r.key));
      if (board) board.remove(idOf(r.key));   // and the results of the key
      if (stash && r.name) { stash.remove(r.name); stash.save(); }   // and the stash (after the kick: leaving alive put the things back into it)
      refreshAll(); saveAll();
      return { ok: true, name: r.name };
    },
    'GET /board': (m, q) => board ? board.list({ period: q.get('period') === 'week' ? 'week' : 'all', sort: q.get('sort') || 'kills', limit: +q.get('limit') || 500 }) : { code: 501, error: 'off' },
    'POST /board/delete': m => {
      if (!board) return { code: 501, error: 'off' };
      if (!board.remove(String(m.id || ''))) return { code: 404, error: 'no-profile' };
      board.save(); return { ok: true };
    },
    'POST /board/reset': m => {
      if (!board) return { code: 501, error: 'off' };
      const period = ['all', 'week', 'both'].includes(m.period) ? m.period : 'both';
      const n = board.reset(m.id ? String(m.id) : '', period);
      board.save(); return { ok: true, n };
    },
    'GET /teams': () => {
      if (!teams) return { code: 501, error: 'off' };
      const inFight = new Set(humans().map(p => p.acct));
      return { rows: teams.list().map(t => ({ ...t, fight: t.members.filter(x => inFight.has(x)).length, where: Object.fromEntries(t.members.map(x => [x, social ? social.whereOf(x) : null])) })) };
    },
    'POST /teams/delete': m => {
      if (!teams) return { code: 501, error: 'off' };
      const t = teams.remove(String(m.id || ''));
      if (!t) return { code: 404, error: 'no-team' };
      refreshAll(); teams.save(); return { ok: true, team: t };
    },
    'POST /teams/kick': m => {
      if (!teams) return { code: 501, error: 'off' };
      const r = teams.kickMember(String(m.id || ''), String(m.name || ''));
      if (r.error) return { code: 404, error: r.error };
      refreshAll(); teams.save(); return r;
    },
    // the journal: the ring of the console and the audit, read incrementally (?after=<last id>), filtered by level and text
    'GET /logs': (m, q) => {
      const after = +q.get('after') || 0, level = q.get('level') || '', needle = (q.get('q') || '').toLowerCase();
      let rows = logs.filter(e => e.id > after);
      if (level) rows = rows.filter(e => e.level === level);
      if (needle) rows = rows.filter(e => e.text.toLowerCase().includes(needle));
      return { entries: rows.slice(-500), last: logSeq - 1, totals: { ...totals }, cap: LOG_CAP, held: logs.length };
    },
    'POST /logs/clear': () => { logs.length = 0; return { ok: true }; },
    // the live debug picture: the process, the event loop, the network, the insides of the fight, the environment
    'GET /debug': () => {
      const t = Date.now(), mem = process.memoryUsage(), cpus = os.cpus();
      const m = game.match, s = game.storm, hs = game.health().storm;
      return {
        process: {
          pid: process.pid, node: process.version, platform: process.platform + ' ' + process.arch,
          cpus: cpus.length, cpuModel: (cpus[0] || {}).model || '', loadavg: os.loadavg().map(x => +x.toFixed(2)),
          uptime: Math.round(process.uptime()), boot: bootAt, cpu: cpuPct(),
          mem: { rss: mb(mem.rss), heapTotal: mb(mem.heapTotal), heapUsed: mb(mem.heapUsed), external: mb(mem.external), arrayBuffers: mb(mem.arrayBuffers) },
          handles: process._getActiveHandles ? process._getActiveHandles().length : null,
          requests: process._getActiveRequests ? process._getActiveRequests().length : null,
        },
        loop: { last: lagLast, max: lagMax, avg: Math.round(lagRing.reduce((a, b) => a + b, 0) / Math.max(1, lagRing.length)), samples: lagRing.slice(-60) },
        net: { http: { total: http.total, s2: http.s2, s3: http.s3, s4: http.s4, s5: http.s5, perMin: perMin() }, ws: { clients: clients() } },
        sockets: sockets(),
        world: {
          players: game.players.size, bots: [...game.players.values()].filter(p => p.bot).length,
          nades: game.nades.size, bullets: game.bullets.size,
          items: { active: [...game.items.values()].filter(i => i.active).length, total: game.items.size },
          zones: [...game.zones.values()].map(z => ({ id: z.id, kind: z.kind, x: Math.round(z.x), z: Math.round(z.z), r: z.r, left: Math.max(0, z.until - t) })),
          marks: [...game.players.values()].filter(p => p.markUntil > t).map(p => ({ id: p.id, name: p.name, left: p.markUntil - t })),
          bags: [...game.bags.values()].map(b => ({ id: b.id, name: b.name, x: Math.round(b.x), z: Math.round(b.z), n: Object.values(b.items).reduce((a, c) => a + c, 0), keys: Object.keys(b.items).length, left: Math.max(0, b.until - t) })),
          hubs: (() => { const c = {}; for (const p of game.players.values()) if (p.bot) { const h = (p.bot.hub && p.bot.hub.name) || (p.bot.pilgrim ? 'Церковная горка' : '—'); c[h] = (c[h] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })); })(),
          cargo: game.cargo ? { id: game.cargo.id, state: game.cargo.state, x: Math.round(game.cargo.x), z: Math.round(game.cargo.z), left: Math.max(0, (game.cargo.until || game.cargo.landAt) - t) } : null,
        },
        match: m ? { n: m.n, start: m.start, end: m.end, stormAt: m.stormAt, doorAt: game.doorAt, roster: m.roster.size, out: m.out.size, warned: [...m.warned], closedSaid: m.closedSaid } : null,
        storm: s ? { phase: s.phase, kind: s.kind, pi: s.pi, stages: s.plan.length, dps: s.dps, cur: circle(s.cur), from: circle(s.from), to: circle(s.to), final: circle(s.final), t0: s.t0, t1: s.t1, left: Math.max(0, s.t1 - t), alive: hs ? hs.alive : null, total: hs ? hs.total : null } : null,
        env: envView(),
      };
    },
    // the full safe dump of one player: everything the server knows of him, without the key and the account key
    'GET /player': (m, q) => {
      const p = game.players.get(+q.get('id')); if (!p) return { code: 404, error: 'no-player' };
      const t = Date.now(), r2 = v => Math.round(v * 100) / 100;
      return { player: {
        id: p.id, name: p.name, acct: p.acct || '', clan: p.clan || null, bot: !!p.bot, char: p.char,
        joinedAt: p.joinedAt, alive: p.alive, hp: r2(p.hp), diedAt: p.diedAt,
        x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(p.yaw), pitch: r2(p.pitch), eye: p.eye, free: !!p.free, fallTop: p.fallTop == null ? null : r2(p.fallTop),
        wep: p.wep, loadout: p.loadout, attach: p.attach, mag: p.mag, reserve: p.reserve, pack: p.pack,
        meds: p.meds, nades: p.nades, smokes: p.smokes, napalms: p.napalms, issued: p.issued, car: p.car,
        reloadW: p.reloadW, reloadLeft: Math.max(0, p.reloadDone - t), protectLeft: Math.max(0, p.protectUntil - t), markLeft: Math.max(0, p.markUntil - t),
        kills: p.kills, deaths: p.deaths, st: { ...p.st, dmg: Math.round(p.st.dmg) }, streak: p.streak || 0,
        ping: p.bot ? null : Math.round(p.rtt), msgs: p.msgs, hist: p.hist.length, histLast: p.hist.slice(-3),
        lastShotAgo: p.lastShot ? t - p.lastShot : null, lastNadeAgo: p.lastNade ? t - p.lastNade : null, lastChatAgo: p.lastChat ? t - p.lastChat : null,
        board: !!p.prof,
      } };
    },
  };

  function changeSettings(kind, m) {
    if (!settings) return { code: 501, error: 'off' };
    const r = settings.update(kind, srvNo(game), m);
    if (r.code) return r;
    if (kind === 'bots') game.configureBots(r.active);
    if (kind === 'server') game.configureAccess(r.active.access);
    if (kind === 'balance') for (const g of games) g.sendRules();
    return r;
  }
  // the events: a patch of settings and/or the auto-run flag; the store clamps the values and keeps them between restarts
  function evSet(kind, m) {
    if (!events) return { code: 501, error: 'off' };
    if (m.enabled !== undefined) events.setEnabled(kind, !!m.enabled);
    if (m.cfg !== undefined) { const r = events.set(kind, m.cfg); if (r.error) return { code: 400, error: r.error }; }
    return { ok: true };
  }
  const clampMs = (v, def) => { const n = +v; return Number.isFinite(n) ? Math.max(0, Math.min(86400000, n)) : def; };

  function finish(res, r) {
    if (r && r.code) reply(res, r.code, { ok: false, error: r.error || 'error', why: r.why });
    else reply(res, 200, { ok: true, ...r });
  }
  // the audit line of an action: the body without the passwords and the keys, short
  const audit = (name, m, ip) => { const c = name.startsWith('auth') ? Object.fromEntries(Object.keys(m).map(k => [k, m[k] === null ? 'off' : 'set'])) : { ...m }; delete c.pass; push('info', 'admin: ' + name + ' ' + JSON.stringify(c).slice(0, 200) + ' ip=' + ip); };

  // true when the request is one of ours and has been answered; false — let the server go on as usual
  function route(req, res) {
    let url; try { url = new URL(req.url, 'http://x'); } catch (e) { return false; }
    const p = url.pathname;
    if (p !== '/admin' && !p.startsWith('/admin/')) return false;
    if (p === '/admin' || p === '/admin/') {
      if (req.method !== 'GET' && req.method !== 'HEAD') { reply(res, 405, { ok: false, error: 'method' }); return true; }
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'",
      });
      res.end(req.method === 'HEAD' ? undefined : page); return true;
    }
    if (p === '/admin/login' && req.method === 'POST') {
      const ip = addressOf(req);
      if (!rateOk(ip)) { push('warn', 'admin: лимит попыток входа, ip=' + ip); reply(res, 429, { ok: false, error: 'rate' }); return true; }
      body(req).then(m => {
        const got = crypto.createHash('sha256').update(String((m && m.pass) || '')).digest();
        if (!crypto.timingSafeEqual(got, want)) { push('warn', 'admin: неверный пароль, ip=' + ip); reply(res, 401, { ok: false, error: 'bad-pass' }); return; }
        const t = Date.now();
        for (const [k, v] of sessions) if (t - v.at > TTL) sessions.delete(k);
        if (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
        const token = crypto.randomBytes(24).toString('hex');
        sessions.set(token, { at: t, ip });
        push('info', 'admin: вход, ip=' + ip);
        reply(res, 200, { ok: true, token, ttl: TTL });
      });
      return true;
    }
    if (p === '/admin/logout' && req.method === 'POST') { sessions.delete(String(req.headers['x-admin-token'] || '')); reply(res, 200, { ok: true }); return true; }
    if (!p.startsWith('/admin/api/')) { reply(res, 404, { ok: false, error: 'bad-request' }); return true; }
    if (!sessionOf(req)) { reply(res, 401, { ok: false, error: 'no-session' }); return true; }
    const name = p.slice('/admin/api/'.length), h0 = api[req.method + ' /' + name];
    if ((name === 'settings' || name === 'bots') && url.searchParams.has('srv') && !games[Number(url.searchParams.get('srv')) - 1]) {
      reply(res, 400, { ok: false, error: 'bad-cfg' }); return true;
    }
    const srv = pick(url.searchParams), h = h0 && ((m, q) => { game = srv; return h0(m, q); });   // the handlers read the chosen server as `game`
    if (!h0) { reply(res, 404, { ok: false, error: 'bad-request' }); return true; }
    const ip = addressOf(req);
    if (req.method === 'GET') {
      let r; try { r = h({}, url.searchParams); } catch (e) { console.error('admin:', e); reply(res, 500, { ok: false, error: 'internal' }); return true; }
      finish(res, r); return true;
    }
    body(req).then(async m => {
      if (!m) { reply(res, 400, { ok: false, error: 'bad-request' }); return; }
      let r; try { r = await h(m, url.searchParams); } catch (e) { console.error('admin:', e); reply(res, 500, { ok: false, error: 'internal' }); return; }
      if (!(r && r.code)) audit(name + (games.length > 1 ? ' srv=' + (games.indexOf(srv) + 1) : ''), m, ip);
      finish(res, r);
    });
    return true;
  }
  return { route, note, chat };
}

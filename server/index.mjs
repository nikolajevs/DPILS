/* Daugavpils shooter: the game server. The rules are in game.mjs (everybody against everybody, the members of one team
   of the players are the only allies; an arena with spawn bases, ARENA=center|fortress|station|park|church|pond|speedway|culture|griva; bots, BOTS (not fewer than BOTS_MIN, 64 by default; 0 = none) and BOT_LEVEL=easy|normal|hard,
   fill the empty places). The fight goes in matches of two hours — the day of the game — with the door open for the
   first half hour and the «Шторм» in the last twenty minutes to find the winner (server/storm.mjs). This file is the
   network: WebSockets for the players and /health for the page (the lobby reads the matches from it).
   One process holds the list of servers: SERVERS games (default 4) on one port, one accounts book, one leaderboard and
   one set of teams for all of them. Each next server starts its matches SERVER_STEP_MIN minutes after the one before
   (by default the match shared evenly: two hours over four servers is 30 minutes — the length of the door, so the
   door of the next match opens as the one before closes and some match is always open to join, the storms never
   overlap, and the four skies stand a quarter of the day apart); its day (the sun) starts with its match. The
   page joins a server by the WebSocket path /play/<n> (n from 1; / is the first one) and reads all of them from
   /health (the field servers).
     PORT, SERVER_NAME (the name of the list: with several servers they are «<name> 1», «<name> 2»…), SERVERS (1–8), SERVER_STEP_MIN, WIN_SCORE (only with MATCH=off: a match has no kill target), ARENA, BOTS, BOTS_MIN, BOT_LEVEL, LEADERBOARD (file of the leaderboard, default server/data/leaderboard.json; off = none),
     ACCOUNTS (file of the accounts, default server/data/accounts.json; off = none: joins are not checked, but the page's mandatory gate cannot register on such a server),
     TEAMS (file of the teams of the players, default server/data/teams.json; off = no teams; they need the accounts — teams.mjs,
       the live side on the WebSocket path /social — social.mjs),
     STATIC (a folder, e.g. dist after npm run build: the server also gives out the page, so the city and its server live on one address;
       unchanged files are answered 304, the text and the models go compressed in brotli or gzip — compress.mjs),
     DAY_MIN (the length of the day of the game in minutes, default 120: the sun rises and sets over the city; 0 = no clock, see daycycle.mjs;
       the match lasts one day — 120 minutes without the clock),
     MATCH (off = no matches: endless rounds to the kill target, no storm),
     EVENTS (file of the event settings — the «Ивенты» tab of the admin panel tunes the «Царь горы» race, the cargo drop and
       the storm live, events.mjs; default server/data/events.json; off = no file, the changes stay in memory),
     MODERATION (file of the bans and the chat mutes of the accounts set from the admin panel — moderation.mjs; default
       server/data/moderation.json; off = no file, they stay in memory until a restart),
     CITY_CARS (off = no cars standing about the city, only those of the players' garages; city-cars.mjs),
     STASH (file of the stashes of the accounts — the coins, the things won and bought, the kit put together in the lobby,
       stash.mjs; default server/data/stash.json; off = no stash: everybody fights with the full free kit as before; needs the accounts),
     SETTINGS (persistent overrides of server, bot, combat and store defaults, settings.json next to accounts.json),
     ADMIN_PASS (the password of the admin panel /admin — admin.mjs, admin.html; without it the panel is off: players, accounts,
       the leaderboard, the teams, the chat and the moderation, the bots, the cargo, the events and the restart of the process from one page) */
import http from 'node:http';
import fs from 'node:fs';
import { WebSocketServer } from 'ws';
import { loadWorld } from './world.mjs';
import { ARENAS } from './arenas.mjs';
import { addressOf, budget } from './ac-network.mjs';
import { createGame } from './game.mjs';
import { BOT_HUBS, ECON } from './combat.mjs';
import { cityPlaces } from './city-cars.mjs';
import { createBoard } from './leaderboard.mjs';
import { createAccounts } from './accounts.mjs';
import { createTeams } from './teams.mjs';
import { createSocial } from './social.mjs';
import { createAdmin } from './admin.mjs';
import { createSettings } from './settings.mjs';
import { createEvents } from './events.mjs';
import { createModeration } from './moderation.mjs';
import { createHistory } from './ac-history.mjs';
import { createStash } from './stash.mjs';
import { compressible, encodingFor, packed, versionOf, warm } from './compress.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = +process.env.PORT || 8787, WORLD = loadWorld();
const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
const LB_FILE = process.env.LEADERBOARD || path.join(DATA, 'leaderboard.json');
const ACC_FILE = process.env.ACCOUNTS || path.join(DATA, 'accounts.json');
const TM_FILE = process.env.TEAMS || path.join(DATA, 'teams.json');
const EV_FILE = process.env.EVENTS || path.join(DATA, 'events.json');
const MOD_FILE = process.env.MODERATION || path.join(DATA, 'moderation.json');
const ST_FILE = process.env.STASH || path.join(DATA, 'stash.json');
// the bans and the chat mutes of the accounts (moderation.mjs): the fights refuse a banned join and a silenced line
const MOD = createModeration({ file: process.env.MODERATION === 'off' ? null : MOD_FILE });
// the chat feed of the admin panel: the fights and the team chat write into it; the panel is made after them, so the
// sink is set below (a bot's «в игре» line of the start finds it empty and is not kept)
let chatSink = null;
const onChat = line => { if (chatSink) chatSink(line); };
// the event settings (events.mjs): the admin panel's overrides of the race, the cargo and the storm — applied to the
// rules before the game is made, so the first schedule already reads them
const EVENTS = createEvents({ file: process.env.EVENTS === 'off' ? null : EV_FILE });
const LB = process.env.LEADERBOARD === 'off' ? null : createBoard({ file: LB_FILE });
const ACC = process.env.ACCOUNTS === 'off' ? null : createAccounts({ file: ACC_FILE });
// the teams of the players (teams.mjs) live on the accounts: a fight reads the tag and the allies of a nick through clans
const TM = !ACC || process.env.TEAMS === 'off' ? null : createTeams({ file: TM_FILE });
// the stashes of the accounts (stash.mjs): the fights take the kit out at the join and put the things back on leaving alive
const STASH = !ACC || process.env.STASH === 'off' ? null : createStash({ file: ST_FILE });
const clans = TM ? name => { const t = TM.of(name); return t && { id: t.id, tag: t.tag, name: t.name }; } : null;
const DAY_LEN = (+process.env.DAY_MIN || 120) * 60000;   // one match is one day of the game: midnight to midnight
// the list of servers: the n-th starts its matches (and its day) (n−1)·STEP later than the first; the bots fill each one
const N_SERVERS = Math.max(1, Math.min(8, Math.round(+(process.env.SERVERS ?? 4)) || 1));
const STEP_MS = (process.env.SERVER_STEP_MIN ?? '') !== '' ? Math.max(0, +process.env.SERVER_STEP_MIN || 0) * 60000 : Math.round(DAY_LEN / N_SERVERS);   // default: evenly over the match
const BASE_NAME = String(process.env.SERVER_NAME || 'Даугавпилс').slice(0, 36);
// the bots of every server: BOTS, but not fewer than BOTS_MIN (64 by default: the VPS's pm2 keeps an old BOTS in its
// environment, and the floor brings it up without touching it), up to 64, including humans. BOTS=0 — none. A VPS too weak for 4 × 64: BOTS_MIN=32 and a restart
const BOTS_MIN = Math.max(0, Math.min(64, Math.round(+(process.env.BOTS_MIN ?? 64)) || 0)), BOTS_ENV = String(process.env.BOTS ?? '').trim();
const BOTS_N = BOTS_ENV === '0' ? 0 : Math.max(BOTS_MIN, Math.min(64, Math.round(+BOTS_ENV) || 0));
const SETTINGS_FILE = process.env.SETTINGS || path.join(ACC ? path.dirname(ACC_FILE) : DATA, 'settings.json');
const settings = createSettings({ file: SETTINGS_FILE, servers: Array.from({ length: N_SERVERS }, (_, i) => ({
  target: BOTS_N, level: process.env.BOT_LEVEL, name: N_SERVERS > 1 ? BASE_NAME + ' ' + (i + 1) : BASE_NAME,
  arena: process.env.ARENA, cars: process.env.CITY_CARS !== 'off', day: process.env.DAY_MIN !== '0', match: process.env.MATCH !== 'off',
  minutes: DAY_LEN / 60000, offset: ((i * STEP_MS) % DAY_LEN) / 60000, win: +process.env.WIN_SCORE || 20,
})) });
const sessions = new Map();
const history = ACC && process.env.DAC !== 'off'
  ? createHistory(process.env.DAC_HISTORY === 'off' ? null : process.env.DAC_HISTORY || path.join(path.dirname(ACC_FILE), 'dac-history.json')) : null;
const games = Array.from({ length: N_SERVERS }, (_, i) => {
  const id = i + 1, s = settings.get('server', id), bots = settings.get('bots', id);
  const clock = { len: s.minutes * 60000, offset: s.offset * 60000 };
  const g = createGame({ dac: process.env.DAC !== 'off', sessions, history, id, phase: i / N_SERVERS, board: LB, accounts: ACC, clans, world: WORLD,
    settings, win: s.win, name: s.name, access: s.access, maxPlayers: s.maxPlayers, arena: ARENAS[s.arena] || null, hubs: BOT_HUBS, city: s.cars === 'on' ? cityPlaces() : null, level: bots.level,
    day: s.day === 'on' ? clock : null, match: s.mode === 'storm' ? { ...clock, graceMs: s.grace * 60000, joinShare: s.join / 100 } : null,
    events: EVENTS, mod: MOD, stash: STASH, onChat });
  g.configureBots(bots);
  return g;
});
const game = games[0];
for (const g of games) g.siegeReady();   // the ways to the altar of the siege are found now (~0.4 s), not when the first siege starts among the players
// the door of a server: / and /play/1 — the first, /play/<n> — the n-th; anything else is no game
const gameAt = where => { if (where === '/') return game; const m = /^\/play\/(\d)$/.exec(where); return m ? games[+m[1] - 1] || null : null; };
const health = () => ({ ...game.health(), servers: games.map(g => { const h = g.health(); return { id: h.id, name: h.name, players: h.players, bots: h.bots, max: h.max, closed: h.closed, win: h.win, day: h.day, match: h.match, storm: h.storm && { phase: h.storm.phase, alive: h.storm.alive } }; }) });

// the live side of the teams (social.mjs): a team changed — the fight takes the new tags and allies at once
const social = TM ? createSocial({ accounts: ACC, teams: TM, mod: MOD, onSay: onChat, onTeams: () => { for (const g of games) g.refreshClans(); } }) : null;
// the admin panel (admin.mjs): the page /admin and its api; off until ADMIN_PASS is set. clients() reads the WebSocket
// crowd lazily — wss below is ready by the time the first request comes
const ADMIN = createAdmin({ pass: process.env.ADMIN_PASS || '', games, settings, bots: BOTS_N, stepMin: STEP_MS / 60000, accounts: ACC, board: LB, teams: TM, social, events: EVENTS, mod: MOD, stash: STASH, clients: () => wss.clients.size,
  sockets: () => [...wss.clients].map(c => ({ ip: c.ip || '?', path: c.where || '/', joined: !!(c.h && c.h.joined), age: Math.round((Date.now() - c.since) / 1000), buffered: c.bufferedAmount, alive: !!c.live })),
  files: [{ name: 'accounts.json', path: ACC_FILE }, { name: 'leaderboard.json', path: LB_FILE }, { name: 'teams.json', path: TM_FILE }, { name: 'events.json', path: EV_FILE }, { name: 'moderation.json', path: MOD_FILE }, { name: 'stash.json', path: ST_FILE }, { name: 'settings.json', path: SETTINGS_FILE }] });
chatSink = ADMIN.chat;   // the panel keeps the feed only while it is on (no ADMIN_PASS — no feed)

/* the page itself (STATIC=dist): files of the folder, / is index.html; the bundle in assets/ has hashes in its names
   and is cached for long, the rest (the page, the city data, sw.js and assets/files.json, the versions of the files a
   phone keeps) is checked every time */
const STATIC = process.env.STATIC ? path.resolve(process.env.STATIC) : '';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8' };
function serveFile(req, res) {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); res.end(); return; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(STATIC, rel);
  if (file !== STATIC && !file.startsWith(STATIC + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Not found'); return; }
    // no-cache: the browser asks every time whether its copy is still good; a file that has not changed is answered
    // 304 without its body. Without that every visit downloaded the city data and the models (~25 MB) again.
    // The text and the models go compressed (compress.mjs); the tag of a compressed copy has its encoding at the end,
    // and any copy of an unchanged file is still good.
    // x-file-size: the size of the file as it is, on every answer (304 too, so the browser keeps it with its copy). The
    // content-length of a compressed answer is the compressed size, and the loading bar (src/boot.js) adds the city
    // data up by the bytes the page gets.
    const etag = 'W/"' + versionOf(st) + '"';
    const cache = { 'cache-control': rel.startsWith('/assets/') && rel !== '/assets/files.json' ? 'public, max-age=31536000, immutable' : 'no-cache', 'last-modified': st.mtime.toUTCString(), etag, 'x-file-size': st.size };
    if (compressible(file)) cache.vary = 'Accept-Encoding';
    const inm = req.headers['if-none-match'], ims = Date.parse(req.headers['if-modified-since'] || '');
    const good = inm && inm.split(',').map(t => t.trim()).find(t => t === '*' || t.replace(/-(br|gzip)"$/, '"') === etag);
    if (inm ? good : Math.floor(st.mtimeMs / 1000) <= Math.floor(ims / 1000)) { res.writeHead(304, { ...cache, etag: good && good !== '*' ? good : etag }); res.end(); return; }
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const plain = () => {
      res.writeHead(200, { 'content-type': type, 'content-length': st.size, ...cache });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
    };
    const enc = encodingFor(file, req.headers['accept-encoding']);
    if (!enc) { plain(); return; }
    packed(file, st, enc).then(z => {
      if (!z) { plain(); return; }
      res.writeHead(200, { 'content-type': type, 'content-encoding': enc, 'content-length': z.length, ...cache, etag: etag.slice(0, -1) + '-' + enc + '"' });
      res.end(req.method === 'HEAD' ? undefined : z);
    });
  });
}

/* accounts: /auth/register and /auth/login take {name, pass} and answer {ok, name, key}; /auth/me?key= checks a key.
   The page may live on another address (legacy GitHub Pages), so the answers carry the CORS headers; OPTIONS is the preflight.
   Production (dvinsk.lat) serves the page from this same process (STATIC=dist).
   A simple limit per address: 30 attempts in 10 minutes, so a password cannot be guessed fast. */
const hits = new Map();
function rateOk(ip) {
  const t = Date.now(); let h = hits.get(ip);
  if (!h || t - h.t > 600000) { h = { n: 0, t }; hits.set(ip, h); }
  if (hits.size > 4096) for (const [k, v] of hits) if (t - v.t > 600000) hits.delete(k);
  return ++h.n <= 30;
}
function authReply(res, code, obj) { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); }
function authRoute(req, res) {
  const url = new URL(req.url, 'http://x');
  res.setHeader('access-control-allow-origin', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' }); res.end(); return; }
  if (!ACC) { authReply(res, 501, { ok: false, error: 'off' }); return; }
  if (url.pathname === '/auth/me' && req.method === 'GET') {
    const r = ACC.byKey(url.searchParams.get('key') || '');
    if (!r) { authReply(res, 401, { ok: false, error: 'no-account' }); return; }
    authReply(res, 200, { ok: true, name: r.name }); return;
  }
  if ((url.pathname === '/auth/register' || url.pathname === '/auth/login') && req.method === 'POST') {
    if (!rateOk(addressOf(req))) { authReply(res, 429, { ok: false, error: 'rate' }); return; }
    let body = '';
    req.on('data', c => { body += c; if (body.length > 4096) { authReply(res, 413, { ok: false, error: 'bad-request' }); req.destroy(); } });
    req.on('end', () => {
      if (res.writableEnded) return;
      let m; try { m = JSON.parse(body || '{}'); } catch (e) { authReply(res, 400, { ok: false, error: 'bad-request' }); return; }
      const r = url.pathname === '/auth/register' ? ACC.register(m.name, m.pass) : ACC.login(m.name, m.pass);
      if (r.error) { authReply(res, r.error === 'taken' ? 409 : r.error === 'bad-login' ? 401 : 400, { ok: false, error: r.error }); return; }
      ACC.save();
      authReply(res, 200, { ok: true, name: r.name, key: r.key });
    });
    return;
  }
  authReply(res, 404, { ok: false, error: 'bad-request' });
}

/* the stash of an account (stash.mjs): POST /stash with {key, op, …} — the key of the account in the body, never in the
   address. op: 'get' the view; 'kit' {kit} the kit put together in the lobby; 'buy' / 'sell' {item, n} the shop. The
   answer is the new view {ok, name, coins, items, kit, short} or {ok: false, error}. A limit per address of its own:
   the lobby's clicks are many, the passwords' 30 in 10 minutes would choke it. */
const stashHits = new Map();
function stashRateOk(ip) {
  const t = Date.now(); let h = stashHits.get(ip);
  if (!h || t - h.t > 60000) { h = { n: 0, t }; stashHits.set(ip, h); }
  if (stashHits.size > 4096) for (const [k, v] of stashHits) if (t - v.t > 60000) stashHits.delete(k);
  return ++h.n <= 240;
}
function stashRoute(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' }); res.end(); return; }
  if (!STASH) { authReply(res, 501, { ok: false, error: 'off' }); return; }
  if (req.method !== 'POST') { authReply(res, 405, { ok: false, error: 'bad-request' }); return; }
  if (!stashRateOk(addressOf(req))) { authReply(res, 429, { ok: false, error: 'rate' }); return; }
  let body = '';
  req.on('data', c => { body += c; if (body.length > 8192) { authReply(res, 413, { ok: false, error: 'bad-request' }); req.destroy(); } });
  req.on('end', () => {
    if (res.writableEnded) return;
    let m; try { m = JSON.parse(body || '{}'); } catch (e) { authReply(res, 400, { ok: false, error: 'bad-request' }); return; }
    const who = ACC.byKey(m && m.key);
    if (!who) { authReply(res, 401, { ok: false, error: 'no-account' }); return; }
    const op = m.op, r = op === 'kit' ? STASH.setKit(who.name, m.kit) : (op === 'buy' || op === 'sell') ? STASH.trade(who.name, op, m.item, m.n, m.order, m.unitPrice) : op === 'get' ? { ok: true } : { error: 'bad-request' };
    const { kill, botKill, head, cargo, win, logoutMs } = ECON;
    const view = { ...STASH.view(who.name), price: ECON.price, sell: ECON.sell, rewards: { kill, botKill, head, cargo, win, logoutMs }, tuning: settings.rules };
    if (r.error) { authReply(res, r.error === 'bad-request' ? 400 : 409, { ok: false, error: r.error, ...view }); return; }
    authReply(res, 200, { ok: true, ...view, cost: r.cost, gain: r.gain, repeated: r.repeated });
  });
}

const server = http.createServer((req, res) => {
  res.on('finish', () => ADMIN.note(res.statusCode));   // the admin panel's http counters
  if (ADMIN.route(req, res)) return;
  if (req.url === '/health') { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(health())); return; }
  if (req.url.split('?')[0].startsWith('/auth/')) { authRoute(req, res); return; }
  if (req.url.split('?')[0] === '/stash') { stashRoute(req, res); return; }
  if (LB && req.url.startsWith('/leaderboard')) {   // ?period=all|week&sort=kills|kd|acc|wins&limit=50&me=<id: sha256 of the key, 32 hex>
    const q = new URL(req.url, 'http://x').searchParams, me = q.get('me');
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'max-age=5' });
    res.end(JSON.stringify(LB.top({ period: q.get('period') === 'week' ? 'week' : 'all', sort: q.get('sort') || 'kills', limit: +q.get('limit') || 50, me: /^[0-9a-f]{32}$/.test(me || '') ? me : '' }))); return;
  }
  if (STATIC && (req.method === 'GET' || req.method === 'HEAD')) { serveFile(req, res); return; }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ server, maxPayload: 16384 });
const connections = budget(40, 160, Date.now());
wss.on('connection', (ws, req) => {
  ws.on('error', () => {});
  if (!connections(Date.now()) || wss.clients.size > 2048) return ws.terminate();
  const accept = budget(160, 400, Date.now());
  ws.ip = addressOf(req);
  ws.since = Date.now(); ws.live = true;
  const where = req.url.split('?')[0], conn = { send: s => { if (ws.readyState === 1) ws.send(s); }, close: () => ws.close(), get lag() { return ws.bufferedAmount; } };   // lag: bytes still on their way out
  ws.where = where;   // the admin panel's socket list shows which door each connection came through
  // the social side has its own door, /social: the teams and who is online (social.mjs); without teams it says so and closes
  if (where === '/social' && !social) { ws.h = { joined: false }; conn.send(JSON.stringify({ t: 'off' })); ws.close(); return; }
  const g = where === '/social' ? social : gameAt(where);   // the teams have their own door: the path /social; the servers theirs: /play/<n>
  if (!g) { ws.h = { joined: false }; conn.send(JSON.stringify({ t: 'noserver' })); ws.close(); return; }
  const h = g.attach(conn);
  ws.h = h;
  // the round trip as the server measures it (ac-network.mjs honestPing): the best of the last five. The browser answers
  // a ping by itself, the page has no say in it
  const trips = [];
  ws.on('pong', data => {
    ws.live = true;
    if (!ws.probe || String(data) !== ws.probe.id) return;
    trips.push(performance.now() - ws.probe.at); ws.probe = null;
    if (trips.length > 5) trips.shift();
    conn.rtt = Math.min(...trips); conn.spread = Math.max(...trips) - conn.rtt;   // how uneven the line is
  });
  ws.on('message', (raw, binary) => {
    if (!accept(Date.now(), 1 + raw.length / 2048)) {
      h.player?.dac?.flag('packet', Date.now());
      ws.terminate(); return;
    }
    if (binary) h.voice?.(raw); else h.message(raw.toString());   // the only binary message is the radio's (voice.mjs)
  });
  ws.on('close', () => h.close());
});
setInterval(() => { for (const c of wss.clients) { if (!c.h.joined && Date.now() - c.since > 15000) { c.terminate(); continue; } if (!c.live) { c.terminate(); continue; } c.live = false; c.ping(); } }, 15000);
let probes = 0;
setInterval(() => { for (const c of wss.clients) if (c.h?.joined && c.where !== '/social' && !c.probe && c.readyState === 1) { c.probe = { id: String(++probes), at: performance.now() }; c.ping(c.probe.id); } }, 2000);
server.listen(PORT, () => console.log('Daugavpils shooter server on :' + PORT + ', ' + games.map(g => g.health().name + ' (' + g.botTarget + ')').join(', ')));
if (STATIC) warm(STATIC);   // the compressed copies of the page's files, made in the background (compress.mjs)

{   // the table, the accounts, the teams and the moderation are saved every 20 s and when the server is stopped
  const saveAll = () => { if (LB) LB.save(); if (ACC) ACC.save(); if (TM) TM.save(); MOD.save(); if (STASH) STASH.save(); history?.save(); };
  setInterval(saveAll, 20000);
  // a stop (pm2 restart on an update) puts the things of everybody alive in a fight back into their stashes first
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { for (const g of games) try { g.bankAll(); } catch (e) { console.error(e); } saveAll(); process.exit(0); });
}

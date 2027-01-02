/* The tests of the admin panel, no browser needed: node tools/admin-test.mjs (npm test runs it after the social tests).
   1. The books (accounts.mjs, leaderboard.mjs, teams.mjs): the lists the panel reads, the new password (the key and the
      results stay), the removal of an account, the reset and removal of a profile, the disband and the member kick.
   2. The doors (admin.mjs on a live server/index.mjs): the page /admin and its headers, the login (a wrong password,
      the rate limit), the session token, the overview, the players, the bots, the kick over a real WebSocket, the
      server line in the chat, the cargo on demand, the accounts and the leaderboard and the teams through the api,
      the restart (the process exits cleanly, the test respawns it as pm2/systemd would: the books survive, the
      sessions and the login tries die with the old process), the logout; without ADMIN_PASS the panel is off. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { createAccounts, hashPass } from '../server/accounts.mjs';
import { createBoard, idOf } from '../server/leaderboard.mjs';
import { createTeams } from '../server/teams.mjs';
import { createAdmin } from '../server/admin.mjs';
import { createEvents } from '../server/events.mjs';
import { createModeration } from '../server/moderation.mjs';
import { CARGO, HOLY } from '../server/combat.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- 1. the books ---------- */
console.log('admin books (accounts, leaderboard, teams):');
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpils-admin-'));
  const A = createAccounts({ file: path.join(dir, 'accounts.json') });
  const B = createBoard({ file: path.join(dir, 'leaderboard.json') });
  const T = createTeams({ file: path.join(dir, 'teams.json') });
  const make = async (name, email) => A.setNick(A.create({ email, ...await hashPass('parol123') }).key, name);
  const r1 = await make('Аня', 'anna@example.com'), r2 = await make('Боря', 'boris@example.com');
  ok(r1.key && r1.name === 'Аня' && r2.key, 'two accounts made');
  const l = A.list({});
  ok(l.total === 2 && l.rows.every(u => u.name && u.created && u.seen && /^[0-9a-f]{32}$/.test(u.id)) && !JSON.stringify(l).includes(r1.key), 'the list: nicks, dates, public ids — never the keys');
  ok(A.list({ q: 'аня' }).rows.length === 1 && A.list({ q: 'аня' }).rows[0].name === 'Аня' && A.list({ q: 'BORIS@' }).rows[0].name === 'Боря', 'the search by nick and by email (any case)');
  ok(A.setPass('Аня', 'short').error === 'bad-pass' && A.setPass('Никого', 'parol123').error === 'no-user', 'a short password and a missing nick refused');
  ok(A.setPass('Аня', 'novyj-parol').name === 'Аня', 'the password reset');
  ok((await A.login('Аня', 'parol123')).error === 'bad-login' && (await A.login('Аня', 'novyj-parol')).key === r1.key, 'the old password is out, the new one opens — the key stayed');
  B.identify(r1.key, 'Аня'); B.identify(r2.key, 'Боря');
  const bl = B.list({});
  ok(bl.total === 2 && bl.rows.every(r => /^[0-9a-f]{32}$/.test(r.id)), 'the board list keeps the ids');
  ok(B.reset(idOf(r1.key), 'all') === 1 && B.list({}).rows.find(r => r.id === idOf(r1.key)).kills === 0, 'one profile reset');
  ok(B.reset('', 'both') === 2, 'all profiles reset');
  ok(B.remove(idOf(r2.key)) && !B.remove(idOf(r2.key)) && B.list({}).total === 1, 'a profile removed, twice is false');
  T.create('Аня', 'Двинские волки', 'DVN'); T.invite('Аня', 'Боря'); T.accept('Боря', T.of('Аня').id);
  const tid = T.of('Аня').id;
  ok(T.list().length === 1 && T.list()[0].members.length === 2, 'the teams list');
  const kicked = T.kickMember(tid, 'Боря');
  ok(!kicked.error && T.of('Боря') === null && T.of('Аня').members.length === 1, 'the admin takes a member out');
  ok(T.remove(tid).tag === 'DVN' && T.list().length === 0 && T.remove(tid) === null, 'the admin disbands');
  const gone = A.remove('Аня');
  ok(gone && gone.key === r1.key && A.list({}).total === 1 && A.remove('Аня') === null, 'the account removed, its key returned for the kick');
  ok(createAdmin({ pass: '' }).route({}, {}) === false, 'without a password the panel is off: the paths fall through');
  ok(typeof createAdmin({ pass: '' }).note === 'function', 'the disabled panel still answers the http note()');
}

/* ---------- 1b. the event settings store ---------- */
console.log('admin events (the settings store):');
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpils-events-'));
  const file = path.join(dir, 'events.json');
  const E = createEvents({ file });
  ok(E.view().holy.cfg.durMs === 600000 && E.view().cargo.cfg.loot.med === 2 && E.view().storm.cfg.rEnd === 22 && E.enabled('holy'), 'the defaults: the rules as written, the auto-run on');
  ok(E.set('holy', { durMs: 300000, buffs: { dmg: 1.5 } }).ok && HOLY.durMs === 300000 && HOLY.buffs.dmg === 1.5 && HOLY.buffs.speed === 1.2, 'a patch applied to the rules at once, the rest kept');
  ok(HOLY.buffName.dmg === 'Урон +50%', 'the buff label follows the value');
  ok(E.set('cargo', { alt: 99999, speed: -5 }).ok && CARGO.alt === 500 && CARGO.speed === 1, 'out-of-range values clamped');
  ok(E.set('holy', { nope: 1 }).error === 'bad-cfg' && E.set('holy', { durMs: 'x' }).error === 'bad-cfg', 'an unknown key and a non-number refused');
  E.setEnabled('cargo', false);
  const E2 = createEvents({ file });
  ok(E2.view().holy.cfg.durMs === 300000 && E2.view().holy.cfg.buffs.dmg === 1.5 && !E2.enabled('cargo') && E2.enabled('holy'), 'the settings and the flag survive a reload');
  ok(E2.reset('all').ok && HOLY.durMs === 600000 && CARGO.alt === 130 && HOLY.buffs.dmg === 1.25 && E2.enabled('cargo'), 'reset: the defaults and the auto-run back');
  ok(HOLY.buffName.dmg === 'Урон +25%', 'the default buff label back');
  const E3 = createEvents({ file: null });
  ok(E3.set('holy', { capMs: 5000 }).ok && HOLY.capMs === 5000, 'a fileless store works in memory');
  E3.reset('holy');
  // a file from before the swarm grew: its 20–30 were the defaults of then, not the owner's; what he did set stays, and so does a 20 set since
  fs.writeFileSync(file, JSON.stringify({ drones: { enabled: true, cfg: { countMin: 20, countMax: 30, waves: 4, dmg: 90 } } }));
  const E4 = createEvents({ file }), d4 = E4.view().drones.cfg;
  ok(d4.countMin === 30 && d4.countMax === 60 && d4.dmg === 90 && !('waves' in d4), 'an old file: the old default swarm gives way to the new one, a changed value stays');
  E4.set('drones', { countMin: 20 }); const E5 = createEvents({ file }); ok(E5.view().drones.cfg.countMin === 20, 'a swarm set by hand survives a reload'); E5.reset('all');
}

/* ---------- 1c. the moderation book ---------- */
console.log('admin moderation (the bans and the mutes):');
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpils-mod-'));
  const file = path.join(dir, 'moderation.json');
  let clock = 1000000;
  const M = createModeration({ file, now: () => clock });
  ok(M.ban('Аня', { ms: 3600000, why: '  читы\u0007  в бою ' }).entry.until === clock + 3600000 && M.banOf('аня').why === 'читы в бою', 'a ban for an hour, any case, the reason cleaned');
  ok(M.mute('Боря', { ms: 0 }).entry.until === 0 && M.muteOf('БОРЯ') && M.silenced('боря') && M.silenced('аня'), 'a mute forever; the ban silences too');
  ok(M.ban('', {}).error === 'no-user', 'a ban without a nick refused');
  ok(M.list().bans.length === 1 && M.list().mutes.length === 1 && M.count().bans === 1, 'the live lists');
  M.save();
  const M2 = createModeration({ file, now: () => clock });
  ok(M2.banOf('Аня') && M2.muteOf('Боря') && M2.history().length === 2 && M2.history()[0].act === 'mute', 'the book survives a reload, the history newest first');
  clock += 3600001;
  ok(!M2.banOf('Аня') && M2.list().bans.length === 0 && M2.muteOf('Боря'), 'the ban runs out by itself, the endless mute stays');
  ok(M2.unmute('боря') && !M2.unmute('боря') && !M2.silenced('Боря') && M2.history()[0].act === 'unmute', 'the unmute, twice is false, in the history');
  ok(!M2.unban('Аня'), 'lifting a ban that ran out is false');
  for (let k = 0; k < 230; k++) M2.mute('x' + k, { ms: 60000 });
  ok(M2.history(500).length === 200, 'the history is capped');
  ok(createModeration({ file: null }).ban('Вася', {}).entry, 'a fileless book works in memory');
}

/* ---------- 2. the live doors ---------- */
console.log('admin doors (a live server):');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpils-admin-live-'));
const freePort = () => new Promise((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); s.on('error', rej); });
const PORT = await freePort();
const BASE = 'http://127.0.0.1:' + PORT;
let child = null, serverLog = '';
function startServer() {
  child = spawn(process.execPath, ['server/index.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), ADMIN_PASS: 'test-admin-pass', BOTS: '2', BOTS_MIN: '0', SERVER_NAME: 'Тест', ACCOUNTS: path.join(dir, 'accounts.json'), LEADERBOARD: path.join(dir, 'leaderboard.json'), TEAMS: path.join(dir, 'teams.json'), SETTINGS: path.join(dir, 'settings.json'), EVENTS: path.join(dir, 'events.json'), MODERATION: path.join(dir, 'moderation.json'), STASH: path.join(dir, 'stash.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', d => { serverLog += d; }); child.stderr.on('data', d => { serverLog += d; });
  return child;
}
startServer();
const req = async (p, { method = 'GET', body, token, q = '' } = {}) => {
  const h = {}; if (token) h['x-admin-token'] = token; if (body !== undefined) h['content-type'] = 'application/json';
  const r = await fetch(BASE + p + q, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch (e) { /* html or empty */ }
  return { status: r.status, headers: r.headers, j };
};
const waitFor = (ws, pred, ms = 5000) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('timeout waiting for a message')), ms);
  const h = raw => { let m; try { m = JSON.parse(raw.toString()); } catch (e) { return; } if (pred(m)) { clearTimeout(t); ws.off('message', h); res(m); } };
  ws.on('message', h);
});
const join = async (name, key) => {
  const ws = new WebSocket('ws://127.0.0.1:' + PORT);
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  const hello = waitFor(ws, m => m.t === 'hello');
  ws.send(JSON.stringify({ t: 'join', dac: 1, name, key, char: 'soldier', x: -1487, z: 1263, yaw: 0, board: true }));
  await hello;
  return ws;
};
try {
  let up = false;
  // the world and the graphs of the bots take 6–25 s by the machine (14.4 s on a slow CI runner): wait up to a minute
  for (let k = 0; k < 240 && !up; k++) { try { up = (await req('/health')).j.ok === true; } catch (e) { await sleep(250); } }
  ok(up, 'the server is up', serverLog.slice(0, 400));
  if (!up) throw new Error('server did not start');

  const page = await fetch(BASE + '/admin');
  const html = await page.text();
  ok(page.status === 200 && html.includes('админ-панель'), 'GET /admin gives the page');
  ok(page.headers.get('x-frame-options') === 'DENY' && (page.headers.get('content-security-policy') || '').includes("frame-ancestors 'none'"), 'the page cannot be framed');
  ok((await req('/admin/api/overview')).status === 401, 'the api without a token is refused');
  ok((await req('/admin/api/overview', { token: 'deadbeef' })).status === 401, 'a wrong token is refused');
  ok((await req('/admin/api/restart', { method: 'POST', body: {} })).status === 401, 'the restart without a token is refused');
  ok((await req('/admin/login', { method: 'POST', body: { pass: 'wrong' } })).status === 401, 'a wrong password is refused');
  const login = await req('/admin/login', { method: 'POST', body: { pass: 'test-admin-pass' } });
  ok(login.status === 200 && login.j.ok && /^[0-9a-f]{48}$/.test(login.j.token), 'the right password opens a session');
  let tok = login.j.token;
  const api = (p, o = {}) => req('/admin/api/' + p, { ...o, token: tok });

  const ov = await api('overview');
  ok(ov.j.ok && ov.j.server.bots === 2 && ov.j.counts.accounts === 0 && ov.j.server.match && ov.j.env.name === 'Тест' && ov.j.files.length === 7 && ov.j.files.some(f => f.name === 'settings.json') && ov.j.counts.bans === 0, 'the overview: the fight, the counts, the match, the files');
  ok(ov.j.loop && typeof ov.j.loop.last === 'number' && ov.j.journal && typeof ov.j.journal.errors === 'number' && typeof ov.j.http.total === 'number', 'the overview carries the loop lag, the journal counters and the http counters');
  // the journal: the startup line of the console and the refused login are in it
  let lg = (await api('logs')).j;
  ok(lg.ok && lg.entries.some(e => e.level === 'log' && e.text.includes('server on')) && lg.entries.some(e => e.level === 'warn' && e.text.includes('неверный пароль')), 'the journal holds the console startup line and the refused login');
  // the debug picture
  const dbg = (await api('debug')).j;
  ok(dbg.ok && dbg.process.pid > 0 && dbg.loop.last >= 0 && dbg.net.http.total > 0 && Array.isArray(dbg.sockets) && typeof dbg.world.nades === 'number' && typeof dbg.world.bullets === 'number', 'the debug picture: process, loop, http, sockets, fight insides');
  ok(dbg.env.ADMIN_PASS === '(задан)' && !JSON.stringify(dbg).includes('test-admin-pass'), 'the environment is whitelisted, the password never leaves');
  ok(dbg.match && typeof dbg.match.roster === 'number' && dbg.match.doorAt > 0 && (dbg.storm === null || typeof dbg.storm.pi === 'number'), 'the match debug: the roster and the door; the storm either absent or described');   // the match runs by the wall clock: the test may land in its storm
  ok((await api('players')).j.rows.length === 2 && (await api('players')).j.rows.every(r => r.bot), 'the players: two bots');
  ok(Array.isArray(dbg.world.bags) && dbg.world.hubs.reduce((n, h) => n + h.n, 0) === dbg.world.bots && typeof ov.j.bags === 'number' && ov.j.counts.stash === 0, 'the debug picture: the backpacks on the field and the bots by district; the overview counts the stashes', JSON.stringify(dbg.world.hubs));
  ok((await api('players')).j.rows.every(r => typeof r.hub === 'string' && r.hub), 'every bot of the open city names its district', JSON.stringify((await api('players')).j.rows.map(r => r.hub)));
  ok((await api('bots', { method: 'POST', body: { n: 4 } })).j.bots === 4 && (await api('bots', { method: 'POST', body: { n: 1 } })).j.bots === 1, 'the bots set to 4 and back to 1');
  ok((await api('no-such-door')).status === 404, 'an unknown door is a 404');

  // a human comes in over a real WebSocket: the account, the fight, the kick, the chat
  const signUp = async (name, email, pass) => {
    const r = await req('/auth/register', { method: 'POST', body: { email, pass } });
    return req('/auth/nick', { method: 'POST', body: { key: r.j.key, name } });
  };
  const reg = await signUp('Аня', 'anna@example.com', 'parol123');
  ok(reg.j.ok && reg.j.key && reg.j.name === 'Аня', 'an account registered, the nick chosen after');
  // the stash of the account over http (POST /stash, server/stash.mjs): the key in the body, never in the address
  const sv = await req('/stash', { method: 'POST', body: { key: reg.j.key, op: 'get' } });
  ok(sv.status === 200 && sv.j.ok && sv.j.coins > 0 && sv.j.kit.guns[0] === 5 && !JSON.stringify(sv.j).includes(reg.j.key), 'the stash answers the account: the coins and the starting kit, never the key');
  ok((await req('/stash', { method: 'POST', body: { key: 'f'.repeat(32), op: 'get' } })).status === 401, 'the stash of no account is refused');
  ok((await req('/stash')).status === 405, 'the stash is not read by GET');
  const sb = await req('/stash', { method: 'POST', body: { key: reg.j.key, op: 'buy', order: 'buy-med-00001', item: 'med', n: 2 } });
  ok(sb.j.ok && sb.j.coins === sv.j.coins - sb.j.cost && sb.j.items.med === sv.j.items.med + 2, 'buying in the shop takes the coins and adds the things');
  ok((await req('/stash', { method: 'POST', body: { key: reg.j.key, op: 'sell', order: 'sell-optic-001', item: 'optic' } })).j.error === 'none', 'a thing the stash has not cannot be sold');
  const retry = await req('/stash', { method: 'POST', body: { key: reg.j.key, op: 'buy', order: 'buy-med-00001', item: 'med', n: 2 } });
  ok(retry.j.repeated && retry.j.coins === sb.j.coins && retry.j.items.med === sb.j.items.med, 'order retries do not duplicate the purchase');
  const sk = await req('/stash', { method: 'POST', body: { key: reg.j.key, op: 'kit', kit: { guns: [5, 5], attach: ['sight', null], pack: ['med', 'med', 'med', 'med'] } } });
  ok(sk.j.ok && sk.j.kit.guns.join() === '5,' && sk.j.kit.pack.length === 4, 'the kit is set and cleaned');
  const readSettings = async (kind, srv = 1) => (await api('settings', { q: '?kind=' + kind + '&srv=' + srv })).j;
  const saveSettings = (kind, revision, patch, srv = 1) => api('settings', { method: 'POST', q: '?srv=' + srv, body: { kind, revision, patch } });
  ok((await req('/admin/api/settings?kind=bots')).status === 401, 'settings require an admin session');
  ok((await readSettings('bots')).cfg.target === 1 && (await readSettings('bots', 2)).cfg.target === 2, 'overview changes only the chosen population');
  ok((await saveSettings('bots', 0, { target: 4 }, 9)).status === 400, 'no fallback to server one when editing an invalid server');
  ok((await saveSettings('bots', 0, { level: 'hard', accuracy: 120, target: 3 }, 2)).j.ok, 'save tuning and population on server two');
  ok((await saveSettings('bots', 0, { target: 0 }, 2)).status === 409, 'an old form cannot overwrite another edit');
  ok((await saveSettings('economy', 0, { coins: 5, 'price.med': -1 })).status === 400 && (await readSettings('economy')).cfg.coins === sv.j.coins, 'invalid settings rejected as a unit');
  ok((await saveSettings('economy', 0, { 'price.unknown': 1 })).status === 400 && (await saveSettings('server', 0, { minutes: '15' })).status === 400, 'unknown keys and non-numbers refused');
  const blocked = path.join(dir, 'settings.json.tmp');
  fs.mkdirSync(blocked);
  const unsaved = await saveSettings('bots', 1, { target: 0 }, 2);
  fs.rmdirSync(blocked);
  ok(unsaved.j.error === 'save-failed' && (await readSettings('bots', 2)).cfg.target === 3 && (await api('overview', { q: '?srv=2' })).j.server.bots === 3, 'a failed write changes neither the settings nor the running game');
  const ws = await join('Аня', reg.j.key);
  const changedRules = waitFor(ws, m => m.t === 'tuning');
  const bal = await saveSettings('balance', 0, { respawnMs: 4800, hp: 125, 'dmg.5': 33, 'mag.5': 35, reload: 90 }, 3);
  const message = (await changedRules).tuning;
  ok(bal.j.active.hp === 100 && message.hp === 100 && message.guns[5].dmg === 33 && message.respawnMs === 4800, 'live rules sent to a different server, HP staged until restart');
  ok((await req('/admin/api/dac')).status === 401, 'DAC is private');
  ok((await api('dac')).j.rows.some(r => r.account === 'Аня'), 'DAC shows the active player to admins');
  let pl = (await api('players')).j.rows;
  const anya = pl.find(r => !r.bot);
  ok(!pl.some(r => r.bot), 'the player has displaced the only bot');
  ok(anya && anya.name === 'Аня' && anya.acct === 'Аня' && anya.since > 0 && anya.alive, 'the human in the players list, with the account and the join time');
  ok((await api('debug')).j.sockets.some(s => s.joined && s.path === '/'), 'the socket list shows the joined player on his door');
  const pd = (await api('player', { q: '?id=' + anya.id })).j;
  ok(pd.ok && Array.isArray(pd.player.mag) && pd.player.mag.length === 9 && pd.player.reloadLeft >= 0 && !('key' in pd.player) && !JSON.stringify(pd).includes(reg.j.key), 'the player dump: the inventory and the timers, never the key');
  ok((await api('player', { q: '?id=99999' })).status === 404, 'a dump of nobody is a 404');
  ok(pd.player.loadout[0] === 5 && pd.player.attach[5] === 'sight' && pd.player.issued.g3 === 1 && pd.player.meds === 3, 'the join put the kit from the stash on, the free pistol lent', JSON.stringify(pd.player.loadout) + JSON.stringify(pd.player.issued));
  ok((await req('/stash', { method: 'POST', body: { key: reg.j.key, op: 'get' } })).j.items.g5 === undefined, 'the kit left the stash for the fight');
  const said = waitFor(ws, m => m.t === 'chat' && m.text.includes('Админ'));
  ok((await api('say', { method: 'POST', body: { text: 'проверка связи' } })).j.ok, 'the server line sent');
  ok((await said).text.includes('проверка связи'), 'the line reached the player');
  lg = (await api('logs')).j;
  ok(lg.entries.some(e => e.level === 'info' && e.text.includes('admin: say')), 'the audit line of the action is in the journal');
  const inc = (await api('logs', { q: '?after=' + lg.last })).j;
  ok(inc.entries.length === 0 && inc.last === lg.last, 'the incremental read returns nothing new');
  ok((await api('logs', { q: '?level=warn' })).j.entries.every(e => e.level === 'warn'), 'the level filter of the journal');
  ok((await api('say', { method: 'POST', body: { text: '   ' } })).status === 400, 'an empty line refused');
  const closed = new Promise(res => ws.once('close', res));
  const kickMsg = waitFor(ws, m => m.t === 'chat' && m.text.includes('исключён администратором'));
  ok((await api('kick', { method: 'POST', body: { id: anya.id } })).j.ok, 'the kick accepted');
  await kickMsg; await closed;
  // the client may hear the close a moment before the server's own close event takes the player out: ask until he is gone
  let out = false; for (let k = 0; k < 50 && !out; k++) { out = !(await api('players')).j.rows.some(r => !r.bot); if (!out) await sleep(100); }
  ok(out, 'the kicked human is out');
  ok((await api('kick', { method: 'POST', body: { id: 99999 } })).status === 404, 'kicking nobody is a 404');

  // the list of servers: four games in one process, their matches 30 minutes apart (the two hours shared evenly), each on its own door /play/<n>
  const hl = (await req('/health')).j;
  ok(hl.servers && hl.servers.length === 4 && hl.servers.map(v => v.name).join() === 'Тест 1,Тест 2,Тест 3,Тест 4' && hl.name === 'Тест 1' && hl.servers.every((v, i) => v.id === i + 1 && v.bots === (i === 1 ? 3 : i ? 2 : v.storm ? 0 : 1) && v.match), 'the health lists four servers with their matches and bots (the first refills outside the storm), the first one on top');
  const L = hl.servers.map(v => v.match.left), mlen = hl.servers[0].match.len;
  ok(L.every((x, i) => !i || Math.abs((((x - L[i - 1]) % mlen) + mlen) % mlen - 1800000) < 3000), 'each next server ends its match 30 minutes after the one before: the match shared evenly', L.join());
  ok(hl.servers.every((v, i) => !i || Math.abs((((hl.servers[i - 1].day.f - v.day.f) % 1) + 1) % 1 - 0.25) < 0.001), 'and its day runs 30 minutes behind: the midnight comes with its match');
  const ov4 = (await api('overview')).j;
  ok(ov4.servers.length === 4 && ov4.env.servers === 4 && ov4.env.step === '30', 'the admin overview lists the servers and their step');
  const ws3 = new WebSocket('ws://127.0.0.1:' + PORT + '/play/3');
  await new Promise((res, rej) => { ws3.once('open', res); ws3.once('error', rej); });
  const hello3 = waitFor(ws3, m => m.t === 'hello');
  ws3.send(JSON.stringify({ t: 'join', dac: 1, name: 'Аня', key: reg.j.key, char: 'soldier', x: -1487, z: 1263, yaw: 0, board: true }));
  const h3 = await hello3;
  ok(h3.srv === 3 && h3.server === 'Тест 3', 'the door /play/3 joins the third server');
  ok((await api('players', { q: '?srv=3' })).j.rows.some(r => r.name === 'Аня') && !(await api('players')).j.rows.some(r => !r.bot), 'the admin reads the server of ?srv=: the human on the third, nobody on the first');
  ok((await req('/health')).j.servers[2].players === 1 && (await req('/health')).j.servers[0].players === 0, 'the health counts the human on his server');
  const gone3 = new Promise(res => ws3.once('close', res)); ws3.close(); await gone3;
  const ws9 = new WebSocket('ws://127.0.0.1:' + PORT + '/play/9');
  const no9 = await new Promise((res, rej) => { ws9.once('message', raw => res(JSON.parse(raw.toString()))); ws9.once('error', rej); });
  ok(no9.t === 'noserver', 'a door beyond the list is no game');
  ws9.close();

  // the chat feed and the moderation: the player's line in the feed, the mute closes the chat, the ban puts out and keeps out
  {
    const wsA = await join('Аня', reg.j.key);
    const heard = waitFor(wsA, m => m.t === 'say' && m.text === 'всем привет');
    wsA.send(JSON.stringify({ t: 'chat', seq: 1, text: 'всем привет' }));
    await heard;
    const ch = (await api('chat')).j;
    ok(ch.ok && ch.entries.some(e => e.kind === 'say' && e.name === 'Аня' && e.acct === 'Аня' && e.srv === 1 && e.text === 'всем привет'), 'the player line in the chat feed, with the account and the server');
    ok(ch.entries.some(e => e.kind === 'sys' && e.text.includes('Аня в игре')) && ch.entries.some(e => e.kind === 'admin' && e.text.includes('проверка связи')), 'the server lines and the admin line in the feed');
    ok((await api('chat', { q: '?kind=say' })).j.entries.every(e => e.kind === 'say') && (await api('chat', { q: '?in=3' })).j.entries.every(e => e.srv === 3 || e.kind === 'squad'), 'the feed filters by kind and by server');
    ok((await api('chat', { q: '?after=' + ch.last + '&kind=say' })).j.entries.length === 0, 'the incremental read of the feed');
    // the mute
    const told = waitFor(wsA, m => m.t === 'chat' && m.text.includes('закрыл вам чат'));
    const mu = (await api('mute', { method: 'POST', body: { name: 'аня', min: 30, why: 'спам' } })).j;
    ok(mu.ok && mu.mute.name === 'Аня' && mu.mute.left > 29 * 60000 && mu.told === 1, 'the mute for 30 minutes, the nick as registered, the player told');
    ok((await told).text.includes('на 30 мин: спам'), 'the player reads the term and the reason');
    await sleep(750);   // past the chat's own rate limit
    const refused = waitFor(wsA, m => m.t === 'chat' && m.text.includes('Чат для вас закрыт'));
    wsA.send(JSON.stringify({ t: 'chat', seq: 2, text: 'а я всё равно' }));
    ok((await refused).text.includes('спам'), 'a silenced line is refused with the reason');
    ok(!(await api('chat')).j.entries.some(e => e.text === 'а я всё равно'), 'the silenced line never reaches the chat');
    ok((await api('players')).j.rows.find(r => r.name === 'Аня').muted, 'the players list marks the mute');
    ok((await api('mute', { method: 'POST', body: { name: 'Никто', min: 5 } })).status === 404, 'a mute of no account is a 404');
    const reopened = waitFor(wsA, m => m.t === 'chat' && m.text.includes('снова открыл'));
    ok((await api('unmute', { method: 'POST', body: { name: 'Аня' } })).j.ok, 'the unmute');
    await reopened;
    ok((await api('unmute', { method: 'POST', body: { name: 'Аня' } })).status === 404, 'a second unmute is a 404');
    // the ban: out of the fight now, out of every server until lifted
    const banned = waitFor(wsA, m => m.t === 'banned');
    const closedA = new Promise(res => wsA.once('close', res));
    const bn = (await api('ban', { method: 'POST', body: { name: 'Аня', min: 60, why: 'читы' } })).j;
    ok(bn.ok && bn.out === 1 && bn.ban.until > Date.now(), 'the ban for an hour puts out the player in the fight');
    const bm = await banned; await closedA;
    ok(bm.why === 'читы' && bm.left > 59 * 60000, 'the player reads the term and the reason');
    const wsB = new WebSocket('ws://127.0.0.1:' + PORT + '/play/2');
    await new Promise((res, rej) => { wsB.once('open', res); wsB.once('error', rej); });
    const refusedJoin = waitFor(wsB, m => m.t === 'banned' || m.t === 'hello' || m.t === 'closed');
    wsB.send(JSON.stringify({ t: 'join', dac: 1, name: 'Аня', key: reg.j.key, char: 'soldier', x: -1487, z: 1263, yaw: 0 }));
    ok((await refusedJoin).t === 'banned', 'the banned account cannot join another server');
    wsB.close();
    const md = (await api('moderation')).j;
    ok(md.ok && md.bans.length === 1 && md.bans[0].name === 'Аня' && md.bans[0].why === 'читы' && md.bans[0].left > 0 && md.mutes.length === 0 && md.history[0].act === 'ban' && md.history.some(h => h.act === 'unmute'), 'the moderation list and the history');
    ok((await api('accounts')).j.rows.find(u => u.name === 'Аня').ban.why === 'читы', 'the accounts list carries the ban');
    ok(JSON.parse(fs.readFileSync(path.join(dir, 'moderation.json'), 'utf8')).bans['аня'], 'the ban saved to the file');
    ok((await api('ban', { method: 'POST', body: { name: 'Никто' } })).status === 404, 'a ban of no account is a 404');
    ok((await api('unban', { method: 'POST', body: { name: 'Аня' } })).j.ok && (await api('unban', { method: 'POST', body: { name: 'Аня' } })).status === 404, 'the unban, twice is a 404');
    const wsC = await join('Аня', reg.j.key);
    ok(wsC.readyState === WebSocket.OPEN, 'after the unban the account joins again');
    // the admin's line to every server at once, and the people of every server in one list
    const allLine = waitFor(wsC, m => m.t === 'chat' && m.text.includes('всем серверам'));
    const sa = (await api('say', { method: 'POST', body: { text: 'всем серверам', all: true } })).j;
    ok(sa.ok && sa.servers === 4, 'the admin line to every server');
    await allLine;
    ok((await api('chat', { q: '?kind=admin' })).j.entries.filter(e => e.text.includes('всем серверам')).length === 4, 'the feed keeps the line of each server');
    const pa = (await api('players', { q: '?all=1' })).j;
    ok(pa.all && pa.rows.length === 1 && pa.rows[0].name === 'Аня' && pa.rows[0].srv === 1, 'the players of every server: the people, not the bots');
    ok((await api('chat/clear', { method: 'POST', body: {} })).j.ok && !(await api('chat')).j.entries.some(e => e.text.includes('всем серверам')), 'the feed cleared');
    const goneC = new Promise(res => wsC.once('close', res)); wsC.close(); await goneC;
  }

  // the cargo on demand
  ok((await api('cargo', { method: 'POST', body: {} })).j.ok, 'the cargo dropped');
  ok((await api('cargo', { method: 'POST', body: {} })).status === 409, 'a second crate while one is live refused');

  // the events: the settings, the auto-run flag, the manual control of the race and the crate
  const ev0 = (await api('events')).j;
  ok(ev0.ok && ev0.holy.cfg.durMs === 600000 && ev0.holy.enabled === true && ev0.cargo.cfg.loot.optic === 1 && ev0.storm.cfg.rEnd === 22 && ev0.holy.defaults.durMs === 600000, 'the events view: the settings, the defaults, the auto-run');
  ok(ev0.state && typeof ev0.state.holy.nextIn === 'number' && ev0.state.storm.match, 'the events state: the countdowns and the match');
  ok((await api('events/holy', { method: 'POST', body: { cfg: { durMs: 300000, capMs: 5000, buffs: { dmg: 1.5 } } } })).j.ok, 'the race settings applied');
  const ev1 = (await api('events')).j, evR0 = ev1;
  ok(ev1.holy.cfg.durMs === 300000 && ev1.holy.cfg.capMs === 5000 && ev1.holy.cfg.buffs.dmg === 1.5 && ev1.holy.cfg.buffs.speed === 1.2, 'a partial patch keeps the rest');
  ok((await api('events/holy', { method: 'POST', body: { cfg: { bogus: 1 } } })).status === 400, 'an unknown setting refused');
  ok((await api('events/cargo', { method: 'POST', body: { enabled: false } })).j.ok && !(await api('events')).j.cargo.enabled, 'the cargo auto-run paused');
  // the race by hand: start, the live picture, stop (during the storm the hill cannot be taken)
  const stormLive = !!(ev1.state.storm && ev1.state.storm.live);
  if (stormLive) {
    ok((await api('events/holy/start', { method: 'POST', body: {} })).status === 409, 'the race start refused during the storm');
  } else {
    ok((await api('events/holy/start', { method: 'POST', body: {} })).j.ok, 'the race started on demand');
    const evA = (await api('events')).j;
    ok(evA.state.holy.active && evA.state.holy.left > 0 && evA.state.holy.points.length === 4 && evA.state.holy.points[0].temple, 'the race live: four points with names');
    ok((await api('events/holy/start', { method: 'POST', body: {} })).status === 409, 'a second start refused');
    ok((await api('events/holy/next', { method: 'POST', body: {} })).status === 409, 'rescheduling a running race refused');
    ok((await api('events/holy/stop', { method: 'POST', body: {} })).j.ok && !(await api('events')).j.state.holy.active, 'the race stopped, idle again');
    ok((await api('events/holy/stop', { method: 'POST', body: {} })).status === 409, 'stopping an idle race refused');
    ok((await api('events/holy/next', { method: 'POST', body: { inMs: 600000 } })).j.ok, 'the next race rescheduled');
  }
  // the drone raid: its settings within the bounds, and no raid on an empty field (the bots alone are not raided)
  ok(evR0.drones.cfg.warnMs === 60000 && evR0.drones.cfg.durMs === 300000 && evR0.drones.cfg.countMin === 30 && evR0.drones.cfg.countMax === 60 && evR0.drones.cfg.plans.chaos === 3 && typeof evR0.state.drones.nextIn === 'number', 'the drone raid in the events view: a minute of warning, five of raid, 30 to 60 drones, the odds of the plans');
  ok((await api('events/drones', { method: 'POST', body: { cfg: { dmg: 100, throughShare: 0.3, countMax: 999, plans: { ring: 7.4 } } } })).j.ok, 'the raid settings taken');
  { const c = (await api('events')).j.drones.cfg; ok(c.dmg === 100 && c.countMax === 300 && c.plans.ring === 7 && c.plans.waves === 3, 'the raid settings applied: up to 300 drones, the odds of one plan, the rest kept', JSON.stringify(c)); }
  ok((await api('events/drones/stop', { method: 'POST', body: {} })).status === 409 && (await api('events/drones/next', { method: 'POST', body: { inMs: 900000 } })).j.ok, 'stopping an idle raid refused, the next one rescheduled');
  // the crate dropped above: take it away (a bot may have carried it off already)
  const cActive = (await api('events')).j.state.cargo.active;
  const rm = await api('events/cargo/remove', { method: 'POST', body: {} });
  ok(cActive ? rm.j.ok : rm.status === 409, 'the crate removed (or already gone)');
  ok((await api('events/cargo/remove', { method: 'POST', body: {} })).status === 409, 'removing nothing refused');
  ok((await api('events/cargo/next', { method: 'POST', body: {} })).j.ok, 'the next drop rescheduled');
  ok((await api('events/cargo/drop', { method: 'POST', body: {} })).j.ok && (await api('events/cargo/drop', { method: 'POST', body: {} })).status === 409, 'a drop on demand and a second refused');
  ok((await api('events/cargo/remove', { method: 'POST', body: {} })).j.ok, 'the second crate removed too');
  // the storm settings and the reset of everything
  ok((await api('events/storm', { method: 'POST', body: { cfg: { rEnd: 30 } } })).j.ok && (await api('events')).j.storm.cfg.rEnd === 30, 'the storm settings applied');
  ok((await api('events/reset', { method: 'POST', body: { kind: 'all' } })).j.ok, 'the reset of all events');
  const evR = (await api('events')).j;
  ok(evR.holy.cfg.durMs === 600000 && evR.cargo.cfg.alt === 130 && evR.cargo.enabled === true && evR.storm.cfg.rEnd === 22, 'the defaults back after the reset');
  const savedEv = JSON.parse(fs.readFileSync(path.join(dir, 'events.json'), 'utf8'));
  ok(savedEv.holy.cfg.durMs === 600000 && savedEv.cargo.enabled === true, 'the settings saved to the file');

  // the accounts through the api
  let acc = (await api('accounts')).j;
  ok(acc.total === 1 && acc.rows[0].name === 'Аня' && !JSON.stringify(acc).includes(reg.j.key), 'the accounts list, without the keys');
  ok((await api('accounts?q=' + encodeURIComponent('аня'))).j.rows.length === 1, 'the search works over http');
  ok((await api('accounts/pass', { method: 'POST', body: { name: 'Аня', pass: 'novyj-parol' } })).j.ok, 'the password reset over http');
  ok((await req('/auth/login', { method: 'POST', body: { name: 'Аня', pass: 'novyj-parol' } })).j.key === reg.j.key, 'the new password opens, the key stayed');
  // the keys of the sign-in (the tab «Вход и почта»): the secrets go in and never come out, neither to the panel nor to the journal
  ok((await req('/admin/api/auth')).status === 401 && (await api('auth')).j.google === null, 'the keys of the sign-in need a session; none at first');
  ok((await api('auth', { method: 'POST', body: { google: { id: 'x', secret: 's' } } })).j.error === 'bad-google-id', 'a wrong client id is refused');
  const keys = await api('auth', { method: 'POST', body: { site: BASE, google: { id: 'abc.apps.googleusercontent.com', secret: 'google-secret-1' }, smtp: { host: '127.0.0.1', port: 1, user: 'u', pass: 'smtp-secret-1', from: 'no-reply@example.com' } } });
  ok(keys.j.ok && keys.j.google.id && keys.j.smtp.host === '127.0.0.1' && !/secret-1/.test(JSON.stringify([keys.j, (await api('auth')).j, (await api('logs')).j, (await api('debug')).j])), 'the keys saved, the secrets stay on the server');
  const can = (await req('/auth/config')).j; ok(can.google && can.mail, 'the page is told at once, without a restart');
  ok((await api('auth/test', { method: 'POST', body: { to: 'me@example.com' } })).j.error === 'mail-failed', 'a trial letter that cannot go is told');
  await api('auth', { method: 'POST', body: { google: null, smtp: null } });
  ok(!(await req('/auth/config')).j.mail && !fs.readFileSync(path.join(dir, 'auth.json'), 'utf8').includes('secret-1'), 'switched off: the secrets are gone from the file');
  // the coins of an account: credit, take, set (POST /accounts/coins, server/stash.mjs)
  const c0 = acc.rows[0].coins;
  ok(acc.stash && Number.isFinite(c0), 'the accounts list shows the coins of the stash');
  const cr = (await api('accounts/coins', { method: 'POST', body: { name: 'аня', add: 50000 } })).j;
  ok(cr.ok && cr.name === 'Аня' && cr.coins === c0 + 50000 && cr.add === 50000, 'the admin credits coins', JSON.stringify(cr));
  ok((await api('accounts/coins', { method: 'POST', body: { name: 'Аня', add: -1e12 } })).j.coins === 0, 'taking more than there is leaves zero');
  ok((await api('accounts/coins', { method: 'POST', body: { name: 'Аня', set: 12345 } })).j.coins === 12345, 'the admin sets the balance');
  ok((await req('/stash', { method: 'POST', body: { key: reg.j.key, op: 'get' } })).j.coins === 12345, 'the stash of the account has the new balance');
  ok((await api('accounts/coins', { method: 'POST', body: { name: 'Аня', add: 'abc' } })).status === 400, 'a sum that is not a number is refused');
  ok((await api('accounts/coins', { method: 'POST', body: { name: 'Нетакого', add: 5 } })).status === 404, 'no account, no coins');
  // the stash window: what the account owns, the catalog, give and take things and cars (POST /accounts/items)
  const sw = (await api('accounts/stash?name=' + encodeURIComponent('аня'))).j;
  ok(sw.ok && sw.name === 'Аня' && sw.coins === 12345 && sw.catalog.some(c => c.key === 'a5' && c.group === 'ammo' && c.name === 'Патроны к M4A1') && sw.catalog.some(c => c.key === 'car_e60' && c.max === 1) && Array.isArray(sw.fight) && !JSON.stringify(sw).includes(reg.j.key), 'the stash window reads the account: coins, catalog with ammo and cars, no key', JSON.stringify(sw).slice(0, 300));
  ok((await api('accounts/stash?name=' + encodeURIComponent('Нетакого'))).status === 404, 'no account, no stash');
  const gi = (await api('accounts/items', { method: 'POST', body: { name: 'Аня', key: 'a2', add: 7 } })).j;
  ok(gi.ok && gi.n === 7 && gi.add === 7 && gi.items.a2 === 7, 'the admin gives boxes of rounds', JSON.stringify(gi).slice(0, 200));
  ok((await api('accounts/items', { method: 'POST', body: { name: 'Аня', key: 'a2', add: -100 } })).j.n === 0, 'taking more than there is leaves none');
  ok((await api('accounts/items', { method: 'POST', body: { name: 'Аня', key: 'optic', set: 5000 } })).j.n === 999, 'a count is capped at 999');
  const gc = (await api('accounts/items', { method: 'POST', body: { name: 'Аня', key: 'car_e60', add: 3 } })).j;
  ok(gc.ok && gc.n === 1 && gc.add === 1, 'a car is given once: the garage holds one of each');
  ok((await req('/stash', { method: 'POST', body: { key: reg.j.key, op: 'get' } })).j.items.car_e60 === 1, 'the player sees the given car in the garage');
  const kitCar = (await api('accounts/stash?name=Аня')).j.kit.car;
  if (kitCar) {
    const tk = (await api('accounts/items', { method: 'POST', body: { name: 'Аня', key: kitCar, set: 0 } })).j;
    ok(tk.n === 0 && tk.kit.car === null, 'taking the car of the kit leaves the kit without a car', JSON.stringify(tk.kit));
  }
  ok((await api('accounts/items', { method: 'POST', body: { name: 'Аня', key: 'g99', add: 1 } })).status === 400, 'an unknown thing is refused');
  ok((await api('accounts/items', { method: 'POST', body: { name: 'Аня', key: 'med', add: 'abc' } })).status === 400, 'a count that is not a number is refused');
  ok((await api('accounts/items', { method: 'POST', body: { name: 'Нетакого', key: 'med', add: 1 } })).status === 404, 'no account, no things');
  // the leaderboard: the join wrote the profile
  let board = (await api('board')).j;
  const prof = board.rows.find(r => r.name === 'Аня');
  ok(board.total >= 1 && prof && /^[0-9a-f]{32}$/.test(prof.id), 'the board list with the profile of the join');
  ok((await api('board/reset', { method: 'POST', body: { id: prof.id, period: 'both' } })).j.n === 1, 'one profile reset over http');
  ok((await api('board/reset', { method: 'POST', body: { period: 'week' } })).j.n >= 1, 'the week reset for all');

  // the teams over the social door, then the admin takes them apart
  const reg2 = await signUp('Боря', 'boris@example.com', 'parol123');
  const soc = new WebSocket('ws://127.0.0.1:' + PORT + '/social');
  await new Promise((res, rej) => { soc.once('open', res); soc.once('error', rej); });
  const socState = waitFor(soc, m => m.t === 'state');
  soc.send(JSON.stringify({ t: 'auth', key: reg.j.key, where: 'lobby' }));
  await socState;
  const socNote = waitFor(soc, m => m.t === 'note');
  soc.send(JSON.stringify({ t: 'create', name: 'Двинские волки', tag: 'DVN' }));
  await socNote;
  // the mute closes the team chat too; after the unmute the team line reaches the feed
  await api('mute', { method: 'POST', body: { name: 'Аня', min: 10 } });
  const socMuted = waitFor(soc, m => m.t === 'err' && m.code === 'muted');
  soc.send(JSON.stringify({ t: 'say', text: 'тихо' }));
  ok((await socMuted).text.includes('закрыт администратором'), 'the mute closes the team chat too');
  await api('unmute', { method: 'POST', body: { name: 'Аня' } });
  await sleep(650);   // past the team chat's own rate limit
  const socSaid = waitFor(soc, m => m.t === 'say' && m.text === 'громко');
  soc.send(JSON.stringify({ t: 'say', text: 'громко' }));
  await socSaid;
  ok((await api('chat', { q: '?kind=squad' })).j.entries.some(e => e.text === 'громко' && e.tag === 'DVN' && e.name === 'Аня'), 'the team line in the feed after the unmute');
  let teams = (await api('teams')).j;
  const team = teams.rows.find(t => t.tag === 'DVN');
  ok(team && team.leader === 'Аня' && team.members.length === 1, 'the team in the admin list');
  // Боря joins the team through the social door of his own
  const soc2 = new WebSocket('ws://127.0.0.1:' + PORT + '/social');
  await new Promise((res, rej) => { soc2.once('open', res); soc2.once('error', rej); });
  const st2 = waitFor(soc2, m => m.t === 'state');
  soc2.send(JSON.stringify({ t: 'auth', key: reg2.j.key, where: 'lobby' }));
  await st2;
  const inv = waitFor(soc2, m => m.t === 'invited');
  const invState = waitFor(soc, m => m.t === 'state' && m.team && m.team.sent && m.team.sent.length === 1);
  soc.send(JSON.stringify({ t: 'invite', name: 'Боря' }));
  await inv; await invState;
  const acc2 = waitFor(soc2, m => m.t === 'state' && m.team);
  soc2.send(JSON.stringify({ t: 'accept', team: team.id }));
  await acc2;
  teams = (await api('teams')).j;
  ok(teams.rows.find(t => t.id === team.id).members.length === 2, 'two members now');
  ok((await api('teams/kick', { method: 'POST', body: { id: team.id, name: 'Боря' } })).j.ok, 'the admin takes Боря out');
  ok((await api('teams')).j.rows.find(t => t.id === team.id).members.length === 1, 'one member left');
  ok((await api('teams/delete', { method: 'POST', body: { id: team.id } })).j.ok && (await api('teams')).j.rows.length === 0, 'the admin disbands');
  soc.close(); soc2.close();

  const econ = await saveSettings('economy', 0, { 'price.med': 77, coins: 1300, sell: 50, kill: 45 }, 2);
  const stale = await req('/stash', { method: 'POST', body: { key: reg.j.key, op: 'buy', item: 'med', order: 'buy-med-stale', unitPrice: 60 } });
  ok(econ.j.ok && stale.j.error === 'price-changed' && stale.j.price.med === 77, 'a stale shop quote cannot spend coins at a new price');
  const fresh = await req('/stash', { method: 'POST', body: { key: reg.j.key, op: 'buy', item: 'med', order: 'buy-med-fresh', unitPrice: 77 } });
  ok(fresh.j.cost === 77 && fresh.j.coins === stale.j.coins - 77 && fresh.j.sell === 0.5 && fresh.j.rewards.kill === 45, 'new shop price in effect, existing balance preserved');
  const savedServer = await saveSettings('server', 0, { name: 'Парк', minutes: 45, offset: 10, maxPlayers: 12, mode: 'score', win: 17, arena: 'park', access: 'closed' }, 3);
  ok(savedServer.j.active.name === 'Тест 3' && (await req('/health')).j.servers[2].closed, 'access live, server identity staged');
  // the account removal takes the profile and the seat, and kicks whoever plays with the key
  const ws2 = await join('Аня', reg.j.key);
  const closed2 = new Promise(res => ws2.once('close', res));
  ok((await api('accounts/delete', { method: 'POST', body: { name: 'Аня' } })).j.ok, 'the account removed over http');
  await closed2;
  ok((await api('accounts')).j.total === 1 && !(await api('board')).j.rows.some(r => r.name === 'Аня'), 'the account and its results are gone');
  ok((await req('/auth/me?key=' + reg.j.key)).status === 401, 'the key of the removed account is dead');
  ok((await api('accounts/delete', { method: 'POST', body: { name: 'Аня' } })).status === 404, 'removing twice is a 404');

  // the journal clear: the buffer empties, the audit of the clear itself stays
  ok((await api('logs/clear', { method: 'POST', body: {} })).j.ok, 'the journal cleared');
  ok((await api('logs')).j.held === 1, 'after the clear only the audit of the clear itself');

  // the restart: the panel stops the process; the supervisor (pm2/systemd) brings it back. Here the test plays
  // the supervisor: it respawns the server and checks that the books survived while the sessions and the login
  // tries (both live in the process memory) are gone
  const bootBefore = (await api('overview')).j.boot;
  const exited = new Promise(res => child.once('exit', (code, sig) => res({ code, sig })));
  ok((await api('restart', { method: 'POST', body: {} })).j.ok, 'the restart accepted');
  ok((await api('restart', { method: 'POST', body: {} })).status === 409, 'a second restart while one is pending refused');
  const ex = await Promise.race([exited, sleep(6000).then(() => null)]);
  ok(ex && ex.code === 0, 'the process exited cleanly for the supervisor', JSON.stringify(ex));
  if (!ex) child.kill();
  startServer();
  let back = false;
  for (let k = 0; k < 240 && !back; k++) { try { back = (await req('/health')).j.ok === true; } catch (e) { await sleep(250); } }
  ok(back, 'the server is back up', serverLog.slice(-400));
  ok((await api('overview')).status === 401, 'the old session died with the process');
  const login2 = await req('/admin/login', { method: 'POST', body: { pass: 'test-admin-pass' } });
  ok(login2.status === 200 && login2.j.ok, 'the login tries cleared: a fresh login opens');
  tok = login2.j.token;
  const ov2 = await api('overview');
  ok(ov2.j.boot > bootBefore && ov2.j.server.bots === 1 && ov2.j.counts.accounts === 1, 'a new process: fresh boot, the saved bot target and accounts kept');
  const restored = (await req('/health')).j.servers;
  ok(restored[1].bots === 3 && (await readSettings('bots', 2)).active.level === 'hard' && (await readSettings('bots', 2)).cfg.accuracy === 120, 'server two bot settings survived restart');
  ok(restored[2].name === 'Парк' && restored[2].closed && restored[2].max === 12 && restored[2].win === 17 && !restored[2].match && restored[2].day.len === 2700000, 'server three boot settings took effect');
  const shop = (await api('accounts/stash', { q: '?name=' + encodeURIComponent('Боря') })).j;
  ok(shop.catalog.find(x => x.key === 'med').price === 77 && (await readSettings('economy')).cfg.kill === 45, 'admin catalog and game rewards survive');
  const newcomer = (await signUp('Лена', 'lena@example.com', 'newcomer123')).j;
  const firstStash = (await req('/stash', { method: 'POST', body: { key: newcomer.key, op: 'get' } })).j;
  ok(firstStash.coins === 1300 && firstStash.price.med === 77 && firstStash.tuning.hp === 125, 'new accounts use the saved economy, the lobby gets current rules');
  const enter = async srv => {
    const socket = new WebSocket('ws://127.0.0.1:' + PORT + '/play/' + srv);
    await new Promise((res, rej) => { socket.once('open', res); socket.once('error', rej); });
    const answer = waitFor(socket, m => m.t === 'maintenance' || m.t === 'spawn');
    socket.send(JSON.stringify({ t: 'join', dac: 1, name: newcomer.name, key: newcomer.key, char: 'soldier', x: -1487, z: 1263, yaw: 0 }));
    const r = await answer;
    socket.close(); return r;
  };
  ok((await enter(3)).t === 'maintenance', 'persisted access control closes new admissions');
  const spawned = await enter(1);
  ok(spawned.hp === 125 && spawned.mag[5] === 35, 'the live game spawns a player with the custom health and magazine');
  const after = await readSettings('balance', 4);
  ok(after.active.hp === 125 && after.active['mag.5'] === 35 && after.cfg['dmg.5'] === 33 && after.cfg.respawnMs === 4800, 'global balance restored with staged fields');
  const reset = (await api('settings', { method: 'POST', body: { kind: 'balance', revision: after.revision, reset: true } })).j;
  ok(reset.cfg.hp === 100 && reset.active.hp === 125 && reset.active['dmg.5'] === 20 && (await readSettings('economy')).cfg.kill === 45, 'reset limited to the requested tab and respects deferred changes');
  ok(!(await api('board')).j.rows.some(r => r.name === 'Аня'), 'the leaderboard kept: the removed account stays removed');
  ok((await api('moderation')).j.history.some(h => h.act === 'unban'), 'the moderation history kept through the restart');

  // the logout closes the session
  ok((await req('/admin/logout', { method: 'POST', token: tok })).j.ok, 'the logout');
  ok((await api('overview')).status === 401, 'the token is dead after the logout');

  // the rate limit: ten tries in ten minutes (the fresh process counts from the re-login above)
  let limited = false;
  for (let k = 0; k < 12 && !limited; k++) limited = (await req('/admin/login', { method: 'POST', body: { pass: 'wrong' } })).status === 429;
  ok(limited, 'the login is rate-limited');
} catch (e) {
  fail++; console.log('  FAIL live doors — ' + e.message);
} finally {
  child.kill();
  await sleep(300);
}

console.log(`\nadmin: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

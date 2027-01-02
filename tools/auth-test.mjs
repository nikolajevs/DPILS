/* The tests of the sign-in (server/auth.mjs, accounts.mjs, auth-settings.mjs, mail.mjs), no browser and no network needed:
   the doors are real HTTP on a free port, the letters go to a small SMTP server of the test, and Google is played by the
   test too. Checked: the registration by an email and a password with and without letters, the codes (a wrong one, a dead
   one, a stranger's), the recovery of a password (the old sessions are out, the results stay), the nick chosen after, the
   accounts made before the emails, the way through Google, the limits, the settings that keep their secrets. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';
import { createAccounts } from '../server/accounts.mjs';
import { createAuth } from '../server/auth.mjs';
import { createAuthSettings } from '../server/auth-settings.mjs';
import { createLegal } from '../server/legal.mjs';
import { idOf } from '../server/leaderboard.mjs';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpils-auth-')), listen = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));
const realErr = console.error; console.error = () => {};   // the failures the test makes on purpose

/* ---- the SMTP server: takes every letter but those to refused@… ---- */
const box = [];
const smtp = net.createServer(s => {
  let buf = '', data = false, to = ''; const say = l => s.write(l + '\r\n'); say('220 test');
  s.on('error', () => {});
  s.on('data', d => {
    buf += d;
    for (let i; (i = buf.indexOf(data ? '\r\n.\r\n' : '\r\n')) >= 0;) {
      const l = buf.slice(0, i); buf = buf.slice(i + (data ? 5 : 2));
      if (data) { box.push({ to, raw: l }); data = false; say('250 ok'); }
      else if (/^EHLO/i.test(l)) { say('250-test'); say('250 AUTH PLAIN'); }
      else if (/^AUTH/i.test(l)) say(Buffer.from(l.split(' ')[2], 'base64').toString() === '\0user\0smtp-pass' ? '235 ok' : '535 no');
      else if (/^RCPT TO:<(.*)>/i.test(l)) { to = /<(.*)>/.exec(l)[1]; say(to.startsWith('refused@') ? '550 no such box' : '250 ok'); }
      else if (/^DATA/i.test(l)) { data = true; say('354 go'); }
      else if (/^QUIT/i.test(l)) { say('221 bye'); s.end(); } else say('250 ok');
    }
  });
});
const SMTP = { host: '127.0.0.1', port: await listen(smtp), user: 'user', pass: 'smtp-pass', from: 'no-reply@example.com' };
// the subject of a letter begins with the code; it is encoded for the Russian letters of it
const subject = m => /^Subject: ((?:.|\r\n )*)/im.exec(m.raw)[1].replace(/=\?utf-8\?(.)\?(.*?)\?=\s*/gi, (_, e, t) => /b/i.test(e) ? Buffer.from(t, 'base64').toString() : t.replace(/_/g, ' ').replace(/=(..)/g, '%$1'));
const lastCode = to => { const m = box.at(-1); return m && m.to === to ? (/^\d{6}/.exec(subject(m)) || [])[0] : null; };

/* ---- Google: who is at the keyboard, and what its token says ---- */
const ID = 'test.apps.googleusercontent.com';
let person = { sub: 'g-1', email: 'Gleb@Gmail.com', email_verified: true }, spoil = {}, asked = null;
const google = http.createServer((req, res) => {
  let b = ''; req.on('data', d => { b += d; }); req.on('end', () => {
    const q = new URLSearchParams(b), [challenge, nonce] = Buffer.from(q.get('code') || '', 'base64url').toString().split('|'); asked = q;
    if (q.get('client_secret') !== 'g-secret' || crypto.createHash('sha256').update(q.get('code_verifier')).digest('base64url') !== challenge) { res.writeHead(400); res.end('{"error":"invalid_grant"}'); return; }
    const token = { iss: 'https://accounts.google.com', aud: ID, exp: clock / 1000 + 3600, nonce, ...person, ...spoil };
    res.end(JSON.stringify({ id_token: 'h.' + Buffer.from(JSON.stringify(token)).toString('base64url') + '.s' }));
  });
});
const G = await listen(google), endpoints = { auth: `http://127.0.0.1:${G}/auth`, token: `http://127.0.0.1:${G}/token`, issuers: ['https://accounts.google.com'] };

/* ---- the doors ---- */
let clock = Date.now(), ip = 1;
const file = path.join(dir, 'accounts.json'), oldKey = 'a'.repeat(32), salt = crypto.randomBytes(16);
// an account of the time before the emails, as the file has it
fs.writeFileSync(file, JSON.stringify({ v: 1, users: { 'старый': { name: 'Старый', salt: salt.toString('hex'), hash: crypto.scryptSync('parol123', salt, 32).toString('hex'), key: oldKey, created: 1, seen: 1 } } }));
let ACC = createAccounts({ file, now: () => clock }), auth;
const settings = createAuthSettings({ file: path.join(dir, 'auth.json') });
const start = () => { auth = createAuth({ accounts: ACC, settings, endpoints, now: () => clock }); };
start();
const server = http.createServer((q, s) => auth.route(q, s)), BASE = 'http://127.0.0.1:' + await listen(server);
const post = async (door, body, headers = {}) => { const r = await fetch(BASE + '/auth/' + door, { method: 'POST', headers: { 'x-forwarded-for': '10.0.0.' + ip, ...headers }, body: JSON.stringify(body) }); return { status: r.status, headers: r.headers, ...await r.json() }; };
const get = async door => { const r = await fetch(BASE + '/auth/' + door); return { status: r.status, ...await r.json() }; };
const wait = min => { clock += min * 60000; }, nextHour = () => { wait(61); ip++; };

try {
  console.log('the accounts before the letters are set up:');
  const c0 = await get('config'); ok(c0.ok && !c0.mail && !c0.google, 'nothing is switched on at first');
  const old = await post('login', { name: 'старый', pass: 'parol123' });
  ok(old.key === oldKey && old.name === 'Старый' && old.verified === false && old.email === '' && old.id === idOf(oldKey), 'an account with a nick signs in as before, with its key');
  ok((await post('login', { name: 'Старый', pass: 'wrong-pass' })).error === 'bad-login' && (await post('login', { name: 'constructor', pass: 'x' })).error === 'bad-login' && (await post('login', { name: 'Нет', pass: 1 })).status === 401, 'a wrong password, a strange nick, no password at all: one answer');
  const anna = await post('register', { email: ' Anna@Example.com ', pass: 'parol123' });
  ok(anna.ok && anna.key && anna.name === '' && anna.email === 'anna@example.com' && anna.verified === false, 'without letters the account is made at once: no nick, the email not proved');
  ok((await post('register', { email: 'anna@example.com', pass: 'parol123' })).status === 409, 'the same email twice is refused');
  ok((await post('register', { email: 'not an email', pass: 'parol123' })).error === 'bad-email' && (await post('register', { email: 'b@example.com', pass: '12345' })).error === 'bad-pass' && (await post('register', { name: 'Ник', pass: 'parol123' })).error === 'bad-email', 'a bad email, a short password, a nick instead of an email');
  ok((await post('forgot', { email: 'anna@example.com' })).error === 'mail-off', 'no recovery without letters');
  ok((await get('me?key=' + anna.key)).name === '' && (await get('me?key=' + 'f'.repeat(32))).status === 401 && (await get('nothing')).status === 404, '/auth/me knows the key; another key and another door are refused');

  console.log('the nick:');
  ok(ACC.byKey(anna.key).name === '' && ACC.find('') === null, 'the game sees no nick yet');
  ok((await post('nick', { key: anna.key, name: 'СТАРЫЙ' })).error === 'taken' && (await post('nick', { key: anna.key, name: 'constructor' })).error === 'taken', 'a taken nick, in any case');
  ok((await post('nick', { key: anna.key, name: 'x' })).error === 'bad-name' && (await post('nick', { key: anna.key, name: 'a<b>c' })).error === 'bad-name' && (await post('nick', { key: anna.key, name: 'a'.repeat(17) })).error === 'bad-name', 'the rules of the nick');
  ok((await post('nick', { key: anna.key, name: 'Анна' })).name === 'Анна' && (await post('nick', { key: anna.key, name: 'Другая' })).name === 'Анна', 'the nick is chosen, once');
  ok((await post('login', { name: 'анна', pass: 'parol123' })).key === anna.key && (await post('login', { name: 'ANNA@example.com', pass: 'parol123' })).key === anna.key, 'the login by the nick and by the email');

  console.log('the settings:');
  ok(settings.update({ smtp: { ...SMTP, from: 'nobody' } }).error === 'bad-smtp-from' && settings.update({ site: 'http://dvinsk.lat' }).error === 'bad-site' && settings.update({ google: { id: ID, secret: 's' } }).error === 'bad-site', 'a wrong sender, an open http, Google without the address of the site');
  ok(settings.update({ site: BASE + '/x', google: { id: ID, secret: 'g-secret' }, smtp: SMTP }).ok && settings.site === BASE, 'the keys are set');
  ok(settings.update({ smtp: { ...SMTP, pass: '', port: SMTP.port } }).ok && settings.smtp.pass === 'smtp-pass', 'an empty password keeps the old one');
  ok(settings.update({ smtp: { ...SMTP, host: 'evil.example', pass: '' } }).error === 'bad-smtp-user' && settings.update({ google: { id: 'other.apps.googleusercontent.com', secret: '' } }).error === 'bad-google-secret', 'but not for another server or another client');
  ok(!/smtp-pass|g-secret/.test(JSON.stringify(settings.view())) && (process.platform === 'win32' || (fs.statSync(path.join(dir, 'auth.json')).mode & 0o77) === 0), 'the secrets are not shown, the file is the server’s own');
  const c1 = await get('config'); ok(c1.mail && c1.google, 'the page is told what is on');

  console.log('the registration with a letter:');
  const r1 = await post('register', { email: 'boris@example.com', pass: 'parol123' }), code1 = lastCode('boris@example.com');
  ok(r1.ok && r1.ticket && !r1.key && code1 && !JSON.stringify(r1).includes(code1), 'a letter with a code goes out, the page gets a ticket without it');
  ok(!ACC.hasEmail('boris@example.com') && !fs.readFileSync(file, 'utf8').includes(code1), 'no account until the code comes back, the file does not keep the code');
  ok((await post('confirm', { ticket: r1.ticket, code: code1 === '000000' ? '000001' : '000000' })).error === 'bad-code', 'a wrong code');
  const thief = await post('register', { email: 'boris@example.com', pass: 'thief-pass' });
  ok(thief.error === 'mail-wait' && thief.left > 0, 'no second letter to the address within a minute');
  wait(1.1); const r2 = await post('register', { email: 'boris@example.com', pass: 'thief-pass' }), code2 = lastCode('boris@example.com');
  ok(r2.ticket && (code1 === code2 || (await post('confirm', { ticket: r1.ticket, code: code2 })).error === 'bad-code'), 'a code somebody else asked for does not fit the page of the player');
  ACC.save(); ACC = createAccounts({ file, now: () => clock }); start();   // a restart of the server in the middle
  const boris = await post('confirm', { ticket: r1.ticket, code: code1.slice(0, 3) + ' ' + code1.slice(3) });
  ok(boris.key && boris.verified && boris.email === 'boris@example.com', 'the code makes the account, a restart does not spoil it');
  ok((await post('confirm', { ticket: r1.ticket, code: code1 })).error === 'code-dead', 'a code works once');
  ok((await post('confirm', { ticket: r2.ticket, code: code2 })).error === 'email-taken' && (await post('login', { name: 'boris@example.com', pass: 'thief-pass' })).error === 'bad-login', 'the other registration is too late');
  ok((await post('register', { email: 'refused@example.com', pass: 'parol123' })).error === 'mail-failed', 'a letter that did not go is told');

  nextHour(); console.log('the recovery:');
  ok((await post('forgot', { email: 'nobody@example.com' })).error === 'no-email', 'no account with this email');
  const f1 = await post('forgot', { email: 'boris@example.com' }); let code = lastCode('boris@example.com');
  ok((await post('reset', { ticket: f1.ticket, code, pass: 'short' })).error === 'bad-pass', 'a short password does not spend the code');
  const bad = String((+code + 1) % 1e6).padStart(6, '0'), tries = []; for (let k = 0; k < 5; k++) tries.push((await post('reset', { ticket: f1.ticket, code: bad, pass: 'new-parol' })).error);
  ok(tries.join() === 'bad-code,bad-code,bad-code,bad-code,code-dead' && (await post('reset', { ticket: f1.ticket, code, pass: 'new-parol' })).error === 'code-dead', 'five wrong tries kill the code, the right one comes too late');
  ok((await post('resend', { ticket: f1.ticket })).error === 'mail-wait', 'the next letter waits for its minute');
  wait(1.1); ok((await post('resend', { ticket: f1.ticket })).ok, 'a new code for the same ticket'); code = lastCode('boris@example.com');
  ok((await post('confirm', { ticket: f1.ticket, code })).error === 'code-dead', 'a code of the recovery does not fit another door');
  const back = await post('reset', { ticket: f1.ticket, code, pass: 'new-parol' });
  ok(back.key && back.key !== boris.key && back.id === boris.id, 'the new password lets in with a new key, the results are the same');
  ok((await get('me?key=' + boris.key)).status === 401 && (await get('me?key=' + back.key)).ok && ACC.byKey(back.key).key === boris.key, 'the old key is out; the game still knows the key of the results');
  ok((await post('login', { name: 'boris@example.com', pass: 'parol123' })).error === 'bad-login' && (await post('login', { name: 'boris@example.com', pass: 'new-parol' })).key === back.key, 'the old password is out');
  wait(1.1); const f2 = await post('forgot', { email: 'boris@example.com' }); code = lastCode('boris@example.com'); wait(16);
  ok((await post('reset', { ticket: f2.ticket, code, pass: 'parol123' })).error === 'code-dead', 'a code lives a quarter of an hour');

  nextHour(); console.log('an email for an old account:');
  ok((await post('email', { key: 'f'.repeat(32), email: 's@example.com' })).error === 'no-account' && (await post('email', { key: back.key, email: 's@example.com' })).error === 'email-set', 'only for an account without a proved one');
  const e1 = await post('email', { key: oldKey, email: 'anna@example.com' });
  ok((await post('confirm', { ticket: e1.ticket, code: lastCode('anna@example.com') })).error === 'email-taken', 'the email of another player is refused');
  const e2 = await post('email', { key: oldKey, email: 'old@example.com' }), grown = await post('confirm', { ticket: e2.ticket, code: lastCode('old@example.com') });
  ok(grown.key === oldKey && grown.verified && grown.name === 'Старый', 'the email is added, the key and the nick stay');

  console.log('Google:');
  const walk = async ({ cookie, change = {}, tail = '' } = {}) => {
    const go = await fetch(BASE + '/auth/google', { redirect: 'manual' }), to = new URL(go.headers.get('location')), set = go.headers.get('set-cookie'), q = to.searchParams;
    const mine = cookie ?? set.split(';')[0], grant = Buffer.from(q.get('code_challenge') + '|' + q.get('nonce')).toString('base64url');
    const cb = await fetch(BASE + '/auth/google/callback?' + (tail || new URLSearchParams({ state: q.get('state'), code: grant, ...change })), { redirect: 'manual', headers: { cookie: mine } });
    return { to, set, at: cb.headers.get('location'), mine, done: await post('google/done', {}, { cookie: mine }) };
  };
  const w = await walk(), q = w.to.searchParams;
  ok(q.get('client_id') === ID && q.get('redirect_uri') === BASE + '/auth/google/callback' && q.get('scope') === 'openid email' && q.get('code_challenge_method') === 'S256', 'the player goes to Google with what it needs');
  ok(/HttpOnly/.test(w.set) && /SameSite=Lax/.test(w.set) && w.at === '/#google' && asked.get('redirect_uri') === BASE + '/auth/google/callback', 'the cookie is not for scripts, the key is not in the address');
  const gleb = w.done; ok(gleb.ok && gleb.key && gleb.email === 'gleb@gmail.com' && gleb.verified && gleb.name === '', 'an account is made by Google, its email proved');
  ok((await post('google/done', {}, { cookie: w.mine })).error === 'google-retry' && (await post('google/done', {})).error === 'google-retry', 'the way is walked once, and only by the browser with the cookie');
  ok(gleb.key && (await walk()).done.key === gleb.key, 'the second time it is the same account');
  ok((await post('login', { name: 'gleb@gmail.com', pass: 'whatever' })).error === 'google-only', 'without a password the login says where to go');
  ok((await walk({ cookie: 'dpils_google=' + 'x'.repeat(43) })).done.error === 'google-retry' && (await walk({ change: { state: 'x' } })).done.error === 'google-retry', 'a strange cookie or state gets nothing');
  ok((await walk({ tail: '' , change: { code: '' } })).done.error === 'google-failed', 'no code');
  const errs = []; for (const s of [{ aud: 'other' }, { nonce: 'other' }, { exp: 1 }, { iss: 'https://evil.example' }, { sub: '' }, { email_verified: false }]) { spoil = s; errs.push((await walk()).done.error); } spoil = {};
  ok(errs.join() === 'google-failed,google-failed,google-failed,google-failed,google-failed,google-email', 'a token for another game, another way, an old one, another issuer, an email not proved', errs.join());
  person = { sub: 'g-2', email: 'boris@example.com', email_verified: true };
  ok((await walk()).done.key === back.key && (await post('login', { name: 'boris@example.com', pass: 'new-parol' })).key === back.key, 'an account with a proved email is the same one, its password stays');
  person = { sub: 'g-3', email: 'anna@example.com', email_verified: true }; const aw = (await walk()).done;
  ok(aw.name === 'Анна' && aw.key !== anna.key && aw.id === anna.id && (await post('login', { name: 'Анна', pass: 'parol123' })).error === 'google-only' && (await get('me?key=' + anna.key)).status === 401, 'an email nobody proved goes to its owner: the password and the key set before are out');
  person = { sub: 'g-4', email: 'boris@example.com', email_verified: true }; ok((await walk()).done.error === 'email-taken', 'another Google account with the address of a linked one is refused');

  nextHour(); console.log('two accounts of one player:');
  fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify({ users: { 'лиса': { name: 'Лиса', salt: '00', hash: '00', key: 'b'.repeat(32), created: 1, seen: 1 } } }));
  const B = createAccounts({ file: path.join(dir, 'b.json') }), fresh = B.google({ sub: 'g-9', email: 'fox@example.com' }), fox = B.attach('b'.repeat(32), 'fox@example.com');
  ok(fox.name === 'Лиса' && B.count() === 1 && !B.byKey(fresh.key) && B.google({ sub: 'g-9', email: 'fox@example.com' }).key === fox.key, 'the one without a nick goes into the old one, Google with it');
  ok(B.remove('fox@example.com').name === 'Лиса' && B.count() === 0 && !B.hasEmail('fox@example.com') && !B.byKey(fox.key), 'an account removed by its email leaves nothing');

  console.log('the pages of the rules:');
  const legal = createLegal({ settings }), page = at => { let out = null; const taken = legal.route({ url: at, method: 'GET' }, { writeHead: (code, h) => { out = { code, type: h['content-type'] }; }, end: b => { out.text = b; } }); return taken ? out : null; };
  const blank = page('/privacy'); ok(blank.code === 200 && /html/.test(blank.type) && /скоро появятся/.test(blank.text) && !/\{\{|undefined|null/.test(blank.text + page('/terms/').text), 'both open before the owner is named, nothing is left unfilled');
  ok(!page('/') && !page('/privacy.html') && !page('/constructor'), 'every other address goes on to the game');
  ok(settings.update({ owner: { name: '', email: 'a@b.lv' } }).error === 'bad-owner-name' && settings.update({ owner: { name: 'X', email: 'nope' } }).error === 'bad-email', 'a name and an email are needed');
  ok(settings.update({ owner: { name: 'SIA <b>Лис</b>', email: 'Hello@Example.lv', reg: '4000', address: 'Rīgas iela 1' } }).ok && createAuthSettings({ file: path.join(dir, 'auth.json') }).owner?.email === 'hello@example.lv' && settings.google, 'the owner is kept in the file, the keys stay');
  const named = ['/privacy', '/terms'].map(p => page(p).text); ok(named.every(t => t.includes('mailto:hello@example.lv') && t.includes('SIA &#60;b&#62;Лис') && t.includes('Rīgas iela 1') && !/\{\{|undefined|скоро/.test(t)), 'both pages name the owner at once, as plain text');

  console.log('the limits:');
  ip++; const many = []; for (let k = 0; k < 31; k++) many.push((await post('login', { name: 'nobody', pass: 'x' })).status);
  ok(many.slice(0, 30).every(s => s === 401) && many[30] === 429, '30 tries in 10 minutes from one address');
  ip++; const sentTo = []; for (let k = 0; k < 7; k++) { sentTo.push((await post('forgot', { email: 'boris@example.com' })).error || 'ok'); wait(1.1); }
  ok(sentTo.join() === 'ok,ok,ok,ok,ok,rate,rate', 'five letters an hour to one address', sentTo.join());
  ip++; const from = []; for (let k = 0; k < 11; k++) from.push((await post('register', { email: `n${k}@example.com`, pass: 'parol123' })).error || 'ok');
  ok(from.slice(0, 10).every(x => x === 'ok') && from[10] === 'rate', 'ten letters an hour from one player');
  ok((await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'x-forwarded-for': '10.0.1.1' }, body: 'null' })).status === 400, 'a body that is no object');
  ok((createAuth({ accounts: null, settings }), true), 'without the accounts the doors still stand');
} catch (e) { fail++; realErr(e); }
console.error = realErr;
server.close(); smtp.close(); google.close(); server.closeAllConnections(); google.closeAllConnections();
fs.rmSync(dir, { recursive: true, force: true });
console.log(`auth tests: ${pass} ok, ${fail} failed`);
if (fail) process.exitCode = 1;

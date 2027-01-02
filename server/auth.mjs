/* The doors of the accounts (accounts.mjs): everything under /auth/. Every answer is JSON, { ok, … } or { ok: false, error }.
   An account in an answer is { name, key, id, email, verified }; the name is '' until the nick is chosen.
     GET  /auth/config                    { google, mail }: what is switched on (auth-settings.mjs)
     GET  /auth/me?key=                   is the key still good, and the account of it
     POST /auth/register {email, pass}    a new account: a letter with a code goes out and { ticket } comes back; without
                                          an SMTP server the account is made at once, its email not proved
     POST /auth/confirm  {ticket, code}   the code of a registration (the account is made here) or of an added email
     POST /auth/login    {name, pass}     by the email or by the nick
     POST /auth/forgot   {email}          a letter for a new password: { ticket }
     POST /auth/reset    {ticket, code, pass}
     POST /auth/resend   {ticket}         the letter once more, with a new code
     POST /auth/nick     {key, name}      the nick of the account, chosen once in the game
     POST /auth/email    {key, email}     an email for an account that has none proved: { ticket }, then /auth/confirm
     GET  /auth/google, /auth/google/callback, POST /auth/google/done   the way through Google, below

   A code is good only together with its ticket, and the ticket is known only to the page that asked for the letter: a
   stranger who asks for a code to somebody's address gets nothing from the code the owner of it types in. A code lives
   15 minutes and dies after 5 wrong tries; an address gets a letter a minute and five an hour at most.

   Google: the page goes to /auth/google, the server remembers the way under a random word in a cookie and sends the
   player to Google; Google brings him back to /auth/google/callback with a code, the server changes it for the id of the
   person (with its secret and PKCE) and sends the page to /#google, which asks /auth/google/done for the account. The key
   of the account is never in an address, and only the browser with the cookie gets it.

   The page may live on another address (legacy GitHub Pages), so the answers carry the CORS headers; the way through
   Google works only on the address of the settings. Limits per address of the player: 30 tries in 10 minutes, so a
   password cannot be guessed fast, and 10 letters an hour. */
import crypto from 'node:crypto';
import { addressOf } from './ac-network.mjs';
import { cleanEmail, hashPass, okPass } from './accounts.mjs';
import { codeLetter, sendMail } from './mail.mjs';

const MIN = 60000, CODE_MS = 15 * MIN, TRIES = 5, PAUSE_MS = MIN, WAY_MS = 10 * MIN, COOKIE = 'dpils_google';
const GOOGLE = { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', issuers: ['https://accounts.google.com', 'accounts.google.com'] };
const STATUS = { 'no-door': 404, taken: 409, 'email-taken': 409, 'bad-login': 401, 'google-only': 401, 'no-account': 401, 'no-email': 404, rate: 429, 'mail-wait': 429, off: 501, 'mail-off': 501, 'mail-failed': 502 };
const word = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url'), sha = s => crypto.createHash('sha256').update(s);

// at most n in ms for each who: true while there is room
function limiter(n, ms, now) {
  const seen = new Map();
  return who => {
    const t = now(); let h = seen.get(who);
    if (!h || t - h.t > ms) { h = { n: 0, t }; seen.set(who, h); }
    if (seen.size > 4096) for (const [k, v] of seen) if (t - v.t > ms) seen.delete(k);
    return ++h.n <= n;
  };
}

export function createAuth({ accounts: ACC, settings, send = sendMail, endpoints = GOOGLE, now = Date.now }) {
  const tries = limiter(30, 10 * MIN, now), nicks = limiter(60, 10 * MIN, now), letters = limiter(10, 60 * MIN, now), mailbox = limiter(5, 60 * MIN, now);
  const lastTo = new Map();   // email → when its last letter went
  const ways = new Map();     // the word of the cookie → a way through Google under way

  /* ---- the codes ---- */
  const codes = ACC ? ACC.codes : {}, hashOf = (ticket, code) => sha(ticket + ':' + code).digest('hex');
  function sweep() {
    const t = now();
    for (const [k, c] of Object.entries(codes)) if (t > c.until) { delete codes[k]; ACC.changed(); }
    for (const [k, at] of lastTo) if (t - at > PAUSE_MS) lastTo.delete(k);
    for (const [k, w] of ways) if (t - w.at > WAY_MS) ways.delete(k);
  }
  async function letter(ticket, entry, ip) {
    sweep();
    const t = now(), wait = (lastTo.get(entry.email) ?? -Infinity) + PAUSE_MS - t;
    if (wait > 0) return { error: 'mail-wait', left: Math.ceil(wait / 1000) };
    if (!letters(ip) || !mailbox(entry.email)) return { error: 'rate' };
    lastTo.set(entry.email, t);   // before the sending: two asks at once are one letter
    const code = String(crypto.randomInt(1e6)).padStart(6, '0');
    try { await send(settings.smtp, entry.email, codeLetter(entry.kind, code, CODE_MS / MIN)); }
    catch (e) { lastTo.delete(entry.email); console.error('auth: the letter was not sent:', e.message); return { error: 'mail-failed' }; }
    codes[ticket] = { ...entry, code: hashOf(ticket, code), tries: 0, until: now() + CODE_MS }; ACC.changed(); ACC.save();
    return { ticket, email: entry.email, left: PAUSE_MS / 1000 };
  }
  // the letter a ticket and a code belong to; a wrong code is counted, the last one kills it
  function check(ticket, code, kinds) {
    sweep();
    const c = typeof ticket === 'string' && Object.hasOwn(codes, ticket) ? codes[ticket] : null;
    if (!c || !kinds.includes(c.kind) || c.tries >= TRIES) return { error: 'code-dead' };
    const got = Buffer.from(hashOf(ticket, String(code ?? '').replace(/\D/g, ''))), want = Buffer.from(c.code);
    if (crypto.timingSafeEqual(got, want)) return c;
    c.tries++; ACC.changed();
    return { error: c.tries >= TRIES ? 'code-dead' : 'bad-code' };
  }
  const spend = ticket => { delete codes[ticket]; ACC.changed(); };

  /* ---- the doors that take a body ---- */
  const posts = {
    async register(m, ip) {
      const email = cleanEmail(m.email);
      if (!email) return { error: 'bad-email' };
      if (!okPass(m.pass)) return { error: 'bad-pass' };
      if (ACC.hasEmail(email)) return { error: 'email-taken' };
      const secret = await hashPass(m.pass);
      return settings.smtp ? letter(word(), { kind: 'register', email, ...secret }, ip) : ACC.create({ email, ...secret });
    },
    confirm(m) {
      const c = check(m.ticket, m.code, ['register', 'email']); if (c.error) return c;
      const r = c.kind === 'email' ? ACC.attach(c.key, c.email) : ACC.create({ email: c.email, verified: true, salt: c.salt, hash: c.hash });
      spend(m.ticket); return r;
    },
    login: m => ACC.login(m.name ?? m.email, m.pass),
    forgot(m, ip) {
      const email = cleanEmail(m.email);
      if (!settings.smtp) return { error: 'mail-off' };
      if (!email) return { error: 'bad-email' };
      if (!ACC.hasEmail(email)) return { error: 'no-email' };   // the registration tells it anyway; hiding it here would only leave a mistyped address waiting
      return letter(word(), { kind: 'reset', email }, ip);
    },
    async reset(m) {
      if (!okPass(m.pass)) return { error: 'bad-pass' };   // before the code: a short password must not spend it
      const c = check(m.ticket, m.code, ['reset']); if (c.error) return c;
      spend(m.ticket);
      return ACC.recover(c.email, await hashPass(m.pass));
    },
    resend(m, ip) {
      if (!settings.smtp) return { error: 'mail-off' };
      const c = typeof m.ticket === 'string' && Object.hasOwn(codes, m.ticket) ? codes[m.ticket] : null;
      return c ? letter(m.ticket, c, ip) : { error: 'code-dead' };
    },
    nick: m => ACC.setNick(m.key, m.name),
    email(m, ip) {
      const who = ACC.byKey(m.key), email = cleanEmail(m.email);
      if (!who) return { error: 'no-account' };
      if (!settings.smtp) return { error: 'mail-off' };
      if (who.verified) return { error: 'email-set' };
      if (!email) return { error: 'bad-email' };
      return letter(word(), { kind: 'email', email, key: m.key }, ip);
    },
    'google/done'(m, ip, req) {
      const id = cookieOf(req), way = ways.get(id);
      if (!way || !(way.key || way.error)) return { error: 'google-retry' };
      ways.delete(id);
      const who = way.key && ACC.byKey(way.key);
      return who ? { ...who, key: way.key } : { error: way.error || 'google-retry' };
    },
  };

  /* ---- the way through Google ---- */
  const cookieOf = req => (new RegExp('(?:^|;\\s*)' + COOKIE + '=([\\w-]{43})(?:;|$)').exec(req.headers.cookie || '') || [])[1];
  const go = (res, to, cookie) => { res.writeHead(302, { location: to, 'cache-control': 'no-store', ...(cookie ? { 'set-cookie': cookie } : {}) }); res.end(); };
  const back = () => settings.site + '/auth/google/callback';
  function toGoogle(req, res, url) {
    const g = settings.google; if (!g) return go(res, '/#login');
    // the cookie must be of the address Google brings the player back to; once: a proxy may tell another name of it
    if (req.headers.host !== new URL(settings.site).host && !url.searchParams.has('here')) return go(res, settings.site + '/auth/google?here=1');
    sweep(); if (ways.size > 5000) ways.delete(ways.keys().next().value);   // the oldest goes
    const id = word(), way = { at: now(), verifier: word(), nonce: word() }; ways.set(id, way);
    go(res, endpoints.auth + '?' + new URLSearchParams({ client_id: g.id, redirect_uri: back(), response_type: 'code', scope: 'openid email', state: id, nonce: way.nonce, prompt: 'select_account',
      code_challenge: sha(way.verifier).digest('base64url'), code_challenge_method: 'S256' }),
    `${COOKIE}=${id}; Path=/auth/google; Max-Age=${WAY_MS / 1000}; HttpOnly; SameSite=Lax${settings.site.startsWith('https:') ? '; Secure' : ''}`);
  }
  async function fromGoogle(req, res, url) {
    const q = url.searchParams, id = cookieOf(req), way = ways.get(id);
    if (way && q.get('state') === id && !way.used && now() - way.at <= WAY_MS) {
      way.used = true;
      if (q.get('error') || !q.get('code')) way.error = q.get('error') === 'access_denied' ? 'google-denied' : 'google-failed';
      else try { Object.assign(way, await personOf(q.get('code'), way)); } catch (e) { way.error = 'google-failed'; console.error('auth: google:', e.message); }
    }
    go(res, '/#google');
  }
  /* The code for the person: the answer comes straight from Google over TLS, asked with the secret of the client, so the
     id_token in it is Google's own; what is checked is that it is for this game, for this way and still good. */
  async function personOf(code, way) {
    const g = settings.google; if (!g) throw new Error('switched off');
    const r = await fetch(endpoints.token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({ client_id: g.id, client_secret: g.secret, code, code_verifier: way.verifier, grant_type: 'authorization_code', redirect_uri: back() }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || typeof j.id_token !== 'string') throw new Error('HTTP ' + r.status + ' ' + String(j.error || 'no id_token').slice(0, 100));
    const p = JSON.parse(Buffer.from(j.id_token.split('.')[1] || '', 'base64url').toString('utf8'));
    if (!endpoints.issuers.includes(p.iss) || p.aud !== g.id || p.nonce !== way.nonce || !(p.exp * 1000 > now()) || typeof p.sub !== 'string' || !p.sub) throw new Error('a wrong id_token');
    const email = cleanEmail(p.email);
    if (!email || p.email_verified !== true) return { error: 'google-email' };
    const u = ACC.google({ sub: p.sub, email }); ACC.save();
    return u.error ? { error: u.error } : { key: u.key };
  }

  /* ---- the route ---- */
  function reply(res, r) {
    res.writeHead(r.error ? STATUS[r.error] || 400 : 200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    res.end(JSON.stringify(r.error ? { ok: false, error: r.error, left: r.left } : { ok: true, ...r }));
  }
  function route(req, res) {
    const url = new URL(req.url, 'http://x'), door = url.pathname.slice('/auth/'.length), ip = addressOf(req);
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' }); res.end(); return; }
    if (!ACC) return reply(res, { error: 'off' });
    if (req.method === 'GET') {
      if (door === 'config') return reply(res, { google: !!settings.google, mail: !!settings.smtp });
      if (door === 'google') return toGoogle(req, res, url);
      if (door === 'google/callback') return void fromGoogle(req, res, url);
      const u = door === 'me' ? ACC.byKey(url.searchParams.get('key') || '') : null;
      return reply(res, door !== 'me' ? { error: 'no-door' } : u ? { name: u.name, id: u.id, email: u.email, verified: u.verified } : { error: 'no-account' });
    }
    if (req.method !== 'POST' || !Object.hasOwn(posts, door)) return reply(res, { error: 'no-door' });
    if (!(door === 'nick' ? nicks : tries)(ip)) return reply(res, { error: 'rate' });
    let body = '';
    req.on('data', c => { body += c; if (body.length > 4096 && !res.writableEnded) { reply(res, { error: 'bad-request' }); req.destroy(); } });
    req.on('end', async () => {
      if (res.writableEnded) return;
      let m; try { m = JSON.parse(body || '{}'); } catch (e) { m = null; }
      if (!m || typeof m !== 'object') return reply(res, { error: 'bad-request' });
      let r; try { r = await posts[door](m, ip, req); } catch (e) { console.error('auth:', e); r = { error: 'internal' }; }
      if (!r.error) ACC.save();
      reply(res, r);
    });
  }
  return { route };
}

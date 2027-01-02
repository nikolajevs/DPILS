/* The keys of the sign-in: what the server needs to send the letters with the codes (an SMTP server) and to let players
   in through Google. The owner types them into the admin panel (the tab «Вход и почта», admin.mjs), they work at once,
   without a restart, and live in a file of their own, readable by the server alone: auth.json next to accounts.json,
   AUTH=<file> in the environment moves it. Nothing in the repository and nothing in the page: view() tells the panel
   only whether a secret is set. Without the SMTP server the page registers without a letter and has no «Забыли пароль?»;
   without the keys of Google there is no button of it (GET /auth/config, auth.mjs).
     site    the address of the page as the players open it, https://dvinsk.lat: Google brings the player back there
     google  { id, secret } of the OAuth client (console.cloud.google.com)
     smtp    { host, port, user, pass, from }: 465 and 2465 speak TLS from the start, the others must go over to it
     owner   { name, email, reg, address }: who answers for the site, shown to everybody on /privacy and /terms (legal.mjs) */
import fs from 'node:fs';
import path from 'node:path';
import { cleanEmail } from './accounts.mjs';

const str = (v, max) => String(v ?? '').trim().slice(0, max);
export function siteOf(v) {
  try { const u = new URL(str(v, 200)); return u.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(u.hostname) ? u.origin : ''; } catch (e) { return ''; }
}

export function createAuthSettings({ file } = {}) {
  let data = {};
  if (file) { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (j && typeof j === 'object') data = j; } catch (e) { /* no file yet */ } }
  function save() {
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data, null, 1), { mode: 0o600 }); fs.renameSync(tmp, file);
  }
  const view = () => ({
    site: data.site || '',
    google: data.google ? { id: data.google.id, secret: true } : null,
    smtp: data.smtp ? { host: data.smtp.host, port: data.smtp.port, user: data.smtp.user, from: data.smtp.from, pass: true } : null,
    owner: data.owner || null,
  });
  /* A patch from the panel: { site, google, smtp, owner }, null switches a part off. A secret left empty stays as it was, but
     only for the same client or the same server and user: else the old one would be sent to a stranger. */
  function update(m) {
    const next = { ...data };
    if (m.site !== undefined) { next.site = siteOf(m.site); if (!next.site) return { error: 'bad-site' }; }
    if (m.google === null) delete next.google;
    else if (m.google) {
      const id = str(m.google.id, 200), old = data.google?.id === id ? data.google.secret : '', secret = str(m.google.secret, 200) || old;
      if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(id)) return { error: 'bad-google-id' };
      if (!secret) return { error: 'bad-google-secret' };
      next.google = { id, secret };
    }
    if (m.smtp === null) delete next.smtp;
    else if (m.smtp) {
      const host = str(m.smtp.host, 200).toLowerCase(), port = Math.round(+m.smtp.port), user = str(m.smtp.user, 200), from = cleanEmail(m.smtp.from);
      const same = data.smtp && data.smtp.host === host && data.smtp.user === user, pass = str(m.smtp.pass, 500) || (same ? data.smtp.pass : '');
      if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host)) return { error: 'bad-smtp-host' };
      if (!(port > 0 && port < 65536)) return { error: 'bad-smtp-port' };
      if (!user || !pass) return { error: 'bad-smtp-user' };
      if (!from) return { error: 'bad-smtp-from' };
      next.smtp = { host, port, user, pass, from };
    }
    if (m.owner === null) delete next.owner;
    else if (m.owner) {
      const name = str(m.owner.name, 120), email = cleanEmail(m.owner.email);
      if (!name) return { error: 'bad-owner-name' };
      if (!email) return { error: 'bad-email' };
      next.owner = { name, email, reg: str(m.owner.reg, 60), address: str(m.owner.address, 200) };
    }
    if (next.google && !next.site) return { error: 'bad-site' };
    const before = data; data = next;
    try { save(); } catch (e) { data = before; console.error('auth settings not saved:', e.message); return { error: 'not-saved' }; }
    return { ok: true };
  }
  return { update, view, get site() { return data.site || ''; }, get google() { return data.google || null; }, get smtp() { return data.smtp || null; }, get owner() { return data.owner || null; } };
}

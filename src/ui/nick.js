import { account, setAccount } from '../game/identity.js';
import { serverHttp, serverReady } from '../game/server.js';

/* ---------- the nick of a new account ----------
   The registration asks only for an email and a password (src/ui/auth.js). The nick is chosen in the game, when it is
   needed for the first time: before the lobby, the stash, the team. Those go through withNick — at once when the
   account has a nick, else after this dialog. The server keeps the nick for good (/auth/nick, server/accounts.mjs): the
   teams, the stash and the bans go by it, and it refuses a fight without one. Like auth.js it needs no city data. */
const $ = id => document.getElementById(id);
const box = $('nickBox'), input = $('nickIn'), msg = $('nickMsg'), go = $('nickGo');
const ERR = {
  'bad-name': 'Ник — от 2 до 16 символов, хотя бы одна буква или цифра. Можно пробел, точку, дефис и подчёркивание.',
  taken: 'Этот ник уже занят. Если он ваш, выйдите и войдите по нику и паролю, а потом привяжите email.',
  'no-account': 'Аккаунт не найден. Обновите страницу и войдите заново.',
  rate: 'Слишком много попыток. Подождите несколько минут.',
};
let next = null;

export function withNick(f) {
  const a = account();
  if (!a || a.name) { f(); return; }   // without an account the login screen is in front anyway
  next = f;
  if (box.open) return;
  input.value = ''; say('');
  box.showModal(); input.focus();
}
function say(text) {
  msg.textContent = text;
  if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
}
function close() { next = null; box.close(); }
input.oninput = () => say('');
$('nickCancel').onclick = close;
box.addEventListener('cancel', e => { e.preventDefault(); if (!go.disabled) close(); });
box.addEventListener('keydown', e => e.stopPropagation());   // the keys of the lobby and of the fight stay out
$('nickForm').onsubmit = async e => {
  e.preventDefault();
  if (go.disabled) return;
  const a = account(), name = input.value.trim();
  if (name.length < 2 || !/[\p{L}\p{N}]/u.test(name) || /[^\p{L}\p{N} _.-]/u.test(name)) { say(ERR['bad-name']); input.focus(); return; }
  go.disabled = true; say('');
  try {
    await serverReady;
    const r = await fetch(serverHttp() + '/auth/nick', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: a && a.key, name }), signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.ok) { say(ERR[j?.error] || 'Сервер ответил ошибкой (HTTP ' + r.status + ').'); input.focus(); return; }
    setAccount({ ...a, name: j.name });
    $('mpName').value = j.name;
    window.dispatchEvent(new Event('dpils-account'));
    const f = next; close(); if (f) f();
  } catch (err) { say('Сервер не отвечает. Попробуйте ещё раз через минуту.'); }
  finally { go.disabled = false; }
};

import { account, setAccount, clearAccount } from '../game/identity.js';
import { serverReady, serverUrl, serverHttp } from '../game/server.js';

/* ---------- the login and registration page: the first stage of the page ----------
   A full-screen card over the city, in the style of the start card. It opens from the start card («Войти /
   регистрация» in the online section) or straight by the address of the page: #login or #register. The accounts live
   on the game server (server/accounts.mjs): the page asks /auth/login or /auth/register with the nick and the
   password, and the server answers with the secret key of the account — the same key the leaderboard knows the player
   by (identity.js), so the results follow the account to any browser. An account is mandatory: without one the page
   opens this card as a gate — no guest button, no close, no Escape — and every game starts only after a login or a
   registration; the server too refuses a join whose key is not an account key (server/game.mjs). There is one server,
   the page's own address (src/game/server.js): registration and login always go to it, there is no server field.

   The login is the first stage, not a popup over the start card: src/boot.js loads this module before the city data
   and waits for authReady below, so a new visitor sees the login screen immediately and NOT ONE city file is asked
   for until the login or the registration succeeds — the download and the build start only then. The start screen shows loading progress first,
   then the main menu once the city is ready. To run this early the
   module does not import core/env.js — that one needs the city data and three.js — so its only helper, $, is local. */
const $ = id => document.getElementById(id);
// the account changed (a login, a logout, a key the server forgot): the connections that live on it start anew (src/game/social.js)
const changed = () => window.dispatchEvent(new Event('dpils-account'));
const overlay = $('auth'), form = $('authForm'), msg = $('authMsg'), title = $('authTitle'), hint = $('authHint'), goBtn = $('authGo');
const nameIn = $('authName'), passIn = $('authPass'), pass2In = $('authPass2'), pass2Row = $('authPass2Row');
const tabLogin = $('authTabLogin'), tabReg = $('authTabReg');
let mode = 'login', mandatory = false;   // mandatory: the gate over the start card, closed only by a successful auth
/* the gate of the loader: src/boot.js awaits this before it downloads the city data and builds the world. It opens
   for a saved account (a login already made — verify() below only re-checks it in the background) and for a fresh
   login or registration (passGate in onsubmit). A visitor without an account keeps it closed: no file, no build. */
let passGate;
export const authReady = new Promise(r => { passGate = r; });

const ERRORS = {
  'bad-name': 'Укажите ник из 2–16 символов хотя бы с одной буквой или цифрой. Допустимы также пробел, точка, дефис и подчёркивание.',
  'bad-pass': 'Введите пароль от 6 до 128 символов.',
  taken: 'Этот ник уже занят на сервере.',
  'bad-login': 'Неверный ник или пароль.',
  'no-account': 'Аккаунт не найден — войдите заново.',
  rate: 'Слишком много попыток. Подождите несколько минут.',
  off: 'На сервере выключены аккаунты — играть нельзя, пока владелец их не включит.',
  'bad-request': 'Сервер не понял запрос.'
};

// Only load the next scene while the account screen is visible. Keep the current picture on
// screen until the other layer is decoded, including on a slow connection.
const scenes = [
  ['Николаевские ворота', 'auth'],
  ['Церковная горка', 'start'],
  ['Берег Даугавы', 'lobby'],
];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const pictures = [$('authArt'), $('authArtAlt')], captions = $('authPlace').children;
let scene = 0, visible = 0, slideTimer;
function scheduleSlide() {
  clearTimeout(slideTimer);
  slideTimer = null;
  if (overlay.hidden || document.hidden || motion.matches) return;
  slideTimer = setTimeout(async () => {
    const timer = slideTimer, next = 1 - visible;
    scene = (scene + 1) % scenes.length;
    const [place, art] = scenes[scene];
    pictures[next].src = './textures/' + art + '-daugavpils.webp';
    try { await pictures[next].decode(); }
    catch { if (timer === slideTimer) scheduleSlide(); return; }
    if (timer !== slideTimer) return;
    captions[next].textContent = place;
    captions[visible].setAttribute('aria-hidden', 'true');
    captions[next].removeAttribute('aria-hidden');
    overlay.classList.toggle('auth-alt', next === 1);
    visible = next;
    scheduleSlide();
  }, 15000);
}
motion.addEventListener('change', scheduleSlide);
document.addEventListener('visibilitychange', scheduleSlide);

function reveal(button, visible) {
  const field = $(button.getAttribute('aria-controls'));
  field.type = visible ? 'text' : 'password';
  button.setAttribute('aria-pressed', String(visible));
  button.title = visible ? 'Скрыть пароль' : button.getAttribute('aria-label');
}
const eyes = form.querySelectorAll('.auth-reveal');
for (const button of eyes) button.onclick = () => reveal(button, button.getAttribute('aria-pressed') !== 'true');
function resetPasswords() {
  for (const button of eyes) reveal(button, false);
  passIn.value = pass2In.value = '';
}

function clearError() {
  msg.textContent = '';
  if (msg.parentNode !== form) goBtn.before(msg);
  for (const field of form.querySelectorAll('[aria-invalid]')) {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  }
}
function fieldError(field, message) {
  const group = field.closest('.auth-field');
  group.append(msg);
  msg.textContent = message;
  field.setAttribute('aria-invalid', 'true');
  field.setAttribute('aria-describedby', msg.id);
  field.focus({ preventScroll: true });
  group.scrollIntoView({ block: 'nearest' });
}
form.addEventListener('input', clearError);

function setMode(m) {
  mode = m === 'register' ? 'register' : 'login';
  const reg = mode === 'register';
  tabLogin.setAttribute('aria-pressed', String(!reg));
  tabReg.setAttribute('aria-pressed', String(reg));
  title.textContent = reg ? 'Новый аккаунт' : 'Ваш аккаунт';
  hint.textContent = reg ? 'Другие игроки увидят ваш ник в бою.' : 'Введите свой игровой ник и пароль.';
  $('authAction').textContent = reg ? 'Создать аккаунт' : 'Войти в игру';
  $('authPassHint').hidden = $('authNameHint').hidden = !reg;
  nameIn.placeholder = reg ? 'Например, DvinskFox' : 'Введите ник';
  passIn.placeholder = reg ? 'Придумайте пароль' : 'Введите пароль';
  passIn.autocomplete = reg ? 'new-password' : 'current-password';
  pass2In.required = reg;
  pass2In.disabled = pass2Row.hidden = !reg;
  clearError();
  try { history.replaceState(null, '', '#' + mode); } catch (e) {}
}
function switchTab(next) {
  if (mode === next || goBtn.disabled) return;
  resetPasswords();
  setMode(next);
}
function open(m, force) {
  mandatory = !!force;
  $('authBtns').hidden = mandatory;
  setMode(m);
  const a = account();
  if (!nameIn.value) nameIn.value = (a && a.name) || $('mpName').value || '';
  resetPasswords();
  overlay.hidden = false;
  $('start').hidden = true;
  overlay.scrollTop = 0;
  scheduleSlide();
  if (!matchMedia('(pointer: coarse)').matches) (nameIn.value ? passIn : nameIn).focus({ preventScroll: true });
}
function close() {
  if (mandatory) return;   // the gate has no way out except a successful login or registration
  resetPasswords();
  overlay.hidden = true;
  scheduleSlide();
  $('start').hidden = false;   // show loading progress or, if already loaded, the main menu
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
}

/* the account row of the start card */
function renderAcct() {
  const a = account(), state = $('acctState'), btn = $('bAuth');
  state.textContent = '';
  if (a) {
    const b = document.createElement('b'); b.textContent = a.name;
    state.append('Аккаунт: ', b);
    btn.textContent = 'Выйти';
  } else {
    state.textContent = 'Аккаунт обязателен: создайте его или войдите, чтобы играть.';
    btn.textContent = 'Войти / регистрация';
  }
}

/* is the saved account still valid on the server (only an explicit 401 drops it: an old server without /auth answers 404).
   It waits for the address of the server (serverReady): on localhost the page may come from a plain static server, and
   asked before the /health probe had settled, the check went to it instead of the game and came back 404. */
async function verify() {
  const a = account(); if (!a) return;
  try {
    await serverReady;
    const r = await fetch(serverHttp() + '/auth/me?key=' + encodeURIComponent(a.key), { cache: 'no-store' });
    if (r.status === 401) { clearAccount(); renderAcct(); changed(); open('login', true); return; }
    if (r.ok) { const j = await r.json(); if (j && j.ok && j.name && j.name !== a.name) { setAccount({ ...a, name: j.name }); renderAcct(); } }
  } catch (e) { /* the server is not answering now: keep the account */ }
}

function setBusy(busy) {
  goBtn.disabled = tabLogin.disabled = tabReg.disabled = $('authClose').disabled = busy;
  nameIn.readOnly = passIn.readOnly = pass2In.readOnly = busy;
  form.setAttribute('aria-busy', String(busy));
  $('authAction').textContent = mode === 'register'
    ? (busy ? 'Создаю аккаунт…' : 'Создать аккаунт')
    : (busy ? 'Вхожу…' : 'Войти в игру');
}

form.onsubmit = async e => {
  e.preventDefault();
  if (goBtn.disabled) return;
  clearError();
  const name = nameIn.value.trim(), pass = passIn.value;
  if (!name) return fieldError(nameIn, 'Введите ник.');
  if (mode === 'register') {
    // The server strips unsupported characters. Show them as an error before creating a different nick.
    if (name.length < 2 || !/[\p{L}\p{N}]/u.test(name) || /[^\p{L}\p{N} _.-]/u.test(name)) return fieldError(nameIn, ERRORS['bad-name']);
    if (pass.length < 6) return fieldError(passIn, ERRORS['bad-pass']);
    if (!pass2In.value) return fieldError(pass2In, 'Повторите пароль.');
    if (pass !== pass2In.value) return fieldError(pass2In, 'Пароли не совпадают.');
  } else if (!pass) return fieldError(passIn, 'Введите пароль.');
  setBusy(true);
  try {
    const base = serverHttp();
    const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
    let r;
    try { r = await fetch(base + (mode === 'register' ? '/auth/register' : '/auth/login'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, pass }), signal: c.signal }); }
    finally { clearTimeout(t); }
    if (r.status === 404) { msg.textContent = 'Сервер ещё не поддерживает аккаунты — его нужно обновить.'; return; }
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.ok) {
      if (j?.error === 'taken' || j?.error === 'bad-name') return fieldError(nameIn, ERRORS[j.error]);
      if (j?.error === 'bad-pass') return fieldError(passIn, ERRORS[j.error]);
      msg.textContent = ERRORS[j?.error] || 'Сервер ответил ошибкой (HTTP ' + r.status + ').';
      return;
    }
    setAccount({ url: serverUrl(), name: j.name, key: j.key, at: Date.now() });
    $('mpName').value = j.name; changed();
    renderAcct(); mandatory = false; close();
    passGate();   // the login succeeded: now the city data and the world may load (src/boot.js)
    $('mpMsg').textContent = 'Вы вошли как ' + j.name + '. Результаты боя будут в таблице лидеров этого сервера.';
  } catch (err) {
    msg.textContent = 'Сервер не отвечает. Попробуйте ещё раз через минуту.';
  } finally { setBusy(false); }
};

tabLogin.onclick = () => switchTab('login');
tabReg.onclick = () => switchTab('register');
$('authClose').onclick = close;
$('bAuth').onclick = () => {
  if (account()) { clearAccount(); renderAcct(); changed(); $('mpMsg').textContent = 'Вы вышли из аккаунта. Чтобы играть, войдите снова или создайте новый аккаунт.'; open('login', true); }
  else open('login', true);
};
/* the game calls this when the server refused the key (mp.js) */
export function requireAccount() {
  open(account() ? 'login' : 'register', true);
}
window.addEventListener('keydown', e => { if (e.key === 'Escape' && !overlay.hidden && !goBtn.disabled) close(); });

renderAcct(); verify();
const hash = location.hash.replace('#', '');
if (hash === 'login' || hash === 'register') open(hash, !account());
else if (!account()) open('register', true);   // a new visitor creates an account before any game
if (account()) passGate();   // a saved account is a login already made: the loader may go at once
// a link to #login / #register on the already open page is a same-document navigation: no module runs again
window.addEventListener('hashchange', () => {
  const h = location.hash.replace('#', '');
  if (goBtn.disabled) { history.replaceState(null, '', '#' + mode); return; }
  if (h === 'login' || h === 'register') open(h, !account());
});

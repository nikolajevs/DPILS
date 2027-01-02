import { account, setAccount, clearAccount } from '../game/identity.js';
import { serverReady, serverUrl, serverHttp } from '../game/server.js';
import { withNick } from './nick.js';

/* ---------- the login and registration page: the first stage of the page ----------
   A full-screen card over the city, in the style of the start card. It opens by itself for a visitor without an account,
   from the start card («Выйти», «Привязать email») or straight by the address of the page: #login or #register. The
   accounts live on the game server (server/accounts.mjs, its doors — server/auth.mjs): the page sends the email and the
   password, and the server answers with the secret key of the account, kept in the browser (identity.js), so the results
   follow the account to any browser. An account is mandatory: without one the page opens this card as a gate — no guest
   button, no close, no Escape — and every game starts only after a login or a registration; the server too refuses a
   join whose key is not an account key (server/game.mjs). There is one server, the page's own address
   (src/game/server.js): registration and login always go to it, there is no server field.

   One form, a few steps (STEPS): login and register; confirm — the code from the letter that proves the email of a new
   account; forgot and reset — a new password by a code; email and attach — an email for an account that has none proved
   (those made with a nick before the emails). The step that waits for a code is kept in sessionStorage: on a phone the
   player goes to his mail, and the browser may throw the page out meanwhile. What the server can do — send letters, let
   in through Google — it says at /auth/config, and the page shows only that. The way through Google leaves the page for
   /auth/google and comes back to #google. The nick is not asked here but in the game (src/ui/nick.js).

   The login is the first stage, not a popup over the start card: src/boot.js loads this module before the city data
   and waits for authReady below, so a new visitor sees the login screen immediately and NOT ONE city file is asked
   for until the login or the registration succeeds — the download and the build start only then. The start screen shows loading progress first,
   then the main menu once the city is ready. To run this early the
   module does not import core/env.js — that one needs the city data and three.js — so its only helper, $, is local. */
const $ = id => document.getElementById(id);
// the account changed (a login, a logout, a nick, a key the server forgot): the connections that live on it start anew (src/game/social.js)
const changed = () => window.dispatchEvent(new Event('dpils-account'));
const overlay = $('auth'), form = $('authForm'), msg = $('authMsg'), title = $('authTitle'), hint = $('authHint'), goBtn = $('authGo');
const whoIn = $('authWho'), codeIn = $('authCode'), passIn = $('authPass'), resend = $('authResend'), backBtn = $('authClose');
const tabLogin = $('authTabLogin'), tabReg = $('authTabReg');
const sent = () => `Мы отправили код на ${letter.email}. Если письма нет, загляните в «Спам».`;
/* door: where the form goes; who, code, pass: the fields of the step (pass: its placeholder; fresh: a new password);
   next: the step after the letter has gone; back: the step of «Назад», '' — out of the card */
const STEPS = {
  login:    { door: 'login', title: 'Ваш аккаунт', hint: 'Введите email и пароль.', go: 'Войти в игру', busy: 'Вхожу…', who: 'Email или ник', pass: 'Введите пароль' },
  register: { door: 'register', title: 'Новый аккаунт', hint: 'Ник вы выберете уже в игре.', go: 'Создать аккаунт', busy: 'Создаю аккаунт…', who: 'Email', pass: 'Придумайте пароль', fresh: true, next: 'confirm' },
  confirm:  { door: 'confirm', title: 'Проверьте почту', hint: sent, go: 'Подтвердить', busy: 'Проверяю код…', code: true, back: 'register' },
  forgot:   { door: 'forgot', title: 'Забыли пароль?', hint: 'Введите email аккаунта, и мы отправим на него код.', go: 'Отправить код', busy: 'Отправляю…', who: 'Email', next: 'reset', back: 'login' },
  reset:    { door: 'reset', title: 'Новый пароль', hint: sent, go: 'Сохранить и войти', busy: 'Сохраняю…', code: true, pass: 'Придумайте новый пароль', fresh: true, back: 'forgot' },
  email:    { door: 'email', title: 'Ваш email', hint: 'С ним можно войти и восстановить пароль. Мы отправим на него код.', go: 'Отправить код', busy: 'Отправляю…', who: 'Email', next: 'attach', back: '' },
  attach:   { door: 'confirm', title: 'Проверьте почту', hint: sent, go: 'Подтвердить', busy: 'Проверяю код…', code: true, back: 'email' },
};
let mode = 'login', mandatory = false;   // mandatory: the gate over the start card, closed only by a successful auth
let letter = null;                       // the letter under way: { mode, ticket, email, at, again } — again: when the next one may be asked for
let can = { google: false, mail: false };   // what the server can do; the last answer is kept, so the card does not change under the hand
try { can = { ...can, ...JSON.parse(localStorage.getItem('dpils.signin') || '{}') }; } catch (e) {}
/* the gate of the loader: src/boot.js awaits this before it downloads the city data and builds the world. It opens
   for a saved account (a login already made — verify() below only re-checks it in the background) and for a fresh
   login or registration (signedIn). A visitor without an account keeps it closed: no file, no build. */
let passGate;
export const authReady = new Promise(r => { passGate = r; });

const ERRORS = {
  'bad-email': 'Проверьте email: нужен адрес вида name@example.com.',
  'email-taken': 'На этот email уже есть аккаунт. Войдите или восстановите пароль.',
  'no-email': 'Аккаунта с таким email нет.',
  'email-set': 'К аккаунту уже привязан email.',
  'bad-pass': 'Введите пароль от 6 до 128 символов.',
  'bad-login': 'Неверный email, ник или пароль.',
  'google-only': 'Этот аккаунт создан через Google. Войдите через Google или задайте пароль через «Забыли пароль?».',
  'bad-code': 'Неверный код. Проверьте последнее письмо.',
  'code-dead': 'Этот код больше не действует. Запросите новый.',
  'mail-failed': 'Не удалось отправить письмо. Проверьте адрес и попробуйте ещё раз.',
  'mail-off': 'Сервер пока не отправляет письма. Попробуйте позже.',
  'google-denied': 'Вход через Google отменён.',
  'google-failed': 'Google не подтвердил вход. Попробуйте ещё раз.',
  'google-retry': 'Вход через Google не завершился. Попробуйте ещё раз.',
  'google-email': 'Google не подтвердил email этого аккаунта. Войдите по паролю.',
  'no-account': 'Аккаунт не найден. Войдите заново.',
  rate: 'Слишком много попыток. Подождите несколько минут.',
  off: 'На сервере выключены аккаунты. Играть нельзя, пока владелец их не включит.',
  'bad-request': 'Сервер не понял запрос.'
};
const errorText = (j, status) => j?.error === 'mail-wait' ? `Письмо уже отправлено. Новое можно запросить через ${j.left} с.` : ERRORS[j?.error] || 'Сервер ответил ошибкой (HTTP ' + status + ').';
const fieldOf = error => ({ 'bad-email': whoIn, 'email-taken': whoIn, 'no-email': whoIn, 'bad-pass': passIn, 'bad-code': codeIn, 'code-dead': codeIn })[error];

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
const eye = form.querySelector('.auth-reveal');
eye.onclick = () => reveal(eye, eye.getAttribute('aria-pressed') !== 'true');
function resetPassword() { reveal(eye, false); passIn.value = ''; }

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
function fail(j, status) {
  const field = fieldOf(j?.error), text = errorText(j, status);
  clearError();
  if (field && !field.closest('.auth-field').hidden) fieldError(field, text); else msg.textContent = text;
}
form.addEventListener('input', clearError);

/* ---------- the steps ---------- */
function keepLetter() {
  try { if (letter) sessionStorage.setItem('dpils.letter', JSON.stringify(letter)); else sessionStorage.removeItem('dpils.letter'); } catch (e) {}
}
let againTimer = 0;
function paintResend() {
  clearTimeout(againTimer);
  const s = STEPS[mode], left = s.code && letter ? Math.ceil((letter.again - Date.now()) / 1000) : 0;
  resend.hidden = !s.code;
  resend.disabled = left > 0 || goBtn.disabled;
  resend.textContent = left > 0 ? `Отправить код ещё раз через ${left} с` : 'Отправить код ещё раз';
  if (left > 0 && !overlay.hidden) againTimer = setTimeout(paintResend, 1000);
}
function paintCan() {
  const first = mode === 'login' || mode === 'register';
  $('authForgot').hidden = mode !== 'login' || !can.mail;
  $('authOther').hidden = !first || !can.google;
}
function setMode(m) {
  mode = STEPS[m] ? m : 'login';
  const s = STEPS[mode], first = mode === 'login' || mode === 'register';
  tabLogin.setAttribute('aria-pressed', String(mode === 'login'));
  tabReg.setAttribute('aria-pressed', String(mode === 'register'));
  tabLogin.parentNode.hidden = !first; $('authRules').hidden = !first;   // the links to /terms and /privacy: an account may be made from both (Google)
  title.textContent = s.title;
  hint.textContent = typeof s.hint === 'function' ? s.hint() : s.hint;
  $('authAction').textContent = s.go;
  for (const [field, on] of [[whoIn, s.who], [codeIn, s.code], [passIn, s.pass]]) { field.closest('.auth-field').hidden = !on; field.disabled = !on; }
  if (s.who) $('authWhoLabel').textContent = s.who;
  whoIn.inputMode = mode === 'login' ? 'text' : 'email';
  $('authPassHint').hidden = !s.fresh;
  passIn.placeholder = s.pass || '';
  passIn.autocomplete = s.fresh ? 'new-password' : 'current-password';
  codeIn.value = '';
  $('authBtns').hidden = mandatory && !s.back;
  clearError(); paintCan(); paintResend();
  try { history.replaceState(null, '', mode === 'register' || mode === 'confirm' ? '#register' : '#login'); } catch (e) {}
}
function toStep(next) {
  if (mode === next || goBtn.disabled) return;
  resetPassword();
  setMode(next);
  focusFirst();
}
function focusFirst() {
  if (matchMedia('(pointer: coarse)').matches) return;
  const s = STEPS[mode], field = s.who && (!whoIn.value || !s.pass) ? whoIn : s.code ? codeIn : passIn;
  field.focus({ preventScroll: true });
}
function open(m, force) {
  mandatory = !!force;
  const a = account();
  if (!whoIn.value) whoIn.value = (a && (a.email || (m === 'login' ? a.name : ''))) || '';
  resetPassword();
  overlay.hidden = false;
  setMode(m);
  $('start').hidden = true;
  overlay.scrollTop = 0;
  scheduleSlide();
  focusFirst();
}
function close() {
  if (mandatory) return;   // the gate has no way out except a successful login or registration
  resetPassword();
  overlay.hidden = true;
  scheduleSlide();
  $('start').hidden = false;   // show loading progress or, if already loaded, the main menu
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
}
function goBack() {
  if (goBtn.disabled) return;
  const to = STEPS[mode].back;
  if (to) { letter = null; keepLetter(); toStep(to); } else close();
}

/* ---------- the account row of the start card ---------- */
function renderAcct() {
  const a = account(), state = $('acctState'), btn = $('bAuth');
  state.textContent = '';
  if (!a) {
    state.textContent = 'Аккаунт обязателен: создайте его или войдите, чтобы играть.';
    btn.textContent = 'Войти / регистрация';
    return;
  }
  const b = document.createElement('b'); b.textContent = a.name || a.email;
  state.append('Аккаунт: ', b);
  btn.textContent = 'Выйти';
  const link = (text, f) => { const l = document.createElement('button'); l.type = 'button'; l.className = 'acct-link'; l.textContent = text; l.onclick = f; state.append(document.createElement('br'), l); };
  if (!a.name) link('Выбрать ник', () => withNick(() => {}));
  else if (a.verified === false && can.mail) link(a.email ? 'Подтвердить email' : 'Привязать email', () => { whoIn.value = a.email || ''; open('email', false); });
}
window.addEventListener('dpils-account', renderAcct);

/* ---------- the server ---------- */
async function post(door, body) {
  await serverReady;
  const r = await fetch(serverHttp() + '/auth/' + door, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });   // a letter may take its time
  const j = await r.json().catch(() => null);
  return { ok: r.ok && !!j && j.ok, status: r.status, j };
}
async function askCan() {
  try {
    await serverReady;
    const r = await fetch(serverHttp() + '/auth/config', { cache: 'no-store' }); if (!r.ok) return;
    const j = await r.json(); can = { google: !!j.google, mail: !!j.mail };
    try { localStorage.setItem('dpils.signin', JSON.stringify(can)); } catch (e) {}
    paintCan(); renderAcct();
  } catch (e) { /* the server is not answering now: what it said the last time */ }
}
/* is the saved account still valid on the server (only an explicit 401 drops it: an old server without /auth answers 404).
   It waits for the address of the server (serverReady): on localhost the page may come from a plain static server, and
   asked before the /health probe had settled, the check went to it instead of the game and came back 404. */
async function verify() {
  const a = account(); if (!a) return;
  try {
    await serverReady;
    const r = await fetch(serverHttp() + '/auth/me?key=' + encodeURIComponent(a.key), { cache: 'no-store' });
    if (account()?.key !== a.key) return;   // another login meanwhile
    if (r.status === 401) { clearAccount(); changed(); open('login', true); return; }
    if (!r.ok) return;
    const { ok, name, id, email, verified } = await r.json(), now = account();
    if (ok && typeof name === 'string' && now?.key === a.key) { setAccount({ ...now, name: name || now.name, id, email, verified }); if (name && name !== a.name) changed(); else renderAcct(); }
  } catch (e) { /* the server is not answering now: keep the account */ }
}
function signedIn(j) {
  const was = account();
  setAccount({ url: serverUrl(), name: j.name, key: j.key, id: j.id, email: j.email, verified: j.verified, at: Date.now() });
  letter = null; keepLetter();
  if (!was || was.name !== j.name) $('mpName').value = j.name;
  changed(); mandatory = false; close();
  passGate();   // the login succeeded: now the city data and the world may load (src/boot.js)
  if (j.name) $('mpMsg').textContent = 'Вы вошли как ' + j.name + '. Результаты боя будут в таблице лидеров этого сервера.';
}
function noteLetter(j, next) { letter = { mode: next, ticket: j.ticket, email: j.email, at: Date.now(), again: Date.now() + (j.left || 0) * 1000 }; keepLetter(); }

function setBusy(busy, text = STEPS[mode].busy) {
  for (const b of [goBtn, tabLogin, tabReg, backBtn, $('authForgot'), $('authGoogle')]) b.disabled = busy;
  whoIn.readOnly = codeIn.readOnly = passIn.readOnly = busy;
  form.setAttribute('aria-busy', String(busy));
  $('authAction').textContent = busy ? text : STEPS[mode].go;
  paintResend();
}
// one talk with the server: the buttons wait for it, and what goes wrong is said on the card
async function talk(f, text) {
  if (goBtn.disabled) return;
  clearError(); setBusy(true, text);
  let done = null;
  try { done = await f(); }
  catch (err) { msg.textContent = 'Сервер не отвечает. Попробуйте ещё раз через минуту.'; }
  finally { setBusy(false); }
  if (done) done();
}

form.onsubmit = e => {
  e.preventDefault();
  if (goBtn.disabled) return;
  clearError();
  const s = STEPS[mode], who = whoIn.value.trim(), code = codeIn.value, pass = passIn.value;
  if (s.who && !who) return fieldError(whoIn, mode === 'login' ? 'Введите email или ник.' : 'Введите email.');
  if (s.who && mode !== 'login' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(who)) return fieldError(whoIn, ERRORS['bad-email']);
  if (s.code && code.length !== 6) return fieldError(codeIn, 'Введите 6 цифр из письма.');
  if (s.pass && (s.fresh ? pass.length < 6 : !pass)) return fieldError(passIn, s.fresh ? ERRORS['bad-pass'] : 'Введите пароль.');
  const body = s.code ? { ticket: letter?.ticket, code, pass: s.pass ? pass : undefined } : mode === 'login' ? { name: who, pass } : { email: who, pass: s.pass ? pass : undefined, key: mode === 'email' ? account()?.key : undefined };
  talk(async () => {
    const r = await post(s.door, body);
    if (r.status === 404 && r.j?.error !== 'no-email') return () => { msg.textContent = 'Сервер ещё не поддерживает этот вход. Попробуйте через несколько минут.'; };
    if (!r.ok) return () => fail(r.j, r.status);
    if (r.j.key) return () => signedIn(r.j);
    return () => { noteLetter(r.j, s.next); toStep(s.next); };   // a letter has gone
  });
};
codeIn.addEventListener('input', () => {
  codeIn.value = codeIn.value.replace(/\D/g, '').slice(0, 6);
  if (codeIn.value.length === 6 && !STEPS[mode].pass) form.requestSubmit();   // nothing else to fill in
});
resend.onclick = () => talk(async () => {
  const r = await post('resend', { ticket: letter?.ticket });
  if (!r.ok) return () => { if (r.j?.error === 'mail-wait' && letter) { letter.again = Date.now() + r.j.left * 1000; paintResend(); } fail(r.j, r.status); };
  return () => { noteLetter(r.j, mode); codeIn.value = ''; hint.textContent = 'Новый код отправлен на ' + letter.email + '. Прежний больше не действует.'; paintResend(); };
}, 'Отправляю…');

tabLogin.onclick = () => toStep('login');
tabReg.onclick = () => toStep('register');
$('authForgot').onclick = () => { if (!whoIn.value.includes('@')) whoIn.value = ''; toStep('forgot'); };
$('authGoogle').onclick = () => { setBusy(true, 'Открываю Google…'); location.href = serverHttp() + '/auth/google'; };
window.addEventListener('pageshow', e => { if (e.persisted) setBusy(false); });   // back from Google by the button of the browser
backBtn.onclick = goBack;
$('bAuth').onclick = () => {
  const a = account();
  if (a) { clearAccount(); changed(); whoIn.value = a.email || a.name; $('mpMsg').textContent = 'Вы вышли из аккаунта. Чтобы играть, войдите снова или создайте новый аккаунт.'; }
  open('login', true);
};
/* the game calls this when the server refused the key (mp.js) */
export function requireAccount() {
  open(account() ? 'login' : 'register', true);
}
window.addEventListener('keydown', e => { if (e.key === 'Escape' && !overlay.hidden && !$('authBtns').hidden) goBack(); });

/* ---------- the start ---------- */
renderAcct(); verify(); askCan();
const hash = location.hash.replace('#', '');
try { const l = JSON.parse(sessionStorage.getItem('dpils.letter') || 'null'); if (l && Date.now() - l.at < 900000 && STEPS[l.mode]?.code && (l.mode === 'attach') === !!account()) letter = l; } catch (e) {}
if (hash === 'google') {   // back from Google: the server knows by its cookie who it was
  open('login', !account());
  talk(async () => { const r = await post('google/done', {}); return () => r.ok ? signedIn(r.j) : fail(r.j, r.status); }, 'Завершаю вход…');
} else if (letter) { whoIn.value = letter.email; open(letter.mode, !account()); }   // the page was loaded anew while the player was reading his mail
else if (hash === 'login' || hash === 'register') open(hash, !account());
else if (!account()) open('register', true);   // a new visitor creates an account before any game
if (account()) passGate();   // a saved account is a login already made: the loader may go at once
// a link to #login / #register on the already open page is a same-document navigation: no module runs again
window.addEventListener('hashchange', () => {
  const h = location.hash.replace('#', '');
  if (goBtn.disabled) { history.replaceState(null, '', '#' + (mode === 'register' ? 'register' : 'login')); return; }
  if (h === 'login' || h === 'register') open(h, !account());
});

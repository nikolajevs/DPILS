import { STATE } from '../core/state.js';
import { prepareUi } from '../game/mp.js';
import { setTimePref, timePref } from '../render/lighting.js';
import { $ } from '../core/env.js';
import { openLobby, closeLobby } from './lobby.js';
import { lobbyStash } from '../game/stash.js';

/* ---------- the start card, in steps ----------
   First a choice: a training against bots or a game on a server (the city walk was removed — the city is the arena of
   the fight). Only then the settings of
   that choice, with a way back; and within them, a setting shows only when it means something: the place to appear
   only in the open city (in an arena you appear on its base points). There are no sides to choose: everybody fights
   for himself, the only allies are the own team of the players (src/ui/team.js). There is one address — the page's own (src/game/server.js) —
   and on it the list of servers: the same city, matches started 30 minutes apart; the online card lists them and picks one (src/ui/lobby.js).
   The keys live in the fight («Клавиши», F1), not on the start card; the card's footer link opens the credits
   modal with the data sources and licences. The time of day is a setting of the training (авто, день, вечер, ночь),
   kept in localStorage; online the server's day runs (server/daycycle.mjs) and there is nothing to choose. The storm is
   no door of its own any more: it is the last twenty minutes of every online match (server/storm.mjs), and the online
   card shows the match live (src/ui/lobby.js). */
const card = $('startCard'), home = $('stepHome'), form = $('play');
const STEPS = {
  train: 'Тренировка с ботами',
  online: 'Играть онлайн'
};
let came = null;   // the choice the card came back from, to put the focus on it again
function showStep(step) {
  card.dataset.step = step;
  home.hidden = step !== 'home'; form.hidden = step === 'home';
  for (const el of form.querySelectorAll('[data-for]')) el.hidden = !el.dataset.for.split(' ').includes(step);
  $('mpMsg').textContent = '';
  if (step === 'home') { closeLobby(); if (came) came.focus(); return; }
  prepareUi(); came = step === 'train' ? $('chTrain') : $('chOnline');
  $('stepTitle').textContent = STEPS[step];
  for (const b of modes) b.setAttribute('aria-pressed', String(b.dataset.mode === step));
  follow();
  openLobby(step);
  if (step === 'online') lobbyStash();   // the kit line and the coins of the stash, fresh from the server
  if (!modes.includes(document.activeElement)) $('stepTitle').focus({ preventScroll: true });
  $('start').scrollTop = 0;  // each mode opens at the top
}
const modes = [...form.querySelectorAll('[data-mode]')];
for (const b of modes) b.onclick = () => {
  if (card.dataset.step !== b.dataset.mode && !$('goPlay').disabled) showStep(b.dataset.mode);
};
// the settings that depend on others
function follow() {
  const step = card.dataset.step, train = step === 'train';
  $('mpSpawnRow').hidden = train && $('trArena').value !== '';
}
$('trArena').addEventListener('change', follow);
$('chTrain').onclick = () => showStep('train'); $('chOnline').onclick = () => showStep('online'); $('stepBack').onclick = () => showStep('home');
// the time of day of the training: remembered for the next visit and shown at once on the city behind the card
const timeSel = $('trTime');
timeSel.value = timePref();
timeSel.onchange = () => setTimePref(timeSel.value);
/* The doors open once the city is built (src/game/mp.js enablePlay sends 'dpils-ready'), not as soon as the code is
   here: opened in the middle of the build, the lobby stood still between its slices and behind the shaders of the city
   (the figure turned in jerks, a click waited for seconds), and its own models and shaders slowed the build down. Till
   then the buttons stay grey under the loading bar; the lobby's stage is made ready as the last step of the loading
   (src/ui/lobby.js warmLobby), so the first open shows the figure at once. A door asked for before that — the hash
   #online, «К нему» of the team panel — opens when the city is ready. */
let cityReady = false, asked = null;
window.addEventListener('dpils-ready', () => {
  cityReady = true; $('chTrain').disabled = $('chOnline').disabled = false;
  if (asked && !STATE.mp) { const s = asked; asked = null; $('start').hidden = false; showStep(s); }
});
const openStep = s => { if (cityReady) { $('start').hidden = false; showStep(s); } else asked = s; };
// the credits: the quiet link at the bottom of the card opens a modal with the data sources and licences
const credits = $('credits');
const closeCredits = () => { credits.hidden = true; $('bCredits').focus(); };
$('bCredits').onclick = () => { credits.hidden = false; $('creditsClose').focus(); };
$('creditsClose').onclick = closeCredits;
credits.addEventListener('click', e => { if (e.target === credits) closeCredits(); });
window.addEventListener('keydown', e => {
  if (e.code !== 'Escape') return;
  if (!credits.hidden) { e.preventDefault(); closeCredits(); return; }
  if (!$('start').hidden && card.dataset.step !== 'home' && form.contains(document.activeElement)) { e.preventDefault(); showStep('home'); }
});
// the "?" button: the card again, on its first step
$('bHelp').onclick = () => {
  if (document.pointerLockElement) document.exitPointerLock();
  $('go').hidden = !STATE.started;   // «Вернуться в игру» — только когда бой уже идёт
  $('chTrain').hidden = $('chOnline').hidden = !!STATE.mp;   // in a game, not another game
  showStep('home'); $('start').hidden = false; (STATE.started ? $('go') : $('chTrain')).focus();
};

// a link with the hash #online opens the card of the match as soon as the city is built, with the time to the next one
// (till then the badge of «Играть онлайн» shows it); the hash is spent so a plain refresh lands on the home step again
// (#storm: the old links of the event door land here too)
if (location.hash === '#online' || location.hash === '#storm') { openStep('online'); history.replaceState(null, '', location.pathname + location.search); }
// «К нему» in the team panel (src/ui/team.js): a teammate fights online — the card opens that door
window.addEventListener('dpils-step', e => { if (STEPS[e.detail] && !STATE.mp) openStep(e.detail); });
// back from a fight (src/game/mp.js leaveGame), with no reload: the card opens on the door the player came from — the
// training or the online lobby with its figure, its settings and its list of servers as they were; the home step shows
// the two doors again and no «Вернуться в игру». note: why the fight ended, if the server said (a kick, a ban)
window.addEventListener('dpils-lobby', e => {
  const { step, note } = e.detail || {};
  $('go').hidden = true; $('chTrain').hidden = $('chOnline').hidden = false;
  $('start').hidden = false; showStep(STEPS[step] ? step : 'home');
  if (note) $('mpMsg').textContent = note;
});

export { showStep };

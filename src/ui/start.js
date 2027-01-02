import { STATE } from '../core/state.js';
import { $ } from '../core/env.js';
import { openLobby, closeLobby, lobbyAside } from './lobby.js';
import { lobbyStash } from '../game/stash.js';
import { cameBack, comeBack } from '../game/server.js';
import { withNick } from './nick.js';
import '../render/context-loss.js';

// The home screen also serves as the in-game menu. Only the lobby starts a new match.
const card = $('startCard'), home = $('stepHome'), form = $('play'), online = $('chOnline');
function showHome() {
  card.dataset.step = 'home';
  form.hidden = true; home.hidden = false;
  closeLobby();
  $('go').hidden = !STATE.started;
  online.hidden = !!STATE.mp;
  $('start').hidden = false;
  (STATE.started ? $('go') : online).focus();
}
function showOnline(note = '', again = false) {   // again: the card only covers the way back into the fight
  card.dataset.step = 'online';
  home.hidden = true; form.hidden = false;
  $('mpMsg').textContent = note;
  $('start').hidden = false;
  if (again) lobbyAside('Возвращаемся в бой…');
  else { openLobby(); lobbyStash(); }
  $('stepTitle').focus({ preventScroll: true });
  $('start').scrollTop = 0;
}
online.onclick = () => withNick(() => showOnline());   // a new account chooses its nick here, before its first fight
$('stepBack').onclick = showHome;

// A deep link or a teammate can request the lobby while the city is loading.
let pending = location.hash === '#online' || location.hash === '#storm';
if (pending) history.replaceState(null, '', location.pathname + location.search);
window.addEventListener('dpils-step', e => {
  if (e.detail !== 'online' || STATE.mp) return;
  if (card.hidden) pending = true;
  else withNick(() => showOnline());
});
window.addEventListener('dpils-ready', () => {
  card.hidden = false; online.disabled = false;
  const note = cameBack();   // the page was loaded anew in the middle of a fight
  if ((pending || note) && !STATE.mp) withNick(() => showOnline(note));
  else online.focus();
});
window.addEventListener('dpils-lobby', e => showOnline(e.detail?.note, e.detail?.again));
window.addEventListener('dpils-picture-lost', () => { if (!STATE.mp && !card.hidden && card.dataset.step === 'online') comeBack('Город загружен заново.'); });

// the credits: the quiet link at the bottom of the card opens a modal with the data sources and licences
const credits = $('credits');
const closeCredits = () => { credits.hidden = true; $('bCredits').focus(); };
$('bCredits').onclick = () => { credits.hidden = false; $('creditsClose').focus(); };
$('creditsClose').onclick = closeCredits;
credits.addEventListener('click', e => { if (e.target === credits) closeCredits(); });
window.addEventListener('keydown', e => {
  if (e.code !== 'Escape') return;
  if (!credits.hidden) { e.preventDefault(); closeCredits(); return; }
  if (!$('start').hidden && !form.hidden && form.contains(document.activeElement)) { e.preventDefault(); showHome(); }
});
// the "?" button: the card again, on its first step
$('bHelp').onclick = () => {
  if (document.pointerLockElement) document.exitPointerLock();
  showHome();
};

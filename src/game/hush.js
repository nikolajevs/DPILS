import { $ } from '../core/env.js';
import { onBuild, openSettings, selectTab } from './settings.js';

/* ---------- a player's voice switched off ----------
   For this browser only: the others hear him as before, and he is not told. The nick is what is remembered (an account
   has one for good), so he stays silent in the next fight too. The switch is a small loudspeaker beside the nick on the
   scoreboard and a list in the settings, «Звук»; on a phone a touch on the name of who is speaking opens that list. */
const KEY = 'dpils.hush', MOST = 200;   // nicks kept: the oldest goes first
const low = s => String(s || '').toLowerCase(), hooks = [];
let off = new Map();   // the nick in lower case → as it is written
try { off = new Map(JSON.parse(localStorage.getItem(KEY) || '[]').filter(n => typeof n === 'string').map(n => [low(n), n])); } catch (e) { /* nothing kept, or nowhere to keep it */ }

const hushed = nick => off.has(low(nick));
function hush(nick, on) {
  off.delete(low(nick)); if (on) off.set(low(nick), nick);
  while (off.size > MOST) off.delete(off.keys().next().value);
  try { localStorage.setItem(KEY, JSON.stringify([...off.values()])); } catch (e) { /* until the page is closed */ }
  for (const f of hooks) f(nick, on);
}
const onHush = f => { hooks.push(f); };

const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9Z"/><path class="volume" d="M16 9a4 4 0 0 1 0 6"/><path class="silent" d="m16 10 5 5m0-5-5 5"/></svg>';
// the loudspeaker of the scoreboard. The board is drawn anew every second or so: a click could lose its button half way, a press cannot
function hushButton(nick) {
  const b = document.createElement('button'), on = hushed(nick); b.type = 'button'; b.className = 'bd-hush'; b.innerHTML = ICON;
  b.setAttribute('aria-pressed', String(on)); b.title = on ? 'Вернуть голос' : 'Заглушить голос'; b.setAttribute('aria-label', b.title + ': ' + nick);
  b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); hush(nick, !hushed(nick)); };
  return b;
}

/* the list in the settings: the people of this fight (hushNet.players, mp.js), then the silent ones who are not in it */
const hushNet = { players: () => [] };
function fill(pane) {
  const box = document.createElement('div'), h = document.createElement('h3'), list = document.createElement('div'); box.id = 'setHush'; h.textContent = 'Голоса игроков';
  const row = (nick, away) => {
    const r = document.createElement('div'), n = document.createElement('span'), b = document.createElement('button'); r.className = 'hush-row'; n.textContent = nick;
    if (away) { const s = document.createElement('small'); s.textContent = 'не в этом бою'; n.append(s); }
    b.type = 'button'; b.className = 'btn';
    const show = () => { const on = hushed(nick); b.textContent = on ? 'Вернуть голос' : 'Заглушить'; b.setAttribute('aria-label', b.textContent + ': ' + nick); r.dataset.off = on ? 1 : 0; };
    b.onclick = () => { hush(nick, !hushed(nick)); show(); }; show(); r.append(n, b); return r;
  };
  const here = hushNet.players(), seen = new Set(here.map(low));
  list.append(...here.map(n => row(n)), ...[...off.values()].filter(n => !seen.has(low(n))).map(n => row(n, true)));
  const p = document.createElement('p'); p.className = 'set-hint';
  p.textContent = list.children.length ? 'Заглушённого не слышите только вы, он об этом не узнает. Выбор запомнится и для следующих боёв.' : 'Здесь появятся живые игроки вашего боя: любого можно заглушить.';
  box.append(h, list, p); pane.append(box);
}
onBuild(panes => fill(panes.sound));
function openHush() { selectTab('sound'); openSettings(); $('setHush').scrollIntoView({ block: 'nearest' }); }

export { hushButton, hushNet, hushed, onHush, openHush };

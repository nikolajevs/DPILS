/* ---------- the interface of a fight, drawn once before it is needed ----------
   The page is painted by the video card too: for each new kind of painting (a radial gradient over the whole screen, a cut-out
   shape, a soft shadow) Chromium builds a program of its own, at the moment the first such thing appears, in the very process
   that draws the city, and the city waits. The red flash of the first hit was ten programs: the game stood still for 90 and
   then 139 ms (RTX 3050, programs the driver had not seen before, 2026-12-27), and players told of a freeze at the first bullet,
   the first grenade, the first moments of a fight.

   warmHud(): copies of all that a fight may show (SHOWN, and a few that are made by the code) lie over the whole page for FRAMES
   frames, so faint that nobody sees them, while the place of the spawn is still covered (enterFight, src/game/mp.js). Faint
   and on top, not under the cover: what is covered whole is not painted at all. Copies, for the code looks at the real ones; they
   stand at the end of the page, so whoever asks for an id gets the real one. Once a page. warming(): whether they still lie there.
   A new part of the interface that comes up in the middle of a fight belongs in SHOWN. */
const SHOWN = ['hud', 'cross', 'mpHud', 'evStack', 'mpHit', 'mpHurt', 'mpBurn', 'mpSupp', 'mpFlash', 'mpBanner', 'nadeUi', 'nadeMenu', 'nadeWarn', 'mpItemHint', 'mpHints', 'mpScope', 'mpDot', 'mpDead', 'mpVoice', 'mpChat'];
const FRAMES = 8, FAINT = 0.008;
let done = false, left = 0;

const made = (cls, text = '') => { const e = document.createElement('div'); e.className = cls; e.textContent = text; return e; };
function copyOf(id) {
  const real = document.getElementById(id); if (!real) return null;
  const c = real.cloneNode(true); for (const e of [c, ...c.querySelectorAll('[hidden]')]) e.hidden = false;
  for (const e of c.querySelectorAll('input, button, textarea')) e.tabIndex = -1;
  return c;
}
function warmHud() {
  if (done) return; done = true;
  const box = document.createElement('div'); box.setAttribute('aria-hidden', 'true'); box.inert = true;
  box.style.cssText = `position:fixed;inset:0;z-index:2147483000;opacity:${FAINT};pointer-events:none;overflow:hidden;contain:strict`;
  for (const id of SHOWN) { const c = copyOf(id); if (c) { if (id === 'mpFlash') c.style.opacity = '1'; box.append(c); } }
  const hit = document.getElementById('mpHit'); if (hit) for (const how of ['head', 'kill']) { const c = copyOf('mpHit'); c.classList.add(how); box.append(c); }
  const feed = box.querySelector('#mpFeed'); if (feed) feed.append(made('', 'Бой'), made('dead', 'Бой'), made('sys', 'Бой'), made('coin', 'Бой'));
  const hp = box.querySelector('#mpStat'); if (hp) { const low = hp.cloneNode(true); low.dataset.hp = 'low'; hp.after(low); }
  const tag = made('mp-tag'); tag.style.cssText = 'left:50%;top:40%'; tag.append(Object.assign(document.createElement('span'), { className: 'nm', textContent: 'Бой' }), document.createElement('i')); box.append(tag);
  document.body.append(box); left = FRAMES;
  const step = () => { if (--left > 0) requestAnimationFrame(step); else box.remove(); }; requestAnimationFrame(step);
}
const warming = () => left > 0;

export { warmHud, warming };

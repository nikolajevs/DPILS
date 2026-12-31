import { STATE } from '../core/state.js';
import { resumeGame, tryLock } from './pointer-lock.js';
import { big, closeMap, openMap } from '../ui/map.js';
import { P, keys, touch } from './player.js';
import { SET, onChange, save } from './settings.js';
import { camera, canvas } from '../render/renderer.js';
import { TOUCH } from '../render/device.js';
import { $ } from '../core/env.js';
import { onAway } from '../core/away.js';
import './gfx-panel.js';   // the «Графика» tab of the settings: the level, the single things over it, the performance line

/* ---------- input ---------- */
document.addEventListener('pointerlockchange', () => { STATE.locked = document.pointerLockElement === canvas; canvas.classList.toggle('locked', STATE.locked || !!STATE.pad); });   // the fight crosshair belongs to crossTick: settings and chat release the lock, but the fight goes on
const look = (dx, dy, k) => { P.yaw -= dx * k; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - dy * k * (SET.invertY ? -1 : 1))); };
let drag = false, joyId = null, lookId = null, jx = 0, jy = 0, lx = 0, ly = 0, tapT = 0, tapX = 0, tapY = 0;
/* ---------- the walking joystick of a touch screen ----------
   It floats: a touch anywhere in the left half of the view puts its ring there; let go, it goes back to its place of
   rest bottom-left, drawn dim there during a fight (the thumb knows where to come back). The knob goes as far as the
   ring (R px), the walk follows its share. Pushed on forward past the ring (within ~40° of straight up) it sprints —
   the run key held, as Shift; slid further up to the lock over it (LOCK × R above the centre) and let go there, the
   sprint stays without the thumb (the mobile shooters' auto-run): the next touch of the left half, a window, a death
   or the end of the fight lets it go (stopTouch, called by src/game/mobile.js). */
const R = 50, LOCK = 2;
const joyEl = $('joy'), knob = $('joyKnob'), JOY = { run: false, arm: false, lock: false };
function setRun(v) { if (v === JOY.run) return; JOY.run = v; if (v) keys.add(SET.keys.run); else keys.delete(SET.keys.run); joyEl.classList.toggle('run', v); }
function joyRest() {
  joyEl.classList.remove('on', 'arm'); joyEl.style.left = joyEl.style.top = '';
  if (JOY.lock) { touch.mx = 0; touch.mz = 1; knob.style.transform = `translate(0,${-R}px)`; setRun(true); }
  else { touch.mx = touch.mz = 0; knob.style.transform = ''; setRun(false); }
  joyEl.classList.toggle('lock', JOY.lock);
}
/* ---------- the look joystick of a touch screen ----------
   The right thumb's: it rests bottom-right during a fight (style.css draws it only for a living fighter). Pushed and
   held it keeps turning the view, the farther the faster, so the thumb needs no room to swipe. A touch round its place
   (LZONE from its centre, or anywhere between it and the corner) takes it, and the ring comes under the finger; a finger
   that goes far past the ring pulls it along, so the way back is always short. The rest of the right half still turns
   the view by a swipe. The speed: gentle by the centre, for the aim, TURN rad/s at the ring, half as much again once it
   has been held at the ring for a third of a second (to turn round); slower in the sight as the mouse is, by its zoom.
   The turning goes by its own requestAnimationFrame while the stick is held: the frame loop knows nothing of it. */
const LZONE = 78, TURN = 3.3, LSOFT = 0.06;
const lookEl = $('joyLook'), lookKnob = $('joyLookKnob'), LOOK = { id: null, cx: 0, cy: 0, x: 0, y: 0, edge: 0, t: 0 };
function lookAt(e) {   // is the touch the look joystick's?
  if (LOOK.id !== null) return false;
  const r = lookEl.getBoundingClientRect(); if (!r.width) return false;   // not drawn: the dead man's camera, the menu
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = e.clientX - cx, dy = e.clientY - cy;
  if (Math.hypot(Math.min(0, dx), Math.min(0, dy)) > LZONE) return false;
  const k = Math.min(1, 36 / Math.max(1, Math.hypot(dx, dy)));   // under the finger, but not into the edge of the screen
  LOOK.id = e.pointerId; LOOK.cx = cx + dx * k; LOOK.cy = cy + dy * k; LOOK.edge = 0; LOOK.t = performance.now();
  lookEl.classList.add('on'); lookPush(e); requestAnimationFrame(lookTurn);
  return true;
}
function lookPush(e) {
  let dx = e.clientX - LOOK.cx, dy = e.clientY - LOOK.cy; const l = Math.hypot(dx, dy), far = R * 1.35;
  if (l > far) { LOOK.cx += dx * (1 - far / l); LOOK.cy += dy * (1 - far / l); }
  const k = l > R ? R / l : 1; dx *= k; dy *= k; LOOK.x = dx / R; LOOK.y = dy / R;
  lookEl.style.left = LOOK.cx + 'px'; lookEl.style.top = LOOK.cy + 'px'; lookKnob.style.transform = `translate(${dx}px,${dy}px)`;
}
function lookTurn(now) {
  if (LOOK.id === null) return;
  requestAnimationFrame(lookTurn);
  const dt = Math.min(0.1, Math.max(0, (now - LOOK.t) / 1000)); LOOK.t = now;
  stickTurn(LOOK, LOOK.x, LOOK.y, dt, SET.touchStick, LSOFT);
}
// the view turned by a stick held at (x, y), 0…1 from its centre, for dt seconds: the joystick above and the right stick of a gamepad (src/game/gamepad.js). H.edge: how long it has been held at its end
function stickTurn(H, x, y, dt, sens, soft = 0) {
  const l = Math.hypot(x, y), zoom = Math.min(1, camera.fov / SET.fov);
  H.edge = l > 0.97 && zoom > 0.9 ? H.edge + dt : 0;
  if (l <= soft) return;
  const s = (l - soft) / (1 - soft), v = TURN * (0.25 * s + 0.75 * s ** 2.4) * (1 + 0.5 * Math.max(0, Math.min(1, (H.edge - 0.33) / 0.3)));
  const k = v * sens * zoom * (STATE.aimK || 1) * dt / l;
  look(x * k, y * k * 0.6, 1);
}
function lookRest() { LOOK.id = null; LOOK.x = LOOK.y = 0; lookEl.classList.remove('on'); lookEl.style.left = lookEl.style.top = lookKnob.style.transform = ''; }
function stopTouch() { joyId = null; JOY.lock = JOY.arm = false; joyRest(); lookRest(); }   // both joysticks home
// the view turned by a swipe: the free right half, and the right thumb's buttons held and dragged (src/game/mobile.js)
const touchLook = (dx, dy) => look(dx, dy, 0.005 * SET.touchSens * (STATE.aimK || 1));   // touch has its own sensitivity; aimK still slows the sight's turn (mp.js)
canvas.addEventListener('pointerdown', e => {
  if (!STATE.started) return; canvas.focus();
  if (e.pointerType === 'touch') {
    e.preventDefault();   // no compatibility mouse events: a tap on the view must not fire the gun (the buttons of src/game/mobile.js dispatch their own)
    if (e.clientX < window.innerWidth / 2 && joyId === null && !document.body.classList.contains('riding')) {   // a passenger has nowhere to walk: both halves turn his view
      joyId = e.pointerId; jx = e.clientX; jy = e.clientY; JOY.lock = false; touch.mx = touch.mz = 0; setRun(false);
      joyEl.style.left = jx + 'px'; joyEl.style.top = jy + 'px'; joyEl.classList.remove('lock'); joyEl.classList.add('on'); knob.style.transform = '';
    }
    else if (lookAt(e)) {}
    else if (lookId === null) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; tapT = performance.now(); tapX = e.clientX; tapY = e.clientY; }
  } else { drag = true; if (!STATE.locked && !STATE.mpDead) tryLock(); }   // the dead man's free camera locks by its own click (mp.js)
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') {
    if (e.pointerId === joyId) {
      const rx = e.clientX - jx, ry = e.clientY - jy, l = Math.hypot(rx, ry), k = l > R ? R / l : 1, dx = rx * k, dy = ry * k;
      touch.mx = dx / R; touch.mz = -dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
      const fwd = -ry > Math.abs(rx) * 1.2;   // within ~40° of straight up
      setRun(fwd && l > R * 1.1);
      JOY.arm = fwd && -ry > R * LOCK; joyEl.classList.toggle('arm', JOY.arm);
    }
    else if (e.pointerId === LOOK.id) lookPush(e);
    else if (e.pointerId === lookId) { touchLook(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; }
  } else if (STATE.locked || drag) look(e.movementX || 0, e.movementY || 0, 0.0023 * SET.sens * camera.fov / SET.fov * (STATE.aimK || 1));   // zoomed in (the scope) the mouse turns slower; aimK: the sensitivity in the sight (Настройки → Оптика, set by mp.js)
});
const up = e => {
  if (e.pointerId === joyId) { joyId = null; JOY.lock = JOY.arm; JOY.arm = false; joyRest(); }   // let go over the lock: the sprint stays
  if (e.pointerId === LOOK.id) lookRest();
  if (e.pointerId === lookId) {
    // a short still tap of the dead man's view: the next player to watch (the compatibility click was prevented above)
    if (STATE.mpDead && performance.now() - tapT < 300 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 12) canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    lookId = null;
  }
  if (e.pointerType !== 'touch') drag = false;
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
window.addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;   // typing in a box (the chat) is not a command
  if ((e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) && (e.code === 'Space' || e.code === 'Enter')) return;
  if (!STATE.started) return;
  if (!$('mpInv').hidden) return;   // the inventory panel is open: the keys go to it, not to the game
  if (e.code === 'Escape' && !big.hidden) { closeMap(); return; }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'F3'].includes(e.code)) e.preventDefault();
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === SET.keys.voice) return;   // V is push-to-talk (mp.js), not a command here
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyM') { big.hidden ? openMap() : closeMap(); }
  else if (e.code === 'F3') { SET.perfHud = (SET.perfHud + 1) % 3; save(); }   // the performance line of the status, the full panel, neither
});
window.addEventListener('keyup', e => keys.delete(e.code));
// the window lost the focus or the page is put aside: the fingers and the buttons that were down may never tell that they went up
const letGo = () => { keys.clear(); JOY.run = false; stopTouch(); lookId = null; drag = false; };
window.addEventListener('blur', letGo); onAway(letGo);
$('bResume').onclick = resumeGame;   // «Продолжить» of the Esc menu: the mouse back to the fight
$('bMap').onclick = openMap; $('bMapClose').onclick = closeMap; $('mini').onclick = openMap;
$('mini').onkeydown = e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); openMap(); } };
/* SET.perfHud: 1 — the performance line, 2 — the panel; the settings and F3 both save, so onChange applies it. A touch
   screen has no line but the counter of the frame rate (hud.js), which goes with 0; body.f3-on makes room there for the
   panel (style.css) */
const applyPerfHud = () => { $('stPerf').hidden = SET.perfHud !== 1; $('stFull').hidden = SET.perfHud !== 2; document.body.classList.toggle('f3-on', SET.perfHud === 2); $('mpFps').hidden = TOUCH && !SET.perfHud; STATE.hudTimer = 0; };
onChange(applyPerfHud); applyPerfHud();
big.addEventListener('click', e => { if (e.target === big) closeMap(); });
/* «Вернуться в игру» on the card the «?» button opens: the fight goes on from the same spot */
$('go').onclick = () => {
  $('start').hidden = true; $('hud').hidden = false;
  canvas.focus(); if (matchMedia('(pointer: fine)').matches) tryLock();
};

export { stickTurn, stopTouch, touchLook };

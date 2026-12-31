import { STATE } from '../core/state.js';
import { $ } from '../core/env.js';
import { onAway } from '../core/away.js';
import { camera, canvas } from '../render/renderer.js';
import { TOUCH } from '../render/device.js';
import { big, closeMap, driveMap, markCenter, openMap, showMe } from '../ui/map.js';
import { P, keys, touch } from './player.js';
import { SET, onChange } from './settings.js';
import { stickTurn } from './input.js';
import { MP } from './mp.js';
import { atWheel, carNow, driving } from './vehicles.js';
import { siegeState } from './siege.js';
import { showHints } from './help.js';
import { voiceKey } from './voice-hud.js';
import { BUTTONS, deadZone, direction, dpadOnly, dpadSticks, fitsPad, kindOf, nameOf, pressed, readPad } from './pad-map.mjs';
import { PAD, padKey, padKeys, padName, padNo, padOk } from './pad-hint.js';
import { padState, padTake, padWaits } from './pad-panel.js';
import { navAdjusts, navBack, navClear, navMove, navOn, navPress, navScroll, navStart, navTab } from './pad-nav.js';

/* ---------- the gamepad ----------
   A pad on the USB (or by Bluetooth) plays the whole game: the fight, the car, the windows. The browser shows it only
   after its first button is pressed, and tells of no press: while a pad is here, tick() reads it every frame.
   It speaks the language of the mouse and the keyboard, as the buttons of a phone do (src/game/mobile.js): the triggers
   are the buttons of the mouse, the others are the keys of SET.keys, so a remapped key follows, and no rule of the game
   lives here. The left stick walks through touch.mx / mz (player.js), at the wheel it steers and the triggers are the
   pedals (vehicles.js); the right one turns the view as the joystick of a phone does (stickTurn in input.js).
   The buttons are SET.pad (pad-map.mjs, set on the «Геймпад» tab: pad-panel.js), the windows go by pad-nav.js.

   STATE.pad — the pad has the fight: mp.js lets it shoot and throw without the mouse captured, the Esc menu stays away.
   It is taken by any touch of the pad in a fight that goes on, by a fight or a new life begun by the pad; it is given
   back by «Меню» (the Esc menu then opens), by Esc, by the pad unplugged.
   A button held while the scene changes (a window opens, he dies, he sits down in a car) is let go for the game at once
   and does nothing until it is pressed anew: stale. */
const S = { b: new Float32Array(BUTTONS), ax: [0, 0, 0, 0], raw: null };
const down = new Uint8Array(BUTTONS), stale = new Uint8Array(BUTTONS), on = new Uint8Array(BUTTONS), hit = new Uint8Array(BUTTONS);
const HOLD_MS = 350, BOARD_MS = 250, FIRST = 360, NEXT = 105;   // ms: X held by a car, the score by the map's button; the focus of a window going on while a side is held
let unlockT = 0, waited = false, index = -1, seen = new Set(), last = 0, running = false, scene = '', live = false, dead = false;

/* the same events a mouse and a keyboard give */
const mouse = (button, dn) => (dn ? canvas : window).dispatchEvent(new MouseEvent(dn ? 'mousedown' : 'mouseup', { button, bubbles: true, cancelable: true }));
const key = (code, dn) => window.dispatchEvent(new KeyboardEvent(dn ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }));
const tap = code => { key(code, true); key(code, false); };
const wheel = d => canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: d * 100, bubbles: true, cancelable: true }));

/* what the pad holds down for the game now: the name → how to let it go */
const HELD = new Map();
function hold(name, v, dn, up) { if (v) { if (!HELD.has(name)) { HELD.set(name, up); dn(); } } else if (HELD.has(name)) { HELD.delete(name); up(); } }
const holdKey = (name, v, code) => hold(name, v, () => key(code, true), () => key(code, false));
let run = false, crouch = false, walking = false, useT = 0, boardT = 0;
const TURN = { edge: 0 };
function letGo() {
  for (const up of HELD.values()) up(); HELD.clear();
  if (crouch) stand();
  run = false; useT = boardT = 0; TURN.edge = 0;
  if (walking) { touch.mx = touch.mz = 0; walking = false; }
  touch.pedals = touch.both = false;
  for (let i = 0; i < BUTTONS; i++) { stale[i] = down[i]; on[i] = hit[i] = 0; }
}
function stand() { crouch = false; if (keys.has(SET.keys.crouch)) key(SET.keys.crouch, false); }

/* ---------- whose hand plays ---------- */
function hand(v) {
  if (PAD.on === v) return;
  PAD.on = v; document.body.classList.toggle('pad', v); if (!v) { navClear(); strip(''); }
  const b = $('mpBreath'), d = $('mpDotHint');
  if (b) b.lastElementChild.textContent = (v ? padKey('run') : 'Shift') + ' — задержать дыхание';
  if (d) d.textContent = (v ? padKey('run') : 'Shift') + ' — зум';
  $('mpSpecCam').querySelector('kbd').textContent = v ? padName(3) : 'F'; voiceKey();
}
for (const t of ['keydown', 'mousedown', 'wheel']) window.addEventListener(t, e => { if (e.isTrusted) hand(false); }, { capture: true, passive: true });
window.addEventListener('mousemove', e => { if (e.isTrusted && Math.abs(e.movementX) + Math.abs(e.movementY) > 6) hand(false); }, { capture: true, passive: true });
const fight = () => STATE.started && !!STATE.mp && MP.on;
const engage = v => { v = v && !TOUCH && fight(); if (STATE.pad === v) return; STATE.pad = v; canvas.classList.toggle('locked', STATE.locked || v); };   // a touch screen has its own way into the fight (STATE.touch) and its own menu
// the mouse let go by Esc and not by a window that opened: the menu
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !windowOpen() && !MP.dead) engage(false); });
window.addEventListener('keydown', e => { if (e.isTrusted && e.code === 'Escape' && STATE.pad && !STATE.locked && !windowOpen()) engage(false); });
function menu(open) {
  if (TOUCH) { document.body.classList.toggle('tmenu', open); return; }   // the ☰ of a phone (mobile.js)
  if (open && grenade()) tap(SET.keys.grenade);   // the grenade back into the pocket: letting the trigger go would throw it
  if (open && document.pointerLockElement) { document.exitPointerLock(); unlockT = performance.now() + 600; }   // it takes a moment: till then the mouse does not count as captured
  engage(!open);
}
const menuOpen = () => (TOUCH ? document.body.classList.contains('tmenu') : !STATE.pad && !STATE.locked);

/* the window on top, or null: the modal dialogs first (the last opened is the innermost), then the panes from the top one down */
const DIALOGS = [...document.querySelectorAll('dialog')], PANES = ['mpOver', 'mpHelp', 'mpLeaders', 'stashPanel', 'mpInv', 'mpEnd', 'credits', 'auth', 'bigmap', 'start'].map($).filter(Boolean);
const BAR = document.querySelector('.hud .bar'), CARDS = ['stormDead', 'mpDead'].map($).filter(Boolean), nadeMenu = $('nadeMenu'), siegeHud = $('siegeHud');
function windowOpen() {
  for (let i = DIALOGS.length - 1; i >= 0; i--) if (DIALOGS[i].open) return DIALOGS[i];
  return PANES.find(p => !p.hidden) || null;
}

/* ---------- on foot, in a passenger's seat ---------- */
function look(dt) {
  const [x, y] = deadZone(S.ax[2], S.ax[3], SET.padDead);
  stickTurn(TURN, x, y, dt, SET.padSens);
}
function walk() {
  const [x, y] = deadZone(S.ax[0], S.ax[1], SET.padDead);
  if (x || y || walking) { touch.mx = x; touch.mz = -y; walking = !!(x || y); }
  return Math.hypot(x, y);
}
const grenade = () => !nadeMenu.hidden;
// the next weapon of the belt: a click on its cell, as a finger does
function nextWeapon() {
  const cells = $('mpSlots').children, i = MP.loadout.indexOf(MP.weapon);
  if (cells.length > 1) cells[(i + 1) % cells.length].click();
}
// the buttons that do the same on foot and in a car
function common(now, over) {
  const K = padKeys(), act = a => hit[K[a]] && !over(K[a]);
  if (act('med')) tap(SET.keys.med);
  holdKey('voice', on[K.voice] && !over(K.voice), SET.keys.voice);
  if (hit[K.board]) boardT = now;   // a short press — the map, held — the score
  if (boardT && !on[K.board]) { if (!HELD.has('board')) openMap(); boardT = 0; }
  holdKey('board', !!boardT && now - boardT > BOARD_MS, SET.keys.board);
  if (act('inv')) tap(SET.keys.inv);
  if (hit[K.menu]) menu(true);
}
function foot(dt, now, ride) {
  const K = padKeys(), nade = grenade(), optic = MP.scope && MP.attach[MP.weapon] === 'optic' && !nade, aimed = MP.scope || MP.glAim;
  const over = b => (nade ? b === 14 || b === 15 : optic && (b === 12 || b === 13));   // the cross: the kind of the grenade in hand, the magnification of the 8× optic
  if (PAD.dpad) dpadSticks(S.ax, on, ride || (SET.aimToggle ? aimed : on[K.aim]));
  look(dt);
  if (!ride) {
    const l = walk();
    if (hit[K.run] && !aimed) { run = !run; if (run && crouch) stand(); }
    if (run && (aimed || l < 0.5)) run = false;   // the sprint stays until the stick comes back or the sight goes up
    holdKey('run', run, SET.keys.run);
    hold('breath', on[K.run] && aimed, () => { key(SET.keys.run, true); if (!/^Shift/.test(SET.keys.run)) tap('ShiftLeft'); }, () => key(SET.keys.run, false));   // the breath behind a scope, the peek of the red dot (mp.js)
    if (hit[K.jump] && crouch) { stand(); stale[K.jump] = 1; on[K.jump] = 0; }   // crouched: up first
    holdKey('jump', on[K.jump], SET.keys.jump);
    if (hit[K.crouch]) { if (crouch) stand(); else { run = false; crouch = true; key(SET.keys.crouch, true); } }
    if (crouch && !keys.has(SET.keys.crouch)) crouch = false;   // the chat or a window has cleared the keys
  } else if (hit[K.jump]) tap(SET.keys.carSeat);
  hold('fire', on[K.fire], () => mouse(0, true), () => mouse(0, false));
  hold('aim', on[K.aim], () => mouse(2, true), () => mouse(2, false));
  // X: the reload; by a car and in it a short press is the reload, a long one the door
  if (hit[K.reload]) { if (ride || document.body.classList.contains('carnear')) useT = now; else tap(SET.keys.reload); }
  if (useT && !on[K.reload]) { useT = 0; tap(SET.keys.reload); }
  if (useT && now - useT > HOLD_MS) { useT = 0; tap(SET.keys.use); }
  if (hit[K.weapon]) { if (nade) wheel(1); else nextWeapon(); }
  if (hit[K.smoke]) tap(SET.keys.smoke);
  if (hit[K.grenade]) tap(SET.keys.grenade);
  if (hit[K.knife]) tap(ride ? SET.keys.carView : SET.keys.knife);
  if (!PAD.dpad && nade) { if (hit[14]) wheel(-1); if (hit[15]) wheel(1); }
  else if (!PAD.dpad && optic) { if (hit[12]) wheel(-1); if (hit[13]) wheel(1); }
  if (hit[K.light] && !over(K.light)) tap(siegeState.phase === 'reg' && !siegeHud.hidden && !siegeState.mySide ? 'KeyF' : SET.keys.light);   // the storm of the fortress: the side that is lit (siege.js)
  common(now, over);
}
/* ---------- at the wheel ----------
   The triggers are the pedals, as far as they are pressed; the stick steers, gently about its middle. Both pedals at a
   standstill are the burnout. */
const pedal = v => Math.max(0, Math.min(1, (v - 0.06) / 0.9));
const none = () => false;
function wheelStep(dt, now) {
  if (PAD.dpad) dpadSticks(S.ax, on, false);
  const K = padKeys(), [x] = deadZone(S.ax[0], 0, SET.padDead);
  const gas = PAD.dpad ? on[K.fire] || 0 : pedal(S.b[K.fire]), brake = PAD.dpad ? on[K.aim] || 0 : pedal(S.b[K.aim]);
  touch.pedals = true; touch.both = gas > 0.5 && brake > 0.5; walking = true;
  touch.mx = Math.sign(x) * Math.abs(x) ** 1.4; touch.mz = gas - brake;
  look(dt);
  holdKey('hand', on[K.jump], SET.keys.jump);
  holdKey('horn', on[K.crouch], SET.keys.grenade);
  if (hit[K.reload]) tap(SET.keys.reload);
  if (hit[K.weapon]) tap(SET.keys.use);
  if (hit[K.smoke]) tap(SET.keys.dsc);
  if (hit[K.grenade]) tap(SET.keys.carSeat);
  if (hit[K.knife]) tap(SET.keys.carView);
  common(now, none);
}
/* ---------- the dead man: whom to watch, the camera, the new life ----------
   The bumpers and Y as the arrows and F of the keyboard, A is «Возродиться». The cross goes to the controls of the card
   (the place of the new life, the lobby): then A presses the one that is lit. */
function deadStep(dt, now) {
  const K = padKeys(), free = MP.specMode === 2, card = CARDS.find(c => !c.hidden);
  if (free) { walk(); look(dt); }
  const fly = (name, b, code) => hold(name, free && on[b], () => keys.add(code), () => keys.delete(code));
  fly('up', K.fire, 'KeyE'); fly('sink', K.aim, 'KeyQ'); holdKey('run', free && on[K.run], SET.keys.run);
  if (!PAD.dpad || !free) { if (hit[4]) tap('ArrowLeft'); if (hit[5]) tap('ArrowRight'); }
  if (hit[3]) tap('KeyF');
  if (card) sides(now, (dx, dy) => navMove(card, dx, dy), true);
  if (hit[padOk()]) { if (card && navOn(card)) navPress(card); else tap('Enter'); }
  if (hit[padNo()]) navClear();
  if (hit[K.board]) openMap();
}
/* ---------- the windows ---------- */
let sideT = 0, side = '';
// the cross, and (crossOnly not set) the left stick, as steps: one at once, then again and again while it is held
function sides(now, step, crossOnly) {
  const [x, y] = crossOnly ? [0, 0] : deadZone(S.ax[0], S.ax[1], 0.45), wide = Math.abs(x) > Math.abs(y);
  const cross = on[12] || on[13] || on[14] || on[15];
  const dx = cross ? on[15] - on[14] : wide ? Math.sign(x) : 0, dy = cross ? (dx ? 0 : on[13] - on[12]) : wide ? 0 : Math.sign(y);
  const k = dx + ',' + dy + (cross ? 'c' : 's');
  if (!dx && !dy) { side = ''; return; }
  if (k !== side) { side = k; sideT = now + FIRST; } else if (now < sideT) return; else sideT = now + NEXT;
  step(dx, dy, !cross);
}
let stripEl = null, stripText = '', stripOver = null;
/* the line of the buttons at the foot of a window. A modal dialog lies over the whole page: only a popover shown after it
   is seen, so the line is shown anew over each window */
function strip(text, over = null) {
  if (text === stripText && over === stripOver) return;
  stripText = text; stripOver = over;
  if (!stripEl) { stripEl = document.createElement('div'); stripEl.className = 'pad-strip'; stripEl.setAttribute('aria-hidden', 'true'); if (stripEl.showPopover) stripEl.popover = 'manual'; document.body.append(stripEl); }
  if (stripEl.showPopover) { if (stripEl.matches(':popover-open')) stripEl.hidePopover(); if (text) stripEl.showPopover(); }
  stripEl.classList.toggle('on', !!text); if (text) stripEl.textContent = text;
}
function mapStep(dt) {
  const [x, y] = deadZone(S.ax[0], S.ax[1], SET.padDead), [, z] = deadZone(S.ax[2], S.ax[3], SET.padDead);
  const zoom = PAD.dpad ? on[5] - on[4] : S.b[7] - S.b[6] - z;
  const cx = x + on[15] - on[14], cy = y + on[13] - on[12], v = Math.min(window.innerWidth, 1400) * 0.75 * dt, f = Math.exp(zoom * 1.8 * dt);
  if (cx || cy || f !== 1) driveMap(cx * v, cy * v, f);
  if (hit[padOk()]) showMe();
  else if (hit[padNo()] || hit[padKeys().board] || hit[padKeys().menu]) closeMap();
  else if (hit[padKeys().reload]) markCenter();
  const b = PAD.dpad ? 4 : 6;
  strip(`${PAD.dpad ? 'Крестовина' : 'Левый стик'} — сдвиг · ${padName(b)} ${padName(b + 1)} — масштаб · ${padName(padOk())} — где я · ${padKey('reload')} — метка · ${padName(padNo())} — закрыть`, big);
}
function menuStep(root, dt, now) {
  if (root === big) { mapStep(dt); return; }
  if (!PAD.on) return;
  navStart(root);
  sides(now, (dx, dy, stick) => navMove(root, dx, dy, stick));
  const lobby = root === $('start') && !$('play').hidden;
  for (const [b, d] of [[4, -1], [5, 1]]) if (hit[b] && !navTab(root, d) && lobby) $(d < 0 ? 'lobbyPrev' : 'lobbyNext').click();   // the lobby has no tabs: the next fighter
  const [, y] = deadZone(S.ax[2], S.ax[3], SET.padDead); navScroll(root, y * 1100 * dt);
  const words = [`${padName(padOk())} — выбрать`, `${padName(padNo())} — ${root === BAR ? 'в бой' : 'назад'}`];
  if (navAdjusts()) words.push('← → — изменить');
  if (root.querySelector('[role="tablist"]')) words.push(`${padName(4)} ${padName(5)} — разделы`); else if (lobby) words.push(`${padName(4)} ${padName(5)} — боец`);
  if (root !== $('start') || !$('stepHome').hidden || lobby) strip(words.join(' · '), root);
  if (hit[padOk()]) { const el = navPress(root); if (el && el.id === 'bResume') menu(false); }
  else if (hit[padNo()] || (root === BAR && hit[padKeys().menu])) { if (root === BAR) menu(false); else navBack(root); }
}

/* ---------- the shake ----------
   Read off the fight, nothing calls it: the own shot, the health gone, the car that hit something. */
const FEEL = { shot: 0, hp: 100, v: 0 };
function rumble(gp, ms, strong, weak) {
  const m = SET.padRumble && gp.vibrationActuator; if (!m || !m.playEffect) return;
  try { const p = m.playEffect('dual-rumble', { duration: ms, startDelay: 0, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }); if (p && p.catch) p.catch(() => {}); } catch (e) {}
}
const KICK = { 1: 0.8, 2: 0.9, 3: 0.3, 4: 0.45, 8: 0.7 };   // the shotgun, the sniper's rifle, the pistol, the machine gun, the RG-6; the others 0.35
function feel(gp) {
  const c = carNow(), v = c ? Math.hypot(c.v, c.vl || 0) : 0, hp = MP.dead ? 0 : MP.hp;
  if (hp < FEEL.hp - 0.5) rumble(gp, 160 + Math.min(240, (FEEL.hp - hp) * 6), 0.35 + (FEEL.hp - hp) / 60, 0.5);
  else if (c && FEEL.v - v > 2.5) rumble(gp, 220, (FEEL.v - v) / 9, 0.5);
  else if (MP.lastShot > FEEL.shot) { const k = KICK[MP.weapon] ?? 0.35; rumble(gp, 50 + 70 * k, k * 0.8, k); }
  FEEL.hp = hp; FEEL.v = v; FEEL.shot = MP.lastShot;
}

/* ---------- every frame while a pad is here ---------- */
function pads() { try { return [...navigator.getGamepads()].filter(fitsPad); } catch (e) { return []; } }
const busy = g => g.buttons.some(b => b.pressed);
function pick() {   // the pad in the hands: another one takes over when it is pressed and this one is not
  const all = pads(), mine = all.find(g => g.index === index);
  const g = mine && (busy(mine) || all.length < 2) ? mine : all.find(busy) || mine || all[0] || null;
  if (g && g.index !== index) take(g);
  return g;
}
function take(g) {
  letGo(); index = g.index; seen = new Set(); readPad(g, S, seen, SET.padAxes);
  PAD.here = true; document.body.classList.add('pad-here'); PAD.dpad = dpadOnly(g); PAD.kind = kindOf(g.id, PAD.dpad); PAD.raw = S.raw; PAD.name = nameOf(g.id);
  padState();
  toast('Геймпад подключён: ' + PAD.name + '. ' + padKey('menu') + ' — меню, кнопки — «Настройки» → «Геймпад»');
}
let toastEl = null, toastT = 0;
function toast(text) {
  if (!SET.padUse) return;
  if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'pad-toast'; toastEl.setAttribute('role', 'status'); document.body.append(toastEl); }
  toastEl.textContent = text; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 5000);
}
function tick(now) {
  if (!running) return;
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  const gp = SET.padUse && !document.hidden && document.hasFocus() ? pick() : null;   // another window or tab has the pad now
  if (!gp) { if (scene) { scene = ''; letGo(); strip(''); } return; }
  readPad(gp, S, seen, SET.padAxes);
  let touched = Math.max(...S.ax.map(Math.abs)) > 0.45;
  for (let i = 0; i < BUTTONS; i++) { const d = +pressed(S.b[i], down[i]); if (d && !down[i]) touched = true; down[i] = d; if (!d) stale[i] = 0; }
  if (padWaits() !== waited) { waited = !waited; stale.set(down); }   // the very press that asked for a new button is not the answer
  if (waited) { const b = down.findIndex((d, i) => d && !stale[i] && !(PAD.dpad && direction(i))); if (b >= 0) { padTake(b); waited = false; stale.set(down); } return; }   // the settings wait for a button
  if (touched) hand(true);
  // a fight or a new life begun by the pad is the pad's; so is one the mouse holds, once the pad is touched
  const f = fight(), d = f && MP.dead;
  if (f && PAD.on && (!live || dead && !d || touched && STATE.locked && now > unlockT)) engage(true);
  if (!f) engage(false);
  live = f; dead = d;
  const top = windowOpen(), root = top || (f && !d && menuOpen() ? BAR : null);
  const name = root ? 'menu' + (root.id || 'bar') : !f ? '' : d ? 'dead' : atWheel() ? 'wheel' : driving() ? 'ride' : 'foot';
  if (name !== scene) { scene = name; letGo(); navClear(); side = ''; if (!root) strip(''); if (name === 'foot') firstTime(); }
  for (let i = 0; i < BUTTONS; i++) { const v = down[i] && !stale[i] ? 1 : 0; hit[i] = v && !on[i] ? 1 : 0; on[i] = v; }
  if (root) menuStep(root, dt, now);
  else if (name === 'dead') deadStep(dt, now);
  else if (name === 'wheel') wheelStep(dt, now);
  else if (name) foot(dt, now, name === 'ride');
  if (f && PAD.on) feel(gp); else { FEEL.shot = MP.lastShot; FEEL.hp = MP.hp; }
}
// the strip of the main buttons, the first time the pad plays
function firstTime() {
  if (!PAD.on) return;
  try { if (localStorage.getItem('dpils.padHints')) return; localStorage.setItem('dpils.padHints', '1'); } catch (e) { return; }
  showHints();
}
function wake() { if (running || !pads().length) return; running = true; last = performance.now(); down.fill(1); stale.fill(1); requestAnimationFrame(tick); }
window.addEventListener('gamepadconnected', wake); wake();
window.addEventListener('gamepaddisconnected', e => {
  if (e.gamepad.index !== index && pads().length) return;
  letGo(); index = -1; if (pads().length) return;   // another one is here: pick() takes it
  running = false; scene = ''; strip(''); PAD.here = PAD.dpad = false; PAD.raw = null; PAD.kind = 'x360'; document.body.classList.remove('pad-here'); padState();
  toast('Геймпад отключён'); if (STATE.pad) engage(false); hand(false);   // the fight goes on without him: the menu, as Esc opens it
});
window.addEventListener('blur', letGo); onAway(letGo);
onChange(() => { if (!SET.padUse && PAD.on) { engage(false); hand(false); } });
const padProbe = () => ({ scene, on: PAD.on, pad: STATE.pad, index, held: [...HELD.keys()], yaw: P.yaw, fov: camera.fov });   // for the tools (window.__city.gamepad)

export { padProbe };

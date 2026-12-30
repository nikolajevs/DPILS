import { STATE } from '../core/state.js';
import { SET } from './settings.js';
import { canvas } from '../render/renderer.js';
import { TOUCH } from '../render/device.js';
import { onAway } from '../core/away.js';
import { stopTouch, touchLook } from './input.js';
import { MP } from './mp.js';

/* ---------- the fight buttons of a touch screen ----------
   A phone or a tablet (the primary pointer is coarse) fights without a mouse and a keyboard, laid out the way the
   mobile shooters have taught the hands (CoD Mobile, PUBG Mobile, Standoff 2):
   - the left thumb: the walking joystick, floating in the left half of the view, resting bottom-left; pushed on
     forward past its ring it sprints, slid up to the lock over it and let go it keeps sprinting (src/game/input.js);
     a second, smaller fire button over it shoots while the right thumb aims;
   - the right thumb: the look joystick low in the corner (src/game/input.js): pushed and held it keeps turning the
     view; round it in an arc the crouch, the sight, the big fire and the jump, the reload farther out. Any of these
     held and dragged turns the view too, as a swipe of the free right half does — so no touch there is lost and the
     gun keeps firing while it turns. A tap of the sight leaves it up until the next tap (the thumb goes back to the
     joystick), held it goes down with the release; «Переключать» of the settings works as on a computer;
   - the steering wheel over the arc only within reach of a car, and in it as the way out;
   - beside the belt, bottom middle: the med kit and the grenade with their counts; by the minimap: the torch, once
     the game has a key for it (SET.keys.light), lit while the body has the class lit;
   - the top left: a row of small buttons — the menu (the column the Esc menu is on a computer: the map, the stats,
     the leaders, the team, the settings, «Выйти из игры»), the held scoreboard, the chat, the inventory and, online,
     the held radio;
   - the bottom middle (src/style.css): the two weapons of the belt (a tap takes one), the health and the magazine.
   The buttons speak the same language as the mouse and the keys: they dispatch synthetic MouseEvent (fire / aim —
   the canvas and window listeners of mp.js), KeyboardEvent (the actions of SET.keys, so a remapped key follows).
   No game logic lives here. STATE.touch tells mp.js that the fight is engaged without a pointer lock: the gates of
   fire(), the grenade's charge and throw accept it beside STATE.locked.
   The layer is drawn only in a living fight (body.mp, not .dead) and fades under the windows of the HUD; its
   buttons keep their pointer events while faded, so a fire held when a window opens still receives its release. */
const COARSE = TOUCH;   // src/render/device.js
STATE.touch = COARSE;

if (COARSE) {
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = {
    fire: svg('<path d="M12 2.5c2.1 1.7 3.2 4.1 3.2 6.8V17H8.8V9.3c0-2.7 1.1-5.1 3.2-6.8z"/><path d="M8.8 12h6.4M7.5 20.5h9"/>'),
    aim: svg('<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>'),
    jump: svg('<path d="M6 12.5l6-6 6 6M6 18.5l6-6 6 6"/>'),
    crouch: svg('<path d="M6 6.5l6 6 6-6"/><path d="M4.5 18h15"/><path d="M8 14.5h8" opacity=".55"/>'),
    reload: svg('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4.2h-4.2"/>'),
    nade: svg('<circle cx="12" cy="14" r="7"/><path d="M10 7h4v3h-4zM14 5l3-2"/>'),
    med: svg('<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M12 10v6M9 13h6M9 6V4h6v2"/>'),
    menu: svg('<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>'),
    board: svg('<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M9.5 10v9"/>'),
    chat: svg('<path d="M4.5 5.5h15v10h-9l-6 4.5z"/>'),
    inv: svg('<path d="M8.5 7.5V6a3.5 3.5 0 0 1 7 0v1.5"/><rect x="5" y="7.5" width="14" height="13" rx="3"/><path d="M9 13.5h6"/>'),
    mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
    light: svg('<path d="M8 3h8v4l-2 3v10a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V10L8 7z"/><path d="M8 7h8M12 13v2"/>'),
    use: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/><path d="M3.8 10.5h6M14.2 10.5h6M12 14.2v6.2"/>'),   // the steering wheel: in and out of the car
  };
  ICON.seat = svg('<path d="M7 4.5v8h7l2.5 7M7 12.5v7"/><path d="M13 5.5h7M17.5 3l2.5 2.5L17.5 8"/>');   // a seat and the way to the next one
  ICON.brake = '<svg class="brake" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><path d="M10.4 15V9h2.1a1.8 1.8 0 0 1 0 3.6h-2.1M4.2 6a10 10 0 0 0 0 12M19.8 6a10 10 0 0 1 0 12"/></svg>';   // the handbrake: the jump button at the wheel
  ICON.jump += ICON.brake;
  ICON.dsc = '<span class="t-word">DSC</span>';
  ICON.horn = svg('<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16 9.5a4 4 0 0 1 0 5M18.5 7a8 8 0 0 1 0 10"/>');
  const nmHint = document.querySelector('.nm-hint'); if (nmHint) nmHint.textContent = 'касание — выбор';
  const layer = document.createElement('div'); layer.id = 'touch';
  const mk = (act, label, cls) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 't-btn ' + cls; b.dataset.act = act;
    b.setAttribute('aria-label', label); b.innerHTML = ICON[act.replace(/^l/, '')] || ICON[act];
    return b;
  };
  // the top left: the small buttons of the fight
  const util = document.createElement('div'); util.className = 't-util';
  util.append(mk('menu', 'Меню', 't-menu'), mk('board', 'Таблица очков (удерживать)', 't-board'), mk('chat', 'Чат', 't-chat'), mk('inv', 'Инвентарь', 't-inv'), mk('mic', 'Рация (удерживать)', 't-mic'));
  layer.append(util);
  // the left thumb: the fire over the joystick; the right thumb: the arc round the look joystick; the med kit and the grenade by the belt
  layer.append(mk('lfire', 'Огонь (левая рука)', 't-lfire'),
    mk('crouch', 'Присесть', 't-crouch'), mk('reload', 'Перезарядка', 't-reload'), mk('aim', 'Прицел', 't-aim'), mk('jump', 'Прыжок', 't-jump'),
    mk('med', 'Аптечка', 't-med'), mk('nade', 'Граната', 't-nade'), mk('fire', 'Огонь', 't-fire'),
    mk('use', 'Машина: сесть / выйти', 't-use'), mk('dsc', 'DSC: выключить — режим дрифта', 't-dsc'), mk('seat', 'Пересесть на свободное место', 't-seat'), mk('horn', 'Сигнал (удерживать)', 't-horn'));   // shown by a car and in it (body.carnear, body.driving, a passenger body.riding: src/game/vehicles.js)
  if (SET.keys.light) layer.append(mk('light', 'Фонарик', 't-light'));
  // the counts on the grenade and the med kit (the chips of the HUD stay hidden on a touch screen)
  const cnt = b => { const c = document.createElement('b'); c.className = 't-cnt'; b.append(c); return c; };
  const nadeBtn = layer.querySelector('.t-nade'), medBtn = layer.querySelector('.t-med'), nadeCnt = cnt(nadeBtn), medCnt = cnt(medBtn);
  document.body.appendChild(layer);

  /* the synthetic events: the same paths a mouse and a keyboard take (mp.js, input.js, player.js) */
  const mouse = (button, down) => (down ? canvas : window).dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', { button, bubbles: true, cancelable: true }));
  const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }));
  const tapKey = code => { key(code, true); key(code, false); };
  let fireN = 0;   // the two fire buttons: the gun fires while either is held
  const fireDown = () => { if (fireN++ === 0) mouse(0, true); }, fireUp = () => { if (fireN > 0 && --fireN === 0) mouse(0, false); };
  const aimed = () => MP.scope || MP.glAim; let aimT = 0, aimWas = false;
  const HOLD = {   // pressed — down, released — up
    fire: [fireDown, fireUp], lfire: [fireDown, fireUp],
    aim: [() => { aimT = performance.now(); aimWas = aimed(); mouse(2, true); }, () => { if (SET.aimToggle || aimWas || !aimed() || performance.now() - aimT > 280) mouse(2, false); }],   // a tap leaves the sight up
    jump: [() => key(SET.keys.jump, true), () => key(SET.keys.jump, false)],
    board: [() => key(SET.keys.board, true), () => key(SET.keys.board, false)],
    horn: [() => key(SET.keys.grenade, true), () => key(SET.keys.grenade, false)],
    mic: [() => key(SET.keys.voice, true), () => key(SET.keys.voice, false)],
  };
  const TOGGLE = { crouch: () => SET.keys.crouch };   // a tap in, a tap out
  const TAP = {
    reload: () => tapKey(SET.keys.reload),
    nade: () => tapKey(SET.keys.grenade),
    med: () => tapKey(SET.keys.med),
    inv: () => tapKey(SET.keys.inv),
    chat: () => tapKey(SET.keys.chat),
    menu: () => menu(true),
    use: () => tapKey(SET.keys.use),
    dsc: () => tapKey(SET.keys.dsc),
    seat: () => tapKey(SET.keys.carSeat),
    light: () => tapKey(SET.keys.light),
  };
  const DRAG = new Set(['fire', 'aim', 'jump', 'crouch', 'reload']);   // held and dragged, they turn the view (the right thumb never leaves the gun)
  const held = new Set(), on = new Set();
  // a window of the HUD (inventory, settings, map, chat, the death card, the menu) takes the fight away, as the
  // released pointer lock does for the mouse: nothing pressed behind it, and a held fire lets go when it opens
  const BLOCK = 'body.tmenu, .mp-settings:not([hidden]), .bigmap:not([hidden]), .mp-dead:not([hidden]), .mp-end:not([hidden]), .start:not([hidden]), .auth:not([hidden]), .credits:not([hidden]), .mp-chat.open';
  const blocked = () => !!document.querySelector(BLOCK);
  const press = act => {
    if (blocked()) return;
    if (HOLD[act]) { if (!held.has(act)) { held.add(act); HOLD[act][0](); } return; }
    if (TOGGLE[act]) {
      const k = TOGGLE[act]();
      if (on.has(act)) { on.delete(act); key(k, false); } else { on.add(act); key(k, true); }
      layer.querySelector(`[data-act="${act}"]`).classList.toggle('on', on.has(act));
      return;
    }
    if (TAP[act]) TAP[act]();
  };
  const release = act => { if (HOLD[act] && held.has(act)) { held.delete(act); HOLD[act][1](); } };
  const reset = () => {   // the window lost focus, a window of the HUD opened, the fighter died or left: nothing stays pressed (the chat clears the keys anyway — a toggle left lit would lie)
    for (const act of [...held]) release(act);
    if (!SET.aimToggle && aimed()) mouse(2, false);   // the sight a tap left up
    fireN = 0;
    for (const act of [...on]) { on.delete(act); key(TOGGLE[act](), false); layer.querySelector(`[data-act="${act}"]`).classList.remove('on'); }
    layer.querySelectorAll('.t-btn.held').forEach(b => b.classList.remove('held'));
    stopTouch();   // the joysticks home, the sprint lock let go
  };
  for (const b of layer.querySelectorAll('.t-btn')) {
    const act = b.dataset.act; let px = 0, py = 0;
    b.addEventListener('pointerdown', e => {
      e.preventDefault();   // no compatibility mouse events, no focus stolen from the view
      try { b.setPointerCapture(e.pointerId); } catch (err) {}
      px = e.clientX; py = e.clientY;
      b.classList.add('held'); press(act);
    });
    if (DRAG.has(act)) b.addEventListener('pointermove', e => {
      if (!b.classList.contains('held') || blocked()) return;
      touchLook(e.clientX - px, e.clientY - py); px = e.clientX; py = e.clientY;
    });
    const up = () => { b.classList.remove('held'); release(act); };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  window.addEventListener('blur', reset); onAway(reset);
  const mo = new MutationObserver(() => { const cl = document.body.classList; if (cl.contains('dead') || !cl.contains('mp') || blocked()) reset(); if (!cl.contains('mp') || cl.contains('dead')) menu(false); });
  mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  for (const el of document.querySelectorAll('.mp-settings, .bigmap, .mp-dead, .mp-end, .start, .auth, .credits, .mp-chat')) mo.observe(el, { attributes: true, attributeFilter: ['hidden', 'class'] });

  /* the menu: the button bar of the page as a column over a veil (the Esc menu of a computer). «Продолжить», a tap
     on the veil or any of its buttons (the window it opens takes its place) closes it; the fight goes on behind. */
  function menu(open) { if (document.body.classList.contains('tmenu') !== open) document.body.classList.toggle('tmenu', open); }
  const bar = document.querySelector('.hud .bar');
  if (bar) bar.addEventListener('click', e => { if (e.target.closest('button')) menu(false); });
  window.addEventListener('pointerdown', e => {   // the veil: before the view takes the touch for the joystick or the look
    if (!document.body.classList.contains('tmenu') || (bar && bar.contains(e.target))) return;
    e.preventDefault(); e.stopPropagation(); menu(false);
  }, true);

  /* the grenade the button takes (the kind lit in the HUD's chip, or the first there is) with its count, the med kits */
  const counts = () => {
    const kinds = [...document.querySelectorAll('#mpNadeSet .mp-nd')], n = k => +(k.querySelector('.cnt').textContent) || 0;
    const sel = kinds.find(k => k.classList.contains('sel') && n(k) > 0) || kinds.find(k => n(k) > 0) || kinds[0];
    if (sel) {
      if (nadeBtn.dataset.kind !== sel.dataset.kind) { nadeBtn.dataset.kind = sel.dataset.kind; nadeBtn.querySelector('svg').outerHTML = sel.querySelector('svg').outerHTML; }
      nadeCnt.textContent = n(sel); nadeBtn.dataset.empty = kinds.some(k => n(k) > 0) ? 0 : 1;
    }
    const meds = document.getElementById('mpMeds'); medCnt.textContent = meds ? meds.textContent : '0'; medBtn.dataset.empty = +medCnt.textContent > 0 ? 0 : 1;
  };
  const stat = document.getElementById('mpStat');
  if (stat) new MutationObserver(counts).observe(stat, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'data-empty'] });
  counts();
  // the med kit and the grenade stand by the belt (style.css): how many cells it has
  const belt = document.getElementById('mpSlots'), cells = () => layer.style.setProperty('--belt', Math.max(1, belt.childElementCount));
  if (belt) { new MutationObserver(cells).observe(belt, { childList: true }); cells(); }
}

/* ---------- the whole screen, held sideways ----------
   A phone fights without the bars of the browser: the tap on «Играть» of the start card (a gesture
   of the user, as the Fullscreen API wants) asks for the whole screen and then locks it sideways — Chrome on Android
   locks the orientation only in the full screen. Leaving the fight unlocks the orientation, the screen stays whole.
   iPhone Safari has no full screen for a page: there the game opens without the address bar from the home screen
   («Поделиться» → «На экран „Домой“», manifest.webmanifest and the apple-mobile-web-app meta of index.html), and a
   fight held upright gets a short hint to turn the phone. A page opened from the home screen (display-mode fullscreen
   or standalone) asks for nothing: the manifest gives it the whole screen and the landscape. The «Во весь экран»
   button of the menu bar takes the screen back after a swipe gave it to the browser, or on iPhone tells the way. */
if (COARSE) {
  const doc = document, root = doc.documentElement;
  const fsEl = () => doc.fullscreenElement || doc.webkitFullscreenElement || null;
  const fsReq = root.requestFullscreen || root.webkitRequestFullscreen;
  const app = () => { try { return navigator.standalone === true || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches; } catch (e) { return false; } };
  const lock = () => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch (e) {} };
  const unlock = () => { try { const o = screen.orientation; if (o && o.unlock) o.unlock(); } catch (e) {} };
  const whole = () => {
    if (app()) return;
    if (fsEl()) { lock(); return; }
    if (!fsReq) return;
    try { const p = fsReq.call(root, { navigationUI: 'hide' }); if (p && p.then) p.then(lock, () => {}); else lock(); } catch (e) {}
  };

  // a short line under the score, gone by itself or at a touch
  const tip = doc.createElement('div'); tip.className = 't-tip'; tip.hidden = true; tip.setAttribute('role', 'status');
  doc.body.appendChild(tip);
  let tipT = 0, tipKind = '';
  const say = (kind, text, ms) => { tipKind = kind; tip.textContent = text; tip.hidden = false; clearTimeout(tipT); tipT = setTimeout(() => { tip.hidden = true; }, ms); };
  tip.addEventListener('pointerdown', () => { tip.hidden = true; });

  // a phone held upright in the fight: told once each time the fight begins, the hint goes when the phone turns
  const upright = matchMedia('(orientation: portrait) and (max-width: 700px)');
  let told = false;
  const look = () => {
    if (!doc.body.classList.contains('mp')) { told = false; return; }
    if (!upright.matches) { if (tipKind === 'turn') tip.hidden = true; return; }
    if (!told) { told = true; say('turn', 'Поверните телефон горизонтально — так бой удобнее', 6000); }
  };
  if (upright.addEventListener) upright.addEventListener('change', look);

  const bFull = doc.getElementById('bFull');
  const showFull = () => { if (bFull) bFull.hidden = app() || !!fsEl(); };
  if (bFull) bFull.onclick = () => {
    if (fsReq) whole();
    else say('ios', 'Полный экран на iPhone: «Поделиться» → «На экран „Домой“» — игра откроется оттуда без адресной строки', 9000);
  };
  doc.addEventListener('fullscreenchange', showFull); doc.addEventListener('webkitfullscreenchange', showFull);
  showFull();

  doc.getElementById('goPlay')?.addEventListener('click', whole);
  let inFight = false;
  new MutationObserver(() => {
    const now = doc.body.classList.contains('mp');
    if (inFight && !now) unlock();
    inFight = now; look();
  }).observe(doc.body, { attributes: true, attributeFilter: ['class'] });
}

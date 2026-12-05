import { STATE } from '../core/state.js';
import { SET } from './settings.js';
import { canvas } from '../render/renderer.js';

/* ---------- the fight buttons of a touch screen ----------
   A phone or a tablet (the primary pointer is coarse) fights without a mouse and a keyboard: the left half of the
   view is the walking joystick, the right half the look (src/game/input.js), and this layer adds the buttons of the
   fight around them — fire, aim, jump, crouch, run, reload, the grenade, the med kit, the inventory, the next
   weapon, the chat and the held scoreboard. The buttons speak the same language as the mouse and the keys: they
   dispatch synthetic MouseEvent (fire / aim — the canvas and window listeners of mp.js), KeyboardEvent (the actions
   of SET.keys, so a remapped key follows) and WheelEvent (the weapon belt, the grenade menu, the optic's
   magnification). No game logic lives here. STATE.touch tells mp.js that the fight is engaged without a pointer
   lock: the gates of fire(), the grenade's charge and throw accept it beside STATE.locked.
   The layer is drawn only in a living fight (body.mp, not .dead) and fades under the windows of the HUD; its
   buttons keep their pointer events while faded, so a fire held when a window opens still receives its release. */
const COARSE = matchMedia('(pointer: coarse)').matches;
STATE.touch = COARSE;

if (COARSE) {
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICON = {
    fire: svg('<circle cx="12" cy="12" r="7.5"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>'),
    aim: svg('<circle cx="12" cy="12" r="6"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>'),
    jump: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
    crouch: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
    run: svg('<path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5z"/>'),
    reload: svg('<path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4"/>'),
    nade: svg('<circle cx="12" cy="14" r="7"/><path d="M10 7h4v3h-4zM14 5l3-2"/>'),
    med: svg('<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M12 10v6M9 13h6M9 6V4h6v2"/>'),
    inv: svg('<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V5a3 3 0 0 1 6 0v2M4 12h16"/>'),
    cycle: svg('<path d="M4 8h13M14 4l4 4-4 4M20 16H7M10 12l-4 4 4 4"/>'),
    chat: svg('<path d="M4 5h16v10H10l-6 5z"/>'),
    board: svg('<path d="M5 6h14M5 12h14M5 18h9"/>'),
  };
  const nmHint = document.querySelector('.nm-hint'); if (nmHint) nmHint.textContent = 'касание — выбор';
  const layer = document.createElement('div'); layer.id = 'touch';
  const mk = (act, label, cls) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 't-btn ' + cls; b.dataset.act = act;
    b.setAttribute('aria-label', label); b.innerHTML = ICON[act];
    return b;
  };
  // the row above the fire cluster: the small actions of the fight
  const acts = document.createElement('div'); acts.className = 't-acts';
  acts.append(mk('nade', 'Граната', 't-nade'), mk('med', 'Аптечка', 't-med'), mk('inv', 'Инвентарь', 't-inv'), mk('cycle', 'Следующее оружие', 't-cycle'), mk('chat', 'Чат', 't-chat'), mk('board', 'Таблица очков (удерживать)', 't-board'));
  layer.append(acts);
  // the cluster of the right thumb
  layer.append(mk('run', 'Бег', 't-run'), mk('crouch', 'Присесть', 't-crouch'), mk('reload', 'Перезарядка', 't-reload'), mk('jump', 'Прыжок', 't-jump'), mk('aim', 'Прицел', 't-aim'), mk('fire', 'Огонь', 't-fire'));
  document.body.appendChild(layer);

  /* the synthetic events: the same paths a mouse and a keyboard take (mp.js, input.js, player.js) */
  const mouse = (button, down) => (down ? canvas : window).dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', { button, bubbles: true, cancelable: true }));
  const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }));
  const tapKey = code => { key(code, true); key(code, false); };
  const HOLD = {   // pressed — down, released — up
    fire: [() => mouse(0, true), () => mouse(0, false)],
    aim: [() => mouse(2, true), () => mouse(2, false)],
    jump: [() => key(SET.keys.jump, true), () => key(SET.keys.jump, false)],
    board: [() => key(SET.keys.board, true), () => key(SET.keys.board, false)],
  };
  const TOGGLE = { crouch: () => SET.keys.crouch, run: () => SET.keys.run };   // a tap in, a tap out
  const TAP = {
    reload: () => tapKey(SET.keys.reload),
    nade: () => tapKey(SET.keys.grenade),
    med: () => tapKey(SET.keys.med),
    inv: () => tapKey(SET.keys.inv),
    chat: () => tapKey(SET.keys.chat),
    cycle: () => canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true })),   // the belt, the grenade menu or the optic's magnification — whatever the wheel does now
  };
  const held = new Set(), on = new Set();
  // a window of the HUD (inventory, settings, map, chat, the death card) takes the fight away, as the released
  // pointer lock does for the mouse: nothing pressed behind it, and a held fire lets go when it opens
  const BLOCK = '.mp-settings:not([hidden]), .bigmap:not([hidden]), .mp-dead:not([hidden]), .mp-end:not([hidden]), .start:not([hidden]), .auth:not([hidden]), .credits:not([hidden]), .mp-chat.open';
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
    for (const act of [...on]) { on.delete(act); key(TOGGLE[act](), false); layer.querySelector(`[data-act="${act}"]`).classList.remove('on'); }
    layer.querySelectorAll('.t-btn.held').forEach(b => b.classList.remove('held'));
  };
  for (const b of layer.querySelectorAll('.t-btn')) {
    const act = b.dataset.act;
    b.addEventListener('pointerdown', e => {
      e.preventDefault();   // no compatibility mouse events, no focus stolen from the view
      try { b.setPointerCapture(e.pointerId); } catch (err) {}
      b.classList.add('held'); press(act);
    });
    const up = () => { b.classList.remove('held'); release(act); };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  window.addEventListener('blur', reset);
  const mo = new MutationObserver(() => { const cl = document.body.classList; if (cl.contains('dead') || !cl.contains('mp') || blocked()) reset(); });
  mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  for (const el of document.querySelectorAll('.mp-settings, .bigmap, .mp-dead, .mp-end, .start, .auth, .credits, .mp-chat')) mo.observe(el, { attributes: true, attributeFilter: ['hidden', 'class'] });
}

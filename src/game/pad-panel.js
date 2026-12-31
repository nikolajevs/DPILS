import { SET, check, choices, column, group, head, hint, mult, onBuild, percent, save, slider } from './settings.js';
import { PAD, padKey } from './pad-hint.js';
import { PAD_ACTIONS, PAD_KEYS, bindKey } from './pad-map.mjs';

/* ---------- the «Геймпад» tab of the settings ----------
   Whether a pad is here and what it is called, the speed of the look, the dead zone, the shake, and the button of every
   action. A click on a button waits for the pad (padTake, called by src/game/gamepad.js with the button pressed); a
   button in use swaps places with it, as the keys do. */
let pane = null, waiting = null, state = null, axes = null, rows = {};
const text = b => { b.textContent = padKey(b.dataset.action); };
function cancel() { if (!waiting) return; const b = waiting; waiting = null; clearTimeout(timer); b.classList.remove('waiting'); text(b); }
let timer = 0;
function padWaits() { return !!waiting && waiting.isConnected; }
function padTake(button) {
  if (!padWaits()) return;
  const b = waiting, a = b.dataset.action, other = bindKey(SET.pad, a, button);
  waiting = null; clearTimeout(timer); b.classList.remove('waiting'); save(); text(b);
  if (other) text(rows[other]);
}
// the line of the state and the names of the buttons, again when a pad comes, goes or is changed for another
function padState() {
  if (!state || !state.isConnected) return;
  state.textContent = PAD.here ? 'Подключён: ' + PAD.name : 'Геймпад не найден. Подключите его по USB и нажмите на нём любую кнопку: до этого браузер его не показывает.';
  state.classList.toggle('on', PAD.here);
  axes.hidden = !PAD.raw;
  for (const b of Object.values(rows)) if (b !== waiting) text(b);
}
function fill(p) {
  cancel(); p.textContent = ''; rows = {};
  state = document.createElement('p'); state.className = 'pad-state'; state.setAttribute('role', 'status');
  axes = group(choices('Оси правого стика', 'padAxes', [['', 'Авто'], ['2,3', '3 и 4'], ['2,5', '3 и 6'], ['3,4', '4 и 5']]),
    hint('Геймпад незнаком браузеру. Если камера не слушается правого стика, выберите другую пару, а кнопки назначьте справа.'));
  const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'btn set-sub-reset'; reset.textContent = 'Сбросить кнопки';
  reset.onclick = () => { cancel(); SET.pad = { ...PAD_KEYS }; save(); padState(); };
  const left = column(head('Геймпад'), state,
    group(check('Использовать геймпад', 'padUse'),
      slider('Скорость обзора', 'padSens', 0.3, 3, 0.05, mult),
      slider('Мёртвая зона стиков', 'padDead', 0.04, 0.4, 0.01, percent),
      check('Вибрация', 'padRumble')),
    axes, hint('Левый стик — ходьба и руль, правый — обзор. Если вид плывёт сам, увеличьте мёртвую зону. Скорость в прицеле и ось Y — общие с мышью: «Оптика» и «Игра».'), reset);
  const keys = document.createElement('div'); keys.className = 'set-keys';
  for (const [a, name, , car] of PAD_ACTIONS) {
    const row = document.createElement('div'), n = document.createElement('span'), b = document.createElement('button');
    row.className = 'set-key'; n.textContent = name; n.id = 'padAction-' + a;
    if (car) { const s = document.createElement('small'); s.textContent = 'в машине: ' + car; n.append(s); }
    b.type = 'button'; b.dataset.action = a; b.id = 'padBind-' + a; b.setAttribute('aria-labelledby', n.id + ' ' + b.id);
    b.onclick = () => {
      const same = waiting === b; cancel(); if (same) return;
      waiting = b; b.textContent = PAD.here ? 'Нажмите…' : 'Нет геймпада'; b.classList.add('waiting'); timer = setTimeout(cancel, 6000);
    };
    b.onblur = cancel;
    row.append(n, b); keys.append(row); rows[a] = b;
  }
  p.append(left, column(head('Кнопки'), keys));
  padState();
}
onBuild(panes => { pane = panes.pad; if (pane) fill(pane); });

export { padState, padTake, padWaits };

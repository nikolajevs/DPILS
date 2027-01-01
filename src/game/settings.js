import { $ } from '../core/env.js';
import { RULES, ITEMS } from '../../server/combat.mjs';
import { TOUCH } from '../render/device.js';
import { DPAD_KEYS, PAD_KEYS, cleanKeys } from './pad-map.mjs';

/* ---------- player settings ----------
   Mouse and touch look sensitivity, field of view, the volume of the sounds and of the voices, inverted look, the med kit used by
   itself, the look of the crosshair and of the sights, and the keys of the game. Kept in localStorage (the page works
   without it). The panel opens with the "Настройки" button or O.
   The panel is split into tabs: Игра, Графика, Звук, Прицел, Оптика, Клавиши, Геймпад (src/game/pad-panel.js). The active tab is remembered between
   visits (dpils.setTab); the arrows move between tabs when one is focused. Other modules fill their tab through
   onBuild: the hook receives the map of tab panes (the graphics quality fills 'video', see game/input.js) and hears the
   reset through onReset. */
const ACTIONS = [
  ['forward', 'Вперёд', 'KeyW'], ['back', 'Назад', 'KeyS'], ['left', 'Влево', 'KeyA'], ['right', 'Вправо', 'KeyD'], ['run', 'Бег', 'ShiftLeft'],
  ['jump', 'Прыжок', 'Space'], ['crouch', 'Присесть', 'KeyC'], ['reload', 'Перезарядка', 'KeyR'], ['grenade', 'Гранаты: меню, колесо — тип', 'KeyG'],
  ['smoke', 'Дымовая граната (сразу)', 'KeyB'], ['napalm', 'Напалм (сразу)', 'KeyN'],
  ['w1', 'Автомат', 'Digit1'], ['w2', 'Дробовик', 'Digit2'], ['w3', 'Снайперская', 'Digit3'], ['w4', 'Пистолет', 'Digit4'], ['w5', 'Пулемёт', 'Digit5'],
  ['w6', 'M4A1', 'Digit6'], ['w7', 'SCAR-L', 'Digit7'], ['w8', 'AR-15', 'Digit8'], ['w9', 'РГ-6', 'Digit9'],
  ['knife', 'Нож: взять / убрать', 'KeyZ'], ['light', 'Фонарик', 'KeyL'],
  ['inv', 'Инвентарь', 'KeyI'], ['med', 'Аптечка (использовать)', 'KeyH'],
  ['voice', 'Рация (удерживать)', 'KeyV'], ['chat', 'Чат всем', 'KeyY'], ['teamChat', 'Чат команде', 'KeyU'], ['board', 'Таблица очков', 'Tab'],
  ['team', 'Команда: состав, приглашения, чат', 'KeyP'],
  ['carView', 'Сменить вид пешком или в машине', 'KeyT'], ['use', 'Машина: сесть / выйти', 'KeyE'],
  ['dsc', 'Машина: DSC (выключить — режим дрифта)', 'KeyX'], ['carSeat', 'Машина: пересесть на свободное место', 'KeyQ'],
];
/* the crosshair (the Прицел tab): its shape, the colour and how see-through it is, the scale of its lines and of the
   gap, the dot, the dark outline; then what it tells: the spread, the magazine, the reload, the hits */
const CROSS_DEF = { crossStyle: 'cross', crossCol: '#ffffff', crossAlpha: 1, crossLen: 1, crossTh: 1, crossGap: 1, crossDot: true, crossDotSize: 2, crossOutline: 0.45, crossDyn: true, crossAmmo: true, crossReload: true, crossHit: true };
/* the sights (the Оптика tab): the right button held or toggled, the mouse while aiming, the red dot of the collimator,
   the reticle of the long scope and its range marks, the magnification the 8× optic comes up with (the wheel keeps it) */
const OPTIC_DEF = { aimToggle: false, adsSens: 1, redCol: '#ff2a1a', redSize: 6, scopeRet: 'black', scopeBdc: true, opticMag: 8 };
/* the med kit by itself (the Игра tab): spent as the health falls to the threshold, after a pause with no new damage,
   the last kit kept for the hand if asked */
const HEAL_DEF = { autoHeal: false, autoHealAt: 40, autoHealDelay: 0, autoHealKeep: false };
const CAMERA_DEF = { camDistance: 4.8, camElevation: 26, camSide: 0, camReturn: 0.35 };
const CAMERA_RANGE = { camDistance: [2, 7], camElevation: [12, 36], camSide: [-1, 1], camReturn: [0, 0.8] };
/* the gamepad (its tab: src/game/pad-panel.js): used at all, the speed of the look, the dead zone of the sticks, the
   shake, the axes of the right stick of a pad the browser does not know; its buttons are SET.pad (pad-map.mjs) */
const PAD_DEF = { padUse: true, padSens: 1, padDead: 0.12, padRumble: true, padAxes: '' };
const DEFAULTS = { sens: 1, touchSens: 1, touchStick: 1, fov: 66, thirdPerson: false, ...CAMERA_DEF, vol: 0.8, voiceVol: 1, ambVol: 0.6, invertY: false, ...CROSS_DEF, ...OPTIC_DEF, ...HEAL_DEF, ...PAD_DEF, perfHud: 1 };
const CROSS_COLS = ['#ffffff', '#8dff7a', '#5ad7ff', '#ffd75a', '#ff6a5a', '#ff7ad9'].map((c, i) => [c, ['Белый', 'Зелёный', 'Голубой', 'Жёлтый', 'Красный', 'Розовый'][i], c]);
const RED_COLS = ['#ff2a1a', '#3dff5a', '#ffb21a', '#ff2ad4', '#2ad8ff'];
const STYLES = ['cross', 'tee', 'circle', 'crossCircle', 'dot', 'none'];
const RETICLES = [['black', 'Чёрная', '#111111'], ['red', 'Красная подсветка', '#ff3b2a'], ['green', 'Зелёная подсветка', '#46f05a']];
const HEX = /^#[0-9a-f]{6}$/i;
/* the numbers: [min, max] — a stored value is clamped to them, the code of the crosshair too */
const RANGE = { ...CAMERA_RANGE, crossAlpha: [0.2, 1], crossLen: [0.3, 2.5], crossTh: [0.5, 3], crossGap: [0, 3], crossDotSize: [1, 8], crossOutline: [0, 1], adsSens: [0.3, 2], redSize: [3, 12], opticMag: [4, 8], autoHealAt: [10, 90], autoHealDelay: [0, 5], padSens: [0.3, 3], padDead: [0.04, 0.4] };
const SET = { ...DEFAULTS, v: 3, keys: Object.fromEntries(ACTIONS.map(a => [a[0], a[2]])), pad: { ...PAD_KEYS }, padDpad: { ...DPAD_KEYS } };
const listeners = [], buildHooks = [], resetHooks = [];
const onBuild = f => { buildHooks.push(f); };
const onReset = f => { resetHooks.push(f); };
const clamp = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
try {
  const s = JSON.parse(localStorage.getItem('dpils.settings') || '{}'), num = clamp;
  SET.sens = num(s.sens, 0.2, 3, 1); SET.touchSens = num(s.touchSens, 0.4, 2.5, 1); SET.touchStick = num(s.touchStick, 0.4, 2.5, 1); SET.fov = num(s.fov, 60, 100, 66); SET.vol = num(s.vol, 0, 1, 0.8); SET.voiceVol = num(s.voiceVol, 0, 1, 1); SET.ambVol = num(s.ambVol, 0, 1, 0.6); SET.invertY = s.invertY === true;
  for (const [k, [lo, hi]] of Object.entries(RANGE)) SET[k] = num(s[k], lo, hi, DEFAULTS[k]);
  SET.opticMag = Math.round(SET.opticMag);
  for (const k of ['crossDot', 'crossDyn', 'crossAmmo', 'crossReload', 'crossHit', 'scopeBdc', 'padUse', 'padRumble']) SET[k] = s[k] !== false;   // on unless turned off
  for (const k of ['thirdPerson', 'aimToggle', 'autoHeal', 'autoHealKeep']) SET[k] = s[k] === true;   // off unless turned on
  SET.pad = cleanKeys(s.pad); SET.padDpad = cleanKeys(s.padDpad, DPAD_KEYS); SET.padAxes = ['2,3', '2,5', '3,4'].includes(s.padAxes) ? s.padAxes : '';
  SET.crossStyle = STYLES.includes(s.crossStyle) ? s.crossStyle : 'cross';
  SET.crossCol = HEX.test(s.crossCol) ? s.crossCol.toLowerCase() : '#ffffff';
  SET.redCol = HEX.test(s.redCol) ? s.redCol.toLowerCase() : DEFAULTS.redCol;
  SET.scopeRet = RETICLES.some(r => r[0] === s.scopeRet) ? s.scopeRet : 'black';
  SET.perfHud = s.perfHud === false ? 0 : [0, 1, 2].includes(s.perfHud) ? s.perfHud : 1;   // the measurements under the minimap: 0 none, 1 the performance line, 2 the panel (src/ui/debug-panel.js); F3 goes round; it used to be on or off
  if (s.keys && typeof s.keys === 'object') for (const [a, , d] of ACTIONS) if (typeof s.keys[a] === 'string' && /^[A-Za-z0-9]{1,16}$/.test(s.keys[a])) SET.keys[a] = s.keys[a];
  for (const a of ['knife', 'light']) if (s.keys && !s.keys[a] && ACTIONS.some(b => b[0] !== a && SET.keys[b[0]] === SET.keys[a])) SET.keys[a] = ['KeyJ', 'KeyK', 'KeyL', 'KeyZ'].find(c => !Object.values(SET.keys).includes(c)) || SET.keys[a];   // an action newer than the player's keys whose own key he has given to another
  if ((s.v || 1) < 3 && /^Control/.test(SET.keys.crouch)) { SET.keys.crouch = 'KeyC'; save(); }   // v3: crouch returns from Ctrl to C — Ctrl combos belong to the browser; a saved Ctrl default follows once
} catch (e) {}
function save() { try { localStorage.setItem('dpils.settings', JSON.stringify(SET)); } catch (e) {} for (const f of listeners) f(); }
const onChange = f => { listeners.push(f); };
const NAMES = { Space: 'Пробел', ShiftLeft: 'Shift', ShiftRight: 'Shift (прав.)', ControlLeft: 'Ctrl', ControlRight: 'Ctrl (прав.)', Tab: 'Tab', Enter: 'Enter', Backquote: '`', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps', Backspace: '⌫' };
const keyName = c => NAMES[c] || c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
const rgba = (hex, a) => 'rgba(' + parseInt(hex.slice(1, 3), 16) + ', ' + parseInt(hex.slice(3, 5), 16) + ', ' + parseInt(hex.slice(5, 7), 16) + ', ' + a + ')';

/* ---------- the look of the crosshair ----------
   Shared by the fight (mp.js crossTick) and the preview of the panel. base: the weapon's own lines { gap, len, th, ring };
   gap: the gap now, in pixels (the spread already in it); col: the colour now (the magazine may have tinted it).
   The shotgun's ring is the cone of its pellets: it stays a ring in every shape but the dot and none. The circle shape
   draws its ring through the middle of where the lines would be, the cross-in-circle round their ends. */
function crossLook(el, base, gap, col) {
  const st = SET.crossStyle, ring = !!base.ring && st !== 'dot' && st !== 'none';
  const len = (base.len || 0) * SET.crossLen, th = Math.max(0.5, base.th * SET.crossTh);
  const rr = ring ? gap : st === 'circle' ? gap + Math.max(3, len * 0.5) : st === 'crossCircle' ? gap + len + 3 : 0;
  el.dataset.style = ring ? 'ring' : st;
  el.classList.toggle('nodot', st === 'none' || !(SET.crossDot || st === 'dot'));
  const s = el.style;
  s.setProperty('--gap', gap + 'px'); s.setProperty('--len', len.toFixed(1) + 'px'); s.setProperty('--th', th.toFixed(2) + 'px');
  s.setProperty('--rr', rr.toFixed(1) + 'px'); s.setProperty('--rth', (st === 'crossCircle' && !ring ? Math.max(1, th * 0.6) : th).toFixed(2) + 'px');
  s.setProperty('--col', col); s.setProperty('--alpha', String(SET.crossAlpha)); s.setProperty('--ol', 'rgba(0, 0, 0, ' + SET.crossOutline + ')');
  s.setProperty('--dot', Math.max(SET.crossDotSize, st === 'dot' ? 3 : 0) + 'px');
}
/* the code of a crosshair: DV1-shape-colour-opacity-length-thickness-gap-dot-outline-flags, all whole numbers, so it
   can be read out in a chat and typed back. Flags: dot 1, spread 2, magazine 4, reload 8, hit marker 16. */
const CODE_KEYS = [['crossAlpha', 100], ['crossLen', 100], ['crossTh', 100], ['crossGap', 100], ['crossDotSize', 10], ['crossOutline', 100]];
const FLAGS = ['crossDot', 'crossDyn', 'crossAmmo', 'crossReload', 'crossHit'];
function crossCode() {
  return ['DV1', STYLES.indexOf(SET.crossStyle), SET.crossCol.slice(1), ...CODE_KEYS.map(([k, m]) => Math.round(SET[k] * m)), FLAGS.reduce((f, k, i) => f | (SET[k] ? 1 << i : 0), 0)].join('-');
}
function readCode(text) {
  const p = String(text || '').trim().split('-');
  if (p.length !== 10 || p[0].toUpperCase() !== 'DV1' || !/^[0-5]$/.test(p[1]) || !/^[0-9a-f]{6}$/i.test(p[2]) || p.slice(3).some(x => !/^\d{1,4}$/.test(x))) return null;
  const o = { crossStyle: STYLES[+p[1]], crossCol: '#' + p[2].toLowerCase() };
  CODE_KEYS.forEach(([k, m], i) => { o[k] = clamp(+p[3 + i] / m, RANGE[k][0], RANGE[k][1], DEFAULTS[k]); });
  FLAGS.forEach((k, i) => { o[k] = !!(+p[9] & (1 << i)); });
  return o;
}
/* ready shapes: each sets the whole look (the shape, the colour, the lines); what the crosshair tells stays as it is */
const LOOK_KEYS = ['crossStyle', 'crossCol', 'crossAlpha', 'crossLen', 'crossTh', 'crossGap', 'crossDot', 'crossDotSize', 'crossOutline'];
const PRESETS = [
  ['Классика', {}],
  ['Тонкий', { crossCol: '#5ad7ff', crossAlpha: 0.9, crossLen: 1.4, crossTh: 0.6, crossGap: 0.8, crossDot: false, crossOutline: 0.3 }],
  ['Точка', { crossStyle: 'dot', crossCol: '#8dff7a', crossDotSize: 5, crossOutline: 0.6 }],
  ['Кольцо', { crossStyle: 'circle', crossCol: '#ffd75a', crossTh: 0.8, crossAlpha: 0.95 }],
  ['Т-образный', { crossStyle: 'tee', crossCol: '#ff7ad9', crossLen: 1.2, crossGap: 1.2, crossDot: false, crossOutline: 0.5 }],
  ['Крупный', { crossStyle: 'crossCircle', crossLen: 1.5, crossTh: 1.3, crossGap: 1.3, crossDotSize: 3, crossOutline: 0.6 }],
];

/* ---------- the panel ---------- */
const box = $('mpSet'), body = $('mpSetBody'), promptBox = $('setPrompt');
let waiting = null;
// Keep the track, the displayed value and the value announced by assistive technology in sync.
function showRange(i, v, show) {
  v.textContent = show(+i.value);
  i.setAttribute('aria-valuetext', v.textContent);
  i.style.setProperty('--fill', 100 * (i.value - i.min) / (i.max - i.min) + '%');
}
const mult = v => v.toFixed(2).replace('.', ',') + '×';
const percent = v => Math.round(v * 100) + '%';
const pixels = v => String(v).replace('.', ',') + ' px';
function slider(label, key, lo, hi, step, show) {
  const row = document.createElement('label'); row.className = 'set-row'; const t = document.createElement('span'), v = document.createElement('b'), i = document.createElement('input');
  t.textContent = label; i.type = 'range'; i.min = lo; i.max = hi; i.step = step; i.value = SET[key]; i.name = key;
  v.setAttribute('aria-hidden', 'true');
  showRange(i, v, show);
  i.oninput = () => { SET[key] = +i.value; showRange(i, v, show); save(); }; row.append(t, i, v); return row;
}
function check(label, key) {
  const row = document.createElement('label'); row.className = 'set-row check'; const c = document.createElement('input'); c.type = 'checkbox'; c.checked = SET[key]; c.onchange = () => { SET[key] = c.checked; save(); };
  c.name = key;
  const t = document.createElement('span'); t.textContent = label; row.append(c, t); return row;
}
function hint(text) { const p = document.createElement('p'); p.className = 'set-hint'; p.textContent = text; return p; }
function head(text, icon) { const h = document.createElement('h3'); if (icon) h.innerHTML = ICON + icon + '</svg>'; h.append(text); return h; }
function column(...rows) { const c = document.createElement('div'); c.className = 'set-col'; c.append(...rows); return c; }
function group(...rows) { const g = document.createElement('div'); g.className = 'set-group'; g.append(...rows); return g; }
/* a row of colour circles; with custom, a colour picker at the end for any other colour */
function swatches(label, key, cols, custom) {
  const row = document.createElement('div'); row.className = 'set-row swatches'; const t = document.createElement('span'); t.textContent = label;
  const sw = document.createElement('div'); sw.className = 'sw-row'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', label);
  const mark = () => { for (const x of sw.children) x.setAttribute('aria-pressed', String(x.dataset.v === SET[key] || (x.dataset.v === '*' && !cols.some(c => (Array.isArray(c) ? c[0] : c) === SET[key])))); };
  for (const c of cols) {
    const [v, name, paint] = Array.isArray(c) ? c : [c, c, c];
    const b = document.createElement('button'); b.className = 'sw'; b.type = 'button'; b.style.background = paint; b.title = name; b.setAttribute('aria-label', name); b.dataset.v = v;
    b.onclick = () => { SET[key] = v; save(); mark(); }; sw.append(b);
  }
  if (custom) {
    const w = document.createElement('label'); w.className = 'sw sw-pick'; w.title = 'Свой цвет'; w.dataset.v = '*';
    const i = document.createElement('input'); i.type = 'color'; i.value = SET[key]; i.setAttribute('aria-label', 'Свой цвет');
    i.oninput = () => { SET[key] = i.value.toLowerCase(); save(); mark(); w.style.setProperty('--pick', SET[key]); };
    w.style.setProperty('--pick', SET[key]); w.append(i); sw.append(w);
  }
  mark(); row.append(t, sw); return row;
}
/* a row of choices as pressed buttons (each one an icon and a name, or just a name) */
function choices(label, key, opts, after) {
  const row = document.createElement('div'); row.className = 'set-row swatches'; const t = document.createElement('span'); t.textContent = label;
  const seg = document.createElement('div'); seg.className = 'set-seg'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', label);
  for (const [v, name, icon] of opts) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.v = String(v); b.title = name; b.setAttribute('aria-label', name);
    if (icon) { b.innerHTML = icon; b.classList.add('ico'); } else b.textContent = name;
    b.setAttribute('aria-pressed', String(SET[key] === v));
    b.onclick = () => { SET[key] = v; save(); for (const x of seg.children) x.setAttribute('aria-pressed', String(x === b)); if (after) after(); };
    seg.append(b);
  }
  row.append(t, seg); return row;
}

/* Tab order is also the keyboard navigation order. */
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const TABS = [
  ['game', 'Игра', ICON + '<path d="M7.5 7.5h9a4.5 4.5 0 0 1 4.4 5.4l-.5 2.6a2.7 2.7 0 0 1-4.6 1.3L14 15h-4l-1.8 1.8a2.7 2.7 0 0 1-4.6-1.3l-.5-2.6a4.5 4.5 0 0 1 4.4-5.4z"/><path d="M8.2 10.2v3M6.7 11.7h3M15.4 10.4h.01M17.4 12.4h.01"/></svg>'],
  ['video', 'Графика', ICON + '<rect x="3" y="4.5" width="18" height="12.5" rx="2"/><path d="M9 21h6M12 17v4"/></svg>'],
  ['sound', 'Звук', ICON + '<path d="M4 9.5v5h3.5l5 4v-13l-5 4H4z"/><path d="M16 9a4.5 4.5 0 0 1 0 6M18.6 6.5a8 8 0 0 1 0 11"/></svg>'],
  ['cross', 'Прицел', ICON + '<circle cx="12" cy="12" r="6"/><path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21M12 12h.01"/></svg>'],
  ['optic', 'Оптика', ICON + '<path d="M2.5 10.5h3L7 9h10l1.5 1.5h3v3h-3L17 15H7l-1.5-1.5h-3z"/><path d="M10 9V6.5h4V9"/></svg>'],
  ['keys', 'Клавиши', ICON + '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01M9.5 14h5"/></svg>'],
  ['pad', 'Геймпад', ICON + '<path d="M7.5 7h9a5 5 0 0 1 4.9 4.1l.9 4.6a2.6 2.6 0 0 1-4.6 2.1L15.5 15h-7l-2.2 2.8a2.6 2.6 0 0 1-4.6-2.1l.9-4.6A5 5 0 0 1 7.5 7z"/><circle cx="8.5" cy="11" r="1.6"/><path d="M15.5 9.7h.01M17.4 11.5h.01M15.5 13.2h.01"/></svg>'],
];
const KEY_GROUPS = [
  ['Движение', ['forward', 'back', 'left', 'right', 'run', 'jump', 'crouch', 'carView']],
  ['Бой', ['reload', 'grenade', 'smoke', 'napalm', 'inv', 'med', 'light']],
  ['Оружие', ['knife', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9']],
  ['Общение', ['voice', 'chat', 'teamChat', 'board', 'team']],
  ['Машина', ['use', 'dsc', 'carSeat']],
];
/* the shapes of the crosshair, each with its own small picture */
const SI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">';
const SHAPES = [
  ['cross', 'Крест', SI + '<path d="M12 3v6M12 15v6M3 12h6M15 12h6"/></svg>'],
  ['tee', 'Т-образный', SI + '<path d="M12 15v6M3 12h6M15 12h6"/></svg>'],
  ['circle', 'Круг', SI + '<circle cx="12" cy="12" r="6.5"/></svg>'],
  ['crossCircle', 'Крест в круге', SI + '<circle cx="12" cy="12" r="8.5" stroke-width="1.4"/><path d="M12 5.5v4M12 14.5v4M5.5 12h4M14.5 12h4"/></svg>'],
  ['dot', 'Только точка', SI + '<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/></svg>'],
  ['none', 'Без прицела', SI + '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/></svg>'],
];
const LABELS = Object.fromEntries(ACTIONS.map(a => [a[0], a[1]]));
const tabEls = {}, paneEls = {};
let active = 'game';
try { const t = localStorage.getItem('dpils.setTab'); if (TABS.some(x => x[0] === t)) active = t; } catch (e) {}
function selectTab(id) {
  cancelBinding();
  active = id;
  for (const [t] of TABS) {
    const b = tabEls[t]; if (!b) continue;
    const on = t === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
    if (paneEls[t]) paneEls[t].hidden = !on;
  }
  body.scrollTop = 0;
  try { localStorage.setItem('dpils.setTab', id); } catch (e) {}
}
const tabsBar = $('mpSetTabs');
for (const [id, label, icon] of TABS) {
  const b = document.createElement('button'); b.className = 'set-tab'; b.type = 'button'; b.id = 'setTab-' + id;
  b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'setPane-' + id); b.innerHTML = icon + '<span>' + label + '</span>';
  b.onclick = () => selectTab(id);
  tabsBar.append(b); tabEls[id] = b;
}
selectTab(active);

/* the preview of the crosshair: the same marks as the fight's (index.html #cross) over three grounds — the sky, the
   leaves, the shadow of a wall — so the colour is checked against all of them; the rifle's lines stand for the base */
const PREVIEW_BASE = { gap: 5, len: 9, th: 2 };
const CROSS_HTML = '<i class="c-t"></i><i class="c-b"></i><i class="c-l"></i><i class="c-r"></i><u class="c-ring"></u><b class="c-dot"></b>';
let previews = [], codeOut = null, sightPrev = null;
function drawPreview() {
  for (const p of previews) if (p.isConnected) crossLook(p, PREVIEW_BASE, PREVIEW_BASE.gap * SET.crossGap, SET.crossCol);
  if (paneEls.cross) {
    const buttons = paneEls.cross.querySelectorAll('.set-presets button');
    buttons.forEach((b, i) => {
      const preset = PRESETS[i][1];
      b.setAttribute('aria-pressed', String(LOOK_KEYS.every(k => SET[k] === (preset[k] ?? CROSS_DEF[k]))));
    });
  }
}
/* the preview of the sights: the red dot as the fight draws it (mp.js applySights), beside a piece of the reticle */
function paintSight() {
  if (!sightPrev || !sightPrev.isConnected) return;
  const d = sightPrev.querySelector('.sp-dot'); d.style.setProperty('--rd', SET.redCol); d.style.setProperty('--rd1', rgba(SET.redCol, 0.75)); d.style.setProperty('--rd2', rgba(SET.redCol, 0.28)); d.style.setProperty('--rds', SET.redSize + 'px');
  sightPrev.dataset.ret = SET.scopeRet; sightPrev.classList.toggle('nobdc', !SET.scopeBdc);
}
onChange(() => { drawPreview(); if (codeOut && codeOut.isConnected) codeOut.value = crossCode(); paintSight(); });
function fillCross(p) {
  p.textContent = '';
  const pv = document.createElement('div'); pv.className = 'cross-prev'; pv.setAttribute('aria-hidden', 'true');
  previews = [['sky'], ['leaf', 'ground_grass'], ['wall', 'brick_red']].map(([bg, texture]) => {
    const h = document.createElement('div'); h.className = 'cp-' + bg;
    if (texture) h.style.backgroundImage = 'url("./textures/' + texture + '.webp")';
    const c = document.createElement('div'); c.className = 'cross preview'; c.innerHTML = CROSS_HTML;
    h.append(c); pv.append(h); return c;
  });
  const pr = document.createElement('div'); pr.className = 'set-presets'; pr.setAttribute('role', 'group'); pr.setAttribute('aria-label', 'Готовые прицелы');
  for (const [name, o] of PRESETS) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = name;
    b.onclick = () => {
      for (const k of LOOK_KEYS) SET[k] = o[k] ?? CROSS_DEF[k];
      save(); fillCross(p); p.querySelector('.set-presets [aria-pressed="true"]').focus({ preventScroll: true });
    };
    pr.append(b);
  }
  const shape = column(
    head('Внешний вид'),
    group(choices('Форма', 'crossStyle', SHAPES),
      swatches('Цвет', 'crossCol', CROSS_COLS, true),
      slider('Непрозрачность', 'crossAlpha', 0.2, 1, 0.05, percent),
      slider('Длина линий', 'crossLen', 0.3, 2.5, 0.05, mult),
      slider('Толщина линий', 'crossTh', 0.5, 3, 0.05, mult),
      slider('Зазор в центре', 'crossGap', 0, 3, 0.05, mult),
      check('Точка в центре', 'crossDot'),
      slider('Размер точки', 'crossDotSize', 1, 8, 0.5, pixels),
      slider('Тёмная обводка', 'crossOutline', 0, 1, 0.05, percent)),
    hint('Размеры зависят от оружия. В примере показан автомат. У дробовика кольцо показывает разлёт дроби.'),
    head('Индикация'),
    group(check('Разброс при движении и стрельбе', 'crossDyn'),
      check('Жёлтый при малом запасе патронов, красный при пустом магазине', 'crossAmmo'),
      check('Кольцо перезарядки', 'crossReload'),
      check('Маркер попадания', 'crossHit')));
  // a form, so Enter in the box applies the code (the panel's key listener stops the key events, not their default)
  const cg = document.createElement('form'); cg.className = 'set-code';
  const out = codeOut = document.createElement('input'); out.type = 'text'; out.readOnly = true; out.value = crossCode(); out.setAttribute('aria-label', 'Код этого прицела'); out.spellcheck = false;
  const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'btn'; copy.textContent = 'Копировать';
  const copied = () => { copy.textContent = 'Скопировано'; setTimeout(() => { copy.textContent = 'Копировать'; }, 1400); };
  const execCopy = () => { try { if (document.execCommand('copy')) copied(); } catch (e) {} };
  copy.onclick = () => { out.select(); try { navigator.clipboard.writeText(out.value).then(copied, execCopy); } catch (e) { execCopy(); } };
  const inp = document.createElement('input'); inp.type = 'text'; inp.placeholder = 'DV1-…'; inp.setAttribute('aria-label', 'Код прицела от друга'); inp.spellcheck = false; inp.autocomplete = 'off';
  const use = document.createElement('button'); use.type = 'submit'; use.className = 'btn'; use.textContent = 'Применить';
  const note = hint('Поделитесь своим кодом или вставьте код друга.');
  note.setAttribute('role', 'status');
  cg.onsubmit = e => {
    e.preventDefault(); const o = readCode(inp.value);
    if (!o) { note.textContent = 'Проверьте код. Он начинается с DV1 и состоит из десяти частей через дефис.'; note.classList.add('bad'); return; }
    Object.assign(SET, o); save(); fillCross(p); body.scrollTop = 0;
  };
  cg.append(out, copy, inp, use);
  const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'btn set-sub-reset'; reset.textContent = 'Сбросить прицел';
  reset.onclick = () => { Object.assign(SET, CROSS_DEF); save(); fillCross(p); body.scrollTop = 0; };
  const preview = column(pv, pr, head('Код прицела'), cg, note, reset);
  preview.classList.add('set-preview');
  p.append(preview, shape);
  drawPreview();
}
function fillOptic(p) {
  p.textContent = '';
  const ret = sightPrev = document.createElement('div'); ret.className = 'scope-prev'; ret.setAttribute('aria-hidden', 'true');
  ret.innerHTML = '<span class="sp-red"><span class="sp-dot"></span></span><span class="sp-ret"><i class="h"></i><i class="v"></i><b class="sp-c"></b><s class="b1"></s><s class="b2"></s><s class="b3"></s></span>';
  p.append(column(ret,
    head('Прицеливание'),
    group(choices('Правая кнопка', 'aimToggle', [[false, 'Удерживать'], [true, 'Переключать']]),
      slider('Чувствительность в прицеле', 'adsSens', 0.3, 2, 0.05, mult)),
    hint('При 1× скорость поворота снижается пропорционально увеличению. Для точной наводки уменьшите значение.')),
    column(head('Коллиматор'),
    group(swatches('Цвет точки', 'redCol', RED_COLS.map((c, i) => [c, ['Красная', 'Зелёная', 'Янтарная', 'Розовая', 'Голубая'][i], c]), true),
      slider('Размер точки', 'redSize', 3, 12, 0.5, pixels)),
    head('Снайперская оптика'),
    group(swatches('Сетка', 'scopeRet', RETICLES),
      check('Дальномерные отметки на сетке', 'scopeBdc'),
      slider('Начальное увеличение прицела 8×', 'opticMag', 4, 8, 1, v => Math.round(v) + '×')),
    hint('Кратность можно менять и колёсиком мыши.')));
  const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'btn set-sub-reset'; reset.textContent = 'Сбросить оптику';
  reset.onclick = () => { Object.assign(SET, OPTIC_DEF); save(); fillOptic(p); };
  p.firstChild.append(reset);
  paintSight();
}

function cameraControls() {
  const panel = document.createElement('div'), reset = document.createElement('button');
  panel.className = 'set-camera';
  const metres = v => Math.abs(v).toFixed(1).replace('.', ',') + ' м';
  const ranges = () => [
    slider('Расстояние до персонажа', 'camDistance', ...CAMERA_RANGE.camDistance, 0.1, metres),
    slider('Угол подъёма камеры', 'camElevation', ...CAMERA_RANGE.camElevation, 1, v => v + '°'),
    slider('Смещение в сторону', 'camSide', ...CAMERA_RANGE.camSide, 0.1, v => v ? (v < 0 ? 'Влево ' : 'Вправо ') + metres(v) : 'По центру'),
    slider('Возврат после преграды', 'camReturn', ...CAMERA_RANGE.camReturn, 0.05, v => v ? String(v).replace('.', ',') + ' с' : 'Сразу'),
  ];
  reset.type = 'button'; reset.className = 'btn set-sub-reset'; reset.textContent = 'Сбросить вид за спиной';
  reset.onclick = () => { Object.assign(SET, CAMERA_DEF); save(); panel.replaceChildren(...ranges(), reset); reset.focus({ preventScroll: true }); };
  panel.append(...ranges(), reset);
  panel.hidden = !SET.thirdPerson;
  const mode = choices('Вид пешком', 'thirdPerson', [[false, 'От первого лица'], [true, 'Сверху за спиной']], () => { panel.hidden = !SET.thirdPerson; });
  return [mode, panel];
}

function fillGame(p) {
  const tip = hint('Чувствительность при наведении можно изменить в разделе ');
  const link = document.createElement('button');
  link.type = 'button'; link.textContent = '«Оптика»';
  link.onclick = () => { selectTab('optic'); tabEls.optic.focus(); };
  tip.append(link, '.');
  const view = column(
    head('Камера', '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
    ...cameraControls(),
    group(slider('Чувствительность мыши', 'sens', 0.2, 3, 0.05, mult),
      ...(TOUCH ? [slider('Джойстик обзора: скорость', 'touchStick', 0.4, 2.5, 0.05, mult)] : []),
      slider('Чувствительность касания', 'touchSens', 0.4, 2.5, 0.05, mult),
      slider('Поле зрения', 'fov', 60, 100, 1, v => Math.round(v) + '°'),
      check('Инвертировать ось Y', 'invertY')),
    tip, hint(TOUCH ? 'Обзор — правым джойстиком: держите его отклонённым, и вид поворачивается сам. Можно и вести пальцем по свободному месту справа.' : 'Для обзора ведите пальцем по экрану справа.'));

  const threshold = slider('Порог здоровья', 'autoHealAt', 10, 90, 5, v => Math.round(v) + ' HP');
  const example = document.createElement('div');
  example.className = 'set-health';
  example.innerHTML = '<span>Здоровье после лечения</span><strong></strong><div><i></i><i></i></div>';
  const update = () => {
    const hp = Math.min(RULES.hp - 1, SET.autoHealAt), healed = Math.min(RULES.hp - hp, ITEMS.med.heal);
    example.querySelector('strong').textContent = hp + ' → ' + (hp + healed) + ' HP';
    example.querySelector('i').style.width = (hp * 100 / RULES.hp) + '%';
    example.querySelector('i + i').style.width = (healed * 100 / RULES.hp) + '%';
  };
  threshold.addEventListener('input', update);
  update();
  const heal = column(
    head('Аптечка', '<rect x="3" y="6" width="18" height="15" rx="3"/><path d="M9 6V3h6v3m-3 4v7m-3.5-3.5h7"/>'),
    group(check('Автоаптечка', 'autoHeal'), threshold,
      slider('Пауза после урона', 'autoHealDelay', 0, 5, 0.5, v => v ? String(v).replace('.', ',') + ' с' : 'Сразу'),
      check('Беречь последнюю аптечку', 'autoHealKeep')),
    example);
  p.append(view, heal);
}

// The mute buttons use the same three gains as the sliders. Keep the last nonzero level while the panel is open.
function fillSound(p) {
  const channels = [
    ['vol', 'Звуки игры', 'Выстрелы, шаги и действия. Влияет и на звуки окружения.'],
    ['voiceVol', 'Голоса', 'Голосовой чат и сообщения по рации.'],
    ['ambVol', 'Окружение', 'Шум города, ветер, птицы и вода.'],
  ];
  const rows = group();
  for (const [key, name, description] of channels) {
    const level = slider(name, key, 0, 1, 0.05, percent), range = level.querySelector('input');
    const mute = document.createElement('button');
    mute.type = 'button';
    mute.innerHTML = ICON + '<path d="M3 9v6h4l5 4V5L7 9Z"/><path class="volume" d="M16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/><path class="silent" d="m16 10 5 5m0-5-5 5"/></svg>';
    let last = DEFAULTS[key];
    const update = () => {
      if (SET[key]) last = SET[key];
      mute.setAttribute('aria-pressed', String(!SET[key]));
      mute.setAttribute('aria-label', 'Отключить звук «' + name + '»');
      mute.title = SET[key] ? 'Выключить звук' : 'Вернуть громкость ' + percent(last);
    };
    level.addEventListener('input', update);
    mute.onclick = () => { range.value = SET[key] ? 0 : last; range.dispatchEvent(new Event('input', { bubbles: true })); };
    update();
    const channel = document.createElement('div');
    channel.className = 'set-channel'; channel.append(mute, level, hint(description)); rows.append(channel);
  }
  p.append(rows);
}

function cancelBinding() {
  if (!waiting) return;
  const { a, b } = waiting; waiting = null;
  b.textContent = keyName(SET.keys[a]); b.classList.remove('waiting');
}
function fillKeys(p) {
  const search = document.createElement('input');
  search.type = 'search'; search.placeholder = 'Найти действие или клавишу'; search.setAttribute('aria-label', search.placeholder);
  const info = hint('Выберите действие и нажмите клавишу. Занятые клавиши поменяются местами. Esc отменяет назначение.');
  const tools = document.createElement('div'); tools.className = 'set-find'; tools.append(search, info);
  const empty = hint('Ничего не найдено. Попробуйте другое название или клавишу.');
  const halves = [column(), column()], groups = [];
  p.append(tools, ...halves, empty);
  for (const [index, [title, acts]] of KEY_GROUPS.entries()) {
    const heading = head(title), keys = document.createElement('div'); keys.className = 'set-keys';
    for (const a of acts) {
      const row = document.createElement('div'), n = document.createElement('span'), b = document.createElement('button');
      row.className = 'set-key'; n.textContent = LABELS[a]; b.type = 'button'; b.dataset.action = a;
      b.textContent = keyName(SET.keys[a]);
      n.id = 'setAction-' + a; b.id = 'setBind-' + a; b.setAttribute('aria-labelledby', n.id + ' ' + b.id);
      b.onclick = () => {
        const same = waiting?.a === a;
        cancelBinding();
        if (same) return;
        waiting = { a, b }; b.textContent = 'Нажмите…'; b.classList.add('waiting');
      };
      b.onblur = cancelBinding;
      row.append(n, b); keys.append(row);
    }
    groups.push({ heading, keys });
    halves[index < 2 ? 0 : 1].append(heading, keys);
  }
  const filter = () => {
    const term = search.value.trim().toLowerCase();
    for (const { heading, keys } of groups) {
      const whole = heading.textContent.toLowerCase().includes(term);
      for (const row of keys.children) {
        const a = row.lastChild.dataset.action;
        row.hidden = !(whole || LABELS[a].toLowerCase().includes(term) || keyName(SET.keys[a]).toLowerCase() === term);
      }
      keys.hidden = heading.hidden = !keys.querySelector('.set-key:not([hidden])');
    }
    for (const half of halves) half.hidden = !half.querySelector('.set-keys:not([hidden])');
    empty.hidden = halves.some(half => !half.hidden);
  };
  search.oninput = () => { filter(); body.scrollTop = 0; };
  filter();
  return filter;
}
let filterKeys;

function build() {
  body.textContent = '';
  for (const [id] of TABS) {
    const p = document.createElement('div'); p.className = 'set-pane'; p.id = 'setPane-' + id;
    p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', 'setTab-' + id);
    paneEls[id] = p; body.append(p);
  }
  fillGame(paneEls.game);
  fillSound(paneEls.sound);
  fillCross(paneEls.cross);
  fillOptic(paneEls.optic);
  filterKeys = fillKeys(paneEls.keys);
  for (const f of buildHooks) f(paneEls);
  selectTab(active);
}
// the next key goes to the key being set: this listener sees it before the game does
window.addEventListener('keydown', e => {
  if (!box.open) return;
  e.stopImmediatePropagation();
  if (promptBox.open) return;
  if (!waiting && e.target instanceof HTMLElement && e.target.classList.contains('set-tab')) {   // arrows walk the tabs
    const ids = TABS.map(t => t[0]); let i = ids.indexOf(active);
    if (e.code === 'ArrowRight') i = (i + 1) % ids.length; else if (e.code === 'ArrowLeft') i = (i + ids.length - 1) % ids.length; else if (e.code === 'Home') i = 0; else if (e.code === 'End') i = ids.length - 1; else i = -1;
    if (i >= 0) { selectTab(ids[i]); tabEls[ids[i]].focus(); e.preventDefault(); return; }
  }
  if (!waiting) return;
  e.preventDefault();
  if (e.code === 'Escape' || /^(Control|Alt|Meta)/.test(e.code) || e.code === 'KeyO' || !e.code) { cancelBinding(); return; }
  const { a, b } = waiting; waiting = null;
  const other = Object.keys(SET.keys).find(k => k !== a && SET.keys[k] === e.code); if (other) SET.keys[other] = SET.keys[a];   // a key in use swaps places
  SET.keys[a] = e.code; save();
  b.classList.remove('waiting'); b.textContent = keyName(SET.keys[a]);
  if (other) $('setBind-' + other).textContent = keyName(SET.keys[other]);
  filterKeys();
}, true);
function openSettings() {
  if (box.open) return;
  if (document.pointerLockElement) document.exitPointerLock();
  build(); box.hidden = false; box.showModal();
  tabEls[active].focus({ preventScroll: true });
}
function closeSettings() { cancelBinding(); promptBox.close(); box.close(); box.hidden = true; }
box.addEventListener('cancel', e => { e.preventDefault(); closeSettings(); });
$('mpSetClose').onclick = $('setDone').onclick = closeSettings;
$('mpSetReset').onclick = () => { cancelBinding(); promptBox.showModal(); };
$('setCancel').onclick = () => promptBox.close();
$('setConfirm').onclick = () => {
  promptBox.close();
  Object.assign(SET, DEFAULTS); SET.keys = Object.fromEntries(ACTIONS.map(a => [a[0], a[2]])); SET.pad = { ...PAD_KEYS }; SET.padDpad = { ...DPAD_KEYS };
  save(); for (const f of resetHooks) f();
  build(); tabEls[active].focus();
};
$('bSet').onclick = openSettings; $('bSetStart').onclick = openSettings;
window.addEventListener('keydown', e => { if (e.code === 'KeyO' && box.hidden && !(e.target instanceof HTMLInputElement) && !e.ctrlKey && !e.metaKey && !e.altKey && document.body.classList.contains('mp')) { e.preventDefault(); openSettings(); } });
box.addEventListener('click', e => { if (e.target === box) closeSettings(); });

export { ACTIONS, SET, check, choices, closeSettings, column, crossLook, group, head, hint, keyName, mult, onBuild, onChange, onReset, openSettings, percent, rgba, save, selectTab, showRange, slider };

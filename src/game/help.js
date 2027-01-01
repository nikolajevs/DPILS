import { ACTIONS, SET, keyName, onChange } from './settings.js';
import { $ } from '../core/env.js';
import { REGEN } from '../../server/combat.mjs';
import { PAD, padKey, padKeys } from './pad-hint.js';
import { PAD_ACTIONS } from './pad-map.mjs';

/* ---------- key hints ----------
   A strip with the main keys at the foot of the screen (for the first 25 seconds of the first two games, then only when
   asked) and the full table on F1 or the "Клавиши" button. Both show the keys as the player has set them. */
const strip = $('mpHints'), box = $('mpHelp'), body = $('mpHelpBody'); let timer = 0;
const k = a => keyName(SET.keys[a]);
function stripText() {
  if (PAD.on) {   // the gamepad's own (src/game/gamepad.js)
    const p = padKey;
    if (PAD.dpad) return ['крестовина — идти, в прицеле — смотреть', ...PAD_ACTIONS.filter(([a]) => padKeys()[a] >= 0).map(([a, label]) => `${p(a)} — ${label.toLowerCase()}`)];
    return ['левый стик — идти', 'правый стик — смотреть', `${p('fire')} — огонь`, `${p('aim')} — прицелиться`, `${p('run')} — бег, в прицеле — задержать дыхание`, `${p('jump')} — прыжок, у преграды — перелезть`, `${p('crouch')} — присесть`, `${p('reload')} — перезарядка, держать у машины — сесть`, `${p('weapon')} — другое оружие`,
      `${p('grenade')} — граната (${p('fire')} — замах, отпустить — бросок)`, `${p('smoke')} — дым`, `${p('knife')} — нож`, `${p('med')} — аптечка`, `${p('light')} — фонарик`, `${p('voice')} — рация`, `${p('inv')} — инвентарь`, `${p('board')} — карта, держать — счёт`, `${p('menu')} — меню`];
  }
  return [`${k('forward')} ${k('left')} ${k('back')} ${k('right')} — идти`, `${k('run')} — бег`, `${k('jump')} — прыжок, у преграды — перелезть`, `${k('crouch')} — присесть`, 'ЛКМ — огонь', 'ПКМ — прицелиться', `${k('run')} в прицеле — задержать дыхание`, `${k('reload')} — перезарядка`,
    `${k('carView')} — сменить вид`, `${k('grenade')} — гранаты (колесо — тип, зажми ЛКМ — сила)`, `${k('inv')} — инвентарь`, `${k('med')} — аптечка`, `${k('w1')}…${k('w9')} — оружие`, `${k('voice')} — рация`, `${k('chat')} ${k('teamChat')} — чат`, `${k('board')} — счёт`, 'O — настройки', 'F1 — все клавиши'];
}
function renderStrip() { strip.textContent = ''; for (const t of stripText()) { const s = document.createElement('span'); s.textContent = t; strip.append(s); } }
function showHints(ms = 25000) { renderStrip(); strip.hidden = false; clearTimeout(timer); timer = setTimeout(() => { strip.hidden = true; }, ms); }
// the first two games show the strip by themselves
function firstGames() {
  let n = 0; try { n = +localStorage.getItem('dpils.hints') || 0; localStorage.setItem('dpils.hints', String(n + 1)); } catch (e) {}
  if (n < 2) showHints();
}
function buildHelp() {
  body.textContent = '';
  const row = (name, key) => { const r = document.createElement('div'), a = document.createElement('span'), b = document.createElement('kbd'); r.className = 'help-row'; a.textContent = name; b.textContent = key; r.append(a, b); body.append(r); };
  if (PAD.here) {
    if (PAD.dpad) row('Геймпад: ходьба и руль, в прицеле — обзор', 'крестовина');
    else row('Геймпад: ходьба и руль / обзор', 'левый стик / правый стик');
    for (const [a, label, , car] of PAD_ACTIONS) if (padKeys()[a] >= 0) row('Геймпад: ' + label[0].toLowerCase() + label.slice(1) + (car ? ' · в машине: ' + car : ''), padKey(a));
  }
  for (const [a, label] of ACTIONS) row(label, k(a));
  row('Машина: вытащить застрявшую, поставить на колёса', k('reload'));
  row('Машина: сигнал (держать)', k('grenade'));
  row('Здоровье: восстанавливается само', 'через ' + REGEN.delayMs / 1000 + ' с без урона');
  row('Огонь', 'ЛКМ'); row('Прицелиться: через мушку, коллиматор или оптику', 'ПКМ'); row('Задержать дыхание: оптика не качается (в прицеле)', k('run')); row('Перезарядка: с неполным магазином быстрее, дробовик и РГ-6 можно прервать выстрелом', k('reload')); row('Оптика 8×: кратность 4–8× (в прицеле)', 'колесо'); row('Коллиматор: короткий зум (в прицеле)', 'Shift'); row('Прицелы: хранятся в рюкзаке, ставятся на оружие', k('inv')); row('Гранаты: взять в руку, меню всех типов', k('grenade')); row('Гранаты: выбрать тип (граната в руке)', 'колесо'); row('Граната: прицел мышью, сила броска', 'зажать ЛКМ'); row('Граната: бросок / отмена', 'отпустить ЛКМ / ПКМ или ' + k('grenade')); row('Дымовая граната: завеса на 15 с, скрывает от врага', k('grenade') + ' или ' + k('smoke')); row('Напалм: огонь растекается до 4 м на 8 с, стены его держат, дым тушит', k('grenade') + ' или ' + k('napalm')); row('Аптечки и гранаты: готовы до 3 и до 2 каждого типа, излишки — в рюкзаке', k('inv')); row('Сменить оружие', 'колесо');
  row('Пожарная лестница: идти в стену — вверх, от стены — вниз (на крыше шагнуть к поручням)', k('forward') + ' / ' + k('back')); row('Лестница: быстрее / съехать вниз / оттолкнуться', k('run') + ' · ' + k('crouch') + ' · ' + k('jump'));
  row('Чат (Shift — команде)', 'Enter'); row('Настройки', 'O'); row('Карта города', 'M'); row('Эта подсказка', 'F1'); row('Меню: карта, настройки, выход (мышь свободна)', 'Esc');
  row('После смерти: другой игрок (виды от первого лица и из-за спины)', '← → · Q E · ЛКМ'); row('После смерти: камера — от первого лица / из-за спины / свободная', 'F');
  row('Свободная камера: лететь и смотреть', 'W A S D · мышь'); row('Свободная камера: выше / ниже / быстрее', 'Пробел или E · Q · Shift'); row('Возродиться', 'Пробел (в свободной камере — Enter)');
}
function toggleHelp(on = box.hidden) { if (on) { if (document.pointerLockElement) document.exitPointerLock(); buildHelp(); } box.hidden = !on; }
onChange(() => { if (!strip.hidden) renderStrip(); if (!box.hidden) buildHelp(); });
window.addEventListener('keydown', e => { if (e.code === 'F1' && document.body.classList.contains('mp')) { e.preventDefault(); toggleHelp(); } else if (e.code === 'Escape' && !box.hidden) toggleHelp(false); }, true);
$('bHint').onclick = () => toggleHelp(); $('mpHelpClose').onclick = () => toggleHelp(false); box.addEventListener('click', e => { if (e.target === box) toggleHelp(false); });

export { firstGames, showHints, toggleHelp };

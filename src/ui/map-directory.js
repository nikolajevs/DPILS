import { $, C, HX, HY, NAMES } from '../core/env.js';
import { P } from '../game/player.js';
import { LINES } from '../world/data.js';
import { fuelStops } from '../../server/petrol.mjs';
import { serviceStops } from '../../server/repair.mjs';
import { PLACES } from './places.mjs';
import { distance, findPlaces, searchIndex, sector, streetsOf } from './map-nav.mjs';

// The same canopy centres and bay doors that the driver sees on the map.
let stops, index;
function carStops() {
  return stops ||= [
    ...fuelStops().map(({ name, x, z }) => ({ name, x, z, kind: 'fuel', detail: 'АЗС · заправка' })),
    ...serviceStops().map(({ name, x, z, addr }) => ({ name, x, z, kind: 'service', detail: 'Автосервис · ' + addr })),
  ];
}
function directory() {
  return index ||= searchIndex([
    ...PLACES.map(([name, detail, x, z]) => ({ name, detail, x, z, kind: 'place' })),
    ...carStops(),
    ...C.p.map(([n, x, z]) => ({ name: NAMES[n], x, z, kind: 'poi' })),
    ...streetsOf(LINES, NAMES, HX, HY),
  ]);
}

const list = $('mapResults'), input = $('mapSearch'), panel = $('mapDirectory'), browse = $('mapBrowse');
const tabs = [...panel.querySelectorAll('[data-kind]')];
const line = (tag, text) => { const el = document.createElement(tag); el.textContent = text; return el; };
let kind = 'place', rows = [];
function selectRow(target) {
  for (const { it, button } of rows) {
    if (target && it.x === target.x && it.z === target.z) button.setAttribute('aria-current', 'location');
    else button.removeAttribute('aria-current');
  }
}
function refresh(target) {
  const q = input.value.trim(), hits = findPlaces(directory(), q, kind, P);
  for (const tab of tabs) tab.setAttribute('aria-pressed', String(!q && tab.dataset.kind === kind));
  $('mapCount').replaceChildren(q ? 'Найдено' : 'Рядом с вами', line('span', hits.length));
  list.replaceChildren(); list.scrollTop = 0;
  if (!hits.length) list.append(line('p', 'Совпадений нет. Попробуйте часть названия.'));
  rows = hits.slice(0, 60).map(({ it, d }) => {
    const button = document.createElement('button'), desc = it.detail || (it.kind === 'street' ? 'Улица' : 'Объект города');
    const text = document.createElement('span');
    text.append(line('b', it.name), line('small', desc));
    button.append(line('i', sector(it.x, it.z, HX, HY)), text, line('em', distance(d)));
    button.title = it.name + ' · ' + desc;
    list.append(button);
    return { it, button };
  });
  if (hits.length > rows.length) list.append(line('p', 'Уточните запрос, чтобы увидеть остальные места.'));
  selectRow(target);
}
function drawer(open) {
  panel.classList.toggle('open', open);
  browse.setAttribute('aria-expanded', String(open));
}
function initDirectory(choose, target, dismiss) {
  const update = () => refresh(target());
  const pick = it => { drawer(false); choose(it); };
  browse.onclick = () => {
    const open = !panel.classList.contains('open');
    dismiss();
    if (open) { drawer(true); input.focus(); }
  };
  input.oninput = update;
  for (const tab of tabs) tab.onclick = () => { input.value = ''; kind = tab.dataset.kind; update(); };
  list.onclick = e => {
    const button = e.target.closest('button');
    const row = rows.find(r => r.button === button);
    if (row) pick(row.it);
  };
  panel.addEventListener('keydown', e => {
    if (e.target === input && e.key === 'Enter' && !e.isComposing) {
      e.preventDefault(); if (rows.length) pick(rows[0].it);
    } else if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      const i = rows.findIndex(r => r.button === e.target);
      const next = i + (e.key === 'ArrowDown' ? 1 : -1);
      e.preventDefault();
      if (next < 0) input.focus(); else rows[next]?.button.focus();
    }
  });
  return { update, selectRow, drawer, panel, input };
}

export { carStops, initDirectory };

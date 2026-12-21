import { $ } from '../core/env.js';
import { serverHttp, serverReady } from './server.js';
import { account, playerKey } from './identity.js';
import { CARS, ECON, INV, LOADOUT, WEAPONS as WSRV, cleanKit, isCarKey, kitCounts } from '../../server/combat.mjs';
import { ABOUT, KEY_ORDER, SHORT, itemName, setPic } from './inventory.js';
import { onPic } from './inv-icons.js';
import { hideGarage, pauseGarage, showCar } from './garage-view.js';
import { setLobbyKit } from '../ui/lobby.js';

/* ---------- the stash of the account, its shop and its garage (server/stash.mjs, ECON and CARS of combat.mjs) ----------
   A modal over the start card — «Склад и гараж» on its first step, «Склад, магазин и гараж» in the online lobby — in
   three tabs:
   - Снаряжение: the kit taken to the fight (two gun slots with their sights, the backpack, the car) beside what the
     stash holds. A click on a thing of the stash puts it into the kit (a gun into an empty slot, else the backpack; a
     sight onto a bare gun, else the backpack); a click on a thing of the kit takes it out. The kit is a template: the
     join takes out of the stash what of it the stash holds, and a thing the stash lacks is marked («нет»); the slots
     the kit leaves empty get the free AK and pistol of the fight (казённое: never lost).
   - Магазин: everything the stash can hold, at its price, and sold back at ECON.sell of it — the boxes of rounds too,
     one kind for each gun (a box goes into the backpack of the kit and is opened by the reloads of its gun in the fight).
   - Гараж: the cars (models/car_*.glb), one of each, turning in a small 3D view (garage-view.js); the one chosen for
     the fight goes there with the player (p.car on the server) and never leaves the garage — it is not lost in a death.
   The page reads and changes the stash through POST /stash with the account's key in the body (server/index.mjs). The
   lobby shows the kit in one line and the chosen first gun in the hands of the figure (src/ui/lobby.js setLobbyKit). */
const box = $('stashPanel'), body = $('stashBody'), msg = $('stashMsg'), coinsEl = $('stashCoins');
const ERR = {
  'bad-count': 'Проверьте количество товара.',
  'bad-order': 'Заказ не принят. Обновите страницу.',
  'coin-limit': 'На счёте недостаточно места для выручки.',
  coins: 'Не хватает латов. Латы дают за убийства, груз, победу в раунде и призы событий.',
  full: 'На складе уже 999 таких — больше не поместится.',
  have: 'Эта машина уже стоит в гараже: гараж держит по одной машине каждой модели.',
  none: 'Этого нет на складе.',
  'bad-item': 'Такого товара нет.',
  'no-account': 'Нужен аккаунт: войдите или зарегистрируйтесь, чтобы пользоваться складом.',
  rate: 'Слишком часто — подождите немного.',
  off: 'Склад на этом сервере выключен.',
};
const GROUPS = [
  { id: 'guns', title: 'Оружие', keys: WSRV.map((w, i) => 'g' + i) },
  { id: 'sights', title: 'Прицелы', keys: ['sight', 'optic'] },
  { id: 'supplies', title: 'Расходники', keys: ['med', 'nade', 'smoke', 'napalm'] },
  { id: 'ammo', title: 'Патроны', keys: WSRV.map((w, i) => 'a' + i) },
];
const isGunK = k => /^g\d$/.test(k), isSightK = k => k === 'sight' || k === 'optic';
const price = k => ECON.price[k] || 0, sellPrice = k => Math.floor(price(k) * ECON.sell);
const fmt = n => Math.round(n).toLocaleString('ru-RU');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const carOf = k => CARS.find(c => c.key === k);
const nameOf = k => (isCarKey(k) ? carOf(k).name : itemName(k));
const COIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M9.5 8.5v7h5M12 6.5v2M12 15.5v2"/></svg>';
// what a gun does, from the server's table
function gunLine(i) {
  const w = WSRV[i];
  if (w.launcher) return 'гранатомёт · барабан ' + w.mag + ' · граната рвётся от удара';
  if (w.pellets > 1) return w.pellets + ' дробин по ' + w.dmg + ' · магазин ' + w.mag + ' · до ' + w.range + ' м';
  return w.dmg + ' урона, в голову ' + w.head + ' · магазин ' + w.mag + ' · до ' + w.range + ' м';
}
const aboutOf = k => (isGunK(k) ? gunLine(+k.slice(1)) : isCarKey(k) ? carOf(k).about : ABOUT[k] || '');

let V = null;   // the last view of the server: { name, coins, items, kit, short }
let tab = 'kit', carSel = null, busy = 0, pendingKit = null, kitTimer = 0, opener = null, armed = null, sayT = 0;
let garCanvas = null;

function say(text, kind = '') {
  msg.textContent = text || ''; msg.dataset.kind = kind;
  clearTimeout(sayT); if (text && kind !== 'bad') sayT = setTimeout(() => { msg.textContent = ''; }, 5000);
}
async function call(op, extra = {}) {
  if (!account()) { say(ERR['no-account'], 'bad'); paintLobby(); return null; }
  busy++; box.classList.add('busy');
  try {
    await serverReady;
    const order = op === 'buy' || op === 'sell' ? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-') : undefined;
    const r = await fetch(serverHttp() + '/stash', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: playerKey(), op, order, ...extra }) });
    const j = await r.json().catch(() => null);
    if (j && j.items) V = { name: j.name, coins: j.coins, items: j.items, kit: pendingKit || cleanKit(j.kit), short: j.short || {} };   // a kit changed meanwhile stays as the page has it
    if (!r.ok || !j || !j.ok) { say(ERR[j && j.error] || 'Склад не ответил (' + r.status + ').', 'bad'); if (r.status === 501) V = null; return null; }
    return j;
  } catch (e) { say('Нет связи со складом: сервер не отвечает.', 'bad'); return null; }
  finally { busy--; if (!busy) box.classList.remove('busy'); paint(); }
}

/* ---------- the kit ---------- */
const used = (kit, k) => kitCounts(kit)[k] || 0;
const avail = k => (V.items[k] || 0) - used(V.kit, k);
// Match the order of take() on the server. A missing copy only marks the affected slot.
function missingSlots(kit) {
  const left = { ...V.items };
  const missing = k => {
    if (!k) return false;
    if (!left[k]) return true;
    left[k]--; return false;
  };
  const guns = [], attach = [];
  kit.guns.forEach((w, i) => {
    guns[i] = w != null && missing('g' + w);
    attach[i] = !!kit.attach[i] && (guns[i] || missing(kit.attach[i]));
  });
  return { guns, attach, pack: kit.pack.map(missing), car: missing(kit.car) };
}
function setKit(next, k) {
  const clean = cleanKit(next);
  if (JSON.stringify(clean) === JSON.stringify(V.kit)) {
    if (k) say(isSightK(k) ? 'Больше ' + INV[k + 'Max'] + ' прицелов этого вида в комплект не взять.' : 'Рюкзак полон: ' + INV.packSlots + ' ячеек.', 'warn');
    return;
  }
  V.kit = pendingKit = clean; say(''); paint();
  clearTimeout(kitTimer); kitTimer = setTimeout(sendKit, 300);   // a burst of clicks goes as one request
}
// the kit changed on the page goes to the server; till its answer the page's kit is the one shown (call keeps it)
async function sendKit() {
  kitTimer = 0;
  const mine = pendingKit; if (!mine) return;
  await call('kit', { kit: mine });
  if (pendingKit === mine) pendingKit = null;   // else a newer change is on its way with its own request
}
function addToKit(k) {
  const kit = JSON.parse(JSON.stringify(V.kit));
  if (isGunK(k) && (kit.guns.includes(+k.slice(1)) || kit.pack.includes(k))) { say(nameOf(k) + ' уже в комплекте: каждый ствол берётся один раз.', 'warn'); return; }
  if (avail(k) <= 0) { say((V.items[k] ? 'Всё, что есть на складе (' + nameOf(k).toLowerCase() + ': ' + V.items[k] + '), уже в комплекте.' : 'На складе нет: ' + nameOf(k).toLowerCase() + '.') + ' Купить ещё можно в магазине.', 'warn'); return; }
  if (isGunK(k)) {
    const w = +k.slice(1);
    const s = slot != null && kit.guns[slot] == null ? slot : kit.guns.indexOf(null); slot = null;
    if (s >= 0) kit.guns[s] = w; else kit.pack.push(k);
  } else if (isSightK(k)) {
    const s = [0, 1].find(i => kit.guns[i] != null && !kit.attach[i]);
    if (s != null) kit.attach[s] = k; else kit.pack.push(k);
  } else kit.pack.push(k);
  setKit(kit, k);
}
function kitAct(act, el) {
  const kit = JSON.parse(JSON.stringify(V.kit)), s = +el.dataset.s;
  if (act === 'slot') {
    if (kit.guns[s] == null) { slot = s; showStock('guns'); return; }
    kit.guns[s] = null; kit.attach[s] = null;
  } else if (act === 'att') {
    if (kit.guns[s] == null) { say('Сначала поставьте ствол в слот.', ''); return; }
    if (kit.attach[s]) kit.attach[s] = null;
    else {
      const k = ['sight', 'optic'].find(x => avail(x) > 0);
      if (!k) { say('На складе нет свободного прицела. Купить можно в магазине.', 'warn'); return; }
      kit.attach[s] = k;
    }
  } else if (act === 'pack') kit.pack.splice(+el.dataset.i, 1);
  else if (act === 'return') {
    const k = el.dataset.k, i = kit.pack.lastIndexOf(k);
    if (i >= 0) kit.pack.splice(i, 1);
    else if (isSightK(k)) kit.attach[kit.attach.lastIndexOf(k)] = null;
    else if (isGunK(k)) {
      const index = kit.guns.indexOf(+k.slice(1));
      kit.guns[index] = kit.attach[index] = null;
    }
  }
  setKit(kit);
}

/* ---------- painting ---------- */
const picHtml = (k, cls = '') => '<span class="inv-pic ' + cls + '" data-key="' + k + '"></span>';
function fillPics(root) { for (const el of root.querySelectorAll('.inv-pic[data-key]')) setPic(el, el.dataset.key); }
onPic(() => { if (!box.hidden) fillPics(body); paintLobby(); });

const filters = { kit: 'all', shop: 'all' };
function categories() {
  const options = [{ id: 'all', title: 'Все' }, ...GROUPS];
  if (tab === 'shop') options.push({ id: 'owned', title: 'Мои вещи' });
  return '<div class="sk-filters" role="group" aria-label="Категории">' + options.map(g =>
    `<button type="button" data-act="filter" data-k="${g.id}" aria-pressed="${filters[tab] === g.id}">${g.title}</button>`
  ).join('') + '</div>';
}
const activeGroup = () => GROUPS.find(g => g.id === filters[tab]);
const link = (t, label, filter = 'all') => `<button type="button" class="sk-link" data-act="tab" data-tab="${t}" data-k="${filter}">${label} →</button>`;
const absent = '<em class="sk-no">Нет</em>';
function gunSlot(s, missing) {
  const w = V.kit.guns[s], a = V.kit.attach[s], k = 'g' + w, empty = w == null;
  const title = empty ? 'Выбрать оружие' : 'Убрать ' + nameOf(k) + ' из комплекта';
  const sight = a ? 'Снять ' + SHORT[a].toLowerCase() : 'Поставить прицел';
  return `<div class="sk-gun${empty ? ' empty' : missing.guns[s] ? ' short' : ''}">
    <button type="button" class="sk-gun-main" data-act="slot" data-s="${s}" aria-label="${esc(title)}" title="${esc(title)}">
      <span class="sk-number">0${s + 1}</span>
      ${empty ? `<b>+ Выбрать оружие</b><small>Пустой слот займёт казённый ${LOADOUT[s] === 0 ? 'автомат' : 'пистолет'}</small>`
        : `${picHtml(k, 'sk-gpic')}<b>${esc(nameOf(k))} ${missing.guns[s] ? absent : ''}</b><small>${esc(gunLine(w))}</small>`}
    </button>
    <button type="button" class="sk-att${missing.attach[s] ? ' short' : ''}" data-act="att" data-s="${s}" ${empty ? 'disabled' : ''} aria-label="${esc(sight)}" title="${esc(sight)}">
      ${a ? picHtml(a) : '<span>+</span>'}<small>${a ? esc(SHORT[a]) : 'Прицел'}</small>${missing.attach[s] ? absent : ''}
    </button>
  </div>`;
}
function stockCard(k, count) {
  const name = esc(nameOf(k)), total = V.items[k], free = Math.max(0, total - count);
  const limit = isGunK(k) ? 1 : isSightK(k) ? INV[k + 'Max'] : Infinity;
  const canAdd = free && count < limit;
  const label = count > total ? 'Не хватает ' + (count - total) : count ? 'В комплекте ' + count : 'В комплект';
  const title = canAdd ? 'Взять ' + name : name;
  return `<div class="sk-stock${count > total ? ' short' : count ? ' selected' : ''}" data-kind="${k}">
    <button type="button" class="sk-take" data-act="take" data-k="${k}" title="${title}" aria-label="${title}, свободно ${free} из ${total}" ${canAdd ? '' : 'disabled'}>
      ${picHtml(k)}<b>${name}</b>
      <small>${free && count >= limit ? 'В комплекте максимум' : 'Свободно ' + free + ' из ' + total}</small>
    </button>
    <div class="sk-step">
      <button type="button" data-act="return" data-k="${k}" aria-label="Убрать из комплекта — ${name}" ${count ? '' : 'disabled'}>−</button>
      <button type="button" data-act="take" data-k="${k}" aria-label="Взять в комплект — ${name}" ${canAdd ? '' : 'disabled'}><span>${label}</span><b>+</b></button>
    </div>
  </div>`;
}
function paintKit() {
  const kit = V.kit, missing = missingSlots(kit), cnt = kitCounts(kit), group = activeGroup();
  const pack = kit.pack.map((k, i) => `<button type="button" class="inv-slot inv-c filled sk-cell${missing.pack[i] ? ' short' : ''}" data-act="pack" data-i="${i}" data-kind="${isGunK(k) ? 'gun' : k}" title="Убрать — ${esc(nameOf(k))}" aria-label="Убрать — ${esc(nameOf(k))}${missing.pack[i] ? ', нет на складе' : ''}">
    ${picHtml(k)}${missing.pack[i] ? absent : '<span class="inv-lbl">' + esc(SHORT[k] || nameOf(k)) + '</span>'}
  </button>`).join('');
  const car = carOf(kit.car);
  const keys = KEY_ORDER.filter(k => V.items[k] > 0 && (!group || group.keys.includes(k)));
  const items = keys.map(k => stockCard(k, cnt[k] || 0)).join('');
  const lack = Object.entries(cnt).filter(([k, n]) => n > (V.items[k] || 0));
  const warning = lack.map(([k, n]) => esc(nameOf(k)) + ' ×' + (n - (V.items[k] || 0))).join(', ');
  const first = lack.length && GROUPS.find(g => g.keys.includes(lack[0][0]));
  const slots = kit.pack.length;
  return `<div class="sk-grid">
    <section class="sk-col sk-loadout">
      <div class="sk-head"><h3>Комплект на бой</h3><button type="button" class="sk-jump" data-act="stock">К запасам ↓</button></div>
      ${warning ? `<div class="sk-warn">Не хватает — ${warning}. ${link('shop', 'Докупить', first.id)}</div>` : ''}
      ${gunSlot(0, missing)}${gunSlot(1, missing)}
      <div class="sk-head sk-cap"><h3>Рюкзак</h3><progress max="${INV.packSlots}" value="${slots}" aria-label="Заполненность рюкзака"></progress><b>${slots} / ${INV.packSlots}</b></div>
      <div class="inv-pack sk-pack">${pack}${slots < INV.packSlots ? '<button type="button" class="inv-slot inv-c empty sk-ghost" data-act="stock" aria-label="Добавить из запасов">+</button>' : ''}</div>
      <button type="button" class="sk-car" data-act="tab" data-tab="garage">${CAR_SVG}<span><small>Машина на бой</small><b>${car ? esc(car.name) + (missing.car ? ' — нет в гараже' : '') : 'Не выбрана'}</b></span><i>Гараж →</i></button>
      <p class="sk-note">Нажмите на вещь в комплекте, чтобы убрать её. Пустые слоты игра заполнит бесплатно.</p>
    </section>
    <section class="sk-col sk-reserve">
      <div class="sk-head"><h3>Запасы</h3>${link('shop', 'В магазин', filters.kit)}</div>
      ${categories()}
      ${items ? `<div class="sk-items">${items}</div>` : `<div class="sk-empty-note">${group ? 'В этой категории пока ничего нет.' : 'Склад пуст. Пополните запасы в магазине или в бою.'} ${link('shop', 'В магазин', filters.kit)}</div>`}
      <div class="sk-info"><b>Что останется после боя?</b><p>Если выйдете живым, вещи вернутся на склад. При гибели или выходе в течение ${ECON.logoutMs / 1000} с после получения урона они останутся на месте гибели. Машина останется в гараже.</p></div>
      <button type="button" class="sk-jump" data-act="top">К комплекту ↑</button>
    </section>
  </div>`;
}
function paintShop() {
  const group = activeGroup(), owned = filters.shop === 'owned', counts = kitCounts(V.kit);
  const groups = (group ? [group] : GROUPS).map(g => ({ ...g, keys: g.keys.filter(k => !owned || V.items[k]) })).filter(g => g.keys.length);
  return '<div class="shop">' + categories() + (groups.length ? '' : '<p class="sk-empty-note">На складе нет вещей для продажи.</p>') + groups.map(g => '<section class="shop-group"><div class="inv-head"><h3>' + g.title + '</h3></div><div class="shop-list">' + g.keys.map(k => {
    const have = V.items[k] || 0, p = price(k), sp = sellPrice(k), ask = armed === 'sell:' + k;
    return '<div class="shop-row">' + '<span class="inv-slot inv-c filled shop-pic" data-kind="' + (isGunK(k) ? 'gun' : 'item') + '">' + picHtml(k) + '</span>'
      + '<div class="shop-txt"><b>' + esc(nameOf(k)) + '</b><small>' + esc(aboutOf(k)) + '</small></div>'
      + '<span class="shop-have">' + (have ? 'На складе ' + have + (counts[k] ? '<span>В комплекте ' + counts[k] + '</span>' : '') : '') + '</span>'
      + '<button type="button" class="btn shop-buy" data-act="buy" data-k="' + k + '"' + (V.coins < p || have >= ECON.itemMax ? ' disabled' : '') + '>Купить · ' + fmt(p) + ' Ls</button>'
      + '<button type="button" class="btn shop-sell' + (ask ? ' ask' : '') + '" data-act="sell" data-k="' + k + '"' + (have ? '' : ' disabled') + '>' + (ask ? 'Точно? +' : 'Продать · ') + fmt(sp) + ' Ls</button>'
      + '</div>';
  }).join('') + '</div></section>').join('') + '<p class="sk-note">Магазин выкупает вещи за ' + Math.round(ECON.sell * 100) + ' % цены. Латы приходят за убийства (' + ECON.kill + ' за игрока, ' + ECON.botKill + ' за бота, +' + ECON.head + ' в голову), за груз (' + ECON.cargo + '), за победу в раунде (' + ECON.win + ') и призы событий.</p></div>';
}
const CAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15.5V12l2.2-4.3A2 2 0 0 1 7 6.6h10a2 2 0 0 1 1.8 1.1L21 12v3.5a1 1 0 0 1-1 1h-1.2M5.2 16.5H4a1 1 0 0 1-1-1M9.2 16.5h5.6M3 12h18"/><circle cx="7.2" cy="16.5" r="2"/><circle cx="16.8" cy="16.5" r="2"/></svg>';
function paintGarage() {
  if (!carOf(carSel)) { const owned = CARS.find(c => V.items[c.key]); carSel = V.kit.car || (owned ? owned.key : CARS[0].key); }   // first shown: the car of the kit, else one of the garage, else the cheapest
  const list = CARS.map(c => {
    const own = (V.items[c.key] || 0) > 0, go = own && V.kit.car === c.key, ask = armed === 'sell:' + c.key;
    const tag = go ? 'едет на бой' : own ? 'в гараже' : fmt(price(c.key)) + ' Ls';
    const btns = own
      ? '<button type="button" class="btn' + (go ? ' on' : '') + '" data-act="drive" data-k="' + c.key + '">' + (go ? 'Оставить в гараже' : 'Взять на бой') + '</button><button type="button" class="btn shop-sell' + (ask ? ' ask' : '') + '" data-act="sell" data-k="' + c.key + '">' + (ask ? 'Точно продать? +' : 'Продать · ') + fmt(sellPrice(c.key)) + ' Ls</button>'
      : '<button type="button" class="btn shop-buy" data-act="buy" data-k="' + c.key + '"' + (V.coins < price(c.key) ? ' disabled' : '') + '>Купить · ' + fmt(price(c.key)) + ' Ls</button>';
    return '<div class="gar-car' + (c.key === carSel ? ' sel' : '') + (own ? ' own' : '') + (go ? ' ride' : '') + '" data-act="car" data-k="' + c.key + '" role="button" tabindex="0" aria-pressed="' + (c.key === carSel) + '">'
      + '<div class="gar-name"><b>' + esc(c.name) + '</b><span class="gar-tag">' + tag + '</span></div><p>' + esc(c.about) + '</p><div class="gar-btns">' + btns + '</div></div>';
  }).join('');
  return '<div class="gar"><div class="gar-stage" id="garStage"><div class="gar-note" id="garNote">Загружаю модель…</div><span class="gar-hint">потяните, чтобы повернуть</span></div>'
    + '<div class="gar-list">' + list + '<p class="sk-note">Машина не теряется: при гибели она остаётся в гараже. В бою выбранная машина ждёт у точки появления: E — сесть, T — вид сзади или из салона.</p></div></div>';
}
function paint() {
  coinsEl.innerHTML = V ? COIN + '<b>' + fmt(V.coins) + '</b> Ls' : '';
  for (const b of $('stashTabs').children) { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }
  body.setAttribute('aria-labelledby', 'stash-' + tab);
  paintLobby();
  if (box.hidden) return;
  if (!V) { body.innerHTML = '<p class="sk-empty-note">' + (account() ? (busy ? 'Открываю склад…' : 'Склад недоступен.') : esc(ERR['no-account'])) + '</p>'; pauseGarage(); return; }
  const keep = body.scrollTop;
  // On phones, adding a row to the backpack above the stock must not move the card under the finger.
  const stock = body.querySelector('.sk-reserve');
  const anchor = stock && stock.getBoundingClientRect().top <= body.getBoundingClientRect().top + 32
    ? stock.getBoundingClientRect().top : null;
  const focus = body.contains(document.activeElement) && document.activeElement.closest('[data-act]');
  const id = el => [el.dataset.act, el.dataset.k, el.dataset.s, el.dataset.i, el.dataset.tab, el.classList[0]].join('|');
  const columns = [...body.querySelectorAll('.sk-col')].map(col => col.scrollTop);
  body.innerHTML = tab === 'shop' ? paintShop() : tab === 'garage' ? paintGarage() : paintKit();
  fillPics(body);
  const reserve = body.querySelector('.sk-reserve');
  if (reserve && anchor != null) body.scrollTop += reserve.getBoundingClientRect().top - anchor;
  else body.scrollTop = keep;
  body.querySelectorAll('.sk-col').forEach((col, i) => { col.scrollTop = columns[i] || 0; });
  if (focus) {
    const next = [...body.querySelectorAll('[data-act]')].find(el => id(el) === id(focus));
    const alternate = next?.closest('.sk-stock')?.querySelector('.sk-step button:enabled');
    (next && !next.disabled ? next : alternate || body).focus({ preventScroll: true });
  }
  if (tab === 'garage') {
    // Closing the modal releases the WebGL context. Only reuse the canvas within one opening.
    if (!garCanvas) {
      garCanvas = document.createElement('canvas'); garCanvas.className = 'gar-view';
      garCanvas.setAttribute('aria-label', 'Машина в гараже, потяните, чтобы повернуть');
    }
    $('garStage').prepend(garCanvas);
    const note = $('garNote');
    showCar(garCanvas, carSel, st => { note.hidden = st === 'ready'; note.textContent = st === 'missing' ? 'Модель не загрузилась.' : st === 'nogl' ? '3D-просмотр недоступен в этом браузере.' : 'Загружаю модель…'; });
  } else pauseGarage();
}

/* ---------- the lobby: the kit in one line, the first gun in the figure's hands ---------- */
function effGuns() {
  // what the hands will hold: the kit's gun where the stash has it, the free AK and pistol in the other slots
  const kit = V.kit, missing = missingSlots(kit), g = kit.guns.map((w, s) => (missing.guns[s] ? null : w));
  return [0, 1].map(s => {
    if (g[s] != null) return { w: g[s], a: !missing.attach[s] ? kit.attach[s] : null, lent: false };
    const free = !g.includes(LOADOUT[s]) ? LOADOUT[s] : LOADOUT[1 - s];
    return { w: free, a: null, lent: true };
  });
}
function paintLobby() {
  const row = $('lobbyKitRow'), coins = $('lobbyCoins');
  if (!V) {
    coins.hidden = true;
    row.innerHTML = '<span class="kit-note">' + (account() ? (busy ? 'Загружаю склад…' : 'Склад недоступен — в бою будет казённый комплект.') : 'Склад — у аккаунта: войдите, чтобы снаряжаться.') + '</span>';
    setLobbyKit(null); return;
  }
  coins.hidden = false; coins.innerHTML = COIN + '<b>' + fmt(V.coins) + '</b> Ls';
  const g = effGuns(), kit = V.kit, missing = missingSlots(kit);
  const packN = missing.pack.filter(x => !x).length, car = kit.car && !missing.car ? carOf(kit.car) : null;
  row.innerHTML = g.map(x => '<span class="kit-gun' + (x.lent ? ' lent' : '') + '">' + picHtml('g' + x.w) + '<b>' + esc(nameOf('g' + x.w)) + '</b><small>' + (x.lent ? 'казённый' : x.a ? esc(SHORT[x.a].toLowerCase()) : 'без прицела') + '</small></span>').join('')
    + '<span class="kit-misc"><b>' + (packN ? 'рюкзак: ' + packN : 'рюкзак пуст') + '</b><small>' + (car ? esc(car.name) : 'без машины') + '</small></span>';
  fillPics(row);
  setLobbyKit({ gun: g[0].w, attach: g[0].a });
}

/* ---------- actions ---------- */
async function buy(k) {
  armed = null;
  const j = await call('buy', { item: k, n: 1 });
  if (j) say('Куплено: ' + nameOf(k) + ' — ' + fmt(j.cost) + ' Ls.' + (isCarKey(k) ? ' Машина в гараже.' : ''), 'good');
}
async function sell(k) {
  const equipped = isCarKey(k) ? V.kit.car === k : avail(k) <= 0;
  if (armed !== 'sell:' + k && (price(k) >= 400 || equipped)) {
    if (equipped) say('Продать из комплекта? ' + nameOf(k) + ' ×1', 'warn');
    armed = 'sell:' + k; paint();
    setTimeout(() => { if (armed === 'sell:' + k) { armed = null; say(''); paint(); } }, 3500);
    return;
  }
  armed = null;
  const j = await call('sell', { item: k, n: 1 });
  if (j) say('Продано: ' + nameOf(k) + ' — +' + fmt(j.gain) + ' Ls.', 'good');
}
let slot = null, trading = false;
async function trade(action, k) {
  trading = true;
  try { await action(k); } finally { trading = false; }
}
function showStock(group) {
  filters.kit = group; paint();
  const reserve = body.querySelector('.sk-reserve');
  reserve.scrollTop = 0;
  reserve.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  reserve.scrollIntoView({ block: 'start' });
}
function switchTab(next, filter) {
  tab = next; slot = null; armed = null; say('');
  if (filter) filters[tab] = filter;
  paint(); body.scrollTop = 0;
  $('stash-' + tab).focus({ preventScroll: true });
}
body.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || !V || el.disabled) return;
  const act = el.dataset.act, k = el.dataset.k;
  if (act === 'filter') {
    slot = null; armed = null; say(''); filters[tab] = k; paint();
    if (tab === 'shop') body.scrollTop = 0;
    else body.querySelector('.sk-reserve').scrollTop = 0;
  }
  else if (act === 'stock') { slot = null; showStock('all'); }
  else if (act === 'top') { body.scrollTop = 0; body.querySelector('.sk-gun-main').focus({ preventScroll: true }); }
  else if (act === 'take') addToKit(k);
  else if (act === 'slot' || act === 'att' || act === 'pack' || act === 'return') kitAct(act, el);
  else if (act === 'buy' && !trading) trade(buy, k);
  else if (act === 'sell' && !trading) trade(sell, k);
  else if (act === 'tab') switchTab(el.dataset.tab, k);
  else if (act === 'drive') { e.stopPropagation(); carSel = k; setKit({ ...V.kit, car: V.kit.car === k ? null : k }); say(V.kit.car === k ? carOf(k).name + ' поедет с вами в бой.' : 'Машина осталась в гараже.', 'good'); }
  else if (act === 'car') { if (carSel !== k) { carSel = k; paint(); } }
});
body.addEventListener('keydown', e => { if ((e.code === 'Enter' || e.code === 'Space') && e.target.matches('.gar-car')) { e.preventDefault(); e.target.click(); } });
$('stashTabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (b) switchTab(b.dataset.tab);
});
$('stashTabs').addEventListener('keydown', e => {
  const tabs = [...$('stashTabs').children], i = tabs.indexOf(e.target), n = tabs.length;
  const next = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
  if (next != null) { e.preventDefault(); switchTab(tabs[next].dataset.tab); }
});

function openStash(t) {
  opener = document.activeElement;
  if (t) tab = t;
  filters.shop = filters.kit = 'all'; slot = null; body.replaceChildren();
  box.hidden = false; say(''); call('get'); paint();
  box.querySelector('.panel').focus({ preventScroll: true });
}
function closeStash() {
  if (box.hidden) return;
  if (kitTimer) { clearTimeout(kitTimer); sendKit(); }
  box.hidden = true; armed = null; hideGarage(); garCanvas = null;
  if (opener && opener.focus) opener.focus({ preventScroll: true });
}
$('stashClose').onclick = closeStash;
box.addEventListener('click', e => { if (e.target === box) closeStash(); });
box.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key !== 'Tab') return;
  const list = [...box.querySelectorAll('button:enabled:not([tabindex="-1"]), .gar-car')].filter(el => el.getClientRects().length);
  const first = list[0], last = list[list.length - 1];
  if (e.shiftKey ? (e.target === first || e.target.matches('.panel')) : e.target === last) {
    e.preventDefault(); (e.shiftKey ? last : first).focus();
  }
});
window.addEventListener('keydown', e => { if (e.code === 'Escape' && !box.hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeStash(); } }, true);
$('bStashStart').onclick = () => openStash('kit');
$('bStashLobby').onclick = () => openStash('kit');
// the online lobby opened (src/ui/start.js): the kit line and the coins, fresh from the server
function lobbyStash() { paintLobby(); if (account()) call('get'); }
const stashState = () => ({ open: !box.hidden, tab, view: V });   // for the tools (window.__city.stash)

export { openStash, closeStash, lobbyStash, stashState };

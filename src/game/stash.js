import { $ } from '../core/env.js';
import { STATE } from '../core/state.js';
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
  { title: 'Оружие', keys: WSRV.map((w, i) => 'g' + i) },
  { title: 'Прицелы', keys: ['sight', 'optic'] },
  { title: 'Аптечки и гранаты', keys: ['med', 'nade', 'smoke', 'napalm'] },
  { title: 'Патроны — к каждому стволу свои', keys: WSRV.map((w, i) => 'a' + i) },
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
const garCanvas = document.createElement('canvas'); garCanvas.className = 'gar-view'; garCanvas.setAttribute('aria-label', 'Машина в гараже: потяните, чтобы повернуть');

function say(text, kind = '') {
  msg.textContent = text || ''; msg.dataset.kind = kind;
  clearTimeout(sayT); if (text && kind !== 'bad') sayT = setTimeout(() => { msg.textContent = ''; }, 5000);
}
async function call(op, extra = {}) {
  if (!account()) { say(ERR['no-account'], 'bad'); paintLobby(); return null; }
  busy++; box.classList.add('busy');
  try {
    await serverReady;
    const r = await fetch(serverHttp() + '/stash', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: playerKey(), op, ...extra }) });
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
// what the stash lacks for the kit, counted here as the server does (the view's short is as old as the last answer)
function shortOf(kit) {
  const s = {}, need = kitCounts(kit);
  for (const [k, n] of Object.entries(need)) if ((V.items[k] || 0) < n) s[k] = n - (V.items[k] || 0);
  return s;
}
function setKit(next, k) {
  const clean = cleanKit(next);
  if (JSON.stringify(clean) === JSON.stringify(V.kit)) {
    if (k) say(isSightK(k) ? 'Больше ' + INV[k + 'Max'] + ' прицелов этого вида в комплект не взять.' : 'Рюкзак полон: ' + INV.packSlots + ' ячеек.', 'warn');
    return;
  }
  V.kit = pendingKit = clean; paint();
  clearTimeout(kitTimer); kitTimer = setTimeout(sendKit, 300);   // a burst of clicks goes as one request
}
// the kit changed on the page goes to the server; till its answer the page's kit is the one shown (call keeps it)
async function sendKit() {
  const mine = pendingKit; if (!mine) return;
  await call('kit', { kit: mine });
  if (pendingKit === mine) pendingKit = null;   // else a newer change is on its way with its own request
  else if (V) { V.kit = pendingKit; paint(); }
}
function addToKit(k) {
  const kit = JSON.parse(JSON.stringify(V.kit));
  if (isGunK(k) && (kit.guns.includes(+k.slice(1)) || kit.pack.includes(k))) { say(nameOf(k) + ' уже в комплекте: каждый ствол берётся один раз.', 'warn'); return; }
  if (avail(k) <= 0) { say((V.items[k] ? 'Всё, что есть на складе (' + nameOf(k).toLowerCase() + ': ' + V.items[k] + '), уже в комплекте.' : 'На складе нет: ' + nameOf(k).toLowerCase() + '.') + ' Купить ещё можно в магазине.', 'warn'); return; }
  if (isGunK(k)) {
    const w = +k.slice(1);
    const s = kit.guns.indexOf(null);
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
    if (kit.guns[s] == null) { say('Выберите ствол на складе справа — он встанет в этот слот.', ''); return; }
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
  setKit(kit);
}

/* ---------- painting ---------- */
const picHtml = (k, cls = '') => '<span class="inv-pic ' + cls + '" data-key="' + k + '"></span>';
function fillPics(root) { for (const el of root.querySelectorAll('.inv-pic[data-key]')) setPic(el, el.dataset.key); }
onPic(() => { if (!box.hidden) fillPics(body); paintLobby(); });

function paintKit() {
  const kit = V.kit, short = shortOf(kit), cnt = kitCounts(kit);
  const sh = k => (short[k] ? ' short' : '');
  const guns = [0, 1].map(s => {
    const w = kit.guns[s], k = w == null ? '' : 'g' + w, a = kit.attach[s];
    const main = w == null
      ? '<button type="button" class="sk-gun-main" data-act="slot" data-s="' + s + '"><span class="sk-empty">Слот ' + (s + 1) + ' — свободен</span><small>в бою здесь будет казённый ' + (LOADOUT[s] === 0 ? 'автомат' : 'пистолет') + '</small></button>'
      : '<button type="button" class="sk-gun-main" data-act="slot" data-s="' + s + '" aria-label="Убрать ' + esc(nameOf(k)) + ' из комплекта">' + picHtml(k, 'sk-gpic') + '<b>' + esc(nameOf(k)) + '</b><small>' + esc(gunLine(w)) + '</small>' + (short[k] ? '<em class="sk-no">нет на складе</em>' : '') + '</button>';
    const att = '<button type="button" class="inv-slot sk-att' + (a ? ' filled' + sh(a) : '') + '" data-act="att" data-s="' + s + '" ' + (w == null ? 'disabled ' : '') + 'aria-label="' + (a ? 'Снять ' + esc(SHORT[a].toLowerCase()) : 'Поставить прицел со склада') + '">' + (a ? picHtml(a) : '<span class="inv-pic">+</span>') + '<small>' + (a ? esc(SHORT[a]) : 'прицел') + '</small></button>';
    return '<div class="inv-slot sk-gun' + (w == null ? ' empty' : ' filled' + sh(k)) + '">' + main + att + '</div>';
  }).join('');
  const pack = kit.pack.map((k, i) => '<button type="button" class="inv-slot inv-c filled sk-cell' + sh(k) + '" data-act="pack" data-i="' + i + '" data-kind="' + (isGunK(k) ? 'gun' : 'item') + '" title="' + esc(nameOf(k)) + ' — убрать из комплекта">' + picHtml(k) + (short[k] ? '<em class="sk-no">нет</em>' : '') + '</button>').join('')
    + (kit.pack.length < INV.packSlots ? '<span class="inv-slot inv-c empty sk-cell sk-ghost">+</span>' : '');
  const car = kit.car ? carOf(kit.car) : null;
  const carLine = '<button type="button" class="sk-car" data-act="tab" data-tab="garage"><span class="sk-car-ico">' + CAR_SVG + '</span><span><small>Машина на бой</small><b>' + (car ? esc(car.name) + (short[kit.car] ? ' — нет в гараже' : '') : 'не выбрана') + '</b></span><i>Гараж →</i></button>';
  const keys = KEY_ORDER.filter(k => V.items[k] > 0);
  const items = keys.length ? keys.map(k => {
    const n = V.items[k], inKit = cnt[k] || 0, free = n - inKit;
    return '<button type="button" class="inv-slot inv-c filled sk-cell' + (free <= 0 ? ' spent' : '') + '" data-act="take" data-k="' + k + '" data-kind="' + (isGunK(k) ? 'gun' : 'item') + '" title="' + esc(nameOf(k)) + ': ' + n + ' на складе' + (inKit ? ', ' + inKit + ' в комплекте' : '') + (free > 0 ? ' — нажмите, чтобы взять в комплект' : '') + '">' + picHtml(k) + '<span class="inv-cnt">' + (n > 1 ? '×' + n : '') + '</span>' + (inKit ? '<em class="sk-in" aria-hidden="true">✓' + (n > 1 ? inKit : '') + '</em>' : '') + '</button>';
  }).join('') : '<p class="sk-empty-note">Склад пуст. Купите снаряжение в магазине или добудьте в бою: рюкзаки убитых игроков и ботов лежат на месте гибели.</p>';
  const nShort = Object.keys(short).filter(k => !isCarKey(k)).length;
  return '<div class="sk-grid"><section class="sk-col">'
    + '<div class="inv-head"><h3>Комплект на бой</h3><small>берётся со склада при входе в бой</small></div>'
    + '<div class="sk-guns">' + guns + '</div>'
    + '<div class="inv-head"><h3>Рюкзак</h3><small>' + kit.pack.length + ' / ' + INV.packSlots + '</small></div>'
    + '<div class="inv-pack sk-pack">' + pack + '</div>' + carLine
    + (nShort ? '<p class="sk-warn">Отмеченного «нет» на складе не хватает — в бой оно не попадёт.</p>' : '')
    + '</section><section class="sk-col">'
    + '<div class="inv-head"><h3>На складе</h3><small>нажмите, чтобы взять в комплект</small></div>'
    + '<div class="inv-pack sk-items">' + items + '</div>'
    + '<p class="sk-note">Пустые слоты займут казённые автомат и пистолет: их нельзя потерять. Всё, что взято со склада, при гибели выпадет в рюкзак на месте смерти — его может забрать любой. Выйдете из боя живым — вернётся на склад; выход сразу после попадания засчитывается как гибель.</p>'
    + '</section></div>';
}
function paintShop() {
  return '<div class="shop">' + GROUPS.map(g => '<section class="shop-group"><div class="inv-head"><h3>' + g.title + '</h3></div><div class="shop-list">' + g.keys.map(k => {
    const have = V.items[k] || 0, p = price(k), sp = sellPrice(k), ask = armed === 'sell:' + k;
    return '<div class="shop-row">' + '<span class="inv-slot inv-c filled shop-pic" data-kind="' + (isGunK(k) ? 'gun' : 'item') + '">' + picHtml(k) + '</span>'
      + '<div class="shop-txt"><b>' + esc(nameOf(k)) + '</b><small>' + esc(aboutOf(k)) + '</small></div>'
      + '<span class="shop-have">' + (have ? 'на складе: ' + have : '') + '</span>'
      + '<button type="button" class="btn shop-buy" data-act="buy" data-k="' + k + '"' + (V.coins < p ? ' disabled' : '') + '>Купить · ' + fmt(p) + ' Ls</button>'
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
  STATE.kitCar = V ? (V.kit.car && V.items[V.kit.car] ? V.kit.car : '') : undefined;   // the car the training takes (mp.js join): the kit's, none if the kit has none, undefined while the stash is unknown
  coinsEl.innerHTML = V ? COIN + '<b>' + fmt(V.coins) + '</b> Ls' : '';
  for (const b of $('stashTabs').children) { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
  paintLobby();
  if (box.hidden) return;
  if (!V) { body.innerHTML = '<p class="sk-empty-note">' + (account() ? (busy ? 'Открываю склад…' : 'Склад недоступен.') : esc(ERR['no-account'])) + '</p>'; pauseGarage(); return; }
  const keep = body.scrollTop;
  body.innerHTML = tab === 'shop' ? paintShop() : tab === 'garage' ? paintGarage() : paintKit();
  fillPics(body); body.scrollTop = keep;
  if (tab === 'garage') {
    $('garStage').prepend(garCanvas);
    const note = $('garNote');
    showCar(garCanvas, carSel, st => { note.hidden = st === 'ready'; note.textContent = st === 'missing' ? 'Модель не загрузилась.' : st === 'nogl' ? '3D-просмотр недоступен в этом браузере.' : 'Загружаю модель…'; });
  } else pauseGarage();
}

/* ---------- the lobby: the kit in one line, the first gun in the figure's hands ---------- */
function effGuns() {
  // what the hands will hold: the kit's gun where the stash has it, the free AK and pistol in the other slots
  const kit = V.kit, short = shortOf(kit), g = kit.guns.map(w => (w != null && !short['g' + w] ? w : null));
  return [0, 1].map(s => {
    if (g[s] != null) return { w: g[s], a: kit.attach[s] && !short[kit.attach[s]] ? kit.attach[s] : null, lent: false };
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
  const g = effGuns(), kit = V.kit, short = shortOf(kit);
  const packN = kit.pack.filter(k => !short[k]).length, car = kit.car && !short[kit.car] ? carOf(kit.car) : null;
  row.innerHTML = g.map(x => '<span class="kit-gun' + (x.lent ? ' lent' : '') + '">' + picHtml('g' + x.w) + '<b>' + esc(nameOf('g' + x.w)) + '</b><small>' + (x.lent ? 'казённый' : x.a ? esc(SHORT[x.a].toLowerCase()) : 'без прицела') + '</small></span>').join('')
    + '<span class="kit-misc"><b>' + (packN ? 'рюкзак: ' + packN : 'рюкзак пуст') + '</b><small>' + (car ? esc(car.name) : 'без машины') + '</small></span>';
  fillPics(row);
  setLobbyKit({ gun: g[0].w, attach: g[0].a });
}

/* ---------- actions ---------- */
async function buy(k) {
  const j = await call('buy', { item: k, n: 1 });
  if (j) say('Куплено: ' + nameOf(k) + ' — ' + fmt(j.cost) + ' Ls.' + (isCarKey(k) ? ' Машина в гараже.' : ''), 'good');
}
async function sell(k) {
  if (armed !== 'sell:' + k && price(k) >= 400) { armed = 'sell:' + k; paint(); setTimeout(() => { if (armed === 'sell:' + k) { armed = null; paint(); } }, 3500); return; }
  armed = null;
  const j = await call('sell', { item: k, n: 1 });
  if (j) say('Продано: ' + nameOf(k) + ' — +' + fmt(j.gain) + ' Ls.', 'good');
}
body.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || !V || el.disabled) return;
  const act = el.dataset.act, k = el.dataset.k;
  if (act === 'take') addToKit(k);
  else if (act === 'slot' || act === 'att' || act === 'pack') kitAct(act, el);
  else if (act === 'buy') buy(k);
  else if (act === 'sell') sell(k);
  else if (act === 'tab') { tab = el.dataset.tab; paint(); }
  else if (act === 'drive') { e.stopPropagation(); carSel = k; setKit({ ...V.kit, car: V.kit.car === k ? null : k }); say(V.kit.car === k ? carOf(k).name + ' поедет с вами в бой.' : 'Машина осталась в гараже.', 'good'); }
  else if (act === 'car') { if (carSel !== k) { carSel = k; paint(); } }
});
body.addEventListener('keydown', e => { if ((e.code === 'Enter' || e.code === 'Space') && e.target.matches('.gar-car')) { e.preventDefault(); e.target.click(); } });
$('stashTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; armed = null; say(''); paint(); body.focus({ preventScroll: true }); });

function openStash(t) {
  opener = document.activeElement;
  if (t) tab = t;
  box.hidden = false; say(''); paint();
  box.querySelector('.panel').focus({ preventScroll: true });
  call('get');
}
function closeStash() {
  if (box.hidden) return;
  box.hidden = true; armed = null; hideGarage();
  if (opener && opener.focus) opener.focus({ preventScroll: true });
}
$('stashClose').onclick = closeStash;
box.addEventListener('click', e => { if (e.target === box) closeStash(); });
box.addEventListener('keydown', e => e.stopPropagation());   // the keys of the panel do not walk the player
window.addEventListener('keydown', e => { if (e.code === 'Escape' && !box.hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeStash(); } }, true);
$('bStashStart').onclick = () => openStash('kit');
$('bStashLobby').onclick = () => openStash('kit');
// the online lobby opened (src/ui/start.js): the kit line and the coins, fresh from the server
function lobbyStash() { paintLobby(); if (account()) call('get'); }
const stashState = () => ({ open: !box.hidden, tab, view: V });   // for the tools (window.__city.stash)

export { openStash, closeStash, lobbyStash, stashState };

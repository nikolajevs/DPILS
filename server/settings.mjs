/* Persistent game settings. Only differences from the environment and game defaults go to disk.
   A game owns its server and bot settings. All games share the shop, stashes and combat tables.
   The same field descriptions drive the admin form, the write validator and restart indicators. */
import fs from 'node:fs';
import path from 'node:path';
import { AMMO_NAME, CARS, ECON, GL, INV, ITEMS, LOOT, NADE, NAPALM, REGEN, RULES, STASH_KEYS, WEAPONS, ammoOf, armOf, armOfKey, isCarKey, isSightKey } from './combat.mjs';
import { applyCombatRules } from './gunplay.mjs';
import { MATCH } from './storm.mjs';
import { ARENAS } from './arenas.mjs';

const groupOf = k => isCarKey(k) ? 'cars' : armOfKey(k) >= 0 ? 'guns' : ammoOf(k) >= 0 ? 'ammo' : isSightKey(k) ? 'sights' : 'supplies';
const itemName = k => isCarKey(k) ? CARS.find(c => c.key === k).name : armOfKey(k) >= 0 ? armOf(armOfKey(k)).name : ammoOf(k) >= 0 ? AMMO_NAME[ammoOf(k)] : ITEMS[k].name;
export const catalog = () => STASH_KEYS.map(key => ({ key, group: groupOf(key), name: itemName(key), price: ECON.price[key], max: isCarKey(key) ? 1 : ECON.itemMax }));

const num = (key, label, value, min, max, step = 1) => ({ key, label, value, min, max, step });
const choice = (key, label, value, options) => ({ key, label, value, options });
const toggle = (key, label, on) => choice(key, label, on ? 'on' : 'off', { on: 'Включено', off: 'Выключено' });
const section = (title, fields, restart = false) => ({ title, fields, restart });
const pct = n => Math.round(n * 100);
const levels = { easy: 'Лёгкая', normal: 'Обычная', hard: 'Сложная' };
function botFields({ target, level }) {
  return [
    section('Заполнение сервера', [
      num('target', 'Игроки и боты, всего', target, 0, RULES.maxPlayers),
      choice('level', 'Сложность', Object.hasOwn(levels, level) ? level : 'normal', levels),
    ]),
    section('Поведение относительно выбранной сложности', [
      num('accuracy', 'Точность, %', 100, 25, 300),
      num('reaction', 'Скорость реакции, %', 100, 25, 300),
      num('vision', 'Дальность зрения, %', 100, 25, 200),
      num('notice', 'Скорость обнаружения, %', 100, 25, 300),
      num('aggression', 'Частота очередей, %', 100, 25, 300),
      num('grenades', 'Частота гранат, %', 100, 0, 300),
    ]),
  ];
}
function serverFields(s) {
  return [
    section('Вход в игру', [
      choice('access', 'Новые игроки', 'auto', { auto: 'По правилам раунда', open: 'Впускать до шторма', closed: 'Закрыть вход' }),
    ]),
    section('Сервер и карта', [
      { key: 'name', label: 'Название в лобби', value: s.name, maxLength: 40 },
      num('maxPlayers', 'Лимит игроков и ботов', RULES.maxPlayers, 1, RULES.maxPlayers),
      choice('arena', 'Место боя', Object.hasOwn(ARENAS, s.arena) ? s.arena : 'city', { city: 'Весь город', ...Object.fromEntries(Object.entries(ARENAS).map(([k, a]) => [k, a.name])) }),
      toggle('cars', 'Городские машины вне арен', s.cars),
      toggle('day', 'Смена дня и ночи', s.day),
    ], true),
    section('Раунды и время', [
      choice('mode', 'Финал раунда', s.match ? 'storm' : 'score', { storm: 'Шторм', score: 'По числу убийств' }),
      num('minutes', 'Длина суток и раунда со штормом, мин', s.minutes, 1, 1440, 0.01),
      num('offset', 'Сдвиг начала, мин', s.offset, 0, 1440, 0.01),
      num('join', 'Вход с начала раунда, % времени', pct(MATCH.joinShare), 1, 100),
      num('grace', 'Вход после перезапуска, мин', MATCH.bootGraceMs / 60000, 0, 60),
      num('win', 'Убийств до победы без шторма', s.win || 20, 1, 1000),
    ], true),
  ];
}

const rewards = { kill: 'Игрок', botKill: 'Бот', head: 'Бонус за попадание в голову', win: 'Победа в раунде', cargo: 'Груз', holy: 'Царь горы', siege: 'Штурм Динабурга', drone: 'Базовый дрон' };
const prices = { guns: 'Оружие', ammo: 'Боеприпасы', sights: 'Прицелы', supplies: 'Расходники', cars: 'Машины' };
const economy = [
  section('Стартовый комплект нового склада', [
    num('coins', 'Стартовый баланс, Ls', ECON.start.coins, 0, 10000000),
    choice('gun', 'Оружие', 'g' + ECON.start.kit.guns[0], Object.fromEntries(WEAPONS.map((w, i) => ['g' + i, w.name]))),
    choice('sight', 'Прицел', ECON.start.kit.attach[0], { none: 'Нет', sight: '510C', mro: 'MRO', optic: 'Оптика 8×' }),
    num('meds', 'Аптечки, шт.', ECON.start.items.med, 0, 10),
    choice('car', 'Машина', ECON.start.kit.car, { none: 'Нет', ...Object.fromEntries(CARS.map(c => [c.key, c.name])) }),
  ]),
  section('Магазин', [num('sell', 'Выкуп от цены покупки, %', pct(ECON.sell), 0, 100)]),
  section('Награды, Ls', Object.entries(rewards).map(([k, label]) => num(k, label, ECON[k], 0, 1000000))),
  ...Object.entries(prices).map(([group, label]) => section(label + ' · цены в Ls', catalog().filter(c => c.group === group).map(c => num('price.' + c.key, c.name, c.price, 1, 10000000)))),
];
function applyEconomy(c) {
  const car = c.car === 'none' ? null : c.car, sight = c.sight === 'none' ? null : c.sight;
  const items = { [c.gun]: 1 };
  if (sight) items[sight] = 1;
  if (car) items[car] = 1;
  if (c.meds) items.med = c.meds;
  ECON.start = { coins: c.coins, items, kit: { guns: [+c.gun.slice(1), null], attach: [sight, null], pack: Array(c.meds).fill('med'), car } };
  ECON.sell = c.sell / 100;
  for (const k of Object.keys(rewards)) ECON[k] = c[k];
  for (const k of STASH_KEYS) ECON.price[k] = c['price.' + k];
}

const buildings = { house: 'Частные дома', block: 'Многоэтажки', hall: 'Склады', shop: 'Магазины', landmark: 'Особые здания' };
const balance = [
  section('Возрождение и лечение', [
    num('respawnMs', 'До возрождения, мс', RULES.respawnMs, 500, 60000, 100),
    num('protectMs', 'Защита после появления, мс', RULES.protectMs, 0, 30000, 100),
    num('heal', 'Лечение аптечкой, HP', ITEMS.med.heal, 1, 200),
    num('delayMs', 'До начала регенерации, мс', REGEN.delayMs, 0, 120000, 100),
    num('fast', 'Регенерация при тяжёлой ране, HP/с', REGEN.fast, 0, 30, 0.1),
    num('slow', 'Регенерация при лёгкой ране, HP/с', REGEN.slow, 0, 30, 0.1),
  ]),
  section('Стрельба и взрывы', [
    num('recoil', 'Отдача, %', 100, 0, 300), num('spread', 'Разброс, %', 100, 0, 300),
    num('reload', 'Время перезарядки, %', 100, 25, 300),
    num('frag', 'Урон гранаты, HP', NADE.dmg, 1, 500), num('gl', 'Урон РГ-6, HP', GL.dmg, 1, 500),
    num('fire', 'Огонь напалма, HP/с', NAPALM.dps, 1, 200),
  ]),
  section('Урон за пулю или дробину и интервал выстрелов', WEAPONS.flatMap((w, i) => [
    ...w.launcher ? [] : [num('dmg.' + i, w.name + ' · тело', w.dmg, 1, 500), num('head.' + i, w.name + ' · голова', w.head, 1, 1000)],
    num('gap.' + i, w.name + ' · пауза, мс', w.gapMs, 50, 5000),
  ])),
  section('Сколько лежат трофеи', [
    num('bag', 'Рюкзак игрока, с', ECON.bagMs / 1000, 5, 1800),
    num('gun', 'Оружие бота, с', ECON.gunMs / 1000, 5, 1800),
    num('logout', 'Потеря вещей при выходе после урона, с', ECON.logoutMs / 1000, 0, 300),
  ]),
  section('Шанс добычи с бота, %', ECON.botDrop.map(([k, v]) => num('drop.' + k, k === 'ammo' ? 'Патроны' : itemName(k), pct(v), 0, 100))),
  section('Повторное появление на карте, с', Object.entries(ITEMS).map(([k, item]) => num('spawn.' + k, item.name, item.respawnMs / 1000, 1, 1800))),
  section('Здоровье и ёмкость магазинов', [
    num('hp', 'Максимум здоровья, HP', RULES.hp, 50, 200),
    ...WEAPONS.map((w, i) => num('mag.' + i, w.name + ' · патроны', w.mag, 1, w.launcher ? 12 : 200)),
  ], true),
  section('Распределение добычи', [
    num('itemCount', 'Базовое число предметов на улице', INV.itemCount, 0, 300),
    ...Object.entries(buildings).flatMap(([k, label]) => [
      num('fill.' + k, label + ' · заполнение, %', pct(LOOT[k].fill), 0, 100),
      num('gun.' + k, label + ' · доля оружия, %', pct(LOOT[k].gun), 0, 100),
    ]),
  ], true),
];
function applyBalance(c) {
  const rules = { hp: c.hp, respawnMs: c.respawnMs, protectMs: c.protectMs, heal: c.heal, delayMs: c.delayMs, fast: c.fast, slow: c.slow,
    spread: c.spread, recoil: c.recoil, reload: c.reload, gl: c.gl,
    guns: WEAPONS.map((w, i) => ({ dmg: c['dmg.' + i], head: c['head.' + i], mag: c['mag.' + i], gapMs: c['gap.' + i] })) };
  applyCombatRules(rules);
  NADE.dmg = c.frag; NAPALM.dps = c.fire;
  ECON.bagMs = c.bag * 1000; ECON.gunMs = c.gun * 1000; ECON.logoutMs = c.logout * 1000;
  ECON.botDrop = ECON.botDrop.map(([k]) => [k, c['drop.' + k] / 100]);
  for (const [k, item] of Object.entries(ITEMS)) item.respawnMs = c['spawn.' + k] * 1000;
  INV.itemCount = c.itemCount;
  for (const [k, b] of Object.entries(LOOT)) { b.fill = c['fill.' + k] / 100; b.gun = c['gun.' + k] / 100; }
  return rules;
}

const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
function valid(f, v) {
  if (f.options) return typeof v === 'string' && Object.hasOwn(f.options, v);
  if (f.maxLength) return typeof v === 'string' && v.length <= f.maxLength && !!v.trim() && !/[\x00-\x1f<>]/.test(v);
  return Number.isFinite(v) && v >= f.min && v <= f.max && Math.abs(v / f.step - Math.round(v / f.step)) < 1e-7;
}
function makeSection(groups, saved) {
  const fields = new Map(), defaults = {}, active = {}, pending = new Set();
  for (const group of groups) for (const f of group.fields) {
    fields.set(f.key, f); defaults[f.key] = f.value;
    active[f.key] = valid(f, saved?.[f.key]) ? saved[f.key] : f.value;
    if (group.restart) pending.add(f.key);
  }
  return { groups, fields, defaults, active, pending, cfg: { ...active }, revision: 0 };
}
export function createSettings({ file, servers }) {
  let data = {};
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (saved?.version !== 1 || !record(saved.values)) throw new Error('неизвестный формат');
    data = saved.values;
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('settings: не удалось прочитать файл', e.message);
  }
  const table = new Map();
  function add(id, groups) { table.set(id, makeSection(groups, data[id])); }
  add('economy', economy); add('balance', balance);
  servers.forEach((s, i) => { add('bots.' + (i + 1), botFields(s)); add('server.' + (i + 1), serverFields(s)); });
  const keyOf = (kind, srv) => kind === 'bots' || kind === 'server' ? kind + '.' + srv : kind;
  const get = (kind, srv) => table.get(keyOf(kind, srv)).active;
  applyEconomy(get('economy'));
  let rules = applyBalance(get('balance'));
  function view(kind, srv) {
    if (!['bots', 'server', 'balance', 'economy'].includes(kind)) return { code: 400, error: 'bad-cfg' };
    const x = table.get(keyOf(kind, srv));
    if (!x) return { code: 400, error: 'bad-cfg' };
    return { kind, srv: kind === 'bots' || kind === 'server' ? srv : 0, groups: x.groups, cfg: x.cfg, active: x.active, revision: x.revision };
  }
  function update(kind, srv, { patch, reset, revision }) {
    const id = keyOf(kind, srv), x = table.get(id);
    if (!x || !['bots', 'server', 'balance', 'economy'].includes(kind)) return { code: 400, error: 'bad-cfg' };
    if (revision !== undefined && revision !== x.revision) return { code: 409, error: 'stale-settings' };
    if (reset === true && patch === undefined) patch = x.defaults;
    if (!record(patch) || !Object.keys(patch).length) return { code: 400, error: 'bad-cfg' };
    const cfg = { ...x.cfg };
    for (const [k, v] of Object.entries(patch)) {
      const field = x.fields.get(k);
      if (!field || !valid(field, v)) return { code: 400, error: 'bad-cfg' };
      cfg[k] = field.maxLength ? v.trim() : v;
    }
    const diff = Object.fromEntries(Object.entries(cfg).filter(([k, v]) => v !== x.defaults[k]));
    const next = { ...data, [id]: diff };
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify({ version: 1, values: next }, null, 2));
      fs.renameSync(file + '.tmp', file);
    } catch (e) {
      console.error('settings: не удалось записать файл', e.message);
      return { code: 500, error: 'save-failed' };
    }
    // A failed write must never change a running fight or leave half of a form applied.
    data = next; x.cfg = cfg; x.revision++;
    for (const [k, v] of Object.entries(cfg)) if (!x.pending.has(k)) x.active[k] = v;
    if (kind === 'economy') applyEconomy(x.active);
    if (kind === 'balance') rules = applyBalance(x.active);
    return view(kind, srv);
  }
  return { view, update, get, get rules() { return rules; } };
}

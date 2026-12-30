import { $ } from '../core/env.js';
import { WEAPONS, W_NADE, W_FIRE, W_CAR, W_CRASH, W_KNIFE } from '../../server/combat.mjs';
import { setPic } from './inventory.js';
import { onPic } from './inv-icons.js';
import { keys } from './player.js';

// Keep the existing dpils.stats format. The session lives only in this page, across rounds and lobby visits.
const KEY = 'dpils.stats';
const zero = () => ({ kills: 0, deaths: 0, heads: 0, shots: 0, hits: 0, dmg: 0, taken: 0, rounds: 0, wins: 0, secs: 0, best: 0, bestRound: 0, by: {} });
let S = { all: zero(), since: Date.now() }, session = zero(), streak = 0, dirty = false, saveT = 0;
try {
  const j = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (j && j.all) S = { all: { ...zero(), ...j.all, by: j.all.by || {} }, since: j.since || Date.now() };
} catch (e) {}
function save() { if (!dirty) return; dirty = false; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
window.addEventListener('pagehide', save); window.addEventListener('beforeunload', save);

function record(T, type, d) {
  if (type === 'shot') T.shots++;
  else if (type === 'hit') { if (!d.knife) T.hits++; T.dmg += d.dmg || 0; }
  else if (type === 'kill') {
    T.kills++; if (d.head) T.heads++;
    T.by[d.w] = (T.by[d.w] || 0) + 1;
    T.best = Math.max(T.best, streak);
  } else if (type === 'death') T.deaths++;
  else if (type === 'taken') T.taken += d.dmg || 0;
  else if (type === 'round') { T.rounds++; if (d.win) T.wins++; T.bestRound = Math.max(T.bestRound, d.kills || 0); }
}

// The streak belongs to the player. Count it once, then update both sets of records.
function statEvent(type, d = {}) {
  if (type === 'leave') { streak = 0; save(); return; }
  dirty = true;
  if (type === 'tick') {
    S.all.secs += d.dt; session.secs += d.dt;
    if ((saveT -= d.dt) <= 0) { saveT = 10; save(); }
    return;
  }
  if (type === 'kill') streak++;
  if (type === 'death') streak = 0;
  record(S.all, type, d); record(session, type, d);
  if (type === 'round' || type === 'death') save();
  if (panel.open && (!arsenal || type === 'kill' || type === 'round')) render();
}

const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '—';
const plural = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b > 1 && b < 5 ? few : b === 1 ? one : many; };
const dur = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? h + ' ч ' + m + ' мин' : m ? m + ' мин ' + (s % 60) + ' с' : s + ' с'; };
const num = n => Math.round(n).toLocaleString('ru-RU');
const count = (n, ...forms) => num(n) + ' ' + plural(n, ...forms);
const kills = n => count(n, 'убийство', 'убийства', 'убийств');
const decimal = n => n.toFixed(2).replace('.', ',');
const text = (id, value) => { $(id).textContent = value; };
const el = (tag, cls, value) => { const e = document.createElement(tag); if (cls) e.className = cls; if (value != null) e.textContent = value; return e; };
const panel = $('mpStats'), body = $('mpStatsBody'), promptBox = $('stPrompt');
let current = false, arsenal = false, clock = 0;
const totals = () => current ? session : S.all;
const showTime = () => text('stTime', dur(totals().secs) + ' в игре');

// Use the inventory pictures, including their SVG fallback while a model is loading.
const weapons = [
  ...WEAPONS.map((w, id) => ({ id, name: w.name, key: 'g' + id })),
  { id: W_NADE, name: 'Граната', key: 'nade' },
  { id: W_FIRE, name: 'Напалм', key: 'napalm' },
  { id: W_KNIFE, name: 'Нож', key: 'knife' },
  { id: W_CAR, name: 'Наезд', key: '' },
  { id: W_CRASH, name: 'Таран', key: '' },
];
onPic(key => {
  if (panel.open) for (const pic of panel.querySelectorAll('.inv-pic')) if (pic.dataset.pic === key) setPic(pic, key);
});
function breakdown(T) {
  const rows = weapons.map(w => ({ ...w, n: T.by[w.id] || 0 })).filter(w => (w.id !== W_CAR && w.id !== W_CRASH) || w.n);
  // Old totals may lack part of the weapon breakdown.
  const rest = T.kills - rows.reduce((sum, w) => sum + w.n, 0);
  if (rest > 0) rows.push({ name: 'Другое', n: rest, key: '' });
  return rows.sort((a, b) => b.n - a.n);
}
function ring(id, n, total) {
  const r = $(id);
  r.style.setProperty('--share', total && n <= total ? n * 100 / total + '%' : '0%');
  r.textContent = pct(n, total);
}
function overview(T, rows) {
  text('stKills', num(T.kills)); text('stDeaths', num(T.deaths));
  text('stKD', T.deaths ? decimal(T.kills / T.deaths) : T.kills ? '∞' : '—');
  text('stWins', num(T.wins)); text('stWinRate', T.rounds ? pct(T.wins, T.rounds) : '');
  for (const cell of panel.querySelectorAll('.st-totals dd')) cell.classList.toggle('long', cell.textContent.length > 7);

  // The server can report several hits for a single shot, and damage from grenades.
  const multi = T.shots && T.hits > T.shots;
  text('stAccuracyLabel', multi ? 'На выстрел' : 'Точность');
  ring('stAccuracy', T.hits, T.shots);
  if (multi) text('stAccuracy', (T.hits / T.shots).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + '×');
  text('stHits', T.shots || T.hits ? count(T.hits, 'попадание', 'попадания', 'попаданий') : 'Нет выстрелов');
  text('stShots', T.shots || T.hits ? count(T.shots, 'выстрел', 'выстрела', 'выстрелов') : '');
  ring('stHeadRate', T.heads, T.kills);
  text('stHeads', T.kills ? kills(T.heads) : 'Нет убийств');
  text('stTotal', T.kills ? 'из ' + num(T.kills) : '');
  text('stDealt', num(T.dmg)); text('stTaken', num(T.taken));
  $('stDamage').parentElement.classList.toggle('empty', !T.dmg && !T.taken);
  $('stDamage').style.width = (T.dmg ? 100 * T.dmg / (T.dmg + T.taken) : 0) + '%';
  text('stStreak', T.best ? kills(T.best) + ' подряд' : '—');
  text('stRound', T.rounds ? kills(T.bestRound) : '—');

  const fav = rows.find(w => w.n && w.key);
  text('stFavLabel', fav ? 'Любимое оружие' : 'Оружие');
  text('stFavName', fav ? fav.name : 'Весь арсенал');
  text('stFavCount', fav ? kills(fav.n) + ' · ' + pct(fav.n, T.kills) : 'Смотреть статистику');
  setPic($('stFavPic'), fav ? fav.key : 'g0');
}
function weaponList(T, rows) {
  if ($('stSort').value === 'name') rows.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const list = $('stList');
  list.replaceChildren();
  for (const w of rows) {
    const row = el('li', w.n ? '' : 'unused'), pic = el('span', 'inv-pic');
    pic.setAttribute('aria-hidden', 'true');
    if (w.key) setPic(pic, w.key);
    else if (w.id === W_CAR || w.id === W_CRASH) pic.append($('stCar').content.cloneNode(true));
    const track = el('span', 'st-track'), fill = el('i');
    fill.style.width = (T.kills ? w.n * 100 / T.kills : 0) + '%';
    track.append(fill);
    row.append(pic, el('strong', '', w.name), el('b', '', num(w.n)), el('small', '', pct(w.n, T.kills)), track);
    list.append(row);
  }
}
function render() {
  const T = totals(), rows = breakdown(T);
  showTime();
  text('stRounds', count(T.rounds, 'раунд', 'раунда', 'раундов'));
  text('stSince', current ? 'Сессия длится до перезагрузки страницы' : 'На этом устройстве с ' + new Date(S.since).toLocaleDateString('ru-RU'));
  $('mpStatsReset').hidden = current;
  if (arsenal) weaponList(T, rows); else overview(T, rows);
}
function selectView(showWeapons, forSession) {
  current = forSession; arsenal = showWeapons;
  $('stSummary').hidden = arsenal; $('stArsenal').hidden = !arsenal;
  $('stOverview').setAttribute('aria-pressed', String(!arsenal));
  $('stWeapons').setAttribute('aria-pressed', String(arsenal));
  $('stAll').setAttribute('aria-pressed', String(!current));
  $('stSession').setAttribute('aria-pressed', String(current));
  render(); body.scrollTop = 0;
}
$('stAll').onclick = () => selectView(arsenal, false);
$('stSession').onclick = () => selectView(arsenal, true);
$('stOverview').onclick = () => selectView(false, current);
$('stWeapons').onclick = () => selectView(true, current);
$('stFavorite').onclick = () => { selectView(true, current); $('stWeapons').focus(); };
$('stSort').onchange = render;

function openStats() {
  if (panel.open) return;
  if (document.pointerLockElement) document.exitPointerLock();
  keys.clear(); save();
  panel.hidden = false;
  selectView(false, false);
  panel.showModal();
  clock = setInterval(showTime, 1000);
}
function closeStats() {
  clearInterval(clock);
  promptBox.close(); panel.close(); panel.hidden = true;
}
$('mpStatsClose').onclick = closeStats;
panel.addEventListener('click', e => { if (e.target === panel) closeStats(); });
panel.addEventListener('cancel', e => { e.preventDefault(); closeStats(); });
// While the dialog is open, Tab and Escape belong to it, and hotkeys must not start game actions.
window.addEventListener('keydown', e => { if (panel.open) e.stopImmediatePropagation(); }, true);
$('mpStatsReset').onclick = () => promptBox.showModal();
$('stCancel').onclick = () => promptBox.close();
$('stConfirm').onclick = () => {
  S = { all: zero(), since: Date.now() }; session = zero(); streak = 0; dirty = true;
  save(); promptBox.close(); render();
};
$('bStats').onclick = openStats; $('bStatsStart').onclick = openStats;
const statsOf = () => S;
export { closeStats, openStats, statEvent, statsOf };

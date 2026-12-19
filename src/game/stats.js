import { $ } from '../core/env.js';

/* ---------- the statistics of the player, for all the time ----------
   Kept in the browser (localStorage, on this device only). Older saves already include all play in "all".
   Counted: shots and hits, kills (by weapon, in the head, with a grenade), deaths, damage given and taken, the
   best series of kills without a death, rounds and wins, the best round, the time in the game. The window opens with the
   "Статистика" buttons. */
const KEY = 'dpils.stats', WEAPON_NAMES = { 0: 'Автомат', 1: 'Дробовик', 2: 'Снайперская', 3: 'Пистолет', 4: 'Пулемёт', 5: 'M4A1', 6: 'SCAR-L', 7: 'AR-15', 8: 'РГ-6', 9: 'Граната' };
const zero = () => ({ kills: 0, deaths: 0, heads: 0, shots: 0, hits: 0, dmg: 0, taken: 0, rounds: 0, wins: 0, secs: 0, best: 0, bestRound: 0, by: {} });
let S = { all: zero(), since: Date.now() }, streak = 0, dirty = false, saveT = 0;
try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && j.all) { S = { all: { ...zero(), ...j.all }, since: j.since || Date.now() }; } } catch (e) {}
function save() { if (!dirty) return; dirty = false; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
window.addEventListener('pagehide', save); window.addEventListener('beforeunload', save);

// one event of the game: shot, hit { head, dmg }, kill { w, head }, death, taken { dmg }, round { win, kills }, tick { dt }
// leave: the player went back to the lobby (mp.js leaveGame) — the numbers are saved and the series ends, as a reload did
function statEvent(type, d = {}) {
  if (type === 'leave') { streak = 0; save(); return; }
  const T = S.all;
  if (type === 'shot') T.shots++;
  else if (type === 'hit') { T.hits++; T.dmg += d.dmg || 0; }
  else if (type === 'kill') { T.kills++; if (d.head) T.heads++; T.by[d.w] = (T.by[d.w] || 0) + 1; }
  else if (type === 'death') T.deaths++;
  else if (type === 'taken') T.taken += d.dmg || 0;
  else if (type === 'round') { T.rounds++; if (d.win) T.wins++; T.bestRound = Math.max(T.bestRound, d.kills || 0); }
  else if (type === 'tick') T.secs += d.dt;
  if (type === 'kill') T.best = Math.max(T.best, ++streak);
  if (type === 'death') streak = 0;
  dirty = true; if (type === 'tick') { if ((saveT -= d.dt) <= 0) { saveT = 10; save(); } } else if (type === 'round' || type === 'death') save();
}
const pct = (a, b) => (b ? Math.round(100 * a / b) + ' %' : '—');
const plural = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b > 1 && b < 5 ? few : b === 1 ? one : many; };
const dur = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? h + ' ч ' + m + ' мин' : m ? m + ' мин ' + (s % 60) + ' с' : s + ' с'; };
const num = n => Math.round(n).toLocaleString('ru-RU');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
// a tile: the label, the big number and a quiet line under it; meter (0..1) draws a thin bar instead of the line
function tile(label, value, sub, meter) {
  const t = el('div', 'st-tile'); t.append(el('small', '', label), el('b', '', value));
  if (meter != null) { const m = el('i', 'st-meter'), f = el('i'); f.style.width = Math.round(100 * Math.min(1, meter)) + '%'; m.append(f); t.append(m); }
  else if (sub) t.append(el('span', '', sub));
  return t;
}
function grid(cls, tiles) { const g = el('div', cls); g.append(...tiles); return g; }
// the window: four big numbers on top, then the fight, the damage, the rounds and the kills by weapon
function render() {
  const T = S.all, body = $('mpStatsBody'); body.textContent = '';
  const kd = T.deaths ? (T.kills / T.deaths).toFixed(2) : T.kills ? '∞' : '—';
  const fav = Object.entries(T.by).sort((a, b) => b[1] - a[1])[0];
  body.append(grid('st-hero', [
    tile('Убийства', num(T.kills), T.kills ? pct(T.heads, T.kills) + ' в голову' : 'пока ни одного'),
    tile('Убийств на смерть', kd, num(T.kills) + ' / ' + num(T.deaths)),
    tile('Точность', pct(T.hits, T.shots), null, T.shots ? T.hits / T.shots : 0),
    tile('В игре', T.secs >= 3600 ? Math.floor(T.secs / 3600) + ' ч' : dur(T.secs), (T.secs >= 3600 ? Math.floor(T.secs % 3600 / 60) + ' мин · ' : '') + num(T.rounds) + ' ' + plural(T.rounds, 'раунд', 'раунда', 'раундов'))]));
  body.append(el('h3', '', 'Бой'), grid('st-grid', [
    tile('Смертей', num(T.deaths)), tile('Выстрелов', num(T.shots), num(T.hits) + ' в цель'),
    tile('Лучшая серия', num(T.best), 'убийств без смерти'), tile('Любимое оружие', fav ? WEAPON_NAMES[fav[0]] || '?' : '—', fav ? num(fav[1]) + ' ' + plural(fav[1], 'убийство', 'убийства', 'убийств') : '')]));
  // the damage: given against taken on one split bar
  const dm = el('div', 'st-dmg'), all = T.dmg + T.taken, bar = el('i', 'st-split'), give = el('i');
  give.style.width = (all ? Math.round(100 * T.dmg / all) : 50) + '%'; bar.append(give);
  const side = (cls, label, v) => { const d = el('div', cls); d.append(el('small', '', label), el('b', '', num(v))); return d; };
  dm.append(side('give', 'Нанесено', T.dmg), bar, side('take', 'Получено', T.taken));
  body.append(el('h3', '', 'Урон'), dm);
  body.append(el('h3', '', 'Раунды'), grid('st-grid st-grid3', [
    tile('Сыграно', num(T.rounds)), tile('Побед', num(T.wins), T.rounds ? pct(T.wins, T.rounds) + ' раундов' : ''),
    tile('Лучший раунд', num(T.bestRound), plural(T.bestRound, 'убийство', 'убийства', 'убийств'))]));
  // the kills by weapon, the most used first; the weapons never used stay dim at the end
  const w = el('div', 'st-weapons'), max = Math.max(1, ...Object.values(T.by));
  const order = Object.entries(WEAPON_NAMES).map(([id, name]) => [name, T.by[id] || 0]).sort((a, b) => b[1] - a[1]);
  for (const [name, n] of order) {
    const r = el('div', 'st-w' + (n ? '' : ' none')), track = el('i', 'st-track'), f = el('i');
    f.style.width = Math.round(100 * n / max) + '%'; track.append(f); r.append(el('span', '', name), track, el('b', '', num(n))); w.append(r);
  }
  body.append(el('h3', '', 'Убийства по оружию'), w);
  body.append(el('div', 'st-since', 'Считается с ' + new Date(S.since).toLocaleDateString('ru') + ' на этом устройстве.'));
}
let armed = false;
function openStats() { if (document.pointerLockElement) document.exitPointerLock(); save(); armed = false; $('mpStatsReset').textContent = 'Сбросить статистику'; render(); $('mpStats').hidden = false; }
function closeStats() { $('mpStats').hidden = true; }
$('mpStatsClose').onclick = closeStats; $('mpStats').addEventListener('click', e => { if (e.target === $('mpStats')) closeStats(); });
$('mpStatsReset').onclick = () => { if (!armed) { armed = true; $('mpStatsReset').textContent = 'Нажмите ещё раз: всё будет стёрто'; return; } S = { all: zero(), since: Date.now() }; streak = 0; dirty = true; save(); armed = false; $('mpStatsReset').textContent = 'Сбросить статистику'; render(); };
$('bStats').onclick = openStats; $('bStatsStart').onclick = openStats;
window.addEventListener('keydown', e => { if (e.code === 'Escape' && !$('mpStats').hidden) { closeStats(); e.stopImmediatePropagation(); } }, true);
const statsOf = () => S;
export { closeStats, openStats, statEvent, statsOf };

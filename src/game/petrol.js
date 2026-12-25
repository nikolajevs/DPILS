/* ---------- the petrol of the cars on the page (server/petrol.mjs): the gauge, the pump, the map ----------
   The gauge stands in the speedometer: a pump, a bar, the litres; under PETROL.low it blinks and the hint names the nearest
   filling station with the way to it. The page burns the petrol of the car it drives (driveStep) and tells the server
   every few seconds; by a pump the server fills the tank and tells the litres back. */
import { CAR_SPEC } from '../../server/vehicles.mjs';
import { PETROL, fuelStops, nearestStop, pumpAt } from '../../server/petrol.mjs';

const gauge = document.createElement('span'); gauge.className = 'car-fuel';
gauge.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14V3a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 10 3v11zM4 3.5v3h4v-3zM10 8h1a1 1 0 0 1 1 1v2.6a1.2 1.2 0 0 0 2.4 0V5.6L12.2 3.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/></svg><i><u></u></i><em></em>';
const bar = gauge.querySelector('u'), text = gauge.querySelector('em');
const F = { fill: 0, was: 0, cost: 0, sent: 0, told: null, warn: 0 };
export const dry = c => c.fuel != null && c.fuel <= 0;
export const share = c => c.fuel == null ? 1 : c.fuel / CAR_SPEC[c.kind].tank;

// the driver's page tells the server what is left: every three seconds on the move, at once when it runs dry or he gets out (now)
export function tellFuel(c, send, now, at = false) {
  if (c.fuel == null || now - F.fill < 600) return;
  const l = +c.fuel.toFixed(2); if (l === F.told || !(at || (l === 0 && F.told !== 0) || now - F.sent > 3000)) return;
  F.sent = now; F.told = l; send({ t: 'gas', l });
}
// 'gas' of the server: the litres in the car c now; by the pump: cost — of this filling so far (Ls), done — it is over
export function fuelMsg(c, m, mine, now) {
  c.fuel = +m.l; if (!mine) return;
  if (m.cost == null) return;
  F.fill = m.done ? 0 : now; F.told = c.fuel; F.cost = m.cost; F.was = m.done ? now : 0;
}
export const filling = now => now - F.fill < 600;
const DIRS = ['на север', 'на северо-восток', 'на восток', 'на юго-восток', 'на юг', 'на юго-запад', 'на запад', 'на северо-запад'];
const wayTo = c => {
  const s = nearestStop(c.x, c.z); if (!s) return '';
  const k = Math.round(Math.atan2(s.x - c.x, -(s.z - c.z)) / (Math.PI / 4)) & 7;
  return s.name + ', ' + (s.d < 1000 ? Math.round(s.d / 10) * 10 + ' м' : (s.d / 1000).toFixed(1).replace('.', ',') + ' км') + ' ' + DIRS[k];
};
// the gauge of the driven car for this frame; returns the hint under it (null: nothing to say)
export function gaugeTick(hud, c, now) {
  if (gauge.parentNode !== hud) hud.append(gauge);
  gauge.hidden = c.fuel == null; if (c.fuel == null) return null;
  const T = CAR_SPEC[c.kind].tank, k = share(c), n = Math.ceil(c.fuel) + ' л', fill = filling(now), low = k < PETROL.low;
  if (text.textContent !== n) { text.textContent = n; bar.style.transform = 'scaleX(' + k.toFixed(3) + ')'; }
  gauge.classList.toggle('low', low && !fill); gauge.classList.toggle('fill', fill);
  if (fill) return 'Заправка: ' + Math.floor(c.fuel) + ' из ' + T + ' л · ' + F.cost + ' Ls';
  if (now - F.was < 2500) return (k > 0.99 ? 'Полный бак' : 'Заправлено') + ' · ' + F.cost + ' Ls';
  if (T - c.fuel > 1 && Math.abs(c.v) < 4 && pumpAt(c)) return Math.abs(c.v) < PETROL.still ? 'Колонка включается…' : 'Остановитесь у колонки — бак заправится';
  if (dry(c)) return 'Бак пуст: машина ползёт на стартере · ' + wayTo(c);
  if (!low) { F.warn = 0; return null; }
  F.warn ||= now; return (now - F.warn) % 45000 < 7000 ? 'Бензин на исходе · ' + wayTo(c) : null;   // said when the lamp comes on and again now and then
}
/* the filling stations on the maps (STATE.mapOverlay of mp.js): on the full map always, on the minimap at the wheel; the
   nearest one of a car that runs low stays at the edge */
export function fuelMap(ctx, cx, cz, ppm, w, h, c) {
  const full = w > 400; if (!full && !c) return;
  const low = c && share(c) < PETROL.low, near = low ? nearestStop(c.x, c.z) : null, blink = low && performance.now() % 900 < 450;
  for (const s of fuelStops()) {
    let x = w / 2 + (s.x - cx) * ppm, y = h / 2 + (s.z - cz) * ppm; const own = near && s.x === near.x && s.z === near.z;
    if (own && !full) { const dx = x - w / 2, dy = y - h / 2, d = Math.hypot(dx, dy), R = w / 2 - 12; if (d > R) { x = w / 2 + dx / d * R; y = h / 2 + dy / d * R; } }
    if (x < 6 || y < 6 || x > w - 6 || y > h - 6) continue;
    ctx.fillStyle = own && blink ? '#ffb347' : '#1f6f4a'; ctx.strokeStyle = 'rgba(255, 255, 255, .9)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x - 6, y - 6, 12, 12, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(x - 3.2, y - 3.5, 4.4, 7); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(x + 1.2, y + 0.5); ctx.lineTo(x + 3, y + 0.5); ctx.lineTo(x + 3, y - 2.6); ctx.stroke();
    ctx.fillStyle = '#1f6f4a'; ctx.fillRect(x - 2.3, y - 2.6, 2.6, 2);
  }
}

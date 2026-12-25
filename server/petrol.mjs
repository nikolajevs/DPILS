/* ---------- the petrol: the tank, what the engine burns, the pumps ----------
   Shared by the page and the server. The tank of a car is its real one (CAR_SPEC.tank, litres). The engine burns by the
   work it does (driveStep of vehicles.mjs): litres per kilowatt-hour of a petrol engine, six times over (HASTE):
   the city's day goes by twelve times faster than a real one, and at the real rate nobody would see a tank empty. Flat out a full
   tank is gone in 5–20 minutes (15–40 km), in the town's traffic in half an hour to an hour and a half.
   The driver's page counts the petrol as it drives and tells the server ('gas'), which keeps it with the car (c.fuel):
   whoever takes the wheel next drives on what is left. The server fills the tank: the car stands by a pump of one of
   the filling stations (src/landmarks/fuel-plan.mjs) with its driver at the wheel. */
import { CAR_SPEC, bodyBox, toLocal } from './vehicles.mjs';
import { stations } from '../src/landmarks/fuel-plan.mjs';

export const PETROL = {
  start: 0.6, spare: 0.2,   // how full a car comes from the garage the first time, and at least every time after
  flow: 3, price: 0.5,      // litres a second from the pump, Ls a litre
  low: 0.12,                // the lamp of the gauge
  reach: 1.7, still: 0.4,   // how far the hose goes from the pump to the body (m); the car stands: slower than this (m/s)
};
const NAME = { ck: 'Circle K', neste: 'Neste', intergaz: 'Intergaz', ingrida: 'Ingrīda', kool: 'Kool', viada: 'Viada', virsi: 'Virši', lpg: 'Propāns', plain: 'АЗС' };
let LIST = null;
// the stations: { name, x, z — the middle of the canopy, pumps: [[x, z]] }
export function fuelStops() {
  return LIST ??= stations().map(st => {
    const r = st.canopy.ring, n = r.length / 2; let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i] / n; z += r[i + 1] / n; }
    return { name: NAME[st.S.b] || 'АЗС', x, z, pumps: st.islands.flatMap(i => i.items.filter(o => o.k === 'pump').map(o => [o.cx, o.cz])) };
  });
}
// the station whose pump the hose reaches the car from; null — none
export function pumpAt(c) {
  const S = CAR_SPEC[c.kind], B = bodyBox(c);
  for (const st of fuelStops()) {
    if (Math.abs(st.x - c.x) > 40 || Math.abs(st.z - c.z) > 40) continue;
    for (const [x, z] of st.pumps) {
      const [lx, lz] = toLocal(c, x, z), dx = Math.max(S.x0 - lx, 0, lx - S.x1), dz = Math.max(0, Math.abs(lz - B.off) - B.hw);
      if (Math.hypot(dx, dz) < PETROL.reach) return st;
    }
  }
  return null;
}
export function nearestStop(x, z) {
  let best = null, bd = Infinity; for (const st of fuelStops()) { const d = Math.hypot(st.x - x, st.z - z); if (d < bd) { bd = d; best = st; } }
  return best && { ...best, d: bd };
}

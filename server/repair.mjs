/* ---------- the car services: where the cars are mended, how fast and for how much ----------
   Shared by the page and the server. The services are real ones of Daugavpils (src/landmarks/service-plan.mjs): a car driven
   into a bay — or, as after hours, up to its gate — and stopped there with its driver at the wheel is mended part by part, the
   engine shut off (game.mjs repairStep). Each part costs its share of the full price by how far it was worn; the driver
   pays when the work ends or when he drives off, for what is done, with what he has: nobody is left with a broken car for
   his last coins, as by the pumps (server/petrol.mjs). */
import { CAR_SPEC } from './vehicles.mjs';
import { ENGINE, RADIATOR, STEERING, BRAKES, TANK, TYRE } from './breakdown.mjs';
import { serviceBays } from '../src/landmarks/service-plan.mjs';

export const BODY = 9;   // the body itself after the nine parts of c.wear: the dents and the glass (c.dmg)
export const REPAIR = {
  still: 0.4, wait: 700,   // the car stands: slower than this (m/s); the gate shuts and the tools come out first (ms)
  order: [TYRE, TYRE + 1, TYRE + 2, TYRE + 3, RADIATOR, ENGINE, STEERING, BRAKES, TANK, BODY],
  // of a part worn right through: the seconds of work and the price, Ls
  time: { [ENGINE]: 5, [RADIATOR]: 2.5, [STEERING]: 2.5, [BRAKES]: 2, [TANK]: 2, [BODY]: 5 }, tyreTime: 1.2,
  price: { [ENGINE]: 90, [RADIATOR]: 35, [STEERING]: 40, [BRAKES]: 30, [TANK]: 25, [BODY]: 70 }, tyrePrice: 12,
};
export const jobTime = i => REPAIR.time[i] ?? REPAIR.tyreTime;
export const jobPrice = i => REPAIR.price[i] ?? REPAIR.tyrePrice;
export const wearOf = (c, i) => (i === BODY ? c.dmg || 0 : Math.abs(c.wear?.[i] || 0));
// the next thing to mend, −1: nothing. The dents of a body with hardly any damage are still beaten out
export const nextJob = c => REPAIR.order.find(i => wearOf(c, i) > (i === BODY ? 0.001 : 0.004)) ?? (c.dents?.length ? BODY : -1);
// what the whole repair costs and how long it takes: { cost, s }
export function estimate(c) { let cost = 0, s = 0; for (const i of REPAIR.order) { cost += wearOf(c, i) * jobPrice(i); s += wearOf(c, i) * jobTime(i); } return { cost: Math.round(cost), s }; }

let LIST = null;
// the services: { name, addr, x, z — the middle of the gates, bays: [{ x, z, ux, uz — along the bay, hl, hw }] }
export function serviceStops() {
  return LIST ??= serviceBays().map(s => ({ ...s, x: s.bays.reduce((a, b) => a + b.x, 0) / s.bays.length, z: s.bays.reduce((a, b) => a + b.z, 0) / s.bays.length }));
}
// the service in whose bay (or before whose gate) the middle of the car stands; null: none
export function serviceAt(c) {
  const S = CAR_SPEC[c.kind], [mx, mz] = [(S.x0 + S.x1) / 2, 0], fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), x = c.x + fx * mx - mz * fz, z = c.z + fz * mx + mz * fx;
  for (const s of serviceStops()) {
    if (Math.abs(s.x - x) > 90 || Math.abs(s.z - z) > 90) continue;
    for (const b of s.bays) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx * b.ux + dz * b.uz) < b.hl && Math.abs(-dx * b.uz + dz * b.ux) < b.hw && Math.abs(c.y - (b.y ?? c.y)) < 3) return s; }
  }
  return null;
}
export function nearestService(x, z) {
  let best = null, bd = Infinity; for (const s of serviceStops()) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } }
  return best && { ...best, d: bd };
}

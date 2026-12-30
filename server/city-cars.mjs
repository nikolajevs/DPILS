/* ---------- the cars of the city ----------
   Besides the cars the players bring from their garages, plain ones stand about the city, open to all: in the car parks, the
   yards, by the private houses. Their places are server/city-cars.json, found in the built city by tools/city-cars.mjs:
   [the kind (KINDS), x, y, z, yaw, pitch, roll]. In the game they are cars as all the others (game.mjs cars) with no
   owner: their ids start at CITY_ID (vehicles.mjs), nobody takes them along when he leaves.
   Only the plain kinds: the BMWs and the rally cars are the garage's own, bought for coins.
   A car somebody has driven off, broken or drowned goes back to its place whole, when it has stood AWAY_MS with nobody in it and
   no player is near enough to see it go or come (SEEN). At the start of a match all of them do. */
import fs from 'node:fs';
import { CAR_SPEC, CITY_ID, newRiders, occupied } from './vehicles.mjs';

export const KINDS = ['car_vaz2107', 'car_gaz24', 'car_uaz469', 'car_outlander', 'car_niva', 'car_niva1600'];
export const CITY = { awayMs: 240000, sunkMs: 45000, seen: 90, moved: 3, fuel: [0.35, 0.8], dry: 0.15, stepMs: 5000 };
let PLACES = null;
export const cityPlaces = () => PLACES ??= JSON.parse(fs.readFileSync(new URL('./city-cars.json', import.meta.url), 'utf8')).map(([k, x, y, z, yaw, pitch, roll]) => ({ kind: KINDS[k], x, y, z, yaw, pitch, roll }));

/* cars: the cars of the game, say(c): tells everybody of a car as it is now, drowned(c): it lies under the water */
export function createCityCars({ cars, players, now, say, drowned, places = cityPlaces() }) {
  const idle = new Map();   // the car → since when it has stood away from its place, broken or dry
  const parked = p => ({ ...p, v: 0, vl: 0, r: 0, by: 0, steer: 0, wy: null, wear: null, wearNew: false, dmg: 0, dents: [], fuel: CAR_SPEC[p.kind].tank * (CITY.fuel[0] + Math.random() * (CITY.fuel[1] - CITY.fuel[0])) });
  const home = (c, p) => { c.path?.clear(); idle.delete(c.id); Object.assign(c, parked(p)); };
  places.forEach((p, i) => cars.set(CITY_ID + i, { id: CITY_ID + i, driver: 0, riders: newRiders(p.kind), ...parked(p) }));
  const seen = (x, z) => { for (const q of players.values()) if (!q.bot && q.joined && Math.hypot(q.x - x, q.z - z) < CITY.seen) return true; return false; };
  const free = (p, c) => { for (const o of cars.values()) if (o !== c && Math.abs(o.x - p.x) < 6 && Math.abs(o.z - p.z) < 6 && Math.hypot(o.x - p.x, o.z - p.z) < 5.5) return false; return true; };
  const held = c => occupied(c) || c.by || c.fill || c.fix;
  const astray = (c, p) => Math.hypot(c.x - p.x, c.z - p.z) > CITY.moved || Math.abs(c.roll || 0) > 0.6 || c.dmg > 0 || !!c.wear || c.fuel < CAR_SPEC[c.kind].tank * CITY.dry;
  return {
    // every few seconds
    step() {
      const t = now();
      places.forEach((p, i) => {
        const c = cars.get(CITY_ID + i); if (held(c) || !astray(c, p)) { idle.delete(c.id); return; }
        const since = idle.get(c.id); if (since === undefined) { idle.set(c.id, t); return; }
        if (t - since < (drowned(c) ? CITY.sunkMs : CITY.awayMs) || seen(c.x, c.z) || seen(p.x, p.z) || !free(p, c)) return;
        home(c, p); say(c);
      });
    },
    // a new match: every car with nobody in it is at its place again
    reset() { places.forEach((p, i) => { const c = cars.get(CITY_ID + i); if (!occupied(c) && (c.by || astray(c, p)) && free(p, c)) { home(c, p); say(c); } }); },
  };
}

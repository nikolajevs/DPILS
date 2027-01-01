/* ---------- the cars of the players: the shapes, the seat, the metal and the drive ----------
   The car of the garage (CARS of combat.mjs, the models/car_*.glb of tools/car.mjs) goes into the fight with its
   owner (p.car, game.mjs): it waits beside him at his spawn, E puts him behind the wheel and takes him out again.
   This module is shared by the server and the page:
   - the shapes of the cars, measured from the models (the extras tools/car.mjs writes into each file): the body
     from the rear bumper to the front one along the car's own x (nose +x), the half-width of the body without the
     mirrors, the roof, the beltline — the metal below it stops a bullet, the glass above lets it through — the hubs,
     the radius of the wheels, the driver's eye (the driver sits on the left, −z) and the passengers' (pass);
   - the frame of a car: yaw as the players' own (the look of yaw 0 goes to −z: forward (−sin, −cos), right
     (cos, −sin)), the base at the ground under the middle of the wheelbase;
   - the bullet stopped by the metal (bodyRay), the body that pushes a walker out (pushOut), the body met by a walker
     (inBody) — the server and the page judge the same box;
   - the drive itself (driveStep): a car on four wheels that the page runs for the one at the wheel — the
     engine and the brakes, the steering, the ground under each wheel (the walk's own ground:
     sidewalks, bridge decks, ramparts), a kerb climbed and a wall stopped, the flight off a ledge. Each wheel
     pulls along and across its own patch; the axle forces of the bicycle model stay the mean of those pulls,
     and each patch's own slip adds the left-right yaw. The server does not run the driven car: it checks the
     speed the driver reports, tells both when two driven cars meet, and judges the run-over and the bullets against it.
     A car whose driver has left it on the move is taken to its stop by his page the same way.
   The numbers are near the real cars' (a game's quick ones made every car a toy: a "семёрка" to 100 km/h in 7.8 s, round
   a bend at 1.3 g, on its full lock in 0.15 s): the "семёрка" light and lazy, the Volga long, heavy and soft, the
   UAZ slower on the asphalt but the one that keeps its speed on the grass and climbs a high kerb, the
   three BMW (two M5, an M3) the quickest of all on the asphalt and the worst off it, the two rally cars (the Quattro, the Impreza) sure of
   foot on both, the quad bike small, light and at home where there is no road at all. */
import { TYRE, WEAR, driveWear, heatStep } from './breakdown.mjs';

/* the drive (driveStep below): drive — the driven axle ('rwd': the rear, the "семёрка" and the Volga drift; '4wd': the
   UAZ pulls with both and keeps its line), cg — the share of the wheelbase from the front axle to the centre of mass
   (a front engine: more weight on the front wheels), hcg — its height (the load the braking throws onto the front
   wheels and the gas onto the rear), mu / muOff — the grip of the tyres on the asphalt and off it, gears / fin — the
   gearbox and the final drive, rg — the rear tyres' grip over the front ones', idle / red — the engine's revs, accel — the pull in the first gear at the torque's peak
   (m/s²), maxV — the top speed in the top gear (the drag of the air is set to stop it there), brake — the pedal's
   deceleration, brakeBias — its front axle share, abs — independent pressure relief above crawling speed,
   rev — the top speed backwards, steer — the full lock of the front wheels (rad), lock — their lock in
   a slide (the countersteer: a drift car's, more than the road's), beta — the slide's angle past which the tail is
   held back (rad), roll / rollOff —
   the rolling drag on the road and off it (offK: more of it the faster the car goes on the grass), step — the kerb the wheels climb,
   shift — how long the driver takes to change up, with no pull (s), hand — how fast his hands turn the wheel to the
   full lock (1/s), damp — the shock absorbers against a sporting car's (1): the Volga floats, the M5 does not,
   arb — the anti-roll bars, a share of the springs' own hold against the roll (the Volga leans in a bend, the M3 hardly),
   fly — how fast the engine let off the wheels takes up revs (rpm a second: a heavy flywheel or a light one), slack — the
   give of the driveline (1: the UAZ's long shafts jerk the car as the gas goes on and off, 0: none),
   turbo — the share of the pull that comes from the turbocharger and the seconds it takes to spin up,
   droop / bump — wheel travel below / above its loaded ride height (m), cam — the chase camera's distance,
   lsd / pre / vlock — the differential of the driven axle: the share of the drive torque its friction can move from the
   wheel that slips to the one that grips, the torque it moves with no drive at all (m/s² per kilogram of the car) and
   the torque it adds per m/s of the slip between them (a speed-sensing lock). mass — the kerb weight (kg): two cars
   that meet share the knock by it (carImpulse). tank — the petrol it holds (litres; server/petrol.mjs). The bevel gears of an open differential
   rub a little (lsd 0.1: the wheel on the grass still spins alone); the BMWs have a limited-slip one.
   seat — the driver's eyes, pass — the passengers' (seats 1, 2, …): as many as the model has seats, the one beside the
   driver, then the rear ones by the left door, by the right one and in the middle; the rally cars have a cage and spare
   wheels instead of a rear seat, the quad (saddle: people sit astride, in the open, over its roof line h) takes one
   behind the driver. camUp — how high over h the chase camera's own middle is (CAM.up of src/game/vehicles.js): over the heads of a quad's riders */
// how the two «Нивы» drive: the worn VAZ-2121 and the well-kept 1600 are one car
const NIVA = { droop: 0.17, bump: 0.2, brakeBias: 0.63, abs: false, drive: '4wd', lsd: 0.1, pre: 0, vlock: 1, rg: 1.12, cg: 0.43, hcg: 0.64, mu: 0.76, muOff: 0.65, gears: [3.24, 1.99, 1.29, 1.0], fin: 5.3, idle: 850, red: 5800,
  accel: 4.6, maxV: 36, brake: 7.1, rev: 8, shift: 0.5, hand: 2.6, arb: 0.05, fly: 5000, slack: 0.9, damp: 0.72, steer: 0.62, lock: 0.75, beta: 0.8, roll: 0.17, rollOff: 0.4, offK: 0.014, step: 0.44, cam: 7 };
export const CAR_SPEC = {
  car_vaz2107: { mass: 1030, tank: 39, x0: -2.28, x1: 1.857, hw: 0.81, h: 1.41, belt: 0.95, clear: 0.2, wb: 2.424, track: 1.39, wheelR: 0.285, seat: [-0.18, 1.1, -0.33], pass: [[-0.18, 1.1, 0.33], [-0.95, 1.08, -0.36], [-0.95, 1.08, 0.36], [-0.95, 1.08, 0]],
    droop: 0.125, bump: 0.16, brakeBias: 0.64, abs: false, drive: 'rwd', lsd: 0.1, pre: 0, vlock: 0, rg: 1.07, cg: 0.45, hcg: 0.52, mu: 0.8, muOff: 0.5, gears: [3.67, 2.1, 1.36, 1.0], fin: 4.1, idle: 850, red: 6200,
    accel: 5.0, maxV: 41, brake: 7.6, rev: 8, shift: 0.45, hand: 2.8, arb: 0.1, fly: 5500, slack: 0.8, damp: 0.72, steer: 0.62, lock: 0.8, beta: 0.9, roll: 0.15, rollOff: 0.72, offK: 0.07, step: 0.32, cam: 7.3 },
  car_gaz24: { mass: 1420, tank: 55, x0: -2.609, x1: 2.188, hw: 0.94, h: 1.51, belt: 1.0, clear: 0.2, wb: 2.8, track: 1.48, wheelR: 0.33, seat: [-0.2, 1.18, -0.42], pass: [[-0.2, 1.18, 0.42], [-1.02, 1.16, -0.42], [-1.02, 1.16, 0.42], [-1.02, 1.16, 0]],
    droop: 0.14, bump: 0.17, brakeBias: 0.64, abs: false, drive: 'rwd', lsd: 0.1, pre: 0, vlock: 0, rg: 1.07, cg: 0.47, hcg: 0.56, mu: 0.76, muOff: 0.48, gears: [3.5, 2.26, 1.45, 1.0], fin: 4.1, idle: 750, red: 5000,
    accel: 5.2, maxV: 40, brake: 7.0, rev: 8, shift: 0.55, hand: 2.3, arb: 0, fly: 4200, slack: 0.9, damp: 0.62, steer: 0.56, lock: 0.75, beta: 0.85, roll: 0.15, rollOff: 0.7, offK: 0.08, step: 0.32, cam: 8 },
  car_uaz469: { mass: 1540, tank: 78, x0: -2.177, x1: 1.845, hw: 0.89, h: 1.93, belt: 1.18, clear: 0.32, wb: 2.38, track: 1.498, wheelR: 0.371, seat: [-0.3, 1.5, -0.42], pass: [[-0.3, 1.5, 0.36], [-1.05, 1.5, -0.48], [-1.05, 1.5, 0.47], [-1.05, 1.5, 0]],
    droop: 0.19, bump: 0.23, brakeBias: 0.62, abs: false, drive: '4wd', lsd: 0.1, pre: 0, vlock: 0, rg: 1.15, cg: 0.46, hcg: 0.78, mu: 0.72, muOff: 0.64, gears: [4.12, 2.64, 1.58, 1.0], fin: 5.13, idle: 750, red: 4500,
    accel: 5.7, maxV: 31, brake: 6.8, rev: 7, shift: 0.6, hand: 2.4, arb: 0, fly: 4000, slack: 1, damp: 0.7, steer: 0.6, lock: 0.7, beta: 0.7, roll: 0.18, rollOff: 0.35, offK: 0.012, step: 0.48, cam: 7.8 },
  // the «Нива»: a «Жигули» on tall wheels, short and stiff, all four driven for good (the centre differential locked): slower
  // than the VAZ on the road, at home off it like the UAZ and quicker there
  car_niva: { mass: 1150, tank: 42, x0: -1.939, x1: 1.772, hw: 0.84, h: 1.589, belt: 1.06, clear: 0.26, wb: 2.2, track: 1.406, wheelR: 0.359, seat: [-0.25, 1.27, -0.394], pass: [[-0.25, 1.27, 0.394], [-1.03, 1.28, -0.36], [-1.03, 1.28, 0.36], [-1.03, 1.28, 0]],
    ...NIVA },
  car_niva1600: { mass: 1150, tank: 42, x0: -1.921, x1: 1.741, hw: 0.84, h: 1.611, belt: 1.09, clear: 0.29, wb: 2.2, track: 1.427, wheelR: 0.364, seat: [-0.25, 1.3, -0.385], pass: [[-0.25, 1.3, 0.385], [-1.02, 1.3, -0.36], [-1.02, 1.3, 0.36], [-1.02, 1.3, 0]],
    ...NIVA },
  // the two BMW M5: the weight split half and half, wide tyres that grip, the E39's six-speed box and V8, the E60's
  // seven-speed SMG and V10 revving to 8250; the quickest of the garage, the E60 a little more than the E39. The E39's
  // limited-slip differential locks 25 %, the E60's M Variable Differential Lock more, and harder the more one wheel slips
  car_e39: { mass: 1720, tank: 70, x0: -2.497, x1: 2.265, hw: 0.9, h: 1.43, belt: 0.98, clear: 0.15, wb: 2.83, track: 1.506, wheelR: 0.333, seat: [-0.2, 1.12, -0.38], pass: [[-0.2, 1.12, 0.38], [-1.05, 1.12, -0.38], [-1.05, 1.12, 0.38], [-1.05, 1.12, 0]],
    droop: 0.095, bump: 0.14, brakeBias: 0.64, abs: true, drive: 'rwd', lsd: 0.25, pre: 0.3, vlock: 0, rg: 1.07, cg: 0.5, hcg: 0.5, mu: 1.07, muOff: 0.5, gears: [4.23, 2.53, 1.67, 1.23, 1.0, 0.83], fin: 3.15, idle: 750, red: 7000,
    accel: 10.8, maxV: 52, brake: 10.8, rev: 8, shift: 0.3, hand: 3.6, arb: 0.45, fly: 7500, slack: 0.35, damp: 1, steer: 0.58, lock: 0.85, beta: 0.95, roll: 0.15, rollOff: 0.75, offK: 0.075, step: 0.3, cam: 7.9 },
  car_e60: { mass: 1830, tank: 70, x0: -2.525, x1: 2.288, hw: 0.92, h: 1.45, belt: 0.98, clear: 0.14, wb: 2.888, track: 1.601, wheelR: 0.33, seat: [-0.2, 1.13, -0.37], pass: [[-0.2, 1.13, 0.37], [-1.03, 1.13, -0.38], [-1.03, 1.13, 0.38], [-1.03, 1.13, 0]],
    droop: 0.09, bump: 0.14, brakeBias: 0.65, abs: true, drive: 'rwd', lsd: 0.45, pre: 0.3, vlock: 3, rg: 1.07, cg: 0.5, hcg: 0.5, mu: 1.1, muOff: 0.5, gears: [3.985, 2.652, 1.806, 1.392, 1.159, 1.0, 0.833], fin: 3.62, idle: 800, red: 8250,
    accel: 11.4, maxV: 55, brake: 11.2, rev: 8, shift: 0.12, hand: 3.8, arb: 0.5, fly: 12000, slack: 0.25, damp: 1.05, steer: 0.57, lock: 0.9, beta: 1.0, roll: 0.15, rollOff: 0.75, offK: 0.075, step: 0.3, cam: 8 },
  // the M3 E92: 4.0 l V8 to 8400 rpm in a coupe lighter than either M5, a six-speed manual changed by hand, a differential
  // like the E60's; low on its springs, a wing and wide tyres: the best grip of the garage on the asphalt. Four seats
  car_m3: { mass: 1655, tank: 63, x0: -2.423, x1: 2.217, hw: 0.9, h: 1.371, belt: 0.92, clear: 0.13, wb: 2.761, track: 1.532, wheelR: 0.31, seat: [-0.24, 1.08, -0.36], pass: [[-0.24, 1.08, 0.36], [-1.04, 1.06, -0.34], [-1.04, 1.06, 0.34]],
    droop: 0.085, bump: 0.13, brakeBias: 0.65, abs: true, drive: 'rwd', lsd: 0.45, pre: 0.3, vlock: 3, rg: 1.07, cg: 0.5, hcg: 0.47, mu: 1.13, muOff: 0.48, gears: [4.055, 2.396, 1.582, 1.192, 1.0, 0.872], fin: 3.846, idle: 800, red: 8400,
    accel: 13.2, maxV: 54, brake: 11.4, rev: 8, shift: 0.24, hand: 4, arb: 0.6, fly: 11000, slack: 0.2, damp: 1.1, steer: 0.58, lock: 0.9, beta: 1.0, roll: 0.15, rollOff: 0.78, offK: 0.08, step: 0.29, cam: 7.7 },
  // the two rally cars: all four wheels pull, long springs and knobbly tyres. The Quattro of 1981 with its five cylinders
  // and a heavy nose runs wide sooner; the Impreza WRC with the low flat four is lighter on its feet and quicker
  car_quattro: { mass: 1290, tank: 90, x0: -2.219, x1: 2.203, hw: 0.84, h: 1.314, belt: 0.9, clear: 0.2, wb: 2.524, track: 1.386, wheelR: 0.317, seat: [-0.1, 1.11, -0.33], pass: [[-0.1, 1.11, 0.33]],
    droop: 0.13, bump: 0.17, brakeBias: 0.64, abs: false, drive: '4wd', lsd: 0.3, pre: 0.2, vlock: 1, rg: 1.12, cg: 0.45, hcg: 0.5, mu: 0.95, muOff: 0.66, gears: [3.6, 2.125, 1.458, 1.071, 0.857], fin: 4.5, idle: 900, red: 6800,
    accel: 10.2, maxV: 47, brake: 9, rev: 8, shift: 0.28, hand: 3.5, arb: 0.2, fly: 6500, slack: 0.5, turbo: [0.42, 0.55], damp: 0.9, steer: 0.6, lock: 0.85, beta: 0.95, roll: 0.15, rollOff: 0.55, offK: 0.035, step: 0.36, cam: 7.6 },
  car_impreza: { mass: 1230, tank: 75, x0: -2.132, x1: 2.144, hw: 0.89, h: 1.389, belt: 0.93, clear: 0.2, wb: 2.52, track: 1.6, wheelR: 0.335, seat: [-0.17, 1.15, -0.39], pass: [[-0.17, 1.15, 0.39]],
    droop: 0.13, bump: 0.17, brakeBias: 0.63, abs: false, drive: '4wd', lsd: 0.4, pre: 0.3, vlock: 2, rg: 1.1, cg: 0.47, hcg: 0.48, mu: 1.1, muOff: 0.68, gears: [3.166, 1.882, 1.296, 0.972, 0.78], fin: 4.8, idle: 900, red: 7400,
    accel: 14, maxV: 50, brake: 11.1, rev: 8, shift: 0.12, hand: 4.2, arb: 0.45, fly: 10000, slack: 0.2, turbo: [0.25, 0.16], damp: 1, steer: 0.6, lock: 0.9, beta: 1.0, roll: 0.15, rollOff: 0.55, offK: 0.035, step: 0.36, cam: 7.6 },
  // the quad bike: a V-twin of 0.8 l under a third of a ton, balloon tyres that do not mind the ground
  car_outlander: { mass: 330, tank: 20, x0: -1.096, x1: 1.096, hw: 0.57, h: 1.12, belt: 0.88, clear: 0.3, wb: 1.3, track: 0.943, wheelR: 0.331, saddle: true, seat: [-0.02, 1.6, 0], pass: [[-0.5, 1.66, 0]],
    droop: 0.15, bump: 0.19, brakeBias: 0.58, abs: false, drive: '4wd', lsd: 0.3, pre: 0.2, vlock: 1, rg: 1.05, cg: 0.48, hcg: 0.42, mu: 0.78, muOff: 0.68, gears: [2.7, 1.85, 1.35, 1.02, 0.8], fin: 9.6, idle: 1100, red: 7800,
    accel: 13.5, maxV: 31, brake: 7.5, rev: 6, shift: 0.06, hand: 4, arb: 0, fly: 9000, slack: 0.5, damp: 0.9, steer: 0.62, lock: 0.75, beta: 0.8, roll: 0.18, rollOff: 0.3, offK: 0.012, step: 0.46, cam: 5.6, camUp: 0.65 },
};
export const CAR_KINDS = Object.keys(CAR_SPEC);
export const isCarKind = k => Object.prototype.hasOwnProperty.call(CAR_SPEC, k);
export const CITY_ID = 1e6;   // the ids of the cars of the city start here (server/city-cars.mjs); the others have their owners'
export const ENTER_R = 4.5;   // how near the driver's door a player must stand to get in (m, from the middle of the car)
// At a stacked crossing the door, the player and other vehicles may share x,z on different floors.
export function nearDoor(c, x, feet, z, margin = 0) {
  return Math.abs(c.y - feet) <= 2.5 && Math.hypot(c.x - x, c.z - z) <= ENTER_R + margin;
}
export function carsOverlapY(a, b) {
  const A = bodyBox(a), B = bodyBox(b);
  return a.y + A.hi > b.y + B.lo && b.y + B.hi > a.y + A.lo;
}
export const RUN = { minV: 4, k: 7, max: 200, gapMs: 900 };   // the run-over: from 4 m/s, (v − 3)·7 hp, the same body once in 0.9 s
export const CREW_KG = 80;   // one person in the car: the kerb mass grows by this for each occupied seat

const ax = c => [-Math.sin(c.yaw), -Math.cos(c.yaw), Math.cos(c.yaw), -Math.sin(c.yaw)];   // forward x, z, right x, z
// a point of the car's own frame (lx forward, lz right) on the map
export function toWorld(c, lx, lz) { const [fx, fz, rx, rz] = ax(c); return [c.x + fx * lx + rx * lz, c.z + fz * lx + rz * lz]; }
// a point of the map in the car's own frame
export function toLocal(c, x, z) { const [fx, fz, rx, rz] = ax(c), dx = x - c.x, dz = z - c.z; return [dx * fx + dz * fz, dx * rx + dz * rz]; }
/* the wheel a ray in the car's own frame (carRay) strikes within len metres: hit -1 none, else 0…3 (front left, front right,
   rear left, rear right), at how far */
export function wheelShot(c, { p, v }, len) {
  const S = CAR_SPEC[c.kind], R = S.wheelR; let at = len, hit = -1;
  for (let i = 0; i < 4; i++) {
    const m = [(i < 2 ? 0.5 : -0.5) * S.wb, R, (i % 2 ? 0.5 : -0.5) * S.track], e = [0.9 * R, 0.9 * R, 0.12]; let t0 = 0, t1 = at;
    for (let k = 0; k < 3 && t0 <= t1; k++) {
      if (Math.abs(v[k]) < 1e-9) { if (Math.abs(p[k] - m[k]) > e[k]) t0 = Infinity; continue; }
      const a = (m[k] - e[k] - p[k]) / v[k], b = (m[k] + e[k] - p[k]) / v[k]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    if (t0 <= t1 && t0 < at) { at = t0; hit = i; }
  }
  return { hit, at };
}
/* the point of the body that met a wall, in the car's own frame (lx forward, lz right): the corner or the face of its
   box, not the rounded end of the circle that found the wall (lx — that circle's centre, of radius hw on the car's
   axis; dx, dz — the way from it to the wall on the map). A wall met nose-on touches the middle of the bumper, one met
   at an angle of more than ~15° the corner — the line of the knock passes that far off the centre and turns the car */
export function hitPoint(c, lx, dx, dz) {
  const S = CAR_SPEC[c.kind], [fx, fz, rx, rz] = ax(c), du = dx * fx + dz * fz, dr = dx * rx + dz * rz, d = Math.hypot(du, dr) || 1;
  const s = t => clamp(t / d / 0.25, 0, 1);
  const hi = lx >= S.x1 - S.hw - 1e-6 ? S.x1 : lx, lo = lx <= S.x0 + S.hw + 1e-6 ? S.x0 : lx;
  return [du > 0 ? lx + (hi - lx) * s(du) : lx - (lx - lo) * s(-du), Math.sign(dr) * S.hw * s(Math.abs(dr))];
}
/* two cars met (the page's carCollide): the impulse of two rigid bodies at the point (px, pz on the map) where they touch,
   the normal (nx, nz, unit) pointing from o to c. cv, ov: each one's speed on the map and its turn [vx, vz, r]. Each
   takes its share by its mass and its yaw inertia (a·b of the drive, per kg): a VAZ rammed by a UAZ flies off, the UAZ
   hardly slows. A little bounce and the scrape of the metal along the touch. null: they already part */
export function carImpulse(c, cv, o, ov, px, pz, nx, nz) {
  const A = CAR_SPEC[c.kind], B = CAR_SPEC[o.kind], ma = A.mass, mb = B.mass;
  const ia = ma * A.wb * A.wb * A.cg * (1 - A.cg), ib = mb * B.wb * B.wb * B.cg * (1 - B.cg);
  const ax = px - c.x, az = pz - c.z, bx = px - o.x, bz = pz - o.z;
  const ux = cv[0] + cv[2] * az - ov[0] - ov[2] * bz, uz = cv[1] - cv[2] * ax - ov[1] + ov[2] * bx;   // the touch points apart
  const vn = ux * nx + uz * nz; if (vn > -0.3) return null;
  const tx = -nz, tz = nx, an = az * nx - ax * nz, bn = bz * nx - bx * nz, at = az * tx - ax * tz, bt = bz * tx - bx * tz;
  const jn = -(1 + CAR_E) * vn / (1 / ma + 1 / mb + an * an / ia + bn * bn / ib);
  const jt = clamp(-(ux * tx + uz * tz) / (1 / ma + 1 / mb + at * at / ia + bt * bt / ib), -WALL_MU * jn, WALL_MU * jn);
  const jx = jn * nx + jt * tx, jz = jn * nz + jt * tz;
  return { k: -vn, c: [jx / ma, jz / ma, (jn * an + jt * at) / ia], o: [-jx / mb, -jz / mb, -(jn * bn + jt * bt) / ib] };
}
// an impulse [dvx, dvz, dr] on the map into the car's own speeds; its turn held to KNOCK_R as a wall's knock
export function applyImpulse(c, [dx, dz, dr]) {
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), lx = -Math.cos(c.yaw), lz = Math.sin(c.yaw), r0 = c.r || 0, cap = Math.max(KNOCK_R, Math.abs(r0));
  c.v = (c.v || 0) + dx * fx + dz * fz; c.vl = (c.vl || 0) + dx * lx + dz * lz; c.r = clamp(r0 + dr, -cap, cap);
}
// the car's speed on the map and its turn: [vx, vz, r]
export function carVel(c) {
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), lx = -Math.cos(c.yaw), lz = Math.sin(c.yaw), v = c.v || 0, vl = c.vl || 0;
  return [fx * v + lx * vl, fz * v + lz * vl, c.r || 0];
}
// how many people sit in the car (the driver and the passengers)
export function crewCount(c) {
  if (c.crew != null) return c.crew;
  return (c.driver ? 1 : 0) + (c.riders ? c.riders.filter(Boolean).length : 0);
}
// the laden mass: kerb weight plus the people in it
export function ladenMass(c) {
  const S = CAR_SPEC[c.kind];
  return (S ? S.mass : 1000) + CREW_KG * Math.max(0, crewCount(c));
}
/* a body the car ran over: the car loses the share of its speed a person of BODY_KG takes, along its own way.
   The page of the driver and the server both call it, so the slowdown is the same on both */
export const BODY_KG = 80;
export function hitBody(c, x, z) {
  const S = CAR_SPEC[c.kind]; if (!S) return 0;
  const sp = Math.hypot(c.v || 0, c.vl || 0); if (sp < RUN.minV) return 0;
  const share = BODY_KG / (ladenMass(c) + BODY_KG), k = Math.max(0.55, 1 - share * Math.min(1.4, sp / 12));
  c.v = (c.v || 0) * k; c.vl = (c.vl || 0) * k;
  const [lx, lz] = toLocal(c, x, z);
  c.r = (c.r || 0) + clamp(-lz * sp * share * 0.08, -0.6, 0.6);
  return sp * (1 - k);
}
// the same body is struck once in RUN.gapMs, as the server's run-over
export function hitBodyOnce(c, id, x, z, now) {
  c.hitAt ??= {};
  if (now - (c.hitAt[id] || 0) < RUN.gapMs) return 0;
  const lost = hitBody(c, x, z); if (lost) c.hitAt[id] = now;
  return lost;
}
// two car boxes overlap on the map: a cheap separating test of the two oriented rectangles
export function carsMeet(a, b) {
  if (!carsOverlapY(a, b)) return null;
  const A = CAR_SPEC[a.kind], B = CAR_SPEC[b.kind], Ba = bodyBox(a), Bb = bodyBox(b);
  const [acx, acz] = toWorld(a, (A.x0 + A.x1) / 2, Ba.off), [bcx, bcz] = toWorld(b, (B.x0 + B.x1) / 2, Bb.off);
  const af = [-Math.sin(a.yaw), -Math.cos(a.yaw)], ar = [Math.cos(a.yaw), -Math.sin(a.yaw)];
  const bf = [-Math.sin(b.yaw), -Math.cos(b.yaw)], br = [Math.cos(b.yaw), -Math.sin(b.yaw)];
  const axes = [af, ar, bf, br], halfA = [(A.x1 - A.x0) / 2, Ba.hw], halfB = [(B.x1 - B.x0) / 2, Bb.hw];
  let best = Infinity, nx = 0, nz = 0;
  for (const [ux, uz] of axes) {
    const ra = Math.abs(ux * af[0] + uz * af[1]) * halfA[0] + Math.abs(ux * ar[0] + uz * ar[1]) * halfA[1];
    const rb = Math.abs(ux * bf[0] + uz * bf[1]) * halfB[0] + Math.abs(ux * br[0] + uz * br[1]) * halfB[1];
    const d = (bcx - acx) * ux + (bcz - acz) * uz, gap = ra + rb - Math.abs(d);
    if (gap <= 0) return null;
    if (gap < best) { best = gap; nx = d < 0 ? ux : -ux; nz = d < 0 ? uz : -uz; }   // from b to a
  }
  return { nx, nz, px: (acx + bcx) / 2, pz: (acz + bcz) / 2, gap: best };
}
/* the seats: 0 — the wheel (c.driver), 1… — the passengers' (c.riders, one id or 0 for each place of the spec's pass).
   Anybody may take any free one, in anybody's car */
export const newRiders = kind => CAR_SPEC[kind].pass.map(() => 0);
export const seatTaken = (c, i) => !!(i ? c.riders?.[i - 1] : c.driver);
export const occupied = c => !!c.driver || !!c.riders?.some(Boolean);
export function freeSeats(c) { const out = []; for (let i = 0; i <= CAR_SPEC[c.kind].pass.length; i++) if (!seatTaken(c, i)) out.push(i); return out; }
/* a passenger shoots from his seat (the driver has both hands on the wheel): the faster the car goes, the wider his
   shots scatter — rad added to the cone of his gun, for the page's crosshair (spreadNow) and the server's rays (ac-aim.mjs) */
export const rideSpread = v => Math.min(0.012, Math.abs(v) * 0.0005);
export const SLOW = 6;   // m/s: a car faster than this lets nobody in, and its driver does not leave the wheel
// the eyes of the one in seat i (0: the driver) on the map: x, y, z
export function seatOf(c, i = 0) {
  const S = CAR_SPEC[c.kind], [forward, up, right] = i ? S.pass[i - 1] : S.seat;
  const pitch = c.pitch || 0, roll = c.roll || 0, upright = up * Math.cos(roll) + right * Math.sin(roll);
  const [x, z] = toWorld(c, forward * Math.cos(pitch) - upright * Math.sin(pitch), right * Math.cos(roll) - up * Math.sin(roll));
  return [x, c.y + forward * Math.sin(pitch) + upright * Math.cos(pitch), z];
}
// where the one of seat i stands after getting out: beside his door, then the other side, behind, before — the first spot ok(x, z) takes
export function exitSpots(c, i = 0) {
  const S = CAR_SPEC[c.kind], [sx, , sz] = i ? S.pass[i - 1] : S.seat, out = (S.hw + 0.65) * (sz > 0 ? -1 : 1);
  return [[sx, -out], [sx, out], [S.x0 - 0.7, -0.4], [S.x1 + 0.7, -0.4], [sx + 1.2, -out], [sx - 1.2, -out]].map(([lx, lz]) => toWorld(c, lx, lz));
}
// a point in the body (its whole height, pad metres around it): the walker met by the car, the probe of the page
export function inBody(c, x, y, z, pad = 0) {
  const S = CAR_SPEC[c.kind], B = bodyBox(c); if (y < c.y + Math.min(0, B.lo) - 0.4 - pad || y > c.y + B.hi + pad) return false;
  const [lx, lz] = toLocal(c, x, z); return lx > S.x0 - pad && lx < S.x1 + pad && Math.abs(lz - B.off) < B.hw + pad;
}
// up and across the map into up and across the body of a car that lies over (upright the sway of the springs is left out)
function rolled(c, up, across) {
  const roll = c.roll || 0; if (Math.abs(roll) < 0.35) return [up, across];
  const cr = Math.cos(roll), sr = Math.sin(roll); return [up * cr - across * sr, across * cr + up * sr];
}
// a point in the metal of the body: below the beltline, above the ground clearance (the bullet's probe on the page)
export function inMetal(c, x, y, z) {
  const S = CAR_SPEC[c.kind], [lx, across] = toLocal(c, x, z), [up, lz] = rolled(c, y - c.y, across);
  return up >= S.clear && up <= S.belt && lx > S.x0 && lx < S.x1 && Math.abs(lz) < S.hw;
}
// the ray from o along d in the car's own frame [forward, up, right]: p its start, v its way
export function carRay(c, o, d) {
  const [fx, fz, rx, rz] = ax(c), dx = o[0] - c.x, dz = o[2] - c.z;
  return { p: [dx * fx + dz * fz, ...rolled(c, o[1] - c.y, dx * rx + dz * rz)], v: [d[0] * fx + d[2] * fz, ...rolled(c, d[1], d[0] * rx + d[2] * rz)] };
}
/* the bullet from o along d (unit) against the metal of the body: the distance to it, or Infinity. A slab test in the
   car's own frame (its yaw; the roll of a car lying over, not the few degrees of one on a slope) */
export function bodyRay(c, o, d, len = Infinity) {
  const S = CAR_SPEC[c.kind], { p, v } = carRay(c, o, d);
  const lo = [S.x0, S.clear, -S.hw], hi = [S.x1, S.belt, S.hw];
  let t0 = 0, t1 = len;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(v[i]) < 1e-9) { if (p[i] < lo[i] || p[i] > hi[i]) return Infinity; continue; }
    let a = (lo[i] - p[i]) / v[i], b = (hi[i] - p[i]) / v[i]; if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return Infinity;
  }
  return t0;
}
/* a walker of radius r at (x, z) in the body: out along the shallowest side; null if not in it. feet: his height —
   the body pushes only from under its roof (a man on the roof of a car stands on it, he is not pushed) */
export function pushOut(c, x, z, r, feet = null) {
  const S = CAR_SPEC[c.kind], B = bodyBox(c); if (feet != null && (feet > c.y + B.hi - 0.15 || feet < c.y + Math.min(0, B.lo) - 1)) return null;
  const [lx, across] = toLocal(c, x, z), lz = across - B.off, a = lx - (S.x0 - r), b = (S.x1 + r) - lx, s = B.hw + r - Math.abs(lz);
  if (a <= 0 || b <= 0 || s <= 0) return null;
  let nx = lx, nz = lz;
  if (s < a && s < b) nz = Math.sign(lz || 1) * (B.hw + r); else if (a < b) nx = S.x0 - r; else nx = S.x1 + r;
  return toWorld(c, nx, nz + B.off);
}
// the four contacts of the wheels: front left, front right, rear left, rear right — x, z on the map
export function wheelSpots(c) { const S = CAR_SPEC[c.kind], h = S.wb / 2, t = S.track / 2; return [toWorld(c, h, -t), toWorld(c, h, t), toWorld(c, -h, -t), toWorld(c, -h, t)]; }
export function groundPose(spec, [fl, fr, rl, rr]) {
  return {
    y: (fl + fr + rl + rr) / 4,
    pitch: Math.atan2((fl + fr - rl - rr) / 2, spec.wb),
    roll: Math.atan2((fr + rr - fl - rl) / 2, spec.track),
  };
}

/* ---------- the drive ----------
   c: the car { kind, x, y, z, yaw, v (m/s along its nose, negative backwards), vl (m/s sideways, + to the left: the
   slide), r (the yaw rate, + to the left), steer (rad, + to the left), gear (−1 the reverse, 0… the forward gears),
   rpm, cut (the limiter), ws (m/s: how much faster the driven axle turns than the road goes — the mean spin of its two
   wheels, the turning of the differential's cage and so of the engine; below 0 the engine braking), wd (m/s: half the
   left driven rim's speed less the right one's — the differential lets the outer wheel run ahead in a turn and one
   wheel spin by itself), clutch (0…1: how far the driver has let the clutch in pulling away), key (the steering
   asked of the electronics, −1 … 1), esc (0…1: the lamp of the DSC at work), bc (the slide's angle after the last step),
   vy, pitch, roll
   (+ the right side up), air, wy (the ground under each wheel), wheelSpin (the roll angle of each wheel), spin / spinR
   (the front left's and the rear left's), rearSpin (m/s: how much faster each driven rim turns than its own patch of
   road), ax / ay (the felt acceleration forward and to the left, for the body's sway), slip (0…1: how hard the tyres
   slide — the smoke, the marks and the squeal), rearSlip (the same for the two driven wheels apart, or null) }.
   inp: { thr (−1 … 1: the gas, the brake and the reverse), str (−1 … 1, + to the left), hand (the handbrake),
   dsc (false: the electronics switched off — the drift; else on, see DSC and DRIFT) }.
   env: { ground(x, z, prev) — the height of the ground (prev: the height the wheel stood at, for the bridges and the
   ramparts), collide(c) — moves the car out of the walls, returns the push [dx, dz] or null (and after it, if known,
   the point of the body that met the wall: [dx, dz, x, z], see hitPoint), blocked(c) — the body
   in a house all the same (the move is undone), free(pose, c) — an overturned car may be stood up there (freeSpot; without
   it blocked is asked), road(x, z, groundY) — pavement under a tyre (off it the tyres grip less and
   the field drags) }.
   The car is a body on two axles (the bicycle model of the cars' dynamics): each axle's tyres pull sideways by their
   slip angle (tyre: the peak near 11°, a little less once they slide), up to the grip of the load on them — the gas
   throws the load onto the rear wheels, the brake onto the front ones (hcg). The driven wheels turn by their own (ws):
   the engine spins them, the road holds them back, and their slip along the tyre and across it make one slip that
   the tyre pulls against (the friction circle). Between the two wheels of the axle sits the differential: it gives
   them the same torque and lets them turn at their own speeds (wd), the outer one ahead in a turn; a wheel on the grass
   or lifted spins up by itself (only its own light rim behind it), the axle pulls no harder than that wheel can and the
   engine revs, and on the asphalt again it bites. The friction of the differential (lsd) moves part of the torque to
   the slower wheel. A rear-driven car given the gas in a turn spins its rear wheels, the
   pull turns along the car, the tail lets go and comes round — the drift; the more spin, the less the rear holds the
   side, so the gas sets the drift's angle, and off the gas the wheels slow to the road and the tail grips again. With
   the DSC on the wheels are not let spin past what the bend leaves them, and the tail is caught; off, the keys ask for the
   angle of the slide and the front wheels follow it (countersteer assistance), the angle is damped and held back past
   S.beta. The handbrake locks the rear wheels: they slide and the tail swings out. An automatic gearbox chooses the gear and holds it through a drift; the engine's
   revs come from the driven wheels, its torque follows them, the limiter holds them at the red line.
   Returns the hardest knock of the step (m/s into a wall, a landing), for the sound and the camera's own jolt. */
const GT = 9.8;   // gravity and static tyre load, per unit vehicle mass (m/s²)
const RPM = 60 / (2 * Math.PI);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const betaOf = c => (Math.hypot(c.v, c.vl) > 3 ? Math.atan2(c.vl, Math.abs(c.v)) : 0);   // the slide's angle: where the car goes off its nose
function torque(S, rpm) { const x = (rpm - S.idle) / (S.red - S.idle); return x < 0.55 ? 1 - 0.25 * ((x - 0.55) / 0.55) ** 2 : 1 - 0.2 * ((x - 0.55) / 0.45) ** 2; }
const tyre = a => Math.sin(1.5 * Math.atan(9 * a));   // the side pull of a tyre at the slip angle a (rad), of its grip: 1 near 11°, 0.77 sliding broadside
/* the driven tyres' slip at their peak grip: along the tyre (KP: the wheel turning 13 % faster than the road goes) and
   across it (AP: the tangent of 11°, as tyre's). pk(s) is the pull at the combined slip s (in the peaks' units) over s:
   the force is the grip × pk × (the slip along, the slip across), pointed as the slip is — a wheel spinning hard pulls
   along the car and hardly holds the side */
const KP = 0.13, AP = Math.tan(0.192), KD = 2.5;
/* the steering at speed (from HS0 m/s, fully HSW m/s later): the front wheels keep their own angle to the body, the
   tyres' own slip angles feed back on it as on a real car's (their yaw damping) — following the front axle's way, as at
   a crawl, cancelled half the lock in an ordinary bend and let the car swing past straight when the key was let go.
   AH: the lock past the radius the grip allows, for the front tyres' slip in the bend (~1 g held at 100–160 km/h);
   SLT: the front axle's angle past which a bend at speed counts as a slide (the rear's own slip in a hard grip turn) */
const HS0 = 16, HSW = 8, AH = 0.02, SLT = 0.06;
const JW = 0.013;   // one wheel's rotational inertia / (radius² × vehicle mass)
// the road under a tyre is a ramp up to a slope of RAMP_MAX (33°), read over the last RAMP_PROBE metres of its way; steeper is a step
const RAMP_MAX = 0.65, RAMP_PROBE = 0.05;
const WALL_E = 0.15, WALL_MU = 0.35;   // a knock into a wall: the bounce of the speed into it, the friction of the metal scraping it
/* the weight of the car against a spin: KNOCK_R — the turn (rad/s) a knock can give it at most (the crumpling metal takes
   the rest: a corner met at 25 m/s turned it near 10 rad/s, a whole turn and more); AIR_R, AIR_PR — how fast the turn
   about the vertical and the pitch and roll die away in a flight (1/s: the air and the wheels' gyroscopes, a game's
   help — a car thrown off a ledge spinning landed still spinning as hard) */
/* the surface under a tyre (env.road: 0 off the road, 1 asphalt, 2 setts and pavers — sidewalks, squares, aprons;
   env.wet: 0…1, the rain beyond the storm's wall): the grip of the setts, of wet asphalt and setts (less) and of wet
   grass, `film` more of it lost at 120 km/h; plough, scrape — how much of a
   blow that bottoms the springs, or strikes a bumper on the ground, the earth takes from the car's speed; env.bumps — no ground is even: off the road short waves of ~1.5 cm (bump), on the asphalt and the setts long
   ones of ~2 cm (road), and in `holes` of the cells of 6 m a patch or a sunken lid (hole deep), as a city street has. The
   springs feel them and the body lives on them. Nothing is drawn of them: c.wy.off — how much of c.wy is theirs under each
   wheel, for the drawn wheel and its marks (roadUnder). A car that stands still stands on the drawn ground */
export const SURF = { setts: 0.9, wet: 0.28, wetSetts: 0.4, wetOff: 0.15, film: 0.6, plough: 0.35, scrape: 0.5, bump: 0.015, road: 0.02, holes: 0.5, hole: 0.022 };
const bumpAt = (x, z) => SURF.bump * (0.6 * Math.sin(x * 3.7 + Math.sin(z * 1.3)) * Math.sin(z * 4.1 + 1.7) + 0.4 * Math.sin(x * 1.9 + z * 2.3));
const cell = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };
function roadAt(x, z) {
  const wave = 0.5 * Math.sin(x * 0.47 + Math.sin(z * 0.19) * 1.7) * Math.sin(z * 0.41 + 0.6) + 0.3 * Math.sin(x * 0.93 - z * 0.77 + 2) + 0.2 * Math.sin(x * 1.9 + z * 2.2);
  const i = Math.floor(x / 6), j = Math.floor(z / 6), k = cell(i, j); if (k > SURF.holes) return SURF.road * wave;
  const dx = x - (i + 0.2 + 0.6 * cell(j, i + 7)) * 6, dz = z - (j + 0.2 + 0.6 * cell(j + 3, i)) * 6;   // a patch or a sunken lid of the cell
  return SURF.road * wave + (k < SURF.holes / 2 ? -1 : 0.6) * SURF.hole * Math.exp(-(dx * dx + dz * dz) / 0.12);
}
/* the car over on its side or roof (c.tumble, tumbleStep): it starts past TUMBLE.at of roll still rolling over, or
   tripped (a kerb rising under the wheels it slides sideways onto, faster than tripV: the roll it takes is w + wk × the
   speed past tripV, wMax at most; it keeps `keep` of the slide; the metal crumpling under it eats the roll at `crush` 1/s, three times that once it only rocks); on its metal it slides with mu, on its wheels with wheelMu. Ground more than `ledge` over the body is a
   wall to it, not a floor. Lying still `rest` s (restKey with a key of the driver held; `max` s at the longest) it is turned back
   onto its wheels in `up` s at the nearest place where it fits (standUp) */
export const TUMBLE = { at: 0.9, trip: 10, kerb: 0.07, w: 2.6, wk: 0.22, wMax: 6, keep: 0.7, crush: 1.6, mu: 0.6, wheelMu: 0.9, e: 0.2, rest: 0.8, restKey: 0.3, max: 6, up: 1.1, ledge: 0.6 };
// how fast a car must slide sideways onto a kerb to go over it (m/s): a low wide one 15–16, the tall UAZ 9.6
export const tripV = S => TUMBLE.trip * S.track / 2 / S.hcg;
const KNOCK_R = 2.6, AIR_R = 1.6, AIR_PR = 2, CAR_E = 0.2;   // CAR_E: the bounce of two cars apart
/* the electronics of the car (inp.dsc; the driver switches them, src/game/vehicles.js carDsc). On: the tyres hold the side
   DSC.lat times their own grip, the brakes of single wheels turn the car the way it is steered (yaw: how hard it is
   brought to the turn asked for, 1/s; cap: the strongest pull, rad/s²), a tail past `hold` rad is caught, in a
   full bend at speed the engine pulls no harder than `pull` (m/s²), every car has the ABS. Off — the drift: the front tyres hold (front) better than the rear ones
   (rear), the gas breaks the rear wheels loose, four-wheel drive favours the rear; the steering key asks for the angle of the
   slide (S.beta × (angle + gas·angleK)) and the car is brought to it (beta 1/s, yaw, cap), so the slide is held, narrowed and
   swung over by the keys and the car does not spin round; with the key or the gas only let go the slide is not hurried
   straight: it closes at home (on the gas) … homeOff (off it) 1/s and the tyres do the rest, the key the other way
   catches it at the full beta; push keeps the speed of the slide up (m/s² along its way) */
export const DSC = { lat: 1.12, yaw: 5, cap: 5, hold: 0.09, pull: 0 };
export const DRIFT = { front: 1.3, rear: 1.0, bite: 0.16, angle: 0.3, angleK: 0.5, beta: 2.6, home: 0.2, homeOff: 0.6, yaw: 6, cap: 9, push: 2.5 };
/* Below 10 m/s the driver can hold a tight circle on the gas: more angle and quicker changes of side.
   Fade back to the road drift over the next 4 m/s. Pace is where the help against tyre scrub starts easing off.
   Use speed along the path throughout: the speed down the nose alone falls by half in a deep slide. */
const DONUT = { full: 10, fade: 4, pace: 6.7, angle: 0.12, beta: 0.8 };
/* what the engine burns: BURN.work — litres for a joule of its work (0.38 l for a kilowatt-hour), BURN.idle — litres a
   second at its idle revs, more as they rise; both HASTE times over (server/petrol.mjs says why) */
const HASTE = 6, BURN = { work: 0.38 / 3.6e6 * HASTE, idle: 0.9 / 3600 * HASTE };
/* the engine and the driveline between it and the wheels: GAS — how fast the foot presses the gas and lets it go (1/s);
   GRAB — how hard the clutch takes the revs left over from the gear before to the wheels, a share of the pull in that gear
   (the shove after a change up); FALL — how much slower than it takes revs up the engine lets them go; EB — its braking with the
   gas shut (m/s² per unit of the gear's ratio); TURN — the seconds a car stands between its way forward and back: the
   driver finds the gear, the body rocks back on its springs */
const GAS = [7, 12], GRAB = 0.45, FALL = 0.45, EB = 0.33, TURN = 0.4;
// In drift the driver opens the throttle and takes up the clutch more quickly.
// The extra starting revs fall away as the wheels take the load.
const DRIFT_GAS = { open: 12, clutch: 0.17, flare: 0.48 };
// A firm press on asphalt: faster throttle and clutch take-up, more torque through the low gears
// and more longitudinal grip under drive. The normal pedal map stays available for parking.
const ASPHALT = { open: 6, clutchCut: 0.38, windup: 0.25, torque: 0.14, grip: 0.135 };
/* The tread rolls up the edge (hit), the outer sidewall catches it in a slide (side). Soft is the part of the
   radius the tyre can absorb before a strike can hurt the wheel. Wear compares the strike with a hard landing. */
export const KERB = { min: 0.05, soft: 0.25, hit: 0.54, side: 0.58, wear: 0.52 };
const pk = s => (s > 1e-6 ? Math.sin(1.5 * Math.atan(1.732 * s)) / s : 2.598);
// Two evenly loaded tyres have slightly more grip than the same axle riding on one tyre.
const tyreGrip = (load, staticLoad, mu) => mu * load * 1.08 / (1 + 0.08 * load / staticLoad);
export const gearRpm = (S, v, g) => Math.abs(v) / S.wheelR * S.gears[g] * S.fin * RPM;
// the drag of the air: the top gear's pull at maxV is all spent on it and the rolling
for (const S of Object.values(CAR_SPEC)) { const g = S.gears.length - 1; S.cd = Math.max(3e-4, (S.accel * torque(S, gearRpm(S, S.maxV, g)) * S.gears[g] / S.gears[0] - S.roll) / (S.maxV * S.maxV)); }

function startTumble(c, S, w) {
  c.kerbDrop = null;
  c.tumble = true; c.rollW = w; c.rest = 0; c.gap = 0; c.up = null;
  if ((c.calm ?? 9) > 2) c.over = 0;   // over again at once (a car hung on a ledge): the time runs on, and it is put on level ground
  c.slip = 0; c.rearSlip = null; c.brakeSlip = null; c.ws = 0; c.wd = 0; c.shaft = c.shaftV = c.rev = 0; c.loads = [0, 0, 0, 0]; c.air = false;
}
/* tripped at `side` m/s of its slide to the left (sign) or to the right: the wheels stay behind and the body goes on over them, the
   faster it slid the harder; its middle rises as it turns about them */
function trip(c, S, sign, side) {
  const w = Math.min(TUMBLE.wMax, TUMBLE.w + TUMBLE.wk * (side - tripV(S)));
  startTumble(c, S, sign * w); c.vl *= TUMBLE.keep; c.vy = Math.max(c.vy, 0) + 0.7 * w * S.track / 2;
}
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
/* the box round the body as it stands or lies: off — its middle to the right of the car's base, hw — its half-width,
   lo / hi — its bottom and top over the base. On its wheels the box of the CAR_SPEC; on its side the roof is a car's
   height out to one side of the wheels, on its roof the base is up in the air and the body hangs under it */
export function bodyBox(c) {
  const S = CAR_SPEC[c.kind], roll = c.roll || 0;
  if (Math.abs(roll) < 0.35) return { off: 0, hw: S.hw, lo: S.clear, hi: S.h };
  const cr = Math.cos(roll), sr = Math.sin(roll), t2 = S.track / 2;
  let l = Infinity, r = -Infinity, lo = Infinity, hi = -Infinity;
  for (const [z, y] of [[-t2, 0], [t2, 0], [-S.hw, S.belt], [S.hw, S.belt], [-S.hw * 0.8, S.h], [S.hw * 0.8, S.h]]) {
    const lat = z * cr - y * sr, up = y * cr + z * sr;
    l = Math.min(l, lat); r = Math.max(r, lat); lo = Math.min(lo, up); hi = Math.max(hi, up);
  }
  return { off: (l + r) / 2, hw: (r - l) / 2, lo, hi };
}
// the outline of the body across it: the two wheels' contacts, the two sides at the waist and the two edges of the roof
// [to the right, up, a wheel]. The roof is narrower than the doors: the car rolls over its waist, not as a crate does
export const outlineOf = S => [[-S.track / 2, 0, 1], [S.track / 2, 0, 1], [-S.hw, S.belt * 0.75, 0], [S.hw, S.belt * 0.75, 0], [-S.hw * 0.82, S.h * 0.96, 0], [S.hw * 0.82, S.h * 0.96, 0]];
/* how deep each point of the outline is in the ground (below 0: over it), the deepest of three places along the car, so
   neither its nose nor its tail sinks into a slope or a kerb; x, y, z — the base, sr / cr / tp — its roll and pitch */
function sinkOf(S, env, x, y, z, yaw, cr, sr, tp, outline) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx;
  return outline.map(([oz, oy]) => {
    const lat = oz * cr - oy * sr, up = y + oy * cr + oz * sr; let deep = -Infinity;
    for (const lx of [S.x1 - 0.35, 0, S.x0 + 0.35]) {
      const h = up + lx * tp;
      deep = Math.max(deep, env.ground(x + fx * lx + rx * lat, z + fz * lx + rz * lat, h + 0.5) - h);
    }
    return deep;
  });
}
// a pose on the wheels at x, z: the ground under them (near the height y), or null where one stands far over another
function uprightAt(c, S, env, x, z, y, yaw, level) {
  const p = { kind: c.kind, x, z, y, yaw, pitch: 0, roll: 0 }, hs = wheelSpots(p).map(([wx, wz]) => env.ground(wx, wz, y));
  if (Math.max(...hs) - Math.min(...hs) > level || Math.abs((hs[0] + hs[1] + hs[2] + hs[3]) / 4 - y) > 3) return null;
  return Object.assign(p, groundPose(S, hs), { wy: hs });
}
/* the nearest place where the car fits on its wheels: where it lies, else in rings round it, on level ground first.
   env.free(pose, c) — the page's judge: no house, wall, trunk or other car in the body and none between c and it */
function freeSpot(c, S, env, x, z, y) {
  const free = p => p && (env.free ? env.free(p, c) : !(env.blocked && env.blocked(p)));
  for (const level of [0.5, 1.1]) for (let r = 0; r <= 9; r += 0.75) for (let k = 0; k < (r ? 16 : 1); k++) {
    const a = c.yaw + k * Math.PI / 8;
    for (const yaw of r ? [c.yaw, c.yaw + Math.PI / 2] : [c.yaw]) {
      const p = uprightAt(c, S, env, x + Math.sin(a) * r, z + Math.cos(a) * r, y, yaw, level);
      if (free(p)) return p;
    }
  }
  return null;
}
/* the car turned back onto its wheels: from the pose it lies in to the place `to` (freeSpot; the road by the page's rescue),
   rolled over its own edges on the ground. A move by the clock, not by forces: nothing can hold it half-way */
export function standUp(c, env, to = null) {
  const S = CAR_SPEC[c.kind], roll = wrapPi(c.roll || 0), hc = S.hcg;
  const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw), gx = c.x - rx * hc * Math.sin(roll), gz = c.z - rz * hc * Math.sin(roll);
  const low = c.y + bodyBox(c).lo;
  to ??= freeSpot(c, S, env, gx, gz, low) || uprightAt(c, S, env, gx, gz, low, c.yaw, Infinity) || { x: gx, y: low, z: gz, yaw: c.yaw, pitch: 0, roll: 0 };
  if (!c.tumble) startTumble(c, S, 0);
  c.up = { t: 0, x: gx, y: c.y + hc * Math.cos(roll), z: gz, yaw: c.yaw, pitch: c.pitch || 0, roll, to };   // from: the centre of mass
}
function standStep(c, S, dt, env) {
  const u = c.up, p = u.to, hc = S.hcg; u.t += dt;
  const up = Math.abs(u.roll) > 2.2 ? TUMBLE.up * 1.35 : TUMBLE.up;
  const q = clamp(u.t / up, 0, 1), k = q * q * (3 - 2 * q), turn = wrapPi(p.yaw - u.yaw);
  c.v = c.vl = c.r = c.vy = c.rollW = 0; c.steer *= 0.9; c.rpm = S.idle; c.cut = false; c.air = false;
  const roll0 = c.roll || 0;
  c.yaw = u.yaw + turn * k; c.pitch = u.pitch + (p.pitch - u.pitch) * k; c.roll = u.roll + (p.roll - u.roll) * k;
  c.rollRate = dt > 0 ? (c.roll - roll0) / dt : 0;
  const cr = Math.cos(c.roll), sr = Math.sin(c.roll), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
  const ex = p.x - Math.cos(p.yaw) * hc * Math.sin(p.roll), ez = p.z + Math.sin(p.yaw) * hc * Math.sin(p.roll);
  c.x = u.x + (ex - u.x) * k + rx * hc * sr; c.z = u.z + (ez - u.z) * k + rz * hc * sr;
  c.y = u.y + (p.y + hc * Math.cos(p.roll) - u.y) * k - hc * cr;
  c.y += clamp(Math.max(...sinkOf(S, env, c.x, c.y, c.z, c.yaw, cr, sr, Math.tan(c.pitch), outlineOf(S))), 0, S.h);   // over its edges, not through the ground
  if (q < 1) return;
  Object.assign(c, { x: p.x, y: p.y, z: p.z, yaw: u.yaw + turn, pitch: p.pitch, roll: p.roll, tumble: false, up: null, calm: 9, wy: p.wy || null, loads: null, pitchRate: 0, rollRate: 0, ax: 0, ay: 0 });
}
/* the car tumbling, on its side or on its roof: one rigid body in the plane across it, its nose and tail following the
   ground, its outline the two wheels' contacts and the two edges of the roof, each pushed out of the ground by an impulse
   with friction; along the car its metal scrapes the ground (mu), its wheels roll. The walls meet the body as it lies
   (bodyBox). Lying still it stands up by itself (standUp); it is handed back to the springs when it stands on its wheels */
function tumbleStep(c, S, inp, dt, env) {
  c.rollW ||= 0; c.rest ||= 0; c.gap ||= 0;
  if (c.up) { standStep(c, S, dt, env); return 0; }
  const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, hc = S.hcg, outline = outlineOf(S);
  const I = (S.hw * S.hw + (S.h / 2) ** 2) / 3 + (S.h / 2 - hc) ** 2;   // the roll inertia about the centre of mass, per kg
  const key = Math.abs(inp.thr || 0) > 0.3 || Math.abs(inp.str || 0) > 0.3;
  let knock = 0;
  c.rpm = S.idle; c.cut = false; c.steer *= 0.9;
  for (let i = 0; i < n; i++) {
    const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw), fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    let cr = Math.cos(c.roll), sr = Math.sin(c.roll);
    // the centre of mass on the map (the base turned about the car's axis)
    let gx = c.x - rx * hc * sr, gz = c.z - rz * hc * sr, gy = c.y + hc * cr, vr = -c.vl, wheels = 0, body = false, lift = 0;
    c.vy -= GT * h;
    const sink = sinkOf(S, env, c.x, c.y, c.z, c.yaw, cr, sr, Math.tan(c.pitch), outline);
    // the slope of the ground under it: it throws the car back along itself, so a car on its roof slides and rolls down a rampart
    const [gf, gb, gl, gr] = [[S.wb / 2, 0], [-S.wb / 2, 0], [0, -S.track / 2], [0, S.track / 2]].map(([lx, lz]) => env.ground(...toWorld(c, lx, lz), c.y + 0.5));
    const sf = clamp((gf - gb) / S.wb, -1.2, 1.2), sl = clamp((gr - gl) / S.track, -1.2, 1.2), steep = 1 + sf * sf + sl * sl;
    outline.forEach(([z, y, wheel], k) => {
      const deep = sink[k]; if (deep <= 0) return;
      const lat = z * cr - (y - hc) * sr, up = (y - hc) * cr + z * sr;
      if (wheel) wheels++; else body = true;
      lift = Math.max(lift, Math.min(deep * 0.5, 0.1));
      const vUp = c.vy + c.rollW * lat, vLat = vr - c.rollW * up;
      const into = vUp - sl * vLat - sf * c.v; if (into >= 0) return;
      const arm = lat + sl * up, j = -(1 + (into < -1.5 ? TUMBLE.e : 0)) * into / (steep + arm * arm / I);   // a soft touch does not bounce: a lying car lies
      c.vy += j; vr -= j * sl; c.v -= j * sf; c.rollW += j * arm / I; knock = Math.max(knock, -into * 0.8);
      if (!wheel && -into > (c.slam?.[3] || 0)) c.slam = [z, y, Math.abs(c.v) + Math.abs(vr), -into];   // the hardest blow of the metal in the frame, for the dent, the sparks and the noise
      const m = wheel ? TUMBLE.wheelMu : TUMBLE.mu, jt = clamp(-(vr - c.rollW * up) / (1 + up * up / I), -m * j, m * j);
      vr += jt; c.rollW -= jt * up / I;
      if (!wheel) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), m * j);   // the metal scrapes along the car
    });
    gy += lift;
    if (body) { c.r *= Math.exp(-2.5 * h); c.rollW *= Math.exp(-TUMBLE.crush * (Math.abs(c.rollW) < 1.5 ? 3 : 1) * h); }
    else c.r *= Math.exp(-AIR_R * h);
    c.vl = -vr;
    c.scrape = body ? Math.hypot(c.v, c.vl) : 0;
    if (wheels || body) c.pitch += (clamp(Math.atan2(gf - gb, S.wb), -0.6, 0.6) - c.pitch) * (1 - Math.exp(-6 * h));   // the nose and the tail lie down on the ground
    else c.pitch *= Math.exp(-h);
    // lying still, or tumbling too long: up onto its wheels
    c.gap = wheels || body ? 0 : (c.gap || 0) + h;   // since it last touched the ground: lying, it trembles on its edges
    const still = c.gap < 0.1 && Math.abs(c.rollW) < 0.6 && Math.abs(c.vy) < 0.6 && Math.hypot(c.v, c.vl) < 1.2;
    c.over += h; c.rest = still ? c.rest + h : 0;
    const lean = Math.abs(wrapPi(c.roll - clamp(Math.atan2(gr - gl, S.track), -0.8, 0.8)));   // off the ground's own slope across the car
    if (wheels === 2 && lean < 0.3 && Math.abs(c.roll) < TUMBLE.at - 0.15 && Math.abs(c.rollW) < 1.5) {   // on its wheels again and hardly rolling: back to the springs
      Object.assign(c, { tumble: false, calm: 0, rollRate: c.rollW, pitchRate: 0, wy: wheelSpots(c).map(([x, z]) => env.ground(x, z, c.y + 0.5)), loads: null });
      return knock;
    }
    if (c.rest > (key ? TUMBLE.restKey : TUMBLE.rest) || (c.over > TUMBLE.max && c.gap < 0.1)) { standUp(c, env); return knock; }
    // the move: the centre of mass goes with its speed, the base is put under it at the new roll
    const ox = c.x, oz = c.z, oyaw = c.yaw, oroll = c.roll, oy = c.y;
    gx += (fx * c.v - rx * c.vl) * h; gz += (fz * c.v - rz * c.vl) * h; gy += c.vy * h;
    c.yaw += c.r * h; c.roll = wrapPi(c.roll + c.rollW * h);
    cr = Math.cos(c.roll); sr = Math.sin(c.roll);
    const nrx = Math.cos(c.yaw), nrz = -Math.sin(c.yaw);
    c.x = gx + nrx * hc * sr; c.z = gz + nrz * hc * sr; c.y = gy - hc * cr;
    const push = env.collide ? env.collide(c) : null;
    if (push && Math.hypot(push[0], push[1]) > 1e-6) {   // a wall: the speed into it stops
      const pl = Math.hypot(push[0], push[1]), nx = push[0] / pl, nz = push[1] / pl, wx = fx * c.v - rx * c.vl, wz = fz * c.v - rz * c.vl, vn = wx * nx + wz * nz;
      if (vn < 0) { knock = Math.max(knock, -vn); const ux = wx - 1.1 * vn * nx, uz = wz - 1.1 * vn * nz; c.v = ux * fx + uz * fz; c.vl = -(ux * rx + uz * rz); }
    }
    /* into a house or under a ledge: back where it was, the speed thrown back. Only out of a place that was clear: a car
       already in one is let move, the walls' push takes it out */
    const deepest = Math.max(...sinkOf(S, env, c.x, c.y, c.z, c.yaw, cr, sr, Math.tan(c.pitch), outline));
    const bad = () => !!(env.blocked && env.blocked(c));
    if ((deepest > TUMBLE.ledge && Math.max(...sink) < TUMBLE.ledge) || bad()) {
      const now = { x: c.x, y: c.y, z: c.z, yaw: c.yaw, roll: c.roll };
      Object.assign(c, { x: ox, y: oy, z: oz, yaw: oyaw, roll: oroll });
      if (deepest <= TUMBLE.ledge && bad()) Object.assign(c, now);
      else { c.v *= -0.2; c.vl *= -0.2; c.r *= 0.5; c.rollW *= 0.5; }
    }
    c.wy = wheelSpots(c).map(([x, z]) => env.ground(x, z, c.y + 0.5));   // whoever parks it here (the driver gone) finds the ground of this place
    c.air = !wheels && !body;
  }
  return knock;
}

// The drawn road under a wheel: without the unevenness only the springs feel (SURF).
// how much lower each hub sits on its flat tyre (m); null: all four hold their air
export const flatSag = (c, S = CAR_SPEC[c.kind]) => (c.wear && (c.wear[TYRE] || c.wear[TYRE + 1] || c.wear[TYRE + 2] || c.wear[TYRE + 3]) ? [0, 1, 2, 3].map(i => WEAR.sag * S.wheelR * c.wear[TYRE + i]) : null);
export const roadUnder = (c, i) => c.wy[i] - (c.wy.off ? c.wy.off[i] : 0);

// Vertical distance from the road to the wheel's loaded ride position, positive in compression.
export function wheelStroke(c, s, i, roadY) {
  const x = (i < 2 ? 0.5 : -0.5) * s.wb, z = (i % 2 ? 0.5 : -0.5) * s.track;
  return roadY - c.y - x * Math.tan(c.pitch) - z * Math.tan(c.roll);
}

// Four unilateral springs carry one rigid body. Loads are forces divided by vehicle mass, so their sum
// at rest is gravity. Their moments about the centre of mass give pitch and roll. The road can push a
// tyre, but cannot pull it down over a crest. The same loads limit the planar tyre forces next substep.
// roadSpeed(i): how fast the road itself rises under tyre i (m/s), for a bottomed corner; none: it stands.
// Leaves c.lift — the work the road did on the body this step (m²/s² per kg: what it lifted and threw up; below 0 on the way
// down), and c.thump — the blow of the bottomed corners (m/s). The road has no engine: driveStep takes both from the car's way.
const DIVE = 6.5;   // m/s²: the braking and the gas past which the body dips no further (a quad stood on its nose)
function suspensionStep(c, s, heights, h, roadSpeed = null) {
  const frontArm = s.wb * s.cg, rearArm = frontArm - s.wb, halfTrack = s.track / 2;
  const cgOffset = s.wb / 2 - frontArm, pitchInertia = -frontArm * rearArm, rollInertia = halfTrack * halfTrack;
  const spring = GT / s.droop, damping = Math.sqrt(spring) * s.damp;
  const pitch = Math.tan(c.pitch), roll = Math.tan(c.roll);
  let total = 0, pitchMoment = 0, rollMoment = 0, bottom = -Infinity, impact = 0; const was = [...c.loads];
  const strokeOf = i => heights[i] - c.y - ((i < 2 ? frontArm : rearArm) + cgOffset) * pitch - (i % 2 ? halfTrack : -halfTrack) * roll;
  const strokes = [strokeOf(0), strokeOf(1), strokeOf(2), strokeOf(3)];
  for (let i = 0; i < 4; i++) {
    const arm = i < 2 ? frontArm : rearArm, side = i % 2 ? halfTrack : -halfTrack;
    const stroke = strokes[i], twist = s.arb * (stroke - strokes[i ^ 1]) / 2;   // the bar between the two wheels of the axle
    const mountSpeed = c.vy + arm * c.pitchRate + side * c.rollRate;
    const rate = (h ? (heights[i] - c.wy[i]) / h : 0) - mountSpeed;
    const share = (i < 2 ? 1 - s.cg : s.cg) / 2;   // static corner mass fraction
    const bumpStop = 5 * Math.max(0, stroke - 0.75 * s.bump);
    const force = GT + spring * (stroke + twist + bumpStop) + damping * (rate < 0 ? 1.4 : 1.05) * clamp(rate, -4, 4);
    const load = stroke <= -s.droop ? 0 : share * Math.max(0, force);
    // A wheel that left a kerb gives its thud when the spring takes weight again.
    if (load && c.kerbDrop?.[i]) {
      c.kerb = Math.max(c.kerb, c.kerbDrop[i]);
      c.kerbDrop[i] = 0;
    }
    c.loads[i] = load;
    total += load; pitchMoment += arm * load; rollMoment += side * load;
    bottom = Math.max(bottom, stroke - s.bump);
    if (c.air && load > 0) impact = Math.max(impact, -mountSpeed);
  }
  c.air = total === 0;
  if (!h) return 0;
  c.lift = c.thump = 0;
  for (let i = 0; i < 4; i++) {   // the drawn ground only, the unevenness is the springs' own business; a step is kerbStrike's
    const up = heights[i] - (heights.off ? heights.off[i] : 0) - c.wy[i] + (c.wy.off ? c.wy.off[i] : 0);
    c.lift += (was[i] + c.loads[i]) / 2 * up;
  }
  // Applying tyre forces below the centre of mass lifts the nose under power and loads the outer tyres in a turn.
  const supported = Math.min(1, total / GT);
  // The centre of mass is up on the body: leaning over its wheels in a bend, the car weighs on the outer ones the more.
  // (On a bank it is the tyres' hold against the slope that tips it: c.ay has it.)
  const bank = Math.sin(Math.atan((heights[1] + heights[3] - heights[0] - heights[2]) / (2 * s.track)));
  c.pitchRate += (pitchMoment + supported * clamp(c.ax, -DIVE, DIVE) * s.hcg) * h / pitchInertia;
  // The side force lifts the inner wheels once it passes the roll threshold of the track and the centre of mass.
  // Below that the car stays on its wheels; past it the roll grows and tumbleStep takes over (driveStep).
  const lean = 0.88 * GT * halfTrack / s.hcg;
  c.rollRate += (rollMoment + supported * clamp(GT * (Math.sin(c.roll) - bank) - c.ay, -lean, lean) * s.hcg) * h / rollInertia;
  c.vy += (total - GT) * h;
  let cgY = c.y + cgOffset * pitch + c.vy * h, nextPitch = pitch + c.pitchRate * h, nextRoll = roll + c.rollRate * h;
  // A bottomed corner is a hard contact. Correct at its lever arm and match the road's vertical speed
  // there, so landing on a descending ramp preserves downhill velocity. A single high tyre rocks the body.
  const maxDrop = h * (Math.abs(c.vy) + Math.max(frontArm, -rearArm) * Math.abs(c.pitchRate) + halfTrack * Math.abs(c.rollRate));
  if (bottom + maxDrop > 0) {
    const road = [NaN, NaN, NaN, NaN];
    for (let pass = 0; pass < 6; pass++) {
      // Resolve the corners together so a level landing has no preferred side.
      let dy = 0, dp = 0, dr = 0, dvy = 0, dvp = 0, dvr = 0, work = 0;
      for (let i = 0; i < 4; i++) {
        const arm = i < 2 ? frontArm : rearArm, side = i % 2 ? halfTrack : -halfTrack;
        const penetration = heights[i] - (cgY + arm * nextPitch + side * nextRoll) - s.bump;
        if (penetration <= 0) continue;
        const effectiveMass = 0.75 / (1 + arm * arm / pitchInertia + side * side / rollInertia);
        const correction = penetration * effectiveMass;
        dy += correction; dp += arm * correction / pitchInertia; dr += side * correction / rollInertia;
        // The corner rides up with the road only where the road is a ramp. The top of a kerb is stationary: the step
        // lifts the corner by its height (above) and gives it no speed, or the car would leave the kerb at the ramp's speed.
        if (road[i] !== road[i]) road[i] = roadSpeed ? roadSpeed(i) : 0;
        const impulse = Math.max(0, road[i] - c.vy - arm * c.pitchRate - side * c.rollRate) * effectiveMass;
        work += impulse * road[i]; dvy += impulse; dvp += arm * impulse / pitchInertia; dvr += side * impulse / rollInertia;
      }
      cgY += dy; nextPitch += dp; nextRoll += dr;
      c.vy += dvy; c.pitchRate += dvp; c.rollRate += dvr; c.lift += work + GT * dy; c.thump += dvy;
      if (dy < 0.00001) break;
    }
  }
  c.y = cgY - cgOffset * nextPitch;
  c.pitch = Math.atan(nextPitch); c.roll = Math.atan(nextRoll);
  c.wy = heights;
  return impact * 0.6;
}

/* A car in a river or a pond (the page: src/game/vehicles.js carWater; the server: a car left in the water settles
   with it, game.mjs). surf: the water's surface over the car. sub: the share of the body under it (0 dry, 1 under to
   the roof). The water carries the car by what it displaces — at first by the air in the body (WATER_CAR.buoy of its
   weight when all of it is under, so it floats with the water at the sills), and the water fills it (flood, 0…1,
   faster the deeper it lies) until it carries only WATER_CAR.wet of the weight and the car goes down, nose first (the
   engine is the heavy end), braked by the water, onto the bed its wheels stand on. The water drags at it in every
   direction; over the intake (WATER_CAR.stall) the engine is dead. own: the driver's car, its flood counted from dry
   (another's, or one found in the water, is full). Returns sub. */
export const WATER_CAR = { buoy: 2, wet: 0.45, fill: 0.03, fillK: 0.08, drag: 0.5, dragK: 2.2, vyK: 5, nose: -0.24, stall: 0.45 };
// A car parked on a bridge above deep water is still usable.
export function carDrowned(c, surf, depth) {
  const S = CAR_SPEC[c.kind];
  return surf != null && c.y + S.clear < surf && depth >= S.h * 0.8;
}
export function waterStep(c, dt, surf, own = false) {
  const S = CAR_SPEC[c.kind], W = WATER_CAR;
  const sub = c.sub = surf == null ? 0 : clamp((surf - (c.y + S.clear)) / Math.max(0.5, S.h - S.clear), 0, 1);
  if (!sub) { c.flood = Math.max(0, (c.flood || 0) - dt * 0.02); return 0; }   // out of it: what came in runs out slowly
  c.flood = Math.min(1, (c.flood ?? (own ? 0 : 1)) + dt * (W.fill + W.fillK * sub) * (sub > 0.3 ? 1 : 0.25));
  const f = c.flood;
  c.vy = (c.vy || 0) + GT * sub * (W.buoy * (1 - f) + W.wet * f) * dt;   // what the water carries
  c.vy *= Math.exp(-W.vyK * sub * dt);
  const k = Math.exp(-(W.drag + W.dragK * sub) * dt); c.v = (c.v || 0) * k; c.vl = (c.vl || 0) * k * k; c.r = (c.r || 0) * Math.exp(-2.5 * sub * dt);
  if (c.air) {   // afloat: the nose goes down, the roll rights itself, the water damps the rocking
    c.pitchRate = (c.pitchRate || 0) + ((W.nose * (1 - 0.4 * f) - c.pitch) * 3 - (c.pitchRate || 0) * 2.5) * sub * dt;
    c.rollRate = (c.rollRate || 0) + (-c.roll * 3 - (c.rollRate || 0) * 2.5) * sub * dt;
  }
  return sub;
}

// On exit the server parks the car at its last reported pose. Let a compressed or airborne body
// settle on those four stationary contact points, then sleep until the car moves again.
export function settleParkedCar(c, dt) {
  if (!c.wy || !(dt > 0)) return false;
  const s = CAR_SPEC[c.kind], n = Math.ceil(dt * 120);
  // left on its side or roof (its driver gone while it tumbled): put back onto its wheels, the springs cannot hold that
  if (!(Math.abs(c.roll) < TUMBLE.at) || !(Math.abs(c.pitch) < 1)) {
    Object.assign(c, { roll: 0, pitch: 0, rollRate: 0, pitchRate: 0, vy: 0, y: Math.max(...c.wy), tumble: false, up: null });
  }
  c.loads ??= [0, 0, 0, 0]; c.ax = c.ax || 0; c.ay = c.ay || 0;
  for (let i = 0; i < n; i++) suspensionStep(c, s, c.wy, dt / n);
  return !c.air && Math.abs(c.vy) + Math.abs(c.pitchRate) + Math.abs(c.rollRate) < 0.001 &&
    Math.abs(c.loads[0] + c.loads[1] + c.loads[2] + c.loads[3] - GT) < 0.02;
}

// Foot brake. Each rotor slows against the longitudinal and lateral slip at its own patch.
// Integrate the rim speed implicitly, so a light wheel can lock and spin up again at low frame rates.
function serviceBrakes(c, s, grip, lat, abs, brake, drive, hand, h) {
  const wheelMass = JW;
  c.brakeRim ??= new Array(4);
  c.brakeSlip ??= [0, 0, 0, 0];
  const sin = Math.sin(c.steer), cos = Math.cos(c.steer), e = c.wd + s.track / 2 * c.r;   // e: the differential's own spin
  let forward = 0, lateral = 0, moment = 0, skid = 0;
  for (let i = 0; i < 4; i++) {
    const front = i < 2, arm = s.wb * (front ? s.cg : s.cg - 1), side = (i % 2 - 0.5) * s.track;
    const sd = front ? sin : 0, cd = front ? cos : 1;
    const u = c.v + side * c.r, v = c.vl + arm * c.r;
    const along = u * cd + v * sd, across = v * cd - u * sd, scale = Math.max(1.5, Math.abs(along));
    const initial = c.brakeRim[i] ?? (front ? along : along + (c.gear < 0 ? -c.ws : c.ws) + (i === 2 ? e : -e));
    const sideSlip = across / (AP * scale), rimScale = KP * scale;
    const stiffness = grip[i] * pk(Math.hypot((initial - along) / rimScale, sideSlip)) / rimScale;
    const inertia = wheelMass + h * stiffness;
    const pull = drive * (s.drive === '4wd' ? 0.25 : front ? 0 : 0.5);
    const freeRim = (wheelMass * initial + h * (stiffness * along + pull)) / inertia;
    const torque = brake * (front ? s.brakeBias : 1 - s.brakeBias) / 2;
    let rim = Math.sign(freeRim) * Math.max(0, Math.abs(freeRim) - h * torque / inertia);
    if (hand && !front) rim = 0;
    else if (brake && abs && grip[i] > 0 && Math.abs(along) > 2 && freeRim * along > 0) {
      // ABS can release pressure up to free rolling speed. Reserve more lateral grip in a turn.
      const target = Math.abs(along) * (1 - KP / Math.sqrt(1 + sideSlip * sideSlip));
      rim = Math.sign(along) * Math.min(Math.abs(freeRim), Math.max(Math.abs(rim), target));
    }
    const ratio = clamp((along - rim) * Math.sign(along) / Math.max(0.3, Math.abs(along)), 0, 1);
    c.brakeRim[i] = rim; c.brakeSlip[i] = ratio;
    const x = (rim - along) / rimScale, p = grip[i] * pk(Math.hypot(x, sideSlip));
    const locked = clamp((ratio - 0.65) / 0.3, 0, 1);
    const slide = 0.8 * grip[i] / Math.max(0.6, Math.hypot(along, across));
    const fx = (1 - locked) * p * x - locked * slide * along;
    const fy = -(1 - locked) * p * sideSlip * lat[front ? 0 : 1] - locked * slide * across;
    const bodyX = fx * cd - fy * sd, bodyY = fy * cd + fx * sd;
    forward += bodyX; lateral += bodyY; moment += arm * bodyY + side * bodyX;
    if (grip[i] > 0) skid = Math.max(skid, clamp((ratio - 0.13) / 0.65, 0, 1) * Math.min(1, Math.abs(along) / 3));
  }
  return { forward, lateral, moment, skid };
}

/* The bumpers are ahead of the wheels: a rampart steeper than the car's approach angle is met by the nose, not by the tyres
   (backwards: by the tail). The ground stops the end of the body where it struck, throws it up and holds the car back by
   its slope and by the metal scraping it. Returns the knock */
function noseStrike(c, s, env, h) {
  const way = c.v > 1 ? 1 : c.v < -1 ? -1 : 0; if (!way || c.air && c.vy > 0) return 0;
  const lx = way > 0 ? s.x1 : s.x0, arm = lx + s.wb / 2 - s.wb * (1 - s.cg), tp = Math.tan(c.pitch), at = (x) => env.ground(...toWorld(c, x, 0), c.y + x * tp + 0.5);
  const y = c.y + lx * tp + s.clear, g = at(lx), deep = g - y; if (deep <= 0 || deep > 1) return 0;
  const mid = at(lx - way * 0.15), slope = clamp(Math.min(g - mid, mid - at(lx - way * 0.3)) / 0.15, 0, 1.5); if (slope < 0.1) return 0;   // a kerb under the bumper: only its paint
  const closing = Math.abs(c.v) * slope - c.vy - arm * c.pitchRate;
  const inertia = s.wb * s.wb * s.cg * (1 - s.cg), m = 1 / (1 + arm * arm / inertia), fix = Math.min(deep, 0.1) * m;
  c.y += fix; c.pitch = Math.atan(tp + arm * fix / inertia);
  if (closing <= 0) return 0;
  const j = closing * m; c.vy += j; c.pitchRate += arm * j / inertia;
  c.v -= way * Math.min(Math.abs(c.v), j * (slope + SURF.scrape));
  const knock = closing * 0.4; if (knock > Math.max(3, c.hit?.[4] || 0)) c.hit = [lx, 0, -way, 0, knock];   // the bumper is dented by it
  return knock;
}

// Locate the discontinuity under the tyre. Probe across its dominant map axis on both sides of the contact.
// A probe parallel to the wheel's path can miss the edge entirely when the car grazes it.
function kerbNormal(env, [ax, az], [bx, bz], y, h) {
  const across = (x, z) => (env.ground(x, z, y) - y) / h > 0.5;
  for (let i = 0; i < 7; i++) {
    const x = (ax + bx) / 2, z = (az + bz) / 2;
    if (across(x, z)) { bx = x; bz = z; } else { ax = x; az = z; }
  }
  if ((env.ground(bx, bz, y) - env.ground(ax, az, y)) / h < 0.6) return null;   // a continuous slope
  const x = (ax + bx) / 2, z = (az + bz) / 2, r = 0.1;
  const positive = across(x + r, z + r), alongX = across(x + r, z - r) === positive;
  const cut = offset => {
    let lo = -r, hi = r;
    for (let i = 0; i < 7; i++) {
      const m = (lo + hi) / 2;
      if (across(x + (alongX ? m : offset), z + (alongX ? offset : m)) === positive) hi = m; else lo = m;
    }
    return (lo + hi) / 2;
  };
  const slope = (cut(-r) - cut(r)) / (2 * r), n = (positive ? -1 : 1) / Math.hypot(1, slope);
  return alongX ? [n, slope * n] : [slope * n, n];
}

// Take the speed into the edge at each hub, including the swing of the tail. Resolve simultaneous contacts
// together so two tyres on one side arrest the slide without the first wheel spinning the other into the kerb.
function kerbStrike(c, s, env, was, at, hs, sag) {
  if (c.air) return 0;
  let knock = 0, du = 0, dl = 0, turn = 0;
  for (let k = 0; k < 4; k++) {
    const y0 = roadUnder(c, k), h = hs[k] - (hs.off ? hs.off[k] : 0) - y0;
    if (Math.abs(h) < KERB.min || h < -s.step) continue;
    // The shallow gutter between asphalt and slab can unload the tyre for a substep. It can still hit
    // the face while the suspension reaches the ground, unlike a wheel hanging over a gap.
    if (!c.loads[k] && (h < 0 || wheelStroke(c, s, k, c.wy[k]) <= -s.droop)) continue;
    const normal = kerbNormal(env, was[k], at[k], y0 + (sag ? sag[k] : 0), h);
    if (!normal) continue;
    const [nx, nz] = normal, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const nu = nx * fx + nz * fz, nl = nx * fz - nz * fx;
    const arm = s.wb * (k < 2 ? s.cg : s.cg - 1), left = (k % 2 ? -0.5 : 0.5) * s.track;
    const lever = arm * nl - left * nu, vn = -(c.v * nu + c.vl * nl + c.r * lever);
    if (vn <= 0) continue;
    // A fast slide can trip over the leading side. Use the actual edge even when a long substep
    // makes the average slope along the wheel's path as shallow as a ramp.
    if (h > TUMBLE.kerb && c.vl * left > 0 && Math.min(-c.vl * nl, vn) > tripV(s)) {
      const speed = Math.abs(c.vl);
      trip(c, s, Math.sign(c.vl), speed);
      return speed * 0.4;
    }
    const lip = clamp((Math.abs(h) - 0.04) / (0.32 * s.wheelR), 0, 1);
    const feel = lip * Math.sqrt(clamp(vn / 11, 0, 1));
    if (h < 0) {
      c.kerbDrop ??= [0, 0, 0, 0];
      c.kerbDrop[k] = 0.7 * feel;
      continue;
    }
    const side = nl * left < 0 ? nl * nl : 0;   // only the leading sidewall catches
    const q = 1 - (1 - clamp(h / s.wheelR - KERB.soft, 0, 1)) ** 2;
    const share = k < 2 ? 1 - s.cg : s.cg;
    const j = share * vn * Math.min(1, vn / 3) * ((1 - side) * q * KERB.hit / 2 + side * lip * KERB.side);
    du += j * nu; dl += j * nl; turn += j * lever;
    c.kerb = Math.max(c.kerb, feel);
    const hard = vn * q * KERB.wear; if (hard > (c.strike?.[1] || 0)) c.strike = [k, hard];
    knock = Math.max(knock, 0.35 * vn * q);
  }
  if (!du && !dl && !turn) return knock;
  c.v += du; c.vl += dl;
  c.r += clamp(turn / (s.wb * s.wb * s.cg * (1 - s.cg)), -0.6, 0.6);
  // The side impulse acts below the centre of mass. The suspension absorbs part of the roll.
  c.rollRate -= clamp(0.5 * dl * s.hcg / (s.track / 2) ** 2, -1.6, 1.6);
  return knock;
}

export function driveStep(c, inp, dt, env) {
  c.kerb = 0;   // strongest tyre thud this frame, separate from damage and crash sounds
  const S = CAR_SPEC[c.kind]; if (!S || !(dt > 0)) return 0;
  if (!c.wy || !c.loads) c.kerbDrop = null;
  let knock = 0;
  for (const k of ['v', 'vl', 'r', 'ws', 'wd', 'steer', 'key', 'pitch', 'roll', 'vy', 'pitchRate', 'rollRate', 'ax', 'ay', 'slip', 'spin', 'spinR', 'shiftT', 'esc', 'bc', 'gas', 'rev', 'held', 'shaft', 'shaftV', 'boost']) c[k] = c[k] || 0;
  if (c.gear == null) c.gear = 0;
  c.brakePedal ??= 0;
  c.stood ??= TURN;
  c.wheelSpin ??= [c.spin, c.spin, c.spinR, c.spinR];
  const contacts = wheelSpots(c);
  if (!c.wy) c.wy = contacts.map(([x, z]) => env.ground(x, z, c.y));
  if (!c.loads) { c.loads = [0, 0, 0, 0]; suspensionStep(c, S, c.wy, 0); }
  const str = clamp(inp.str || 0, -1, 1), hand = !!inp.hand, dsc = inp.dsc !== false;
  c.wearT = (c.wearT || 0) + dt;
  const bent = 1 - 0.08 * clamp(c.dmg || 0, 0, 1), W = driveWear(c, c.v, c.wearT), massK = S.mass / ladenMass(c);   // the bent body costs a little grip, the broken parts the rest (server/breakdown.mjs)
  const lat = dsc ? [DSC.lat, DSC.lat] : [DRIFT.front, DRIFT.rear];   // how much of the side the front and the rear tyres hold
  { const k = S.hand * (Math.abs(str) < Math.abs(c.key) || str * c.key < 0 ? 1.6 : 1) * dt; c.key += clamp(str - c.key, -k, k); }   // the driver's hands on the wheel: a key turns it over S.hand, it runs back by itself quicker
  const L = S.wb, a = L * S.cg, b = L - a;
  const surf = env.road ? contacts.map(([x, z], i) => +env.road(x, z, c.wy[i]) || 0) : [1, 1, 1, 1];
  const paved = surf.map(k => Number(k > 0));
  const wet = env.wet ? contacts.map(([x, z]) => env.wet(x, z)) : null;
  c.rail = env.rail ? contacts.map(([x, z], i) => env.rail(x, z, c.wy[i]) > 0.02) : null;
  const film = 1 + SURF.film * clamp((Math.abs(c.v) - 14) / 20, 0, 1);   // the faster, the less water gets out from under the tyre
  const mu = surf.map((k, i) => (k ? S.mu * (k === 2 ? SURF.setts : 1) : S.muOff) * (wet ? 1 - wet[i] * (k === 2 ? SURF.wetSetts : k ? SURF.wet : SURF.wetOff) * film : 1) * bent * (W.grip ? W.grip[i] : 1) * (c.rail?.[i] ? 0.82 : 1));
  if (!c.tumble && Math.abs(c.roll) > 1.2) startTumble(c, S, 0);   // taken over on its side (put back there by the server)
  if (c.tumble) return tumbleStep(c, S, inp, dt, env);
  c.calm = Math.min(9, (c.calm ?? 9) + dt);
  const frontLoad = c.loads[0] + c.loads[1];
  const frontMu = frontLoad > 0 ? (c.loads[0] * mu[0] + c.loads[1] * mu[1]) / frontLoad : S.mu;
  const u0 = c.v, speed = Math.hypot(u0, c.vl);
  const dry = W.dead || (c.fuel != null && c.fuel <= 0);
  // Both pedals at a standstill hold the front brakes. Only releasing the brake under power launches the car.
  const burnout = !!inp.burnout && !dsc && !hand && !dry && !c.air && speed < 0.6 && Math.abs(c.r) < 0.3 &&
    frontLoad > 0 && c.loads[2] + c.loads[3] > 0 && W.brake > 0;
  const thr = burnout ? 1 : clamp(inp.thr || 0, -1, 1);
  if (c.burnout && !burnout && (thr <= 0 || hand || dry)) c.ws = c.gas = c.shaft = c.shaftV = 0;
  c.burnout = burnout;
  const slow = clamp((DONUT.full + DONUT.fade - speed) / DONUT.fade, 0, 1);
  const donut = !dsc && !dry && u0 >= 0 && c.gear >= 0
    ? slow * slow * (3 - 2 * slow) * clamp((Math.abs(c.key) - 0.35) / 0.35, 0, 1) * clamp((thr - 0.1) / 0.4, 0, 1) : 0;
  // Self-align the front wheels progressively as the front axle slips (below highway speed, or in a slide). Releasing the steering unwinds a slide.
  const frontAngle = u0 > 1.5 ? Math.atan2(c.vl + c.r * a, u0) : 0, bf = frontAngle * clamp((u0 - 1.5) / 2.5, 0, 1);
  // Full lock for parking. At speed a held key asks for a radius the tyres can actually follow (v² / lateral acceleration).
  const sMax = Math.atan(1 / (1 / Math.tan(S.steer * W.lock) + u0 * u0 / (L * GT * frontMu * lat[0] * 1.15)));
  const hs = clamp((Math.abs(u0) - HS0) / HSW, 0, 1);
  const tail = u0 > 3 ? Math.abs(Math.atan2(c.vl - c.r * b, u0)) : 0;   // how far the rear axle goes off the nose: 0 while it rolls, the tight circle of a full lock too
  const sl = clamp((dsc ? tail - 0.12 : Math.abs(bf) - 0.05 - SLT * hs) / 0.15, 0, 1);   // 0: the tyres grip, 1: the car slides
  const key = W.aside ? clamp(c.key + W.aside, -1, 1) : c.key;   // bent steering, a flat tyre: the car goes aside by itself
  const gripSteer = (key * sMax + bf * (0.85 - 0.35 * Math.abs(key))) * (1 - hs) + key * (sMax + AH) * hs;
  const slideSteer = bf + key * Math.max(sMax, DRIFT.bite);
  const lim = S.steer + (S.lock - S.steer) * sl;
  const roadSteer = gripSteer + (slideSteer - gripSteer) * sl;
  // Follow the front axle all the way into countersteer. Turning in, cap the extra lock: a tyre across its
  // path scrubs off the launch. At 0.16 rad of slip it still has nearly its peak side grip.
  const circleSteer = key * DRIFT.bite + (bf * key < 0 ? frontAngle : clamp(bf, -DRIFT.bite, DRIFT.bite));
  const want = clamp(roadSteer + (circleSteer - roadSteer) * donut, -lim, lim);
  const steerStep = ((sMax + AH * hs) * (8 - 2 * Math.abs(str)) + 3 * sl) * dt;
  c.steer += clamp(want - c.steer, -steerStep, steerStep);
  /* the gearbox: an automatic; the reverse from a crawl with the brake held. It changes up by the road's speed, not by
     the wheels spinning, and holds its gear through a drift (on the limiter, as a driver would); down by the wheels' own
     turning, but a locked tyre cannot request a downshift below the gear for the road speed */
  // DSC eases the gas in a full bend (it goes round at its speed instead of running wide) and when the tail steps out
  const ease = dsc ? clamp(1 - 3 * Math.max(0, tail - DSC.hold - 0.03), 0.15, 1) : 1, most = dsc ? S.accel - (S.accel - DSC.pull) * Math.abs(c.key) * clamp((u0 - 5) / 5, 0, 1) : Infinity;
  const drifting = c.slip > 0.35 || (Math.abs(u0) > 3 && Math.abs(c.vl) > Math.abs(u0) * 0.2);
  // Only loaded drive wheels count. Keep the existing response on grass and setts, in reverse and on the brakes.
  const four = S.drive === '4wd';
  let asphalt = 0;
  if (thr >= 0 && !hand && !burnout && !dry && c.gear >= 0) {
    let load = 0;
    for (let k = four ? 0 : 2; k < 4; k++) {
      load += c.loads[k];
      if (surf[k] === 1) asphalt += c.loads[k];
    }
    if (load) asphalt /= load;
  }
  const press = asphalt * clamp(2 * thr - 1, 0, 1);
  // A car rolling back down a hill in a forward gear takes the gas as gas (the clutch slips it forward), not as the
  // brake: only a car backing in the reverse brakes on the gas key, and only one going forward on the brake key
  // Braked to a stand it stands for TURN: the body rocks back, the driver changes over. A car that stood goes at once
  c.stood = Math.abs(u0) < 0.5 ? c.stood + dt : 0;
  const gear0 = c.gear, turned = c.stood >= TURN;
  if (thr < -0.05 && !hand && (c.gear < 0 || u0 < -0.5 || (u0 < 0.5 && turned))) c.gear = -1;
  else if (c.gear < 0 && (thr > 0.05 ? u0 > 0.5 || (u0 > -0.5 && turned) : u0 > 0.5)) c.gear = 0;
  if (c.gear >= 0) {
    const ru = gearRpm(S, u0, c.gear), rw = gearRpm(S, Math.max(0, u0 + Math.max(0, c.ws)), c.gear);
    // Lifting before getting back on the gas should not prompt an upshift and an immediate kickdown.
    const hold = thr > 0.6 || (thr < 0.05 && asphalt > 0.5);
    if (c.gear < S.gears.length - 1 && !c.shiftT && ru > S.red * (drifting ? 0.98 : hold ? 0.93 : 0.7)) { c.gear++; c.shiftT = S.shift; }
    // down as the revs fall, and for the pedal on the floor (the kickdown), if the lower gear has room to pull
    else if (c.gear > 0 && (rw < S.idle + (S.red - S.idle) * 0.22 || (thr > 0.8 && !c.shiftT && !drifting && !c.air && gearRpm(S, u0, c.gear - 1) < S.red * 0.72))) { c.gear--; c.shiftT = S.shift * 0.6; }
  }
  c.shiftT = Math.max(0, c.shiftT - dt);
  const gr = c.gear < 0 ? S.gears[0] * 0.95 : S.gears[c.gear], kr = gr * S.fin * RPM / S.wheelR;   // kr: the engine's revs per m/s of the driven wheels
  /* the clutch in the first gear and the reverse: below the revs the engine keeps pulling away (idle, more with the gas)
     it slips — the engine turns by its own and pulls through the clutch's friction, the wheels roll free of its
     inertia, and with the gas off it neither drives nor brakes: a car let go on a slope rolls away under its own
     weight. The driver lets the clutch in progressively (c.clutch), so the gas comes in smoothly, and
     presses it again when the car stops */
  const pedal = c.gear < 0 ? Math.max(0, -thr) : Math.max(0, thr), gasWay = c.gear < 0 ? -1 : 1;
  const quick = !dsc && c.gear >= 0 && !dry && !hand;
  const open = (quick ? DRIFT_GAS.open : GAS[0]) + ASPHALT.open * press;
  c.gas += clamp(pedal - c.gas, -GAS[1] * dt, open * dt);
  const gas = c.gas;
  // Keep the tight drift circle and the top end of each car. Lower-powered engines gain less.
  const midrange = clamp((0.82 - speed / S.maxV) / 0.42, 0, 1);
  const roadPull = press * gas * midrange * (1 - donut) * Math.min(1, S.accel / 10);
  /* the revs of an engine let off the wheels, by the weight of its flywheel (S.fly): c.held — those it pulls away with in the
     first gear and the reverse (at a stand on the handbrake the gas alone turns it up), c.rev — how much faster it still
     turns than the new gear asks after a change: it falls while the clutch is out, and the clutch takes the rest to the wheels */
  const revShare = (quick ? DRIFT_GAS.flare : 0) + press * (quick ? 0.05 : 0.32);
  const flare = c.gear === 0 ? Math.max(0, revShare * (S.red - S.idle) - 1800) * clamp((7 - speed) / 5, 0, 1) * gas : 0;
  const heldAsk = S.idle + (hand && Math.abs(u0) < 1 ? 0.75 * (S.red - S.idle) : 1800 + flare) * gas;
  c.held = Math.max(S.idle, c.held + clamp(heldAsk - c.held, -S.fly * FALL * dt, S.fly * dt));
  const heldRpm = c.held, rimRpm = Math.abs(u0 + (c.gear < 0 ? -1 : 1) * c.ws) * kr;
  const couple = c.gear > 0 ? 1 : clamp((rimRpm - heldRpm + 300) / 300, 0, 1);   // 1: the clutch no longer slips
  c.clutch ??= Math.abs(u0) > 2 ? 1 : 0;
  if (couple >= 1) c.clutch = 1;
  else if (gas > 0.05 && !hand) {
    const takeUp = (quick ? DRIFT_GAS.clutch : 0.3) * (1 - ASPHALT.clutchCut * press);
    c.clutch = Math.min(1, c.clutch + dt / takeUp);
  }
  else if (rimRpm < S.idle) c.clutch = Math.max(0, c.clutch - dt / 0.15);
  /* the petrol (c.fuel, litres; none given — it does not end). The last half litre does not reach the pump all the time: the
     engine stutters. With the tank dry it is dead, and the gas turns the starter in the first gear: the car crawls */
  const gasp = !dry && (W.cut || (c.fuel < 0.5 && Math.sin(c.fuel * 260) > 0.2));
  c.miss = gasp;
  let work = 0;
  const Je = 0.3 * (gr / S.gears[0]) ** 2;
  if (c.gear !== gear0 && c.gear >= 0 && gear0 >= 0) c.rev = c.rpm ? c.rpm - Math.max(rimRpm, c.gear ? 0 : heldRpm) : 0;
  let shove = 0;
  if (c.shiftT) c.rev = c.rev > 0 ? Math.max(0, c.rev - S.fly * FALL * dt) : Math.min(0, c.rev + S.fly * dt);   // the clutch out; down a gear the driver blips the gas
  else if (c.rev) {
    const most = GRAB * S.accel * gr / S.gears[0] * (c.rev > 0 ? 1 : 0.4), all = Je * Math.abs(c.rev) / kr / dt;
    shove = Math.sign(c.rev) * Math.min(most, all) * (hand || dry ? 0 : 1); c.rev -= Math.sign(c.rev) * Math.min(Math.abs(c.rev), most * kr / Je * dt);
  }
  // the turbocharger: spun by the exhaust from a third of the revs up, late on the gas
  if (S.turbo) { const ask = gas * clamp(((c.rpm || S.idle) / S.red - 0.3) / 0.25, 0, 1); c.boost += (ask - c.boost) * Math.min(1, dt / (ask > c.boost ? S.turbo[1] : 0.12)); }
  const blown = S.turbo ? 1 - S.turbo[0] * (1 - c.boost) : 1;
  const J = 0.1 + Je * couple;   // the driven wheels, with the engine behind them once the clutch is in: their inertia as a share of the car's mass
  // the engine's revs at the driven wheels' turning (rw) and its pull at them (m/s², per kilogram of the car)
  const engine = rw => {
    let rpm = rw;
    if (c.gear <= 0) rpm = Math.max(rpm, heldRpm);   // pulling away the clutch slips: the engine keeps its revs
    rpm = Math.max(rpm, S.idle);
    let f = 0;
    if (!c.shiftT && !hand) {
      if (c.gear >= 0) f = gas * blown * S.accel * torque(S, Math.min(rpm, S.red)) * gr / S.gears[0] * clamp((S.red - rpm) / 150, 0, 1);   // the limiter: the pull fades over the last 150 rpm and holds the revs there
      else f = -gas * S.accel * 0.8 * Math.max(0, 1 - (u0 / S.rev) ** 2);
      f *= c.clutch + (1 - c.clutch) * couple;
      if (c.gear >= 0) f = Math.min(f * ease * (1 + ASPHALT.torque * roadPull), most);
      f *= W.pull * massK;   // a broken engine pulls weaker; people in the seats add mass
    }
    if (dry) f = hand || Math.abs(thr) < 0.05 ? 0 : (thr > 0 === c.gear >= 0 ? 1.1 * thr * clamp(1.6 - Math.abs(u0), 0, 1) : 0);
    else if (gasp) f = 0;
    return [rpm, f];
  };
  const brakeDemand = thr < -0.05 && c.gear >= 0 && (u0 > 0.5 || !hand) ? -thr : thr > 0.05 && c.gear < 0 ? thr : 0;   // (a stand before the other way too)
  // the engine brakes with the gas off, once the clutch is in (above the idle revs in the gear)
  const eb = Math.abs(thr) < 0.05 && c.gear >= 0 && Math.abs(u0) > 1 ? EB * gr * (0.45 + 0.55 * Math.min(1, gearRpm(S, u0, c.gear) / S.red)) * clamp((gearRpm(S, u0, c.gear) - S.idle) / 600, 0, 1) : 0;
  const swing = (34 - 12 * S.slack) * (1 + ASPHALT.windup * press), quiet = 2 * (0.85 - 0.5 * S.slack) * swing;   // the driveline: how quick it winds up and how soon it is quiet
  const slideAsk = !dsc && Math.abs(c.key) > 0.35 && thr > 0.35;
  const frontShare = four ? (dsc ? 0.5 : slideAsk ? 0.06 * (1 - donut) : 0.32) : 0;
  const staticFront = GT * (1 - S.cg) / 2, staticRear = GT * S.cg / 2;
  // Scale ground speed by each car's first-gear redline, independent of shifts and clutch slip.
  const firstRate = gearRpm(S, 1, 0) / S.red;
  const grassGain = 0.5 * (S.mu / S.muOff - 1);   // at most halfway from grass to pavement
  const grip = [0, 0, 0, 0];
  const hadFootBrake = !!c.brakeRim;
  const t2 = S.track / 2, rearF = [0, 0], rearK = [0, 0], rearS = [0, 0];   // the driven wheels apart: pull, its stiffness, the smoke
  const n = Math.min(14, Math.max(Math.ceil(dt * 120), Math.ceil(speed * dt / 0.25))), h = dt / n;
  let sumU = 0, sumL = 0, slip = 0, spinV = c.v, rearSlip = null;
  const rearSpin = [0, 0];
  let esc = 0;
  for (let i = 0; i < n; i++) {
    const u = c.v, vl = c.vl, r = c.r, way = Math.hypot(u, vl), rolls = clamp(way - 1, 0, 1);
    let Fu = 0, Fl = 0;
    rearSlip = null;
    c.brakePedal += clamp(brakeDemand - c.brakePedal, -12 * h, 7 * h);
    const brake = c.brakePedal * S.brake * W.brake * massK;
    /* the pull comes to the wheels through the shafts, which wind up under it: the gas put on or let go makes the car nod
       and swing on them, the more the older it is. The engine's own braking pulls them the other way */
    const f = brake ? 0 : engine((u + c.ws) * kr)[1];
    work += Math.abs(f * (Math.abs(u) + c.ws)) * h;
    if (brake || hand) { c.shaft = c.shaftV = 0; }
    else {
      const ask = f + shove - Math.sign(u) * eb;
      c.shaftV += (swing * swing * (ask - c.shaft) - quiet * c.shaftV) * h; c.shaft += c.shaftV * h;
      if (!ask && Math.abs(c.shaft) < 0.01 && Math.abs(c.shaftV) < 0.1) c.shaft = c.shaftV = 0;
    }
    const drive = c.shaft;
    // At a crawl a driven tyre can dig into the turf. Fade that extra grip as the car or the wheel
    // speeds up. Scale the actual contact so rain, wear and the load on each side still matter.
    const bite = grassGain * clamp(drive * gasWay / 5, 0, 1);
    for (let k = 0; k < 4; k++) {
      const front = k < 2;
      grip[k] = front ? tyreGrip(c.loads[k], staticFront, mu[k]) : S.rg * tyreGrip(c.loads[k], staticRear, mu[k]);
      if (bite && !paved[k] && (!front || frontShare)) {
        // Reverse already applies a fixed sliding penalty when the axle spins.
        const spin = c.gear < 0 ? 0 : front ? c.wsF || 0 : Math.max(0, c.ws);
        grip[k] *= 1 + bite * clamp(1.25 - 2.5 * (way + spin) * firstRate, 0, 1);
      }
    }
    // A locked wheel still has to spin back up after pedal release. Apply gas through the same contact until it rolls.
    const recovering = !brake && c.brakeRim && !hand && Math.abs(u) > 1 && c.brakeSlip.some((slip, k) => slip > KP && grip[k] > 0.35);
    const braked = brake || recovering ? serviceBrakes(c, S, grip, lat, S.abs || dsc, brake, drive, hand, h) : null;
    const wheel = c.gear >= 0 && !hand && !braked;
    if (!braked) {
      c.brakeRim = null;
      if (hand) {
        c.brakeSlip ??= [0, 0, 1, 1];
        c.brakeSlip[0] = c.brakeSlip[1] = 0;
        c.brakeSlip[2] = c.brakeSlip[3] = 1;
      } else c.brakeSlip = null;
    }
    if (burnout && wheel) {
      // The rear tyres spin against the road. Keep their inertia, engine load and rev limiter for the launch.
      c.v = c.vl = c.r = c.wd = 0;
      const drag = 0.45 * (grip[2] + grip[3]);
      spinV = c.ws = clamp(c.ws + (drive - drag) * h / J, 0, S.red / kr);
      rearSlip = rearS;
      slip = rearS[0] = rearS[1] = clamp((spinV - 0.5) / 4, 0, 1);
    } else if (!c.air) {
      const loads = c.loads;
      const Ff = grip[0] + grip[1], Fr = grip[2] + grip[3];
      const sd = Math.sin(c.steer), cd = Math.cos(c.steer);
      // the front axle: its own frame turned by the steering
      const fu = u * cd + (vl + r * a) * sd, fl = -u * sd + (vl + r * a) * cd;
      let fx = drive * frontShare;
      if (four) {   // the front axle turns by its own: more pull than grip spins the front wheels, and they hold the side worse
        c.wsF = c.wsF || 0;
        if (Math.abs(fx) > Ff) { c.wsF = Math.min(8, c.wsF + (Math.abs(fx) - Ff) * 2 * h); fx = Math.sign(fx) * Ff * 0.95; }
        else { c.wsF -= clamp(c.wsF, -14 * h, 14 * h); if (Math.abs(fx) > Ff * 0.95) fx = Math.sign(fx) * Ff * 0.95; }
      } else {
        c.wsF = 0;
        if (Math.abs(fx) > Ff * 0.95) fx = Math.sign(fx) * Ff * 0.95;   // the front wheels are not locked: the driver eases off at the edge
      }
      const capF = lat[0] * Math.sqrt(Math.max(0, Ff * Ff - fx * fx)) * (four && c.wsF > 1.2 ? 0.94 : 1);
      const fy = clamp(-Ff * lat[0] * tyre(Math.atan2(fl, Math.max(Math.abs(fu), 1.5))), -capF, capF);
      // the rear axle
      const rl = vl - r * b;
      let rx, ry, kf = 0, kt = 0, fe = 0;
      if (braked) {
        rx = ry = 0;   // all four forces and their moments come from serviceBrakes
        slip = Math.max(slip, braked.skid);
      } else if (hand) {   // locked: the tyres slide against the way the axle goes
        const sp = Math.hypot(u, rl), k = sp > 1e-3 ? Fr * 0.8 * Math.min(1, sp / 0.6) / sp : 0;
        rx = -u * k; ry = -rl * k;
        c.ws -= clamp(c.ws, -16 * h, 16 * h);
        slip = Math.max(slip, clamp((sp - 2) / 6, 0, 1));
      } else if (wheel) {
        /* the driven wheels turning by their own, ws faster than the road: the tyre's slip along it (ws, its peak KP of
           the speed) and across it (the axle's side speed, its peak at 11°) make one slip, and the tyre pulls against
           it with the grip of that slip — the friction circle. Gripping, a touch of gas takes a little of the side
           hold; given more gas than the grip the wheels spin up, the pull turns along the car and the tail lets go —
           the more spin, the less side hold, so the gas sets the drift's angle; off the gas the wheels slow to the
           road and the tail grips again */
        const V = Math.max(Math.abs(u), 1.5), y = rl / (AP * V);
        // Stay on the rising side of the traction curve, reserving part of the tyre force for lateral load.
        // Only a sliding rear axle can sustain a power slide. Straightening up lets the wheels bite again under power.
        const cornerDemand = Math.min(1, Math.abs(y));
        const rearLoad = loads[2] + loads[3];
        const rearRoad = rearLoad > 0 ? (loads[2] * paved[2] + loads[3] * paved[3]) / rearLoad : 0;
        const gripSlip = (0.85 + 0.25 * (1 - rearRoad)) * Math.sqrt(1 - 0.95 * cornerDemand * cornerDemand);
        // With DSC off, keep the extra straight-line launch spin on pavement. On grass let steering or a slide request it.
        const launchSlip = (0.4 - 0.1 * press) * rearRoad * clamp((9 - u) / 4, 0, 1);
        const holdSlide = dsc ? 0 : Math.max(0, thr) * Math.max(Math.abs(c.key), clamp((Math.abs(rl) / V - 0.14) / 0.2, 0, 1), launchSlip);
        // Allow the rims to spin up from rest and keep pulling as the rear swings out. A limit based on V alone
        // cut the torque just when sideways slip took most of the rear tyres' grip.
        const spin = donut * (3 + 0.6 * Math.abs(rl)) * clamp((DONUT.full - way) / (DONUT.full - DONUT.pace), 0, 1);
        const wsMax = KP * V * (gripSlip + 4.5 * holdSlide) + spin, band = 0.25 * wsMax;
        /* each wheel of the axle on its own patch of road: the inner one goes slower in a turn (u ∓ t2·r). The
           differential's spin e (0: each wheel rolls its own path) adds to the left wheel's spin and takes from the
           right one's; each pulls against its own slip with its own grip */
        // the tail slides (the smoke, the marks, the squeal) past a slip angle near the tyre's peak, not in a fast grip bend
        const e = c.wd + t2 * r, side = clamp((Math.abs(rl) - Math.max(1.6, 0.12 * Math.abs(u))) / 5, 0, 1);
        /* the traction control eases the gas by the spin of the wheels as they are loaded: a wheel lifting off the road
           counts less and less, one on the grass beside a wheel on the asphalt hardly at all — the driver keeps his foot
           down and it spins by itself, several times the launch slip; the engine's revs (the cage, ws) are kept from
           running away all the same */
        let f0 = drive * (1 - frontShare);
        if (rearLoad > 0 && f0 > 0) {
          const wL = loads[2] * (paved[2] ? 1 : 0.25), wR = loads[3] * (paved[3] ? 1 : 0.25);
          const tilt = wL + wR > 0 ? (wL - wR) / (wL + wR) : 0, held = c.ws + tilt * e, guard = Math.max(2.5 * wsMax, 3), gband = 0.25 * guard;
          let cut = 1;   // kf, kt: how fast the eased pull falls with the cage's spin and with the differential's (implicit below)
          if (held > wsMax - band) { cut = clamp((wsMax - held) / band, 0, 1); if (held < wsMax) { kf = f0 / band; kt = kf * tilt; } }
          if (c.ws > guard - gband && (guard - c.ws) / gband < cut) { cut = clamp((guard - c.ws) / gband, 0, 1); kf = c.ws < guard ? f0 / gband : 0; kt = 0; }
          f0 *= cut;
        }
        fe = f0;
        rx = ry = 0;
        for (let k = 0; k < 2; k++) {
          const Vk = Math.max(Math.abs(u + (k ? t2 : -t2) * r), 1.5), x = (k ? c.ws - e : c.ws + e) / (KP * Vk), yk = rl / (AP * Vk);
          const p = grip[2 + k] * pk(Math.hypot(x, yk));
          // Use the extra bite along the tread only. The tyre still shares its grip with cornering.
          const dryGrip = surf[2 + k] === 1 && x > 0 ? ASPHALT.grip * (1 - (wet?.[2 + k] || 0)) : 0;
          const along = p * (1 + dryGrip * roadPull * (1 - cornerDemand));
          rearF[k] = along * x; rearK[k] = along / (KP * Vk); rx += rearF[k]; ry -= p * yk * lat[1];
          rearS[k] = Math.max(side, clamp((x - 1.6) / 3, 0, 1));   // the spin smokes past the traction control's launch slip
        }
        /* the pulls meet at the middle of the axle, as the side forces do in this bicycle model: the differential shares
           the torque and the speeds between the wheels, the drift's balance (KD, S.beta) stays as tuned */
        rearSlip = rearS;
        slip = Math.max(slip, rearS[0], rearS[1]);
      } else {   // reverse: the wheels roll with the road, up to their grip
        const wantX = drive * (1 - frontShare);
        let cap;
        if (drive && Math.abs(wantX) > Fr) c.ws = Math.min(10, c.ws + (Math.abs(wantX) - Fr) * 5 * h);   // more pull than grip: the wheels spin up
        else c.ws -= clamp(c.ws, -16 * h, 16 * h);
        if (c.ws > 0.3) { rx = Math.sign(wantX) * Fr * 0.88; cap = Fr * (0.7 - 0.3 * Math.min(1, c.ws / 6)); }   // spinning tyres pull at their sliding grip and hold the side worse
        else if (Math.abs(wantX) > Fr) { rx = Math.sign(wantX) * Fr * 0.85; cap = Fr * 0.35; }   // the driven tyres slip
        else { rx = wantX; cap = Fr > 0 ? Fr * (1 - 0.6 * (rx / Fr) ** 2) : 0; }   // the pull takes its share of the grip
        ry = clamp(-Fr * tyre(Math.atan2(rl, Math.max(Math.abs(u), 1.5))), -cap, cap) * lat[1];
        slip = Math.max(slip, clamp((Math.abs(rl) - 1.6) / 5, 0, 1), clamp((c.ws - 1) / 6, 0, 1));
      }
      slip = Math.max(slip, clamp((Math.abs(fl) - Math.max(2.5, 0.14 * Math.abs(fu))) / 9, 0, 0.6));   // the front scrubbing wide squeals too
      Fu = braked ? braked.forward : rx + fx * cd - fy * sd;
      Fl = braked ? braked.lateral : ry + fy * cd + fx * sd;
      let yawMoment = braked ? braked.moment : a * (fy * cd + fx * sd) - b * ry;
      if (!braked && u > 1) {   // each patch pulls across its own slip; the left-right difference turns the car
        const t2s = S.track / 2; let yawW = 0, FlW = 0;
        for (let k = 0; k < 4; k++) {
          const front = k < 2, arm = front ? a : -b, side = k % 2 ? t2s : -t2s;
          const uk = u + side * r, vk = vl + arm * r, sd = front ? Math.sin(c.steer) : 0, cd = front ? Math.cos(c.steer) : 1;
          const along = uk * cd + vk * sd, across = -uk * sd + vk * cd;
          const fy = -grip[k] * lat[front ? 0 : 1] * tyre(Math.atan2(across, Math.max(Math.abs(along), 1.5)));
          const bodyY = fy * cd, bodyX = -fy * sd;
          FlW += bodyY; yawW += arm * bodyY + side * bodyX;
        }
        const w = dsc ? 0.18 : 0.02;
        Fl = Fl * (1 - w) + FlW * w;
        yawMoment = yawMoment * (1 - w * 1.2) + yawW * (w * 1.2);
      }
      let rolling = 0;
      // The full rolling resistance of grass builds up with speed, leaving enough pull to start uphill.
      const slowGrass = clamp(1.25 - 2 * way * firstRate, 0, 1);
      const grassRoll = (S.rollOff + S.offK * Math.abs(u)) * (1 - 0.55 * slowGrass);
      for (let k = 0; k < 4; k++) rolling += loads[k] / GT * ((paved[k] ? S.roll : grassRoll) + (W.drag ? W.drag[k] : 0));
      const grade = Ff && Fr ? (c.wy[0] + c.wy[1] - c.wy[2] - c.wy[3]) / (2 * L) : 0, pull = GT * Math.sin(Math.atan(grade)) * 0.9;
      // at a crawl the slope under the wheelbase pulls the car; under way it pays for its climb with its own speed (climb, below)
      const drag = Math.sign(u) * Math.min(Math.abs(u) / h, rolling + S.cd * u * u) + pull * (1 - rolls);
      let u1 = u + (Fu - drag + r * vl) * h;
      if (brake && u1 * u < 0) u1 = 0;   // the brake stops the car, it does not drive it back
      c.v = u1; c.vl = vl + (Fl - r * u) * h; c.r = r + yawMoment / (a * b) * h;
      /* the electronics turn the body (DSC, DRIFT): the turn rT wanted of it — with DSC on, the bend the steering asks for,
         as tight as the tyres hold, and the tail back behind the nose; off, the way the car goes turning (path) and the
         slide brought to the angle the keys ask for. As strong as the wheels are loaded; a pulled handbrake is let do its work */
      if (u > 0.5 && way > 3 && !hand) {
        const bt = Math.atan2(vl, u), br = Math.atan2(rl, u), load = Math.min(1, (loads[0] + loads[1] + loads[2] + loads[3]) / GT) * clamp((way - 3) / (4 - 2 * donut), 0, 1);
        if (dsc) {
          const over = Math.sign(br) * Math.max(0, Math.abs(br) - DSC.hold), tight = Math.min(Math.tan(S.steer) / L, 0.9 * GT * frontMu * lat[0] / (u * u));
          const rT = u * key * tight + 5 * over;
          c.r += load * clamp(DSC.yaw * (rT - r), -DSC.cap, DSC.cap) * h;
          esc = Math.max(esc, load * clamp((Math.abs(br) - DSC.hold - 0.03) / 0.08, 0, 1));
        } else {
          // A powered tight turn can start the slide. Build up the angle as the car gets moving.
          const slide = Math.max(donut, clamp((Math.abs(br) - 0.09) / 0.12, 0, 1)), path = (u * Fl - vl * Fu) / (way * way);
          const want = -c.key * S.beta * (DRIFT.angle + DRIFT.angleK * Math.max(0, thr) + DONUT.angle * donut) * clamp((way - 3) / 3, 0, 1);
          // Let go, a wide slide closes slowly by itself (lazy), a little sooner out of a tight circle. The key the other way catches
          // it at once; its last degrees close at the full rate too, and a circle held on the gas is left as it is.
          const beta = DRIFT.beta + DONUT.beta * donut, home = DRIFT.homeOff + (DRIFT.home - DRIFT.homeOff) * clamp(2 * thr, 0, 1);
          const wide = bt * want >= 0 && Math.abs(bt) > Math.abs(want) ? clamp((Math.abs(bt) - 0.14) / 0.2, 0, 1) * (1 - donut) * (1 - 0.35 * slow) : 0;
          const lazy = wide * (1 - clamp(3 * Math.sign(bt) * (bt > 0 ? Math.max(key, str) : Math.min(key, str)), 0, 1));
          const rT = path + (beta + (home - beta) * lazy) * (bt - want);
          c.r += slide * load * clamp(DRIFT.yaw * (rT - r), -DRIFT.cap, DRIFT.cap) * h;
          if (wheel && thr > 0 && !dry && !gasp && !c.shiftT) {
            // Replace speed lost to scrub, easing off as the circle opens so successive loops stay tight.
            const help = DRIFT.push + donut * clamp((DONUT.pace - way) * 2, -DRIFT.push, DRIFT.push);
            const push = Math.min(Fr, help * W.pull * massK) * slide * load * thr * clamp((S.maxV * 0.6 - way) / 5, 0, 1) * h;
            c.v += push * u / way; c.vl += push * vl / way;
          }
        }
      }
      if (wheel) {
        /* the spin: the engine's pull against the tyres' (implicit, so the stiff tyres do not ring), up to the limiter.
           Two motions: the cage (ws) with the engine behind it (J) against both tyres, and the wheels turning against
           each other (e) with only their own rims (2·JW) — the light one, so a wheel that loses its grip spins up at once.
           The differential's friction biases the torque towards the wheel that grips, up to its share of the drive: it
           does not hold the rims together in a turn (each still rolls its own path), only against one of them slipping */
        const kL = rearK[0], kR = rearK[1], e = c.wd + t2 * r;
        const A = J + h * (kL + kR + kf), B = h * (kL - kR), B1 = B + h * kt, D = 2 * JW + h * (kL + kR), det = A * D - B1 * B;
        const q1 = J * (c.ws - (u1 - u)) + h * (fe + kf * c.ws + kt * e), q2 = 2 * JW * (e + t2 * (c.r - r));
        let e1 = (A * q2 - B * q1) / det;
        const lock = e1 * det / (h * A), cap = S.lsd * Math.abs(fe) + S.pre + S.vlock * Math.abs(e);   // the torque that would keep the slips equal
        e1 -= clamp(lock, -cap, cap) * h * A / det;
        c.ws = clamp((q1 - B1 * e1) / A, -Math.max(0, u1), S.red * 1.01 / kr - u1);
        c.wd = clamp(e1 - t2 * c.r, -30, 30);
      } else if (!braked) {   // locked or reversing: each wheel rolls back onto its own path
        const e = c.wd + t2 * c.r;
        c.wd = e - clamp(e, -16 * h, 16 * h) - t2 * c.r;
      }
      const low = Math.max(0, 1 - Math.hypot(c.v, c.vl) / 2.5) * clamp(1.5 - c.ws / 2, 0, 1) * Math.min(1, (loads[0] + loads[1]) / (GT * b / L));
      if (low > 0) { const k = Math.min(1, h * 14 * low); c.r += (c.v * Math.tan(c.steer) / L - c.r) * k; c.vl -= c.vl * k; }
      // At speed, damp a slide beyond the car's controllable angle.
      // Only going forward: backwards (a car knocked round) the same push spun it on, faster and faster.
      const sp = Math.hypot(c.v, c.vl), bc = betaOf(c), ka = clamp((sp - 5) / 6, 0, 1), back = c.v < 0 ? -1 : 1;
      if (ka && back > 0 && Math.abs(bc) > S.beta) c.r += 6 * ka * (bc - Math.sign(bc) * S.beta) * h;
      // in a slide the angle is damped (the body turns with the way the car goes): the tail does not swing to and fro, the
      // gas and the wheel set the angle; the handbrake's flick is let through. c.bc: the angle after the last step's move
      // (a wall's knock turns the way the car goes: that is not damped)
      // (sliding backwards the angle is read off the tail and grows the other way: back turns the damping round with it)
      c.r += back * KD * (hand ? 0.2 : 1) * ka * clamp((Math.abs(bc) - 0.05) / 0.1, 0, 1) * (bc - c.bc);
      // the handbrake holds a car that has stopped; without it the car stands only where the slope pulls it less than its tyres roll
      if (Math.abs(c.v) < (hand || brake ? 0.3 : 0.05) && (brake || Math.abs(thr) < 0.05) && (hand || Math.abs(pull) <= rolling + brake)) { c.v = 0; if (hand || brake) c.vl = 0; }
      spinV = hand && Math.hypot(u, rl) > 0.3 ? 0 : c.v + (c.gear < 0 ? -1 : 1) * c.ws;   // the locked wheels stand, the spinning ones run ahead of the road
    } else {
      // Momentum keeps its world direction when the chassis turns in flight.
      c.r *= Math.exp(-AIR_R * h);
      const pr = Math.exp(-AIR_PR * h); c.pitchRate = c.pitchRate * pr - 0.7 * c.pitch * h; c.rollRate = c.rollRate * pr - 2.2 * c.roll * h;   // the air steadies it; the wheels catch the landing
      const angle = c.r * h, cos = Math.cos(angle), sin = Math.sin(angle);
      c.v = u * cos + vl * sin; c.vl = vl * cos - u * sin;
      const direction = c.gear < 0 ? -1 : 1, rim = u + direction * c.ws;
      spinV = hand ? 0 : clamp(rim + (gasWay * Math.max(0, gasWay * drive) - Math.sign(rim) * Math.min(brake + eb, Math.abs(rim) * J / h)) * h / J, -S.rev, S.red / kr);
      c.ws = direction * (spinV - c.v);
      if (hand) c.wd = 0;
    }
    if (braked) {
      spinV = (c.brakeRim[2] + c.brakeRim[3]) / 2;
      c.ws = (c.gear < 0 ? -1 : 1) * (spinV - c.v);
      c.wd = (c.brakeRim[2] - c.brakeRim[3]) / 2;
    }
    // each wheel rolls at its own rim's speed: the front ones on their own paths, the driven ones round the differential
    const sd = Math.sin(c.steer), cd = Math.cos(c.steer), stand = spinV === 0 && !braked;
    for (let k = 0; k < 4; k++) {
      const rim = braked ? c.brakeRim[k] : k < 2 ? (c.v + (k ? t2 : -t2) * c.r) * cd + (c.vl + a * c.r) * sd : stand ? 0 : spinV + (k === 2 ? c.wd : -c.wd);
      c.wheelSpin[k] = (c.wheelSpin[k] + rim * h / S.wheelR) % (2 * Math.PI);
      if (k > 1) rearSpin[k - 2] = rim - c.v - (k === 2 ? -t2 : t2) * c.r;
    }
    sumU += Fu; sumL += Fl;
    const was = wheelSpots(c), oyaw = c.yaw;
    c.yaw += c.r * h;
    // the move: a wall stops it, a rise above the car's step is a wall too
    const ox = c.x, oz = c.z, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), lx = -Math.cos(c.yaw), lz = Math.sin(c.yaw);
    c.x += (fx * c.v + lx * c.vl) * h; c.z += (fz * c.v + lz * c.vl) * h;
    const push = env.collide ? env.collide(c) : null;
    if (push) {
      const pl = Math.hypot(push[0], push[1]);
      if (pl > 1e-6) {
        /* the knock of a rigid body: an impulse at the point that met the wall (push[2], push[3] on the map; none given —
           the middle of the car). In the car's frame (u forward, l left) that point goes with the body and its turning;
           the impulse stops its speed into the wall (a little bounce, WALL_E) and the scrape along the wall (up to
           WALL_MU of it) — the farther the line of the knock passes from the centre, the less it slows the car and the
           more it turns it: a corner met nose-on spins the car round, a wall met flat stops it straight, a spinning tail
           that sweeps into a wall is thrown back */
        const nx = push[0] / pl, nz = push[1] / pl, nu = nx * fx + nz * fz, nl = nx * lx + nz * lz;
        let pu = 0, pq = 0;
        if (push.length > 3) { const [qx, qz] = toLocal(c, push[2], push[3]); pu = qx; pq = -qz; }
        const vu = c.v - c.r * pq, vq = c.vl + c.r * pu, vn = vu * nu + vq * nl;
        if (vn < -0.3) {
          knock = Math.max(knock, -vn);
          const K = a * b, rn = pu * nl - pq * nu, jn = -(1 + WALL_E) * vn / (1 + rn * rn / K);
          const tu = -nl, tl = nu, rt = pu * tl - pq * tu, jt = clamp(-(vu * tu + vq * tl) / (1 + rt * rt / K), -WALL_MU * jn, WALL_MU * jn);
          // the turn the knock gives is held to KNOCK_R (a car already spinning faster is not sped up)
          const r0 = c.r, cap = Math.max(KNOCK_R, Math.abs(r0));
          if (-vn > (c.hit?.[4] || 0)) c.hit = [pu, pq, nu, nl, -vn];   // the hardest knock of the frame, for the dent (the page reads and clears it)
          c.v += jn * nu + jt * tu; c.vl += jn * nl + jt * tl; c.r = clamp(r0 + (jn * rn + jt * rt) / K, -cap, cap);
        }
      }
    }
    const at = wheelSpots(c), prev = c.air ? [c.y, c.y, c.y, c.y] : c.wy;
    const still = Math.min(1, Math.hypot(c.v, c.vl) / 2), off = env.bumps ? at.map(([x, z], k) => still * (surf[k] ? roadAt(x, z) : bumpAt(x, z))) : null;
    const sag = flatSag(c, S);   // a flat tyre: the hub nearer to the road
    let hs = at.map(([x, z], k) => env.ground(x, z, prev[k]) + (off ? off[k] : 0) - (sag ? sag[k] : 0));
    if (off) hs.off = off;
    /* how fast the road rises under a tyre: the slope over the last RAMP_PROBE of its way, times its speed. Not the rise
       over the whole substep: at speed a substep runs 25 cm, and a 15 cm kerb crossed in it read as a 31° ramp the
       tyre climbs at 18 m/s — the bump stop then threw the car up at that speed, tens of metres into the air */
    let rise = k => {
      const [x1, z1] = at[k], dx = x1 - was[k][0], dz = z1 - was[k][1], d = Math.hypot(dx, dz);
      if (d < 1e-4) return 0;
      const span = Math.min(d, RAMP_PROBE), slope = (hs[k] - (off ? off[k] : 0) + (sag ? sag[k] : 0) - env.ground(x1 - dx / d * span, z1 - dz / d * span, prev[k])) / span;
      return Math.abs(slope) <= RAMP_MAX ? slope * d / h : 0;   // steeper: a step, its top stands still
    };
    // Measure a step from the tyre's actual reach when crossing a ditch or a lower deck.
    /* a corner in a house (or a step too high) puts the car back where it stood, its turn too: a turn kept there left
       the corner in the wall, and every next step, the way back included, was blocked — the car stuck to the house.
       A car already in a house (its old pose blocked too) is not held: the walls' push takes it out */
    const intoHouse = () => {
      if (!env.blocked || !env.blocked(c)) return false;
      const nx = c.x, nz = c.z, ny = c.yaw; c.x = ox; c.z = oz; c.yaw = oyaw;
      const was = env.blocked(c); c.x = nx; c.z = nz; c.yaw = ny; return !was;
    };
    if (hs.some((g, k) => g - c.wy[k] > S.step && wheelStroke(c, S, k, g) + S.droop > S.step) || intoHouse()) {
      c.x = ox; c.z = oz; c.yaw = oyaw; knock = Math.max(knock, Math.hypot(c.v, c.vl));
      if (knock > (c.hit?.[4] || 0)) c.hit = [c.v >= 0 ? S.x1 : S.x0, 0, c.v >= 0 ? -1 : 1, 0, knock];   // a bumper into the house
      c.v *= -0.15; c.vl = 0; c.r = 0; hs = c.wy; rise = null;
    }
    if (rise) knock = Math.max(knock, kerbStrike(c, S, env, was, at, hs, sag));
    if (c.tumble) return knock;
    const land = suspensionStep(c, S, hs, h, rise);
    /* the climb: what the road lifted and threw up the car takes from its way (and gives back on the way down), so a rampart
       taken at a run slows it by as much as it flies; its wheels and its belly plough the ground where the springs bottom */
    const sp0 = Math.hypot(c.v, c.vl);
    if (rolls && sp0 > 0.1 && (c.lift || c.thump)) {
      const k = Math.sqrt(Math.max(0, sp0 * sp0 - 2 * rolls * c.lift)) / sp0 * Math.max(0, 1 - (surf[0] || surf[1] ? 0.1 : SURF.plough) * c.thump / sp0);
      c.v *= k; c.vl *= k;
    }
    /* across a bank its weight drags it down the slope, and the tyres hold it or not. Only where the ground between the wheels
       slopes too: astride a kerb each wheel stands on the level. The camber of a street (4 %) is the driver's hands' business */
    const [h0, h1, h2, h3] = c.wy.map((y, k) => y - (off ? off[k] : 0)), bank = (h0 + h2 - h1 - h3) / (2 * S.track);
    if (rolls && !c.air && Math.abs(bank) > 0.04) {
      const mid = env.ground(c.x, c.z, c.y + 0.3), even = clamp(1 - Math.abs(mid - (h0 + h1 + h2 + h3) / 4) * 4 / Math.abs(bank * S.track), 0, 1);
      const sp = Math.hypot(c.v, c.vl) || 1, cu = c.v / sp, cl = c.vl / sp, across = even * Math.sign(bank) * (Math.abs(bank) - 0.04) * cu - (h0 + h1 - h2 - h3) / (2 * L) * cl;
      const a = -rolls * Math.min(2 * GT, c.loads[0] + c.loads[1] + c.loads[2] + c.loads[3]) * across * h;
      c.v -= a * cl; c.vl += a * cu;
    }
    knock = Math.max(knock, land, noseStrike(c, S, env, h)); if (land > (c.land || 0)) c.land = land;   // the hardest landing of the frame (the page reads and clears it, landWear)
    // past TUMBLE.at of roll and still rolling over: on its side (the springs' model holds only the wheels' sway)
    if (Math.abs(c.roll) > TUMBLE.at && c.rollRate * c.roll > 0) { startTumble(c, S, c.rollRate * Math.cos(c.roll) ** 2); return knock; }
    // a hard bend that lifts the inner wheels past the lean cap starts a roll of its own
    if (!c.air && Math.abs(c.ay) > 1.05 * GT * (S.track / 2) / S.hcg && Math.abs(c.roll) > 0.45 && c.rollRate * c.roll > 0) {
      startTumble(c, S, c.rollRate); return knock;
    }
    c.bc = betaOf(c);
  }
  if (c.fuel > 0) c.fuel = Math.max(0, c.fuel - BURN.work * S.mass * work - BURN.idle * Math.max(1, (c.rpm || 0) / S.idle) * dt - W.leak * dt);
  if (c.wear || c.heat) heatStep(c, dry ? 0 : clamp((c.rpm || S.idle) / S.red, 0, 1) * (0.35 + 0.65 * Math.abs(thr)), dt);
  c.bc = betaOf(c);
  c.esc += ((esc > 0.3 ? 1 : 0) - c.esc) * Math.min(1, dt * 8);   // the lamp of DSC at work
  // what the driver feels (the body's sway on its springs): the pull forward and the side
  const kf = Math.min(1, dt * 18); c.ax += (sumU / n - c.ax) * kf; c.ay += (sumL / n - c.ay) * kf;
  if (hadFootBrake && !c.brakeSlip) c.slip = Math.min(c.slip, slip);   // a released wheel lock is not rear wheelspin
  c.slip += (slip - c.slip) * Math.min(1, dt * (slip > c.slip ? 12 : 4));
  // the revs the engine has: the driven wheels' turning through the gear (the clutch slipping at a crawl), flutter at the limiter
  c.rpm = Math.min(S.red + 120, engine((c.gear < 0 ? Math.abs(c.v) + Math.max(0, c.ws) : Math.max(0, c.v + c.ws)) * kr)[0] + c.rev);
  c.rpm = Math.max(S.idle, c.rpm);
  c.cut = thr > 0.05 && c.gear >= 0 && !c.shiftT && c.rev < 60 && c.rpm > S.red - 60;
  c.load = c.brakePedal ? 0 : c.shiftT ? (c.rev < 0 ? 0.6 : 0) : gas;   // how open the throttle is, for the sound: shut for a change up, a blip for one down
  c.spin = c.wheelSpin[0]; c.spinR = c.wheelSpin[2];
  c.rearSpin = rearSpin; c.rearSlip = rearSlip && [rearSlip[0], rearSlip[1]];
  return knock;
}

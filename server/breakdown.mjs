/* ---------- the breakdowns of the cars: what wears, what breaks it, what that does to the drive ----------
   Shared by the page and the server. A car carries c.wear — nine numbers, 0 whole … 1 broken (none given: whole):
     the engine, the radiator, the steering (its sign: the side it pulls to, + left), the brakes, the tank, the four tyres
     (front left, front right, rear left, rear right: how much of the air is gone).
   c.dmg stays what it was: the body, its dents and its glass (src/game/car-damage.js).
   What breaks them:
   - a knock (crashWear): by the place it met the body and how hard it was — the nose costs the radiator first, then the
     engine; a corner bends the steering and tears the tyre; the tail opens the tank. The page that moves the car and the
     server work it out alike from the same dent ('dent');
   - a hard landing (landWear), an engine driven on with the coolant gone (heatStep): the driver's page tells the server ('worn');
   - the bullets (shotWear), a blast (blastWear), the napalm (fireWear): the server's own judgement ('wear' to all).
   What that does (driveWear, read by driveStep of vehicles.mjs): the engine pulls weaker, misses and at last dies — then the
   gas turns the starter and the car crawls, as with the tank dry: nobody is left where he stands; the radiator lets the coolant out,
   the engine boils in a minute or two and eats itself; the steering pulls aside and gives less lock; the brakes fade; the
   petrol runs out of the tank; a flat tyre grips worse, drags and sits low.
   It is a shooter: a car is there to be driven hard and shot at. It shrugs off a wall at 50 km/h, a jump off a rampart and a
   burst; a wreck takes a wall at 130, several hard crashes or a whole magazine into the nose.
   Only the bays of the car services mend it (server/repair.mjs). */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ENGINE = 0, RADIATOR = 1, STEERING = 2, BRAKES = 3, TANK = 4, TYRE = 5, PARTS = 9;
export const WEAR = {
  min: 9, span: 36,         // the knock (m/s) that begins to break, and how much more makes a wreck
  land: 8, landSpan: 8,     // the same of a landing on the wheels and of a wheel driven into a kerb
  tear: 22,                 // the knock (m/s) at a wheel that tears its tyre
  shot: 0.3,                // the air a rifle bullet lets out of a tyre: it bangs at the second, is flat at the fourth
  dead: 0.995,              // past it the engine does not turn
  miss: 0.6,                // past it the engine misses
  leak: 0.14,               // litres a second out of a tank torn open
  boil: 120,                // seconds a boiling engine lives under the gas
  keep: 0.4, keepBody: 0.5, // the most of the wear a car brought anew from the garage still has (its tyres are changed)
  sag: 0.18,                // how much lower the hub of a flat tyre sits, a share of the wheel's radius
};
export const newWear = () => [0, 0, 0, 0, 0, 0, 0, 0, 0];
export const worn = c => !!c.wear && c.wear.some(v => Math.abs(v) > 0.02);
export const engineDead = c => !!c.wear && c.wear[ENGINE] >= WEAR.dead;
// v more of the wear on the part i; steering takes a signed v: the harder of two bends says where it pulls
function add(c, i, v) {
  if (!v) return; const w = c.wear ??= newWear();
  if (i !== STEERING) { w[i] = clamp(w[i] + v, 0, 1); return; }
  const s = Math.abs(v) >= Math.abs(w[i]) ? Math.sign(v) : Math.sign(w[i]); w[i] = s * Math.min(1, Math.abs(w[i]) + Math.abs(v));
}
// for the wire: whole percents, or 0 for a whole car; and back
export const packWear = c => (worn(c) ? c.wear.map(v => Math.round(v * 100)) : 0);
export function readWear(a) {
  if (!Array.isArray(a) || a.length !== PARTS || !a.every(Number.isFinite)) return null;
  return a.map((v, i) => clamp(v / 100, i === STEERING ? -1 : 0, 1));
}
// the harder of the two, part by part (a report may only add): true if anything got worse
export function worsen(c, w) {
  if (!w) return false; let more = false;
  for (let i = 0; i < PARTS; i++) if (Math.abs(w[i]) > Math.abs(c.wear?.[i] || 0) + 0.004) { (c.wear ??= newWear())[i] = w[i]; more = true; }
  return more;
}
// what a car brought anew still has of its old wear
export function kept(wear) {
  if (!wear) return null;
  const w = wear.map((v, i) => (i >= TYRE ? 0 : clamp(v, -WEAR.keep, WEAR.keep))); return w.some(v => Math.abs(v) > 0.02) ? w : null;
}

/* a knock, as the dent tells it: d = [the point along the car, to its left, the normal into the body along and to the
   left, the speed]. S: CAR_SPEC of the car */
export function crashWear(c, S, [pu, pq, nu, nl, k, up]) {
  if (up != null) return;   // the roof or a door on the ground as the car rolled over: sheet, no working part under it
  const q = clamp((k - WEAR.min) / WEAR.span, 0, 1.2) ** 2; if (!(q > 0)) return;
  const corner = clamp((Math.abs(pq) / S.hw - 0.35) / 0.4, 0, 1), side = Math.sign(pq) || 1, half = S.wb / 2;
  const front = clamp((pu - half + 0.35) / 0.5, 0, 1), rear = clamp((-pu - half + 0.35) / 0.5, 0, 1), into = Math.abs(nu), across = Math.abs(nl);
  add(c, RADIATOR, 1.35 * q * front * into);
  add(c, ENGINE, q * front * (0.55 * into + 0.25 * across));
  add(c, STEERING, side * q * front * (0.2 + 0.65 * corner));   // the corner pushed back: the car pulls to that side
  add(c, BRAKES, 0.4 * q * Math.max(front, rear) * (0.3 + 0.7 * corner));
  add(c, TANK, 0.75 * q * rear * into + 0.2 * q * rear * across);
  // the metal cuts the tyre beside it, or behind the corner that was driven in
  for (let i = 0; i < 4; i++) {
    const wx = i < 2 ? half : -half, ws = i % 2 ? -1 : 1, off = (pu - wx) * Math.sign(wx), near = off > -S.wheelR - 0.45 && (off < S.wheelR + 0.45 || into > 0.5) && pq * ws > 0.3 * S.hw;
    if (near && k * (0.55 * into + across) > WEAR.tear) add(c, TYRE + i, 1);
  }
}
// the car came down hard on its wheels (k: what suspensionStep says of the landing), or drove one of them (wheel) into a kerb (kerbStrike)
export function landWear(c, k, wheel = -1) {
  const q = clamp((k - WEAR.land) / WEAR.landSpan, 0, 1) ** 2; if (!(q > 0)) return false;
  if (wheel >= 0) { if (wheel < 2) add(c, STEERING, (wheel ? -1 : 1) * 0.35 * q); if (q > 0.5) add(c, TYRE + wheel, 1); return true; }
  add(c, STEERING, (c.roll > 0 ? 1 : -1) * 0.35 * q); add(c, RADIATOR, 0.25 * q); add(c, BRAKES, 0.15 * q);
  if (q > 0.5) for (const i of [0, 1]) if (!c.loads || c.loads[i] >= c.loads[1 - i]) add(c, TYRE + i, 1);
  return true;
}
/* a bullet: p — where it entered the metal, in the car's own frame [forward, up, right]; tyre — the wheel it struck (−1
   none); dmg — of the weapon */
export function shotWear(c, S, p, tyre, dmg) {
  const e = clamp(dmg / 22, 0.4, 4);
  if (tyre >= 0) add(c, TYRE + tyre, WEAR.shot * e);
  if (!p) return tyre >= 0;
  const half = S.wb / 2, [x, , z] = p;
  if (x > half - 0.45) {
    const face = x > S.x1 - 0.04 && Math.abs(z) < 0.65 * S.hw;   // through the grille
    add(c, RADIATOR, (face ? 0.05 : 0.01) * e); add(c, ENGINE, (face ? 0.01 : 0.018) * e);
  } else if (x < -half - 0.05) add(c, TANK, 0.03 * e);
  c.dmg = Math.min(1, (c.dmg || 0) + 0.002 * e);
  return true;
}
/* a blast at p (the car's frame), q: 1 at the body … 0 at its reach. Returns the dent it leaves (null: too weak or right
   under the car) */
export function blastWear(c, S, [x, y, z], q) {
  const at = (px, pz) => clamp(1 - Math.hypot(x - px, z - pz) / 3.2, 0, 1) * q, half = S.wb / 2, t = S.track / 2;
  const nose = at(S.x1 - 0.4, 0), tail = at(S.x0 + 0.4, 0);
  add(c, RADIATOR, 0.45 * nose); add(c, ENGINE, 0.32 * nose + 0.05 * q); add(c, TANK, 0.32 * tail); add(c, BRAKES, 0.1 * q); add(c, STEERING, (z < 0 ? 1 : -1) * 0.2 * nose);
  for (let i = 0; i < 4; i++) if (at(i < 2 ? half : -half, i % 2 ? t : -t) > 0.7) add(c, TYRE + i, 1);
  c.dmg = Math.min(1, (c.dmg || 0) + 0.25 * q * q);
  const px = clamp(x, S.x0, S.x1), pz = clamp(z, -S.hw, S.hw), dx = px - x, dz = pz - z, l = Math.hypot(dx, dz);
  return q > 0.25 && l > 0.05 ? [px, -pz, dx / l, -dz / l, 5 + 15 * q].map(v => +v.toFixed(2)) : null;
}
// a tick of the napalm: hot(x, z) — how hot it burns under that point of the car (its own frame)
export function fireWear(c, S, hot) {
  const half = S.wb / 2, t = S.track / 2; let any = false; const burn = (i, v) => { if (v > 0) { add(c, i, v); any = true; } };
  for (let i = 0; i < 4; i++) burn(TYRE + i, 0.04 * hot(i < 2 ? half : -half, i % 2 ? t : -t));
  burn(ENGINE, 0.008 * hot(S.x1 - 0.5, 0)); burn(RADIATOR, 0.008 * hot(S.x1 - 0.2, 0)); burn(TANK, 0.005 * hot(S.x0 + 0.5, 0));
  return any;
}

/* the heat of the engine (c.heat: 0 as it should be … 1 boiling), on the page of the driver. load: 0 idling … 1 flat out.
   With the radiator empty it boils after three or four minutes in the traffic, in a little over a minute flat out; half of the
   coolant is enough for a quiet drive. Boiling, the engine eats itself in WEAR.boil seconds under the gas */
export function heatStep(c, load, dt) {
  const R = c.wear ? c.wear[RADIATOR] : 0; if (!R && !c.heat) return false;
  const off = engineDead(c) || c.shut;
  c.heat = clamp((c.heat || 0) + ((off ? 0 : R * 0.013 * (0.25 + load)) - (1 - R) * 0.012 - (off ? 0.02 : 0.002)) * dt, 0, 1);
  if (c.heat < 1 || off) return false;
  add(c, ENGINE, dt / WEAR.boil * (0.3 + 0.7 * Math.min(1, load * 1.5))); return true;
}

const WHOLE = { pull: 1, brake: 1, lock: 1, aside: 0, grip: null, drag: null, dead: false, cut: false, leak: 0 };
const D = { grip: [1, 1, 1, 1], drag: [0, 0, 0, 0] };
/* what the wear does to this step of the drive. pull — the share of the engine's pull; cut — it misses right now; aside — the
   steering the wheel gives by itself (−1 … 1 of the driver's own key); grip, drag (m/s², all the weight on it) — of each
   tyre; u — the speed along the nose, t — the clock of the misses (s) */
export function driveWear(c, u, t) {
  const w = c.wear; if (!w) return WHOLE;
  const E = w[ENGINE], f = i => w[TYRE + i], hot = clamp(((c.heat || 0) - 0.8) / 0.2, 0, 1), fast = Math.min(1, Math.abs(u) / 6);
  for (let i = 0; i < 4; i++) { D.grip[i] = 1 - 0.25 * f(i); D.drag[i] = f(i) * (0.2 + 0.5 * fast + 0.003 * u * u); }   // the rubber torn off the rim: past 60 km/h it holds the car back
  D.pull = (1 - 0.5 * E) * (1 - 0.3 * hot); D.dead = E >= WEAR.dead;
  D.cut = E > WEAR.miss && Math.sin(t * 7.3) + Math.sin(t * 17.9 + 1) > 2 - 2.1 * (E - WEAR.miss);
  D.brake = 1 - 0.6 * w[BRAKES]; D.lock = 1 - 0.3 * Math.abs(w[STEERING]); D.leak = WEAR.leak * w[TANK];
  D.aside = (0.13 * w[STEERING] + 0.07 * (f(0) - f(1)) + 0.04 * (f(2) - f(3))) * fast;
  return D;
}

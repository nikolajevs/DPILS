import { STATE } from '../core/state.js';
import { COL, POLE_DOWN, inBuilding, inWater, onRoad } from '../world/data.js';
import { WB, overhead, wet, wetGround } from '../world/water-body.js';
import { walkLift } from '../world/terrain.js';
import { upLow } from '../world/underpass.js';
import { rbLow } from '../world/bridge-railway.js';
import { archWallBlocks } from '../world/rigas-arch-profile.mjs';
import { CLIMB_TAGS } from '../world/climb-tags.mjs';
import { parkedAt, parkedPush } from '../landmarks/parking.js';
import { staticCarPush } from '../world/cars.js';
import { vehPush } from './veh-col.js';
import { trunkPush } from './solids.js';
import { RISE, headroom, roofLift, wallBottom, wallTop } from '../buildings/roofs.js';
import { STAND, ladderGrab } from '../buildings/ladders.js';
import { SET } from './settings.js';
import { HX, HY } from '../core/env.js';
import { groundH } from '../fortress/ground-height.js';

/* ---------- player ---------- */
// eye: height of the eyes over the feet (1.7 standing, 1.1 crouched); up: the jump, metres over the ground; vy: its speed;
// vx/vz: the walk's own velocity — it ramps up and brakes (MOVE), so the strafe is not "on rails";
// kx/kz: the blast knockback (the server's 'push'), a horizontal velocity that decays as it slides;
// fallTop: the apex of the current flight (absolute feet height); landH: the height just landed from (mp.js reports it
// to the server, which owns the damage); land: the camera dip of a hard landing, decaying;
// lad: the fire ladder held (its feet at lf, absolute), mantle: the move over its parapet, ladCool: no new hold yet;
// vault: the move over or onto an obstacle (vaultTry), vaultCool: no new one yet
const P = { x: -1487, y: 1.7, z: 1263, yaw: 0.6, pitch: 0, fly: false, walked: 0, eye: 1.7, up: 0, vy: 0, crouch: false, vx: 0, vz: 0, kx: 0, kz: 0, fallTop: 0, landH: 0, land: 0, speedMul: 1, lad: null, lf: 0, mantle: null, ladCool: 0, wade: 0, ws: 0, swim: false, splash: 0, vault: null, vaultCool: 0 };   // speedMul: the «Царь горы» Lutheran bell hastens the holding side (mp.js sets it)
const JUMP = { v: 6.4, g: 21, fall: 65, eyeStand: 1.7, eyeCrouch: 1.1, crouchSpeed: 1.8 };   // fall: the air holds the fastest fall, m/s (from the TV tower, 202 m; the server lets a body drop 75 m/s, ac-movement.mjs)
// the weight of the walk, m/s²: accel — the ramp-up to the keyed speed (6 m/s in ~0.15 s, the sprint 11 in ~0.28 s),
// decel — the brake when the keys are released (a ~0.3 m slide from the jog, ~1.1 m from the sprint),
// air — the little authority over the jump: the momentum carries, no friction aloft
const MOVE = { accel: 40, decel: 55, air: 10 };
const STEP = 0.4;   // the tallest rise the walk climbs as a step (a kerb 0.13, a tread 0.18, a platform 0.35); taller is a wall
const FALL = { safe: 3 };
/* the water (src/world/water-body.js): wade — how deep the water stands over the feet (0 on dry land), ws — its surface;
   swim — afloat in deep water, the feet SWIM.sub under the surface (the eyes 0.3 m over it): the walk gives way to the
   stroke, slow and gliding, no jump, no crouch, the hands in the water (mp.js: no gun, no grenade). In the shallows the
   water holds the legs back the deeper it is. Out of the water onto a bank up to SWIM.haul over the surface (a low
   quay, the edge of a slip); a higher wall is a wall. A fall into deep water hurts nobody: splash — the speed it came
   in at, for the sound (mp.js). The head stays over the water: no diving. */
const SWIM = { sub: 1.4, speed: 2.2, fast: 3.3, accel: 6, decel: 3, haul: 1.0, k: 16, c: 6 };   // keep in step with server/combat.mjs: a landing from above 3 m is reported to the server (it deals the damage)
const keys = new Set(); const touch = { mx: 0, mz: 0, pedals: false, both: false };   // the stick of a touch screen or of a gamepad: right and forward, −1…1; pedals: mz is the triggers of a gamepad (gas less brake), both: it presses the two at once (vehicles.js)
STATE.started = false; STATE.night = false; STATE.locked = false; STATE.pad = false; STATE.introT = 0;
function freeSpot(x, z) {
  const bad = (a, b) => inBuilding(a, b) || (inWater(a, b) && !onRoad(a, b, 1)) || parkedAt(a, b);
  if (!bad(x, z)) return [x, z];
  for (let r = 4; r < 400; r += 5) for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283 + r, nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r; if (!bad(nx, nz)) return [nx, nz]; }
  return [x, z];
}
// feet: the height the walker stands at; under the deck of Vienības tilts only the walls under it count, on it only the
// walls of the deck. alt: the feet now, absolute (over feet in a jump): a house wall stops the body only below its top
// (src/buildings/roofs.js wallTop) — on a roof, or jumping over its parapet, the walls of the house below are no wall
// does the COL segment id (px, pz: its point nearest the body) stop a body with its feet at alt; low, rlow: the body
// is under the deck of Vienības tilts (upLow), at the foot of the railway bridge (rbLow)
function stops(id, px, pz, alt, low, rlow) {
  const tg = COL.s[id * 6 + 5]; if (tg === 1 && (low || P.wade > 0) || tg === 2 && !low || tg === 3 && !rlow || tg === POLE_DOWN) return false;   // tag 1: the rails of the deck of Vienības, not for one under it (in the river too); tag 3: the walls under the ends of the railway bridge; a knocked pole lies on the ground (src/world/poles.js)
  if (!archWallBlocks(tg, px, pz, alt)) return false;
  if (alt >= wallTop(id) - 0.05) return false;
  return alt + 1.9 > wallBottom(id);   // not the parapet of a bridge overhead
}
function collide(feet, alt = feet) {
  const high = alt - groundH(P.x, P.z, alt) > 2.5;   // up on a roof the cars in the street below do not push
  for (let it = 0; it < 2; it++) {
    const low = upLow(P.x, P.z, feet), rlow = rbLow(P.x, P.z, feet);
    COL.pushOut(P, 0.45, (id, px, pz) => stops(id, px, pz, alt, low, rlow));
    if (!high) { parkedPush(P); staticCarPush(P); }
    vehPush(P, alt); trunkPush(P, alt);
  }
}
// what stops a body standing at (x, z) with its feet at alt (feet: the ground under it): the top of the tallest wall
// it touches (absolute), −Infinity when none, Infinity when one has no top (a house the builder does not know, a tree
// trunk, a car) — the probe of the vault below, by the same rules as collide. wallFence: every wall it touches is a
// fence (src/world/climb-tags.mjs), which the vault takes however tall
let wallFence = false;
function wallAt(x, z, feet, alt) {
  let top = -Infinity, fence = true; const low = upLow(x, z, feet), rlow = rbLow(x, z, feet);
  COL.near(x, z, 0.45, (id, d, px, pz) => {   // on the line itself too
    if (top < Infinity && stops(id, px, pz, alt, low, rlow) && d < 0.45 + COL.s[id * 6 + 4]) { top = Math.max(top, wallTop(id)); if (!CLIMB_TAGS.has(COL.s[id * 6 + 5])) fence = false; }
  });
  wallFence = false;
  if (top === Infinity) return top;
  const q = { x, z }; vehPush(q, alt); trunkPush(q, alt);
  if (q.x !== x || q.z !== z) return Infinity;
  wallFence = fence && top > -Infinity;
  return top;
}
// the ground under the body: the walk's own (sidewalks, steps, decks, ramparts — walkLift, prev the ground it stood on)
// or the roof of a house that is not above the feet at alt (src/buildings/roofs.js); in a river or a pond its bed
function groundAt(x, z, prev, alt) { const g = walkLift(x, z, prev), r = roofLift(x, z, alt); return r > g ? r : wetGround(x, z, g, prev); }
// the tallest rise a step takes from the feet at feet: out of the water a bank up to SWIM.haul over its surface
const stepUp = feet => P.wade > 0 ? Math.max(STEP, P.ws + SWIM.haul - feet) : STEP;

/* ---------- the fire ladders (src/buildings/ladders.js) ----------
   Walking into a ladder from the street (or jumping at it) takes hold of it; so does walking over the edge of its roof
   at the top. On it the keys towards the wall climb and away from it go down, whichever way the player looks (looking
   at the wall W climbs, coming over the edge facing out W goes down); Shift climbs faster, the crouch key slides down
   the rails, the jump key lets go with a push off the wall (and the fall from there hurts as any fall). At the foot the
   body stands on the ground; at the top it goes over the parapet onto the roof (mantle), and back over it to climb
   down. No gravity and no fall on the rungs: the server sees a body moving up and down a wall at climbing speed. */
const CLIMB = { up: 2.4, run: 3.4, slide: 6.5, off: STAND, cool: 0.45 };   // m/s; off: the body from the face of the wall (the rungs 0.41 m before the eyes)
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function grab(G, alt) {
  const L = G.L; P.lad = L; P.vx = P.vz = P.kx = P.kz = 0; P.vy = 0; P.up = 0; P.fallTop = 0; P.crouch = false;
  if (G.top) {   // from the roof: up over the parapet, out and down onto the rungs, the head over the edge
    P.lf = alt; P.mantle = { up: false, t: 0, T: 0.55, x0: P.x, z0: P.z, f0: alt, x1: L.x + L.nx * CLIMB.off, z1: L.z + L.nz * CLIMB.off, fm: Math.max(L.wt, alt) + 0.08, f1: L.wt - 1.3, k: 0.4, h0: 0.1, h1: 0.8 };
  } else P.lf = Math.max(alt, L.g);
}
function climb(dt, wx, wz, run) {
  const L = P.lad, M = P.mantle;
  P.vx = P.vz = P.kx = P.kz = 0; P.vy = 0; P.up = 0; P.fallTop = 0; P.crouch = false;
  P.eye += (JUMP.eyeStand - P.eye) * Math.min(1, dt * 12); P.land *= Math.exp(-7 * dt); if (P.land < 0.005) P.land = 0;
  if (M) {   // over the parapet: the body rises over it first, then moves across, then settles (on the roof or the rungs)
    if (M.px !== undefined && Math.hypot(P.x - M.px, P.z - M.pz) > 2) { P.mantle = null; P.lad = null; return; }   // put somewhere else meanwhile
    M.t += dt; const u = Math.min(1, M.t / M.T), s = smooth(M.h0, M.h1, u);
    P.x = M.px = M.x0 + (M.x1 - M.x0) * s; P.z = M.pz = M.z0 + (M.z1 - M.z0) * s;
    P.lf = u < M.k ? M.f0 + (M.fm - M.f0) * smooth(0, 1, u / M.k) : M.fm + (M.f1 - M.fm) * smooth(0, 1, (u - M.k) / (1 - M.k));
    P.y = P.lf + P.eye;
    if (u >= 1) { P.mantle = null; if (M.up) { P.lad = null; P.ladCool = CLIMB.cool; } }
    return;
  }
  const sx = L.x + L.nx * CLIMB.off, sz = L.z + L.nz * CLIMB.off;
  // put somewhere else (a respawn, the server's correction, the spectator's view): let go
  if (Math.hypot(P.x - sx, P.z - sz) > 2.5 || Math.abs(P.y - P.eye - P.lf) > 2.5) { P.lad = null; return; }
  if (STATE.mp && keys.has(SET.keys.jump)) {   // let go with a push off the wall: a fall from here
    P.lad = null; P.ladCool = CLIMB.cool; P.vx = L.nx * 3; P.vz = L.nz * 3; P.vy = 2.5;
    const g = groundAt(sx, sz, L.g, P.lf); P.up = Math.max(0.002, P.lf - g); P.fallTop = P.lf; P.y = P.lf + P.eye; return;
  }
  const inN = wx * L.nx + wz * L.nz;   // the keys towards the wall (−) or away from it (+)
  let v = Math.abs(inN) > 0.2 ? -Math.sign(inN) * (run ? CLIMB.run : CLIMB.up) : 0;
  if (keys.has(SET.keys.crouch)) v = -CLIMB.slide;
  P.lf += v * dt; P.walked += Math.abs(v) * dt * 0.5;
  const k = Math.min(1, dt * 10); P.x += (sx - P.x) * k; P.z += (sz - P.z) * k;   // onto the rungs
  if (v < 0 && P.lf <= L.g) { P.lf = L.g; P.lad = null; P.ladCool = 0.3; }   // down at the foot: standing on the ground
  else if (v > 0 && P.lf >= L.wt - 1.25) {   // the head over the parapet: over it onto the roof
    P.lf = L.wt - 1.25;
    P.mantle = { up: true, t: 0, T: 0.6, x0: P.x, z0: P.z, f0: P.lf, x1: L.x - L.nx * (L.over ?? 0.75), z1: L.z - L.nz * (L.over ?? 0.75), fm: Math.max(L.wt, L.yr) + 0.08, f1: L.yr, k: 0.55, h0: 0.35, h1: 1 };
  }
  P.y = P.lf + P.eye;
}
/* ---------- over and onto: the vault and the climb ----------
   The jump key at an obstacle within reach on the way (the keys' way; standing still, the look's) no taller than
   VAULT.max over the ground the body stands on takes the body over it instead of the jump. Where its top is a surface
   (a low roof, a crate of a hall, a woodpile, a platform, a step of the rampart) the body climbs onto it; a thin one (a
   fence, a guard rail, a railing, a barrel) it climbs over to the other side, a low one (up to VAULT.quick) in a quick
   vault that keeps the run. A jump that meets one in the air takes hold of it the same way, the keys towards it. The
   way is looked at before the move (vaultTry): the body must stand free where it ends (no wall round it, room for the
   head), not inside a house it was not in (onto its roof only), and not over a drop deeper than a safe fall (deep
   water is safe). On the way no collisions and no gravity (vaultStep): the body rises at the face, moves across the
   top and settles; the gun is lowered and holds its fire (mp.js, viewmodel.js); the server sees a body rising and
   moving at a walking pace. A tall wall, a house the builder does not know, a tree, a car stay what they were.
   A fence (src/world/climb-tags.mjs: the private ones, the works, the schools and the city, the hedges, the grey walls)
   is climbed however tall, up to VAULT.fence (the tallest of the city is 3 m; the owner, 22.12.2026: the body climbs
   over every fence): what it holds on to on the way must all be fences, the drop beyond is the one from the hands
   (it hangs from the top before it lets go), and the higher part of the climb, over VAULT.max, is a slower pull-up
   (VAULT.pull seconds a metre). */
const VAULT = { reach: 0.8, max: 1.9, quick: 1.15, beyond: 1.7, cool: 0.3, fence: 3.1, pull: 0.6, hang: 0.72 };
// can the body stand at (x, z) on g: no wall round it, room for the head
const standFree = (x, z, g) => wallAt(x, z, g, g) === -Infinity && headroom(x, z, g) >= g + 1.85;
function vaultTry(dx, dz, inAir) {
  const alt = P.y - P.eye, g0 = alt - P.up, top = g0 + VAULT.max, X = P.x, Z = P.z;
  let sc = 0, gp = g0;   // gp: the ground the walk would have under it on the way (a slope is no face)
  for (let s = 0.1; s <= VAULT.reach + 1e-6; s += 0.1) {   // the face: the first place on the way that stops the body
    const x = X + dx * s, z = Z + dz * s, lv = Math.max(alt, gp), w = wallAt(x, z, gp, lv);
    if (w === Infinity) return false;
    const g = groundAt(x, z, gp, lv);
    if (w > -Infinity || g - lv > stepUp(lv)) { sc = s; break; }
    gp = g;
  }
  if (!sc || headroom(X, Z, alt) < alt + 1.3) return false;
  const in0 = inBuilding(X, Z);
  let lev = Math.max(alt, gp), far = sc, end = null, fence = null;   // lev: the height the feet must rise to on the way; far: the last wall met; fence: all it holds on to are fences (null: no wall yet)
  for (let s = sc; s <= sc + VAULT.beyond + 1e-6 && !end; s += 0.1) {
    const x = X + dx * s, z = Z + dz * s, g = groundAt(x, z, g0, top - RISE);   // the highest surface in reach here: a roof, a crate, a platform or the ground beyond
    if (g > lev) { if (g > lev + STEP) fence = false; lev = g; }   // a top to get onto: no fence
    const w = wallAt(x, z, g0, lev);
    if (w === Infinity) return false;
    if (w > -Infinity) { lev = w; far = s; fence = fence !== false && wallFence; if (wallAt(x, z, g0, lev) > -Infinity) return false; }   // over the walls here, and nothing over them
    if (lev > (fence ? g0 + VAULT.fence : top) + 0.05 || headroom(x, z, lev) < lev + 1.3) return false;   // too tall, or no room to crawl over
    if (s < sc + 0.25 || !standFree(x, z, g)) continue;
    if (inBuilding(x, z) && !in0 && roofLift(x, z, g) < g - 0.01) continue;   // into a house only onto its roof
    const deep = wet(x, z) && WB.surf - g > SWIM.sub;
    if (lev - g - (fence ? VAULT.hang : 0) > FALL.safe && !deep) return false;   // over a drop that hurts: no (a jump off is still the jump)
    end = { s, g };
  }
  if (!end) return false;
  const onto = end.g - gp > STEP;
  if (onto) for (const k of [0.3, 0.2, 0.1]) {   // up on a top: a step further in, off its very edge
    const s = end.s + k, x = X + dx * s, z = Z + dz * s, g = groundAt(x, z, g0, top - RISE);
    if (Math.abs(g - end.g) < 0.15 && standFree(x, z, g)) { end = { s, g }; break; }
  }
  const a0 = Math.max(0, sc - 0.1), fm = lev + 0.08, f1 = onto ? end.g : Math.max(end.g, fm - 0.8);
  const quick = !onto && lev - g0 <= VAULT.quick, rise = Math.max(0, fm - alt), across = end.s - a0;
  const Ta = (quick ? 0.06 + 0.2 * rise : 0.12 + 0.3 * rise) + VAULT.pull * Math.max(0, lev - g0 - VAULT.max), Tc = quick ? 0.1 + 0.15 * across : 0.12 + 0.2 * across;   // over VAULT.max: the pull-up
  const V = { t: 0, T: Ta + Tc, a: Ta / (Ta + Tc), X, Z, dx, dz, a0, D: end.s, f0: alt, fm, f1, g: end.g, quick, c: 0.97, px: X, pz: Z, py: alt,
    out: quick ? Math.max(4, P.vx * dx + P.vz * dz) : onto ? 1 : 2 };   // out: the speed it goes on with
  V.o = Math.min(0.08, V.a);
  const clear = Math.min(end.s - 0.05, far + 0.35);   // the body past the walls: from here down to where it ends
  for (let u = 0; u <= 0.97; u += 0.01) if (vaultS(V, u) >= clear) { V.c = u; break; }
  P.vault = V; P.vx = P.vz = P.kx = P.kz = 0; P.vy = 0; P.up = 0; P.fallTop = 0; P.landH = 0; P.crouch = false;
  return true;
}
// how far along the way at u (0…1): up to the face while rising, then across
const vaultS = (V, u) => V.a0 * smooth(0, V.a, u) + (V.D - V.a0) * smooth(V.a - V.o, 1, u);
function vaultStep(dt) {
  const V = P.vault;
  if (Math.hypot(P.x - V.px, P.z - V.pz) > 1.5 || Math.abs(P.y - P.eye - V.py) > 1.5) { P.vault = null; return; }   // put somewhere else meanwhile (a respawn, the server's correction)
  V.t += dt; const u = Math.min(1, V.t / V.T), s = vaultS(V, u);
  const f = V.f0 + (V.fm - V.f0) * smooth(0, V.a, u) + (V.f1 - V.fm) * smooth(V.c, 1, u);
  P.x = V.px = V.X + V.dx * s; P.z = V.pz = V.Z + V.dz * s; V.py = f;
  P.eye += (JUMP.eyeStand - Math.sin(Math.PI * u) * (V.quick ? 0.15 : 0.35) - P.eye) * Math.min(1, dt * 14);   // the body bends over the top
  P.y = f + P.eye; P.land *= Math.exp(-7 * dt); if (P.land < 0.005) P.land = 0;
  if (u < 1) return;
  P.vault = null; P.vaultCool = VAULT.cool; P.vx = V.dx * V.out; P.vz = V.dz * V.out;
  if (V.f1 > V.g + 0.02) P.up = V.f1 - V.g;   // over to a lower side: down from the top as from any edge
}
/* The flying camera: no collisions, the ground is the floor (2 m above it) and 1500 m the ceiling. P.fly marks it;
   the game itself never flies — it is the free view of the dead man (spectate in mp.js, base 10 m/s) and the camera
   of the view tools (tools/shots.js, tools/warm.mjs set P.fly and place P themselves). WASD along the look, E / Space
   up, Q down, Shift four times faster; the speed grows with the height so the city can be crossed quickly. */
function flyStep(dt, base = 28) {
  let f = 0, s = 0;
  if (keys.has(SET.keys.forward) || keys.has('ArrowUp')) f += 1; if (keys.has(SET.keys.back) || keys.has('ArrowDown')) f -= 1;
  if (keys.has(SET.keys.right)) s += 1; if (keys.has(SET.keys.left)) s -= 1;
  f += touch.mz; s += touch.mx;
  const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
  const run = keys.has(SET.keys.run) || keys.has('ShiftRight');
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  const sp = (base + P.y * 0.45) * (run ? 4 : 1), cp = Math.cos(P.pitch);
  P.x += (-sy * cp * f + cy * s) * sp * dt; P.z += (-cy * cp * f - sy * s) * sp * dt; P.y += Math.sin(P.pitch) * f * sp * dt;
  if (keys.has('KeyE') || keys.has('Space')) P.y += sp * 0.6 * dt; if (keys.has('KeyQ')) P.y -= sp * 0.6 * dt;
  P.y = Math.max(groundH(P.x, P.z, P.y) + 2, Math.min(1500, P.y));
  P.x = Math.max(-HX, Math.min(HX, P.x)); P.z = Math.max(-HY, Math.min(HY, P.z));
}
function step(dt) {
  if (P.fly) { flyStep(dt); return; }
  let f = 0, s = 0;
  if (keys.has(SET.keys.forward) || keys.has('ArrowUp')) f += 1; if (keys.has(SET.keys.back) || keys.has('ArrowDown')) f -= 1;
  if (keys.has(SET.keys.right)) s += 1; if (keys.has(SET.keys.left)) s -= 1;
  if (keys.has('ArrowLeft')) P.yaw += 1.9 * dt; if (keys.has('ArrowRight')) P.yaw -= 1.9 * dt;
  f += touch.mz; s += touch.mx;
  const run = !P.steady && (keys.has(SET.keys.run) || keys.has('ShiftRight'));   // steady: over the sights nobody sprints, Shift holds the breath (mp.js)
  const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), wx = -sy * f + cy * s, wz = -cy * f - sy * s;   // where the keys point, in the plane
  if (P.ladCool > 0) P.ladCool -= dt;
  if (P.lad) { climb(dt, wx, wz, run); return; }   // on a fire ladder (or going over its parapet)
  if (P.ladCool <= 0 && l > 0.01) { const alt = P.y - P.eye, G = ladderGrab(P.x, P.z, alt, wx, wz); if (G) { grab(G, alt); climb(dt, wx, wz, run); return; } }
  if (P.vault) { vaultStep(dt); return; }   // over or onto an obstacle
  if (P.vaultCool > 0) P.vaultCool -= dt;
  if (STATE.mp && keys.has(SET.keys.jump) && P.vaultCool <= 0 && P.up <= 0.001 && P.vy <= 0 && !P.swim && P.wade < 0.9) {   // the jump key at an obstacle: over or onto it instead of the jump
    if (l > 0.01 ? vaultTry(wx / l, wz / l, false) : vaultTry(-sy, -cy, false)) { vaultStep(dt); return; }
    P.vaultCool = 0.12;
  }
  const alt0 = P.y - P.eye, air = !P.swim && (P.up > 0.001 || P.vy > 0);   // the feet now, absolute: over the ground by P.up in a flight
  let hit = false, support = alt0 - P.up;
  {
    let sp = (P.crouch ? JUMP.crouchSpeed : run ? 11 : 6) * (P.speedMul || 1);   // 6 m/s by default: a brisk jog, the run clip plays at its own rate; Shift is the sprint
    if (P.swim) sp = (run ? SWIM.fast : SWIM.speed) * (P.speedMul || 1);   // the stroke; Shift the crawl
    else if (P.wade > 0.2) sp *= 1 - 0.6 * Math.min(1, (P.wade - 0.2) / 1.1);   // knee-deep, waist-deep: the water holds the legs
    const tx = (-sy * f + cy * s) * sp, tz = (-cy * f - sy * s) * sp;   // where the keys want to go, m/s
    const rate = P.swim ? (l > 0.01 ? SWIM.accel : SWIM.decel) : air ? (l > 0.01 ? MOVE.air : 0) : l > 0.01 ? MOVE.accel : MOVE.decel;
    const dvx = tx - P.vx, dvz = tz - P.vz, dl = Math.hypot(dvx, dvz), cap = rate * dt;
    if (dl <= cap) { P.vx = tx; P.vz = tz; } else { const k = cap / dl; P.vx += dvx * k; P.vz += dvz * k; }
    if (!air && l <= 0.01 && Math.hypot(P.vx, P.vz) < 0.05) P.vx = P.vz = 0;
    let dx = P.vx * dt, dz = P.vz * dt;
    if (dx || dz) {
      let feet = support;
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.3)); dx /= n; dz /= n;
      for (let i = 0; i < n; i++) {
        const ox = P.x, oz = P.z, alt = air ? alt0 : feet; P.x += dx; P.z += dz; collide(feet, alt);
        const gNew = groundAt(P.x, P.z, feet, alt);
        if (gNew - alt > stepUp(alt)) { P.x = ox; P.z = oz; P.vx = P.vz = 0; hit = true; break; }   // a rise too tall to step: a wall (in a flight: over the feet as they are now)
        if ((P.x - ox) * dx + (P.z - oz) * dz < 0.5 * (dx * dx + dz * dz)) hit = true;   // a wall took most of the step
        feet = gNew;   // a kerb or a tread: the feet follow the slab up
      }
      if (!air) support = feet;
    }
    P.walked += Math.hypot(P.vx, P.vz) * dt;
  }
  if (hit && air && l > 0.01 && P.vaultCool <= 0) {   // a jump that meets an obstacle takes hold of it, the keys towards it
    if (vaultTry(wx / l, wz / l, true)) { vaultStep(dt); return; }
    P.vaultCool = 0.12;
  }
  if (P.kx || P.kz) {   // the blast knockback: a decaying slide with the same collisions as the walk, even when standing still
    let dx = P.kx * dt, dz = P.kz * dt;
    let feet = support; const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.3)); dx /= n; dz /= n;
    for (let i = 0; i < n; i++) {
      const ox = P.x, oz = P.z, alt = air ? alt0 : feet; P.x += dx; P.z += dz; collide(feet, alt);
      const gNew = groundAt(P.x, P.z, feet, alt);
      if (gNew - alt > stepUp(alt)) { P.x = ox; P.z = oz; P.kx = P.kz = 0; break; }
      feet = gNew;
    }
    if (!air) support = feet;
    const kd = Math.exp(-5 * dt); P.kx *= kd; P.kz *= kd;
    if (Math.hypot(P.kx, P.kz) < 0.05) P.kx = P.kz = 0;
  }
  P.x = Math.max(-HX, Math.min(HX, P.x)); P.z = Math.max(-HY, Math.min(HY, P.z));
  const ground = P.y - P.eye - P.up;   // the ground under the feet at the last frame (walkLift uses it to tell bridges from what is under them)
  // A sprint can climb more than STEP in one frame. Keep the rise already checked
  // tread by tread, or the final query drops the runner through the stairs.
  const gW0 = walkLift(P.x, P.z, ground), gR = roofLift(P.x, P.z, Math.max(alt0, support));
  const water = gR <= gW0 && wet(P.x, P.z) && overhead(P.x, P.z, gW0, ground), gW = water ? Math.min(gW0, WB.bed) : gW0, gNow = gR > gW ? gR : gW;   // in the water: its bed
  const wasWet = P.wade > 0; P.wade = water ? Math.max(0, WB.surf - gNow) : 0; if (water) P.ws = WB.surf;
  const deep = P.wade > SWIM.sub - 0.05, feet0 = ground + P.up;   // feet0: the feet a frame ago, absolute
  P.crouch = keys.has(SET.keys.crouch) && P.up <= 0.001 && P.wade < 0.9;   // crouch: C (hold)
  if (deep && feet0 < WB.surf - 0.2) {   // afloat: the feet drawn to SWIM.sub under the surface, the bed far under them
    if (!P.swim) { P.swim = true; if (P.vy < -2.5) P.splash = -P.vy; P.vy *= 0.3; }   // came in: from a bridge, a bank, a jump — the water takes the fall
    P.vy += ((WB.surf - SWIM.sub - feet0) * SWIM.k - P.vy * SWIM.c) * dt;
    const f = Math.max(feet0 + P.vy * dt, gNow, WB.surf + 0.12 - JUMP.eyeStand);   // the head over the water
    P.up = f - gNow; P.fallTop = 0; P.landH = 0;
  } else {
    if (P.swim) { P.swim = false; P.vy = Math.max(0, P.vy); }   // the feet found the bed: wading out
    if (ground - gNow > 0.5 + 12 * dt) P.up += ground - gNow;   // stepped off an edge: the ground fell away faster than any slope — keep the feet where they were and fall, no teleport down
    else if (gR > gW && gNow > ground && (P.up > 0.001 || P.vy > 0)) P.up = Math.max(0, P.up - (gNow - ground));   // came over a roof in a flight: the height over it, the feet where they are
    else if (wasWet && gNow - ground > 0.45 && P.up <= 0.001) P.land = Math.max(P.land, Math.min(1.2, gNow - ground));   // hauled out onto a quay: the eyes come up over a moment, not at once
    if (STATE.mp && keys.has(SET.keys.jump) && P.up <= 0.001 && !P.crouch && P.wade < 0.9) P.vy = JUMP.v * (1 - P.wade * 0.5);   // jump (space); out of the water a weaker one
    if (P.vy !== 0 || P.up > 0) {   // in the air: a jump, a blast's kick up or a fall from an edge
      P.fallTop = P.fallTop ? Math.max(P.fallTop, gNow + P.up) : gNow + P.up;   // the apex of the flight, absolute feet height (0: none yet — by the river the ground lies under 0, and max(0, …) took a hop off a kerb there for a 4 m fall)
      P.vy = Math.max(P.vy - JUMP.g * dt, -JUMP.fall); P.up += P.vy * dt;
      if (P.up <= 0) {   // landing: the height fallen is the apex over the ground met (none into water deep enough to swim)
        P.landH = deep ? 0 : Math.max(0, P.fallTop - gNow); P.up = 0; P.vy = 0; P.fallTop = 0;
        if (P.landH > FALL.safe) P.land = Math.min(0.45, 0.05 * P.landH);   // the camera dips under a hard landing
      }
    } else P.fallTop = 0;
    const hr = headroom(P.x, P.z, gNow + P.up);   // in a home: the head stops at the ceiling (src/buildings/houses.mjs)
    if (gNow + P.up + 1.85 > hr) { P.up = Math.max(0, hr - 1.85 - gNow); if (P.vy > 0) P.vy = 0; }
  }
  P.land *= Math.exp(-7 * dt); if (P.land < 0.005) P.land = 0;
  P.eye += ((P.crouch ? JUMP.eyeCrouch : JUMP.eyeStand) - P.eye) * Math.min(1, dt * 12);
  P.y = P.eye + P.up + gNow;   // up the hills and ramparts, down into the moats, over the bridges; off an edge — a real fall
}

export { FALL, JUMP, MOVE, P, SWIM, flyStep, freeSpot, keys, step, touch };

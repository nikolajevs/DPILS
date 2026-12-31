/* How the guns handle: the sights, the scatter, the kick and the reload. One table for both sides: the server samples
   the scatter by it (ac-aim.mjs) and counts the reload (game.mjs), the page draws the crosshair, kicks the view and
   times the reload by it (src/game/mp.js), so the two cannot drift apart. The damage and the flight of the bullet are in
   combat.mjs. The order of the lists is the order of WEAPONS. */
import { WEAPONS, RELOAD_MS, RULES, REGEN, ITEMS, GL, NADE, NAPALM, isDot } from './combat.mjs';

/* ---- the sights ----
   What the right button brings to the eye: 'iron' — the notch and the post of the gun itself, 'dot' — a red dot (a
   mounted one, or the one the gun's model wears: the EOTech of the M4A1, the micro dot of the Makarov), 'acog' — the 3×
   of the AR-15, 'scope' — the long scope (the СВД's own or the mounted 8×). The RG-6 aims by the arc of its round. */
export const OWN = ['iron', 'iron', 'scope', 'dot', 'iron', 'dot', 'iron', 'acog', null];
export const sightOf = (w, attach) => (attach === 'optic' ? 'scope' : isDot(attach) ? 'dot' : OWN[w] ?? null);
export const farSight = mode => mode === 'scope' || mode === 'acog';   // a magnifying one: its picture fills the screen, the breath moves it

/* ---- the table ----
   hip, aim — the radius of the cone of the shots (radians) of a man who stands still, from the hip and over the sights;
   grow, cap — what each shot of a burst adds to it and the most it adds (it goes back by DECAY a second);
   up, side — the kick of one shot (radians): the view climbs by up and wanders by side; wave — how fast the wander turns
   from shot to shot (the same every time, so a burst can be learnt and held); push — how hard the gun jumps in the hands;
   raise — ms to bring the sights to the eye; walk — the share of the walking speed left while aiming. */
export const DECAY = 0.03;
export const GUN = [
  { hip: 0.007, aim: 0.0011, grow: 0.0036, cap: 0.024, up: 0.0068, side: 0.0040, wave: 0.62, push: 1, raise: 210, walk: 0.62 },   // the АК: a hard climb to the right, then back
  { hip: 0.05, aim: 0.042, grow: 0, cap: 0, up: 0.05, side: 0.012, wave: 0, push: 2.2, raise: 230, walk: 0.62 },   // hip and aim: the cone of the pellets
  { hip: 0.04, aim: 0.0004, grow: 0, cap: 0, up: 0.036, side: 0.008, wave: 0, push: 2, raise: 330, walk: 0.5 },
  { hip: 0.006, aim: 0.0016, grow: 0.005, cap: 0.02, up: 0.017, side: 0.005, wave: 1.9, push: 1.3, raise: 130, walk: 0.8 },
  { hip: 0.015, aim: 0.0022, grow: 0.0028, cap: 0.04, up: 0.0046, side: 0.0044, wave: 0.38, push: 0.8, raise: 380, walk: 0.45 },
  { hip: 0.0065, aim: 0.0009, grow: 0.0028, cap: 0.02, up: 0.0054, side: 0.0028, wave: 0.8, push: 0.85, raise: 190, walk: 0.66 },
  { hip: 0.0075, aim: 0.0010, grow: 0.0034, cap: 0.026, up: 0.0074, side: 0.0036, wave: 0.5, push: 1.1, raise: 230, walk: 0.6 },
  { hip: 0.0065, aim: 0.0007, grow: 0.0026, cap: 0.018, up: 0.0058, side: 0.0024, wave: 0.7, push: 0.9, raise: 220, walk: 0.62 },
  { hip: 0.006, aim: 0.006, grow: 0.004, cap: 0.02, up: 0.034, side: 0.012, wave: 0, push: 2.2, raise: 260, walk: 0.6 },
];
const AIM_K = { iron: 1, dot: 0.75, acog: 0.7, scope: 1 };   // a dot is quicker on the target than the notch and the post: a tighter cone
const SCOPE = 0.0004;   // any gun through the long scope, still
/* the cone of the next shot (radians). s: { mode — what is at the eye now (null: from the hip), bloom — what the burst
   has added, move — 0 still, 1 walking, 2 running, crouch, air } */
export function coneOf(w, s) {
  return spread * baseCone(w, s);
}
function baseCone(w, s) {
  const G = GUN[w], air = s.air ? 0.03 : 0, move = s.move || 0;
  if (w === 1) return (s.mode ? (s.mode === 'dot' ? 0.038 : G.aim) : G.hip) * (s.crouch ? 0.8 : 1) + (move ? 0.01 : 0) + air;   // the pellets always spread
  if (!s.mode) return (G.hip + (move === 2 ? 0.022 : move ? 0.008 : 0) + s.bloom) * (s.crouch ? 0.5 : 1) + air;
  const base = s.mode === 'scope' ? SCOPE : G.aim * AIM_K[s.mode];
  return (base + s.bloom * 0.3 + (move ? (farSight(s.mode) ? 0.014 : 0.004) : 0)) * (s.crouch ? 0.7 : 1) + air;
}

/* the kick of shot n of a burst (0 the first): { p — up, y — aside } in radians. The climb is steady over the first
   eight and weaker after them, as the shoulder leans in; the wander follows a wave of the gun's own with a little chance
   on top. rnd: 0…1. */
export function kickOf(w, n, s = {}, rnd = Math.random) {
  const G = GUN[w], k = recoil * (s.crouch ? 0.75 : 1) * (s.mode ? 0.85 : 1);
  const p = G.up * (n === 0 ? 1.15 : n < 8 ? 1 : 0.62) * (0.9 + 0.2 * rnd());
  const chance = (rnd() - 0.5) * 2, y = G.wave ? G.side * (Math.sin(n * G.wave) * 0.8 + chance * 0.35) : G.side * chance;
  return { p: p * k, y: -y * k };   // −: a view turned by −y looks to the right, where the first shots of a burst go
}

/* ---- the reload ----
   A gun fed from a magazine keeps the round in its chamber: changed before it is empty it holds one more and the change
   is quick; run dry, the bolt has to be worked as well (empty). The Minimi fires from the open bolt: no round stays. The
   shotgun and the drum of the RG-6 are filled round by round (first: ms before the first one is in, each: every next) —
   the filling can be broken off by a shot. */
export const FEED = [
  { chamber: true, empty: 2400 }, { first: 750, each: 420 }, { chamber: true, empty: 3400 }, { chamber: true, empty: 1750 }, { empty: 4500 },
  { chamber: true, empty: 2200 }, { chamber: true, empty: 2550 }, { chamber: true, empty: 2300 }, { first: 1100, each: 500 },
];
export const magMost = (w, mag) => WEAPONS[w].mag + (FEED[w].chamber && mag > 0 ? 1 : 0);   // the most the gun can hold after a reload begun with mag rounds in it
export const byRound = w => !!FEED[w].each;
export const reloadMs = (w, mag) => (byRound(w) ? FEED[w].first : mag > 0 ? RELOAD_MS[w] : FEED[w].empty);   // from the key to the next rounds in the gun
export const reloadAll = (w, mag, spare = Infinity) => (byRound(w) ? FEED[w].first + FEED[w].each * Math.max(0, Math.min(WEAPONS[w].mag - mag, spare) - 1) : reloadMs(w, mag));   // to the last of them: the bar of the page

// Applied on both sides from the same public rules. Always scale the factory times, never the previous edit.
const feedBase = FEED.map(f => ({ ...f })), reloadBase = RELOAD_MS.slice();
let spread = 1, recoil = 1;
export function applyCombatRules(r) {
  RULES.hp = r.hp; RULES.respawnMs = r.respawnMs; RULES.protectMs = r.protectMs;
  REGEN.delayMs = r.delayMs; REGEN.slow = r.slow; REGEN.fast = r.fast;
  ITEMS.med.heal = r.heal; GL.dmg = r.gl; NADE.dmg = r.frag; NAPALM.dps = r.fire;
  spread = r.spread / 100; recoil = r.recoil / 100;
  for (const [i, w] of WEAPONS.entries()) {
    const g = r.guns[i];
    if (!w.launcher) { w.dmg = g.dmg; w.head = g.head; }
    w.mag = g.mag; w.gapMs = g.gapMs;
    RELOAD_MS[i] = Math.round(reloadBase[i] * r.reload / 100);
    for (const k of ['first', 'each', 'empty']) if (feedBase[i][k]) FEED[i][k] = Math.round(feedBase[i][k] * r.reload / 100);
  }
}

/* ---- what a wall costs a bullet ----
   The penetration budget (WEAPONS.pen) is metres of ordinary wall; by the facade style of the cadastre (tools/process.js)
   boards and sheet steel cost less, brick and concrete more. Anything else — a crate, a slab, a partition — costs its size. */
const WALL_COST = { 0: 1.5, 1: 1.25, 2: 1.25, 3: 1.4, 4: 1.4, 5: 0.35, 6: 0.5, 12: 0.5, 13: 0.5, 14: 1.5 };
export const wallCost = b => (b && b.kind != null && !b.prop ? WALL_COST[b.kind] ?? 1 : 1);

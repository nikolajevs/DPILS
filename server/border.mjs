/* The edge of the map: the city is under quarantine (src/landmarks/border-plan.mjs, docs/game.md «Карантин на краю
   города»). Whoever crosses the line, anywhere round the city, is warned and counted down BORDER.warnMs; a swarm of FPV
   drones flies in out of the fog meanwhile, comes round over him as the time runs out, and then they dive at him one after
   another. Shot down or spent, they are followed by the next swarm, a larger one, for as long as he stays there. Back over
   the line nobody touches him: the drones wait over the spot a little and fly home; who returns within coolMs is not warned
   again from the start. A house is no shelter: whom they lose from sight for blindMs they strike at through its walls.
   Everybody alike, the bots too, which do not go there by themselves (world.walkable). The flight, the sight and the blast
   are those of the raid's drones (drones.mjs, guard); here is whom they hunt and when. */
import { W_EDGE } from './combat.mjs';
import { outward, beyond } from '../src/landmarks/border-plan.mjs';

export const BORDER = {
  warnMs: 6000, coolMs: 8000,
  leadMs: 5000, out: 200, alt: 30,   // the swarm sets out so long before the time is up, so many metres behind him and over the ground
  swarm: 8, more: 2, most: 14, few: 2, gapMs: 7000, air: 56,   // its drones, how many more in each next one, and at most; the next comes when so few are left, no sooner than gapMs; all of them in the air
  dmg: 75, see: 220, dive: 2, turnMs: 650, blind: 25, blindMs: 6000,   // a blast at its heart; the sight; how many dive at one man, how long after one another; what a strike at his house does
  hold: 6000, orbit: 30,
};

/* game: { players, now, send, over, guard, drones } of createGame; over(): nobody is hurt now (the round is decided);
   guard, drones: of the raid (drones.mjs), drones() the Map of all in the air */
export function createBorder({ players, now, send, over, guard, drones }) {
  /* A player's p.edge: { on, next: when the hunt opens, sent: how many swarms came for him, again: the next one no sooner,
     turn: the next dive no sooner, seen: when a drone saw him last, told: what his page knows, left and outAt: what was
     left of the countdown when he went back } */
  const on = p => p.alive && !!p.edge?.on;
  const duty = {
    w: W_EDGE, dmg: BORDER.dmg, blind: BORDER.blind, see: BORDER.see, hold: BORDER.hold, orbit: BORDER.orbit, on,
    prey: (p, t) => on(p) && t >= p.edge.next && t > p.protectUntil && !over(),
    may: (p, t, divers) => divers < BORDER.dive && t >= p.edge.turn,
    dived(p, t) { if (p.edge) p.edge.turn = t + BORDER.turnMs; },
    saw(p, t) { if (p.edge) p.edge.seen = t; },
    near(d) { let best = null, bd = 900; for (const p of players.values()) if (on(p)) { const q = Math.hypot(p.x - d.x, p.z - d.z); if (q < bd) { bd = q; best = p; } } return best; },
    lost(d, t) {
      const p = players.get(d.seek); if (!p || !duty.prey(p, t) || t - Math.max(p.edge.seen, p.edge.next) < BORDER.blindMs || t < p.edge.turn) return null;
      return Math.hypot(p.x - d.x, p.z - d.z) < 120 ? p : null;
    },
  };
  // how many of them are after somebody round there
  function hunting(p) { let n = 0; for (const d of drones().values()) if (d.duty && d.mode !== 'leave' && Math.hypot(d.x - p.x, d.z - p.z) < 500) n++; return n; }
  function launch(p, e, t) {
    const n = Math.min(BORDER.most, BORDER.swarm + BORDER.more * e.sent), [ox, oz] = outward(p.x, p.z), side = (Math.random() - 0.5) * 160;
    const crew = Array.from({ length: n }, (_, i) => (i % 3 === 2 ? 'fast' : e.sent && i === 0 ? 'heavy' : 'fpv'));
    e.sent++; e.again = t + BORDER.gapMs; guard(duty, crew, [p.x + ox * BORDER.out - oz * side, p.z + oz * BORDER.out + ox * side], BORDER.alt, p, t);
  }
  function tell(p, e, t) { const left = Math.max(0, e.next - t), n = hunting(p), k = (left ? 'w' : 'h') + n; if (k === e.told) return; e.told = k; send(p, { t: 'border', on: true, left, n }); }
  function out(p, t) { const e = p.edge; if (e.on) { e.on = false; e.left = e.next - t; e.outAt = t; e.told = ''; send(p, { t: 'border', on: false }); } }
  function step(t = now()) {
    for (const p of players.values()) {
      const b = p.joined !== false && p.alive ? beyond(p.x, p.z) : -Infinity;
      if (b === -Infinity && !p.edge) continue;
      if (!p.alive) { out(p, t); p.edge = null; continue; }
      let e = p.edge;
      if (!e || !e.on) {
        if (b < 0.4) continue;   // on the line itself one may stand
        if (e && t - e.outAt < BORDER.coolMs) { e.on = true; e.next = t + Math.max(1200, e.left); }
        else e = p.edge = { on: true, next: t + BORDER.warnMs, sent: 0, again: 0, turn: 0, seen: 0, told: '', left: 0, outAt: 0 };
      } else if (b < 0) { out(p, t); continue; }
      if (t >= e.next - BORDER.leadMs && t >= e.again && t > p.protectUntil - BORDER.leadMs && !over() && hunting(p) <= BORDER.few) {
        let all = 0; for (const d of drones().values()) if (d.duty) all++; if (all + BORDER.swarm <= BORDER.air) launch(p, e, t);
      }
      tell(p, e, t);
    }
  }
  return { step };
}

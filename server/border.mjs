/* The edge of the map: the city is under quarantine (src/landmarks/border-plan.mjs, docs/game.md «Карантин на краю
   города»). Whoever crosses the line, anywhere round the city, is warned; after BORDER.warnMs a marksman fires past him, then every gapMs
   he hits: the third hit kills. Back over the line it stops; who returns within coolMs is not warned again from the start.
   A post shoots at everybody alike, the bots too, which do not go there by themselves (world.walkable). The shot is an
   ordinary one of the sniper rifle to the pages, by nobody (id 0): 'shot' and 'bhit', the damage by hurt. */
import { W_SNIPER } from './combat.mjs';
import { beyond, borderWorld, outward } from '../src/landmarks/border-plan.mjs';

export const BORDER = { warnMs: 6000, gapMs: 2200, dmg: 45, coolMs: 8000, reach: 95 };   // reach: farther from every tower another marksman fires, out of the fog

/* game: { players, now, send, hurt, bid, over, ground } of createGame; over(): nobody is hurt now (the round is decided) */
export function createBorder({ players, now, send, hurt, bid, over, ground }) {
  let eyes = null;   // of the marksmen on the towers of the posts
  const muzzle = p => {
    eyes ||= borderWorld(ground).posts.map(w => w.eye).filter(Boolean);
    let best = null, bd = BORDER.reach; for (const e of eyes) { const d = Math.hypot(p.x - e[0], p.z - e[2]); if (d <= bd) { bd = d; best = e; } }
    if (best) return best;
    const [nx, nz] = outward(p.x, p.z), x = p.x + 46 * nx - 14 * nz, z = p.z + 46 * nz + 14 * nx; return [x, Math.max(ground(x, z), -1.7) + 5.5, z];
  };
  // who hears it: the sniper rifle carries 600 m (src/game/mp.js otherShot)
  const near = (p, r, m) => { for (const q of players.values()) if (q === p || Math.hypot(q.x - p.x, q.z - p.z) < r) send(q, m); };
  function shoot(p, miss) {
    const o = muzzle(p), feet = p.y - 1.7, at = miss ? [p.x - 0.9, feet, p.z + 1.1] : [p.x, p.y - 0.45, p.z], d = at.map((v, i) => v - o[i]), L = Math.hypot(...d) || 1, b = bid();
    for (let i = 0; i < 3; i++) d[i] = +(d[i] / L).toFixed(4);
    near(p, 620, { t: 'shot', id: 0, w: 2, o: o.map(v => +v.toFixed(2)), rays: [[...d, +L.toFixed(2), b]] });
    if (miss) return;
    near(p, 40, { t: 'bhit', bid: b, by: 0, d: +L.toFixed(2), v: p.id, zone: 0, at: at.map(v => +v.toFixed(2)), bd: d, vf: 1 });
    hurt(p, p, BORDER.dmg, 0, W_SNIPER, o, d);
  }
  function out(p, t) { const e = p.edge; if (e.on) { e.on = false; e.left = e.next - t; e.outAt = t; send(p, { t: 'border', on: false }); } }
  // e: { on, next: when the next shot falls, shots: how many fell, left and outAt: what was left of the wait when he went back }
  function step(t = now()) {
    for (const p of players.values()) {
      const b = p.joined !== false && p.alive ? beyond(p.x, p.z) : -Infinity;
      if (b === -Infinity && !p.edge) continue;
      if (!p.alive) { out(p, t); p.edge = null; continue; }
      let e = p.edge;
      if (!e || !e.on) {
        if (b < 0.4) continue;   // on the line itself one may stand
        if (e && t - e.outAt < BORDER.coolMs) { e.on = true; e.next = t + Math.max(700, e.left); }
        else e = p.edge = { on: true, next: t + BORDER.warnMs, shots: 0, left: 0, outAt: 0 };
        send(p, { t: 'border', on: true, left: e.next - t, shots: e.shots });
      } else if (b < 0) { out(p, t); continue; }
      if (t < e.next || t <= p.protectUntil || over()) continue;
      e.next = t + BORDER.gapMs; shoot(p, e.shots++ === 0);
      if (p.alive) send(p, { t: 'border', on: true, left: BORDER.gapMs, shots: e.shots }); else { out(p, t); p.edge = null; }
    }
  }
  return { step };
}

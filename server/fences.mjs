/* ---------- the fences the cars have broken ----------
   A driver's page tells of a bay his car went through ('fence': src/world/fence-fall.js). The server opens the same gap
   for the bullets, the looks and the grenades of this game (world.fences.cut, src/world/fence-shots.mjs), tells the
   others, and tells who comes later (list, in 'hello'). It takes only a bay that a car can break, near the car that page
   moves. The gap stays till the next round, or till MEND_MS have passed and nobody is near to see it stand up again; of
   more than MAX the oldest stands up first. */
export const MAX = 600, MEND_MS = 240000, MEND_D = 80, REACH = 15;

export function brokenFences(world, players, now) {
  const down = new Map();   // the name of the bay (fence-break.mjs bayKey) → { x, z, t }
  const mend = k => { const b = down.get(k); down.delete(k); world.fences.mend(b.x, b.z); };
  return {
    /* the bay k broken by one of these cars. Returns the names of those that stand up for it, or null: it is not taken */
    hit(k, cars) {
      const m = /^(-?\d{1,6}),(-?\d{1,6})$/.exec(k); if (!m || !world.fences?.cut) return null;
      const x = m[1] / 10, z = m[2] / 10; if (!cars.some(c => Math.hypot(c.x - x, c.z - z) < REACH) || !world.fences.cut(x, z)) return null;
      const up = []; if (down.size >= MAX) { const old = down.keys().next().value; mend(old); up.push(old); }
      down.set(k, { x, z, t: now() }); return up;
    },
    // those that stand up now (asked every few seconds)
    tick() {
      const t = now(), up = [];
      for (const [k, b] of down) {
        if (t - b.t < MEND_MS) break;   // in their order: the rest are younger
        let seen = false; for (const p of players.values()) if (!p.bot && Math.hypot(p.x - b.x, p.z - b.z) < MEND_D) { seen = true; break; }
        if (!seen) { mend(k); up.push(k); }
      }
      return up;
    },
    list: () => [...down.keys()],
    clear() { down.clear(); world.fences?.mendAll?.(); }
  };
}

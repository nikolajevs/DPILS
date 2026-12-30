/* The windows broken in one game, for what goes in through them (the drones of a raid, drone-sweep.mjs). The panes are the
   page's (src/game/glass.js): each page breaks them itself, by the same shots and blasts. Here only a whole window counts,
   of the houses with rooms and storeys (world.facadeAt), and by the same rules: the damage a bullet does to a pane
   (PANE_DMG, shared with the page), a grenade thrown through it, a blast that sees it within its reach. Kept for each game
   apart: the houses are one for all the games of the process. A new round mends them (clear). */
export const PANE_DMG = [0.55, 0.34, 0.85, 0.45, 0.5, 0.55, 0.5, 0.5, 1];   // by weapon (WEAPONS): 1 brings a pane of ordinary size down
export const PANE_BLAST = { nade: 9, gl: 6, drone: 10.35 };   // m: how far a blast breaks the glass it sees (blastFx, src/game/mp.js); a drone: times the radius of its kind

export function createPanes(world) {
  const done = new Map();   // the facade → what each of its windows has taken; 1: broken
  const of = f => { let a = done.get(f); if (!a) done.set(f, a = new Float32Array(f.wins.length)); return a; };
  // the windows of f the straight way from a, len along d, goes through
  function crossed(f, a, d, len, fn) {
    f.wins.forEach((w, i) => {
      const den = d[0] * w.nx + d[2] * w.nz; if (Math.abs(den) < 0.02) return;
      const t = ((w.x - a[0]) * w.nx + (w.z - a[2]) * w.nz) / den; if (t < 0 || t > len || Math.abs(a[1] + d[1] * t - w.y) > w.hh) return;
      if (Math.abs((a[0] + d[0] * t - w.x) * -w.nz + (a[2] + d[2] * t - w.z) * w.nx) <= w.hw) fn(i);
    });
  }
  // the houses at both ends of it: a shot out of a room, a shot into one
  function through(a, d, len, k) {
    if (!world.facadeAt) return;
    const f = world.facadeAt(a[0], a[2]), g = world.facadeAt(a[0] + d[0] * len, a[2] + d[2] * len);
    for (const q of f === g ? [f] : [f, g]) if (q) crossed(q, a, d, len, i => { of(q)[i] += k; });
  }
  return {
    shot: (a, d, len, w) => through(a, d, len, PANE_DMG[w] ?? 0.5),
    flew(a, b) { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (l > 1e-3) through(a, [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l], l, 1); },
    blast(x, y, z, R) {
      if (!world.facadesNear) return; y += 0.15;
      for (const f of world.facadesNear(x, z, R)) f.wins.forEach((w, i) => {
        const dx = w.x - x, dy = w.y - y, dz = w.z - z, l = Math.hypot(dx, dy, dz); if (l >= R || done.get(f)?.[i] >= 1) return;
        if (l < 0.7 || world.freePath([x, y, z], [dx / l, dy / l, dz / l], l) > l - 0.6) of(f)[i] = 1;
      });
    },
    open: (f, i) => done.get(f)?.[i] >= 1,
    clear: () => done.clear(),
  };
}

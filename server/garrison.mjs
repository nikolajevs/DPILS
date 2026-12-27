/* The guard of the fortress: bots that keep it all the time (docs/game.md «Гарнизон крепости»). Two stand outside each of
   its four gates and look at the road, the rest go the rounds inside, from gate to gate past the garden and the arsenals.
   posts: { x, z, yaw, gate }, the way a guard looks from it; beat: the stations of the round, in order round the fortress;
   area: the field they keep to, the fortress with its moat and the roads before the gates */
import { lmW } from '../src/landmarks/frame.mjs';
import { FORT_CIRCLE } from '../src/fortress/fort-circle.mjs';
import { KON } from '../src/fortress/konstantin.mjs';
/* max, share: so many guards, but no more than this share of the bots the server was asked for. Players push out the other
   bots, never a guard (game.mjs: spareBot, clearAround). backMs: a guard who falls comes back
   later than others: whoever clears a gate has it for a while. A guard who notices an enemy calls the `help` nearest free
   ones within `call` metres, once in callMs. reliefMs: whoever has stood so long is relieved by the next patrol that comes
   by and goes the rounds in its stead. stop: how long a patrol stops at a station; v: its pace, m/s */
export const GUARD = { max: 12, share: 0.2, backMs: 70000, call: 220, help: 3, callMs: 12000, reliefMs: 240000, stop: [4000, 13000], v: 4.2, level: { easy: 'normal', normal: 'hard', hard: 'hard' } };

export function garrisonOf(gates, world, spots, inside) {
  if (!gates) return null;
  // the frame of a gate: u from the field into the town
  const G = gates.filter(g => g.kind !== 'pst').map(g => ({ f: g.f, a: g.a, a2: g.a2, pw: g.pw })); G.push({ f: KON.f, a: -KON.sides[1].uo, a2: KON.sides[0].ui + 6, pw: KON.pw });
  // the nearest place to stand: a post beside a wall or a rail may fall on it
  const near = ([x, z]) => { for (let r = 0; r <= 6; r += 0.5) for (let k = 0; k < (r ? 12 : 1); k++) { const a = k / 12 * 6.283, nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r; if (world.walkable(nx, nz) && !world.waterAt?.(nx, nz)) return [nx, nz]; } return null; };
  const posts = [], beat = [];
  for (const side of [-1, 1]) G.forEach((g, i) => {
    const at = near(lmW(g.f, -g.a - 2.5, side * (g.pw + 1.1))); if (at) posts.push({ x: at[0], z: at[1], yaw: Math.atan2(g.f[2], g.f[3]), gate: i });   // facing −u, the field
  });
  G.forEach((g, i) => { const at = near(lmW(g.f, g.a2 + 9, 0)); if (at) beat.push({ x: at[0], z: at[1], gate: i }); });
  for (const s of spots) if (inside(s.x, s.z) && beat.every(q => Math.hypot(q.x - s.x, q.z - s.z) > 45)) { const at = near([s.x, s.z]); if (at) beat.push({ x: at[0], z: at[1], gate: -1 }); }
  const { cx, cz, R } = FORT_CIRCLE, round = q => Math.atan2(q.z - cz, q.x - cx); beat.sort((p, q) => round(p) - round(q));
  return posts.length && beat.length > 1 ? { posts, beat, area: { cx, cz, r: R + 60 } } : null;
}
// the duties in the order they are taken: a guard at every gate, two patrols, the second guards, the other patrols
export function dutiesOf(garrison) {
  const n = garrison.posts.length, half = Math.ceil(n / 2), post = i => ({ k: 'post', i }), walk = i => ({ k: 'walk', i });
  return [...Array(half).keys()].map(post).concat([0, 1].map(walk), [...Array(n - half).keys()].map(i => post(half + i)), [2, 3, 4, 5, 6, 7].map(walk));
}

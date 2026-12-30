/* What a player finds when he comes back into the match he plays in (a lost connection, a reloaded page, a walk to the
   lobby). It used to be a stranger's start: the score at nought, full health and a new place — and in the storm a way out
   of the fire: he left burning outside the circle and came back inside it, unhurt.
   game.mjs keeps for the length of the match what he left (match.back, by the key of the account): the score always; the
   body — the place, the health, the rounds, the things — for BACK.bodyMs of the fight, and to the end of a storm he left
   alive. While he is away the body is not on the field, nobody can shoot it.
   stormBody: where that body stands now that the circle may have gone on without it. Inside — where he left it. Outside —
   on the near edge, for the health the run there would have cost him (the way at the speed of a sprint, dps a second). Who
   left inside keeps BACK.minHp whatever the way: he could not see the circle move. Who left outside may have burnt to
   nothing: null, the storm has taken him. */
export const BACK = { bodyMs: 180000, minHp: 25, rim: 0.97 };

export const outside = (x, z, c) => Math.max(0, Math.hypot(x - c.x, z - c.z) - c.r);
export function stormBody(b, cur, dps, speed) {
  const far = outside(b.x, b.z, cur); if (!far) return { x: b.x, z: b.z, hp: b.hp };
  let hp = Math.round(b.hp - far / speed * dps);
  if (!b.burning) hp = Math.max(Math.min(b.hp, BACK.minHp), hp);
  if (hp <= 0) return null;
  const d = Math.hypot(b.x - cur.x, b.z - cur.z), k = cur.r * BACK.rim / d;
  return { x: cur.x + (b.x - cur.x) * k, z: cur.z + (b.z - cur.z) * k, hp };
}

/* The server sends a circle every two seconds and at each change of kind. During a shrink it travels
   linearly from cur to to in exactly left ms (server/storm.mjs, stageCircle). t0 includes the hold.
   Use the same clock for the wall and the countdown, even across a long frame or a late packet.
   Before the first world snapshot after joining, only the time of receipt is known. */
export function advanceStorm(s, now, serverNow) {
  const { cur, to, disp, left } = s;
  const age = Math.max(0, serverNow != null && s.t1 != null ? serverNow - (s.t1 - left) : now - s.recvAt);
  if (s.kind !== 'shrink' || !to) {
    Object.assign(disp, cur);
    return age;
  }
  const k = left > 0 ? Math.min(1, age / left) : 1;
  const r = cur.r + (to.r - cur.r) * k;
  // A small correction of the network clock must never push a closing wall back out.
  if (r <= disp.r) {
    disp.x = cur.x + (to.x - cur.x) * k;
    disp.z = cur.z + (to.z - cur.z) * k;
    disp.r = r;
  }
  return age;
}

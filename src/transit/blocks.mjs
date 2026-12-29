/* ---------- which vehicle makes which run ----------
   The timetable names no vehicles. A day of runs is dealt out to the cars of the fleet as a depot does it: whoever has
   come to a last stop and stands there makes the next run from that stop; where nobody stands, a car comes out of the
   depot, another order of them every day; when all are out, the one that has waited longest anywhere. The same answer on
   every page: nothing here is random.
   runs: [{ id, start, end (seconds of the day), from: [x, z], to: [x, z] }…]; cars: how many there are; day: its number.
   Returns a Map: the id of a run → the index of its car. */
const NEAR = 300, TURN = 45, WAIT = 3600;   // metres between a last stop and the first of the next run, seconds to turn round, the longest a car waits for it
const mix = (a, b) => { let h = Math.imul(a + 1, 2654435761) ^ Math.imul(b + 7, 1597334677); h ^= h >>> 15; h = Math.imul(h, 2246822519); return (h ^ h >>> 13) >>> 0; };
export function assign(runs, cars, day) {
  const out = new Map(), depot = Array.from({ length: cars }, (_, i) => i).sort((a, b) => mix(a, day) - mix(b, day) || a - b), road = [];   // road: { car, free (when it may go again), x, z }
  for (const r of [...runs].sort((a, b) => a.start - b.start || a.id - b.id)) {
    let q = null;
    for (const c of road) if (c.free + TURN <= r.start && r.start - c.free < WAIT && Math.hypot(c.x - r.from[0], c.z - r.from[1]) < NEAR && (!q || c.free < q.free)) q = c;
    if (!q && depot.length) road.push(q = { car: depot.shift() });
    if (!q) for (const c of road) if (c.free <= r.start && (!q || c.free < q.free)) q = c;
    if (!q) { out.set(r.id, mix(r.id, day) % cars); continue; }   // more runs at a time than cars: two of a number
    out.set(r.id, q.car); q.free = r.end; q.x = r.to[0]; q.z = r.to[1];
  }
  return out;
}

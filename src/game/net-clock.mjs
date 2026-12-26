/* The clock of the snapshots: which moment of the fight the page draws now (tools/net-test.mjs checks it).
   The others — the bodies, the cars, the drones — are drawn a little in the past, between two snapshots. The moment of
   a snapshot is the server's own (snap.now), not the time it came at: an uneven network brings several at once after a
   pause, a long frame lets several wait, and by the time of coming they all stood at one moment and the bodies jerked.
     off    the page's clock − the server's, by the snapshot that came fastest in the last WINDOW seconds: the others
            were held up on the way, and their delay says nothing about the clocks
     delay  how far in the past the picture is: BASE on an even network (a snapshot comes every 67 ms, and it was 120 till
            the server began to tell the places of one moment, server/even.mjs: together they are as late as before); on an
            uneven one as much as the snapshots are late there (all but the latest few of the last KEEP), up to MAX
     view   the moment drawn, in the server's time. It never jumps while the network lives: a new delay is reached by
            running a little slower or faster than the clock (SLOW, FAST) */
export const BASE = 90, MAX = 300;
const WINDOW = 15, KEEP = 150, SHARE = 0.97, SPARE = 8, SLOW = 0.2, FAST = 0.08, LOST = 700;   // seconds; snapshots (10 s); the share of them that must be in time; ms over it; the change of the speed; ms: farther off than this it jumps

export function createNetClock() {
  let mins, late, off, last, peak, view, at, delay, count;
  const reset = () => { mins = []; late = []; off = null; last = -Infinity; peak = 0; view = null; at = 0; delay = BASE; count = 0; };
  reset();
  // the delay the last snapshots ask for: each was awaited by the frames till the picture would have needed it (peak)
  function asked() {
    if (!late.length) return BASE;
    const s = [...late].sort((a, b) => a - b);
    return Math.max(BASE, Math.min(MAX, s[Math.ceil(SHARE * s.length) - 1] + SPARE));
  }
  return {
    reset,
    // a snapshot made at `now` by the server's clock has come at t by the page's
    snap(now, t) {
      if (now < last || now - last > 60000) { const n = count; reset(); count = n; }   // the server's clock was set, or long nothing: from the beginning
      if (last > 0) { late.push(peak); if (late.length > KEEP) late.shift(); delay = asked(); }
      const s = Math.floor(t / 1000), d = t - now, b = mins[mins.length - 1];
      if (b && b[0] === s) b[1] = Math.min(b[1], d); else mins.push([s, d]);
      while (s - mins[0][0] >= WINDOW) mins.shift();
      off = Math.min(...mins.map(m => m[1]));
      last = now; peak = 0; count++;
    },
    // the moment to draw at t; any number of calls a frame
    view(t) {
      if (off === null) return 0;
      peak = Math.max(peak, t - off - last);
      const want = t - off - delay;
      if (view === null || Math.abs(want - view - (t - at)) > LOST) view = want;
      else if (t > at) { const dt = t - at, err = want - view - dt; view += dt + Math.max(-SLOW * dt, Math.min(FAST * dt, err)); }
      at = Math.max(at, t);
      return view;
    },
    get drawn() { return view === null ? undefined : Math.round(Math.min(view, last)); },   // the moment really on the screen: with no newer snapshot the bodies stand where the last one has them
    server: t => (off === null ? t : t - off),   // the server's clock at t, as late as the fastest snapshot was on its way
    get delay() { return off === null || view === null ? 0 : Math.round(at - off - view); },   // ms, for the panel of F3
    get count() { return count; },   // the snapshots that came over this connection: the server hears it back (s, server/wire.mjs)
  };
}
// the one of the fight: mp.js feeds it, vehicles.js and drones.js draw by it
export const NET = createNetClock();

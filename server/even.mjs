/* The even step of the others (tools/net-test.mjs checks it).
   The pages tell where their players are 20 times a second and the bots think as often, while a snapshot goes 15 times
   a second. It used to carry the last place that had come, 0 to 50 ms old by chance, under its own moment: a man who
   walked evenly went now at 0.75, now at 1.4 of his speed on every screen, and one on a phone of 7 frames a second or on
   an uneven line stood and leapt. Now a snapshot tells where he was `hold` ms before it, between two of his states.
     made   when a state was made, by the server's clock: the page says the time by its own (n), and the state that came
            fastest in the last WINDOW seconds tells the difference of the two; the others were held up on the way. A bot
            and a page of before say nothing: the moment it came
     hold   as long as his states make a snapshot wait (all but the latest few of the last KEEP), MIN to MAX. A new one
            is reached by going a little slower or faster (TURN), never by a jump
   A page gains nothing by a false n: it moves its own picture by MAX at most, as a state sent late does without a lie,
   and the shots are judged by that same picture (shown in game.mjs). */
export const MIN = 50, MAX = 150;
const WINDOW = 10, KEEP = 40, SHARE = 0.93, TURN = 0.12, SPAN = 600, LONG = 500;   // seconds; states (2 s); the share of them that must be in time; ms of the hold for a ms of the clock; ms of the path kept; ms without a state after which nothing leads from the old place to the new

// the clock of one page: (the moment a state came, the page's own time in it) → when it was made
export function sentClock() {
  let mins = [];
  return (t, n) => {
    if (!Number.isFinite(n)) return t;
    const s = Math.floor(t / 1000), d = t - n;
    if (mins.length && Math.abs(d - mins[mins.length - 1][1]) > 60000) mins = [];   // one of the clocks was set
    const b = mins[mins.length - 1]; if (b && b[0] === s) b[1] = Math.min(b[1], d); else mins.push([s, d]);
    while (s - mins[0][0] >= WINDOW) mins.shift();
    return Math.max(t - MAX, Math.min(t, n + Math.min(...mins.map(m => m[1]))));
  };
}

// the way of one body or car. A pose is an array of numbers; angles: the places in it that turn, the shorter way round
export function evenPath(angles = []) {
  let path = [], needs = [], n5 = 0, want = MIN, hold = MIN, told = 0;
  return {
    add(t, pose, made = t) {
      let last = path[path.length - 1]; if (last && t - last[0] > LONG) { path = []; last = null; }
      if (last) {
        needs.push(t - last[0]); if (needs.length > KEEP) needs.shift();
        if (++n5 % 5 === 0) want = Math.max(MIN, Math.min(MAX, [...needs].sort((a, b) => a - b)[Math.ceil(SHARE * needs.length) - 1]));   // every fifth: 256 bots walk on one process
      }
      if (last && made <= last[0]) last[1] = pose; else path.push([made, pose]);
      while (path.length > 2 && t - path[1][0] > SPAN) path.shift();
    },
    // the pose for a snapshot made at t; null: no state of late, he is where the server has him
    at(t) {
      const n = path.length - 1; if (n < 0 || t - path[n][0] > LONG) return null;
      const most = TURN * Math.min(200, Math.max(0, t - told)); told = t; hold += Math.max(-most, Math.min(most, want - hold));
      const T = t - hold; let i = n; while (i > 0 && path[i][0] > T) i--;
      const [ta, a] = path[i], [tb, b] = path[Math.min(n, i + 1)], k = tb > ta ? Math.max(0, Math.min(1, (T - ta) / (tb - ta))) : 1;
      return a.map((v, j) => { let d = b[j] - v; if (angles.includes(j)) d = Math.atan2(Math.sin(d), Math.cos(d)); return v + d * k; });
    },
    clear() { path = []; },   // put elsewhere (a spawn, a car brought anew)
    get hold() { return Math.round(hold); },
  };
}

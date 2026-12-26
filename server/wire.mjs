/* What goes to a page over the line of the fight, and how much of it. For both sides: the server (game.mjs) and the
   page (src/game/mp.js). A page says that it understands this by net: 1 in its join; an older one gets everything whole.

   The table of the players (Tab). The whole of it is 7 KB for 64 players, and from one time to the next a few numbers
   change in it. So a page gets it whole once, then only what changed:
     { t: 'board', board: [row, …] }                    whole
     { t: 'board', d: [{ id, …changed }, …], x: [id] }  d: the changed fields of the rows (null: gone from the row) and the new rows, x: who left
   The line keeps the order and loses nothing, so the page's copy stays the same as the server's.

   The snapshots of the world on a line slower than they come. Nobody sees that they queue: the socket hands them over to
   the system and the proxy, and there they lie for seconds. The page says with its states how many snapshots it has got
   (s), so the server knows how long each was on its way (there, and the count back) and how many still are. While the
   way is no longer than usual, all go. Once it is longer by LATE ms, there is a queue: fewer may be on their way at once
   (win), the others are left out, and the page gets the newest one instead of all the old. When the way is short again,
   more may. So the queue stays a quarter of a second long however slow the line is, and the line is used whole. A pause
   of the network that brings everything at once at its end is no queue: the last one was not long on its way.
   A page that says nothing more (hidden, frozen) gets one snapshot in PROBE ms. */
export const LATE = 250, PROBE = 1000;
const FULL = 12, SOLO = 5, STUCK = 65536;   // so many on the way at once on a good line (0.8 s of them); see `usual`; bytes that wait in the socket itself: for a page that does not count

/* ---- the server ---- */
// rows → the message for those who have the last ones, or null when nothing changed
export function tableChanges() {
  const told = new Map();   // id → his row as the pages have it
  return rows => {
    const d = [], x = [], here = new Set();
    for (const row of rows) {
      const was = told.get(row.id), diff = { id: row.id }; here.add(row.id); told.set(row.id, row);
      if (!was) { d.push(row); continue; }
      let n = 0; for (const k in row) if (row[k] !== was[k]) { diff[k] = row[k] ?? null; n++; }
      if (n) d.push(diff);
    }
    for (const id of told.keys()) if (!here.has(id)) { told.delete(id); x.push(id); }
    return d.length || x.length ? { t: 'board', d, x: x.length ? x : undefined } : null;
  };
}

// the snapshots on their way to one page; counts: it says how many it has got
export function snapFlow(counts) {
  const way = [], solo = [];   // way: those not yet confirmed; solo: how long the last ones took that went alone, with none before them in the queue
  let sent = 0, got = 0, last = -Infinity, win = 2, more = 1, cut = -Infinity, late = false;   // it begins with two: the first ones follow the hello, 50 KB, and on a slow line a queue made then would be taken for its usual way
  let usual = Infinity;   // the way without a queue: the shortest; when the line has become longer for good, the last solo ones show it
  const full = () => counts && way.length >= Math.floor(win);
  return {
    behind: () => full() || late,   // no voice for him now: it would take the line from the fight
    ready: (t, waiting = 0) => !(full() || waiting > STUCK) || t - last >= PROBE,
    sent(t) { sent++; last = t; if (counts) way.push({ t, alone: !way.length }); },
    got(n, t) {   // the page has n snapshots
      if (!Number.isInteger(n) || n <= got || n > sent) return;
      const k = way.length - (sent - n); got = n; if (k <= 0) return;
      const { t: from, alone } = way[k - 1], took = t - from, many = way.length; way.splice(0, k);
      if (alone) { solo.push(took); if (solo.length > SOLO) solo.shift(); }
      usual = alone && solo.length === SOLO ? Math.min(...solo) : Math.min(usual, took);
      late = took - usual > LATE;
      if (late) { if (t - cut > took) { win = Math.max(1, Math.min(win, many) * 0.7); more = 0.25; cut = t; } }   // once for each round: the effect of a cut is seen a round later
      else if (took - usual < LATE / 2) win = Math.min(FULL, win + more);
    },
  };
}

/* ---- the page ---- */
// the table after the message m
export function tableAfter(table, m) {
  if (m.board) return m.board;
  const gone = new Set(m.x), out = table.filter(e => !gone.has(e.id));
  for (const d of m.d || []) {
    let e = out.find(q => q.id === d.id); if (!e) out.push(e = {});
    for (const k in d) if (d[k] === null) delete e[k]; else e[k] = d[k];
  }
  return out;
}

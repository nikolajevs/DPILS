import { TOUCH } from '../render/device.js';

/* ---------- helpers beside the page ----------
   The city is built on the thread of the page. The long sums of the build that need neither the scene nor the video card
   go to helpers (Web Workers, src/core/helper-worker.mjs) while the page goes on with what does not wait for them: the
   ground cut to the relief (src/world/ground-jobs.js), the routes of the buses and trams (src/transit/transit.js), the
   far models of the fighters (src/game/far-models.js). They
   run the same pure modules (.mjs) with the same numbers, so what they answer is what the page would work out itself;
   and it does where there are no helpers (one processor, an old browser, a helper that failed): every ask() is refused
   then, and whoever asked has its own way.

   A helper has at most two pieces of work at a time: the page answers only between its own slices (src/core/pause.js),
   and one piece waiting keeps a helper busy till then. */
let team = null;

// most: no more of them than that
function openHelpers(most = 4) {
  const n = Math.min(most, TOUCH ? 2 : 4, (navigator.hardwareConcurrency || 2) - 1);
  if (team || n < 1 || typeof Worker === 'undefined') return;
  const t = { crew: [], queue: [], wait: new Map(), next: 1 };
  try {
    for (let i = 0; i < n; i++) {
      const h = { w: new Worker(new URL('./helper-worker.mjs', import.meta.url), { type: 'module' }), busy: 0 }; t.crew.push(h);
      h.w.onmessage = ({ data: m }) => { const p = t.wait.get(m.id); if (!p) return; t.wait.delete(m.id); h.busy--; if (m.error) fail(t, m.error); else p.done({ out: m.out, by: h }); feed(t); };
      h.w.onerror = h.w.onmessageerror = e => { if (e.preventDefault) e.preventDefault(); fail(t, e.message || 'it did not start'); };
    }
    team = t;
  } catch (e) { fail(t, e.message); }
}
// they go when the city stands; whoever still waits for them is refused, as after a failure
function closeHelpers() {
  const t = team; team = null; if (!t) return;
  for (const { w } of t.crew) w.terminate(); for (const p of t.wait.values()) p.no(new Error('no helpers any more')); t.wait.clear();
}
const helpers = () => (team ? team.crew.length : 0);
// something every helper keeps for the work that follows (the heights of the ground)
function tellHelpers(m) { if (team) for (const { w } of team.crew) w.postMessage(m); }
// one failed: all of them go, and the page does the work they had
function fail(t, why) {
  if (!t.crew.length) return;
  console.warn('helpers: a helper failed, the page does their work: ' + why);
  for (const { w } of t.crew) w.terminate(); t.crew.length = t.queue.length = 0; if (team === t) team = null;
  for (const p of t.wait.values()) p.no(new Error(why)); t.wait.clear();
}
function feed(t) {
  while (t.queue.length) { let h = null; for (const c of t.crew) if (c.busy < 2 && (!h || c.busy < h.busy)) h = c; if (!h) return; give(h, t.queue.shift()); }
}
function give(h, m) { h.busy++; h.w.postMessage(m); }
/* a piece of work for the next free helper, or for the one that keeps its first part (by, from its answer)
   → a promise of { out: its answer, by } */
function ask(m, by = null) {
  const t = team; if (!t) return Promise.reject(new Error('no helpers'));
  return new Promise((done, no) => { m.id = t.next++; t.wait.set(m.id, { done, no }); if (by) give(by, m); else { t.queue.push(m); feed(t); } });
}

export { ask, closeHelpers, helpers, openHelpers, tellHelpers };

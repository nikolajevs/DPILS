import { TOUCH } from '../render/device.js';

/* ---------- helpers beside the page ----------
   The city is built on the thread of the page. The long sums of the build that need neither the scene nor the video card
   go to helpers (Web Workers, src/core/helper-worker.mjs) while the page goes on with what does not wait for them: the
   ground cut to the relief (src/world/ground-jobs.js) and its meshes into tiles (src/render/chunks.js), the routes of the
   buses and trams (src/transit/transit.js), the far models of the fighters (src/game/far-models.js), the atlases of the
   facades and the roofs (src/render/atlases.js); and they unpack the finished parts (src/core/ready.js). They run the
   same pure modules (.mjs) with the same numbers, so what they answer is what the page would work out itself; and it does
   where there are no helpers (one processor, an old browser, a helper that failed): every ask() is refused then, and
   whoever asked has its own way.

   A helper has at most two pieces of work at a time: the page answers only between its own slices (src/core/pause.js),
   and one piece waiting keeps a helper busy till then.

   Whoever asks may give arrays away for good (gave: their buffers): they go to the helper without a copy. A helper that
   could not do such a piece sends them back with its error (back), and one that has them is not stopped before it has
   answered, whatever the others do; only with a helper that broke down they are lost. */
let team = null;

// most: no more of them than that
function openHelpers(most = 4) {
  const n = Math.min(most, TOUCH ? 2 : 4, (navigator.hardwareConcurrency || 2) - 1);
  if (team || n < 1 || typeof Worker === 'undefined') return;
  const t = { crew: [], queue: [], wait: new Map(), next: 1 };
  try {
    for (let i = 0; i < n; i++) {
      const h = { w: new Worker(new URL('./helper-worker.mjs', import.meta.url), { type: 'module' }), busy: 0 }; t.crew.push(h);
      h.w.onmessage = ({ data: m }) => {
        const p = t.wait.get(m.id); if (!p) return; t.wait.delete(m.id); h.busy--;
        if (!m.error) p.done({ out: m.out, by: h }); else { p.no(Object.assign(new Error(m.error), { back: m.back })); if (!m.own) fail(t, m.error); }   // own: a file that did not come (src/core/ready.js), nothing wrong with the helper; or a browser that cannot paint there (src/render/atlases.js)
        if (t.crew.length) feed(t); else if (!holds(t, h)) h.w.terminate();
      };
      h.w.onerror = h.w.onmessageerror = e => { if (e.preventDefault) e.preventDefault(); fail(t, e.message || 'it did not start', h); };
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
const holds = (t, h) => [...t.wait.values()].some(p => p.gave && p.by === h);   // does it have arrays that were given away?
// one failed (broke: it does not answer any more): all of them go, and the page does the work they had
function fail(t, why, broke = null) {
  if (t.crew.length) console.warn('helpers: a helper failed, the page does their work: ' + why);
  const crew = t.crew.splice(0); t.queue.length = 0; if (team === t) team = null;
  for (const [id, p] of t.wait) if (!p.gave || !p.by || p.by === broke) { t.wait.delete(id); p.no(Object.assign(new Error(why), { lost: !!(p.gave && p.by) })); }
  for (const h of crew) if (h === broke || !holds(t, h)) h.w.terminate();
}
function feed(t) {
  while (t.queue.length) { let h = null; for (const c of t.crew) if (c.busy < 2 && (!h || c.busy < h.busy)) h = c; if (!h) return; give(t, h, t.queue.shift()); }
}
function give(t, h, m) { const p = t.wait.get(m.id); p.by = h; h.busy++; h.w.postMessage(m, p.gave || []); }
/* After the build the team is gone: one helper for as long as work() runs. Several works may overlap (a figure is put on
   while a car comes): the helper goes with the last of them */
let users = 0, lent = false;
async function withHelper(work) {
  users++; if (!team) { openHelpers(1); lent = true; }
  try { return await work(); } finally { if (!--users && lent) { lent = false; closeHelpers(); } }
}
/* a piece of work for the next free helper, or for the one that keeps its first part (by, from its answer); gave: the
   buffers it takes away with it
   → a promise of { out: its answer, by } */
function ask(m, by = null, gave = null) {
  const t = team; if (!t) return Promise.reject(new Error('no helpers'));
  return new Promise((done, no) => { m.id = t.next++; t.wait.set(m.id, { done, no, by: null, gave }); if (by) give(t, by, m); else { t.queue.push(m); feed(t); } });
}

export { ask, closeHelpers, helpers, openHelpers, tellHelpers, withHelper };

/* A helper beside the page for the long sums of the build (src/core/helpers.js starts it): { ground, patches } gives it
   the heights, every other message is a piece of work { id, do, … }, answered with { id, out } or { id, error }. */
import { groundWork } from '../world/ground-work.mjs';
import { routeWork } from '../transit/route-work.mjs';
import { farWork } from '../game/far-work.mjs';

let ground = null;
const buffers = (v, out) => { if (ArrayBuffer.isView(v)) out.add(v.buffer); else if (v && typeof v === 'object') for (const k in v) buffers(v[k], out); return out; };
self.onmessage = ({ data: m }) => {
  if (m.ground) { ground = groundWork(m.ground, m.patches); return; }
  try { const out = m.do === 'routes' ? routeWork(m) : m.do === 'far' ? farWork(m) : ground(m); self.postMessage({ id: m.id, out }, [...buffers(out, new Set())]); }
  catch (e) { self.postMessage({ id: m.id, error: String(e && e.message || e) }); }
};

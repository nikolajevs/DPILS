/* A helper beside the page for the long sums of the build (src/core/helpers.js starts it): { ground, patches } gives it
   the heights, every other message is a piece of work { id, do, … }, answered with { id, out } or { id, error }; a mesh to
   cut comes for good, and goes back with the error (back). */
import './hypot.js';
import { groundWork } from '../world/ground-work.mjs';
import { routeWork } from '../transit/route-work.mjs';
import { farWork } from '../game/far-work.mjs';
import { tileWork } from '../render/tiles.mjs';
import { atlasWork } from '../render/atlas-work.mjs';
import { unpack } from './ready-pack.mjs';

let ground = null, tiles = null;
const buffers = (v, out) => { if (ArrayBuffer.isView(v)) out.add(v.buffer); else if (v && typeof v === 'object') for (const k in v) buffers(v[k], out); return out; };
// a finished part of the city (src/core/ready.js)
async function readyWork({ url }) { const r = await fetch(url, { priority: 'high' }); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return unpack(new Uint8Array(await r.arrayBuffer())); }
const answer = (id, out) => self.postMessage({ id, out }, [...buffers(out, new Set())]);
self.onmessage = ({ data: m }) => {
  if (m.ground) { ground = groundWork(m.ground, m.patches); tiles = tileWork(m.ground, m.patches); return; }
  if (m.do === 'ready' || m.do === 'atlas') { (m.do === 'ready' ? readyWork : atlasWork)(m).then(out => answer(m.id, out)).catch(e => self.postMessage({ id: m.id, error: String(e && e.message || e), own: true })); return; }
  try { answer(m.id, m.do === 'routes' ? routeWork(m) : m.do === 'far' ? farWork(m) : m.do === 'tiles' ? tiles(m) : ground(m)); }
  catch (e) { const back = m.do === 'tiles' ? { R: m.R, index: m.index } : undefined; self.postMessage({ id: m.id, error: String(e && e.message || e), back }, [...buffers(back, new Set())]); }
};

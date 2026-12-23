import { STATE } from '../core/state.js';
import { PIECE, lazyLod } from '../landmarks/lazy-tiles.js';
import { KitGB, Pen } from './kit.js';
import { kitMesh } from './kit-material.js';

/* ---------- the smallest parts, right round the eye ----------
   The handrails of the balconies and the washing on them, the hinges of the gates, the mouths of the chimneys: a
   centimetre or two, seen in the street in front of one and not at the end of it. nearParts(bb, draw) keeps for the
   tile of NT metres how to draw what stands in the box bb; the tiles within NEAR_R of the eye are drawn (a few milliseconds
   a frame, src/landmarks/lazy-tiles.js) into one mesh each, those left behind freed. They throw no shadow: what is big
   enough to throw one stands among the details of the house. */
const NT = 96, NEAR_R = 150, AHEAD = 50, TILES = new Map();
let LIST = null;

function nearParts([x0, z0, x1, z1], draw) {
  const i = Math.floor((x0 + x1) / 2 / NT), j = Math.floor((z0 + z1) / 2 / NT), k = (i + 1000) * 4096 + j + 1000;
  let t = TILES.get(k); if (!t) { TILES.set(k, t = { x0: i * NT, z0: j * NT, s: NT, draws: [], m: null }); LIST = null; }
  // the tile covers all that is drawn in it: a long house reaches over its sides
  const x = Math.min(t.x0, x0), z = Math.min(t.z0, z0), s = Math.max(t.x0 + t.s, x1) - x, w = Math.max(t.z0 + t.s, z1) - z;
  t.x0 = x; t.z0 = z; t.s = Math.max(s, w); t.draws.push(STATE.GBC, draw);   // the lift of its house over the ground goes with it
}
function* build(t) {
  const P = new Pen(new KitGB()), take = () => { const m = kitMesh(P.b, false, true); if (m) m.name = 'near parts'; return m; };
  for (let k = 0; k < t.draws.length; k += 2) {
    const gbc = STATE.GBC; STATE.GBC = t.draws[k];
    try { t.draws[k + 1](P); } finally { STATE.GBC = gbc; }
    yield; if (P.b.v > PIECE) yield take();
  }
  yield take();
}
// with the LOD (src/buildings/buildings.js, detailLod): r how far the details of the houses are drawn on this device
function nearLod(x, z, h, r) { lazyLod(LIST ||= [...TILES.values()], x, z, h, Math.min(NEAR_R, r * 0.4), build, { now: 0, soon: 0, margin: AHEAD, keep: 2 * AHEAD, reach: -Infinity }); }

export { nearLod, nearParts };

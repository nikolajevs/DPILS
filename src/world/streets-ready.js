import { CARROAD, COL, LINES, ROAD, STREAM, TRAMLINES } from './data.js';
import { TRAMGRID } from '../transit/transit.js';
import { wallsReady } from '../buildings/roofs.js';
import { known } from '../core/made.mjs';
import { fineOf, snap } from '../core/ready.js';
import { bbox } from '../core/util.js';
import { TOUCH } from '../render/device.js';
import { cutComp } from './cutting.js';
import { BRIDGES, BRSEG, TERR } from './terrain.js';
import { ovPrep } from './overpass.js';
import { RING_AREAS } from './roundabouts.js';
import { signalsReady } from './signals.js';
import { smallReady } from './small-bridges.js';
import { sheetsReady } from './streets.js';
import { wearReady } from './streetwear.js';
import { tracksReady } from './tracks.js';
import { slabsReady } from './walkgrid.js';

/* The finished streets (src/core/ready.js). buildLines leaves the city more than its meshes: the lines for the map, the
   routes and the bots, the grids of the carriageways and of the walls, the decks of the bridges, the walks, the poles, the
   rails under the trams. streetsOut gathers all of it, streetsIn lays it where buildLines would have left it, the meshes
   and their materials in the same order (three draws opaque things in the order their materials were made).

   Whoever lets the streets leave something new in a module adds it here: tools/ready.mjs --check compares every variable
   of every module after a build and after a finished part, and fails the CI where they differ. */
const GRIDS = { ROAD, COL, CARROAD, STREAM, TRAMGRID, BRSEG };
const POINT = fineOf('position');
const parts = { walls: wallsReady, slabs: slabsReady, small: smallReady, tracks: tracksReady, signals: signalsReady, sheets: sheetsReady, wear: wearReady };
const names = () => known('cutComp', cutComp);   // the functions the walks keep that have no maker of their own
/* A phone that built the streets itself: their points put on the grid of the file (snap), so that both ways give the same
   city to the bit */
function streetsSettle() {
  if (!TOUCH) return;
  const on = a => snap(a, POINT), at = x => Math.round(x * POINT) / POINT + 0;
  for (const l of LINES) { on(l.pts); if (l.dp) on(l.dp); l.bb = bbox(l.pts); }
  for (const k in GRIDS) GRIDS[k].redo(at);
  slabsReady.settle(on);
}
// a list of objects as a list for each of their keys
const COLS = ['cls', 'name', 'pts', 'bridge', 'w', 'zone', 'side', 'one', 'ring', 'raw', 'isDual', 'dp'];
function streetsOut() {
  names();
  const v = { grids: Object.fromEntries(Object.entries(GRIDS).map(([k, G]) => [k, G.columns()])), bridges: BRIDGES.slice(1), lines: Object.fromEntries(COLS.map(k => [k, LINES.map(l => l[k])])), TRAMLINES, RING_AREAS };   // the first deck: the overpass, ovPrep
  for (const k in parts) v[k] = parts[k].out();
  return v;
}
function streetsIn(v) {
  if (!TERR.on || LINES.length || COL.s.length || BRIDGES.length) throw new Error('the finished streets do not fit this city');
  ovPrep(); BRSEG.clear(); BRIDGES.push(...v.bridges);
  for (const k in GRIDS) GRIDS[k].fill(...v.grids[k]);
  const L = v.lines; L.pts.forEach((pts, i) => LINES.push({ cls: L.cls[i], name: L.name[i], pts, bridge: L.bridge[i], bb: bbox(pts), w: L.w[i], zone: L.zone[i], side: L.side[i], one: L.one[i], ring: L.ring[i], raw: L.raw[i], isDual: L.isDual[i], dp: L.dp[i] }));
  for (const [to, from] of [[TRAMLINES, v.TRAMLINES], [RING_AREAS, v.RING_AREAS]]) for (const x of from) to.push(x);
  parts.walls.lay(v.walls); smallReady.decks(v.small); parts.slabs.lay(v.slabs);
  parts.tracks.lay(v.tracks); parts.signals.lay(v.signals);
  parts.sheets.lay(v.sheets, () => smallReady.draw(v.small)); parts.wear.lay(v.wear);
}
// after the build or the laying: what was kept for streetsOut goes
function streetsDone() { for (const k in parts) parts[k].done?.(); }

export { names as streetNames, streetsDone, streetsIn, streetsOut, streetsSettle };

import { PX } from '../src/landmarks/piekrastes-street.mjs';

/* The fences of Piekrastes iela, off the pictures of Mapillary (April 2021) and the orthophoto of LGIA: what fills them, how high, their colour,
   piers and plinths. They go to YARDS.schoolWorks of yards.js with the other runs set by hand (tools/school-hand.js), and the front gardens of
   tools/fences.mjs give way to them. Openings are left where the pictures show gates.
   [kind, height, [(s, d)…], colour, pier, plinth]: s along the street, d off its axis, + to the railway (src/landmarks/piekrastes-street.mjs) */
const POST = ['plaster', '#5f5a52', 0.1], ZINC = '#8d9290', TUBE = '#8f9391', GREEN = '#2f5d3a';
const BLOCKS = [
  // the log house: its brown gate, the cream wall to the car wash
  ['sheet', 2, [[402.4, -13.6], [404.5, -12.9]], '#3f322c'], ['plaster', 2.3, [[404.7, -12.8], [410.6, -27], [416, -39.6]], '#cfc7b2'],
  ['boards', 1.5, [[551, -31], [562, -29.6]], '#5a4030'],
  // the low walls of rubble round the square before the shop
  ['stone', 0.6, [[931.5, -19], [934.4, -19]], '#8f8a80'], ['stone', 0.6, [[937.2, -19], [951, -19]], '#8f8a80'],
  // behind the hedge of the office
  ['chain', 0.8, [[787, -19.7], [795.3, -19.7]], GREEN, null], ['chain', 0.8, [[799.7, -19.7], [811, -19.7]], GREEN, null], ['chain', 0.8, [[817, -19.7], [835, -19.7]], GREEN, null],
];
const RAILWAY = [
  // the roofed car park: wire in frames of tube along the walk, its gates open at the crossing and at 832, round the corner to the gate of the yard; the wall with its hat of slates before the gable
  ['mesh', 1.9, [[785.5, 6.7], [829.2, 6.4]], TUBE, null], ['mesh', 1.9, [[834.6, 6.2], [864.6, 5.9], [879.6, 16.2], [888.6, 17.2]], TUBE, null], ['mesh', 1.9, [[780.4, 11.4], [780.9, 7]], TUBE, null],
  ['plaster', 1.7, [[780.2, 12], [779.4, 28], [790.4, 29.6]], '#b9b19c'], ['mesh', 1.9, [[900.6, 25], [900.6, 42]], TUBE, null],
  // the pumping station: its gate at the back stands open
  ['mesh', 2, [[1291.2, 24], [1280.6, 24], [1280.6, 30], [1255.4, 30.2], [1254.6, 8.2], [1297.4, 8.3], [1298.8, 9.8], [1298.8, 24], [1296, 24]], TUBE, POST],
  // the old yard of the railway by Rēzeknes iela: wire on posts of concrete, an open gate beside the house of the guard, a shut one at 1634
  ['chain', 2, [[1497, 21], [1497, 9.8], [1533.5, 9.8], [1536.8, 8]], ZINC, POST], ['chain', 2, [[1543.6, 8], [1547.5, 4.9], [1560, 4.9], [1632, 4.8]], ZINC, POST], ['bars', 2, [[1632, 4.8], [1636.5, 4.8]], '#5c5347', POST], ['chain', 2, [[1636.5, 4.8], [1671, 4.9]], ZINC, POST],
];
// the hedges: [clipped or free, height, [(s, d)…], width]: before the office
const HEDGE = [['free', 1.3, [[787, -18.8], [795.3, -18.8]], 1.1], ['free', 1.3, [[799.7, -18.8], [811, -18.8]], 1.1], ['free', 1.3, [[817, -18.8], [835, -18.8]], 1.1]];

const flat = pts => PX.way(pts).flatMap(([s, d]) => PX.at(s, d).map(v => Math.round(v * 10) / 10));
const pkFences = () => BLOCKS.concat(RAILWAY).map(([kind, h, pts, colour, pier, plinth]) => { const r = [kind, h, flat(pts), colour]; if (pier || plinth) r.push(pier || null); if (plinth) r.push(plinth); return r; });
const pkHedges = () => HEDGE.map(([kind, h, pts, w]) => [kind, h, flat(pts), w]);

export { BLOCKS, HEDGE, RAILWAY, pkFences, pkHedges };

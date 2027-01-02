import { LEFT, RIGHT, V, VA } from '../src/landmarks/varsavas-street.mjs';

/* The fences of Varšavas iela, off the pictures of Mapillary (2019–2021) laid on the lines of its houses and walks: what fills them, how
   high, their colour, piers and plinths. They go to YARDS.schoolWorks of yards.js with the other runs set by hand (tools/school-hand.js),
   and the front gardens of tools/fences.mjs give way to them. Openings are left where the pictures show gates.
   [kind, height, [(s, d)…], colour, pier, plinth]: s along the street, d off its axis, + to the west (src/landmarks/varsavas-street.mjs) */
const CONC = ['plaster', '#a29f98', 0.1], LOW = [0.25, 'plaster', '#8f8b84'], GREEN = '#2f5d3a', BROWN = '#3a2826', BLACK = '#26292a', ZINC = '#8d9290', BLOCK = ['block', '#9c8e75', 0.24], YELLOW = ['brick', '#c9a86a', 0.22];
const EAST = [
  ['block', 2.6, [[-10, -20.5], [-5.5, -13], [4.5, -5.4], [11, -5.85], [20, -5.75], [30.6, -5.8]], '#a89a80', BLOCK], ['slats', 1.9, [[31.6, -5.8], [66.6, -5.8]], '#8a4a24', null, [0.5, 'plaster', '#b5afa4']], ['slats', 1.9, [[70.4, -5.8], [73, -5.8]], '#8a4a24', null, [0.5, 'plaster', '#b5afa4']],
  ['pickets', 1.9, [[87.5, -5.8], [93.5, -5.8]], BROWN], ['pickets', 1.9, [[97.5, -5.8], [104.8, -5.8]], BROWN], ['sheet', 1.9, [[104.8, -5.8], [112.8, -5.8]], BROWN, YELLOW], ['chain', 1.2, [[118.2, -5.9], [124, -6]], GREEN, CONC],
  ['sheet', 2.2, [[141.7, -8.4], [141.7, -7], [158.6, -7.2]], '#35282a'], ['chain', 1.5, [[199.8, -8.5], [262, -8.5]], GREEN, CONC],
  ['boards', 1.9, [[345.6, -23], [371.6, -16.8]], '#6f6357'],
  // from house 50 to house 52: sheets on a low wall, the gate of concrete panels, sheets as far as the shop
  ['sheet', 1.75, [[443.3, -16.8], [463.4, -16.6]], '#8e99a6', ['block', '#6f6a64', 0.2], [0.6, 'block', '#8a867e']], ['panel', 2, [[463.4, -16.6], [468.2, -16.5]], '#c9c7c0'], ['sheet', 2, [[468.2, -16.5], [477.6, -16.3]], '#9aa2a8'],
  ['bars', 1.6, [[654.5, -11.6], [668.5, -11.6]], BLACK, ['plaster', '#9a968d', 0.16], LOW], ['bars', 1.6, [[672.5, -11.6], [686, -11.8]], BLACK, ['plaster', '#9a968d', 0.16], LOW], ['chain', 1.5, [[706, -12], [731.5, -12]], GREEN, CONC],
  ['bars', 1.9, [[1052, -17], [1063, -17.6]], BLACK, ['brick', '#a4573e', 0.24], [0.6, 'brick', '#a4573e']], ['bars', 1.9, [[1067.5, -17.8], [1075, -18.2]], BLACK, ['brick', '#a4573e', 0.24], [0.6, 'brick', '#a4573e']],
  ...[[1130, 1139.6], [1143.4, 1154], [1157.6, 1165]].map(([a, b]) => ['boards', 1.8, [[a, -20], [b, -20]], '#3f6b4a', CONC]),
];
const WEST = [
  ['sheet', 3.4, [[-2, 21], [20, 11.5], [58, 6.7]], '#a3a8aa', null], ['slab', 2.8, [[58, 6.7], [70, 7]], '#8f8b82'], ['sheet', 2.8, [[70, 7], [74.5, 7.9]], '#a3a8aa'], ['slab', 2.8, [[82.6, 11], [100, 10.3]], '#8f8b82'],
  ['chain', 1.6, [[172, 8.1], [194.5, 8.2]], ZINC, CONC], ['slab', 2.6, [[213.5, 10], [227.5, 14.3]], '#a19d94'], ['sheet', 2.6, [[227.5, 14.3], [230.5, 15.3]], '#a8b0b4'], ['slab', 2.6, [[230.5, 15.3], [243, 16.8], [250.6, 17.2]], '#a19d94'],
  ['slab', 2.4, [[262.6, 17.2], [263, 23.6], [275, 22.9], [275, 21.5], [291.6, 21.5], [292, 22.6], [297, 22.3], [297.5, 28], [315, 31], [330, 35]], '#a19d94'],
  // before the long yellow house by the overpass; round the trees past Satiksmes iela; along the park; the villa past the filling station
  ['bars', 1.9, [[380, 9.5], [405, 9.5], [432, 17.3]], '#6d7275', CONC, LOW], ['weld', 1.9, [[449.5, 20], [449.5, 16.2], [503, 16.2]], GREEN], ['weld', 1.6, [[510.6, 18.5], [535, 18.5]], BLACK],
  ['weld', 1.9, [[543, 16.2], [549, 13.4], [588, 13.1], [599, 10.6], [605, 9.7], [665, 9.7], [673.5, 11.2]], GREEN], ['weld', 1.7, [[685.8, 22.2], [690.6, 22.3]], GREEN], ['weld', 1.7, [[697.4, 22.3], [707.8, 22.3]], GREEN],
  ['bars', 1.9, [[836.5, 20.5], [848.5, 20.5]], '#3a3a3c', ['plaster', '#e6e3db', 0.2], [0.7, 'plaster', '#dcd8ce']], ['bars', 1.9, [[869.4, 20.5], [883.3, 20.5]], '#3a3a3c', ['plaster', '#e6e3db', 0.2], [0.7, 'plaster', '#dcd8ce']],
];
// the railings of steel tube: [side, the places [s, how far beyond the kerb]…], or where that is null the places (s, d) themselves
const RAILS = [[LEFT, [358, 0.4], [402, 0.4]], [LEFT, [407.5, 0.4], [468, 0.4]], [LEFT, [474.5, 0.4], [494, 0.4]], [RIGHT, [345, 0.35], [402, 0.35]], [RIGHT, [407.5, 0.35], [432, 0.35]], [RIGHT, [541, 0.35], [575, 0.35], [588, 0.35], [596, 0.35], [604, 0.35], [676, 0.35]],
  [null, [594, -9.8], [609.6, -9.9]], [null, [614.6, -9.9], [653, -9.9]], [null, [449.5, 11], [483.6, 11], [485.6, 9.8]], [null, [1243, -8.4], [1262, -8.6], [1333, -8.9]]];
// the hedges: [clipped or free, height, [(s, d)…], width]
const HEDGE = [['free', 3.6, [[405.6, 10.9], [429, 17.7]], 1.8]];

const flat = pts => V.way(pts).flatMap(([s, d]) => V.at(s, d).map(v => Math.round(v * 10) / 10));
const vaFences = () => EAST.concat(WEST).map(([kind, h, pts, colour, pier, plinth]) => { const r = [kind, h, flat(pts), colour]; if (pier || plinth) r.push(pier || null); if (plinth) r.push(plinth); return r; })
  .concat(RAILS.map(([side, ...pts]) => ['frame', 0.95, flat(pts.map(([s, d]) => [s, side ? VA.kerbAt(side, s) + side * d : d])), '#a3a8aa']));
const vaHedges = () => HEDGE.map(([kind, h, pts, w]) => [kind, h, flat(pts), w]);
// the fences of the works that ran here along the boundaries of the map, by their first point, and the gate in them: the pictures show others
const VA_OUT = [[-414.1, 410.7], [-387.3, 278.2], [-386.7, 237.3]], VA_OUT_GATES = [[-387.3, 281.7]];

export { EAST, HEDGE, RAILS, VA_OUT, VA_OUT_GATES, WEST, vaFences, vaHedges };

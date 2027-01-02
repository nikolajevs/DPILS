/* ---------- the filling stations: what stands where ----------
   One plan for the page (fuel.js draws it, fuel-shop.js the insides), for the game server (server/world.mjs) and for the
   test (tools/fuel-test.mjs), so a body, a car, a bullet, a grenade and a bot pass a station the same way online and in the
   training game: under the canopies, between the pumps, through the car washes and into the shops.

   The outlines are those of OpenStreetMap and the cadastre, checked on the orthophoto of LGIA (25 cm, CC0); the lanes
   under the canopies, the tanks, the totems and the containers were read off it, the look off photographs of Mapillary.
   Per station, all relative to its node at (x east, z south):
     k its name here, b its brand (fuel.js BRANDS), c the canopy, i the pump islands [x1, z1, x2, z2, pumps, columns],
     p the paved plot, s its shops, w self-service washes under a roof (wb: of whom), t totems [x, z, the way they face,
     the kind], fl flagpoles, air air posts, tk gas tanks [x, z, along, length, radius], tf the fence round them, lpg the gas
     pumps beside the station [x, z, along], hw rows of the lids of the tanks under the ground [from, to, how many],
     bx containers [x, z, along, half the length, half the width, the height, the kind], cg cages of gas bottles.
   A shop stands in its own frame: f the two ends of its front [x1, z1, x2, z2]: s runs along it, v into the house, dep
   deep; r its outline where it is no rectangle. Its walls are F (the front), B, L (at s = 0), R:
     doors [wall, where, width]; glass [wall, from, to, sill]; cuts: partitions ['v' or 's', at, the middle of the doorway
     or null]; tun: the middle of the car wash through the house; room: the sales room [s0, s1, v1], till: at which side
     of it the counter stands. */
import { WALL_T, area2, bboxOf, edgeN, offsetRing, pip, rect } from '../buildings/warehouses.mjs';

const FUEL = [
  { k: 'ck1', b: 'ck', at: [314.6, 896.2], c: [[7, -1.2], [5.6, 0.4], [13.9, 8], [9.8, 12.5], [8.4, 14.1], [-10.2, -2.7], [-8.7, -4.3], [-4.7, -8.8], [-2, -6.3], [-0.5, -8.1], [1, -9.7], [8.6, -2.9]],
    i: [[-4.4, -4.06, -1.28, -1.25, 1, 1], [0.8, 0.63, 3.92, 3.44, 1, 1], [5.99, 5.32, 9.11, 8.13, 1, 1]],
    s: [{ f: [-7, -17.4, 11.2, -0.5], dep: 11.8, tun: 2.65, room: [4.95, 24.4, 8], till: 'R', doors: [['F', 15.5, 2.2], ['B', 8, 1.5]], glass: [['F', 11.6, 23.4]], cuts: [['v', 8, 8.6]] }],
    w: [[[8.3, -51.4], [39.3, -22], [34.6, -17], [3.5, -46.3]]], p: [[55.2, -15.4], [18.7, 23.3], [4.7, 13.3], [-53.3, -40.9], [-16.2, -80.1], [12.2, -55.2], [40.3, -29]], t: [[16, 19.4, 0.716, 0.698]], fl: [[13.2, 17.4], [18.6, 18.6], [17.2, 22.2]] },
  { k: 'neste1', b: 'neste', at: [154.4, 303.6], c: [[9.1, 7], [8.5, 4.9], [7.9, 2.9], [10.1, 2.3], [7.6, -6.4], [-9.4, -1.7], [-6.9, 7.2], [1.1, 4.9], [1.7, 6.9], [2.2, 9]], i: [[-4.89, 1.82, -0.65, 0.65, 1, 2], [1.28, 0.12, 5.52, -1.05, 1, 2]],
    s: [{ f: [2.2, 9, 16.6, 4.9], dep: 12, r: [[16.6, 4.9], [18.2, 11.2], [10.5, 19.2], [7.6, 20.2], [-0.4, 12], [2.2, 9]], room: [0.4, 14.6, 7], till: 'R', doors: [['F', 4.4, 2], [14.4, 15.2, 1.5]], glass: [['F', 1, 14.2]], cuts: [['v', 7, 9.4]] }],
    p: [[4.3, 30.9], [26.5, 7.8], [-8.5, -25.5], [-30.5, -2.4]], t: [[-8.5, -22.4, 0.679, -0.734], [-5.2, -19.4, 0.679, -0.734, 'hes']], hw: [[-11.3, -13, -2.3, -15.4, 4]] },
  { k: 'intergaz', b: 'intergaz', at: [-2060.2, 436.4], c: [[-7.3, -9.2], [1.1, -8.6], [7.6, 10.3], [-0.7, 9.6]], i: [[-5.4, -7.25, 0.4, -6.85, 1, 1], [-3.4, -1.05, 2.8, -0.65, 1, 1], [-1.4, 4.75, 4.8, 5.15, 1, 1]],
    s: [{ f: [-5.6, -20.9, 2.3, -20.3], dep: 9.7, r: [[2.3, -20.3], [-5.6, -20.9], [-5.5, -22.2], [-8.9, -22.4], [-8.3, -30.8], [3, -30]], room: [-2.7, 7.6, 9.3], till: 'L', doors: [['F', 4, 1.8], [-8.6, -26.8, 1.4]], glass: [['F', 0.5, 7.5]] }],
    p: [[-22.3, -42.6], [5.9, -34.9], [12.7, -13.9], [40.1, -11.6], [38.9, 5.3], [28.7, 4.8], [24.1, 15.8], [-3.1, 13.1], [-9.4, 11.6], [-14.7, 8.5], [-18.5, 3], [-20.2, -2.6]], t: [[6.2, 17.5, 0.996, 0.09]], fl: [[-12.8, 6.1], [-14, 3.9], [-15.1, 1.7]],
    tk: [[34.6, 2.4, 1, 0.07, 6.6, 0.8], [34.6, 0.3, 1, 0.07, 6.6, 0.8], [34.7, -1.8, 1, 0.07, 6.6, 0.8], [34.7, -4.1, 1, 0.07, 6.6, 0.8]], tf: [[28.6, -8.4], [38.6, -7.8], [37.8, 4.3], [27.8, 3.6]], bx: [[10, -13.1, 0.45, 0.89, 2.5, 0.85, 1.9, 'blue'], [14.5, 0.1, 0.3, 0.95, 2.5, 0.85, 1.9, 'blue']] },
  { k: 'mini', b: 'plain', at: [207, 3029], h: 4.3, c: [[4.76, -0.91], [9.33, -3.4], [5.98, -9.55], [1.41, -7.06]], i: [[6.42, -3.3, 4.32, -7.16, 1, 2]] },
  { k: 'ing1', b: 'ingrida', at: [1605.9, -183.6], c: [[-7.8, -5.9], [-1, -9.9], [8, 5.4], [1.2, 9.4]], i: [[2.1, -3, -3.3, 0, 1, 2], [5.76, 3.3, 0.36, 6.3, 1, 2]],
    s: [{ f: [-11, -3.2, 2.1, -10.8], dep: 8, room: [0.4, 11.2, 7.6], till: 'L', doors: [['F', 6.6, 2], ['B', 13.2, 1.4]], glass: [['F', 2, 11]], cuts: [['s', 11.3, 4]] }],
    p: [[-4.6, -23.9], [-5.3, -18.6], [-29.3, -4.4], [-11.9, 25.5], [30.1, 0.7], [28.2, -7.8], [15.1, -28.9], [5.4, -23.6]], t: [[19, 21, -0.872, 0.489]], hw: [[1.6, 14.9, 14.6, 6.8, 4]], fl: [[14.6, 23], [16.4, 22]] },
  { k: 'kool', b: 'kool', at: [-1376.3, 86.9], h: 4.9, c: [[-8.9, -4.8], [-1.5, -10], [9.1, 3.8], [1.8, 9.1]], i: [[-3.78, -4.71, -1.09, -1.22, 1, 1], [0.37, 0.68, 3.05, 4.16, 1, 1]],
    s: [{ f: [4, -3.3, -1.5, -10.5], dep: 7.3, room: [0.4, 8.6, 6.9], till: 'L', doors: [['F', 4.6, 1.9], ['R', 5.4, 1.4]], glass: [['F', 0.7, 8.4]] }],
    p: [[-20, -20.8], [-6.5, -19.8], [-2, -16.5], [2.3, -18.6], [21, 10], [13.5, 19], [8, 32], [0.5, 28], [4.2, 21], [2.5, 15.5], [-13, -4], [-17, -9], [-24, -9.2]], t: [[-12, 7, 0.589, 0.808]], hw: [[-15.6, -22.4, -10.8, -22, 3]], bx: [[15, 4.7, 0.61, 0.79, 1.4, 1.1, 2.3, 'blue'], [16.8, 7.9, 0.61, 0.79, 1.2, 1, 2.2, 'white']], tk: [[19, 10.6, 0.61, 0.79, 3, 0.55]] },
  { k: 'via1', b: 'viada', at: [443.8, 757.2], c: [[5.8, -10.4], [3, -7.3], [1.4, -5.5], [-2, -8.5], [-9.3, -0.3], [3.1, 10.8], [10.4, 2.7], [5.3, -1.8], [7, -3.7], [9.9, -6.8]], i: [[-3.25, -2.27, -0.27, 0.4, 1, 2], [1.37, 1.87, 4.35, 4.54, 1, 2]],
    s: [{ f: [-6.4, -21.5, 9.9, -6.8], dep: 6.6, room: [7.1, 21.5, 6.2], till: 'R', doors: [['F', 15.4, 2], ['L', 3.3, 1.4]], glass: [['F', 8.4, 21.2]], cuts: [['s', 7, 4.2]] }],
    p: [[32, 4.6], [-2, -27.1], [-25.9, -2.3], [7.9, 30.3]], t: [[8.4, 26.6, -0.722, -0.692]], tk: [[9.3, 15.9, 0.97, -0.26, 6, 0.75], [9.8, 18.4, 0.97, -0.26, 6, 0.75]], lpg: [[3.4, 18.7, 0.97, -0.26]], cg: [[-5, -14, 0.745, 0.667]] },
  { k: 'lpg', b: 'lpg', at: [2036, 1783.3], c: [[-6.7, 0.8], [-3, -6.2], [6.8, -0.9], [3.1, 6.1]], i: [[1.8, -2.4, -1, 2.8, 1, 2]],
    s: [{ f: [-2.7, -7.2, -6.8, 0.4], dep: 3.2, room: [0.4, 8.2, 2.8], till: 'B', doors: [['F', 5.6, 1.5]], glass: [['F', 0.6, 8]] }],
    p: [[23, 29.4], [31, 7.2], [23.9, -11.4], [3.6, -22.5], [-5.4, -8.7], [-6.9, -5.9], [-9.5, -1.1], [-13, 5.5], [-14.7, 12.6]], t: [[-1.6, 15.3, -0.904, -0.427]], tk: [[8, -17.2, 0.88, 0.47, 7, 0.95]], tf: [[3.4, -18.2], [5.2, -21.6], [13, -17.4], [11.2, -14]] },
  { k: 'neste2', b: 'neste', at: [-2383.9, 1930.3], c: [[6.8, -2.7], [5.8, 4.5], [-6.8, 2.9], [-5.9, -4.3]], i: [[2.4, -2.3, 1.7, 3, 1, 2], [-2.1, -2.9, -2.7, 2.5, 1, 2]],
    s: [{ f: [-6.7, -7.1, -8, 4.2], dep: 9.6, by: 'parts', room: [0.4, 11, 9.2], till: 'L', doors: [['F', 5.7, 1.9], ['R', 6, 1.4]], glass: [['F', 1.2, 10.2, 0.5]] }],
    w: [[[-41, -20.5], [-39.6, -18.5], [-36.7, -14.3], [-35.3, -12.1], [-40.4, -8.7], [-41.9, -10.9], [-44.7, -15], [-46.1, -17.1]]], p: [[-20.4, 25.7], [30.1, 24.5], [27.1, -31.9], [6.7, -31.5], [0.7, -28.7], [-31.6, -23.2], [-34.8, -27.8], [-56.2, -13.1]],
    t: [[26.5, 18.1, 1, -0.031], [26.6, 22.2, 1, -0.031, 'gas']], lpg: [[13.4, -19.2, 0.78, -0.62]], tk: [[18, -23.4, 0.78, -0.62, 8, 0.85]], hw: [[16.6, -12.8, 16, -3.8, 4]], bx: [[4.7, -28.7, 1, -0.1, 1.4, 1.05, 2.5, 'white']] },
  { k: 'via2', b: 'viada', at: [2575.3, 1965.2], c: [[5.8, 6.9], [-6.3, 6.1], [-5.5, -6.3], [6.6, -5.5]], i: [[-3.1, 1.3, 3.3, 1.7, 1, 2]],
    s: [{ f: [-4.4, -5, 5.65, -4.4], dep: 6, room: [0.4, 9.7, 5.6], till: 'L', doors: [['F', 5.4, 1.9], ['B', 8.3, 1.4]], glass: [['F', 0.8, 9.3]], board: [['L', 3]] }],
    p: [[-17.8, 7.6], [-16.7, -5.1], [-6, -4.3], [-5.3, -13.1], [7.4, -12.5], [7.7, -17.4], [23.7, -16.3], [22.6, 2.9], [33.6, 3.5], [22, 14.4], [-6.3, 12.2]], hw: [[18.1, -14, 17.7, 0.4, 5], [21, -14.6, 20.6, -0.2, 5]], cg: [[5.2, 11.4, 1, 0.06]], air: [[1, 12.4]] },
  { k: 'ing2', b: 'ingrida', at: [-369.4, 926.1], c: [[-8.7, -3.6], [8.4, -4.1], [8.7, 4.5], [-8.4, 5]], i: [[0.2, -2.8, 0.5, 3.6, 1, 2]],
    s: [{ f: [-6, -7.3, -5.5, 8.3], dep: 9.5, room: [0.4, 11.9, 9.1], till: 'L', doors: [['F', 7.4, 2], ['B', 13.8, 1.4]], glass: [['F', 2, 11.7]], cuts: [['s', 12, 4.6]] }],
    p: [[24.2, -36.9], [15.5, -27.9], [4.9, -20.0], [-0.9, -16.5], [-24.1, -15.2], [-21.9, 22.3], [3.0, 17.7], [19.4, 22.0], [28.2, 25.8], [29.0, 24.7], [28.3, 15.3], [23.4, 14.7], [16.6, 12.2], [12.8, 6.9], [11.2, -1.0], [10.9, -11.0], [13.8, -17.7], [19.0, -22.0], [22.5, -22.1], [25.6, -20.1]], t: [[21.2, -11.8, 0.077, 0.997]] },   // before it, between its two ways to Varšavas iela, the grass with the walk, the totem and three flags
  { k: 'ing3', b: 'ingrida', at: [-1113.4, 425.3], c: [[-0.5, -8.1], [-8.3, -1.9], [0, 8.5], [7.8, 2.2]], i: [[-4.3, -0.8, -0.4, 4.3, 1, 2]],
    s: [{ f: [-3.2, -8.9, 7.6, 5.2], dep: 6.3, room: [0.4, 14.1, 5.9], till: 'L', doors: [['F', 7.6, 2], ['R', 3.2, 1.4]], glass: [['F', 2.4, 14]], cuts: [['s', 14.2, 3.6]] }],
    p: [[-20.8, -12], [-1.1, -25.9], [22.1, 4.1], [11.4, 29.2]], t: [[-24.5, -18.8, 0.641, 0.767]], fl: [[-10.6, 3.4], [-9.1, 5.3], [-7.6, 7.2]] },
  { k: 'via3', b: 'viada', at: [-1189.7, -1352], c: [[13.7, -15.4], [12.2, -15], [9.3, -12.8], [4.3, -9.1], [-0.5, -5.5], [-5.4, -1.8], [-9, 0.8], [-10.8, 1.4], [-18, 3.7], [-14.8, 13.5], [-7.9, 11.3], [-4.2, 10.1], [-2.4, 8.6], [2.4, 4.9], [7.2, 1], [12.2, -2.8], [14.8, -5], [16.4, -5.4]],
    i: [[7.4, -9, 9.2, -2.8, 1, 2], [2.5, -5.2, 4.3, 1, 1, 2], [-2.6, -1.9, -0.8, 4.2, 1, 2], [-7.8, 1.7, -6, 7.9, 1, 2]],
    s: [{ f: [-17.5, 1, -14.1, 11.6], dep: 13.2, r: [[-30.2, 4.7], [-26.4, 15.7], [-19, 13.1], [-18.3, 15.2], [-14.9, 14], [-14.1, 11.6], [-17.5, 1]], room: [0.4, 10.9, 8.6], till: 'L', doors: [['F', 6, 2.2], ['L', 10.8, 1.5]], glass: [['F', 0.8, 10.4], [-16.6, 14.6, 2.6], [-22.7, 14.4, 5.4, 0.9]], cuts: [['v', 8.6, 7.6]] }],
    p: [[37.8, 27.6], [-0.9, 30.6], [-7.4, 27.9], [-28.7, 34.8], [-31.8, 34.1], [-37.1, 20.2], [-35.5, 17.5], [-45.1, -10.8], [-4.3, -40.7], [4.4, -38.4], [14.6, -40], [19.8, -45.4], [25.8, -31]],
    t: [[24.4, -24, 0.245, 0.969]], hw: [[-22.5, -15.8, -5, -28.5, 7]], lpg: [[4.6, 26.6, 1, 0]], tk: [[10.4, 28.8, 1, 0.03, 5.4, 0.75]], air: [[-1, 26.8]], cg: [[-20.6, 16.6, 0.945, -0.327]] },
  { k: 'ck2', b: 'ck', at: [-989.9, 694.6], c: [[0.3, -12.5], [-12.5, -2.6], [-0.5, 12.8], [12.3, 2.8]], i: [[-0.8, -7.28, 4.12, -0.97, 2, 1], [-7.19, -2.3, -2.27, 4.01, 2, 1]],
    s: [{ f: [-7.1, 17.1, 12.4, 2.1], dep: 11.9, tun: 2.65, room: [4.95, 24.2, 8], till: 'R', doors: [['F', 15.8, 2.2], ['B', 8, 1.5]], glass: [['F', 10.4, 23.4]], cuts: [['v', 8, 8.6]] }],
    p: [[-34, 4.5], [-16, -6], [11, -21.5], [21, -20], [20, -12], [30, -4], [26, 12], [22, 22], [8, 30.5], [-9, 30]], t: [[-53.2, -32.2, 0.783, -0.622]], air: [[-4.6, 25.4]] },
  { k: 'via4', b: 'viada', at: [-2150.5, 394.4], c: [[-11.4, -6.5], [-12.4, 4.9], [-9.4, 5.1], [-10.2, 13.3], [-3.7, 14], [-2.9, 5.9], [12.8, 7.3], [13.8, -4.2]], i: [[1.4, -3.4, 0.8, 3.2, 1, 2], [-7, -4, -7.6, 2.6, 1, 2], [9.6, -2.7, 9, 3.9, 1, 2]],
    s: [{ f: [-17.8, 12.5, 3, 14.7], dep: 13.2, room: [0.4, 20.5, 8.8], till: 'R', doors: [['F', 10.6, 2.2], ['B', 5, 1.5]], glass: [['F', 2, 19.6], ['R', 1, 7]], cuts: [['v', 8.8, 5]] }],
    p: [[18.5, 49.9], [-27.1, 48.6], [-21.8, -16.6], [14.8, -37.8], [24, -26.8]], t: [[12.6, 46.8, -0.99, 0.139], [35.6, -28.8, -0.178, -0.984]], lpg: [[-7, -18.6, 0.86, -0.5]], tk: [[1.4, -25.4, 0.86, -0.5, 7, 0.85]], bx: [[-14.3, -15.9, 0.78, 0.62, 1.6, 0.8, 1.9, 'red'], [-12.7, -17.8, 0.78, 0.62, 1.6, 0.8, 1.9, 'red']] },
  { k: 'virsi', b: 'virsi', at: [-1235.6, -613], c: [[-6.5, -19.6], [-0.6, -11.8], [-16, -0.2], [-21.9, -8]], i: [[-5.92, -10.56, -13.12, -5.16, 2, 1], [-9.16, -14.88, -16.36, -9.48, 2, 1]],
    s: [{ f: [-12.4, 3.4, 2.3, -7.6], dep: 10.7, room: [0.4, 18, 7.4], till: 'R', doors: [['F', 9.2, 2.2], ['B', 14, 1.5]], glass: [['F', 1.6, 17], ['R', 1, 6]], cuts: [['v', 7.4, 4.4]] }],
    p: [[-16.5, -43.6], [-26.4, -36.7], [-31.9, 4.6], [-17.7, 28.9], [10, 24.5], [27.7, 15.1]], t: [[17.5, 5.5, 0.557, 0.831]], fl: [[14.4, 0.6], [12.9, -1.7], [11.4, -4]], air: [[-16.6, 9.6]], hw: [[-29.4, -26, -30.4, -15, 4]] },
  { k: 'via5', b: 'viada', at: [350.9, -1356], wb: 'plain', c: [[6.3, -2.5], [10.5, 13], [-1.3, 16.2], [-5.5, 0.6]], i: [[0.4, 10.7, -1.3, 4.5, 1, 2], [6.3, 9.1, 4.6, 3, 1, 2]],
    s: [{ f: [18.3, 10.6, 15.6, 0.4], dep: 6.8, room: [0.4, 10.1, 6.4], till: 'L', doors: [['F', 5.6, 1.9], ['R', 4.6, 1.4]], glass: [['F', 0.8, 9.8]] }],
    w: [[[-57.9, 9.1], [-55.8, 15.8], [-66.9, 18.7], [-74.2, 20.5], [-76, 14], [-68.7, 12]], [[-10.3, -14.4], [9.8, -20], [11.5, -14.2], [-8.7, -8.6]]], p: [[-84, 4.6], [-75.9, 36.2], [-3.5, 22.6], [22.6, 15.7], [17, -5.6], [12.4, -22.6], [5.7, -20.8], [-22.6, -13.3], [-83.2, 4.4]], t: [[34, 20, 0.967, -0.253]], hw: [[3.6, 18.2, 8.6, 16.8, 2]] }
];
/* The houses of the cadastre that stand for these canopies, shops, washes and tanks (their numbers in citydata.js): the page
   and the server leave them out. The tanks (13) lie under the ground, no silos stand on a forecourt. */
const FUEL_DROP = new Set([4, 289, 591, 987, 1012, 1267, 1269, 1447, 2317, 2710, 4119, 4678, 4694, 4695, 4697, 4797, 5085, 5659, 6015, 6016, 6017, 6170, 6222, 6614, 6615, 6616, 6620, 6621, 8675, 9075, 9077, 9078, 12201, 13221, 17705, 17794, 17802, 17892, 17987, 18015, 18556, 27278]);

const CANOPY = 4.7, PLATE = 1, KERB = 0.15, ISLAND = 0.62, WASH = 3.4;   // the underside of a canopy, how thick it is, the kerb of an island and half its width, the underside of the roof of a wash
const SHOP = { h: 4.45, ceil: 3.2, door: 2.35, glass: [0.14, 2.78], gate: 3, gateW: 3.9 };   // of every shop, over its floor: the walls, the ceiling, the lintel of the doors, the glass, the gates of a car wash
const PUMP = { ha: 0.58, hb: 0.27, ht: 2.1 };
const loc = (S, p) => [S.at[0] + p[0], S.at[1] + p[1]];
const ringOf = (S, pts) => { const r = pts.flatMap(p => loc(S, p)); if (area2(r) > 0) return r; const o = []; for (let i = r.length - 2; i >= 0; i -= 2) o.push(r[i], r[i + 1]); return o; };
const unit = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
const solid = (k, cx, cz, ux, uz, ha, hb, ht, more) => ({ k, cx, cz, ux, uz, ha, hb, ht, ...more });

/* What stands on an island: s runs along it from its middle. The pumps between the columns, a bin with the squeegee, a hoop
   of steel at either end */
function islandOf(S, [x1, z1, x2, z2, pumps = 1, cols = 1], H) {
  const A = loc(S, [x1, z1]), B = loc(S, [x2, z2]), L = Math.hypot(B[0] - A[0], B[1] - A[1]), [ux, uz] = unit(B[0] - A[0], B[1] - A[1]), cx = (A[0] + B[0]) / 2, cz = (A[1] + B[1]) / 2, out = [], h = L / 2;
  const put = (k, s, ha, hb, ht, more) => out.push(solid(k, cx + ux * s, cz + uz * s, ux, uz, ha, hb, ht, { s, ...more }));
  const at = pumps > 1 ? [-h * 0.5, h * 0.5] : [cols > 1 ? 0 : 0.35], posts = cols > 1 ? [-h + 0.62, h - 0.62] : [pumps > 1 ? 0 : -h + 0.8];
  for (const s of at) put('pump', s, PUMP.ha, PUMP.hb, PUMP.ht);
  for (const s of posts) put('col', s, 0.16, 0.16, H);
  put('bin', pumps > 1 ? h * 0.5 + 1.25 : cols > 1 ? 1.15 : h - 0.72, 0.2, 0.2, 1.05);
  for (const s of [-h + 0.12, h - 0.12]) put('hoop', s, 0.04, 0.42, 0.78);
  return { cx, cz, ux, uz, h: h + 0.1, w: ISLAND, H, items: out };
}

/* A shop as a plan of a house (src/buildings/houses.mjs): hand: drawn by fuel-shop.js. furn: what stands in it, kd its kind,
   [fx, fz] the way it faces */
function shopOf(S, sp, no) {
  const A = loc(S, [sp.f[0], sp.f[1]]), D = loc(S, [sp.f[2], sp.f[3]]), L = Math.hypot(D[0] - A[0], D[1] - A[1]), [ux, uz] = unit(D[0] - A[0], D[1] - A[1]);
  let vx = -uz, vz = ux; const pts = sp.r || [], toC = pts.length ? [pts.reduce((a, p) => a + p[0], 0) / pts.length + S.at[0] - A[0], pts.reduce((a, p) => a + p[1], 0) / pts.length + S.at[1] - A[1]] : null;
  // into the house: away from the canopy, or to the middle of its own outline
  if (toC ? vx * toC[0] + vz * toC[1] < 0 : (() => { const c = S.c.reduce((a, p) => [a[0] + p[0] / S.c.length, a[1] + p[1] / S.c.length], [0, 0]), m = loc(S, c); return vx * (m[0] - A[0]) + vz * (m[1] - A[1]) > 0; })()) { vx = -vx; vz = -vz; }
  const P = (s, v) => [A[0] + ux * s + vx * v, A[1] + uz * s + vz * v], uv = (x, z) => [(x - A[0]) * ux + (z - A[1]) * uz, (x - A[0]) * vx + (z - A[1]) * vz];
  const outer = sp.r ? ringOf(S, sp.r) : (r => (area2(r) > 0 ? r : [r[0], r[1], r[6], r[7], r[4], r[5], r[2], r[3]]))([...P(0, 0), ...P(L, 0), ...P(L, sp.dep), ...P(0, sp.dep)]);
  const inner = offsetRing(outer, -WALL_T), n = outer.length >> 1;
  // the point of a wall of the frame, on the nearest edge of the outline that runs its way
  const on = spec => {
    const abs = typeof spec[0] === 'number', [x, z] = abs ? loc(S, spec) : spec[0] === 'F' ? P(spec[1], 0) : spec[0] === 'B' ? P(spec[1], sp.dep) : spec[0] === 'L' ? P(0, spec[1]) : P(L, spec[1]);
    let best = null, bd = 1e9;
    for (let i = 0; i < n; i++) {
      const [nx, nz, len] = edgeN(outer, i), x1 = outer[2 * i], z1 = outer[2 * i + 1], tx = -nz, tz = nx, s = Math.max(0, Math.min(len, (x - x1) * tx + (z - z1) * tz)), d = Math.hypot(x - x1 - tx * s, z - z1 - tz * s);
      if (d < bd) { bd = d; best = { edge: i, x1, z1, tx, tz, nx, nz, L: len, s }; }
    }
    return best;
  };
  const doors = [], wins = [], parts = [], navs = [], furn = [];
  const door = (e, w, ht, more) => doors.push({ x: e.x1 + e.tx * e.s, z: e.z1 + e.tz * e.s, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, w, ht, edge: e.edge, s: e.s, ...more });
  for (const q of sp.doors) { const e = on(q); door(e, q[2], SHOP.door, { main: q === sp.doors[0] }); }
  if (sp.tun != null) for (const w of 'FB') door(on([w, sp.tun]), SHOP.gateW, SHOP.gate, { gate: true });
  /* the glass: panes of two metres at the most between thin posts, one more over a door */
  for (const g of sp.glass) {
    const abs = typeof g[0] === 'number', a = abs ? on(g) : on([g[0], g[1]]), b = abs ? null : on([g[0], g[2]]), e = a, s0 = abs ? a.s - g[2] / 2 : Math.min(a.s, b.s), s1 = abs ? a.s + g[2] / 2 : Math.max(a.s, b.s), sill = g[3] ?? SHOP.glass[0], ds = doors.filter(d => d.edge === e.edge && !d.gate).sort((p, q) => p.s - q.s);
    const pane = (p, q, y0) => wins.push({ edge: e.edge, x1: e.x1, z1: e.z1, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, s0: p, s1: q, y0, y1: SHOP.glass[1], panes: 1, deep: 0.12 });
    const run = (p, q) => { if (q - p < 0.5) return; const m = Math.ceil((q - p) / 2.05), w = (q - p) / m; for (let i = 0; i < m; i++) pane(p + w * i + (i ? 0.04 : 0), p + w * (i + 1) - (i + 1 < m ? 0.04 : 0), sill); };
    let p = s0; for (const d of ds) if (d.s > s0 && d.s < s1) { run(p, d.s - d.w / 2 - 0.08); pane(d.s - d.w / 2, d.s + d.w / 2, SHOP.door + 0.08); p = d.s + d.w / 2 + 0.08; }
    run(p, s1);
  }
  const inn = (s, v) => pip(...P(s, v), inner);
  // a partition from wall to wall, its doorway 1.5 m wide
  const DW = 1.5, HT = SHOP.ceil, wall = (ax, at, dc) => {
    const Q = t => (ax === 'v' ? P(t, at) : P(at, t)), free = t => (ax === 'v' ? inn(t, at) : inn(at, t)); let t0 = null, t1 = null;
    for (let t = -4; t < 40; t += 0.05) if (free(t)) { t0 ??= t; t1 = t; } if (t0 == null) return;
    if (ax === 'v' && sp.tun != null) t0 = Math.max(t0, sp.tun + 2.3);
    const [px, pz] = ax === 'v' ? [ux, uz] : [vx, vz], put = (a, b, y0) => { if (b - a < 0.05) return; const [cx, cz] = Q((a + b) / 2); parts.push({ cx, cz, ux: px, uz: pz, ha: (b - a) / 2, hb: 0.07, y0, y1: HT, door: y0 > 0 }); };
    if (dc == null) { put(t0 - 0.05, t1 + 0.05, 0); return; }
    put(t0 - 0.05, dc - DW / 2, 0); put(dc + DW / 2, t1 + 0.05, 0); put(dc - DW / 2, dc + DW / 2, 2.3);
    const [x, z] = Q(dc); navs.push({ x, z, nx: ax === 'v' ? vx : ux, nz: ax === 'v' ? vz : uz, w: DW });
  };
  if (sp.tun != null) wall('s', sp.tun + 2.3, null);
  for (const [ax, at, dc] of sp.cuts || []) wall(ax, at, dc);
  furnish(sp, { L, P, inn, uv, ux, uz, vx, vz, doors, navs, wins, furn });
  return { key: S.k + (no ? no + 1 : ''), S, sp, house: true, hand: true, outer, inner, floors: 1, fh: SHOP.h, slab: 0.3, ceil: SHOP.ceil, h: SHOP.h, yb: 0, doors, wins, gaps: wins, parts, furn, flights: [], holes: [[]], rails: [], pits: [], navs, frame: { A, ux, uz, vx, vz, L, dep: sp.dep }, tun: sp.tun };
}

/* The sales room: the till at one side with its shelf behind, the refrigerators along the back, the coffee opposite the
   till, low racks between them. Simple and wide: 1.4 m free round everything, more before a door. */
function furnish(sp, { L, P, inn, uv, ux, uz, vx, vz, doors, navs, wins, furn }) {
  const [s0, s1, v1] = sp.room, v0 = WALL_T, taken = [], ways = [];
  for (const d of [...doors, ...navs]) { const [s, v] = uv(d.x, d.z), k = Math.abs(d.nx * ux + d.nz * uz) > 0.7; const w = d.w / 2 + 0.25, l = d.main ? 2.1 : 1.6; ways.push(k ? [s - l, v - w, s + l, v + w] : [s - w, v - l, s + w, v + l]); }
  for (const w of wins) if (w.y0 < 1) {   // nothing stands with its back to the glass
    const [a, b] = uv(w.x1 + w.tx * w.s0, w.z1 + w.tz * w.s0), [c, d] = uv(w.x1 + w.tx * w.s1, w.z1 + w.tz * w.s1), e = WALL_T + 0.2; ways.push([Math.min(a, c) - (Math.abs(a - c) < 0.2 ? e : 0), Math.min(b, d) - (Math.abs(b - d) < 0.2 ? e : 0), Math.max(a, c) + (Math.abs(a - c) < 0.2 ? e : 0), Math.max(b, d) + (Math.abs(b - d) < 0.2 ? e : 0)]);
  }
  const hit = (a, b, g) => a[0] < b[2] + g && a[2] > b[0] - g && a[1] < b[3] + g && a[3] > b[1] - g;
  // [sa, va, sb, vb] in the frame; face: the way it looks, 's+', 's-', 'v+', 'v-'; gap: how far from the other things
  const put = (kd, q, ht, face, gap = 1.35, more) => {
    const e = 0.03, C = [[q[0] + e, q[1] + e], [q[2] - e, q[1] + e], [q[2] - e, q[3] - e], [q[0] + e, q[3] - e]];
    if (q[0] < s0 - 0.01 || q[2] > s1 + 0.01 || q[3] > v1 + 0.01 || C.some(([s, v]) => !inn(s, v)) || ways.some(w => hit(q, w, 0)) || taken.some(w => hit(q, w, gap))) return false;
    const al = face[0] === 'v', ha = (al ? q[2] - q[0] : q[3] - q[1]) / 2, hb = (al ? q[3] - q[1] : q[2] - q[0]) / 2, sg = face[1] === '+' ? 1 : -1, [cx, cz] = P((q[0] + q[2]) / 2, (q[1] + q[3]) / 2), [fx, fz] = al ? [vx * sg, vz * sg] : [ux * sg, uz * sg];
    taken.push(q); furn.push({ kd, cx, cz, ux: al ? ux : vx, uz: al ? uz : vz, ha, hb, y0: 0, ht, fx, fz, ...more }); return true;
  };
  const right = sp.till === 'R', a = right ? s1 : s0, q = right ? -1 : 1, S = (x, y) => (right ? [a - y, a - x] : [a + x, a + y]), near = right ? 's-' : 's+', far = right ? 's+' : 's-', D = v1 - v0;
  if (sp.till === 'B') { put('till', [s0 + 0.6, v1 - 1.5, s0 + 3, v1 - 0.95], 1.05, 'v-'); put('back', [s0 + 0.4, v1 - 0.32, s0 + 3.2, v1], 2.2, 'v-', 0.4); put('fridge', [s1 - 2, v1 - 0.65, s1 - 0.2, v1], 2.05, 'v-', 0.6); return; }
  const tl = Math.min(3.2, D - 2.5);
  for (const t of [1.2, 1.6, 2.2, 0.8]) { const [x, y] = S(1.35, 2.05), [b0, b1] = S(0, 0.34); if (!put('till', [x, v0 + t, y, v0 + t + tl], 1.05, near)) continue; put('back', [b0, v0 + t - 0.2, b1, v0 + t + tl + 0.2], 2.2, near, 0.4); break; }
  // the refrigerators: from the far corner of the back wall towards the till, as many doors as fit between the doorways
  for (let k = 0, n = 0; k < 30 && n < (s1 - s0 > 12 ? 7 : 4); k++) { const [x, y] = right ? [s0 + 0.05 + k * 0.72, s0 + 0.77 + k * 0.72] : [s1 - 0.77 - k * 0.72, s1 - 0.05 - k * 0.72]; if ((right ? y > s1 - 3 : x < s0 + 3)) break; if (put('fridge', [x, v1 - 0.68, y, v1], 2.1, 'v-', -0.01)) n++; }
  // the coffee along the far wall
  { const [b0, b1] = right ? [s0, s0 + 0.62] : [s1 - 0.62, s1], l = Math.min(2.4, D - 3); for (const t of [0.6, 1, 1.5]) if (l > 1.1 && put('coffee', [b0, v0 + t, b1, v0 + t + l], 0.95, far, 0.6)) break; }
  // the racks: rows along the front, their ends clear of the way in
  const rows = D > 6.6 ? [v0 + 2.3, v0 + 4.6] : [v0 + Math.min(2.5, D / 2 - 0.1)], from = right ? s0 + 0.7 : s0 + 3.6, to = right ? s1 - 3.6 : s1 - 0.7;
  for (const v of rows) for (let s = from + 0.4; s < to - 1.4;) { let ok = false; for (const l of [2.4, 1.8, 1.4]) if (s + l <= to && put('rack', [s, v - 0.42, s + l, v + 0.42], 1.45, 'v-', 1.3)) { s += l + 1.4; ok = true; break; } if (!ok) s += 0.3; }
  if (s1 - s0 > 13) for (const s of right ? [s0 + 2.4, s0 + 4.2] : [s1 - 2.4, s1 - 4.2]) put('table', [s - 0.35, v0 + 0.75, s + 0.35, v0 + 1.45], 1.08, 'v+', 0.9);
  // the store behind the partitions: shelves along its outer walls
  let n = 0; const e = 0.03, stock = (q, face) => {   // q as in put
    const C = [[q[0] + e, q[1] + e], [q[2] - e, q[1] + e], [q[2] - e, q[3] - e], [q[0] + e, q[3] - e]]; if (n > 3 || (q[2] > s0 && q[0] < s1 && q[1] < v1) || C.some(([s, v]) => !inn(s, v)) || ways.some(w => hit(q, w, 0)) || taken.some(w => hit(q, w, 1.2))) return false;
    const al = face[0] === 'v', sg = face[1] === '+' ? 1 : -1, [cx, cz] = P((q[0] + q[2]) / 2, (q[1] + q[3]) / 2), [fx, fz] = al ? [vx * sg, vz * sg] : [ux * sg, uz * sg]; taken.push(q); n++;
    furn.push({ kd: 'stock', cx, cz, ux: al ? ux : vx, uz: al ? uz : vz, ha: 0.85, hb: 0.22, y0: 0, ht: 1.95, fx, fz }); return true;
  };
  const at0 = sp.tun != null ? sp.tun + 2.45 : WALL_T;
  for (let s = at0 + 0.1; s < L - 2; s += 0.3) stock([s, sp.dep - WALL_T - 0.44, s + 1.7, sp.dep - WALL_T], 'v-');
  for (let v = WALL_T + 0.1; v < sp.dep - 2; v += 0.3) { stock([L - WALL_T - 0.44, v, L - WALL_T, v + 1.7], 's-'); stock([at0, v, at0 + 0.44, v + 1.7], 's+'); }
}

/* The roof of a self-service wash: bays across it, a partition between two, open at both ends */
function washOf(S, pts) {
  const r = ringOf(S, pts), n = r.length >> 1; let best = null;
  for (let i = 0; i < n; i++) {   // the tightest box round it, along one of its edges
    const [nx, nz, len] = edgeN(r, i); if (len < 1) continue; const tx = -nz, tz = nx; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let k = 0; k < n; k++) { const u = r[2 * k] * tx + r[2 * k + 1] * tz, v = r[2 * k] * nx + r[2 * k + 1] * nz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    if (!best || (u1 - u0) * (v1 - v0) < best.A) best = { A: (u1 - u0) * (v1 - v0), tx, tz, nx, nz, u0, u1, v0, v1 };
  }
  let { tx, tz, nx, nz, u0, u1, v0, v1 } = best; if (v1 - v0 > u1 - u0) { [tx, tz, nx, nz] = [nx, nz, tx, tz]; [u0, u1, v0, v1] = [v0, v1, u0, u1]; }
  const at = (u, v) => [tx * u + nx * v, tz * u + nz * v], bays = Math.max(1, Math.round((u1 - u0) / 4.9)), step = (u1 - u0 - 0.3) / bays, walls = [];
  for (let k = 0; k <= bays; k++) { const [x, z] = at(u0 + 0.15 + step * k, (v0 + v1) / 2); walls.push(solid('part', x, z, nx, nz, (v1 - v0) / 2 - 0.35, 0.05, k === 0 || k === bays ? WASH : 2.7)); }
  return { ring: r, H: WASH, T: 0.75, bays, step, at, u0, u1, v0, v1, tx, tz, nx, nz, walls, by: S.wb || S.b };
}

let STATIONS = null;
/* Every station in the world: { S, canopy: { ring, H, T }, islands, shops, washes, stands: what else stops a body and a
   bullet [{ k, cx, cz, ux, uz, ha, hb, ht }], plot } */
function stations() {
  if (STATIONS) return STATIONS;
  return STATIONS = FUEL.map(S => {
    const H = S.h || CANOPY, canopy = { ring: ringOf(S, S.c), H, T: S.b === 'kool' ? 0.45 : S.k === 'mini' ? 0.8 : PLATE }, stands = [], W = (p, q) => loc(S, [p, q]);
    const islands = S.i.map(i => islandOf(S, i, H)), washes = (S.w || []).map(w => washOf(S, w)), shops = (S.s || []).map((s, i) => shopOf(S, s, i));
    for (const [x, z, dx, dz, kind] of S.t || []) { const [cx, cz] = W(x, z), [ux, uz] = unit(-dz, dx); stands.push(solid('totem', cx, cz, ux, uz, 0.95, 0.2, kind ? 5.2 : 6.6, { kind, dx, dz })); }
    for (const [x, z] of S.fl || []) stands.push(solid('flag', ...W(x, z), 1, 0, 0.05, 0.05, 8.6));
    for (const [x, z] of S.air || []) stands.push(solid('air', ...W(x, z), 1, 0, 0.24, 0.19, 1.5));
    for (const [x, z, dx, dz, l, r] of S.tk || []) { const [ux, uz] = unit(dx, dz); stands.push(solid('tank', ...W(x, z), ux, uz, l / 2, r, 0.45 + 2 * r, { r })); }
    for (const [x, z, dx, dz, ha, hb, ht, kind] of S.bx || []) { const [ux, uz] = unit(dx, dz); stands.push(solid('box', ...W(x, z), ux, uz, ha, hb, ht, { kind })); }
    for (const [x, z, dx, dz] of S.cg || []) { const [ux, uz] = unit(dx, dz); stands.push(solid('cage', ...W(x, z), ux, uz, 1.05, 0.42, 1.85)); }
    const gas = (S.lpg || []).map(([x, z, dx, dz]) => { const [ux, uz] = unit(dx, dz), [cx, cz] = W(x, z), H = 3.5, ring = rect(cx, cz, ux, uz, 1.7, 1.35); return { ring: area2(ring) > 0 ? ring : ring.slice().reverse(), cx, cz, ux, uz, H, T: 0.5, island: { cx, cz, ux, uz, h: 1.35, w: 0.45, H, items: [solid('pump', cx + ux * 0.25, cz + uz * 0.25, ux, uz, 0.5, 0.25, 1.9, { s: 0.25, gas: true }), solid('col', cx - ux * 0.95, cz - uz * 0.95, ux, uz, 0.12, 0.12, H, { s: -0.95 })] } }; });
    const lids = []; for (const [x1, z1, x2, z2, m] of S.hw || []) for (let i = 0; i < m; i++) { const t = m > 1 ? i / (m - 1) : 0, [ux, uz] = unit(x2 - x1, z2 - z1), [cx, cz] = W(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t); lids.push({ cx, cz, ux, uz }); }
    return { S, canopy, islands, gas, washes, shops, stands, lids, plot: S.p ? ringOf(S, S.p) : null, fence: S.tf ? ringOf(S, S.tf) : null };
  });
}
/* What a station is over the ground: ground(x, z) the level of the land. Sets base (the level everything of a canopy, an
   island, a shop stands at: the highest ground under it) and gives the plates of the canopies, the shops and the solid things,
   each with its absolute top y; not the flagpoles: a car knocks them down (src/landmarks/fuel.js) */
function fuelWorld(ground) {
  const plates = [], shops = [], solids = [], hi = (ring, step = 0) => { let y = -Infinity, b = bboxOf(ring); for (let i = 0; i < ring.length; i += 2) y = Math.max(y, ground(ring[i], ring[i + 1])); if (step) for (let x = b[0] + step / 2; x < b[2]; x += step) for (let z = b[1] + step / 2; z < b[3]; z += step) if (pip(x, z, ring)) y = Math.max(y, ground(x, z)); return y; };
  const plate = (c, base) => { c.base = base; plates.push({ ring: c.ring, H: c.H, base: c.H, y0: base + c.H, y: base + c.H + c.T }); };
  const stand = (o, base, foot = 0) => { o.base = base; const ring = rect(o.cx, o.cz, o.ux, o.uz, o.ha, o.hb); if (o.k !== 'flag') solids.push({ ...o, ring, bb: bboxOf(ring), y: base + foot + o.ht, y0: base }); };
  for (const st of stations()) {
    plate(st.canopy, hi(st.canopy.ring, 3));
    for (const g of st.gas) plate(g, hi(g.ring));
    for (const [o, H] of [...st.islands.map(i => [i, st.canopy]), ...st.gas.map(g => [g.island, g])]) {
      o.base = hi(rect(o.cx, o.cz, o.ux, o.uz, o.h, o.w)) + 0.01;
      for (const it of o.items) stand(it, o.base, it.k === 'col' ? H.base + H.H - o.base - it.ht : KERB);
    }
    for (const w of st.washes) { plate(w, hi(w.ring, 3)); for (const p of w.walls) stand(p, w.base); }
    for (const p of st.shops) { p.floor = Math.max(hi(p.inner, 3), ...p.doors.map(d => ground(d.x + d.nx * 0.4, d.z + d.nz * 0.4))) + 0.05; shops.push(p); }
    for (const o of st.stands) stand(o, Math.max(ground(o.cx, o.cz), ground(o.cx + o.ux * o.ha, o.cz + o.uz * o.ha), ground(o.cx - o.ux * o.ha, o.cz - o.uz * o.ha)));
  }
  return { plates, shops, solids, stations: stations() };
}
// the fences round the gas tanks: [x1, z1, x2, z2]
const fuelFences = () => stations().flatMap(st => { const r = st.fence, n = r ? r.length >> 1 : 0; return Array.from({ length: n }, (_, i) => { const j = (i + 1) % n; return [r[2 * i], r[2 * i + 1], r[2 * j], r[2 * j + 1]]; }); });

export { FUEL_DROP, KERB, PUMP, SHOP, fuelFences, fuelWorld, stations };

/* ---------- the car services: what stands where ----------
   The real car centres and workshops of Daugavpils where a broken car is mended (server/repair.mjs). Shared by the page and
   the game server (server/world.mjs): the walls and their openings, the gates one drives through, the bays with their lifts,
   what stands inside and in the yards. How it all looks: service-looks.js and service-parts.js.
   The addresses: OpenStreetMap and the catalogue zl.lv; the outlines: the cadastre, set right by the orthophoto of the LGIA
   where the extract lies some metres off; the gates and the windows: the street photographs of Mapillary, 2020–2024. Of
   Dunduru 9A and Vidzemes 134I there are no photographs of the fronts: their gates are a guess from the orthophoto.
   Metres of the city, x to the east, z to the south. */
import { WALL_T, area2, bboxOf, edgeN, offsetRing, pip, rect } from '../buildings/warehouses.mjs';

/* A hall: f — its front from left to right as one stands before it, [x, z, x, z]; the house lies behind it, dep deep, or on
   its own outline r. s runs along the front, v into the house. A place on a wall: F the front, B the back (by s), L and R the
   sides (by v), a number: that edge of the outline r, by the metres from its start.
   gates [wall, middle, width]; doors [wall, middle, width]; glass [wall, from, to, y0, y1]; cuts: the partitions inside
   [s, v, s, v, the middle of the doorway from the start]; flat: the
   lifts lie in the floor, there is no room for posts; things: [kind, s, v, the wall its back is turned to]. */
const SITES = [
  { k: 'renault', name: 'Renault Center', addr: 'Cietokšņa 72', drop: [869],
    halls: [{ k: 'main', f: [-1718.1, 535.9, -1709.8, 529.9], h: 6.2, ceil: 5.2,
      r: [-1764, 523.7, -1767.1, 518.5, -1767.9, 514.3, -1757.9, 510.8, -1755.4, 499.2, -1742.6, 501.7, -1732.5, 495.5, -1709.8, 529.9, -1718.1, 535.9, -1723.8, 534.6, -1724.1, 536.4, -1728.7, 536.4, -1728.8, 538.5, -1736.5, 540.4, -1737.9, 543.8, -1751.4, 536.1],
      gates: [['F', 2.45, 3.5], ['F', 7.6, 3.5]], doors: [[12, 4.3, 1.8], [14, 13.95, 1.8]],
      glass: [[12, 1.1, 7.2, 0.1, 3.2], [14, 0.7, 12.3, 0.35, 4.9], [14, 12.9, 15, 0.35, 4.9], [15, 0.4, 17.3, 0.35, 4.9], [0, 0.4, 5.6, 0.35, 4.9], [3, 2, 10, 1, 3.2], [4, 2, 11, 1, 3.2]],
      cuts: [[-0.1, 0.1, -0.1, 18, 15.5], [-0.1, 18, 10.2, 18, null], [-10.5, 3, -10.5, 24, 8], [-10.5, 24, -10.5, 49, 12], [-10.5, 18, -0.1, 18, 5.2]],
      things: [['bench', 5, 17.4, 'B'], ['rack', 1.6, 17.4, 'B'], ['tool', 9.3, 12, 'R'], ['drum', 9.5, 16.6, 'R'], ['changer', 0.75, 11, 'L'],
        ['desk', -5.4, 13.6, 'B'], ['sofa', -9.8, 14.8, 'L'], ['shelf', -8.4, 17.4, 'B'], ['shelf', -1.6, 17.4, 'B'], ['plant', -9.9, 6.6, 'L'],
        ...[24, 29, 34].flatMap(v => [-6.6, -3.4, 1.4, 4.6].map(s => ['rack', s, v, 'B'])), ['desk', 7, 20.6, 'R'], ['rack', 10.5, 27, 'R'], ['rack', 10.7, 31, 'R'], ['rack', 10.9, 35, 'R'], ['tyres', -9.6, 40.6, 'L'], ['tyres', -8.7, 40.6, 'L'], ['tyres', -7.8, 40.6, 'L'],
        ['desk', -14, 17.6, 'R'], ['desk', -14, 25, 'R'], ['desk', -14, 32.4, 'R'], ['shelf', -11, 21.4, 'R'], ['shelf', -11, 28.8, 'R'], ['shelf', -11, 40, 'R'], ['sofa', -11.2, 14, 'R'], ['motor', -20.6, 14.8, 'R'], ['motor', -22, 25.6, 'R'], ['motor', -22.6, 36, 'R'], ['tyres', -13, 44, 'B'], ['tyres', -14, 44, 'B'], ['plant', -13.6, 6.6, 'F'], ['plant', -25, 20, 'F'], ['plant', -27.6, 39.6, 'F']] }],
    stands: [{ k: 'totem', x: -1717.2, z: 549.6, ux: 0.86, uz: -0.5, ha: 0.95, hb: 0.22, ht: 8.6 }, { k: 'pier', x: -1728.5, z: 546.7, ux: 0.42, uz: -0.91, ha: 1.05, hb: 0.3, ht: 8.4 }, { k: 'pier', x: -1773.4, z: 523.4, ux: 0.8, uz: -0.6, ha: 1.0, hb: 0.3, ht: 8.4 },
      { k: 'flag', x: -1779.6, z: 526.2 }, { k: 'flag', x: -1777.2, z: 528.4 }, { k: 'flag', x: -1774.6, z: 530.7 }],
    plot: [-1717.6, 536.8, -1709, 530.6, -1702.5, 526.6, -1697, 535, -1692, 553.5, -1703, 558.4, -1713.5, 553.4, -1719.6, 540.6] },

  { k: 'favorits', name: 'Autofavorīts', addr: 'Kārklu 2A', drop: [4034],
    halls: [{ k: 'main', f: [-1226.4, 141.6, -1216.8, 134.0], dep: 47.4, h: 5.7, ceil: 4.6,
      gates: [['L', 35.4, 3.7], ['L', 41.6, 3.7]], doors: [['F', 7.6, 1.8], ['R', 31.5, 1]],
      glass: [['F', 0.6, 9.2, 0.3, 3.2], ['L', 0.6, 25.5, 0.3, 3.2], ['R', 0.6, 9, 0.3, 3.2], ['R', 34, 45, 2.6, 3.6]],
      cuts: [[0, 28, 12.2, 28, 9.8]],
      things: [['desk', 6, 12, 'B'], ['shelf', 10.6, 14, 'R'], ['shelf', 10.6, 18, 'R'], ['rack', 3, 27.3, 'B'], ['sofa', 10.9, 6, 'R'], ['motor', 3.4, 7, 'B'], ['tyres', 2, 20, 'B'], ['tyres', 2, 21, 'B'], ['shelf', 9.6, 27.4, 'B'], ['plant', 1.2, 1.4, 'F'],
        ['bench', 11.3, 37, 'R'], ['tool', 11.3, 40, 'R'], ['rack', 11.3, 43.4, 'R'], ['drum', 1, 46.4, 'B'], ['compressor', 3, 46.4, 'B'], ['changer', 3.4, 30, 'F']] }],
    stands: [{ k: 'totem', x: -1206.6, z: 140.6, ux: 0.62, uz: 0.78, ha: 0.8, hb: 0.16, ht: 5.2 }],
    plot: [-1227.6, 142.4, -1257.2, 104.8, -1246.6, 95.6, -1240, 88, -1262, 95.6, -1266, 107.6, -1232.6, 150.6, -1212, 148, -1204, 141.4, -1211, 134, -1216, 134] },

  { k: 'kandavas', name: 'Autocentrs', addr: 'Kandavas 23A', drop: [976],
    halls: [{ k: 'main', f: [-1154.3, 670.2, -1130.6, 673.3], r: [-1128.8, 659.2, -1130.6, 673.3, -1154.3, 670.2, -1152.2, 653.7, -1128.5, 656.7], h: 5.3, ceil: 4.1,
      gates: [['F', 2.6, 3.5], ['F', 6.9, 3.5]], doors: [['F', 14.4, 1.4]], glass: [['F', 10.2, 23.2, 0.5, 2.9]],
      cuts: [[9.4, 0, 9.4, 16.6, 12]],
      things: [['bench', 2.4, 15.5, 'B'], ['rack', 5.4, 15.5, 'B'], ['tool', 8.5, 10, 'R'], ['compressor', 8.2, 15.5, 'B'], ['desk', 15.5, 9, 'B'], ['shelf', 20.6, 15.8, 'B'], ['shelf', 17.6, 15.8, 'B'], ['shelf', 22.8, 9.6, 'R'], ['tyres', 11, 15, 'B'], ['plant', 22.7, 1.2, 'F']] }],
    stands: [], plot: [-1155.4, 670.8, -1130.4, 674, -1128, 679, -1120, 681.5, -1127.4, 697, -1144.6, 686, -1158, 684] },

  { k: 'riepu', name: 'Riepu centrs', addr: '18. novembra 133', drop: [655],
    halls: [{ k: 'main', f: [512, 677.6, 526.6, 661.5], dep: 14.7, h: 4.9, ceil: 3.9,
      gates: [['F', 2.6, 3.5], ['F', 7.05, 3.5], ['F', 11.5, 3.5]], doors: [['F', 16.6, 1.2]], glass: [['F', 18.2, 20.8, 1, 2.4]],
      cuts: [[14.4, 0, 14.4, 14.7, 9]],
      things: [['rack', 2.4, 14, 'B'], ['rack', 5.4, 14, 'B'], ['bench', 8.6, 14, 'B'], ['compressor', 11.4, 14, 'B'], ['changer', 13.4, 11.6, 'R'], ['tyres', 1, 10.6, 'L'], ['tyres', 13.6, 8.4, 'R'], ['desk', 18, 6.4, 'B'], ['rack', 18.6, 14, 'B'], ['shelf', 20.9, 10, 'R']] }],
    stands: [{ k: 'flag', x: 533.6, z: 654.6 }, { k: 'flag', x: 535.6, z: 656.6 }, { k: 'flag', x: 537.6, z: 658.6 }, { k: 'tyrepile', x: 530.6, z: 660.2, ux: 0.67, uz: -0.74, ha: 1.5, hb: 0.36, ht: 0.96 }, { k: 'board', x: 544.6, z: 688.6, ux: 0.75, uz: 0.66, ha: 1.5, hb: 0.06, ht: 1.6 }],
    plot: [511.4, 678.4, 527.4, 660.8, 536, 657, 548, 666, 538.6, 675.4, 548.4, 684.8, 557, 693, 551.6, 699, 531.4, 690.4, 519, 682] },

  { k: 'magistr', name: 'Magistr', addr: 'Višķu 15', drop: [1463],
    halls: [{ k: 'main', f: [46.4, -1308.3, 104.5, -1318.5], dep: 16.6, h: 5.4, ceil: 4.3,
      gates: [['F', 14, 3.7], ['F', 19, 3.7], ['F', 24, 3.7]], doors: [['F', 34, 2]], glass: [['F', 29, 58.2, 0.3, 3.3], ['R', 0.8, 15.8, 0.3, 3.3], ['F', 2, 9.4, 1.1, 2.7]],
      cuts: [[27.4, 0, 27.4, 16.6, 13], [10.6, 0, 10.6, 16.6, 13]],
      things: [['bench', 13.4, 15.9, 'B'], ['rack', 16.6, 15.9, 'B'], ['tool', 19.4, 15.9, 'B'], ['compressor', 22, 15.9, 'B'], ['drum', 24, 15.9, 'B'], ['changer', 26.4, 9.5, 'R'], ['rack', 3, 15.9, 'B'], ['rack', 6.4, 15.9, 'B'], ['shelf', 1.1, 8, 'L'],
        ['desk', 38, 10, 'B'], ['sofa', 45, 15.8, 'B'], ['shelf', 50, 15.9, 'B'], ['shelf', 53.4, 15.9, 'B'], ['tyres', 41.4, 15.6, 'B'], ['motor', 43, 6, 'B'], ['motor', 51.6, 6.6, 'B'], ['desk', 56.6, 11, 'R'], ['plant', 31, 1.4, 'F'], ['plant', 56.6, 1.4, 'F']] }],
    stands: [{ k: 'totem', x: 97, z: -1300.4, ux: 0.98, uz: -0.17, ha: 0.95, hb: 0.2, ht: 6.4 }, { k: 'totem', alt: true, x: 81.6, z: -1297, ux: 0.98, uz: -0.17, ha: 0.6, hb: 0.16, ht: 4.4 }, { k: 'flag', x: 101.6, z: -1300.6 }, { k: 'flag', x: 104.2, z: -1301.1 }],
    plot: [55.6, -1309.4, 105.4, -1318, 107.6, -1304.4, 96, -1300, 91.4, -1291.4, 85.6, -1290.4, 80, -1298, 62, -1297.6, 53, -1303.4] },

  { k: 'skuba', name: 'Skuba · Aspert', addr: '1. Pasažieru 4', drop: [4031],
    halls: [{ k: 'office', f: [-1064.3, -118.9, -1053.1, -116.0], dep: 36.6, h: 7.9, ceil: 3.3, doors: [['L', 17.4, 1.8]], glass: [['L', 1.6, 34.8, 0.9, 2.5]],
      cuts: [[0, 22, 11.4, 22, 9]],
      things: [['desk', 6.6, 16.6, 'R'], ['shelf', 10.6, 6, 'R'], ['shelf', 10.6, 9.4, 'R'], ['shelf', 5, 1.1, 'F'], ['shelf', 8.2, 1.1, 'F'], ['tyres', 9.6, 20.6, 'B'], ['rack', 3, 35.9, 'B'], ['rack', 6.4, 35.9, 'B'], ['shelf', 10.6, 30, 'R']] },
    { k: 'work', f: [-1053.0, -116.0, -1005.2, -103.9], dep: 36.6, h: 6.9, ceil: 5.6,
      gates: [['F', 4.4, 3.8], ['F', 9.6, 3.8], ['F', 14.8, 3.8]], doors: [['F', 19.6, 1.1], ['B', 30, 1.2]], glass: [['F', 23, 46.6, 3.6, 4.8], ['B', 3, 26, 3.6, 4.8], ['B', 33, 46.6, 3.6, 4.8]],
      cuts: [[0, 14, 18, 14, 16.6], [18, 0, 18, 14, null], [21.4, 0, 21.4, 36.6, 20]],
      things: [['bench', 3, 13.3, 'B'], ['rack', 6.4, 13.3, 'B'], ['tool', 9.4, 13.3, 'B'], ['drum', 11.6, 13.3, 'B'], ['compressor', 13.4, 13.3, 'B'], ['changer', 17, 9.6, 'R'],
        ['rack', 4, 35.9, 'B'], ['rack', 8, 35.9, 'B'], ['rack', 12, 35.9, 'B'], ['rack', 28, 12, 'F'], ['rack', 32, 12, 'F'], ['rack', 36, 12, 'F'], ['rack', 28, 22, 'F'], ['rack', 32, 22, 'F'], ['rack', 36, 22, 'F']] }],
    stands: [{ k: 'board', x: -1066.4, z: -112.4, ux: 0.25, uz: -0.97, ha: 1.2, hb: 0.06, ht: 1.8 }],
    plot: [-1064.4, -118.2, -1005, -103, -1003.6, -88, -1056, -89.6, -1072, -98, -1069.6, -112] },

  { k: 'sdauto', name: 'SD Auto', addr: 'Nometņu 29', drop: [1892],
    halls: [{ k: 'main', f: [-116.9, 1922.3, -136.7, 1923.8], dep: 10.1, h: 4.6, ceil: 3.8,
      gates: [['F', 2.7, 3.6], ['F', 7.4, 3.6], ['F', 12.1, 3.6]], doors: [['F', 16.8, 1.1]], glass: [['R', 4, 7, 1.1, 2.4]],
      cuts: [[14.8, 0, 14.8, 10.1, 7.4]],
      things: [['bench', 3, 9.4, 'B'], ['rack', 6.2, 9.4, 'B'], ['tool', 9, 9.4, 'B'], ['compressor', 11, 9.4, 'B'], ['drum', 12.8, 9.4, 'B'], ['desk', 17.4, 5.6, 'B'], ['shelf', 17.4, 9.4, 'B']] }],
    stands: [{ k: 'boards', x: -107.2, z: 1933.2, ux: 1, uz: -0.07, ha: 1.6, hb: 0.07, ht: 3 }, { k: 'leaf', x: -109.2, z: 1931, ux: 0.12, uz: 1, ha: 2.1, hb: 0.05, ht: 2.5 }, { k: 'leaf', x: -139.2, z: 1934.1, ux: 1, uz: -0.04, ha: 2.7, hb: 0.05, ht: 2.5 }],
    plot: [-107, 1934.6, -115, 1934.4, -116, 1921.6, -137.4, 1923.2, -138, 1910.4, -96, 1908.8, -96, 1914, -107.4, 1916] },

  { k: 'malu', name: 'Autocentrs', addr: 'Malu 2C', drop: [2504],
    halls: [{ k: 'work', f: [-988.4, 254.6, -980.4, 257.0], dep: 15.4, h: 4.6, ceil: 3.9, flat: true,
      gates: [['F', 2.2, 3.3], ['F', 6.15, 3.3]], doors: [], glass: [['L', 6, 12, 1.9, 2.9]],
      things: [['bench', 2, 14.7, 'B'], ['rack', 5, 14.7, 'B'], ['tool', 7.6, 11, 'R'], ['drum', 0.8, 12.4, 'L'], ['compressor', 7.4, 14.6, 'B']] },
    { k: 'shop', f: [-968.7, 270.4, -961.6, 246.4], dep: 14.9, h: 7, ceil: 3.2, doors: [['F', 6.2, 1.3], ['F', 13.2, 1.3]], glass: [['F', 9, 10.4, 1, 2.2], ['F', 17.5, 18.9, 1, 2.2], ['F', 21.3, 22.7, 1, 2.2], ['F', 2, 3.4, 1, 2.2], ['L', 3, 4.6, 1, 2.2], ['L', 9, 10.6, 1, 2.2]],
      cuts: [[0, 9.6, 25, 9.6, 20]],
      things: [['desk', 10, 6, 'B'], ['shelf', 4, 9, 'B'], ['shelf', 7.4, 9, 'B'], ['shelf', 14, 9, 'B'], ['shelf', 24.1, 4, 'R'], ['tyres', 0.9, 6, 'L'], ['rack', 5, 14.2, 'B'], ['rack', 9, 14.2, 'B'], ['shelf', 13, 14.3, 'B']] }],
    stands: [{ k: 'board', x: -950.4, z: 262.6, ux: 0.28, uz: -0.96, ha: 1.2, hb: 0.06, ht: 2.2 }],
    plot: [-988.6, 255.2, -980.8, 257.6, -983.6, 267, -968.6, 271.6, -961.4, 247, -957.4, 249.4, -962, 276, -968, 284, -992, 276, -991.6, 262] },

  { k: 'autodoms', name: 'Autodoms', addr: 'Dunduru 9A', drop: [26045],
    halls: [{ k: 'main', f: [2353.3, 932.0, 2362.0, 935.5], dep: 23.6, h: 6.4, ceil: 5.4, flat: true,
      gates: [['F', 2.4, 3.5], ['F', 6.95, 3.5]], doors: [['L', 11.6, 1.1]], glass: [['L', 1.4, 10, 3.2, 4.2], ['L', 13.4, 22.4, 3.2, 4.2]],
      cuts: [[0, 14.6, 9.4, 14.6, 7.6]],
      things: [['bench', 2.6, 13.9, 'B'], ['rack', 5.4, 13.9, 'B'], ['tool', 8.5, 10, 'R'], ['drum', 0.85, 10, 'L'], ['desk', 3, 19, 'B'], ['rack', 3, 22.9, 'B'], ['rack', 6.4, 22.9, 'B'], ['shelf', 8.5, 18, 'R']] }],
    stands: [{ k: 'board', x: 2347.4, z: 936.2, ux: 0.93, uz: 0.37, ha: 1.2, hb: 0.06, ht: 2.2 }],
    plot: [2352.6, 932.4, 2362.6, 936.4, 2361, 946, 2356, 953, 2342, 947, 2345.6, 934] },

  { k: 'pitstop', name: 'PitStop', addr: 'Vidzemes 134I', drop: [2373],
    halls: [{ k: 'main', f: [-1576.3, -2672.7, -1556.6, -2672.0], dep: 18, h: 5.2, ceil: 4.2,
      gates: [['F', 2.8, 3.6], ['F', 7.6, 3.6], ['F', 12.4, 3.6]], doors: [['F', 17, 1.2]], glass: [['R', 3, 9, 1.2, 2.8], ['R', 11, 16, 1.2, 2.8]],
      cuts: [[14.8, 0, 14.8, 18, 9]],
      things: [['bench', 7.4, 17.4, 'B'], ['rack', 11, 17.4, 'B'], ['tool', 14, 12, 'R'], ['compressor', 13.6, 17.3, 'B'], ['drum', 0.9, 11, 'L'], ['changer', 1.2, 14, 'L'], ['desk', 17.4, 7, 'B'], ['shelf', 17.2, 17.4, 'B'], ['tyres', 19, 13, 'R']] },
    { k: 'store', f: [-1578.5, -2728.9, -1579.9, -2690.9], h: 5, ceil: 3.4, r: [-1568.8, -2690.9, -1568, -2713.7, -1561.3, -2713.4, -1560.7, -2728.2, -1578.5, -2728.9, -1579.9, -2690.9],
      doors: [['F', 30, 1.2]], glass: [['F', 3, 26, 1.5, 2.7]], cuts: [[15.2, 0, 15.2, 11.4, 6]],
      things: [['rack', 22, 10, 'B'], ['rack', 26, 10, 'B'], ['rack', 34, 9.9, 'B'], ['shelf', 6, 8, 'B'], ['desk', 20, 5, 'B']] }],
    stands: [{ k: 'board', x: -1551.4, z: -2670, ux: 0.98, uz: -0.2, ha: 1.2, hb: 0.06, ht: 2.2 }],
    plot: [-1577, -2672.2, -1555.6, -2671.4, -1555, -2690, -1544, -2690, -1536, -2676, -1540, -2662, -1562, -2660, -1575, -2664] }
];
// the houses of the cadastre these stand for (their numbers in citydata.js): neither the page nor the server builds them
const SERVICE_DROP = new Set(SITES.flatMap(S => S.drop));

const GATE = { h: 3.4, w: 3.5 }, DOOR = 2.3, POST = { in: 4.3, off: 1.95 };
// the bay behind a gate, for the middle of a car: from this far before the wall to this far behind it
const BAY = { out: 3.4, in: 7.6 };
/* The things inside, half their length, half their depth, their height; flat: nothing hides in it, one looks over it */
const THING = {
  post: [0.17, 0.14, 2.7], bench: [1.2, 0.36, 0.92], rack: [1.35, 0.38, 2.3], tool: [0.42, 0.28, 1.05], drum: [0.3, 0.3, 0.9], compressor: [0.62, 0.32, 1.15], changer: [0.5, 0.42, 1.25],
  desk: [1.3, 0.4, 1.08], motor: [0.62, 0.45, 1.3], sofa: [0.95, 0.42, 0.78], shelf: [1.4, 0.3, 1.95], tyres: [0.34, 0.34, 0.96], plant: [0.24, 0.24, 1.5]
};

const turned = r => { if (area2(r) > 0) return r; const o = []; for (let i = r.length - 2; i >= 0; i -= 2) o.push(r[i], r[i + 1]); return o; };
/* A hall as a plan of a house (src/buildings/houses.mjs), as the shops of the filling stations (fuel-plan.mjs) */
function hallOf(S, H) {
  const [x1, z1, x2, z2] = H.f, L = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / L, uz = (z2 - z1) / L, vx = uz, vz = -ux, A = [x1, z1];
  const P = (s, v) => [x1 + ux * s + vx * v, z1 + uz * s + vz * v], raw = H.r || [...P(0, 0), ...P(L, 0), ...P(L, H.dep), ...P(0, H.dep)], outer = turned(raw), n = outer.length >> 1;
  const dep = H.dep ?? Math.max(...Array.from({ length: n }, (_, i) => (outer[2 * i] - x1) * vx + (outer[2 * i + 1] - z1) * vz)), inner = offsetRing(outer, -WALL_T);
  const edge = (i, s) => { const [nx, nz, len] = edgeN(outer, i); return { edge: i, x1: outer[2 * i], z1: outer[2 * i + 1], tx: -nz, tz: nx, nx, nz, L: len, s }; };
  // the place t on a wall: the edge of the outline that lies there
  const on = (w, t) => {
    if (typeof w === 'number') {   // of the outline as it is written down
      const m = raw.length >> 1, a = [raw[2 * w], raw[2 * w + 1]], b = [raw[2 * ((w + 1) % m)], raw[2 * ((w + 1) % m) + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), i = Array.from({ length: n }, (_, k) => k).find(k => { const j = (k + 1) % n, eq = (q, p) => Math.hypot(outer[2 * q] - p[0], outer[2 * q + 1] - p[1]) < 1e-6; return (eq(k, a) && eq(j, b)) || (eq(k, b) && eq(j, a)); });
      return edge(i, outer[2 * i] === a[0] && outer[2 * i + 1] === a[1] ? t : l - t);
    }
    const [x, z] = w === 'F' ? P(t, 0) : w === 'B' ? P(t, dep) : w === 'L' ? P(0, t) : P(L, t); let best = null, bd = 1e9;
    for (let i = 0; i < n; i++) { const e = edge(i, 0), s = Math.max(0, Math.min(e.L, (x - e.x1) * e.tx + (z - e.z1) * e.tz)), d = Math.hypot(x - e.x1 - e.tx * s, z - e.z1 - e.tz * s); if (d < bd) { bd = d; best = { ...e, s }; } }
    return best;
  };
  // a wall as one draws on it: its start, the way along it, the way out of it, its length
  const wall = w => {
    if (typeof w === 'number') { const a = on(w, 0), k = a.s ? -1 : 1; return { x: a.x1 + a.tx * a.s, z: a.z1 + a.tz * a.s, ux: a.tx * k, uz: a.tz * k, nx: a.nx, nz: a.nz, L: a.L }; }
    const [x, z] = w === 'B' ? P(0, dep) : w === 'R' ? P(L, 0) : A, end = w === 'F' || w === 'B', q = w === 'F' || w === 'L' ? -1 : 1;
    return { x, z, ux: end ? ux : vx, uz: end ? uz : vz, nx: q * (end ? vx : ux), nz: q * (end ? vz : uz), L: end ? L : dep };
  };
  const doors = [], wins = [], parts = [], navs = [], furn = [], bays = [];
  const door = (e, w, ht, more) => { const d = { x: e.x1 + e.tx * e.s, z: e.z1 + e.tz * e.s, tx: e.tx, tz: e.tz, nx: e.nx, nz: e.nz, w, ht, edge: e.edge, s: e.s, ...more }; doors.push(d); return d; };
  const put = (kd, cx, cz, bx, bz, more) => { const [ha, hb, ht] = THING[kd]; furn.push({ kd, cx, cz, ux: -bz, uz: bx, fx: -bx, fz: -bz, ha, hb, ht, y0: 0, ...more }); };
  for (const [w, t, wd = GATE.w] of H.gates || []) {
    const d = door(on(w, t), wd, GATE.h, { gate: true, wall: w }), mid = (BAY.in - BAY.out) / 2;
    bays.push({ x: d.x - d.nx * mid, z: d.z - d.nz * mid, ux: -d.nx, uz: -d.nz, hl: (BAY.in + BAY.out) / 2, hw: wd / 2 + 0.2, d });
    if (!H.flat) for (const q of [-1, 1]) put('post', d.x - d.nx * POST.in + d.tx * q * POST.off, d.z - d.nz * POST.in + d.tz * q * POST.off, d.tx * q, d.tz * q, { bay: bays.length - 1 });
  }
  for (const [i, [w, t, wd]] of (H.doors || []).entries()) door(on(w, t), wd, DOOR, { main: i === 0 });
  // the glass: panes of 2.4 m at the most between thin posts; over a door one more, up to the top of the run
  for (const [w, a, b, y0, y1] of H.glass || []) {
    const p = on(w, a), q = on(w, b), s0 = Math.min(p.s, q.s), s1 = Math.max(p.s, q.s), ds = doors.filter(d => d.edge === p.edge && d.s > s0 && d.s < s1).sort((m, l) => m.s - l.s);
    const pane = (c, d, low) => wins.push({ edge: p.edge, x1: p.x1, z1: p.z1, tx: p.tx, tz: p.tz, nx: p.nx, nz: p.nz, s0: c, s1: d, y0: low, y1, panes: 1, deep: 0.12 });
    const run = (c, d) => { if (d - c < 0.4) return; const m = Math.ceil((d - c) / 2.4), wd = (d - c) / m; for (let i = 0; i < m; i++) pane(c + wd * i + (i ? 0.04 : 0), c + wd * (i + 1) - (i + 1 < m ? 0.04 : 0), y0); };
    let c = s0; for (const d of ds) { run(c, d.s - d.w / 2 - 0.08); if (y1 > d.ht + 0.3) pane(d.s - d.w / 2, d.s + d.w / 2, d.ht + 0.08); c = d.s + d.w / 2 + 0.08; } run(c, s1);
  }
  const DW = 1.4;
  for (const [s0, v0, s1, v1, dc] of H.cuts || []) {   // a partition, its doorway 1.4 m wide
    const a = P(s0, v0), l = Math.hypot(s1 - s0, v1 - v0), px = (P(s1, v1)[0] - a[0]) / l, pz = (P(s1, v1)[1] - a[1]) / l, seg = (c, d, y0) => { if (d - c > 0.05) parts.push({ cx: a[0] + px * (c + d) / 2, cz: a[1] + pz * (c + d) / 2, ux: px, uz: pz, ha: (d - c) / 2, hb: 0.07, y0, y1: H.ceil, door: y0 > 0 }); };
    // from the inner face of a wall to that of the other
    let c0 = 0, c1 = l; const inn = t => pip(a[0] + px * t, a[1] + pz * t, inner); while (c0 < 1 && !inn(c0)) c0 += 0.05; while (c1 > l - 1 && !inn(c1)) c1 -= 0.05; c0 -= 0.05; c1 += 0.05;
    if (dc == null) { seg(c0, c1, 0); continue; }
    seg(c0, dc - DW / 2, 0); seg(dc + DW / 2, c1, 0); seg(dc - DW / 2, dc + DW / 2, 2.2); navs.push({ x: a[0] + px * dc, z: a[1] + pz * dc, nx: -pz, nz: px, w: DW });
  }
  const BACK = { F: [-vx, -vz], B: [vx, vz], L: [-ux, -uz], R: [ux, uz] };
  // against the walls of a plain box a thing stands with its back a hand's breadth from them
  for (const [kd, s, v, back] of H.things || []) {
    const [ha, hb] = THING[kd], a = 'LR'.includes(back) ? hb : ha, b = 'LR'.includes(back) ? ha : hb, clamp = (t, l, e) => Math.max(WALL_T + e + 0.04, Math.min(l - WALL_T - e - 0.04, t));
    put(kd, ...(H.r ? P(s, v) : P(clamp(s, L, a), clamp(v, dep, b))), ...BACK[back]);
  }
  return { key: S.k + '-' + H.k, S, H, house: true, hand: true, outer, inner, floors: 1, fh: H.h, slab: 0.3, ceil: H.ceil, h: H.h, yb: 0, doors, wins, gaps: wins, parts, furn, flights: [], holes: [[]], rails: [], pits: [], navs, bays, wall, frame: { A, ux, uz, vx, vz, L, dep } };
}

let ALL = null;
/* Every service: { S, halls: the plans, stands: what else stops a body and a bullet } */
function services() {
  // the plot reaches a little under the walls, no strip of grass is left between them
  return ALL ??= SITES.map(S => ({ S, plot: offsetRing(turned(S.plot), 0.8), halls: S.halls.map(H => hallOf(S, H)), stands: S.stands.map(o => ({ ux: 1, uz: 0, ha: 0.06, hb: 0.06, ht: o.k === 'flag' ? 8 : 2, ...o, cx: o.x, cz: o.z })) }));
}
/* The services over the ground: ground(x, z) the level of the land. Sets floor of every hall, base and y of what stands
   in the yards; { halls, solids: { ring, bb, y, ht, … } } */
function serviceWorld(ground) {
  const halls = [], solids = [];
  for (const T of services()) {
    for (const p of T.halls) {
      const r = p.inner, [x0, z0, x1, z1] = bboxOf(r); let hi = -Infinity; for (let i = 0; i < r.length; i += 2) hi = Math.max(hi, ground(r[i], r[i + 1]));
      for (let x = x0 + 1.5; x < x1; x += 3) for (let z = z0 + 1.5; z < z1; z += 3) if (pip(x, z, r)) hi = Math.max(hi, ground(x, z));
      p.floor = Math.max(hi, ...p.doors.map(d => ground(d.x + d.nx * 0.4, d.z + d.nz * 0.4))) + 0.05; for (const b of p.bays) b.y = p.floor; halls.push(p);
    }
    for (const o of T.stands) {
      const at = q => ground(o.cx + o.ux * o.ha * q, o.cz + o.uz * o.ha * q), ring = rect(o.cx, o.cz, o.ux, o.uz, o.ha, o.hb); o.base = Math.max(at(0), at(1), at(-1));
      Object.assign(o, { ring, bb: bboxOf(ring), y: o.base + o.ht }); if (o.k !== 'flag' && o.k !== 'board') solids.push(o);   // those a car knocks down (src/landmarks/service.js)
    }
  }
  return { halls, solids, services: services() };
}
// for the repair (server/repair.mjs): the bays of every service, the middle of each, the way into it, half its length and width
const serviceBays = () => services().map(T => ({ k: T.S.k, name: T.S.name, addr: T.S.addr, bays: T.halls.flatMap(p => p.bays.map(b => ({ x: b.x, z: b.z, ux: b.ux, uz: b.uz, hl: b.hl, hw: b.hw }))) }));

export { BAY, DOOR, GATE, SERVICE_DROP, THING, serviceBays, serviceWorld, services };

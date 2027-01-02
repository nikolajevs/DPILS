import { ASPH, BRICK, FLAT, axis, street, table } from './street-plan.mjs';

/* ---- Jātnieku iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/jatnieku-data.mjs): the kerbs, the walks, the strips of grass with
   their gaps at the drives, the two carriageways of its northern end with the trams between them, the concrete wall under the houses 46 and
   46A, the zebras, the lamps, the signs. Read off the orthophoto of LGIA (0.25 m a pixel), the map features and the pictures of Mapillary
   of 2016–2025. The tools are described in docs/city-places.md, "Jātnieku iela".
   Numbers only: no drawing and no imports from the city but street-plan.mjs.

   A place on the street is (s, d) on one of three axes: s metres along it, d metres off it.
   - J: from Varšavas iela eastwards to Ventspils iela and then north-eastwards to Smilšu iela, + to the right (the even houses). Its first
     part is given from the corner of Andreja Pumpura iela (a), the second from the crossing with Ventspils iela (b);
   - C: from there north to Vaiņodes iela, + to the right; the two carriageways lie off it on either side, CW and CE;
   - D: the way along the houses 73–87 to the north-west, + to the right. */
const J = axis([[-360.9, 117.3], [-352.3, 113.8], [-343.9, 112.1], [-331.2, 112], [-301.4, 112.6], [-268.6, 113.5], [-113, 100], [-42.4, 93.8], [-30, 92.4], [-21.7, 72.4], [34.8, 12.6], [296.3, -269.3], [489.4, -479.1], [639.5, -636.9], [748.7, -755.2]]);
const C = axis([[748.7, -755.2], [786, -792], [848.5, -863], [961, -985], [1002, -1023], [1046, -1068], [1088, -1125], [1120, -1172], [1238, -1348], [1345, -1505], [1390, -1570], [1426, -1626], [1453.3, -1659.7]]);
const D = axis([[739.4, -744.9], [692.3, -786.8], [617.8, -853.1], [592.7, -875.7], [590.2, -881.4]]);
const LEFT = -1, RIGHT = 1, A0 = 30.556, B0 = 332.709, a = s => s + A0, b = s => s + B0, aa = L => L.map(([s, ...v]) => [a(s), ...v]), bb = L => L.map(([s, ...v]) => [b(s), ...v]);
const ra = L => L.map(([p, q, ...v]) => [a(p), a(q), ...v]), rb = L => L.map(([p, q, ...v]) => [b(p), b(q), ...v]);   // the same for pieces [from s, to s, …]
// two tables of kerbs [s, d], the left one and the right one, in one: [s, the left d, the right d]
const both = (L, R) => [...new Set([...L, ...R].map(q => q[0]))].sort((u, v) => u - v).map(s => [s, table(L, s), table(R, s)]);

/* ---- the kerbs ---- */
const LEFT_J = [[0, -3.75], [10, -4.1], [20, -4.4], ...aa([[14, -4.6], [20, -6.4], [25, -9], [31, -9], [36, -4.8], [46, -3.4], [55, -3.4], [60, -4.3], [64, -4.5], [110, -4.4], [286, -4.4], [292, -5.2], [297, -7.5]]), ...bb([[1, -9.5], [12.5, -9.5], [19, -6.6], [22, -4.7], [25, -4.3],
  [340, -4.3], [460, -4.1], [500, -4.1], [560, -4.6], [587, -5.5], [680, -5.4], [700, -5.3], [745, -4.5], [780, -4.2], [840, -3.8], [900, -3.4], [930, -3.3], [1000, -3.2], [1060, -3.4], [1120, -3.4], [1152.4, -4.6]])];
/* on the right before Andreja Pumpura iela a wide mouth; at the houses 30–34 the kerb goes back behind the parked cars; under the houses
   46 and 46A the street is narrowest */
const RIGHT_J = [[0, 3.6], [28, 3.7], [40, 5.5], [50, 7], [56, 7.8], [72, 7.8], [80, 8.2], [88.5, 6.5], [91, 4.3], [94, 4.1], [318, 4.2], [325, 7.5], [333, 9.5], [337, 8.3], [345, 5], [351, 3.4], ...bb([[22, 3.3], [340, 3.3], [360, 3.5], [396.5, 3.5], [399, 8], [451, 8], [456, 3.5],
  [560, 3.5], [600, 2.4], [680, 2.4], [720, 2.8], [760, 3.2], [800, 3.3], [860, 3.6], [900, 3.8], [950, 3.8], [1000, 3.5], [1060, 3.3], [1152.4, 3.4]])];
const EDGES_J = both(LEFT_J, RIGHT_J);
/* The two carriageways. Between them the grass with the tracks; where it ends, by the island at Smilšu iela, at Mendeļejeva and Cialkovska
   iela and before Vaiņodes iela, either reaches half a metre over the axis */
const over = (T, s0, s1, g, r = 2.2) => { const at = s => table(T, s), q = (s, k) => [s, at(s) + (0.5 * g - at(s)) * k]; return [...T.filter(([s]) => s < s0 - r || s > s1 + r), q(s0 - r, 0), q(s0 - r * 0.45, 0.2), q(s0 - r * 0.1, 0.55), q(s0, 1), q(s1, 1), q(s1 + r * 0.1, 0.55), q(s1 + r * 0.45, 0.2), q(s1 + r, 0)].sort((u, v) => u[0] - v[0]); };
const WEST_OUT = [[0, -4.6], [8, -7.3], [20, -9.5], [30, -12], [40, -14], [50, -15], [60, -15], [80, -14.4], [100, -13.9], [130, -13.2], [160, -12.6], [200, -12], [250, -11.7], [313, -11], [335, -12.4], [341, -13.4], [385, -14.7], [400, -14.7], [430, -15.6], [450, -15.5], [480, -14.7], [500, -14.2], [550, -13.4], [600, -13.2], [650, -12.7], [700, -12.4], [750, -12.6],
  [850, -12.7], [900, -13], [1000, -13.4], [1040, -13.7], [1063, -13.6], [1086, -13], [1104, -10.6], [1115, -8.1], [1125, -6.2], [1135, -5.7], [1150.3, -5.5]];
const WEST_IN = over(over(over([[60, -5], [80, -5.9], [100, -5.5], [130, -4.6], [150, -4.2], [170, -3.6], [200, -3.2], [300, -2.6], [335, -3.5], [350, -4.2], [375, -6.2], [395, -6.6], [430, -7.6], [450, -7], [480, -6.2], [520, -5.4], [560, -5], [600, -4.6], [700, -4.2], [740, -4], [800, -4.2], [900, -4.4], [960, -4.8], [1050, -4.9], [1095, -4]], 352, 372.5, 1), 761.5, 781, 1), 1098.5, 1160, 1);
const EAST_IN = over(over(over([[58, 4], [65, 5.2], [80, 5.4], [100, 6], [130, 6.7], [150, 7], [200, 7.5], [250, 7.9], [300, 8.3], [313, 8.3], [333, 6.9], [350, 5.8], [372, 4.2], [395, 4.3], [410, 3.6], [430, 3], [450, 3.7], [480, 5], [520, 5.7], [560, 6], [600, 6.4], [700, 6.9], [740, 7], [800, 7.2], [900, 6.6], [960, 6.3], [1000, 5.9], [1025, 5.6], [1040, 3], [1052, 2], [1090, 3]], 352, 372.5, -1), 761.5, 781, -1), 1098.5, 1160, -1);
const ISLE_W = [[0, 3.3], [6, 2.5], [17.5, 0.5], [19, -0.3], [25, -2.1], [30, -3.3], [36, -3.9], [39, -3.2], [40.3, -1.6], [41.2, 0.5], [55, 0.5], [56.2, -1.5], [58, -4]], ISLE_E = [[0, -3.5], [6, -2.5], [17.5, -0.3], [19, 0.3], [25, 2.3], [32, 4.3], [36, 5], [38.6, 4], [40.3, 1.8], [41.2, -0.5], [55, -0.5], [56.2, 1.6]];
const EAST_OUT = [[0, 3.4], [4, 5.2], [6, 5.8], [12, 6.5], [18, 7.7], [24, 8.9], [27, 9.6], [29, 11], [30.4, 13.5], [31, 17], [32, 22], [50, 22], [52, 18.5], [56, 15.8], [61, 14.3], [65, 14], [78, 14.5], [130, 15.6], [150, 16], [180, 16.5], [250, 17], [300, 17], [330, 15.8], [355, 15], [370, 13.8], [395, 13], [415, 11.8], [450, 12.7], [460, 13.2], [520, 14.5], [560, 15], [645, 15.4], [740, 15.6], [800, 15.9],
  [850, 16], [900, 15.6], [950, 15.3], [1000, 14.9], [1025, 14.3], [1038, 13.4], [1043, 9.6], [1060, 10.4], [1075, 12.1], [1085, 12], [1100, 11.3], [1120, 9.5], [1140, 7.1], [1148, 6.2], [1150.3, 6]];
const EDGES_W = both(WEST_OUT, [...ISLE_W, ...WEST_IN]), EDGES_E = both([...ISLE_E, ...EAST_IN], EAST_OUT);
// D: on the left the cars stand across the way beside it, on the right along it
const EDGES_D = both([[0, -3.6], [56, -3.6], [57.5, -8.4], [129, -8.4], [130.5, -3.6], [202.8, -3.5]], [[0, 3.4], [48, 3.4], [50, 4.8], [165, 4.8], [168, 3.3], [202.8, 3.2]]);

/* ---- the walks ---- asphalt as far as the fences and the houses. grass: behind the kerb, from s, to s, how wide. Those of C are the mapped
   footways (below), apart from the kerbs behind their grass */
const wide = (w, L) => L.map(([p, q]) => [p, q, w]);
const GRASS_L = [...ra(wide(3.5, [[187, 212], [223, 232], [240, 287]])), ...rb([...wide(3.4, [[23.5, 41], [52, 69.5], [75, 85], [88.5, 119], [124, 144.5], [150.5, 170.5], [190.5, 200], [212, 218.5], [233.5, 245], [282.5, 296.5], [308, 327.5], [335, 345], [346.5, 349], [352.5, 366], [386, 420.5], [424, 436], [440.5, 450.5], [455, 468.5], [473, 485.5], [490.5, 510], [519.5, 527.5], [535, 546.5], [550.5, 564]]),
  ...wide(1.6, [[588, 622], [629, 636.5], [648, 661.5], [667.5, 680.5], [696.5, 709.5], [714, 723], [728, 734.5], [745, 765]]), ...wide(2.4, [[784, 792], [796.5, 816], [820, 824.5]]), ...wide(3.6, [[836, 848.5], [853, 865], [873.5, 875.5], [877.5, 880], [883, 898.5], [903, 909]]), [931, 946.5, 3.1], [960, 985, 3.1], ...wide(2.7, [[999.5, 1015], [1019.5, 1122]])])];
const GRASS_R = [...ra([...wide(2.7, [[62.5, 88], [92, 95.5], [100, 128], [133, 161]]), ...wide(3.9, [[187, 271], [272, 278]])]), ...rb(wide(3.3, [[22, 35], [40.5, 55.5], [61, 79.5], [85.5, 102.5], [107, 120], [125, 141], [150, 170.5], [191, 201], [205, 217], [221, 239], [245, 268], [273, 290.5], [297, 318.5], [350, 366], [386, 396], [456.5, 461.5], [465, 486], [490, 494], [497.5, 511], [523, 547], [558, 565],
  [662, 664], [669.5, 681], [852, 861], [876.5, 884], [891, 894], [898, 909], [931, 941], [944.5, 1000]]))];
const WALKS_J = [
  { side: LEFT, look: ASPH, from: 0.3, to: a(19), edge: [[0, 6.9], [a(0), 7.2], [a(20), 7]] },
  { side: LEFT, look: ASPH, from: a(180.55), to: a(289), edge: aa([[182, 11.3], [215, 11.2], [222, 10.7], [289, 11]]), grass: GRASS_L },
  { side: LEFT, look: ASPH, from: b(19), to: b(175.2), edge: bb([[19, 11], [26, 10], [174, 9.8]]), grass: GRASS_L }, { side: LEFT, look: ASPH, from: b(186.7), to: b(370.4), edge: bb([[187, 9.9], [369, 9.8]]), grass: GRASS_L }, { side: LEFT, look: ASPH, from: b(381.8), to: b(571.9), edge: bb([[382, 9.9], [570, 9.9]]), grass: GRASS_L },
  { side: LEFT, look: ASPH, from: b(583.5), to: b(767), edge: bb([[584, 9.6], [640, 9.4], [648, 9.1], [745, 9.1], [753, 8.8], [767, 8.8]]), grass: GRASS_L }, { side: LEFT, look: ASPH, from: b(780), to: b(915.7), edge: bb([[780, 9.1], [800, 9.1], [806, 9.4], [914, 9.4]]), grass: GRASS_L },
  { side: LEFT, look: ASPH, from: b(927.1), to: b(985), edge: bb([[928, 8.6], [986, 8.5]]), grass: GRASS_L }, { side: LEFT, look: ASPH, from: b(997.9), to: b(1132.5), edge: bb([[997, 8], [1122, 7.9], [1132, 7.9]]), grass: GRASS_L },
  { side: RIGHT, look: ASPH, from: 0.3, to: 74, edge: [[0, 6.8], [6, 6.3], [14, 4.85], [24, 4.75], [28, 5.1], [40, 6.8], [50, 8.2], [54, 10], [74, 10.4]] },
  { side: RIGHT, look: ASPH, from: a(59), to: a(167.7), edge: aa([[59, 9.3], [167, 9.3]]), grass: GRASS_R }, { side: RIGHT, look: ASPH, from: a(180.55), to: a(289), edge: aa([[181, 10.3], [289, 10.4]]), grass: GRASS_R },
  { side: RIGHT, look: ASPH, from: b(5.5), to: b(22), edge: bb([[5, 10.5], [12, 8.3], [22, 8.6]]) }, { side: RIGHT, look: ASPH, from: b(22), to: b(175.3), edge: bb([[22, 8.9], [174, 9]]), grass: GRASS_R }, { side: RIGHT, look: ASPH, from: b(186.7), to: b(370.4), edge: bb([[187, 9.2], [369, 9.2]]), grass: GRASS_R },
  { side: RIGHT, look: ASPH, from: b(381.8), to: b(571.8), edge: bb([[382, 9.2], [396, 9.3], [400, 10.2], [450, 10.2], [456, 9.3], [570, 9.2]]), grass: GRASS_R }, { side: RIGHT, look: ASPH, from: b(662), to: b(697), edge: bb([[662, 9], [697, 9]]), grass: GRASS_R },
  { side: RIGHT, look: ASPH, from: b(846), to: b(862.4), edge: bb([[846, 9.3], [862, 9.3]]), grass: GRASS_R },
  // on the bank before the houses 50–58
  { side: RIGHT, look: ASPH, from: b(697), to: b(767), begin: bb([[697, 5.9], [712, 5.9], [722, 7.2], [732, 8.5], [762, 8.7], [767, 7]]), edge: bb([[697, 9], [712, 8.7], [722, 9.6], [732, 10.6], [762, 10.8], [767, 9.5]]) },
  { side: RIGHT, look: ASPH, from: b(782.6), to: b(846), begin: bb([[782.6, 9.5], [786, 9.4], [790, 9.1], [812, 9], [830, 8.7], [838, 8], [846, 6.8]]), edge: bb([[782.6, 11.1], [790, 11], [812, 11], [830, 10.9], [838, 10.1], [846, 9.3]]) }, { side: RIGHT, look: ASPH, from: b(873.8), to: b(916.3), edge: bb([[874, 9.4], [914, 9.4]]), grass: GRASS_R }, { side: RIGHT, look: ASPH, from: b(927.7), to: b(1001), edge: bb([[928, 9.3], [1001, 9.2]]), grass: GRASS_R },
];
const WALKS_D = [{ side: RIGHT, look: ASPH, from: 50, to: 166, edge: [[50, 6.9], [166, 6.9]] }];
const JT = street(J, { edges: EDGES_J, walks: WALKS_J }), CW = street(C, { edges: EDGES_W }), CE = street(C, { edges: EDGES_E }), DT = street(D, { edges: EDGES_D, walks: WALKS_D });
JT.exact = CW.exact = CE.exact = DT.exact = true;   // the lamps, the poles of the tram and the cars go by its own kerbs (src/world/streets.js), not by half a width along the line

/* The lamps: [s, which way the arm reaches: 1 to +d], each behind the outer kerb. On J first on the right, past Aizpilsētas iela on the left */
const LAMPS_J = [...[62.5, 94, 126, 156, 187, 218, 252.5, 284].map(s => [a(s), RIGHT]), ...[54, 97, 134, 171, 213.5, 248.5, 277, 314, 357, 392.5, 428, 461, 505, 543.5, 588, 625, 663, 699.5, 729, 765, 799, 837.5, 879, 910].map(s => [b(s), RIGHT]), ...[931.4, 975, 1016, 1058, 1110, 1148].map(s => [b(s), LEFT])];
const LAMPS_W = [[37.5, -14.6], 66.5, 99, 137, 177.5, 216, 249.5, 279, 308, 339, 390, 422, 459.5, 487, 514.5, 543.5, 572, 601.5, 629, 660.5, 690.5, 720.5, 747, 797, 832, 865, 897, 930.5, 957, 987, 1010, 1045, 1078, 1114.5, 1146];
const LAMPS_E = [88, 118, 150, 183.5, 216, 249, 280, 322, 348, 381, 418, 458.5, 489.4, 516.7, 545.2, 570.5, 601, 626, 658, 688, 719.5, 747, 769, 796.5, 831, 866.5, 901, 928.5, 956.5, 987.5, 1010, [1047.5, 12.3], [1083, 15.3], [1119.5, 13.8], [1143, 10.6]];   // the last ones behind the track to the depot, [s, d]
const lampsOf = (X, L) => () => L.map(([s, d, g]) => { const [x, z] = X.at(s, d), m = X.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; }), behind = (T, g, s, o = 0.62) => T.kerbAt(g, s) + g * o;
JT.lamps = lampsOf(J, LAMPS_J.map(([s, g]) => [s, behind(JT, g, s), -g])); CW.lamps = lampsOf(C, [[29, 0.4, -1], ...LAMPS_W.map(q => q.length ? [...q, 1] : [q, behind(CW, LEFT, q), 1])]); CE.lamps = lampsOf(C, LAMPS_E.map(q => q.length ? [...q, -1] : [q, behind(CE, RIGHT, q), -1]));

/* The mapped footways. Those beside J give way to the walks of the plan: whole (null), or what is left of them begins at the point
   [axis, s, d] (TAILS). Those along C stay, paved with asphalt as they are (OWN: half their width) */
const FEET = [
  [-27.8, 66.2, 80.7, -49.7], [80.7, -49.7, 211.1, -189.6], [216.6, -195.6, 345.8, -338.8], [352, -345.2, 481.2, -481.3], [481.2, -481.3, 486.7, -486.9], [486.7, -486.9, 582.1, -589], [589.1, -593.8, 631, -638.4], [631, -638.4, 637.6, -645.4], [637.6, -645.4, 731.2, -745.4], [-43.2, 85.4, -153.8, 93.9],
  [93.5, -38.3, 222.6, -177.6], [359.7, -325.3, 229.4, -184.5], [556.7, -539.4, 498, -477], [498, -477, 492, -470.8], [492, -470.8, 422.4, -394.6], [562.2, -545.4, 556.7, -539.4], [593.7, -576.7, 562.2, -545.4], [739.9, -728.1, 601.8, -585.3], [-273.9, 122.1, -161.2, 115], [-32.9, 102.8, -146.1, 112.2], [-286.6, 123.8, -273.9, 122.1],
];
const TAILS = [[93.5, -38.3, 58.6, 169.1, J, b(16), [b(13), 9]]];
const OWN = [[763.5, -795.8, 965.9, -1011.3], [997.3, -1051.8, 1209.4, -1333.7], [1242.6, -1383.7, 1388.5, -1602.8], [816, -799.1, 1005.4, -1000.9], [1010.7, -1006.8, 1244.6, -1322.9], [1250.5, -1331.1, 1316.2, -1427.5], [1323.2, -1437.9, 1462.2, -1653.6], [1316.2, -1427.5, 1323.2, -1437.9], [1419.1, -1636.6, 1388.5, -1602.8],
  [809.4, -791.3, 803.1, -774], [816, -799.1, 809.4, -791.3], [737.1, -754.3, 763.5, -795.8], [731.2, -745.4, 737.1, -754.3], [1005.4, -1000.9, 1010.7, -1006.8], [1244.6, -1322.9, 1250.5, -1331.1], [1209.4, -1333.7, 1211, -1360.5], [1232.3, -1379.8, 1242.6, -1383.7], [826.2, -862.3, 851.7, -837.8],
  [1010.7, -1053.5, 1031.1, -1034.6], [1007.8, -1056.2, 1010.7, -1053.5], [1031.1, -1034.6, 1034.2, -1031.8], [1212.3, -1331.7, 1234.9, -1315.6], [1209.4, -1333.7, 1212.3, -1331.7], [1234.9, -1315.6, 1237.8, -1313.2], [1245.9, -1381.5, 1269.7, -1365.6], [1242.6, -1383.7, 1245.9, -1381.5], [1269.7, -1365.6, 1272.5, -1363.7], [1330.9, -1514.1, 1360.7, -1493.8],
  [989.1, -989.3, 968.9, -1008.4], [991.7, -986.8, 989.1, -989.3], [965.9, -1011.3, 968.9, -1008.4], [1462.2, -1653.6, 1445.9, -1665.1], [993.9, -1049.3, 997.3, -1051.8], [987.1, -1044.5, 993.9, -1049.3], [976, -1036.5, 987.1, -1044.5], [969.3, -1031.7, 976, -1036.5]];
const ASPHALT = '#83847f', near = (x, z) => x > -380 && x < 1500 && z > -1700 && z < 180;
const same = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) ? 1 : e(0, x1, z1) && e(n - 2, x0, z0) ? -1 : 0; };
// a mapped line l (pts: flat x, z pairs) takes its place here; false: it is not laid
function jnWalk(l) {
  const p = l.pts, n = p.length; if (l.cls !== 6 || l.lay !== undefined || !near(p[0], p[1]) || !near(p[n - 2], p[n - 1])) return true;
  if (FEET.some(q => same(p, ...q))) return false;
  if (OWN.some(q => same(p, ...q))) { const s = C.along(p[0], p[1])[0], e = C.along(p[n - 2], p[n - 1])[0]; l.lay = FLAT; l.col = ASPHALT; l.hw = Math.abs(e - s) > 20 ? 1.5 : 1.3; return true; }
  for (const [x0, z0, x1, z1, X, hi, end] of TAILS) {
    const g = same(p, x0, z0, x1, z1); if (!g) continue;
    const Q = []; for (let i = 0; i < n; i += 2) Q.push([p[i], p[i + 1]]); if (g < 0) Q.reverse();
    const k = Q.findIndex(q => X.along(...q)[0] < hi); l.pts = [X.at(...end), ...Q.slice(k)].flat(); return true;
  }
  return true;
}
/* What is paved besides, level with the ground, the carriageways over it: [axis, the points (s, d), half the width, the pattern, the
   colour]: the way of red pavers to the door of the house 7 and the asphalt beside it */
const PATHS = [[J, aa([[62.7, -4.3], [62.7, -13.3]]), 1.3, BRICK, '#a05f4c'], [J, aa([[67.2, -4.3], [67.2, -12.7]]), 3, FLAT, ASPHALT]];
const jnPaths = () => PATHS.map(([X, pts, hw, lay, col]) => ({ cls: 6, pts: X.way(pts).flatMap(([s, d]) => X.at(s, d)), hw, lay, col }));

// the crossings: painted, and the places where the guess of the city would paint one and there is none
const ZEBRAS_J = [a(23), a(63), a(163), a(184.5), ...[20.5, 172, 189, 368, 384, 566.5, 585.5, 910.5, 930, 1017, 1151].map(b)], ZEBRAS_C = [130.5, 335, 397, 743, 803.5, 961];
const CROSSINGS = [...ZEBRAS_J.map(s => [J, s, (JT.kerbAt(LEFT, s) + JT.kerbAt(RIGHT, s)) / 2]), ...ZEBRAS_C.flatMap(s => [CW, CE].map(T => [C, s, (T.kerbAt(LEFT, s) + T.kerbAt(RIGHT, s)) / 2])), ...aa([[51.5, 9.6], [174, -10], [174, 10]]).map(q => [J, ...q]), ...bb([[376, -9], [376, 8.3], [577.5, -11], [577.5, 8.5], [922, 7.5]]).map(q => [J, ...q]),
  [C, 354, -27.2], [C, 379, -25], [C, 361.5, 17.6], [C, 786, -25], [C, 1073.5, -17.5], [C, 1096, -13.8], [C, 1150, 0]].map(([X, s, d]) => [...X.at(s, d), true]).concat([[J, b(1124), 0]].map(([X, s, d]) => [...X.at(s, d), false]));
/* The markings, [axis, the points (s, d), half the width, [dash, gap]]: the broken line in the middle, solid before the crossings; the edge
   of the lane by the depot, the hatched place where the two carriageways join again */
const DASH = [2, 4], HAIR = 0.06, mid = (T, s) => (T.kerbAt(LEFT, s) + T.kerbAt(RIGHT, s)) / 2;
const line = (X, s0, s1, dOf, dash) => { const n = Math.max(1, Math.ceil((s1 - s0) / 12)); return [X, Array.from({ length: n + 1 }, (_, i) => { const s = s0 + (s1 - s0) * i / n; return [s, dOf(s)]; }), HAIR, dash]; };
// the middle of J: between the kerbs, but for the mouths, the bays and the corner
const MID_J = [[0, 0], [a(20), -0.7], [a(64), -0.2], [a(290), -0.1], ...bb([[23, -0.4], [340, -0.4], [560, -0.4], [600, -1.5], [680, -1.5], [745, -0.7], [800, -0.4], [900, 0.1], [1000, 0.1], [1130, 0]])], midJ = s => table(MID_J, s);
const SOLID_J = [[0.5, 8], [17, 25], [33, 51], ...ra([[67, 74], [150, 160.5], [187, 200]]), ...rb([[23.5, 35], [150, 169.5], [191.5, 260], [335, 365.5], [480, 564], [588, 620], [750, 764], [783, 860], [875, 908], [933, 950], [1003, 1014], [1020, 1032]])];
const BROKEN_J = [[8, 17], [25, 33], ...ra([[74, 150], [200, 286]]), ...rb([[35, 150], [260, 335], [387, 480], [620, 750], [950, 1003], [1032, 1128]])];
const midW = s => mid(CW, s), midE = s => mid(CE, s);
// past each crossing of C: solid for 24 m before it, for those who drive up to it
const SOLID_W = [130.5, 335, 397, 743, 803.5, 961].map(s => [s + 3, s === 335 ? 347 : s === 743 ? 756 : s + 27]), SOLID_E = [130.5, 335, 397, 743, 803.5, 961].map(s => [s === 397 ? 376 : s === 803.5 ? 785 : s - 27, s - 3]);
const gaps = (from, to, L, holes) => { const Q = [...L, ...holes].sort((u, v) => u[0] - v[0]), out = []; let s = from; for (const [p, q] of Q) { if (p - s > 4) out.push([s, p]); s = Math.max(s, q); } if (to - s > 4) out.push([s, to]); return out; };
const HOLES = [[127.5, 133.5], [332, 338], [346, 377], [394, 400], [740, 746], [756, 785], [800.5, 806.5], [958, 964]];
const HATCH = Array.from({ length: 12 }, (_, i) => { const t = (i + 0.7) / 12.4, s = 1114 + 34 * t, l = -1.5 + 2.1 * t, r = 5.2 - 4.4 * t; return [C, [[s - 1.2 * (1 - t), l + 0.1], [s + 1.8 * (1 - t) + 0.5, r - 0.1]], 0.16]; });
const STROKES = [...SOLID_J.map(([p, q]) => line(J, p, q, midJ)), ...BROKEN_J.map(([p, q]) => line(J, p, q, midJ, DASH)),
  ...SOLID_W.map(([p, q]) => line(C, p, q, midW)), ...SOLID_E.map(([p, q]) => line(C, p, q, midE)), ...gaps(66, 1062, SOLID_W, HOLES).map(([p, q]) => line(C, p, q, midW, DASH)), ...gaps(72, 1036, SOLID_E, HOLES).map(([p, q]) => line(C, p, q, midE, DASH)),
  [C, [[24, -5.6], [31, -7.3], [40, -8.8], [62, -9.9]], HAIR, DASH], [C, [[41.4, 3.6], [47, -2.4], [53, -7.2], [60, -9.6]], HAIR, [0.5, 0.5]],
  [C, [[1036, 9.1], [1046, 7.1], [1066, 6.6], [1110, 6.4]], HAIR, DASH],
  [C, [[1114, -1.5], [1148, 0.6]], 0.07], [C, [[1114, -1.5], [1114.6, 2], [1113.6, 5.2], [1148, 0.8]], 0.07], ...HATCH];
const jnStrokes = () => STROKES.map(([X, pts, hw, dash]) => ({ p: X.way(pts).flatMap(([s, d]) => X.at(s, d)), hw, dash }));

/* The concrete wall on the right under the houses 46 and 46A: [s, how high its top is over the carriageway, how far off the axis the slope
   behind it reaches that height]; its face is at WALL_D. Over it grass, and a railing of steel tube along the path before the houses (tools/jatnieku-fences.mjs) */
const WALL_D = 4.05, WALL = bb([[589.2, 0.8, 6.3], [592, 1.65, 6.3], [596, 1.85, 6.2], [600, 2, 6], [606, 2.15, 5.7], [612, 2.3, 5.6], [618, 2.4, 5.5], [630, 2.4, 5.4], [642, 2.3, 5.5], [648, 1.9, 5.5], [654, 1.25, 5.6], [658, 0.85, 5.6], [661, 0.55, 5.4]]);

/* The small things, where the photographs and the map features of Mapillary show them (src/landmarks/street-things.js). The signs:
   [axis, s, d, what from the top down, the side of the world their faces look to, degrees from the north]; 1: to those who drive with s
   growing, -1: to those who come the other way */
const turned = (X, s, f) => { if (Math.abs(f) !== 1) return f; const m = X.mid(s); return Math.round((Math.atan2(-m[2] * f, m[3] * f) * 180 / Math.PI + 360) % 360); };
const SIGNS = [...aa([[22.4, -12.6, ['walk', 'nostop'], 135], [23.6, 8.5, 'walk', 91], [26.2, -10.6, 'walk', -1], [38, 9.2, 'nostop', 17], [43.2, 10.4, 'walk', 343], [57.1, -5.4, 'yield', -1], [60.8, 6.6, 'main', 182], [61, 12.3, 'walk', 178], [63, 4.9, 'walk', 1], [65, -5.2, 'walk', -1],
  [161.2, 4.8, ['yield', 'walk'], 1], [165.4, -7.6, 'walk', -1], [169.3, -12.8, ['main', 'walk'], 3], [170.3, 12.5, ['kids', 'walk'], 4], [180.3, 11.2, ['main', 'walk'], 182], [180.2, -12, 'walk', 182], [182.6, 4.9, 'walk', 1], [189, -7.4, ['yield', 'walk'], -1], [213.3, -7.4, 'thirty', -1], [286.5, 4.9, 'yield', 1], [291.8, 13.4, 'kids', 337]]).map(q => [J, ...q]),
  ...bb([[18.6, 5.1, 'walk', 1], [23.4, -5, ['main', 'walk'], -1], [32, 4, 'main', 1], [170.6, 3.9, 'walk', 1], [173.6, -5.4, 'walk', -1], [177.4, -11.7, 'yield', 317], [187.6, 10.6, 'yield', 137], [187.6, 4.2, 'walk', 1], [190.8, -5.2, 'walk', -1], [358.6, 4.2, 'main', 1], [366.4, 4.2, 'walk', 1], [370.4, -5, 'walk', -1], [371.4, 11.4, ['walk', 'thirty'], 325], [372.4, -11.4, 'walk', 317], [383.6, 12.8, ['yield', 'walk'], 134],
    [382.4, 4.2, 'walk', 1], [386.4, -5, 'walk', -1], [395.1, -4.9, 'main', -1], [564.4, 4.2, 'walk', 1], [569.2, -5.4, 'walk', -1], [571.8, -11.6, ['yield', 'walk'], 319], [583.6, 3.5, 'walk', 1], [584.1, 9, 'stop', 158], [588, -6.2, 'walk', -1], [687, -9, 'no', 137], [778.3, 10.6, 'yield', 141],
    [908, 4.5, 'walk', 1], [912.8, -4.1, 'walk', -1], [915.8, 11.2, 'walk', 136], [918, -9.6, 'yield', 324], [928.8, 12.6, ['yield', 'walk'], 145], [927.6, 4.5, 'walk', 1], [932.6, -4, 'walk', -1], [936, 4.6, ['kids', 'thirty'], 1], [1005.4, -7.6, 'nostop', -1], [1010.8, -4.2, 'main', -1], [1014.6, 4.2, 'walk', 1], [1019.6, 4.2, 'nostop', 1], [1019.8, -3.9, 'walk', -1], [1050.1, -4.1, ['kids', 'thirty'], -1],
    [1135.2, -11.6, 'yield', 323], [1148.4, 4.2, ['main', 'walk'], 1]]).map(q => [J, ...q]),
  ...[[2.2, -6.2, 'walk', -1], [9.9, 8.6, 'ring', 1], [20.4, 0, 'keep', 1], [38.5, 3.2, 'no', -1], [57.3, 2.1, 'no', 1], [57.4, -2.6, 'keep', -1], [64.7, -15.7, 'main', -1], [68.9, 21.4, 'no', 298], [79.4, 16.9, ['yield', 'one'], 200], [84, -15.1, 'one', -1],
    ...ZEBRAS_C.flatMap(s => [[s + 2.8, CW.kerbAt(LEFT, s + 2.8) - 0.65, 'walk', -1], [s + 2.8, CW.kerbAt(RIGHT, s + 2.8) + 0.5, 'walk', -1], [s - 2.8, CE.kerbAt(RIGHT, s - 2.8) + 0.65, 'walk', 1], [s - 2.8, CE.kerbAt(LEFT, s - 2.8) - 0.5, 'walk', 1]]),
    [176.1, -13, 'one', -1], [180, 18.7, 'yield', 135], [344.2, -18.8, 'yield', 350], [349, 4.8, 'no', -1], [348.6, -3.4, 'keep', -1], [350.8, 16.4, 'main', 1], [360, -20.9, 'no', 153], [367.3, 19.6, 'yield', 129], [366.2, 15.2, 'nostop', 308], [370, -18.6, 'keep', 150], [375.6, -5.2, 'no', 1], [376, 3.2, 'keep', 1], [390.4, -16.2, 'main', -1], [455, 14.4, 'yield', 140],
    [588.4, 16.8, 'yield', 135], [720.4, 17.6, 'main', 1], [758, 6, 'no', -1], [757.8, -3.1, 'keep', -1], [761.4, -18.6, 'yield', 345], [768.8, -14.6, 'no', 155], [773.6, -13.9, 'keep', 155], [784, -2.9, 'no', 1], [784.2, 5.9, 'keep', 1], [798.4, -13.6, 'main', -1], [894.6, 18.6, ['yield', 'one'], 140], [975, 16.3, 'one', 1], [1020.5, 15.3, 'one', 1], [1056.9, -14.5, 'one', -1],
    [1064.6, -15.4, ['yield', 'one'], 350], [1079.8, -15.6, 'walk', 10], [1085.6, -18.4, ['yield', 'walk'], 350], [1096.6, -1.4, 'keep', 1], [1096.2, 1.4, 'no', -1], [1110, -15.2, 'nostop', -1], [1137.3, -6.5, 'main', -1], [1147.2, 10.1, 'walk', 1]].map(q => [C, ...q])].map(([X, s, d, what, f]) => [X, s, d, what, turned(X, s, f)]);
const BINS = [[J, a(64.3), 5], [J, a(112.2), 5.3], [J, a(288.4), 9.6], [J, b(249.9), -6], [J, b(341.8), 8.5], [J, b(463.3), 5], [J, b(584.9), -8.9], [J, b(1016), -4.4], [J, b(1114.9), -4.6], [J, b(1147.9), -6.9], [C, 99.3, -15.2], [C, 109.2, -15.6], [C, 340.3, -14.6], [C, 395, -17.2], [C, 440.6, -17.2], [C, 730.8, 16.5], [C, 723.6, -14.9], [C, 839.4, 16.9], [C, 991.7, -3.3]];
const CABINETS = [...aa([[68.2, 9.5, 0.4, 1.3], [79.4, 9.4, 0.7, 1.4], [130.2, 9.5, 0.4, 1.2], [194.2, -7.4, 0.35, 1.2], [255.3, -11.3, 0.4, 1.3]]), ...bb([[33, -10.4, 0.4, 1.3], [44.4, 9.5, 0.4, 1.3], [62.1, 9.6, 0.4, 1.4], [100.2, 9.6, 0.4, 1.3], [129.4, -9.6, 0.4, 1.2], [136.1, 9.6, 0.4, 1.3], [162.5, -9.7, 0.4, 1.3], [168.2, 9.6, 0.4, 1.3], [233.8, -9.7, 0.4, 1.3], [242.8, 9.7, 0.4, 1.3], [270.5, 9.7, 0.4, 1.3], [274.9, -9.8, 0.4, 1.3], [281.4, -9.8, 0.4, 1.2],
  [325.2, 9.7, 0.4, 1.3], [350.3, 9.7, 0.4, 1.3], [358.8, -9.7, 0.4, 1.3], [366.6, -9.7, 0.4, 1.4], [407.1, -9.8, 0.4, 1.3], [437.3, -9.9, 0.4, 1.4], [466.1, -9.9, 0.4, 1.3], [497.6, 9.7, 0.4, 1.3], [523.7, 9.8, 0.4, 1.3], [550.7, -9.9, 0.4, 1.3], [559.5, 9.8, 0.4, 1.3], [587, -9.4, 0.45, 1.6], [633.5, -9.4, 0.4, 1.4], [684.2, -9.3, 0.4, 1.3], [706.8, 9.6, 0.4, 1.4], [748.6, -9.3, 0.4, 1.3], [782.4, -8.9, 0.4, 1.4], [798.5, -9.3, 0.4, 1.3],
  [837.4, -9.6, 0.4, 1.3], [849.4, -9.7, 0.4, 1.3], [886, -9.9, 0.4, 1.3], [902, -9.9, 0.4, 1.3], [909.7, 6.4, 0.35, 1.3], [939.2, 10.3, 0.4, 1.3], [1143.6, -6.6, 0.4, 1.3]])].map(q => [J, ...q]).concat([[29.9, 2.2, 0.35, 1.3], [39.2, -15.2, 0.35, 1.2], [158.5, -20.2, 0.4, 1.4], [340.9, -14.9, 0.45, 1.7], [351.8, 16, 0.35, 1.2], [459.9, 14.4, 0.35, 1.2], [461, -16.3, 0.4, 1.4], [748.2, -13.9, 0.4, 1.3], [750.2, 17, 0.35, 1.2], [1008.6, 15.7, 0.4, 1.5], [1114.6, -10.4, 0.35, 1.2], [1144.4, -6.7, 0.35, 1.2]].map(q => [C, ...q]));
const BENCHES = [[J, b(257.7), -6.9, 1], [J, b(338.4), 8.4, -1], [C, 416.3, 14.6, -1]];   // [axis, s, d, which way one looks from it: 1 to +d]
/* The platforms of the trams among the two carriageways, along the kerb of one of them: [from s, to s, how wide, whose kerb: LEFT the western
   one's, RIGHT the eastern one's]. A railing of steel tube stands between the platform and the road. platformAt(g): places on one, how far
   along the axis and how far off that kerb, + to the right as everywhere */
const PLATFORMS = [[134, 167, 2.8, LEFT], [299, 333, 2.4, RIGHT], [399.8, 433, 2.5, LEFT], [707, 740, 2.3, RIGHT], [806.2, 839, 2.9, LEFT], [921, 958, 1.9, RIGHT], [963.8, 992, 2.8, LEFT]], RAIL_H = 1;
const platformAt = g => ({ at: (s, d) => C.at(s, (g < 0 ? CW.kerbAt(RIGHT, s) : CE.kerbAt(LEFT, s)) + d) });
const platformRails = () => PLATFORMS.map(([s0, s1, , g]) => [platformAt(g), s0 + 0.8, s1 - 0.8, -0.25 * g]);
/* Where the stops are, in place of what the rule of src/transit/stops.js gives: the stop of the feed (x, z), its shelters, or the pole alone */
const STOPS = [{ stop: [175.9, -124.3], pole: J.at(b(345.2), 8.2) }, { stop: [158.2, -128], pole: J.at(b(250.3), -7.6) }, { stop: [832.5, -864.4], at: [C.at(112, -17)] }, { stop: [1020.9, -1070.3], at: [C.at(437.5, -18)] }, { stop: [1209.2, -1333.7], at: [C.at(727, -15)] }, { stop: [1268.5, -1359.6], pole: C.at(827.7, 16.7) },
  { stop: [841.9, -860.7], at: [C.at(144.5, -2.9)] }, { stop: [1022.9, -1051.7], at: [C.at(409, -6)] }, { stop: [1255, -1370.8], at: [C.at(817, -2.8)] }, { stop: [1341.4, -1504.3], at: [C.at(972, -3.3)] }, { stop: [976.1, -994.2], pole: C.at(326, 6.2) }, { stop: [1220.7, -1318.8], pole: C.at(733, 5) }, { stop: [1336.2, -1485.8], pole: C.at(951, 5) }];

/* The trees set by hand: [axis, s, d, the radius of the crown, height]; the others stand where the lidar saw them. BARE: where it took a lamp or a sign for one */
const TREES = [];
const JN_TREES = TREES.map(([X, s, d, r, h]) => [...X.at(s, d), 1, r, h]), JN_BARE = [[C, 178.7, -13.5], [C, 602.3, -14], [C, 690.7, -13.9]].map(([X, s, d]) => X.at(s, d));

// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const jnSolids = () => [...CABINETS.map(([X, s, d, w, h]) => [X, s, d, w, 0.24, h]), ...BINS.map(([X, s, d]) => [X, s, d, 0.05, 0.26, 0.63]), ...BENCHES.map(([X, s, d]) => [X, s, d, 0.9, 0.25, 0.45])]
  .map(([X, s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...X.at(s - k, d), ...X.at(s + k, d), half, h]; })
  .concat(platformRails().flatMap(([X, s0, s1, d]) => { const n = Math.ceil((s1 - s0) / 9); return Array.from({ length: n }, (_, i) => [...X.at(s0 + (s1 - s0) * i / n, d), ...X.at(s0 + (s1 - s0) * (i + 1) / n, d), 0.05, RAIL_H]); }),
    WALL.slice(1).map(([s1, , e1], i) => { const [s0, , e0] = WALL[i], e = (e0 + e1) / 2, d = (WALL_D + e) / 2; return [...J.at(s0, d), ...J.at(s1, d), (e - WALL_D) / 2, 0.9]; }));   // the wall with the strip of grass on it
// the lamps of the streets that cross it do not stand on its carriageway
const jnNoLamp = (x, z) => near(x, z) && [[J, JT, 1, J.length], [C, CW, 0, 1150], [C, CE, 0, 1150]].some(([X, T, p, q]) => { const [s, d] = X.along(x, z); return s > p && s < q && d > T.kerbAt(LEFT, s) - 0.4 && d < T.kerbAt(RIGHT, s) + 0.4; });

export { A0, B0, BENCHES, BINS, C, CABINETS, CE, CROSSINGS, CW, D, DT, EDGES_D, EDGES_E, EDGES_J, EDGES_W, FEET, J, JN_BARE, JN_TREES, JT, LAMPS_E, LAMPS_J, LAMPS_W, LEFT, OWN, PATHS, PLATFORMS, RAIL_H, RIGHT, SIGNS, STOPS, STROKES, TAILS, TREES, WALKS_D, WALKS_J, WALL, WALL_D, jnNoLamp, jnPaths, jnSolids, jnStrokes, jnWalk, platformAt, platformRails };

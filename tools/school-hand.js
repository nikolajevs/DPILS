/* The fences of the school grounds set by hand after the generator (tools/school-fences.js calls it last; alone:
   node tools/school-hand.js yards.js). Parādes iela 7 and 5 (Mapillary, May 2020: 1656587467866550, 511948379980613,
   484687759458453, 295307322227423): the school has bars between concrete posts at the corner of the drive only; along
   the walk of Parādes iela stand low frames of grey steel tube, along Muzeja iela nothing. Round the kindergarten: mesh in
   green frames between white concrete posts on a low plinth, a gate to Parādes iela.
   Valkas iela (Mapillary 2020–2024, the orthophoto of LGIA; the places are at(s, d) of src/landmarks/valkas-street.mjs): the low
   frames of tube between the walk of the school 4 and the road, the clipped hedges between the wide road and its walks from
   18. novembra iela to Lielā Dārza iela, and the wall of the works before the railway, of sand-lime brick and not of panels. */
'use strict';
const near = (p, x, z) => Math.abs(p[0] - x) < 0.6 && Math.abs(p[1] - z) < 0.6;
const GREY = '#a3a8aa', DARK = '#33393a', GREEN = '#2f5d3a';
const WHITE_POST = ['plaster', '#e4e1d8', 0.09], GREY_POST = ['plaster', '#a29f98', 0.1], FOOT = [0.16, 'plaster', '#8d8a83'];
// the runs of the generator that go, by their first point; the gates that go, by their place
const OUT = [[-1717.9, 1299], [-1723.1, 1301.9], [-1790.5, 1339.9], [-1810.8, 1329.7], [-1818.5, 1319.3], [-1857.1, 1300.9]];
const OUT_GATES = [[-1788.7, 1338.9], [-1809.4, 1332.9], [-1816.6, 1322.3], [-1844.9, 1277]];
const RUNS = [
  ['bars', 1.5, [-1717.9, 1299, -1701.7, 1289.9, -1705.9, 1282.6], DARK, GREY_POST, FOOT],
  ['bars', 1.2, [-1705.9, 1282.6, -1730.6, 1239.5, -1734.9, 1222, -1724.3, 1215.9, -1733.7, 1199.7, -1745.3, 1206.4, -1747.1, 1203.3], DARK],
  ['frame', 0.7, [-1722.1, 1303.4, -1760, 1326.3, -1783.3, 1340.4], GREY], ['frame', 0.7, [-1752, 1326.6, -1757.8, 1330, -1778.2, 1342.1], GREY], ['frame', 0.7, [-1783.5, 1345.2, -1798.1, 1353.8], GREY],
  ['mesh', 1.55, [-1857.1, 1300.9, -1850.5, 1297, -1813.3, 1357.1, -1880.7, 1396.9], GREEN, WHITE_POST, FOOT],
  ['mesh', 1.55, [-1884.6, 1399.2, -1903, 1410.1, -1938.7, 1349.7], GREEN, WHITE_POST, FOOT],
];
const VALKAS = [[927.1, -71, 944.6, -55.1], [950.1, -50.3, 968.2, -33, 974.7, -26.8], [977.6, -24.1, 997.4, -4], [1017.2, 15.6, 1035.1, 33, 1053.1, 50.4, 1056.7, 53.9],
  [1062.4, 59.4, 1078.4, 74.6], [1084.2, 80.1, 1102.2, 97.3, 1118.9, 113.2]].map(p => ['frame', 0.7, p, GREY]);
RUNS.push(...VALKAS);
/* Krišjāņa Valdemāra iela (Mapillary, May 2020; at(s, d) of src/landmarks/valdemara-street.mjs): the grey sheets with a gate between the
   houses 14 and 16, low railings between piers of brick round the kindergarten by Stacijas iela */
const BRICK = ['brick', '#b07a5c', 0.2];
RUNS.push(['sheet', 2.3, [-1264.2, 1676.9, -1250.9, 1669.2], '#7f8790'], ['bars', 1.1, [-518.7, 1208.1, -609.6, 1261.3, -613.7, 1261, -630.4, 1232.8], '#4d6b52', BRICK],
  ['bars', 1.1, [-631.2, 1231.6, -646, 1206.6, -562.6, 1153.4, -550.4, 1168.6], '#4d6b52', BRICK],
  ['bars', 1.1, [-547.6, 1172.2, -518.7, 1208.1], '#4d6b52', BRICK]);
// the fences of the works: gone (a boundary of the map along the front of the shops at Valkas iela 1), and of another make, by their first point
const OUT_WORKS = [[1309.4, 302.4]], WORKS = [[1581.6, 595.1], [1566.1, 571.8]], LIME = ['block', 2.6, '#cfc8b8', ['block', '#c6bfae', 0.26]];
const GATES = [[-1882.65, 1398.05, -0.861, 0.509, 3.9, 0, GREEN, 1.55]];
/* the clipped hedge behind the fence of the kindergarten; the bed of junipers and barberries under the flagpoles of the
   school and the shrubs at the edge of its square (src/landmarks/parades-street.mjs) */
const HEDGES = [['clip', 1.1, [-1814.9, 1357, -1880, 1395.4], 0.7], ['clip', 1.1, [-1886.3, 1399.1, -1902, 1408.4], 0.7],
  ['free', 0.6, [-1814.6, 1324.8, -1808.6, 1334.3], 1.7], ['free', 0.9, [-1805.6, 1335.6, -1800.4, 1337.2, -1795.5, 1334.2], 1.3]];
HEDGES.push(...[[1147, 165.4, 1166.4, 181.9, 1174.3, 188], [1179.1, 191.6, 1198.9, 206.8, 1202.9, 209.9], [1212.3, 217.4, 1232.1, 232.5, 1252, 247.7], [1254.4, 249.5, 1261.3, 255.1], [1270.6, 262.6, 1284.7, 273.8],
  [1304.4, 289.5, 1309.1, 293.1], [1316.2, 298.6, 1328.9, 308.4], [1352.6, 326.7, 1367.7, 338.4],   // on the side of the shops
  [1230.9, 214.5, 1250.7, 229.6, 1260.3, 236.9], [1267.5, 242.6, 1280, 252.5], [1282.3, 254.4, 1294, 263.8]].map(p => ['clip', 0.9, p, 0.8]));   // before the stalls of the market
HEDGES.push(['free', 1.9, [-529.6, 1230.1, -519.5, 1223.6, -512, 1218.8], 1.1]);   // Krišjāņa Valdemāra iela by Stacijas iela
// safe to call again: what it put there before goes first
function byHand(Y) {
  const ours = ([, , p]) => RUNS.concat(HEDGES).some(([, , q]) => near(p, q[0], q[1]));
  if (Y.hedges) Y.hedges = Y.hedges.filter(e => !ours(e)).concat(HEDGES);
  Y.schoolWorks = Y.schoolWorks.filter(e => !ours(e) && !OUT.some(([x, z]) => near(e[2], x, z))).concat(RUNS);
  if (Y.works) Y.works = Y.works.filter(e => !OUT_WORKS.some(([x, z]) => near(e[2], x, z))).map(e => WORKS.some(([x, z]) => near(e[2], x, z)) ? [LIME[0], LIME[1], e[2], LIME[2], LIME[3]] : e);
  Y.schoolGates = Y.schoolGates.filter(g => !OUT_GATES.concat(GATES).some(([x, z]) => near(g, x, z))).concat(GATES);
}
module.exports = { byHand };
if (require.main === module) {
  const fs = require('fs'), f = process.argv[2], s = fs.readFileSync(f, 'utf8'), a = s.indexOf('{'), b = s.lastIndexOf('}') + 1, Y = JSON.parse(s.slice(a, b));
  byHand(Y); fs.writeFileSync(f, s.slice(0, a) + JSON.stringify(Y) + s.slice(b));
}

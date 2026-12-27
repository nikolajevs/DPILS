/* The fences of the school grounds set by hand after the generator (tools/school-fences.js calls it last; alone:
   node tools/school-hand.js yards.js). Parādes iela 7 and 5 (Mapillary, May 2020: 1656587467866550, 511948379980613,
   484687759458453, 295307322227423): the school has bars between concrete posts at the corner of the drive only; along
   the walk of Parādes iela stand low frames of grey steel tube, along Muzeja iela nothing. Round the kindergarten: mesh in
   green frames between white concrete posts on a low plinth, a gate to Parādes iela. */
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
const GATES = [[-1882.65, 1398.05, -0.861, 0.509, 3.9, 0, GREEN, 1.55]];
/* the clipped hedge behind the fence of the kindergarten; the bed of junipers and barberries under the flagpoles of the
   school and the shrubs at the edge of its square (src/landmarks/parades-street.mjs) */
const HEDGES = [['clip', 1.1, [-1814.9, 1357, -1880, 1395.4], 0.7], ['clip', 1.1, [-1886.3, 1399.1, -1902, 1408.4], 0.7],
  ['free', 0.6, [-1814.6, 1324.8, -1808.6, 1334.3], 1.7], ['free', 0.9, [-1805.6, 1335.6, -1800.4, 1337.2, -1795.5, 1334.2], 1.3]];
// safe to call again: what it put there before goes first
function byHand(Y) {
  const ours = ([, , p]) => RUNS.concat(HEDGES).some(([, , q]) => near(p, q[0], q[1]));
  if (Y.hedges) Y.hedges = Y.hedges.filter(e => !ours(e)).concat(HEDGES);
  Y.schoolWorks = Y.schoolWorks.filter(e => !ours(e) && !OUT.some(([x, z]) => near(e[2], x, z))).concat(RUNS);
  Y.schoolGates = Y.schoolGates.filter(g => !OUT_GATES.concat(GATES).some(([x, z]) => near(g, x, z))).concat(GATES);
}
module.exports = { byHand };
if (require.main === module) {
  const fs = require('fs'), f = process.argv[2], s = fs.readFileSync(f, 'utf8'), a = s.indexOf('{'), b = s.lastIndexOf('}') + 1, Y = JSON.parse(s.slice(a, b));
  byHand(Y); fs.writeFileSync(f, s.slice(0, a) + JSON.stringify(Y) + s.slice(b));
}

/* The fences of the school grounds set by hand after the generator (tools/school-fences.js calls it last; alone:
   node tools/school-hand.js yards.js). Parādes iela 7 and 5 (Mapillary, May 2020: 1656587467866550, 511948379980613,
   484687759458453, 295307322227423): the school has bars between concrete posts at the corner of the drive only; along
   the walk of Parādes iela stand low frames of grey steel tube, along Muzeja iela nothing. Round the kindergarten: mesh in
   green frames between white concrete posts on a low plinth, a gate to Parādes iela.
   Valkas iela (Mapillary 2020–2024, the orthophoto of LGIA; the places are at(s, d) of src/landmarks/valkas-street.mjs): the low
   frames of tube between the walk of the school 4 and the road, the clipped hedges between the wide road and its walks from
   18. novembra iela to Lielā Dārza iela, and the wall of the works before the railway, of sand-lime brick and not of panels.
   Imantas iela (Mapillary 2019–2021): the railing of low steel frames in the grass between its carriageways, the fences of the
   gardens on the north side, the low walls of the lawns.
   Kandavas iela (Mapillary 2019–2025, the orthophoto of LGIA; at(s, d) of src/landmarks/kandavas-street.mjs): the low frames of tube
   between its carriageways, by the roundabout and before the school 17, whose bars stand on the side of the yard only; the wall of
   rubble along the lawns of the boulevard, the red pickets round the terrace of the grill 4K. */
'use strict';
const near = (p, x, z) => Math.abs(p[0] - x) < 0.6 && Math.abs(p[1] - z) < 0.6;
const GREY = '#a3a8aa', DARK = '#33393a', GREEN = '#2f5d3a';
const WHITE_POST = ['plaster', '#e4e1d8', 0.09], GREY_POST = ['plaster', '#a29f98', 0.1], FOOT = [0.16, 'plaster', '#8d8a83'];
// the runs of the generator that go, by their first point; the gates that go, by their place
const OUT = [[-1717.9, 1299], [-1723.1, 1301.9], [-1790.5, 1339.9], [-1810.8, 1329.7], [-1818.5, 1319.3], [-1857.1, 1300.9], [-1417.9, 830], [-1474.8, 887.1]];
const OUT_GATES = [[-1788.7, 1338.9], [-1809.4, 1332.9], [-1816.6, 1322.3], [-1844.9, 1277], [-1474.1, 887.3]];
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
// Imantas iela (at(s, d) of src/landmarks/imantas-street.mjs)
const TAN_PIER = ['block', '#b59a6c', 0.2], CREAM_PIER = ['block', '#c9bb98', 0.2];
RUNS.push(...[[-1505.7, 1689.9, -1480.1, 1674.6], [-1462.5, 1664, -1401.1, 1627.4, -1386.2, 1618.2], [-1352.1, 1597.2, -1260.6, 1541.9], [-1237.5, 1527.9, -1149.3, 1475.1], [-1125.3, 1460.6, -1038.8, 1408.1],
  [-1014.7, 1393.5, -934.4, 1344.9]].map(p => ['frame', 0.75, p, GREY]),
  ...[[-1354, 1585.3, -1342.5, 1578.4], [-1338.4, 1575.9, -1331.4, 1571.6]].map(p => ['bars', 1.5, p, '#7f878a', TAN_PIER, [0.6, 'block', '#b59a6c']]),   // before Vienības iela 18
  ...[[-1123, 1445.9, -1110.5, 1438.3], [-1106.2, 1435.7, -1096.7, 1429.9]].map(p => ['bars', 1.5, p, DARK, CREAM_PIER, [0.6, 'plaster', '#98948a']]),   // between Cietokšņa iela 28 and Imantas iela 45
  ['bars', 1.4, [-1575.1, 1715.1, -1564.4, 1708.7], DARK],   // of wrought iron, at Daugavas iela
  ['stone', 0.55, [-1102.1, 1462.7, -1053.8, 1433.4], '#9a9284'], ['plaster', 0.6, [-1068.5, 1412.8, -1059.1, 1407.1], '#a8a296'],   // the low walls of the lawns before 44 and beside 47
  ['chain', 1.1, [-1547.2, 1700.4, -1517.5, 1682.8], '#6f6152', GREY_POST]);
/* Krišjāņa Valdemāra iela (Mapillary, May 2020; at(s, d) of src/landmarks/valdemara-street.mjs): the grey sheets with a gate between the
   houses 14 and 16, low railings between piers of brick round the kindergarten by Stacijas iela */
const BRICK = ['brick', '#b07a5c', 0.2];
RUNS.push(['sheet', 2.3, [-1264.2, 1676.9, -1250.9, 1669.2], '#7f8790'], ['bars', 1.1, [-518.7, 1208.1, -609.6, 1261.3, -613.7, 1261, -630.4, 1232.8], '#4d6b52', BRICK],
  ['bars', 1.1, [-631.2, 1231.6, -646, 1206.6, -562.6, 1153.4, -550.4, 1168.6], '#4d6b52', BRICK],
  ['bars', 1.1, [-547.6, 1172.2, -518.7, 1208.1], '#4d6b52', BRICK]);
// Kandavas iela
RUNS.push(...[[-1464.5, 900.1, -1451.5, 890.7, -1385.5, 852.9, -1304, 806.1], [-1298.8, 803.1, -1288, 796.9], [-1293.1, 810.2, -1280.5, 802.9, -1275.3, 802.9, -1266.7, 800.8], [-1230.9, 770, -1214.6, 760.2],
  [-1448.6, 871.7, -1407.8, 848.3], [-1400, 843.8, -1365.3, 823.9], [-1680.2, 1014.2, -1656.4, 1000.5], [-1487.8, 864.6, -1514.1, 819.8]].map(p => ['frame', 0.9, p, GREY]),
  ['bars', 1.2, [-1418.1, 830.4, -1415.1, 835.6, -1409.8, 846.8], DARK], ['bars', 1.2, [-1515.7, 817.3, -1468.1, 792.8, -1492.8, 752.8, -1449.6, 771.8], DARK],   // the yard of the school 17
  ...[[-1646.9, 988, -1642, 985.1], [-1639.5, 983.7, -1619.8, 972.3], [-1616.6, 970.5, -1591.9, 956.2]].map(p => ['stone', 0.75, p, '#a59c8c']),
  ['pickets', 1.1, [-1619.8, 1019.9, -1622.5, 1015.2, -1613, 1009.7, -1610.3, 1014.4], '#b03a2e']);
/* Lāčplēša iela (Mapillary 2019–2024; at(s, d) of src/landmarks/lacplesa-street.mjs): the wall of blocks with its railing round the
   bus station, plain walls and boards between the houses, low parapets with a railing before the houses that stand back beyond Alejas iela */
const PARA = '#aaa396', PARAPET = [DARK, ['plaster', PARA, 0.2], [0.95, 'plaster', PARA]];
RUNS.push(['bars', 2.2, [-1628.4, 1645.2, -1565.1, 1607], DARK, ['block', '#9b978e', 0.22], [1.4, 'block', '#9b978e']],
  ['plaster', 3, [-1395.4, 1500.9, -1380.9, 1492], '#c9b58f'], ['plaster', 2.6, [-1338.7, 1466.3, -1320.7, 1455.3], '#b9b2a4'],
  ['block', 1.9, [-1178.4, 1352.5, -1163.4, 1343.5], '#c4b48c'],
  ['bars', 1.6, [-840.8, 1162.3, -789.9, 1132.3, -781.2, 1140.2], ...PARAPET], ['bars', 1.6, [-749.4, 1107.4, -699.2, 1076.4], ...PARAPET],
  ['panel', 2.2, [-761.5, 1115.5, -755.5, 1111.8]], ['sheet', 2.1, [-755.5, 1111.8, -750.5, 1108.6], '#6a4a3a'],
  ['bars', 1.9, [-786.6, 1117.4, -777.3, 1111.7], '#5a3f33'], ['bars', 1.9, [-775.8, 1110.8, -763.3, 1103.1], '#5a3f33'],
  ['mesh', 1.6, [-760.1, 1100.7, -706.4, 1067.6], '#7a5a46', GREY_POST]);
/* Cietokšņa iela (Mapillary 2020–2022; at(s, d) of src/landmarks/cietoksna-street.mjs): pickets between piers of brick by Raiņa iela, the low
   walls of rubble before the houses that stand back, the low wall with bars by the gymnasium; past Parādes iela the frames of tube between
   the track and the shops, past Kandavas iela the railings along the track, the walls that hold the lawns by the walk on the other side;
   frames beside the footway before and behind the bridge */
RUNS.push(['pickets', 1.5, [-1037.6, 1649.6, -1045.7, 1636.4], '#6b5a49', BRICK], ['stone', 0.9, [-1036.1, 1622.2, -1058.7, 1585.6], '#9a9284'], ['stone', 0.5, [-1110.5, 1528.5, -1123.5, 1507.8], '#9a9284'], ['stone', 0.5, [-1153.9, 1427.2, -1166.1, 1407.1], '#a39b8c'],
  ...[[-1205.2, 1342.6, -1208.3, 1337.4], [-1210.6, 1333.6, -1215.9, 1324.7]].map(p => ['bars', 1.8, p, DARK, CREAM_PIER, [0.7, 'plaster', '#cfc6b0']]),
  ...[[-1399.9, 1022.3, -1406.5, 1011.1], [-1481.4, 884.6, -1490.9, 870, -1502.7, 849, -1514.4, 828], [-1525.4, 808.5, -1545.5, 773.9, -1560.9, 748.1], [-1603.6, 675, -1616.6, 651.9], [-1633.8, 651.4, -1637, 640, -1639.4, 633.4, -1642.3, 628.7]].map(p => ['bars', 1.1, p, '#2f4143']),
  ...[[-1409.1, 1006.8, -1457.4, 925], [-1909.9, 472, -1923.7, 467.5, -1950.7, 463.9], [-1967.7, 462.3, -2007.4, 456.5]].map(p => ['frame', 0.9, p, GREY]),
  ['plaster', 0.45, [-1583.9, 738.7, -1588.6, 728.7, -1597.6, 711.7], '#8f8c86'], ['block', 0.95, [-1607.1, 694.1, -1613.1, 683.7, -1620.3, 671.7], '#918c82']);
/* Viestura iela (Mapillary 2019–2025; FRAMES and TUBES of src/landmarks/viestura-street.mjs): the low frames along the strip between its
   carriageways and at the walks; the wall of the Central Park, of blocks with a grille between its piers; the fence before the Palace of
   Culture at Raiņa iela */
const STONE = '#cdbfa4';
RUNS.push(...[[-872.3, 1415.7, -878.1, 1406.3, -893.1, 1380.3, -909.8, 1350.7], [-928.1, 1321.8, -937, 1307.8, -944.7, 1295, -949.9, 1286.4, -954.7, 1277.6, -962.6, 1264.8, -971.5, 1250.3], [-983.1, 1229.4, -1023.2, 1161.3], [-738.9, 1661.9, -741.1, 1655.1, -757.2, 1627.4], [-813, 1510.7, -847.3, 1455.5], [-849.9, 1451.2, -858.9, 1436.8], [-807.7, 1502.7, -850.3, 1433.9], [-759.2, 1584.4, -795.5, 1525.8]].map(p => ['frame', 0.9, p, GREY]),
  ...[[-887, 1332.5, -901.5, 1341.8, -857.2, 1417.2, -853.9, 1415.4], [-782.9, 1496.6, -802.2, 1508.3, -852, 1425.1, -849.4, 1423.6]].map(p => ['bars', 1.65, p, DARK, ['block', STONE, 0.3], [1.05, 'block', STONE]]),
  ['bars', 1.3, [-784.2, 1535.8, -794.7, 1518.8, -785.3, 1512.4], DARK, ['plaster', '#d9cfb4', 0.18], [0.5, 'plaster', '#8fa3b3']]);
/* Vienības iela (Mapillary 2020–2021; at(s, d) of src/landmarks/vienibas-street.mjs): the railing between the carriageway and the platform of
   the tram before the university, the frames of tube at the crossings of Imantas iela and before the two roundabouts */
RUNS.push(['bars', 1.1, [-1430.2, 1500.9, -1442.2, 1480.7, -1460.1, 1450.6, -1472.1, 1430.3], DARK],
  ...[[-1373.9, 1621.4, -1372, 1621, -1370.5, 1621.5], [-1381.1, 1604.4, -1381.6, 1605.9, -1382.6, 1607.1], [-1672.1, 1083.7, -1677.7, 1074.2, -1681.3, 1067.1, -1683.7, 1059.7], [-1841.6, 555, -1838.8, 547.5, -1836.7, 541.3]].map(p => ['frame', 0.9, p, GREY]));
/* Sporta iela (Mapillary 2020–2024; at(s, d) of src/landmarks/sporta-street.mjs): the frames of tube between the walk and the kerb on both
   sides of the crossing by Cietokšņa iela, round the corner of the lawn before Kandavas iela 19 and before the roundabout; the wire fence
   of the sports ground of the school; the clipped hedge round that lawn */
RUNS.push(...[[-1632.3, 600.9, -1622.1, 605.3], [-1617, 607.6, -1591, 618.9, -1579.6, 623.9], [-1336, 743.3, -1341.2, 741.2, -1344.2, 748.3], [-1297.6, 759.6, -1294.7, 760.8]].map(p => ['frame', 0.9, p, GREY]),
  ['mesh', 1.7, [-1465, 698.4, -1432.4, 712.9, -1359.8, 744.4, -1352, 747.7, -1356.8, 759.3], '#8d9290', GREY_POST]);
// Smilšu iela: the fences between its houses and its railings (tools/smilsu-fences.mjs); the hedge before the filling station is below
RUNS.push(...require('./smilsu-fences.mjs').smFences());
// Jātnieku iela: the fences between its houses, the wall and the railing at its bend, the railing over the concrete wall (tools/jatnieku-fences.mjs)
RUNS.push(...require('./jatnieku-fences.mjs').jnFences());
// Kauņas iela: the fences between its houses and the hedge past Strādnieku iela (tools/kaunas-fences.mjs)
const { kuFences, kuHedges } = require('./kaunas-fences.mjs');
RUNS.push(...kuFences());
// Varšavas iela: its fences, railings and hedge (tools/varsavas-fences.mjs), and the fences of the works along the boundaries of the map that go for them
const { VA_OUT, VA_OUT_GATES, vaFences, vaHedges } = require('./varsavas-fences.mjs');
RUNS.push(...vaFences());
// Jelgavas iela: the same (tools/jelgavas-fences.mjs); there the runs of the city and its gates go too
const { JE_OUT, JE_OUT_CITY, JE_OUT_SCHOOL, jeFences, jeHedges } = require('./jelgavas-fences.mjs');
RUNS.push(...jeFences());
// Piekrastes iela: its fences and hedges (tools/piekrastes-fences.mjs)
const { pkFences, pkHedges } = require('./piekrastes-fences.mjs');
RUNS.push(...pkFences());
/* Stacijas iela (Mapillary 2020 and 2025; at(s, d) of src/landmarks/stacijas-street.mjs): the bars between piers of concrete round the
   school's grounds by 18. novembra iela, the gate beside house 3, the green wire along the sports ground; on the side of the railway the low
   green railing over the bank, the yellow wall with iron rings before house 18, the wall that holds the bank past house 40, the frames of
   tube before the car park of the station, the low wall of rubble with its hedge before the square; the hedges past Kandavas iela */
const PIER = ['plaster', '#8b877e', 0.17], LOW = [0.22, 'plaster', '#8b877e'];
RUNS.push(...[[-390.2, 1392, -437, 1309.4, -439.7, 1309.2, -505.8, 1348.5], [-359.8, 1464.9, -367.5, 1475.1, -432.3, 1421.6, -414.5, 1402.4, -408, 1402.5, -392.7, 1393.5], [-423.4, 1530.3, -355.5, 1501.8, -353.8, 1499.8, -359.1, 1465.1]].map(p => ['bars', 2, p, DARK, PIER, LOW]),
  ['bars', 2, [-385, 1406.6, -389.9, 1392.9], '#2f6b58', ['plaster', '#a2978a', 0.25], [0.4, 'plaster', '#a2978a']], ['mesh', 2, [-451.9, 1291.4, -508.8, 1220.4], GREEN], ['frame', 0.6, [-350.1, 1454.6, -353.9, 1443.2, -357.3, 1432.4, -357.9, 1431.1, -362.9, 1420.3, -368, 1409.4], '#4f8350'],
  ['bars', 2.7, [-618.2, 1067.2, -635.9, 1048.1, -627.8, 1040.5], DARK, ['plaster', '#d3ba86', 0.28], [2.1, 'plaster', '#dcc594']], ['plaster', 0.95, [-717.4, 963.7, -720, 960.7, -724.7, 955.6, -732, 947.6, -739.4, 939.7, -746.9, 931.9, -754.3, 924.1], '#98938a'],
  ...[[-774.5, 902.6, -782.6, 892.3, -790.6, 882, -798.7, 871.8], [-802.8, 866.3, -812.4, 852.7]].map(p => ['frame', 0.9, p, GREY]), ['stone', 0.55, [-833.5, 815.4, -853.8, 784.4, -859.4, 775.9, -870.4, 757.5], '#98928a'],
  ['bars', 1.6, [-842.1, 837.2, -849, 826.7], DARK], ['bars', 1.7, [-887.3, 760.9, -892.8, 751.2], DARK, BRICK], ['chain', 1.7, [-1052.9, 514.5, -1063, 502.9, -1095.1, 464.1], '#8d9290', GREY_POST],
  ['bars', 1.8, [-1106.2, 483.6, -1119.5, 467.3, -1123.3, 462.8], GREEN], ['panel', 2.3, [-1359.2, 176.3, -1370.6, 160.3]]);
// the fences of panels of the yards behind Balvu iela: the lines of the map ran on through the houses that stand in them (OUT_WORKS)
RUNS.push(...[[-1439, 255.3, -1430.2, 249.5], [-1388.5, 221.9, -1386.4, 220.6], [-1375.3, 213.3, -1365.6, 206.9], [-1433.7, 85.9, -1462.6, 46.2], [-1464.4, 43.7, -1477, 26.5], [-1479.8, 22.6, -1484.2, 16.6], [-1504.8, -11.7, -1510.3, -19.2], [-1524.5, -38.7, -1533, -50.3], [-1580.4, -114.6, -1616.6, -162.1], [-1628, -177, -1676.6, -240.7, -1722.8, -144.1, -1725.3, -120.5, -1671.8, -34.8, -1714.8, -5.8, -1684, 38.3]].map(p => ['panel', 2.5, p]));
// the stadium «Lokomotīve»: the walls and bars round it (tools/speedway-fences.mjs), in place of those of the map
const { SPW_GATES_CITY, spwFences, spwOutGate, spwOutRun } = require('./speedway-fences.mjs');
RUNS.push(...spwFences());
// the runs of the city (Y.city) that go for them, by their first point
const OUT_CITY = [[-840.8, 1162.7], [-887, 1332.5], [-782.9, 1496.6], [-1473.2, 1430.9]];
// the fences of the works: gone (a boundary of the map along the front of the shops at Valkas iela 1), and of another make, by their first point
const OUT_WORKS = [[1309.4, 302.4], [-1439, 255.3], [-1433.7, 85.9], [-1504.8, -11.7], [-1570.1, -101.1], [-1580.4, -114.6]], WORKS = [[1581.6, 595.1], [1566.1, 571.8]], LIME = ['block', 2.6, '#cfc8b8', ['block', '#c6bfae', 0.26]];
const GATES = [[-1882.65, 1398.05, -0.861, 0.509, 3.9, 0, GREEN, 1.55]];
/* the clipped hedge behind the fence of the kindergarten; the bed of junipers and barberries under the flagpoles of the
   school and the shrubs at the edge of its square (src/landmarks/parades-street.mjs) */
const HEDGES = [['clip', 1.1, [-1814.9, 1357, -1880, 1395.4], 0.7], ['clip', 1.1, [-1886.3, 1399.1, -1902, 1408.4], 0.7],
  ['free', 0.6, [-1814.6, 1324.8, -1808.6, 1334.3], 1.7], ['free', 0.9, [-1805.6, 1335.6, -1800.4, 1337.2, -1795.5, 1334.2], 1.3]];
HEDGES.push(...[[1147, 165.4, 1166.4, 181.9, 1174.3, 188], [1179.1, 191.6, 1198.9, 206.8, 1202.9, 209.9], [1212.3, 217.4, 1232.1, 232.5, 1252, 247.7], [1254.4, 249.5, 1261.3, 255.1], [1270.6, 262.6, 1284.7, 273.8],
  [1304.4, 289.5, 1309.1, 293.1], [1316.2, 298.6, 1328.9, 308.4], [1352.6, 326.7, 1367.7, 338.4],   // on the side of the shops
  [1230.9, 214.5, 1250.7, 229.6, 1260.3, 236.9], [1267.5, 242.6, 1280, 252.5], [1282.3, 254.4, 1294, 263.8]].map(p => ['clip', 0.9, p, 0.8]));   // before the stalls of the market
HEDGES.push(['free', 1.9, [-529.6, 1230.1, -519.5, 1223.6, -512, 1218.8], 1.1]);   // Krišjāņa Valdemāra iela by Stacijas iela
HEDGES.push(...[[-1449, 870.9, -1409.1, 848], [-1399.6, 842.5, -1366.7, 823.6]].map(p => ['clip', 1, p, 0.7]));   // Kandavas iela, before the school 17
HEDGES.push(...[[-1446.1, 1506.3, -1463.3, 1477.5], [-1466.9, 1471.4, -1484.5, 1441.9]].map(p => ['clip', 0.8, p, 0.7]));   // Vienības iela, along the park of the university
HEDGES.push(['clip', 1.7, [-1144.6, 1350.5, -1118.9, 1335.1], 1]);   // before Lāčplēša iela 40
HEDGES.push(['clip', 1, [-1342.7, 747.9, -1340.3, 742.3, -1302.2, 758.4], 1.1]);   // Sporta iela, round the lawn before Kandavas iela 19
HEDGES.push(['free', 1.8, [126.5, 299.4, 134.5, 290.6], 1.3]);   // Smilšu iela, by the filling station
HEDGES.push(...[[-1145.9, 402.2, -1163.9, 380.7], [-1167.3, 376.6, -1194.6, 343.8]].map(p => ['clip', 2.4, p, 0.7]),   // Stacijas iela: of thuja before the sheds
  ...[[-1183.1, 391.6, -1210, 359.3], [-1216.3, 351.5, -1259.9, 299.4], [-1296, 255.8, -1317.9, 229.1]].map(p => ['clip', 1.1, p, 0.9]), ['clip', 1.2, [-833.4, 814, -853.1, 784, -858.8, 775.5, -869.7, 757.1], 0.9], ['free', 2.2, [-1428.8, 80.8, -1436.9, 70], 1.6], ['free', 2.2, [-1453.8, 47, -1457.1, 42.7], 1.4]);
OUT_WORKS.push(...VA_OUT, ...JE_OUT); OUT_CITY.push(...JE_OUT_CITY); OUT.push(...JE_OUT_SCHOOL); OUT_GATES.push(...JE_OUT_SCHOOL); HEDGES.push(...vaHedges(), ...jeHedges(), ...kuHedges(), ...pkHedges());
// safe to call again: what it put there before goes first
function byHand(Y) {
  const ours = ([, , p]) => RUNS.concat(HEDGES).some(([, , q]) => near(p, q[0], q[1]));
  if (Y.hedges) Y.hedges = Y.hedges.filter(e => !ours(e)).concat(HEDGES);
  Y.schoolWorks = Y.schoolWorks.filter(e => !ours(e) && !OUT.some(([x, z]) => near(e[2], x, z))).concat(RUNS);
  if (Y.works) Y.works = Y.works.filter(e => !OUT_WORKS.some(([x, z]) => near(e[2], x, z))).map(e => WORKS.some(([x, z]) => near(e[2], x, z)) ? [LIME[0], LIME[1], e[2], LIME[2], LIME[3]] : e);
  if (Y.workGates) Y.workGates = Y.workGates.filter(g => !VA_OUT_GATES.some(([x, z]) => near(g, x, z)));
  if (Y.city) Y.city = Y.city.filter(e => !OUT_CITY.some(([x, z]) => near(e[2], x, z)) && !spwOutRun(e));
  if (Y.cityGates) Y.cityGates = Y.cityGates.filter(g => !JE_OUT_CITY.some(([x, z]) => near(g, x, z)) && !spwOutGate(g)).concat(SPW_GATES_CITY);
  Y.schoolGates = Y.schoolGates.filter(g => !OUT_GATES.concat(GATES).some(([x, z]) => near(g, x, z))).concat(GATES);
}
module.exports = { byHand };
if (require.main === module) {
  const fs = require('fs'), f = process.argv[2], s = fs.readFileSync(f, 'utf8'), a = s.indexOf('{'), b = s.lastIndexOf('}') + 1, Y = JSON.parse(s.slice(a, b));
  byHand(Y); fs.writeFileSync(f, s.slice(0, a) + JSON.stringify(Y) + s.slice(b));
}

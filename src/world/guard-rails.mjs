import { BEAMS } from '../landmarks/imantas-street.mjs';
import { BEAMS as BEAMS_JEL } from '../landmarks/jelgavas-street.mjs';

/* ---- Steel guard rails along the streets ----
   Placed by Mapillary and Google Street View (June 2026), not in OSM: Daugavas iela along the Daugava, W-beams on
   posts on both sides of the road, by the river along the verge and on the other side along the grass in front of the
   houses, from 18. novembra iela to where the road forks before the Unity bridge (the lower road under the bridge has
   its own rail, src/world/underpass.js); and on the dam north of the bridge from the junction ramps to the end of the
   dam. The lines run 5.95 m off the axis of the road in the city data (half width 5.5 m), just behind the kerb.
   Also not in OSM: Lielā iela on the left bank (Mapillary 2020–2025, Google Street View 2025), 2.2 km in twelve runs.
   Where the street is a country road (half width 3.2 m, src/world/street-tags.js) the line runs 4.8 m off its axis, past the
   gravel shoulder; in the middle part (half width 4 m) 4.45 m by the sidewalk, 4.6 m on the grass side.
   From OSM (barrier=guard_rail; those in the cutting of Latgales iela are src/world/cutting.js RAILS): Kārklu iela
   under the railway bridge by the Vidzemes roundabout, along the outer edges of both carriageways and round the grass
   median under the pier (Mapillary 2020–2021: W-beams on posts, as here), and the corner of Smilšu iela and Liepājas
   iela at Smilšu iela 73/75 (2020–2021: short W-beams round the grass of the corner).
   On the small bridges over the Šuņupe (Mapillary 2014–2023): Daugavas iela by the pumping station, on the side of the
   stream, open at the crossing; both bridges of Kārklu iela, a beam between the carriageway and each walk; Cietokšņa
   iela, its north side. deck: such a rail stands on the deck of a bridge, not on the ground under it.
   f: the side the beam faces, along the normal (-dz, dx) of the line: towards the road. Flat x, z. The same beam as in
   the cutting of Latgales iela (src/landmarks/junction.js). */
const GUARD_RAILS = [
  // Daugavas iela, 18. novembra iela → the fork before the Unity bridge: the river side, the side of the houses
  { f: 1, p: [-1240.4, 1909.7, -1248.6, 1907.5, -1257.8, 1904.5, -1265.5, 1901.9, -1273.1, 1898.1, -1280.3, 1894.4, -1287.5, 1890.8, -1294.7, 1887.2, -1301.9, 1883.5, -1309.0, 1879.9, -1316.2, 1876.2, -1323.4, 1872.6, -1330.6, 1869.0, -1337.8, 1865.3, -1345.0, 1861.7, -1352.2, 1858.1, -1359.4, 1854.4, -1366.6, 1850.8, -1373.8, 1847.1, -1382.6, 1842.8, -1391.6, 1838.7, -1400.6, 1834.6, -1409.7, 1830.5, -1418.7, 1826.4, -1427.7, 1822.3, -1436.8, 1818.6, -1444.3, 1815.7, -1451.7, 1812.7, -1459.2, 1809.7, -1466.7, 1806.7, -1474.2, 1803.8, -1481.6, 1800.8, -1490.8, 1797.2, -1500.0, 1793.6, -1509.3, 1790.1, -1518.5, 1786.5, -1527.7, 1782.9, -1531.4, 1781.5] },
  { f: -1, p: [-1238.2, 1898.0, -1246.7, 1895.6, -1255.8, 1892.6, -1264.1, 1889.3, -1271.3, 1885.6, -1278.5, 1882.0, -1285.7, 1878.4, -1292.9, 1874.7, -1300.1, 1871.1, -1307.3, 1867.4, -1314.5, 1863.8, -1321.7, 1860.2, -1328.9, 1856.5, -1336.0, 1852.9, -1343.2, 1849.3, -1350.4, 1845.6, -1357.6, 1842.0, -1364.8, 1838.3, -1372.0, 1834.7, -1379.5, 1831.1, -1388.5, 1827.1, -1397.5, 1823.0, -1406.6, 1818.9, -1415.6, 1814.8, -1424.8, 1810.6, -1432.4, 1807.6, -1439.8, 1804.6, -1447.3, 1801.6, -1454.8, 1798.7, -1462.3, 1795.7, -1469.8, 1792.7, -1477.2, 1789.7, -1484.7, 1786.8, -1493.9, 1783.2, -1503.1, 1779.7, -1512.3, 1776.1, -1521.5, 1772.5, -1527.1, 1770.4] },
  // Daugavas iela on the dam north of the bridge, from the junction ramps to its end: the west side, the east side
  { f: 1, p: [-2117.2, 1483.6, -2123.2, 1478.0, -2129.2, 1472.4, -2135.3, 1466.1, -2140.7, 1459.9, -2146.2, 1453.6, -2151.8, 1447.2, -2157.5, 1439.2, -2163.2, 1431.4, -2167.7, 1424.7, -2173.0, 1416.4, -2178.2, 1408.2, -2182.5, 1401.4, -2186.6, 1394.1, -2190.7, 1386.8, -2194.7, 1379.5, -2199.2, 1370.9, -2203.5, 1362.3, -2207.1, 1355.0, -2210.5, 1347.6, -2213.9, 1340.2, -2217.3, 1332.8, -2220.8, 1324.9, -2223.6, 1317.3, -2226.3, 1309.7, -2229.1, 1302.1, -2231.9, 1294.2, -2234.6, 1284.9, -2237.3, 1275.6, -2240.1, 1266.2, -2242.1, 1258.2, -2244.1, 1250.2, -2246.0, 1242.3, -2248.0, 1234.3, -2249.9, 1226.4, -2251.7, 1218.4, -2253.5, 1210.6, -2255.2, 1202.7, -2257.0, 1194.9, -2258.7, 1187.0, -2260.5, 1179.1, -2262.0, 1171.1, -2263.5, 1163.2, -2265.0, 1155.2, -2266.5, 1147.3, -2268.1, 1139.3, -2269.4, 1131.4, -2271.0, 1121.5, -2272.6, 1111.7, -2274.3, 1101.8, -2275.9, 1092.0, -2277.5, 1082.1, -2278.6, 1073.9, -2279.5, 1065.9, -2280.4, 1057.9, -2281.3, 1049.9, -2282.2, 1041.9, -2283.1, 1034.0, -2283.9, 1025.8, -2284.6, 1017.8, -2285.3, 1009.8, -2286.0, 1001.7, -2286.7, 993.7, -2287.4, 985.7, -2288.1, 977.6, -2288.8, 969.6, -2289.5, 961.6, -2290.2, 953.6, -2291.0, 945.5, -2291.5, 937.2, -2291.9, 929.0, -2292.4, 920.9, -2292.9, 912.7, -2293.3, 904.5, -2293.7, 896.3, -2294.0, 888.3, -2294.3, 880.2, -2294.6, 872.2, -2294.9, 864.2, -2295.1, 856.1, -2295.4, 848.1, -2295.7, 840.1, -2296.0, 832.0, -2296.1, 830.0] },
  { f: -1, p: [-2109.1, 1474.9, -2115.1, 1469.3, -2121.1, 1463.7, -2127.7, 1456.7, -2133.1, 1450.5, -2138.5, 1444.3, -2144.5, 1436.9, -2150.2, 1429.1, -2155.7, 1421.5, -2160.8, 1413.4, -2166.1, 1405.1, -2171.3, 1396.9, -2176.2, 1388.3, -2180.3, 1381.0, -2184.3, 1373.9, -2188.6, 1365.4, -2193.0, 1356.9, -2197.2, 1348.2, -2200.6, 1340.8, -2204.0, 1333.4, -2207.4, 1326.0, -2211.0, 1317.1, -2213.8, 1309.5, -2216.5, 1301.9, -2219.3, 1294.3, -2222.1, 1285.3, -2224.8, 1275.9, -2227.5, 1266.6, -2230.1, 1257.3, -2232.0, 1249.4, -2234.0, 1241.4, -2235.9, 1233.5, -2237.9, 1225.6, -2240.1, 1215.8, -2241.9, 1208.0, -2243.6, 1200.1, -2245.4, 1192.3, -2247.1, 1184.4, -2249.2, 1174.8, -2250.7, 1166.9, -2252.2, 1159.0, -2253.7, 1151.1, -2255.2, 1143.1, -2257.0, 1133.4, -2258.6, 1123.5, -2260.3, 1113.7, -2261.9, 1103.8, -2263.5, 1094.0, -2265.2, 1084.1, -2266.5, 1074.5, -2267.4, 1066.6, -2268.3, 1058.6, -2269.2, 1050.6, -2270.1, 1042.6, -2271.0, 1034.6, -2272.0, 1024.8, -2272.7, 1016.7, -2273.4, 1008.7, -2274.1, 1000.7, -2274.9, 992.7, -2275.6, 984.6, -2276.3, 976.6, -2277.0, 968.6, -2277.7, 960.5, -2278.4, 952.5, -2279.1, 944.5, -2279.7, 934.5, -2280.2, 926.3, -2280.6, 918.2, -2281.1, 910.0, -2281.5, 901.8, -2281.9, 891.9, -2282.2, 883.8, -2282.5, 875.8, -2282.8, 867.8, -2283.1, 859.7, -2283.4, 851.7, -2283.7, 843.7, -2284.0, 835.6, -2284.2, 829.6] },
  // Lielā iela in Grīva: the river road, its east side, from the meadows to the bend before the roundabout
  { f: -1, p: [-2285.9, 1848.7, -2288.1, 1840.9, -2292.2, 1832.5, -2301.2, 1819, -2306.4, 1812.6, -2311.5, 1806.4, -2390.2, 1715.3, -2395, 1709.2, -2438.7, 1651.9, -2466.4, 1612.7, -2498.3, 1566.7, -2523.7, 1526, -2527.5, 1519.4, -2578.8, 1419.6, -2582, 1412.7, -2584.8, 1405.3, -2587.1, 1398.3, -2620.7, 1225.4, -2632.8, 1154.3, -2652, 1051.8, -2656.1, 1028.2] },
  // its fork at (-2588, 1409), the west side
  { f: 1, p: [-2596.5, 1400, -2605.5, 1353.9] },
  // the south side: west and east of Ņekrasova iela, then round the corner of the slip road to Sēlijas iela
  { f: 1, p: [-2005.3, 1980.4, -2027.3, 1974] },
  { f: 1, p: [-1941, 2015.5, -1940.9, 2012.4, -1941.3, 2009.3, -1942, 2006.5, -1955.6, 1995.3, -1962.5, 1992.9, -1991.3, 1984.5] },
  // from the other slip road to the crossing before Vienības tilts, and on from it to the slip road out of Sēlijas iela
  { f: 1, p: [-1831, 2052.9, -1860.5, 2038.5, -1905, 2017.3, -1912.9, 2017.6, -1916.6, 2019.4, -1920.2, 2022.1, -1922.8, 2025.9] },
  { f: 1, p: [-1708.4, 2140.4, -1705, 2125.6, -1705.4, 2120.6, -1708.4, 2115.4, -1714.2, 2109.4, -1720.5, 2104.8, -1735.8, 2097.3, -1742.7, 2093.9, -1799, 2068.4, -1813, 2061.7] },
  // that slip road's east side to Upes iela, and past Upes iela
  { f: 1, p: [-1659.9, 2133.5, -1687.5, 2120.7, -1691.6, 2119.8, -1694.6, 2121.8, -1695.6, 2125.5, -1699.6, 2142.8] },
  { f: 1, p: [-1634, 2146, -1647.5, 2139.4] },
  // the river side, between the carriageway and the sidewalk, open at the drive down to the river
  { f: -1, p: [-1744.2, 2083.3, -1790.2, 2062.5] },
  { f: -1, p: [-1685.1, 2111.8, -1700.2, 2104.7, -1730, 2090] },
  // east of Brjanskas iela: before the houses on the south side, and the river side to the end of the one-way street
  { f: 1, p: [-1164, 2395.6, -1224, 2367.3] },
  { f: -1, p: [-533.4, 2631.1, -555.9, 2622.9, -563.5, 2620.2, -738.1, 2562.5, -745.5, 2559.9, -984.6, 2469.1, -991.8, 2466.2, -1158, 2387.9] },
  // Kārklu iela under the railway bridge: the north edge, the south edge, the median (its south side, its north side)
  { f: 1, osm: 1021120070, p: [-1165.8, -600.2, -1159.8, -598.7, -1131.5, -599.3, -1118.2, -600.6, -1109.5, -602.5, -1096.2, -607] },
  { f: 1, osm: 1021120071, p: [-1098.9, -579.8, -1133.6, -580.3, -1141.9, -577.5] },
  { f: 1, osm: 1021120072, p: [-1157.7, -588.7, -1099.5, -589.2] },
  { f: 1, osm: 1021120073, p: [-1098.1, -597.1, -1108, -594.2, -1117.8, -592.4, -1129.6, -591.3, -1152.6, -590.8, -1157.7, -588.7] },
  // the small bridges over the Šuņupe: Daugavas iela by the pumping station, south of the crossing and over the stream
  { f: -1, deck: true, p: [-2297.4, 656.8, -2302.9, 639.2, -2305.8, 630.9] },
  { f: -1, deck: true, p: [-2309.8, 620.5, -2312.5, 613.6, -2319.1, 598.1, -2325.9, 581.6] },
  // Kārklu iela over the stream and over the railway: the north side, the south side
  { f: 1, deck: true, p: [-1554.5, -763.2, -1546.3, -764.2, -1531.8, -765.7, -1523.7, -766.3] },
  { f: -1, deck: true, p: [-1553, -755, -1545.3, -756, -1531, -757.5, -1523.1, -758.1] },
  { f: -1, deck: true, p: [-1895.2, -547.3, -1889.9, -553.2, -1835.9, -608.3, -1830.5, -613.9] },
  { f: 1, deck: true, p: [-1901.3, -552.9, -1895.9, -558.8, -1841.9, -614.1, -1836.4, -619.7] },
  // Cietokšņa iela, the north side
  { f: 1, deck: true, p: [-1980.1, 464.7, -1966.2, 466.2, -1952.8, 467.5, -1935.9, 469.7] },
  // the corner of Smilšu iela and Liepājas iela
  { f: 1, osm: 1450417703, p: [542.7, -174.7, 547.8, -180.1] },
  { f: 1, osm: 1450417704, p: [534.9, -172.8, 536.5, -172.3, 538.2, -172.2, 540, -172.6, 541.1, -173.3] },
  { f: 1, osm: 1450417705, p: [528.5, -177.8, 531.9, -174.8] },
  // Imantas iela by Daugavas iela (Mapillary 2019–2020): behind the north kerb, in the grass between the carriageways, before the houses
  ...BEAMS,
  // Jelgavas iela on its bank past Graftio iela (Mapillary 2020–2023): both sides
  ...BEAMS_JEL,
];

const RAIL_RADIUS = 0.2;

// Space the supports along the whole run, keeping both terminals at their surveyed positions.
// The page and the server use the segments between these same supports for collisions.
function guardRailPosts({ p }) {
  const length = [0];
  let total = 0;
  for (let i = 2; i < p.length; i += 2) {
    total += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    length.push(total);
  }
  const count = Math.max(1, Math.round(total / 4)), posts = [];
  let j = 0;
  for (let i = 0; i <= count; i++) {
    const s = total * i / count;
    while (j + 2 < length.length && length[j + 1] < s) j++;
    const k = j * 2, t = (s - length[j]) / (length[j + 1] - length[j]);
    posts.push([p[k] + t * (p[k + 2] - p[k]), p[k + 1] + t * (p[k + 3] - p[k + 1])]);
  }
  return posts;
}

export { GUARD_RAILS, RAIL_RADIUS, guardRailPosts };

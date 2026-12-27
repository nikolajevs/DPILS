/* ---------- the square by the church of St Peter: the plan ----------
   The garden between Cietokšņa, Sakņu and Rīgas iela: a round square paved in red with grey petals round the heart «Es mīlu
   Daugavpili» (2018), two walks out of it, winding beds of flowers, a kiosk and a stall, the two shelters of the bus; the
   forecourt of the church behind its fence and the sculpture park on the other side of it. Drawn from the orthophoto of the
   LGIA (0.25 m), OpenStreetMap and photographs (lsm.lv 2017, Mapillary 2020–2024); the heights from its lidar.
   Coordinates of the city: metres, x east, z south. Only shapes here, nothing of the page: the game server takes the
   things that stand on the square (SOLIDS) through the plan of the church, the stops their shelters (SHELTERS). */
// the paving, in the order it is laid: outlines drawn through smoothly (curved) or straight
const RED = '#8a7067', GREY = '#8f948c', PALE = '#aeb1aa', WALK = '#a7a39b', SLABS = '#a59d90';
const PAVES = [
  { col: WALK, kind: 'SLAB', ring: [[-1320.5, 1088.4], [-1327.9, 1093.4], [-1337.2, 1099.5], [-1340.5, 1101.8], [-1342.6, 1104.7], [-1342.6, 1108.5], [-1340, 1113.9], [-1335.3, 1119.4], [-1330, 1126.8], [-1327.2, 1133.3], [-1324.2, 1143.3], [-1317.8, 1148.1], [-1311.1, 1160.3], [-1304.4, 1172], [-1301.4, 1177], [-1312, 1177.2], [-1322, 1172], [-1329, 1157.8], [-1340, 1130], [-1349, 1114], [-1349, 1103], [-1342, 1095.5], [-1326, 1086], [-1322.5, 1084]] },   // the sidewalk of Cietokšņa iela round the corner
  { col: GREY, kind: 'BRICK', ring: [[-1326.1, 1120], [-1325.1, 1125], [-1330, 1126.8], [-1327.2, 1133.3], [-1324.2, 1143.3], [-1317.8, 1148.1], [-1311.1, 1148.3], [-1307.2, 1146.7], [-1304.4, 1144.4], [-1301.7, 1140.6], [-1300.3, 1136.1], [-1300.2, 1131.1], [-1301.1, 1127.5], [-1303.1, 1124.7], [-1306.7, 1122.2], [-1310, 1120.8], [-1313.3, 1120], [-1316.7, 1120], [-1320, 1120.8], [-1322.2, 1122.2]] },
  { col: RED, kind: 'BRICK', ring: [[-1326.4, 1090.6], [-1327.5, 1096.7], [-1327.7, 1101.1], [-1328.6, 1105.3], [-1329.4, 1108.9], [-1328.9, 1111.7], [-1327.1, 1115], [-1326.1, 1120], [-1325.1, 1125.2], [-1322.8, 1126.9], [-1320, 1127.1], [-1317.2, 1126.8], [-1315, 1126.1], [-1313.4, 1125], [-1313.9, 1123.9], [-1315.6, 1122.5], [-1317.8, 1121.6], [-1320.8, 1121.6], [-1322.2, 1122.2], [-1322.5, 1119.4], [-1323.3, 1116.4], [-1324.1, 1113.3], [-1324.3, 1110], [-1323.9, 1105.3], [-1323.1, 1101.1], [-1322.8, 1096.7], [-1321.9, 1088]], curved: true },   // the walk from Sakņu iela and the petal it ends in
  { col: RED, kind: 'BRICK', curved: true, ring: [[-1329.2, 1127.2], [-1325.6, 1128.3], [-1323.3, 1130], [-1321.7, 1132.8], [-1320.8, 1135.6], [-1320.7, 1138.9], [-1321.7, 1139.6], [-1324.7, 1137.8], [-1327.2, 1133.3]] },
  { col: RED, kind: 'BRICK', curved: true, ring: [[-1323.9, 1143.4], [-1321.1, 1141.9], [-1317.8, 1140.8], [-1313.9, 1140.6], [-1310, 1141.1], [-1306.7, 1142.2], [-1303.8, 1143.4], [-1305, 1145.1], [-1307.2, 1145.3], [-1308.9, 1144.4], [-1312.2, 1144.6], [-1315, 1145.7], [-1316.7, 1147.2], [-1320.6, 1146.1]] },
  { col: RED, kind: 'BRICK', curved: true, ring: [[-1316.9, 1120.1], [-1313.3, 1120], [-1310, 1120.8], [-1306.7, 1122.2], [-1303.1, 1124.7], [-1301.1, 1127.5], [-1300.2, 1131.1], [-1300.4, 1133.9], [-1301.7, 1133.3], [-1301.9, 1130.6], [-1303.2, 1126.1], [-1306.7, 1123.9], [-1310, 1123.6], [-1312.2, 1122.8], [-1313.9, 1121.7]] },
  { col: RED, kind: 'BRICK', curved: true, ring: [[-1301.7, 1133.9], [-1300.4, 1136.4], [-1301.7, 1140.6], [-1303.9, 1142.8], [-1305.6, 1141.1], [-1306.1, 1138.9], [-1304.4, 1136.7]] },
  { col: RED, kind: 'BRICK', curved: true, ring: [[-1315.6, 1126.1], [-1317.8, 1127.8], [-1318.9, 1130.6], [-1319, 1133.9], [-1318.1, 1136.7], [-1316.1, 1138.6], [-1313.3, 1139.4], [-1310, 1139.3], [-1308.6, 1138.2], [-1312.2, 1137.7], [-1314.7, 1135.6], [-1316.2, 1132.8], [-1316.4, 1129.4], [-1315.3, 1126.8]] },
  { col: RED, kind: 'BRICK', curved: true, ring: [[-1312.5, 1146.7], [-1310.6, 1145.3], [-1308.3, 1145], [-1307.2, 1146.7], [-1301.1, 1151.1], [-1295.6, 1154.4], [-1291.7, 1155], [-1287.8, 1157.8], [-1280.3, 1160.8], [-1278.4, 1161.7], [-1280.9, 1165], [-1283.9, 1163.6], [-1290, 1160.6], [-1295.6, 1157.8], [-1300, 1156.1], [-1303.9, 1154.4], [-1306.7, 1151.1], [-1311.1, 1148.3]] },   // the walk to Rīgas iela
  { col: PALE, kind: 'SLAB', ring: Array.from({ length: 40 }, (_, i) => [-1309.2 + 7.3 * Math.cos(i * Math.PI / 20), 1131.1 + 7.3 * Math.sin(i * Math.PI / 20)]) },
  // the forecourt of the church down to its gate, the way under the west colonnade
  { col: SLABS, kind: 'SLAB', ring: [[-1276, 1122], [-1261, 1109.8], [-1259.4, 1113.5], [-1249.4, 1130], [-1256.8, 1133.6], [-1258.4, 1137], [-1255.6, 1141.6], [-1252.2, 1147.2], [-1255.2, 1149.1], [-1258.6, 1143.6], [-1261.8, 1137.2], [-1264, 1139.4], [-1270.4, 1143], [-1269.2, 1147.6], [-1267.6, 1151.6], [-1270.6, 1152.4], [-1272.4, 1149.6], [-1276, 1145], [-1277, 1141.2], [-1277.4, 1136.4], [-1290.5, 1126.6], [-1294, 1124.5], [-1290.5, 1123.6], [-1274.6, 1133.6], [-1271, 1130.2]] }
];
const BEDS = [   // the winding beds: their middle lines, half the width, the flowers in them (LM_FLOWERS, src/landmarks/tiles.js)
  { hw: 0.5, kinds: [2, 3], line: [[-1330.3, 1105], [-1332.5, 1108.9], [-1332.9, 1112.2], [-1331.7, 1115.6], [-1328.9, 1119.4], [-1327, 1122.2]] },
  { hw: 0.55, kinds: [2, 3], line: [[-1309.7, 1150.8], [-1308.9, 1153.3], [-1307.2, 1156.7], [-1304.4, 1158.9], [-1301.1, 1159.2], [-1297.8, 1158.2]] },
  { hw: 0.6, kinds: [2, 2, 3], line: [[-1302.8, 1169.4], [-1300, 1166.7], [-1295.6, 1163.9], [-1290, 1162.7], [-1285.8, 1164.6]] },
  { hw: 0.4, kinds: [0, 5], line: [[-1299.2, 1150.8], [-1296.1, 1152.8], [-1292.2, 1153.2], [-1288.3, 1155.4], [-1284.4, 1157.4]] }
];
// [x, z, height, half the spread]: the bushes on the lawns, by the wall of the gate house, along the fence to Sakņu iela
const BUSHES = [[-1335.8, 1103.3, 1.3, 1.3], [-1336.7, 1110.8, 0.8, 0.6], [-1333.9, 1118, 0.8, 0.6], [-1329.6, 1122.6, 0.9, 0.8], [-1313.1, 1150.9, 1, 0.8], [-1311.1, 1155.6, 0.9, 0.7], [-1307.4, 1160.2, 1.1, 0.9], [-1303.3, 1161.8, 1, 0.8], [-1298.3, 1168.8, 0.9, 0.7], [-1288.9, 1166.3, 0.9, 0.7],
  [-1285.6, 1153.8, 1.9, 1.1], [-1283.2, 1156, 1.6, 0.9], [-1290.2, 1148.4, 1.8, 1], [-1288, 1151, 1.5, 0.9], [-1253.4, 1135, 1.3, 1.2], [-1265.8, 1143.4, 1.2, 1.1], [-1241.1, 1059.4, 3.2, 2], [-1236.9, 1084.2, 3, 1.9], [-1233.7, 1093.4, 3.1, 2.1], [-1235.6, 1117.4, 1.6, 1.4],
  [-1287.9, 1067.4, 4, 1.6], [-1284.6, 1065.4, 3.4, 1.4], [-1280.8, 1064, 3.8, 1.5], [-1292.4, 1069.8, 2.6, 1.2]];
// [x, z, height, half the spread]: the spruces between the square and the church, as the lidar measured them
const TREE = [-1299.6, 1121.8, 18.4, 5.6];   // the broad tree behind the benches, a birch to the lidar
const SPRUCES = [[-1318.4, 1101.1, 14.9, 2.7], [-1317.8, 1105.8, 12.8, 2.5], [-1315.2, 1112.2, 11.1, 2.3], [-1313, 1115.4, 7.3, 1.7], [-1244.1, 1041, 5, 1.6]];
const HEART = { x: -1311.4, z: 1132.2, a: 0.36, w: 3, h: 2.9 };   // a: the way its width lies
const KIOSK = { x: -1323.3, z: 1113.3, a: 1.48, hu: 1.55, hv: 1.05 }, STALL = { x: -1316, z: 1153.4, a: 0.5, h: 1.3 };
const BOWLS = [[-1261.4, 1121.4, 0.55], [-1258.2, 1128.6, 0.45]];   // on the forecourt
const SCULPTURE = [-1243.4, 1108.6];   // white stones by the path to the bell tower
/* The shelters of the bus stop «Rīgas iela»: where they stand by the orthophoto (src/transit/stops.js puts one by the kerb
   where nothing better is known); stop: the place of the stop in the feed */
const SHELTERS = { stop: [-1324.7, 1150], at: [[-1326.8, 1133.4], [-1323.3, 1139.2]] };
// the benches along the rim of the square, their backs to the lawn: [x, z, the way out of the square]
const RIM = [[-1322.2, 1122.2], [-1320, 1120.8], [-1316.7, 1120], [-1313.3, 1120], [-1310, 1120.8], [-1306.7, 1122.2], [-1303.1, 1124.7], [-1301.1, 1127.5], [-1300.2, 1131.1], [-1300.3, 1136.1], [-1301.7, 1140.6], [-1304.4, 1144.4], [-1307.2, 1146.7]];
const BENCHES = (() => {
  const L = [0]; for (let i = 1; i < RIM.length; i++) L.push(L[i - 1] + Math.hypot(RIM[i][0] - RIM[i - 1][0], RIM[i][1] - RIM[i - 1][1])); const all = L[L.length - 1], n = Math.floor((all - 1) / 2.15), out = [];
  for (let k = 0; k < n; k++) { const s = (k + 0.5) * all / n, i = Math.max(1, L.findIndex(x => x >= s)), t = (s - L[i - 1]) / (L[i] - L[i - 1]), [p, q] = [RIM[i - 1], RIM[i]], d = [(q[0] - p[0]) / (L[i] - L[i - 1]), (q[1] - p[1]) / (L[i] - L[i - 1])], o = [d[1], -d[0]]; out.push([p[0] + (q[0] - p[0]) * t - o[0] * 0.75, p[1] + (q[1] - p[1]) * t - o[1] * 0.75, Math.atan2(o[1], o[0])]); }
  return out;
})();
// what stops a body and a shot: { ring: flat x, z pairs, y: its top over the sea }
const boxAt = (x, z, a, hu, hv) => { const c = Math.cos(a), s = Math.sin(a); return [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]].flatMap(([u, v]) => [x + u * c - v * s, z + u * s + v * c]); };
const off = (o, u) => [o.x + u * Math.cos(o.a), o.z + u * Math.sin(o.a)];
const SOLIDS = [
  { ring: boxAt(...off(HEART, 0.07), HEART.a, 0.82, 0.24), y: 2.05 }, { ring: boxAt(...off(HEART, -1.05), HEART.a, 0.3, 0.24), y: 4 }, { ring: boxAt(...off(HEART, 1.15), HEART.a, 0.26, 0.24), y: 3.5 },   // the foot of the heart and its two sides (side by side: where two overlap the server takes the first): one shoots and looks through it
  { ring: boxAt(KIOSK.x, KIOSK.z, KIOSK.a, KIOSK.hu, KIOSK.hv), y: 4.1 }, { ring: boxAt(STALL.x, STALL.z, STALL.a, 0.95, 0.4), y: 2.35 }, { ring: boxAt(...SCULPTURE, 0.6, 0.4, 0.4), y: 2.9 },
  ...BOWLS.map(([x, z, r]) => ({ ring: boxAt(x, z, 0, r * 0.8, r * 0.8), y: 2.75 }))
];

export { BEDS, BENCHES, BOWLS, BUSHES, HEART, KIOSK, PAVES, RIM, SCULPTURE, SHELTERS, SOLIDS, SPRUCES, STALL, TREE };

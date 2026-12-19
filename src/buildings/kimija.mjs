/* ---- the apartment blocks of Ķīmiķu ciemats (Ķīmija), as they are now ----
   From street photographs of Mapillary (2020–2024, CC BY-SA 4.0; tools/facades.js puts them on contact sheets, one per
   long side of each block): which kind of block it is, the colour of its walls, which side its entrances are on (where
   the photographs show the doors), the colours of its balconies. The district was built for the workers of the
   chemical fibre plant from the early 1960s on, and its blocks come in a few kinds:
     R — 5-storey silicate brick, a red-brick band along the lintels and another along the sills of each storey, the
         stairs glazed from the canopy over the door to the roof (Jātnieku, Inženieru, Enerģētiķu, Zeļinska iela);
     S — 5-storey silicate brick without the bands;
     B — the same in red brick;
     G — 5-storey concrete panels with the pebble finish, grey or beige (Arhitektu, Butļerova, Zeļinska 22–27,
         Šaurā iela);
     P — the 1980s panel blocks: pebble-finish panels between orange-red brick pilasters that rise over the roof, the
         ends in red brick (Šaurā 21 and 29, Valkas 58, Jātnieku 91–93A);
     W — insulated and plastered (Šaurā 24, the tower of Jātnieku 88);
     T — 9-storey silicate brick, the stairs glazed (Arhitektu 4 and 6, Butļerova 6, Zeļinska 15 and 17); T5 — such
         glazed stairs on a 5-storey block;
     N — 9-storey concrete panels (Smilšu 94–99, Višķu 28).
   Each row: the centre of the block in citydata.js (the mean of its outline's points; matched within 3 m), the
   address, and {p kind, c wall colour, e the side the entrances face (by the compass), fl storeys where the cadastre
   counts otherwise than OpenStreetMap, t the series where its size would mislead, bal balcony fronts, re red-brick
   ends, w the side of the entrances of each wing of a block cut into wings, + or − across it as serWings orders them
   (found by the paths and drives beside it, as series.js kimBuild does)}. Blocks whose outline is an L, a U or a T are
   drawn as their wings (series.js), and planned hollow wing by wing (houses.mjs kimWings). */
const KIM_HOUSES = [
  [240.8, -825.1, "(no address)", {p: "P", c: "#d3cbbb"}],
  [399.7, -714.2, "Aglonas iela 56", {p: "G", c: "#9f9e98", e: "NW", bal: ["#c9a640", "#a99a3a"]}],
  [1518.1, -1237.1, "Arhitektu iela 16", {p: "B", c: "#93503e"}],
  [1554.6, -1285, "Arhitektu iela 18", {p: "G", c: "#8f8e88", e: "NW"}],
  [1576, -1208.6, "Arhitektu iela 20", {p: "G", c: "#9b9a94", e: "NW"}],
  [1614.2, -1283.9, "Arhitektu iela 22", {p: "G", c: "#c2c1bb", e: "SW"}],
  [1561.5, -1347.2, "Arhitektu iela 23", {p: "S", c: "#dccbb0", e: "NW"}],
  [1637.3, -1231.3, "Arhitektu iela 24", {p: "G", c: "#a9a8a2", e: "NW"}],
  [1634.4, -1385.5, "Arhitektu iela 25", {p: "G", c: "#a6a5a0", e: "NW"}],
  [1653.4, -1294.9, "Arhitektu iela 26", {p: "G", c: "#bdbcb6", e: "SW"}],
  [1279.6, -965.9, "Arhitektu iela 4", {p: "T", c: "#d9c9ac", e: "NW"}],
  [1339.8, -998.5, "Arhitektu iela 6", {p: "T", c: "#dccbb0", e: "NW"}],
  [1336, -1055.8, "Arhitektu iela 8", {p: "S", c: "#d9c6a6", e: "SE"}],
  [267.8, -735.3, "Atmatas iela 15", {p: "S", c: "#e0d6c2"}],
  [1613.1, -1424.8, "Butļerova iela 10", {p: "G", c: "#a9a8a2", e: "NW", bal: ["#4a6f9a", "#c9a640"]}],
  [1393.9, -1343.5, "Butļerova iela 4", {p: "S", c: "#dccbb0", e: "SW"}],
  [1458.9, -1359.1, "Butļerova iela 6", {p: "T", c: "#d6c7ab", e: "NW"}],
  [1537, -1387.8, "Butļerova iela 8", {p: "S", c: "#dccbb0", e: "NW", bal: ["#6e5038", "#8b3d2e"]}],
  [1670.9, -1033.3, "Cialkovska iela 10", {p: "S", c: "#d9c6a6", e: "SW", bal: ["#4f7d4a"]}],
  [1520.2, -1172.3, "Cialkovska iela 11", {p: "G", c: "#a6a5a0", e: "NE", bal: ["#4a6f9a", "#e1ddd3"]}],
  [1662.9, -943.4, "Cialkovska iela 12", {p: "S", c: "#dccbb0", e: "NW"}],
  [1574, -1151.1, "Cialkovska iela 13", {p: "S", c: "#dccbb0", e: "NE"}],
  [1722.7, -932.2, "Cialkovska iela 14", {p: "S", c: "#e0d2bb", e: "NW"}],
  [1615.7, -1155.2, "Cialkovska iela 15", {p: "S", c: "#d9c6a6", e: "SW"}],
  [1305.4, -1290.8, "Cialkovska iela 3", {p: "R", c: "#dccbb0", e: "SW"}],
  [1370.8, -1265.7, "Cialkovska iela 5", {p: "R", c: "#d9c6a6", e: "NW"}],
  [1551.3, -1040.6, "Cialkovska iela 6", {p: "S", c: "#e0d2bb", e: "NW"}],
  [1406.3, -1239.1, "Cialkovska iela 7", {p: "R", c: "#dcc2a8", e: "SE"}],
  [1592.2, -990.5, "Cialkovska iela 8", {p: "S", c: "#dccbb0", e: "NW"}],
  [1071.8, -816.4, "Enerģētiķu šķērsiela 12", {p: "S", c: "#dddcd5", e: "SE"}],
  [974, -905.3, "Enerģētiķu šķērsiela 2", {p: "R", c: "#dccbb0", e: "SW"}],
  [1011, -928, "Enerģētiķu šķērsiela 3", {p: "R", c: "#d9c6a6", e: "SW"}],
  [966.1, -848.2, "Enerģētiķu šķērsiela 4", {p: "S", c: "#dccbb0", e: "NW"}],
  [1086.7, -875.4, "Enerģētiķu šķērsiela 5", {p: "G", c: "#a9a8a2", e: "SW", bal: ["#c9a640", "#d8b04a"]}],
  [1020.5, -852.1, "Enerģētiķu šķērsiela 6", {p: "S", c: "#dccbb0", e: "NW", fl: 5}],
  [1008.8, -806.8, "Enerģētiķu šķērsiela 8", {p: "T5", c: "#d2c2a6", e: "NE"}],
  [1407.6, -1026.3, "Inženieru iela 12", {p: "R", c: "#d9c6a6", e: "NE"}],
  [1208.1, -1197, "Inženieru iela 2", {p: "R", c: "#dcc2a8", e: "NE"}],
  [1240.8, -1143.1, "Inženieru iela 4", {p: "R", c: "#dccbb0", e: "NW"}],
  [1270, -1111.8, "Inženieru iela 6", {p: "R", c: "#e0d2bb", e: "NW"}],
  [1519.4, -946.6, "Inženieru iela 7", {p: "R", c: "#dccbb0", e: "NE"}],
  [1299.3, -1080.1, "Inženieru iela 8", {p: "R", c: "#dccbb0", e: "SE"}],
  [1554.4, -910.2, "Inženieru iela 9", {p: "R", c: "#d9c6a6", e: "NE"}],
  [1598.8, -920.8, "Inženieru iela 9A", {p: "R", c: "#dccbb0", e: "NE"}],
  [697.5, -662.9, "Jātnieku iela 64", {p: "R", c: "#dccbb0", e: "NW"}],
  [848.9, -818.3, "Jātnieku iela 70", {p: "R", c: "#dcc6aa", e: "NW"}],
  [919.4, -823.6, "Jātnieku iela 72", {p: "R", c: "#dccbb0", e: "NE"}],
  [967.1, -792.4, "Jātnieku iela 74", {p: "R", c: "#e0d2bb", e: "NE"}],
  [602.3, -628.2, "Jātnieku iela 75", {p: "R", c: "#dccbb0", e: "NW"}],
  [917.9, -892.4, "Jātnieku iela 76", {p: "R", c: "#d9c6a6", e: "NW"}],
  [648.7, -677.5, "Jātnieku iela 77", {p: "R", c: "#dccbb0", e: "NW"}],
  [611.2, -744.1, "Jātnieku iela 77A", {p: "R", c: "#e0d2bb", e: "NE"}],
  [1070.2, -1037.6, "Jātnieku iela 78", {p: "R", c: "#dcc2a8", e: "SE"}],
  [680, -717.1, "Jātnieku iela 79", {p: "R", c: "#dccbb0", e: "NW"}],
  [1138.5, -1128.6, "Jātnieku iela 80", {p: "R", c: "#d9c6a6", e: "SE"}],
  [1158, -1078.7, "Jātnieku iela 80A", {p: "R", c: "#dcc2a8", e: "NW"}],
  [655.6, -788.3, "Jātnieku iela 81", {p: "R", c: "#e0d2bb", e: "SW"}],
  [604.5, -809.8, "Jātnieku iela 81A", {p: "R", c: "#dccbb0", e: "SE"}],
  [572.7, -835, "Jātnieku iela 83", {p: "R", c: "#d9c6a6", e: "NW"}],
  [1285.3, -1359.8, "Jātnieku iela 84", {p: "R", c: "#dccbb0", e: "NW", fl: 5}],
  [753.9, -803.1, "Jātnieku iela 85", {p: "S", c: "#dcd3c2", e: "SE"}],
  [1340.8, -1384.6, "Jātnieku iela 86", {p: "S", c: "#dccbb0", e: "SW"}],
  [1349.7, -1445.3, "Jātnieku iela 88", {p: "W", c: "#eceae4", fl: 9, bal: ["#c4473a"], w: "-"}],
  [672.1, -840.3, "Jātnieku iela 89", {p: "G", c: "#aeada7", e: "SW"}],
  [634.3, -912.5, "Jātnieku iela 91", {p: "P", c: "#bdb8ad", e: "NW"}],
  [720.8, -852.6, "Jātnieku iela 93", {p: "P", c: "#cfc6b4", w: "--"}],
  [700.2, -908.4, "Jātnieku iela 93A", {p: "P", c: "#c9c2b2", w: "-+"}],
  [325.8, -759.7, "Lauska iela 12", {p: "S", c: "#e3e2dc", e: "SW"}],
  [304.7, -812.6, "Lauska iela 14", {p: "S", c: "#ddd5c4", w: "--"}],
  [351.8, -878.1, "Lauska iela 16", {p: "S", c: "#ddd5c4", w: "+---"}],
  [821.5, -1400.6, "Mendeļejeva iela 3", {p: "S", c: "#b9b3a6", w: "---"}],
  [427.7, -683.2, "Neretas iela 15", {p: "G", c: "#a3a29c", e: "NW", bal: ["#8b3d2e", "#c9a640"]}],
  [787.4, -525.9, "Smilšu iela 103", {p: "G", c: "#c9c4b6", e: "E", t: "p5"}],
  [780.6, -629.5, "Smilšu iela 105", {p: "G", c: "#cfc9bb", e: "W", t: "p5"}],
  [854.5, -593.9, "Smilšu iela 94", {p: "N", c: "#a9a8a2", e: "NE"}],
  [847, -667.9, "Smilšu iela 96", {p: "N", c: "#aeada7", e: "NE"}],
  [837.3, -742.1, "Smilšu iela 98", {p: "N", c: "#b3b2ac", e: "NE"}],
  [774.4, -456.6, "Smilšu iela 99", {p: "N", c: "#a9a8a2", re: true, w: "+"}],
  [225.5, -813.7, "Valkas iela 58", {p: "P", c: "#d3cbbb"}],
  [504.1, -1309.2, "Višķu iela 28", {p: "N", c: "#cfccc4", w: "+"}],
  [536.9, -1317.8, "Višķu iela 28A", {p: "S", c: "#dccfae", w: "-"}],
  [743.2, -1382.6, "Višķu iela 32", {p: "S", c: "#ddd8c8", w: "--"}],
  [1264.8, -893.1, "Zeļinska iela 11", {p: "R", c: "#e0d2bb", e: "SW"}],
  [1320.9, -910.9, "Zeļinska iela 13", {p: "R", c: "#dccbb0", e: "SW"}],
  [1385.7, -934, "Zeļinska iela 15", {p: "T", c: "#dccbb0", e: "SE"}],
  [1443.5, -960.5, "Zeļinska iela 17", {p: "T", c: "#d2c2a6", e: "SE"}],
  [1644.6, -862.7, "Zeļinska iela 21", {p: "S", c: "#dccbb0", e: "S"}],
  [1823, -864.9, "Zeļinska iela 22", {p: "G", c: "#a9a8a2", e: "NW"}],
  [1732.6, -850.1, "Zeļinska iela 23", {p: "S", c: "#d9d6cc", e: "SW", w: "----"}],
  [1791.8, -891.7, "Zeļinska iela 25", {p: "G", c: "#b0afa9", e: "SE"}],
  [1798.1, -951.8, "Zeļinska iela 27", {p: "G", c: "#aeada7", e: "NE"}],
  [1105.3, -1001.1, "Zeļinska iela 3", {p: "R", c: "#dccbb0", e: "NW"}],
  [1139, -978.9, "Zeļinska iela 5", {p: "R", c: "#d9c6a6", e: "NW"}],
  [1174, -957.5, "Zeļinska iela 7", {p: "R", c: "#dcc2a8", e: "NW"}],
  [1208.1, -936.6, "Zeļinska iela 9", {p: "R", c: "#dccbb0", e: "SE"}],
  [400.5, -775.2, "Šaurā iela 21", {p: "P", c: "#a9a8a2", e: "SE"}],
  [444, -879, "Šaurā iela 23", {p: "G", c: "#958c80", e: "E", t: "p5"}],
  [467.9, -1151.1, "Šaurā iela 24", {p: "W", c: "#eeece6", e: "E", t: "p5", re: true}],
  [436, -982.3, "Šaurā iela 25", {p: "G", c: "#958c80", e: "E", t: "p5"}],
  [390, -996, "Šaurā iela 25A", {p: "G", c: "#8f877b", t: "p5", w: "--+-"}],
  [422.9, -1095.1, "Šaurā iela 27", {p: "G", c: "#9b9387", e: "E", t: "p5"}],
  [440.7, -1284, "Šaurā iela 28", {p: "G", c: "#d6d0c2", e: "W", t: "p5"}],
  [407.8, -1214.8, "Šaurā iela 29", {p: "P", c: "#a9a8a2", e: "W"}],
  [364.4, -1172.5, "Šaurā iela 29A", {p: "G", c: "#cfc6b4", t: "p5", fl: 5, w: "+--+"}],
  // outside Ķīmija: the two blocks across the street from Maxima XX on Cietokšņa iela (Mapillary 2020–21: pebble-finish panels between red-brick pilasters, red-brick ends)
  [-1135.7, 801.7, "Cietokšņa iela, opposite Maxima XX (west block)", {p: "P", c: "#aeaca5", w: "-+"}],
  [-1084.4, 820, "Cietokšņa iela, opposite Maxima XX (east block)", {p: "P", c: "#aeaca5", w: "--"}],
];

export { KIM_HOUSES };

import { IMANTAS_PLAN } from '../landmarks/imantas-street.mjs';
import { CT_A, CT_B } from '../landmarks/cietoksna-street.mjs';
import { KA_EAST, KA_POND, KA_RAIL, KA_WEST } from '../landmarks/kandavas-street.mjs';
import { VI_NORTH, VI_SOUTH } from '../landmarks/viestura-street.mjs';
import { VN_A, VN_DOWN, VN_N, VN_P, VN_R, VN_S, VN_UP } from '../landmarks/vienibas-street.mjs';
import { ST } from '../landmarks/stacijas-street.mjs';
import { SP } from '../landmarks/sporta-street.mjs';
import { SM_A, SM_B, SM_C, SM_D } from '../landmarks/smilsu-street.mjs';
import { KU } from '../landmarks/kaunas-street.mjs';
import { CE, CW, DT, JT } from '../landmarks/jatnieku-street.mjs';
import { VA } from '../landmarks/varsavas-street.mjs';
import { JE } from '../landmarks/jelgavas-street.mjs';
import { PK } from '../landmarks/piekrastes-street.mjs';

/* ---------- tags from OpenStreetMap that the city data do not keep ----------
   A line of citydata.js holds the class, the name and the shape of a street, but not the number of lanes or whether it
   is a town street or a country road. For 18. novembra iela they were read from OSM through Overpass (November 2026):

   - four lanes (lanes=4) from the overpass bridge east to the junction at x ≈ 1135; the two short pieces at the junction
     by x ≈ −20 carry no lanes tag but lie between four-lane ways;
   - west of the overpass the two one-way carriageways have two lanes each (lanes=2 on oneway ways); the two short
     pieces with a third, turning lane before the junction at x ≈ −660 are drawn with two;
   - one-way ramps of one lane at the end of Vienības tilts (below);
   - a country road (maxspeed=70 and no lit tag, the rest of the street is 50 km/h and mostly lit=yes) between x ≈ 2517 and
     3590 and between x ≈ 4405 and 4784: no kerbs, sidewalks or street lamps, gravel shoulders instead.

   A line is matched by its two ends, either way round, within 1.5 m: those are the ends of the OSM way (the data keep
   OSM ways whole). Each entry: the OSM way, its ends (x, z of one and the other), the tags. */
const TAGS = [
  [127382593, -1207, 1906, -694, 1705, { lanes: 2 }],
  [700553401, -716, 1689, -1199, 1895, { lanes: 2 }],
  [551378213, -705, 1684, -716, 1689, { lanes: 2 }],
  [700553402, -665, 1667, -705, 1684, { lanes: 2 }],   // lanes=3: a turning lane before the junction
  [127382601, -645, 1659, -665, 1667, { lanes: 2 }],   // lanes=3
  [703967195, -694, 1705, -482, 1612, { lanes: 2 }],
  [551382832, -482, 1612, -442, 1590, { lanes: 2 }],
  [22376539, -36, 1340, -234, 1489, { lanes: 4 }],
  [1001752646, -21, 1324, -36, 1340, { lanes: 4 }],    // no lanes tag, between four-lane ways
  [702143134, -7, 1308, -21, 1324, { lanes: 4 }],      // no lanes tag
  [1020290657, 317, 960, -7, 1308, { lanes: 4 }],
  [693051426, 326, 950, 317, 960, { lanes: 4 }],
  [1020290655, 337, 939, 326, 950, { lanes: 4 }],
  [1020290656, 351, 923, 337, 939, { lanes: 4 }],
  [806866784, 483, 783, 351, 923, { lanes: 4 }],
  [806866785, 497, 768, 483, 783, { lanes: 4 }],
  [175696423, 751, 496, 497, 768, { lanes: 4 }],
  [917812147, 810, 432, 751, 496, { lanes: 4 }],
  [917812146, 1135, 139, 810, 432, { lanes: 4 }],
  [127382598, 3022, -891, 2517, -653, { rural: true }],
  [127382595, 3296, -1019, 3022, -891, { rural: true }],
  [128080447, 3590, -1156, 3296, -1019, { rural: true }],
  [127382450, 4784, -2611, 4405, -1857, { rural: true }],
  /* Lielā iela in Grīva by the railway bridge (OSM API, November 2026: primary, lanes=2, lane_markings=no on the ways either
     side): a country road of 6–6.5 m between grass verges, no kerbs or sidewalks and no centre line, passing under the
     girder span at the south-west end of the bridge (Mapillary 2016–2025) */
  [625581583, -2759, 484, -2769, 471, { rural: true, hw: 3.2, noCentre: true }],
  [625581584, -2710, 748, -2759, 484, { rural: true, hw: 3.2, noCentre: true }],
  [178446347, -2769, 471, -3182, 541, { rural: true, hw: 3.2, noCentre: true }],
  /* The rest of Lielā iela (OSM API, December 2026: one-way ways of the A13 and P68; Mapillary 2020–2025 and Google Street
     View 2025). Along the river north of the roundabout and east of Upes iela it is the same narrow road of about 6.5 m
     between grass verges, lit from the river side, with no kerb, sidewalk or centre line, and east of Upes iela no edge
     lines either. A lane to the houses (OSM way 723582530) runs along it 10 m off the axis, lower: the full width of a
     primary street, 11 m and two sidewalks, lay over it and stood in the air. Between Upes iela and the bridge by the
     roundabout: 8 m, a kerb and a sidewalk on the river side only. */
  [196145758, -2289.1, 1855.2, -2585.4, 1417.3, { rural: true, hw: 3.2, noCentre: true, lamps: 1 }],
  [694354733, -2585.4, 1417.3, -2692, 850.7, { rural: true, hw: 3.2, noCentre: true, lamps: 1 }],
  [1567346331, -2692, 850.7, -2710, 748, { rural: true, hw: 3.2, noCentre: true, lamps: 1 }],
  [207329986, -1246.5, 2351.4, -1703.9, 2107.9, { rural: true, hw: 3.2, noCentre: true, noEdge: true, lamps: 1 }],
  [23050001, -563.1, 2625.4, -1246.5, 2351.4, { rural: true, hw: 3.2, noCentre: true, noEdge: true, lamps: 1 }],
  [23682358, -1703.9, 2107.9, -1799, 2063.4, { hw: 4, walkSide: 1, lamps: 1 }],
  [328757800, -1799, 2063.4, -1856.8, 2035.2, { hw: 4, walkSide: 1, lamps: 1 }],
  [207327564, -1817.3, 2033.4, -1856.8, 2035.2, { hw: 4, walkSide: 1, lamps: 1, noCentre: true, noEdge: true }],   // the ramp off Vienības tilts that joins it
  [207327573, -1856.8, 2035.2, -1905.5, 2011.9, { hw: 4, walkSide: 1, lamps: 1 }],
  [792968089, -1905.5, 2011.9, -1945, 1994.4, { hw: 4, walkSide: 1, lamps: 1 }],
  [178446349, -1945, 1994.4, -2185.2, 1949.1, { hw: 4, walkSide: 1, lamps: 1 }],
  // the bridge over the Laucesa: 7.5 m between two sidewalks; OSM draws those as footway bridges of their own, whose parapets stood on the asphalt
  [127800649, -2185.2, 1949.1, -2224.8, 1956.9, { hw: 3.9 }],
  [196147172, -2224.8, 1956.9, -2262, 1962.2, { hw: 4 }],
  [914583396, -2186.5, 1943.8, -2225.9, 1952.3, { noParapet: true }],
  [1163895458, -2223.4, 1962.4, -2184.1, 1953.7, { noParapet: true }],
  // the lane to the houses below it by the river: compacted gravel (surface=compacted), no kerb, sidewalk or lamps
  [723582530, -1640.6, 2117.3, -1246.5, 2351.4, { rural: true, gravel: true, hw: 1.7 }],
  [792968065, -1640.6, 2117.3, -1648.8, 2128.7, { rural: true, gravel: true, hw: 1.7 }],
  // its slip roads to and from Sēlijas iela: one lane, no sidewalk
  [23050000, -1905.5, 2011.9, -1940.4, 2044.4, { hw: 3, noWalk: true, noCentre: true }],
  [23682357, -1945, 1994.4, -1940.4, 2044.4, { hw: 3, noWalk: true, noCentre: true }],
  [207329984, -1732.3, 2162.1, -1703.9, 2107.9, { hw: 3, noWalk: true, noCentre: true }],
  /* Daugavas iela by the pumping station «Šuņupe» (Mapillary 2019–2023): a sidewalk only on the side of the station, on the
     other a guard rail over the retaining walls of the stream (src/world/guard-rails.mjs). The way to the door of the
     station is a bridge of its own in OSM, whose first half lies on the carriageway: a walkway off the side of the street
     (deck: src/world/small-bridges.js). The footbridge below the street has green railings. */
  [1569097763, -2292.9, 753.5, -2318, 615.9, { walkSide: -1, lamps: -1 }],
  [370852166, -2318, 615.9, -2324.6, 600.4, { walkSide: -1, lamps: -1 }],
  [551382833, -2324.6, 600.4, -2332.1, 582.2, { walkSide: -1, lamps: -1 }],
  [1413970106, -2321.9, 617.7, -2329.9, 613.3, { deck: 'flat' }],
  [0, -2302, 612.2, -2310, 593.7, { rail: 'green' }],
  // Latgales iela between its two roundabouts, the two one-way carriageways of the cutting (lanes=2)
  [133296796, -309, -1184, -1109, -1269, { lanes: 2 }],
  [133296797, -1098, -1236, -331, -1174, { lanes: 2 }],
  /* Daugavas iela at the north end of Vienības tilts (OSM API, November 2026): the way under the bridge is one-way, one
     lane between a hatched margin on its left (Street View) and maxheight=3.9; the ramps of the teardrop junction on the
     dam are one-way, one lane each (lanes=1 on one of them). */
  [22734923, -1817.6, 1656.6, -1536.6, 1773.1, { oneway: true, lanes: 1, hw: 3.2, hatch: -1 }],
  [13865228, -1682.1, 1711.6, -1673.3, 1700.6, { oneway: true, lanes: 1 }],
  [256273745, -1621.9, 1715.5, -1666.2, 1681.4, { oneway: true, lanes: 1 }],
  [256273746, -1695.8, 1680.6, -1744.8, 1680.6, { oneway: true, lanes: 1 }],
  [256273749, -1744.8, 1680.6, -1686.4, 1695.7, { oneway: true, lanes: 1 }],
  [338788509, -1683.7, 1677.1, -1695.8, 1680.6, { oneway: true, lanes: 1 }],
  [338788510, -1673.3, 1700.6, -1621.9, 1715.5, { oneway: true, lanes: 1 }],
  [338788512, -1666.2, 1681.4, -1683.7, 1677.1, { oneway: true, lanes: 1 }],
  [338788513, -1686.4, 1695.7, -1687.1, 1709.6, { oneway: true, lanes: 1 }],
  [522952506, -1673.3, 1700.6, -1666.2, 1681.4, { oneway: true, lanes: 1 }],
  [694354737, -1683.7, 1677.1, -1686.4, 1695.7, { oneway: true, lanes: 1 }],
  /* Darba iela (Кожзавод, OSM API way 107423189: highway=living_street, sidewalk=right, sidewalk:right:surface=asphalt):
     a raised sidewalk on the right of the way only; the left is a grass verge to the fences (Mapillary 2022). */
  [107423189, 723.1, -356.1, 849.5, -237.2, { walkSide: 1 }],
  /* Miera iela (OSM way 23751058, residential, no sidewalk tags): Mapillary 2020–2021 along the Jelgavas → Dobeles block
     and on past Dobeles to Miera 41 shows the same street on both sides — an aged ASPHALT walk set well back behind a
     broad grass verge carrying the tree row and the lamps, a kerb at the carriageway edge. OSM maps the walk itself as
     a footway ~9.5 m off the centre line (the cls 6 lines); the raised asphalt slab laid here covers that flat footway
     and puts the walk behind the trees, not at the kerb and not through the tree row (walk { verge, hw }, streets.js). */
  /* At the foot of the overpass by Daugavgrīva prison (OSM API, Mapillary 2020): the lower 18. novembra iela (way
     128487105, under the west ramp) has its sidewalk on the north side only, the south side is a verge under the
     retaining wall of the embankment. */
  [128487105, -698.6, 1652.2, -347.1, 1502.8, { walkSide: -1 }],
  [23751058, -298.7, 1096.5, 322.7, 429.8, { walk: { verge: 5.3, hw: 1.2 } }],
  /* Smiltenes iela at Smilšu ielas pārvads (OSM API, December 2026; photographs 2020–2021): four lanes over the bridge,
     its walkway apart on the south side (a footway of its own), none on the north side (walkSide: the kerb and walk on
     one side only). West of it one-way ramps of one lane each to and from the roundabout (way 806911994), the slip road
     from the bridge straight to Smiltenes iela north past the ring (under its noise wall), the ring's entry and exit to
     the north. */
  [180889515, -378.5, 451.4, -596.8, 485.9, { lanes: 4, walkSide: -1 }],
  [0, -267.6, 440.4, -378.5, 451.4, { lanes: 4, walkSide: -1 }],
  [701653833, -596.8, 485.9, -650.9, 478.2, { oneway: true, lanes: 1, smRamp: 'north' }],
  [701653834, -655.3, 492.8, -608.3, 489.9, { oneway: true, lanes: 1, smRamp: 'south' }],
  [1293028537, -608.3, 489.9, -596.8, 485.9, { oneway: true, lanes: 1, smRamp: 'join', walkSide: -1 }],
  [701653837, -610.2, 487.2, -689.1, 424.2, { oneway: true, lanes: 1, gore: 22, smRamp: 'slip' }],
  [701653832, -665.4, 463.9, -685.4, 435.5, { oneway: true, lanes: 1 }],
  [806911993, -685.4, 435.5, -680.6, 469, { oneway: true, lanes: 1 }],
  /* The lanes inside the ramparts of the fortress that were never paved (OSM: surface=compacted, sand or unpaved, or none
     where the orthophoto of the state land survey shows bare ground): gravel, no kerb, sidewalk or lamps. hw: half the
     width of the bare strip on that orthophoto; src/fortress/paving.js lays the gravel along them */
  [819616989, -2609.1, -326.3, -2484.3, -291.8, { rural: true, gravel: true, hw: 2.4 }],   // Imperatora iela south of the engineers' arsenal
  [1165402153, -2569.8, -128.2, -2484.3, -291.8, { rural: true, gravel: true, hw: 3.2 }],
  [107298761, -2484.3, -291.8, -2518.5, -441.5, { rural: true, gravel: true, hw: 1.6 }],   // Aleksandra iela east of it
  [107298763, -2799.6, -184.7, -3066.3, -333.9, { rural: true, gravel: true, hw: 1.6 }],   // Nikolaja iela
  [127860335, -3066.3, -570.8, -3098.9, -428.3, { rural: true, gravel: true, hw: 1.5 }],
  [127860345, -3057.5, -626.8, -2936.7, -678.3, { rural: true, gravel: true, hw: 1.8 }],
  [1165023415, -2936.7, -678.3, -2928.3, -674.4, { rural: true, gravel: true, hw: 1.8 }],
  [765197568, -2735.4, -586.1, -2648.7, -609.9, { rural: true, gravel: true, hw: 1.7 }],
  [765199814, -2947.1, -264.7, -2836.7, -162.9, { rural: true, gravel: true, hw: 1.4 }],
  [794493497, -2691.4, -396.8, -2697.5, -455.3, { rural: true, gravel: true, hw: 1.8 }],
  [794493498, -2716.7, -420.3, -2726.7, -406.1, { rural: true, gravel: true, hw: 1.8 }],
  [1165402151, -3114.3, -482.6, -3090.9, -469.2, { rural: true, gravel: true, hw: 2.2 }],
  [62321222, -2624.1, -202.9, -2629.6, -298.9, { rural: true, gravel: true, hw: 1.3 }],
  [845487409, -2469.5, -355.5, -2488.7, -459.4, { rural: true, gravel: true, hw: 1.5 }],
  [1165402156, -2463.7, -392.9, -2444.1, -395.9, { rural: true, gravel: true, hw: 1.5 }],
  [1165402157, -2446.8, -355.1, -2481.3, -239.2, { rural: true, gravel: true, hw: 1.5 }],
  [62323434, -2579.1, -458.2, -2532.7, -421.8, { rural: true, gravel: true, hw: 2 }],
  [62323442, -2637.7, -422, -2559.3, -442.8, { rural: true, gravel: true, hw: 2 }],
  [710675544, -2615.1, -318.3, -2516.1, -284.5, { rural: true, gravel: true, hw: 1.8 }],
  [953837868, -2597, -399.6, -2635.1, -375.6, { rural: true, gravel: true, hw: 1.8 }],
  [794299418, -2921.5, -255.2, -2889.5, -309.6, { rural: true, gravel: true, hw: 1.7 }],
  // Local paved junctions where the mapped centre lines alone leave an artificial island.
  // Kandavas × Viestura: the short link up to the ring is part of the junction.
  [0, -1246.8, 789.7, -1233.7, 779.1, {
    noCentre: true,
    apron: [[-1233.7, 779.1], [-1249.1, 772.3], [-1251.45, 780.85], [-1246.8, 789.7], [-1234.7, 782]],
    // Keep the painted divider 0.5 m clear of all three carriageways.
    splitter: [[-1240.6, 780.7], [-1248.6, 777.2], [-1245.2, 783.6]],
  }],
  // The parking entrance behind Jātnieku widens to the two corners of the lot.
  [0, 822.3, -786.4, 807, -801.5, { apron: [
    [815.9, -789.9], [826.7, -783.9], [821.8, -778.7], [812, -783.1],
  ] }],
  /* Parādes iela (Mapillary 2020–2024, the orthophoto of LGIA): kerbs with grass behind them; its sidewalks lie apart, on the
     north by the houses, on the south in the park only (the mapped footways, src/landmarks/parades-street.mjs). The lamps
     stand in the grass on the north */
  [988314874, -1366, 1092, -1481.9, 1165.2, { noWalk: true, kerb: true, lamps: 1 }],
  [988314875, -1481.9, 1165.2, -1581.6, 1227.7, { noWalk: true, kerb: true, lamps: 1 }],
  [1291002484, -1581.6, 1227.7, -1755.6, 1333.8, { noWalk: true, kerb: true, lamps: 1, hw: 3.8 }],   // cars park on the north side
  [1291002485, -1755.6, 1333.8, -1803.4, 1362.1, { noWalk: true, kerb: true, lamps: 1 }],
  [23747957, -1803.4, 1362.1, -1997, 1530.5, { noWalk: true, kerb: true, lamps: 1 }],
  /* Valkas iela (Mapillary 2020–2024, the orthophoto of LGIA; OSM API, December 2026): a yard road between kerbs, then bare sand
     between the fences up to Auces iela (surface=unpaved), the asphalt laid anew to Smilšu iela, the street of the tram, the wide
     road past the market. Its walks lie behind a verge (the mapped footways, src/landmarks/valkas-street.mjs), only along the
     works by the railway at the kerb (sidewalk=right). front: how far from the middle the fences of the houses stand, on the
     right of the way and on its left (tools/fences.mjs). The lamps stand on the side away from the tram */
  [911409165, 163.2, -793.4, 276.3, -684.1, { noWalk: true, kerb: true, hw: 3.2, lamps: -1, front: [9.6, 10.6] }],
  [911409166, 276.3, -684.1, 419.2, -543.2, { rural: true, gravel: true, hw: 2.9, front: [8.7, 11.6] }],
  [0, 188.6, -512.3, 311.6, -645.3, { rural: true, gravel: true, hw: 2.6, front: [7.2, 7.2] }],   // Aglonas, Neretas and Aizputes iela, which end in it: sand too
  [107431476, 226.3, -458.2, 409.6, -656.6, { rural: true, gravel: true, hw: 2.6, front: [7.2, 7.2] }],
  [107423191, 402.5, -559.7, -8, -133, { rural: true, gravel: true, hw: 2.6, front: [7.2, 7.2] }],
  [25999083, 419.2, -543.2, 673.8, -303.8, { noWalk: true, kerb: true, hw: 3.4, centre: true, lamps: -1, front: [9.4, 11.2] }],
  [40338941, 851.9, -136.8, 673.8, -303.8, { noWalk: true, kerb: true, hw: 3.4, lamps: 1, front: [8.1, 13.4] }],
  [128079932, 1056.5, 59.2, 851.9, -136.8, { noWalk: true, kerb: true, hw: 3.4, lamps: 1, front: [8.1, 13.4] }],
  [1577563496, 1073.1, 75, 1056.5, 59.2, { noWalk: true, kerb: true, hw: 3.4, lamps: 1 }],
  [950219282, 1135.3, 139.3, 1073.1, 75, { noWalk: true, kerb: true, hw: 3.4, lamps: 1 }],
  [128079930, 1135.3, 139.3, 1389.6, 347.5, { noWalk: true, kerb: true, hw: 4.9, lamps: -1 }],
  [1081536195, 1507.2, 511.8, 1389.6, 347.5, { noWalk: true, kerb: true, hw: 4.2, lamps: 1 }],
  [1573155220, 1553.7, 575.5, 1507.2, 511.8, { walkSide: 1, walk: { verge: 0, hw: 1 }, hw: 4.2, lamps: 1 }],
  [1081536196, 1642.7, 693.8, 1553.7, 575.5, { walkSide: 1, walk: { verge: 0, hw: 1 }, hw: 4.2, lamps: 1 }],
  /* Saules iela (Mapillary 2019–2025, the orthophoto of LGIA): the walks lie from the kerb to the walls (walls: src/landmarks/saules-street.mjs
     says how far); one way from Ģimnāzijas to Viestura iela with cars along the south kerb, a broken line in the middle where it is not */
  [23747959, -1826, 1652.3, -1807.4, 1618.9, { hw: 4.4, walls: true, centre: true }],
  [792968075, -1807.4, 1618.9, -1714.9, 1563.5, { walls: true }],
  [1577554071, -1714.9, 1563.5, -1693.7, 1550.7, { walls: true }],
  [1577554072, -1693.7, 1550.7, -1675.4, 1539.7, { walls: true }],
  [693051427, -1675.4, 1539.7, -1482.5, 1422.6, { walls: true, centre: true }],
  [1297135188, -1361.7, 1348.2, -1282.8, 1301.6, { hw: 3.7, walls: true }],
  [1297135189, -1282.8, 1301.6, -1249.1, 1281.6, { hw: 3.7, walls: true }],
  [181677258, -1249.1, 1281.6, -1137.9, 1215.1, { hw: 3.7, walls: true }],
  [455258135, -1137.9, 1215.1, -1038.8, 1153.2, { hw: 3.7, walls: true, centre: true }],
  [181677257, -1038.8, 1153.2, -1027.7, 1146.4, { hw: 3.7, walls: true }],
  [22753710, -723.9, 964.2, -1027.7, 1146.4, { hw: 3.6, walls: true, centre: true }],
  /* Imantas iela (Mapillary 2019–2021, the orthophoto of LGIA): two one-way carriageways of two lanes, grass between kerbs, its lamps
     and the walks after a plan of its own (src/landmarks/imantas-street.mjs) */
  [22735016, -1582.8, 1742.2, -913.7, 1338.7, { lanes: 2, plan: IMANTAS_PLAN }],
  [519060580, -1371.4, 1605.1, -1589.8, 1737.1, { lanes: 2, plan: IMANTAS_PLAN }],
  [22735015, -928.3, 1336.7, -1371.4, 1605.1, { lanes: 2, plan: IMANTAS_PLAN }],
  [551382819, -918.6, 1330.4, -928.3, 1336.7, { lanes: 2, plan: IMANTAS_PLAN }],
  /* Krišjāņa Valdemāra iela (Mapillary 2020–2024, the orthophoto of LGIA; OSM API, December 2026): between Vienības iela and the
     park a strip of the old cobbles lies at each kerb, beside the asphalt (strip, of the half width hw), the trees stand in
     it, and the walks reach from the kerb to the walls: of asphalt, or of pavers (lay, the pattern of src/core/paving.js)
     on the side it is said for, right or left of the way. By Teātra iela the north-west walk lies behind grass. The plan of the
     street: src/landmarks/valdemara-street.mjs */
  [704156199, -1416.1, 1761.5, -1459.6, 1791.7, { noWalk: true, kerb: true, hw: 3.4, lamps: 1 }],
  [22766473, -1416.1, 1761.5, -1316.5, 1699.6, { hw: 4.3, lamps: -1, walk: { verge: 0, hw: 1, left: { verge: 1.9, hw: 1 } } }],
  [311972708, -1306.5, 1692.9, -1316.5, 1699.6, { hw: 4.45, strip: 1.25, lamps: 1, walk: { verge: 0, hw: 1.6, right: { verge: 0, hw: 1.6, lay: 1 } } }],
  [704156200, -1195.2, 1624.3, -1306.5, 1692.9, { hw: 4.45, strip: 1.25, lamps: 1, walk: { verge: 0, hw: 1.6, right: { verge: 0, hw: 1.6, lay: 1 } } }],
  [704156201, -1083.6, 1558.7, -1195.2, 1624.3, { hw: 5, strip: 1.35, lamps: 1, walk: { verge: 0, hw: 1.45, lay: 1 } }],
  [127382465, -971.2, 1491.6, -1083.6, 1558.7, { hw: 4.7, strip: 1.3, lamps: 1, walk: { verge: 0, hw: 1.25, left: { verge: 0, hw: 1.25, lay: 2 } } }],
  [704156202, -872.4, 1430.2, -971.2, 1491.6, { hw: 4.9, strip: 1.2, lamps: 1, walk: { verge: 0, hw: 1.6, left: { verge: 0, hw: 1.25 } } }],
  [127382466, -862.7, 1423.8, -872.4, 1430.2, { hw: 4.9, lamps: 1, walk: { verge: 0, hw: 1.2, lay: 3 } }],
  [836850221, -508.7, 1208.1, -596.4, 1260.7, { noWalk: true, kerb: true, hw: 3.7, lamps: 1 }],
  /* Kandavas iela (Mapillary 2019–2025, the orthophoto of LGIA; OSM API, December 2026): between its two roundabouts a pair of
     one-way carriageways of two lanes, past them a single carriageway (road), all after a plan of its own
     (src/landmarks/kandavas-street.mjs); from Muzeja iela to Parādes iela a one-way lane without markings, its one walk on the right */
  [326250576, -1480.4, 903.1, -1699, 1027.6, { lanes: 2, plan: KA_WEST }],
  [230386061, -1686.1, 1041, -1472.2, 916.3, { lanes: 2, plan: KA_WEST }],
  [22889293, -1286, 779.1, -1480.4, 903.1, { lanes: 2, plan: KA_EAST }],
  [325066002, -1472.2, 916.3, -1268.6, 796.8, { lanes: 2, plan: KA_EAST }],
  [837936890, -1233.7, 779.1, -1205, 761, { hw: 5.2, noWalk: true, noCentre: true, road: KA_RAIL }],
  [837572552, -1205, 761, -987.9, 602, { hw: 5.2, noWalk: true, noCentre: true, road: KA_RAIL }],
  [230386064, -1752, 1053.7, -1849.3, 1111.7, { hw: 3.2, noWalk: true, noCentre: true, road: KA_POND }],
  [970688000, -1849.3, 1111.7, -1912.2, 1149.3, { hw: 3.2, noWalk: true, noCentre: true, road: KA_POND }],
  [233109383, -1912.2, 1149.3, -1937.2, 1372, { hw: 3, walkSide: 1, kerb: true, walk: { verge: 0, hw: 1.1 }, lamps: 1 }],
  [970688006, -1937.2, 1372, -1906.4, 1423.4, { hw: 3, noWalk: true, kerb: true, lamps: -1 }],
  /* Cietokšņa iela (Mapillary 2020–2025, the orthophoto of LGIA; OSM API, December 2026): from 18. novembra iela to Sporta iela and from
     there to the bridge and on to the roundabout of Daugavas iela single carriageways (road) whose either kerb goes its own way, after a
     plan (src/landmarks/cietoksna-street.mjs); where the two directions part round an island they are laid as any pair. On the bridge
     and on the slip lanes of Kraujas iela a kerb and no walk */
  [370856603, -1142.9, 1459.8, -960.6, 1763.6, { hw: 4.4, noWalk: true, noCentre: true, road: CT_A }],
  [1101316765, -1144, 1457.9, -1142.9, 1459.8, { hw: 3.6, noWalk: true, noCentre: true, road: CT_A }],
  [1101316769, -1192.2, 1377, -1144, 1457.9, { hw: 3.6, noWalk: true, noCentre: true, road: CT_A }],
  [1452735342, -1195.4, 1371.5, -1192.2, 1377, { hw: 3.9, noWalk: true, noCentre: true, road: CT_A }],
  [974761919, -1304.4, 1190, -1195.4, 1371.5, { hw: 4, noWalk: true, noCentre: true, road: CT_A }],
  [1101316768, -1309.3, 1183.6, -1304.4, 1190, { hw: 4.2, noWalk: true, noCentre: true, road: CT_A }],
  [974761918, -1320, 1168, -1309.3, 1183.6, { hw: 5, noWalk: true, noCentre: true, road: CT_A }],
  [704149464, -1480.4, 903.1, -1320, 1168, { hw: 4.2, noWalk: true, noCentre: true, road: CT_A }],
  [704149463, -1636.7, 604.7, -1480.4, 903.1, { hw: 3.6, noWalk: true, noCentre: true, road: CT_A }],
  [370852163, -1749.9, 555.3, -1671.5, 589.1, { hw: 5.5, noWalk: true, noCentre: true, road: CT_B }],
  [1456515906, -1770.3, 545.9, -1749.9, 555.3, { hw: 5.5, noWalk: true, noCentre: true, road: CT_B }],
  [1009348670, -1953.3, 471.6, -1884.4, 493.8, { hw: 5.5, noWalk: true, noCentre: true, road: CT_B }],
  [370852161, -1966.6, 470.3, -1953.3, 471.6, { hw: 3.9, noWalk: true, kerb: true }],
  [370852185, -2197.7, 453.8, -1966.6, 470.3, { hw: 4.6, noWalk: true, noCentre: true, road: CT_B }],
  [625713765, -2209.2, 453.1, -2197.7, 453.8, { hw: 3.5, noWalk: true, noCentre: true, road: CT_B }],
  [625713766, -2256.5, 441.5, -2209.2, 453.1, { hw: 5.5, noWalk: true, noCentre: true, road: CT_B }],
  [370852174, -2098.1, 437.2, -2151.5, 455.3, { hw: 2.8, noWalk: true, kerb: true, noCentre: true }],
  [370852177, -2055.1, 461.2, -2087.8, 437.3, { hw: 2.8, noWalk: true, kerb: true, noCentre: true }],
  /* Viestura iela (Mapillary 2019–2025, the orthophoto of LGIA; OSM API, December 2026): from 18. novembra iela to the roundabout every
     carriageway goes one way, the way of its line (way), and lies between kerbs of its own (road); the strips between the two, the
     walks and the places for cars after a plan of its own (src/landmarks/viestura-street.mjs) */
  [702143136, -705.4, 1684.3, -913.7, 1338.7, { hw: 3.2, noWalk: true, noCentre: true, way: true, road: VI_NORTH }],
  [22753690, -913.7, 1338.7, -918.6, 1330.4, { hw: 3.3, noWalk: true, noCentre: true, way: true, road: VI_NORTH }],
  [551378211, -918.6, 1330.4, -975, 1237.5, { hw: 3.2, noWalk: true, noCentre: true, way: true, road: VI_NORTH }],
  [551378209, -975, 1237.5, -1027.7, 1146.4, { hw: 2.7, noWalk: true, noCentre: true, way: true, road: VI_NORTH }],
  [181677259, -1027.7, 1146.4, -1088.6, 1045.7, { hw: 3.2, noWalk: true, noCentre: true, way: true, road: VI_NORTH }],
  [1417385402, -1088.6, 1045.7, -1140.3, 957.7, { hw: 3.9, noWalk: true, noCentre: true, way: true, road: VI_NORTH }],
  [1417385413, -1140.3, 957.7, -1162, 923.9, { hw: 3.4, noWalk: true, noCentre: true, way: true, road: VI_NORTH }],
  [693612290, -1162, 923.9, -1234.2, 810.7, { hw: 3.4, noWalk: true, noCentre: true, way: true, road: VI_NORTH }],
  [1417385414, -1234.2, 810.7, -1236.6, 806.7, { hw: 3.4, noWalk: true, noCentre: true, way: true, road: VI_NORTH }],
  [551382825, -1038.8, 1153.2, -984.4, 1243, { hw: 3.2, noWalk: true, noCentre: true, way: true, road: VI_SOUTH }],
  [551382822, -984.4, 1243, -928.3, 1336.7, { hw: 3.4, noWalk: true, noCentre: true, way: true, road: VI_SOUTH }],
  [22753691, -928.3, 1336.7, -872.7, 1429.8, { hw: 3.4, noWalk: true, noCentre: true, way: true, road: VI_SOUTH }],
  [115889891, -814.4, 1524.7, -716.5, 1689.1, { hw: 3, noWalk: true, noCentre: true, way: true, road: VI_SOUTH }],
  [693197802, -814.4, 1524.7, -916.4, 1585.4, { hw: 3.75 }],   // Raiņa iela behind the crossing, as wide as before it
  /* Vienības iela (Mapillary 2020–2021, the orthophoto of LGIA; OSM API, December 2026): from Raiņa iela to Saules iela and from Rīgas
     iela on single carriageways (road) whose either kerb goes its own way, past Parādes iela a boulevard whose two carriageways each go
     one way (way), past the roundabout of Kandavas iela a road over the low ground, all after a plan (src/landmarks/vienibas-street.mjs).
     half: one of a pair of ways in the data, so it takes no turn when the streets draw the side of their lamps by lot, and the lamps
     of the streets after it keep theirs */
  [704153548, -1316.5, 1699.6, -1261.2, 1791.9, { hw: 5.6, noWalk: true, noCentre: true, road: VN_A }],
  [519060581, -1371.4, 1605.1, -1316.5, 1699.6, { hw: 5.6, noWalk: true, noCentre: true, road: VN_A }],
  [519060583, -1428.8, 1512.9, -1371.4, 1605.1, { hw: 5.6, noWalk: true, noCentre: true, road: VN_A }],
  [693240123, -1482.5, 1422.6, -1428.8, 1512.9, { hw: 4.6, noWalk: true, noCentre: true, road: VN_A }],
  [962062122, -1564.7, 1288.6, -1539.7, 1330.4, { hw: 5, noWalk: true, noCentre: true, road: VN_R }],
  [233104964, -1705.4, 1056.9, -1564.7, 1288.6, { hw: 3.6, half: true, noWalk: true, noCentre: true, way: true, road: VN_S }],
  [233104959, -1564.7, 1288.6, -1587.5, 1231, { hw: 3.2, half: true, noWalk: true, noCentre: true, way: true, road: VN_N }],
  [23747721, -1587.5, 1231, -1689.7, 1052.4, { hw: 3.3, half: true, noWalk: true, noCentre: true, way: true, road: VN_N }],
  [233104960, -1645.6, 1161.1, -1633.9, 1154.9, { hw: 3.4, noWalk: true, kerb: true, noCentre: true }],
  [23747954, -1752, 1053.7, -1837.6, 558.5, { hw: 4.2, noWalk: true, noCentre: true, road: VN_P }],
  [1009348672, -1837.6, 558.5, -1818.5, 537, { hw: 2.7, noWalk: true, noCentre: true, way: true, road: VN_UP }],
  [1009348678, -1829.5, 530.4, -1837.6, 558.5, { hw: 2.3, half: true, noWalk: true, noCentre: true, way: true, road: VN_DOWN }],
  /* Varšavas iela (Mapillary 2019–2024, the orthophoto of LGIA; OSM API, December 2026): from Jātnieku iela past the works of the locomotives
     and under the overpass to Arodu iela, through the quarter of the blocks of flats to 18. novembra iela, one carriageway of 7.5–17 m after a
     plan of its own (src/landmarks/varsavas-street.mjs) with bays for the stops and the parked cars. front: as on Smilšu iela */
  [22939651, -360.9, 117.3, -373.6, 282.5, { hw: 3.8, noWalk: true, noCentre: true, road: VA, front: [6.5, 5.7] }],
  [1296418399, -373.6, 282.5, -378.6, 441.5, { hw: 5.5, noWalk: true, noCentre: true, road: VA, front: [9.3, 7.1] }],
  [23049830, -378.6, 441.5, -367.9, 553.7, { hw: 7, noWalk: true, noCentre: true, road: VA, front: [14.2, 11.2] }],
  [22939650, -362.2, 616.1, -367.9, 553.7, { hw: 7.5, noWalk: true, noCentre: true, road: VA, front: [11, 14.2] }],
  [1598080126, -362.2, 616.1, -118.6, 1243.7, { hw: 4, noWalk: true, noCentre: true, road: VA, front: [13.9, 12.8] }],
  [1001752647, -118.6, 1243.7, -20.9, 1323.7, { hw: 4.5, noWalk: true, noCentre: true, road: VA, front: [12.9, 12.2] }],
  /* Jelgavas iela (Mapillary 2016–2024, the orthophoto of LGIA; OSM API, December 2026): from Jātnieku iela to Nometņu iela, 3.3 km of a single
     carriageway after a plan of its own (src/landmarks/jelgavas-street.mjs): kerbs and walks behind grass to Kūdras iela, past it a road
     with shoulders of gravel. The lines of the map run from its far end to Jātnieku iela. front: as on Smilšu iela */
  [0, 545, 639, -28.9, 101.5, { hw: 5.1, noWalk: true, noCentre: true, road: JE, front: [10.9, 10.8] }],
  [0, 583.3, 675.2, 545, 639, { hw: 5.1, noWalk: true, noCentre: true, road: JE, front: [10.9, 10.8] }],
  [0, 626.5, 715.7, 583.3, 675.2, { hw: 5.3, noWalk: true, noCentre: true, road: JE, front: [10.9, 10.8] }],
  [0, 1192.1, 1248.6, 626.5, 715.7, { hw: 5.1, noWalk: true, noCentre: true, road: JE, front: [10.1, 10.2] }],
  [0, 2175.4, 1870, 1192.1, 1248.6, { hw: 4.8, noWalk: true, noCentre: true, road: JE, front: [9.9, 10.3] }],
  [0, 2598, 1997.2, 2175.4, 1870, { hw: 3.5, noWalk: true, noCentre: true, road: JE, front: [9.4, 8.6] }],
  // what runs into it past Stiklu iela: Mazā Rasas and Rasas iela and the ways by Graftio iela of gravel and earth, Graftio iela of asphalt without kerbs
  [109361650, 1622.7, 1871.9, 1837.1, 1710.2, { rural: true, gravel: true, hw: 2.6 }],
  [181647403, 1849.9, 1718.1, 1856.2, 1823.5, { rural: true, gravel: true, hw: 2.6 }],
  [107658485, 2185.3, 2078.8, 2370.4, 1951.9, { rural: true, gravel: true, hw: 2.5 }],
  [108006788, 2376.6, 1954.5, 2531.3, 1859, { rural: true, gravel: true, hw: 2.8 }],
  [107467274, 2175.4, 1870, 2752.5, 1842, { rural: true, hw: 3, lamps: 1 }],
  [917499987, 2505.2, 2018.5, 2505.8, 1988.4, { rural: true, hw: 2.8, lamps: 1 }],
  /* Piekrastes iela (Mapillary 2020 and 2021, the orthophoto of LGIA; OSM API, January 2027): from Vidzemes iela over its bridge and along the
     railway to Rēzeknes iela, one carriageway of 8–9 m after a plan of its own (src/landmarks/piekrastes-street.mjs), its walks behind strips of grass.
     The bridge is laid by src/landmarks/junction.js. front: as on Smilšu iela */
  [23750703, -830.1, -1286.9, -1057.3, -1129.4, { hw: 4.5, noWalk: true, noCentre: true, road: PK, front: [8.5, 8.5] }],
  [37794107, -798.4, -1360.1, -315, -2130.3, { hw: 4.6, noWalk: true, noCentre: true, road: PK, front: [6, 16.5] }],
  [865015454, -315, -2130.3, -116.3, -2493.7, { hw: 4.4, noWalk: true, noCentre: true, road: PK, front: [7, 16.8] }],
  /* Smilšu iela (Mapillary 2020–2024, the orthophoto of LGIA; OSM API, December 2026): from the overpass to the roundabout of Ventspils iela
     and from there to Jātnieku iela one carriageway of 13–18 m after a plan of its own (src/landmarks/smilsu-street.mjs), behind its kerbs
     strips of grass and walks. front: how far from the middle the fences of the houses stand, on the side of + across the way it runs, on
     the other */
  [701653841, -127, 428.2, -267.6, 440.4, { hw: 6.5, noWalk: true, noCentre: true, road: SM_B, front: [10.3, 11.4] }],
  [806910172, -8.1, 418.3, -127, 428.2, { hw: 6, noWalk: true, noCentre: true, road: SM_B, front: [10.7, 11.3] }],
  [1416802711, 116.1, 293.4, 59.7, 352.9, { hw: 6.5, noWalk: true, noCentre: true, road: SM_A, front: [11.9, 10.9] }],
  [366850286, 789.4, -778.1, 116.1, 293.4, { hw: 6.5, noWalk: true, noCentre: true, road: SM_A, front: [11.9, 10.9] }],
  [0, 59.7, 352.9, 21.6, 371.9, { hw: 2.8, half: true, noWalk: true, noCentre: true, way: true, road: SM_C }],   // from it into the roundabout
  [0, 29.9, 390.8, 59.7, 352.9, { hw: 3.75, noWalk: true, noCentre: true, way: true, road: SM_D }],   // and out of it
  /* Kauņas iela (Mapillary 2016–2022, the orthophoto of LGIA; OSM API, January 2027): from Siguldas iela to the roundabout at its northern end a
     single carriageway of 8–12 m after a plan of its own (src/landmarks/kaunas-street.mjs), with grass between the kerb and the walk */
  [0, 550.4, 1397.3, 466.1, 1317.3, { hw: 4, noWalk: true, noCentre: true, road: KU, front: [11.2, 10.9] }],
  [0, 466.1, 1317.3, 395.1, 1250.3, { hw: 4, noWalk: true, noCentre: true, road: KU, front: [11.2, 10.9] }],
  [0, 395.1, 1250.3, 388.6, 1243.9, { hw: 4, noWalk: true, noCentre: true, road: KU, front: [11.2, 10.9] }],
  [0, 388.6, 1243.9, 29.8, 906.2, { hw: 4.2, noWalk: true, noCentre: true, road: KU, front: [11.2, 10.9] }],
  [0, 29.8, 906.2, -46.4, 834.4, { hw: 4.3, noWalk: true, noCentre: true, road: KU, front: [11.2, 10.9] }],
  [0, -46.4, 834.4, -111.8, 594.6, { hw: 4.6, noWalk: true, noCentre: true, road: KU, front: [10.2, 10.9] }],
  [0, -111.8, 594.6, -127, 428.2, { hw: 4.7, noWalk: true, noCentre: true, road: KU, front: [9.6, 11] }],
  [0, -127, 428.2, -268.1, -1064.7, { hw: 4.8, noWalk: true, noCentre: true, road: KU, front: [10.8, 11.2] }],
  [0, -294.8, -1138.2, -268.1, -1064.7, { hw: 6.2, noWalk: true, noCentre: true, road: KU, front: [11, 10.2] }],
  /* Jātnieku iela (Mapillary 2016–2025, the orthophoto of LGIA; OSM API, January 2027): from Varšavas iela to Smilšu iela a single carriageway
     of 6–9 m, from there to Vaiņodes iela two with the trams between them, all after a plan of their own (src/landmarks/jatnieku-street.mjs), and
     the way along the houses 73–87. half: lines that were drawn as one of a pair before */
  [0, -360.9, 117.3, -331.2, 112, { hw: 3.8, noWalk: true, noCentre: true, road: JT, front: [9.9, 10.2] }],
  [0, -331.2, 112, -308.1, 114.2, { hw: 3.8, noWalk: true, noCentre: true, road: JT, front: [9.9, 10.2] }],
  [0, -308.1, 114.2, -146.9, 102.9, { hw: 3.8, noWalk: true, noCentre: true, road: JT, front: [9.9, 10.2] }],
  [0, -146.9, 102.9, -113, 100, { hw: 3.8, noWalk: true, noCentre: true, road: JT, front: [9.9, 10.2] }],
  [0, -113, 100, 748.7, -755.2, { hw: 3.2, noWalk: true, noCentre: true, road: JT, front: [9.9, 10.2] }],
  [0, 783.2, -804.5, 748.7, -755.2, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CW }],
  [0, 980.2, -1015.4, 783.2, -804.5, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CW }],
  [0, 996, -1031.4, 980.2, -1015.4, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CW }],
  [0, 1225.9, -1344.6, 996, -1031.4, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CW }],
  [0, 1233.2, -1354.5, 1225.9, -1344.6, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CW }],
  [0, 1420.6, -1630.4, 1233.2, -1354.5, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CW }],
  [0, 1453.3, -1659.7, 1420.6, -1630.4, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CW }],
  [0, 748.7, -755.2, 789.6, -775.8, { hw: 3.7, noWalk: true, noCentre: true, way: true, road: CE }],
  [0, 789.4, -778.1, 1002.1, -1009.1, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CE }],
  [0, 1002.1, -1009.1, 1243.8, -1335.2, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CE }],
  [0, 1243.8, -1335.2, 1312.2, -1436.7, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CE }],
  [0, 1312.2, -1436.7, 1432.7, -1622.4, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CE }],
  [0, 1432.7, -1622.4, 1453.3, -1659.7, { hw: 3.7, half: true, noWalk: true, noCentre: true, way: true, road: CE }],
  [0, 783.2, -804.5, 789.4, -778.1, { noWalk: true, noCentre: true }],   // from Smilšu iela over the tracks to the western one
  [0, 739.4, -744.9, 733.9, -749.6, { hw: 3.4, noWalk: true, noCentre: true, road: DT }],
  [0, 733.9, -749.6, 617.8, -853.1, { hw: 3.4, noWalk: true, noCentre: true, road: DT }],
  [0, 617.8, -853.1, 592.7, -875.7, { hw: 3.4, noWalk: true, noCentre: true, road: DT }],
  [0, 592.7, -875.7, 590.2, -881.4, { hw: 3.4, noWalk: true, noCentre: true, road: DT }],
  /* Sporta iela (Mapillary 2020–2024, the orthophoto of LGIA; OSM API, December 2026): from Cietokšņa iela to the fork before the
     roundabout of Kandavas iela a single carriageway of 11–12 m after a plan of its own (src/landmarks/sporta-street.mjs), the walk
     apart from it behind grass; past the fork two one-way lanes with a kerb and no walk */
  [1456515905, -1636.7, 604.7, -1593.3, 624, { hw: 5, noWalk: true, noCentre: true, road: SP }],
  [25471719, -1593.3, 624, -1292.6, 754.5, { hw: 5.2, noWalk: true, noCentre: true, road: SP }],
  [837936891, -1292.6, 754.5, -1284.9, 774.4, { noWalk: true, kerb: true, noCentre: true }],
  [837936892, -1268.8, 764.1, -1292.6, 754.5, { noWalk: true, kerb: true, noCentre: true }],
  /* Stacijas iela (Mapillary 2020 and 2025, the orthophoto of LGIA; OSM API, January 2027): from the lower 18. novembra iela past the
     station to Kraujas iela a single carriageway after a plan of its own (src/landmarks/stacijas-street.mjs); at its end a one-way lane
     with a kerb and no walk turns off to either side */
  [1420047760, -436.4, 1298.3, -347.1, 1502.8, { hw: 4.3, noWalk: true, noCentre: true, road: ST }],
  [182301525, -1678.5, -265.7, -436.4, 1298.3, { hw: 4.6, noWalk: true, noCentre: true, road: ST }],
  [182301524, -1687.2, -276.9, -1678.5, -265.7, { hw: 5.2, noWalk: true, noCentre: true, road: ST }],
  [701609697, -1723.6, -323.5, -1687.2, -276.9, { hw: 5.2, noWalk: true, noCentre: true, road: ST }],
  [22753711, -1748, -355.2, -1723.6, -323.5, { hw: 5.2, noWalk: true, noCentre: true, road: ST }],
  [701609698, -1786.2, -403.7, -1748, -355.2, { hw: 5.2, noWalk: true, noCentre: true, road: ST }],
  [41457820, -2007.4, -368.8, -1786.2, -403.7, { hw: 5.2, noWalk: true, noCentre: true, road: ST }],
  [108010960, -2038.1, -291.8, -1967.6, -356.2, { hw: 2.9, noWalk: true, kerb: true, noCentre: true }],
  [108010961, -1967.6, -356.2, -1991.5, -405.5, { hw: 2.9, noWalk: true, kerb: true, noCentre: true }],
  /* Lāčplēša iela (Mapillary 2019–2024, the orthophoto of LGIA; OSM API, December 2026): from Teātra iela to Mihoelsa iela the old
     setts (sett) lie between strips of round cobbles at the kerbs (strip), before and behind it is asphalt. The walks go from the kerb
     to the walls (walls: src/landmarks/lacplesa-street.mjs), of pavers in courses (lay) but for a side of asphalt (asph: 1 the
     right of the way, −1 the left) */
  [519060582, -1526.2, 1572, -1640.3, 1641, { hw: 4, walls: 'lacplesa', lay: 1, lamps: -1 }],
  [1027067007, -1436.2, 1517.5, -1526.2, 1572, { hw: 4, strip: 1.25, sett: true, walls: 'lacplesa', lay: 1, lamps: 1 }],
  [1101316760, -1432.5, 1515.3, -1436.2, 1517.5, { hw: 4, strip: 1.25, sett: true, walls: 'lacplesa', lay: 1, lamps: 1 }],
  [1027067006, -1428.8, 1512.9, -1432.5, 1515.3, { hw: 4, strip: 1.25, sett: true, walls: 'lacplesa', lay: 1, lamps: 1 }],
  [1101316761, -1421.8, 1508.8, -1428.8, 1512.9, { hw: 4, strip: 1.25, sett: true, walls: 'lacplesa', lay: 1, lamps: 1 }],
  [850636309, -1415.1, 1504.8, -1421.8, 1508.8, { hw: 4, strip: 1.25, sett: true, walls: 'lacplesa', lay: 1, lamps: 1 }],
  [1101316767, -1306.9, 1438.8, -1415.1, 1504.8, { hw: 4, strip: 1.25, sett: true, walls: 'lacplesa', lay: 1, asph: -1, lamps: 1 }],
  [1452735341, -1195.4, 1371.5, -1306.9, 1438.8, { hw: 4, strip: 1.25, sett: true, walls: 'lacplesa', lay: 1, lamps: 1 }],
  [850636311, -1089.4, 1308, -1195.4, 1371.5, { hw: 4, strip: 1.25, sett: true, walls: 'lacplesa', lay: 1, lamps: 1 }],
  [1082161798, -1013.2, 1261.8, -1089.4, 1308, { hw: 4, walls: 'lacplesa', lay: 1, centre: true, lamps: 1 }],
  [519060585, -984.4, 1243, -1013.2, 1261.8, { hw: 4, walls: 'lacplesa', lay: 1, lamps: 1 }],
  [551382828, -975, 1237.5, -984.4, 1243, { hw: 4.3, walls: 'lacplesa', lay: 1, lamps: 1 }],
  [551378210, -899.1, 1190.7, -975, 1237.5, { hw: 4.3, walls: 'lacplesa', lay: 1, centre: true, lamps: 1 }],
  [1057256794, -851.3, 1161.9, -899.1, 1190.7, { hw: 4.3, walls: 'lacplesa', lay: 1, lamps: 1 }],
  [22753692, -652.2, 1041.3, -851.3, 1161.9, { hw: 3.4, walls: 'lacplesa', lay: 1, asph: 1, centre: true, lamps: 1 }],
  /* Vienības iela in front of the Unity House, from Rīgas iela to Saules iela (OSM ways 233139569 and the one-way link
     1025572401 into the node: surface=paved, motor_vehicle=destination): a shared street paved wall to wall with the
     tram rails flush in it (Mapillary panoramas, July 2021). No asphalt, kerb, sidewalk or line; the landmark lays the
     floor (src/landmarks/vienibas-rigas.js). */
  [233139569, -1486.4, 1394.6, -1528.0, 1333.1, { paved: true }],
  [1025572401, -1528.0, 1333.1, -1539.7, 1330.4, { paved: true }],
];
/* Nodes of 18. novembra iela, from the same reading (x, z on the centre line of a carriageway):
   - SIGNALS: traffic lights. 'j' a node highway=traffic_signals (at a junction, or on each one-way carriageway before
     it), 'p' a crossing=traffic_signals (a signalled pedestrian crossing, which stops the traffic too). Nodes within 35 m
     of each other make one signalled junction.
   - CROSSINGS: the pedestrian crossings on the carriageway, true where marked (crossing=marked, zebra, uncontrolled or
     traffic_signals unless markings=no), false where OSM says unmarked. They replace the zebras guessed from footways on
     this street. */
const SIGNALS = [
  [143.9, 262.9, 'j'], [673.8, -303.8, 'j'], [-127, 428.2, 'j'], [-12.4, 418.9, 'p'],   // Smilšu iela at Jelgavas, Valkas and Kauņas iela; the crossing before the roundabout
  [-1480.4, 903.1, 'j'],   // Kandavas iela and Cietokšņa iela, with the zebras over all four arms
  [-805.6, 1518.6, 'j'], [-814.4, 1524.7, 'j'], [-913.7, 1338.7, 'j'], [-918.6, 1330.4, 'j'], [-928.3, 1336.7, 'j'], [-1027.7, 1146.4, 'j'], [-1038.8, 1153.2, 'j'],   // Viestura iela at Raiņa, Imantas and Saules iela
  [-1366.9, 1612.6, 'j'], [-1371.4, 1605.1, 'j'],   // Vienības iela at Imantas iela, whose two carriageways cross it
  [-730.5, 1667.8, 'j'], [-705.4, 1684.3, 'j'], [-704.8, 1709.6, 'j'], [-694.5, 1705.3, 'j'], [-20.9, 1323.7, 'j'], [210.2, 1074.7, 'j'],
  [336.8, 938.7, 'j'], [583.3, 675.2, 'j'], [707.5, 542.8, 'j'], [841.4, 398.9, 'j'], [974.3, 255.4, 'j'], [1135.3, 139.3, 'j'],
  [2504.1, -646.9, 'j'], [3160.4, -955.8, 'j'],
  [-1187.8, 1890.2, 'p'], [-1183.3, 1898.1, 'p'], [-727.5, 1693.8, 'p'], [-714.5, 1714.2, 'p'], [-695.3, 1680.0, 'p'], [-685.9, 1701.5, 'p'],
  [13.5, 1286.5, 'p'], [202.6, 1083.0, 'p'], [217.2, 1067.5, 'p'], [326.1, 950.2, 'p'], [351.3, 923.4, 'p'], [576.1, 682.8, 'p'],
  [591.4, 666.4, 'p'], [700.8, 549.9, 'p'], [715.2, 534.7, 'p'], [833.0, 408.0, 'p'], [849.6, 390.3, 'p'], [968.3, 261.8, 'p'],
  [982.0, 247.4, 'p'], [1113.1, 151.9, 'p'], [1152.7, 128.9, 'p'], [2517.1, -653.3, 'p'], [3171.9, -960.9, 'p'],
];
const CROSSINGS = SIGNALS.filter(s => s[2] === 'p').map(s => [s[0], s[1], true]).concat([
  [-440.0, 1544.4, true], [-428.7, 1567.5, true], [-423.8, 1577.4, true], [-423.1, 1537.6, true], [1413.5, -20.9, true],
  [2194.4, -469.9, true], [3601.7, -1161.9, true], [4011.8, -1353.9, true], [4342.3, -1732.7, true],
  [-507.1, 1572.7, false], [-347.1, 1502.8, false],
]);
/* The pedestrian crossings around Latgales iela and its two roundabouts (OSM highway=crossing nodes in x −1250…−230,
   z −1450…−1080, November 2026), the same way: true where marked. Within 6 m of one the zebras guessed from footways
   are dropped, so the unmarked ones (false) leave none. */
const CROSSINGS_LAT = [
  [-758, -1444.2, true], [-1104.8, -1139.1, true], [-325.2, -1398.5, true], [-283.6, -1207.7, true], [-336.5, -1193.7, true], [-278.2, -1123, true],
  [-265.6, -1162.3, true], [-295.9, -1260.8, true], [-780.2, -1442.9, true], [-1075.8, -1257, true], [-1081.5, -1269.1, true], [-1137.9, -1309.4, true],
  [-1167.9, -1222, true], [-1055.2, -1130.3, true], [-359.1, -1152.9, true], [-326.5, -1199.1, true],
  [-757.1, -1431, false], [-341.9, -1424.9, false], [-796.2, -1380, false], [-255.9, -1409.1, false], [-1151.9, -1328.8, false],
];
// Parādes iela and the streets that cross it, the same way (OSM nodes with crossing:markings=zebra, November 2026)
const CROSSINGS_PAR = [
  [-1354.3, 1110.7], [-1349.6, 1099], [-1371.9, 1083.3], [-1372.5, 1096.8], [-1470.7, 1158.2], [-1463, 1171.1], [-1581.6, 1227.7], [-1592.3, 1223.1],
  [-1604.2, 1230.1], [-1602.6, 1244.9], [-1663.7, 1282.3], [-1687.7, 1308.1], [-1778.5, 1347.4], [-1807, 1356], [-1807.8, 1364.5], [-1913.1, 1427.3],
  [-1985.4, 1529.8], [-1985.2, 1543.8],
].map(p => [...p, true]);
// Valkas iela, the same way (OSM nodes, December 2026): the zebras, then the crossings with no markings
const CROSSINGS_VAL = [
  [666, -310.5], [667.4, -297], [680.5, -311.3], [682.1, -298.7], [842.8, -145.9], [944.3, -50.3], [1011, 15.1], [1126.2, 126.5], [1147.9, 157.8], [1213.1, 209.6],
  [1302.7, 279.1], [1377.2, 337], [1381.3, 356.2], [1403.1, 361.4],
].map(p => [...p, true]).concat([
  [484.1, -484.3], [494.8, -473.8], [579.7, -381.3], [592.2, -394.1], [756.4, -211.4], [808.1, -188.1], [856.4, -142], [844, -128], [929.2, -46.5], [1012.1, 32.9],
].map(p => [...p, false]));
// Saules iela and the streets that cross it, the same way (OSM nodes with crossing=marked or a zebra and the orthophoto, December 2026)
const CROSSINGS_SAU = [
  [-1810, 1612.9], [-1586.3, 1486.8], [-1579.5, 1482.7], [-1490.3, 1427.3], [-1487.5, 1406.9], [-1356.6, 1345.3], [-1358, 1354.5], [-1366.7, 1339.6], [-1254.5, 1284.8], [-1243.9, 1278.1],
  [-1246.4, 1286.4], [-1251.9, 1276.9], [-1143.1, 1218.4], [-1132.3, 1211.9], [-1140.6, 1209.9], [-1135.4, 1219.6], [-1044.7, 1156.9], [-1034.3, 1160.7], [-1024, 1153.7], [-1021.9, 1142.9], [-1029.9, 1142],
  [-955.6, 1095.7], [-947.7, 1108.5],
].map(p => [...p, true]);
const near = (x, z, a, b) => Math.abs(x - a) < 1.5 && Math.abs(z - b) < 1.5;
// the tags of the street line pts (flat x, z pairs), or null
function streetTags(pts) {
  const n = pts.length; if (n < 4) return null; const ax = pts[0], az = pts[1], bx = pts[n - 2], bz = pts[n - 1];
  for (const t of TAGS) if ((near(ax, az, t[1], t[2]) && near(bx, bz, t[3], t[4])) || (near(ax, az, t[3], t[4]) && near(bx, bz, t[1], t[2]))) return t[5];
  return null;
}

// Imantas iela and the streets that cross it, the same way (OSM nodes, December 2026); no markings at the drives by 11 and 4
const CROSSINGS_IMA = [
  [-1465.7, 1662.7], [-1461.5, 1669.6], [-1477.4, 1661.5], [-1463.9, 1681.2], [-1475.5, 1678.3], [-1479.8, 1671], [-1385.6, 1614.2], [-1381.4, 1621.5], [-1351.5, 1603.2], [-1356.1, 1595.4],
  [-1374.1, 1600.6], [-1363.2, 1618.6], [-1255.7, 1545.5], [-1260.2, 1537.9], [-1236.9, 1533.9], [-1241.6, 1526.3], [-1255.3, 1526.6], [-1243.7, 1545.4], [-1144.9, 1478.8], [-1149.8, 1470.8],
  [-1124.1, 1466], [-1128.8, 1458.2], [-1131.5, 1478.2], [-1142.9, 1459.8], [-1034, 1411.6], [-1038.7, 1403.8], [-1018.8, 1391.8], [-1014.1, 1399.6], [-1020.1, 1411.2], [-1031.7, 1391.8],
  [-934.5, 1340.7], [-930, 1348.4], [-931.9, 1331.2], [-924.9, 1320.3], [-919.9, 1350.8], [-910.1, 1344.7], [-916.8, 1320.7],
].map(p => [...p, true]).concat([[-1434.1, 1636, false], [-1503.8, 1703.5, false]]);

export { CROSSINGS, CROSSINGS_IMA, CROSSINGS_LAT, CROSSINGS_PAR, CROSSINGS_SAU, CROSSINGS_VAL, SIGNALS, streetTags };

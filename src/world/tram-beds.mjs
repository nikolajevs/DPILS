/* ---------- what the tram tracks lie in ----------
   From photographs taken out of the cab of the tram along the whole network (Mapillary, summer 2020; the streets that were
   dug up then: 2021–2022), one point every 130 m or so. A stretch of track takes the kind of the nearest point; where it
   lies in a carriageway it is flush in the asphalt whatever the point says (src/world/tracks.js).
     P  pavers from edge to edge, the rails a finger over them: 18. novembra iela, the streets rebuilt in 2020–2021
     G  grass and trodden earth up to the heads of the rails, no sleeper to be seen: most of the lines
     S  the sleepers show, in grass and gravel: parts of the line to Stropi and of the northern one, a few places elsewhere
     B  the sleepers in bare gravel: the line through the wood to Stropi */
const TRAM_BEDS = [
  [174, 1129, 'P'], [85, 1225, 'P'], [268, 1030, 'P'], [435, 850, 'P'], [525, 755, 'P'], [618, 656, 'P'], [712, 555, 'P'], [806, 455, 'P'], [899, 355, 'P'], [991, 255, 'P'], [1201, 120, 'P'],
  [-1424, 1142, 'P'], [-1317, 1065, 'P'], [-1241, 1801, 'P'], [-1308, 1689, 'P'], [-1376, 1577, 'P'], [-1444, 1462, 'P'],
  [279, 894, 'G'], [181, 801, 'G'], [82, 708, 'G'], [8, 596, 'G'], [-4, 464, 'S'], [-15, 327, 'S'], [-29, 154, 'G'], [-41, 22, 'G'], [-53, -108, 'G'], [-64, -238, 'G'], [-154, -332, 'S'],
  [-322, -315, 'G'], [-348, -444, 'G'], [-360, -573, 'G'], [-372, -703, 'G'], [-385, -833, 'G'], [-397, -963, 'G'], [-409, -1095, 'G'], [-488, -1284, 'G'],
  [-13, 1320, 'G'], [-363, 1535, 'G'], [-491, 1581, 'G'], [-616, 1622, 'G'], [-737, 1672, 'G'], [-863, 1726, 'G'], [-990, 1779, 'G'], [-1115, 1833, 'S'], [-1546, 1221, 'G'], [-1219, 1843, 'G'],
  [-1215, 980, 'G'], [-1113, 893, 'G'], [-1011, 807, 'G'], [-1388, 1046, 'P'], [-1405, 1016, 'G'], [-1536, 793, 'G'], [-1606, 673, 'G'], [-1705, 584, 'G'], [-1828, 528, 'G'], [-1949, 477, 'G'], [-2165, 460, 'G'], [-2291, 420, 'G'],
  [1318, 56, 'S'], [1431, -9, 'G'], [1550, -78, 'G'], [1668, -147, 'S'], [1787, -216, 'S'], [1906, -285, 'S'], [2119, -413, 'S'], [2234, -481, 'S'], [2351, -550, 'S'], [2466, -615, 'G'],
  [2585, -671, 'G'], [2703, -726, 'G'], [2827, -785, 'G'], [2950, -844, 'G'], [3073, -901, 'G'], [3198, -957, 'G'], [3290, -1051, 'G'], [3244, -1177, 'G'], [3193, -1301, 'G'], [3145, -1430, 'G'],
  [3112, -1558, 'G'], [3072, -1691, 'G'], [2993, -1796, 'G'], [2861, -1782, 'G'], [2731, -1769, 'B'], [2710, -1901, 'B'], [2732, -2036, 'B'], [2754, -2171, 'B'], [2776, -2306, 'B'], [2637, -2493, 'B'],
  [1072, 81, 'G'], [977, -10, 'G'], [883, -99, 'S'], [787, -190, 'G'], [688, -288, 'G'], [765, -398, 'G'], [820, -517, 'G'], [804, -654, 'G'], [791, -789, 'S'],
  [879, -891, 'S'], [968, -986, 'S'], [1057, -1084, 'S'], [1134, -1188, 'S'], [1208, -1298, 'S'], [1282, -1407, 'S']
];
function tramBed(x, z) {
  let k = 'G', best = 400;
  for (const [a, b, kind] of TRAM_BEDS) { const d = Math.hypot(a - x, b - z); if (d < best) { best = d; k = kind; } }
  return k;
}
export { tramBed };

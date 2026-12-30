/* ---------- the colours of the cars of the city ----------
   The cars that stand about the city (server/city-cars.mjs) come in the colours such cars had; a car of a garage keeps the
   colour of its model. The number of a car tells its colour, the same on every page, so nothing of it goes over the
   network. PAINTS: [how often, the colour as on the screen (0–255; null: the model's own), metal: how much of the shine of
   metal is left to it (1: metallic paint; the plain enamel of a Soviet car has next to none)]. How the colour is laid:
   src/render/metal.js, what of a car is paint: tools/car-paint.mjs. */
import { CITY_ID } from '../../server/vehicles.mjs';

const PAINTS = {
  car_vaz2107: [[2, null], [3, [226, 224, 214], 0.1], [3, [196, 178, 138], 0.1], [3, [104, 22, 28], 0.15], [2, [168, 32, 26], 0.1], [3, [34, 52, 98], 0.15], [2, [92, 134, 164], 0.1], [2, [36, 70, 52], 0.15], [2, [214, 168, 52], 0.1], [1, [122, 70, 36], 0.1], [1, [26, 27, 30], 0.2]],
  car_gaz24: [[2, null], [3, [22, 23, 26], 0.3], [3, [222, 216, 198], 0.1], [2, [116, 142, 160], 0.15], [2, [176, 156, 118], 0.1], [2, [92, 26, 30], 0.2], [2, [120, 124, 126], 0.3], [1, [40, 58, 88], 0.2], [1, [198, 164, 56], 0.1]],
  car_uaz469: [[4, null], [2, [142, 126, 90]], [2, [86, 100, 108]], [2, [52, 66, 42]], [1, [150, 150, 142]], [1, [62, 78, 102]], [1, [110, 58, 40]]],
  car_niva: [[2, null], [2, [172, 128, 70]], [2, [120, 30, 28]], [2, [176, 44, 30]], [2, [46, 66, 104]], [2, [58, 88, 66]], [2, [204, 160, 58]], [1, [112, 146, 166]], [1, [104, 106, 104]]],
  car_niva1600: [[3, null], [3, [218, 212, 196]], [2, [150, 34, 30]], [2, [42, 74, 120]], [2, [56, 92, 62]], [2, [126, 156, 172]], [1, [186, 92, 38]], [1, [58, 60, 62]]],
  car_outlander: [[2, null], [3, [168, 20, 20], 1], [2, [24, 62, 146], 1], [2, [214, 164, 20], 1], [2, [34, 92, 44], 1], [2, [210, 212, 212], 1], [1, [30, 31, 34], 1], [2, [84, 88, 58], 1]],
};
const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

// the place in PAINTS[kind] of the colour of the car `id`; −1: the model's own
function paintOf(id, kind) {
  const list = PAINTS[kind]; if (!list || !(id >= CITY_ID)) return -1;
  let h = Math.imul(id - CITY_ID + 1, 0x9E3779B1); h = Math.imul(h ^ (h >>> 15), 0x85EBCA6B); h = (h ^ (h >>> 13)) >>> 0;
  let at = h / 4294967296 * list.reduce((s, p) => s + p[0], 0);
  const i = list.findIndex(p => (at -= p[0]) < 0); return i < 0 || !list[i][1] ? -1 : i;
}
// what the colour of the model (base, 0–255) is multiplied by, in linear light, to become the paint; metal as above
function tintOf(kind, i, base) { const [, to, metal = 1] = PAINTS[kind][i]; return { tint: to.map((v, k) => lin(v / 255) / lin(base[k] / 255)), metal }; }

export { PAINTS, paintOf, tintOf };

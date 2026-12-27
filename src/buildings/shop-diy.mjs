/* ---------- what stands in a builders' store (Depo, Stacijas iela 129K) ----------
   The hall is laid out in the lines of its own walls: u along the front, v into the yard behind it, metres from the corner o
   (src/landmarks/depo-plan.mjs). High racks run away from the front in the sales hall, the tills stand between the two
   entrances under the board with the name, sheets and beams lie along the yard, the western part behind a partition holds
   the heavy goods. Everything keeps off the lanes and the doors as in the other shops (shop-layout.mjs Floor).
   A high rack: kind KIND.high, c: what lies in it (GOODS of shop-things.js), sign: the name of the department or none. */
import { Floor, KIND } from './shop-layout.mjs';

const RACK = { hb: 1.05, ht: 5.4 };
// the departments from west to east: up to which u, what lies there, the board over them
const DEPT = [[66, 3, 'remontam'], [84, 1, 'instrumenti'], [100, 0, 'remontam'], [122, 4, 'tech'], [142, 2, 'homeS'], [160, 5, 'homeS'], [999, 6, 'darzam']];

function layoutDiy({ id, inner, doors, lanes, ceil, frame }) {
  const F = new Floor({ id, inner, doors, lanes, ceil }), K = KIND, { o, u: [ux, uz], v: [vx, vz] } = frame, at = (u, v) => [o[0] + ux * u + vx * v, o[1] + uz * u + vz * v];
  // along: the thing runs along u (else along v)
  const put = (u, v, along, ha, hb, ht, kind, c, gap, m) => { const [x, z] = at(u, v); return along ? F.put(x, z, ux, uz, ha, hb, ht, kind, c, gap, m) : F.put(x, z, vx, vz, ha, hb, ht, kind, c, gap, m); };
  const rack = (u, v, along, ha, c, sign) => { const p = put(u, v, along, ha, RACK.hb, RACK.ht, K.high, c, 1.5, 0.5); if (p && sign) p.sign = sign; return p; };
  // the partition before the western hall, two wide ways through it
  for (const [a, b] of [[-90, -60], [-53, -30], [-24, -21]]) { const [x, z] = at(46.8, (a + b) / 2); F.add({ cx: x, cz: z, ux: vx, uz: vz, ha: (b - a) / 2, hb: 0.1, y0: 0, ht: ceil, kind: K.wall, c: 1 }); }
  // the tills between the entrances, the trolleys, the desk
  for (let k = 0; k < 9; k++) put(118.5 + k * 2.9, -84.5, false, 1.55, 0.55, 1.35, K.till, k % 9, 0.7, 0.5);
  for (let k = 0; k < 4; k++) put(118 + k * 5.2, -95.2, true, 2.1, 0.42, 1.05, K.trolleys, 0, 0.4, 0.25);
  put(143.4, -86, false, 1.6, 0.4, 1.1, K.desk, 1, 0.8, 0.5);
  // the racks of the sales hall, away from the front in three blocks
  let dept = null;
  for (let u = 52; u < 190; u += 5.7) {
    const [, c, name] = DEPT.find(d => u < d[0]), first = dept !== name + c; dept = name + c;
    for (const [i, [a, b]] of [[-85.5, -70], [-66, -48], [-44, -25.5]].entries()) {
      if (i === 0 && u > 98 && u < 154) continue;   // the square before the tills
      rack(u, (a + b) / 2, false, (b - a) / 2, c, i === 1 || first ? name : null);
    }
  }
  // the goods of the week on pallets round the square
  for (let u = 118; u < 152; u += 3.4) for (const v of [-78, -74]) put(u, v, true, 0.6, 0.5, 1.15, K.pallet, 1 + Math.round(u) % 3, 0.9, 0.6);
  // sheets, beams and doors along the yard
  for (let u = 53; u < 186; u += 12.4) for (const v of [-16.5, -9.5]) rack(u + 3, v, true, 5.2, 7, v < -12 ? 'remontam' : null);
  // the heavy goods in the west
  for (const u of [5.6, 11.4, 17.2, 31, 36.8, 42]) for (const [a, b] of [[-66, -49], [-45, -28], [-24, -8]]) rack(u, (a + b) / 2, false, (b - a) / 2, u < 20 ? 6 : 7, null);
  for (const u of [33, 37, 41]) for (const v of [-75, -71.5]) put(u, v, true, 0.6, 0.5, 1.6, K.pallet, 0, 0.8, 0.5);
  // the columns of the frame, where nothing stands
  for (let u = 58; u < 190; u += 11.4) for (const v of [-68, -46, -21.3]) put(u + 0.1, v, true, 0.17, 0.17, ceil, K.column, 0, 0.12, 0.3);
  F.zones.push({ kind: 'diy' });
  return F;
}

/* K SENUKAI, Kraujas iela 2: the front on v = 0, the hall behind it on v < 0 (src/landmarks/ksenukai-plan.mjs). The heavy goods
   behind the western gate, the tills beside the drum of the entrance, the racks of the sales hall in three blocks, sheets and
   beams along the back, building materials by the eastern gate */
const KS_DEPT = [[56, 3, 'remontam'], [70, 1, 'instrumenti'], [84, 0, 'instrumenti'], [98, 4, 'tech'], [106, 2, 'homeS'], [999, 7, 'remontam']];
function layoutKsenukai({ id, inner, doors, lanes, ceil, frame }) {
  const F = new Floor({ id, inner, doors, lanes, ceil }), K = KIND, { o, u: [ux, uz], v: [vx, vz] } = frame, at = (u, v) => [o[0] + ux * u + vx * v, o[1] + uz * u + vz * v];
  const put = (u, v, along, ha, hb, ht, kind, c, gap, m) => { const [x, z] = at(u, v); return along ? F.put(x, z, ux, uz, ha, hb, ht, kind, c, gap, m) : F.put(x, z, vx, vz, ha, hb, ht, kind, c, gap, m); };
  const rack = (u, v, along, ha, c, sign) => { const p = put(u, v, along, ha, RACK.hb, 5.2, K.high, c, 1.5, 0.5); if (p && sign) p.sign = sign; return p; };
  // the partition before the heavy goods, two ways through it
  for (const [a, b] of [[-77, -58], [-51, -22], [-15, -1]]) { const [x, z] = at(38, (a + b) / 2); F.add({ cx: x, cz: z, ux: vx, uz: vz, ha: (b - a) / 2, hb: 0.1, y0: 0, ht: ceil, kind: K.wall, c: 1 }); }
  for (const u of [28, 33.6]) for (const [a, b] of [[-72, -56], [-51, -36], [-31, -16]]) rack(u, (a + b) / 2, false, (b - a) / 2, u < 30 ? 7 : 6, null);
  for (const v of [-66, -58, -50]) put(13.4, v, false, 2.6, 0.6, 1.6, K.pallet, 0, 0.8, 0.5);
  put(33.5, -7, true, 1.6, 0.4, 1.1, K.desk, 1, 0.8, 0.5);
  // the tills, the trolleys and the desk by the drum
  for (let k = 0; k < 7; k++) put(80.5 - k * 2.9, -7.6, false, 1.55, 0.55, 1.35, K.till, k % 9, 0.7, 0.5);
  for (let k = 0; k < 3; k++) put(96.5 + k * 3.4, -1.6, true, 1.5, 0.42, 1.05, K.trolleys, 0, 0.4, 0.25);
  put(98.5, -8.5, true, 1.8, 0.4, 1.1, K.desk, 1, 0.8, 0.5);
  // the goods of the week before the entrance
  for (let u = 85.6; u < 94; u += 3.4) for (const v of [-10, -13.6]) put(u, v, true, 0.6, 0.5, 1.15, K.pallet, 1 + Math.round(u) % 3, 0.9, 0.6);
  let dept = null;
  for (let u = 42.5; u < 118; u += 5.6) {
    const [, c, name] = KS_DEPT.find(d => u < d[0]), first = dept !== name + c; dept = name + c;
    for (const [i, [a, b]] of [[-29, -14.5], [-48, -33], [-64, -52]].entries()) rack(u, (a + b) / 2, false, (b - a) / 2, c, i === 1 || first ? name : null);
  }
  for (let u = 44; u < 104; u += 12.4) rack(u + 3, -71, true, 5.2, 7, 'remontam');
  for (let u = 45.3; u < 116; u += 11.2) for (const v of [-12.2, -31, -50, -66.5]) put(u, v, true, 0.17, 0.17, ceil, K.column, 0, 0.12, 0.3);
  F.zones.push({ kind: 'diy' });
  return F;
}

export { layoutDiy, layoutKsenukai };

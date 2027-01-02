// Walk the generated plans with the player's footprint. All heights here are
// relative to the floor, so this needs neither a renderer nor the terrain map.
import assert from 'node:assert/strict';
import { FUEL_DROP } from '../src/landmarks/fuel-plan.mjs';
import { landmarkPlans } from '../src/landmarks/hand-plans.mjs';
import { SERVICE_DROP } from '../src/landmarks/service-plan.mjs';
import { loadBuildingPlans, loadWorld } from './city-world.mjs';
import { SegGrid } from '../src/core/seg-grid.mjs';
import { CAGE_W, WIN, houseBarriers, houseOpen } from '../src/buildings/houses.mjs';
import { bboxOf, floorLevel, hallWalls, obb, pip } from '../src/buildings/warehouses.mjs';
import { footprintHoles } from '../src/buildings/passage-holes.mjs';
import { FS, noHouse } from '../src/fortress/works.mjs';
import { CIETOKSNA, IMANTAS, JATNIEKU, JELGAVAS, KANDAVAS, KAUNAS, LACPLESA, PARADES, PIEKRASTES, RIGAS, SAULES, SMILSU, SPORTA, STACIJAS, VALDEMARA, VALKAS, VARSAVAS, VIENIBAS, VIESTURA, townOf } from '../src/fortress/town-houses.mjs';

// At a grid boundary near() can return the same wall twice. A correction at a
// corner must neither multiply the previous push nor move along the other wall.
const corner = new SegGrid(20), body = { x: 0.18, z: 0.18 };
corner.add(0, -2, 0, 2, 0, 0);
corner.add(-2, 0, 2, 0, 0.06, 0);
corner.pushOut(body, 0.45, () => true);
assert.ok(Math.hypot(body.x - 0.45, body.z - 0.51) < 1e-6);

const { C, halls, homes, shops, other } = loadBuildingPlans();
assert.ok(homes.size > 6000);
// Fixed bearings are independent of the order of the footprint vertices.
for (const [id, count, east, south] of [
  [87, 4, -1, -1],   // Jātnieku 85
  [193, 4, 1, 1],    // Kandavas 4, shed beside the last entrance
  [216, 4, -1, 0],   // Cietokšņa 63
  [867, 5, 1, -1], [2940, 5, 1, -1], [2941, 4, 1, -1], [4718, 1, 1, 0], // Tartu 2, 4, 6, 17
  [4964, 2, 1, 1], [9898, 1, -1, 1]  // Imantas 2, 4
]) {
  const p = homes.get(id);
  assert.equal(p?.doors.length, count, `missing entrance in ${id}`);
  assert.ok(p.doors.every(d => d.nx * east + d.nz * south > 0.8 * Math.hypot(east, south)), `wrong side in ${id}`);
}
for (const id of [211, 287, 288, 2295]) assert.ok(homes.get(id)?.layout?.through, `lost second entrance in ${id}`);
assert.equal(homes.get(193).doors.find(d => d.x < -1590)?.flats, '1-18');
let mapped = 0;
for (const p of homes.values()) {
  if (!p.layout && !p.kim) continue;
  for (const d of p.doors) {
    // Sample the approach with the player's width, including the threshold.
    for (let i = -4; i <= 10; i++) for (const w of [-0.45, 0, 0.45]) {
      assert.ok(!other(p.id, d.x + d.nx * i * 0.3 + d.tx * w, d.z + d.nz * i * 0.3 + d.tz * w), `blocked porch in ${p.id}`);
    }
  }
  if (!p.layout) continue;
  mapped++;
  const { count, through, side, end, flats } = p.layout, o = obb(p.ring || p.outer);
  const nx = side * (end ? -o.ux : -o.uz), nz = side * (end ? -o.uz : o.ux);
  const ents = p.doors.filter(d => !d.shop);
  assert.equal(p.cages.length, count, `stair count in ${p.id}`);
  assert.equal(ents.length, count * (through ? 2 : 1), `entrance count in ${p.id}`);
  assert.ok(!flats.length || flats.length === count);
  for (let i = 0; i < count; i++) {
    const pair = ents.filter(d => d.section === i);
    const front = pair.filter(d => d.cv !== false);
    assert.equal(front.length, 1, `missing stair for section ${i} in ${p.id}`);
    if (through) assert.equal(pair.length, 2, `unpaired doors in ${p.id}`);
    for (const d of pair) {
      assert.ok((nx * d.nx + nz * d.nz) * (d === front[0] ? 1 : -1) > 0.6, `wrong facade in ${p.id}`);
      assert.equal(d.flats, flats[i]);
      if (d.flats) assert.match(d.flats, /^(?:\d+(?:-\d+)?|-)$/);
    }
  }
}
assert.ok(mapped >= 360, 'missing entrance layouts after city data change');   // a house that gets a description (town-houses.mjs) has its entrances there and leaves this count
// A 10 m slope across a one-storey building used to put its floor above the roof.
const bank = { inner: [0, 0, 20, 0, 20, 20, 0, 20], yb: 0.8 };
assert.equal(floorLevel(bank, 32.5, (x, z) => 30 + z / 2), 40.03);
let doors = 0, openings = 0, flights = 0, windows = 0;
for (const p of homes.values()) {
  if (p.hand) continue;   // the arsenals of the fortress and its smithy: tools/fort-test.mjs goes through their halls
  const walls = new SegGrid(6), top = [], bottom = [];
  function segment(x0, z0, x1, z1, radius, hi, lo) {
    walls.add(x0, z0, x1, z1, radius, 0);
    top.push(hi); bottom.push(lo);
  }
  for (const w of hallWalls(p)) segment(...w, 0, Infinity, -Infinity);
  houseBarriers(p, 0, segment);
  function free(x, z, y) {
    let clear = true;
    walls.near(x, z, 0.51, (i, d) => {
      if (bottom[i] < y + 1.9 && top[i] > y + 0.05 && d < 0.45 + walls.s[6 * i + 4] - 1e-5) clear = false;
    });
    return clear;
  }
  const wh = houseOpen(p, 0, -p.yb);
  // An inside pane uses the real opening and either a sash count or the exact facade mask.
  // In particular, keep the metadata when joining the wings of a standard block.
  for (const w of p.wins) {
    assert.ok(w.s1 > w.s0 && w.y1 > w.y0, `degenerate window in ${p.id}`);
    if (p.ser) {
      assert.ok([0, 1, 2, 3].includes(w.panes), `no window divisions in ${p.id}`);
      if (!w.panes) assert.equal(w.cw, 15, 'continuous glass belongs to a stairwell');
    } else if (p.town) {   // a house inside the fortress or on Rīgas iela: its windows as described (src/fortress/town-houses.mjs), each on one storey
      assert.ok([1, 2, 3].includes(w.panes), `no window divisions in ${p.id}`);
      assert.ok(w.y0 > p.yb + w.cf * p.fh && w.y1 < p.yb + (w.cf + 1) * p.fh, `a window across a floor in ${p.id}`);
    } else {
      const rect = WIN[p.arow]?.[w.col];
      assert.ok(rect, `no facade glass for a window in ${p.id}`);
      assert.ok(Math.abs((w.y1 - w.y0) / p.fh - (rect[3] - rect[1]) / 256) < 1e-6);
    }
    windows++;
  }
  assert.ok(p.doors.length, `house ${p.id} has no entrance`);
  assert.ok(p.block || p.rooms.length <= 2, `too many rooms in home ${p.id}`);
  assert.ok(p.furn.every(f => (p.indus || p.shop || p.doors.some(d => d.shop)) && f.y0 === 0 && f.kind === 7), `furniture in ${p.id}`);
  assert.ok(!wh.pf.slice(1).some(f => f.some(q => q.kind === 5)), `furniture upstairs in ${p.id}`);
  for (const d of p.doors) {
    for (const a of [-0.35, 0, 0.4, 0.85, 1.15]) {
      assert.ok(free(d.x - d.nx * a, d.z - d.nz * a, (d.lo ?? p.yb) - p.yb), `blocked entrance in ${p.id}`);
    }
    if (p.floors > 1) assert.ok(!free(d.x - d.nx * 0.42, d.z - d.nz * 0.42, p.fh), `open facade above door in ${p.id}`);
    doors++;
  }
  for (const d of p.parts) if (d.door) {
    assert.ok(2 * d.ha >= 2, `narrow door in ${p.id}`);
    for (const a of [-0.6, 0, 0.6]) assert.ok(free(d.cx - d.uz * a, d.cz + d.ux * a, d.y0 - 2.1), `blocked doorway in ${p.id}`);
    openings++;
  }
  for (let k = 1; k < p.floors; k++) assert.ok(wh.slabs[k].holes?.length, `no stairs to floor ${k + 1} of ${p.id}`);
  for (const s of p.flights) if (!s.entry) {
    const steps = Math.ceil((2 * s.ha + 1.2) / 0.25);
    for (let i = 0; i <= steps; i++) {
      const a = (2 * s.ha + 1.2) * (i / steps - 0.5);
      const x = s.cx + s.ux * a, z = s.cz + s.uz * a;
      const y = s.y0 + (s.y1 - s.y0) * Math.max(0, Math.min(1, 0.5 + a / (2 * s.ha)));
      assert.ok(pip(x, z, p.inner) && free(x, z, y), `blocked stairs in ${p.id} at ${y} m`);
    }
    if (s.cage != null) {
      const o = p.doors[s.cage].o || p.o, lane = (s.k % 2 ? 1 : -1) * CAGE_W / 2;
      for (const end of [-1, 1]) {
        const a = end * (s.ha + 0.8), y = end > 0 ? s.y1 : s.y0;
        const exit = side => [0, 0.25, 0.5, 0.75, 1].every(t => {
          const offset = (side * (CAGE_W + 0.7) - lane) * t;
          return free(s.cx + s.ux * a + o.ux * offset, s.cz + s.uz * a + o.uz * offset, y);
        });
        assert.ok(exit(-1) || exit(1), `sealed landing in ${p.id} at ${y} m`);
      }
    }
    flights++;
  }
}
// Rīgas, Parādes, Valkas, Saules, Imantas, Krišjāņa Valdemāra, Lāčplēša, Kandavas, Cietokšņa, Viestura, Sporta, Vienības, Stacijas, Smilšu, Varšavas, Jelgavas, Kauņas and Piekrastes iela (src/landmarks/rigas-data.mjs, parades-data.mjs, valkas-data.mjs, saules-data.mjs, imantas-data.mjs, valdemara-data.mjs, lacplesa-data.mjs, kandavas-data.mjs, cietoksna-data.mjs, viestura-data.mjs, sporta-data.mjs, vienibas-data.mjs, stacijas-data.mjs, smilsu-data.mjs, varsavas-data.mjs, jelgavas-data.mjs, kaunas-data.mjs, piekrastes-data.mjs): every description finds its house, and all open but Rīgas iela 59E, too small for a stair, the garage
// of Valkas iela 18. novembra 193V, Krišjāņa Valdemāra iela 21 and Vienības iela 11 over their driveways, the gymnasium at Cietokšņa iela 33, Lāčplēša iela 39B, 5.7 m wide, on Cietokšņa iela two sheds, 37, 6 m wide, and 42A and 46 over their driveways, Viestura iela 86, 5.9 m wide, the house of brick at Sakņu iela 16/18 over its driveway, and the shops 1.3 m deep before the ground floor of Stadiona iela 2, on Varšavas iela a garage, a water tower and a house over its driveway, on Jelgavas iela a shed in a garden, the tower of the level crossing, an office on its terrace and two great halls, on Kauņas iela its garages and sheds and three workshops of the works, on Piekrastes iela the gate house and the guard's office, 5 m wide
{
  const found = new Map(); C.b.forEach((rec, id) => { const T = townOf(rec); if (T?.street) { assert.ok(!found.has(T), `two houses for ${T.key}`); found.set(T, id); } });
  const S = [...RIGAS, ...PARADES, ...VALKAS, ...SAULES, ...IMANTAS, ...VALDEMARA, ...LACPLESA, ...KANDAVAS, ...CIETOKSNA, ...VIESTURA, ...SPORTA, ...VIENIBAS, ...STACIJAS, ...SMILSU, ...JATNIEKU, ...VARSAVAS, ...JELGAVAS, ...KAUNAS, ...PIEKRASTES]; assert.equal(found.size, S.length);
  const shut = S.filter(T => !homes.has(found.get(T))).map(T => T.key); assert.deepEqual(shut, ['rig5039', 'val5560', 'val947', 'kva1321', 'lac2881', 'lac1803', 'lac5000', 'cie9672', 'cie1152', 'cie5178', 'cie1260', 'cie1207', 'vie5145', 'vie31456', 'spo31460', 'smi5536', 'smi5570', 'smi1582', 'var11893', 'var9637', 'var3204', 'jel14060', 'jel9616', 'jel6013', 'jel26068', 'jel3453', 'jel5488', 'kau11393', 'kau11292', 'kau13029', 'kau14254', 'kau13841', 'kau13985', 'kau11970', 'kau14988', 'kau13840', 'kau5793', 'kau5798', 'kau6280', 'kau3034', 'kau13546', 'kau12594', 'kau2961', 'kau6318', 'kau16059', 'kau14024', 'kau16135', 'kau15237', 'pie31464', 'pie31465']);
}
console.log(`houses: ${homes.size} plans, ${windows} windows, ${doors} entrances, ${openings} internal doors, ${flights} flights OK`);

// The city by the heights of its ground (−3 … +25 m): the lines of fire ask buildingAt at an absolute height. A house is
// solid at a man's height wherever it stands, a canopy on posts is open there and its plate is over it.
const world = loadWorld(), ring = d => { let x = 0, z = 0; return d.map((v, i) => (i % 2 ? z += v : x += v) / 10); };
let solid = 0, low = 0, canopies = 0; const marks = [...landmarkPlans(C.b, ring).values()], dropped = new Set([...shops.values(), ...marks].flatMap(p => p.drop));   // the canopies the shops and the landmarks draw themselves
for (const p of marks) dropped.add(p.id);   // (a landmark one can walk into: its own test, tools/latgola-test.mjs)
C.b.forEach((rec, id) => {
  const rings = rec.slice(7).filter(r => r.length >= 6); if (!rings.length || rings.length > 1 || halls.has(id) || homes.has(id) || shops.has(id) || dropped.has(id) || FUEL_DROP.has(id) || SERVICE_DROP.has(id)) return;   // a filling station or a car service stands there (tools/fuel-test.mjs, tools/service-test.mjs)
  const r = ring(rings[0]), bb = bboxOf(r), x = (bb[0] + bb[2]) / 2, z = (bb[1] + bb[3]) / 2; if (!pip(x, z, r) || noHouse(FS.gates, x, z)) return;   // (a gate or a casemate of the fortress: its rampart stands there)
  const g = world.ground(x, z), at = world.buildingAt(x, z, g + 1.6);
  if (rec[0] === 12) {
    assert.ok(!(at?.base > 0), `canopy ${id} is solid at a man's height, the ground at ${g.toFixed(1)} m`);
    const top = world.buildingAt(x, z, 200);
    if (top?.base > 0) { assert.ok(Math.abs(world.freePath([x, top.y + 2, z], [0, -1, 0], 9) - 2) < 0.02, `canopy ${id} has no plate`); canopies++; }
  } else if (!footprintHoles(id, [r]).length) {
    assert.ok(at, `house ${id} is open at a man's height, the ground at ${g.toFixed(1)} m`); solid++; if (g < -1.6) low++;
  }
});
assert.ok(canopies > 1700 && low > 50, `${canopies} canopies, ${low} houses on low ground`);
console.log(`solid at a man's height: ${solid} houses (${low} on low ground), open: ${canopies} canopies OK`);

// The windows by which the drones of a raid search the houses of several storeys (world.facadeAt, server/drone-sweep.mjs):
// each is a hole in the wall at its height and faces out; before nearly all of them there is room to hang
{
  let houses = 0, all = 0, shut = 0, room = 0, k = 0;
  for (const [id, p] of homes) {
    if (!(p.floors > 1) || k++ % 9) continue;
    const d = p.doors[0], f = d && world.facadeAt(d.x - d.nx * 1.2, d.z - d.nz * 1.2); if (!f) continue; houses++;
    assert.equal(f.floors, p.floors, `the storeys of the house ${id}`);
    for (const w of f.wins) {
      all++; assert.ok(w.f >= 0 && w.f < f.floors, `a window of the house ${id} on no storey`);
      if (world.buildingAt(w.x - w.nx * 0.1, w.z - w.nz * 0.1, w.y)) shut++;
      const x = w.x + w.nx * 3.6, z = w.z + w.nz * 3.6, r = world.roofOver(x, z); if (r == null || r < w.y) room++;
    }
  }
  assert.ok(houses > 250 && shut < all * 0.02 && room > all * 0.9, `${houses} houses, ${shut} of ${all} windows shut, room before ${room}`);
  console.log(`the windows the drones look into: ${all} of ${houses} houses OK`);
}

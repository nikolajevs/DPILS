// Walk the generated plans with the player's footprint. All heights here are
// relative to the floor, so this needs neither a renderer nor the terrain map.
import assert from 'node:assert/strict';
import { loadBuildingPlans } from '../server/world.mjs';
import { SegGrid } from '../src/core/seg-grid.mjs';
import { CAGE_W, WIN, houseBarriers, houseOpen } from '../src/buildings/houses.mjs';
import { floorLevel, hallWalls, pip } from '../src/buildings/warehouses.mjs';

// At a grid boundary near() can return the same wall twice. A correction at a
// corner must neither multiply the previous push nor move along the other wall.
const corner = new SegGrid(20), body = { x: 0.18, z: 0.18 };
corner.add(0, -2, 0, 2, 0, 0);
corner.add(-2, 0, 2, 0, 0.06, 0);
corner.pushOut(body, 0.45, () => true);
assert.ok(Math.hypot(body.x - 0.45, body.z - 0.51) < 1e-6);

const { homes } = loadBuildingPlans();
assert.ok(homes.size > 6000);
// A 10 m slope across a one-storey building used to put its floor above the roof.
const bank = { inner: [0, 0, 20, 0, 20, 20, 0, 20], yb: 0.8 };
assert.equal(floorLevel(bank, 32.5, (x, z) => 30 + z / 2), 40.03);
let doors = 0, openings = 0, flights = 0, windows = 0;
for (const p of homes.values()) {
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
    } else {
      const rect = WIN[p.arow]?.[w.col];
      assert.ok(rect, `no facade glass for a window in ${p.id}`);
      assert.ok(Math.abs((w.y1 - w.y0) / p.fh - (rect[3] - rect[1]) / 256) < 1e-6);
    }
    windows++;
  }
  assert.ok(p.doors.length, `house ${p.id} has no entrance`);
  assert.ok(p.block || p.rooms.length <= 2, `too many rooms in home ${p.id}`);
  assert.ok(p.furn.every(f => (p.indus || p.shop) && f.y0 === 0 && f.kind === 7), `furniture in ${p.id}`);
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
console.log(`houses: ${homes.size} plans, ${windows} windows, ${doors} entrances, ${openings} internal doors, ${flights} flights OK`);

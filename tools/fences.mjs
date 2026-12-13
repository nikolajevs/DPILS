#!/usr/bin/env node
/* Front gardens of low-rise houses. Run with tools/warm.mjs in this checkout, like tools/bridge-test.mjs.
   Use the built city's actual sidewalks, collision grid, car parks and tree trunks. The game server reads
   the same runs as the page, without building any of that scenery. */
import { readFileSync, writeFileSync } from 'node:fs';

async function frontGardens(check) {
  const { CITY: C } = window;
  const { SegGrid } = await import('/src/core/geometry.js');
  const { area2, bbox, dec, pip } = await import('/src/core/util.js');
  const { COL, LINES, buildingAt, inBuilding, onRoad, wetTree } = await import('/src/world/data.js');
  const { streetTags } = await import('/src/world/street-tags.js');
  const { walkH } = await import('/src/world/walkgrid.js');
  const { terrainH } = await import('/src/world/terrain.js');
  const { treeTiles } = await import('/src/world/trees.js');
  const { inParking } = await import('/src/landmarks/parking.js');
  const { ENTRY_WIDTH, FENCE_TAG } = await import('/src/landmarks/fences.js');
  if (!ENTRY_WIDTH || !FENCE_TAG) throw Error('Reload the city in tools/warm.mjs first');
  const { fortIn } = await import('/src/fortress/index.js');

  // Named residential streets. The fence line sits on the verge beyond the 3 m carriageway half
  // and 2.7 m sidewalk. Darba iela already has its own modelled frontages.
  const streets = new SegGrid(40), obstacles = new SegGrid(12), rows = new Map();
  for (const { cls, name, pts, bridge, ring } of LINES) {
    if (cls !== 3 || name < 0 || bridge || ring || C.names[name] === 'Darba iela') continue;
    const walk = streetTags(pts)?.walk;   // Miera iela: a verge before the walk
    const offset = 3 + (walk ? walk.verge + 2 * walk.hw : 2.7) + 0.85;
    for (let i = 0; i + 3 < pts.length; i += 2) streets.add(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], name, offset);
  }
  for (const { list } of treeTiles.values()) for (let i = 0; i < list.length; i += 6)
    obstacles.add(list[i], list[i + 1], list[i], list[i + 1], 0.6, 0);
  for (const data of [window.PARKS, window.SCHOOLS, window.YARDS]) for (const [, , p] of data.fences)
    for (let i = 0; i + 3 < p.length; i += 2) obstacles.add(p[i], p[i + 1], p[i + 2], p[i + 3], 3, 0);
  const grounds = [...window.PARKS.parks.map(p => p[2]), ...window.SCHOOLS.schools.flatMap(s => s[2])];
  const bounds = grounds.map(bbox);
  const outside = (x, z) => !bounds.some(([x0, z0, x1, z1], i) => x >= x0 && x <= x1 && z >= z0 && z <= z1 && pip(x, z, grounds[i]));
  const gap = 4.8, road = streets.s;
  for (const [id, rec] of C.b.entries()) {
    // Unnamed pitched houses, not apartment blocks, sheds or shops.
    if (rec[0] > 5 || rec[3] >= 0 || !(rec[4] & 16) || rec[5] > 2 || (rec[6] & 6) || rec.length !== 8) continue;
    const r = dec(rec[7]), area = Math.abs(area2(r));
    if (area < 45 || area > 210) continue;
    const [x0, z0, x1, z1] = bbox(r), x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    if (fortIn(x, z) || !outside(x, z)) continue;
    let k = -1, dist = 28;
    streets.near(x, z, dist, (i, d) => { if (d < dist) { k = i * 6; dist = d; } });
    if (k < 0) continue;
    const ax = road[k], az = road[k + 1], dx = road[k + 2] - ax, dz = road[k + 3] - az;
    const len = Math.hypot(dx, dz), offset = road[k + 5];
    if (len < 10) continue;
    const tx = dx / len, tz = dz / len, u = (x - ax) * tx + (z - az) * tz;
    if (u < 0 || u > len) continue;
    const side = Math.sign((z - az) * tx - (x - ax) * tz), nx = -tz * side, nz = tx * side;
    let left = Infinity, right = -Infinity, front = Infinity;
    for (let i = 0; i < r.length; i += 2) {
      const px = r[i] - ax, pz = r[i + 1] - az, s = px * tx + pz * tz;
      left = Math.min(left, s); right = Math.max(right, s); front = Math.min(front, px * nx + pz * nz);
    }
    if (front < offset + 1.8 || right - left > 22) continue;
    const key = k + side;
    if (!rows.has(key)) rows.set(key, { ax, az, tx, tz, nx, nz, len, offset, name: C.names[road[k + 4]], houses: [] });
    rows.get(key).houses.push({ id, u, left, right });
  }

  function clearGround(x, z) {
    if (Math.abs(x) > C.hx || Math.abs(z) > C.hy || onRoad(x, z, 0.5) || inBuilding(x, z) || wetTree(x, z) || inParking(x, z) || !outside(x, z)) return false;
    // At a corner allow for the whole width of an end post, its cap and the letter box.
    return !(walkH(x, z) || walkH(x + 0.4, z) || walkH(x - 0.4, z) || walkH(x, z + 0.4) || walkH(x, z - 0.4));
  }
  // Keep an approach in front of garage doors (buildings.js, facade row 11).
  function garageAhead(x, z, nx, nz, reach) {
    for (let d = 1; d <= reach; d++) {
      const b = buildingAt(x + d * nx, z + d * nz);
      if (b?.kind === 7 && b.top === 2.7) return true;
      if (b) break;
    }
    return false;
  }
  function clear(x, z, nx, nz, parent = null) {
    if (!clearGround(x, z) || garageAhead(x, z, nx, nz, 8)) return false;
    if (parent && (garageAhead(x, z, nz, -nx, 5) || garageAhead(x, z, -nz, nx, 5))) return false;
    let free = true;
    // Ignore the previous bake of these fences when rebuilding.
    COL.near(x, z, 2, (i, d) => { if (COL.s[i * 6 + 5] !== FENCE_TAG && d < 1.65 + COL.s[i * 6 + 4]) free = false; });
    obstacles.near(x, z, gap, (i, d) => {
      if (obstacles.s[i * 6 + 5] !== parent && d < obstacles.s[i * 6 + 4]) free = false;
    });
    return free;
  }
  const lines = [], counts = {};
  for (const { ax, az, tx, tz, nx, nz, len, offset, name, houses } of rows.values()) {
    houses.sort((a, b) => a.u - b.u);
    const point = u => [ax + u * tx + offset * nx, az + u * tz + offset * nz];
    for (const [i, h] of houses.entries()) {
      // Share the space between neighbouring houses, leaving a driveway halfway between faces.
      const prev = houses[i - 1], next = houses[i + 1];
      const start = Math.max(0, h.left - 5, prev ? (prev.right + h.left + gap) / 2 : 0);
      const end = Math.min(len, h.right + 5, next ? (h.right + next.left - gap) / 2 : len);
      if (end - start < 5) continue;
      // Keep the longest clear run in front of this house. No fragments beside a path or tree.
      let first = start, best = 0, a, b;
      const steps = Math.ceil((end - start) / 0.35), step = (end - start) / steps;
      for (let j = 0; j <= steps; j++) {
        const s = start + step * j, [x, z] = point(s);
        if (!clear(x, z, nx, nz)) { first = s + step; continue; }
        if (s - first > best) { best = s - first; a = point(first); b = [x, z]; }
      }
      if (best < 5) continue;
      // Orient the front of every run towards the street (the mailbox faces it).
      const line = (tx * nz - tz * nx > 0 ? [...a, ...b] : [...b, ...a]).map(v => Math.round(v * 100) / 100);
      // Avoid steep banks where a panel would cut through the ground.
      const n = Math.round(best / 2.5), heights = [];
      for (let j = 0; j <= n; j++) heights.push(terrainH(a[0] + tx * best * j / n, a[1] + tz * best * j / n));
      if (heights.some((y, j) => j && Math.abs(y - heights[j - 1]) > 0.45)) continue;
      lines.push([h.id, ...line]);
      obstacles.add(...line, gap - 0.05, h.id + 1);
      counts[name] = (counts[name] || 0) + 1;
    }
  }
  // Only after every street frontage has reserved its driveway, turn its ends into the
  // garden. Use the actual house projection: a post halfway across a facade can't turn in.
  const fronts = lines.length;
  for (const [id, ax, az, bx, bz] of lines.slice()) {
    const length = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / length, tz = (bz - az) / length;
    const nx = -tz, nz = tx, r = dec(C.b[id][7]);
    let left = Infinity, right = Infinity, front = Infinity, back = -Infinity;
    for (let i = 0; i < r.length; i += 2) {
      const x = r[i] - ax, z = r[i + 1] - az, u = x * tx + z * tz, v = x * nx + z * nz;
      left = Math.min(left, u); right = Math.min(right, length - u);
      front = Math.min(front, v); back = Math.max(back, v);
    }
    // Stop around the middle of the house. Leave the back of the lot open, and stop
    // immediately at a path, tree, garage approach, steep bank or neighbouring fence.
    const limit = Math.min(15, (front + back) / 2);
    function reach(x, z, space) {
      if (space < 1.8) return 0;
      let end = 0, prev = terrainH(x, z);
      for (let d = 0.25; d <= limit; d += 0.25) {
        const px = x + d * nx, pz = z + d * nz, y = terrainH(px, pz);
        if (Math.abs(y - prev) > 0.045 || !clear(px, pz, nx, nz, id + 1)) break;
        end = d; prev = y;
      }
      return end >= 4 ? end : 0;
    }
    let a = reach(ax, az, left), b = reach(bx, bz, right);
    // With two sides, leave a pedestrian entrance beside one of the street posts.
    // A one-sided garden can always be entered from its other side.
    function canEnter(x, z, depth) {
      if (depth < ENTRY_WIDTH + 3) return false;
      // Check the whole paved threshold across the opening.
      const cx = x + nx * ENTRY_WIDTH / 2, cz = z + nz * ENTRY_WIDTH / 2;
      // The tree trunks in the verge can stand just outside the fence line.
      let blocked = false;
      obstacles.near(cx, cz, 1.65, i => { if (obstacles.s[i * 6 + 5] !== id + 1) blocked = true; });
      if (blocked) return false;
      for (const d of [-0.6, 0, 0.6]) for (const s of [-1, -0.5, 0, 0.5, 1])
        if (!clearGround(cx + nx * d + tx * s, cz + nz * d + tz * s)) return false;
      return true;
    }
    let entrance = 0;
    if (a && b) {
      if (canEnter(ax, az, a)) entrance = 1;
      else if (canEnter(bx, bz, b)) entrance = 2;
      else if (a > b) b = 0;
      else a = 0;
    }
    function side(x, z, depth, entry) {
      if (!depth) return;
      const start = entry ? ENTRY_WIDTH : 0;
      const line = [x + nx * start, z + nz * start, x + nx * depth, z + nz * depth].map(v => Math.round(v * 100) / 100);
      lines.push([id, ...line, entry ? 2 : 1]);
      obstacles.add(...line, gap - 0.05, 0);
    }
    side(ax, az, a, entrance === 1);
    side(bx, bz, b, entrance === 2);
  }
  const entries = [];
  if (check) {
    const { wallTop } = await import('/src/buildings/roofs.js');
    // Sample the rounded runs against the live player/car collision grid, including both ends.
    for (const [id, x, z, u, v, side] of lines) {
      const length = Math.hypot(u - x, v - z), n = Math.ceil(length / 0.25);
      if (side === 2) {
        const tx = (u - x) / length, tz = (v - z) / length;
        for (let s = -1; s <= 1; s += 0.25) {
          const px = x - tx * ENTRY_WIDTH / 2 - tz * s, pz = z - tz * ENTRY_WIDTH / 2 + tx * s;
          COL.near(px, pz, 1, (i, d) => {
            if (d < 0.45 + COL.s[i * 6 + 4]) throw Error('Blocked entrance at house ' + id);
          });
          entries.push([id, px, pz]);
        }
      }
      for (let j = 0; j <= n; j++) {
        const px = x + (u - x) * j / n, pz = z + (v - z) * j / n;
        if (onRoad(px, pz, 0.3) || walkH(px, pz) || inBuilding(px, pz) || inParking(px, pz)) throw Error('Obstructed fence at house ' + id);
        let hit = false;
        COL.near(px, pz, 0.01, i => {
          if (COL.s[i * 6 + 5] !== FENCE_TAG) return;
          const height = wallTop(i) - terrainH(px, pz);
          if (height > 1 && height < 2) hit = true;
        });
        if (!hit) throw Error('Missing fence collision at house ' + id);
      }
    }
  }
  return { lines, counts, fronts, entries };
}

const warm = process.env.WARM || 'http://127.0.0.1:8771';
const check = process.argv.includes('--check');
const res = await fetch(warm + '/__warm/eval', { method: 'POST', body: '(' + frontGardens.toString() + ')(' + check + ')' });
const { result, error } = await res.json();
if (!result?.lines.length) throw Error(error || 'No garden fences');
const { lines, counts, fronts } = result;
const file = new URL('../fences.js', import.meta.url);
const data = '/* Front gardens inferred from citydata.js by tools/fences.mjs: house id, x0, z0, x1, z1 (metres), optional side (1 corner, 2 entrance). */\nwindow.FENCES = ' + JSON.stringify(lines) + ';\n';
if (check) {
  if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== data) throw Error('Rebuild fences.js');
  const { loadWorld } = await import('../server/world.mjs');
  const world = loadWorld();
  for (const [id, x, z, u, v] of lines)
    if (world.walkable((x + u) / 2, (z + v) / 2)) throw Error('Server walks through fence at house ' + id);
  for (const [id, x, z] of result.entries)
    if (world.ground(x, z) > -2 && !world.walkable(x, z)) throw Error('Server entrance blocked at house ' + id);
  // Driveway and footpath on either side of the pickets on Puškina iela.
  if (!world.walkable(217.425, 705.095) || !world.walkable(204.4, 719.1)) throw Error('Puškina iela access blocked');
} else writeFileSync(file, data);
const length = lines.reduce((s, [, x, z, u, v]) => s + Math.hypot(u - x, v - z), 0);
console.log(fronts, 'front gardens on', Object.keys(counts).length, 'streets,', lines.length - fronts, 'sides,', length.toFixed(0), 'metres');
console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10));

#!/usr/bin/env node
/* Front gardens of low-rise houses. Run with tools/warm.mjs in this checkout, like tools/bridge-test.mjs.
   Use the built city's actual sidewalks, collision grid, car parks and tree trunks. The game server reads
   the same runs as the page, without building any of that scenery.
   --front: only the houses on the streets with `front` in src/world/street-tags.js (Valkas iela and the sand beside it), the
   others stay as the file has them. */
import { readFileSync, writeFileSync } from 'node:fs';
import { GATE, gatePlan } from '../src/landmarks/fence-gates.mjs';

async function frontGardens(check, front) {
  const { CITY: C } = window;
  const { SegGrid } = await import('/src/core/geometry.js');
  const { area2, bbox, dec, pip } = await import('/src/core/util.js');
  const { AREAS, COL, LINES, buildingAt, inBuilding, onRoad, wetTree } = await import('/src/world/data.js');
  const { tagsOf } = await import('/src/world/roundabouts.js');
  const { walkH } = await import('/src/world/walkgrid.js');
  const { terrainH } = await import('/src/world/terrain.js');
  const { treeTiles } = await import('/src/world/trees.js');
  const { kuStrip } = await import('/src/landmarks/kaunas-street.mjs');
  const { inParking } = await import('/src/landmarks/parking.js');
  const { ENTRY_WIDTH, FENCE_TAG, GATE_TAG } = await import('/src/landmarks/fences.js');
  const { YARD_TAG } = await import('/src/landmarks/gardens.js');
  const ours = tag => tag === FENCE_TAG || tag === GATE_TAG;   // the previous bake of these fences and gates
  const baked = tag => ours(tag) || tag === YARD_TAG;   // and of the yards, which tools/gardens.mjs plans after the fences
  const { GATE, WITH_WICKET, gatePlan, h01 } = await import('/src/landmarks/fence-gates.mjs');
  if (!ENTRY_WIDTH || !FENCE_TAG || !GATE_TAG) throw Error('Reload the city in tools/warm.mjs first');
  const { fortIn } = await import('/src/fortress/index.js');

  // The streets with sidewalks: primary to residential, named or not. The fence line sits on the verge
  // beyond the carriageway half (halfOf of src/world/streets.js: LINES keep only the width of their class) and the
  // sidewalk, or the gravel shoulder of a country road. Darba iela already has its own modelled frontages.
  const streets = new SegGrid(40), obstacles = new SegGrid(12), rows = new Map(), fenceLine = new Map();
  for (const { cls, name, pts, bridge, ring, w } of LINES) {
    if (cls > 3 || bridge || ring || C.names[name] === 'Darba iela') continue;
    const tags = tagsOf(pts), walk = tags?.walk, rural = tags?.rural, lanes4 = tags?.lanes >= 4, hw = tags?.hw && !tags.oneway ? tags.hw : w / 2;   // Miera iela: a verge before the walk
    const offset = (lanes4 ? Math.max(hw, 6.5) : hw) + (walk ? walk.verge + 2 * walk.hw : rural ? 1.2 : 2.7) + 0.85;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      if (tags?.front) fenceLine.set(streets.s.length, tags.front);   // Valkas iela: the line of the fences read off the pictures
      streets.add(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], name, offset);
    }
  }
  for (const { list } of treeTiles.values()) for (let i = 0; i < list.length; i += 6)
    obstacles.add(list[i], list[i + 1], list[i], list[i + 1], 0.6, 0);
  for (const data of [window.PARKS, window.SCHOOLS, window.YARDS]) for (const [, , p] of data.fences)
    for (let i = 0; i + 3 < p.length; i += 2) obstacles.add(p[i], p[i + 1], p[i + 2], p[i + 3], 3, 0);
  const grounds = [...window.PARKS.parks.map(p => p[2]), ...window.SCHOOLS.schools.flatMap(s => s[2])];
  const bounds = grounds.map(bbox);
  const outside = (x, z) => !bounds.some(([x0, z0, x1, z1], i) => x >= x0 && x <= x1 && z >= z0 && z <= z1 && pip(x, z, grounds[i]));
  // No front garden for a house on land nobody lives on, where tools/gardens-page.mjs plans no yard either: water, parks,
  // cemeteries, industry, pitches, squares and playgrounds of the ground (its NOGO), and the grounds of OpenStreetMap
  // that are nobody's home (a works, a shop, a hospital, a church…: tools/private-grounds.json of tools/city-fences.js).
  const NOGO = new Set([0, 4, 5, 9, 10, 12, 13]);
  const homeless = [...AREAS.filter(a => NOGO.has(a.cls)).map(a => a.rings[0]), ...(await (await fetch('/tools/private-grounds.json')).json()).map(g => g[1])]
    .map(r => ({ r, bb: bbox(r) }));
  const nobodys = (x, z) => homeless.some(({ r, bb }) => x >= bb[0] && x <= bb[2] && z >= bb[1] && z <= bb[3] && pip(x, z, r));
  const gap = 4.8, road = streets.s;
  for (const [id, rec] of C.b.entries()) {
    // Unnamed pitched houses, not apartment blocks, sheds or shops.
    if (id === 710) continue;   // Imantas iela, at Daugavas iela: open to the pavement on the photographs, its fence is in tools/school-hand.js
    if (rec[0] > 5 || rec[3] >= 0 || !(rec[4] & 16) || rec[5] > 2 || (rec[6] & 6) || rec.length !== 8) continue;
    const r = dec(rec[7]), area = Math.abs(area2(r));
    if (area < 45 || area > 210) continue;
    const [x0, z0, x1, z1] = bbox(r), x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    if (fortIn(x, z) || !outside(x, z) || nobodys(x, z)) continue;
    let k = -1, dist = 28;
    streets.near(x, z, dist, (i, d) => { if (d < dist) { k = i * 6; dist = d; } });
    if (k < 0) continue;
    const ax = road[k], az = road[k + 1], dx = road[k + 2] - ax, dz = road[k + 3] - az;
    const len = Math.hypot(dx, dz);
    if (len < 10) continue;
    const tx = dx / len, tz = dz / len, u = (x - ax) * tx + (z - az) * tz;
    if (u < 0 || u > len) continue;
    const side = Math.sign((z - az) * tx - (x - ax) * tz), nx = -tz * side, nz = tx * side, offset = fenceLine.get(k)?.[side > 0 ? 0 : 1] ?? road[k + 5];
    let left = Infinity, right = -Infinity, front = Infinity;
    for (let i = 0; i < r.length; i += 2) {
      const px = r[i] - ax, pz = r[i + 1] - az, s = px * tx + pz * tz;
      left = Math.min(left, s); right = Math.max(right, s); front = Math.min(front, px * nx + pz * nz);
    }
    // A house with its face on the street line, or less than 1.8 m behind it, has its fence beside it.
    // A face far in front of the line would stand on the sidewalk: the nearest street is the wrong one.
    if (front < offset - 4 || right - left > 22) continue;
    const key = k + side;
    if (!rows.has(key)) rows.set(key, { ax, az, tx, tz, nx, nz, len, offset, name: C.names[road[k + 4]] || '-', houses: [], hand: fenceLine.has(k) });
    rows.get(key).houses.push({ id, u, left, right, r, line: front < offset + 1.8 });
  }

  // Streets after a plan of their own (src/landmarks/street-plan.mjs) are wider at the corners than their lines: no fence between their kerbs.
  const plans = new Map();
  for (const { cls, pts } of LINES) {
    const T = cls <= 3 && tagsOf(pts)?.road; if (!T?.kerbAt) continue;
    const S = [T.along(pts[0], pts[1])[0], T.along(pts[pts.length - 2], pts[pts.length - 1])[0]], was = plans.get(T) || [Infinity, -Infinity];
    plans.set(T, [Math.min(was[0], ...S), Math.max(was[1], ...S)]);
  }
  const betweenKerbs = (x, z) => [...plans].some(([T, [a, b]]) => { const [s, d] = T.along(x, z); return s > a && s < b && d > T.kerbAt(-1, s) - 0.5 && d < T.kerbAt(1, s) + 0.5; });

  function clearGround(x, z) {
    if (Math.abs(x) > C.hx || Math.abs(z) > C.hy || onRoad(x, z, 0.5) || inBuilding(x, z) || wetTree(x, z) || inParking(x, z) || kuStrip(x, z) || !outside(x, z) || betweenKerbs(x, z)) return false;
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
  // The distance from (x, z) to the outline r.
  function edge(x, z, r) {
    let best = Infinity;
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length, ax = r[i], az = r[i + 1], dx = r[j] - ax, dz = r[j + 1] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
    }
    return best;
  }
  // own: the outline of a house on the street line, whose fence runs up to its wall. The fences of the city
  // (yards.js city, works, schoolWorks) stand in the way as walls do: where OpenStreetMap has a fence, the garden
  // gives way to it (tools/city-fences.js does not look at fences.js, so the two need no second round).
  function clear(x, z, nx, nz, parent = null, own = null) {
    if (!clearGround(x, z) || garageAhead(x, z, nx, nz, 8)) return false;
    if (parent && (garageAhead(x, z, nz, -nx, 5) || garageAhead(x, z, -nz, nx, 5))) return false;
    if (own && edge(x, z, own) < 0.3) return false;
    let free = true;
    // Ignore the previous bake of these fences when rebuilding, and the own wall.
    COL.near(x, z, 2, (i, d) => {
      const s = COL.s, o = i * 6;
      if (baked(s[o + 5]) || d >= 1.65 + s[o + 4]) return;
      if (own && edge((s[o] + s[o + 2]) / 2, (s[o + 1] + s[o + 3]) / 2, own) < 0.05) return;
      free = false;
    });
    obstacles.near(x, z, gap, (i, d) => {
      if (obstacles.s[i * 6 + 5] !== parent && d < obstacles.s[i * 6 + 4]) free = false;
    });
    return free;
  }
  const lines = [], counts = {}, runs = [];
  for (const row of rows.values()) {
    const { ax, az, tx, tz, nx, nz, len, offset, name, houses } = row;
    houses.sort((a, b) => a.u - b.u);
    const point = u => [ax + u * tx + offset * nx, az + u * tz + offset * nz];
    // The longest clear stretch of the fence line between u0 and u1: [length, from, to].
    function longest(u0, u1, own) {
      let first = u0, best = [0];
      if (u1 - u0 < 1) return best;
      const steps = Math.ceil((u1 - u0) / 0.35), step = (u1 - u0) / steps;
      for (let j = 0; j <= steps; j++) {
        const s = u0 + step * j, [x, z] = point(s);
        if (!clear(x, z, nx, nz, null, own)) { first = s + step; continue; }
        if (s - first > best[0]) best = [s - first, first, s];
      }
      return best;
    }
    for (const [i, h] of houses.entries()) {
      // Share the space between neighbouring houses, leaving a driveway halfway between faces.
      const prev = houses[i - 1], next = houses[i + 1], reach = 12;
      const start = Math.max(0, h.left - reach, prev ? (prev.right + h.left + gap) / 2 : 0);
      const end = Math.min(len, h.right + reach, next ? (h.right + next.left - gap) / 2 : len);
      if (end - start < 5) continue;
      // Set back from the street: the longest clear run in front of the house, no fragments beside a path or
      // tree. On the street line: a run on either side of the house, up to the clearance of its walls.
      const found = h.line ? [longest(start, h.left, h.r), longest(h.right, end, h.r)].filter(([l]) => l >= 2.5)
        : [longest(start, end)].filter(([l]) => l >= 5);
      const added = [];
      for (const [best, u0, u1] of found) {
        const a = point(u0), b = point(u1);
        // Avoid steep banks where a panel would cut through the ground.
        const n = Math.max(1, Math.round(best / 2.5)), heights = [];
        for (let j = 0; j <= n; j++) heights.push(terrainH(a[0] + tx * best * j / n, a[1] + tz * best * j / n));
        if (heights.some((y, j) => j && Math.abs(y - heights[j - 1]) > 0.45)) continue;
        // Orient the front of every run towards the street (the mailbox faces it).
        const line = (tx * nz - tz * nx > 0 ? [...a, ...b] : [...b, ...a]).map(v => Math.round(v * 100) / 100);
        runs.push({ row, u0, u1, id: h.id, at: lines.length });
        lines.push([h.id, ...line]);
        added.push(line);
        counts[name] = (counts[name] || 0) + 1;
      }
      for (const line of added) obstacles.add(...line, gap - 0.05, h.id + 1);
    }
  }
  // Only after every street frontage has reserved its driveway, turn its ends into the
  // garden. Use the actual house projection: a post halfway across a facade can't turn in.
  const fronts = lines.length, corners = new Map();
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
      corners.set(x + ',' + z, entry ? 2 : 1);
      const start = entry ? ENTRY_WIDTH : 0;
      const line = [x + nx * start, z + nz * start, x + nx * depth, z + nz * depth].map(v => Math.round(v * 100) / 100);
      lines.push([id, ...line, entry ? 2 : 1]);
      obstacles.add(...line, gap - 0.05, 0);
    }
    side(ax, az, a, entrance === 1);
    side(bx, bz, b, entrance === 2);
  }
  // A gate across the opening between the street runs of neighbouring houses (src/landmarks/fence-gates.mjs),
  // open or shut with its wicket open. A wicket keeps clear of a paved entrance at the other corner; with an
  // entrance at both corners the opening stays as it is.
  const free = (x, z, r) => {
    if (!clearGround(x, z)) return false;
    let ok = true;
    COL.near(x, z, r + 0.2, (i, d) => { if (!baked(COL.s[i * 6 + 5]) && d < r + COL.s[i * 6 + 4]) ok = false; });
    obstacles.near(x, z, 1, (i, d) => { if (obstacles.s[i * 6 + 4] < 1 && d < r + obstacles.s[i * 6 + 4]) ok = false; });
    return ok;
  };
  // a leaf stands clear of everything, on ground level enough for its collision, which follows the ground at its middle
  const leafFree = ([hx, hz, ex, ez]) => {
    const y = terrainH((hx + ex) / 2, (hz + ez) / 2);
    for (let j = 0; j <= 6; j++) {
      const px = hx + (ex - hx) * j / 6, pz = hz + (ez - hz) * j / 6;
      if (!free(px, pz, 0.3) || Math.abs(terrainH(px, pz) - y) > 0.2) return false;
    }
    return true;
  };
  const byRow = new Map();
  for (const run of runs) byRow.set(run.row, [...byRow.get(run.row) || [], run]);
  let gates = 0, open = 0;
  for (const [row, list] of byRow) {
    const { ax, az, tx, tz, nx, nz, offset } = row, forward = tx * nz - tz * nx > 0;
    const point = u => [ax + u * tx + offset * nx, az + u * tz + offset * nz].map(v => Math.round(v * 100) / 100);
    list.sort((p, q) => p.u0 - q.u0);
    for (let i = 0; i + 1 < list.length; i++) {
      const p = list[i], q = list[i + 1], w = q.u0 - p.u1;
      if (p.id === q.id || w < 3 || w > 7.2) continue;
      const A = point(p.u1), B = point(q.u0), [s, e] = forward ? [A, B] : [B, A];
      const entry0 = corners.get(s.join(',')) === 2, entry1 = corners.get(e.join(',')) === 2;
      if (entry0 && entry1) continue;
      let ok = true;
      for (let j = 1; j < 12; j++) if (!free(s[0] + (e[0] - s[0]) * j / 12, s[1] + (e[1] - s[1]) * j / 12, 0.35)) ok = false;
      if (!ok || Math.abs(terrainH(...s) - terrainH(...e)) > 0.45) continue;
      // Open where a garage stands behind the opening, otherwise as it falls out.
      const mx = (s[0] + e[0]) / 2, my = (s[1] + e[1]) / 2;
      const garage = garageAhead(mx, my, forward ? nx : -nx, forward ? nz : -nz, 12);
      const id = h01(mx, my, 4) < 0.5 ? p.id : q.id;
      const tries = entry0 || entry1 ? (w >= WITH_WICKET ? [entry0 ? 2 : 0] : [])
        : w < WITH_WICKET ? [1, 3] : garage ? [1, 3, 0, 2] : h01(mx, my, 5) < 0.5 ? [1, 3, 0, 2] : [0, 2, 1, 3];
      const flags = tries.find(f => gatePlan([id, ...s, ...e, GATE, f]).leaves.every(leafFree));
      if (flags === undefined) continue;
      lines.push([id, ...s, ...e, GATE, flags]);
      gates++; if (flags & 1) open++;
    }
  }
  const entries = [], gateWays = [];
  const hand = [...rows.values()].filter(r => r.hand).flatMap(r => r.houses.map(h => h.id));   // the houses of the streets with `front`
  if (check) {
    const { wallTop } = await import('/src/buildings/roofs.js');
    const fenceAt = (px, pz) => {
      let hit = false;
      COL.near(px, pz, 0.01, i => {
        if (!ours(COL.s[i * 6 + 5])) return;
        const height = wallTop(i) - terrainH(px, pz);
        if (height > 1 && height < 2.1) hit = true;
      });
      return hit;
    };
    // A body of radius r passes at (px, pz): no wall, post or leaf nearer.
    const passes = (px, pz, r) => { let ok = true; COL.near(px, pz, r + 0.5, (i, d) => { if (d < r + COL.s[i * 6 + 4]) ok = false; }); return ok; };
    // Sample the rounded runs against the live player/car collision grid, including both ends.
    for (const [id, x, z, u, v, side, flags] of lines) {
      if (front && !hand.includes(id)) continue;
      const length = Math.hypot(u - x, v - z), n = Math.ceil(length / 0.25);
      if (side === GATE) {
        // Every leaf collides, and the way through stays open: the open gate for a car, the open wicket on foot.
        const { tx, tz, mid, wicket, leaves } = gatePlan([id, x, z, u, v, side, flags]);
        for (const [hx, hz, ex, ez] of leaves) for (let j = 0; j <= 4; j++) {
          const px = hx + (ex - hx) * j / 4, pz = hz + (ez - hz) * j / 4;
          if (onRoad(px, pz, 0.3) || walkH(px, pz) || inBuilding(px, pz)) throw Error('Obstructed gate at house ' + id);
          if (!fenceAt(px, pz)) throw Error('Missing gate collision at house ' + id);
        }
        const way = flags & 1 ? mid : wicket, r = flags & 1 ? 0.95 : 0.45;
        if (way !== null) for (const d of [-0.8, 0, 0.8]) {
          const px = x + tx * way - tz * d, pz = z + tz * way + tx * d;
          if (!passes(px, pz, r)) throw Error('Closed way through the gate at house ' + id);
          gateWays.push([id, px, pz]);
        }
        continue;
      }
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
        if (!fenceAt(px, pz)) throw Error('Missing fence collision at house ' + id);
      }
    }
  }
  return { lines, counts, fronts, entries, gateWays, gates, open, hand };
}

const warm = process.env.WARM || 'http://127.0.0.1:8771';
const check = process.argv.includes('--check'), front = process.argv.includes('--front');
const res = await fetch(warm + '/__warm/eval', { method: 'POST', body: '(' + frontGardens.toString() + ')(' + check + ',' + front + ')' });
const { result, error } = await res.json();
if (!result?.lines.length) throw Error(error || 'No garden fences');
const { lines, counts, fronts, gates, open } = result;
const file = new URL('../fences.js', import.meta.url);
if (front) {   // the other houses keep what the file has, but not in the grass beside the kerb of Kauņas iela
  const { kuStrip } = await import('../src/landmarks/kaunas-street.mjs'), w = {}, hand = new Set(result.hand); new Function('window', readFileSync(file, 'utf8'))(w);
  const own = lines.filter(l => hand.has(l[0])), was = w.FENCES.filter(l => hand.has(l[0]));
  const lost = new Set(w.FENCES.filter(([, x, z, u, v]) => kuStrip((x + u) / 2, (z + v) / 2)).map(l => l[0]));
  if (check && JSON.stringify(own) !== JSON.stringify(was)) throw Error('Rebuild fences.js --front');
  lines.splice(0, Infinity, ...(check ? w.FENCES : [...w.FENCES.filter(l => !hand.has(l[0]) && !lost.has(l[0])), ...own]));
  for (const k of ['gateWays', 'entries']) result[k] = result[k].filter(l => hand.has(l[0]));
}
const data = '/* Front gardens inferred from citydata.js by tools/fences.mjs: house id, x0, z0, x1, z1 (metres), optional side (1 corner, 2 entrance; 3 a gate between neighbours with flags 1 open, 2 wicket at x1). */\nwindow.FENCES = ' + JSON.stringify(lines) + ';\n';
if (check) {
  if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== data) throw Error('Rebuild fences.js');
  const { loadWorld } = await import('../server/world.mjs');
  const world = loadWorld();
  for (const [id, x, z, u, v, side, flags] of lines) {
    if (side !== GATE) { if (world.walkable((x + u) / 2, (z + v) / 2)) throw Error('Server walks through fence at house ' + id); continue; }
    for (const [hx, hz, ex, ez] of gatePlan([id, x, z, u, v, side, flags]).leaves)
      if (world.walkable((hx + ex) / 2, (hz + ez) / 2)) throw Error('Server walks through gate at house ' + id);
  }
  // Bots drive and walk through an open gate; a wicket is too narrow for their margin.
  for (const [id, x, z] of result.gateWays) if (world.ground(x, z) > -2 && !world.walkable(x, z)) {
    const g = lines.find(l => l[0] === id && l[5] === GATE && Math.hypot(l[1] - x, l[2] - z) < 8);
    if (g[6] & 1) throw Error('Server blocks the open gate at house ' + id);
  }
  for (const [id, x, z] of result.entries)
    if (world.ground(x, z) > -2 && !world.walkable(x, z)) throw Error('Server entrance blocked at house ' + id);
  // The footpath beside the pickets on Puškina iela.
  if (!world.walkable(204.4, 719.1)) throw Error('Puškina iela access blocked');
} else writeFileSync(file, data);
const length = lines.reduce((s, [, x, z, u, v, side]) => s + (side === GATE ? 0 : Math.hypot(u - x, v - z)), 0);
console.log(fronts, 'front gardens on', Object.keys(counts).length, 'streets,', lines.length - fronts - gates, 'sides,', gates, 'gates (' + open, 'open),', length.toFixed(0), 'metres');
console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10));

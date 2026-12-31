/* Drive the loaded city with the player's actual suspension and collision grid.
   Start tools/warm.mjs in this checkout first, then WARM=http://127.0.0.1:<port> node tools/bridge-test.mjs. */
async function checkBridges() {
  const { LINES } = await import('/src/world/data.js');
  const { terrainH, walkLift } = await import('/src/world/terrain.js');
  const { VB, vbP } = await import('/src/world/bridge-vienibas.js');
  const { roadHeightAt } = await import('/src/world/road-surface.js');
  const { CAR_SPEC, driveStep } = await import('/server/vehicles.mjs');
  const { carEnv } = await import('/src/game/vehicles.js');
  const env = carEnv(), roads = LINES.filter(l => l.cls <= 4 && !l.bridge);
  // Both ramp mouths must meet the straight end of the deck across their full width.
  // A corner below the deck used to drop a rear tyre 38 cm, even on a centre-line run.
  for (const side of [-1, 1]) for (const d of [0.5, 1.5, 2.6, 3.5, 4.8]) {
    const [x0, , z0] = vbP(VB.L, side * d, 0), deck = walkLift(x0, z0);
    for (const s of [0.05, 0.25, 0.5]) {
      const [x, , z] = vbP(VB.L + s, side * d, 0), road = roadHeightAt(x, z, deck);
      if (road === null || Math.abs(road - deck) > 0.1) throw Error('Vienības ramp joint at ' + [x, z, road, deck]);
    }
  }
  const points = l => Array.from({ length: l.pts.length / 2 }, (_, i) => [l.pts[i * 2], l.pts[i * 2 + 1]]);
  const spans = LINES.filter(l => l.bridge && l.cls <= 4);
  // On a deck the wheels meet its asphalt alone: the rails 8 m under the overpass of 18. novembra iela stood on it as kerbs of 17 cm.
  for (const l of spans) { const p = points(l);
    for (let i = 1; i < p.length; i++) { const [x0, z0] = p[i - 1], dx = p[i][0] - x0, dz = p[i][1] - z0, len = Math.hypot(dx, dz);
      for (let s = 0; s <= len; s += 0.4) for (const d of [-1.5, 0, 1.5]) {
        const x = x0 + (dx * s - dz * d) / len, z = z0 + (dz * s + dx * d) / len, deck = walkLift(x, z);
        if (deck - terrainH(x, z) > 2.5 && env.ground(x, z, deck) - deck > 0.12) throw Error('A bump on the deck at ' + [x, z, env.ground(x, z, deck) - deck]);
      } } }
  const routes = spans.map(l => ['deck ' + points(l)[0], false, points(l)]);
  const crossings = new Map();
  // Intersect each mapped span (including footbridges and railway tracks) with lower streets.
  // Adjacent tracks over the same lane share one run.
  for (const b of LINES.filter(l => l.bridge && l.cls <= 9)) for (const l of roads) {
    if (l.bb[2] < b.bb[0] || l.bb[0] > b.bb[2] || l.bb[3] < b.bb[1] || l.bb[1] > b.bb[3]) continue;
    const p = points(b), q = points(l);
    for (let i = 1; i < p.length; i++) for (let j = 1; j < q.length; j++) {
      const [a, b0] = p[i - 1], dx = p[i][0] - a, dz = p[i][1] - b0;
      const [u, v] = q[j - 1], rx = q[j][0] - u, rz = q[j][1] - v, len = Math.hypot(rx, rz);
      const det = rx * dz - rz * dx;
      if (Math.abs(det) < 1e-6) continue;
      const t = ((a - u) * dz - (b0 - v) * dx) / det, s = ((a - u) * rz - (b0 - v) * rx) / det;
      if (t < 0 || t > 1 || s <= 0 || s >= 1) continue;
      const x = u + t * rx, z = v + t * rz;
      if (walkLift(x, z) - terrainH(x, z) < 2.5) throw Error('Missing clearance at ' + [x, z]);
      if (!crossings.has(l)) crossings.set(l, []);
      const seen = crossings.get(l);
      if (seen.some(([a, b]) => Math.hypot(a - x, b - z) < 12)) continue;
      seen.push([x, z]);
      routes.push(['under ' + [x, z], true, [-13, 0, 13].map(d => [x + d * rx / len, z + d * rz / len])]);
    }
  }
  // Whole approaches, joints between ways, open ground and the dry bank outside the Daugavas tunnel.
  routes.push(
    ['Smilšu', false, [[-621, 488], [-598, 487], [-520, 473], [-440, 460], [-379, 451], [-328, 445], [-265, 440], [-247, 439]]],
    ['18. novembra', false, [[-418, 1574], [-382, 1553], [-351, 1541], [-323, 1532], [-294, 1520], [-275, 1507], [-234, 1489], [-177, 1463], [-150, 1448], [-129, 1433], [-108, 1416], [-86, 1394]]],
    ['Vienības', false, [[-1802, 2028], [-1799.6, 2015.3], [-1781.5, 1967.4], [-1688.4, 1720.4], [-1682.1, 1711.6], [-1674, 1702]]],
    ['Vienības west ramp', false, [[-1686.4, 1695.7], [-1686.3, 1702.5], [-1687.1, 1709.6], [-1692.7, 1723.6], [-1699.7, 1742.3]]],
    ['Piekrastes', false, [[-795, -1368], [-834, -1278]]],
    ['Varšavas', true, [[-378.6, 441.5], [-373.8, 492]]],
    ['Satiksmes', true, [[-524.8, 470.1], [-525, 484.1], [-527.8, 497.4], [-531, 513]]],
    ['Smilšu service', true, [[-389.1, 472.5], [-390.9, 445.6]]],
    ['Smilšu yard', true, [[-500, 492], [-500, 450]]],
    ['18. novembra yard', true, [[-255, 1516], [-268, 1478]]],
    ['Daugavas under Vienības', true, [[-1720, 1703], [-1650, 1730.6]]],
    ['Lielā', true, [[-2748, 496.6], [-2779, 459.7]]],
    ['Daugavas under rail', true, [[-2429, 245.8], [-2464, 201.6]]],
    ['Vienības bank', true, [-13, 13].map(d => { const [x, , z] = vbP(298, d, 0); return [x, z]; })]
  );
  function drive(pts, lower, kind) {
    const path = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [x, z] = pts[i - 1], [u, v] = pts[i], n = Math.ceil(Math.hypot(u - x, v - z) / 1.25);
      for (let j = 1; j <= n; j++) path.push([x + (u - x) * j / n, z + (v - z) * j / n]);
    }
    const [x, z] = path[0], level = lower ? terrainH : walkLift;
    const c = { x, z, kind, yaw: Math.atan2(x - path[1][0], z - path[1][1]), y: env.ground(x, z, level(x, z)) };
    const distance = i => Math.hypot(path[i][0] - c.x, path[i][1] - c.z);
    let i = 1;
    for (let j = 0; j < 300 + path.length * 10; j++) {
      const look = Math.min(9, 4 + Math.abs(c.v || 0) * 0.4);
      while (i < path.length - 1 && distance(i) < look) i++;
      if (i === path.length - 1 && distance(i) < 1.8) return;
      const a = Math.atan2(c.x - path[i][0], c.z - path[i][1]) - c.yaw;
      const input = { thr: c.v > 12 ? 0.03 : 0.7, str: 2.3 * Math.atan2(Math.sin(a), Math.cos(a)) };
      const hit = driveStep(c, input, 1 / 30, env);
      if (hit > 2 || Math.abs(c.y - level(c.x, c.z)) > 0.5 || distance(i) > 15) break;
    }
    throw Error(kind + ' blocked or off level at ' + [c.x, c.y, c.z]);
  }
  let runs = 0;
  for (const [name, lower, pts] of routes) for (const kind of Object.keys(CAR_SPEC)) {
    try { drive(pts, lower, kind); drive(pts.slice().reverse(), lower, kind); runs += 2; }
    catch (e) { throw Error(name + ' — ' + e.message); }
  }
  return { decks: spans.length, lowerRoads: crossings.size, routes: routes.length, runs };
}

const warm = process.env.WARM || 'http://127.0.0.1:8771';
const response = await fetch(warm + '/__warm/eval', { method: 'POST', body: '(' + checkBridges.toString() + ')()' });
const { result, error } = await response.json();
if (!response.ok || !result?.decks || !result.lowerRoads) throw Error(error || 'No bridge data');
console.log(result);

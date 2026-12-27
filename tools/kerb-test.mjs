/* Run with tools/warm.mjs serving this checkout, like tools/bridge-test.mjs.
   Check the actual kerb meshes and walkable footprints after the whole city is built. */
async function checkKerbs() {
  const { LINES } = await import('/src/world/data.js');
  const { walkH } = await import('/src/world/walkgrid.js');
  const { roadHeightAt } = await import('/src/world/road-surface.js');
  const { PROF_N, kerbProfile, profileP } = await import('/src/world/kerbs.js');
  const { SegGrid } = await import('/src/core/seg-grid.mjs');
  const { scene } = await import('/src/render/renderer.js');
  const { itemsOf } = await import('/src/render/release.js');
  const grid = new SegGrid(12), s = grid.s;
  let edges = 0, tracks = 0, samples = 0;
  // The road-side edge of the flat top has the same profile distance on lowered stones too.
  // The mesh keeps the distances as half floats (src/core/ready.js), a few ten-thousandths off.
  const top = profileP(kerbProfile(0.12, 0.15, new Float32Array(4 * PROF_N)), new Float32Array(PROF_N))[3];
  scene.traverse(o => {
    const g = o.geometry;
    if (!g?.attributes.aK) return;
    const read = a => itemsOf(a, 0, a.count);
    const idx = read(g.index), pos = read(g.attributes.position), k = read(g.attributes.aK);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      if (Math.abs(k[2 * a + 1] - top) > 1e-3 || Math.abs(k[2 * c + 1] - top) > 1e-3 || k[2 * b + 1] <= top + 1e-3) continue;
      const x = pos[3 * a], z = pos[3 * a + 2], y = pos[3 * a + 1], y1 = pos[3 * c + 1];
      const dx = pos[3 * c] - x, dz = pos[3 * c + 2] - z, len = Math.hypot(dx, dz);
      if (len < 0.001) continue;
      grid.near(x + dx / 2, z + dz / 2, len / 2 + 0.001, id => {
        const j = id * 6, ex = s[j + 2] - s[j], ez = s[j + 3] - s[j + 1], det = dx * ez - dz * ex;
        if (Math.abs(det) < 1e-6) return;
        const t = ((s[j] - x) * ez - (s[j + 1] - z) * ex) / det;
        const u = ((s[j] - x) * dz - (s[j + 1] - z) * dx) / det;
        // A joint can overlap within the half-width of the stone. Bridges can cross on another level.
        if (Math.min(t, 1 - t) * len < 0.12 || Math.min(u, 1 - u) * Math.hypot(ex, ez) < 0.12) return;
        const lift = s[j + 4] + (s[j + 5] - s[j + 4]) * u;
        if (Math.abs(lift - (y + (y1 - y) * t)) < 0.5) throw Error('Crossed kerbs at ' + [x + dx * t, z + dz * t]);
      });
      grid.add(x, z, x + dx, z + dz, y, y1);
      edges++;
    }
  });
  for (const l of LINES) {
    if (l.cls !== 9) continue;
    tracks++;
    const p = l.pts;
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az, len = Math.hypot(dx, dz);
      for (let d = 0; d < len; d += 0.5) {
        const x = ax + dx * d / len, z = az + dz * d / len, lift = l.gbc?.(x, 0, z) ?? 0;
        grid.near(x, z, 1.3, id => {
          if (Math.abs(s[id * 6 + 4] - lift) < 0.5) throw Error('Kerb on tram bed at ' + [x, z]);
        });
        // Centre, both rails and the ends of the sleepers.
        for (const w of [0, -0.76, 0.76, -1.25, 1.25]) {
          const px = x - dz * w / len, pz = z + dx * w / len;
          if (walkH(px, pz, lift) > 0.001) throw Error('Raised paving on tram bed at ' + [px, pz]);
          samples++;
        }
      }
    }
  }
  // Sample the asphalt itself, including the two sides of the parking entrance
  // on Jātnieku and the former triangular kerb across the Kandavas junction.
  function clearRoad(x, z) {
    if (roadHeightAt(x, z) === null || walkH(x, z, 0) > 0.001) throw Error('Obstructed or missing road at ' + [x, z]);
    grid.near(x, z, 0.15, () => { throw Error('Kerb in driveway at ' + [x, z]); });
  }
  for (const [x, z] of [[817, -786], [820, -784], [823, -782], [-1241, 780], [-1243, 781], [-1245, 782]]) clearRoad(x, z);
  for (let x = -625; x <= -597; x += 0.5) {
    const z = 489.2 - (x + 625.8) * 3.3 / 29;
    for (let w = -4; w <= 4; w += 0.5) clearRoad(x, z + w);
  }
  // Read the triangles actually sent to the renderer. Each stop bar is a pair
  // of 40 cm wide triangles. Look for one bar per approach at Ventspils.
  const bars = [0, 0, 0, 0], cuts = [[-620, 489], [-613, 488.4], [-605, 487.3], [-598, 486.1]];
  scene.traverse(o => {
    const g = o.geometry;
    if (o.renderOrder !== -33 || !g?.index || !g.attributes.color) return;
    const read = a => itemsOf(a, 0, a.count);
    const idx = read(g.index), p = read(g.attributes.position), color = read(g.attributes.color);
    const dist = (a, b) => Math.hypot(p[a] - p[b], p[a + 2] - p[b + 2]);
    for (let i = 0; i < idx.length; i += 3) {
      const a = 3 * idx[i], b = 3 * idx[i + 1], c = 3 * idx[i + 2];
      if (color[a] < 220) continue;
      const dx = p[a] - 337, dz = p[a + 2] - 939;
      if (dx * dx + dz * dz < 35 * 35) {
        const sides = [dist(a, b), dist(b, c), dist(c, a)].sort((u, v) => u - v);
        if (Math.abs(sides[0] - 0.4) < 0.01 && sides[1] > 2) bars[(dx > 0 ? 2 : 0) + (dz > 0 ? 1 : 0)]++;
      }
      if (p[a] < -630 || p[a] > -590) continue;
      // Across each section of the Smiltenes merge, count the two solid stripes.
      for (const cut of cuts) {
        const [x, z] = cut;
        if (x <= Math.min(p[a], p[b], p[c]) || x > Math.max(p[a], p[b], p[c])) continue;
        const mid = (p[a + 2] + p[b + 2] + p[c + 2]) / 3;
        if (Math.abs(mid - z) < 1) cut.push(mid);
      }
    }
  });
  if (bars.some(n => n !== 2)) throw Error('Unexpected stop bars at Ventspils: ' + bars);
  for (const [x, , ...hits] of cuts) if (hits.length !== 4) throw Error('Broken or duplicate centre line at ' + x + ': ' + hits);
  return { edges, tracks, samples, stopBars: bars.length, bridgeSections: cuts.length };
}

const warm = process.env.WARM || 'http://127.0.0.1:8771';
const response = await fetch(warm + '/__warm/eval', { method: 'POST', body: '(' + checkKerbs.toString() + ')()' });
const { result, error } = await response.json();
if (!response.ok || !result?.edges || !result.samples) throw Error(error || 'No kerb or tram data');
console.log(result);

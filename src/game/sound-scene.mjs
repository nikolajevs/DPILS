// The audio mixer samples the same small set of tree tiles the renderer uses.
// Return the centre of the canopy and an actual perch, weighted towards the ear.
// No world scan, no dependence on the draw distance or the selected tree LOD.
const unit = v => Math.min(1, Math.max(0, v));
function canopy(x, z, tiles, key, size) {
  const r = 34;
  let weight = 0, tx = 0, tz = 0, perch = null, best = Infinity;
  for (let i = Math.floor((x - r) / size); i <= Math.floor((x + r) / size); i++) {
    for (let j = Math.floor((z - r) / size); j <= Math.floor((z + r) / size); j++) {
      const coords = tiles.get(key(i, j))?.w?.xz;
      if (!coords) continue;
      for (let k = 0; k < coords.length; k += 2) {
        const dx = coords[k] - x, dz = coords[k + 1] - z, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        const w = (1 - d2 / (r * r)) ** 3;
        weight += w; tx += dx * w; tz += dz * w;
        // A bird on a tree a few metres away stays put when passing under it.
        const score = Math.abs(d2 - 100);
        if (score < best) { best = score; perch = [coords[k], coords[k + 1]]; }
      }
    }
  }
  return { trees: 1 - Math.exp(-weight / 3), tx: tx / (weight || 1), tz: tz / (weight || 1), perch };
}

function rainfall(x, z, circle) {
  if (!circle) return 0;
  // Same six-metre transition as the rain in storm-fx.js, even with reduced motion.
  return unit((Math.hypot(x - circle.x, z - circle.z) - circle.r + 3) / 6);
}

function landscape(e, time, gust, rain) {
  const quiet = (1 - e.road * 0.8) * (1 - rain * 0.94);
  const wild = unit(e.trees * 0.8 + e.open * 0.32 + e.water * 0.32) * quiet;
  return {
    courtyard: (0.024 + e.road * 0.092 + e.bld * 0.095) * [1, 0.76, 0.37][time],
    leaves: e.trees * (0.043 + 0.115 * gust * gust) * (1 - 0.37 * e.road),
    river: 0.129 * e.water,
    rain: rain * 0.155,
    bird: time === 2 || !e.perch ? 0 : wild * (time === 1 ? 0.49 : 1),
    cricket: time === 0 ? 0 : wild * (time === 1 ? 0.46 : 1),
  };
}

// A closed path loses high frequencies first. Starting at the actual open
// cutoff keeps a grazed door jamb from sounding like a closed masonry wall.
function shadow(open, closed, obstruction) {
  return open * Math.pow(Math.min(1, closed / open), unit(obstruction));
}

function blastAt(d, size, obstruction, water) {
  const direct = (1 - 0.64 * obstruction) * (water ? 0.68 : 1);
  return {
    level: Math.min(1.2, size * unit(1 - d / 300)) * direct / (1 + d / 56),
    shock: unit(1 - d / (water ? 6 : 11 * size)) * direct ** 2,
  };
}

export { blastAt, canopy, landscape, rainfall, shadow };

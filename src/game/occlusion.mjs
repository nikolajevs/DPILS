// Acoustic shadow of the city between two points at absolute heights. Run only on an
// audible event. This query neither discovers sources nor changes visibility or ballistics.
function soundOcclusion(ox, oy, oz, x, y, z, buildingAt, groundH, headroom) {
  const dx = x - ox, dy = y - oy, dz = z - oz, d = Math.hypot(dx, dy, dz);
  if (d <= 0.24) return 0;
  const flat = Math.hypot(dx, dz), rx = flat ? -dz / flat : 1, rz = flat ? dx / flat : 0;

  // Leave the endpoints clear (an impact lies on the face). Sample the first and
  // last 1.8 m finely enough for the 12 cm partitions, even for distant sources.
  const end = Math.min(1.8, d / 2 - 0.12), mid = d - 0.24 - 2 * end;
  const ne = Math.ceil(end / 0.115), nm = Math.min(64, Math.ceil(mid / 0.115));
  const spread = t => Math.min(0.78, 0.55 * Math.min(t, d - t));
  let ceiling;
  function trace(side) {
    let depth = 0, inside = false;
    for (let section = 0; section < 3; section++) {
      const n = section === 1 ? nm : ne;
      if (!n) continue;
      const step = (section === 1 ? mid : end) / n;
      const start = section === 0 ? 0.12 : section === 1 ? end + 0.12 : d - end - 0.12;
      for (let i = 0; i < n; i++) {
        const t = start + (i + 0.5) * step, f = t / d;
        // Two paths just to either side and above the direct one let some of the
        // sound around a jamb or over a low wall. Both meet at the ends.
        const width = side ? spread(t) : 0;
        const px = ox + f * dx + side * width * rx, pz = oz + f * dz + side * width * rz;
        const py = oy + f * dy + width * 0.55 * flat / d, ground = groundH(px, pz, py);
        const b = py < ground ? null : buildingAt(px, pz, py);
        if (py >= ground && (!b || py >= (b.wh?.top ?? b.y ?? ground + (b.top || 12)))) {
          inside = false;
          continue;
        }
        if (side) return 1;   // only need to know whether this route is clear
        // A second wall matters more than a few more cm of the first. Cap the
        // contribution of one sample when the middle of a long ray is sparse.
        if (!inside) depth += b?.slab ? 0.76 : b?.prop ? 0.36 : 0.52;
        depth += 0.18 * Math.min(0.65, step);
        if (depth >= 1) return 1;
        inside = true;
      }
    }
    // A thin floor may fall between samples on a steep ray. Project the ceiling
    // over the lower end onto each path, rechecking there for a stair opening.
    if (depth < 0.76 && Math.abs(dy) > 0.5) {
      ceiling ??= dy > 0 ? headroom(ox, oz, oy - 0.31) : headroom(x, z, y - 0.31);
      const f = (ceiling + 0.02 - oy) / dy, t = f * d;
      if (t > 0.12 && t < d - 0.12) {
        const r = side * spread(t);
        if (buildingAt(ox + dx * f + r * rx, oz + dz * f + r * rz, ceiling + 0.02)?.slab) return side ? 1 : 0.76;
      }
    }
    return depth;
  }
  const direct = trace(0);
  return direct ? direct * (0.5 + 0.25 * (trace(-1) + trace(1))) : 0;
}

export { soundOcclusion };

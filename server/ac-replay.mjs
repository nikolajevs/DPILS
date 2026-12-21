// Fixed memory per player, no credentials or chat in evidence.
export function replay(p) {
  const frames = [];
  let last = -Infinity;
  return {
    record(t, event = '', value = null) {
      if (!event && t - last < 190) return;
      if (!event) last = t;
      frames.push([t, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.yaw.toFixed(3), +p.pitch.toFixed(3), event, value]);
      if (frames.length > 1500) frames.shift();
    },
    frames: t => frames.filter(f => t - f[0] <= 30000)
  };
}

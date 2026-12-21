// All sockets, including signalling and social, share the same per-socket ceiling.
export function budget(rate, capacity, start) {
  let left = capacity, last = start;
  return (now, cost = 1) => {
    left = Math.min(capacity, left + Math.max(0, now - last) * rate / 1000);
    last = Math.max(last, now);
    if (left < cost) return false;
    left -= cost;
    return true;
  };
}

export function validPacket(p, m) {
  if (!m || typeof m.t !== 'string' || m.t.length > 32) return false;
  if (m.t === 'state') {
    if (![m.x,m.y,m.z,m.yaw,m.pitch].every(Number.isFinite)) return false;
    if (p.drive && (!Array.isArray(m.c) || m.c.length < 7 || !m.c.slice(0,7).every(Number.isFinite))) return false;
  }
  if (m.t === 'throw' && ![m.dx,m.dy,m.dz].every(Number.isFinite)) return false;
  if (m.t === 'ready' && typeof m.kind !== 'string') return false;
  if ((m.t === 'exit' || m.t === 'park') && ![m.x,m.y,m.z].every(Number.isFinite)) return false;
  if (m.t === 'join') return !p.joined;
  if (p.dac.sequenced || m.seq != null) {
    if (!Number.isSafeInteger(m.seq) || m.seq <= (p.dac.seq ?? 0)) return false;
    p.dac.seq = m.seq;
  }
  return true;
}

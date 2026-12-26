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
    // a state sent before the page heard that it has the wheel carries no car yet: game.mjs leaves it out
    if (p.drive && m.c != null && (!Array.isArray(m.c) || m.c.length < 7 || !m.c.slice(0,7).every(Number.isFinite))) return false;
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

// The page reports its own ping, and the lag compensation looks that far back: a page that claims a second shoots at
// where a body stood before it took cover. The round trip of the WebSocket pings (net, index.mjs) is the server's own
// measure. The page answers between its frames, so PING.frames ms over it are honest; before the first measure PING.blind.
export const PING = { frames: 80, blind: 250, rewind: 200, view: 120, uneven: 180 };
export const honestPing = (said, net) => Math.min(said, net == null ? PING.blind : net + PING.frames);

// How far back the targets of a shot are looked at. The page says which moment of the fight it was drawing (at, the
// server's time: src/game/net-clock.mjs); that is the way there, the delay it draws with and the way back here. Believed
// as far as the server's own measures go: the delay of an even network (PING.view: 90 ms now, 120 on a page of before),
// the round trip (at most PING.rewind), and as much more as the round trips differ, for there the page draws later.
// line: the connection, null with the anticheat off.
// A page of before 26.12.2026 says nothing: the delay and half of the round trip, as it was then.
export function lookBack(at, t, rtt, line) {
  const rewind = line ? PING.rewind : 300;
  if (!Number.isFinite(at)) return PING.view + Math.min(rewind, rtt / 2);
  const way = !line ? rewind : line.rtt == null ? PING.blind : line.rtt + PING.frames;
  return Math.max(0, Math.min(t - at, PING.view + Math.min(rewind, way) + Math.min(PING.uneven, line ? line.spread || 0 : PING.uneven)));
}

// The address of the visitor. Behind the proxy of the same machine (Caddy, server/deploy) every socket comes from the
// loopback, and the limits by address were one for the whole city: the proxy writes the real one last.
export function addressOf(req) {
  const ip = req.socket.remoteAddress || '?';
  if (!/^(::1|(::ffff:)?127\.)/.test(ip)) return ip;
  return String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || ip;
}

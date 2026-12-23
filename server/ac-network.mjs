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
export const PING = { frames: 80, blind: 250, rewind: 200 };
export const honestPing = (said, net) => Math.min(said, net == null ? PING.blind : net + PING.frames);

// The address of the visitor. Behind the proxy of the same machine (Caddy, server/deploy) every socket comes from the
// loopback, and the limits by address were one for the whole city: the proxy writes the real one last.
export function addressOf(req) {
  const ip = req.socket.remoteAddress || '?';
  if (!/^(::1|(::ffff:)?127\.)/.test(ip)) return ip;
  return String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || ip;
}

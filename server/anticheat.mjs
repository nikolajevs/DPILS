import { replay } from './ac-replay.mjs';

const weights = { speed: 5, teleport: 25, height: 10, wall: 20, float: 10, acceleration: 5, aim: 10, packet: 15 };
export function monitor(p) {
  const last = new Map();
  let decayAt = 0;
  const a = {
    ...replay(p), score: 0, events: [], stats: [], seen: new Map(), los: new Map(),
    reset() {
      a.spawn = true; a.move = null; a.speed = 0; a.air = a.ads = false;
      a.weapon = a.target = null; a.hitAt = -Infinity; a.stats = []; a.seen.clear(); a.los.clear();
    },
    decay(t) {
      if (!a.score || t < decayAt) return;
      const n = Math.floor((t - decayAt) / 300000) + 1;
      a.score = Math.max(0, a.score - 5*n); decayAt += n*300000;
    },
    flag(reason, t, detail) {
      if (t - (last.get(reason) ?? -Infinity) < 4000) return;
      last.set(reason, t); a.decay(t); decayAt = t + 300000;
      a.score = Math.min(100, a.score + weights[reason]);
      a.events.unshift({ t, reason, score: a.score, detail });
      if (a.events.length > 40) a.events.pop();
      a.record(t, reason);
      if (a.score >= 70) a.evidence = a.frames(t);
    },
    row(t) {
      a.decay(t);
      return { id: p.id, name: p.name, account: p.acct, ping: Math.round(p.rtt), score: a.score, events: a.events, evidence: !!a.evidence };
    }
  };
  a.reset();
  return a;
}

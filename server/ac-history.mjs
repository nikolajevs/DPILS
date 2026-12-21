import fs from 'node:fs';
import path from 'node:path';
import { idOf } from './leaderboard.mjs';

const retention = 14 * 86400000;
const limit = 512;
const clipLimit = 32;

// One process-wide store. Only account IDs, display names and moderation
// evidence are persisted. Socket IDs are local to a match and never reused here.
export function createHistory(file, now = Date.now) {
  const records = new Map(), active = new Map();
  let next = -1, dirty = false, fault = false, writeError = false;
  function trim() {
    const cutoff = now() - retention;
    for (const [key, r] of records) {
      if (r.events.at(-1)?.t < cutoff) { r.events = r.events.filter(e => e.t >= cutoff); dirty = true; }
      if (r.clip?.at < cutoff) { delete r.clip; dirty = true; }
      if (r.reports.at(-1)?.at < cutoff) { r.reports = r.reports.filter(entry => entry.at >= cutoff); dirty = true; }
      if (r.at < cutoff || records.size > limit) { records.delete(key); dirty = true; }
    }
    const clips = [...records.values()].filter(r => r.clip).sort((a,b) => b.clip.at - a.clip.at);
    for (const r of clips.slice(clipLimit)) { delete r.clip; dirty = true; }
  }
  if (file && fs.existsSync(file)) {
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (data.version !== 1 || !Array.isArray(data.records)) throw Error('unknown version');
      if (!data.records.every(r => typeof r?.key === 'string' && Number.isSafeInteger(r.id) && r.id < 0
        && Array.isArray(r.events) && Array.isArray(r.reports) && Number.isFinite(r.at)
        && Number.isFinite(r.score) && (!r.clip || (Array.isArray(r.clip.frames) && Array.isArray(r.clip.other))))) throw Error('invalid history');
      for (const r of data.records) {
        records.set(r.key, r);
        next = Math.min(next, r.id - 1);
      }
      trim();
    } catch (e) {
      // Preserve the damaged file for recovery; do not overwrite it with an empty store.
      fault = true; console.error('DAC history read failed:', e.message);
    }
  }
  function save() {
    for (const a of active.values()) {
      a.decay(now());
      const r = records.get(a.historyKey);
      if (r && a.score) { r.remaining = a.remaining(now()); dirty = true; }
    }
    trim();
    if (!file || !dirty || fault) return;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify({ version: 1, records: [...records.values()] }), { mode: 0o600 });
      fs.renameSync(file + '.tmp', file);
      dirty = writeError = false;
    } catch (e) { writeError = true; console.error('DAC history write failed:', e.message); }
  }
  function update(key, fields) {
    const r = records.get(key) || { key, id: next--, score: 0, events: [], reports: [] };
    Object.assign(r, fields, { at: now() });
    records.delete(key); records.set(key, r); dirty = true;
    trim();
  }
  function connect(p, token, server) {
    const a = p.dac, key = idOf(token), old = records.get(key);
    active.set(key, a);
    a.historyKey = key;
    if (old) {
      a.score = old.score; a.events = old.events.slice();
      a.resume(now(), old.remaining);
    }
    a.persist = () => {
      if (active.get(key) !== a || (!a.events.length && !records.has(key))) return;
      update(key, { account: p.acct, server, score: a.score, events: a.events.slice(), remaining: a.remaining(now()) });
    };
    a.disconnect = () => {
      if (active.get(key) !== a) return;
      a.decay(now()); a.persist(); active.delete(key);
    };
  }
  function capture(killer, victim, server, weapon) {
    const a = killer.dac, b = victim.dac;
    if (!a?.historyKey || !b?.historyKey || a === b) return;
    if (active.get(a.historyKey) !== a || active.get(b.historyKey) !== b) return;
    const at = now();
    a.record(at, 'kill'); b.record(at, 'death');
    const clip = { at, victimId: b.historyKey, weapon, victim: victim.name, attacker: killer.name,
      frames: a.frames(at).filter(f => f[0] >= a.lifeStart && at - f[0] <= 10000).slice(-360),
      other: b.frames(at).filter(f => f[0] >= b.lifeStart && at - f[0] <= 10000).slice(-360) };
    const key = a.historyKey;
    if (a.score >= 50) update(key, { account: killer.acct, server, clip });
    b.incident = { key, reporter: b.historyKey, server, account: killer.acct, clip };
  }
  function report(a) {
    const incident = a.incident;
    a.incident = null;
    if (!incident || now() - incident.clip.at > 60000) return 'expired';
    const { key, account, server, clip, reporter } = incident;
    const previous = (records.get(key)?.reports || []).filter(r => now() - r.at < retention);
    if (previous.some(r => r.reporter === reporter && now() - r.at < 600000)) return 'duplicate';
    update(key, { account, server, clip, reports: [{ reporter, at: now() }, ...previous].slice(0,20) });
    return 'ok';
  }
  function summary(r) {
    return { reports: r?.reports.length || 0, clip: !!r?.clip };
  }
  return {
    connect, capture, report, save,
    summary: a => summary(records.get(a.historyKey)),
    rows: server => [...records.values()].filter(r => r.server === server && !active.has(r.key)).map(r => ({
      id: r.id, name: r.account, account: r.account, offline: true, score: r.score,
      events: r.events, ...summary(r)
    })),
    clip: (server, id, a) => (a ? records.get(a.historyKey) : [...records.values()].find(r => r.server === server && r.id === id))?.clip,
    remove(key) {
      active.delete(key); records.delete(key);
      for (const r of records.values()) {
        r.reports = r.reports.filter(entry => entry.reporter !== key);
        if (r.clip?.victimId === key) delete r.clip;
      }
      for (const a of active.values()) if (a.incident?.key === key) a.incident = null;
      dirty = true; save();
    },
    status: () => !file ? 'memory' : fault || writeError ? 'error' : 'disk'
  };
}

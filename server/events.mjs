/* The event settings of the admin panel (the «Ивенты» tab, admin.mjs / admin.html). The city runs five events:
   the «Царь горы» race to Church Hill (HOLY, combat.mjs), the cargo drop (CARGO, combat.mjs), the «Штурм Динабурга»
   (SIEGE, combat.mjs), the «Горячие небеса» drone raid (DRONES, combat.mjs, drones.mjs) and the «Шторм» finale
   of the match (MATCH / STORM, storm.mjs). Their rules are data, and this store lets the admin tune that data live:
   the saved overrides are written straight into the HOLY / CARGO / SIEGE / DRONES / MATCH / STORM objects — the game, the bots and
   the messages to the page read them from there, so a change takes effect at once, without a restart. The page gets
   the changed capture rules and buffs in the 'holy' message (holyPublic, game.mjs); the storm settings apply to the
   next match — the running one keeps its schedule (it is clock-driven and survives a restart).
   Each event also has an enabled flag: off pauses its automatic schedule (a running event finishes; the admin can
   start and stop it by hand). The settings live in a small json file (default server/data/events.json, EVENTS=off —
   no file, the changes stay in memory). Values are clamped to sane ranges, an unknown key is refused. */
import fs from 'node:fs';
import path from 'node:path';
import { HOLY, CARGO, SIEGE, DRONES, RAID_PLANS } from './combat.mjs';
import { MATCH, STORM } from './storm.mjs';

export const EVENT_KINDS = ['holy', 'cargo', 'storm', 'siege', 'drones'];
const DRONE_KEYS = ['firstMs', 'gapMs', 'warnMs', 'durMs', 'countMin', 'countMax', 'airMax', 'wavesMin', 'wavesMax', 'waveShare', 'humanW', 'mixFast', 'mixHeavy', 'mixScout', 'heavyHp', 'speed', 'diveSpeed', 'see', 'radius', 'dmg', 'maxDive', 'throughShare', 'sweepMax', 'lureR', 'inShare', 'plans'];
// the defaults: the rules as written in combat.mjs and storm.mjs, captured before any override
const DEF = {
  holy: { firstMs: HOLY.firstMs, gapMs: HOLY.gapMs, durMs: HOLY.durMs, warnMs: HOLY.warnMs, capMs: HOLY.capMs, capR: HOLY.capR, holdMs: HOLY.holdMs, prizeKills: HOLY.prizeKills, buffs: { ...HOLY.buffs } },
  cargo: { firstMs: CARGO.firstMs, gapMs: CARGO.gapMs, groundMs: CARGO.groundMs, markMs: CARGO.markMs, alt: CARGO.alt, speed: CARGO.speed, pickR: CARGO.pickR, beaconR: CARGO.beaconR, loot: Object.fromEntries(CARGO.loot) },
  storm: { share: MATCH.stormShare, suddenMs: STORM.suddenMs, suddenDps: STORM.suddenDps, rEnd: STORM.rEnd },
  siege: { firstMs: SIEGE.firstMs, gapMs: SIEGE.gapMs, regMs: SIEGE.regMs, prepMs: SIEGE.prepMs, durMs: SIEGE.durMs, warnMs: SIEGE.warnMs, holdMs: SIEGE.holdMs, capR: SIEGE.capR, balance: SIEGE.balance, prizeKills: SIEGE.prizeKills },
  drones: { ...Object.fromEntries(DRONE_KEYS.map(k => [k, DRONES[k]])), plans: { ...DRONES.plans } },
};
// defaults that were raised since: the file holds every value, so an old default in a file from before `v` was nobody's choice
const FILE_V = 2, WAS = { drones: { countMin: 20, countMax: 30 } };
const DEF_BUFFNAME = { ...HOLY.buffName };
// the sane ranges of every tunable value (nested keys as 'buffs.dmg'); the panel's inputs carry the same bounds
const RANGE = {
  holy: { firstMs: [10000, 21600000], gapMs: [30000, 86400000], durMs: [60000, 21600000], warnMs: [5000, 600000], capMs: [1000, 120000], capR: [3, 50], holdMs: [10000, 1800000], prizeKills: [0, 100], 'buffs.dmg': [1, 3], 'buffs.regen': [0, 20], 'buffs.speed': [1, 2], 'buffs.reload': [0.3, 1], 'buffs.rate': [0.3, 1] },
  cargo: { firstMs: [10000, 21600000], gapMs: [30000, 86400000], groundMs: [10000, 21600000], markMs: [0, 1800000], alt: [20, 500], speed: [1, 30], pickR: [1, 10], beaconR: [1, 30], 'loot.med': [0, 9], 'loot.nade': [0, 9], 'loot.smoke': [0, 9], 'loot.napalm': [0, 9], 'loot.optic': [0, 9] },
  storm: { share: [0.05, 0.5], suddenMs: [0, 300000], suddenDps: [1, 100], rEnd: [5, 100] },
  siege: { firstMs: [10000, 21600000], gapMs: [30000, 86400000], regMs: [30000, 1800000], prepMs: [10000, 600000], durMs: [60000, 3600000], warnMs: [5000, 600000], holdMs: [10000, 600000], capR: [3, 50], balance: [0, 20], prizeKills: [0, 100] },
  drones: { firstMs: [10000, 21600000], gapMs: [30000, 86400000], warnMs: [5000, 600000], durMs: [30000, 1800000], countMin: [1, 300], countMax: [1, 300], airMax: [5, 200], wavesMin: [1, 20], wavesMax: [1, 20], waveShare: [0.1, 0.95], humanW: [1, 50], mixFast: [0, 1], mixHeavy: [0, 1], mixScout: [0, 1], heavyHp: [1, 1000], speed: [8, 40], diveSpeed: [15, 70], see: [40, 300], radius: [2, 15], dmg: [10, 300], maxDive: [1, 10], throughShare: [0, 1], sweepMax: [0, 40], lureR: [0, 600], inShare: [0, 1], ...Object.fromEntries(Object.keys(RAID_PLANS).map(k => ['plans.' + k, [0, 10]])) },
};
const INT_KEYS = new Set(['capR', 'prizeKills', 'rEnd', 'balance', 'countMin', 'countMax', 'airMax', 'wavesMin', 'wavesMax', 'maxDive', 'sweepMax']);
const clone = o => JSON.parse(JSON.stringify(o));
function put(o, k, v) { const ps = k.split('.'); let t = o; for (let i = 0; i < ps.length - 1; i++) t = t[ps[i]] = t[ps[i]] || {}; t[ps[ps.length - 1]] = v; }
const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v));
const pct = x => Math.round(x * 100);

// the buff labels follow the values: the chat, the page chips and the admin panel all read HOLY.buffName
function buffName(b) {
  return {
    dmg: 'Урон +' + pct(b.dmg - 1) + '%',
    regen: 'Реген +' + (Math.round(b.regen * 10) / 10) + ' HP/с',
    speed: 'Скорость +' + pct(b.speed - 1) + '%',
    reload: 'Перезарядка −' + pct(1 - b.reload) + '% · темп +' + pct(1 - b.rate) + '%',
  };
}
// write one event's settings into the rules the game reads
function apply(kind, cfg) {
  if (kind === 'holy') {
    for (const k of ['firstMs', 'gapMs', 'durMs', 'warnMs', 'capMs', 'capR', 'holdMs', 'prizeKills']) HOLY[k] = cfg[k];
    HOLY.buffs = { ...cfg.buffs };
    HOLY.buffName = buffName(cfg.buffs);
  } else if (kind === 'cargo') {
    for (const k of ['firstMs', 'gapMs', 'groundMs', 'markMs', 'alt', 'speed', 'pickR', 'beaconR']) CARGO[k] = cfg[k];
    CARGO.loot = Object.entries(cfg.loot).filter(([, n]) => n > 0);
  } else if (kind === 'storm') {
    MATCH.stormShare = cfg.share; STORM.suddenMs = cfg.suddenMs; STORM.suddenDps = cfg.suddenDps; STORM.rEnd = cfg.rEnd;
  } else if (kind === 'siege') {
    for (const k of ['firstMs', 'gapMs', 'regMs', 'prepMs', 'durMs', 'warnMs', 'holdMs', 'capR', 'balance', 'prizeKills']) SIEGE[k] = cfg[k];
  } else if (kind === 'drones') {
    for (const k of DRONE_KEYS) DRONES[k] = k === 'plans' ? { ...cfg.plans } : cfg[k];
    DRONES.countMax = Math.max(DRONES.countMin, DRONES.countMax); DRONES.wavesMax = Math.max(DRONES.wavesMin, DRONES.wavesMax);   // the bounds stay in order
  }
}

export function createEvents({ file = null } = {}) {
  const st = {};
  for (const k of EVENT_KINDS) st[k] = { enabled: true, cfg: clone(DEF[k]) };
  function save() {
    if (!file) return;
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify({ v: FILE_V, ...st })); fs.renameSync(tmp, file); }
    catch (e) { console.error('events: не сохранились настройки', e.message); }
  }
  // a patch of settings: the known numeric keys, clamped; anything else is refused
  function set(kind, patch) {
    if (!st[kind]) return { error: 'bad-cfg' };
    if (!patch || typeof patch !== 'object') return { error: 'bad-cfg' };
    const flat = {};
    (function walk(o, pre) { for (const [k, v] of Object.entries(o)) { const key = pre ? pre + '.' + k : k; if (v && typeof v === 'object') walk(v, key); else flat[key] = v; } })(patch, '');
    for (const [key, v] of Object.entries(flat)) {
      const r = RANGE[kind][key];
      if (!r || typeof v !== 'number' || !Number.isFinite(v)) return { error: 'bad-cfg' };
      put(st[kind].cfg, key, clamp(INT_KEYS.has(key) || /^(loot|plans)\./.test(key) ? Math.round(v) : v, r));
    }
    apply(kind, st[kind].cfg); save();
    return { ok: true };
  }
  function reset(kind) {
    for (const k of kind === 'all' ? EVENT_KINDS : [kind]) {
      if (!st[k]) continue;
      st[k] = { enabled: true, cfg: clone(DEF[k]) };
      apply(k, st[k].cfg);
    }
    if (kind === 'all' || kind === 'holy') HOLY.buffName = { ...DEF_BUFFNAME };
    save();
    return { ok: true };
  }
  // the saved file: the enabled flags and the known keys of the settings (a stale or foreign value is dropped)
  if (file) {
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const k of EVENT_KINDS) {
        const s = saved && saved[k]; if (!s) continue;
        if (typeof s.enabled === 'boolean') st[k].enabled = s.enabled;
        if (s.cfg && typeof s.cfg === 'object') {
          const flat = {};
          (function walk(o, pre) { for (const [key, v] of Object.entries(o)) { const kk = pre ? pre + '.' + key : key; if (v && typeof v === 'object') walk(v, kk); else flat[kk] = v; } })(s.cfg, '');
          for (const [key, v] of Object.entries(flat)) { const r = RANGE[k][key]; if (r && typeof v === 'number' && Number.isFinite(v) && !(!saved.v && WAS[k] && WAS[k][key] === v)) put(st[k].cfg, key, clamp(v, r)); }
        }
      }
    } catch (e) { /* no file yet, or a broken one: the defaults stand */ }
  }
  for (const k of EVENT_KINDS) apply(k, st[k].cfg);
  return {
    enabled: kind => (st[kind] ? st[kind].enabled : true),
    setEnabled(kind, on) { if (!st[kind]) return { error: 'bad-cfg' }; st[kind].enabled = !!on; save(); return { ok: true }; },
    set, reset, save,
    view: () => Object.fromEntries(EVENT_KINDS.map(k => [k, { enabled: st[k].enabled, cfg: clone(st[k].cfg), defaults: clone(DEF[k]) }])),
  };
}

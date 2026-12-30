#!/usr/bin/env node
/* Where the bends of the streets have to stay tighter: writes src/world/road-curve-caps.mjs.

   Run with tools/warm.mjs serving this checkout, like tools/kerb-test.mjs:
     node tools/road-curves.mjs            finds the caps and writes them
     node tools/road-curves.mjs --check    counts the places where a rounded street comes up against something

   src/world/road-curves.mjs draws a street through its corners in a curve, which moves its inner side up to 1–2 m into
   the block. The lines are rounded here again beside the built city, and every curve is walked: where the inner edge of
   the sidewalk (of the asphalt where there is none) comes nearer to a wall, a house or a fence of the collision grid
   (COL) than half the width of the street (the asphalt nearer to a track), and nearer than the old corner had it, the nodes beside it get a shorter
   reach, until nothing is touched. What the streets themselves put up (lamps, signals, signs) moves with them and does
   not count. Run it again after a change to the lines, the houses or the fences; then tools/poles.cjs. */
import { readFileSync, writeFileSync } from 'node:fs';

async function bends(check) {
  const C = window.CITY, stamp = '?t=' + Date.now(), t0 = performance.now();
  const { COL, POLE_DOWN, POLE_TAG } = await import('/src/world/data.js');
  const { dec } = await import('/src/core/util.js');
  const { SegGrid } = await import('/src/core/seg-grid.mjs');
  const { findRings, keepTags, tagsOf } = await import('/src/world/roundabouts.js');
  const { stillAxis } = await import('/src/world/road-still.js');
  const { vidzemesWay } = await import('/src/world/vidzemes-profile.mjs');
  const { imWalk } = await import('/src/landmarks/imantas-street.mjs' + stamp);
  const { kaWalk } = await import('/src/landmarks/kandavas-street.mjs' + stamp);
  const { ctWalk } = await import('/src/landmarks/cietoksna-street.mjs' + stamp);
  const { vnWalk } = await import('/src/landmarks/vienibas-street.mjs' + stamp);
  const { viWalk } = await import('/src/landmarks/viestura-street.mjs' + stamp);
  const { REACH, halfOf, roundRoads } = await import('/src/world/road-curves.mjs' + stamp);
  const { CURVE_CAPS } = await import('/src/world/road-curve-caps.mjs' + stamp);
  const key = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10), old = new Map();
  for (let i = 0; i < CURVE_CAPS.length; i += 3) old.set(CURVE_CAPS[i] + ',' + CURVE_CAPS[i + 1], CURVE_CAPS[i + 2] / 10);
  const WALK = 2.7, NEAR = 0.1, s = COL.s, log = [];
  // corners held by hand: three lines meet at a sharp angle there, and the kerb stones of the curves cross (tools/kerb-test.mjs)
  const HOLD = ['-21944,1209', '7525,-7630', '-17448,16806', '-16219,17155', '-6854,4355'], caps = check ? old : new Map(HOLD.map(k => [k, 0]));
  const numeric = m => new Map([...m].map(([k, v]) => { const [x, z] = k.split(',').map(Number); return [x * 1048576 + z, v]; }));
  const tracks = new SegGrid(20); for (const l of C.l) if (l[0] === 8 || l[0] === 9) { const p = dec(l[2]); for (let i = 0; i + 3 < p.length; i += 2) tracks.add(p[i], p[i + 1], p[i + 2], p[i + 3], 1.3, 'track'); }   // the ends of the sleepers
  let found = [];
  for (let pass = 0; pass < (check ? 1 : 25); pass++) {
    const lines = C.l.map(l => ({ cls: l[0], name: l[1], pts: dec(l[2]), bridge: !!l[3] }));
    for (const l of lines) if (l.cls === 2 && C.names[l.name] === 'Vidzemes iela') l.pts = vidzemesWay(l.pts);
    for (const l of lines) if (l.cls === 2) imWalk(l);   // the straight north carriageway of Imantas iela
    for (const l of lines) if (l.cls <= 4) { kaWalk(l); ctWalk(l); viWalk(l); vnWalk(l); }   // Kandavas, Cietokšņa, Viestura and Vienības iela
    findRings(lines);
    const report = [], now = new Map(); for (const _ of roundRoads(lines, { tagsOf, keepTags, still: stillAxis(lines), caps: numeric(caps), report }));
    for (const { x, z, a } of report) now.set(key(x, z), Math.max(a, now.get(key(x, z)) || 0));   // the reach a corner has now
    found = [];
    for (const l of lines) {
      if (!l.raw) continue;
      const { cls, raw: r, pts: p } = l, t = cls <= 3 ? tagsOf(p) : null;
      const hw = halfOf(cls, t), W = hw + (cls > 3 ? 0.1 : t?.rural ? 1.2 : t?.noWalk ? 0.3 : WALK), was = new SegGrid(20);
      for (let i = 0; i + 3 < r.length; i += 2) was.add(r[i], r[i + 1], r[i + 2], r[i + 3], 0, 0);
      const before = (x, z) => { let m = W + 3; was.near(x, z, m, (id, d) => { if (d < m) m = d; }); return m; };
      const hits = new Map();
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dz)));
        if (n > 8 && before(p[i] + dx / 2, p[i + 1] + dz / 2) < 0.02) continue;   // a straight piece, where it was
        for (let k = 0; k < n; k++) { const x = p[i] + dx * k / n, z = p[i + 1] + dz * k / n; if (before(x, z) < 0.03) continue;
          if (cls < 6) tracks.near(x, z, hw + 1.3, (id, d) => { const gap = d - 1.3, h = hits.get(-id - 1); if (gap < hw - NEAR && (!h || gap < h[0])) hits.set(-id - 1, [gap, x, z]); });
          COL.near(x, z, W, (id, d) => { const o = id * 6, tag = s[o + 5]; if (tag === POLE_TAG || tag === POLE_DOWN) return; const gap = d - s[o + 4], h = hits.get(id); if (gap < W - NEAR && (!h || gap < h[0])) hits.set(id, [gap, x, z]); }); }
      }
      for (const [id, [gap, x, z]] of hits) {   // the old line against the same wall
        const s = id < 0 ? tracks.s : COL.s, w = id < 0 ? hw : W, o = (id < 0 ? -id - 1 : id) * 6, ex = s[o + 2] - s[o], ez = s[o + 3] - s[o + 1], m = Math.max(1, Math.ceil(Math.hypot(ex, ez) / 0.5)); let b = 1e9;
        for (let k = 0; k <= m; k++) b = Math.min(b, before(s[o] + ex * k / m, s[o + 1] + ez * k / m));
        const worse = Math.min(w, b - s[o + 4]) - gap; if (worse > NEAR) found.push({ l, x, z, worse, gap, cls, tag: s[o + 5] });
      }
    }
    log.push(found.length); if (check || !found.length || log.length > 3 && log.at(-4) === found.length) break;
    const cut = new Map();
    for (const { l, x, z, worse } of found) { const r = l.raw;   // the corners within reach of the place, the nearest first to blame
      const at = []; for (let i = 0; i < r.length; i += 2) { const d = Math.hypot(r[i] - x, r[i + 1] - z); if (d < REACH[l.cls] * 1.5) at.push([d, i]); }
      at.sort((u, v) => u[0] - v[0]);
      for (const [d, i] of at.slice(0, 2)) if (d < at[0][0] + 6) { const k = key(r[i], r[i + 1]); cut.set(k, [Math.max(cut.get(k)?.[0] || 0, worse), l.cls]); } }
    for (const [k, [w, cls]] of cut) { const a = Math.min(caps.get(k) ?? REACH[cls], now.get(k) ?? 6), b = Math.round(a * Math.max(0.35, Math.min(0.85, 1 - w / 2)) * 10) / 10; caps.set(k, b < 1 ? 0 : b); }
  }
  const byCls = {}; for (const f of found) byCls[f.cls] = (byCls[f.cls] || 0) + 1;
  return { log, byCls, caps: check ? caps.size : [...caps].flatMap(([k, v]) => [...k.split(',').map(Number), Math.round(v * 10)]), ms: Math.round(performance.now() - t0),
    worst: found.sort((a, b) => b.worse - a.worse).slice(0, 12).map(f => `${f.worse.toFixed(2)} m nearer, ${f.gap.toFixed(2)} m from the axis at (${f.x.toFixed(1)}, ${f.z.toFixed(1)}), class ${f.cls}, tag ${f.tag}`) };
}

const check = process.argv.includes('--check'), warm = process.env.WARM || 'http://127.0.0.1:8771';
const response = await fetch(warm + '/__warm/eval', { method: 'POST', body: `(${bends.toString()})(${check})` });
const { result, error } = await response.json(); if (!response.ok || !result) throw Error(error || 'No answer');
if (!check) {
  const f = new URL('../src/world/road-curve-caps.mjs', import.meta.url), head = readFileSync(f, 'utf8').split('export const')[0], c = result.caps, rows = [];
  for (let i = 0; i < c.length; i += 36) rows.push('  ' + c.slice(i, i + 36).join(', '));
  writeFileSync(f, `${head}export const CURVE_CAPS = [\n${rows.join(',\n')}\n];\n`); result.caps = c.length / 3;
}
console.log(result); if (check && Object.keys(result.byCls).some(c => c < 6)) process.exit(1);   // a footway may end up to 0.2 m nearer a wall, with the node of a street it shares

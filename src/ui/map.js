import { STATE } from '../core/state.js';
import { P } from '../game/player.js';
import { PLACES } from './places.mjs';
import { drawVehicles } from '../transit/transit.js';
import { AREAS, BLD, LINES, ROAD, inWater } from '../world/data.js';
import { canvas } from '../render/renderer.js';
import { $, C, HX, HY, NAMES, write } from '../core/env.js';
import { beyond } from '../landmarks/border-plan.mjs';
import { bearing, distance, sector } from './map-nav.mjs';
import { carStops, initDirectory } from './map-directory.js';
import { drawGrid, pinLeft, pinText, playerArrow, scaleBar, waypoint } from './map-art.js';

/* ---------- 2D map (minimap and full map) ----------
   Both are drawn from square tiles of the map (256 CSS pixels, at zoom levels half an octave apart) that are drawn
   once, beside the game, and kept: the level is the next finer one, scaled down to the zoom of the moment, and every tile carries a 2 px
   margin so the scaled tiles overlap without seams. What lies in a tile is found through a grid of the areas, houses
   and lines (400 m cells). The full map adds over the tiles the names of the streets, of the river and of the places,
   and, every frame, the vehicles and the player. */

/* ---- colours: day and night ---- */
const PAL = {
  day: { bg: '#dce4e2', area: ['#78b8d5', '#93bda5', '#afcdb9', '#c4dcca', '#a8cfb4', '#bdd4be', '#eedcb5', '#e3e1cb', '#dde2df', '#c8cfd4', '#99c9a8', '#c4d7c3', '#d2d7d4', '#bdd9bd', '#c4cecf'],
    bld: '#aabac2', shed: '#bfcbce', edge: '#8097a4', water: '#78b8d5', casing: '#abbcc1', majorCase: '#c48943', major: '#ffce80', minor: '#fffefa',
    path: '#aebeb5', track: '#b39f7d', rail: '#7a868a', railDash: '#f4f2ea', tram: '#b3272d',
    text: '#132c41', halo: '#f5f9f4f0', waterText: '#14587d', place: '#0a577f', poi: '#465c6a' },
  night: { bg: '#182e40', area: ['#155373', '#1d453e', '#21483f', '#28473f', '#205248', '#26473e', '#50483c', '#283c3a', '#1d3343', '#273646', '#26614c', '#2a483e', '#2b3d4a', '#24453d', '#2e4250'],
    bld: '#425e70', shed: '#364e5e', edge: '#5b7c8f', water: '#155373', casing: '#172c3a', majorCase: '#80592f', major: '#efb55e', minor: '#819ba9',
    path: '#526772', track: '#736955', rail: '#928e86', railDash: '#273642', tram: '#df6763',
    text: '#f5fcff', halo: '#0d2132f2', waterText: '#86d7f4', place: '#72d4ff', poi: '#b8ccda' }
};
const pal = () => (STATE.night ? PAL.night : PAL.day);

/* ---- what lies where: a grid of the map features ---- */
const CELL = 400;
let IDX = null;
function mapIndex() {
  if (IDX) return IDX;
  const cells = new Map();
  const add = (bb, kind, id) => {
    for (let i = Math.floor(bb[0] / CELL); i <= Math.floor(bb[2] / CELL); i++) for (let j = Math.floor(bb[1] / CELL); j <= Math.floor(bb[3] / CELL); j++) {
      const k = (i + 100) * 1000 + j + 100; let c = cells.get(k); if (!c) cells.set(k, c = [[], [], []]); c[kind].push(id);
    }
  };
  AREAS.forEach((a, n) => add(a.bb, 0, n)); BLD.forEach((b, n) => add(b.bb, 1, n)); LINES.forEach((l, n) => add(l.bb, 2, n));
  IDX = { cells, mark: [new Uint32Array(AREAS.length), new Uint32Array(BLD.length), new Uint32Array(LINES.length)], gen: 0 };
  return IDX;
}
// the areas, houses and lines whose boxes meet the box, each in its old order (the order the layers are drawn in)
function query(x0, z0, x1, z1) {
  const I = mapIndex(), g = ++I.gen, out = [[], [], []];
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
    const c = I.cells.get((i + 100) * 1000 + j + 100); if (!c) continue;
    for (let k = 0; k < 3; k++) for (const id of c[k]) if (I.mark[k][id] !== g) { I.mark[k][id] = g; out[k].push(id); }
  }
  for (const o of out) o.sort((a, b) => a - b);
  return out;
}

/* ---- one view of the map: areas, houses, lines ----
   A generator: it gives way (yield) after every piece of work, a fraction of a millisecond (mapTick below). The path of
   the houses is one, so that two of them side by side leave no seam: it grows from step to step. */
function* drawMap(ctx, w, h, cx, cz, ppm, dpr, K) {
  const detail = ppm > 0.22 ? 2 : ppm > 0.07 ? 1 : 0, px = 1 / ppm;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = K.bg; ctx.fillRect(0, 0, w, h);
  const x0 = cx - w / 2 / ppm, x1 = cx + w / 2 / ppm, z0 = cz - h / 2 / ppm, z1 = cz + h / 2 / ppm;
  ctx.setTransform(ppm * dpr, 0, 0, ppm * dpr, (w / 2 - cx * ppm) * dpr, (h / 2 - cz * ppm) * dpr);
  const vis = bb => bb[2] >= x0 && bb[0] <= x1 && bb[3] >= z0 && bb[1] <= z1;
  const ring = r => { ctx.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) ctx.lineTo(r[i], r[i + 1]); ctx.closePath(); };
  const [areas, blds, lines] = query(x0, z0, x1, z1);
  for (const n of areas) { const a = AREAS[n], c = K.area[a.cls]; if (!c || !vis(a.bb)) continue; ctx.beginPath(); for (const r of a.rings) ring(r); ctx.fillStyle = c; ctx.fill('evenodd'); yield; }
  if (detail > 0) {
    for (const shed of [false, true]) {
      if (shed && detail < 2) continue;
      let k = 0; ctx.beginPath(); for (const n of blds) { const b = BLD[n]; if ((b.kind === 7) === shed && vis(b.bb)) ring(b.ring); if (++k % 50 === 0) yield; }
      ctx.fillStyle = shed ? K.shed : K.bld; ctx.fill(); yield;
      if (ppm > 0.7) { ctx.strokeStyle = K.edge; ctx.lineWidth = px; ctx.stroke(); yield; }   // close in, the outlines of the houses
    }
  }
  // lines of one kind go into one path: all lines of a class have the same width
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  function* pass(test, color, wOf, dash) {
    const byW = new Map(); let k = 0;
    for (const n of lines) { const l = LINES[n]; if (!test(l.cls) || !vis(l.bb)) continue; const lw = wOf(l); let a = byW.get(lw); if (!a) byW.set(lw, a = []); a.push(l.pts); }
    ctx.strokeStyle = color; ctx.setLineDash(dash || []);
    for (const [lw, list] of byW) { ctx.lineWidth = lw; ctx.beginPath(); for (const p of list) { ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); if (++k % 50 === 0) yield; } ctx.stroke(); yield; }
    ctx.setLineDash([]); yield;
  }
  const road = (l, mul, min) => Math.max(l.w * mul, min * px);
  yield* pass(c => c === 10 || c === 11, K.water, l => road(l, 1, 0.8));
  if (detail > 1) { yield* pass(c => c === 6 || c === 15, K.path, l => road(l, 1, 0.6), ppm > 1.2 ? [3 * px, 2 * px] : null); yield* pass(c => c === 7, K.track, l => road(l, 1, 0.7), [4 * px, 3 * px]); }
  // railways: a grey line, closer in with white dashes across it
  yield* pass(c => c === 8, K.rail, l => road(l, 0.5, ppm > 0.25 ? 3 : 0.9));
  if (ppm > 0.25) yield* pass(c => c === 8, K.railDash, l => road(l, 0.3, 1.4), [6 * px, 6 * px]);
  // roads: the casings first, then the fills, so that the junctions join
  const cased = ppm > 0.12, minor = c => c === 4 || c === 5;
  if (cased && detail > 0) yield* pass(minor, K.casing, l => road(l, 1, 0.7) + 1.6 * px);
  if (cased) { yield* pass(c => c === 3, K.casing, l => road(l, 1, 1.1) + 1.6 * px); yield* pass(c => c <= 2, K.majorCase, l => road(l, 1.1, 1.8) + 1.8 * px); }
  if (detail > 0) yield* pass(minor, K.minor, l => road(l, 1, 0.7));
  yield* pass(c => c === 3, K.minor, l => road(l, 1, 1.1));
  yield* pass(c => c <= 2, K.major, l => road(l, 1.1, 1.8));
  if (detail > 1) yield* pass(c => c === 9, K.tram, l => road(l, 0.25, 1));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/* ---- the tiles ----
   No frame waits for one: a tile not drawn yet is asked for (WANT) and drawn beside the game, a little a frame (mapTick,
   from the frame loop). A tile of a dense quarter took 4–20 ms, and driving across the city the minimap stopped up to
   four times in one frame (70 ms). Until it is there its place shows the same tile of the other palette (at dusk), the
   one an octave coarser, or the bare ground. The minimap asks for the tiles EARLY pixels past its edges too, so they are
   there before it comes to them. */
const TS = 256, PAD = 2, EARLY = 96;
const MT = { max: 20, cache: new Map() }, BT = { max: 64, cache: new Map() };   // minimap, full map (emptied when it closes)
const tileKey = (lv, i, j, dpr, night) => lv + ':' + i + ':' + j + ':' + (night ? 1 : 0) + ':' + dpr;
let WANT = [], job = null;   // the tiles asked for { T: the cache, k: the key, lv, i, j, dpr, night, seen: it is in view }, the one being drawn
function getTile(T, lv, i, j, dpr, night) {
  const k = tileKey(lv, i, j, dpr, night), c = T.cache.get(k);
  if (c) { T.cache.delete(k); T.cache.set(k, c); }   // the caches keep the most recently used tiles
  return c;
}
/* the view (cx, cz) at ppm into a w × h canvas, the tiles that are missing asked for; early: how many pixels past the edge */
function drawTiles(ctx, T, w, h, cx, cz, ppm, dpr, early = 0) {
  const lv = Math.ceil(Math.log2(ppm) * 2 - 1e-6), lp = Math.pow(2, lv / 2), s = ppm / lp, size = TS / lp, S = (TS + 2 * PAD) * s, night = STATE.night, miss = [];
  WANT = WANT.filter(q => q.T !== T);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingEnabled = true;
  const at = (c, half) => Math.floor((c + half / ppm) / size), a = w / 2 + early, b = h / 2 + early, i0 = at(cx, -a), i1 = at(cx, a), j0 = at(cz, -b), j1 = at(cz, b);
  T.max = Math.max(T.max, Math.ceil(1.5 * (i1 - i0 + 1) * (j1 - j0 + 1)));   // a big window shows up to 90 tiles: with fewer kept they would push one another out for ever
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (T === BT && (i * size >= HX || (i + 1) * size <= -HX || j * size >= HY || (j + 1) * size <= -HY)) continue;
    const x = w / 2 + (i * size - cx) * ppm, y = h / 2 + (j * size - cz) * ppm, L = size * ppm, seen = x < w && x + L > 0 && y < h && y + L > 0;
    let t = getTile(T, lv, i, j, dpr, night);
    if (!t) miss.push({ T, k: tileKey(lv, i, j, dpr, night), lv, i, j, dpr, night, seen, d: Math.hypot(x + L / 2 - w / 2, y + L / 2 - h / 2) + (seen ? 0 : 1e6) });
    if (!seen) continue;
    if (t ||= getTile(T, lv, i, j, dpr, !night)) { ctx.drawImage(t, x - PAD * s, y - PAD * s, S, S); continue; }
    t = getTile(T, lv - 2, i >> 1, j >> 1, dpr, night);   // an octave coarser: four times the ground, half the detail
    if (t) { const qi = i - 2 * (i >> 1), qj = j - 2 * (j >> 1), src = (TS / 2) * (t.width / (TS + 2 * PAD)), o = PAD * (t.width / (TS + 2 * PAD)); ctx.drawImage(t, o + qi * src, o + qj * src, src, src, x, y, L, L); }
    else { ctx.fillStyle = pal().bg; ctx.fillRect(x, y, L + 1, L + 1); }
  }
  WANT.push(...miss.sort((p, q) => p.d - q.d));
}
// draws the tiles asked for, those in view first, for ms milliseconds
function mapTick(ms) {
  const until = performance.now() + ms;
  while ((job || WANT.length) && performance.now() < until) {
    if (!job) {
      const q = WANT.shift(); if (q.T.cache.has(q.k)) continue;
      const ppm = Math.pow(2, q.lv / 2), S = TS + 2 * PAD, size = TS / ppm, c = document.createElement('canvas'); c.width = c.height = Math.round(S * q.dpr);
      job = { ...q, c, it: drawMap(c.getContext('2d'), S, S, (q.i + 0.5) * size, (q.j + 0.5) * size, ppm, q.dpr, q.night ? PAL.night : PAL.day) };
    }
    if (!job.it.next().done) continue;
    const { T, k, c, seen } = job; job = null;
    T.cache.set(k, c); if (T.cache.size > T.max) T.cache.delete(T.cache.keys().next().value);
    if (seen && T === MT) STATE.mapTimer = 0;   // onto the minimap with the next frame
  }
}

/* ---- the minimap ---- */
const mini = $('minimap'), mctx = mini.getContext('2d'); STATE.mapTimer = 0;
function drawMini() {
  const css = mini.clientWidth || 190, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (mini.width !== Math.round(css * dpr)) mini.width = mini.height = Math.round(css * dpr);
  const ppm = P.fly ? Math.max(0.03, css / (700 + P.y * 9)) : css / 380;
  drawTiles(mctx, MT, css, css, P.x, P.z, ppm, dpr, EARLY);
  drawVehicles(mctx, P.x, P.z, ppm, css, css, ppm > 0.1 ? 3.5 : 2.5);
  const view = { cx: P.x, cz: P.z, w: css, h: css, ppm };
  waypoint(mctx, target, P, view, true, true);
  if (STATE.mapOverlay) STATE.mapOverlay(mctx, P.x, P.z, ppm, css, css);
  waypoint(mctx, target, P, view, true, false);
  playerArrow(mctx, css / 2, css / 2, P.yaw, 1);
}

/* ---- names on the full map ----
   Placed for one zoom and kept while the map is only moved (they stand at points of the city), placed anew when the
   zoom changes or the map has moved by a good part of its size. A street gets its name along its straightest
   stretch that is long enough for it, upright, and no closer than 260 px to the same name; nothing may cover
   anything already placed. The order is the priority: the places of the list, the main streets, the river, the
   smaller streets, the named sights. */
// the middle of the Daugava, west to east (the river has no name in the data of the city)
const DAUGAVA = [-6250, -3334, -5750, -2814, -5250, -2194, -4750, -1634, -4250, -614, -3750, -164, -3250, -54, -2750, 266, -2250, 1576, -2000, 1756, -1500, 1986, -1000, 2276, -500, 2426, 0, 2516, 500, 2496, 1000, 2466, 1500, 2376, 2000, 2306, 2500, 2336, 3000, 2456, 3500, 2446, 4000, 2336, 4500, 2256, 5000, 1936, 5500, 1536, 5750, 1056, 6000, 466];
const FONT = '"Golos Text", system-ui, sans-serif';
const STREET = [   // road classes: minimum zoom (px per m), font
  [0.16, '600 12px ' + FONT], [0.16, '600 12px ' + FONT], [0.2, '600 12px ' + FONT], [0.32, '500 11px ' + FONT], [0.9, '500 10.5px ' + FONT], [0.6, '500 10.5px ' + FONT]
];
let LBL = null;
const widths = new Map();
function textW(ctx, font, text) { const k = font + '|' + text; let w = widths.get(k); if (w === undefined) { ctx.font = font; w = ctx.measureText(text).width; widths.set(k, w); } return w; }
function placeLabels(ctx, V) {
  const { w, h, ppm, cx, cz } = V, boxes = [], items = [], seen = new Map();
  const sx = x => w / 2 + (x - cx) * ppm, sy = z => h / 2 + (z - cz) * ppm;
  const xmin = Math.max(2, sx(-HX)), xmax = Math.min(w - 2, sx(HX)), ymin = Math.max(2, sy(-HY)), ymax = Math.min(h - 2, sy(HY));
  const free = b => { if (b[0] < xmin || b[1] < ymin || b[2] > xmax || b[3] > ymax) return false; for (const o of boxes) if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) return false; return true; };
  const reserve = ({ x, z }, r) => boxes.push([sx(x) - r, sy(z) - r, sx(x) + r, sy(z) + r]);
  if (layers.auto.checked) for (const stop of carStops()) reserve(stop, 8);
  reserve(P, 15);
  if (target) {
    const x = sx(target.x), y = sy(target.z);
    boxes.push([x - 12, y - 29, x + 12, y + 3]);
    if (target.label && x >= 16 && x <= w - 16 && y > 65 && y <= h - 16) {
      const left = pinLeft(x, w, target.label.width);
      boxes.push([left, y - 56, left + target.label.width, y - 31]);
    }
  }
  // The curated list and the city data may capitalise the same name differently.
  const near = (text, x, y, d) => { for (const [a, b] of seen.get(text.toLowerCase()) || []) if ((a - x) ** 2 + (b - y) ** 2 < d * d) return true; return false; };
  const keep = (text, x, y) => { const name = text.toLowerCase(); let l = seen.get(name); if (!l) seen.set(name, l = []); l.push([x, y]); };
  boxes.push([0, h - 36, Math.min(185, w / 4 + 66), h], [w - 64, h - 107, w, h], [w - 64, 0, w, 75]);
  if (target?.name) keep(target.name, sx(target.x), sy(target.z));
  // a name along a line (screen points): its straightest long stretches, the longest first
  const along = (pts, text, font, fs, kind, gap) => {
    const tw = textW(ctx, font, text), n = pts.length >> 1, runs = [];
    let i = 0;
    while (i < n - 1) {
      const ax = pts[2 * i], ay = pts[2 * i + 1]; let bx = pts[2 * i + 2], by = pts[2 * i + 3], j = i + 1; const a0 = Math.atan2(by - ay, bx - ax);
      while (j < n - 1) { const qx = pts[2 * j + 2], qy = pts[2 * j + 3]; let d = Math.atan2(qy - by, qx - bx) - a0; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) > 0.28) break; bx = qx; by = qy; j++; }
      const len = Math.hypot(bx - ax, by - ay); if (len >= tw + 14) runs.push([len, ax, ay, bx, by]);
      i = j;
    }
    runs.sort((p, q) => q[0] - p[0]);
    for (const [len, ax, ay, bx, by] of runs) {
      let ang = Math.atan2(by - ay, bx - ax); if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
      // along a long stretch the name may stand more than once
      for (let k = 1, m = Math.max(1, Math.floor(len / (tw + gap))); k <= m; k++) {
        const f = (k - 0.5) / m, x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
        if (near(text, x, y, gap)) continue;
        const c = Math.abs(Math.cos(ang)), s = Math.abs(Math.sin(ang)), hw = tw / 2 + 3, hh = fs / 2 + 2, ex = c * hw + s * hh, ey = s * hw + c * hh, b = [x - ex, y - ey, x + ex, y + ey];
        if (!free(b)) continue;
        boxes.push(b); keep(text, x, y); items.push({ x: cx + (x - w / 2) / ppm, z: cz + (y - h / 2) / ppm, ang, text, font, kind });
      }
    }
  };
  const toScreen = p => { const o = new Float32Array(p.length); for (let i = 0; i < p.length; i += 2) { o[i] = sx(p[i]); o[i + 1] = sy(p[i + 1]); } return o; };
  const x0 = cx - w / 2 / ppm, x1 = cx + w / 2 / ppm, z0 = cz - h / 2 / ppm, z1 = cz + h / 2 / ppm;
  // 1. the places of the list: a dot and the name beside it
  const placeFont = '600 13px ' + FONT;
  for (const p of PLACES) {
    const x = sx(p[2]), y = sy(p[3]); if (x < -50 || y < -20 || x > w + 50 || y > h + 20) continue;
    const tw = textW(ctx, placeFont, p[0]);
    const right = [x - 5, y - 10, x + tw + 13, y + 10], left = [x - tw - 13, y - 10, x + 5, y + 10];
    const b = free(right) ? right : free(left) ? left : null;
    if (!b) { const d = [x - 5, y - 5, x + 5, y + 5]; if (free(d)) { boxes.push(d); items.push({ x: p[2], z: p[3], dot: true, kind: 'place', name: p[0] }); } continue; }
    boxes.push(b); keep(p[0], x, y);
    items.push({ x: p[2], z: p[3], dot: true, text: p[0], font: placeFont, left: b === left, kind: 'place', tw });
  }
  // 2–4. streets by class (the main ones first), the river between the main and the smaller streets
  const [, , lines] = query(x0, z0, x1, z1);
  const streets = cls => { const [minZ, font] = STREET[cls]; if (ppm < minZ) return; const fs = parseFloat(font.split(' ')[1]);
    const list = lines.map(n => LINES[n]).filter(l => l.cls === cls && l.name >= 0).sort((a, b) => (b.bb[2] - b.bb[0] + b.bb[3] - b.bb[1]) - (a.bb[2] - a.bb[0] + a.bb[3] - a.bb[1]));
    for (const l of list) along(toScreen(l.pts), NAMES[l.name], font, fs, 'street', 260); };
  streets(0); streets(1); streets(2);
  along(toScreen(DAUGAVA), 'Daugava', 'italic 500 15px ' + FONT, 15, 'water', 520);
  streets(3); streets(5); streets(4);
  // 5. the named sights of the city data
  if (ppm >= 0.45) {
    const font = 'italic 500 11px ' + FONT;
    for (const p of C.p) {
      const x = sx(p[1]), y = sy(p[2]); if (x < 0 || y < 0 || x > w || y > h) continue;
      const text = NAMES[p[0]], tw = textW(ctx, font, text), b = [x - 4, y - 8, x + tw + 10, y + 8];
      if (!free(b) || near(text, x, y, 150)) continue;
      boxes.push(b); keep(text, x, y);
      items.push({ x: p[1], z: p[2], dot: true, text, font, kind: 'poi', tw });
    }
  }
  return { ppm, cx, cz, w, h, night: STATE.night, items };
}
function drawLabels(ctx, V) {
  const K = pal(); ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const it of LBL.items) {
    const x = V.w / 2 + (it.x - V.cx) * V.ppm, y = V.h / 2 + (it.z - V.cz) * V.ppm;
    if (it.dot) {
      ctx.beginPath(); ctx.arc(x, y, it.kind === 'place' ? 3.5 : 2.5, 0, 6.3); ctx.fillStyle = it.kind === 'place' ? K.place : K.poi; ctx.fill(); ctx.strokeStyle = STATE.night ? '#141a1f' : '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
      if (!it.text) continue;
      ctx.font = it.font; ctx.textAlign = it.left ? 'right' : 'left'; const tx = x + (it.left ? -8 : 8);
      ctx.lineWidth = 3; ctx.strokeStyle = K.halo; ctx.strokeText(it.text, tx, y); ctx.fillStyle = it.kind === 'place' ? K.text : K.poi; ctx.fillText(it.text, tx, y);
      continue;
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(it.ang); ctx.font = it.font; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = K.halo; ctx.strokeText(it.text, 0, 0); ctx.fillStyle = it.kind === 'water' ? K.waterText : K.text; ctx.fillText(it.text, 0, 0);
    ctx.restore();
  }
}

/* ---- the full map: moved by dragging, zoomed by the wheel, the buttons, the keys or two fingers ---- */
const big = $('bigmap'), bigC = $('mapCanvas'), bctx = bigC.getContext('2d');
const V = { cx: 0, cz: 0, ppm: 0.05, fit: 0.05, w: 0, h: 0, dpr: 1, opened: false };
const MAXPPM = 6;
const layers = { auto: $('mapAuto'), names: $('mapNames'), grid: $('mapGrid'), transit: $('mapTransit') };
const key = $('mapKey'), go = $('mapGo'), clear = $('mapClear');
let target = null;
const directory = initDirectory(it => { mark(it); showTarget(); }, () => target, dismiss);
const worldAt = (x, y) => ({ x: V.cx + (x - V.w / 2) / V.ppm, z: V.cz + (y - V.h / 2) / V.ppm });
const square = p => sector(p.x, p.z, HX, HY);
function sizeMap() {
  const overview = !V.opened || V.ppm <= V.fit;
  V.w = Math.max(1, bigC.clientWidth); V.h = Math.max(1, bigC.clientHeight); V.dpr = Math.min(2, window.devicePixelRatio || 1);
  bigC.width = Math.round(V.w * V.dpr); bigC.height = Math.round(V.h * V.dpr);
  if (target) target.label = pinText(bctx, target.name, V.w);
  const gap = Math.min(28, Math.min(V.w, V.h) * 0.08);
  V.fit = Math.min((V.w - 2 * gap) / (2 * HX), (V.h - 2 * gap) / (2 * HY)); LBL = null;
  if (!V.opened && Math.min(V.w, V.h) < 500) centerOn(P);
  else if (overview) showAll(); else clampView();
}
function clampView() {
  V.ppm = Math.max(V.fit, Math.min(MAXPPM, V.ppm));
  V.cx = Math.max(-HX, Math.min(HX, V.cx)); V.cz = Math.max(-HY, Math.min(HY, V.cz));
}
function zoomAt(f, x, y) {
  const p = worldAt(x, y);
  if (V.ppm * f <= V.fit && f < 1) { showAll(); return; }
  V.ppm = Math.max(V.fit, Math.min(MAXPPM, V.ppm * f));
  V.cx = p.x - (x - V.w / 2) / V.ppm; V.cz = p.z - (y - V.h / 2) / V.ppm; clampView();
}
function driveMap(dx, dy, f) {
  V.cx += dx / V.ppm; V.cz += dy / V.ppm;
  if (f !== 1) zoomAt(f, V.w / 2, V.h / 2);
  clampView(); describe(V.w / 2, V.h / 2);
}
function showAll() { V.ppm = V.fit; V.cx = V.cz = 0; }
function centerOn(p) { V.ppm = Math.max(V.ppm, 0.7); V.cx = p.x; V.cz = p.z; clampView(); hint(); }
function showMe() { centerOn(P); }
function showTarget() { if (target) { centerOn(target); bigC.focus(); } }
function showKey(open) {
  key.hidden = !open; $('mapLayers').setAttribute('aria-expanded', String(open));
}
function dismiss() { showKey(false); directory.drawer(false); }
function openMap() {
  big.hidden = false; STATE.mapOpen = true; if (document.pointerLockElement) document.exitPointerLock();
  sizeMap(); V.opened = true;
  directory.update(); hint(); bigC.focus();
}
function closeMap() {
  dismiss(); ptrs.clear(); drag = null; bigC.style.cursor = '';
  big.hidden = true; STATE.mapOpen = false; BT.cache.clear(); WANT = WANT.filter(q => q.T !== BT);
  if (job && job.T === BT) job = null;
  LBL = null; canvas.focus();
}
function mark(p) {
  target = p && { x: p.x, z: p.z, name: p.name, label: pinText(bctx, p.name, V.w) };
  STATE.mapTimer = 0; LBL = null;
  go.disabled = clear.hidden = !p;
  $('mapPlace').textContent = p?.name || 'Личная метка';
  if (!p) $('mapDistance').textContent = 'Выберите место или точку на карте';
  directory.selectRow(p);
  targetInfo(); hint();
}
function targetInfo() {
  if (!target) return;
  const dx = target.x - P.x, dz = target.z - P.z, d = Math.hypot(dx, dz);
  const course = d < 3 ? 'Вы на месте' : distance(d) + ' · ' + bearing(dx, dz);
  write($('mapDistance'), square(target) + ' · ' + course + (beyond(target.x, target.z) > 0 ? ' · Карантин' : ''));
}
function readout(p, name) {
  const lat = (C.lat0 - p.z / C.ky).toFixed(4), lon = (C.lon0 + p.x / C.kx).toFixed(4);
  write($('mapSquare'), square(p) || '—');
  write($('mapReadout'), name);
  write($('mapCoords'), lat + '° с. ш., ' + lon + '° в. д.');
}
function hint() { readout(P, 'Вы здесь'); }
// The map and the mini-map share all combat information. The filters only affect the big map.
function mapFrame() {
  if (big.hidden) return;
  const ctx = bctx, { w, h, ppm, cx, cz } = V;
  drawTiles(ctx, BT, w, h, cx, cz, ppm, V.dpr); mapTick(30);
  ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  drawGrid(ctx, V, layers.grid.checked, STATE.night);
  waypoint(ctx, target, P, V, false, true);
  if (layers.names.checked) {
    if (!LBL || LBL.ppm !== ppm || LBL.night !== STATE.night || (!drag && (Math.abs(LBL.cx - cx) * ppm > w * 0.3 || Math.abs(LBL.cz - cz) * ppm > h * 0.3))) LBL = placeLabels(ctx, V);
    drawLabels(ctx, V);
  }
  if (layers.transit.checked) {
    ctx.save(); ctx.beginPath(); ctx.rect(w / 2 - (cx + HX) * ppm, h / 2 - (cz + HY) * ppm, 2 * HX * ppm, 2 * HY * ppm); ctx.clip();
    drawVehicles(ctx, cx, cz, ppm, w, h, ppm > 0.5 ? 4 : 2.5);
    ctx.restore();
  }
  if (STATE.mapOverlay) STATE.mapOverlay(ctx, cx, cz, ppm, w, h, layers.auto.checked);
  waypoint(ctx, target, P, V, false, false);
  playerArrow(ctx, w / 2 + (P.x - cx) * ppm, h / 2 + (P.z - cz) * ppm, P.yaw, 1.4);
  scaleBar(ctx, V);
  targetInfo();
}
// The clickable footprint includes the lettering, even if the dot is on the other side.
function pointAt(x, y) {
  const point = worldAt(x, y);
  if (!square(point)) return null;
  if (layers.auto.checked) {
    const stop = carStops().find(s => Math.hypot(s.x - point.x, s.z - point.z) * V.ppm < 10);
    if (stop) return stop;
  }
  if (layers.names.checked && LBL) {
    for (const it of LBL.items) {
      if (!it.dot) continue;
      const dx = (point.x - it.x) * V.ppm * (it.left ? -1 : 1), dy = (point.z - it.z) * V.ppm;
      if (Math.abs(dy) <= 9 && dx >= -7 && dx <= (it.tw || 0) + 8) return { x: it.x, z: it.z, name: it.text || it.name };
    }
  }
  let best = Math.max(8, Math.min(24, 6 / V.ppm));
  ROAD.near(point.x, point.z, best + 10, (id, d) => {
    const n = ROAD.s[id * 6 + 5];
    if (n >= 0 && d < best) { best = d; point.name = NAMES[n]; }
  });
  if (!point.name && inWater(point.x, point.z)) point.name = 'Вода';
  return point;
}
function describe(x, y) {
  const p = pointAt(x, y);
  if (!p) { hint(); return; }
  readout(p, p.name || distance(Math.hypot(p.x - P.x, p.z - P.z)));
}
function markCenter() {
  if (target && Math.hypot(target.x - V.cx, target.z - V.cz) * V.ppm < 10) { mark(null); return; }
  // The reticle picks the ground under it even when a long name runs across it.
  const p = pointAt(V.w / 2, V.h / 2);
  if (p) mark({ x: V.cx, z: V.cz, name: Math.hypot(p.x - V.cx, p.z - V.cz) * V.ppm < 10 ? p.name : '' });
}
let drag = null; const ptrs = new Map();
bigC.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  const popup = !key.hidden || directory.panel.classList.contains('open');
  dismiss(); bigC.focus();
  bigC.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (ptrs.size === 1) drag = { x: e.offsetX, y: e.offsetY, cx: V.cx, cz: V.cz, moved: false, popup };
  else { drag = drag || { moved: true }; drag.moved = true; const [a, b] = [...ptrs.values()]; drag.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; }
});
bigC.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) { describe(e.offsetX, e.offsetY); return; }
  ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (ptrs.size >= 2 && drag && drag.pinch) {
    const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    V.cx -= (mx - drag.pinch.mx) / V.ppm; V.cz -= (my - drag.pinch.my) / V.ppm; zoomAt(d / Math.max(1, drag.pinch.d), mx, my);
    drag.pinch = { d, mx, my }; return;
  }
  if (!drag || drag.pinch) return;
  const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
  if (!drag.moved && dx * dx + dy * dy > 25) drag.moved = true;
  if (drag.moved) { V.cx = drag.cx - dx / V.ppm; V.cz = drag.cz - dy / V.ppm; clampView(); bigC.style.cursor = 'grabbing'; }
});
const endPtr = e => {
  if (!ptrs.delete(e.pointerId)) return;
  if (ptrs.size) {
    const [a, b] = [...ptrs.values()];
    drag.pinch = b ? { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 } : null;
    Object.assign(drag, { x: a.x, y: a.y, cx: V.cx, cz: V.cz, moved: true }); return;
  }
  if (e.type === 'pointerup' && drag && !drag.moved && !drag.popup && Math.hypot(e.offsetX - drag.x, e.offsetY - drag.y) <= 5) {
    const p = pointAt(e.offsetX, e.offsetY);
    if (p) mark(p);
  }
  drag = null; bigC.style.cursor = '';
  if (e.pointerType === 'mouse') describe(e.offsetX, e.offsetY); else hint();
};
bigC.addEventListener('pointerup', endPtr); bigC.addEventListener('pointercancel', endPtr);
bigC.addEventListener('lostpointercapture', endPtr);
bigC.addEventListener('pointerleave', () => { if (!ptrs.size) hint(); });
bigC.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-Math.max(-300, Math.min(300, e.deltaY * (e.deltaMode ? 33 : 1))) * 0.0018), e.offsetX, e.offsetY); }, { passive: false });
$('mapZoomIn').onclick = () => zoomAt(1.6, V.w / 2, V.h / 2);
$('mapZoomOut').onclick = () => zoomAt(1 / 1.6, V.w / 2, V.h / 2);
$('mapMe').onclick = () => { dismiss(); showMe(); };
$('mapAll').onclick = () => { dismiss(); showAll(); hint(); };
$('mapLayers').onclick = () => { directory.drawer(false); showKey(key.hidden); };
layers.auto.onchange = () => { LBL = null; };
go.onclick = () => { dismiss(); showTarget(); };
clear.onclick = () => { mark(null); bigC.focus(); };
big.addEventListener('keydown', e => {
  e.stopPropagation();   // the keys of the map do not also fire the actions of the fight
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (!key.hidden || directory.panel.classList.contains('open')) { dismiss(); bigC.focus(); }
    else if (e.target === directory.input) { directory.input.value = ''; directory.update(); bigC.focus(); }
    else closeMap();
    return;
  }
  if (e.key === 'Tab') {
    const controls = [...big.querySelectorAll('button:enabled,input,canvas')].filter(el => el.offsetWidth);
    const last = controls[controls.length - 1];
    if (e.shiftKey && e.target === controls[0]) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && e.target === last) { e.preventDefault(); controls[0].focus(); }
    return;
  }
  if (e.target === directory.input) return;
  if (e.code === 'KeyM') { if (!e.repeat) closeMap(); return; }
  if (e.code === 'Slash') {
    e.preventDefault(); showKey(false);
    if ($('mapBrowse').offsetWidth) directory.drawer(true);
    directory.input.focus(); directory.input.select(); return;
  }
  if (e.key === 'Delete') { mark(null); return; }
  if (e.key === 'Enter' && e.target === bigC) { if (!e.repeat) markCenter(); return; }
  const step = 0.25 / V.ppm;
  if (e.key === '+' || e.key === '=') zoomAt(1.4, V.w / 2, V.h / 2); else if (e.key === '-' || e.key === '_') zoomAt(1 / 1.4, V.w / 2, V.h / 2);
  else if (e.code === 'Digit0' || e.code === 'Numpad0') showAll(); else if (e.code === 'KeyC') showMe();
  else if (e.code === 'ArrowLeft') V.cx -= step * V.w; else if (e.code === 'ArrowRight') V.cx += step * V.w; else if (e.code === 'ArrowUp') V.cz -= step * V.h; else if (e.code === 'ArrowDown') V.cz += step * V.h;
  else return;
  e.preventDefault(); clampView(); describe(V.w / 2, V.h / 2);
});
window.addEventListener('resize', () => { if (!big.hidden) { if (!$('mapBrowse').offsetWidth) directory.drawer(false); sizeMap(); } });
new ResizeObserver(() => { if (!big.hidden && (V.w !== bigC.clientWidth || V.h !== bigC.clientHeight)) sizeMap(); }).observe(bigC);

// The lobby needs one small, unlabelled tile per choice. Keep the centre under the pin at every screen size.
function drawSpawnMap(tile, index) {
  const place = PLACES[index];
  tile.hidden = !place;
  if (!place) return;
  const job = drawMap(tile.getContext('2d'), tile.width, tile.height, place[2], place[3], .48, 1, {
    ...PAL.night, bg: '#162f3c', bld: '#325162', major: '#9c9675', minor: '#658497', casing: '#173544',
  });
  while (!job.next().done) { /* one fixed-size crop, only on selection */ }
}

export { big, closeMap, drawMini, drawSpawnMap, driveMap, mapFrame, mapTick, markCenter, openMap, showMe, target };

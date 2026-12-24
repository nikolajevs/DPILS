/* ---------- the ramps of the two arsenals and the south wall of the museum's yard ----------
   Steps of granite between two parapets lead up to the upper floor of both arsenals, each flight to a terrace on the
   roof of a low annex: two at the ends of the artillery arsenal, under each a vault one walks through, one along the
   south wall of the yard of the engineering one (two more in that yard lead to the landing of a gallery, below), which
   the wall goes on from to the west, with two gates of steel mesh (OSM: ways 981626652 and 723806776, the aerial
   photograph and the lidar of LGIA; street photographs, only looked at). In the data the two of the artillery arsenal
   are houses, solid from the ground up: passage-holes.mjs opens them, and what stops and what bears a body there is
   given here, for the page, the bullets, the bots and the server's watch over heights. Drawn by rothko.js, ramps.js
   and gallery.js. */
import { lmL, lmW } from '../landmarks/frame.mjs';
import { FORT_BLD } from './houses.mjs';

const PARAPET = 0.9;
const ART = FORT_BLD.find(b => b.key === 'art'), SOUTH = [-2503.2, -305.4, -0.9892, -0.1463];   // SOUTH: from the corner of the wing on Aleksandra iela along the wall, v into the yard
/* f: the frame; foot, head: u where the steps leave the ground and where they come to the terrace, up: its height over
   the foot, n: the steps between them; v0, v1: the middles of the two parapets, half: half their thickness; deck: the
   terrace, boxes [u0, u1, v0, v1]; edge: its free edges, [u, v, u, v, what stands on them] */
/* The two of the artillery arsenal have parapets 1.3 m wide under sheets of zinc, which bear a body too: end: u where they
   end on the ground, low, high: their height there and over the terrace; out: the outer face, wide: that of the annex,
   which stands a little before it as far as brow; far: the end of the terrace; side: where the inner parapet meets the
   house; vault: the passage under the steps [its middle, half the width, the springing, the crown]. On the site the
   crown is at 1.75 m, here it lets a standing body through. */
const VAULT = [2.25, 0.35, 2.2], THICK = 1.3, CLEAR = 1.96;
const artRamp = ([end, head, out, inn], i) => {
  const [a, b, wide, wall] = ART.annex[i], s = i ? 1 : -1, far = i ? b : a, half = THICK / 2;
  return { f: ART.f, end, foot: end + 0.25 * s, head, up: 5.36, n: 31, low: 0.83, high: 0.95, v0: out + half, v1: inn - half, half, out, inn, wide, wall, brow: i ? a : b, far, side: i ? 100.3 : 18.8, vault: [i ? 95.6 : 23.2, ...VAULT], deck: [[Math.min(far - s * THICK, head), Math.max(far - s * THICK, head), out + THICK, wall]], edge: [] };
};
const RAMPS = [...ART.ramps.map(artRamp),
  { f: SOUTH, foot: 26, head: 8, up: 5, n: 34, v0: 0.25, v1: 5.15, half: 0.25, deck: [[0, 8, 0, 5.4], [0, 5.9, 4.9, 10.5]], edge: [[0, 0.25, 8, 0.25, PARAPET], [8, 5.15, 5.65, 5.15, PARAPET], [5.65, 5.15, 5.65, 10.25, PARAPET], [5.65, 10.25, 0, 10.25, PARAPET]] }];
const MUSEUM_RAMP = RAMPS[2];
/* The gallery in the yard of the engineers' arsenal: two flights along its west wing meet on a landing before the doors of
   the upper floor. Its front stands on five arches [the middle, half the width, the springing, the crown] and one walks
   through them under the landing, between the ends of hollow. Its lie by the lidar, the arches by street photographs of
   2024. The wall of the arsenal is behind the steps, there is no parapet there. */
const GALLERY = { f: FORT_BLD.find(b => b.key === 'eng').f, front: -24.4, wall: -18.45, feet: [38.5, 90.6], heads: [59.8, 69.3], half: 0.25, hollow: [50.75, 78.35], slab: 0.35,
  arches: [[53.35, 2.45, 0.4, 2.35], [59.55, 1.4, 2.15, 3.6], [64.55, 1.3, 2.4, 3.75], [69.55, 1.4, 2.15, 3.6], [75.75, 2.45, 0.4, 2.35]] };
const UP = 5;   // the landing over the yard
for (const i of [0, 1]) RAMPS.push({ f: GALLERY.f, foot: GALLERY.feet[i], head: GALLERY.heads[i], up: UP, n: 34, v0: GALLERY.front + 0.25, v1: GALLERY.wall + 0.25, half: 0.25, gallery: true, deck: i ? [] : [[...GALLERY.heads, GALLERY.front + 0.25, GALLERY.wall + 0.25]], edge: [] });
// at u along the gallery: how much of its height the steps have, the top of the parapet, the height of the arch there (0 beside the arches)
const galleryShare = u => { const { feet: [a, d], heads: [b, c] } = GALLERY; return Math.max(0, Math.min(1, u < b ? (u - a) / (b - a) : u > c ? (d - u) / (d - c) : 1)); };
const galleryTop = u => UP * galleryShare(u) + 0.45 * (1 + galleryShare(u));
const archAt = ([m, w, ys, y], u) => (Math.abs(u - m) < w ? ys + (y - ys) * Math.sqrt(1 - ((u - m) / w) ** 2) : 0);
// of a ramp of the artillery arsenal at u: how high the steps are over the foot, the top of its parapets, the vault under
// it (0 beside it); half the width of the passage where one can stand
const stepsAt = (r, u) => r.up * Math.max(0, Math.min(1, (u - r.foot) / (r.head - r.foot))), parapetAt = (r, u) => r.low + (r.up + r.high - r.low) * Math.max(0, Math.min(1, (u - r.end) / (r.head - r.end)));
const vaultAt = (r, u) => archAt(r.vault, u), passage = r => { const [, w, ys, y] = r.vault; return w * Math.sqrt(1 - ((CLEAR - ys) / (y - ys)) ** 2); };
// under the landing of the gallery and in the vaults, where one walks on the ground
function underRamp(x, z) {
  const [u, v] = lmL(GALLERY.f, x, z); if (u > GALLERY.hollow[0] && u < GALLERY.hollow[1] && v > GALLERY.front && v < GALLERY.wall) return true;
  const [p, q] = lmL(ART.f, x, z); return RAMPS.some(r => r.vault && Math.abs(p - r.vault[0]) < passage(r) && q > r.out && q < r.inn);
}
// the wall of the yard west of the ramp: its height, its thickness, the openings of the gates along it [u0, u1], its far end at the wing on Imperatora iela
const YARD_WALL = { h: 2.35, w: 0.5, gates: [[33.8, 40.2], [52.3, 55.5]], end: 76.8 };

const stepY = (r, k) => (k + 0.55) * r.up / r.n;   // step k over the foot
/* The parapets of a ramp of the artillery arsenal and of its terrace in pieces [u0, u1, v0, v1, the top over the foot, the
   underside where the vault is under it], as long as a step; what: which faces of a piece are free */
function copings(r) {
  const [m, w] = r.vault, s = Math.sign(r.head - r.end), out = [], at = u => (u - r.end) * s, piece = (a, b, c, d, y, y0) => out.push([Math.min(a, b), Math.max(a, b), c, d, y, y0]);
  const cuts = [r.brow, r.side, ...[-1, -0.9, -0.7, 0.7, 0.9, 1].map(t => m + w * t), m - passage(r), m + passage(r), ...Array.from({ length: r.n + 1 }, (_, k) => r.end + (r.head - r.end) * k / r.n)].sort((a, b) => at(a) - at(b));
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], b = cuts[i + 1], c = (a + b) / 2; if (at(b) - at(a) < 0.02) continue;
    piece(a, b, at(c) > at(r.brow) ? r.wide : r.out, r.out + THICK, parapetAt(r, c), vaultAt(r, c)); if (at(c) < at(r.side)) piece(a, b, r.inn - THICK, r.inn, parapetAt(r, c), vaultAt(r, c));
  }
  const y = r.up + r.high, q = r.far - s * THICK; piece(r.head, r.far, r.wide, r.out + THICK, y, 0); piece(q, r.far, r.out + THICK, r.wall, y, 0);
  return out;
}
/* Low platforms one walks up to by a step or two: [frame, u0, u1, v0, v1, the top over the zero of the page]. The door steps
   of the annexes of the artillery arsenal, the platform before its doors in the court, the ways up to it for a wheelchair,
   the terrace of the café. A bot walks round them, but for the ones before the doors of the arsenal itself (IN: doorSteps). */
const PADS = [], FLOOR = ART.y, pad = (u0, u1, v0, v1, over) => PADS.push([ART.f, u0, u1, v0, v1, FLOOR + over]), IN = [];
const DOORS_OUT = [{ door: 9.05, front: -46.95, steps: [5.5, 11.1] }, { door: 109.4, front: -47.35, steps: [106.9, 112.4] }], COURT_DOOR = { door: 59.5, top: [56, 63.4, -27.1, -21.3], wing: [46.6, 72.2], way: [-25, -23.7] };
for (let i = 0; i < 3; i++) pad(57.75 - 0.3 * i, 61.25 + 0.3 * i, 0.15, 1.25 + 0.3 * i, -0.02 - 0.17 * i);   // the oval steps before the door on Mihaila iela (arsenal-walls.js streetDoor)
IN.push(...PADS);
for (const { front, steps: [a, b] } of DOORS_OUT) for (let i = 0; i < 3; i++) pad(a - 0.05 * i, b + 0.05 * i, front - 1.45 - 0.38 * i, front, -0.02 - 0.15 * i);
{ const { top: [a, b, c, d], wing: [p, q], way: [e, g] } = COURT_DOOR; pad(a, b, c, d, 0);
  for (let i = 1; i < 4; i++) pad(a - 1, b + 1.1, c - 0.36 * i, c, -0.13 * i);
  for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7; pad(a - (a - p) * (i + 1) / 7, a - (a - p) * i / 7, e, g, -0.5 * t); pad(b + (q - b) * i / 7, b + (q - b) * (i + 1) / 7, e, g, -0.5 * t); }
  IN.push(...PADS.slice(-18)); }
const CAFE = [20.4, 32, -38, -23.4]; pad(...CAFE, -0.05);
for (let i = 0; i < 5; i++) pad(4.45 - i, 5.45 - i, -48.35, -46.95, -0.06 - 0.09 * i);   // up to the café from the corner

// the height of the steps, of the terrace, of a parapet or of a low platform at (x, z) over the foot of the ramp; null beside them
function rampUp(x, z) {
  let p = null;
  for (const r of RAMPS) {
    if (Math.abs(x - r.f[0]) > 130 || Math.abs(z - r.f[1]) > 130) continue;
    const [u, v] = lmL(r.f, x, z), t = (u - r.foot) / (r.head - r.foot);
    if (t >= 0 && t < 1 && v > r.v0 + (r.vault ? r.half : 0) && v < r.v1 - (r.vault ? r.half : 0)) return stepY(r, Math.floor(t * r.n));
    for (const [a, b, c, d] of r.deck) if (u > a && u < b && v > c && v < d) return r.up;
    if (r.vault && v > r.wide && v < r.inn) for (const [a, b, c, d, y] of r.tops ??= copings(r)) if (u > a && u < b && v > c && v < d) return y;
    p ??= r.vault && PADS.some(([, a, b, c, d]) => u > a && u < b && v > c && v < d) ? 0.6 : null;
  }
  return p;
}
// the top of the steps before a door of the arsenal at (x, z), over the zero of the page: a bot goes up them; null beside them
function doorSteps(x, z) {
  if (Math.abs(x - ART.f[0]) > 130 || Math.abs(z - ART.f[1]) > 130) return null;
  const [u, v] = lmL(ART.f, x, z); let top = null;
  for (const [, a, b, c, d, y] of IN) if (u > a && u < b && v > c && v < d && (top == null || y > top)) top = y;
  return top;
}
// what bears the body: [its outline, the height over the foot, its underside where one walks below]; the three lowest steps meet a lower ground
function rampFloors(r) {
  const ring = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]].flatMap(([u, v]) => lmW(r.f, u, v)), at = k => r.foot + (r.head - r.foot) * k / r.n;
  const over = (u, y) => (r.gallery && u > GALLERY.hollow[0] && u < GALLERY.hollow[1] ? y - GALLERY.slab : r.vault && vaultAt(r, u) || undefined), out = r.deck.map(([a, b, c, d]) => [ring(a, b, c, d), r.up, over((a + b) / 2, r.up)]);
  for (let k = -3; k < r.n; k++) out.push([ring(at(k), at(k + 1), r.v0, r.v1), stepY(r, k), over(at(k + 0.5), stepY(r, k))]);
  if (r.vault) for (const [a, b, c, d, y, y0] of copings(r)) out.push([ring(a, b, c, d), y, y0 || undefined]);
  return out;
}
/* The straight pieces that stop a body, a bullet and a look: [ax, az, bx, bz, the height over the ground, half the
   thickness, the infill of a fence it is like (src/world/fence-shots.mjs), the height it begins at: over an arch]: of a
   ramp, over its foot; of the wall */
function galleryWalls() {
  const { f, front, wall, feet, heads, half, hollow, arches } = GALLERY, v = front + half, out = [], at = [...feet, ...heads, 45.6, 83.5, ...arches.flatMap(([m, w]) => [-1, -0.88, -0.58, -0.3, 0.3, 0.58, 0.88, 1].map(t => m + w * t))].sort((a, b) => a - b);
  for (let i = 0; i + 1 < at.length; i++) { const a = at[i], b = at[i + 1], m = (a + b) / 2; if (b - a > 0.01) out.push([...lmW(f, a, v), ...lmW(f, b, v), Math.max(galleryTop(a), galleryTop(b)), half, 'brick', Math.max(0, ...arches.map(A => archAt(A, m)))]); }
  for (const u of hollow) out.push([...lmW(f, u, front + 2 * half), ...lmW(f, u, wall), UP * galleryShare(u) - 0.42, 0.1, 'brick', 0]);   // where the hollow ends; under the slab, so as not to stop the feet of one who comes up the steps over it
  return out;
}
/* the ramps of the artillery arsenal: the faces of the parapets a hand's breadth inside of them, over the vault from its
   underside; the sides of the passage where the vault comes down lower than a body stands */
function vaultWalls(r) {
  const out = [], T = 0.1, W = (u0, v0, u1, v1, h, foot = 0) => out.push([...lmW(r.f, u0, v0), ...lmW(r.f, u1, v1), h, T, 'brick', foot]), s = Math.sign(r.head - r.end), y = r.up + r.high;
  for (const [a, b, c, d, h, y0] of copings(r)) {
    if (b - a > 1 && c > r.wide) W(r.far - s * T, r.wide + T, r.far - s * T, d, h);   // the end of the terrace
    else { W(a, c + T, b, c + T, h - 0.02, y0); if (h < y || Math.abs(d - r.out - THICK) < 0.01) W(a, d - T, b, d - T, h - 0.02, y0); }
  }
  W(r.far - s * (THICK - T), r.out + THICK, r.far - s * (THICK - T), r.wall, y);
  for (const [c, d] of [[r.out, r.out + THICK], [r.inn - THICK, r.inn]]) W(r.end + s * T, c + T, r.end + s * T, d - T, r.low - 0.02);
  for (const q of [-1, 1]) { const u = r.vault[0] + q * (passage(r) + T); W(u, r.out + T, u, r.inn - T, stepsAt(r, u) - 0.45); }
  return out;
}
function rampWalls(r) {
  if (r.gallery) return r.deck.length ? galleryWalls() : [];
  if (r.vault) return vaultWalls(r);
  const { up: UP } = r, out = [], N = 9, at = k => r.foot + (r.head - r.foot) * k / N;
  for (const v of [r.v0, r.v1]) for (let k = 0; k < N; k++) out.push([...lmW(r.f, at(k), v), ...lmW(r.f, at(k + 1), v), Math.max(UP * (k + 1) / N + PARAPET, r === MUSEUM_RAMP && v === r.v0 ? YARD_WALL.h : 0), r.half, 'brick']);
  for (const [ua, va, ub, vb, h] of r.edge) out.push([...lmW(r.f, ua, va), ...lmW(r.f, ub, vb), UP + h, r.half, 'brick']);
  return out;
}
function yardWall() {
  const { h, w, gates: [A, B], end } = YARD_WALL, S = (u, v) => lmW(SOUTH, u, v), out = [[MUSEUM_RAMP.foot, A[0]], [A[1], B[0]], [B[1], end]].map(([a, b]) => [...S(a, w / 2), ...S(b, w / 2), h, w / 2, 'brick']);
  for (const [a, b] of [A, B]) for (const u of [a + 0.06, b - 0.06]) out.push([...S(u, w), ...S(u, w + (b - a) / 2), 2.5, 0.05, 'mesh']);   // the leaves of the gates stand open, into the yard
  return out;
}
// the feet of the ramps and the edges of the low platforms, which a bot does not climb, and the ways through the gates for its routes (server/world.mjs)
const rampFeet = () => [...RAMPS.map(r => [...lmW(r.f, r.foot, r.v0), ...lmW(r.f, r.foot, r.v1)]), ...PADS.filter(p => !IN.includes(p)).flatMap(([f, a, b, c, d]) => [[a, c, b, c], [b, c, b, d], [b, d, a, d], [a, d, a, c]].map(([p, q, u, v]) => [...lmW(f, p, q), ...lmW(f, u, v)]))];
/* What holds a grenade on the steps, the terraces and the parapets (src/world/fence-shots.mjs): strips [ax, az, bx, bz, the top
   over the foot of the ramp, half the width, the underside where one walks below or 0, x, z of the foot] */
function rampStrips() {
  const out = [];
  for (const r of RAMPS) {
    const at = k => r.foot + (r.head - r.foot) * k / r.n, foot = lmW(r.f, ...(r.gallery ? [(GALLERY.heads[0] + GALLERY.heads[1]) / 2, GALLERY.front - 1] : [r.foot, (r.v0 + r.v1) / 2])), e = r.vault ? r.half : 0;
    const under = (u, y) => (r.gallery && u > GALLERY.hollow[0] && u < GALLERY.hollow[1] ? y - GALLERY.slab : r.vault ? vaultAt(r, u) : 0);
    for (let k = 0; k < r.n; k++) { const u = at(k + 0.5); out.push([...lmW(r.f, u, r.v0 + e), ...lmW(r.f, u, r.v1 - e), stepY(r, k), Math.abs(at(1) - at(0)) / 2, under(u, stepY(r, k)), ...foot]); }
    for (const [a, b, c, d] of r.deck) { const n = Math.round((d - c) / 0.6), w = (d - c) / n; for (let i = 0; i < n; i++) { const v = c + (i + 0.5) * w; out.push([...lmW(r.f, a, v), ...lmW(r.f, b, v), r.up, w / 2, under((a + b) / 2, r.up), ...foot]); } }
    if (r.vault) for (const [a, b, c, d, y, y0] of copings(r)) { const u = (a + b) / 2, v = (c + d) / 2, w = Math.min(b - a, d - c) / 2; out.push(b - a < d - c ? [...lmW(r.f, u, c + w), ...lmW(r.f, u, d - w), y, w, y0, ...foot] : [...lmW(r.f, a + w, v), ...lmW(r.f, b - w, v), y, w, y0, ...foot]); }
  }
  return out;
}
// the low platforms the same way, their tops over the zero of the page: [ax, az, bx, bz, the top, half the width]
const padStrips = () => PADS.flatMap(([f, a, b, c, d, y]) => { const long = b - a > d - c, W = long ? d - c : b - a, n = Math.max(1, Math.round(W / 0.8)), w = W / n; return Array.from({ length: n }, (_, i) => { const t = (long ? c : a) + (i + 0.5) * w; return [...(long ? lmW(f, a, t) : lmW(f, t, c)), ...(long ? lmW(f, b, t) : lmW(f, t, d)), y, w / 2]; }); });
const yardWays = () => [...YARD_WALL.gates.map(([a, b]) => { const [x, z] = lmW(SOUTH, (a + b) / 2, 0.25); return { x, z, nx: -SOUTH[3], nz: SOUTH[2], w: b - a - 0.3 }; }),
  ...GALLERY.arches.map(([u, w]) => { const [x, z] = lmW(GALLERY.f, u, GALLERY.front + 0.25); return { x, z, nx: -GALLERY.f[3], nz: GALLERY.f[2], w: Math.min(2 * w, 2.8) - 0.3 }; }),
  ...RAMPS.filter(r => r.vault).map(r => { const [x, z] = lmW(r.f, r.vault[0], (r.out + r.inn) / 2); return { x, z, nx: -r.f[3], nz: r.f[2], w: 2 * passage(r) - 0.3 }; })];
/* The outlines of the data that hold a ramp or its annex, opened (passage-holes.mjs): the two houses of the ramps whole,
   the annexes out of the arsenal. outer: an outline; more than four corners: a strip open to the outside (passages.js) */
function rampHoles(outer) {
  const n = outer.length >> 1; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += outer[2 * i] / n; z += outer[2 * i + 1] / n; }
  if (Math.abs(x + 2665) > 45 || Math.abs(z + 122) > 25) return [];
  const strip = (a, b, c, d) => [[a, c], [b, c], [b, d], [(a + b) / 2, d], [a, d]].flatMap(([u, v]) => lmW(ART.f, u, v));
  for (const i of [0, 1]) { const [a, b, c, d] = ART.annex[i], [foot, , v0, v1] = ART.ramps[i], [u] = lmL(ART.f, x, z); if (n < 14 && u > Math.min(a, foot) && u < Math.max(b, foot)) return [strip(Math.min(a, foot) - 0.8, Math.max(b, foot) + 0.8, Math.min(v0, c) - 0.6, v1 + 0.8)]; }
  return n > 24 && Math.hypot(x + 2661, z + 131.8) < 3 ? ART.annex.map(([a, b, c, d]) => strip(a - 0.4, b + 0.4, c - 0.6, d)) : [];
}

export { CAFE, COURT_DOOR, DOORS_OUT, GALLERY, MUSEUM_RAMP, PADS, RAMPS, SOUTH, THICK, UP, YARD_WALL, archAt, doorSteps, galleryShare, galleryTop, padStrips, parapetAt, rampFeet, rampFloors, rampHoles, rampStrips, rampUp, rampWalls, stepY, stepsAt, underRamp, vaultAt, yardWall, yardWays };

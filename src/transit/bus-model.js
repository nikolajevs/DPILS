import { GB, box, polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';

/* ---------- the city bus: a Scania Citywide LF in the livery of Daugavpils satiksme ----------
   Black glass-look sides and front, a red skirt below them with black wheel arches, a red roof with the long red cover
   of the gas tanks on it, a red back with its black window; glazed doors on the right with yellow steps, the
   "ram's horn" mirrors at the top of the front, white LED boards (route and destination) at the front, the right side
   and the back. Three models: the solo 12 m bus, and the two sections of the 18 m articulated one (the front 10.9 m,
   the back 6.8 m with the bellows ahead of it, src/transit/transit.js lays each on the route). Front towards +z, the
   right side (the doors, the kerb) towards −x, the ground at y = 0. "glow" holds what lights up at night: the windows,
   the boards, the lamps. */
const W = 1.27;   // half the width (2.55 m)
const RED = hb('#cf2219'), BLACK = hb('#131415'), GLASS = hb('#26303a'), DGLASS = hb('#1d252d'), DARK = hb('#0b0b0c');
const TYRE = hb('#1b1b1b'), HUB = hb('#a3a9ad'), YEL = hb('#e5bd17'), GRILLE = hb('#08090a'), BELL = hb('#a9adb0');
const LEDD = hb('#cfd3c4'), LAMPD = hb('#d6dde1'), TAILD = hb('#8a1712'), PLATE = hb('#eef0f2');
const WHITE = hb('#fffaf0'), REDL = hb('#ff2a18'), LED = hb('#f4f6e6'), AMBER = hb('#ffb422');
// the saloon at night (white LED light) through the tinted glass: the seats' backs darker below, the light strip under the ceiling bright
const SALOON = hb('#2c271d'), SEATS = hb('#15120d'), CEIL = hb('#8e897a'), CAB = hb('#15120d');

/* a plan outline of the hull, half width w from z0 (back) to z1 (front), its corners rounded by rf at the front and rb
   at the back (0: square) */
function outline(w, z0, z1, rf, rb) {
  const P = [], arc = (cx, cz, r, a0) => { if (r <= 0) { P.push([cx, cz]); return; } for (let i = 0; i <= 4; i++) { const a = a0 + i * Math.PI / 8; P.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } };
  arc(w - rf, z1 - rf, rf, 0); arc(-w + rf, z1 - rf, rf, Math.PI / 2); arc(-w + rb, z0 + rb, rb, Math.PI); arc(w - rb, z0 + rb, rb, 1.5 * Math.PI);
  return P;
}
// the outline raised from y0 to y1: its walls (each facing out from the middle), its top and its bottom
function prism(b, P, y0, y1, col, top = true, bot = false) {
  let cx = 0, cz = 0; for (const p of P) { cx += p[0]; cz += p[1]; } cx /= P.length; cz /= P.length;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], c = P[(i + 1) % P.length]; if (Math.hypot(c[0] - a[0], c[1] - a[1]) < 1e-4) continue;
    const mx = (a[0] + c[0]) / 2 - cx, mz = (a[1] + c[1]) / 2 - cz, f = Math.abs(c[0] - a[0]) > Math.abs(c[1] - a[1]) ? 0.92 : 1;   // the ends a shade darker, as box does
    polyA(b, [[a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]]], sh(col, f), mx, 0, mz);
  }
  for (const [on, y, d, f] of [[top, y1, 1, 1.06], [bot, y0, -1, 0.6]]) if (on) for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; if (Math.hypot(c[0] - a[0], c[1] - a[1]) < 1e-4) continue; polyA(b, [[cx, y, cz], [a[0], y, a[1]], [c[0], y, c[1]]], sh(col, f), 0, d, 0); }
}
// from the outline A at y0 to the outline B (as many points) at y1: slanted walls, B's top
function loft(b, A, B, y0, y1, col) {
  let cx = 0, cz = 0; for (const p of B) { cx += p[0]; cz += p[1]; } cx /= B.length; cz /= B.length;
  for (let i = 0; i < A.length; i++) {
    const j = (i + 1) % A.length, a = A[i], c = A[j]; if (Math.hypot(c[0] - a[0], c[1] - a[1]) < 1e-4) continue;
    const f = Math.abs(c[0] - a[0]) > Math.abs(c[1] - a[1]) ? 0.95 : 1.02;
    polyA(b, [[a[0], y0, a[1]], [c[0], y0, c[1]], [B[j][0], y1, B[j][1]], [B[i][0], y1, B[i][1]]], sh(col, f), (a[0] + c[0]) / 2 - cx, 0, (a[1] + c[1]) / 2 - cz);
  }
  prism(b, B, y1, y1, col, true);
}
// a wheel on the side s (±1) at z: the tyre a short drum across, its outer face a black ring round the grey hub
function wheel(b, s, z) {
  const R = 0.48, r = 0.3, N = 12, xo = s * (W + 0.012), xi = s * (W - 0.3), y = R, pt = (x, rr, a) => [x, y + rr * Math.sin(a), z + rr * Math.cos(a)];
  for (let i = 0; i < N; i++) {
    const a0 = i * 2 * Math.PI / N, a1 = (i + 1) * 2 * Math.PI / N, am = (a0 + a1) / 2;
    polyA(b, [pt(xo, R, a0), pt(xo, R, a1), pt(xi, R, a1), pt(xi, R, a0)], TYRE, 0, Math.sin(am), Math.cos(am));
    polyA(b, [pt(xo, R, a0), pt(xo, R, a1), pt(xo, r, a1), pt(xo, r, a0)], TYRE, s, 0, 0);
    polyA(b, [pt(xo + s * 0.004, 0, 0), pt(xo + s * 0.004, r, a0), pt(xo + s * 0.004, r, a1)], i % 2 ? HUB : sh(HUB, 0.8), s, 0, 0);
  }
}
/* the text of an LED board, as bars: the route's number (full height) and the destination (a line of smaller letters),
   from u0 to u1 along the board; put(u, half width, y0, y1) draws one bar */
function ledText(put, u0, u1, y0, y1, seed) {
  const h = y1 - y0; let u = u0, k = seed * 7 + 3; const rnd = () => (k = (k * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let c = 0; c < 2 && u < u1; c++, u += 0.1) { put(u + 0.01, 0.012, y0, y1); put(u + 0.04, 0.03, y1 - h * 0.14, y1); put(u + 0.04, 0.03, y0, y0 + h * 0.14); if (rnd() < 0.6) put(u + 0.07, 0.012, y0, y1); }
  u += 0.06; const ya = y0 + h * 0.18, yb = y1 - h * 0.18, hh = yb - ya;
  while (u < u1 - 0.05) {
    put(u + 0.008, 0.008, ya, yb); const r = rnd();
    if (r < 0.4) put(u + 0.028, 0.02, yb - hh * 0.16, yb); else if (r < 0.7) put(u + 0.028, 0.02, ya + hh * 0.42, ya + hh * 0.58);
    if (rnd() < 0.5) put(u + 0.05, 0.008, ya, yb);
    u += rnd() < 0.15 ? 0.11 : 0.075;
  }
}
// a lit pane on the side at x (facing out from the middle), along z from zm − hl to zm + hl, from y0 to y1
function litPane(glow, x, zm, hl, y0, y1) {
  const ym = y0 + (y1 - y0) * 0.38;
  box(glow, x, zm, 0, 1, hl, 0.004, y0, ym, SEATS, false); box(glow, x, zm, 0, 1, hl, 0.004, ym, y1 - 0.12, SALOON, false); box(glow, x, zm, 0, 1, hl, 0.004, y1 - 0.12, y1, CEIL, false);
}
// boards facing along z (dir ±1, at zf) or along x (on the side xf), in the body (by day) and the glow (at night)
function boardZ(body, glow, zf, dir, x0, x1, y0, y1, seed) {
  box(body, (x0 + x1) / 2, zf + dir * 0.004, 0, 1, 0.004, (x1 - x0) / 2 + 0.02, y0 - 0.02, y1 + 0.02, DARK, false);
  ledText((u, hw, a, c) => { const x = dir > 0 ? u : -u; box(body, x, zf + dir * 0.01, 0, 1, 0.002, hw, a, c, LEDD, false); box(glow, x, zf + dir * 0.014, 0, 1, 0.002, hw, a, c, LED, false); }, x0, x1, y0, y1, seed);
}
function boardX(body, glow, xf, z0, z1, y0, y1, seed) {
  const s = Math.sign(xf);
  box(body, xf + s * 0.004, (z0 + z1) / 2, 1, 0, 0.004, (z1 - z0) / 2 + 0.02, y0 - 0.02, y1 + 0.02, DARK, false);
  ledText((u, hw, a, c) => { box(body, xf + s * 0.01, u, 1, 0, 0.002, hw, a, c, LEDD, false); box(glow, xf + s * 0.014, u, 1, 0, 0.002, hw, a, c, LED, false); }, z0, z1, y0, y1, seed);
}

/* one bus model, len metres long: front — it has the driver's end, back — the rear end (else the open end at the
   joint); bellows: how far the folds of the joint stand out ahead of its front (the back section of the articulated
   bus); the axles and the doors (from, to) in metres from the front */
function busModel({ len, front, back, bellows = 0, axles, doors }) {
  const body = new GB(false), glow = new GB(false), z1 = len / 2, z0 = -len / 2, rf = front ? 0.36 : 0, rb = back ? 0.32 : 0;
  const Z = d => z1 - d;   // metres from the front → z
  const ARCH = 0.64;
  // the skirt (red), the black sides, the red end at the back, the red roof and the covers on it
  prism(body, outline(W, z0, z1, rf, rb), 0.3, 1.0, RED, false, true);
  const rearRed = back ? 0.34 : 0;
  prism(body, outline(W, z0 + rearRed, z1, rf, 0), 1.0, 2.95, BLACK, false);
  if (back) prism(body, outline(W, z0, z0 + rearRed, 0, rb), 1.0, 2.95, RED, false);
  prism(body, outline(W, z0, z1, rf, rb), 2.95, 3.0, RED, false);
  loft(body, outline(W, z0, z1, rf, rb), outline(W - 0.08, z0 + (back ? 0.08 : 0), z1 - (front ? 0.08 : 0), Math.max(0, rf - 0.08), Math.max(0, rb - 0.08)), 3.0, 3.08, RED);
  const podF = front ? z1 - 0.7 : z1 - 0.12, podB = back ? z0 + 0.25 : z0 + 0.12;   // the cover of the gas tanks and the heating
  loft(body, outline(W - 0.12, podB, podF, 0.4, 0.3), outline(W - 0.24, podB + 0.12, podF - (front ? 0.45 : 0.12), 0.3, 0.2), 3.08, 3.36, RED);
  if (!front || !back) box(body, 0, front ? z0 - 0.004 : z1 + 0.004, 0, 1, 0.004, W - 0.04, 0.3, 3.04, DARK, false);   // the open end at the joint
  box(body, 0, (z0 + z1) / 2, 0, 1, len / 2 - 0.5, W - 0.25, 0.16, 0.3, DARK, false);   // under the floor
  // the wheel arches (black, over the skirt) and the wheels in them; twin tyres at the back: one drum, wider
  for (const d of axles) {
    const z = Z(d);
    for (const [h, y] of [[ARCH, 0.84], [ARCH - 0.12, 0.95], [ARCH - 0.28, 1.0]]) box(body, 0, z, 0, 1, h, W + 0.005, 0.28, y, DARK, false);
    wheel(body, 1, z); wheel(body, -1, z);
  }
  // the doors on the right: glazed leaves in black frames, the yellow step below; they cut through the skirt
  const DY0 = 0.3, DY1 = 2.66;
  for (const [a, c] of doors) {
    const za = Z(c), zc = Z(a), zm = (za + zc) / 2, hl = (zc - za) / 2, xr = -W - 0.007;
    box(body, xr, zm, 0, 1, hl, 0.007, DY0, DY1, BLACK, false);
    for (const s of [-1, 1]) {
      const cz = zm + s * hl / 2;
      box(body, xr - 0.004, cz, 0, 1, hl / 2 - 0.06, 0.004, 0.42, DY1 - 0.08, DGLASS, false);
      litPane(glow, xr - 0.01, cz, hl / 2 - 0.07, 1.05, DY1 - 0.1);
      box(body, xr - 0.009, cz, 0, 1, 0.012, 0.004, 0.42, 2.2, YEL, false);   // the grab rail behind the glass
    }
    box(body, xr - 0.002, zm, 0, 1, hl, 0.01, DY0, DY0 + 0.05, YEL, false);
  }
  // the side windows: panes of up to 1.5 m between the ends and the doors (on the right), black posts between them
  const WY0 = 1.1, WY1 = 2.66, wz0 = z0 + (back ? 0.62 : 0.22), wz1 = z1 - (front ? 0.55 : 0.22);
  for (const s of [1, -1]) {
    const cuts = s < 0 ? doors.map(([a, c]) => [Z(c) - 0.05, Z(a) + 0.05]).sort((p, q) => p[0] - q[0]) : [];
    let at = wz0; const spans = [];
    for (const [a, c] of cuts) { if (a > at + 0.3) spans.push([at, Math.min(a, wz1)]); at = Math.max(at, c); }
    if (wz1 > at + 0.3) spans.push([at, wz1]);
    for (const [a, c] of spans) {
      const n = Math.max(1, Math.round((c - a) / 1.45)), step = (c - a) / n;
      for (let i = 0; i < n; i++) {
        const p = a + i * step + 0.05, q = a + (i + 1) * step - 0.05, zm = (p + q) / 2, hl = (q - p) / 2;
        box(body, s * (W + 0.004), zm, 0, 1, hl, 0.004, WY0, WY1, GLASS, false);
        litPane(glow, s * (W + 0.012), zm, hl - 0.02, WY0 + 0.04, WY1 - 0.04);
      }
    }
  }
  if (front) {
    // the windscreen and its board, the black mask with the lamps, the red bumper with the plate
    const xf = W - rf + 0.02;
    box(body, 0, z1 + 0.004, 0, 1, 0.004, xf, 1.0, 2.6, GLASS, false);
    box(glow, 0, z1 + 0.01, 0, 1, 0.004, xf - 0.05, 1.05, 2.55, CAB, false);   // the cab is dimmer than the saloon
    boardZ(body, glow, z1 + 0.004, 1, -0.85, 0.85, 2.66, 2.88, len * 10);
    box(body, 0, z1 + 0.004, 0, 1, 0.004, xf, 0.72, 1.0, BLACK, false);
    box(body, 0, z1 + 0.008, 0, 1, 0.003, 0.18, 0.84, 0.9, HUB, false);   // the badge
    for (const s of [-1, 1]) {
      box(body, s * 0.72, z1 + 0.01, 0, 1, 0.004, 0.17, 0.82, 0.93, LAMPD, false); box(glow, s * 0.72, z1 + 0.016, 0, 1, 0.004, 0.17, 0.82, 0.93, WHITE, false);
      box(glow, s * 0.98, z1 - 0.02, 0, 1, 0.03, 0.05, 0.84, 0.92, AMBER, false);
      // the ram's horn mirrors: an arm out of the roof's corner, forward and down to the mirror ahead of the windscreen
      const x = s * (W - 0.12);
      box(body, x, z1 + 0.12, 0, 1, 0.2, 0.03, 2.72, 2.8, BLACK);
      box(body, x, z1 + 0.3, 0, 1, 0.03, 0.03, 2.25, 2.8, BLACK);
      box(body, x + s * 0.05, z1 + 0.32, 0, 1, 0.05, 0.11, 1.85, 2.3, BLACK);
    }
    box(body, 0, z1 + 0.004, 0, 1, 0.004, 0.6, 0.55, 0.6, GRILLE, false);
    box(body, 0, z1 + 0.008, 0, 1, 0.003, 0.26, 0.38, 0.49, PLATE, false);
    boardX(body, glow, -W - 0.02, z1 - 2.6, z1 - 1.75, 2.3, 2.5, len * 10 + 1);   // the side board behind the front door
  }
  if (back) {
    // the black back window with its board, the vent, the grille, the plate and the lamps
    const xb = W - rb - 0.05;
    box(body, 0, z0 - 0.004, 0, 1, 0.004, xb, 1.55, 2.82, GLASS, false);
    boardZ(body, glow, z0 - 0.004, -1, -0.55, 0.55, 2.52, 2.74, len * 10 + 2);
    box(body, 0, z0 - 0.004, 0, 1, 0.004, 0.6, 1.24, 1.32, GRILLE, false);
    box(body, 0, z0 - 0.004, 0, 1, 0.004, 0.7, 0.48, 0.9, GRILLE, false);
    box(body, 0, z0 - 0.008, 0, 1, 0.003, 0.26, 0.36, 0.47, PLATE, false);
    for (const s of [-1, 1]) {
      box(body, s * 1.0, z0 - 0.006, 0, 1, 0.004, 0.09, 0.52, 0.86, TAILD, false); box(glow, s * 1.0, z0 - 0.012, 0, 1, 0.004, 0.09, 0.52, 0.86, REDL, false);
      box(glow, s * 0.95, z0 - 0.012, 0, 1, 0.004, 0.08, 2.9, 2.96, REDL, false);
    }
  }
  if (bellows) {
    // the bellows of the joint, ahead of the back section: grey folds a little narrower and lower than the body
    for (let z = z1, i = 0; z < z1 + bellows - 0.01; z += 0.05, i++) box(body, 0, z + 0.025, 0, 1, 0.025, W - (i % 2 ? 0.07 : 0.03), 0.34, 2.98 - (i % 2 ? 0.04 : 0), i % 2 ? sh(BELL, 0.72) : BELL);
    box(body, 0, z1 + bellows / 2, 0, 1, bellows / 2, W - 0.3, 0.18, 0.34, DARK, false);   // the turntable under it
  }
  return [body, glow];
}
const BUS = {
  solo: { len: 12, front: true, back: true, axles: [2.7, 8.65], doors: [[0.32, 1.5], [4.85, 6.05], [9.35, 10.55]] },
  artF: { len: 10.9, front: true, back: false, axles: [2.7, 8.6], doors: [[0.32, 1.5], [4.6, 5.8], [9.35, 10.55]] },
  artB: { len: 6.8, front: false, back: true, bellows: 0.4, axles: [3.95], doors: [[0.75, 1.95]] },
};
export { BUS, busModel };

import { STATE } from '../core/state.js';
import { box, polyA } from '../core/geometry.js';
import { hb, pip } from '../core/util.js';
import { flatPlain } from '../buildings/walls.js';
import { SHOPS as PLANS } from '../buildings/shop-draw.js';
import { addLight } from '../world/lamp-light.js';
import { LMWHITE } from './core.js';
import { lmBar, lmBoxW, lmLathe, lmWF, lmWall } from './helpers.js';

// Original atlas artwork; photographs are visual references, never runtime textures.
function dittonSigns({ R, text, line, glass }) {
  return [
    ['dittonPane', 2, 1.5, () => {
      glass(0, 0, 2, 1.5, ['#263b43', '#566c73', '#293c40'], '#59655b');
      R(0, 0, 2, 0.045, '#b8c1bf', 'metal'); R(0, 0, 0.045, 1.5, '#b8c1bf', 'metal');
    }],
    ['galerijaScript', 5.4, 1, () => text('Galerija', 0.1, 0, 5.2, 0.95, '#8d2927', { font: 'Georgia, serif', italic: true, wt: 700, glow: '#853d31' })],
    ['dittonClock', 1, 1, () => {
      line([['A', 0.5, 0.5, 0.22, 0, 360]], 0.48, '#ecede5', '#b2b7a6');
      line([['A', 0.5, 0.5, 0.46, 0, 360]], 0.065, '#29475c', '#29475c');
      for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, r = k % 3 ? 0.35 : 0.31;
        line([['M', 0.5 + Math.sin(a) * r, 0.5 - Math.cos(a) * r], ['L', 0.5 + Math.sin(a) * 0.4, 0.5 - Math.cos(a) * 0.4]], 0.025, '#29475c', '#29475c'); }
      line([['M', 0.3, 0.36], ['L', 0.5, 0.5], ['L', 0.76, 0.31]], 0.035, '#29475c', '#29475c');
    }],
    ['dittonVent', 2.4, 1.2, () => { R(0, 0, 2.4, 1.2, '#a2abad', 'metal');
      for (let y = 0.1; y < 1.15; y += 0.13) { R(0.1, y, 2.2, 0.075, '#4e5b60', 'matte'); R(0.1, y, 2.2, 0.02, '#cad0ce', 'metal'); } }],
  ];
}

/* ---- Ditton nams (Cietokšņa iela 60), from Google Street View panoramas of 2024–2026 (tools/streetview.mjs, 37 views
   round the complex) over the photograph of 2011 (Wikimedia Commons, "Ditton nams - panoramio"). Four parts:
   - the main hall Galerija (key -1400): on the south corner the glazed drum in a cage of red steel braces under a ring
     canopy with the gilded letters DITTON NAMS; beside it on the south-east front a tall grey pylon of tenant boards
     (Rimi 8-22 on top, Dino Zoo, Klondaika, Bite), then shop fronts under a red fascia with billboards over the roof
     (RD Electronics, Danija). The south-west front along Cietokšņa iela is white panels: a glazed curtain wall under a
     projecting roof at the north end, a glazed ribbon under steel lattice frames on the roof edge, a buff brick stair
     tower with a glass slot, red accents along the top over the shop fronts (Drogas). The north-west end is anthracite
     panels with DITTON in white and sale banners, a glazed corner tower with the Pepco board. The back (north-east) is
     buff brick under white panels, roof plant on top.
   - the old market halls Pasāža (-1290) and Hanza (-1210): buff brick up to 3.3 m, above it bays of a red panel with a
     billboard between white ribbed shoulders sloping down to valleys between the bays; dark shop fronts under the bays
     of the Pasāža's south-east front, small shop doors on its north-west side to the car park. Hanza's south-east front
     is red with white panels rising over the roof and windows in red frames, its north-east end silver ribbed panels
     with red window bays, its north-west wall a Sports Direct board.
   - the glass porch (-1268) of the Pasāža entrance. */
function ditton({ K, KS, CT, parts, flat, board, frame }) {
  const upperFrames = [];
  // an atlas tile repeated along s0..s1 from y0 up to a straight top line t0 (at s0) .. t1 (at s1), d out of the wall
  const tileSpan = (Fw, s0, s1, y0, t0, t1, d, t, lit = 0) => {
    const top = s => t0 + (t1 - t0) * (s - s0) / (s1 - s0 || 1), v = y => t.v0 + Math.min(1, (y - y0) / t.h) * (t.v1 - t.v0);
    for (let a = s0; a < s1 - 0.01; a += t.w) {
      const b = Math.min(s1, a + t.w), ub = t.u1 - (b - a) / t.w * (t.u1 - t.u0), ya = top(a), yb = top(b);
      KS.det.q(Fw.at(a, y0, d), Fw.at(b, y0, d), Fw.at(b, yb, d), Fw.at(a, ya, d), [Fw.nx, 0, Fw.nz], [t.u1, t.v0, ub, t.v0, ub, v(yb), t.u1, v(ya)], LMWHITE, lit);
    }
  };

  const G = K.plain, RED = hb('#c8262c'), BEIGE = hb('#e2d3b2'), STEEL = hb('#7d8387'), CAP = hb('#9da2a6'), BACK = hb('#8d9195');
  const BRK = { tex: 6, col: hb('#ffffff'), plinth: 0.3, pcol: hb('#857b6d') }, WH = { tex: 5, col: hb('#e6e9eb') }, AN = { tex: 5, col: hb('#50555a') }, RW = { tex: 5, col: hb('#c3282d') }, SIL = { tex: 5, col: hb('#b6bbbf') };
  const C = [-1360.3, 1064.0], RC = 8.3, BH = 3.3;   // the rounded corner of the hall; the top of the brick of the market halls
  const H = { [-1210]: 8.0, [-1290]: 8.6, [-1400]: 10.2, [-1268]: 6.2 }, ROOF = { [-1210]: 6.1, [-1290]: 6.7, [-1400]: 9.95, [-1268]: 5.95 };
  const ADS = ['ad1', 'ad2', 'ad3', 'ad4']; let adk = 0;
  const end = Fw => [Fw.P[0] + Fw.tx * Fw.L, Fw.P[1] + Fw.tz * Fw.L];
  const cap = (Fw, s0, s1, y) => lmBoxW(G, Fw, s0 - 0.05, s1 + 0.05, y - 0.12, y + 0.06, -0.18, 0.25, CAP);
  const back = (Fw, s0, s1, y0, t0, t1) => { if (Math.max(t0, t1) > y0 + 0.05) polyA(G, [Fw.at(s1, y0, 0.25), Fw.at(s0, y0, 0.25), Fw.at(s0, Math.max(y0, t0), 0.25), Fw.at(s1, Math.max(y0, t1), 0.25)], BACK, -Fw.nx, 0, -Fw.nz); };
  const win = (s0, s1, y0, y1, tile = CT.dark, lit = 1) => ({ s0, s1, y0, y1, d: 0.18, tile, det: KS.det, lit });
  const ad = (Fw, s, y, h) => board(K, Fw, ADS[adk++ % ADS.length], s, y, h, 0.14, '#2e3033');
  // Panel joints stop at the glazing; they never run across a shop window or an entrance.
  const joints = (F, y0, y1, ops = []) => {
    const runs = (a, b, cuts, draw) => { let s = a; for (const [lo, hi] of cuts.sort((p, q) => p[0] - q[0])) { if (s >= b) break; if (lo > s) draw(s, Math.min(lo, b)); s = Math.max(s, hi); } if (s < b) draw(s, b); };
    const col = hb('#929c9f');
    for (let y = y0 + 1.15; y < y1 - 0.1; y += 1.15) runs(0, F.L, ops.filter(o => y > o.y0 - 0.04 && y < o.y1 + 0.04).map(o => [o.s0, o.s1]),
      (a, b) => lmBoxW(G, F, a, b, y, y + 0.018, -0.015, 0, col, false));
    for (let s = 3.2; s < F.L - 0.1; s += 3.2) runs(y0, y1, ops.filter(o => s > o.s0 - 0.04 && s < o.s1 + 0.04).map(o => [o.y0, o.y1]),
      (a, b) => lmBoxW(G, F, s, s + 0.018, a, b, -0.015, 0, col, false));
  };
  const drain = (F, s, h) => { const at = (y, d) => F.at(s, y, d);
    lmBar(G, at(0.35, -0.25), at(h - 0.35, -0.25), 0.12, CAP); lmBar(G, at(h - 0.35, -0.25), at(h - 0.1, 0.1), 0.12, CAP);
    for (let y = 0.7; y < h - 0.3; y += 2.3) lmBoxW(G, F, s - 0.09, s + 0.09, y, y + 0.07, -0.32, -0.05, STEEL);
  };
  const glassGrid = (F, y0, y1, step = 1.5) => {
    // openFronts replaces facade glass with the playable hall windows. Keep the upper mullions after that cut;
    // below 4.45 m everything remains in the normal carving pass, including the vehicle entrances.
    const bar = (s0, s1, a, b, d0, d1) => {
      if (a < 4.45) lmBoxW(G, F, s0, s1, a, Math.min(b, 4.45), d0, d1, CAP);
      if (b > 4.45) upperFrames.push({ F, s0, s1, a: Math.max(a, 4.45), b, d0, d1, gbc: STATE.GBC });
    };
    const n = Math.max(1, Math.ceil(F.L / 1.65));
    for (let k = 0; k < n; k++) for (let y = y0; y < y1 - 0.02; y += step)
      flat(F, k * F.L / n, (k + 1) * F.L / n, y, Math.min(y1, y + step), 0.045, CT.dittonPane, 0.35);
    for (let k = 0; k <= n; k++) bar(k * F.L / n - 0.025, k * F.L / n + 0.025, y0, y1, -0.015, 0.08);
    for (let y = y0; y < y1; y += step) bar(0, F.L, y - 0.025, y + 0.025, -0.025, 0.08);
  };
  const downlight = (F, s, y, d) => {
    lmBoxW(G, F, s - 0.3, s + 0.3, y, y + 0.08, d - 0.12, d + 0.12, STEEL);
    polyA(K.globe, [F.at(s - 0.25, y - 0.01, d - 0.08), F.at(s + 0.25, y - 0.01, d - 0.08), F.at(s + 0.25, y - 0.01, d + 0.08), F.at(s - 0.25, y - 0.01, d + 0.08)], hb('#fff0c9'), 0, -1, 0);
    addLight(...F.at(s, y - 0.06, d), 2);
  };

  // the market halls: brick, then bays of a red panel between white ribbed shoulders; sign: the board of a bay instead of an ad
  const market = (Fw, top, roof, front, signs = {}) => {
    const L = Fw.L, nb = Math.max(1, Math.round(L / 16)), bw = L / nb, yv = top - 1.6, ops = [];
    for (let b = 0; b < nb; b++) {
      const c = (b + 0.5) * bw, wr = Math.min(7, bw * 0.45);
      if (front) ops.push(win(c - wr / 2 + 0.2, c + wr / 2 - 0.2, 0.3, BH - 0.35));
      else { ops.push(win(c - 2.7, c - 1.1, 0, 2.5, CT.door)); if (bw > 9) ops.push(win(c + 1.4, c + 2.8, 0.9, 2.3)); }
    }
    lmWall(K, Fw.P, end(Fw), 0, BH, ops, BRK);
    lmBoxW(G, Fw, -0.05, L + 0.05, BH - 0.1, BH + 0.06, -0.22, 0, CAP);
    for (let b = 0; b < nb; b++) {
      const s0 = b * bw, s1 = s0 + bw, c = s0 + bw / 2, wr = Math.min(7, bw * 0.45), r0 = c - wr / 2, r1 = c + wr / 2;
      tileSpan(Fw, s0, r0, BH, yv, top - 0.35, -0.06, CT.ribW); tileSpan(Fw, r1, s1, BH, top - 0.35, yv, -0.06, CT.ribW); tileSpan(Fw, r0, r1, BH, top, top, 0, CT.panR);
      cap(Fw, r0, r1, top); back(Fw, s0, r0, roof, yv, top - 0.35); back(Fw, r0, r1, roof, top, top); back(Fw, r1, s1, roof, top - 0.35, yv);
      lmBar(G, Fw.at(s0, yv, -0.1), Fw.at(r0, top - 0.35, -0.1), 0.12, CAP);
      lmBar(G, Fw.at(r1, top - 0.35, -0.1), Fw.at(s1, yv, -0.1), 0.12, CAP);
      if (b) drain(Fw, s0, yv);
      const sg = signs[b] || (b === nb - 1 ? signs.last : null);
      if (sg) board(K, Fw, sg, c, top - 2.2, 1.3, 0.14, null); else ad(Fw, c, BH + 0.7, Math.min(top - BH - 1.4, (wr - 0.9) * 0.75));
    }
  };
  // Hanza's south-east front: red over brick, white panels rising over the roof between bays, windows in red frames
  const hanza = (Fw, top, roof) => {
    const L = Fw.L, nb = Math.max(1, Math.round(L / 9)), bw = L / nb, ops = [];
    for (let b = 0; b < nb; b++) { const c = (b + 0.5) * bw; for (const q of [-1.6, 1.6]) ops.push(win(c + q - 0.7, c + q + 0.7, 4.3, 6.3)); }
    lmWall(K, Fw.P, end(Fw), 0, 2.8, [win(L * 0.12, L * 0.12 + 3.2, 0.1, 2.6, CT.door)], BRK);
    lmWall(K, Fw.P, end(Fw), 2.8, top, ops, RW);
    for (let b = 0; b < nb; b++) { const c = (b + 0.5) * bw; for (const q of [-1.6, 1.6]) frame(G, Fw, c + q - 0.85, c + q + 0.85, 4.15, 6.45, 0.15, 0.12, hb('#a51f24')); }
    for (let b = 0; b <= nb; b++) { const s = b * bw, s0 = Math.max(0, s - 1.2), s1 = Math.min(L, s + 1.2), t = top + (b % 2 ? 1.1 : 0.7);
      tileSpan(Fw, s0, s1, 2.8, t, t - 0.4, -0.2, CT.ribW); back(Fw, s0, s1, roof, t, t - 0.4); }
    cap(Fw, 0, L, top); back(Fw, 0, L, roof, top, top);
  };
  // Hanza's north-east end: silver ribbed panels over brick, red bays of windows, white panels over the roof
  const silver = (Fw, top, roof) => {
    const L = Fw.L, nb = Math.max(1, Math.round(L / 12)), bw = L / nb;
    lmWall(K, Fw.P, end(Fw), 0, 3.0, [], BRK);
    tileSpan(Fw, 0, L, 3.0, top, top, -0.04, CT.ribS);
    for (let b = 0; b < nb; b++) {
      const c = (b + 0.5) * bw; lmBoxW(G, Fw, c - 1.7, c + 1.7, 3.0, top - 0.2, -0.2, 0, RED);
      for (const q of [-0.8, 0.8]) for (const y of [3.6, 5.6]) flat(Fw, c + q - 0.6, c + q + 0.6, y, y + 1.6, -0.21, CT.dark, 1);
      tileSpan(Fw, c + 2.0, c + 4.2, 3.0, top + 1.0, top + 1.0, -0.15, CT.ribW); back(Fw, c + 2.0, c + 4.2, roof, top + 1.0, top + 1.0);
    }
    cap(Fw, 0, L, top); back(Fw, 0, L, roof, top, top);
  };
  // the hall's back (north-east): buff brick under white panels, service doors
  const backWall = (Fw, top, roof) => {
    const L = Fw.L, ops = []; for (let s = 6; s < L - 3; s += 19) ops.push(win(s, s + 1.4, 0, 2.3, CT.door, 0));
    lmWall(K, Fw.P, end(Fw), 0, 4.6, ops, BRK); lmWall(K, Fw.P, end(Fw), 4.6, top, L > 30 ? [win(L * 0.3, L * 0.3 + 1.6, 6.2, 7.4)] : [], WH);
    lmBoxW(G, Fw, -0.05, L + 0.05, 4.5, 4.65, -0.15, 0, CAP); cap(Fw, 0, L, top); back(Fw, 0, L, roof, top, top);
    if (L > 40) ad(Fw, L * 0.7, top - 4.4, 3.8);
    for (let s = 2; s < L; s += 24) drain(Fw, s, roof);
  };
  // the south-west front along Cietokšņa iela, one long wall. A wall's frame runs with the outline, its s turned 90° from
  // the outward normal: here from the south end (by the drum) to the north end; the layout below counts n from the north
  const southWest = (Fw, top, roof) => {
    const L = Fw.L, S = n => L - n, lo = [], up = [], w = (n0, n1, y0, y1, t) => win(S(n1), S(n0), y0, y1, t);
    for (let n = 3; n < 22; n += 3.2) lo.push(w(n, n + 3.0, 0.3, 3.7, CT.glass));
    for (let n = 32; n < 84; n += 13) lo.push(w(n, n + 2.2, 1.0, 2.8));
    for (let n = 100; n < L - 3; n += 3.2) lo.push(w(n, n + 3.0, 0.3, 3.7, (n - 100) % 16 < 3 ? CT.door : CT.glass));
    for (let n = 1; n < 24; n += 2) up.push(w(n, n + 2.0, 4.4, top - 0.4));
    for (let n = 26; n < 88; n += 2) up.push(w(n, n + 2.0, 6.3, 8.9));
    lo.reverse(); up.reverse();
    lmWall(K, Fw.P, end(Fw), 0, 4.2, lo, WH); lmWall(K, Fw.P, end(Fw), 4.2, top, up, WH);
    joints(Fw, 4.2, top, up);
    lmBoxW(G, Fw, -0.1, L + 0.1, 3.9, 4.25, -0.7, 0, hb('#c9cdd0')); cap(Fw, 0, L, top); back(Fw, 0, L, roof, top, top);
    lmBoxW(G, Fw, S(25), L + 0.5, top - 0.1, top + 0.35, -2.6, 0.5, hb('#d7dadc'));   // the roof plate over the curtain wall
    for (let n = 28; n < 88; n += 9) {   // lattice frames on the roof edge
      const A = Fw.at(S(n), top, 0.4), B = Fw.at(S(n + 4), top, 0.4), T1 = Fw.at(S(n), top + 2.8, 0.4), T2 = Fw.at(S(n + 4), top + 2.8, 0.4);
      lmBar(G, A, T1, 0.14, STEEL); lmBar(G, B, T2, 0.14, STEEL); lmBar(G, T1, T2, 0.12, STEEL); lmBar(G, A, T2, 0.08, STEEL); lmBar(G, B, T1, 0.08, STEEL);
    }
    { const t0 = S(98.5), t1 = S(90.5), P = Fw.at(t0, 0, -0.6), Q = Fw.at(t1, 0, -0.6), T = top + 1.4;   // the brick stair tower with a glass slot
      lmWall(K, [P[0], P[2]], [Q[0], Q[2]], 0, T, [win(3.3, 4.7, 1.2, T - 0.8)], BRK);
      for (const [a, b] of [[Fw.at(t0, 0, 0), P], [Q, Fw.at(t1, 0, 0)]]) lmWall(K, [a[0], a[2]], [b[0], b[2]], 0, T, [], BRK);
      lmBoxW(G, Fw, t0 - 0.05, t1 + 0.05, T, T + 0.15, -0.7, 0.2, CAP); }
    for (let n = 102; n < L - 2; n += 6.2) lmBoxW(G, Fw, S(n + 1.5), S(n), top - 1.7, top - 0.5, -0.1, 0, RED);
    board(K, Fw, 'drogas', S(106), 4.35, 0.9, 0.12, null);
  };
  // a short piece of the south-west front by the drum: shop fronts under the canopy, white panels with red accents
  const shopFront = (Fw, top, roof) => {
    const L = Fw.L, lo = []; for (let s = 0.5; s < L - 3; s += 3.2) lo.push(win(s, s + 3.0, 0.3, 3.7, CT.glass));
    lmWall(K, Fw.P, end(Fw), 0, 4.2, lo, WH); lmWall(K, Fw.P, end(Fw), 4.2, top, [], WH);
    joints(Fw, 4.2, top);
    lmBoxW(G, Fw, -0.1, L + 0.1, 3.9, 4.25, -0.7, 0, hb('#c9cdd0')); cap(Fw, 0, L, top); back(Fw, 0, L, roof, top, top);
    for (let s = 2; s < L - 2; s += 6.2) lmBoxW(G, Fw, s, s + 1.5, top - 1.7, top - 0.5, -0.1, 0, RED);
  };
  // the north-west end: anthracite panels, DITTON in white, sale banners; the glazed corner tower with the Pepco board
  const northWest = (Fw, top, roof) => {
    const L = Fw.L, lo = []; for (let s = 9; s < L - 3; s += 3.2) if (Math.abs(s + 1.5 - 34) > 4.5) lo.push(win(s, s + 3.0, 0.3, 3.6, CT.glass));
    lmWall(K, Fw.P, end(Fw), 0, 4.2, lo, WH); lmWall(K, Fw.P, end(Fw), 4.2, top, [], AN);
    joints(Fw, 4.2, top);
    lmBoxW(G, Fw, -0.1, L + 0.1, 3.9, 4.25, -0.6, 0, hb('#c9cdd0')); cap(Fw, 0, L, top); back(Fw, 0, L, roof, top, top);
    board(K, Fw, 'dittonW', 47, 7.6, 1.5, 0.05, null); board(K, Fw, 'atlaides', 21, 5.0, 3.0, 0.1, null);
    const T = 13.4, s0 = 0, s1 = 7.5, d0 = -4.2, cw = (a, b) => { const F = lmWF([a[0], a[2]], [b[0], b[2]]); lmWall(K, [a[0], a[2]], [b[0], b[2]], 0, 4.3, [], WH);
      glassGrid(F, 4.3, T - 0.3); lmBoxW(G, F, -0.1, F.L + 0.1, T - 0.3, T, -0.15, 0.1, CAP); return F; };
    const c = [Fw.at(s0, 0, 0), Fw.at(s0, 0, d0), Fw.at(s1, 0, d0), Fw.at(s1, 0, 0)], F1 = cw(c[1], c[2]); cw(c[0], c[1]); cw(c[2], c[3]);
    polyA(G, c.map(p => [p[0], T, p[2]]), hb('#6f7377'), 0, 1, 0);
    board(K, F1, 'pepco', F1.L / 2, 9.6, 1.5, 0.12, null);
  };
  // the south-east front: shop fronts under a red fascia, silver panels, billboards over the roof; the pylon of boards by the drum
  const southEast = (Fw, top, roof, pylon) => {
    const L = Fw.L, lo = []; for (let s = 1; s < L - (pylon ? 13 : 3); s += 3.2) lo.push(win(s, s + 3.0, 0.3, 3.5, CT.glass));
    lmWall(K, Fw.P, end(Fw), 0, 3.6, lo, SIL); lmWall(K, Fw.P, end(Fw), 3.6, top, [], SIL);
    joints(Fw, 4.4, top);
    lmBoxW(G, Fw, -0.1, L + 0.1, 3.6, 4.4, -0.45, 0, RED); cap(Fw, 0, L, top); back(Fw, 0, L, roof, top, top);
    if (pylon) {   // 9 m wide, 13.2 m high
      const m = L - 5.5;   // the middle of the pylon, 9 m wide and 13.2 m high, at the drum end of the wall
      lmBoxW(G, Fw, m - 4.7, m + 4.7, 0, 13.2, -1.6, 0, hb('#9aa0a4')); lmBoxW(G, Fw, m - 4.9, m + 4.9, 13.2, 13.45, -1.8, 0.2, CAP);
      board(K, Fw, 'rimi822', m, 11.3, 1.6, 1.72, null); board(K, Fw, 'tenants', m, 6.5, 4.2, 1.72, null);
      board(K, Fw, 'dinoZoo', m + 2.1, 4.6, 0.9, 1.72, null); board(K, Fw, 'klondaika', m - 2.4, 4.6, 0.85, 1.72, null);   // s runs right to left here
      board(K, Fw, 'bite', m - 6.7, 6.0, 2.4, 0.14, null);
    } else {
      board(K, Fw, 'rdel', L * 0.45, 4.55, 0.85, 0.12, null); board(K, Fw, 'danija', L * 0.85, 4.55, 0.85, 0.12, null);
      for (const q of [0.2, 0.5, 0.78]) ad(Fw, L * q, 7.4, 3.6);
    }
  };

  for (const part of parts) {
    const r = part.outer, n = r.length >> 1, key = part.key[0], top = H[key] || 8, roof = ROOF[key] || top - 0.25; STATE.GBC = part.gbc;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, P = [r[2 * i], r[2 * i + 1]], Q = [r[2 * j], r[2 * j + 1]], Fw = lmWF(P, Q), L = Fw.L; if (L < 0.05) continue;
      const mid = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2], face = (Math.atan2(Fw.nx, -Fw.nz) * 180 / Math.PI + 360) % 360, q = Math.round(((face - 58 + 360) % 360) / 90) % 4;   // 0 NE, 1 SE, 2 SW, 3 NW
      if (key === -1268 || Math.hypot(mid[0] - C[0], mid[1] - C[1]) < RC + 1.5) {
        glassGrid(Fw, 0.12, top);
        lmBoxW(G, Fw, 0, L, 0, 0.15, -0.08, 0.12, STEEL);
        if (key === -1268) { cap(Fw, 0, L, top); back(Fw, 0, L, roof, top, top); }
        continue;
      }
      const inner = parts.some(o => o !== part && pip(mid[0] + Fw.nx * 1.5, mid[1] + Fw.nz * 1.5, o.outer));
      if (inner) { lmWall(K, P, Q, 0, top, [], WH); continue; }
      if (L < 6) {
        if (key === -1400) { lmWall(K, P, Q, 0, top, [], WH); cap(Fw, 0, L, top); back(Fw, 0, L, roof, top, top); }
        else { const t = top - 1.6; lmWall(K, P, Q, 0, BH, [], BRK); tileSpan(Fw, 0, L, BH, t, t, -0.06, CT.ribW); back(Fw, 0, L, roof, t, t); }
        continue;
      }
      if (key === -1400) {
        if (q === 1 && L > 15) southEast(Fw, top, roof, Math.hypot(Q[0] - C[0], Q[1] - C[1]) < RC + 6);
        else if (q === 2 && L > 100) southWest(Fw, top, roof); else if (q === 2) shopFront(Fw, top, roof); else if (q === 3 && L > 40) northWest(Fw, top, roof); else backWall(Fw, top, roof);
      } else if (key === -1210) {
        if (q === 1) hanza(Fw, top, roof); else if (q === 0) silver(Fw, top, roof); else market(Fw, top, roof, false, { 0: 'sportsDirect' });
      } else if (q === 1) market(Fw, top, roof, true); else if (q === 3) market(Fw, top, roof, false, { last: 'pepco' }); else backWall(Fw, top, roof);
    }
    flatPlain(G, part.rings, roof, hb('#8b8f92'), false);
  }
  // Keep the surveyed plant locations; add raised feet, louvres, fan cowls and top seams.
  const hall = parts.find(p => p.key[0] === -1400);
  if (hall) { STATE.GBC = hall.gbc;
    for (const [x, z, w, d, h] of [[-1392, 930, 3.2, 1.6, 1.6], [-1385, 944, 2.4, 1.4, 1.2], [-1372, 960, 4.0, 2.0, 1.8], [-1360, 975, 2.6, 1.6, 1.4], [-1350, 990, 3.4, 1.8, 1.6], [-1415, 925, 2.2, 1.2, 1.1], [-1340, 1010, 2.8, 1.6, 1.4]]) {
      if (!pip(x, z, hall.outer)) continue;
      const y = ROOF[-1400], tx = 0.53, tz = Math.sqrt(1 - tx * tx);
      const F = lmWF([x - tx * w / 2 + tz * d / 2, z - tz * w / 2 - tx * d / 2], [x + tx * w / 2 + tz * d / 2, z + tz * w / 2 - tx * d / 2]);
      for (const q of [0.2, w - 0.2]) lmBoxW(G, F, q - 0.1, q + 0.1, y, y + 0.22, -0.1, d + 0.1, STEEL);
      box(G, x, z, tx, tz, w / 2, d / 2, y + 0.22, y + h, hb('#b9bec2'));
      flat(F, 0.1, w - 0.1, y + 0.35, y + h - 0.12, -0.015, CT.dittonVent, 0);
      lmBoxW(G, F, -0.08, w + 0.08, y + h, y + h + 0.08, -0.08, d + 0.08, CAP);
      for (const q of [0.3, 0.7]) { const [fx, , fz] = F.at(w * q, 0, d / 2), r = Math.min(0.42, d * 0.28);
        lmLathe(G, fx, fz, y + h + 0.08, [[r, 0], [r, 0.18], [0, 0.18]], 12, STEEL);
        for (const a of [0, Math.PI / 2]) lmBar(G, [fx - Math.cos(a) * r, y + h + 0.27, fz - Math.sin(a) * r], [fx + Math.cos(a) * r, y + h + 0.27, fz + Math.sin(a) * r], 0.04, CAP);
      }
    }
  }
  // The circular entrance: the photographed Y-shaped red supports, three open silver rings and curved letters.
  STATE.GBC = hall?.gbc || null;
  const [cx, cz] = C, R0 = RC - 0.2, R1 = RC + 1.4, Y = 11.6;
  const a0 = Math.atan2(1071.81 - cz, -1357.88 - cx), start = a0 - Math.PI * 0.55, sweep = Math.PI * 1.1;
  const radial = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
  const arcFrame = (a, b, r) => { const A = radial(a, r, 0), B = radial(b, r, 0); return lmWF([A[0], A[2]], [B[0], B[2]]); };
  const arcBand = (r, depth, y0, y1, col, from = start, angle = sweep) => {
    const n = Math.max(8, Math.ceil(angle * 16));
    for (let k = 0; k < n; k++) { const F = arcFrame(from + k * angle / n, from + (k + 1) * angle / n, r);
      lmBoxW(G, F, 0, F.L, y0, y1, -depth / 2, depth / 2, col); }
  };
  for (let k = 0; k < 24; k++) { const F = arcFrame(start + k * sweep / 24, start + (k + 1) * sweep / 24, R0); glassGrid(F, 10.2, Y - 0.2); }
  // A closed roof to the drum; the surrounding rings stay open, with radial steel ties.
  lmLathe(G, cx, cz, Y - 0.16, [[0, 0], [R0, 0], [R0, 0.12], [0, 0.12]], 48, hb('#909798'));
  arcBand(R0 + 0.06, 0.12, Y - 0.65, Y - 0.04, hb('#c5ab70'));
  arcBand(RC + 0.3, 1.2, 3.85, 4.4, hb('#d5d7d4'));
  for (let k = 0; k < 8; k++) {
    const a = a0 - Math.PI / 2 + k * Math.PI / 7, [x, , z] = radial(a, R1, 0), fork = radial(a, R1, 8.1);
    lmLathe(G, x, z, 0, [[0.38, 0], [0.38, 0.2], [0.3, 0.28], [0.3, 3.78], [0.4, 3.82], [0.4, 4.05]], 12, BEIGE);
    lmBar(G, radial(a, R0, 3.95), radial(a, R1, 3.95), 0.22, BEIGE);
    lmBar(G, radial(a, R1, 4.05), fork, 0.18, RED);
    for (const side of [-1, 1]) lmBar(G, fork, radial(a + side * Math.PI / 14, R1, Y - 0.05), 0.14, RED);
    lmBar(G, radial(a, R0, Y - 0.08), radial(a, R1 + 0.95, Y - 0.08), 0.1, STEEL);
    lmBar(G, radial(a, R1 + 0.75, Y - 0.08), radial(a, R1 + 0.75, Y + 0.75), 0.07, STEEL);
    lmBoxW(G, arcFrame(a - 0.015, a + 0.015, R1), 0, R1 * 0.03, 7.98, 8.18, -0.14, 0.14, RED);
  }
  for (const y of [Y - 0.1, Y + 0.28, Y + 0.66]) arcBand(R1 + 0.85, 0.24, y, y + 0.14, hb('#d5dce0'));
  // Slice the existing lettering atlas across the arc, keeping its alpha-cut silhouette and warm night light.
  const n = 24, angle = 1.55, from = a0 - angle / 2, radius = R1 + 0.62, t = CT.ditton;
  for (let k = 0; k < n; k++) { const F = arcFrame(from + k * angle / n, from + (k + 1) * angle / n, radius);
    const slice = { ...t, u0: t.u1 - (k + 1) / n * (t.u1 - t.u0), u1: t.u1 - k / n * (t.u1 - t.u0) };
    flat(F, 0, F.L, Y + 0.9, Y + 3.3, -0.015, slice, 1);
    if (k % 4 === 0 || k === n - 1) lmBar(G, F.at(0, Y + 0.75, 0.12), F.at(0, Y + 3.15, 0.12), 0.065, STEEL);
  }
  for (const y of [Y + 1.1, Y + 2.35]) arcBand(radius - 0.12, 0.07, y, y + 0.07, STEEL, from, angle);
  // The entrance list and placement follow the centre's 2021 visitor notice and OSM's mapped Hanza/Passāža doors.
  // Each sign sits on the wall, with a glazed door, a shallow canopy and a paved apron.
  const part = key => parts.find(p => p.key[0] === key);
  const wallAt = (r, q, minL) => {
    const n = r.length >> 1; let best = null;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = r[2 * i], az = r[2 * i + 1], bx = r[2 * j], bz = r[2 * j + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      if (L < minL) continue;
      const s = Math.max(0, Math.min(L, ((q[0] - ax) * dx + (q[1] - az) * dz) / L)), d = Math.hypot(q[0] - ax - dx / L * s, q[1] - az - dz / L * s);
      if (!best || d < best.d) best = { Fw: lmWF([ax, az], [bx, bz]), s, d };
    }
    return best;
  };
  const portal = (Fw, s, label, { width = 4.2, height = 3.15, signHeight = 0.9, beige = true } = {}) => {
    const q = Fw.at(s, 0, 0); let near = 7;   // it frames the opening of the plan (src/buildings/shops-plan.mjs) that it stands at
    for (const p of PLANS.values()) for (const e of p.doors) { const dd = Math.hypot(e.x - q[0], e.z - q[2]); if (!e.joint && dd < near && e.nx * Fw.nx + e.nz * Fw.nz > 0.9) { near = dd; s = (e.x - Fw.P[0]) * Fw.tx + (e.z - Fw.P[1]) * Fw.tz; width = e.w + 0.3; height = Math.max(2.9, e.ht + 0.1); } }
    s = Math.max(width / 2 + 0.15, Math.min(Fw.L - width / 2 - 0.15, s));
    const s0 = s - width / 2, s1 = s + width / 2, frameCol = beige ? BEIGE : hb('#aeb4b7');
    flat(Fw, s0 + 0.12, s1 - 0.12, 0.05, height, -0.17, CT.door, 1);
    frame(G, Fw, s0, s1, 0, height + 0.1, 0.2, 0.3, frameCol);
    lmBoxW(G, Fw, s0, s1, height, height + 0.18, -0.35, 0.15, hb('#b7bdc0'));
    const canopyY = height + 0.2;
    lmBoxW(G, Fw, s0 - 0.9, s1 + 0.9, canopyY, canopyY + 0.24, -2.15, 0.2, hb('#c6c9ca'));
    for (const q of [s0 + 0.4, s1 - 0.4]) downlight(Fw, q, canopyY - 0.05, -1.35);
    for (const q of [s0 - 0.48, s1 + 0.48]) { const [x, , z] = Fw.at(q, 0, -1.7); lmLathe(G, x, z, 0, [[0.12, 0], [0.12, canopyY]], 8, frameCol); }
    board(K, Fw, label, s, canopyY + 0.26, signHeight, 2.2, '#e9ebea');   // over the edge of the canopy, seen from under it
    const apron = [Fw.at(s0 - 0.7, 0, -0.5), Fw.at(s1 + 0.7, 0, -0.5), Fw.at(s1 + 0.7, 0, -3.8), Fw.at(s0 - 0.7, 0, -3.8)].map(p => [p[0], p[2]]);
    flatPlain(G, [new Float32Array(apron.flat())], 0.035, hb('#b5b4ae'), false);
  };
  // Main door uses the actual curved outline edge and its shared collision-plan opening.
  if (hall) {
    STATE.GBC = hall.gbc;
    const w = wallAt(hall.outer, [-1357.88, 1071.81], 2);
    if (w) {
      const F = w.Fw, s = w.s;
      frame(G, F, s - 1.18, s + 1.18, 0, 2.85, 0.12, 0.16, CAP);
      flat(F, s - 1.05, s + 1.05, 0.05, 2.65, -0.04, CT.door, 1);
    }
    const F = arcFrame(a0 - 0.34, a0 + 0.34, RC + 0.92);
    // The sign's flat chord must stand beyond the curved canopy's outer edge.
    board(K, F, 'galerijaScript', F.L / 2, 3.84, 0.58, 0.65, null);
    board(K, F, 'dittonClock', F.L / 2, 2.95, 0.76, 0.1, null);
    for (const a of [a0 - 0.42, a0 + 0.42]) { const F = arcFrame(a - 0.06, a + 0.06, RC + 0.45); downlight(F, F.L / 2, 3.78, 0); }
  }
  // The Galerija entrance from Kandavas: the end of the street through the hall, open for people and cars.
  {
    const p = part(-1400), w = p && wallAt(p.outer, [-1428, 900], 8); if (p && w) { STATE.GBC = p.gbc; portal(w.Fw, w.s, 'dittonGallery2', { width: 4.6 }); }
  }
  // Separate public entrances into Pasāža and Hanza, plus the outdoor Green Market entrance facing Cietokšņa.
  for (const [key, q, label, width] of [
    [-1268, [-1254.2, 979.9], 'dittonPassaza', 3.5],
    [-1210, [-1187.1, 897.4], 'dittonHanza', 3.7],
    [-1400, [-1428.8, 966.0], 'dittonMarket', 4.1],
  ]) {
    const p = part(key), w = p && wallAt(p.outer, q, width + 0.5); if (p && w) { STATE.GBC = p.gbc; portal(w.Fw, w.s, label, { width, height: 2.9, signHeight: key === -1268 ? 0.68 : 0.9, beige: key !== -1268 }); }
  }
  // Keep the existing tenant entrance at the Rimi forecourt, but make the sliding doors visible beneath its sign.
  if (hall) { const p = wallAt(hall.outer, [-1321.6, 1047.4], 6); if (p) { STATE.GBC = hall.gbc; portal(p.Fw, p.s, 'rimi', { width: 4.4, height: 3.2, beige: false }); } }
  return () => {
    for (const { F, s0, s1, a, b, d0, d1, gbc } of upperFrames) { STATE.GBC = gbc; lmBoxW(G, F, s0, s1, a, b, d0, d1, CAP); }
    STATE.GBC = null;
  };
}

export { ditton, dittonSigns };

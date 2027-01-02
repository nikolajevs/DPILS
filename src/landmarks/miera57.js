import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { LMB, LM_TREES } from './core.js';
import { shrub } from './hedges.js';
import { lmBar, lmBoxW, lmLathe, lmWF, lmWall } from './helpers.js';
import { LMM, lmStd } from './index.js';
import { lmFlag } from './university.js';
import { band, flatPlain, vband } from '../buildings/walls.js';
import { box, polyA, GB } from '../core/geometry.js';
import { M_ASPH, M_PAVE } from '../world/data.js';
import { scene } from '../render/renderer.js';
import { area2, hb, offsetRing, reversed, sh } from '../core/util.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { paneBar, paneMark, tilePanes } from './glazing.js';
import { glassFill, roomUp } from './glass-paint.js';
import { standPost } from '../world/street-posts.js';

/* ---------- Miera iela 57: Daugavpils Tirdzniecības profesionālā vidusskola ----------
   The college of 1962 (OSM way 130274810, one cadastre part of four storeys) is really three volumes, measured on
   the owner's Google Street View photographs of April 2024 and the Bing aerial:
   - the four-storey main block along Miera iela (D–E, 51.5 m): pale grey panel walls, terracotta piers between the
     classroom bays on the street face and a blank stair end towards the south-west (C–D);
   - the two-storey wing (A–B–I–J) at a right angle to it: a red metal canopy on white columns over grated shop
     fronts on the Vārpa-drive face (B–A) — FN' serviss, ugunsdrošība, darba aizsardzība, apsardze, e-apmācība — and
     terracotta/white piers of the second floor; the inner-courtyard face (J–I) is plain render with tall windows;
     the single-storey skirt with barred windows stands on the SW end (C–D), beside the porch, towards the same drive;
   - the entrance porch with its red canopy, the dark red doors, the house plate 57 and the yellow name plate,
     the flagpole, the brick path and the flower bed with a birch on the lawn in front (photograph 1).
   The white gable house across the drive is the Vārpa culture centre, not part of the school. */

const P = { A: [204.2, 441.6], B: [235.5, 471.3], C: [232.1, 474.9], D: [246.3, 488.2], E: [281.7, 450.8], F: [258, 428.5], G: [252.7, 434.2], H: [262.2, 443.1], I: [250.3, 455.7], J: [218.9, 426.1] };
const GREY = hb('#b4b7b9'), GREY2 = hb('#a9adaf'), RENDER = hb('#c6c7c4'), ORANGE = hb('#bf6b4a'), WHITE = hb('#d9d9d6');
const ring = pts => { let r = pts.flatMap(p => p); if (area2(r) < 0) r = Array.from(reversed(r)); return r; };
const cap = (G, r, y, col) => { const q = offsetRing(r, -0.25); vband(G, q, y - 0.55, y, col, -1); band(G, offsetRing(r, 0.05), q, y, REDTRIM, false); };
const RED = hb('#8d3226'), REDTRIM = hb('#7d2b20'), PLINTH = hb('#8e8a83'), SILL = hb('#d7d6d1'), ASPH = hb('#77746f');

// ---- own atlas of windows, doors and shop fronts (colour, ORM, night light)
function mAtlas() {
  const PX = 48, AW = 1024, AH = 256, cv = mkCanvas(AW, AH), om = mkCanvas(AW, AH), gm = mkCanvas(AW, AH);
  const g = cv.getContext('2d'), o = om.getContext('2d'), e = gm.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, AW, AH); o.fillStyle = 'rgb(0,225,0)'; o.fillRect(0, 0, AW, AH); e.fillStyle = '#000'; e.fillRect(0, 0, AW, AH);
  let X = 2, Y = 2;
  const T = {};
  const R = (x, y, w, h, col, k = 'matte') => { if (k !== 'glass') paneBar(x, y, w, h); g.fillStyle = col; g.fillRect(X + x * PX, Y + y * PX, w * PX, h * PX); o.fillStyle = { matte: 'rgb(0,225,0)', metal: 'rgb(0,110,110)', glass: 'rgb(0,26,0)' }[k]; o.fillRect(X + x * PX, Y + y * PX, w * PX, h * PX); e.fillStyle = '#000'; e.fillRect(X + x * PX, Y + y * PX, w * PX, h * PX); };
  const glass = (x, y, w, h, tone = 0, glow = '#ffcf94') => {
    paneMark(x, y, w, h);
    const a = X + x * PX, b = Y + y * PX, c = [['#3a4650', '#62717d', '#2c353d'], ['#4a6b7c', '#8fb0c0', '#3a5a6c']][tone];
    g.fillStyle = glassFill(g, b, h * PX, c, [0.45, 0.52]); g.fillRect(a, b, w * PX, h * PX);
    o.fillStyle = 'rgb(0,26,0)'; o.fillRect(a, b, w * PX, h * PX); e.fillStyle = glow; e.fillRect(a, b, w * PX, h * PX);
  };
  const put = (name, w, h, draw) => {
    const pw = Math.ceil(w * PX), ph = Math.ceil(h * PX);
    for (const c of [g, o, e]) { c.save(); c.beginPath(); c.rect(X, Y, pw, ph); c.clip(); } const panes = tilePanes(draw, w, h); for (const c of [g, o, e]) c.restore(); roomUp(o, X, Y, pw, ph, h, AH);
    T[name] = { glass: panes, u0: (X + 0.5) / AW, u1: (X + pw - 0.5) / AW, v0: 1 - (Y + ph - 0.5) / AH, v1: 1 - (Y + 0.5) / AH };
    X += pw + 4;
  };
  const win = (w, h, f, cols, splits, frame, tone) => { R(0, 0, w, h, frame); let x = f;
    cols.forEach((cw, k) => { const pw = (w - f * (cols.length + 1)) * cw, sp = [0, ...(splits[k] || []), 1]; let y = f;
      for (let j = 0; j < sp.length - 1; j++) { const ph = (h - f * sp.length) * (sp[j + 1] - sp[j]); glass(x, y, pw, ph, tone); y += ph + f; }
      x += pw + f; }); };
  put('cls', 2.6, 1.9, () => win(2.6, 1.9, 0.07, [0.34, 0.32, 0.34], [[0.3], [0.3], [0.3]], '#f2f2ef', 0));
  put('big', 1.6, 2.2, () => { win(1.6, 2.2, 0.07, [0.5, 0.5], [[0.25], [0.25]], '#efefec', 1); R(0.12, 0.5, 1.36, 1.6, '#c9c4bb'); });   // curtained classroom
  put('stair', 1.2, 1.5, () => win(1.2, 1.5, 0.07, [0.5, 0.5], [[0.35], [0.35]], '#f2f2ef', 0));
  put('gr', 1.2, 1.5, () => { win(1.2, 1.5, 0.07, [0.5, 0.5], [[0.35], [0.35]], '#e6e6e2', 0); g.strokeStyle = '#6f7376'; g.lineWidth = 2;
    for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(X + k * 0.2 * PX, Y); g.lineTo(X + k * 0.2 * PX, Y + 1.5 * PX); g.stroke(); }
    for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(X, Y + k * 0.375 * PX); g.lineTo(X + 1.2 * PX, Y + k * 0.375 * PX); g.stroke(); } });
  put('shop', 3.2, 2.7, () => { R(0, 0, 3.2, 2.7, '#5a5f63', 'metal'); glass(0.1, 0.1, 3.0, 2.5, 0, '#e8d9a0'); g.strokeStyle = '#43484c'; g.lineWidth = 2.5;
    for (let k = 0; k < 14; k++) { g.beginPath(); g.moveTo(X + k * 0.24 * PX, Y); g.lineTo(X + (k * 0.24 + 1.35) * PX, Y + 2.7 * PX); g.stroke();
      g.beginPath(); g.moveTo(X + (k * 0.24 + 1.35) * PX, Y); g.lineTo(X + k * 0.24 * PX, Y + 2.7 * PX); g.stroke(); } });   // diamond grille over the shop glass
  put('doorR', 2.0, 2.5, () => { R(0, 0, 2.0, 2.5, '#5e241c'); glass(0.12, 0.12, 0.76, 1.5, 0, '#d8c9a0'); glass(1.12, 0.12, 0.76, 1.5, 0, '#d8c9a0');
    R(0.12, 1.75, 0.76, 0.62, '#6b2a20'); R(1.12, 1.75, 0.76, 0.62, '#6b2a20'); R(0.9, 1.1, 0.06, 0.5, '#c9cdd1', 'metal'); R(1.04, 1.1, 0.06, 0.5, '#c9cdd1', 'metal'); });
  const mk = (c, srgb) => { const t = toTex(c, srgb, false); t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  return [mk(cv, true), mk(om, false), mk(gm, true), T];
}

// ---- the canopy fascia: FN' serviss and the green safety-service roundels, on the ribbed red metal
function mFascia() {
  const W = 2048, H = 128, cv = mkCanvas(W, H), g = cv.getContext('2d');
  g.fillStyle = '#7a2a22'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,0,0,0.14)'; for (let x = 0; x < W; x += 16) g.fillRect(x, 0, 3, H);
  const roundel = (x, icon, text) => {
    g.fillStyle = '#59c237'; g.beginPath(); g.arc(x + 44, 64, 40, 0, 7); g.fill();
    g.fillStyle = '#123a08'; g.beginPath(); g.arc(x + 44, 64, 30, 0, 7); g.fill();
    g.fillStyle = '#59c237'; g.font = '700 30px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(icon, x + 44, 66);
    g.font = '700 40px "Golos Text", "Trebuchet MS", sans-serif'; g.textAlign = 'left'; g.fillStyle = '#59c237'; g.fillText(text, x + 96, 66);
  };
  g.fillStyle = '#c8202a'; g.fillRect(24, 14, 150, 70); g.fillStyle = '#fff'; g.font = '700 56px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.fillText("FN'", 99, 52);
  g.fillStyle = '#1f3f99'; g.fillRect(24, 84, 150, 30); g.fillStyle = '#fff'; g.font = '700 22px "Trebuchet MS", sans-serif'; g.fillText('SERVISS', 99, 100);
  roundel(240, '▲', 'UGUNSDROŠĪBA'); roundel(700, '●', 'DARBA AIZSARDZĪBA'); roundel(1220, '■', 'APSARDZE'); roundel(1620, '◆', 'E-APMĀCĪBA');
  const t = toTex(cv, true, false); t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
// ---- the house plate and the yellow name plate by the door
function mPlates() {
  const cv = mkCanvas(256, 128), g = cv.getContext('2d');
  g.fillStyle = '#f2f1ec'; g.fillRect(0, 0, 96, 96); g.fillStyle = '#2a2d30'; g.font = '700 60px "Golos Text", "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('57', 48, 50);
  g.fillStyle = '#d8a521'; g.fillRect(112, 8, 140, 80); g.fillStyle = '#3a2c10'; g.font = '700 15px "Golos Text", "Trebuchet MS", sans-serif';
  g.fillText('DAUGAVPILS', 182, 26); g.fillText('TIRDZNIECĪBAS', 182, 44); g.fillText('PROFESIONĀLĀ', 182, 62); g.fillText('VIDUSSKOLA', 182, 80);
  const t = toTex(cv, true, false); t.minFilter = THREE.LinearMipmapLinearFilter;
  return { t, num: { u0: 0.5 / 256, u1: 95.5 / 256, v0: 1 - 95.5 / 128, v1: 1 - 0.5 / 128 }, name: { u0: 112.5 / 256, u1: 251.5 / 256, v0: 1 - 87.5 / 128, v1: 1 - 8.5 / 128 } };
}

function lmMiera57(K, b, litPatch) {
  const e = b.parts[0], h = e.h, G = K.plain;
  const [dc, dorm, dglow, T] = mAtlas();
  const det = new LMB(), txt = new LMB();
  const DM = lmStd({ room: [256, 48], vertexColors: true, map: dc, roughnessMap: dorm, metalnessMap: dorm, roughness: 1, metalness: 1, emissive: new THREE.Color(1, 1, 1), emissiveMap: dglow, emissiveIntensity: 0 }, 'lm-m57-det', litPatch);
  const fascia = mFascia(), plates = mPlates();
  const FM = lmStd({ vertexColors: true, map: fascia, roughness: 0.6, metalness: 0.25, emissive: new THREE.Color(1, 1, 1), emissiveMap: fascia, emissiveIntensity: 0 }, 'lm-m57-fascia');
  const PM = lmStd({ vertexColors: true, map: plates.t, roughness: 0.7, metalness: 0 }, 'lm-m57-plates');
  LMM.m57 = FM;
  const lit = p => Math.random() < p;
  const ST = { tex: 1, col: GREY }, ST2 = { tex: 1, col: GREY2 }, STR = { tex: 1, col: RENDER }, PL = { tex: 1, col: PLINTH };
  const top = h + 0.55, wtop = 7.3 + 0.55, skTop = 3.8;
  const ops = (list) => list;
  const winRow = (L, nb, f0, f1, y0, y1, tile, ww = 2.6) => { const o = [], bw = L / nb, w2 = Math.min(ww, bw - 0.7) / 2;
    for (let f = f0; f <= f1; f++) for (let k = 0; k < nb; k++) { const s = (k + 0.5) * bw; o.push({ s0: s - w2, s1: s + w2, y0: y0(f), y1: y1(f), d: 0.16, tile, det, lit: lit(0.12), sill: SILL }); } return o; };
  const fh = (h - 0.5) / 4, wy = f => 0.5 + f * fh + 0.85, wy1 = f => wy(f) + 1.82;

  /* ---- the four-storey main block ---- */
  const Fst = lmWF(P.E, P.D), Lst = Fst.L;                       // street face, s from the NE end
  const u = s => Lst - s;                                        // u measured from the SW (porch) end
  const porchU = [3.2, 11.2];
  const oSt = winRow(Lst, 15, 0, 3, wy, wy1, T.cls).filter(o => !(o.y0 < 3.4 && o.s0 > u(porchU[1]) - 0.6 && o.s1 < u(porchU[0]) + 0.6));
  lmWall(K, P.E, P.D, 0, 0.5, [], PL);
  lmWall(K, P.E, P.D, 0.5, top, oSt, ST);
  for (let k = 0; k <= 15; k++) { const s = k * Lst / 15; if (s > u(porchU[1]) - 0.4 && s < u(porchU[0]) + 0.4) continue;
    lmBoxW(G, Fst, s - 0.28, s + 0.28, 0.5, h, -0.05, 0, ORANGE); }   // terracotta piers between the bays
  const Fsw = lmWF(P.D, P.C);                                    // blank stair end towards the south-west
  lmWall(K, P.D, P.C, 0, 0.5, [], PL);
  lmWall(K, P.D, P.C, 0.5, top, ops([2, 3, 4, 5].map(f => ({ s0: 3.0, s1: 4.2, y0: 0.5 + (f - 1) * fh + 0.6, y1: 0.5 + (f - 1) * fh + 2.1, d: 0.14, tile: T.stair, det, lit: lit(0.2), sill: SILL }))), ST);
  const Fnw = lmWF(P.I, P.H), Lnw = Fnw.L;                       // the inner-courtyard face: classroom windows all four floors
  lmWall(K, P.I, P.H, 0, 0.5, [], PL);
  lmWall(K, P.I, P.H, 0.5, top, winRow(Lnw, 5, 0, 3, wy, wy1, T.cls), ST);
  const Fne = lmWF(P.F, P.E);                                    // the NE end
  lmWall(K, P.F, P.E, 0, 0.5, [], PL);
  lmWall(K, P.F, P.E, 0.5, top, winRow(Fne.L, 9, 0, 3, wy, wy1, T.cls), ST);
  lmWall(K, P.G, P.F, 0, top, [], ST); lmWall(K, P.H, P.G, 0, top, [], ST);   // the notch of the plan
  // parapet flashing, red as on the aerial
  const ring4 = ring([P.B, P.C, P.D, P.E, P.F, P.G, P.H, P.I]);
  cap(G, ring4, top, sh(GREY, 0.82));
  box(G, 262, 452, 0.69, -0.73, 1.6, 1.3, h, h + 2.2, hb('#c9c5bd')); box(G, 262, 452, 0.69, -0.73, 1.7, 1.4, h + 2.2, h + 2.32, REDTRIM);   // stair bulkhead
  for (let k = 0; k < 3; k++) lmLathe(G, 250 + k * 7, 462 - k * 7, h, [[0.15, 0], [0.15, 0.65], [0.21, 0.68], [0.21, 0.78]], 8, hb('#8f9294'));

  /* ---- the single-storey skirt on the SW end, towards the Vārpa drive: barred windows, steps at its NW end ---- */
  const sw0 = [-0.69, 0.72], dSk = 5.5;
  const D5 = [P.D[0] + sw0[0] * dSk, P.D[1] + sw0[1] * dSk], C5 = [P.C[0] + sw0[0] * dSk, P.C[1] + sw0[1] * dSk];
  const Fsk = lmWF(D5, C5), Lsk = Fsk.L;
  const oSk = []; for (let k = 0; k < 5; k++) { const s = (k + 0.5) * Lsk / 5; oSk.push({ s0: s - 0.6, s1: s + 0.6, y0: 1.0, y1: 2.5, d: 0.14, tile: k < 2 ? T.gr : T.stair, det, lit: lit(0.1), sill: SILL }); }
  lmWall(K, D5, C5, 0, 0.4, [], PL); lmWall(K, D5, C5, 0.4, skTop, oSk, ST2);
  lmWall(K, P.D, D5, 0, skTop, [], ST2); lmWall(K, C5, P.C, 0, skTop, [{ s0: 1.6, s1: 2.6, y0: 1.0, y1: 2.4, d: 0.14, tile: T.doorR, det, lit: 0 }], ST2);
  const rSk = ring([P.D, P.C, C5, D5]);
  cap(G, rSk, skTop, sh(GREY2, 0.85)); flatPlain(G, [rSk], skTop, hb('#6f6d6a'), false);
  for (let k = 0; k < 4; k++) lmBoxW(G, lmWF(P.C, C5), 0.4, 2.6, -0.15, 0.15 - k * 0.1, -1.9 - k * 0.32, -1.6 - k * 0.32, hb('#a5a29b'));   // steps at its NW end

  /* ---- the two-storey wing: the shop canopy faces the Vārpa drive (SW), the plain windows the inner courtyard (NE) ---- */
  const UPW = { tex: 1, col: hb('#dcdcd8') };                              // the white panels of the second floor
  const Fcn = lmWF(P.B, P.A), Lcn = Fcn.L, bw = Lcn / 12;        // the Vārpa-side face, s from the SE end
  const oCn = []; for (let k = 0; k < 12; k++) { const s = (k + 0.5) * bw; oCn.push({ s0: s - bw / 2 + 0.35, s1: s + bw / 2 - 0.35, y0: 0.3, y1: 3.0, d: 1.1, tile: T.shop, det, lit: lit(0.35), sill: SILL }); }
  lmWall(K, P.B, P.A, 0, 0.3, [], PL); lmWall(K, P.B, P.A, 0.3, 3.9, oCn, ST2);
  lmWall(K, P.B, P.A, 3.9, wtop, winRow(Lcn, 12, 0, 0, () => 4.7, () => 6.5, T.cls), UPW);
  for (let k = 0; k <= 12; k++) { const s = Math.max(0.2, Math.min(Lcn - 0.2, k * bw));
    lmBoxW(G, Fcn, s - 0.17, s + 0.17, 0, 3.15, -2.35, -2.0, WHITE);           // the white columns of the canopy
    lmBoxW(G, Fcn, s - 0.45, s + 0.45, 3.9, 7.3, -0.05, 0, ORANGE); }         // terracotta piers of the second floor
  lmBoxW(G, Fcn, -0.3, Lcn + 0.3, 3.15, 3.5, -2.6, 0.1, RED);                 // the canopy slab
  lmBoxW(G, Fcn, -0.3, Lcn + 0.3, 3.5, 3.62, -2.6, 0.1, hb('#6f6d6a'));
  txt.q(Fcn.at(Lcn + 0.3, 2.72, -2.62), Fcn.at(-0.3, 2.72, -2.62), Fcn.at(-0.3, 3.15, -2.62), Fcn.at(Lcn + 0.3, 3.15, -2.62), [Fcn.nx, 0, Fcn.nz], [0, 0, 1, 0, 1, 1, 0, 1], [255, 255, 255], 0);
  const Fsw2 = lmWF(P.J, P.I), Lsw2 = Fsw2.L;                                 // the inner-courtyard face: tall curtained windows
  const oSw = []; for (let k = 0; k < 12; k++) { const s = (k + 0.5) * Lsw2 / 12; oSw.push({ s0: s - 0.8, s1: s + 0.8, y0: 0.9, y1: 3.1, d: 0.16, tile: T.big, det, lit: lit(0.15), sill: SILL }); }
  lmWall(K, P.J, P.I, 0, 0.5, [], PL); lmWall(K, P.J, P.I, 0.5, 3.9, oSw, STR);
  lmWall(K, P.J, P.I, 3.9, wtop, winRow(Lsw2, 12, 0, 0, () => 4.7, () => 6.5, T.cls), UPW);
  const Fend = lmWF(P.A, P.J);
  lmWall(K, P.A, P.J, 0, 0.5, [], PL);
  lmWall(K, P.A, P.J, 0.5, wtop, ops([0, 1].map(f => ({ s0: Fend.L / 2 - 0.6, s1: Fend.L / 2 + 0.6, y0: 1.2 + f * 3.4, y1: 2.7 + f * 3.4, d: 0.14, tile: T.stair, det, lit: lit(0.2), sill: SILL }))), STR);
  cap(G, ring([P.A, P.B, P.I, P.J]), wtop, sh(RENDER, 0.82));

  /* ---- the entrance porch on the street face ---- */
  const s0 = u(porchU[1]), s1 = u(porchU[0]), Dp = 3.0, Hp = 3.6;
  lmBoxW(G, Fst, s0, s1, 0, Hp, -Dp, -0.02, GREY2);                          // the porch volume
  lmBoxW(G, Fst, s0 - 0.5, s1 + 0.5, Hp - 0.45, Hp, -Dp - 1.3, 0.1, RED);    // its red canopy
  lmBoxW(G, Fst, s0 - 0.5, s1 + 0.5, Hp, Hp + 0.12, -Dp - 1.3, 0.1, hb('#6f6d6a'));
  const sm = (s0 + s1) / 2;
  det.q(Fst.at(sm + 1.0, 0.15, -Dp - 0.02), Fst.at(sm - 1.0, 0.15, -Dp - 0.02), Fst.at(sm - 1.0, 2.65, -Dp - 0.02), Fst.at(sm + 1.0, 2.65, -Dp - 0.02), [Fst.nx, 0, Fst.nz], [T.doorR.u1, T.doorR.v0, T.doorR.u0, T.doorR.v0, T.doorR.u0, T.doorR.v1, T.doorR.u1, T.doorR.v1], [255, 255, 255], 0);
  for (const t of [-1, 1]) lmBar(G, Fst.at(sm + t * 3.6, 0, -Dp - 1.0), Fst.at(sm + t * 3.6, Hp - 0.45, -Dp - 1.0), 0.12, hb('#8a9096'));
  for (let k = 0; k < 2; k++) lmBoxW(G, Fst, sm - 2.2 - k * 0.3, sm + 2.2 + k * 0.3, -0.15, 0.15 - k * 0.1, -Dp - 1.6 - k * 0.32, -Dp - 1.3 - k * 0.32, hb('#a5a29b'));
  lmBar(G, Fst.at(s0 + 0.15, 0, -Dp - 0.05), Fst.at(s0 + 0.15, Hp, -Dp - 0.05), 0.1, RED);   // the red downpipe
  const pm = new LMB();
  pm.q(Fst.at(s1 - 0.5, 1.5, -Dp - 0.03), Fst.at(s1 - 1.0, 1.5, -Dp - 0.03), Fst.at(s1 - 1.0, 2.0, -Dp - 0.03), Fst.at(s1 - 0.5, 2.0, -Dp - 0.03), [Fst.nx, 0, Fst.nz], [plates.num.u0, plates.num.v0, plates.num.u1, plates.num.v0, plates.num.u1, plates.num.v1, plates.num.u0, plates.num.v1], [255, 255, 255], 0);
  pm.q(Fst.at(s1 - 1.2, 1.5, -Dp - 0.03), Fst.at(s1 - 2.0, 1.5, -Dp - 0.03), Fst.at(s1 - 2.0, 1.95, -Dp - 0.03), Fst.at(s1 - 1.2, 1.95, -Dp - 0.03), [Fst.nx, 0, Fst.nz], [plates.name.u0, plates.name.v0, plates.name.u1, plates.name.v0, plates.name.u1, plates.name.v1, plates.name.u0, plates.name.v1], [255, 255, 255], 0);
  // the brick path to the pavement, the flower bed with a birch, the information board
  const path = new GB(false);
  flatPlain(path, [ring([[s0 + 0.6, -Dp - 1.6], [s1 - 0.6, -Dp - 1.6], [s1 - 0.6, -7.6], [s0 + 0.6, -7.6]].map(([a, d]) => { const p = Fst.at(a, 0, d); return [p[0], p[2]]; }))], 0.16, hb('#7a4034'), false);
  const pathm = path.mesh(M_PAVE); if (pathm) { pathm.renderOrder = -33.7; pathm.receiveShadow = true; pathm.frustumCulled = false; scene.add(pathm); }
  const bx = Fst.at(u(17.5), 0, -5.2), bz = bx[2];
  lmLathe(G, bx[0], bz, 0, [[2.6, 0], [2.6, 0.18], [2.45, 0.2]], 14, hb('#9a958c'));
  lmLathe(G, bx[0], bz, 0.16, [[0, 0], [2.45, 0]], 14, hb('#4a3a2c'));
  LM_TREES.push([bx[0], bz, 2, 8.7, 1.9]);   // the birch
  for (const [dx, dz, w, h] of [[0.9, 0.5, 2, 1.1], [-1.3, 1, 1.8, 1.2], [0.2, -1.5, 1.7, 1]]) shrub(bx[0] + dx, bz + dz, w, h, { y: 0.16 });
  const ib = Fst.at(u(23), 0, -5.6);
  standPost(ib[0], ib[2], { kind: 'plate', h: 1.8, r: 0.06, legs: [-0.55, 0.55].map(t => [ib[0] + t * Fst.tx, ib[2] + t * Fst.tz]) }, ({ plain: G }) => {
    for (const t of [-0.55, 0.55]) lmBar(G, [ib[0] + t * Fst.tx, 0, ib[2] + t * Fst.tz], [ib[0] + t * Fst.tx, 1.5, ib[2] + t * Fst.tz], 0.07, hb('#8a9096'));
    polyA(G, [Fst.at(u(23) - 0.7, 0.9, -5.62), Fst.at(u(23) + 0.7, 0.9, -5.62), Fst.at(u(23) + 0.7, 1.8, -5.62), Fst.at(u(23) - 0.7, 1.8, -5.62)], hb('#e9e7e0'), Fst.nx, 0, Fst.nz);
  });
  const fp = Fst.at(u(13.5), 0, -6.0);
  standPost(fp[0], fp[2], { kind: 'flag', h: 8.7, r: 0.08 }, ({ plain: G }) => lmFlag(G, fp[0], fp[2], 0, 8.5, [Fst.tx, Fst.tz], 1.6));

  /* ---- the cracked asphalt of the inner courtyard ---- */
  const yard = ring([[218.9, 426.1], [250.3, 455.7], [262.2, 443.1], [255.6, 421.2], [240, 407], [219, 419.4]]);
  const sw = [-0.69, 0.72];                                                  // the cracked drive between the wing and Vārpa
  const drive = ring([P.A, P.B, [P.B[0] + sw[0] * 18, P.B[1] + sw[1] * 18], [P.A[0] + sw[0] * 18, P.A[1] + sw[1] * 18]]);
  for (const r of [yard, drive]) {                                          // separate meshes: a second ring would be a hole
    const pav = new GB(false);
    flatPlain(pav, [r], 0.16, ASPH, false);
    const pm2 = pav.mesh(M_ASPH); if (pm2) { pm2.renderOrder = -33.8; pm2.receiveShadow = true; pm2.frustumCulled = false; scene.add(pm2); }
  }
  for (const [mx, mz] of [[232, 432], [240, 440], [228, 424]]) lmLathe(G, mx, mz, 0.17, [[0, 0.02], [0.35, 0.02], [0.35, 0]], 10, hb('#5a5854'));

  det.mesh(DM); txt.mesh(FM, false); pm.mesh(PM, false);
}

export { lmMiera57 };

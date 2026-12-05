import { lmBar, lmLathe } from '../landmarks/helpers.js';
import { COL } from './data.js';
import { BRIDGES, BRSEG, terrainH } from './terrain.js';   // a cycle: used at run time only
import { box, polyA } from '../core/geometry.js';
import { dec, hb, sh } from '../core/util.js';
import { C } from '../core/env.js';

/* ---------- Smilšu ielas pārvads: the "air bridge" over the railway at Smilšu / Smiltenes iela ----------
   The road overpass of 2020 (Smiltenes ielas divlīmeņu ceļa pārvads, about 340 m, four lanes and a walkway; LSM 2019–
   2020) carries Smiltenes iela from the Piena kombināts district over the yard tracks south-west of the station onto
   Smilšu iela. Its outline is OSM way 806910174 (man_made=bridge, "Smilšu ielas pārvads"): 330 m from x −598 to −268,
   16.5–18 m wide, the carriageway (way 180889515 and its continuation on Smilšu iela) and a footway on its south side
   (way 818005372). The lidar of LGIA (2013–2019) is older than the bridge and shows the level ground it was built over,
   the 20 m terrain grid too, so the deck lay on the ground with the tracks. Here it has a profile of its own:
   - over the yard (x −520…−412: the yard tracks at −510…−490 and the spurs at −431…−417) the road runs level 7 m over
     the highest rail, which leaves about 5.6 m clear under the girders (the lines here are not electrified);
   - to the east it falls at 6 % to Smilšu iela, which it meets at the ground at x −268;
   - to the west it falls at 6 % to its west abutment at x −597, 3–4 m over the ground, and the road goes on down on an
     earth embankment (a fine patch of the terrain, smPatch) to the level of Smiltenes iela;
   - the corners are rounded over ±25 m.
   Everything on the deck (the carriageways, the walkway, lamps, vehicles, walkers) takes the profile: its lines are
   bridges with their own profile (B.prof). Under the deck: a concrete slab with cornices, five box girders, piers of
   three round columns under a cap beam every 30 m or so (moved off the tracks), and towards the east end, where the deck
   is too low for piers, closed concrete side walls down to the ground. Concrete parapets with steel railings on both
   edges. */
const SM = { on: false, N: [[-597.9, 478.1], [-537.8, 468.7], [-510.3, 463.9], [-489.6, 460.4], [-464.3, 455.8], [-428.1, 450.1], [-393, 444.7], [-358.8, 440.4], [-313.2, 436.4], [-268, 433.3]],
  S: [[-595.2, 496.1], [-548.6, 487], [-507.3, 480.5], [-448.5, 471.5], [-413.3, 466.3], [-382, 462.1], [-363.1, 459.5], [-352.7, 458.2], [-339.8, 456.3], [-307.1, 453], [-267, 449.8]],
  xW: -597, xE: -268, yard: [-520, -412], CLR: 7.0, G: 0.06, pr: null, X0: -620, ST: 1 };
// the west approach: Smiltenes iela on its embankment (both carriageways, the walkway) from the abutment westwards
const RAMPS = [[[-596.8, 485.9], [-650.9, 478.2]], [[-596.8, 485.9], [-608.3, 489.9], [-655.3, 492.8]], [[-610.2, 487.2], [-628, 483], [-639, 475], [-657, 457], [-689, 424]], [[-596, 494], [-625, 507]]];
const fss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const edgeZ = (E, x) => { if (x <= E[0][0]) return E[0][1]; for (let i = 0; i < E.length - 1; i++) if (x <= E[i + 1][0]) return E[i][1] + (E[i + 1][1] - E[i][1]) * (x - E[i][0]) / (E[i + 1][0] - E[i][0]); return E[E.length - 1][1]; };
// across the deck at x: the north and south edges
const smN = x => edgeZ(SM.N, x), smS = x => edgeZ(SM.S, x);
// the height of the road at x (absolute, like terrainH)
function smH(x) { const P = SM.pr, k = Math.max(0, Math.min(P.length - 1.001, (x - SM.X0) / SM.ST)), i = Math.floor(k); return P[i] + (P[i + 1] - P[i]) * (k - i); }
function smIn(x, z, m = 0) { return x >= SM.xW - 1 - m && x <= SM.xE + 1 + m && z >= smN(x) - m && z <= smS(x) + m; }

/* Called by terrainInit once the grid is final (the other patches do not reach here): the profile, then the patch of the
   west embankment. */
function smPatch() {
  // the highest rail under the yard part of the deck
  let top = -1e9; for (const l of C.l) { if (l[0] !== 8) continue; const p = dec(l[2]);
    for (let i = 0; i < p.length - 2; i += 2) for (let t = 0; t <= 1; t += 0.1) { const x = p[i] + (p[i + 2] - p[i]) * t, z = p[i + 1] + (p[i + 3] - p[i + 1]) * t; if (x > SM.yard[0] - 8 && x < SM.yard[1] + 8 && smIn(x, z)) top = Math.max(top, terrainH(x, z)); } }
  if (top < -1e8) top = terrainH(-500, 472);
  const Hp = top + SM.CLR, gE = terrainH(SM.xE, (smN(SM.xE) + smS(SM.xE)) / 2), N = Math.round((SM.xE + 30 - SM.X0) / SM.ST), raw = [];
  const xe = Math.min(SM.yard[1], SM.xE - (Hp - gE) / SM.G);   // where the east ramp reaches the level part
  for (let k = 0; k <= N; k++) { const x = SM.X0 + k * SM.ST;
    raw.push(x < SM.yard[0] ? Hp - SM.G * (SM.yard[0] - x) : x <= xe ? Hp : x < SM.xE ? Hp + (gE - Hp) * (x - xe) / (SM.xE - xe) : gE); }
  SM.pr = raw.map((_, k) => { const w = Math.min(25, k, N - k); let a = 0; for (let j = -w; j <= w; j++) a += raw[k + j]; return a / (2 * w + 1); });
  // the east end meets Smilšu iela at the ground
  for (let k = 0; k <= N; k++) { const x = SM.X0 + k * SM.ST; if (x >= SM.xE - 30) { const z = (smN(x) + smS(x)) / 2, g = terrainH(x, z), t = fss((x - (SM.xE - 30)) / 30); SM.pr[k] = Math.max(g + 0.02, SM.pr[k] * (1 - t) + (g + 0.02) * t); } }
  SM.Hw = smH(SM.xW); SM.on = true;
  // the west embankment: each approach road falls at 5 % from the abutment to the ground; its crest 8 m either side of
  // the line, slopes of 1 : 1.5 beyond; nothing east of the abutment (the deck is there)
  const X0 = -705, Z0 = 405, nx = 110, nz = 115, d = new Float32Array(nx * nz), Ab = [SM.xW, 487];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = X0 + i, z = Z0 + j; if (x > SM.xW - 0.5) continue; let up = 0;
    for (const R of RAMPS) for (let s = 0; s < R.length - 1; s++) { const [ax, az] = R[s], [bx, bz] = R[s + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), px = ax + dx * t, pz = az + dz * t;
      const crest = SM.Hw - 0.05 * Math.hypot(px - Ab[0], pz - Ab[1]) - terrainH(px, pz), dd = Math.hypot(x - px, z - pz);
      if (crest > 0) up = Math.max(up, dd < 8 ? crest : crest - (dd - 8) / 1.5); }
    d[j * nx + i] = Math.max(0, up) * fss((x - SM.xW + 0.5) / -2); }
  return { x0: X0, z0: Z0, s: 1, nx, nz, d };
}
// a line of the city data on the deck (the carriageway, the walkway): a bridge with the deck's profile
function smOnLine(pts) { if (!SM.on) return false; for (let i = 0; i < pts.length; i += 2) if (!smIn(pts[i], pts[i + 1], 1.5)) return false; return true; }
function smBridge(pts, hw) {
  const n = pts.length >> 1, cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]));
  const L = Math.max(cum[n - 1], 0.01), xAt = s => { let i = 0; while (i < n - 2 && cum[i + 1] < s) i++; const t = Math.max(0, Math.min(1, (s - cum[i]) / Math.max(cum[i + 1] - cum[i], 1e-6))); return pts[2 * i] + (pts[2 * i + 2] - pts[2 * i]) * t; };
  const B = { pts, cum, L, H0: smH(pts[0]), H1: smH(pts[2 * n - 2]), hw, prof: s => smH(xAt(s)) }, id = BRIDGES.length; BRIDGES.push(B);
  for (let i = 0; i < n - 1; i++) BRSEG.add(pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3], id, i);
  return B;
}
// GBC for what lies on the deck
function smComp(x, y, z) { return smIn(x, z, 1.5) ? smH(Math.max(SM.xW, Math.min(SM.xE, x))) - terrainH(x, z) : 0; }
// no tree on the deck, under it, or on the embankment
function smNoTree(x, z) { if (!SM.on || x < -700 || x > SM.xE + 5 || z < 400 || z > 530) return false; if (smIn(x, z, 4)) return true; return x < SM.xW && smEmb(x, z) > 0; }
function smEmb(x, z) { let up = 0; for (const R of RAMPS) for (let s = 0; s < R.length - 1; s++) { const [ax, az] = R[s], [bx, bz] = R[s + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 14 && Math.hypot(ax + dx * t - SM.xW, az + dz * t - 487) < 70) up = 1; } return up; }

function lmSmilsu(K) {
  if (!SM.on) return;
  const G = K.plain, CON = hb('#b4b1a9'), DARK = sh(hb('#b4b1a9'), 0.78), RAILC = hb('#6f7a80');
  const W3 = (x, z, h) => [x, h - terrainH(x, z), z];   // a point at an absolute height
  const xs = []; for (let x = SM.xW; x < SM.xE - 1e-6; x += 3) xs.push(x); xs.push(SM.xE);
  const H = x => smH(x), clr = x => H(x) - Math.max(terrainH(x, smN(x)), terrainH(x, smS(x)), terrainH(x, (smN(x) + smS(x)) / 2));
  // ---- the top of the slab between and beside the lines (they lie on it), its underside, the cornices on both edges
  for (let k = 0; k < xs.length - 1; k++) { const a = xs[k], b = xs[k + 1], na = smN(a), nb = smN(b), sa = smS(a), sb = smS(b);
    polyA(G, [W3(a, na, H(a) - 0.06), W3(b, nb, H(b) - 0.06), W3(b, sb, H(b) - 0.06), W3(a, sa, H(a) - 0.06)], sh(hb('#55565a'), 1), 0, 1, 0);
    polyA(G, [W3(a, na, H(a) - 0.5), W3(b, nb, H(b) - 0.5), W3(b, sb, H(b) - 0.5), W3(a, sa, H(a) - 0.5)], DARK, 0, -1, 0);
    for (const [za, zb, sg] of [[na, nb, -1], [sa, sb, 1]]) {
      polyA(G, [W3(a, za, H(a) - 1.0), W3(b, zb, H(b) - 1.0), W3(b, zb, H(b) + 0.35), W3(a, za, H(a) + 0.35)], CON, 0, 0, sg);   // cornice and the parapet's outer face
      polyA(G, [W3(a, za - sg * 0.4, H(a) - 0.06), W3(b, zb - sg * 0.4, H(b) - 0.06), W3(b, zb - sg * 0.4, H(b) + 0.35), W3(a, za - sg * 0.4, H(a) + 0.35)], sh(CON, 0.95), 0, 0, -sg);
      polyA(G, [W3(a, za, H(a) + 0.35), W3(b, zb, H(b) + 0.35), W3(b, zb - sg * 0.4, H(b) + 0.35), W3(a, za - sg * 0.4, H(a) + 0.35)], sh(CON, 1.06), 0, 1, 0);
      polyA(G, [W3(a, za, H(a) - 1.0), W3(b, zb, H(b) - 1.0), W3(b, zb - sg * 0.6, H(b) - 1.0), W3(a, za - sg * 0.6, H(a) - 1.0)], DARK, 0, -1, 0);
      // where the deck is low: a closed concrete wall down to the ground
      if (Math.min(clr(a), clr(b)) < 3.2) polyA(G, [W3(a, za, H(a) - 1.0), W3(b, zb, H(b) - 1.0), [b, -0.3, zb], [a, -0.3, za]], sh(CON, 0.9), 0, 0, sg);
      const A = W3(a, za - sg * 0.2, 0), B = W3(b, zb - sg * 0.2, 0); COL.add(A[0], A[2], B[0], B[2], 0.2, 0); }
    // five box girders under the slab where the deck stands on piers
    if (Math.min(clr(a), clr(b)) >= 3.2) for (let g = 0; g < 5; g++) { const u = (g + 0.5) / 5, za = na + (sa - na) * u, zb = nb + (sb - nb) * u;
      for (const w of [-0.6, 0.6]) polyA(G, [W3(a, za + w, H(a) - 0.5), W3(b, zb + w, H(b) - 0.5), W3(b, zb + w, H(b) - 1.7), W3(a, za + w, H(a) - 1.7)], sh(CON, 0.86), 0, 0, Math.sign(w));
      polyA(G, [W3(a, za - 0.6, H(a) - 1.7), W3(b, zb - 0.6, H(b) - 1.7), W3(b, zb + 0.6, H(b) - 1.7), W3(a, za + 0.6, H(a) - 1.7)], sh(CON, 0.74), 0, -1, 0); }
  }
  // ---- railings: steel posts and rails on the parapets
  for (const E of [smN, smS]) { const sg = E === smN ? 1 : -1;
    for (let x = SM.xW; x < SM.xE - 2; x += 2.5) { const x2 = Math.min(SM.xE, x + 2.5), z1 = E(x) + sg * 0.2, z2 = E(x2) + sg * 0.2;
      lmBar(G, W3(x, z1, H(x) + 0.35), W3(x, z1, H(x) + 1.25), 0.06, RAILC); lmBar(G, W3(x, z1, H(x) + 1.2), W3(x2, z2, H(x2) + 1.2), 0.05, RAILC); lmBar(G, W3(x, z1, H(x) + 0.8), W3(x2, z2, H(x2) + 0.8), 0.035, RAILC); } }
  // ---- the piers: three columns under a cap beam across the deck, every ~30 m, off the tracks
  const rails = []; for (const l of C.l) if (l[0] === 8) { const p = dec(l[2]); for (let i = 0; i < p.length - 2; i += 2) if (Math.max(p[i], p[i + 2]) > SM.xW - 5 && Math.min(p[i], p[i + 2]) < SM.xE + 5) rails.push(p.slice(i, i + 4)); }
  const offRail = (x, z) => rails.every(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t) > 3.2; });
  const span = (SM.xE - SM.xW) / 11;
  for (let k = 1; k < 11; k++) { let x = SM.xW + k * span;
    const ok = x => { const n = smN(x), s = smS(x); return [0.15, 0.5, 0.85].every(u => offRail(x, n + (s - n) * u)); };
    for (const dx of [0, 3, -3, 6, -6, 9, -9]) if (ok(x + dx)) { x += dx; break; }
    if (clr(x) < 3.4) continue;
    const n = smN(x), s = smS(x), zc = (n + s) / 2, top = H(x) - 1.7, tz = (smN(x + 1) - smN(x - 1) + smS(x + 1) - smS(x - 1)) / 4, l = Math.hypot(1, tz), ux = 1 / l, uz = tz / l;
    box(G, x, zc, ux, uz, 0.8, (s - n) / 2 - 0.3, top - 1.2 - terrainH(x, zc), top - terrainH(x, zc), CON);
    for (const u of [0.18, 0.5, 0.82]) { const z = n + (s - n) * u, g = terrainH(x, z); lmLathe(G, x, z, 0, [[0.75, -0.3], [0.65, 0.3], [0.6, top - 1.2 - g]], 14, sh(CON, 0.95)); COL.add(x - 0.6, z, x + 0.6, z, 0.6, 0); } }
  // ---- the west abutment: a wall closing the embankment towards the yard
  { const x = SM.xW, n = smN(x), s = smS(x);
    polyA(G, [[x, -0.3, n - 2], W3(x, n - 2, H(x) - 0.5), W3(x, s + 2, H(x) - 0.5), [x, -0.3, s + 2]], CON, 1, 0, 0);
    COL.add(x, n - 2, x, s + 2, 0.4, 0); }
}

export { SM, lmSmilsu, smBridge, smComp, smNoTree, smOnLine, smPatch };

import { ROAD_W } from './road-widths.mjs';
import { CURVE_CAPS } from './road-curve-caps.mjs';

/* ---------- the bends of the streets ----------
   OSM draws a street as straight pieces between nodes, 20–60 m apart in the lanes of the private houses, and the ribbon,
   the kerbs and the sidewalks turned at every node in one corner. Here each line runs through its nodes in a curve: a
   point of it is the mean of the old line over a metres to either side, so a lone corner becomes a parabola that leaves
   the straight a metres before the corner, and a row of nodes a few metres apart one even bend, however the nodes lie. A
   straight piece stays exactly where it was.
   - a (REACH) goes by the class and shrinks until the line leaves its old corner by CAP at most. A sharp corner may
     leave it by up to DEV, as far as the inner kerb needs for a bend of its own (the half width of the street + ROOM);
     a street too short for that (cls 0–3) keeps the corner. road-curve-caps.mjs holds a down where the inner sidewalk
     would come up against a house, a wall or a fence (tools/road-curves.mjs finds these places in the built city).
   - ways that carry on from each other at a shared node (OSM splits a street where its name, surface or class changes, and
     at most of its junctions) are rounded as one line and cut apart again across the curve (l.tan: the way it runs at the
     cut, for the mitre of jointEnds in streets.js).
   - a node the lines share stays one node: it moves with the main street, and the other lines are drawn after it, the
     shift fading out over EASE metres. The network of the buses (src/transit/route-match.js) hangs on that.
   - left as they were (or nearly): bridges, roundabouts, the lines with a drawing of their own (fixed) and the places whose ground,
     walls or barriers follow the old axis (still(x, z, class): how far a line may leave its corner by there, 0 where not at
     all); a line ending there still ends at the same point.
   Pure: no page, so that tools can run it. lines: [{ cls, name, pts (flat x, z), bridge, ring }], changed in place;
   a generator, so that the page can pause on the way. */
const REACH = [26, 24, 20, 16, 9, 9, 4, 9], CAP = [0.8, 0.8, 1, 1.2, 1.1, 0.9, 0.4, 0.9], DEV = [1.6, 1.6, 2, 2.4, 1.8, 1.5, 0.6, 1.2];
const ROOM = 1.5, ROOM_MIN = 0.55, EASE = 12, GROW = 0.3, TOP = 7;   // TOP: the last class rounded (0–4 the streets and service roads, 5 squares, 6 footways, 7 tracks)
const FLAT = [0.02, 0.02, 0.02, 0.02, 0.025, 0.025, 0.05, 0.05];   // m: how far the pieces of the curve may cut it
const FINE = [0.1, 0.17];   // how far one piece of the curve may turn from the next: 6° on a street or in a yard, 10° on a path (a tight bend was a row of facets)
const key = (x, z) => Math.round(x * 10) * 1048576 + Math.round(z * 10);
const CAPS = new Map(); for (let i = 0; i < CURVE_CAPS.length; i += 3) CAPS.set(key(CURVE_CAPS[i] / 10, CURVE_CAPS[i + 1] / 10), CURVE_CAPS[i + 2] / 10);

// the half width of the carriageway of a class with its tags
const halfOf = (cls, t) => t && t.lanes >= 4 ? 6.5 : t && t.hw ? t.hw : cls <= 4 ? ROAD_W[cls] / 2 : cls === 5 ? 3 : cls === 7 ? 1.4 : 1;

function* roundRoads(lines, { tagsOf = () => null, keepTags = () => {}, still = () => Infinity, caps = CAPS, report = null } = {}) {
  const N = lines.length, on = new Uint8Array(N), half = new Float32Array(N);   // on: 1 rounded, 2 kept as it is, its nodes too
  for (let li = 0; li < N; li++) {
    const l = lines[li], p = l.pts; if (l.cls > TOP && l.cls !== 15 || p.length < 4) continue;
    const t = l.cls <= 3 && !l.ring ? tagsOf(p) : null;
    on[li] = l.cls > TOP || l.bridge || l.ring || t && (t.apron || t.smRamp || t.paved || t.walk) ? 2 : 1;
    half[li] = halfOf(l.cls, t);
  }
  // the nodes: per place the lines through it, [line, point …]
  const nodes = new Map();
  for (let li = 0; li < N; li++) if (on[li]) { const p = lines[li].pts; for (let i = 0; i < p.length; i += 2) { const k = key(p[i], p[i + 1]), a = nodes.get(k); if (a) a.push(li, i); else nodes.set(k, [li, i]); } }
  // where a shared node lies now, and how strong the claim of the line that put it there is (the main street, then the sharper bend)
  const moved = new Map();
  for (let li = 0; li < N; li++) if (on[li] === 2) { const p = lines[li].pts; for (let i = 0; i < p.length; i += 2) moved.set(key(p[i], p[i + 1]), [p[i], p[i + 1], -1]); }

  // the ways that carry on from each other: link[2 li + end] = 2 lj + end of the other
  const link = new Int32Array(2 * N).fill(-1);
  const away = (li, end) => { const p = lines[li].pts, n = p.length, a = end ? n - 2 : 0, b = end ? n - 4 : 2, x = p[b] - p[a], z = p[b + 1] - p[a + 1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  for (const at of nodes.values()) {
    if (at.length < 4) continue; const ends = []; let roads = 0;
    for (let k = 0; k < at.length; k += 2) { const li = at[k], i = at[k + 1], n = lines[li].pts.length, c = lines[li].cls; if (c <= 5) roads++;
      if (on[li] === 1 && (i === 0 || i === n - 2) && key(lines[li].pts[0], lines[li].pts[1]) !== key(lines[li].pts[n - 2], lines[li].pts[n - 1])) ends.push([li, i ? 1 : 0]); }
    if (ends.length < 2) continue; let best = null;
    for (let a = 0; a < ends.length; a++) for (let b = a + 1; b < ends.length; b++) {
      const A = lines[ends[a][0]], B = lines[ends[b][0]]; if (ends[a][0] === ends[b][0] || (A.cls <= 5) !== (B.cls <= 5)) continue;
      const same = A.cls === B.cls && A.name === B.name, u = away(...ends[a]), v = away(...ends[b]), cs = -(u[0] * v[0] + u[1] * v[1]);
      const alone = A.cls <= 5 ? roads === 2 : at.length === 4;   // no other way there: they are one street, however it turns
      if (cs < (alone ? -0.2 : same ? 0.5 : 0.8)) continue;
      // three pieces of one street at a node: a carriageway splitting in two (forkOf in streets.js), not a bend
      if (same && A.name >= 0 && A.cls <= 3 && ends.filter(e => lines[e[0]].cls === A.cls && lines[e[0]].name === A.name).length > 2) { best = null; a = b = ends.length; break; }
      const s = cs + (same ? 2 : 0) - 0.1 * Math.min(A.cls, B.cls); if (!best || s > best.s) best = { s, a: ends[a], b: ends[b] };
    }
    if (best) { const a = 2 * best.a[0] + best.a[1], b = 2 * best.b[0] + best.b[1]; link[a] = b; link[b] = a; }
  }
  const chains = [], used = new Uint8Array(N);
  for (let li = 0; li < N; li++) {
    if (on[li] !== 1 || used[li]) continue;
    let e = 2 * li; for (let k = 0; k < N && link[e] >= 0; k++) { e = link[e] ^ 1; if (e >> 1 === li) break; }   // back to the first of them
    const ch = []; let n = 0;
    for (; e >= 0 && !used[e >> 1]; e = link[e ^ 1]) { const lj = e >> 1, p = lines[lj].pts; used[lj] = 1; ch.push([lj, e & 1]); n += p.length >> 1; }
    chains.push({ ch, n, lay: null });
  }
  // first the bends of every line, which place the nodes, then the lines through them
  let all = 0; for (const c of chains) all += c.n;
  const pool = new Float64Array(7 * all); let from = 0;
  for (let i = 0; i < chains.length; i++) { if (i % 100 === 0) yield; const c = chains[i]; c.lay = bendChain(c.ch, lines, nodes, moved, half, caps, still, keepTags, report, k => pool.subarray(from, from += k)); }
  for (let i = 0; i < chains.length; i++) { if (i % 50 === 0) yield; chains[i].lay?.(); }
}

function bendChain(ch, lines, nodes, moved, half, caps, still, keepTags, report, room) {
  // the chain as one line: its points, the class and the half width by the point, the points where one way ends
  const X = [], Z = [], CL = [], HW = [], KERB = [], cut = [0];   // KERB: a street with kerbs, or the end of one
  for (const [li, rev] of ch) { const l = lines[li], p = l.pts, n = p.length >> 1;
    for (let k = 0; k < n; k++) { const i = rev ? n - 1 - k : k;
      if (k === 0 && X.length) { const j = X.length - 1; CL[j] = Math.max(CL[j], l.cls); HW[j] = Math.max(HW[j], half[li]); KERB[j] ||= l.cls <= 3; continue; }
      X.push(p[2 * i]); Z.push(p[2 * i + 1]); CL.push(l.cls); HW.push(half[li]); KERB.push(l.cls <= 3); }
    cut.push(X.length - 1); }
  const n = X.length, S = room(n), DX = room(n), DZ = room(n), IX = room(n), IZ = room(n), A = room(n), T = room(n);
  for (let i = 1; i < n; i++) { const dx = X[i] - X[i - 1], dz = Z[i] - Z[i - 1], L = Math.hypot(dx, dz); S[i] = S[i - 1] + L; DX[i - 1] = L ? dx / L : 0; DZ[i - 1] = L ? dz / L : 0; }
  const L = S[n - 1]; if (L < 1) return null;
  // the integral of the line from its start: IX[i] at the point i, in between by the parts of a piece
  for (let i = 1; i < n; i++) { const d = S[i] - S[i - 1]; IX[i] = IX[i - 1] + (X[i] + X[i - 1]) / 2 * d; IZ[i] = IZ[i - 1] + (Z[i] + Z[i - 1]) / 2 * d; }
  const seg = s => { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } return lo; };
  // past an end the line goes on as its own picture turned about the end, so the curve starts and ends where the line does
  const Q = [0, 0], I = [0, 0], V = [0, 0];
  const pt = s => { if (s < 0) { pt(-s); Q[0] = 2 * X[0] - Q[0]; Q[1] = 2 * Z[0] - Q[1]; } else if (s > L) { pt(2 * L - s); Q[0] = 2 * X[n - 1] - Q[0]; Q[1] = 2 * Z[n - 1] - Q[1]; } else { const i = seg(s), t = s - S[i]; Q[0] = X[i] + DX[i] * t; Q[1] = Z[i] + DZ[i] * t; } return Q; };
  const int = s => { if (s < 0) { int(-s); I[0] += 2 * X[0] * s; I[1] += 2 * Z[0] * s; }
    else if (s > L) { int(2 * L - s); const u = s - L; I[0] += 2 * X[n - 1] * u; I[1] += 2 * Z[n - 1] * u; }
    else { const i = seg(s), t = s - S[i]; I[0] = IX[i] + (X[i] + DX[i] * t / 2) * t; I[1] = IZ[i] + (Z[i] + DZ[i] * t / 2) * t; } return I; };
  const mean = (s, a) => { if (a < 0.05) { pt(s); V[0] = Q[0]; V[1] = Q[1]; return V; } int(s + a); const x = I[0], z = I[1]; int(s - a); V[0] = (x - I[0]) / (2 * a); V[1] = (z - I[1]) / (2 * a); return V; };
  const dir = s => { const f = s < 0 ? -s : s > L ? 2 * L - s : s, i = Math.min(n - 2, seg(Math.max(0, Math.min(L, f)))); return [DX[i], DZ[i]]; };
  // the radius of the bend at s for the reach a
  const radius = (s, a) => { const u = dir(s - a), v = dir(s + a), t = Math.hypot(v[0] - u[0], v[1] - u[1]); if (t < 1e-6) return 1e9; pt(s + a); const x = Q[0], z = Q[1]; pt(s - a); const w = Math.hypot(x - Q[0], z - Q[1]) / (2 * a); return 2 * a * w * w / t; };

  // the reach at every point
  let bent = false;
  for (let i = 1; i < n - 1; i++) T[i] = Math.abs(Math.atan2(DX[i - 1] * DZ[i] - DZ[i - 1] * DX[i], DX[i - 1] * DX[i] + DZ[i - 1] * DZ[i]));
  for (let i = 0; i < n; i++) {
    const c = CL[i], cap = caps.get(key(X[i], Z[i])); let a = Math.min(REACH[c], cap ?? 99, L);
    const near = still(X[i], Z[i], c); if (near === 0) a = 0;   // how far the line may leave its corner by here
    if (a > 0 && T[i] > 0.035) {
      const off = b => { mean(S[i], b); return Math.hypot(V[0] - X[i], V[1] - Z[i]); };
      const top = a, need = HW[i] + ROOM, far = Math.min(CAP[c], near); let b = a; while (b > 0.3 && off(b) > far) b *= 0.88;
      if (near > CAP[c] && radius(S[i], b) < need) while (b < top && radius(S[i], b) < need && off(b * 1.06) < DEV[c]) b = Math.min(top, b * 1.06);
      a = b; if (KERB[i] && radius(S[i], a) < HW[i] + ROOM_MIN) a = 0;
      if (a > 0) bent = true;
    }
    A[i] = a;
  }
  const reach = s => { let a = 1e9; const i0 = seg(s);
    for (let i = i0; i >= 0; i--) { const d = s - S[i]; if (GROW * (d - A[i]) > a || d > 140) break; a = Math.min(a, A[i] + GROW * Math.max(0, d - A[i])); }
    for (let i = i0 + 1; i < n; i++) { const d = S[i] - s; if (GROW * (d - A[i]) > a || d > 140) break; a = Math.min(a, A[i] + GROW * Math.max(0, d - A[i])); }
    return a; };
  const soft = s => { const a = reach(s); return a < 0.05 ? 0 : Math.min(1.5 * a, (2 * a + reach(s - 2) + reach(s + 2)) / 4); };   // no step in how the reach changes
  // a neighbour's shorter reach may leave a kerb no room to turn, at a corner or between two of them: both stay corners
  if (bent) for (let pass = 0; pass < 6; pass++) { let bad = false;
    const tight = (s, w) => { const a = soft(s); return a > 0 && radius(s, a) < w + ROOM_MIN; };
    for (let i = 1; i < n - 1; i++) { if (!KERB[i] || !A[i] || T[i] < 0.05) continue;
      if (tight(S[i], HW[i])) { A[i] = 0; bad = true; }
      else for (let k = i + 1; k < n - 1 && S[k] - S[i] < A[i] + A[k]; k++) if (T[k] >= 0.05 && tight((S[i] + S[k]) / 2, HW[i])) { A[i] = A[k] = 0; bad = true; break; } }
    if (!bad) break; }

  const shared = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const k = key(X[i], Z[i]); if (nodes.get(k).length < 3) continue; shared[i] = 1;
    if (i === 0 || i === n - 1) continue; const c = CL[i] * 10 - T[i], m = moved.get(k); if (m && m[2] <= c) continue;
    if (bent) mean(S[i], soft(S[i])); moved.set(k, bent ? [Math.fround(V[0]), Math.fround(V[1]), c] : [X[i], Z[i], c]); }

  return () => {
  // the nodes held where another line has put them
  const pins = [];
  for (let i = 0; i < n; i++) { const m = shared[i] && moved.get(key(X[i], Z[i])); if (!m) continue; const c = bent ? mean(S[i], soft(S[i])) : [X[i], Z[i]], ox = m[0] - c[0], oz = m[1] - c[1]; pins.push({ s: S[i], ox, oz, on: Math.hypot(ox, oz) > 0.004 }); }
  const shift = pins.some(p => p.on); if (!bent && !shift) return;
  const ss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  const at = s => {   // the point of the curve
    if (bent) mean(s, soft(s)); else { pt(s); V[0] = Q[0]; V[1] = Q[1]; }
    let x = V[0], z = V[1];
    if (shift) { let a = null, b = null; for (const p of pins) { if (p.s <= s) a = p; else { b = p; break; } }
      const D = a && b ? b.s - a.s : 1e9, w = D < 2 * EASE ? D : EASE;
      if (a) { const t = 1 - ss((s - a.s) / w); x += a.ox * t; z += a.oz * t; }
      if (b) { const t = 1 - ss((b.s - s) / w); x += b.ox * t; z += b.oz * t; } }
    return [x, z]; };

  // the points: close together where the line bends or shifts, then only as many as the curve needs. AT: where along the
  // line, ID: the node there that has to stay a point (the end of a way, a node other lines share), or -1
  const AT = [], ends = new Set(cut), step = CL[0] > 5 ? 3 : 5, fine = FINE[Math.min(...CL) > 5 ? 1 : 0]; let far = -1;
  const span = (a, b, d) => { a = Math.max(0, a, far); b = Math.min(L, b); if (b <= a) return; const m = Math.ceil((b - a) / d); for (let k = 0; k <= m; k++) AT.push(a + (b - a) * k / m); far = b; };
  for (let i = 1; i < n - 1; i++) { if (T[i] < 0.004) continue; const a = soft(S[i]); if (a < 0.05) AT.push(S[i]); else span(S[i] - 1.6 * a - 1, S[i] + 1.6 * a + 1, Math.max(0.3, Math.min(1.4, a / step, 2 * a * fine / T[i]))); }
  if (shift) { far = -1; for (const p of pins) if (p.on) span(p.s - EASE, p.s + EASE, 1.5); }
  AT.sort((u, v) => u - v);
  const P = [], SS = [], ID = [], CLOSE = 0.3;
  for (let i = 0, k = 0; i < n || k < AT.length;) {
    if (i < n && !(shared[i] || ends.has(i))) { i++; continue; }
    const node = i < n && (k >= AT.length || S[i] <= AT[k] + CLOSE), s = node ? S[i] : AT[k], last = SS.length - 1;
    if (node) { if (last >= 0 && s - SS[last] < CLOSE && ID[last] < 0) { SS.pop(); P.pop(); ID.pop(); } while (k < AT.length && AT[k] < s + CLOSE) k++; SS.push(s); ID.push(i++); P.push(at(s)); }
    else { k++; if (last >= 0 && s - SS[last] < 0.02) continue; SS.push(s); ID.push(-1); P.push(at(s)); }
  }
  const m = P.length, keep = new Uint8Array(m), tol = FLAT[Math.min(...CL)];
  { const st = []; let a = 0; for (let k = 0; k < m; k++) if (ID[k] >= 0) { keep[k] = 1; if (k > a) st.push(a, k); a = k; }
    while (st.length) { const e = st.pop(), b = st.pop(); if (e - b < 2) continue; const [ax, az] = P[b], dx = P[e][0] - ax, dz = P[e][1] - az, l = Math.hypot(dx, dz) || 1e-9; let w = Math.min(tol, fine / 8 * l) * l, q = -1;
      for (let k = b + 1; k < e; k++) { const d = Math.abs((P[k][0] - ax) * dz - (P[k][1] - az) * dx); if (d > w) { w = d; q = k; } }
      if (q > 0) { keep[q] = 1; st.push(b, q, q, e); } } }
  // back into the ways, each node where the curve has it
  const put = i => { const m = shared[i] && moved.get(key(X[i], Z[i])); return m ? [m[0], m[1]] : i === 0 || i === n - 1 ? [X[i], Z[i]] : at(S[i]); };
  const tan = s => { const u = at(Math.max(0, s - 0.15)), v = at(Math.min(L, s + 0.15)), l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]; };
  ch.forEach(([li, rev], c) => {
    const l = lines[li], a = S[cut[c]], b = S[cut[c + 1]], o = [];
    for (let k = 0; k < m; k++) if (keep[k] && SS[k] >= a - 1e-9 && SS[k] <= b + 1e-9) { o.push(ID[k] < 0 ? P[k] : put(ID[k])); }
    if (o.length < 2) return;
    const old = l.pts, t0 = c > 0 ? tan(a) : null, t1 = c < ch.length - 1 ? tan(b) : null; if (rev) o.reverse();
    l.raw = old; l.pts = Float32Array.from(o.flat()); keepTags(l.pts, old);
    if (t0 || t1) l.tan = rev ? [t1 && [-t1[0], -t1[1]], t0 && [-t0[0], -t0[1]]] : [t0, t1];
  });
  if (report) for (let i = 1; i < n - 1; i++) if (T[i] > 0.035) { const a = A[i] > 0 ? soft(S[i]) : 0, q = at(S[i]); report.push({ x: X[i], z: Z[i], cls: CL[i], turn: T[i] * 57.3, a, off: Math.hypot(q[0] - X[i], q[1] - Z[i]), r: a > 0.1 ? radius(S[i], a) : 0, ch: ch[0][0] }); }
  };
}

export { REACH, halfOf, roundRoads };

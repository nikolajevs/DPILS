/* The diesel train of the Rīga – Daugavpils line, DR1A(M) of the Riga works in the colours of Pasažieru vilciens: the motor
   car with its cab and the engine under the hump of its roof (at both ends of the train, the last one turned round) and the
   car between them. Photos: Wikimedia Commons (Daugavpils, Zilupe, Jugla). The heads of the rails at y = 0. */
import { Body, grow, rect } from './body.mjs';
import { KIND } from './mesh.mjs';
import { LOOK as L, bogie, hood, mirror, person, portal, wiper } from './parts.mjs';

const slot = (s, c, r = 0.35) => ({ s, c, r }), FLAT = { cl: 0.05, p: 60, back: 0 }, H = 12.25, F = 1.32;
const Y = slot(1, '#f1c40c'), N = slot(2, '#1e2147'), O = slot(3, '#f0561d'), G = slot(4, '#b9bec1', 0.4), W = { c: '#e9ebea', r: 0.35 }, DOOR = { c: '#343a52', r: 0.45 };
const PROF = [[1.46, 1.0], [1.53, 1.08], [1.56, 1.3], [1.56, 1.78], [1.56, 2.4], [1.555, 3.3], [1.54, 3.5], [1.46, 3.72], [1.28, 3.98], [1.0, 4.17], [0.6, 4.28], [0, 4.32]];
function car(far, { cab, doors, wins, engine = null }) {
  const B = new Body({ L: H, wall: 3.52, segs: 14, prof: PROF, rear: FLAT,
    front: cab ? { cl: 1.15, p: [[1, 3.4], [1.8, 3.6], [3.4, 3.6], [3.9, 3], [4.3, 2.4]], back: [[1.0, 0.34], [1.24, 0.2], [1.3, 0.12], [1.78, 0.06], [2.5, 0], [2.68, 0.03], [3.38, 0.36], [3.46, 0.34], [3.52, 0.22], [3.8, 0.2], [3.98, 0.3], [4.17, 0.6], [4.7, 1.0], [5.6, 1.1]] } : FLAT }, far), S = B.S, M = B.M, band = (a, b) => S.sheet(rect(S.u0, S.u1, a ? S.hy(a) : S.h0, b ? S.hy(b) : S.h1));
  B.add(band(), N); B.add(band(1.75), W); B.add(band(1.95), Y); B.add(band(3.36), W); B.add(band(3.42), G);
  if (!far) { for (const y of [2.12, 2.24, 3.1, 3.22]) B.add(S.sheet(rect(S.R.zc, S.F.zc, S.hy(y), S.hy(y) + 0.012)), { c: '#b8950c', r: 0.5 }, { fine: 1 }); for (let i = 0; i < 9; i++) B.add(S.sheet(rect(S.R.zc, S.F.zc, S.hy(3.5) + i * 0.17, S.hy(3.5) + i * 0.17 + 0.022)), { c: '#8c9194', r: 0.5 }, { fine: 1 }); }
  if (cab) {
    B.add(S.face([[0, 1.0], [1.7, 1.0], [1.7, 1.24], [0, 1.24]]), O); B.add(S.face([[0, 1.95], [1.7, 1.95], [1.7, 4.02], [1.0, 4.14], [0, 4.2]]), Y); B.add(S.sheet(rect(11.05, S.F.zc, S.hy(1.95), S.hy(3.5))), Y); B.add(S.side([[11.0, 3.5], [11.35, 3.95, 0.15], [12.2, 3.9], [12.2, 2.0], [11.0, 2.0]]), Y);
    B.add(S.face([[0, 2.42], [1.22, 2.42], [1.22, 2.54], [0, 2.54]]), O); B.add(S.face([[0, 2.02], [1.22, 2.02], [1.22, 2.14], [0, 2.14]]), O); B.add(S.face([[0, 1.36], [0.72, 1.36], [0.72, 1.62], [0, 1.62]]), O);
    // the two windscreens, the square window of the side, the lamps
    B.pane(S.face([[0.09, 2.72, 0.08], [1.16, 2.72, 0.1], [1.12, 3.36, 0.1], [0.09, 3.38, 0.08]]), '', { edge: 0.05, look: L.rubber }); B.pane(S.side(rect(11.12, 11.68, 2.62, 3.32, 0.05)), '', { edge: 0.045, look: L.rubber });
    B.add(S.face([[0, 3.6], [0.2, 3.6, 0.03], [0.2, 3.98, 0.03], [0, 3.98]]), L.matt, far ? {} : { off: 0.05, rim: Y }); B.add(S.face([[0, 3.64], [0.15, 3.64], [0.15, 3.94], [0, 3.94]]), L.head, far ? {} : { off: 0.055 });
    B.lamp(1.02, 1.5, 0.09, L.head, { ring: L.chrome }).lamp(0.98, 3.76, 0.06, L.tail, { ring: L.matt }); B.tag(L.decal, 8, 0, 2.28, 0.36, 0.09).tag(L.decal, 13, 0, 1.86, 0.36, 0.09);
    B.tag({ ...L.led, c: '#ff3b1c' }, 0, 0.62, 3.26, 0.4, 0.06, { o: -0.05 }).tag({ ...L.led, c: '#ff3b1c' }, 0, -0.62, 3.26, 0.4, 0.06, { o: -0.05 });
    // the plough under the coupler
    const P = (x, y, z) => [x, y, z], q = [[0, 1.02, 12.28], [1.32, 1.02, 11.7], [1.0, 0.22, 12.05], [0, 0.2, 12.5]], r = [[0, 0.3, 12.46], [1.03, 0.32, 12.02], [1.0, 0.2, 12.06], [0, 0.18, 12.5]];
    for (const s of [-1, 1]) for (const [k, look, o] of [[q, W, 0], [r, { c: '#b7343c', r: 0.5 }, 0.006]]) { const p = k.map(([x, y, z]) => P(s * x, y, z + o)); M.flat(s > 0 ? [p[1], p[0], p[3], p[2]] : [p[0], p[1], p[2], p[3]], look); M.flat((s > 0 ? [p[1], p[0], p[3], p[2]] : [p[0], p[1], p[2], p[3]]).reverse().map(v => [v[0], v[1], v[2] - 0.02 - o]), L.under); }
    M.box(L.matt, [0, 1.05, 12.4], [0.36, 0.34, 0.5], 0.04); if (!far) { M.box(L.matt, [0, 1.05, 12.68], [0.26, 0.3, 0.1], 0.03); for (const [x, c] of [[-0.42, '#1f1f1f'], [0.42, '#1f1f1f'], [0.62, '#a3141b'], [-0.62, '#2a62b0']]) { M.tube({ c: '#191919', r: 0.8 }, [[x, 0.96, 12.25], [x * 1.05, 0.7, 12.52], [x * 0.8, 0.5, 12.5]], 0.028, 6, { soft: 3 }); M.box({ c, r: 0.5 }, [x, 0.98, 12.3], [0.09, 0.07, 0.1], 0.01); } for (const s of [-1, 1]) { mirror(M, [[s * 1.5, 3.1, 11.75], [s * 1.68, 3.12, 11.86]], [0.14, 0.3, 0.07], L.black, 0.018); wiper(M, S, [s * 0.62, 3.42], [s * 0.4, 3.05], [[s * 0.52, 3.3], [s * 0.3, 2.86]]); } }
  } else B.add(S.sheet(rect(S.F.zc + 0.001, S.u1 + 1, S.h0, S.h1)), null);
  B.add(S.sheet(rect(S.u0 - 1, S.R.zc - 0.001, S.h0, S.h1)), null);
  // the doors on both sides (they stay shut: the platforms are on either), the windows two and two
  for (const [a, b] of doors) { const D = S.side(rect(a, b, 1.02, 3.3)); B.add(grow(D, 0.03, false), L.rubber); B.add(D, DOOR, far ? {} : { off: -0.05, rim: L.rubber }); if (!far) B.add(S.lineS([[(a + b) / 2, 1.04], [(a + b) / 2, 3.28]], 0.02), L.rubber, { off: -0.048 }); if (b - a > 0.9) for (const c of [(3 * a + b) / 4, (a + 3 * b) / 4]) B.add(S.side(rect(c - 0.13, c + 0.13, 2.3, 3.0, 0.05)), L.black, far ? {} : { off: -0.045 }); if (!far) for (const s of [-1, 1]) for (const [y, x] of [[0.42, 1.42], [0.72, 1.47]]) M.box(L.iron, [s * x, y, (a + b) / 2], [0.26, 0.03, b - a]); }
  for (const [a, b] of wins) { B.pane(S.side(rect(a, b, 2.28, 3.02, 0.06)), '', { edge: 0.035, look: L.rubber }); if (!far && b - a > 0.6) B.add(S.lineS([[a + 0.05, 2.78], [b - 0.05, 2.78]], 0.02), L.steel, { fine: 1 }); }
  B.skin(F, 3.5, { from: -H + 0.05, to: cab ? 11.4 : H - 0.05 });
  // under the floor: the frame, the tanks, the bogies
  for (const z of [8.6, -8.6]) bogie(M, z, { r: 0.475, wb: 2.4, x: 0.95, seg: far ? 9 : 22, low: far }); M.box(L.under, [0, 0.95, cab ? -0.4 : 0], [2.7, 0.3, cab ? 23.4 : 24.2]); for (const [z, l, w, y] of [[2.8, 3.4, 2.5, 0.62], [-1.6, 3.6, 2.6, 0.6], [5.6, 1.2, 2.3, 0.62]]) M.box({ c: '#2a2723', r: 0.9 }, [0, y, z], [w, 0.6, l], far ? 0 : 0.04);
  if (engine) {   // the hump over the engine, its grilles and the pipes on it
    hood(M, G, [[11.0, 4.0, 4.34, 1.2, 0.5], [9.8, 3.9, 4.72, 1.38, 0.72], [8.2, 3.86, 4.86, 1.42, 0.78], [5.6, 3.86, 4.84, 1.42, 0.78], [3.8, 3.92, 4.62, 1.34, 0.7], [2.2, 4.1, 4.36, 1.05, 0.5]], far); if (!far) { M.box({ c: '#6f7477', r: 0.6 }, [0, 4.92, 8.9], [1.3, 0.12, 1.5], 0.03); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) M.box(L.matt, [s * 1.2, 4.42, 6.1 + i * 0.42], [0.32, 0.34, 0.3], 0.02); for (const z of [5.0, 3.3]) M.box(L.under, [0.3, 4.86 - (5 - z) * 0.18, z], [0.34, 0.24, 0.4], 0.03); M.tube(G, [[0.7, 4.9, 8], [0.72, 4.96, 5], [0.7, 4.6, 2.8]], 0.03, 5, { soft: 3 }); }
  } else if (!far) for (const z of [-8, -4, 0, 4, 8]) M.box({ c: '#8f9497', r: 0.6 }, [0, 4.33, z], [0.5, 0.1, 0.7], 0.02);
  // the gangway to the next car
  for (const e of cab ? [-1] : [-1, 1]) { if (far) M.box(L.under, [0, 2.4, e * (H + 0.15)], [1.5, 2.4, 0.36]); else { portal(M, PROF, e * H, 1.05, 0.55); M.flat([[-1.45, 1.05, e * (H - 0.002)], [1.45, 1.05, e * (H - 0.002)], [1.45, 4.0, e * (H - 0.002)], [-1.45, 4.0, e * (H - 0.002)]], L.matt); M.flat([[-1.45, 1.05, e * (H - 0.004)], [-1.45, 4.0, e * (H - 0.004)], [1.45, 4.0, e * (H - 0.004)], [1.45, 1.05, e * (H - 0.004)]], L.matt); for (let i = 0; i < 4; i++) M.box({ c: '#26282a', r: 0.95 }, [0, 2.4, e * (H + 0.04 + i * 0.075)], [1.5 - (i % 2) * 0.1, 2.5 - (i % 2) * 0.1, 0.05]); } M.box(L.iron, [0, 1.0, e * (H + 0.2)], [0.24, 0.24, 0.5]); }
  if (far) return B;
  const z1 = cab ? 3.0 : H - 1.6, z0 = -H + 1.6, seatZ = []; B.saloon(-H + 0.1, cab ? 3.0 : H - 0.1, F, 3.5, { floor: { c: '#6a5f52', r: 0.85, k: KIND.inside }, loops: false });
  for (let z = z1 - 0.7; z > z0 + 0.5; z -= 1.62) seatZ.push([z, Math.PI], [z - 0.85, 0]); B.seats(seatZ.map(([z, r]) => [z, r, 1.22, 0.76, -0.76, -1.22]), F, { cloth: '#2f5d8f', shell: '#5b6770', plain: true });
  if (cab) {
    M.box(L.wall, [0, 2.4, 3.05], [3.0, 2.2, 0.05]); M.box(L.dark, [0, 2.2, 6.4], [1.7, 1.7, 5.4], 0.05); M.box(L.wall, [0, 2.4, 9.95], [3.0, 2.2, 0.05]); M.flat([[-1.48, F, 9.95], [-1.48, F, 11.6], [1.48, F, 11.6], [1.48, F, 9.95]], L.dark);
    M.box(L.dash, [0, 2.45, 11.45], [2.5, 0.35, 0.6], 0.05); for (const x of [-0.65, 0.65]) { M.box(L.dark, [x, 1.8, 10.65], [0.45, 0.1, 0.45], 0.03); M.box(L.dark, [x, 2.15, 10.45], [0.45, 0.65, 0.1], 0.03); person(M, x, F, 10.7, 0, 0, { h: 0.55, driver: true, vest: '#23395c' }); } M.flat([[-1.4, 3.5, 9.95], [1.4, 3.5, 9.95], [1.3, 3.5, 11.4], [-1.3, 3.5, 11.4]], L.dark);
  }
  return B;
}
const pairs = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * (i + 0.5) / n).flatMap(c => [[c - 0.78, c - 0.03], [c + 0.03, c + 0.78]]);
export const dr1m = far => car(far, { cab: true, engine: true, doors: [[10.0, 10.62], [2.5, 3.7], [-11.6, -10.4]], wins: [[8.55, 8.85], [6.55, 6.85], [5.0, 5.3], [4.35, 4.65], ...pairs(-10.1, 2.2, 7)] });
export const dr1t = far => car(far, { doors: [[10.4, 11.6], [-11.6, -10.4]], wins: pairs(-10.1, 10.1, 11) });

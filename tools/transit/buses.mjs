/* The buses of Daugavpils: Scania Citywide of 12 m and the articulated one of 18 m (on gas and on batteries, 2022–2023,
   the reports of Daugavpils satiksme), and a coach of the regional lines. The road at y = 0. */
import { Body, rect, union } from './body.mjs';
import { KIND } from './mesh.mjs';
import { LOOK as L, bellows, hood, mirror, portal, unit, wheel, wiper } from './parts.mjs';

const slot = (s, c, r = 0.28) => ({ s, c, r }), OPEN = { cl: 0.03, p: 60, back: 0 };
const row = (a, b, n) => Array.from({ length: n }, (_, i) => [a + (b - a) * i / n + 0.02, a + (b - a) * (i + 1) / n - 0.02]);
// the arch over a wheel on the side: a half circle of the radius r round the axle at the height y, open below
const round = (S, z, r, y, n = 12) => S.side([[z + r, -1], ...Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [z + r * Math.cos(a), y + r * Math.sin(a)]; }), [z - r, -1]]);
function wheels(B, axles, { r = 0.48, x = 1.235 } = {}) { for (const [z, kind] of axles) for (const s of [-1, 1]) B.far ? wheel(B.M, s, z, { r, x, seg: 10, holes: 0, steer: kind === 'steer', deep: kind !== 'steer' }) : wheel(B.M, s, z, { r, x, seg: 26, steer: kind === 'steer', deep: kind !== 'steer' }); }

/* ---- Scania Citywide: black all round, the coloured skirt that climbs over the wheels, the coloured roof with the long
   cover of the gas bottles; a section that ends in a joint is open there */
const PROF = [[1.19, 0.28], [1.25, 0.34], [1.275, 0.5], [1.275, 0.84], [1.275, 1.2], [1.27, 1.8], [1.255, 2.5], [1.23, 2.78], [1.17, 2.92], [1.0, 3.0], [0.6, 3.03], [0, 3.04]];
function citywide(far, { H, cab = false, tail = false, axles, doors, win, cover, seats, stand }) {
  const T = slot(1, '#d9251b', 0.25), R = slot(2, '#d9251b', 0.25), K = { c: '#0f1113', r: 0.16 }, z1 = H, z0 = -H, F = 0.34;
  const B = new Body({ L: H, wall: 2.8, segs: 12, prof: PROF,
    front: cab ? { cl: 0.95, p: [[0.3, 4.6], [1.2, 4.6], [2.8, 4.4], [3.1, 3.4]], back: [[0.28, 0.1], [0.36, 0.02], [0.5, 0], [0.7, 0.01], [1.1, 0.04], [2.0, 0.13], [2.8, 0.26], [2.95, 0.36], [3.02, 0.55], [3.4, 0.8], [4.4, 0.95]] } : OPEN,
    rear: tail ? { cl: 0.4, p: [[0.3, 6], [3.1, 5]], back: [[0.28, 0.06], [0.4, 0], [2.6, 0.03], [2.9, 0.1], [3.02, 0.22], [4.4, 0.36]] } : OPEN }, far), S = B.S, M = B.M, band = (a, b) => S.sheet(rect(S.u0, S.u1, a ? S.hy(a) : S.h0, b ? S.hy(b) : S.h1));
  B.add(band(), K); B.add(band(0, 0.82), R); B.add(band(2.86), T);
  for (const [z] of axles) B.add(round(S, z, 0.7, 0.48), R); if (!far) for (const y of [1.14, 2.52]) B.add(S.sheet(rect(S.R.zc, S.F.zc, S.hy(y), S.hy(y) + 0.008)), L.matt, { fine: 1 });
  if (cab) {
    B.add(S.face([[0, 0.66], [0.62, 0.67], [0.74, 0.74], [1.3, 0.72], [1.3, 1.3], [0, 1.3]]), K); B.add(S.face([[0, 0.28], [1.22, 0.28], [1.2, 0.36, 0.03], [0.8, 0.36], [0.68, 0.42], [0, 0.42]]), L.matt); B.add(S.face([[0, 0.42], [0.66, 0.42], [0.56, 0.54], [0, 0.54]]), R);
    B.pane(S.face([[0, 1.16], [1.12, 1.18, 0.05], [1.12, 2.84, 0.08], [0, 2.86]]), '', { edge: 0.03, look: K }); if (far) B.add(S.face([[0, 2.45], [1.08, 2.45], [1.08, 2.82], [0, 2.84]]), K);
    // the lamps in their dark wedges
    B.add(S.face([[0.66, 0.74], [1.17, 0.71, 0.03], [1.19, 0.95, 0.04], [0.78, 0.92, 0.04]]), L.matt, far ? {} : { off: 0.006, rim: L.matt }); B.lamp(0.88, 0.82, 0.055, L.head, { ring: L.steel }).lamp(1.03, 0.82, 0.05, L.head, { ring: L.steel }); B.add(S.face([[0.74, 0.885], [1.15, 0.905], [1.15, 0.93], [0.76, 0.905]]), L.run); B.add(S.face([[1.1, 0.75], [1.165, 0.75], [1.165, 0.88], [1.1, 0.88]]), L.right);
    B.lamp(0.95, 0.5, 0.05, L.head, { ring: L.steel });
    B.tag(L.decal, 1, 0, 0.95, 0.27, 0.068).tag(L.decal, 3, -0.68, 1.06, 0.26, 0.065).tag(L.decal, 4, 0, 0.47, 0.26, 0.065).tag(L.number, 0, 0.62, 1.05, 0.13, 0.065);
    B.plate(L.decal, 2, z1 - 1.75, 2.68, 0.42, 0.105, 1).plate(L.decal, 2, z1 - 1.95, 2.68, 0.42, 0.105, -1);
    B.tag(L.white, 0, 0, 2.62, 0.86, 0.13, { o: -0.05 });
    // the driver's window, its frame
    B.pane(S.side([[z1 - 1.85, 1.0, 0.05], [z1 - 0.62, 1.0, 0.05], [z1 - 0.62, 2.38, 0.05], [z1 - 1.85, 2.38, 0.05]]), 'l', { edge: 0.02, look: K }); B.add(S.lineS([[z1 - 1.24, 1.02], [z1 - 1.24, 2.36]], 0.03), L.frame, { fine: 1 }, 'l');
    B.cab({ z0: z1 - 2.05, z1: z1 - 0.62, floor: 0.52, y1: 2.6, dash: [z1 - 0.72, 1.12, 0.5], seat: [0.62, z1 - 1.5], vest: '#23395c', open: true });
    if (!far) {
      mirror(M, [[-1.2, 2.62, z1 - 0.34], [-1.36, 2.82, z1 - 0.02], [-1.34, 2.78, z1 + 0.32], [-1.3, 2.42, z1 + 0.4]], [0.22, 0.42, 0.12], L.black, 0.055); mirror(M, [[1.25, 2.5, z1 - 0.62], [1.42, 2.52, z1 - 0.5], [1.46, 2.32, z1 - 0.46]], [0.2, 0.44, 0.14], L.black, 0.035);
      wiper(M, S, [-0.95, 1.14], [-0.3, 1.24], [[-0.82, 1.22], [0.0, 1.3]]); wiper(M, S, [0.3, 1.14], [0.92, 1.24], [[0.32, 1.22], [1.02, 1.32]]);
    } else for (const s of [-1, 1]) M.box(L.black, [s * 1.36, 2.25, z1 - (s < 0 ? -0.35 : 0.46)], [0.2, 0.5, 0.12]);
  }
  if (tail) {   // the engine behind its lid, the lamps up the corners, a window over it
    B.pane(S.back([[0, 1.7], [0.95, 1.7, 0.06], [0.93, 2.5, 0.08], [0, 2.52]]), '', { edge: 0.04, look: K }); if (!far) for (const y of [0.92, 1.0, 1.08, 1.16]) B.add(S.lineF([[0, y], [0.8, y]], 0.03, S.R), L.matt, { fine: 1 });
    B.add(S.back([[0, 0.3], [1.3, 0.3], [1.3, 0.82], [0, 0.82]]), R); for (const [y0, y1, k] of [[0.95, 1.12, L.tail], [1.13, 1.3, L.brake], [1.31, 1.44, L.right], [1.45, 1.55, { c: '#dfe3e5', r: 0.2 }]]) B.add(S.back([[1.04, y0], [1.16, y0], [1.16, y1], [1.04, y1]]), k); B.add(S.back([[1.05, 2.6], [1.15, 2.6], [1.15, 2.68], [1.05, 2.68]]), L.brake);
    B.tag(L.decal, 1, 0.55, 1.42, 0.22, 0.055, { back: true }).tag(L.decal, 4, 0, 0.62, 0.26, 0.065, { back: true }).tag(L.number, 0, -0.6, 1.42, 0.13, 0.065, { back: true }).tag(L.white, 2, 0.6, 2.34, 0.2, 0.1, { back: true, o: -0.05 });
  }
  for (const [a, b] of doors) B.door(a, b, F, 2.45, { leaves: 2, glass: [0.12, 0.08], r: 0.05, frame: K });
  for (const s of ['r', 'l']) for (const [a, b, y = 1.18] of win[s]) { B.pane(S.side(rect(a, b, y, 2.5, 0.03)), s, { edge: 0.012, look: K }); if (!far && b - a > 1.15) B.add(S.lineS([[a + 0.02, 2.1], [b - 0.02, 2.1]], 0.024), L.frame, { fine: 1 }, s); }
  for (const [z] of axles) B.add(round(S, z, 0.565, 0.48), far ? L.under : null);
  if (!cab) B.add(S.sheet(rect(S.F.zc + 0.001, S.u1 + 1, S.h0, S.h1)), null); if (!tail) B.add(S.sheet(rect(S.u0 - 1, S.R.zc - 0.001, S.h0, S.h1)), null);
  B.skin(F, 2.6, { from: tail ? -1e9 : z0 + 0.03, to: cab ? S.F.zc + 0.35 : z1 - 0.03 });
  wheels(B, axles); hood(M, T, cover, far);
  if (far) { M.box(L.under, [0, 0.42, 0], [1.9, 0.3, 2 * H - 0.5]); return B; }
  if (!cab) portal(M, PROF, z1, F); if (!tail) portal(M, PROF, z0, F);
  B.saloon(z0 + (tail ? 0.08 : 0), z1 - (cab ? 0.62 : 0), F, 2.6, { floor: { c: '#4a4d50', r: 0.85, k: KIND.inside } }); for (const [z] of axles) B.well(z, 1.3, F, 1.1, 0.68);
  B.plane(0.3, z0 + (tail ? 0.1 : 0), z1 - (cab ? 0.25 : 0), L.under, -1); for (const [z] of axles) M.tube(L.under, [[-0.95, 0.46, z], [0.95, 0.46, z]], 0.09, 8, { cap: false });
  if (tail) { M.box(L.shell, [0.35, 0.72, z0 + 0.62], [1.7, 0.76, 1.05]); }
  B.seats(seats, F, { cloth: '#8c2a26', shell: '#3a3e42' }); B.stand(stand, F);
  for (const [a, b] of doors) B.poles([[-0.62, a - 0.04], [-0.62, b + 0.04], [0.2, (a + b) / 2]], F, 2.6);
  return B;
}
const COVER = (a, b, c, d) => [[a, 2.98, 3.0, 1.06, 0.9], [a - 0.9, 2.97, 3.24, 1.1, 0.94], [a - 1.7, 2.96, 3.38, 1.12, 0.98], [b, 2.96, 3.38, 1.12, 0.98], [b - 0.95, 2.97, 3.14, 1.1, 0.94], [c, 2.97, 3.12, 1.1, 0.94], [d, 2.98, 3.0, 1.08, 0.92]];
export const scania = far => citywide(far, { H: 6.05, cab: true, tail: true, axles: [[3.3, 'steer'], [-2.7, '']], doors: [[4.12, 5.3], [0.35, 1.6], [-4.75, -3.6]], cover: COVER(5.55, 0.2, -5.2, -5.7),
  win: { r: [...row(2.75, 4.06, 1), ...row(1.66, 2.75, 1), ...row(-2.1, 0.3, 2), ...row(-3.54, -2.1, 1), [-5.6, -4.82, 1.5]], l: [...row(2.6, 4.1, 1), ...row(-3.6, 2.56, 4), [-5.4, -3.64, 1.5]] },
  seats: [[3.75, 0, 0.95], [2.95, 0, 0.95, -0.95], [2.0, 0, 0.95, 0.5, -0.95], [1.1, 0, 0.95, 0.5], [0.0, 0, 0.95, 0.5, -0.95], [-0.9, 0, 0.95, 0.5, -0.95], [-2.3, 0, 0.95, -0.95], [-3.1, 0, 0.95, -0.95], [-4.2, 0, 0.95, 0.5], [-5.55, 0, [0.95, 0.66], [0.5, 0.66], [0.02, 0.66]]], stand: [[0.1, 0.9, 1.5], [-0.35, 1.3, 1.2], [-0.05, -1.8, 0.2], [0.0, 3.6, 0.1], [-0.4, -4.2, -1.4]] });
export const scaniaA = far => citywide(far, { H: 5.475, cab: true, axles: [[2.725, 'steer'], [-3.175, '']], doors: [[3.55, 4.72], [-0.15, 1.1]], cover: COVER(4.97, -0.6, -4.2, -4.7),
  win: { r: [...row(1.16, 3.49, 2), ...row(-2.6, -0.21, 2), ...row(-5.3, -2.64, 2)], l: [...row(1.9, 3.5, 1), ...row(-5.3, 1.86, 5)] },
  seats: [[3.2, 0, 0.95], [2.35, 0, 0.95, -0.95], [1.45, 0, 0.95, 0.5, -0.95], [0.5, 0, 0.95, 0.5], [-0.6, 0, 0.95, 0.5, -0.95], [-1.5, 0, 0.95, 0.5, -0.95], [-2.8, 0, 0.95, -0.95], [-3.6, 0, 0.95, -0.95], [-4.6, 0, 0.95, 0.5, -0.95]], stand: [[0.1, 0.5, 1.5], [-0.35, 0.8, 1.2], [0, -2.2, 0.2], [0, 3.0, 0.1], [0.1, -5.0, 2.9]] });
export function scaniaB(far) {
  const B = citywide(far, { H: 3.125, tail: true, axles: [[-0.175, '']], doors: [[0.95, 2.15]], cover: [[1.9, 2.98, 3.0, 1.06, 0.9], [1.5, 2.97, 3.14, 1.1, 0.94], [-0.9, 2.97, 3.14, 1.1, 0.94], [-1.3, 2.97, 3.02, 1.1, 0.94], [-1.7, 2.97, 3.02, 1.1, 0.94], [-2.0, 2.97, 3.2, 1.1, 0.96], [-2.75, 2.97, 3.2, 1.1, 0.96], [-2.85, 2.98, 3.0, 1.08, 0.92]],
    win: { r: [[2.21, 3.0], ...row(-1.6, 0.89, 2), [-2.7, -1.66, 1.5]], l: [...row(-1.6, 3.0, 3), [-2.6, -1.66, 1.5]] }, seats: [[2.5, 0, 0.95, 0.5], [1.5, 0, 0.95, 0.5], [0.3, 0, 0.95, -0.95], [-0.5, 0, 0.95, -0.95], [-1.4, 0, 0.95, 0.5, -0.95], [-2.62, 0, [0.95, 0.66], [0.5, 0.66], [0.02, 0.66]]], stand: [[0.1, 1.6, 1.4], [-0.3, 0.7, 0.2]] });
  if (far) { B.M.now = [4, 0.5, 3.575, 0]; B.M.box({ c: '#26282a', r: 0.95 }, [0, 1.65, 3.575], [2.36, 2.6, 0.94]); B.M.now = [0, 0, 0, 0]; return B; }
  bellows(B.M, PROF, 3.125, 4.025, 11, 0.34, { look: { c: '#26282a', r: 0.95 }, into: 0.02, fold: 0.06 }); return B;
}

/* ---- a coach of the regional lines: a high floor over the luggage, one dark band of glass ---- */
export function coach(far) {
  const W = slot(1, '#e9ebec', 0.25), U = slot(2, '#2b5f9e', 0.25), G = slot(3, '#c9ced1', 0.3), K = { c: '#0f1113', r: 0.14 }, H = 6.1, F = 0.92;
  const B = new Body({ L: H, wall: 2.86, segs: 12, prof: [[1.19, 0.3], [1.25, 0.37], [1.275, 0.55], [1.275, 1.0], [1.275, 1.4], [1.265, 2.0], [1.235, 2.84], [1.19, 3.06], [1.06, 3.22], [0.8, 3.3], [0.4, 3.33], [0, 3.34]],
    front: { cl: 1.25, p: [[0.3, 4], [1.3, 4], [2.9, 3.8], [3.4, 3]], back: [[0.3, 0.12], [0.4, 0.03], [0.55, 0], [0.8, 0.01], [1.15, 0.06], [2.0, 0.24], [2.9, 0.52], [3.06, 0.64], [3.22, 0.85], [3.6, 1.05], [4.6, 1.2]] }, rear: { cl: 0.5, p: [[0.3, 5], [3.4, 4]], back: [[0.3, 0.06], [0.45, 0], [1.4, 0.02], [2.9, 0.16], [3.22, 0.3], [4.6, 0.44]] } }, far), S = B.S, M = B.M, band = (a, b) => S.sheet(rect(S.u0, S.u1, a ? S.hy(a) : S.h0, b ? S.hy(b) : S.h1)), AX = [[3.4, 'steer'], [-2.8, '']];
  B.add(band(), W); B.add(band(0, 0.5), G); B.add(union(S.side([[-7, 0.9], [-1.0, 0.9], [1.6, 1.52], [-7, 1.52]]), S.back([[0, 0.9], [1.3, 0.9], [1.3, 1.52], [0, 1.52]])), U); B.add(S.side([[1.75, 1.52], [-0.85, 0.9], [-0.6, 0.9], [2.0, 1.52]]), G); B.add(S.sheet(rect(S.R.zc + 0.05, S.F.zc + 0.1, S.hy(1.52), S.hy(2.84))), K);
  if (!far) { for (const y of [0.52]) B.add(S.sheet(rect(S.R.zc, S.F.zc, S.hy(y), S.hy(y) + 0.008)), L.matt, { fine: 1 }); for (const z of [2.3, 1.1, -0.1, -1.3]) B.add(S.lineS([[z, 0.52], [z, 1.4]], 0.008), L.matt, { fine: 1 }); }
  B.add(S.face([[0, 1.08], [1.3, 1.1], [1.3, 1.4], [1.12, 1.4], [1.14, 3.06], [0, 3.1]]), K); B.pane(S.face([[0, 1.22], [1.1, 1.24, 0.06], [1.1, 2.98, 0.1], [0, 3.02]]), '', { edge: 0.03, look: K }); if (far) B.add(S.face([[0, 2.62], [1.06, 2.62], [1.06, 2.96], [0, 2.98]]), K);
  B.add(S.face([[0.68, 0.66], [1.18, 0.7, 0.04], [1.22, 0.98, 0.06], [0.84, 0.9, 0.06]]), L.matt, far ? {} : { off: 0.006, rim: L.matt }); B.lamp(0.9, 0.79, 0.06, L.head, { ring: L.steel }).lamp(1.07, 0.82, 0.055, L.head, { ring: L.steel }); B.add(S.face([[1.14, 0.75], [1.2, 0.76], [1.21, 0.94], [1.15, 0.92]]), L.right); B.lamp(0.95, 0.45, 0.045, L.head, { ring: L.steel }); B.add(S.face([[0, 0.3], [0.6, 0.3], [0.52, 0.42], [0, 0.42]]), L.matt);
  B.pane(S.back([[0, 1.75], [0.95, 1.77, 0.08], [0.92, 2.75, 0.1], [0, 2.78]]), '', { edge: 0.04, look: K }); for (const [y0, y1, k] of [[0.8, 0.98, L.tail], [0.99, 1.17, L.brake], [1.18, 1.32, L.right]]) B.add(S.back([[1.0, y0], [1.13, y0], [1.13, y1], [1.0, y1]]), k); if (!far) for (const y of [0.9, 0.98, 1.06]) B.add(S.lineF([[0, y], [0.75, y]], 0.03, S.R), L.matt, { fine: 1 });
  B.door(4.35, 5.15, 0.36, 2.6, { leaves: 1, glass: [0.14, 0.1], r: 0.06, frame: K }).door(-1.35, -0.2, 0.36, 2.6, { leaves: 2, glass: [0.14, 0.1], r: 0.06, frame: K });
  const WN = { r: [...row(-0.14, 4.28, 3), ...row(-5.45, -1.42, 3)], l: [[4.3, 5.2, 1.5], ...row(-5.45, 4.24, 6)] }; for (const s of ['r', 'l']) for (const [a, b] of WN[s]) B.pane(S.side(rect(a, b, 1.6, 2.78, 0.04)), s, { edge: 0.012, look: K });
  for (const [z] of AX) B.add(round(S, z, 0.58, 0.5), far ? L.under : null);
  B.skin(F, 2.75, { to: 5.4 }); wheels(B, AX, { r: 0.5, x: 1.24 });
  B.tag(L.led, 0, 0, 2.8, 0.7, 0.1, { o: -0.05 }).tag(L.decal, 14, 0, 0.56, 0.26, 0.065).tag(L.decal, 4, 0, 0.6, 0.26, 0.065, { back: true });
  if (far) { M.box(W, [0, 3.38, -0.6], [1.7, 0.18, 2.6], 0, '-y'); M.box(L.under, [0, 0.45, 0], [2.0, 0.4, 11]); return B; }
  B.cab({ z0: 4.28, z1: 5.05, floor: 0.7, y1: 2.8, dash: [4.98, 1.28, 0.6], seat: [0.6, 4.35], vest: '#31353a', open: true });
  B.saloon(-5.95, 4.3, F, 2.75, { floor: { c: '#4d4640', r: 0.9, k: KIND.inside }, loops: false }); for (const [a, b] of [[4.35, 5.15], [-1.35, -0.2]]) { M.box(L.shell, [-0.9, 0.52, (a + b) / 2], [0.6, 0.06, b - a - 0.02]); M.box(L.shell, [-0.75, 0.72, (a + b) / 2], [0.3, 0.06, b - a - 0.02]); M.box(L.shell, [-0.62, 0.7, (a + b) / 2], [0.04, 0.44, b - a]); }
  const O = { cloth: '#27406b', shell: '#2e3338', plain: true }; B.seats([3.6, 2.8, 2.0, 1.2, 0.4, -1.95, -2.75, -3.55, -4.35, -5.2].map(z => [z, 0, 0.95, 0.5, -0.95, -0.5]), F, O); B.seats([[-0.5, 0, 0.95, 0.5], [-1.2, 0, 0.95, 0.5]], F, O);
  for (const s of [-1, 1]) M.box(L.shell, [s * 0.98, 2.52, -0.8], [0.36, 0.2, 9.4], 0.04); M.box(L.under, [0, 0.6, -0.3], [2.3, 0.56, 4.6]); M.box(L.under, [0, 0.55, -4.9], [2.3, 0.5, 2.0]); for (const [z] of AX) M.tube(L.under, [[-0.95, 0.5, z], [0.95, 0.5, z]], 0.09, 8, { cap: false }); for (const [z] of AX) M.box(L.under, [0, 0.86, z], [2.44, 0.06, 1.6]); M.box(L.under, [0, 0.5, 4.75], [2.1, 0.34, 1.4]);
  for (const s of [-1, 1]) mirror(M, [[s * 1.15, 2.86, 5.35], [s * 1.36, 2.98, 5.75], [s * 1.36, 2.92, 6.1], [s * 1.34, 2.6, 6.2]], [0.2, 0.44, 0.12], L.black, 0.04); wiper(M, S, [-0.9, 1.18], [-0.25, 1.3], [[-0.8, 1.28], [0.0, 1.36]]); wiper(M, S, [0.3, 1.18], [0.9, 1.3], [[0.32, 1.28], [1.0, 1.38]]);
  unit(M, W, [0, 3.3, -0.6], [1.7, 0.18, 2.6], { e: 0.06, fans: 2 }); unit(M, W, [0, 3.32, 3.0], [0.8, 0.08, 0.8], { e: 0.03 }); return B;
}

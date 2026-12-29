/* The trams of Daugavpils as they run in 2026, from photos of the city's own cars (transphoto.org, Wikimedia Commons):
   71-911 «City Star» (Tver, 2019, 8 cars), 71-623-02 (Ust-Katav, 2014, 8 cars), 71-631 (the same works, three sections, 4 cars),
   EVO1 (Pragoimex, 2023, 4 cars) and the pairs of Tatra T3D from Schwerin. The heads of the rails at y = 0. */
import { Body, GLASS, grow, minus, rect, union } from './body.mjs';
import { KIND } from './mesh.mjs';
import { LOOK as L, bellows, mirror, pantograph, person, portal, unit, wiper } from './parts.mjs';

const slot = (s, c, r = 0.28) => ({ s, c, r }), both = f => { for (const s of [-1, 1]) f(s); };
// n windows in a row between a and b
const FIVE = (a, b, n) => Array.from({ length: n }, (_, i) => [a + (b - a) * i / n + 0.03, a + (b - a) * (i + 1) / n - 0.03]);
/* ---- 71-911 «City Star»: yellow over carmine, black glazing between them, the yellow mask of the cab ---- */
export function t911(far) {
  const Y = slot(1, '#f2c80f'), R = slot(2, '#97141c'), RD = slot(2, '#97141c', 0.4), H = 8.05;
  const B = new Body({ L: H, wall: 2.76, segs: 13,
    prof: [[1.17, 0.3], [1.22, 0.36], [1.25, 0.5], [1.25, 0.8], [1.25, 1.17], [1.25, 1.6], [1.25, 2.1], [1.247, 2.5], [1.23, 2.75], [1.2, 2.98], [1.13, 3.14], [0.98, 3.25], [0.7, 3.31], [0.3, 3.34], [0, 3.35]],
    front: { cl: 2.3, p: [[0.3, 3.4], [1.2, 3.3], [2.7, 3.1], [3.3, 2.6]], back: [[0.3, 0.16], [0.45, 0.04], [0.62, 0], [0.85, 0.02], [1.15, 0.12], [1.4, 0.24], [2.0, 0.42], [2.7, 0.66], [2.95, 0.82], [3.15, 1.1], [3.35, 1.5], [3.8, 1.8], [4.6, 2.05]] },
    rear: { cl: 0.55, p: [[0.3, 4.5], [3.3, 4]], back: [[0.3, 0.08], [0.5, 0], [1.2, 0.02], [2.7, 0.14], [3.1, 0.26], [3.5, 0.36], [4.6, 0.45]] } }, far), S = B.S, M = B.M;
  const all = S.sheet(rect(S.u0, S.u1, S.h0, S.h1)); B.add(all, R); B.add(S.sheet(rect(S.u0, S.u1, S.hy(2.5), S.h1)), Y);
  if (!far) for (const y of [2.62, 3.05]) B.add(S.sheet(rect(S.F.zc - 12.6, S.F.zc - 0.4, S.hy(y), S.hy(y) + 0.012)), L.matt, { fine: 1 });
  const D = { r: [[4.25, 5.1, 1], [-0.95, 0.4, 2], [-3.75, -2.4, 2], [-7.88, -7.12, 1]], l: [] }, z0 = -7.98;
  B.add(S.side(rect(z0 + 0.02, 5.2, 1.18, 2.5)), L.black);
  // the mask of the cab: from behind its window down to the band across the front
  const mask = union(S.side([[5.2, 1.17], [6.1, 1.15], [6.75, 0.98], [7.2, 0.74], [7.55, 0.6], [8.0, 0.56], [8.0, 0.8], [7.72, 0.92], [7.6, 1.2], [7.4, 2.75], [5.2, 2.75]]), S.face([[0, 0.55], [1.08, 0.57], [1.08, 0.95], [0.9, 0.88], [0, 0.8]]));
  B.add(mask, Y); B.add(S.side([[7.0, 1.3], [7.9, 0.9], [7.9, 2.9], [6.8, 2.9]]), Y);
  B.add(S.face([[0, 0.8], [0.6, 0.82], [0.93, 0.93, 0.05], [1.12, 1.22, 0.08], [0.98, 1.42], [0, 1.42]]), R);
  B.add(S.face([[0, 0.3], [1.0, 0.3], [0.86, 0.5, 0.04], [0, 0.55]]), RD);
  B.add(S.face([[0.62, 0.36], [0.98, 0.5], [0.92, 0.53], [0.5, 0.42]]), L.matt, { fine: 1 });
  // the windscreen and the windows of the cab
  const ws = S.face([[0, 1.36], [0.92, 1.4, 0.1], [0.93, 2.72, 0.1], [0, 2.78]]); B.pane(ws, '', { edge: 0.045 });
  const cw = S.side([[5.62, 2.44, 0.12], [5.78, 1.62, 0.12], [6.93, 1.2, 0.1], [7.22, 1.42, 0.1], [6.72, 2.5, 0.14]]); B.pane(cw, '', { edge: 0.055 });
  B.add(S.lineS([[5.72, 1.92], [7.0, 1.9]], 0.03), L.frame, { fine: 1 });
  // the doors and the windows
  for (const [a, b, n] of D.r) B.door(a, b, 0.36, 2.44, { leaves: n, glass: [0.16, 0.2] });
  const P = { r: [[0.5, 2.3], [2.36, 4.16], [-2.3, -1.05], [-5.42, -3.85], [-7.03, -5.48]], l: [[3.6, 5.12], [2.0, 3.54], [0.4, 1.94], [-1.2, 0.34], [-2.8, -1.26], [-4.4, -2.86], [-6.0, -4.46], [-7.85, -6.06]] };
  for (const s of ['r', 'l']) for (const [a, b] of P[s]) { B.pane(S.side(rect(a, b, 1.2, 2.46, 0.03)), s, { edge: 0.02 }); if (!far && b - a > 1.4) B.add(S.lineS([[a + 0.1, 2.12], [b - 0.1, 2.12]], 0.02), L.frame, { fine: 1 }); }
  const bw = S.back([[0, 1.3], [0.98, 1.32, 0.12], [0.95, 2.66, 0.12], [0, 2.7]]); B.pane(bw, '', { edge: 0.05 });
  // the yellow line with the city transport's snake, the sill
  for (const s of ['r', 'l']) {
    const cuts = s === 'r' ? [[1.05 + 0.4, 4.2], [-2.35, -1.0], [-7.0, -3.8]] : [[-7.8, 5.15]];
    for (const [a, b] of cuts) B.add(S.lineS([[a, 1.03], [b, 1.03]], 0.03), Y, { fine: 1 }, s);
    for (const z of s === 'r' ? [0.95, -6.45] : [4.3, -6.4]) { const d = s === 'r' ? 1 : -1; B.add(S.lineS([[z + d * 0.55, 1.03], [z + d * 0.15, 1.03], [z + d * 0.1, 0.99], [z + d * 0.1, 0.93], [z + d * 0.14, 0.89], [z + d * 0.22, 0.87], [z + d * 0.25, 0.82], [z + d * 0.22, 0.77], [z + d * 0.12, 0.76]], 0.032), Y, { fine: 1 }, s); B.add(S.lineS([[z + d * 0.04, 1.03], [z - d * 0.12, 1.03]], 0.03), Y, { fine: 1 }, s); }
  }
  for (const z of [3.05, -4.3]) { B.arch(z, 1.75, 0.6); if (!far) B.add(S.side(rect(z - 0.8, z + 0.8, 0.7, 0.735, 0.015)), { c: '#b3261e', r: 0.4 }, { off: 0.02, rim: { c: '#b3261e', r: 0.4 }, fine: 1 }); }
  for (const z of [-6.0, -3.0, 2.0, 5.3]) B.add(S.lineS([[z, 0.36], [z, 1.16]], 0.008), L.matt, { fine: 1 }, z > 5 ? '' : 'l');
  // the lamps
  B.lamp(0.72, 1.19, 0.06, L.head); B.lamp(0.9, 1.05, 0.055, L.head); B.lamp(1.03, 1.18, 0.04, { c: '#d9740f', r: 0.2 });
  B.add(S.face([[0.62, 0.5], [0.98, 0.53], [0.98, 0.555], [0.62, 0.53]]), L.run); B.add(S.face([[0.72, 2.92], [0.8, 2.92], [0.8, 2.95], [0.72, 2.95]]), L.run, { fine: 1 });
  B.lamp(0.95, 0.95, 0.065, L.tail, { back: true }); B.lamp(0.95, 0.78, 0.065, L.brake, { back: true }); B.lamp(0.95, 1.12, 0.055, { c: '#d9740f', r: 0.2 }, { back: true });
  B.add(S.face([[0, 2.98], [0.42, 2.98, 0.04], [0.36, 3.03, 0.02], [0, 3.03]]), L.matt);
  B.skin(0.36, 2.55, { to: 9 });
  B.cab({ z0: 5.25, z1: 7.2, floor: 0.62, y1: 2.5, dash: [6.95, 1.18, 0.62], seat: [0, 6.0], wall: 0.42 });
  B.tag(L.led, 0, 0, 2.5, 0.68, 0.1, { o: -0.05 }).tag(L.led, 2, 0, 2.5, 0.18, 0.09, { back: true, o: -0.05 });
  if (far) { roofFar(B, [[0, 3.32, 0.3, 1.5, 0.25, 7.5]]); B.bogies([3.05, -4.3]); pantograph3(M, 1.0, 3.3, '#b3201f'); return B; }
  // the saloon: the floor low, the seats two and one
  B.saloon(-7.9, 5.2, 0.36, 2.5).well(3.05, 2.4, 0.36, 0.72, 0.6).well(-4.3, 2.5, 0.36, 0.72, 0.6);
  B.seats([[3.7, 0, 0.92, 0.47, -0.92], [2.9, 0, 0.92, 0.47, -0.92], [2.1, Math.PI, 0.92, 0.47, -0.92], [1.2, 0, 0.92, 0.47], [-0.3, 0, 0.92, 0.47], [-3.95, 0, 0.92, 0.47, -0.92], [-4.75, Math.PI, 0.92, 0.47, -0.92], [-5.6, 0, 0.92, 0.47, -0.92], [-6.4, 0, 0.92, 0.47, -0.92]], 0.36, { cloth: '#8d3a2c', shell: '#6a5a48' });
  B.stand([[0.2, 0.5, 1.6], [-0.25, -1.6, -0.6], [0.15, -3.0, 2.6], [-0.3, 4.6, 0.4]], 0.36);
  B.poles([[-0.72, 4.15], [-0.72, 0.5], [-0.72, -1.05], [-0.72, -2.3], [-0.72, -3.85], [-0.72, -7.0], [0.28, 3.3], [0.28, 0.9], [0.28, -1.3], [0.28, -4.4], [0.28, -6.0]], 0.36, 2.5);
  B.bogies([3.05, -4.3], { r: 0.31 }); B.plane(0.32, -7.95, 7.6, L.under, -1);
  // the mirrors, the wipers, the boards, the numbers
  both(s => mirror(M, [[s * 1.12, 2.62, 6.95], [s * 1.3, 2.72, 7.25], [s * 1.5, 2.66, 7.5], [s * 1.56, 2.45, 7.55]], [0.2, 0.4, 0.1]));
  wiper(M, S, [0.06, 1.34], [0.4, 2.0], [[0.3, 1.55], [0.52, 2.42]]);
  B.tag(L.number, 0, -0.6, 1.5, 0.17, 0.08).tag(L.number, 0, 0.6, 1.44, 0.17, 0.08, { back: true });
  B.plate(L.led, 1, -1.65, 2.33, 0.4, 0.07, -1, -0.045).plate(L.number, 0, -1.67, 1.3, 0.13, 0.05).plate(L.number, 0, -2.0, 1.3, 0.13, 0.05, 1);
  // the roof
  unit(M, { c: '#4b5054', r: 0.7 }, [0, 3.3, -3.4], [1.5, 0.28, 2.1], { louvre: 3 }); unit(M, { c: '#5d6367', r: 0.6 }, [0, 3.3, -6.2], [1.5, 0.2, 1.9], { fans: 2 }); unit(M, { c: '#686e72', r: 0.6 }, [0, 3.3, 3.6], [1.3, 0.16, 1.4], { fans: 2 }); M.box(L.under, [0, 3.36, -1.5], [0.5, 0.08, 1.2], 0.02);
  pantograph(M, 1.0, 3.34, { look: { c: '#b3201f', r: 0.4 }, dir: 1, top: 5.7 });
  M.ball(L.chrome, [1.22, 2.86, 5.1], [0.03, 0.035, 0.035], 8, 6); M.ball(L.chrome, [-1.22, 2.86, 5.1], [0.03, 0.035, 0.035], 8, 6);
  return B;
}
const roofFar = (B, l) => { for (const [x, y, h, w, , len, z = -1] of l) B.M.box({ c: '#5d6367', r: 0.7 }, [x, y + h / 2, z], [w, h, len], 0, '-y'); };
function pantograph3(M, z, y, c, { dir = 1, top = 5.7 } = {}) { const k = { c, r: 0.5 }, kz = z + dir * 1.08, ky = y + 1.2; M.tube(k, [[0, y, z], [0, ky, kz]], 0.07, 4, { cap: false }); for (const s of [-1, 1]) M.tube(k, [[s * 0.1, ky, kz], [s * 0.3, top - 0.08, z]], 0.035, 3, { cap: false }); for (const e of [-0.17, 0.17]) M.tube(L.matt, [[-0.9, top - 0.18, z + e], [-0.62, top, z + e], [0.62, top, z + e], [0.9, top - 0.18, z + e]], 0.025, 3, { cap: false }); }

/* ---- EVO1: black over the front and the roof, the yellow line that runs round the red ---- */
export function evo1(far) {
  const Y = slot(1, '#f2c80f'), R = slot(2, '#97141c', 0.22), K = { c: '#0e1012', r: 0.22 }, H = 7.6;
  const B = new Body({ L: H, wall: 2.76, segs: 13,
    prof: [[1.19, 0.3], [1.225, 0.36], [1.24, 0.5], [1.24, 1.12], [1.24, 1.7], [1.24, 2.4], [1.235, 2.7], [1.2, 2.9], [1.1, 3.06], [0.9, 3.17], [0.6, 3.22], [0.3, 3.24], [0, 3.245]],
    front: { cl: 1.55, p: [[0.3, 3.4], [0.6, 3.3], [1.2, 3.2], [2.7, 3.4], [3.2, 3]], back: [[0.3, 0.1], [0.42, 0.02], [0.6, 0], [0.66, 0.03], [1.2, 0.07], [1.9, 0.17], [2.6, 0.34], [2.9, 0.46], [3.06, 0.6], [3.2, 0.95], [3.6, 1.3], [4.7, 1.5]] },
    rear: { cl: 0.6, p: [[0.3, 4.6], [3.3, 4]], back: [[0.3, 0.08], [0.5, 0], [1.2, 0.02], [2.6, 0.14], [2.95, 0.26], [3.2, 0.45], [4.6, 0.55]] } }, far), S = B.S, M = B.M, all = (a, b) => S.sheet(rect(S.u0, S.u1, a ? S.hy(a) : S.h0, b ? S.hy(b) : S.h1));
  B.add(all(), R); B.add(S.sheet(rect(S.u0, 6.35, S.hy(1.12), S.hy(2.36))), L.black); B.add(all(2.86), K); B.add(S.sheet(rect(S.u0, 6.3, S.hy(2.7), S.hy(2.86))), Y);
  // the side of the cab: black round its window, the yellow turning down into the pillar
  B.add(union(S.side([[4.9, 1.12], [7.9, 1.12], [7.9, 2.36], [4.9, 2.36]]), S.face([[0, 1.14], [1.3, 1.12], [1.3, 2.36], [1.02, 2.9], [0.95, 3.3], [0, 3.3]])), K);
  B.add(S.side([[6.5, 2.36], [7.9, 2.36], [7.9, 3.4], [6.5, 3.4]]), K);
  B.add(S.side([[6.0, 2.7], [6.42, 2.68, 0.12], [6.62, 2.36], [7.02, 2.36], [6.86, 2.86, 0.3], [6.0, 2.86]]), Y); B.add(S.side([[6.0, 2.36], [6.63, 2.36], [6.44, 2.68, 0.16], [6.0, 2.7]]), R);
  // the front: the mask between the yellow frames of the lamps
  B.add(S.face([[0, 0.58], [0.98, 0.6], [1.12, 0.66], [1.13, 1.13], [0, 1.13]]), Y); B.add(S.face([[0, 0.67], [0.7, 0.67, 0.08], [0.86, 1.14], [0.9, 1.3], [0, 1.3]]), K);
  B.add(S.lineF([[0.0, 0.58], [1.05, 0.59]], 0.012), L.matt, { fine: 1 }); B.add(S.lineF([[0.9, 0.56], [0.86, 0.42], [0, 0.4]], 0.01), L.matt, { fine: 1 });
  B.pane(S.face([[0, 1.24], [0.9, 1.25, 0.06], [0.95, 2.6, 0.1], [0, 2.63]]), '', { edge: 0.03 }); if (far) B.add(S.face([[0, 2.32], [0.86, 2.32], [0.88, 2.58], [0, 2.6]]), K);
  B.pane(S.side([[5.02, 1.2, 0.05], [6.98, 1.2, 0.08], [6.68, 2.3, 0.08], [5.02, 2.3, 0.05]]), '', { edge: 0.03 }); B.add(S.lineS([[5.05, 1.98], [6.76, 1.98]], 0.03), L.frame, { fine: 1 });
  // the yellow line below: it runs down to the bumper before the cab
  B.add(S.sheet(rect(S.u0, 4.4, S.hy(0.71), S.hy(0.85))), Y); B.add(S.side([[4.3, 0.71], [5.35, 0.71, 0.3], [6.05, 0.2], [6.42, 0.2], [5.65, 0.86, 0.4], [4.3, 0.85]]), Y);
  const D = [[3.95, 4.8, 1], [-0.35, 1.0, 2], [-3.15, -1.8, 2], [-7.05, -6.2, 1]], W = { r: [...FIVE(1.12, 3.86, 2), [-1.7, -0.45], ...FIVE(-6.1, -3.25, 2)], l: FIVE(-6.95, 4.85, 8) };
  for (const [a, b, n] of D) B.door(a, b, 0.36, 2.42, { leaves: n, glass: [0.12, 0.1], r: 0.04, sill: null });
  for (const s of ['r', 'l']) for (const [a, b] of W[s]) { B.pane(S.side(rect(a, b, 1.17, 2.32, 0.03)), s, { edge: 0.015 }); if (!far && !(s === 'r' && a === -1.7)) B.add(S.lineS([[a + 0.02, 1.92], [b - 0.02, 1.92]], 0.03), L.frame, { fine: 1 }, s); }
  B.pane(S.back([[0, 1.22], [0.98, 1.24, 0.08], [0.98, 2.5, 0.1], [0, 2.53]]), '', { edge: 0.05 });
  for (const z of [2.7, -4.35]) { B.arch(z, 1.9, 0.68, 0.06); if (!far) for (const s of [-1, 1]) M.slab(R, [[z - 0.78, 0.27], [z + 0.78, 0.27], [z + 0.86, 0.36], [z + 0.86, 0.6], [z - 0.86, 0.6], [z - 0.86, 0.36]], s * 1.2, s * 1.29); }
  if (!far) for (const z of [-5.1, -3.2, -1.75, 1.05, 3.9, 4.88]) B.add(S.lineS([[z, 0.32], [z, 1.12]], 0.008), L.matt, { fine: 1 });
  for (const z of [4.95, 1.4, -3.8]) B.add(S.side(rect(z - 0.05, z + 0.05, 0.98, 1.01)), { c: '#e06a10', r: 0.3 }, { fine: 1 });
  B.lamp(0.98, 1.0, 0.06, L.head).lamp(0.96, 0.84, 0.05, L.head, { ring: L.matt }).lamp(1.06, 0.88, 0.035, L.right, { ring: null });
  B.add(S.face([[0.62, 0.6], [0.98, 0.625], [0.98, 0.65], [0.62, 0.625]]), L.run);
  B.lamp(1.02, 1.0, 0.055, L.tail, { back: true }).lamp(1.02, 0.6, 0.055, L.brake, { back: true }).lamp(1.02, 0.47, 0.045, L.right, { back: true });
  B.skin(0.36, 2.45, { to: 6.9 }); B.cab({ z0: 4.88, z1: 6.6, floor: 0.62, y1: 2.45, dash: [6.32, 1.12, 0.75], seat: [0, 5.55], wall: 0.42 });
  B.tag(L.led, 0, 0, 2.42, 0.62, 0.1, { o: -0.05 }).tag(L.number, 0, 0.5, 1.36, 0.19, 0.095).tag(L.decal, 5, 0, 2.84, 0.62, 0.155).tag(L.decal, 6, 0, 0.82, 0.42, 0.105).tag(L.number, 0, 0.55, 1.36, 0.17, 0.085, { back: true }).tag(L.led, 2, 0, 2.38, 0.18, 0.09, { back: true, o: -0.05 });
  if (far) { roofFar(B, [[0, 3.2, 0.12, 1.3, 0, 7.2, -1.4]]); B.bogies([2.7, -4.35]); pantograph3(M, 3.2, 3.24, '#d98a12'); return B; }
  B.saloon(-7.4, 4.85, 0.36, 2.45).well(2.7, 2.4, 0.36, 0.72, 0.6).well(-4.35, 2.4, 0.36, 0.72, 0.6); const O = { cloth: '#2c4f8c', shell: '#4d5358' };
  B.seats([[3.35, Math.PI, 0.92, 0.47, -0.92], [2.4, 0, 0.92, 0.47, -0.92], [1.6, 0, 0.92, 0.47, -0.92], [0.6, 0, 0.92, 0.47], [-0.9, 0, 0.92, 0.47, -0.92], [-2.3, 0, 0.92, 0.47], [-3.75, 0, 0.92, 0.47, -0.92], [-4.55, 0, 0.92, 0.47, -0.92], [-5.4, 0, 0.92, 0.47, -0.92], [-6.5, 0, 0.92, 0.47]], 0.36, O);
  B.stand([[0.1, 0.3, 1.5], [-0.3, 0.7, -1.7], [0.1, -2.6, 1.6], [-0.2, -6.7, 0.3], [-0.3, 4.3, 0.2]], 0.36); B.poles([[-0.68, 3.88], [-0.68, 1.06], [-0.68, -0.42], [-0.68, -1.74], [-0.68, -3.2], [-0.68, -6.14], [0.28, 3.0], [0.28, 0.3], [0.28, -2.5], [0.28, -5.0]], 0.36, 2.45);
  B.bogies([2.7, -4.35], { r: 0.3, wb: 1.85 }); B.plane(0.32, -7.45, 7.2, L.under, -1);
  for (const s of [-1, 1]) { M.box(R, [s * 1.22, 2.52, 6.42], [0.2, 0.12, 0.2], 0.03); mirror(M, [[s * 1.3, 2.52, 6.42], [s * 1.42, 2.5, 6.55], [s * 1.46, 2.32, 6.62]], [0.2, 0.4, 0.12]); }
  if (!far) { wiper(M, S, [0.0, 1.22], [0.45, 1.9], [[0.16, 1.42], [0.74, 2.0]]); wiper(M, S, [0.05, 1.22], [0.5, 1.86], [[0.22, 1.4], [0.79, 1.96]]); }
  for (const s of [-1, 1]) B.plate(L.decal, 0, s < 0 ? 3.3 : 4.1, 0.98, 0.42, 0.105, s).plate(L.decal, 0, s < 0 ? -5.7 : -6.4, 0.98, 0.42, 0.105, s); B.plate(L.number, 0, -1.08, 1.3, 0.17, 0.08).plate(L.number, 0, -1.2, 1.24, 0.15, 0.07, 1).plate(L.led, 1, 1.75, 2.2, 0.42, 0.07, -1, -0.045);
  const G = { c: '#585d60', r: 0.75 }; unit(M, G, [0, 3.22, 1.2], [1.4, 0.16, 1.2], { fans: 2 }); unit(M, G, [0, 3.22, -0.6], [1.5, 0.2, 1.7], { louvre: 2 }); unit(M, G, [0, 3.22, -2.7], [1.5, 0.22, 1.7], { louvre: 2, fans: 2 }); unit(M, G, [0, 3.22, -4.8], [1.4, 0.16, 1.5], { fans: 2 });
  pantograph(M, 3.2, 3.24, { look: { c: '#e08f14', r: 0.4 }, top: 5.7 }); return B;
}
/* ---- Tatra T3D of Schwerin, 1970s–80s: blue with white, three folding doors; they run in pairs ---- */
export function t3(far) {
  const U = slot(1, '#1c6cb4', 0.4), W = slot(2, '#e6e8e6', 0.45), H = 7.0, F = 0.9;
  const B = new Body({ L: H, wall: 2.44, segs: 14,
    prof: [[1.06, 0.34], [1.16, 0.5], [1.2, 0.72], [1.235, 1.0], [1.25, 1.5], [1.24, 2.0], [1.2, 2.44], [1.13, 2.66], [0.96, 2.85], [0.66, 2.98], [0.3, 3.04], [0, 3.05]],
    front: { cl: 1.7, p: [[0.3, 2.9], [0.8, 3], [1.6, 3.1], [2.5, 2.9], [3.0, 2.5]], back: [[0.34, 0.34], [0.5, 0.16], [0.7, 0.02], [0.8, 0], [1.1, 0], [1.52, 0.06], [2.0, 0.2], [2.44, 0.4], [2.66, 0.56], [2.85, 0.82], [3.0, 1.2], [3.6, 1.5], [4.6, 1.65]] },
    rear: { cl: 1.35, p: [[0.3, 3], [0.8, 3.2], [2.5, 3.2], [3.0, 2.6]], back: [[0.34, 0.3], [0.5, 0.14], [0.7, 0.02], [0.8, 0], [1.5, 0.05], [2.44, 0.26], [2.66, 0.38], [2.85, 0.6], [3.0, 0.95], [4.6, 1.3]] } }, far), S = B.S, M = B.M, band = (a, b) => S.sheet(rect(S.u0, S.u1, a ? S.hy(a) : S.h0, b ? S.hy(b) : S.h1));
  B.add(band(), W); B.add(band(0.74, 1.5), U);
  B.add(union(S.face([[0, 0.69], [1.13, 0.69], [1.13, 0.77], [0, 0.77]]), S.back([[0, 0.69], [1.13, 0.69], [1.13, 0.77], [0, 0.77]])), L.rubber, far ? {} : { off: 0.035, rim: L.rubber }); B.add(S.sheet(rect(S.R.zc, S.F.zc, S.hy(2.49), S.hy(2.505))), { c: '#9a9d9b', r: 0.6 }, { fine: 1 });
  const DR = [[4.35, 5.65], [-0.65, 0.65], [-5.8, -4.5]], WN = { r: [...FIVE(0.75, 4.25, 3), ...FIVE(-4.4, -0.75, 3)], l: FIVE(-5.7, 4.7, 9) };
  for (const [a, b] of DR) {
    if (far) { B.add(S.side(rect(a, b, 0.4, 2.42)), W, {}, 'r'); for (let i = 0; i < 4; i++) B.add(S.side(rect(a + 0.07 + i * 0.32, a + 0.27 + i * 0.32, 0.95, 2.32)), L.black, {}, 'r'); continue; }
    const hole = S.side(rect(a, b, 0.4, 2.42)); B.add(hole, null, {}, 'r'); B.holes[-1].push(...hole); const w = (b - a) / 4;
    for (let i = 0; i < 4; i++) { const p = a + i * w, on = S.side(rect(p + 0.004, p + w - 0.004, 0.41, 2.41)), g = [S.side(rect(p + 0.07, p + w - 0.07, 0.62, 1.42, 0.07)), S.side(rect(p + 0.07, p + w - 0.07, 1.55, 2.3, 0.07))];
      M.now = B.G.now = [3, i < 2 ? a : b, 0, 0]; S.paint(M, B.G, [{ on, look: W }, ...g.flatMap(q => [{ on: grow(q, 0.018), look: L.rubber }, { on: q, look: GLASS, glass: true, off: -0.01, rim: L.rubber }])], { within: on }); S.paint(M, B.G, [{ on: minus(on, g.flat()), look: L.wall }], { within: on, shift: -0.03, flip: true }); M.now = B.G.now = [0, 0, 0, 0]; }
  }
  for (const s of ['r', 'l']) for (const [a, b] of WN[s]) { B.pane(S.side(rect(a + 0.03, b - 0.03, 1.55, 2.4, 0.07)), s, { edge: 0.028, look: L.rubber }); if (!far) B.add(S.lineS([[a + 0.06, 2.14], [b - 0.06, 2.14]], 0.025), L.steel, { fine: 1 }, s); }
  // the ends: the wide windscreen with a pane round each corner, the box of the route, the lamps
  B.pane(S.face([[0, 1.56], [0.93, 1.57, 0.03], [0.91, 2.38, 0.03], [0, 2.41]]), '', { edge: 0.03, look: L.rubber }); B.pane(S.side([[5.84, 1.57, 0.08], [6.66, 1.57, 0.03], [6.44, 2.37, 0.03], [5.84, 2.37, 0.08]]), '', { edge: 0.03, look: L.rubber });
  B.pane(S.back([[0, 1.57], [0.95, 1.58, 0.03], [0.93, 2.36, 0.03], [0, 2.38]]), '', { edge: 0.03, look: L.rubber }); B.pane(S.side([[-5.95, 1.58, 0.06], [-6.7, 1.58, 0.03], [-6.52, 2.34, 0.03], [-5.95, 2.34, 0.06]]), '', { edge: 0.03, look: L.rubber });
  B.add(S.face([[0, 2.5], [0.62, 2.5, 0.08], [0.6, 2.74, 0.08], [0, 2.75]]), L.black, far ? {} : { off: 0.03, rim: W }); B.add(S.back([[0, 2.5], [0.24, 2.5, 0.06], [0.24, 2.72, 0.06], [0, 2.72]]), L.black, far ? {} : { off: 0.02, rim: W });
  B.lamp(0.72, 1.02, 0.09, { ...L.head, c: '#f7f0d8' }).lamp(1.08, 1.05, 0.04, L.right, { ring: null }); B.add(S.back([[0.72, 0.9], [0.86, 0.9], [0.86, 1.04], [0.72, 1.04]]), L.brake, { off: 0.02, rim: L.matt }); B.add(S.back([[0.72, 1.05], [0.86, 1.05], [0.86, 1.18], [0.72, 1.18]]), L.tail, { off: 0.02, rim: L.matt }); B.add(S.back([[0.72, 1.19], [0.86, 1.19], [0.86, 1.28], [0.72, 1.28]]), L.right, { off: 0.02, rim: L.matt });
  for (const z of [3.2, -3.2]) B.arch(z, 2.35, 0.7, 0.18);
  B.skin(F, 2.5, { to: 6.6, from: -6.6 }); if (!far) for (const m of [-1, 1]) S.paint(M, B.G, [{ on: minus(S.sheet(rect(5.6, 6.75, S.hy(F), S.hy(1.54))), B.holes[m]), look: L.wall }], { mirror: m, shift: -0.05, flip: true, coarse: 1.6 });
  B.tag(L.white, 0, 0, 2.625, 0.5, 0.08, { o: 0.045 }).tag(L.white, 2, 0, 2.61, 0.16, 0.08, { back: true, o: 0.035 }).tag(L.number, 0, -0.45, 1.34, 0.17, 0.085).tag(L.number, 0, 0.7, 1.38, 0.14, 0.07, { back: true });
  B.plate(L.number, 0, 3.9, 1.32, 0.13, 0.055).plate(L.number, 0, 3.9, 1.32, 0.13, 0.055, 1); const P = { c: '#8f9396', r: 0.5, m: 0.3 };
  if (far) { B.bogies([3.2, -3.2], { r: 0.35, wb: 1.9 }); roofFar(B, [[0, 3.0, 0.16, 1.0, 0, 3.2, -1.5]]); pantograph3(M, 1.7, 3.05, '#8f9396'); return B; }
  // the saloon: the floor high over the axles, two steps down in the doorways
  const fl = { c: '#6b5a4a', r: 0.85, k: KIND.inside }, floor = (a, b, o) => B.plane(F, a, b, fl, 1, o), cuts = [...DR].reverse(); floor(-6.6, 6.6, { x0: -0.6 });
  let z = -6.6; for (const [a, b] of cuts) { floor(z, a, { x1: -0.6 }); z = b; M.box(L.shell, [-0.9, 0.52, (a + b) / 2], [0.62, 0.06, b - a - 0.02]); M.box(fl, [-0.74, 0.68, (a + b) / 2], [0.3, 0.06, b - a - 0.02]); M.box(L.shell, [-0.585, 0.66, (a + b) / 2], [0.04, 0.44, b - a]); for (const q of [a, b]) M.box(L.shell, [-0.9, 0.7, q], [0.6, 0.42, 0.03]); M.tube(L.pole, [[-0.62, F, a + 0.05], [-0.62, 2.5, a + 0.05]], 0.017, 5); M.tube(L.pole, [[-0.62, F, b - 0.05], [-0.62, 2.5, b - 0.05]], 0.017, 5); } floor(z, 6.6, { x1: -0.6 });
  B.plane(2.5, -6.3, 6.2, L.ceil, -1); M.box(L.strip, [0, 2.48, -0.8], [0.22, 0.05, 10.4]); for (const s of [-1, 1]) { M.tube(L.pole, [[s * 0.55, 2.28, -5.6], [s * 0.55, 2.28, 4.6]], 0.016, 5, { cap: false }); }
  M.box(L.wall, [0.35, 1.7, 5.0], [1.6, 1.6, 0.05]); M.box(L.dash, [0, 1.32, 6.3], [1.9, 0.4, 0.5], 0.05); for (const [y, h, d, e] of [[1.1, 0.4, 0.3, 0], [1.36, 0.12, 0.48, 0.03]]) M.box(L.dark, [0.15, y, 5.6 + e], [d, h, d], 0.02); M.box(L.dark, [0.15, 1.72, 5.34], [0.44, 0.66, 0.1], 0.04); person(M, 0.15, F, 5.62, 0, 0, { h: 0.5, driver: true, vest: '#2b3a55' });
  const O = { cloth: '#8d2f28', shell: '#8d2f28', w: 0.42 }; B.seats([[3.9, 0, 0.9, -0.9], [3.1, 0, 0.9, -0.9], [2.3, 0, 0.9, -0.9], [1.5, 0, 0.9, -0.9], [0.4, 0, 0.9], [-0.4, 0, 0.9], [-1.4, 0, 0.9, -0.9], [-2.2, 0, 0.9, -0.9], [-3.0, 0, 0.9, -0.9], [-3.8, 0, 0.9, -0.9], [-4.8, 0, 0.9], [-6.1, 0, 0.75, 0.25, -0.25]], F, O);
  B.stand([[0.1, 0.2, 1.6], [-0.2, -2.0, 0.3], [0.15, 2.6, -1.4], [0.1, -5.0, 1.4]], F);
  B.bogies([3.2, -3.2], { r: 0.35, wb: 1.9 }); M.box(L.under, [0, 0.62, 0], [1.9, 0.5, 3.6], 0.02); B.plane(0.84, -6.6, 6.6, L.under, -1); M.box(L.under, [0, 0.6, 5.7], [1.7, 0.4, 1.4]); M.box(L.under, [0, 0.6, -5.7], [1.7, 0.4, 1.4]);
  for (const [a, b] of [[-7.62, -6.6], [6.4, 7.12]]) { M.box(L.iron, [0, 0.46, (a + b) / 2], [0.14, 0.14, b - a], 0.02); M.box(L.iron, [0, 0.46, a < 0 ? a : b], [0.26, 0.2, 0.1], 0.02); }
  for (const s of [-1, 1]) mirror(M, [[s * 1.16, 2.3, 5.95], [s * 1.36, 2.36, 6.15], [s * 1.42, 2.28, 6.2]], [0.17, 0.34, 0.07]); wiper(M, S, [-0.45, 1.56], [-0.1, 2.05], [[-0.3, 1.72], [0.02, 2.24]]); wiper(M, S, [0.5, 1.56], [0.2, 2.05], [[0.36, 1.72], [0.08, 2.24]]);
  unit(M, { c: '#d9dcda', r: 0.6 }, [0, 3.0, -1.4], [1.0, 0.16, 2.6], { louvre: 1 }); unit(M, { c: '#d9dcda', r: 0.6 }, [-0.85, 2.82, 0], [0.4, 0.22, 1.2], { e: 0.05 }); unit(M, { c: '#d9dcda', r: 0.6 }, [0, 3.0, 4.2], [0.6, 0.12, 0.8]); M.ball({ c: '#e07a12', r: 0.2 }, [0.0, 3.1, 5.1], [0.07, 0.09, 0.07], 8, 5); pantograph(M, 1.7, 3.05, { look: P, top: 5.7, lower: 1.65 }); return B;
}
/* ---- the cars of Ust-Katav: 71-623-02, and the three sections of 71-631 with the same cab ----
   u.a — the front section (with the cab), u.z — the tail; a section that ends in a joint is cut off flat there */
const OPEN = { cl: 0.03, p: 60, back: 0 };
function ukvz(far, { H, cab = false, tail = false, art = false, doors = [], win = { r: [], l: [] }, bog = [], arts = [] }) {
  const A = slot(1, '#ee5a12', 0.25), C = slot(2, '#2a6db5', 0.25), T = slot(3, '#2a6db5', 0.25), D = slot(4, '#ee5a12', 0.25), z0 = -H, z1 = H;
  const B = new Body({ L: H, wall: 2.66, segs: 12, crease: art ? [2.76] : [],
    prof: art ? [[1.18, 0.3], [1.235, 0.36], [1.25, 0.46], [1.25, 1.0], [1.25, 1.6], [1.25, 2.62], [1.21, 2.76], [1.16, 2.9], [1.0, 3.34], [0.9, 3.39], [0.3, 3.4], [0, 3.4]]
      : [[1.18, 0.3], [1.235, 0.36], [1.25, 0.46], [1.25, 1.0], [1.25, 1.6], [1.25, 2.62], [1.21, 2.76], [1.12, 2.9], [0.98, 3.0], [0.7, 3.06], [0.3, 3.09], [0, 3.1]],
    front: cab ? { cl: 2.15, p: [[0.3, 4.2], [0.8, 4], [1.2, 3.6], [2.7, 3.4], [3.1, 2.8]], back: [[0.3, 0.12], [0.38, 0.03], [0.5, 0], [0.64, 0.02], [0.74, 0.1], [0.8, 0.13], [1.14, 0.18], [2.0, 0.36], [2.75, 0.56], [2.88, 0.66], [3.0, 0.84], [3.1, 1.2], [3.6, 1.7], [4.6, 2.0]] } : OPEN,
    rear: tail ? { cl: 0.75, p: [[0.3, 4.6], [3.3, 4]], back: [[0.3, 0.1], [0.4, 0.02], [0.66, 0], [0.76, 0.07], [1.2, 0.1], [2.7, 0.26], [2.95, 0.4], [3.1, 0.62], [4.6, 0.7]] } : OPEN }, far), S = B.S, M = B.M;
  const strip = (y0, y1) => S.sheet(rect(S.u0, S.u1, y0 === 0 ? S.h0 : S.hy(y0), y1 === 9 ? S.h1 : S.hy(y1)));
  B.add(strip(0, 9), A);
  if (art) { B.add(strip(0, 0.92), D); B.add(strip(2.76, 9), T); B.add(S.sheet(rect(S.R.zc, cab ? 5.0 : S.F.zc, S.hy(1.27), S.hy(2.5))), L.black); if (!far) B.add(S.sheet(rect(S.R.zc, cab ? S.F.zc + 0.6 : S.F.zc, S.hy(2.7), S.hy(2.735))), { c: '#dfe0de', r: 0.4 }, { off: 0.02, rim: { c: '#cfd0ce', r: 0.5 } }); }
  else { B.add(S.sheet(rect(S.u0, S.F.zc, S.hy(0.95), S.hy(1.08))), T); B.add(strip(2.8, 9), T); if (!far) B.add(S.sheet(rect(S.R.zc, S.F.zc, S.hy(2.7), S.hy(2.715))), L.matt, { fine: 1 }); }
  if (cab) {
    const e = z1 - 2.25;   // where the cab begins, behind its window
    if (art) {
      B.add(S.sheet(rect(e, S.u1, S.hy(0.62), S.hy(2.76))), A); B.add(union(S.side([[e, -1], [z1, -1], [z1, 0.56], [e, 0.86]]), S.face([[0, 0], [1.3, 0], [1.3, 0.56], [0, 0.56]])), D);
      B.add(S.side([[e + 0.24, 2.68, 0.05], [e + 0.24, 1.28, 0.55], [e + 1.1, 1.02, 0.3], [z1 + 0.1, 0.98], [z1 + 0.1, 2.72], [e + 1.0, 2.72]]), T);
      B.add(S.face([[0, 0.98], [1.0, 0.98, 0.04], [1.03, 1.2], [0, 1.2]]), T); B.add(S.face([[0.98, 1.0], [1.09, 1.0], [1.09, 2.9], [1.0, 2.9]]), A);
    } else {
      const mask = union(S.side([[e, 3.2], [e, 1.35, 0.4], [e + 0.35, 1.0, 0.3], [e + 1.0, 0.86, 0.3], [z1 + 0.1, 0.94], [z1 + 0.1, 3.2]]), S.face([[0, 1.12], [1.02, 1.12], [1.3, 1.0], [1.3, 3.2], [0, 3.2]]));
      B.add(strip(0, 0.92), D, {}); B.add(S.sheet(rect(S.u0, S.F.zc, S.hy(0.3), S.hy(0.95))), A); B.add(mask, C);
      B.add(S.side([[e + 0.22, 2.72, 0.1], [e + 0.22, 1.5, 0.5], [e + 0.75, 1.13, 0.3], [e + 1.72, 1.1, 0.1], [e + 1.75, 1.45], [e + 1.0, 2.72]]), A);
      B.add(S.face([[0, 0.72], [1.02, 0.72, 0.03], [1.06, 1.15], [0, 1.15]]), D);
    }
    B.add(S.lineF([[0, 0.745], [1.15, 0.74]], 0.02), L.matt, { fine: 1 }); B.add(S.lineF([[1.03, 0.76], [1.06, 1.15]], 0.01), L.matt, { fine: 1 });
    // the windscreen with its dark band for the board, the window of the cab
    B.pane(S.face([[0, 1.17], [0.98, 1.18, 0.07], [0.96, 2.8, 0.1], [0, 2.84]]), '', { edge: 0.05 }); if (far) B.add(S.face([[0, 2.42], [0.88, 2.42], [0.88, 2.78], [0, 2.8]]), L.black);
    B.add(S.face([[0, 0.94], [0.1, 1.0], [0.24, 1.125], [0, 1.125]]), art ? T : C, { fine: 1 });
    B.pane(S.side([[e + 0.36, 2.62, 0.12], [e + 0.36, 1.42, 0.45], [e + 1.72, 1.26, 0.12], [e + 1.62, 2.66, 0.12]]), '', { edge: 0.045 }); B.add(S.lineS([[e + 0.4, 1.95], [e + 1.66, 1.92]], 0.03), L.frame, { fine: 1 });
    B.lamp(0.8, 1.05, 0.062, L.head).lamp(0.61, 1.05, 0.055, L.head).lamp(0.8, 0.9, 0.04, { c: '#d9740f', r: 0.2 }).lamp(0.63, 0.9, 0.04, L.right);
    B.add(S.face([[0.5, 0.5], [0.82, 0.5], [0.82, 0.54], [0.5, 0.54]]), art ? L.run : L.matt); B.tag(L.decal, 9, 0, 1.04, 0.17, 0.075);
    B.cab({ z0: e - 0.02, z1: z1 - 0.95, floor: 0.66, y1: 2.6, dash: [z1 - 1.02, 1.2, 0.6], seat: [0, z1 - 1.95], wall: 0.42 });
    for (const s of [-1, 1]) mirror(M, [[s * 1.1, 2.72, z1 - 0.95], [s * 1.32, 2.86, z1 - 0.6], [s * 1.52, 2.8, z1 - 0.42], [s * 1.55, 2.6, z1 - 0.4]].map(p => p), [0.2, 0.42, 0.1]);
    if (!far) { wiper(M, S, [0.1, 1.2], [-0.4, 1.95], [[-0.22, 1.5], [-0.6, 2.35]]); wiper(M, S, [0.72, 1.2], [0.3, 1.95], [[0.44, 1.5], [0.12, 2.35]]); }
    B.tag(L.green, 0, 0, 2.61, 0.78, 0.115, { o: -0.04 }).tag(L.number, 0, 0.7, 1.28, 0.17, 0.08);
    if (!art) { unit(M, far ? { c: '#d3d8dc', r: 0.5 } : { c: '#d9dee2', r: 0.45 }, [0, 3.02, z1 - 2.45], [1.5, 0.32, 1.35], { e: 0.1, louvre: far ? 0 : 3 }); }
  }
  if (tail) {
    B.pane(S.back([[0, 1.28], [0.98, 1.3, 0.1], [0.95, 2.62, 0.1], [0, 2.66]]), '', { edge: 0.05 }); if (art) B.add(S.back([[0, 0.98], [1.0, 0.98], [1.0, 1.24], [0, 1.24]]), T);
    B.lamp(0.98, 1.12, 0.06, L.tail, { back: true }).lamp(0.98, 0.96, 0.06, L.brake, { back: true }).lamp(0.98, 0.82, 0.05, L.right, { back: true });
    B.tag(L.number, 0, 0.6, 1.4, 0.17, 0.08, { back: true }).tag(L.green, 2, 0, 2.5, 0.18, 0.09, { back: true, o: -0.05 });
  }
  // the doors: a frame of the body's colour round the tall glass; the windows, their upper parts to open
  for (const [a, b, n] of doors) B.door(a, b, 0.36, 2.5, { leaves: n, glass: [0.2, 0.14], r: 0.16, frame: art ? slot(4, '#c8181f', 0.25) : A });
  for (const s of ['r', 'l']) for (const [a, b] of win[s]) { B.pane(S.side(rect(a, b, 1.27, 2.5, 0.05)), s, { edge: 0.03 }); if (!far && b - a > 0.9) { B.add(S.lineS([[a + 0.03, 2.06], [b - 0.03, 2.06]], 0.028), L.frame, { fine: 1 }, s); } }
  for (const z of bog) { B.add(S.side([[z - 1.25, 0.3], [z - 1.12, 0.8, 0.12], [z + 1.12, 0.8, 0.12], [z + 1.25, 0.3]]), art ? D : A, far ? {} : { off: 0.035, rim: art ? D : A }); B.arch(z, 1.7, 0.56, 0.14); if (!far) { B.add(S.lineS([[z - 0.3, 0.68], [z + 0.3, 0.68]], 0.05), art ? D : A, { off: 0.05, rim: art ? D : A, fine: 1 }); } }
  for (const [a, b] of arts) B.add(S.sheet(rect(a, b, S.h0, S.h1)), null);
  if (!cab) B.add(S.sheet(rect(S.F.zc + 0.001, S.u1 + 1, S.h0, S.h1)), null); if (!tail) B.add(S.sheet(rect(S.u0 - 1, S.R.zc - 0.001, S.h0, S.h1)), null);
  B.skin(0.36, 2.55, { from: tail ? -1e9 : z0 + 0.03, to: cab ? S.F.zc + 0.6 : z1 - 0.03 });
  if (!far) { if (!cab) portal(M, B.S.prof, z1, 0.36); if (!tail) portal(M, B.S.prof, z0, 0.36); }
  B.bogies(bog, { r: 0.31, wb: 1.94 });
  if (!far) {
    const f1 = cab ? z1 - 2.27 : z1, f0 = z0 + (tail ? 0.12 : 0); B.saloon(f0, f1, 0.36, 2.55, { floor: { c: '#4d5358', r: 0.8, k: KIND.inside } }); for (const z of bog) B.well(z, 2.6, 0.36, 0.74, 0.6);
    B.plane(0.32, z0 + (tail ? 0.15 : 0), z1 - (cab ? 0.5 : 0), L.under, -1);
    for (const [a, b, n] of doors) { B.poles([[-0.66, a - 0.06], [-0.66, b + 0.06]], 0.36, 2.55); if (n > 1) B.poles([[0.1, (a + b) / 2]], 0.36, 2.55); }
  }
  return B;
}
export function t623(far) {
  const D = [[5.02, 5.8, 1], [0.8, 2.08, 2], [-2.1, -0.82, 2], [-7.42, -6.66, 1]];
  const B = ukvz(far, { H: 8.1, cab: true, tail: true, doors: D, bog: [3.75, -3.75], win: { r: [...FIVE(2.18, 4.92, 2), [-0.7, 0.68], ...FIVE(-6.56, -2.2, 3)], l: FIVE(-7.2, 5.72, 9) } }), M = B.M;
  if (far) { roofFar(B, [[0, 3.05, 0.3, 1.5, 0, 7.6, -1.9]]); pantograph3(M, 2.9, 3.1, '#a81e1c'); return B; }
  B.seats([[4.4, 0, 0.92, 0.47, -0.92], [3.6, 0, 0.92, 0.47, -0.92], [2.75, 0, 0.92, 0.47, -0.92], [1.6, 0, 0.92, 0.47], [0.2, 0, 0.92, 0.47, -0.92], [-1.2, 0, 0.92], [-3.0, 0, 0.92, 0.47, -0.92], [-3.85, 0, 0.92, 0.47, -0.92], [-4.7, 0, 0.92, 0.47, -0.92], [-5.6, 0, 0.92, 0.47, -0.92]], 0.36, { cloth: '#39528f', shell: '#3b4046' });
  B.stand([[0.1, 1.5, 1.5], [-0.3, 1.9, 0.4], [-0.1, -1.4, -1.5], [0.2, -6.9, 0.3], [-0.25, 5.1, 0.2]], 0.36);
  B.plate(L.green, 1, 3.3, 2.32, 0.42, 0.07, -1, -0.045).plate(L.number, 0, -0.05, 1.16, 0.15, 0.06).plate(L.number, 0, -0.05, 1.16, 0.15, 0.06, 1);
  pantograph(M, 2.9, 3.1, { look: { c: '#a81e1c', r: 0.45 }, top: 5.7 }); const G = c => ({ c, r: 0.75 });
  unit(M, G('#3a3e41'), [0, 3.07, 0.9], [1.4, 0.26, 1.5], { louvre: 3 }); unit(M, G('#4a4f52'), [0.2, 3.07, -0.8], [1.1, 0.34, 1.3], { louvre: 3 }); unit(M, G('#2f3335'), [0, 3.07, -2.6], [1.5, 0.3, 1.9], { fans: 2 }); unit(M, G('#55595c'), [-0.1, 3.07, -4.5], [1.2, 0.24, 1.3], { louvre: 2 });
  for (const s of [-1, 1]) M.tube(L.under, [[s * 0.82, 3.13, 2.2], [s * 0.86, 3.14, -1], [s * 0.82, 3.13, -5.6]], 0.03, 5); M.tube(L.under, [[0.3, 3.3, 2.4], [0.35, 3.24, 1.7], [0.2, 3.3, 1.5]], 0.025, 5, { soft: 3 });
  return B;
}
const PRF631 = [[1.18, 0.3], [1.25, 0.46], [1.25, 2.62], [1.21, 2.76], [1.0, 3.2], [0, 3.25]];
export function t631a(far) {
  const B = ukvz(far, { H: 5.6, cab: true, art: true, doors: [[2.52, 3.3, 1], [-1.75, -0.45, 2]], bog: [1.25], win: { r: [...FIVE(-0.35, 2.42, 2), ...FIVE(-5.45, -1.85, 3)], l: FIVE(-5.45, 3.22, 6) } }), M = B.M;
  if (far) { joint(B, -5.6, -5.96); pantograph3(M, -1.5, 3.4, '#a81e1c'); return B; } bellows(M, PRF631, -5.6, -5.96, 4, 0.36);
  B.seats([[1.9, 0, 0.92, 0.47, -0.92], [1.05, 0, 0.92, 0.47, -0.92], [0.2, 0, 0.92, 0.47, -0.92], [-0.9, 0, 0.92, 0.47], [-2.4, 0, 0.92, 0.47, -0.92], [-3.3, 0, 0.92, 0.47, -0.92], [-4.2, 0, 0.92, 0.47, -0.92]], 0.36, { cloth: '#39528f', shell: '#3b4046' });
  B.stand([[0, -1.3, -1.4], [-0.25, 2.8, 0.2], [0.1, -5.0, 2.8]], 0.36); B.plate(L.green, 1, 1.0, 2.36, 0.42, 0.07, -1, -0.045).plate(L.number, 0, -2.8, 1.18, 0.15, 0.06).plate(L.number, 0, -2.8, 1.18, 0.15, 0.06, 1);
  pantograph(M, -1.5, 3.4, { look: { c: '#a81e1c', r: 0.45 }, top: 5.7 }); unit(M, { c: '#4a4f52', r: 0.7 }, [0, 3.38, 2.0], [1.3, 0.12, 1.6], { fans: 2 }); unit(M, { c: '#4a4f52', r: 0.7 }, [0, 3.38, -4.0], [1.3, 0.1, 1.4], { fans: 1 }); return B;
}
export function t631b(far) {
  const B = ukvz(far, { H: 2.5, art: true, bog: [0], win: { r: FIVE(-2.38, 2.38, 3), l: FIVE(-2.38, 2.38, 3) } }); if (far) return B;
  B.seats([[1.1, 0, 0.92, 0.47, -0.92], [0.2, 0, 0.92, 0.47, -0.92], [-0.7, 0, 0.92, 0.47, -0.92]], 0.36, { cloth: '#39528f', shell: '#3b4046' }); unit(B.M, { c: '#4a4f52', r: 0.7 }, [0, 3.38, 0], [1.3, 0.12, 2.0], { fans: 2 }); return B;
}
export function t631c(far) {
  const B = ukvz(far, { H: 5.2, tail: true, art: true, doors: [[3.2, 4.5, 2], [-0.2, 1.1, 2], [-4.5, -3.74, 1]], bog: [-1.9], win: { r: [[4.6, 5.05], ...FIVE(1.2, 3.1, 2), ...FIVE(-3.64, -0.3, 3)], l: FIVE(-4.35, 5.05, 7) } }), M = B.M;
  if (far) { joint(B, 5.2, 5.56); return B; } bellows(M, PRF631, 5.2, 5.56, 4, 0.36);
  B.seats([[3.8, 0, 0.92, 0.47], [2.5, 0, 0.92, 0.47, -0.92], [1.7, 0, 0.92, 0.47, -0.92], [0.4, 0, 0.92, 0.47], [-1.2, 0, 0.92, 0.47, -0.92], [-2.1, 0, 0.92, 0.47, -0.92], [-3.0, 0, 0.92, 0.47, -0.92], [-4.0, 0, 0.92]], 0.36, { cloth: '#39528f', shell: '#3b4046' });
  B.stand([[0, 3.9, 1.5], [-0.2, 0.5, -1.4], [0.1, -4.2, 0.4]], 0.36); B.plate(L.number, 0, 2.15, 1.18, 0.15, 0.06).plate(L.number, 0, 2.15, 1.18, 0.15, 0.06, 1); unit(M, { c: '#4a4f52', r: 0.7 }, [0, 3.38, 1.6], [1.3, 0.12, 1.8], { fans: 2 }); unit(M, { c: '#4a4f52', r: 0.7 }, [0, 3.38, -2.0], [1.3, 0.12, 1.8], { fans: 2 }); return B;
}
// the bellows of a light model: one dark box
function joint(B, z0, z1) { B.M.now = [4, 0.5, (z0 + z1) / 2, 0]; B.M.box({ c: '#6b6d6e', r: 0.9 }, [0, 1.75, (z0 + z1) / 2], [2.38, 2.75, Math.abs(z1 - z0) + 0.04]); B.M.now = [0, 0, 0, 0]; }

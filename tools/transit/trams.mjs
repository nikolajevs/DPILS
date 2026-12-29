/* The trams of Daugavpils as they run in 2026, from photos of the city's own cars (transphoto.org, Wikimedia Commons):
   71-911 «City Star» (Tver, 2019, 8 cars), 71-623-02 (Ust-Katav, 2014, 8 cars), 71-631 (the same works, three sections, 4 cars),
   EVO1 (Pragoimex, 2023, 4 cars) and the pairs of Tatra T3D from Schwerin. The heads of the rails at y = 0. */
import { Body, GLASS, FARGLASS, grow, minus, rect, union } from './body.mjs';
import { KIND } from './mesh.mjs';
import { LOOK as L, bogie, card, mirror, pantograph, person, unit, wiper } from './parts.mjs';

const slot = (s, c, r = 0.28) => ({ s, c, r }), both = f => { for (const s of [-1, 1]) f(s); };
// a round lamp on an end of the skin: a dark well, the ring, the lens; at (x, y), both sides
function lamp(B, x, y, r, look, { E = B.S.F, ring = L.chrome, well = null } = {}) {
  const S = B.S, c = q => S.face(Array.from({ length: B.far ? 6 : 14 }, (_, i) => { const a = i / (B.far ? 6 : 14) * 2 * Math.PI; return [x + q * Math.cos(a), y + q * Math.sin(a)]; }), E);
  if (well && !B.far) B.add(c(r * 1.3), well); if (!B.far) B.add(c(r * 1.12), ring, { off: 0.008, rim: ring }); B.add(c(r), look, B.far ? {} : { off: 0.004 });
}
// the rounded cut in the skirt over a bogie, its middle at z
const arch = (S, z, w, y, r = 0.12) => S.side([[z - w / 2 - 0.1, -1], [z + w / 2 + 0.1, -1], [z + w / 2, y, r], [z - w / 2, y, r]]);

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
  for (const z of [3.25, -4.3]) { B.add(arch(S, z, 1.75, 0.6), null); if (!far) B.add(S.side(rect(z - 0.8, z + 0.8, 0.7, 0.735, 0.015)), { c: '#b3261e', r: 0.4 }, { off: 0.02, rim: { c: '#b3261e', r: 0.4 }, fine: 1 }); }
  for (const z of [-6.0, -3.0, 2.0, 5.3]) B.add(S.lineS([[z, 0.36], [z, 1.16]], 0.008), L.matt, { fine: 1 }, z > 5 ? '' : 'l');
  // the lamps
  lamp(B, 0.72, 1.19, 0.06, L.head); lamp(B, 0.9, 1.05, 0.055, L.head); lamp(B, 1.03, 1.18, 0.04, L.right.k ? { c: '#d9740f', r: 0.2 } : L.head);
  B.add(S.face([[0.62, 0.5], [0.98, 0.53], [0.98, 0.555], [0.62, 0.53]]), L.run); B.add(S.face([[0.72, 2.92], [0.8, 2.92], [0.8, 2.95], [0.72, 2.95]]), L.run, { fine: 1 });
  lamp(B, 0.95, 0.95, 0.065, L.tail, { E: S.R }); lamp(B, 0.95, 0.78, 0.065, L.brake, { E: S.R }); lamp(B, 0.95, 1.12, 0.055, { c: '#d9740f', r: 0.2 }, { E: S.R });
  B.add(S.face([[0, 2.98], [0.42, 2.98, 0.04], [0.36, 3.03, 0.02], [0, 3.03]]), L.matt);
  B.skin(0.36, 2.55, { to: 9 });
  cab(B, { z0: 5.25, z1: 7.2, floor: 0.62, y1: 2.5, dash: [6.95, 1.18, 0.62], seat: [0, 6.0], wall: 0.42 });
  if (far) { roofFar(B, [[0, 3.32, 0.3, 1.5, 0.25, 7.5]]); bogies(B, [3.25, -4.3]); pantograph3(M, 1.0, 3.3, '#b3201f'); return B; }
  // the saloon: the floor low, the seats two and one
  B.saloon(-7.9, 5.2, 0.36, 2.5);
  B.seats([[3.7, 0, 0.98, 0.52, -0.98], [2.9, 0, 0.98, 0.52, -0.98], [2.1, Math.PI, 0.98, 0.52, -0.98], [1.2, 0, 0.98, 0.52], [-0.3, 0, 0.98, 0.52], [-3.95, 0, 0.98, 0.52, -0.98], [-4.75, Math.PI, 0.98, 0.52, -0.98], [-5.6, 0, 0.98, 0.52, -0.98], [-6.4, 0, 0.98, 0.52, -0.98]], 0.36, { cloth: '#8d3a2c', shell: '#6a5a48' });
  B.stand([[0.2, 0.5, 1.6], [-0.25, -1.6, -0.6], [0.15, -3.0, 2.6], [-0.3, 4.6, 0.4]], 0.36);
  B.poles([[-0.72, 4.15], [-0.72, 0.5], [-0.72, -1.05], [-0.72, -2.3], [-0.72, -3.85], [-0.72, -7.0], [0.28, 3.3], [0.28, 0.9], [0.28, -1.3], [0.28, -4.4], [0.28, -6.0]], 0.36, 2.5);
  bogies(B, [3.25, -4.3], { r: 0.31 }); M.box(L.under, [0, 0.36, -0.5], [2.1, 0.16, 5.2]); M.box(L.under, [0, 0.36, 6.2], [1.9, 0.14, 2.6]); M.box(L.under, [0, 0.36, -6.8], [2.0, 0.14, 1.6]);
  // the mirrors, the wipers, the boards, the numbers
  both(s => mirror(M, [[s * 1.12, 2.62, 6.95], [s * 1.3, 2.72, 7.25], [s * 1.5, 2.66, 7.5], [s * 1.56, 2.45, 7.55]], [0.2, 0.4, 0.1]));
  wiper(M, S, [0.06, 1.34], [0.4, 2.0], [[0.3, 1.55], [0.52, 2.42]]);
  onFace(B, L.board, 0.72, 2.46, 0.09, 0.03, 0); onFace(B, L.number, 0.2, 1.48, 0.075, 0.012, 0, -0.62); onBack(B, L.number, 0.2, 1.42, 0.075, 0.012, 0, 0.6); onBack(B, L.board, 0.2, 2.5, 0.09, -0.02, 2);
  onSide(B, L.board, -2.05 + 0.4, 2.33, 0.34, 0.07, -0.03, 1); onSide(B, L.number, -1.67, 1.3, 0.13, 0.05, 0.004, 0); onSide(B, L.number, -2.0, 1.3, 0.13, 0.05, 0.004, 0, 1);
  // the roof
  unit(M, { c: '#4b5054', r: 0.7 }, [0, 3.3, -3.4], [1.5, 0.28, 2.1], { louvre: 3 }); unit(M, { c: '#5d6367', r: 0.6 }, [0, 3.3, -6.2], [1.5, 0.2, 1.9], { fans: 2 }); unit(M, { c: '#686e72', r: 0.6 }, [0, 3.3, 3.6], [1.3, 0.16, 1.4], { fans: 2 }); M.box(L.under, [0, 3.36, -1.5], [0.5, 0.08, 1.2], 0.02);
  pantograph(M, 1.0, 3.34, { look: { c: '#b3201f', r: 0.4 }, dir: 1, top: 5.8 });
  M.ball(L.chrome, [1.22, 2.86, 5.1], [0.03, 0.035, 0.035], 8, 6); M.ball(L.chrome, [-1.22, 2.86, 5.1], [0.03, 0.035, 0.035], 8, 6);
  return B;
}
// a card on the front, the back or a side of the skin, o out of it (− behind the glass)
function onFace(B, look, hw, y, hh, o, id, x = 0, E = B.S.F, dir = '+z') { if (B.far) return; const S = B.S, h = S.hy(y), p = S.at(S.ux(Math.abs(x) + (o > 0 ? 0 : 0), h, E), h); let z = p[2]; const q = S.at(S.ux(Math.min(S.half(h) * 0.98, Math.abs(x) + hw), h, E), h); if (o < 0) z = E.s > 0 ? Math.min(p[2], q[2]) : Math.max(p[2], q[2]); const lean = (S.at(S.ux(Math.abs(x), S.hy(y + hh), E), S.hy(y + hh))[2] - S.at(S.ux(Math.abs(x), S.hy(y - hh), E), S.hy(y - hh))[2]) / 2;
  const lk = { ...look, s: id }, z2 = o < 0 ? z : q[2], zc = z + E.s * o, za = z2 + E.s * o, a = dir === '+z' ? 1 : -1; const zl = o < 0 ? zc : x === 0 ? zc : (x * a < 0 ? za : S.at(S.ux(Math.abs(Math.abs(x) - hw), h, E), h)[2] + E.s * o), zr = o < 0 ? zc : x === 0 ? zc : (x * a < 0 ? S.at(S.ux(Math.abs(Math.abs(x) - hw), h, E), h)[2] + E.s * o : za);
  B.M.flat([[x - a * hw, y - hh, zl - lean], [x + a * hw, y - hh, zr - lean], [x + a * hw, y + hh, zr + lean], [x - a * hw, y + hh, zl + lean]], lk, [[0, 0], [1, 0], [1, 1], [0, 1]]); }
const onBack = (B, look, hw, y, hh, o, id, x = 0) => onFace(B, look, hw, y, hh, o, id, x, B.S.R, '-z');
function onSide(B, look, z, y, hw, hh, o, id, s = -1) { if (B.far) return; card(B.M, look, [s * (B.S.half(B.S.hy(y)) + o), y, z], hw, hh, s < 0 ? '-x' : '+x', id); }
/* the cab: the wall behind it (with a window), the floor, the desk, the driver on the seat */
function cab(B, { z0, z1, floor, y1, dash, seat: [sx, sz], wall = 0 }) {
  if (B.far) return; const M = B.M, w = B.S.half(1.2) - 0.05, [dz, dy, dd] = dash;
  M.box(L.wall, [w * 0.55, (floor + y1) / 2, z0], [w * 0.9, y1 - floor, 0.05]); M.box(L.dark, [-w * 0.1, (floor + 1.2) / 2 + 0.2, z0], [w * 0.4, 1.0, 0.04]); if (wall) M.box(L.wall, [-w + 0.1, (floor + y1) / 2, z0], [0.2, y1 - floor, 0.05]);
  M.flat([[-w, floor, z0], [-w, floor, z1], [-w * 0.72, floor, z1 + 0.55], [w * 0.72, floor, z1 + 0.55], [w, floor, z1], [w, floor, z0]], L.dark); M.flat([[-w * 0.9, y1, z0], [w * 0.9, y1, z0], [w * 0.8, y1, z1 - 0.5], [-w * 0.8, y1, z1 - 0.5]], L.dark);
  M.box(L.dash, [0, dy - 0.2, dz + dd / 2 - 0.05], [w * 1.62, 0.42, dd], 0.08); M.box(L.dash, [0, dy + 0.03, dz + 0.1], [0.9, 0.14, 0.24], 0.04); M.flat([[-0.26, dy + 0.06, dz - 0.022], [-0.26, dy - 0.02, dz - 0.032], [0.26, dy - 0.02, dz - 0.032], [0.26, dy + 0.06, dz - 0.022]].reverse(), L.screen);
  M.box(L.dark, [sx, floor + 0.2, sz], [0.3, 0.4, 0.3], 0.03); M.box(L.dark, [sx, floor + 0.46, sz + 0.03], [0.5, 0.12, 0.5], 0.05); M.box(L.dark, [sx, floor + 0.85, sz - 0.24], [0.48, 0.72, 0.12], 0.05); M.box(L.dark, [sx, floor + 1.3, sz - 0.26], [0.26, 0.18, 0.1], 0.04);
  person(M, sx, floor, sz + 0.03, 0, 0, { h: 0.5, driver: true, vest: '#2b3a55' });
}
const roofFar = (B, l) => { for (const [x, y, h, w, , len, z = -1] of l) B.M.box({ c: '#5d6367', r: 0.7 }, [x, y + h / 2, z], [w, h, len], 0, '-y'); };
const bogies = (B, zs, o = {}) => { for (const z of zs) bogie(B.M, z, B.far ? { low: true, seg: 9, ...o } : o); if (B.far) B.M.box(L.under, [0, 0.42, 0], [2.0, 0.3, B.S.L * 1.7]); };
function pantograph3(M, z, y, c, { dir = 1, top = 5.8 } = {}) { const k = { c, r: 0.5 }, kz = z + dir * 1.08, ky = y + 1.2; M.tube(k, [[0, y, z], [0, ky, kz]], 0.07, 4, { cap: false }); for (const s of [-1, 1]) M.tube(k, [[s * 0.1, ky, kz], [s * 0.3, top - 0.08, z]], 0.035, 3, { cap: false }); for (const e of [-0.17, 0.17]) M.tube(L.matt, [[-0.9, top - 0.18, z + e], [-0.62, top, z + e], [0.62, top, z + e], [0.9, top - 0.18, z + e]], 0.025, 3, { cap: false }); }
void [GLASS, FARGLASS, KIND, minus, grow];

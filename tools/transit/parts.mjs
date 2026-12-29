/* The pieces the models share: wheels and bogies, seats, handrails, people, mirrors, wipers, pantographs, plates. */
import * as THREE from 'three';
import { KIND, PART, shade } from './mesh.mjs';

const I = KIND.inside, at = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
export const LOOK = {
  black: { c: '#101214', r: 0.35 }, matt: { c: '#17191b', r: 0.85 }, rubber: { c: '#141414', r: 0.95 }, frame: { c: '#0d0f11', r: 0.3 }, under: { c: '#1d1f20', r: 0.9 }, steel: { c: '#8d9396', r: 0.45, m: 0.7 },
  iron: { c: '#4a453f', r: 0.8, m: 0.3 }, tread: { c: '#8b8f92', r: 0.35, m: 0.6 }, chrome: { c: '#d5dadd', r: 0.18, m: 0.9 }, head: { c: '#eef3f5', r: 0.12, m: 0.4, k: KIND.head }, run: { c: '#f4f7f8', r: 0.15, k: KIND.run },
  tail: { c: '#a3141b', r: 0.2, k: KIND.tail }, brake: { c: '#8c1015', r: 0.2, k: KIND.brake }, right: { c: '#d9740f', r: 0.2, k: KIND.right }, left: { c: '#d9740f', r: 0.2, k: KIND.left }, yellow: { c: '#e8bd12', r: 0.5 },
  shell: { c: '#a9a79f', r: 0.6, k: I }, floor: { c: '#565b60', r: 0.8, k: I }, wall: { c: '#c9c8c0', r: 0.6, k: I }, ceil: { c: '#dedfdc', r: 0.6, k: I }, strip: { c: '#f6f6f0', r: 0.5, k: KIND.strip }, pole: { c: '#e6b50e', r: 0.35, k: I }, dash: { c: '#24272a', r: 0.7, k: I }, dark: { c: '#2f3337', r: 0.7, k: I }, screen: { c: '#1b2a33', r: 0.2, k: KIND.screen },
  led: { c: '#ff9d1e', r: 0.35, k: KIND.board }, green: { c: '#6dff3a', r: 0.35, k: KIND.board }, white: { c: '#fff1d6', r: 0.35, k: KIND.board }, number: { c: '#f3f4f4', r: 0.5, k: KIND.number }, decal: { c: '#ffffff', r: 0.45, k: KIND.decal },
};
const L = LOOK;

/* a road wheel on the side s (−1 the right) at z: the tyre, the rim with its holes, the hub. twin: a pair of tyres; the
   rim of a driven axle lies deep in the tyre, that of a steered one stands out */
export function wheel(M, s, z, { r = 0.48, w = 0.28, x = 1.24, deep = false, steer = false, seg = 24, rim = { c: '#b9bdc0', r: 0.35, m: 0.75 }, holes = 10 } = {}) {
  M.as([steer ? PART.steer : PART.wheel, r, z, s * (x - w / 2)], () => {
    const X = o => s * (x - o), rr = r * 0.6;
    M.turn(L.rubber, [[r * 0.72, X(w)], [r * 0.97, X(w)], [r, X(w - 0.03)], [r, X(0.045)], [r * 0.965, X(0.012)], [r * 0.8, X(0)], [rr + 0.012, X(0.018)], [rr, X(0.03)]], r, z, seg, s);
    const d = deep ? 0.15 : 0.035, hub = r * 0.3;
    M.turn(rim, deep ? [[rr, X(0.03)], [rr - 0.012, X(d)], [hub, X(d + 0.005)], [hub, X(0.035)], [hub * 0.75, X(0.012)], [0, X(0.01)]] : [[rr, X(0.03)], [rr - 0.02, X(0.09)], [rr * 0.72, X(d)], [hub * 1.1, X(d + 0.01)], [hub, X(-0.01)], [hub * 0.7, X(-0.035)], [0, X(-0.04)]], r, z, seg, s);
    for (let k = 0; k < holes; k++) {   // the holes of the disc and the nuts round the hub
      const a = (k + 0.5) / holes * 2 * Math.PI, q = rr * 0.83, c = [X(deep ? d - 0.004 : 0.055), r + q * Math.cos(a), z + q * Math.sin(a)], e = r * 0.062, P = []; for (let i = 0; i < 8; i++) { const b = i / 8 * 2 * Math.PI; P.push([c[0], c[1] + e * Math.cos(b), c[2] + e * Math.sin(b)]); } M.flat(s > 0 ? P : P.reverse(), L.matt);
      const b = k / holes * 2 * Math.PI, t = hub * 1.22; M.box(L.steel, [X((deep ? d : d + 0.004) - 0.012), r + t * Math.cos(b), z + t * Math.sin(b)], [0.028, 0.03, 0.03], 0.006);
    }
  });
}
// the bogie of a tram: two axles wb apart, the wheels of the radius r, the side frames, the springs, the rail brake
export function bogie(M, z, { r = 0.31, wb = 1.85, x = 0.86, outside = true, seg = 20, look = L.iron, low = false } = {}) {
  for (const e of [-1, 1]) { const zz = z + e * wb / 2;
    for (const s of [-1, 1]) M.as([PART.wheel, r, zz, 0], () => { const X = o => s * (0.76 + 0.09 - o);
      if (low) return M.turn(L.iron, [[r, X(0.1)], [r, X(0)], [0, X(-0.02)]], r, zz, seg, s);
      M.turn(L.iron, [[r + 0.02, X(0.115)], [r + 0.018, X(0.095)], [r, X(0.09), L.tread], [r - 0.006, X(0), L.iron], [r * 0.86, X(0)], [r * 0.8, X(0.03)], [r * 0.45, X(0.035)], [r * 0.4, X(-0.02)], [0, X(-0.03)]], r, zz, seg, s);
      if (!low) for (let k = 0; k < 6; k++) { const a = k / 6 * 2 * Math.PI, q = r * 0.6; M.box(L.steel, [X(0.02), r + q * Math.cos(a), zz + q * Math.sin(a)], [0.02, 0.035, 0.035], 0.005); } });
    if (!low) M.as([PART.wheel, r, zz, 0], () => M.tube(L.iron, [[-0.75, r, zz], [0.75, r, zz]], 0.07, 8, { cap: false }));
  }
  if (low) { M.box(look, [0, r + 0.05, z], [1.9, 0.2, wb - 0.5], 0.03); return; }
  for (const s of [-1, 1]) { const X = s * (outside ? x + 0.13 : 0.6);
    M.slab(look, [[z - wb / 2 - 0.2, r - 0.08], [z - wb / 2 + 0.2, r - 0.09], [z - wb / 2 + 0.36, r + 0.02], [z + wb / 2 - 0.36, r + 0.02], [z + wb / 2 - 0.2, r - 0.09], [z + wb / 2 + 0.2, r - 0.08], [z + wb / 2 + 0.2, r + 0.1], [z + wb / 2 - 0.1, r + 0.2], [z - wb / 2 + 0.1, r + 0.2], [z - wb / 2 - 0.2, r + 0.1]], X - 0.05, X + 0.05);
    for (const e of [-0.28, 0.28]) { M.tube(L.under, [[X, r + 0.18, z + e], [X, r + 0.42, z + e]], 0.085, 10); }
    M.box(L.under, [s * 0.77, 0.11, z], [0.09, 0.09, wb - 2 * r - 0.35], 0.02); for (const e of [-0.25, 0.25]) M.box(look, [s * 0.77, 0.22, z + e], [0.06, 0.16, 0.06]);   // the rail brake
    M.tube(L.steel, [[X + s * 0.07, r + 0.06, z - 0.15], [X + s * 0.07, r + 0.3, z - 0.45]], 0.028, 6);
  }
  M.box(look, [0, r + 0.12, z], [1.7, 0.18, 0.4], 0.02);
}

// a seat for one: its foot at (x, y, z), looking along ry (0: forwards)
export function seat(M, x, y, z, ry = 0, { cloth = '#2c4f8c', shell = '#5d6368', h = 0.45, w = 0.44, grip = true, legs = true, plain = false } = {}) {
  const C = { c: cloth, r: 0.95, k: I }, S = { c: shell, r: 0.5, k: I };
  if (plain) return M.in(at(x, y, z, ry), () => { M.box(C, [0, h - 0.02, 0.03], [w - 0.02, 0.12, 0.42], 0, '-y'); M.box(C, [0, h + 0.36, -0.22], [w - 0.02, 0.66, 0.09], 0.03, '-y'); });   // seen only through a high window
  M.in(at(x, y, z, ry), () => {
    M.slab(S, [[-0.2, h - 0.05], [0.23, h - 0.05], [0.25, h - 0.015], [-0.17, h - 0.015], [-0.25, h + 0.5], [-0.285, h + 0.5]], -w / 2, w / 2);
    M.box(C, [0, h + 0.01, 0.03], [w - 0.03, 0.06, 0.4], 0.02);
    M.in(new THREE.Matrix4().makeRotationX(-0.14).setPosition(0, h + 0.29, -0.185), () => M.box(C, [0, 0, 0], [w - 0.04, 0.46, 0.05], 0.022));
    if (legs) M.box(S, [0, (h - 0.05) / 2, 0], [w - 0.16, h - 0.05, 0.2]);
    if (grip) M.tube(L.pole, [[-w / 2 + 0.02, h + 0.4, -0.25], [-w / 2 + 0.03, h + 0.56, -0.29], [w / 2 - 0.03, h + 0.56, -0.29], [w / 2 - 0.02, h + 0.4, -0.25]], 0.014, 5, { cap: false });
  });
}
/* a passenger: sitting on a seat with its foot at (x, y, z), or standing there, holding the rail. id: which of the
   places it is — the shader leaves out some of them in every vehicle, others each time */
const SKINS = ['#d9a789', '#c98f70', '#e2b598', '#b97f60'], HAIR = ['#2b2019', '#5b4229', '#8a6a42', '#1a1614', '#a8a29a', '#6d3b22'], TOPS = ['#27364d', '#5a2430', '#3c4a37', '#20242a', '#7a6a55', '#8b2f2b', '#46596b', '#c2b8a6', '#33506b', '#6a5b7b'], LEGS = ['#1f2530', '#2f3d55', '#25211e', '#474c52'];
let last = 7; const rnd = () => (last = (last * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
export function person(M, x, y, z, ry, id, { stand = false, h = 0.45, driver = false, vest = null, bust = false } = {}) {
  const skin = { c: pick(SKINS), r: 0.7, k: I }, hair = { c: pick(HAIR), r: 0.95, k: I }, top = { c: vest || pick(TOPS), r: 0.95, k: I }, leg = { c: pick(LEGS), r: 0.95, k: I }, shoe = { c: '#17130f', r: 0.8, k: I }, k = 0.95 + rnd() * 0.08, woman = rnd() < 0.5;
  M.as([PART.person, driver ? 0 : id, 0, 0], () => M.in(at(x, y, z, ry), () => {
    const hip = stand ? 0.92 * k : h + 0.1, b = hip + 0.02, lean = stand ? 0 : -0.06, sh = b + 0.5 * k, S = [0, 1].map(i => (i ? 1 : -1));
    M.grid([[0.15, 0.1, -0.02, 0], [0.165, 0.115, 0.12, lean * 0.3], [0.17, 0.12, 0.3, lean * 0.7], [0.2, 0.115, 0.42, lean], [0.13, 0.085, 0.5, lean], [0.055, 0.055, 0.53, lean]].map(([rx, rz, dy, dz]) => Array.from({ length: 7 }, (_, i) => { const a = i / 7 * 2 * Math.PI; return [rx * Math.cos(a), b + dy * k, dz + rz * Math.sin(a)]; })), top, { ring: true, flip: true });
    M.tube(skin, [[0, sh, lean], [0, sh + 0.12, lean + 0.01]], 0.05, 6, { cap: false });
    M.ball(skin, [0, sh + 0.2, lean + 0.02], [0.075, 0.108, 0.092], 8, 6); M.ball(hair, [0, sh + 0.225, lean - 0.002], [0.086, woman ? 0.115 : 0.1, 0.1], 8, 4, 0, woman ? 0.66 : 0.5);
    for (const s of S) {
      if (bust) { /* its legs are under the window */ } else if (stand) { M.tube(leg, [[s * 0.085, hip, 0], [s * 0.1, 0.48, 0.02], [s * 0.1, 0.07, 0]], [0.09, 0.07, 0.055], 6, { cap: false }); M.box(shoe, [s * 0.1, 0.045, 0.04], [0.09, 0.09, 0.26]); }
      else { M.tube(leg, [[s * 0.09, hip + 0.02, 0.02], [s * 0.1, hip + 0.03, 0.42], [s * 0.1, h - 0.02, 0.47], [s * 0.1, 0.08, 0.44]], [0.095, 0.085, 0.075, 0.055], 6, { cap: false, soft: 2 }); M.box(shoe, [s * 0.1, 0.045, 0.5], [0.09, 0.09, 0.26]); }
      const up = stand && s > 0, A = up ? [[s * 0.2, sh - 0.06, 0], [s * 0.27, sh + 0.12, 0.12], [s * 0.2, sh + 0.34, 0.2]] : driver ? [[s * 0.2, sh - 0.06, lean], [s * 0.26, sh - 0.3, 0.12], [s * 0.17, sh - 0.27, 0.42]] : [[s * 0.2, sh - 0.06, lean], [s * 0.215, sh - 0.32, 0.03], [s * 0.1, b + 0.13, 0.26]];
      M.tube(top, A, [0.056, 0.05, 0.036], 6, { soft: 2, cap: false }); M.ball(skin, A[2], [0.04, 0.045, 0.045], 5, 3);
    }
  }));
}
// a post from the floor to the ceiling with the red button on it
export function pole(M, x, y0, y1, z, button = true) { M.tube(L.pole, [[x, y0, z], [x, y1, z]], 0.017, 5, { cap: false }); if (button) M.box({ c: '#b3261e', r: 0.4, k: I }, [x, y0 + 1.25, z], [0.05, 0.09, 0.05]); }
export function rail(M, x, y, z0, z1, loops = 0) { M.tube(L.pole, [[x, y, z0], [x, y, z1]], 0.016, 5, { cap: false }); for (let i = 0; i < loops; i++) M.box(L.dark, [x, y - 0.1, z0 + (z1 - z0) * (i + 0.5) / loops], [0.02, 0.17, 0.07]); }

// a mirror on an arm: pts the arm, at its end the glass in its housing, turned to look back
export function mirror(M, pts, size, look = L.black, r = 0.025, yaw = 0) {
  M.tube(look, pts, r, 7, { soft: 5 }); const e = pts[pts.length - 1];
  M.in(at(e[0], e[1] - size[1] / 2 + 0.03, e[2], yaw), () => { M.box(look, [0, 0, 0], size, Math.min(...size) * 0.3); M.flat([[-size[0] * 0.42, -size[1] * 0.44, -size[2] / 2 - 0.002], [-size[0] * 0.42, size[1] * 0.44, -size[2] / 2 - 0.002], [size[0] * 0.42, size[1] * 0.44, -size[2] / 2 - 0.002], [size[0] * 0.42, -size[1] * 0.44, -size[2] / 2 - 0.002]], { c: '#9fb1bd', r: 0.03, m: 1 }); });
}
/* a wiper lying on the skin S: from its axle a to the tip b, both (x, y) on the end E, the blade across the arm's end */
export function wiper(M, S, a, b, blade, E = S.F) {
  const on = ([x, y], o) => { const h = S.hy(y), u = S.ux(Math.abs(x), h, E), p = S.at(u, h), n = S.normal(u, h), s = x < 0 ? -1 : 1; return [s * (p[0] + n[0] * o), p[1] + n[1] * o, p[2] + n[2] * o]; };
  M.tube(L.matt, [on(a, 0.02), on([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 0.055), on(b, 0.035)], [0.014, 0.011, 0.008], 5);
  const n = 5, P = []; for (let i = 0; i <= n; i++) P.push(on([blade[0][0] + (blade[1][0] - blade[0][0]) * i / n, blade[0][1] + (blade[1][1] - blade[0][1]) * i / n], 0.018)); M.tube(L.matt, P, 0.011, 4); M.box(L.matt, on(a, 0.012), [0.05, 0.05, 0.05], 0.012);
}
/* the half-pantograph: its foot on the roof at (z, y), up to the wire at top; its knee points along dir (1 forwards) */
export function pantograph(M, z, y, { look, dir = 1, top = 5.7, lower = 1.5, wide = 0.72 } = {}) {
  const foot = z, kn = [z + dir * lower * 0.72, y + 0.18 + lower * 0.69], head = [z - dir * 0.05, top - 0.05];
  M.box(L.under, [0, y + 0.06, z], [1.05, 0.05, 0.9], 0.01); for (const x of [-0.45, 0.45]) for (const e of [-0.36, 0.36]) M.tube({ c: '#7c3b24', r: 0.35 }, [[x, y - 0.06, z + e], [x, y + 0.05, z + e]], 0.045, 8);
  for (const x of [-0.45, 0.45]) M.tube(look, [[x, y + 0.11, z - 0.42], [x, y + 0.11, z + 0.42]], 0.028, 6);
  M.tube(look, [[-0.45, y + 0.16, foot], [0.45, y + 0.16, foot]], 0.035, 8);
  M.tube(look, [[0, y + 0.18, foot], [0, kn[1], kn[0]]], [0.075, 0.06, 0.05], 10);                                        // the lower arm
  M.tube(look, [[0.13, y + 0.16, foot - dir * 0.28], [0.07, kn[1] - 0.12, kn[0] - dir * 0.1]], 0.016, 6);                  // its guiding rod
  M.tube(L.steel, [[-0.22, y + 0.17, foot + dir * 0.36], [-0.22, y + 0.24, foot - dir * 0.2]], 0.035, 8);                  // the spring
  M.tube(look, [[-0.2, kn[1], kn[0]], [0.2, kn[1], kn[0]]], 0.045, 8);
  for (const s of [-1, 1]) M.tube(look, [[s * 0.16, kn[1], kn[0]], [s * 0.32, head[1] - 0.1, head[0]]], [0.028, 0.022], 7);  // the upper arms
  M.tube(L.steel, [[0.02, kn[1] + 0.06, kn[0]], [0.3, head[1] - 0.14, head[0] + dir * 0.06]], 0.009, 4);
  M.tube(look, [[-0.34, head[1] - 0.1, head[0]], [0.34, head[1] - 0.1, head[0]]], 0.02, 6);
  for (const e of [-0.17, 0.17]) { M.tube(L.matt, [[-wide - 0.2, top - 0.2, head[0] + e], [-wide - 0.12, top - 0.07, head[0] + e], [-wide + 0.06, top - 0.008, head[0] + e], [wide - 0.06, top - 0.008, head[0] + e], [wide + 0.12, top - 0.07, head[0] + e], [wide + 0.2, top - 0.2, head[0] + e]], 0.02, 6, { soft: 3 }); }
  for (const s of [-1, 1]) { M.tube(L.matt, [[s * 0.33, top - 0.06, head[0] - 0.17], [s * 0.33, top - 0.06, head[0] + 0.17]], 0.014, 5); M.tube(L.matt, [[s * (wide + 0.14), top - 0.09, head[0] - 0.17], [s * (wide + 0.14), top - 0.09, head[0] + 0.17]], 0.012, 5); }
}
/* the bellows of a joint from z0 (where they hang on this section: no turn) to z1 (the other one: the whole turn of the
   joint), prof the half section they follow, n folds; the plate of the turntable is in their floor at y */
export function bellows(M, prof, z0, z1, n, y, { look = { c: '#77797a', r: 0.9 }, into = 0.035, fold = 0.05 } = {}) {
  const half = [[prof[0][0] - 0.06, y - 0.08], ...prof.filter(p => p[1] > y + 0.02).map(p => [p[0], p[1]])], P = [...half, ...half.slice(0, -1).reverse().map(([x, h]) => [-x, h])], mid = 1.7, pivot = (z0 + z1) / 2, K = 2 * n;
  const at = (i, k, d) => { const [x, h] = P[i], w = Math.hypot(x, h - mid) || 1, t = into + (k % 2 ? 0 : fold) + d; return [x - x / w * t, h - (h - mid) / w * t, z0 + (z1 - z0) * k / K]; };
  for (const [d, lk, side] of [[0, look, 1], [0.04, { c: '#5a5c5d', r: 0.9, k: I }, -1]]) for (let k = 0; k < K; k++) for (let i = 0; i + 1 < P.length; i++) {
    const q = [at(i, k, d), at(i + 1, k, d), at(i + 1, k + 1, d), at(i, k + 1, d)], e = q[1].map((v, j) => v - q[0][j]), f = q[3].map((v, j) => v - q[0][j]); let m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...m) || 1, c = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2 - mid]; m = m.map(v => v / l * (Math.sign(m[0] * c[0] + m[1] * c[1]) * side || 1));
    const id = q.map((p, j) => { M.now = [PART.bend, (j < 2 ? k : k + 1) / K, pivot, 0]; return M.v(p, m, lk); }); M.tri(id[0], id[1], id[2]); M.tri(id[0], id[2], id[3]);
  }
  M.now = [PART.bend, 0.5, pivot, 0]; const R = prof[0][0] - 0.08, D = Array.from({ length: 16 }, (_, i) => [R * Math.cos(i / 16 * 2 * Math.PI), y + 0.004, pivot - R * Math.sin(i / 16 * 2 * Math.PI)]); M.flat(D, { c: '#4b5055', r: 0.7, k: I }); M.flat([...D].reverse().map(p => [p[0], y - 0.07, p[2]]), L.under); M.now = [0, 0, 0, 0];
}
/* a long cover on a roof: st — [z, its foot y, its top y, half width below, half width above]… from the front back; far:
   no rounding */
export function hood(M, look, st, far = false) {
  const row = ([z, y0, y1, w0, w1]) => { const h = y1 - y0, R = far ? [[w0, 0], [w1, 1], [0, 1.02]] : [[w0, 0], [w0 * 0.995, 0.3], [(w0 + w1) / 2 + 0.03, 0.72], [w1, 0.93], [w1 * 0.8, 1], [0, 1.03]]; return [...R, ...R.slice(0, -1).reverse().map(([x, k]) => [-x, k])].map(([x, k]) => [x, y0 + h * k, z]); };
  M.grid(st.map(row), look, { flip: true }); for (const [q, e] of [[st[0], 1], [st[st.length - 1], -1]]) if (q[2] - q[1] > 0.02) { const P = row(q); M.flat(e > 0 ? [...P].reverse().reverse() : [...P].reverse(), look); }
}
// the end of a section at a joint: a dark frame round its open cross-section
export function portal(M, prof, z, y, w = 0.17) {
  const half = [[prof[0][0], prof[0][1]], ...prof.slice(1)], P = [...half, ...half.slice(0, -1).reverse().map(([x, h]) => [-x, h])], n = P.length, inn = ([x, h]) => { const l = Math.hypot(x, h - 1.7) || 1; return [x - x / l * w * 1.3, Math.max(y - 0.02, h - (h - 1.7) / l * w * 1.3)]; };
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], q = [[a[0], a[1], z], [b[0], b[1], z], [...inn(b), z], [...inn(a), z]]; M.flat(q, L.matt); M.flat([...q].reverse(), L.matt); }
}
// a sheet of the roof: louvred box, or a plain one with a broken edge
export function unit(M, look, [cx, y0, cz], [sx, sy, sz], { e = 0.04, louvre = 0, fans = 0 } = {}) {
  M.box(look, [cx, y0 + sy / 2, cz], [sx, sy, sz], e, '-y');
  for (const s of [-1, 1]) for (let i = 0; i < louvre; i++) M.box(L.matt, [cx + s * (sx / 2 + 0.002), y0 + (sy - e) * (0.2 + 0.6 * i / Math.max(1, louvre - 1)), cz], [0.008, sy * 0.4 / louvre, (sz - 2 * e) * 0.86], 0);
  for (let i = 0; i < fans; i++) { const z = cz + (i - (fans - 1) / 2) * sz / fans; const P = []; for (let k = 0; k < 14; k++) { const a = -k / 14 * 2 * Math.PI, r = Math.min(sx, sz / fans) * 0.36; P.push([cx + r * Math.cos(a), y0 + sy + 0.004, z + r * Math.sin(a)]); } M.flat(P, L.matt); M.box(L.steel, [cx, y0 + sy + 0.008, z], [Math.min(sx, sz / fans) * 0.74, 0.012, 0.02]); M.box(L.steel, [cx, y0 + sy + 0.008, z], [0.02, 0.012, Math.min(sx, sz / fans) * 0.74]); }
}
/* a flat card: its middle c, half sizes, looking along +z or −z (s) or along ±x; uv from 0 to 1 the way it is read; kind:
   which of the decals (DECAL) or, on a board, which board */
export function card(M, look0, c, hw, hh, dir, id = 0) {
  const look = { ...look0, s: id };
  const r = dir === '+z' ? [1, 0] : dir === '-z' ? [-1, 0] : dir === '-x' ? [0, 1] : [0, -1], P = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  M.flat(P.map(([a, b]) => [c[0] + r[0] * a * hw, c[1] + b * hh, c[2] + r[1] * a * hw]), look, P.map(([a, b]) => [(a + 1) / 2, (b + 1) / 2]));
}
export { at, shade };

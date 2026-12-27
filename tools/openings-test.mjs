/* What shows of the rooms through the windows and the doors (src/render/openings.mjs). Run by npm test. */
import assert from 'node:assert/strict';
import { addHouse, houseOf, look, opens, shows } from '../src/render/openings.mjs';

let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, span = (a, b) => a + (b - a) * rnd();
// projection × view of an eye that looks along the level, column by column: near 0.1, the horizon in the middle
function view(x, y, z, yaw) {
  const t = Math.tan(33 * Math.PI / 180), a = 2.17, s = Math.sin(yaw), c = Math.cos(yaw), r = [c, 0, s], f = [s, 0, -c], d = v => v[0] * x + v[1] * y + v[2] * z;
  return [r[0] / (t * a), 0, 0, f[0], 0, 1 / t, 0, 0, r[2] / (t * a), 0, 0, f[2], -d(r) / (t * a), -y / t, 0, -d(f)];
}
const WALL = 0.4, FLOOR = 0.3, REACH = 120;
// a house of L × W metres turned by a, its corner at (X, Z), with windows and a door in every wall
function house(X, Z, a, L, W, storeys, at, shop) {
  const c = Math.cos(a), s = Math.sin(a), w = (u, v) => [X + u * c - v * s, Z + u * s + v * c], ring = e => [[e, e], [L - e, e], [L - e, W - e], [e, W - e]].flatMap(([u, v]) => w(u, v)), outer = ring(0), inner = ring(WALL), wins = [], doors = [];
  for (let i = 0; i < 4; i++) {
    const x1 = outer[2 * i], z1 = outer[2 * i + 1], x2 = outer[(2 * i + 2) % 8], z2 = outer[(2 * i + 3) % 8], l = Math.hypot(x2 - x1, z2 - z1), tx = (x2 - x1) / l, tz = (z2 - z1) / l, e = { x1, z1, tx, tz, nx: tz, nz: -tx };
    for (let f = 0; f < storeys; f++) for (let k = 1; k + 3 < l; k += 4) if (rnd() < 0.5) wins.push({ ...e, s0: k, s1: k + 1.4, y0: FLOOR + 3 * f + 0.9, y1: FLOOR + 3 * f + 2.3 });
    if (i === 1) doors.push({ ...e, x: x1 + tx * l / 2, z: z1 + tz * l / 2, w: 1.2, ht: 2.1 });
  }
  const h = addHouse({ outer, inner, wins, doors }, at, FLOOR, FLOOR + 3 * storeys, shop);
  // the triangles of a thing in the rooms: a box, as two triangles of its diagonals are enough to have its corners
  const thing = (u, v, y, d) => { const P = []; for (const [i, j, k] of [[0, 0, 0], [1, 0, 0], [1, 1, 1], [0, 1, 1], [0, 0, 1], [1, 1, 0]]) { const [x, z] = w(u + d * i, v + d * j); P.push(x, at + y + d * k, z); } return Float32Array.from(P); };
  return { h, wins, doors, shop, thing, w, L, W, H: 3 * storeys };
}
const IX = Uint16Array.of(0, 1, 2, 3, 4, 5);
const boxOf = P => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i++) { b[i % 3] = Math.min(b[i % 3], P[i]); b[3 + i % 3] = Math.max(b[3 + i % 3], P[i]); } return b; };
// whether the line from the eye to the point p goes through an opening of the house; far: through one whose glass is shut there too
function through(H, at, e, p, far) {
  for (const [q, door] of [...H.wins.map(q => [q, false]), ...H.doors.map(q => [q, true])]) {
    const ox = door ? q.x : q.x1, oz = door ? q.z : q.z1, a = (e[0] - ox) * q.nx + (e[2] - oz) * q.nz, b = (p[0] - ox) * q.nx + (p[2] - oz) * q.nz; if (a <= 0 || b >= 0) continue;
    const t = a / (a - b), x = e[0] + (p[0] - e[0]) * t, y = e[1] + (p[1] - e[1]) * t - at, z = e[2] + (p[2] - e[2]) * t, s = (x - ox) * q.tx + (z - oz) * q.tz; if ((!door || H.shop) && !far && Math.hypot(x - e[0], y + at - e[1], z - e[2]) > REACH) continue;
    if (door ? Math.abs(s) <= q.w / 2 && y >= FLOOR && y <= FLOOR + q.ht : s >= q.s0 && s <= q.s1 && y >= q.y0 && y <= q.y1) return true;
  }
  return false;
}

let seen = 0, left = 0, asked = 0;
for (let n = 0; n < 60; n++) {
  const at = span(-5, 90), H = house(1500 * n - 40000, span(-3000, 3000), span(0, 6.3), span(12, 60), span(8, 20), 1 + Math.floor(span(0, 5)), at, n % 3 === 0);   // every third is a shop: its doors are shut from afar too
  for (let m = 0; m < 12; m++) {
    const [cx, cz] = H.w(H.L / 2, H.W / 2), a = span(0, 6.3), r = span(0, 160), e = [cx + r * Math.cos(a), at + span(1, 12), cz + r * Math.sin(a)], yaw = Math.atan2(cx - e[0], -(cz - e[2])) + span(-0.5, 0.5), M = view(...e, yaw); look(...e, M, 0.1, REACH, null);
    for (let k = 0; k < 40; k++) {
      const d = span(0.1, 2), P = H.thing(span(WALL + 0.02, H.L - WALL - 2 * 1.42), span(WALL + 0.02, H.W - WALL - 2 * 1.42), span(FLOOR, FLOOR + H.H - d), d), home = houseOf(P, IX, 0, 6), B = boxOf(P); assert.equal(home, 2 * H.h, 'a thing in the rooms belongs to its house'); asked++;
      const drawn = shows(home, B, 0); if (!drawn) left++; if (drawn) assert(opens(home));
      const inside = r < 4;
      for (let q = 0; q < 6 && !drawn; q++) {   // nothing of what is left out may be seen
        const p = [P[3 * q], P[3 * q + 1], P[3 * q + 2]], w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15], x = (M[0] * p[0] + M[8] * p[2] + M[12]) / w, y = (M[5] * p[1] + M[13]) / w; if (w < 0.1 || Math.abs(x) > 1 || Math.abs(y) > 1) continue;
        assert(!inside, 'from within a house all of it is drawn'); assert(!through(H, at, e, p, false), 'what shows through an opening is drawn'); seen++;
      }
    }
  }
  // what stands in the wall is known as such, what stands before the house is not of it
  const { x1, z1, tx, tz, nx, nz } = H.doors[0], quad = v => Float32Array.from([0, 1, 1, 0, 0, 1].flatMap((s, i) => [x1 + tx * (3 + s) + nx * v, at + 1 + (i > 2 ? 1 : 0), z1 + tz * (3 + s) + nz * v]));
  assert.equal(houseOf(quad(-0.2), IX, 0, 6), 2 * H.h + 1); assert.equal(houseOf(quad(0.05), IX, 0, 6), 2 * H.h + 1); assert.equal(houseOf(quad(0.3), IX, 0, 6), -1);
}
assert(left > asked / 4, 'most of the rooms are left out');
console.log(`openings: ok (${Math.round(100 * left / asked)} % of the things in the rooms left out, ${seen} of their corners asked about)`);

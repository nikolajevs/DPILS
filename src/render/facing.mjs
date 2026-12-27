/* ---------- the triangles that face away ----------
   A video card works out every corner of a triangle before it learns that the triangle shows its back and draws nothing.
   In the rooms of a house more than half do: the walls of the far side of each room, the floors of all the storeys over
   the eye, two thirds of every box of furniture. So the indices of a mesh are put in the order of where their triangles
   face (faceRuns), and are cut into short runs that face one way; a run whose triangles all face away from the eye is
   left out of the draw (facesAway). It is the very test of the video card, so the picture is the same.

   A run knows its cone: the mean of its normals (axis), the angle that holds all of them (cos, sin) and how far the
   planes of its triangles lie from the middle of its box, the least of them (deep). The eye at q from that middle sees no
   front if q · n < deep for every normal n in the cone. Most runs are walls, one normal for all: that is one plane then.
   Used by cover (src/render/culling.js); tools/facing-test.mjs checks it. */
const RUN = 64;           // the triangles of a run
const WAYS = 10;          // the ways a triangle may face: eight round the horizon, up, down
const FLAT = 0.7;         // the height of a normal from which it faces up
const SLACK = 0.01;       // metres: what the rounding of the corners may move a plane
let N = new Float64Array(0), WAY = new Uint8Array(0), OUT = new Uint32Array(0), KEY = new Float64Array(0);

// round the horizon the ways follow one another: those that face the eye come one after another too. (Turned by a sixteenth
// of the circle: a wall that runs due north stays in one way whatever the rounding does to its normal)
function wayOf(nx, y, nz) {
  if (y > FLAT) return 8; if (y < -FLAT) return 9;
  const x = 0.9239 * nx - 0.3827 * nz, z = 0.3827 * nx + 0.9239 * nz, quarter = z >= 0 ? (x >= 0 ? 0 : 1) : x < 0 ? 2 : 3, u = Math.abs(x), v = Math.abs(z);
  return 2 * quarter + ((quarter & 1 ? u > v : v > u) ? 1 : 0);
}

/* The triangles of each way in OUT by the place of their middles: cells of 4 × 3 × 4 m along a curve that keeps neighbours
   together (Morton's: the bits of the three numbers by turns), those of one cell as they came */
const spread = v => { v = (v | v << 16) & 0x30000ff; v = (v | v << 8) & 0x300f00f; v = (v | v << 4) & 0x30c30c3; return (v | v << 2) & 0x9249249; };
function placed(P, ix, first) {
  const n = ix.length / 3; if (KEY.length < n) KEY = new Float64Array(n); let x0 = Infinity, y0 = Infinity, z0 = Infinity;
  for (let j = 0; j < 3 * n; j++) { const v = 3 * ix[j]; if (P[v] < x0) x0 = P[v]; if (P[v + 1] < y0) y0 = P[v + 1]; if (P[v + 2] < z0) z0 = P[v + 2]; }
  for (let w = 0; w < WAYS; w++) {
    const K = KEY.subarray(first[w], first[w + 1]);
    for (let i = 0; i < K.length; i++) {
      const t = OUT[first[w] + i], a = 3 * ix[3 * t], b = 3 * ix[3 * t + 1], c = 3 * ix[3 * t + 2], at = (e, o, s) => Math.min(511, Math.floor(((P[a + e] + P[b + e] + P[c + e]) / 3 - o) / s));
      K[i] = ((spread(at(0, x0, 4)) << 2 | spread(at(1, y0, 3)) << 1 | spread(at(2, z0, 4))) >>> 0) * 4194304 + t;
    }
    K.sort(); for (let i = 0; i < K.length; i++) OUT[first[w] + i] = K[i] % 4194304;
  }
}

/* Puts the triangles of ix (its indices, in place) in the order of where they face, those of one way as they came: what
   lies in one plane is painted in its old order. P: the corners, x y z in world metres. rooms: those of one way are put
   by their place too (placed), so that a run is what stands together, a corner of a room, not a strip of the whole house.
   → { at: where each run begins and the last one ends, cone: the 9 numbers of each run (axis, cos, sin, middle, deep) } */
function faceRuns(P, ix, rooms = false) {
  const n = ix.length / 3, first = new Uint32Array(WAYS + 1);
  if (WAY.length < n) { N = new Float64Array(3 * n); WAY = new Uint8Array(n); OUT = new Uint32Array(3 * n); }
  for (let t = 0, j = 0; t < n; t++, j += 3) {
    const a = 3 * ix[j], b = 3 * ix[j + 1], c = 3 * ix[j + 2], ax = P[a], ay = P[a + 1], az = P[a + 2];
    const ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.sqrt(x * x + y * y + z * z);
    if (l > 0) { x /= l; y /= l; z /= l; }   // a triangle of no size draws nothing: its normal is 0
    N[j] = x; N[j + 1] = y; N[j + 2] = z; first[(WAY[t] = wayOf(x, y, z)) + 1]++;
  }
  for (let w = 0; w < WAYS; w++) first[w + 1] += first[w];
  const next = first.slice(), at = [];
  for (let t = 0; t < n; t++) OUT[next[WAY[t]]++] = t;
  if (rooms) placed(P, ix, first);
  for (let w = 0; w < WAYS; w++) { const a = first[w], m = first[w + 1] - a, k = Math.ceil(m / RUN); for (let i = 0; i < k; i++) at.push(a + Math.floor(i * m / k)); }
  at.push(n);
  const old = ix.slice(), runs = at.length - 1, cone = new Float64Array(9 * runs);
  for (let r = 0, o = 0; r < runs; r++, o += 9) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, ax = 0, ay = 0, az = 0;
    for (let i = at[r]; i < at[r + 1]; i++) {
      const j = 3 * OUT[i]; ax += N[j]; ay += N[j + 1]; az += N[j + 2];
      for (let e = 0; e < 3; e++) {
        const v = ix[3 * i + e] = old[j + e], x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
    }
    const l = Math.sqrt(ax * ax + ay * ay + az * az) || 1, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2; ax /= l; ay /= l; az /= l;
    let cos = 1, deep = Infinity;
    for (let i = at[r]; i < at[r + 1]; i++) {
      const j = 3 * OUT[i], x = N[j], y = N[j + 1], z = N[j + 2]; if (!x && !y && !z) continue; const v = 3 * old[j];
      cos = Math.min(cos, x * ax + y * ay + z * az); deep = Math.min(deep, (P[v] - cx) * x + (P[v + 1] - cy) * y + (P[v + 2] - cz) * z);
    }
    cone[o] = ax; cone[o + 1] = ay; cone[o + 2] = az; cone[o + 3] = cos; cone[o + 4] = Math.sqrt(Math.max(0, 1 - cos * cos)); cone[o + 5] = cx; cone[o + 6] = cy; cone[o + 7] = cz; cone[o + 8] = deep - SLACK;
  }
  for (let r = 0; r <= runs; r++) at[r] *= 3;
  return { at: Int32Array.from(at), cone };
}

// whether every triangle of the run whose cone lies at o shows its back to the eye at (x, y, z), and to any eye within `about` metres of it
function facesAway(C, o, x, y, z, about = 0) {
  const cos = C[o + 3]; if (cos <= 0) return false;
  const qx = x - C[o + 5], qy = y - C[o + 6], qz = z - C[o + 7], d = qx * C[o] + qy * C[o + 1] + qz * C[o + 2], side = Math.sqrt(Math.max(0, qx * qx + qy * qy + qz * qz - d * d));
  if (d * C[o + 4] >= side * cos) return false;   // the eye is in the cone itself
  return d * cos + side * C[o + 4] < C[o + 8] - about;
}

export { RUN as FACE_RUN, faceRuns, facesAway };

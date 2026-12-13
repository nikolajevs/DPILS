/* The gates in the street fences of the private houses: fences.js entries [house id, x0, z0, x1, z1, 3, flags],
   written by tools/fences.mjs across the opening between the end posts of two street runs, the front towards the
   street as theirs. flags: 1 the gate stands open, 2 the wicket is at the (x1, z1) end.
   The page draws them (src/landmarks/fences.js) and the game server (server/world.mjs) and the check of
   tools/fences.mjs take their leaves from here, so all three agree where a gate is shut and where it stands open. */

const GATE = 3;           // the side code of a gate in fences.js
const WICKET = 1.3;       // the wicket between post centres: 1.07 m clear between the posts for a body of 0.45 m
const WITH_WICKET = 4.4;  // a narrower opening has a gate alone, and it always stands open

// a stable number in [0, 1) for a place and a key
function h01(x, z, k) {
  let n = Math.imul(Math.round(x * 100), 73856093) ^ Math.imul(Math.round(z * 100), 19349663) ^ Math.imul(k + 1, 83492791);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/* The plan of a gate: the post between the gate and its wicket, and the leaves, each [hinge x, z, free end x, z,
   wicket]. A shut leaf lies along the opening; an open one is turned into the yard. With the gate open the wicket
   stays shut; with the gate shut the wicket stands open, turned in behind the gate. a..b: the gate between its
   posts, mid its middle and wicket the middle of the wicket (null without one), in metres along the opening. */
function gatePlan(g) {
  const [, x0, z0, x1, z1, , flags] = g;
  const w = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / w, tz = (z1 - z0) / w, nx = -tz, nz = tx;
  const open = !!(flags & 1), atEnd = !!(flags & 2);
  const at = s => [x0 + tx * s, z0 + tz * s];
  // a leaf hung at s along the opening, shut towards dir (±1), turned by deg into the yard
  const leaf = (s, dir, len, deg, wicket) => {
    const a = deg * Math.PI / 180, ux = dir * tx * Math.cos(a) + nx * Math.sin(a), uz = dir * tz * Math.cos(a) + nz * Math.sin(a);
    const [hx, hz] = at(s);
    return [hx, hz, hx + ux * len, hz + uz * len, wicket];
  };
  const posts = [], leaves = [];
  let a = 0, b = w;
  if (w >= WITH_WICKET) {
    const m = atEnd ? w - WICKET : WICKET, dir = atEnd ? 1 : -1;
    posts.push(at(m));
    leaves.push(leaf(m + dir * 0.1, dir, WICKET - 0.22, open ? 0 : 98 + 14 * h01(x0, z0, 1), 1));
    if (atEnd) b = m; else a = m;
  }
  const span = b - a, deg = open ? 70 + 14 * h01(x0, z0, 2) : 0;
  if (span > 2.6) {
    const len = (span - 0.25) / 2;
    leaves.push(leaf(a + 0.1, 1, len, deg + 3 * h01(x0, z0, 3), 0), leaf(b - 0.1, -1, len, deg, 0));
  } else leaves.push(leaf(a + 0.1, 1, span - 0.22, deg, 0));
  return { w, tx, tz, a, b, mid: (a + b) / 2, wicket: w >= WITH_WICKET ? (atEnd ? w - WICKET / 2 : WICKET / 2) : null, posts, leaves };
}

export { GATE, WICKET, WITH_WICKET, gatePlan, h01 };

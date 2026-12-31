import { scene } from '../render/renderer.js';
import { M_ASPH, M_PAVE } from './data.js';

/* ---------- the floors that lie outside the street layer ----------
   The forecourt of a fuel station, the yard of a depot, the floor of a square, the corner of a crossing filled with asphalt out
   to its round kerb: the landmarks (src/landmarks/) lay asphalt and paving of their own, and roadHeightAt knows the carriageways
   alone. What asks where the asphalt ends (the sand and the leaves along the kerbs, src/world/litter.js) found a kerb where the
   one asphalt runs on into the other. So these floors are read from what is drawn, once: when all of them lie and before they
   are cut into tiles (src/main.js). Only the flush ones: what is raised is known to walkH. */
const C = 16, FLUSH = 0.06;   // m: the cells they are looked up by; the most a floor lies over the ground
const ROADS = -34;            // the place of the carriageways in the order of drawing: a floor over it hides them
let T = new Float32Array(0), cells = null;   // eight numbers a triangle: its corners x, z, what it is (1 asphalt, 3 paving), its place in the order

function readFloors() {
  const out = []; cells = new Map();
  scene.traverse(o => {
    const kind = o.material === M_ASPH ? 1 : o.material === M_PAVE ? 3 : 0, g = o.geometry; if (!kind || !o.isMesh || !g.index || o.userData.sheet) return;
    const P = g.attributes.position.array, I = g.index.array, [ox, oy, oz] = o.matrixWorld.elements.slice(12);
    for (let i = 0; i < I.length; i += 3) {
      const a = 3 * I[i], b = 3 * I[i + 1], c = 3 * I[i + 2]; if (oy + Math.max(P[a + 1], P[b + 1], P[c + 1]) > FLUSH) continue;
      const ax = ox + P[a], az = oz + P[a + 2], bx = ox + P[b], bz = oz + P[b + 2], cx = ox + P[c], cz = oz + P[c + 2], id = out.length;
      if (Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) < 1e-6) continue; out.push(ax, az, bx, bz, cx, cz, kind, o.renderOrder);
      for (let u = Math.floor(Math.min(ax, bx, cx) / C); u <= Math.floor(Math.max(ax, bx, cx) / C); u++) for (let v = Math.floor(Math.min(az, bz, cz) / C); v <= Math.floor(Math.max(az, bz, cz) / C); v++) { const k = u * 65536 + v, l = cells.get(k); if (l) l.push(id); else cells.set(k, [id]); }
    }
  });
  T = Float32Array.from(out);
}
/* The floors of the rectangle: null where there are none, else the question for a point in it. Its answer: 0 none, 1 asphalt, 3 paving,
   that of the uppermost; +8 where it hides the carriageway */
function floorsIn(x0, z0, x1, z1) {
  let L = null;
  if (cells) for (let u = Math.floor(x0 / C); u <= Math.floor(x1 / C); u++) for (let v = Math.floor(z0 / C); v <= Math.floor(z1 / C); v++) for (const i of cells.get(u * 65536 + v) || []) {
    if (Math.min(T[i], T[i + 2], T[i + 4]) <= x1 && Math.max(T[i], T[i + 2], T[i + 4]) >= x0 && Math.min(T[i + 1], T[i + 3], T[i + 5]) <= z1 && Math.max(T[i + 1], T[i + 3], T[i + 5]) >= z0) (L ||= new Set()).add(i);
  }
  if (!L) return null; const ids = [...L].sort((a, b) => T[b + 7] - T[a + 7]);
  return (x, z) => {
    for (const i of ids) {
      const a = (T[i + 2] - T[i]) * (z - T[i + 1]) - (x - T[i]) * (T[i + 3] - T[i + 1]), b = (T[i + 4] - T[i + 2]) * (z - T[i + 3]) - (x - T[i + 2]) * (T[i + 5] - T[i + 3]), c = (T[i] - T[i + 4]) * (z - T[i + 5]) - (x - T[i + 4]) * (T[i + 1] - T[i + 5]);
      if (a >= 0 && b >= 0 && c >= 0 || a <= 0 && b <= 0 && c <= 0) return T[i + 6] + (T[i + 7] > ROADS ? 8 : 0);
    }
    return 0;
  };
}

export { floorsIn, readFloors };

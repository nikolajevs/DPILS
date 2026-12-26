/* ---------- arrays given back at once ----------
   An array nobody needs any more stays in memory until the browser looks for what is unused, and while the city is built
   it looks rarely: at the ground cut into tiles the page held 600 MB of arrays that were copied already. The arrays named
   here are given back on the spot: their buffer is moved into an empty one (ArrayBuffer.transfer; a browser without it,
   Safari before 17.4, frees them when it finds them, as before).
   Only for arrays that nothing reads again and that have their buffer to themselves: one read later is empty. */
function letGo(...arrays) {
  for (const a of arrays) { const b = a && a.buffer; if (b && b.byteLength && b.transfer) b.transfer(0); }
}

// the arrays a geometry is drawn from
const arraysOf = g => [...Object.values(g.attributes), g.index].map(a => a && (a.isInterleavedBufferAttribute ? a.data.array : a.array)).filter(Boolean);
// the buffers that more than one geometry under root is drawn from: not to be let go with one of them
function sharedBuffers(root) {
  const seen = new Map(), shared = new Set();
  root.traverse(o => { const g = o.geometry; if (g) for (const { buffer } of arraysOf(g)) { const was = seen.get(buffer); if (!was) seen.set(buffer, g); else if (was !== g) shared.add(buffer); } });
  return shared;
}
// a geometry that was copied and is drawn no more
function letGoGeometry(g, shared) { letGo(...arraysOf(g).filter(a => !shared.has(a.buffer))); }

/* A long list of triangles (corners by their numbers) in one array of its own; most: how many numbers to expect. A plain
   list grows by copying itself: the lists of the depth grids left 150 MB of such copies behind them. */
class Tris {
  constructor(most) { this.a = new Uint32Array(Math.max(3, most)); this.n = 0; }
  push(a, b, c) {
    if (this.n + 3 > this.a.length) { const was = this.a; this.a = new Uint32Array(was.length * 2); this.a.set(was); letGo(was); }
    this.a[this.n++] = a; this.a[this.n++] = b; this.a[this.n++] = c;
  }
  get list() { return this.a.subarray(0, this.n); }
}

export { Tris, letGo, letGoGeometry, sharedBuffers };

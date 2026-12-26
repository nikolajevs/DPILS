/* ---------- the furniture of the rooms along the corridors of the university ----------
   For the plans of its buildings (du-main-plan.mjs, du-parades-plan.mjs). A room lies between a0 and a1 along the wing, from
   its window wall w to the wall of the corridor c (e: the way from one to the other, 1 or −1). flip: its door and its
   blackboard are at the end a1. s runs along the room from that end, t from the windows to the corridor; the way from the
   door to every part of the room stays free. chairs, pc: what du-in.js draws with a desk, nothing solid. */
function furnish(view, room, { a0, a1, w, c, e, flip, k }) {
  const L = a1 - a0, W = Math.abs(c - w), kind = room.kind, n = room.n;
  const put = (what, s0, s1, t0, t1, ht, face, o = {}) => { const a = flip ? [a1 - s1, a1 - s0] : [a0 + s0, a0 + s1], d = e > 0 ? [w + t0, w + t1] : [w - t1, w - t0]; view.thing(k, what, ...a, ...d, ht, { face: face && [face[0] * (flip ? -1 : 1), face[1] * e], n, ...o }); };
  const cols = W > 6 ? [0.55, 2.65, 4.45] : [0.55, 2.75], TO = [-1, 0], CORR = [0, 1];
  if (kind === 'class' || kind === 'pc') {
    const pc = kind === 'pc', step = 1.62;
    if (L < 5) { put('table', L / 2 - 0.5, L / 2 + 0.5, 1.2, 3.4, 0.75, null, { chairs: 6 }); put('board', 0.07, 0.13, 1.2, 3.2, 1.2, [1, 0], { up: 0.9 }); return; }
    for (let s = 2.7; s + 1.3 < L; s += step) for (const t of cols) put('desk', s, s + 0.55, t, t + 1.25, 0.75, [1, 0], { chairs: 2, pc });
    put('board', 0.07, 0.13, W / 2 - 1.7, W / 2 + 1.2, 1.2, [1, 0], { up: 0.9 }); put('desk', 1, 1.6, 0.7, 2, 0.75, TO, { chairs: 1, pc: true });
    if (L > 7.5) put('shelf', L - 0.5, L - 0.08, 0.6, 2.2, 2, TO);
  } else if (kind === 'office') {
    for (let s = 1.7; s + 0.7 < L; s += 2.6) put('desk', s, s + 0.7, 0.5, 1.9, 0.75, [1, 0], { chairs: 1, pc: true });
    put('shelf', L - 0.48, L - 0.08, 2.6, Math.min(4.4, W - 1.2), 2, TO); if (L > 5) put('table', L - 2.3, L - 1.4, 3, 4, 0.75, null, { chairs: 4 });
  } else if (kind === 'lab') {
    for (let s = 2.6; s + 1.4 < L; s += 2.1) put('bench', s, s + 0.9, 0.5, Math.min(4.6, W - 1.5), 0.9, [1, 0], { lab: true });
    put('board', 0.07, 0.13, W / 2 - 1.7, W / 2 + 0.6, 1.2, [1, 0], { up: 0.9 }); put('desk', 1, 1.6, 0.7, 2, 0.75, TO, { chairs: 1, pc: true }); put('case', L - 0.55, L - 0.08, 0.6, 3.6, 2.1, TO);
  } else if (kind === 'wc') {
    const m = Math.min(5, Math.floor((W - 1.4) / 0.95)); for (let i = 0; i < m; i++) put('cabin', L - 1.5, L - 0.08, 0.3 + i * 0.95, 1.25 + i * 0.95, 2.05, TO);
    for (let i = 0; i < 3; i++) put('basin', 0.08, 0.55, 0.5 + i * 0.9, 1.05 + i * 0.9, 0.86, [1, 0]);
  } else if (kind === 'store') { put('shelf', L - 0.5, L - 0.08, 0.5, W - 1.4, 2.1, TO); put('shelf', 0.08, 0.5, 0.4, W - 2.2, 2.1, [1, 0]); }
  else if (kind === 'cloak') { for (let t = 0.9; t < W - 2.4; t += 1.5) put('hangers', 1, L - 0.9, t, t + 0.4, 1.7, CORR); }
  else if (kind === 'shop') { put('counter', 2.2, L - 1.4, W - 2.7, W - 2.1, 1.05, CORR, { desk: true }); put('books', 1.4, L - 0.6, 0.1, 0.5, 2, CORR); }
  else if (kind === 'gate') { put('sofa', 0.3, 1.1, 1.2, 3.4, 0.8, [1, 0]); put('plant', L - 0.8, L - 0.2, 0.4, 1, 1.6); }
}

export { furnish };

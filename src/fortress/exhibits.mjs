/* ---------- what stands in the halls of the arsenals and of the smithy (hall-plans.mjs, drawn by exhibits.js) ----------
   The museum of technology shows motorcycles, bicycles, engines on timbers and old cars along its walls, as on photographs
   of 2022; here they are of no make. The Rothko centre has plinths with ceramics and a bench here and there, the smithy
   what a smith left. The middle of every hall is free: everything stands along the walls.
   KINDS: half the length, half the width and the height of a thing: what stops a body, a bullet and a look.
   [the hall, the storey, the wall (0, 1: across from a0, a1; 2: the middle), where along it, the kind, a seed]. A thing
   lies along its wall; turn: across it. */
const KINDS = {
  moto: [1.0, 0.36, 0.95], bike: [0.86, 0.28, 0.9], engine: [0.62, 0.5, 1.25], press: [0.45, 0.45, 1.7], car: [2.05, 0.86, 1.6], case: [0.62, 0.3, 1.95], plinth: [0.21, 0.21, 1.1], bench: [0.85, 0.24, 0.46],
  hearth: [1.15, 0.8, 0.85], anvil: [0.36, 0.26, 0.86], work: [1.1, 0.36, 0.9], rubble: [1.1, 0.6, 0.4], beams: [1.6, 0.35, 0.5], barrel: [0.32, 0.32, 0.88], cart: [0.62, 0.2, 1.2]
};
const N = -13.8, S = -4.4, eng = [];   // north and south of the enfilade
const row = (room, wall, at, kinds, seed) => kinds.forEach((k, i) => eng.push([room, 0, wall, at + (i - (kinds.length - 1) / 2) * (k === 'bike' ? 2.05 : k === 'engine' ? 2.2 : 2.45), k, seed + i]));
row(1, 0, S, ['bike', 'bike', 'bike'], 1); row(1, 1, N, ['engine', 'engine'], 4); row(2, 0, S, ['moto', 'moto'], 7); row(2, 1, N, ['engine', 'press'], 9); row(3, 0, N, ['car'], 12); row(3, 1, S, ['moto', 'case'], 14);
row(4, 0, S, ['bike', 'bike', 'bike'], 17); row(4, 1, N, ['moto', 'moto'], 21); row(5, 0, N, ['engine', 'engine'], 24); row(5, 1, S, ['car'], 27); row(6, 0, S, ['case', 'moto'], 30); row(6, 1, N, ['press', 'engine'], 33);
row(10, 0, N, ['moto', 'moto'], 36); row(10, 1, S, ['engine', 'press'], 39); row(11, 0, S, ['car'], 42); row(11, 1, N, ['bike', 'bike', 'bike'], 44); row(12, 0, N, ['engine', 'engine'], 48); row(12, 1, S, ['moto', 'case'], 51);
row(13, 0, S, ['press', 'engine'], 54); row(13, 1, N, ['car'], 57); row(14, 0, N, ['case', 'moto'], 60); row(14, 1, S, ['bike', 'bike', 'bike'], 63); row(15, 0, N, ['engine', 'engine'], 67); row(15, 1, S, ['moto', 'moto'], 70);
for (const [r, w, b, s] of [[2, 0, -9.05 - 3.05, 80], [4, 1, -9.05 + 3.05, 82], [6, 0, -9.05 - 3.05, 84], [11, 1, -9.05 + 3.05, 86], [13, 0, -9.05 - 3.05, 88], [15, 1, -9.05 + 3.05, 90]]) eng.push([r, 1, w, b, 'case', s]);

const art = [];
for (const [r, w, s] of [[2, 0, 1], [4, 1, 4], [6, 0, 7], [10, 1, 10], [12, 0, 13]]) for (const [i, b] of [-14.4, -16, -17.6].entries()) art.push([r, 0, w, b, 'plinth', s + i]);
for (const [r, st, s] of [[3, 0, 20], [5, 1, 21], [9, 1, 22], [11, 0, 23]]) art.push([r, st, 2, -5.2, 'bench', s]);
for (const [r, st, b, s] of [[15, 0, 4.6, 24], [18, 0, 105, 25], [16, 1, 14.2, 26], [19, 1, 104.8, 27]]) art.push([r, st, 2, b, 'bench', s]);
for (const [r, w, b, s] of [[3, 1, -13.4, 30], [7, 0, -13.4, 31], [10, 0, -13.4, 32], [12, 1, -13.4, 33]]) art.push([r, 1, w, b, 'plinth', s]);

const smi = [[0, 0, 0, -9.6, 'barrel', 1], [0, 0, 0, -8.8, 'barrel', 2], [2, 0, 0, -10.2, 'hearth', 3], [2, 0, 2, -9.6, 'anvil', 4], [2, 0, 1, -3.1, 'work', 5], [3, 0, 1, -9.8, 'cart', 6], [3, 0, 0, -2.6, 'beams', 7], [4, 0, 1, -10, 'rubble', 8], [5, 0, 0, -10.2, 'hearth', 9], [5, 0, 2, -9.6, 'anvil', 10], [6, 0, 0, -3, 'rubble', 11], [6, 0, 1, -9.8, 'work', 12], [7, 0, 0, -9.7, 'beams', 13], [7, 0, 1, -3, 'rubble', 14], [7, 0, 1, -10.4, 'barrel', 15]];

const STAND = { eng, art, smi }, GAP = { car: 0.75, moto: 0.55, bike: 0.35, plinth: 0.55, case: 0.08, hearth: 0, work: 0.05, beams: 0.02, barrel: 0.08, rubble: 0 };   // how far from its wall
/* The things of a house: { st, kind, seed, u, v: the middle, du, dv: the way of its length, wall: 1 from a0, −1 from a1, ha, hb, ht } */
function standing(key, rooms) {
  return STAND[key].map(([i, st, wall, b, kind, seed]) => {
    const r = rooms[i], [ha, hb, ht] = KINDS[kind], off = (GAP[kind] ?? 0.4) + hb, a = wall === 2 ? (r.a0 + r.a1) / 2 : wall ? r.a1 - off : r.a0 + off; return { st, kind, seed, ...(r.ax ? { u: b, v: a, du: 1, dv: 0 } : { u: a, v: b, du: 0, dv: 1 }), wall: wall === 1 ? -1 : 1, ha, hb, ht, room: i };
  });
}

export { standing };

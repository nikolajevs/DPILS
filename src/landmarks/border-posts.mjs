/* ---------- the kinds of the quarantine posts at the edge of the map ----------
   What stands at a post of each kind, for the page, the game server and tools/border-line.mjs, which looks for the place
   of every post. The frame of a post: u along the road out of the city, v to the right of who drives out, metres from the
   middle of the road on the line; e: half the width of the asphalt. Anybody may go up to u = 0, behind it the marksman shoots.

   A thing: [kind, u, v, half its length along its own axis, half its depth, height, look, turn]. Its own axis is u, turned by
   `turn` (radians, from u to v); a truck, a van, a tent look to the city (−u) with no turn. How each is drawn: border-kit.js
   and border-cars.js.

   The buses of the timetable drive through where BUS says so: the middle of each lane (e / 2 ± 1.35) stays free all the way,
   the booms rise before them. Where no bus goes a street is shut for good (SHUT). */
const HALF = Math.PI / 2;
const both = f => [-1, 1].flatMap(f);
const block = (u, v, along, look = 0) => ['block', u, v, 1.2, 0.3, 0.85, look, along ? 0 : HALF];
const wide = e => e >= 4.4;                                   // an island of blocks between the lanes
const side = e => Math.max(e + 0.45, e / 2 + 1.35 + 1.25);    // the middle of a block set across the edge of the road, clear of the lane
const boomOf = e => ({ v: [wide(e) ? 0.55 : 0.06, Math.max(e - 0.5, e / 2 + 1.5)], post: Math.max(e - 0.35, e / 2 + 1.65), y: 0.98 });

/* Where the marksman stands: half, floor, wall (the top of the boards before him), roof: metres over the foot */
const TOWERS = {
  wood: { half: 1.5, floor: 6.4, wall: 7.5, roof: 9.3 },
  steel: { half: 1.35, floor: 7.4, wall: 8.45, roof: 10.2 },
  cont: { half: 1.6, floor: 5.22, wall: 6.2, roof: 7.95 },   // a nest on two containers
  hut: { half: 1.25, floor: 4.2, wall: 5.25, roof: 6.9 },
};
const legs = (t, u, v) => { const h = TOWERS[t].half; return t === 'cont' ? [] : both(a => both(b => [['leg', u + a * h, v + b * h, 0.12, 0.12, TOWERS[t].floor]])); };

// the way up to the line: the island in pieces of three, the blocks at the sides, narrower every few metres
const approach = (e, us, sides) => [...(wide(e) ? us.flatMap((u, k) => [-2.5, 0, 2.5].map((d, i) => block(u + d, 0, true, (k + i) % 2))) : []), ...sides.flatMap(u => both(s => [block(u, s * side(e), false, 1)]))];
// at the line: the island between the arms, a block on each side that leaves a gap for people on foot
const atLine = e => [...(wide(e) ? [block(-1.4, 0, true, 1), block(2.2, 0, true, 1)] : []), ...both(s => [['block', 0, s * (Math.max(e, e / 2 + 1.8) + 1.85), 0.75, 0.3, 0.85, 1, HALF]])];
const nest = (u, v, w = 1.7, h = 1.1) => [['bags', u - 1.3, v, w, 0.32, h, 0, HALF], ['bags', u, v - w - 0.2, 1.2, 0.32, h], ['bags', u, v + w + 0.2, 1.2, 0.32, h]];   // open away from the city
const hogs = (u, vs) => vs.map((v, i) => ['hog', u + (i % 2) * 1.6, v, 0.6, 0.6, 1.15, i]);
const wall = (u, e, to = 11) => [...(e / 2 - 1.35 > 0.32 ? [-2.5, 0, 2.5].map(d => ['stack', u + d, 0, 1.2, 0.3, 1.7]) : []), ...both(s => [0, 2.45, 4.9].filter(d => e + 1.7 + d < to).map(d => ['stack', u, s * (side(e) + d), 1.2, 0.3, 1.7, 0, HALF]))];
const heap = (u, v, n = 4) => [['crate', u, v, 0.6, 0.45, 0.6], ['crate', u + 0.1, v + 1.1, 0.5, 0.5, 1.1, 1], ['crate', u + 1.5, v + 0.2, 0.6, 0.4, 0.6, 2], ['crate', u + 1.5, v + 1.3, 0.55, 0.45, 0.6]].slice(0, n);

/* e → { things, tower: [kind, u, v], span: how far the line runs straight across the road on each side } */
const POSTS = {
  // the army behind sandbags and a watchtower: 18. novembra iela, the first of them all
  main: e => ({
    span: 18, tower: ['wood', 17, e + 6.5], things: [
      ...approach(e, [-62, -46, -30, -14], [-54, -38, -22]), ...atLine(e), ...both(s => nest(-12.9, s * (e + 4.7))),
      ['booth', -4.2, e + 4.4, 1.5, 1.2, 2.6], ['flag', -8.2, e + 7.1, 0.06, 0.06, 8.5, 'lv'], ['flag', -8.2, e + 8.7, 0.06, 0.06, 8.5, 'q'],
      ['board', -1.2, -(e + 5.1), 2.25, 0.08, 3.3, 'stop', HALF], ...both(s => [['board', -96, s * (e + 2.2), 0.75, 0.06, 3.0, 'ahead', HALF]]),
      ...both(s => [['mast', -19, s * (e + 2.7), 0.1, 0.1, 9], ['mast', 9, s * (e + 2.7), 0.1, 0.1, 9]]),
      ['truck', 15.5, -(e + 4.1), 3.7, 1.25, 2.9], ['tent', 13, -(e + 16), 4, 2.5, 2.7], ['tent', 24, -(e + 16), 4, 2.5, 2.7], ['gen', 9.5, e + 10, 1.1, 0.6, 1.35],
      ...heap(6.6, -(e + 7.1)), ['barrels', 12.8, e + 11.2, 0.62, 0.62, 0.9, 1], ...both(s => hogs(23, [s * (e + 0.8), s * (e + 1.8)])), ...wall(34, e),
    ] }),
  // the army on a highway: armour under a net, two nests with machine guns, a steel tower
  army: e => ({
    span: 17, tower: ['steel', 18, -(e + 6.5)], things: [
      ...approach(e, [-58, -40, -22], [-66, -49, -31]), ...atLine(e), ...both(s => nest(-9.5, s * (e + 4.6), 1.9, 1.25)), ...both(s => [['mg', -9.9, s * (e + 4.6), 0.5, 0.3, 1.45]]),
      ['board', -2.4, -(e + 9.6), 2.25, 0.08, 3.3, 'mine', HALF], ['board', -1.6, e + 9, 1.6, 0.08, 2.9, 'army', HALF], ...both(s => [['board', -92, s * (e + 2.2), 0.75, 0.06, 3.0, 'ahead', HALF]]),
      ['apc', 10.5, e + 5.2, 3.65, 1.45, 2.35, 0], ['net', 14.4, e + 5.2, 4, 3, 3.5], ['truck', 22.6, e + 5, 3.7, 1.25, 2.9], ['tent', 14, e + 14, 4, 2.5, 2.7], ['tent', 24.5, e + 14, 4, 2.5, 2.7],
      ['jeep', 9.5, -(e + 4), 2.0, 0.88, 1.95, 0], ['flag', -5, e + 6.4, 0.06, 0.06, 8.5, 'lv'], ['flag', -5, -(e + 6.4), 0.06, 0.06, 8.5, 'q'],
      ...both(s => [['mast', -16, s * (e + 2.6), 0.1, 0.1, 9], ['mast', 5.5, s * (e + 2.6), 0.1, 0.1, 9]]), ['gen', 24, -(e + 6), 1.1, 0.6, 1.35], ...heap(11, -(e + 9)), ['barrels', 14.5, -(e + 10.2), 0.62, 0.62, 0.9, 2],
      ...both(s => hogs(-34, [s * (e + 1.6), s * (e + 3.2)])), ...both(s => hogs(28, [s * (e + 0.8), s * (e + 2.2), s * (e + 3.8)])), ...wall(36, e, 13),
    ] }),
  // walls of freight containers on both sides of the way, the marksman in a nest on top of them
  cont: e => ({
    span: 15, tower: ['cont', 1.6, e + 5.4], things: [
      ...approach(e, [-44, -28, -14], [-36, -20]), ...atLine(e),
      ['cont', 1.6, e + 5.4, 3.03, 1.22, 5.18, 0, HALF], ['cont', 1.6, -(e + 5.4), 3.03, 1.22, 2.59, 2, HALF], ['cont', 1.6, -(e + 11.6), 3.03, 1.22, 2.59, 3, HALF], ['cont', 1.6, e + 11.6, 3.03, 1.22, 2.59, 4, HALF],
      ['cont', 12, -(e + 4.6), 3.03, 1.22, 5.18, 5], ['cont', 19, -(e + 4.6), 3.03, 1.22, 2.59, 1], ['board', 0.3, -(e + 5.4), 2.25, 0.06, 4.2, 'stop', HALF], ...both(s => [['board', -74, s * (e + 2.2), 0.75, 0.06, 3.0, 'ahead', HALF]]),
      ['light', -11, e + 3.6, 1.1, 0.7, 5.6], ['light', 13, e + 4, 1.1, 0.7, 5.6, 0, Math.PI], ['booth', -5, -(e + 4.2), 1.5, 1.2, 2.6], ['wc', -5.2, -(e + 7.6), 0.55, 0.55, 2.3], ['wc', -5.2, -(e + 9), 0.55, 0.55, 2.3],
      ['jeep', 18, e + 4.6, 2.0, 0.88, 1.95, 0, 0.2], ['tyres', -8.6, -(e + 4), 2.2, 0.36, 1.0, 0, HALF], ['tyres', -8.6, e + 7.6, 2.2, 0.36, 1.0, 0, HALF], ['barrels', 9, e + 4, 0.62, 0.62, 0.9, 0], ['barrels', 10.6, e + 5.6, 0.62, 0.62, 0.9, 1],
      ...heap(22.5, e + 5), ...both(s => hogs(25, [s * (e + 0.9), s * (e + 2.4)])), ['flag', -7, e + 9.6, 0.06, 0.06, 8.5, 'q'], ...wall(33, e, 12),
    ] }),
  // a sanitary post: white tents, a frame that sprays whoever passes, ambulances, a laboratory in a container
  med: e => ({
    span: 15, tower: ['wood', 22, -(e + 6)], things: [
      ...approach(e, [-46, -30, -14], [-38, -22]), ...atLine(e), ['arch', -8, 0, 0.5, Math.max(e, e / 2 + 1.7) + 0.55, 4.5], ['arch', 9, 0, 0.5, Math.max(e, e / 2 + 1.7) + 0.55, 4.5],
      ['tent', -9.5, e + 6.2, 4, 2.5, 2.7, 'med'], ['tent', 9, e + 6.2, 4, 2.5, 2.7, 'med'], ['tent', 18.5, e + 6.2, 4, 2.5, 2.7, 'med'], ['cont', 9.5, -(e + 5.2), 3.03, 1.22, 2.59, 6],
      ['van', -10, -(e + 3.6), 2.75, 1.0, 2.55, 'med', 0.06], ['van', 28, e + 4.4, 2.75, 1.0, 2.55, 'med', Math.PI], ['board', -1.6, -(e + 6.4), 2.25, 0.08, 3.3, 'med', HALF], ...both(s => [['board', -78, s * (e + 2.2), 0.75, 0.06, 3.0, 'ahead', HALF]]),
      ['barrels', 4.4, -(e + 4.6), 0.62, 0.62, 0.9, 3], ['barrels', 4.6, -(e + 6.2), 0.62, 0.62, 0.9, 3], ['wc', 14.6, -(e + 5.6), 0.55, 0.55, 2.3], ['wc', 16, -(e + 5.6), 0.55, 0.55, 2.3], ['gen', 4.2, e + 5.4, 1.1, 0.6, 1.35],
      ['light', -15.5, e + 3.4, 1.1, 0.7, 5.6], ['light', 25, -(e + 3.2), 1.1, 0.7, 5.6], ['flag', -4, e + 9.7, 0.06, 0.06, 8.5, 'lv'], ['flag', -4, e + 11.2, 0.06, 0.06, 8.5, 'q'],
      ...both(s => [-18, -20.4, -22.8].slice(0, 2).map(u => ['plast', u, s * (e + 1.1), 0.9, 0.24, 0.85, 0])), ...both(s => hogs(31, [s * (e + 0.9), s * (e + 2.4)])), ...wall(37, e, 11),
    ] }),
  // the police: vans with their blue lights going, barriers of plastic, cones, an arrow of lamps
  police: e => ({
    span: 14, tower: ['steel', 16, e + 6.2], things: [
      ...both(s => [-46, -34, -22].flatMap(u => [['plast', u, s * side(e), 0.9, 0.24, 0.85, 1, HALF]])), ...(wide(e) ? [-40, -28, -16].flatMap(u => [-0.95, 0.95].map((d, i) => ['plast', u + d, 0, 0.9, 0.24, 0.85, i])) : []), ...atLine(e),
      ...both(s => [-52, -58, -64, -70].map((u, k) => ['cone', u, s * (e - 0.35 + 0.18 * k), 0.17, 0.17, 0.7])),
      ['van', -9.5, e + 3.4, 2.75, 1.0, 2.55, 'pol', 0.1], ['van', 9, -(e + 3.4), 2.75, 1.0, 2.55, 'pol', Math.PI - 0.12], ['jeep', 16, -(e + 3.4), 2.0, 0.88, 1.95, 1], ['arrow', -28.5, -(e + 2.6), 0.8, 1.2, 3.3], ['booth', -4, -(e + 4.4), 1.5, 1.2, 2.6],
      ['board', -1.4, e + 7, 2.25, 0.08, 3.3, 'stop', HALF], ['board', -84, e + 2.2, 0.75, 0.06, 3.0, 'ahead', HALF], ['light', -14.5, -(e + 3), 1.1, 0.7, 5.6], ['light', 8.5, e + 3.2, 1.1, 0.7, 5.6], ['wc', 6, -(e + 7), 0.55, 0.55, 2.3],
      ['tent', 12, -(e + 9.4), 4, 2.5, 2.7], ['flag', -7.4, -(e + 7), 0.06, 0.06, 8.5, 'lv'], ['gen', 9, e + 5.8, 1.1, 0.6, 1.35], ...both(s => hogs(22, [s * (e + 0.8), s * (e + 2.2)])), ...wall(30, e, 11),
    ] }),
  // a small post of the home guard at the end of a street: a hut of logs, a barrel with a fire, one nest
  small: e => ({
    span: 9, tower: ['hut', 11, e + 4.4], things: [
      ...approach(e, [], [-24, -12]), ...atLine(e), ['hut', -4.4, e + 4.2, 1.4, 1.2, 2.5], ...nest(-9.4, -(e + 3.4), 1.5), ['fire', -7.6, e + 5.2, 0.3, 0.3, 0.9], ['jeep', 8.6, -(e + 2.6), 2.0, 0.88, 1.95, 0, 0.15],
      ['board', -1.2, -(e + 6.6), 1.6, 0.08, 2.9, 'small', HALF], ['mast', 5, e + 3, 0.1, 0.1, 7.5], ['flag', -7.4, e + 7, 0.06, 0.06, 7, 'q'], ['logs', -10.6, e + 5.6, 1.7, 0.6, 0.95], ...heap(12.6, -(e + 3.4), 3),
      ...both(s => hogs(16, [s * (e + 0.7), s * (e + 2)])), ...wall(21, e, 8.5),
    ] }),
};

/* The streets shut for good: what stands across them on the line and before it. The gap for people on foot is left out:
   whoever wants to go on climbs */
const across = (e, step, f) => { const n = Math.ceil((2 * e + 1.2) / step), a = -(n - 1) / 2; return Array.from({ length: n }, (_, i) => f((a + i) * step, i)).flat(); };
const warn = e => [['board', -3.4, e + 1.8, 1.0, 0.06, 2.6, 'shut', HALF]];
const SHUT = {
  wall: e => [...across(e, 1.5, (v, i) => [['twall', 0, v, 0.74, 0.3, 3.0, i, HALF]]), ...hogs(-3.6, [-e * 0.6, e * 0.35]), ...warn(e), ['mast', 3, -(e + 1.6), 0.1, 0.1, 8]],
  blocks: e => [...across(e, 2.45, v => [['stack', 0, v, 1.2, 0.3, 1.7, 0, HALF]]), ...across(e, 2.45, (v, i) => (i % 2 ? [block(-4.5, v * 0.9, false, 1)] : [])), ...hogs(4, [-e * 0.7, 0, e * 0.7]), ...warn(e)],
  bus: e => [['bus', 0.4, 0.4, 5.6, 1.25, 3.0, 0, HALF + 0.16], ...both(s => [['stack', 0, s * Math.max(e + 2.4, 6.9), 1.2, 0.3, 1.7, 0, HALF]]), ['tyres', -4, -e * 0.4, 1.8, 0.36, 0.8, 0, HALF], ['fire', -5.2, e * 0.55, 0.3, 0.3, 0.9], ...warn(e)],
  boxes: e => [...across(e + 0.6, 6.2, (v, i) => [['cont', 0.3, v, 3.03, 1.22, i % 2 ? 5.18 : 2.59, i + 1, HALF]]), ['tyres', -3.4, e * 0.3, 1.8, 0.36, 1.0, 0, HALF], ...hogs(-5, [-e * 0.6]), ...warn(e)],
  cars: e => [['wreck', 0, -Math.max(1.9, e * 0.55), 2.1, 0.86, 1.4, 0, HALF + 0.2], ['wreck', 0.5, Math.max(2.4, e * 0.62), 2.1, 0.86, 1.4, 1, HALF - 0.28], ['tyres', -2.6, 0, 1.8, 0.36, 1.0, 0, HALF], ...across(e, 2.45, v => [['stack', 3.4, v, 1.2, 0.3, 1.7, 0, HALF]]), ['barrels', -2.8, -e * 0.8, 0.62, 0.62, 0.9, 2], ...warn(e)],
  berm: e => [['berm', 0.4, 0, e + 1.8, 1.7, 1.5, 0, HALF], ...hogs(-3.4, [-e * 0.65, 0, e * 0.65]), ['logs', -2.6, -(e + 1.2), 1.7, 0.6, 0.95, 0, HALF], ...warn(e)],
  gate: e => [['gate', 0, 0, e + 0.7, 0.07, 2.4, 0, HALF], ...both(s => [block(-3.2, s * e * 0.55, false, 1)]), ...hogs(4.2, [-e * 0.5, e * 0.5]), ...warn(e)],
};
const SHUTS = Object.keys(SHUT);

/* The railway: a gate over the tracks (e: half the width of all of them with their ballast) that slides away before a train
   of the timetable, or stays shut with a stop on every track */
const rail = (e, live) => ({ span: e + 3, tower: ['hut', 10, e + 3.6], things: [['rgate', 0, 0, e, 0.09, 3.0, live ? 1 : 0, HALF], ...both(s => [['stack', 0, s * (e + 1.5), 1.2, 0.3, 1.7, 0, HALF], ['mast', -5, s * (e + 1.7), 0.1, 0.1, 9]]),
  ['board', -4, -(e + 3.6), 1.6, 0.08, 2.9, 'rail', HALF], ...both(s => hogs(5, [s * (e + 1), s * (e + 2.6)])), ['booth', -6, e + 4.6, 1.5, 1.2, 2.6], ...nest(-10.5, -(e + 4), 1.5)] });

/* The post of a site: kind: a key of POSTS, 'rail', 'live' (a railway with trains) or a key of SHUT; flip: what is right of
   the road stands left of it; drop: the numbers of the things that have no room there (tools/border-line.mjs) */
function layout(kind, e, flip = false, drop = null) {
  const P = POSTS[kind] ? POSTS[kind](e) : kind === 'rail' || kind === 'live' ? rail(e, kind === 'live') : { span: e + 1.6, tower: null, things: SHUT[kind](e) }, m = flip ? -1 : 1;
  const tower = P.tower && { t: P.tower[0], u: P.tower[1], v: m * P.tower[2], ...TOWERS[P.tower[0]] };
  const things = P.things.map(([k, u, v, a, b, h, look = 0, turn = 0], no) => ({ k, u, v: m * v, a, b, h, look, turn: m * turn, no })).filter(o => !drop || !drop.includes(o.no));
  return { kind, e, span: P.span, tower, boom: POSTS[kind] ? boomOf(e) : null, things: tower ? [...things, ...legs(tower.t, tower.u, tower.v).map(([k, u, v, a, b, h], i) => ({ k, u, v, a, b, h, look: 0, turn: 0, no: 1000 + i }))] : things };
}

/* what is only there to be looked at, or too thin to stop anybody */
const LIGHT = new Set(['cone', 'net', 'mg']);
// open under its beam: only its feet stand in the way
const OPEN = new Set(['arch', 'rgate']);

export { HALF, LIGHT, OPEN, POSTS, SHUTS, TOWERS, layout, side };

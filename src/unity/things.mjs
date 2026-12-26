/* ---------- what stands in Vienības nams (the plan: plan.mjs, its look: furniture.js) ----------
   The balconies, the seats and the stage of the theatre, the concert hall, the shelves and the desks. Each is a thing of the
   plan (what stops a bullet and a body) and a note for the drawing: stuff { type, u, v, r, y, w, d, h, … }: its middle, the way
   its front looks (r quarter turns from +u towards +v), the floor under it, how wide, deep and tall it is. */
const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// w, d, h; soft: nothing stops at it (a chair one pushes aside); wood: a bullet strikes wood
const KIND = {
  desk: [1.5, 0.75, 0.75], table: [1.4, 0.8, 0.75], round: [0.8, 0.8, 0.74], chair: [0.46, 0.5, 0.88, 'soft'], shelf: [2, 0.38, 2.1], low: [2, 0.4, 1.15], rack: [2.4, 0.6, 2.2], counter: [3, 0.65, 1.05], bench: [1.6, 0.45, 0.46], sofa: [1.9, 0.85, 0.8], arm: [0.85, 0.8, 0.8],
  piano: [1.5, 1.9, 1.02], cabinet: [1, 0.45, 1.9], plant: [0.55, 0.55, 1.5], case: [1.3, 0.6, 1.3], still: [1.1, 1.1, 1.7], crate: [0.9, 0.9, 0.9], easel: [0.8, 0.7, 1.7, 'soft'], stand: [0.5, 0.45, 1.25, 'soft'], mirror: [1.2, 0.35, 1.9], hanger: [2.2, 0.6, 1.7], board: [2.4, 0.12, 1.9], atm: [0.7, 0.6, 1.6], fridge: [1.8, 0.75, 2], loom: [1.5, 1.4, 1.6], speaker: [0.6, 0.5, 1.4], lectern: [0.6, 0.45, 1.15], flowers: [1.8, 0.8, 0.9], bookstand: [1.2, 0.8, 1.4]
};
function furnish({ FL, CE, TH, PIT, STAGE, block, post, thing, slope, walks, rooms }) {
  const stuff = [];
  // a thing of the table above in the middle of (u, v); o: its size when it is another, and what the drawing needs
  function put(type, u, v, r, y, o = {}) {
    const K = KIND[type], w = o.w ?? K[0], d = o.d ?? K[1], h = o.h ?? K[2], [a, b] = r % 2 ? [w, d] : [d, w];
    if (K[3] !== 'soft') block(u - a / 2, u + a / 2, v - b / 2, v + b / 2, y, y + h, { kind: 5 });
    stuff.push({ type, u, v, r, y, ...o, w, d, h });
  }
  const note = (type, o) => stuff.push({ type, ...o });
  // rows of seats that look towards dir (+u: 1, −u: −1): the backs stop a body and a bullet, between two rows one squeezes through
  function row(look, u, v0, v1, y, dir, pitch = 0.56) {
    const n = Math.floor((v1 - v0) / pitch), m = (v0 + v1) / 2, a = m - n * pitch / 2, b = m + n * pitch / 2, back = u - dir * 0.24;
    block(back - 0.05, back + 0.05, a, b, y, y + 0.9, { kind: 5, line: [[back, a], [back, b]] }); note('seats', { look, u, v0: a, v1: b, n, y, dir });
  }
  // a parapet along the points of a balcony's edge
  function parapet(P, y0, y1, look) { for (let i = 0; i + 1 < P.length; i++) { const [p, q] = [P[i], P[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n = [-(q[1] - p[1]) / L * 0.07, (q[0] - p[0]) / L * 0.07]; thing([[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]], y0, y1, { line: [p, q], kind: 5 }); } note('parapet', { P, y0, y1, look }); }
  // chairs round a table
  const party = (u, v, y, n, type = 'round', o = {}) => { put(type, u, v, 0, y, o); for (let i = 0; i < n; i++) { const k = n === 2 ? 2 * i + 1 : i, [a, b] = DIR[k]; put('chair', u + a * 0.72, v + b * 0.72, (k + 2) % 4, y, { look: o.look }); } };

  /* the theatre: a floor that falls to the stage, two aisles along the walls and one in the middle */
  const T0 = TH[0], fall = u => T0 - (T0 - PIT) * Math.max(0, Math.min(1, (u - 15) / 18));
  block(12.9, 15, 4, 26, PIT, T0, { low: true, plate: true, made: true }); slope(15, 33, 4, 26, 'u', -1, PIT, T0, { made: true });
  for (let i = 0; i < 17; i++) { const u = 16.4 + 0.98 * i, y = fall(u); row('theatre', u, 5.6, 14.1, y, 1); row('theatre', u, 15.9, 24.4, y, 1); }
  // the forestage and the steps up to it at either wall
  block(35.6, 37.2, 4, 26, PIT, STAGE, { plate: true, made: true }); note('forestage', { u0: 35.6, u1: 37.2, v0: 4, v1: 26, y0: PIT, y1: STAGE });
  for (const [a, b, c] of [[4, 5.3, 5.3], [24.7, 26, 24.7]]) { slope(33.6, 35.6, a, b, 'u', 1, PIT, STAGE, { steps: 6 }); walks.push([33.6, c, 35.6, c, PIT, STAGE - 0.05]); }
  walks.push([35.6, 5.3, 35.6, 24.7, PIT, STAGE]);
  // the two balconies, their fronts bent round the hall
  const edge = [[0, 0], [5.4, 0.25], [8, 1.1], [9.6, 2.9], [10.4, 5.6], [10.6, 9.35], [10.4, 13.1], [9.6, 15.8], [8, 17.6], [5.4, 18.45], [0, 18.7]];
  for (const [k, arm] of [[1, 30.2], [2, 28.2]]) {
    const y = TH[k], P = edge.map(([a, b]) => [arm - a, 5.65 + b]), ring = [[12.9, 4], [arm, 4], ...P, [arm, 26], [12.9, 26]];
    thing(ring, y - 0.32, y, { plate: true, made: true }); note('balcony', { ring, P, y0: y - 0.32, y1: y, k }); parapet([[arm, 4], ...P, [arm, 26]], y - 0.32, y + 0.86, 'theatre');
    for (let i = 0; i < 4; i++) { const u = arm - 11.7 - 0.95 * i; if (u < 14.4) break; row('theatre', u, 6.4, 14.1, y, 1); row('theatre', u, 15.9, 23.6, y, 1); }
    for (const [v, r] of [[4.95, 1], [25.05, 3]]) for (let u = arm - 7; u < arm - 0.6; u += 0.7) put('chair', u, v, r, y, { look: 'velvet' });
  }
  for (const [u, v] of [[21.2, 10], [21.2, 20], [25.4, 5.75], [25.4, 24.25]]) post(u, v, 0.13, PIT, TH[1] - 0.32, { look: 'theatre' });   // slim posts under the lower balcony
  // the stage: legs and a backcloth, the set of a play; the cloth hides, it stops nobody
  for (const u of [40.5, 43.8, 47.1]) for (const [a, b] of [[3.1, 7.2], [22.7, 26.8]]) note('cloth', { ax: 'u', at: u, a, b, y0: STAGE, y1: 11.5, look: 'black' });
  note('cloth', { ax: 'u', at: 51.6, a: 5.4, b: 24.6, y0: STAGE + 0.02, y1: 11, look: 'sky' }); note('curtain', { u: 38.25, y0: STAGE, y1: 9.8, spans: [[7.8, 10.3], [19.7, 22.2]] }); note('fly', { u0: 39, u1: 54.5, v0: 3.4, v1: 26.5, y: 15.5 });
  for (const [u, v, w, h] of [[48.6, 10.4, 2.2, 0.9], [49.4, 11.6, 1.4, 1.8], [48.2, 19.2, 1.6, 1.2]]) put('crate', u, v, 0, STAGE, { w, d: w * 0.8, h, look: 'set' });
  put('sofa', 45.6, 14.2, 2, STAGE); party(43.4, 17.6, STAGE, 2, 'round'); put('board', 47.6, 16, 2, STAGE, { w: 3.4, h: 3, look: 'flat' }); put('lectern', 41, 12.4, 2, STAGE);
  for (const [u, v] of [[53.8, 6], [53.8, 9], [53.8, 21.5]]) put('rack', u, v, 2, STAGE, { look: 'props' });
  // from the stage down to the corridor behind it and to the dressing rooms: a landing at the door and a slope
  block(48.9, 51.1, 28, 29, T0, STAGE, { made: true, plate: true }); slope(46.4, 48.9, 28, 29, 'u', 1, T0, STAGE, { steps: 4 }); walks.push([46.6, 29, 51.1, 29, T0, STAGE - 0.05]); walks.push([51.1, 28, 51.1, 29, T0, STAGE - 0.05]);
  block(45.1, 46.9, 0.7, 1.7, T0, STAGE, { made: true, plate: true }); slope(42.6, 45.1, 0.7, 1.7, 'u', 1, T0, STAGE, { steps: 4 }); walks.push([42.8, 0.7, 46.9, 0.7, T0, STAGE - 0.05]); walks.push([46.9, 0.7, 46.9, 1.7, T0, STAGE - 0.05]);

  /* the foyers of the theatre */
  for (const v of [6.2, 11.43, 17.87, 23.1]) post(8, v, 0.3, T0, 5.55, { look: 'marble' });
  put('counter', 10.1, 24.6, 3, T0, { w: 3.6, look: 'cloak' }); put('hanger', 9.4, 26.1, 3, T0, { h: 1.6, w: 2 }); put('counter', 10.9, 5.2, 2, T0, { w: 2.6, look: 'tickets' });
  for (const v of [11.43, 17.87]) put('bench', 4.2, v, 0, T0, { look: 'velvet', w: 1.9 }); for (const v of [12, 18]) put('mirror', 11.85, v, 2, T0, { d: 0.14, w: 1.5, h: 2.6 }); for (const [u, v] of [[4.1, 1.4], [4.1, 24.4]]) put('plant', u, v, 0, T0);
  put('piano', 9.9, 6.6, 1, TH[1], { look: 'black' }); for (const v of [6.5, 9.8, 13, 16.2, 19.5, 22.8]) put('chair', 4.2, v + 0.05, 0, TH[1], { look: 'gilt' }); for (const v of [11.4, 12.4, 13.4, 16.4, 17.4, 18.4]) put('chair', 11.5, v, 2, TH[1], { look: 'gilt' }); for (const v of [11.8, 17.9]) put('mirror', 11.93, v + 0.01, 2, TH[1], { d: 0.06, w: 2.2, h: 3 });
  for (const v of [4.6, 11, 14.65, 18.4, 25]) put('bench', 7.8, v, 0, TH[2], { look: 'velvet', w: 1.8 }); for (const v of [7.8, 21.5]) put('board', 7.8, v, 0, TH[2], { look: 'photo' });
  put('desk', 5, -1.6, 0, T0); put('chair', 4.2, -1.6, 0, T0); put('cabinet', 9.2, -2.7, 1, T0); put('sofa', 7.3, -2.4, 1, T0);
  put('hanger', 5.6, 30.4, 1, T0); put('hanger', 8.4, 31.3, 3, T0); put('hanger', 10.8, 31.3, 3, T0); put('bench', 11.6, 30.3, 2, T0);
  // the strips along the hall
  for (const u of [24.4, 28.2]) put('bench', u, 2.85, 3, FL[0], { look: 'velvet' }); put('board', 26.3, 3.06, 3, FL[0], { look: 'photo' }); put('plant', 36.7, -1.9, 0, FL[0]);
  put('counter', 26, 1.6, 3, FL[1], { w: 5.4, look: 'bar' }); put('shelf', 26, 2.95, 3, FL[1], { w: 5, look: 'bar' }); for (const u of [23, 30.4, 33]) party(u, -0.9, FL[1], 3, 'round', { look: 'dark' });
  for (const u of [23.4, 26.4, 29.4]) put('hanger', u, 1.2, 3, FL[2], { look: 'costume' }); put('desk', 33.5, 2.5, 3, FL[2], { look: 'sew' }); put('mirror', 36.9, 0.8, 2, FL[2]); put('table', 30, -1.4, 1, FL[2], { w: 2.4 });
  put('bench', 28, 27, 1, FL[0], { look: 'velvet' }); put('plant', 36.7, 27.1, 0, FL[0]); put('board', 35.4, 30.3, 3, FL[0], { look: 'photo', w: 1.8 });
  for (const u of [26, 29, 32]) put('rack', u, 27.1, 1, FL[1], { look: 'props' }); put('crate', 35.8, 27.5, 0, FL[1]); put('table', 26, 29.4, 1, FL[1], { w: 2 }); for (const u of [24.5, 27.5]) put('desk', u, 29.6, 3, FL[2], { look: 'sew' }); put('rack', 31, 27.1, 1, FL[2], { look: 'cloth' }); put('hanger', 34.6, 27.4, 1, FL[2], { look: 'costume' });
  for (const u of [40.4, 53.8]) put('crate', u, 28.6, 0, FL[0]); put('cabinet', 44, 28.3, 1, FL[0]);

  /* the foyer of the concert hall, the exhibition, the museum */
  put('counter', 39.4, -4.3, 3, FL[0], { w: 3.4, look: 'tickets' }); put('hanger', 46, -8.2, 1, FL[0]); for (const u of [35.6, 42]) post(u, -6.15, 0.28, FL[0], CE[0], { look: 'marble' }); put('plant', 31.1, -4.1, 0, FL[0]); put('sofa', 47.3, -7.4, 2, FL[0], { look: 'red', w: 1.4 });
  for (const [u, v, r] of [[36.2, -11.8, 0], [38.9, -11.8, 0]]) put('board', u, v, r, FL[0], { look: 'photo', w: 3 }); put('case', 37.5, -13.4, 1, FL[0]);
  put('still', 43.2, -13.1, 0, FL[0]); put('case', 42.4, -10.9, 0, FL[0], { look: 'bottles' }); put('case', 44.4, -11.6, 1, FL[0], { look: 'bottles' }); put('counter', 47, -11, 2, FL[0], { w: 2.2, look: 'bar' }); put('shelf', 42.9, -14.15, 1, FL[0], { w: 2, look: 'bottles' });
  for (const u of [37, 41.4]) put('sofa', u, -13.9, 1, FL[1], { look: 'red' }); for (const [u, v] of [[36.2, -11], [40.4, -11], [44.2, -11.4]]) party(u, v, FL[1], 3, 'round', { look: 'dark' }); put('counter', 39.4, -4.3, 3, FL[1], { w: 4, look: 'bar' }); put('plant', 47.3, -4.2, 0, FL[1]);
  // the small hall: ochre walls, white chairs with red seats
  for (let i = 0; i < 9; i++) { const u = 35.6 + 0.95 * i; row('small', u, -13.6, -9.5, FL[2], 1, 0.54); row('small', u, -8.1, -4.4, FL[2], 1, 0.54); } put('piano', 46, -11.8, 2, FL[2], { look: 'black' }); put('lectern', 45.6, -7.6, 2, FL[2]); put('stand', 45.4, -9.4, 2, FL[2]);
  for (const k of [0, 1]) { for (const u of [39.2, 41, 42.8]) { put('desk', u, -2.6, 1, FL[k], { look: 'dress', w: 1.3, d: 0.5 }); put('chair', u, -1.9, 3, FL[k]); } } put('hanger', 41, 1.35, 3, FL[1], { look: 'costume' }); put('sofa', 45.3, 1.2, 3, FL[1], { look: 'red' });

  /* the concert hall: the stage at the end by Ģimnāzijas iela, the balcony along the courtyard side */
  const S = FL[1], SH = 0.95, bal = FL[2];
  thing([[73.4, -16.2], [86.1, -16.2], [86.1, -6.3], [74.2, -6.3], [73.4, -6.3], [72.7, -8.2], [72.4, -11.2], [72.7, -14.2]], S, S + SH, { plate: true, made: true }); note('podium', { ring: [[73.4, -16.2], [86.1, -16.2], [86.1, -6.3], [73.4, -6.3], [72.7, -8.2], [72.4, -11.2], [72.7, -14.2]], y0: S, y1: S + SH });
  walks.push([73.4, -16.2, 72.7, -14.2, S, S + SH], [72.7, -14.2, 72.4, -11.2, S, S + SH], [72.4, -11.2, 72.7, -8.2, S, S + SH]); slope(71.6, 73.4, -7.9, -6.3, 'u', 1, S, S + SH, { steps: 6 }); walks.push([71.6, -7.9, 72.75, -7.9, S, S + SH - 0.05], [73.4, -6.3, 74.2, -6.3, S, S + SH]);
  for (let i = 0; i < 17; i++) { const u = 52.4 + 1.02 * i; row('concert', u, -15.4, -11.3, S, 1, 0.55); row('concert', u, -10, -6.4, S, 1, 0.55); }
  block(49.1, 71.2, -5.2, -2, bal - 0.35, bal, { plate: true, made: true }); note('gallery', { u0: 49.1, u1: 71.2, v0: -5.2, v1: -2, y0: bal - 0.35, y1: bal }); parapet([[49.1, -5.2], [71.2, -5.2], [71.2, -2]], bal - 0.35, bal + 0.95, 'concert');
  for (const u of [52.6, 57.2, 61.8, 66.4, 71]) { block(u - 0.2, u + 0.2, -5.15, -4.75, S, bal - 0.35, { look: 'gilt' }); note('column', { u, v: -4.95, y0: S, y1: bal - 0.35 }); }
  for (let u = 50.4; u < 70.6; u += 0.6) if (Math.abs(u - 52) > 1 && Math.abs(u - 66) > 1) put('chair', u, -4.6, 3, bal, { look: 'blue' });
  put('piano', 77, -9.4, 1, S + SH, { look: 'black', w: 1.5, d: 2.4 }); for (const [u, v] of [[78, -13], [79.4, -11.4], [80.8, -13.4], [82, -10.6]]) { put('chair', u, v, 2, S + SH, { look: 'blue' }); put('stand', u - 0.7, v, 0, S + SH); } put('lectern', 74.6, -13.6, 2, S + SH); for (const v of [-15.6, -7]) put('speaker', 73.8, v, 2, S + SH);
  note('ochre', { u: 85.6, v0: -15.9, v1: -6.6, y0: S + SH, y1: 12.6 });

  /* the shops and the bank of Rīgas iela */
  put('counter', 50.6, -7.6, 3, FL[0], { w: 2.2, look: 'shop' }); for (const [u, v] of [[53.6, -14.6], [55.8, -12.4], [53.4, -11.4], [56, -9.6]]) put('flowers', u, v, 1, FL[0]); put('fridge', 49.6, -11, 0, FL[0]);
  put('counter', 59.4, -7.6, 3, FL[0], { w: 2.6, look: 'shop' }); for (const u of [61.4, 65.6, 68.6]) for (const v of [-13.4, -10.4]) put('bookstand', u, v, 0, FL[0]); for (const u of [61.6, 66.4, 68.6]) put('shelf', u, -6.62, 3, FL[0], { look: 'books', w: 2 }); put('shelf', 57.82, -11.6, 0, FL[0], { look: 'books', w: 3.4 });
  put('counter', 77, -8.4, 3, FL[0], { w: 8, look: 'bank' }); for (const u of [74.6, 77, 79.4]) put('chair', u, -7.5, 3, FL[0]); for (const v of [-14.6, -13.4]) put('atm', 70.7, v, 0, FL[0]); for (const v of [-14, -11.4]) { put('desk', 84.4, v, 2, FL[0]); put('chair', 85.3, v, 2, FL[0]); put('chair', 83.5, v, 0, FL[0]); } put('sofa', 75.4, -12.6, 1, FL[0], { look: 'grey' }); put('plant', 72.4, -15.5, 0, FL[0]);
  for (const [a, b] of [[50.4, 1], [55.6, 1], [59, 1], [67.6, 1], [72.2, 0]]) if (b) { put('rack', a, -3.7, 0, FL[0], { look: 'store', w: 2.8 }); put('crate', a + 1.2, -4.9, 0, FL[0]); }
  /* Ģimnāzijas and Saules iela, the ground floor */
  put('counter', 81, 0, 0, FL[0], { w: 3, look: 'info' }); put('shelf', 78, 5.6, 0, FL[0], { look: 'leaflets', w: 2.6 }); put('board', 82.4, 7.25, 3, FL[0], { look: 'map', w: 3 }); put('sofa', 85.6, 6.7, 3, FL[0], { look: 'red' }); put('plant', 86.7, -1.9, 0, FL[0]);
  put('counter', 79.6, 9.6, 0, FL[0], { w: 2.6, look: 'shop' }); for (const v of [10, 15]) for (const u of [82.6, 85]) put('hanger', u, v, 1, FL[0], { look: 'costume', h: 1.45 }); put('mirror', 78, 15.8, 0, FL[0]); put('hanger', 82, 17.2, 3, FL[0], { look: 'costume' });
  put('counter', 80.4, 21, 0, FL[0], { w: 3, look: 'library' }); for (const v of [19, 30.6]) for (const u of [82.6, 85]) put('low', u, v, 1, FL[0], { look: 'books' }); for (const v of [23, 29]) party(83, v, FL[0], 4, 'round'); put('shelf', 78, 28.4, 0, FL[0], { look: 'books', w: 3.6 });
  for (const u of [80.6, 83.4]) for (const v of [35, 39]) put('rack', u, v, 0, FL[0], { look: 'goods', w: 2.6, h: 1.7 }); put('counter', 85.6, 33.2, 2, FL[0], { w: 1.9, look: 'shop' }); put('fridge', 74.2, 42.4, 0, FL[0]); put('fridge', 74.2, 36.4, 0, FL[0]); put('rack', 77, 36.6, 0, FL[0], { look: 'goods', w: 3, h: 1.7 });
  for (const [u, v] of [[48.2, 42.8], [51.4, 42.8], [48.2, 39.8], [51.4, 39.8]]) party(u, v, FL[0], 4, 'round', { look: 'dark' }); put('counter', 47.9, 36, 0, FL[0], { w: 3, look: 'bar' }); put('shelf', 46.7, 36, 0, FL[0], { w: 2.8, look: 'bar' });
  party(55.6, 41, FL[0], 4, 'table', { d: 1.2, w: 1.2 }); party(59.2, 41, FL[0], 4, 'table', { d: 1.2, w: 1.2 }); put('sofa', 60.8, 37, 2, FL[0], { look: 'red' }); put('low', 54.6, 34.1, 1, FL[0], { look: 'books' });

  /* the first floor: the digital centre, the American corner, the library, the media hall */
  const y1 = FL[1], y2 = FL[2], y3 = FL[3];
  for (const v of [-0.4, 2.6, 7.4]) for (const u of [81.2, 84.6]) { put('desk', u, v, 0, y1, { look: 'pc' }); put('chair', u + 0.8, v, 2, y1); } put('arm', 79, 9.6, 3, y1, { look: 'orange' }); put('arm', 80.4, 9.6, 3, y1, { look: 'blue' });
  put('shelf', 78, 16.4, 0, y1, { look: 'books', w: 2.2 }); party(83, 14.4, y1, 4, 'table', { d: 1.2, w: 1.6 }); put('sofa', 82.4, 11.7, 1, y1, { look: 'blue' }); put('shelf', 82.4, 17.4, 3, y1, { look: 'books', w: 4 });
  for (let i = 0; i < 5; i++) for (const v of [21.2, 24.4]) put('shelf', 80.4 + 1.55 * i, v, 0, y1, { look: 'books', w: 2.4 }); for (const v of [28.6, 32.6, 36.6]) for (const u of [80.6, 84.6]) party(u, v, y1, 4, 'table', { d: 1.2, w: 1.6, look: 'lamp' });
  put('counter', 79.2, 40.4, 1, y1, { w: 3, look: 'library' }); for (const u of [75.2, 76.8]) for (const v of [36.4, 39.6]) put('shelf', u, v, 0, y1, { look: 'books', w: 2.4 }); put('shelf', 78, 30, 0, y1, { look: 'books', w: 3 }); put('sofa', 83.6, 43.6, 3, y1, { look: 'red' });
  // the media hall: orange ceiling, banners of musicians on a truss, dark tables, a low stage
  block(46.5, 48.7, 35.2, 41.2, y1, y1 + 0.38, { low: true, plate: true, made: true }); note('podium', { ring: [[46.5, 35.2], [48.7, 35.2], [48.7, 41.2], [46.5, 41.2]], y0: y1, y1: y1 + 0.38 }); put('stand', 47.8, 38, 0, y1 + 0.38); for (const v of [35.6, 40.8]) put('speaker', 47, v, 0, y1 + 0.38); note('truss', { v0: 34.6, v1: 43.8, u: 48.9, y: 7.35 });
  for (const u of [50.8, 53.6]) for (const v of [36.6, 39.2, 41.8]) { put('table', u, v, 1, y1, { w: 1.5, d: 0.7, look: 'dark' }); for (const a of [-0.36, 0.36]) for (const b of [-1, 1]) put('chair', u + a, v + b * 0.66, b > 0 ? 3 : 1, y1, { look: 'white' }); } for (const v of [37.4, 40.6]) put('sofa', 55.95, v, 2, y1, { look: 'black' });
  for (const u of [58.6, 62.4]) for (const v of [36.6, 41.6]) { put('desk', u, v, 0, y1, { look: 'pc' }); put('chair', u - 0.8, v, 0, y1); } put('cabinet', 66.2, 37, 2, y1); put('cabinet', 66.2, 38.2, 2, y1);
  // offices, classes, studios over them
  const office = (u0, u1, v0, v1, y) => { for (let v = v0 + 2; v < v1 - 1; v += 3.4) for (let u = u0 + 3.6; u < u1 - 1; u += 3.6) { put('desk', u, v, 0, y, { look: 'pc' }); put('chair', u + 0.8, v, 2, y); } put('cabinet', u0 + 0.3, v1 - 0.8, 0, y); put('cabinet', u0 + 0.3, v1 - 1.9, 0, y); put('plant', u1 - 0.5, v0 + 0.5, 0, y); };
  office(77.8, 87.2, -2.4, 7.36, y2); office(77.8, 87.2, -2.4, 7.36, y3); office(77.8, 87.2, 7.76, 17.62, y3); office(46.5, 56.4, 35.4, 44.6, y2); office(56.8, 66.6, 35.4, 44.6, y2);
  const lesson = (u0, v0, n, m, y) => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = u0 + 1.7 * i, v = v0 + 2.3 * j; put('table', u, v, 0, y, { d: 0.55 }); put('chair', u + 0.6, v - 0.35, 2, y); put('chair', u + 0.6, v + 0.35, 2, y); } };
  lesson(81, 9.6, 4, 3, y2); put('board', 78.3, 15.4, 0, y2, { look: 'chalk' }); put('desk', 79.6, 9.2, 0, y2); for (const [u, v, r] of [[80.4, 20.4, 0], [83, 20, 1], [85.4, 22.4, 2], [80.6, 25.6, 0], [84.4, 26, 3]]) { put('easel', u, v, r, y2); put('chair', u + DIR[r][0] * 0.9, v + DIR[r][1] * 0.9, (r + 2) % 4, y2); } put('low', 78, 26.6, 0, y2, { look: 'cloth' });
  put('loom', 81, 33, 0, y2); put('loom', 84.6, 33, 0, y2); put('case', 79, 37.6, 0, y2, { look: 'costume' }); put('case', 79, 40, 0, y2, { look: 'costume' }); party(84, 39, y2, 4, 'table', { d: 1.2, w: 2 }); put('cabinet', 75.6, 34.05, 1, y2, { look: 'folk' }); put('cabinet', 74.05, 40.6, 0, y2, { look: 'folk' });
  for (let i = 0; i < 4; i++) row('concert', 81.4 + i, 21, 26.4, y3, -1, 0.6); put('piano', 79.6, 29.2, 0, y3, { look: 'black' }); lesson(80.6, 33.4, 3, 3, y3); put('board', 74.02, 39, 0, y3, { look: 'chalk' });
  note('barre', { u0: 46.6, u1: 66.5, v: 34, y: y3 }); put('piano', 65, 43.2, 3, y3, { look: 'black' }); put('bench', 46.9, 40, 0, y3, { w: 3 });
  for (const y of [y1, y2, y3]) { put('desk', 71.4, 40.4, 3, y, { look: 'pc' }); put('chair', 71.4, 41.2, 3, y); put('cabinet', 73.1, 43.6, 2, y); }
  // the south-west wing, the café on the terrace
  for (const [u, v] of [[29, 34.6], [29, 38.4], [29, 42], [33, 42], [36.8, 42]]) party(u, v, FL[0], 4, 'table', { d: 0.9, w: 0.9 }); put('counter', 35.4, 37.6, 2, FL[0], { w: 4.4, look: 'bar' }); put('fridge', 38.4, 37.6, 2, FL[0]);
  for (let i = 0; i < 3; i++) row('small', 29 + i, 35.6, 41.4, y1, 1, 0.56); put('piano', 36.6, 41.6, 2, y1); put('loom', 36.6, 38, 2, y1); put('cabinet', 35.8, 43.6, 3, y1, { look: 'folk' });
  for (const [u, v, r] of [[29.4, 35, 0], [32.6, 38, 1], [29.6, 41.4, 0], [35.8, 41, 2]]) { put('easel', u, v, r, y2); put('chair', u + DIR[r][0] * 0.9, v + DIR[r][1] * 0.9, (r + 2) % 4, y2); } put('table', 35.8, 35.4, 1, y2, { w: 2.4 }); put('low', 38.6, 39.6, 2, y2, { look: 'cloth' });
  put('counter', 36.6, 40.4, 2, y3, { w: 2.2, look: 'bar' }); for (const [u, v] of [[33.4, 36], [33.4, 40.2]]) party(u, v, y3, 4, 'round', { look: 'dark' }); for (const [u, v] of [[28.4, 34.4], [28.4, 37.6], [28.4, 41.4]]) party(u, v, y3, 4, 'round');
  // the terrace: its parapet with an iron rail
  for (const [p, q] of [[[26.35, 31.3], [26.35, 44.35]], [[26.35, 44.35], [39.4, 44.35]], [[26.35, 31.35], [39.4, 31.35]]]) { const [a, b] = [Math.min(p[0], q[0]) - 0.1, Math.max(p[0], q[0]) + 0.1], [c, d] = [Math.min(p[1], q[1]) - 0.1, Math.max(p[1], q[1]) + 0.1]; block(a, b, c, d, y3 - 0.1, y3 + 1.05, { made: true }); }
  // benches along the corridors
  for (const k of [0, 1, 2, 3]) { for (const v of [8, 15, 19.6]) put('bench', 77.1, v, 2, FL[k]); put('plant', 75, 29.4, 0, FL[k]); if (k) { put('bench', 58.6, 33.1, 3, FL[k]); put('board', 70, -1.52, 1, FL[k], { look: 'photo', w: 2 }); } }
  void rooms; return stuff;
}

export { DIR, KIND, furnish };

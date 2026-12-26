import { K } from '../fortress/hall-mesh.js';
import { FK } from './fuel-material.js';

/* ---- how the car services look, off the photographs of Mapillary (2020–2024) and the orthophoto ----
   By the key of a hall (service-plan.mjs). wall, plinth, frame: the looks of the walls, of their foot, of the frames of the
   glass; gate: of the leaves; roof: gable [the look, its rise] or a flat one behind a kerb of the look eave;
   strips [wall, from, to, y0, y1, how far out, the look]: the bands and the boards on the walls;
   blind [wall, from, to, y0, y1, how many]: windows with nothing behind them, of an upper storey;
   signs [name, wall, the middle, y of the middle, height, options of Pen.sign, v: how far out]; the names: service-signs.js;
   work: the workshop inside, [s, v, s, v] in the frame of the plan; the rest is a shop, of a store: true a warehouse;
   inner [name, s, v, F B L R: the way it looks, y of its middle, height, options]: the names on the walls inside;
   discs [s, v, radius]: a round floor under what is shown, a ring of light over it;
   floor, dado: the paint of the workshop floor and of the foot of its walls; accent: of its things.
   Metres along a wall as in the plan, heights over the floor. */
const P = (c, r = 0.4, g = 0) => K(c, FK.paint, r, g), LIT = 0.3;
const WHITE = P('#eceeed'), PLASTER = c => K(c, FK.plaster, 0.3), RIB = (c, g = 0) => K(c, FK.rib, 0, g), PANEL = (c, w = 0.45) => K(c, FK.panel, w);
const RED = '#c3202a', NAVY = '#1f2742', YELLOW = '#f2b51d';

const LOOKS = {
  // white plaster, the curved front of dark glass with the letters over it, the sloping frames at both its ends
  'renault-main': { work: [0, 0, 10.2, 18], wall: PLASTER('#eeefec'), plinth: PLASTER('#bfc1bf'), frame: P('#23272b', 0.35), gate: P('#e9ebea', 0.35), eave: P('#d8dad8'), floor: '#7e8486', dado: '#5d666c', accent: '#f2b51d', tint: '#eeefec',
    strips: [['F', 0.1, 10.1, 4.55, 5.6, 0.12, P('#b9c4cd', 0.4, 0.12)], [14, 12.45, 12.85, 0, 5.75, 0.55, P(YELLOW, 0.35, 0.2)], [14, 15.05, 15.45, 0, 5.75, 0.55, P(YELLOW, 0.35, 0.2)], [14, 12.45, 15.45, 4.95, 5.75, 0.55, P(YELLOW, 0.35, 0.2)], [15, 0.2, 17.5, 4.95, 5.5, 0.08, P('#3a4046', 0.4)]],
    inner: [['renault', -10.6, 14.6, 'L', 3.7, 0.9, { tint: '#1a1d20', glow: 0.3 }], ['romb', -10.6, 17.6, 'L', 3.7, 1.3, { glow: 0.5 }], ['nissan', -10.6, 28.6, 'L', 3.7, 0.7, { tint: '#d2202b', glow: 0.6 }], ['dalas', -10.6, 36, 'L', 2.9, 0.4, { tint: '#2a3036', glow: 0.3 }], ['auto', -5.3, 17.9, 'F', 3.2, 0.5, { tint: '#2a3036', glow: 0.3 }]],
    discs: [[-20.6, 14.8, 2.6], [-22, 25.6, 2.6], [-22.6, 36, 2.6]],
    blind: [[12, 1.4, 6.6, 4, 5.2, 4]],
    signs: [['auto', 'F', 5.1, 5.08, 0.62, { tint: '#2a3036', glow: 0.35 }, 0.12], ['romb', 'F', 1.4, 5.08, 0.8, { glow: 0.3 }, 0.12], ['renault', 14, 6.2, 5.55, 0.82, { tint: '#1a1d20', glow: 0.1, deep: 0.16, side: '#111315' }, 0], ['romb', 14, 13.95, 5.35, 0.72, { glow: 0.4, deep: 0.05 }, 0.55], ['nissan', 15, 9, 5.22, 0.4, { tint: '#e3202c', glow: 0.9 }, 0.08], ['ieeja', 12, 4.3, 3.62, 0.4, { tint: '#2a3036', glow: 0.2 }, 0], ['1', 'F', 2.45, 3.98, 0.62, { tint: '#6d7980', glow: 0.1 }, 0], ['2', 'F', 7.6, 3.98, 0.62, { tint: '#6d7980', glow: 0.1 }, 0]] },
  // light-grey sheet, a long front of glass, the boards over it
  'favorits-main': { work: [0, 28, 99, 99], wall: PANEL('#c6cacc', 0.5), plinth: PLASTER('#8e9294'), frame: P('#5b6469', 0.35), gate: P('#a9b0b4', 0.35), eave: P('#aab0b3'), floor: '#6f767a', dado: '#454d53', accent: RED, tint: '#c6cacc',
    strips: [['L', 0.4, 8.6, 3.5, 4.95, 0.14, P(NAVY, 0.4, 0.1)], ['L', 8.7, 26, 3.5, 4.95, 0.1, P('#d9dde0', 0.4, 0.12)], ['F', 6.3, 6.6, 0, 3.5, 0.5, WHITE], ['F', 8.6, 8.9, 0, 3.5, 0.5, WHITE], ['F', 6.3, 8.9, 3, 3.5, 0.5, WHITE], ['R', 0.2, 10, 3.6, 4.7, 0.1, P('#f3c50f', 0.4, 0.15)]],
    inner: [['toyota', 6, 27.9, 'F', 3.2, 0.7, { glow: 0.4 }]], discs: [[3.4, 7, 2.2]], blind: [],
    signs: [['parts', 'L', 4.5, 4.22, 1.34, { glow: 0.35, rough: 0.4 }, 0.14], ['toyota', 'L', 15.4, 4.22, 0.95, { glow: 0.3 }, 0.1], ['favorits', 'F', 3.6, 4.35, 0.62, { tint: '#23282d', glow: 0.15, deep: 0.05 }, 0], ['favorits', 'L', 38.5, 5.2, 0.95, { tint: '#d2202b', glow: 0.7, deep: 0.1, side: '#8f1620' }, 0], ['opel', 'R', 4.6, 4.15, 0.9, { glow: 0.4 }, 0.1], ['serviss', 'R', 36, 4.6, 0.5, { tint: '#3c454b', glow: 0.1 }, 0], ['1', 'L', 35.4, 3.95, 0.6, { tint: '#3c454b' }, 0], ['2', 'L', 41.6, 3.95, 0.6, { tint: '#3c454b' }, 0]] },
  // a white block with two gates and the red letters, the glass of the shop beside it under a deep eave
  'kandavas-main': { work: [0, 0, 9.4, 99], wall: PLASTER('#eceae4'), plinth: PLASTER('#a29f98'), frame: P('#dfe3e5', 0.35), gate: P('#f0f1ef', 0.35), eave: P('#dfe1df'), floor: '#7d7a73', dado: '#7a3a34', accent: RED, tint: '#eceae4',
    strips: [['F', 0, 9.5, 3.55, 5.4, 0.45, WHITE], ['F', 9.6, 23.7, 3.1, 4.5, 0.9, P('#e4e6e5')], ['F', 9.6, 23.7, 3.02, 3.1, 0.92, P('#2f5f9e', 0.4, 0.1)]], inner: [['mobil', 9.5, 5, 'R', 2.9, 0.7, { glow: 0.4 }]], blind: [],
    signs: [['centrs', 'F', 4.75, 4.55, 0.86, { tint: '#c8242c', glow: 0.5, deep: 0.06, side: '#7d161b' }, 0.45], ['mobil', 'F', 14.4, 3.82, 0.92, { glow: 0.45 }, 0.9], ['dalas', 'F', 20, 3.8, 0.55, { tint: '#2f5f9e', glow: 0.25 }, 0.9]] },
  // the row of brown gates in the yard under a yellow band
  'riepu-main': { work: [0, 0, 14.4, 99], wall: PLASTER('#e3d9b6'), plinth: PLASTER('#8d877a'), frame: P('#6a4128', 0.45), gate: K('#7a4b2c', FK.wood), eave: P('#8a9094'), floor: '#75716a', dado: '#8a7a3c', accent: '#f0c419', tint: '#e3d9b6',
    strips: [['F', 0, 21.6, 3.7, 4.75, 0.16, P('#f0c419', 0.4, 0.12)]], blind: [], gable: [RIB('#8fa3ae'), 1.5],
    signs: [['tyres', 'F', 5, 4.22, 0.9, { glow: 0.35 }, 0.16], ['riepu', 'F', 12.4, 4.22, 0.6, { tint: '#1d2b5a', glow: 0.25 }, 0.16], ['michelin', 'F', 18.4, 4.22, 0.7, { glow: 0.35 }, 0.16]] },
  // grey panels under a dark green eave, a glass showroom with its porch, the red name
  'magistr-main': { work: [10.6, 0, 27.4, 99], wall: PANEL('#a4aaad', 0.5), plinth: PLASTER('#7b7e80'), frame: P('#8b959b', 0.35), gate: P('#c9ced1', 0.35), eave: K('#3f5e50', FK.rib, 0), floor: '#6d7377', dado: '#3f5e50', accent: RED, tint: '#a4aaad', hang: 0.7,
    strips: [['F', 32.2, 32.6, 0, 3.9, 2.1, P('#3f5e50')], ['F', 35.4, 35.8, 0, 3.9, 2.1, P('#3f5e50')], ['F', 32.2, 35.8, 3.45, 4.2, 2.3, K('#3f5e50', FK.rib, 0)]],
    inner: [['magistr', 27.5, 6, 'R', 3.2, 0.8, { tint: '#c8242c', glow: 0.6 }], ['kia', 40, 16.1, 'F', 3.2, 0.7, { tint: '#a5121d', glow: 0.6 }], ['skoda', 51.6, 16.1, 'F', 3.2, 0.6, { tint: '#2f7a46', glow: 0.5 }]], discs: [[43, 6, 2.4], [51.6, 6.6, 2.4]], blind: [],
    signs: [['magistr', 'F', 44, 4.02, 0.9, { tint: '#c8242c', glow: 0.7, deep: 0.08, side: '#7d161b' }, 0], ['skoda', 'F', 53.6, 4.02, 0.5, { tint: '#2f7a46', glow: 0.5 }, 0], ['serviss', 'F', 19, 4.12, 0.6, { tint: '#c8242c', glow: 0.5 }, 0], ['kia', 'F', 34, 3.82, 0.5, { tint: '#ffffff', glow: 0.7 }, 2.3], ['magistr', 'R', 8.3, 4, 0.8, { tint: '#c8242c', glow: 0.7 }, 0]] },
  // the two-storey front with its bands of windows, the workshops behind it
  'skuba-office': { wall: PLASTER('#f0f1ef'), plinth: PLASTER('#9a9d9e'), frame: P('#e6e9ea', 0.35), eave: P('#d2d5d6'), floor: '#a7a5a0', dado: '#d9d8d2', accent: RED, tint: '#f0f1ef',
    strips: [['L', 14.6, 20.2, 2.7, 2.95, 1.3, P('#d2d5d6')], ['L', 1.2, 35.2, 3.35, 3.5, 0.06, P('#cfd3d4')]],
    blind: [['L', 1.6, 34.8, 4.6, 6.2, 14], ['F', 1, 10.2, 4.6, 6.2, 4], ['F', 1, 10.2, 1, 2.5, 4], ['B', 1, 10.2, 4.6, 6.2, 4], ['B', 1, 10.2, 1, 2.5, 4]],
    signs: [['skuba', 'L', 17.4, 3.95, 0.9, { tint: '#d2202b', glow: 0.8, deep: 0.08, side: '#8f1620' }, 0], ['skuba', 'F', 5.6, 3.5, 0.7, { tint: '#d2202b', glow: 0.7 }, 0], ['aspert', 'F', 5.6, 7.05, 0.62, { tint: '#a5121d', glow: 0.6 }, 0], ['veikals', 'L', 17.4, 2.82, 0.2, { tint: '#23282d' }, 1.3]] },
  'skuba-work': { store: true, work: [0, 0, 18, 14], wall: PLASTER('#eceeec'), plinth: PLASTER('#9a9d9e'), frame: P('#c9ced1', 0.35), gate: P('#7f8d97', 0.35), eave: P('#cfd3d4'), floor: '#787c7d', dado: '#6d3b3d', accent: RED, tint: '#eceeec',
    strips: [['F', 0.2, 18.6, 4.6, 5.6, 0.1, P(RED, 0.4, 0.12)]], blind: [],
    signs: [['serviss', 'F', 9.6, 5.1, 0.66, { tint: '#ffffff', glow: 0.6 }, 0.1], ['1', 'F', 4.4, 4, 0.7, { tint: '#6d7980' }, 0], ['2', 'F', 9.6, 4, 0.7, { tint: '#6d7980' }, 0], ['3', 'F', 14.8, 4, 0.7, { tint: '#6d7980' }, 0], ['kia', 'F', 21, 4.6, 0.7, { tint: '#a5121d', glow: 0.6 }, 0]] },
  // white ribbed sheet under a blue roof: the boards look at the street, the gates at the yard
  'sdauto-main': { work: [0, 0, 14.8, 99], wall: RIB('#eef0ef'), plinth: PLASTER('#a3a5a4'), frame: P('#2c5fae', 0.4), gate: P('#2c5fae', 0.4), eave: P('#23282d'), floor: '#74777a', dado: '#2c5fae', accent: '#2c5fae', tint: '#eef0ef', gable: [RIB('#2b62b4'), 1.3],
    strips: [], blind: [],
    signs: [['sd', 'B', 14.6, 3.35, 1.7, { glow: 0.15, rough: 0.5 }, 0.05], ['velo', 'B', 5.6, 3.35, 1.7, { glow: 0.15, rough: 0.5 }, 0.05], ['serviss', 'F', 7.4, 4.05, 0.52, { tint: '#23498a', glow: 0.3 }, 0]] },
  // the low yellow workshop beside the blue house of two storeys
  'malu-work': { work: [0, 0, 99, 99], wall: PLASTER('#e4b640'), plinth: PLASTER('#8d877a'), frame: P('#e9ebea', 0.4), gate: P('#e8eae9', 0.4), eave: P('#8a9094'), floor: '#75777a', dado: '#23498a', accent: YELLOW, tint: '#e4b640',
    strips: [['F', 0, 8.4, 3.75, 4.5, 0.08, P('#23498a', 0.4, 0.1)]], blind: [],
    signs: [['serviss', 'F', 4.2, 4.12, 0.52, { tint: '#f4e9bd', glow: 0.5 }, 0.08], ['remonts', 'B', 4.2, 2.6, 2.3, { glow: 0.2, rough: 0.5 }, 0.04], ['dalas', 'L', 3.2, 3.4, 0.5, { tint: '#23498a' }, 0]] },
  'malu-shop': { wall: RIB('#214a8c'), turn: true, plinth: PLASTER('#8b8e90'), frame: P('#eef0ef', 0.35), eave: P('#1b3d74'), floor: '#a39e94', dado: '#c9c6bd', accent: YELLOW, tint: '#214a8c',
    strips: [], blind: [['F', 1.8, 23.2, 4.3, 5.6, 8, 1.4], ['L', 1.8, 13, 4.3, 5.6, 4, 1.4], ['R', 1.8, 13, 4.3, 5.6, 4, 1.4]],
    signs: [['centrs', 'F', 19.4, 6.3, 0.78, { tint: '#f1ead2', glow: 0.5, deep: 0.07, side: '#8f8a78' }, 0], ['centrs', 'R', 4.8, 6.3, 0.78, { tint: '#f1ead2', glow: 0.5, deep: 0.07, side: '#8f8a78' }, 0], ['veikals', 'F', 20.1, 2.95, 0.5, { tint: '#f4d35e', glow: 0.5 }, 0]] },
  // guessed from the orthophoto: a hall of light sheet with a pale blue roof
  'autodoms-main': { work: [0, 0, 99, 14.6], wall: PANEL('#d3dadd', 0.4), plinth: PLASTER('#8e9294'), frame: P('#56707e', 0.4), gate: P('#5f8296', 0.4), eave: P('#56707e'), floor: '#73787a', dado: '#56707e', accent: '#2f7fa8', tint: '#d3dadd', gable: [RIB('#8fb0c0'), 1.2],
    strips: [['F', 0, 9.3, 4.2, 5.6, 0.1, P('#2f5f78', 0.4, 0.1)]], blind: [],
    signs: [['autodoms', 'F', 4.7, 5.05, 0.72, { tint: '#ffffff', glow: 0.7, deep: 0.05 }, 0.1], ['serviss', 'F', 4.7, 4.42, 0.3, { tint: '#cfe3ee', glow: 0.5 }, 0.1], ['autodoms', 'L', 11.6, 4.8, 0.7, { tint: '#2f5f78', glow: 0.2 }, 0]] },
  'pitstop-main': { work: [0, 0, 14.8, 99], wall: PANEL('#dcdedd', 0.45), plinth: PLASTER('#84878a'), frame: P('#2b2f33', 0.4), gate: P('#c3202a', 0.4), eave: P('#2b2f33'), floor: '#6c6f72', dado: '#2b2f33', accent: RED, tint: '#dcdedd',
    strips: [['F', 0, 19.6, 3.75, 4.95, 0.1, P('#23272b', 0.35, 0.05)], ['F', 0, 19.6, 3.66, 3.75, 0.12, P(RED, 0.4, 0.3)]], blind: [],
    signs: [['pitstop', 'F', 7.6, 4.36, 0.86, { tint: '#ffffff', glow: 0.8, deep: 0.05 }, 0.1], ['check', 'F', 2.2, 4.36, 0.42, { glow: 0.3 }, 0.1], ['check', 'F', 13, 4.36, 0.42, { glow: 0.3 }, 0.1], ['serviss', 'F', 17, 4.36, 0.4, { tint: '#f0c419', glow: 0.6 }, 0.1]] },
  'pitstop-store': { store: true, wall: K('#b9b2a4', FK.brick), plinth: PLASTER('#84878a'), frame: P('#e4e6e5', 0.4), eave: P('#8a9094'), floor: '#8b8881', dado: '#b9b7af', accent: RED, tint: '#b9b2a4', strips: [], blind: [], signs: [] }
};
// what stands in the yards: the face of a totem and the colour of its edge, the flags
const TOTEMS = { renault: ['t_renault', '#eef0f0'], favorits: ['t_favorits', '#c3202a'], magistr: ['t_kia', '#d9dcde'], magistr2: ['t_peugeot', '#1a2130'] };
const FLAGS = { renault: [['#ffffff', 0.65], ['#f2b51d', 0.35]], riepu: [['#1d3a86', 0.6], ['#f0c419', 0.4]], magistr: [['#c3202a', 0.7], ['#ffffff', 0.3]] };

export { FLAGS, LOOKS, P, TOTEMS };

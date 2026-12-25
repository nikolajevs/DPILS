import { FK } from './fuel-material.js';
import { K } from '../fortress/hall-mesh.js';

/* ---- how the brands of the filling stations look, off photographs of Mapillary ----
   fascia(e): the bands round the edge of a canopy from its foot up, [from, to, the look] in shares of its height, for the
   edge e { long: along the canopy, sign: it carries the name }; lean: how far its top leans out; sign: the name on it [name,
   colour, height, how far its middle is up, deep, over: stands on the edge]; soffit, col (round or square), cab: the body of
   a pump, cap: its top, plate: the picture on it, over: what hangs over the pumps; totem: the face (fuel-signs.js) and the
   colour of its edge; shop: wall, frame of the glass, the band [from, to, the look] over its floor and how far it stands
   out, sign, eave, hip: the look of a hipped roof; flag; wash: the self-service wash. OVER: a station that differs. */
const P = (c, r = 0.4, g = 0) => K(c, FK.paint, r, g), LIT = 0.3;
const WHITE = P('#eef0ef'), STEEL = P('#a6aaad', 0.32), DARK = P('#26292c', 0.45), PLANKS = K('#d9dad6', FK.soffit, 0, 0.3), RIBS = K('#c6c8c4', FK.rib, 0, 0.3);
const flat = (...rows) => () => rows;
const BR = {
  ck: {
    fascia: flat([0, 0.13, P('#ee7a14', 0.4, LIT)], [0.13, 1, P('#9c1118', 0.35, LIT)]), sign: ['ck', '#ffffff', 0.74, 0.57, 0.12], soffit: RIBS, col: { round: 0.17, k: STEEL, flare: true }, cab: P('#c9cdcf', 0.35), cap: P('#9c1118', 0.35, 0.2), plate: 'plus', over: 'miles', bin: P('#c4161c', 0.4), totem: ['ck', '#a3141b'],
    shop: { wall: ['#544d4a', FK.brick], frame: P('#3b3e41', 0.4), eave: K('#c9cccd', FK.rib), sign: ['ck', '#ffffff', 0.62, 3.62, 0.08], trim: P('#e3b51c', 0.6), floor: '#a9a69f', accent: '#c4161c', posters: ['coffee', 'hotdog', 'wash'] },
    flag: [['#8e1016', 0.4], ['#b9560c', 0.2], ['#8e1016', 0.4]], wash: { band: P('#f0c000', 0.4, LIT), ink: '#17191c', name: 'wash', post: STEEL }, kerb: '#b7b4ac'
  },
  neste: {
    fascia: e => (e.long ? [[0, 0.62, P('#0e3f96', 0.35, LIT)], [0.62, 0.7, K('#ffffff', FK.paint, 0.4, 0.9)], [0.7, 1, P('#0e3f96', 0.35, LIT)]] : [[0, 0.1, P('#0e3f96', 0.35, LIT)], [0.1, 1, P('#7fbc2c', 0.35, LIT)]]), sign: ['neste', '#ffffff', 0.5, 0.34, 0.1], soffit: K('#dfe1de', FK.rib, 0, 0.3), col: { square: 0.16, k: P('#7fbc2c', 0.4) }, portal: P('#7fbc2c', 0.38, 0.12), cab: WHITE, cap: P('#0e3f96', 0.35, 0.2), plate: 'futura', over: 'prod', bin: P('#0e3f96', 0.4), totem: ['neste', '#0b3d91'],
    shop: { wall: ['#e7e9e8', FK.panel, 0.47], frame: P('#e9ebec', 0.4), band: [[3.12, 4.0, P('#0e3f96', 0.35, LIT)], [4.0, 4.1, P('#7fbc2c', 0.35, LIT)]], out: 0.16, sign: ['neste', '#ffffff', 0.52, 3.56, 0.06], floor: '#b9b8b2', accent: '#0e3f96', posters: ['coffee', 'fluid', 'hotdog'] },
    flag: [['#0e3f96', 0.7], ['#7fbc2c', 0.3]], wash: { band: P('#0e3f96', 0.35, LIT), ink: '#ffffff', name: 'mazgatava', post: P('#7fbc2c', 0.4) }, kerb: '#b7b4ac'
  },
  intergaz: {
    fascia: () => [[0, 1, K('#c3c8cc', FK.rib, 0, 0.1), true]], sign: ['intergaz', '#1f55b5', 0.62, 0.55, 0.12], soffit: K('#e6e7e4', FK.soffit, 0, 0.3), col: { square: 0.15, k: WHITE }, cab: P('#d9dcde', 0.35), cap: P('#1c4ba4', 0.35, 0.2), plate: 'own', over: 'gaze', bin: P('#1c4ba4', 0.4), totem: ['intergaz', '#1c4ba4'],
    shop: { wall: ['#e9e8e2', FK.plaster, 0.2], frame: WHITE, band: [[3.05, 3.95, K('#c3c8cc', FK.rib, 0, 0.1), true]], out: 0.5, hip: K('#6c7276', FK.tile), hipY: 3.95, sign: ['minimarkets', '#1f55b5', 0.46, 3.5, 0.08], floor: '#b7b2a8', accent: '#1c4ba4', posters: ['energy', 'coffee', 'ice'] },
    flag: [['#1c4ba4', 0.7], ['#ffffff', 0.3]], kerb: '#58a9d6'
  },
  viada: {
    fascia: e => (e.sign ? [[0, 0.1, K('#ffffff', FK.paint, 0.4, 0.95)], [0.1, 1, P('#b8141d', 0.35, LIT)]] : [[0, 0.1, P('#b8141d', 0.35, LIT)], [0.1, 1, P('#f1f1ef', 0.35, 0.25)]]), sign: ['viada', '#ffffff', 0.56, 0.56, 0.1], soffit: K('#eceded', FK.soffit, 0, 0.32), col: { round: 0.12, k: WHITE }, cab: P('#e6e7e6', 0.35), cap: P('#b8141d', 0.35, 0.2), plate: 'own', over: 'num', bin: P('#b8141d', 0.4), totem: ['viada', '#b8151d'],
    shop: { wall: ['#e9eae8', FK.panel, 0.4], frame: P('#b8141d', 0.38), band: [[3.12, 4.05, P('#b8141d', 0.35, LIT)], [4.05, 4.13, P('#f1f1ef', 0.35, LIT)]], out: 0.16, sign: ['viada', '#ffffff', 0.5, 3.58, 0.06], floor: '#b4b1ab', accent: '#b8141d', posters: ['coffee', 'hotdog', 'energy'] },
    flag: [['#b8141d', 0.6], ['#ffffff', 0.4]], wash: { band: P('#b8141d', 0.35, LIT), ink: '#ffffff', name: 'mazgatava', post: WHITE }, kerb: '#b7b4ac'
  },
  ingrida: {
    fascia: flat([0, 0.9, P('#f2bd00', 0.38, LIT)], [0.9, 1, P('#cf2019', 0.35, LIT)]), lean: 0.32, sign: ['ingrida', '#cf2019', 0.56, 0.45, 0.1], soffit: K('#e7e8e5', FK.soffit, 0, 0.3), col: { square: 0.16, k: P('#9b9fa2', 0.4) }, cab: P('#f2bd00', 0.35), cap: P('#cf2019', 0.35, 0.2), plate: 'own', over: 'num', bin: P('#3b3f43', 0.5), totem: ['ingrida', '#d3211c'],
    shop: { wall: ['#e6e4dd', FK.plaster, 0.5], frame: P('#5a5f63', 0.4), band: [[3.12, 4.06, P('#f2bd00', 0.38, LIT)], [4.06, 4.15, P('#cf2019', 0.35, LIT)]], out: 0.18, sign: ['ingrida', '#cf2019', 0.52, 3.58, 0.06], floor: '#b6b0a3', accent: '#cf2019', posters: ['hotdog', 'coffee', 'ice'] },
    flag: [['#f2bd00', 0.75], ['#cf2019', 0.25]], kerb: '#b7b4ac'
  },
  kool: {
    fascia: flat([0, 1, P('#25282a', 0.3)]), sign: ['kool', '#ffffff', 0.95, 1.75, 0.16, true], soffit: K('#2e3133', FK.soffit, 0, 0.5), col: { square: 0.14, k: P('#1d2022', 0.35), stay: true }, cab: P('#212426', 0.3), cap: P('#27b34b', 0.35, 0.35), plate: 'own', over: 'num', bin: P('#27b34b', 0.4), totem: ['kool', '#141617'],
    shop: { wall: ['#33373a', FK.panel, 0.24], frame: P('#17191b', 0.35), band: [[3.2, 3.26, P('#27b34b', 0.35, 0.8)]], out: 0.03, eave: P('#17191b', 0.35), sign: ['kool', '#ffffff', 0.72, 3.78, 0.1], floor: '#8d8c89', accent: '#27b34b', posters: ['energy', 'coffee', 'hotdog'] },
    flag: [['#17191b', 0.6], ['#27b34b', 0.4]], kerb: '#a9a69f'
  },
  lpg: {
    fascia: () => [[0, 0.82, K('#eceeec', FK.rib, 0, 0.12), true], [0.82, 1, P('#1f9e47', 0.35, LIT)]], sign: ['lpg', '#1f9e47', 0.44, 0.42, 0.05], soffit: PLANKS, col: { square: 0.09, k: WHITE }, cab: WHITE, cap: P('#1f9e47', 0.35, 0.2), plate: 'own', over: 'num', bin: P('#1f9e47', 0.4), totem: ['lpg', '#f1f2ef'],
    shop: { wall: ['#eceeec', FK.panel, 0.4], frame: P('#e9ebea', 0.4), band: [[3.12, 3.9, P('#eceeec', 0.4, 0.2)], [3.9, 4.05, P('#1f9e47', 0.35, LIT)]], out: 0.12, sign: ['lpg', '#1f9e47', 0.4, 3.5, 0.04], floor: '#b4b1ab', accent: '#1f9e47', posters: ['fluid', 'energy'] },
    flag: [['#ffffff', 0.5], ['#1f9e47', 0.5]], kerb: '#b7b4ac'
  },
  virsi: {
    fascia: flat([0, 0.36, P('#0d4a9a', 0.35, LIT)], [0.36, 0.42, K('#ffffff', FK.paint, 0.4, 0.8)], [0.42, 1, P('#2f9b38', 0.35, LIT)]), sign: ['virsi', '#ffffff', 0.5, 0.71, 0.1], soffit: PLANKS, col: { round: 0.16, k: WHITE }, cab: WHITE, cap: P('#2f9b38', 0.35, 0.2), plate: 'own', over: 'num', bin: P('#0d4a9a', 0.4), totem: ['virsi', '#2f9b38'],
    shop: { wall: ['#3a3532', FK.panel, 0.3], frame: P('#2b2e30', 0.35), band: [[3.12, 3.45, P('#0d4a9a', 0.35, LIT)], [3.45, 4.15, P('#2f9b38', 0.35, LIT)]], out: 0.16, sign: ['virsi', '#ffffff', 0.54, 3.82, 0.06], floor: '#a8a39a', accent: '#2f9b38', posters: ['coffee', 'hotdog', 'wash'] },
    flag: [['#2f9b38', 0.6], ['#0d4a9a', 0.4]], kerb: '#b7b4ac'
  },
  plain: {
    fascia: flat([0, 0.75, P('#e4e5e2', 0.4, 0.2)], [0.75, 1, P('#5f6b75', 0.4, 0.1)]), sign: ['degviela', '#3c4751', 0.4, 0.38, 0.04], soffit: PLANKS, col: { square: 0.12, k: P('#c9ccca', 0.4) }, cab: P('#dfe1df', 0.35), cap: P('#5f6b75', 0.35, 0.1), plate: 'own', over: 'num', bin: P('#5f6b75', 0.4), totem: ['lpg', '#5f6b75'],
    shop: { wall: ['#dedbd3', FK.plaster, 0.7], frame: P('#5f6b75', 0.4), floor: '#aaa69c', accent: '#5f6b75', posters: ['fluid'] }, flag: [['#ffffff', 1]], wash: { band: P('#3d6f9e', 0.35, LIT), ink: '#ffffff', name: 'mazgatava', post: STEEL }, kerb: '#b7b4ac'
  }
};
BR.parts = { shop: { ...BR.neste.shop, frame: P('#4a5158', 0.4), band: [[3.12, 4.0, P('#e3e5e4', 0.4, 0.2)], [4.0, 4.12, P('#d08a1c', 0.35, LIT)]], sign: ['dalas', '#23282d', 0.44, 3.56, 0.05], accent: '#d08a1c', parts: true, posters: ['fluid', 'energy'] } };
const RED = P('#b8141d', 0.35, LIT), PALE = P('#f1f1ef', 0.35, 0.3), STRIPES = flat([0, 0.2, PALE], [0.2, 0.3, RED], [0.3, 0.42, PALE], [0.42, 0.52, RED], [0.52, 1, PALE]);
const OVER = {
  neste1: { shop: { hip: K('#6e2a26', FK.tile), hipY: 4.12 } },
  ing1: { shop: { wall: ['#b49a78', FK.brick] } },
  ing2: { shop: { wall: ['#dfe0dd', FK.panel, 0.4], eave: K('#8a8f93', FK.rib) } },
  via3: { fascia: flat([0, 0.3, P('#23272a', 0.35)], [0.3, 0.86, PALE], [0.86, 1, P('#b8141d', 0.35, LIT)]), sign: ['viada', '#b8141d', 0.44, 0.58, 0.06], soffit: K('#8f9394', FK.rib, 0, 0.35), shop: { wall: ['#e8e8e4', FK.plaster, 0.35], frame: P('#e4e6e5', 0.4), band: [[3.12, 3.9, K('#dfe2e2', FK.rib, 0, 0.1), true]], out: 0.45, hip: K('#34383b', FK.tile), hipY: 3.9, sign: ['degviela', '#33383c', 0.4, 3.5, 0.05] } },
  via5: { fascia: STRIPES, sign: ['viada', '#b8141d', 0.36, 0.76, 0.05], shop: { band: [[3.12, 3.4, PALE], [3.4, 3.47, RED], [3.47, 3.56, PALE], [3.56, 3.63, RED], [3.63, 4.1, PALE]], sign: ['viada', '#b8141d', 0.34, 3.86, 0.04], frame: P('#dfe1e0', 0.4) } }
};
// the look of a station: that of its brand, its shop's, and where it differs
function lookOf(S, by) { const A = BR[S.b], O = OVER[S.k] || {}; return { ...A, ...O, shop: { ...(by ? BR[by].shop : A.shop), ...O.shop } }; }
/* how far the pavement before the front runs from the door d: [from, to] along the wall, up to a gate */
function frontOf(p, d) {
  const n = p.outer.length >> 1, j = (d.edge + 1) % n, L = Math.hypot(p.outer[2 * j] - p.outer[2 * d.edge], p.outer[2 * j + 1] - p.outer[2 * d.edge + 1]); let a = -d.s, b = L - d.s;
  for (const g of p.doors) if (g.gate && g.edge === d.edge) { const q = g.s - d.s; if (q < 0) a = Math.max(a, q + g.w / 2 + 0.35); else b = Math.min(b, q - g.w / 2 - 0.35); }
  return [a, b];
}

export { BR, P, frontOf, lookOf };

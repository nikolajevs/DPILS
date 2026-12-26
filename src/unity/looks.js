import { S } from './surface.js';

/* ---------- how the rooms of Vienības nams are finished ----------
   By the look of a room in the plan (plan.mjs room). floor, wall, ceil: surfaces (surface.js S); dado: [its height, its
   surface, upright grain]; crown: the moulding under the ceiling (0 none, 1 small, 2 a wide cove); lamp: the kind of its lamps
   (draw.js LAMP), pitch: metres between them, i: how strong each, warm: how warm, drop: how far under the ceiling. The grand
   rooms follow the photographs in docs/city-places.md, the rest is made up to suit them. */
const WHITE = S('#e9e7df'), CEIL = S('#efeee8'), GRID = S('#dcdcd6', 'ceil'), OAK = S('#a87b48', 'boards', 0.1), PARQUET = S('#a9743c', 'parquet'), TERRAZZO = S('#a8a194', 'terrazzo'), LINO = S('#8c8678', 'lino');
const led = { lamp: 'panel', pitch: 3, i: 3.2, warm: 0.05, drop: 0.02 }, globes = { lamp: 'globe', pitch: 3.4, i: 3.6, warm: 0.55, drop: 0.42 };
const LOOK = {
  // the theatre
  foyer: { floor: S('#c0b49e', 'tiles', 0.6), wall: S('#e2d6bb'), dado: [1.3, S('#8d7d6c', 'marble')], ceil: CEIL, crown: 2, lamp: 'globe', pitch: 3.6, i: 5.4, warm: 0.6, drop: 0.7 },
  mirror: { floor: PARQUET, wall: S('#ded8c4'), dado: [0.9, S('#e8e4d6')], ceil: CEIL, crown: 2, lamp: 'crystal', pitch: 6.6, i: 17, warm: 0.6, drop: 1.25 },
  foyer2: { floor: PARQUET, wall: S('#dcc9a4'), dado: [1, S('#e6dfcd')], ceil: CEIL, crown: 1, ...globes },
  gallery: { floor: PARQUET, wall: S('#cfd6cb'), dado: [1, S('#e4e2d6')], ceil: CEIL, crown: 1, ...globes, pitch: 3.8 },
  theatre: { floor: S('#6a4a34', 'boards', 0.1), wall: S('#c2c9bb'), ceil: S('#d3dccd'), crown: 2, lamp: 'round', pitch: 4.4, i: 7.5, warm: 0.45, drop: 0.06 },
  stage: { floor: S('#3b2f27', 'boards', 0.15), wall: S('#2b2b2e'), ceil: S('#1d1d20'), crown: 0, lamp: 'none', i: 0, warm: 0.5 },
  stone: { floor: TERRAZZO, wall: S('#ddd3bd'), dado: [1.3, S('#97897a', 'marble')], ceil: CEIL, crown: 0, ...globes },
  // the wing of the concert hall
  konc: { floor: S('#b5a78f', 'tiles', 0.5), wall: S('#ece8dd'), dado: [0.9, S('#a98f6d', 'marble')], ceil: CEIL, crown: 1, ...globes, i: 4.2 },
  small: { floor: PARQUET, wall: S('#b98f33'), dado: [0.16, S('#e8e2d0')], ceil: S('#eae7e4'), crown: 2, lamp: 'crystal', pitch: 5.6, i: 15, warm: 0.45, drop: 1.05 },
  concert: { floor: PARQUET, wall: S('#e8e6e0'), dado: [0.18, S('#8a6238', 'wood')], ceil: S('#cfcfe2'), crown: 2, lamp: 'ring', pitch: 11, i: 60, warm: 0.4, drop: 3.9 },
  show: { floor: OAK, wall: WHITE, ceil: S('#e4e2da'), crown: 0, lamp: 'spots', pitch: 2.4, i: 2.6, warm: 0.45, drop: 0.24 },
  museum: { floor: S('#6d4c30', 'boards', 0.9), wall: S('#9a5440', 'brick'), ceil: S('#4b3a2c', 'wood'), crown: 0, lamp: 'bulb', pitch: 2.4, i: 2.4, warm: 1, drop: 0.9 },
  dress: { floor: LINO, wall: S('#e2d4cc'), ceil: CEIL, crown: 1, ...globes },
  // the shops, the bank
  flowers: { floor: S('#c4c0b4', 'tiles', 0.4), wall: S('#d3decb'), ceil: GRID, ...led }, books: { floor: OAK, wall: S('#ece6d8'), ceil: GRID, ...led }, bank: { floor: S('#c9c6bd', 'tiles', 0.6), wall: S('#eceae4'), dado: [1, S('#e08a3c')], ceil: GRID, ...led },
  store: { floor: S('#8f8b84', 'lino'), wall: S('#c9c7bf'), ceil: S('#d9d7d0'), ...led, i: 2.2 }, vita: { floor: S('#d9d8d2', 'tiles', 0.4), wall: S('#f0eee9'), dado: [0.9, S('#b8393b')], ceil: GRID, ...led }, market: { floor: S('#c2bfb5', 'tiles', 0.4), wall: S('#eeece4'), dado: [1, S('#6f9a4e')], ceil: GRID, ...led },
  info: { floor: OAK, wall: S('#eeece4'), dado: [1, S('#5e9a4a')], ceil: GRID, ...led },
  // the wings
  corridor: { floor: LINO, wall: S('#ece8da'), dado: [1.45, S('#b4bfae')], ceil: CEIL, crown: 0, ...globes, pitch: 4.4, i: 3.4 },
  stairs: { floor: TERRAZZO, wall: S('#ece8da'), dado: [1.45, S('#b4bfae')], ceil: CEIL, ...globes },
  office: { floor: S('#77736c', 'lino'), wall: S('#e8e5dc'), ceil: GRID, ...led }, work: { floor: LINO, wall: S('#d3d6cb'), ceil: CEIL, ...led }, cloak: { floor: S('#b3a68f', 'tiles', 0.4), wall: S('#d9c79f'), ceil: CEIL, ...globes },
  library: { floor: OAK, wall: S('#ebe6d9'), ceil: CEIL, crown: 1, lamp: 'strip', pitch: 3.2, i: 3.8, warm: 0.3, drop: 0.55 }, digital: { floor: S('#5b6470', 'lino'), wall: S('#eceae6'), dado: [1, S('#e2873a')], ceil: GRID, ...led }, usa: { floor: S('#46536b', 'lino'), wall: S('#ebe7de'), dado: [0.9, S('#33456e')], ceil: GRID, ...led },
  class: { floor: PARQUET, wall: S('#e6e0c9'), ceil: CEIL, crown: 1, ...globes }, art: { floor: OAK, wall: S('#efede6'), ceil: CEIL, lamp: 'strip', pitch: 3, i: 4, warm: 0.1, drop: 0.5 },
  tradition: { floor: S('#8a6238', 'boards', 0.9), wall: S('#ebe0c6'), dado: [1.1, S('#96693a', 'wood', 0.2), true], ceil: S('#e8e0cc'), lamp: 'pendant', pitch: 3.2, i: 3.6, warm: 0.8, drop: 0.85 },
  cafe: { floor: S('#a7937a', 'tiles', 0.3), wall: S('#d3c3a4'), dado: [1.1, S('#6d4527', 'wood', 0.4), true], ceil: CEIL, lamp: 'pendant', pitch: 2.9, i: 3.2, warm: 0.8, drop: 0.95 }, bar: { floor: S('#54351f', 'boards', 0.6), wall: S('#7c3530'), dado: [1.1, S('#4b2c1a', 'wood', 0.6), true], ceil: S('#e2d6c2'), crown: 1, lamp: 'pendant', pitch: 2.8, i: 3.4, warm: 0.9, drop: 0.95 },
  media: { floor: S('#c08d52', 'boards', 0.05), wall: S('#efece6'), ceil: S('#c2582b'), crown: 0, lamp: 'crystal', pitch: 4.8, i: 7, warm: 0.55, drop: 0.75 }, dance: { floor: S('#b98a50', 'boards', 0.05), wall: S('#e3e4de'), dado: [0.9, S('#b98a50', 'wood', 0.4), true], ceil: CEIL, ...led, pitch: 3.4 }
};
export { LOOK };

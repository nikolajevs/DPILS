// no imports: the game server reads it too (server/world.mjs, src/buildings/houses.mjs)
const hb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/* ---- the private houses of Darba iela (Кожзавод), as photographed ----
   The generic builder picks a wall colour from WALLPAL[style] and almost every house here carries style 5 (wood), so
   the whole street read as identical timber boxes. Mapillary (2019–2022, the sequence along the lane) and the cadastre
   show a mix: white/cream silicate-brick houses with grey slate roofs, weathered grey timber, a couple of painted
   orange/terracotta timber houses, and plastered beige/pink/yellow houses with metal or tile roofs. Each row: the
   centre of the cadastral outline (matched within 3 m, like kimija.mjs), the address, and {row the facade family
   (0 plaster, 1 brick, 2 silicate, 5 timber), wall colour, roof colour, mat roof material}. Only colours/materials are
   overridden — geometry, lidar roof shape, windows and collisions stay with the generic builder. */
const DARBA_HOUSES = [
  [728, -335, 'Darba iela 18', { row: 2, wall: '#e9e6df', roof: '#8f9282', mat: 1 }],
  [745, -352, 'Darba iela (yard, SW)', { row: 5, wall: '#9a958c', roof: '#8f9282', mat: 1 }],
  [763, -336, 'Darba iela 17', { row: 2, wall: '#e8e8e4', roof: '#9a9a92', mat: 1 }],
  [749, -317, 'Darba iela 16', { row: 5, wall: '#b06a3a', roof: '#8a5a3a', mat: 3 }],
  [777, -321, 'Darba iela (yard)', { row: 5, wall: '#9a958c', roof: '#8f9282', mat: 1 }],
  [763, -302, 'Darba iela 15', { row: 2, wall: '#e6e6e0', roof: '#9a9a92', mat: 1 }],
  [797, -305, 'Darba iela 14A', { row: 5, wall: '#8f8a80', roof: '#6d7175', mat: 1 }],
  [781, -285, 'Darba iela 13', { row: 2, wall: '#ddd0b0', roof: '#6a4a3a', mat: 4 }],
  [815, -300, 'Darba iela 12', { row: 0, wall: '#e0d0cc', roof: '#8f9282', mat: 1 }],
  [793, -269, 'Darba iela 11', { row: 5, wall: '#a08050', roof: '#5a5a58', mat: 5 }],
  [808, -254, 'Darba iela 9', { row: 0, wall: '#e8c880', roof: '#4d4c4c', mat: 4 }],
  [835, -277, 'Darba iela 10', { row: 0, wall: '#d8c8b0', roof: '#6d7175', mat: 1 }],
  [845, -258, 'Darba iela 8', { row: 5, wall: '#9a958c', roof: '#8f9282', mat: 1 }],
  [833, -237, 'Darba iela 7', { row: 0, wall: '#d8c0a0', roof: '#7a4a3a', mat: 3 }],
];
let DG = null;
function darbaOf(cx, cz) {
  if (!DG) { DG = new Map(); for (const r of DARBA_HOUSES) { const k = Math.floor(r[0] / 20) * 100000 + Math.floor(r[1] / 20); let l = DG.get(k); if (!l) DG.set(k, l = []); l.push(r); } }
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of DG.get((Math.floor(cx / 20) + i) * 100000 + Math.floor(cz / 20) + j) || []) if (Math.hypot(r[0] - cx, r[1] - cz) < 3) return r[3];
  return null;
}
const darbaWall = c => hb(c);
export { DARBA_HOUSES, darbaOf, darbaWall };

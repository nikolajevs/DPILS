/* The place of each picture a shader program reads (src/render/units.js): what many materials share stands on the same
   place in every program (HOME), the rest take what is free, from the first place on. Checked by tools/places-test.mjs. */
const HOME = { envMap: 15, tLamp: 14, dfgLUT: 13, uGrain: 12, tRainCover: 11, uMacro: 10, uProbeA: 9, uProbeB: 8, tTerr: 7, tPatch: 6, tDet: 5, uStreetCube: 4 };

/* list: the samplers of a program, { id, size } (size: so many side by side, an array of them); most: the places of the
   video card → [[sampler, place], …], or null when they do not fit */
function places(list, most) {
  const free = Array(most).fill(true), out = [], rest = [];
  for (const u of list) {
    const h = u.size ? undefined : HOME[u.id];
    if (h !== undefined && h < most && free[h]) { free[h] = false; out.push([u, h]); } else rest.push(u);
  }
  for (const u of rest.sort((a, b) => (b.size || 1) - (a.size || 1))) {   // the arrays first: they want places side by side
    const n = u.size || 1; let i = 0;
    while (i + n <= most && !free.slice(i, i + n).every(Boolean)) i++;
    if (i + n > most) return null;
    free.fill(false, i, i + n); out.push([u, i]);
  }
  return out;
}

export { HOME, places };

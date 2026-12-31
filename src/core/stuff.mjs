/* ---------- what a plain thing is made of ----------
   The things without a picture (the builders GB(false) of geometry.js: posts, railings, kiosks, shelters, steps, cornices …) had
   one roughness, and a painted post shone as little as a concrete step: all of it cast of one plastic. Each vertex says now
   what it is made of, and the shader (skinned, src/render/wall-grain.js) gives it the gloss, the metal and the grain of that.
   The number travels in the lowest bits of the three bytes of the colour: no memory, and a step of 1/255 is not seen.
   Whoever draws may say it: G.stuff for all that follows, till the landmark is done; else the helpers that know the size of a
   thing — box, lathe, lmBar, lmLathe, lmBoxL, lmBoxW — tell it by the size and the colour (stuffOf), and what they leave as
   stone is G.base (the shelter of a stop: steel). */
const STUFF = { stone: 0, paint: 1, zinc: 2, plastic: 3, wood: 4, board: 5, granite: 6, gloss: 7 };   // stone: concrete and plaster too; wood: its grain runs upright, board: level; granite: polished; gloss: enamel, glass that is only a dark plate
// the roughness and the metal of each, bytes (KitGB, src/buildings/kit.js; the shader has its own, finer)
const ROUGH = [217, 107, 122, 125, 180, 180, 100, 50], METAL = [0, 0, 140, 0, 0, 0, 0, 0];

/* c: the colour, bytes; a, b: the sizes in plan, h: the height, metres. A bar is painted steel, galvanised where it is a plain
   grey, a board where it is brown; so are small things in a strong or a nearly black colour. What is of the colours of
   brick and earth and no bar, and all that is large, stays stone. */
function stuffOf(c, a, b, h) {
  const p = Math.min(a, b, h), q = Math.max(Math.min(a, b), Math.min(Math.max(a, b), h)); if (q > 1.3 && p > 0.13) return 0;   // the two smaller sizes
  const hi = Math.max(c[0], c[1], c[2]), lo = Math.min(c[0], c[1], c[2]), s = hi ? (hi - lo) / hi : 0;
  const hue = c[0] === hi && c[2] === lo && hi > lo ? (c[1] - lo) / (hi - lo) : -1, earth = hue > 0.08 && hue < 0.8 && hi < 225, brown = earth && hue > 0.25 && s > 0.24 && s < 0.68;
  if (brown && (q < 0.17 || p < 0.06 && s > 0.3)) return h > a && h > b ? STUFF.wood : STUFF.board;
  if (q < 0.17) return s < 0.12 && hi > 104 && hi < 196 ? STUFF.zinc : STUFF.paint;
  if (earth) return 0;
  return p < 0.13 && (s > 0.5 || hi < 64) || q < 0.6 && hi < 72 || q < 1.3 && s > 0.5 ? STUFF.paint : 0;
}

export { METAL, ROUGH, STUFF, stuffOf };

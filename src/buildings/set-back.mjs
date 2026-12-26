/* How far back the frames stand in the wall, metres: by the row of the facade atlas (src/render/facade-atlas.mjs draws their
   openings, the shader gives them the depth: src/render/wall-grain.js), of a shop window and of the standard blocks. The
   glass of a hollow house stands just behind the frame its facade draws. */
const SET_BACK = { 0: 0.13, 1: 0.13, 2: 0.12, 3: 0.1, 4: 0.14, 5: 0.05, 6: 0.09, 7: 0.08, 8: 0.04, 9: 0.05, 10: 0.09, 11: 0.08, shop: 0.16, ser: 0.1 };

export { SET_BACK };

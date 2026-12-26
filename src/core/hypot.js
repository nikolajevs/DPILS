/* The browser's own Math.hypot is careful with numbers no city has (sums past 1e308, below 1e-308) and takes 26 ns; the
   build asks for 60 million lengths. Here: the plain root, 5 ns, the same but for the last bit. For the page and its
   helpers (src/core/helper-worker.mjs); the server keeps the careful one. */
const careful = Math.hypot, root = Math.sqrt;
Math.hypot = function (x, y, z) {
  const n = arguments.length;
  return n === 2 ? root(x * x + y * y) : n === 3 ? root(x * x + y * y + z * z) : careful.apply(Math, arguments);
};

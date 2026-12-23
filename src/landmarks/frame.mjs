/* A local frame [x0, z0, ux, uz]: u runs along (ux, uz) from the origin, v a quarter turn from it. lmW: a point of the
   frame in the world, lmL: a point of the world in the frame. Shared by the page and the server. */
const lmW = (f, u, v) => [f[0] + u * f[2] - v * f[3], f[1] + u * f[3] + v * f[2]];
const lmL = (f, x, z) => [(x - f[0]) * f[2] + (z - f[1]) * f[3], -(x - f[0]) * f[3] + (z - f[1]) * f[2]];

export { lmL, lmW };

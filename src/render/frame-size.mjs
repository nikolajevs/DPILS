// The slider still sets exactly the old number of scene pixels. Only enlarge the final colour image,
// at most twice along a side and up to 1.5 MP. Neither limit can lower the player's chosen resolution.
export function frameSize(width, height, dpr, pr, enabled) {
  const scene = Math.min(dpr, pr);
  const w = Math.max(1, Math.floor(width * scene)), h = Math.max(1, Math.floor(height * scene));
  const limit = Math.min(dpr, 2 * scene, Math.sqrt(1500000 / (width * height)));
  const upscale = !!enabled && Math.floor(width * limit) > w && Math.floor(height * limit) > h;
  return { w, h, upscale, ratio: upscale ? limit : scene };
}

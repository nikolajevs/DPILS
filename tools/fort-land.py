#!/usr/bin/env python3
"""The colour of the ground of the fortress works: textures/fort_land.webp, a metre a pixel.

Where the grass of the ramparts is trodden, burnt or mown, where it stands lush in a wet moat: from the orthophoto of the
Latvian state land survey (LGIA, Ortofoto, 6th cycle, 0.25 m, CC0). What stands on the ground in it — trees, bushes,
houses, by the heights of the lidar — and the shadows are taken out and filled from the ground round them; under trees the
ground is a little darker and browner. The mean is brought to the colour of the city's grass (#5d7042, AREA_HEX of
src/world/palette.js), so that the works do not differ from the lawns beside them.

Usage: python3 tools/fort-land.py <cache-dir>     (numpy, scipy, pillow)
The cache is that of tools/fort-relief.mjs, which leaves the points of the lidar there (points.bin: run it first); the
tile of the orthophoto (315 MB) is downloaded into it once.
"""
import os
import subprocess
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

URL = 'https://s3.storage.pub.lvdc.gov.lv/lgia-opendata/ortofoto_rgb_v6/2443/2443-52_1.tif'
X0, Z0, W, H = -3412, -1020, 1280, 1152          # the frame of the city, metres: LAND of src/fortress/ground.js
# the pixel of the tile at (x, z): cityToLKS of tools/lks92.js over the corner of the tile (2443-52_1.tfw), linear here to 0.1 m
PX = (4267.1 + 2790 * 4.006 + 390 * 0.144, 4.006, 0.144, 5172.7 - 2790 * 0.144 + 390 * 3.999, -0.144, 3.999)
MEAN = (93, 112, 66)


def lin(c):
    c = np.asarray(c, np.float32) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255


def main():
    cache = sys.argv[1]
    tif = os.path.join(cache, '2443-52_1.tif')
    if not os.path.exists(tif):
        subprocess.run(['curl', '-sS', '--fail', '--retry', '5', '-C', '-', '-o', tif + '.part', URL], check=True)
        os.rename(tif + '.part', tif)
    Image.MAX_IMAGE_PIXELS = None
    k = 4                                        # samples a metre
    c0, cx, cz, r0, rx, rz = PX
    im = Image.open(tif).transform((W * k, H * k), Image.AFFINE,
                                   (cx / k, cz / k, c0 + cx * X0 + cz * Z0, rx / k, rz / k, r0 + rx * X0 + rz * Z0), Image.BILINEAR)
    a = lin(np.asarray(im.convert('RGB')))
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)

    # how high things stand on the ground, by the metre
    P = np.fromfile(os.path.join(cache, 'points.bin'), np.float32).reshape(-1, 4)
    i, j = np.floor(P[:, 0] - X0).astype(int), np.floor(P[:, 1] - Z0).astype(int)
    ok = (i >= 0) & (j >= 0) & (i < W) & (j < H)
    P, i, j = P[ok], i[ok], j[ok]
    ground = np.full((H, W), np.inf, np.float32)
    g = P[:, 3] == 2
    np.minimum.at(ground, (j[g], i[g]), P[g, 2])
    ix = nd.distance_transform_edt(~np.isfinite(ground), return_distances=False, return_indices=True)
    ground = ground[ix[0], ix[1]]
    top = ground.copy()
    np.maximum.at(top, (j, i), P[:, 2])
    tall = nd.median_filter(top - ground, 3)
    tree = nd.binary_dilation(tall > 1.2, iterations=2)
    crown = nd.gaussian_filter((tall > 3).astype(np.float32), 2.0)

    # what of the photograph is ground: not under a thing that stands, not in a shadow
    up = np.repeat(np.repeat(tree, k, 0), k, 1)
    v = ~up
    soft = nd.gaussian_filter(np.where(v, lum, 0), 40) / np.maximum(nd.gaussian_filter(v.astype(np.float32), 40), 1e-3)
    shade = nd.binary_dilation(nd.gaussian_filter(lum, 1.5) < 0.55 * soft, iterations=3)
    v &= ~shade
    blue = a[:, :, 2] > a[:, :, 1] * 0.98        # roofs, asphalt, water: no grass, but bare earth is (red over green)
    v &= ~nd.binary_dilation(blue, iterations=1)
    print('ground in the photograph: %d %%' % round(100 * v.mean()))

    # by the metre, the holes filled from ever farther round
    n = v.reshape(H, k, W, k).sum((1, 3)).astype(np.float32)
    s = (a * v[:, :, None]).reshape(H, k, W, k, 3).sum((1, 3))
    out, w = s / np.maximum(n, 1)[:, :, None], np.clip(n / (k * k * 0.5), 0, 1)
    acc, left = out * w[:, :, None], 1 - w
    for sg in (1.5, 3, 6, 12, 25, 50):
        d = nd.gaussian_filter(n, sg)
        m = nd.gaussian_filter(s, (sg, sg, 0)) / np.maximum(d, 1e-6)[:, :, None]
        q = np.clip(d / 1.5, 0, 1) * left
        acc += m * q[:, :, None]
        left -= q
    acc += np.array([0.1, 0.15, 0.06]) * left[:, :, None]
    acc = nd.gaussian_filter(acc, (0.6, 0.6, 0))

    mean = np.average(acc.reshape(-1, 3), axis=0, weights=(v.reshape(H, k, W, k).mean((1, 3)) > 0.5).ravel())
    acc = lin(MEAN) * (np.maximum(acc, 1e-4) / mean) ** 0.85
    acc *= 1 - crown[:, :, None] * np.array([0.16, 0.24, 0.22])
    img = Image.fromarray(np.clip(srgb(acc), 0, 255).round().astype(np.uint8))
    img.save('textures/fort_land.webp', quality=72, method=6)
    print('textures/fort_land.webp', img.size, os.path.getsize('textures/fort_land.webp') // 1024, 'KB')


if __name__ == '__main__':
    main()

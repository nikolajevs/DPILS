#!/usr/bin/env python3
"""The grain of the ground near the eye: textures/ground_grain.webp and ground_grain_n.webp, 4096 x 1024 each.

src/render/ground-grain.js packs them into one array of textures on the video card, a layer per tile, from the left:

  asphalt   the stones of the wearing course, 1.25 m a tile (ambientCG Asphalt023S)
  concrete  the washed sand and gravel of the pavers, 1.1 m a tile (Concrete049)
  earth     trodden sandy earth with pebbles, 1.6 m a tile (Ground062S)
  wear      what is larger: in the first file the stains of an old street, 4.6 m a tile (Asphalt020L), in the second its
            fine cracks, 4 m a tile (Asphalt026A); both grey

All of them are scans of ambientCG, CC0. The first file holds how bright each point is against the mean of its
surroundings, sqrt(ratio / 4), so 0.5 is the mean and white is four times as bright; the ground shaders multiply their
own colours by it. The slow drift of brightness over a tile is taken out: the eye finds a repeat by it. The second file
holds the normal maps of the scans (OpenGL, green up).

Unpack the 2K JPG archives into <dir>/<name>/ (https://ambientcg.com/get?file=<name>_2K-JPG.zip; 1K for the last two) and
run from the repository root: python3 tools/gen-ground-textures.py <dir>
"""
import glob, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 1024
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)


def load(src, name, what):
    f = glob.glob(os.path.join(src, name, f'*_{what}.jpg'))
    if not f:
        sys.exit(f'{name}: no {what} map in {src}')
    return Image.open(f[0]).convert('RGB')


def linear(im):
    a = np.asarray(im, np.float32) / 255
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def halve(a):   # down to S by whole pixels: the mean of the light, not of its code
    k = a.shape[0] // S
    return a.reshape(S, k, S, k, -1).mean((1, 3)) if k > 1 else a


def blur(a, sigma):   # a Gaussian that wraps round the edges
    f = np.fft.fftfreq(S)[:, None] ** 2 + np.fft.rfftfreq(S)[None] ** 2
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * sigma ** 2 * f), s=(S, S)).astype(np.float32)


def grain(src, name, flat, soft=1.0, tint=1.0):
    """The ratio of a scan to its mean, the drift over more than `flat` pixels taken out; soft: a power that calms it"""
    c = halve(linear(load(src, name, 'Color')))
    c /= c.mean((0, 1))   # the tint of the whole belongs to the colour of the ground, that of a stone to the stone
    l = c @ LUM
    k = l / blur(l, flat)
    k = np.maximum(k, 1e-3) ** soft
    k /= k.mean()
    return np.clip(np.sqrt((1 + (c / l[..., None] - 1) * tint) * k[..., None] / 4), 0, 1)


def normals(src, name):
    n = np.asarray(load(src, name, 'NormalGL'), np.float32) / 127.5 - 1
    n = halve(n)
    n[..., 2] = np.sqrt(np.clip(1 - n[..., 0] ** 2 - n[..., 1] ** 2, 0.05, 1))
    return n * 0.5 + 0.5


def grey(a):
    return np.repeat(np.sqrt(np.clip(a[..., None] / 4, 0, 1)), 3, 2)


def main(src):
    stains = halve(linear(load(src, 'Asphalt020L', 'Color'))) @ LUM
    stains = stains / blur(stains, 170)
    cracks = halve(linear(load(src, 'Asphalt026A', 'Color'))) @ LUM
    cracks = blur(cracks, 2.2) / blur(cracks, 120)
    cracks = np.clip(cracks / np.percentile(cracks, 30), 0, 1) ** 2.4   # only what is darker than the asphalt round it
    a = [grain(src, 'Asphalt023S', 90), grain(src, 'Concrete049', 70, 0.7), grain(src, 'Ground062S', 110), grey(stains / stains.mean())]
    b = [normals(src, 'Asphalt023S'), normals(src, 'Concrete049'), normals(src, 'Ground062S'), np.repeat(cracks[..., None], 3, 2)]
    for tiles, name, q in ((a, 'ground_grain', 72), (b, 'ground_grain_n', 72)):
        for t in tiles:
            print(name, t.mean((0, 1)).round(3), t.std((0, 1)).round(3))
        im = Image.fromarray(np.rint(np.concatenate(tiles, 1) * 255).clip(0, 255).astype(np.uint8))
        out = os.path.join(ROOT, 'textures', name + '.webp')
        im.save(out, quality=q, method=6)
        print(out, im.size, os.path.getsize(out))


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])

#!/usr/bin/env python3
"""The crushed stone of the tracks: textures/ballast.webp and textures/ballast_n.webp.

1024 x 1024 px over 1.6 x 1.6 m, tileable. Every stone is a convex lump of a few flat facets, 25 to 60 mm across, laid
over those below it, as the granite ballast of the railway and of the tram beds in Daugavpils (Mapillary 2020-2021):

  ballast.webp    the colour of the stones, near grey (the material tints it), dark in the gaps between them
  ballast_n.webp  R, G the slope along x and z, B the height (0 the bottom of the gaps, 1 the top of the stones)

Deterministic: the same files every run. Run from the repository root: python3 tools/gen-track-textures.py
"""
import numpy as np
from PIL import Image

S, SS = 1024, 2
N = S * SS
MM = 1600 / N                      # millimetres to a pixel of the big picture
rng = np.random.default_rng(20261224)


def blur(a, r):
    """A tileable Gaussian blur, r pixels."""
    f = np.fft.rfftfreq(N)[None, :] ** 2 + np.fft.fftfreq(N)[:, None] ** 2
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * r * r * f), s=a.shape).astype(np.float32)


def stones():
    h = np.zeros((N, N), np.float32)                 # millimetres
    own = np.zeros((N, N), np.int32)
    facet = np.zeros((N, N), np.float32)
    n = 6800
    size = 12 + 17 * rng.random(n) ** 1.5            # the half width, mm
    low = np.sort(rng.random(n)) * 26                # what is laid last lies highest
    for k in range(n):
        r = size[k] / MM
        cx, cy = rng.random(2) * N
        w = int(r * 1.5) + 2
        ix, iy = np.arange(int(cx) - w, int(cx) + w + 1), np.arange(int(cy) - w, int(cy) + w + 1)
        x, y = (ix - cx) / r, ((iy - cy) / r)[:, None]
        sq, a = 0.68 + 0.32 * rng.random(), rng.random() * np.pi
        u, v = x * np.cos(a) + y * np.sin(a), (y * np.cos(a) - x * np.sin(a)) / sq
        top = np.full(u.shape, 9.0, np.float32)
        which = np.zeros(u.shape, np.float32)
        m = rng.integers(5, 8)
        t0 = rng.random() * 6.28
        planes = [(t0 + (j + 0.7 * rng.random()) * 6.283 / m, 1.1 + 1.6 * rng.random(), 0.82 + 0.3 * rng.random()) for j in range(m)]
        planes += [(rng.random() * 6.28, 0.12 + 0.35 * rng.random(), 2.0 + rng.random()) for _ in range(3)]     # the flat top, broken in two or three
        for j, (t, slope, at) in enumerate(planes):
            p = (at - (u * np.cos(t) + v * np.sin(t))) * slope if j < m else 0.62 + 0.1 * j / m - (u * np.cos(t) + v * np.sin(t)) * slope
            which = np.where(p < top, j, which)
            top = np.minimum(top, p)
        z = low[k] + np.minimum(top, 1.3) * size[k] * 0.62
        gy, gx = np.meshgrid(iy % N, ix % N, indexing='ij')
        on = (top > 0) & (z > h[gy, gx])
        h[gy[on], gx[on]] = z[on]
        own[gy[on], gx[on]] = k + 1
        facet[gy[on], gx[on]] = which[on]
    return h, own, facet, n


def noise(cells, seed):
    g = np.random.default_rng(seed).random((cells, cells)).astype(np.float32)
    t = (np.arange(N) + 0.5) / N * cells
    i, f = np.floor(t).astype(int), (t % 1)
    f = f * f * (3 - 2 * f)
    a = g[i % cells][:, i % cells] * (1 - f) + g[i % cells][:, (i + 1) % cells] * f
    b = g[(i + 1) % cells][:, i % cells] * (1 - f) + g[(i + 1) % cells][:, (i + 1) % cells] * f
    return a * (1 - f[:, None]) + b * f[:, None]


h, own, facet, n = stones()
grain = noise(512, 3) * 0.5 + noise(1024, 4) * 0.5
h += (noise(256, 5) - 0.5) * 1.6 + (grain - 0.5) * 0.9
# the kinds of stone: grey granite, darker gabbro, a warm and a pinkish one, a pale limestone now and then
KIND = np.array([[118, 116, 113], [96, 96, 97], [128, 118, 104], [130, 112, 104], [156, 151, 141]], np.float32)
pick = rng.choice(5, n + 1, p=[0.46, 0.2, 0.17, 0.1, 0.07])
tone = 0.82 + 0.36 * rng.random(n + 1)
col = KIND[pick[own]] * tone[own][..., None]
frng = np.random.default_rng(9).random((n + 1, 12)).astype(np.float32)
col *= (0.93 + 0.14 * frng[own, facet.astype(int)])[..., None]
col *= (0.8 + 0.4 * grain)[..., None]
speck = np.random.default_rng(11).random((N, N))
col *= np.where(speck > 0.97, 1.25, np.where(speck < 0.04, 0.7, 1.0))[..., None]
# the gaps: dark by how far the stones round it stand over a point
deep = np.clip((blur(h, 26 / MM) - h) / 16, 0, 1) * 0.6 + np.clip((blur(h, 9 / MM) - h) / 9, 0, 1) * 0.7
col *= (1 - 0.82 * np.clip(deep, 0, 1))[..., None]

gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * MM)
gz = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * MM)


def down(a):
    return a.reshape(S, SS, S, SS, -1).mean((1, 3)).squeeze()


lo, hi = np.percentile(h, [2, 99])
nx, nz = [127.5 - 127.5 * np.clip(down(g) / 1.6, -1, 1) for g in (gx, -gz)]      # OpenGL, green up: v runs against the rows of the picture
hh = np.clip((down(h) - lo) / (hi - lo), 0, 1) * 255
rgb = down(col)
print('mean colour', rgb.reshape(-1, 3).mean(0).round(1), 'mean height', round(hh.mean() / 255, 3))
Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save('textures/ballast.webp', quality=82, method=6)
Image.fromarray(np.stack([nx, nz, hh], -1).round().astype(np.uint8)).save('textures/ballast_n.webp', quality=76, method=6)

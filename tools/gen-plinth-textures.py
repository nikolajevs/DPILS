#!/usr/bin/env python3
"""The materials of the plinths: textures/facade_plinth.webp and its normal map facade_plinth_n.webp, 1280 x 256 each.

The facade atlas (src/render/textures.js facadeAtlas) takes them 1:1 into its rows 12 and 13; the shader repeats a cell
along the plinth and down it (src/render/plinth-glsl.js holds the size of each in metres), so each tiles both ways. The
house's own colour of the plinth multiplies them. After the street photographs of the city (Mapillary 2016-2024), from
the left:

  cement  the grey cement render of the Soviet brick houses and of most private ones: sand, trowel marks, pits, flakes
          off the finishing coat, 1.4 m a tile
  panel   the plinth panels of the blocks: concrete with the gravel showing, 1.4 m a tile
  stone   split field stones in mortar under the old brick and timber houses, 2.6 x 1.3 m a tile (two cells): the wall of
          textures/fort_stone.webp (Poly Haven, CC0; tools/gen-fort-textures.py), its stones brought closer in tone
  slabs   granite slabs 60 x 30 cm on the renovated and new buildings, 1.2 m a tile

What is larger than a tile (the dirt from the splashing rain, moss, patches, cracks, the seams of the panels) the shader draws.
Deterministic. Run from the repository root: python3 tools/gen-plinth-textures.py [--preview <file.png>]
"""
import importlib.util, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('facades', os.path.join(ROOT, 'tools', 'gen-facade-textures.py'))
F = importlib.util.module_from_spec(spec); spec.loader.exec_module(F)
N, M, X, Y = F.N, F.M, F.X, F.Y
noise, fbm, ss, ellipse, blur = F.noise, F.fbm, F.ss, F.ellipse, F.blur


def cement():
    rng = np.random.default_rng(301)
    sand = noise(256, 256, 1) - 0.5
    coarse = noise(128, 128, 2) - 0.5
    lump = fbm(14, 14, 3, 3) - 0.5
    # the sweeps of the trowel: long shallow ridges, bent
    bend = X + 0.06 * noise(3, 3, 4)
    trowel = noise(5, 34, 5, bend, Y + 0.10 * noise(2, 2, 6)) - 0.5
    h = 0.5 + 0.055 * sand + 0.05 * coarse + 0.16 * lump + 0.10 * trowel
    v = 0.80 * (1 + 0.10 * sand + 0.06 * coarse + 0.12 * lump + 0.05 * trowel)
    for _ in range(170):   # pits, where a grain of sand came out
        r = rng.uniform(0.0022, 0.0062)
        ix, e = ellipse(rng.random(), rng.random(), r, r * rng.uniform(0.6, 1.1))
        v[ix] *= 1 - 0.38 * e; h[ix] -= 0.10 * e
    for _ in range(9):   # flakes off the finishing coat: a little deeper, a little lighter
        r = rng.uniform(0.012, 0.035); ix, e = ellipse(rng.random(), rng.random(), r, r * rng.uniform(0.5, 0.9))
        k = np.clip(e * 3 - 0.8 + 1.2 * lump[ix], 0, 1); v[ix] *= 1 + 0.09 * k; h[ix] -= 0.07 * k
    c = v[..., None] * np.array([1.0, 0.985, 0.955], np.float32)
    return c, h, 2.6


def panel():
    rng = np.random.default_rng(302)
    base = fbm(9, 9, 11, 3) - 0.5
    fine = noise(256, 256, 12) - 0.5
    v = 0.70 * (1 + 0.10 * base + 0.08 * fine)
    c = v[..., None] * np.array([1.0, 0.98, 0.94], np.float32)
    h = 0.46 + 0.04 * fine + 0.06 * base
    stones = np.array([[0.92, 0.90, 0.86], [0.62, 0.60, 0.58], [0.80, 0.72, 0.64], [0.50, 0.50, 0.52], [0.74, 0.70, 0.66]], np.float32)
    for _ in range(9000):   # the gravel, 5-14 mm
        r = rng.uniform(0.0022, 0.0052); ix, e = ellipse(rng.random(), rng.random(), r, r * rng.uniform(0.65, 1.0))
        k = np.clip(e * 2.2, 0, 1); s = stones[rng.integers(len(stones))] * rng.uniform(0.85, 1.12)
        c[ix] = c[ix] * (1 - k[..., None] * 0.85) + s * (k * 0.85)[..., None]
        h[ix] = np.maximum(h[ix], 0.46 + 0.16 * np.sqrt(e))
    smooth = ss(0.60, 0.74, fbm(4, 4, 13, 3))   # where the cement still covers it
    c = c * (1 - 0.8 * smooth[..., None]) + (0.76 * (1 + 0.08 * fine))[..., None] * np.array([1.0, 0.98, 0.95]) * 0.8 * smooth[..., None]
    h = h * (1 - 0.7 * smooth) + 0.55 * 0.7 * smooth
    return c, h, 4.0


def slabs():
    rng = np.random.default_rng(303)
    nx, ny = 2, 4
    ry = Y * ny; r = np.floor(ry).astype(int) % ny; rx = X * nx + 0.5 * (r % 2); q = np.floor(rx).astype(int) % nx
    tx, ty = rx - np.floor(rx), ry - np.floor(ry)
    d = np.minimum(np.minimum(tx, 1 - tx) / nx, np.minimum(ty, 1 - ty) / ny)
    joint = 1 - ss(0.0020, 0.0042, d)
    tone = 1 + rng.normal(0, 0.07, (ny, nx)).astype(np.float32)[r, q]
    g1, g2, g3 = noise(256, 256, 21), noise(170, 170, 22), noise(90, 90, 23)
    v = 0.66 * tone * (1 + 0.10 * (fbm(5, 5, 24, 3) - 0.5))
    c = v[..., None] * np.array([1.0, 0.985, 0.97], np.float32)
    c = c * (1 - 0.45 * ss(0.62, 0.8, g1))[..., None]                       # mica
    c = c + (0.20 * ss(0.62, 0.82, g2))[..., None] * np.array([1.0, 0.97, 0.94])   # quartz
    c = c * (1 + 0.10 * (g3 - 0.5))[..., None]
    c = c * (1 - 0.55 * joint)[..., None]
    h = 0.55 + 0.012 * (g1 - 0.5) - 0.30 * joint - 0.06 * (1 - ss(0.004, 0.010, d))
    return c, h, 5.0


def normal(h, k):
    """The normals of a height (already at the size of the tile), periodic; y up the wall."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


def down3(c):
    return np.dstack([F.down(c[..., k]) for k in range(3)])


def main():
    col, nrm = [], []
    for fn in (cement, panel):
        c, h, k = fn(); col.append(down3(np.clip(c, 0, 1))); nrm.append(normal(F.down(h), k * 2.4))
    st = Image.open(os.path.join(ROOT, 'textures', 'fort_stone.webp')).convert('RGB').resize((512, 256), Image.LANCZOS)
    s = np.asarray(st, np.float32) / 255
    g = s.mean(axis=2, keepdims=True); s = g + (s - g) * 0.72; s = 0.60 + (s - s.mean()) * 0.86   # calmer than on the ramparts
    col.append(np.clip(s, 0, 1))
    n = np.asarray(Image.open(os.path.join(ROOT, 'textures', 'fort_stone_n.webp')).convert('RGB').resize((512, 256), Image.LANCZOS), np.float32) / 255
    nrm.append(n)
    c, h, k = slabs(); col.append(down3(np.clip(c, 0, 1))); nrm.append(normal(F.down(h), k * 2.0))
    C, NN = np.concatenate(col, axis=1), np.concatenate(nrm, axis=1)
    a, b = os.path.join(ROOT, 'textures', 'facade_plinth.webp'), os.path.join(ROOT, 'textures', 'facade_plinth_n.webp')
    ci, ni = [Image.fromarray(np.round(np.clip(q, 0, 1) * 255).astype(np.uint8), 'RGB') for q in (C, NN)]
    ci.save(a, 'WEBP', quality=90, method=6); ni.save(b, 'WEBP', quality=88, method=6)
    print(C.shape, os.path.getsize(a), os.path.getsize(b), 'means', [np.round(q.mean(axis=(0, 1)), 2).tolist() for q in col])
    if '--preview' in sys.argv:
        L = np.array([-0.45, 0.5, 0.74]); lam = np.clip(((NN * 2 - 1) * L).sum(axis=2), 0, 1)
        lit = np.clip(C * (0.35 + 0.95 * lam)[..., None], 0, 1)
        P = np.concatenate([C, NN, lit], axis=0); Image.fromarray((P * 255).astype(np.uint8)).save(sys.argv[sys.argv.index('--preview') + 1])


if __name__ == '__main__':
    main()

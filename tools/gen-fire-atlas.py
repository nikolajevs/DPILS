#!/usr/bin/env python3
"""The fire of the napalm: textures/fire.webp, 4096 x 2048, one grey channel.

Made from the image sequences of real fluid simulations (Houdini) that Unity Labs Paris gave away under CC0:
https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks
The files (about 110 MB) are not kept in the repository. Unpack into one folder, each archive into a folder of its name:

  SmallFlame01-flipbooks.zip            SmallFlame01/SmallFlame01-temperature_16x4.exr
  SmallFlame01-smaller-flipbooks.zip    SmallFlame01-smaller/SmallFlame01-smaller-temperature_16x4.exr
  Explosion02HD-sequence-exr.zip        Explosion02HD/explosion02HD-frame001.exr and on

What src/game/fire.js finds in the picture (cells from the top left, frame after frame along the rows):

  left half     16 x 8 cells of 128 x 256: two loops of a flame, 60 frames each, the second from frame 64.
                The square root of the temperature.
  right half    8 x 8 cells of 256 x 256: a fireball that burns out into black smoke, 32 frames.
                Top 4 rows: its light L in stops, log2(1 + 200 L) / 15. Bottom 4 rows: how much it hides.

Every cell fades to black at its rim, so that no frame leaks into its neighbour in the small mip levels.
Run from the repository root: python3 tools/gen-fire-atlas.py <folder with the unpacked archives>
"""
import glob
import os
import struct
import sys
import zlib

import numpy as np
from PIL import Image

FLAMES = (('SmallFlame01', 1.3), ('SmallFlame01-smaller', 1.8))   # the folder, the temperature that is white
COLS, ROWS = 15, 4                 # the cells of a flame's sheet: 15 across, for all that the name says 16
FRAMES = 32                        # of the fireball, out of its hundred: closer together at the start, where it is fast


def read_exr(path):
    """The channels of a scanline EXR (no compression, ZIPS or ZIP) as float32 arrays."""
    b = open(path, 'rb').read()
    p, attr = 8, {}
    while b[p]:
        e = b.index(0, p); name = b[p:e].decode(); p = e + 1
        e = b.index(0, p); kind = b[p:e].decode(); p = e + 1
        size = struct.unpack_from('<i', b, p)[0]; p += 4
        if kind == 'chlist':       # some of these files give the size of the list wrong: walk it
            q = p
            while b[q]:
                q = b.index(0, q) + 17
            size = q + 1 - p
        attr[name] = b[p:p + size]; p += size
    p += 1
    chans, q, c = [], 0, attr['channels']
    while c[q]:
        e = c.index(0, q)
        chans.append((c[q:e].decode(), struct.unpack_from('<i', c, e + 1)[0])); q = e + 17
    x0, y0, x1, y1 = struct.unpack('<4i', attr['dataWindow'])
    w, h, comp = x1 - x0 + 1, y1 - y0 + 1, attr['compression'][0]
    lines = {0: 1, 2: 1, 3: 16}[comp]
    blocks = (h + lines - 1) // lines
    size, kind = {0: 4, 1: 2, 2: 4}, {0: '<u4', 1: '<f2', 2: '<f4'}
    out = {n: np.zeros((h, w), np.float32) for n, _ in chans}
    row = sum(size[t] for _, t in chans) * w
    for o in struct.unpack_from(f'<{blocks}Q', b, p):
        y, s = struct.unpack_from('<ii', b, o)
        d, k = b[o + 8:o + 8 + s], min(lines, h - (y - y0))
        if comp and s < row * k:   # unpack: the differences, then the two halves of the bytes laced together
            a = (np.cumsum(np.frombuffer(zlib.decompress(d), np.uint8).astype(np.int32) - 128) + 128).astype(np.uint8)
            r, m = np.empty_like(a), (len(a) + 1) // 2
            r[0::2], r[1::2] = a[:m], a[m:]; d = r.tobytes()
        i = 0
        for line in range(k):
            for n, t in chans:
                z = w * size[t]
                out[n][y - y0 + line] = np.frombuffer(d[i:i + z], kind[t]); i += z
    return out


def fit(a, w, h):
    how = Image.LANCZOS if a.shape[1] > w * 1.2 else Image.BICUBIC
    return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), how))


def rim(w, h, m):
    f = lambda n: np.clip(np.minimum(np.arange(n) + 0.5, n - np.arange(n) - 0.5) / m, 0, 1)
    return np.outer(f(h), f(w))


def main(src):
    atlas = np.zeros((2048, 4096), np.float32)
    for k, (name, white) in enumerate(FLAMES):
        t = np.maximum(read_exr(os.path.join(src, name, f'{name}-temperature_16x4.exr'))['R'], 0)
        h, w = t.shape
        for i in range(COLS * ROWS):
            r, c = divmod(i, COLS)
            cell = t[round(r * h / ROWS):round((r + 1) * h / ROWS), round(c * w / COLS):round((c + 1) * w / COLS)]
            r, c = divmod(i, 16); y, x = (4 * k + r) * 256, c * 128
            atlas[y:y + 256, x:x + 128] = np.sqrt(np.clip(fit(cell, 128, 256) / white, 0, 1)) * rim(128, 256, 4)
    files = sorted(glob.glob(os.path.join(src, 'Explosion02HD', '*.exr')))
    for i in range(FRAMES):
        ch = read_exr(files[round(3 + 96 * (i / (FRAMES - 1)) ** 1.2)])
        light = np.maximum(ch['R'] * 0.5 + ch['G'] * 0.35 + ch['B'] * 0.15, 0)
        r, c = divmod(i, 8); y, x = r * 256, 2048 + c * 256
        for dy, a in ((0, np.log2(1 + 200 * light) / 15), (1024, np.clip(ch['A'], 0, 1))):
            atlas[y + dy:y + dy + 256, x:x + 256] = np.clip(fit(a, 256, 256), 0, 1) * rim(256, 256, 5)
    img = Image.fromarray((np.clip(atlas, 0, 1) * 255 + 0.5).astype(np.uint8))
    img.convert('RGB').save('textures/fire.webp', quality=85, method=6)


if __name__ == '__main__':
    main(sys.argv[1])

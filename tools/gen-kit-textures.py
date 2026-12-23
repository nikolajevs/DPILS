#!/usr/bin/env python3
"""The atlas of the small parts of the houses: textures/kit.webp and textures/kit_n.webp.

The balconies, the chimneys, the gates of the garages and the doors of the sheds (src/buildings/kit.js) are drawn from
one atlas, 2048 x 2048: 4 columns x 8 rows of cells 512 x 256; a tall piece takes two rows. Drawn after street
photographs of Daugavpils (Mapillary 2016-2024).

  kit.webp    RGB albedo, the occlusion of the crevices in it. A: how much of the tint of the vertices a pixel takes,
              0.5 none (rust, bare wood, glass, mortar) to 1 all; in the pieces with gaps (CUT: the bars of a railing,
              loose boards, the washing) A is the cut-out, and there a neutral grey takes the tint, a colour does not
  kit_n.webp  half the size: R, G the normal in the frame of the piece (x along u, y up), B roughness; glass is < 0.13

Everything is drawn 3x larger and averaged down. Deterministic: the same files every run.
Run from the repository root: python3 tools/gen-kit-textures.py [--preview <dir>]
"""
import os
import sys
import numpy as np
from PIL import Image

SS = 3
CW, CH = 512, 256
COLS, ROWS = 4, 8
rng = np.random.default_rng


PERIODIC_Y = [False]      # the pieces that repeat up the wall too (brick, concrete, render) set it while they are drawn


def vnoise(shape, px, py, seed):
    """Value noise of px x py cells over the piece, periodic along x (and along y, see PERIODIC_Y)."""
    h, w = shape
    g = rng(seed).random((py + 1, px)).astype(np.float32)
    if PERIODIC_Y[0]:
        g[-1] = g[0]
    x = (np.arange(w, dtype=np.float32) + 0.5) / w * px
    y = (np.arange(h, dtype=np.float32) + 0.5) / h * py
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    tx, ty = x - ix, y - iy
    tx, ty = tx * tx * (3 - 2 * tx), (ty * ty * (3 - 2 * ty))[:, None]
    a, b = g[iy][:, ix % px], g[iy][:, (ix + 1) % px]
    c, d = g[iy + 1][:, ix % px], g[iy + 1][:, (ix + 1) % px]
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty


def fbm(shape, px, py, seed, octaves=4, gain=0.5):
    out = np.zeros(shape, np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        out += amp * vnoise(shape, px << o, max(1, py << o), seed + 101 * o)
        tot += amp
        amp *= gain
    return out / tot


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, r):
    """Box blur twice, periodic along x, clamped along y."""
    for _ in range(2):
        p = np.concatenate([a[:, -r:], a, a[:, :r + 1]], 1).cumsum(1, dtype=np.float64)
        p = np.concatenate([np.zeros((a.shape[0], 1)), p], 1)
        a = ((p[:, 2 * r + 1:2 * r + 1 + a.shape[1]] - p[:, :a.shape[1]]) / (2 * r + 1)).astype(np.float32)
        p = np.concatenate([np.repeat(a[:1], r, 0), a, np.repeat(a[-1:], r + 1, 0)], 0).cumsum(0, dtype=np.float64)
        p = np.concatenate([np.zeros((1, a.shape[1])), p], 0)
        a = ((p[2 * r + 1:2 * r + 1 + a.shape[0]] - p[:a.shape[0]]) / (2 * r + 1)).astype(np.float32)
    return a


class Piece:
    """A piece Wm x Hm metres on w x h pixels: X, Y metres (Y up), the layers of its surface."""

    def __init__(self, Wm, Hm, w=CW, h=CH, seed=1):
        self.Wm, self.Hm, self.w, self.h = Wm, Hm, w, h
        self.shape = (h * SS, w * SS)
        x = (np.arange(w * SS, dtype=np.float32) + 0.5) / (w * SS) * Wm
        y = Hm - (np.arange(h * SS, dtype=np.float32) + 0.5) / (h * SS) * Hm
        self.X, self.Y = np.meshgrid(x, y)
        self.col = np.full(self.shape + (3,), 0.8, np.float32)
        self.H = np.zeros(self.shape, np.float32)       # metres
        self.rough = np.full(self.shape, 0.8, np.float32)
        self.alpha = np.ones(self.shape, np.float32)
        self.tint = np.ones(self.shape, np.float32)     # how much of the tint it takes
        self.seed = seed
        self.px = Wm / (w * SS)                          # metres a pixel
        self.py = Hm / (h * SS)

    def n(self, px, py, k, octaves=4, gain=0.5):
        return fbm(self.shape, px, py, self.seed * 1000 + k, octaves, gain)

    # a soft mask of a box; e: the softness of its edge in metres
    def box(self, x0, x1, y0, y1, e=0.0012):
        X, Y = self.X, self.Y
        m = np.minimum(np.minimum(X - x0, x1 - X), np.minimum(Y - y0, y1 - Y))
        return np.clip(m / e + 0.5, 0, 1)

    def disc(self, cx, cy, r, e=0.0012):
        return np.clip((r - np.hypot(self.X - cx, self.Y - cy)) / e + 0.5, 0, 1)

    def line(self, x0, y0, x1, y1, r):
        """A round bar of radius r from a to b: (coverage, height over the axis)."""
        X, Y = self.X, self.Y
        dx, dy = x1 - x0, y1 - y0
        t = np.clip(((X - x0) * dx + (Y - y0) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(X - x0 - t * dx, Y - y0 - t * dy)
        return np.clip((r - d) / 0.0016 + 0.5, 0, 1), np.sqrt(np.clip(r * r - d * d, 0, None))

    def arc(self, cx, cy, R, r, a0=0, a1=2 * np.pi):
        X, Y = self.X - cx, self.Y - cy
        d = np.abs(np.hypot(X, Y) - R)
        if a1 - a0 < 2 * np.pi - 1e-3:
            a = (np.arctan2(Y, X) - a0) % (2 * np.pi)
            ends = np.minimum(np.hypot(X - R * np.cos(a0), Y - R * np.sin(a0)), np.hypot(X - R * np.cos(a1), Y - R * np.sin(a1)))
            d = np.where(a <= a1 - a0, d, ends)
        return np.clip((r - d) / 0.0016 + 0.5, 0, 1), np.sqrt(np.clip(r * r - d * d, 0, None))

    def put(self, m, col=None, h=None, rough=None, alpha=None, add=None):
        """Lay a colour (a neutral one takes the tint), a height (h: set, add: over what is there), a roughness where
        the mask m is."""
        if col is not None:
            c = np.asarray(col, np.float32)
            self.col += m[..., None] * (c - self.col)
            self.tint += m * (float(np.ptp(c.reshape(-1, 3), axis=1).max() < 0.004) - self.tint)
        if h is not None:
            self.H += m * (h - self.H)
        if add is not None:
            self.H += m * add
        if rough is not None:
            self.rough += m * (rough - self.rough)
        if alpha is not None:
            self.alpha += m * (alpha - self.alpha)

    def mul(self, f):
        self.col *= f[..., None] if isinstance(f, np.ndarray) and f.ndim == 2 else f

    # rust: a colour of its own (it keeps no tint), rougher; m 0..1. The tint goes only once the colour has come: both at
    # once left a rim of bare light grey round the rust on dark paint
    def rust(self, m, k=0):
        t = self.n(28, 28, 900 + k, 3)[..., None]
        c = np.array([0.17, 0.108, 0.07]) * (1 - t) + np.array([0.41, 0.25, 0.15]) * t
        m = np.clip(m, 0, 1)
        self.col += np.clip(2 * m, 0, 1)[..., None] * (c - self.col)
        self.tint -= np.clip(2 * m - 1, 0, 1) * self.tint
        self.rough += m * (0.9 - self.rough)

    def finish(self, ao=1.0, bump=1.0):
        """Occlusion into the albedo, the normal out of the height, all averaged down."""
        r = max(2, int(round(0.012 / self.px)))
        cav = np.clip((blur(self.H, r) - self.H) / 0.006, 0, 1.4)
        self.col *= (1 - 0.5 * ao * np.clip(cav, 0, 1))[..., None]
        gx = (np.roll(self.H, -1, 1) - np.roll(self.H, 1, 1)) / (2 * self.px)
        gy = np.zeros_like(self.H)
        gy[1:-1] = (self.H[:-2] - self.H[2:]) / (2 * self.py)       # y up
        nx, ny = -gx * bump, -gy * bump
        l = np.sqrt(nx * nx + ny * ny + 1)
        # no steeper than 60 degrees: an edge of a sheet turned further would only sparkle
        k = np.minimum(1, 1.7 / np.maximum(np.sqrt(nx * nx + ny * ny), 1e-6))
        nx, ny = nx * k, ny * k
        l = np.sqrt(nx * nx + ny * ny + 1)
        N = np.stack([nx / l, ny / l], -1)

        def down(a, k=SS):
            h, w = a.shape[0] // k, a.shape[1] // k
            return a.reshape(h, k, w, k, *a.shape[2:]).mean((1, 3))
        A = down(self.alpha)
        w = self.alpha[..., None] + 1e-4
        C = down(self.col * w) / down(w)
        # the colour of the gaps: that of the bars, or the far mip levels fade to it
        if A.min() < 0.5:
            mean = (self.col * self.alpha[..., None]).sum((0, 1)) / self.alpha.sum()
            C = np.where(A[..., None] > 0.02, C, mean)
        else:
            A = 0.5 + 0.5 * down(self.tint)
        NN = down(N * w) / down(w)
        R = (down(self.rough[..., None] * w) / down(w))[..., 0]
        return np.clip(C, 0, 1), A, NN, np.clip(R, 0, 1)


GREY = lambda v: (v, v, v)
WOOD = np.array([0.47, 0.37, 0.25])


# ---------- the railings and the sheets hung on them: 2 m x 1 m, repeating along x ----------
def weather(p, k=0, streaks=0.16, dirt=0.18, patches=0.1):
    """Years outdoors on a painted surface: fading in patches, streaks of rain, dirt gathering at the foot."""
    f = 1 - patches * (p.n(5, 3, 11 + k) - 0.35) * 2
    s = step(0.55, 0.9, p.n(70, 2, 12 + k, 3))
    f *= 1 - streaks * s * (0.4 + 0.6 * step(0.0, 1.0, 1 - p.Y / p.Hm))
    f *= 1 - dirt * step(0.25, 0.0, p.Y / p.Hm) * (0.5 + p.n(24, 6, 13 + k))
    p.mul(f)


def screw(p, x, y, k, drip=0.12, r=0.007):
    m = p.disc(x, y, r)
    p.put(m, GREY(0.6), add=0.003, rough=0.4)
    p.put(p.disc(x, y, r * 0.45), GREY(0.38), add=0.002)
    d = np.clip(1 - np.abs(p.X - x - 0.002 * np.sin(p.Y * 60 + k)) / (r * 0.8), 0, 1) * step(y - drip, y, p.Y) * (p.Y < y)
    p.rust(d * 0.5, k)


def profiled():
    p = Piece(2, 1, seed=3)
    per = 2 / 18
    t = (p.X / per) % 1
    prof = step(0.10, 0.24, t) * (1 - step(0.62, 0.76, t))       # the rib, the valley
    p.H = 0.011 * prof
    p.col[:] = (0.80 + 0.06 * prof)[..., None]
    p.rough[:] = 0.5 + 0.12 * p.n(20, 10, 1)
    p.H += 0.0012 * (p.n(6, 4, 2) - 0.5)                          # dents
    weather(p, streaks=0.2)
    for j, y in enumerate((0.09, 0.9)):
        for i in range(0, 18, 3):
            screw(p, (i + 0.93) * per, y + 0.004 * ((i * 7 + j) % 3 - 1), i + 20 * j)
    e = step(0.035, 0.0, p.Y) * step(0.45, 0.8, p.n(26, 8, 5))
    p.rust(e * 0.7, 1)
    return p.finish()


def sheets():
    """Flat sheets (painted steel or asbestos cement) bolted over the rails, each edge lapping the next."""
    p = Piece(2, 1, seed=5)
    p.col[:] = 0.84
    p.rough[:] = 0.62
    p.H = 0.0035 * (p.n(3, 2, 1, 2) - 0.5) * 2                    # never quite flat
    for i, x0 in enumerate((0.0, 0.93)):
        w = 0.93 if i == 0 else 1.07
        m = p.box(x0, x0 + w, 0, 1, 0.0008)
        p.mul(1 + m * (0.03 if i else -0.03))
        lap = p.box(x0, x0 + 0.045, 0, 1, 0.001)
        p.put(lap, add=0.0045)
        p.mul(1 - 0.35 * p.box(x0 - 0.008, x0, 0, 1, 0.002))
        for y in (0.06, 0.5, 0.94):
            for x in (x0 + 0.022, x0 + w / 2):
                screw(p, x, y, i * 9 + int(y * 10), 0.2, 0.009)
    weather(p, 3, streaks=0.24, dirt=0.25, patches=0.16)
    p.rust(step(0.78, 0.84, p.n(44, 24, 7, 3)) * step(0.35, 0.65, p.n(7, 5, 8)) * 0.75, 4)
    p.rust(step(0.03, 0.0, p.Y) * step(0.3, 0.7, p.n(22, 6, 9)) * 0.7, 3)
    return p.finish()


def grain(p, x0, w, k):
    """Wood grain up a board."""
    u = (p.X - x0) / w
    g = vnoise(p.shape, 520, 3, 7000 + k) * 0.6 + vnoise(p.shape, 1100, 5, 7100 + k) * 0.4
    return g, u


def boards():
    p = Piece(2, 1, seed=7)
    p.alpha[:] = 0
    n = 18
    per = 2 / n
    g = vnoise(p.shape, 420, 3, 71) * 0.6 + vnoise(p.shape, 900, 5, 72) * 0.4
    peel = p.n(24, 5, 4)
    r = rng(17)
    for i in range(n):
        x0 = i * per + 0.004 + 0.002 * r.random()
        w = per - 0.012 - 0.004 * r.random()
        top = 1 - 0.012 * r.random()
        m = p.box(x0, x0 + w, 0.0 + 0.012 * r.random(), top)
        v = 0.78 + 0.1 * r.random()
        p.put(m, GREY(v), h=0.02, rough=0.7, alpha=1)
        edge = np.clip(1 - np.minimum(p.X - x0, x0 + w - p.X) / 0.006, 0, 1)
        p.put(m * edge * 0.8, add=-0.004)
        thr = 0.62 + 0.12 * r.random()
        bare = m * step(thr, thr + 0.05, peel + 0.12 * (g - 0.5) + 0.15 * step(0.2, 0.0, p.Y))
        p.put(bare, WOOD * (0.8 + 0.35 * r.random()), rough=0.92, add=-0.0012)
        for y in (0.16, 0.84):
            for dx in (0.3, 0.7):
                screw(p, x0 + w * dx, y, i, 0.06, 0.004)
    p.mul(0.86 + 0.24 * g)
    p.H += 0.0015 * g
    weather(p, 1, streaks=0.1)
    return p.finish()


def iron(p, lines):
    """A railing of bars: (coverage, height) each; painted, rusty in places."""
    p.alpha[:] = 0
    for m, h in lines:
        up = h > p.H
        p.H = np.where(up, h, p.H)
        p.alpha = np.maximum(p.alpha, m)
    p.col[:] = 0.8
    p.rough[:] = 0.5
    # light from the sky on the upper edges, the paint darker at the joints
    p.mul(0.9 + 0.2 * p.n(40, 20, 3))
    p.rust(step(0.68, 0.78, p.n(44, 22, 4)) * 0.8, 4)
    return p


def rails(p, ys, r=0.012, tall=0.018):
    out = []
    for y in ys:
        d = np.abs(p.Y - y)
        out.append((np.clip((tall - d) / 0.0016 + 0.5, 0, 1), np.where(d < tall, r, 0)))
    return out


def bars():
    p = Piece(2, 1, seed=9)
    L = rails(p, (0.085, 0.965))
    for i in range(18):
        L.append(p.line((i + 0.5) / 9, 0.085, (i + 0.5) / 9, 0.965, 0.0095))
    return iron(p, L).finish(0.4)


def rays():
    """The railing of the sixties: uprights with a zigzag of thin bars between the rails."""
    p = Piece(2, 1, seed=11)
    L = rails(p, (0.085, 0.36, 0.965))
    for i in range(8):
        x = i / 4
        L.append(p.line(x + 0.001, 0.085, x + 0.001, 0.965, 0.0105))
        L.append(p.line(x + 0.125, 0.36, x + 0.02, 0.965, 0.0078))
        L.append(p.line(x + 0.125, 0.36, x + 0.23, 0.965, 0.0078))
        L.append(p.line(x + 0.125, 0.36, x + 0.125, 0.965, 0.0078))
        L.append(p.line(x + 0.083, 0.085, x + 0.083, 0.36, 0.0078))
        L.append(p.line(x + 0.167, 0.085, x + 0.167, 0.36, 0.0078))
    L.append(p.line(2.0, 0.085, 2.0, 0.965, 0.0105))
    return iron(p, L).finish(0.4)


def forged():
    """The railing of the houses of the centre: bars, a frieze of rings, a diamond with scrolls every half metre."""
    p = Piece(2, 1, seed=13)
    L = rails(p, (0.07, 0.80, 0.965))
    for i in range(16):
        x = (i + 0.5) / 8
        if i % 4 in (1, 2):
            continue
        L.append(p.line(x, 0.07, x, 0.80, 0.0098))
    for i in range(16):
        L.append(p.arc((i + 0.5) / 8, 0.8825, 0.052, 0.0072))
    for j in range(4):
        cx = 0.25 + 0.5 * j
        for sx in (-1, 1):
            for sy in (-1, 1):
                L.append(p.line(cx, 0.435 + sy * 0.225, cx + sx * 0.115, 0.435, 0.0088))
                L.append(p.arc(cx + sx * 0.062, 0.435 + sy * 0.272, 0.044, 0.0072, *((np.pi * 0.1, np.pi * 1.75) if sx < 0 else (np.pi * 1.25, np.pi * 2.9)) if sy > 0
                               else ((np.pi * 0.25, np.pi * 1.9) if sx < 0 else (-np.pi * 0.9, np.pi * 0.75))))
        L.append(p.line(cx, 0.07, cx, 0.21, 0.0088))
        L.append(p.line(cx, 0.66, cx, 0.80, 0.0088))
        L.append(p.arc(cx, 0.435, 0.05, 0.0085))
    return iron(p, L).finish(0.4)


def voronoi(p, cell, seed):
    """Stones about cell metres across: (distance to the edge between the two nearest, id of the nearest 0..1)."""
    nx, ny = int(round(p.Wm / cell)), int(round(p.Hm / cell)) + 2
    r = rng(seed)
    jx, jy, ids = r.random((ny, nx)), r.random((ny, nx)), r.random((ny, nx)).astype(np.float32)
    fx, fy = p.X / p.Wm * nx, p.Y / p.Hm * (ny - 2)
    ix, iy = np.floor(fx).astype(int), np.floor(fy).astype(int)
    d1 = np.full(p.shape, 9.0, np.float32)
    d2 = d1.copy()
    who = np.zeros(p.shape, np.float32)
    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            cx, cy = (ix + ox), np.clip(iy + oy + 1, 0, ny - 1)
            w = cx % nx
            d = np.hypot(cx + 0.15 + 0.7 * jx[cy, w] - fx, iy + oy + 0.15 + 0.7 * jy[cy, w] - fy).astype(np.float32)
            near = d < d1
            d2 = np.where(near, d1, np.minimum(d2, d))
            who = np.where(near, ids[cy, w], who)
            d1 = np.where(near, d, d1)
    return d2 - d1, who


def pebble():
    """A panel of the big blocks faced with crushed stone in cement."""
    p = Piece(2, 1, seed=15)
    e, who = voronoi(p, 0.012, 151)
    stone = step(0.0, 0.4, e)
    base = np.array([0.66, 0.645, 0.62])
    p.col[:] = base * 0.86
    v = 0.60 + 0.26 * ((who * 7.3) % 1)
    warm = ((who * 3.1) % 1)[..., None]
    c = v[..., None] * (np.array([1.0, 0.985, 0.955]) * (1 - warm) + np.array([1.03, 0.97, 0.87]) * warm)
    c = np.where((who > 0.93)[..., None], np.array([0.40, 0.385, 0.37]), c)
    p.col += (0.85 * stone)[..., None] * (c - p.col)
    p.tint[:] = 1
    p.H = 0.0042 * stone * (0.5 + 0.5 * who)
    p.rough[:] = 0.92
    for y0, y1 in ((-1, 0.045), (0.95, 2)):                       # the smooth rim of the panel
        m = p.box(-1, 3, y0, y1, 0.004)
        p.put(m, (0.70, 0.688, 0.665), h=0.005, rough=0.88)
    p.tint[:] = 1                                                 # all of it: the concrete of one house is not that of the next
    p.mul(0.9 + 0.2 * p.n(5, 4, 1))
    s = step(0.55, 0.85, p.n(46, 2, 2, 3)) * step(0.2, 1.0, p.Y)
    p.mul(1 - 0.16 * s)
    return p.finish(0.45)


def slate():
    """Corrugated asbestos cement, stood on end."""
    p = Piece(2, 1, seed=17)
    per = 2 / 12
    p.H = 0.014 * (0.5 + 0.5 * np.cos(p.X / per * 2 * np.pi))
    p.col[:] = (0.70 + 0.10 * (p.H / 0.014))[..., None]
    p.rough[:] = 0.92
    p.mul(0.9 + 0.2 * p.n(60, 30, 1, 3))
    p.H += 0.0009 * p.n(200, 100, 2, 2)
    moss = step(0.56, 0.75, p.n(14, 7, 3)) * step(0.5, 0.0, p.Y) * 0.6
    p.put(moss, (0.38, 0.39, 0.29), rough=0.96)
    weather(p, 2, streaks=0.25, dirt=0.2)
    for i in range(0, 12, 3):
        for y in (0.14, 0.86):
            screw(p, i * per if i else 0.004, y, i, 0.16, 0.011)
    p.put(step(0.60, 0.61, p.X % 1.0) * step(0.615, 0.605, p.X % 1.0), add=0.004)
    return p.finish()


# ---------- the glazing of a balcony: 3 m x 1.5 m ----------
def behind(p, k):
    """What stands behind the panes: the dark of the balcony, the wall of the house, the light falling from the front."""
    y = p.Y / p.Hm
    base = np.stack([0.17 + 0.10 * y, 0.20 + 0.11 * y, 0.225 + 0.115 * y], -1)
    p.col[:] = base
    p.tint[:] = 0
    p.rough[:] = 0.06
    p.mul(0.85 + 0.3 * p.n(5, 3, k, 2))
    if p.Wm > 2:                                                  # the wall of the house at the back, its window and door paler
        for x0, x1, y0, y1 in ((0.35, 0.92, -1, 1.18), (1.05, 2.1, 0.02, 1.18), (2.45, 2.9, 0.02, 1.18)):
            m = p.box(x0, x1, y0, y1, 0.03)
            p.col += m[..., None] * (np.array([0.27, 0.285, 0.29]) - p.col) * 0.55


def curtain(p, x0, x1, y0, y1, col, k, folds=0.05):
    m = p.box(x0, x1, y0, y1, 0.004)
    f = 0.5 + 0.5 * np.sin((p.X - x0) / folds * 2 * np.pi + 5 * vnoise(p.shape, 9, 1, 4000 + k) + 0.8 * p.Y)
    f = 0.55 * f + 0.45 * vnoise(p.shape, int(p.Wm / folds * 0.7), 1, 4100 + k)
    c = np.asarray(col)[None, None] * ((0.74 + 0.26 * f) * (0.86 + 0.14 * p.Y / p.Hm))[..., None]
    p.col += m[..., None] * (c - p.col)


def blind(p, x0, x1, y0, y1, col, slat=0.03):
    m = p.box(x0, x1, y0, y1, 0.003)
    f = 0.72 + 0.28 * step(0.1, 0.5, (p.Y / slat) % 1)
    p.col += m[..., None] * (np.asarray(col)[None, None] * f[..., None] - p.col)


def shelfstuff(p, x0, x1, k):
    """Boxes, jars and a plant on the sill behind the glass."""
    r = rng(300 + k)
    x = x0
    while x < x1 - 0.06:
        w, h = 0.06 + 0.16 * r.random(), 0.07 + 0.26 * r.random()
        c = np.array([[0.36, 0.27, 0.19], [0.30, 0.33, 0.36], [0.25, 0.32, 0.22], [0.45, 0.42, 0.37], [0.38, 0.20, 0.17]][r.integers(5)]) * (0.7 + 0.4 * r.random())
        if r.random() < 0.3:
            for _ in range(9):
                p.put(p.disc(x + w / 2 + (r.random() - 0.5) * 0.17, h + (r.random() - 0.3) * 0.2, 0.03 + 0.03 * r.random(), 0.02), (0.13, 0.24 + 0.1 * r.random(), 0.11))
            p.put(p.box(x + w * 0.2, x + w * 0.8, 0, h * 0.5, 0.004), (0.42, 0.24, 0.16))
        else:
            p.put(p.box(x, min(x + w, x1), 0, h, 0.004), c)
        x += w + 0.05 * r.random() + 0.01


def frames(p, xs, ys, w, v=0.86, sash=0.0, rough=0.55, seal=0.0):
    """The frame over the glass: mullions at xs (the middle), rails at ys: (y, half); sash: the second frame of a leaf."""
    lines = np.zeros(p.shape, np.float32)
    for x in xs:
        for o in (0, p.Wm, -p.Wm):
            lines = np.maximum(lines, p.box(x + o - w, x + o + w, -1, 9, 0.002))
    for y, hw in ys:
        lines = np.maximum(lines, p.box(-9, 9, y - hw, y + hw, 0.002))
    p.put(lines, GREY(v), h=0.03, rough=rough)
    if seal:
        near = np.clip(blur(lines, max(2, int(seal / p.px))) * 2.2, 0, 1) * (1 - lines)
        p.col *= (1 - 0.5 * near)[..., None]
    return lines


def oldpaint(p, m, k, bare=0.64, wood=WOOD * 0.85):
    """Old paint on the frames: cracks down to the wood (more of them the lower `bare`), dirt in the corners."""
    n = p.n(50, 26, k, 3)
    p.put(m * step(bare, bare + 0.08, n), wood, rough=0.9, add=-0.0008)
    p.mul(1 - 0.16 * m * p.n(16, 8, k + 1))


def glaze_wood(a):
    p = Piece(3, 1.5, seed=19 + a)
    behind(p, 1)
    n = 7 if a == 0 else 5
    w = 3 / n
    tr = 1.14
    if a == 0:
        curtain(p, 0.02, 0.41, 0.0, 1.5, (0.66, 0.66, 0.62), 1)
        curtain(p, 0.45, 0.62, 0.0, 1.5, (0.62, 0.62, 0.58), 2)
        shelfstuff(p, 0.92, 1.68, 1)
        curtain(p, 1.74, 2.12, 0.35, 1.5, (0.55, 0.47, 0.34), 4, 0.07)
        shelfstuff(p, 2.2, 2.95, 5)
    else:
        blind(p, 0.03, 0.58, 0.55, 1.5, (0.62, 0.58, 0.48))
        shelfstuff(p, 0.65, 1.78, 9)
        curtain(p, 1.82, 2.38, 0.0, 1.5, (0.62, 0.55, 0.52), 6, 0.06)
        curtain(p, 2.42, 2.6, 0.0, 1.5, (0.64, 0.63, 0.6), 7)
    m = frames(p, [i * w for i in range(n + 1)], [(0.022, 0.03), (tr, 0.024), (1.478, 0.03)], 0.026, 0.82, seal=0.02)
    # few and grey, as wood that has long been bare: seen through, a thin bar with brown spots looks broken into pieces
    oldpaint(p, m, 31, 0.71, np.array([0.50, 0.475, 0.43]))
    return p.finish(0.8)


def glaze_pvc(a):
    p = Piece(3, 1.5, seed=23 + a)
    behind(p, 1)
    if a == 0:
        curtain(p, 0.05, 0.72, 0.0, 1.5, (0.70, 0.70, 0.68), 1, 0.045)
        shelfstuff(p, 0.8, 1.45, 3)
        blind(p, 1.55, 2.22, 0.75, 1.5, (0.66, 0.64, 0.58))
        shelfstuff(p, 1.55, 2.2, 11)
        curtain(p, 2.6, 2.95, 0.0, 1.5, (0.68, 0.66, 0.62), 3)
        w, seams = 0.032, (0, 0.75, 1.5, 2.25)
    else:
        blind(p, 0.02, 0.98, 0.95, 1.5, (0.60, 0.61, 0.60), 0.025)
        curtain(p, 1.05, 1.5, 0.0, 1.5, (0.60, 0.60, 0.57), 2, 0.05)
        shelfstuff(p, 1.6, 2.9, 17)
        w, seams = 0.017, (0, 0.5, 1.0, 1.5, 2.0, 2.5)
    m = frames(p, seams, [(0.03, 0.036 if a == 0 else 0.022), (1.468, 0.036 if a == 0 else 0.022)], w, 0.9, rough=0.35, seal=0.012)
    if a == 0:                                                    # the sashes: a second frame inside every other field
        for x in (0.75, 2.25):
            for x0, x1, y0, y1 in ((x + 0.032, x + 0.085, 0.06, 1.44), (x + 0.665, x + 0.718, 0.06, 1.44), (x + 0.032, x + 0.718, 0.06, 0.115), (x + 0.032, x + 0.718, 1.385, 1.44)):
                p.put(p.box(x0, x1, y0, y1), GREY(0.88), h=0.038, rough=0.35)
            p.put(p.box(x + 0.05, x + 0.066, 0.66, 0.79), GREY(0.72), h=0.055, rough=0.3)
    p.mul(1 - 0.06 * p.n(8, 4, 5) * m)
    return p.finish(0.7)


# ---------- masonry, concrete, steel: 2 m x 1 m ----------
def brick():
    """14 courses to the metre: an even number, so that the piece repeats up a tall chimney."""
    p = Piece(2, 1, seed=29)
    ch, bl = 1 / 14, 0.25
    row = np.floor(p.Y / ch)
    x = p.X / bl + 0.5 * (row % 2)
    col = np.floor(x) % 8
    fx, fy = (x % 1) * bl, (p.Y / ch % 1) * ch
    wob = 0.0022 * (p.n(120, 60, 1, 2) - 0.5)
    d = np.minimum(np.minimum(fx, bl - fx), np.minimum(fy, ch - fy)) + wob
    m = step(0.0035, 0.0062, d)
    ids = rng(290).random((14, 8)).astype(np.float32)
    v = ids[np.clip(row, 0, 13).astype(int), col.astype(int)]
    hue = rng(291).random((14, 8)).astype(np.float32)[np.clip(row, 0, 13).astype(int), col.astype(int)]
    p.col[:] = np.array([0.66, 0.63, 0.585])                      # the mortar keeps its own colour
    p.tint[:] = 0
    p.rough[:] = 0.95
    face = 0.72 + 0.22 * v
    burnt = (hue > 0.88) * 0.24
    p.put(m, (0, 0, 0))
    p.col += (m * (face - burnt))[..., None]
    p.tint[:] = m
    p.H = m * (0.006 + 0.0025 * v)
    pits = step(0.76, 0.88, p.n(150, 75, 2, 2)) * m
    p.H -= 0.0015 * pits
    p.mul((1 - 0.16 * pits) * (0.94 + 0.12 * p.n(260, 130, 5, 2)))
    p.H += 0.0009 * m * p.n(260, 130, 3, 2)
    p.mul(0.9 + 0.2 * p.n(7, 4, 4))
    p.rough -= 0.08 * m
    return p.finish()


def concrete():
    p = Piece(2, 1, seed=31)
    p.col[:] = 0.80
    p.mul(0.86 + 0.28 * p.n(4, 2, 1, 5))
    p.H = 0.0016 * p.n(120, 60, 2, 3)
    pores = step(0.86, 0.94, vnoise(p.shape, 230, 115, 313))
    p.H -= 0.0016 * pores
    p.mul((1 - 0.14 * pores) * (0.95 + 0.1 * p.n(240, 120, 4, 2)))
    p.rough[:] = 0.9
    s = step(0.55, 0.9, p.n(52, 2, 5, 3))
    p.mul(1 - 0.16 * s)
    return p.finish()


def slabunder():
    """The underside of a balcony slab, 3 m x 1 m: y 0 at the wall, 1 at the front edge, where the water comes round."""
    p = Piece(3, 1, seed=37)
    p.col[:] = np.array([0.655, 0.64, 0.61])
    p.tint[:] = 0
    p.mul(0.88 + 0.24 * p.n(5, 2, 1, 5))
    for i in range(6):                                            # the boards of the form
        p.put(p.box(-1, 4, i / 6 - 0.002, i / 6 + 0.002, 0.003), add=0.0014)
        p.mul(1 + 0.03 * ((i * 5) % 3 - 1) * p.box(-1, 4, i / 6, (i + 1) / 6, 0.002))
    p.H += 0.0012 * p.n(150, 50, 2, 3)
    wet = step(0.45, 1.0, p.Y / p.Hm + 0.5 * (p.n(9, 3, 3) - 0.5))
    p.mul(1 - 0.42 * wet)
    salt = step(0.60, 0.72, p.n(12, 5, 4)) * step(0.25, 0.7, p.Y) * step(1.0, 0.8, p.Y)
    p.put(salt * 0.45, (0.80, 0.79, 0.75))
    ends = np.minimum(p.X, 3 - p.X)
    p.mul(1 - 0.28 * step(0.22, 0.0, ends + 0.16 * (p.n(8, 8, 5) - 0.5)))
    # the cover fallen off along the front edge here and there: a hollow, rusty rods in it, their stain round it
    n = p.n(17, 6, 7, 4) + 0.10 * step(0.55, 0.95, p.Y)
    hole = step(0.70, 0.735, n) * step(0.42, 0.62, p.Y)
    p.rust(0.35 * step(0.60, 0.74, n) * step(0.35, 0.65, p.Y), 8)
    p.put(hole, (0.50, 0.465, 0.42), add=-0.012, rough=0.97)
    p.mul(1 - 0.25 * hole * p.n(90, 30, 9, 2))
    for y in (0.62, 0.78, 0.9):
        p.rust(hole * step(0.0085, 0.0045, np.abs(p.Y - y - 0.004 * np.sin(p.X * 9 + y * 40))), 7)
    p.put(p.box(-1, 4, 0.955, 0.972, 0.002), add=-0.006)          # the drip groove
    p.rough[:] = 0.93
    return p.finish()


# ---------- the gates of the garages: 512 x 512, 2.6 m x 2.2 m, both leaves ----------
def gate_base(seed):
    p = Piece(2.6, 2.2, CW, 2 * CH, seed=seed)
    p.col[:] = 0.8
    p.rough[:] = 0.55
    return p


def meeting(p, x=1.3, w=0.03):
    """The strip welded to one leaf over the gap between the two."""
    p.put(p.box(x - w, x + w, 0, 9, 0.001), add=0.006)
    p.mul(1 - 0.55 * p.box(x + w, x + w + 0.012, 0, 9, 0.002))


def lock(p, x, y):
    """The hasp and the padlock under a hood of bent sheet."""
    p.put(p.box(x - 0.075, x + 0.075, y - 0.02, y + 0.095, 0.002), GREY(0.72), h=0.03, rough=0.5)
    p.put(p.box(x - 0.055, x + 0.055, y - 0.035, y + 0.045, 0.002), (0.105, 0.10, 0.095), h=0.004)
    p.put(p.box(x - 0.028, x + 0.028, y - 0.03, y + 0.022, 0.002), (0.42, 0.38, 0.26), h=0.024, rough=0.35)


def foot_rust(p, k, top=0.28, amount=0.9):
    m = step(top, 0.0, p.Y + 0.3 * (p.n(22, 9, 60 + k) - 0.5))
    p.rust(m * step(0.42, 0.72, p.n(60, 50, 61 + k)) * amount, 6)
    p.mul(1 - 0.3 * step(0.35, 0.0, p.Y))


def gate_plate():
    """Two leaves of flat plate riveted along their edges to a frame of angle steel."""
    p = gate_base(43)
    p.H = 0.004 * (p.n(4, 3, 1, 2) - 0.5) * 2
    for x0 in (0, 1.3):
        for a, b, c, d in ((x0 + 0.012, x0 + 0.07, 0, 2.2), (x0 + 1.23, x0 + 1.288, 0, 2.2), (x0, x0 + 1.3, 0.012, 0.075), (x0, x0 + 1.3, 2.125, 2.188), (x0, x0 + 1.3, 1.06, 1.12)):
            p.put(p.box(a, b, c, d, 0.002), add=0.0025)
        for t in np.arange(0.09, 2.2, 0.17):
            for x in (x0 + 0.04, x0 + 1.26):
                p.put(p.disc(x, t, 0.0095), add=0.005)
        for t in np.arange(0.17, 1.2, 0.17):
            for y in (0.043, 1.09, 2.157):
                p.put(p.disc(x0 + t, y, 0.0095), add=0.005)
    weather(p, 5, streaks=0.2, dirt=0.1, patches=0.14)
    foot_rust(p, 1)
    p.rust(step(0.76, 0.82, p.n(30, 26, 9)) * 0.7, 9)
    meeting(p)
    lock(p, 1.21, 1.0)
    return p.finish()


def gate_ribbed():
    """Leaves of ribbed sheet in a frame, a wicket cut in the right one."""
    p = gate_base(47)
    per = 1.3 / 9
    t = (p.X / per) % 1
    prof = step(0.08, 0.2, t) * (1 - step(0.55, 0.67, t))
    p.H = 0.013 * prof
    p.col[:] = (0.74 + 0.07 * prof)[..., None]
    for x0 in (0, 1.3):
        for a, b, c, d in ((x0 + 0.01, x0 + 0.06, 0, 2.2), (x0 + 1.24, x0 + 1.29, 0, 2.2), (x0, x0 + 1.3, 0.01, 0.065), (x0, x0 + 1.3, 2.135, 2.19)):
            p.put(p.box(a, b, c, d, 0.002), GREY(0.76), h=0.018)
    wx0, wx1, wy0, wy1 = 1.62, 2.34, 0.16, 1.94                   # the wicket: its frame, the dark gap round it, hinges, a handle
    for g, h, v in ((0.05, 0.02, 0.76), (0.012, -0.004, 0.22)):
        for a, b, c, d in ((wx0 - g, wx0, wy0 - g, wy1 + g), (wx1, wx1 + g, wy0 - g, wy1 + g), (wx0 - g, wx1 + g, wy1, wy1 + g), (wx0 - g, wx1 + g, wy0 - g, wy0)):
            p.put(p.box(a, b, c, d, 0.0016), GREY(v), h=h)
    for y in (0.42, 1.66):
        p.put(p.box(wx1 - 0.02, wx1 + 0.035, y, y + 0.11, 0.002), GREY(0.55), h=0.034)
    p.put(p.box(wx0 + 0.05, wx0 + 0.075, 1.0, 1.17, 0.002), (0.17, 0.165, 0.16), h=0.045, rough=0.4)
    p.put(p.disc(wx0 + 0.062, 0.92, 0.012), (0.13, 0.12, 0.11), h=0.02)
    weather(p, 6, streaks=0.22, dirt=0.12)
    foot_rust(p, 2, 0.2)
    meeting(p, 1.3, 0.025)
    return p.finish()


def gate_boards():
    """Close boards on ledges, painted and peeling, long strap hinges."""
    p = gate_base(53)
    n = 24
    per = 2.6 / n
    i = np.floor(p.X / per)
    f = (p.X / per) % 1
    v = rng(530).random(n + 1).astype(np.float32)[np.clip(i, 0, n).astype(int)]
    g = vnoise(p.shape, 460, 4, 531) * 0.6 + vnoise(p.shape, 990, 7, 532) * 0.4
    gap = step(0.035, 0.075, np.minimum(f, 1 - f))
    p.col[:] = (0.68 + 0.16 * v)[..., None]
    p.H = 0.006 * gap + 0.0014 * g
    p.mul((0.35 + 0.65 * gap) * (0.84 + 0.28 * g))
    p.rough[:] = 0.76
    bare = step(0.60, 0.68, p.n(40, 9, 3) + 0.1 * (g - 0.5) + 0.2 * step(0.55, 0.0, p.Y))
    p.put(bare * gap, WOOD * 1.02, rough=0.93)
    p.mul(1 - 0.18 * bare * (1 - g))
    for y in (0.34, 1.82):
        for x0, x1 in ((0, 0.95), (1.65, 2.6)):
            p.put(p.box(x0, x1, y - 0.026, y + 0.026, 0.002), (0.19, 0.165, 0.145), h=0.013, rough=0.6)
            for x in np.arange(x0 + 0.08, x1, 0.2):
                p.put(p.disc(x, y, 0.011), (0.27, 0.235, 0.2), h=0.019)
    weather(p, 7, streaks=0.08, dirt=0.3)
    p.put(p.box(1.268, 1.332, 0, 9, 0.002), GREY(0.72), h=0.024)
    lock(p, 1.18, 1.02)
    return p.finish()


def gate_old():
    """Old leaves patched from plates: seams, dents, the paint blistered off in ragged spots of rust, their stain run down."""
    p = gate_base(59)
    p.H = 0.007 * (p.n(5, 4, 1, 3) - 0.5) * 2
    for x0, x1, y0, y1, v in ((0, 1.3, 0, 0.86, 0.72), (0, 1.3, 0.86, 2.2, 0.8), (1.3, 2.6, 0, 1.22, 0.78), (1.3, 2.6, 1.22, 2.2, 0.72), (0.34, 0.82, 0.62, 1.16, 0.84)):
        p.put(p.box(x0, x1, y0, y1, 0.002), GREY(v))
        for a, b, c, d in ((x0, x1, y1 - 0.012, y1), (x0, x1, y0, y0 + 0.012), (x0, x0 + 0.012, y0, y1), (x1 - 0.012, x1, y0, y1)):
            p.put(p.box(a, b, c, d, 0.003), add=0.004)
    n = 0.6 * p.n(13, 11, 2, 4) + 0.4 * p.n(58, 50, 13, 4) + 0.07 * step(0.8, 0.0, p.Y)
    run = step(0.60, 0.66, n)
    for i in range(1, len(run)):                                  # below a spot, weaker and weaker
        run[i] = np.maximum(run[i], run[i - 1] * np.exp(-p.py / 0.17))
    p.rust(run * step(0.35, 0.75, p.n(90, 3, 3, 3)) * 0.34, 12)
    p.rust(step(0.565, 0.64, n) * 0.3, 14)
    p.rust(step(0.615, 0.65, n), 11)
    weather(p, 8, streaks=0.25, dirt=0.15, patches=0.2)
    foot_rust(p, 3, 0.35, 1)
    meeting(p)
    lock(p, 1.2, 1.04)
    return p.finish()


def gate_section():
    """A sectional door: five panels with a pressed groove, new."""
    p = gate_base(61)
    p.col[:] = 0.88
    p.rough[:] = 0.42
    h = 2.2 / 5
    f = (p.Y / h) % 1 * h
    p.put(step(0.006, 0.002, np.minimum(f, h - f)), GREY(0.42), h=-0.006)
    for k in (0.33, 0.67):
        d = np.abs(f - h * k)
        p.H -= 0.004 * step(0.007, 0.002, d)
        p.mul(1 - 0.14 * step(0.007, 0.002, d))
    p.H += 0.0007 * p.n(90, 180, 1, 2)                            # stucco embossing
    p.mul(0.97 + 0.05 * p.n(5, 5, 2))
    p.mul(1 - 0.22 * step(0.3, 0.0, p.Y) * p.n(16, 8, 3))
    p.put(p.box(1.22, 1.38, 0.5, 0.525, 0.002), (0.17, 0.17, 0.175), h=0.022, rough=0.35)
    return p.finish()


# ---------- doors: three of 0.85 m x 2.2 m in a tall piece ----------
def split(shape_w, draws, seed):
    """Tall pieces side by side in one cell: each its own surface of w / n pixels."""
    n = len(draws)
    ws = [CW * (k + 1) // n - CW * k // n for k in range(n)]
    outs = [d(Piece(shape_w, 2.2, w, 2 * CH, seed=seed + 7 * k)) for k, (d, w) in enumerate(zip(draws, ws))]
    return tuple(np.concatenate([o[q] for o in outs], 1) for q in range(4))


def rail_frame(p, x0, x1, y0, y1, w, v, h, rough):
    for a, b, c, d in ((x0, x0 + w, y0, y1), (x1 - w, x1, y0, y1), (x0, x1, y0, y0 + w), (x0, x1, y1 - w, y1)):
        p.put(p.box(a, b, c, d, 0.0016), GREY(v), h=h, rough=rough)


def bdoor(old):
    """A balcony door: a leaf of glass over a panel, in its box."""
    def draw(p):
        behind(p, 1)
        curtain(p, 0.05, 0.42 if old else 0.8, 0.8, 2.2, (0.62, 0.62, 0.59), 3)
        rail_frame(p, 0, 0.85, 0, 2.2, 0.055, 0.84 if old else 0.9, 0.012, 0.5)
        p.mul(1 - 0.5 * np.maximum(p.box(0.055, 0.063, 0.055, 2.145), p.box(0.787, 0.795, 0.055, 2.145)))
        rail_frame(p, 0.065, 0.785, 0.065, 2.135, 0.075, 0.82 if old else 0.9, 0.028, 0.45)
        p.put(p.box(0.14, 0.71, 0.14, 0.78, 0.002), GREY(0.78 if old else 0.88), h=0.018, rough=0.5)
        p.put(p.box(0.2, 0.65, 0.2, 0.72, 0.012), add=0.006)
        p.put(p.box(0.065, 0.785, 0.76, 0.835, 0.002), GREY(0.82 if old else 0.9), h=0.028, rough=0.45)
        if old:
            p.put(p.box(0.065, 0.785, 1.62, 1.665, 0.002), GREY(0.82), h=0.026, rough=0.5)
            m = step(0.01, 0.014, p.H)
            oldpaint(p, m, 5)
        p.put(p.box(0.69, 0.71, 1.0, 1.13, 0.002), (0.45, 0.43, 0.40) if old else GREY(0.75), h=0.055, rough=0.35)
        return p.finish(0.8)
    return draw


def sdoor(kind):
    """A door of a shed: boards with ledges and a brace, boards and an old sheet, plywood with battens."""
    def draw(p):
        n = 6
        per = 0.85 / n
        i = np.floor(p.X / per)
        f = (p.X / per) % 1
        v = rng(800 + kind).random(n + 1).astype(np.float32)[np.clip(i, 0, n).astype(int)]
        g = vnoise(p.shape, 170, 4, 810 + kind) * 0.6 + vnoise(p.shape, 380, 7, 820 + kind) * 0.4
        gap = step(0.03, 0.07, np.minimum(f, 1 - f)) if kind < 2 else np.ones(p.shape, np.float32)
        p.col[:] = (0.62 + 0.2 * v)[..., None]
        p.H = 0.006 * gap + 0.0018 * g
        p.mul((0.3 + 0.7 * gap) * (0.78 + 0.4 * g))
        p.rough[:] = 0.88
        dark = (0.18, 0.16, 0.145)
        if kind == 0:
            for y in (0.3, 1.86):
                p.put(p.box(0.03, 0.82, y - 0.06, y + 0.06, 0.002), GREY(0.76), h=0.03)
            c = np.abs((p.Y - 0.36) * 0.74 - (p.X - 0.08) * 1.44) / np.hypot(0.74, 1.44)
            m = step(0.056, 0.052, c) * p.box(0.03, 0.82, 0.36, 1.8, 0.002)
            p.put(m, GREY(0.73), h=0.028)
            p.mul(0.88 + 0.2 * g)
            for y in (0.3, 1.86):
                p.put(p.box(0.0, 0.55, y - 0.02, y + 0.02, 0.0016), dark, h=0.036, rough=0.6)
        elif kind == 1:
            p.put(p.box(0.0, 0.85, 0, 0.72, 0.002), GREY(0.74), h=0.016, rough=0.6)
            p.rust(p.box(0.0, 0.85, 0, 0.72, 0.002) * step(0.45, 0.62, p.n(7, 14, 4)), 13)
            for x in np.arange(0.05, 0.85, 0.15):
                p.put(p.disc(x, 0.69, 0.008), dark, h=0.02)
            for y in (0.95, 1.9):
                p.put(p.box(0.0, 0.5, y - 0.02, y + 0.02, 0.0016), dark, h=0.022, rough=0.6)
        else:
            p.mul(0.9 + 0.2 * p.n(5, 12, 3))
            rail_frame(p, 0.0, 0.85, 0, 2.2, 0.09, 0.76, 0.028, 0.8)
            p.put(p.box(0.0, 0.85, 1.05, 1.15, 0.002), GREY(0.76), h=0.028)
            p.mul(0.88 + 0.2 * g)
        p.mul(1 - 0.35 * step(0.5, 0.0, p.Y) * (0.4 + p.n(6, 8, 6)))
        p.put(p.box(0.70, 0.80, 1.06, 1.10, 0.002), dark, h=0.04, rough=0.5)      # the hasp with its padlock
        p.put(p.box(0.725, 0.775, 1.0, 1.065, 0.002), (0.40, 0.36, 0.25), h=0.055, rough=0.35)
        return p.finish()
    return draw


# ---------- what hangs on the walls and on the lines ----------
def laundry():
    """Clothes on a line across a balcony, 2 m x 1 m."""
    p = Piece(2, 1, seed=71)
    p.alpha[:] = 0
    r = rng(710)
    f = 0.82 + 0.18 * np.sin(p.X * 90 + 2.5 * np.sin(p.X * 13) + p.Y * 3)
    x = 0.05
    cols = [(0.80, 0.80, 0.78), (0.30, 0.38, 0.52), (0.62, 0.28, 0.26), (0.78, 0.74, 0.66), (0.24, 0.26, 0.30), (0.52, 0.62, 0.58), (0.76, 0.66, 0.42)]
    for i, kind in enumerate(('towel', 'shirt', 'towel', 'pants', 'shirt', 'sheet')):
        c = np.array(cols[i % len(cols)])
        if kind == 'towel':
            w, h = 0.24, 0.55 + 0.12 * r.random()
            m = p.box(x, x + w, 0.96 - h, 0.97, 0.003)
            c = np.where(((p.Y - 0.96 + h) % 0.52 < 0.05)[..., None], c * 0.6, c)
        elif kind == 'shirt':
            w = 0.40
            m = np.maximum(p.box(x + 0.09, x + 0.31, 0.38, 0.97, 0.004), p.box(x, x + 0.4, 0.80 - 0.0, 0.955, 0.01) * step(0.0, 0.004, p.Y - (0.95 - np.abs(p.X - x - 0.2) * 0.9)))
            m = m * (1 - p.disc(x + 0.2, 0.99, 0.055))
        elif kind == 'pants':
            w = 0.30
            m = p.box(x, x + w, 0.18, 0.97, 0.004) * (1 - p.box(x + 0.135, x + 0.165, 0.0, 0.72, 0.004))
        else:
            w = 0.42
            m = p.box(x, x + w, 0.12, 0.97, 0.004)
        p.alpha = np.maximum(p.alpha, m)
        C = np.broadcast_to(np.asarray(c, np.float32), p.shape + (3,)) * f[..., None]
        p.col += m[..., None] * (C - p.col)
        for q in (0.06, w - 0.06):
            p.put(p.box(x + q - 0.006, x + q + 0.006, 0.94, 0.995, 0.002), (0.62, 0.47, 0.30), alpha=1)
        x += w + 0.015 + 0.02 * r.random()
    line = p.box(-1, 3, 0.966, 0.976, 0.002)
    p.put(line, (0.55, 0.54, 0.50), alpha=1)
    p.H = 0.004 * f
    p.rough[:] = 0.95
    return p.finish(0.3)


def aircon():
    """Left half: the front of an air conditioner, 1 m x 0.7 m; right half: a steel cabinet with louvres and a sign."""
    a = Piece(1, 0.7, CW // 2, CH, seed=73)
    a.col[:] = 0.80
    a.rough[:] = 0.5
    c = (0.62, 0.35)
    r = np.hypot(a.X - c[0], a.Y - c[1])
    a.put(np.clip((0.27 - r) / 0.002 + 0.5, 0, 1), (0.085, 0.088, 0.09), h=-0.03, rough=0.8)
    ring = step(0.35, 0.5, np.abs((r / 0.022) % 1 - 0.5) * 2) * (r < 0.27)
    spoke = (np.abs(np.sin(np.arctan2(a.Y - c[1], a.X - c[0]) * 4)) < 0.05 / np.maximum(r / 0.1, 0.4)) * (r < 0.27)
    a.put(np.maximum(ring * 0.75, spoke).astype(np.float32), (0.52, 0.51, 0.49), h=0.004, rough=0.5)
    a.put(a.disc(c[0], c[1], 0.05), GREY(0.74), h=0.006)
    for i in range(9):
        a.put(a.box(0.06, 0.26, 0.12 + i * 0.052, 0.128 + i * 0.052, 0.002), GREY(0.35), add=-0.004)
    a.mul(1 - 0.25 * step(0.6, 0.9, a.n(30, 3, 1, 3)))
    b = Piece(1, 0.7, CW // 2, CH, seed=79)
    b.col[:] = 0.8
    b.rough[:] = 0.5
    b.put(b.box(0.497, 0.503, 0.02, 0.68, 0.001), GREY(0.25), add=-0.006)
    for i in range(6):
        for x0 in (0.1, 0.6):
            b.put(b.box(x0, x0 + 0.3, 0.52 + i * 0.022, 0.53 + i * 0.022, 0.0015), GREY(0.4), add=-0.004)
    tri = np.minimum(b.Y - 0.24, np.minimum((0.62 - (b.Y - 0.24)) * 0 + (0.11 - np.abs(b.X - 0.75)) * 1.73 - (b.Y - 0.24), 1.0))
    b.put(np.clip(tri / 0.002, 0, 1), (0.80, 0.66, 0.10), add=0.001)
    b.put(np.clip((tri - 0.014) / 0.002, 0, 1) * (np.abs(b.X - 0.75 + 0.35 * (b.Y - 0.3)) < 0.012), (0.10, 0.10, 0.10))
    weather(b, 9)
    b.rust(step(0.07, 0.0, b.Y) * step(0.4, 0.7, b.n(18, 6, 4)) * 0.8, 14)
    A, B = a.finish(), b.finish()
    return tuple(np.concatenate([A[q], B[q]], 1) for q in range(4))


def shedwin():
    """Small old windows: a shed's of four panes and a boarded one, 1 m x 0.7 m each."""
    outs = []
    for k in (0, 1):
        p = Piece(1, 0.7, CW // 2, CH, seed=83 + k)
        behind(p, 1)
        p.mul(0.7)
        if k == 0:
            shelfstuff(p, 0.1, 0.9, 31)
            dust = p.n(7, 5, 5)[..., None]
            p.col += 0.35 * dust * (np.array([0.46, 0.44, 0.38]) - p.col)
            p.rough[:] = 0.11
            rail_frame(p, 0, 1, 0, 0.7, 0.075, 0.76, 0.03, 0.8)
            for m in (p.box(0.48, 0.52, 0, 0.7, 0.002), p.box(0, 1, 0.42, 0.45, 0.002)):
                p.put(m, GREY(0.76), h=0.026, rough=0.8)
            oldpaint(p, step(0.02, 0.024, p.H), 3)
        else:
            g = vnoise(p.shape, 6, 200, 831) * 0.7 + vnoise(p.shape, 9, 420, 832) * 0.3
            for i in range(5):
                m = p.box(0.02 + 0.01 * (i % 2), 0.98 - 0.012 * (i % 3), i * 0.14 + 0.004, i * 0.14 + 0.134, 0.002)
                p.put(m, GREY(0.60 + 0.05 * ((i * 3) % 4)), h=0.02 + 0.002 * (i % 2), rough=0.9)
                for x in (0.08, 0.92):
                    p.put(p.disc(x, i * 0.14 + 0.07, 0.007), (0.2, 0.16, 0.13), add=0.002)
            p.mul(0.78 + 0.35 * g)
        outs.append(p.finish())
    return tuple(np.concatenate([outs[0][q], outs[1][q]], 1) for q in range(4))


def render():
    """The render of a chimney: a rough coat, fallen off the bricks here and there."""
    p = Piece(2, 1, seed=89)
    p.col[:] = 0.86
    p.mul(0.86 + 0.24 * p.n(7, 4, 1, 5))
    p.H = 0.0016 * p.n(90, 45, 2, 3)
    p.rough[:] = 0.92
    off = step(0.64, 0.68, p.n(9, 5, 3, 4))                       # the coat fallen off: brick shows
    row = np.floor(p.Y * 14)
    fx, fy = (p.X / 0.25 + 0.5 * (row % 2)) % 1 * 0.25, (p.Y * 14) % 1 / 14
    joint = step(0.0075, 0.0045, np.minimum(np.minimum(fx, 0.25 - fx), np.minimum(fy, 1 / 14 - fy)))
    p.put(off, (0.52, 0.27, 0.19), add=-0.009, rough=0.95)
    p.put(off * joint, (0.60, 0.57, 0.52), add=-0.003)
    p.mul(1 - 0.18 * step(0.55, 0.9, p.n(60, 2, 12, 3)))
    return p.finish()


def wraps(f):
    def g():
        PERIODIC_Y[0] = True
        try:
            return f()
        finally:
            PERIODIC_Y[0] = False
    return g


# id: (column, row, rows it takes, what draws it)
PIECES = [
    (0, 0, 1, profiled), (1, 0, 1, sheets), (2, 0, 1, boards), (3, 0, 1, bars),
    (0, 1, 1, rays), (1, 1, 1, forged), (2, 1, 1, pebble), (3, 1, 1, slate),
    (0, 2, 1, lambda: glaze_wood(0)), (1, 2, 1, lambda: glaze_wood(1)), (2, 2, 1, lambda: glaze_pvc(0)), (3, 2, 1, lambda: glaze_pvc(1)),
    (0, 3, 1, wraps(brick)), (1, 3, 1, slabunder), (2, 3, 1, wraps(concrete)), (3, 3, 1, wraps(render)),
    (0, 4, 2, gate_plate), (1, 4, 2, gate_ribbed), (2, 4, 2, gate_boards), (3, 4, 2, gate_old),
    (0, 6, 2, lambda: split(0.85, [bdoor(True), bdoor(False), sdoor(2)], 90)), (1, 6, 2, lambda: split(0.85, [sdoor(0), sdoor(1), sdoor(0)], 95)),
    (2, 6, 2, gate_section), (3, 6, 1, laundry), (3, 7, 1, lambda: None),
]


def main():
    from concurrent.futures import ProcessPoolExecutor
    W, H = CW * COLS, CH * ROWS
    C, A = np.zeros((H, W, 3), np.float32), np.ones((H, W), np.float32)
    N, R = np.zeros((H, W, 2), np.float32), np.full((H, W), 0.8, np.float32)
    only = [a for a in sys.argv[1:] if a.isdigit()]
    jobs = [k for k in range(len(PIECES)) if not only or str(k) in only]
    with ProcessPoolExecutor(4) as ex:
        for k, out in zip(jobs, ex.map(draw, jobs)):
            c, r = PIECES[k][:2]
            h, w = out[1].shape
            y, x = r * CH, c * CW
            C[y:y + h, x:x + w], A[y:y + h, x:x + w], N[y:y + h, x:x + w], R[y:y + h, x:x + w] = out
    rgb = (np.clip(C, 0, 1) * 255 + 0.5).astype(np.uint8)
    img = Image.fromarray(np.dstack([rgb, (A * 255 + 0.5).astype(np.uint8)]), 'RGBA')
    half = lambda a: a.reshape(H // 2, 2, W // 2, 2, *a.shape[2:]).mean((1, 3))
    n2 = np.dstack([half(N) * 0.5 + 0.5, half(R)])
    nim = Image.fromarray((np.clip(n2, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB')
    if '--preview' in sys.argv:
        d = sys.argv[sys.argv.index('--preview') + 1]
        os.makedirs(d, exist_ok=True)
        img.save(os.path.join(d, 'kit.png'))
        nim.save(os.path.join(d, 'kit_n.png'))
        np.savez(os.path.join(d, 'kit.npz'), C=C, A=A, N=N, R=R)
    if not only:
        img.save('textures/kit.webp', quality=88, method=6, exact=True)
        nim.save('textures/kit_n.webp', quality=92, method=6)
        for f in ('kit', 'kit_n'):
            print(f, os.path.getsize('textures/%s.webp' % f) // 1024, 'KB')


def draw(k):
    f = PIECES[k][3]
    if k == len(PIECES) - 1:                                      # half a cell each: the window and the box of an air conditioner
        a, b = shedwin(), aircon()
        q = lambda o: tuple(v.reshape(CH // 2, 2, CW, *v.shape[2:]).mean(1).astype(np.float32) for v in o)
        a, b = q(a), q(b)
        return tuple(np.concatenate([a[i], b[i]], 0) for i in range(4))
    return f()


if __name__ == '__main__':
    main()

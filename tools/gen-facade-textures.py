#!/usr/bin/env python3
"""Material tiles of the most common facades: textures/facade_<name>.webp, one 256 x 256 tile each.

The facade atlas (src/render/facade-atlas.mjs) draws one cell per bay x storey; a tile here is laid 1:1 into the
cells of its row and repeats with them, so it tiles both ways. No texture unit is free in the facade shader (all 16
are taken), so the materials are baked into the atlas, as the brick photographs are. Each tile packs three channels:

  R  albedo, grey: the building's tint colours it (where G of the mask lets it)
  G  height, 0.5 = the wall plane (joints, gaps and grooves lower, ribs and battens higher): the atlas takes it for
     its height channel, its occlusion (bakeAO) and its normal map (bakeNormals)
  B  how much of the tint applies, 255 = all: below that the bare material shows (weathered wood under peeled paint,
     rust on the sheet, cement where the whitewash came off) in the bare colour of the material (BARE in src/render/facade-atlas.mjs)

Saved lossless (lossy WebP would blur the three channels into each other through its chroma). Everything is drawn
4x larger and averaged down, so the edges are antialiased. Deterministic: the same files every run.

  wood      painted lap siding of the wooden houses (atlas row 5): 16 boards a storey, lap shadow, grain under the
            paint, a few knots and butt joints, paint peeling to grey wood near the foot
  boards    vertical weathered boards of the wooden sheds (row 8): boards of uneven width with dark gaps, strong
            grain, knots, nail rows with rust runs, dirt at the foot
  logs      a log wall (row 9): 12 round logs a storey, wavy, with caulking between them, checks and grain
  metal     trapezoidal steel sheet of the industrial halls (row 6): 16 ribs a bay, overlaps, screw rows, rust runs,
            zinc mottling, dirt in the valleys, rust patches near the foot
  concrete  Soviet wall panels of the industrial buildings (row 10): 4 panels a storey, sealed joints, pores,
            mottling, water and dirt streaks under the joints
  block     cinder blocks under worn whitewash of the small sheds (row 7)

Run from the repository root: python tools/gen-facade-textures.py [--preview <dir>]
(--preview also writes <name>.png previews: albedo, height, tint mask and a lit view in a sample colour.)
"""
import sys, os
import numpy as np
from PIL import Image

N = 256           # the tile
SS = 4            # supersampling
M = N * SS
YY, XX = np.mgrid[0:M, 0:M].astype(np.float32)
X = (XX + 0.5) / M   # tile coordinates in [0, 1), x right, y down (as the canvas)
Y = (YY + 0.5) / M


def field(px, py, seed):
    """Periodic value noise with px x py cells over the tile; returns a sampler at(x, y) of tile coordinates."""
    g = np.random.default_rng(seed).random((py, px)).astype(np.float32)

    def at(x, y):
        fx = x * px
        fy = y * py
        ix = np.floor(fx).astype(np.int64)
        iy = np.floor(fy).astype(np.int64)
        tx = fx - ix
        ty = fy - iy
        sx = tx * tx * (3 - 2 * tx)
        sy = ty * ty * (3 - 2 * ty)
        x0 = ix % px; x1 = (ix + 1) % px; y0 = iy % py; y1 = (iy + 1) % py
        a = g[y0, x0]; b = g[y0, x1]; c = g[y1, x0]; d = g[y1, x1]
        return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy
    return at


def noise(px, py, seed, x=None, y=None):
    return field(px, py, seed)(X if x is None else x, Y if y is None else y)


def fbm(px, py, seed, octaves=4, gain=0.5, x=None, y=None):
    s = 0.0; w = 0.0; a = 1.0
    for o in range(octaves):
        s = s + a * noise(px << o, py << o, seed + 17 * o, x, y)
        w += a; a *= gain
    return s / w


def blur(a, sx, sy=None):
    """Periodic gaussian blur, sigmas in supersampled pixels."""
    sy = sx if sy is None else sy
    fy = np.fft.fftfreq(a.shape[0])[:, None]
    fx = np.fft.fftfreq(a.shape[1])[None, :]
    k = np.exp(-2 * np.pi ** 2 * ((sx * fx) ** 2 + (sy * fy) ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * k)).astype(np.float32)


def wrapd(a, b):
    """Signed periodic difference a - b in tile units, in [-0.5, 0.5)."""
    return (a - b + 0.5) % 1.0 - 0.5


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def down(a):
    return a.reshape(N, SS, N, SS).mean(axis=(1, 3))


def window(cx, cy, hw, hh):
    """The supersampled pixels within hw, hh of (cx, cy), wrapped: an index for the arrays and the local offsets."""
    x0, x1 = int(np.floor((cx - hw) * M)), int(np.ceil((cx + hw) * M)) + 1
    y0, y1 = int(np.floor((cy - hh) * M)), int(np.ceil((cy + hh) * M)) + 1
    xs, ys = np.arange(x0, x1), np.arange(y0, y1)
    return np.ix_(ys % M, xs % M), ((xs + 0.5) / M - cx)[None, :], ((ys + 0.5) / M - cy)[:, None]


def ellipse(cx, cy, rx, ry):
    """A soft ellipse (1 inside), radii in tile units: (index, mask)."""
    ix, lx, ly = window(cx, cy, rx * 1.1, ry * 1.1)
    return ix, np.clip(1.5 - 1.5 * np.sqrt((lx / rx) ** 2 + (ly / ry) ** 2), 0, 1).astype(np.float32)


def streak(cx, cy, length, width, fade=1.0):
    """A run down the wall from (cx, cy): narrow, fading with the distance: (index, mask)."""
    ix, lx, ly = window(cx, cy + length / 2, width, length / 2)
    dy = ly + length / 2
    along = np.where((dy >= 0) & (dy < length), np.clip(1 - dy / length, 0, 1), 0) ** fade
    return ix, (np.clip(1 - np.abs(lx) / width, 0, 1) * along).astype(np.float32)


# ---------------------------------------------------------------- painted lap siding (wooden houses)
def mul(a, ix, m, k):
    """a *= 1 - k*m inside the window ix."""
    a[ix] = a[ix] * (1 - k * m)


def peel_mask(base, edge_seed, lo, width=0.025):
    """A threshold of a smooth field made ragged: fine noise shifts the edge, so the patches come out torn, not blobby."""
    rag = noise(96, 96, edge_seed) * 0.6 + noise(256, 256, edge_seed + 1) * 0.4
    return ss(lo, lo + width, base + 0.07 * (rag - 0.5))


def wood():
    rng = np.random.default_rng(51)
    nb = 16
    by = Y * nb
    b = np.floor(by).astype(np.int64) % nb
    t = by - np.floor(by)                       # 0 at the top of a board, 1 at its lower edge
    tone = 1 + rng.normal(0, 0.035, nb).astype(np.float32)
    h = 0.40 + 0.17 * t                         # the board thickens toward its lap
    h = h - 0.07 * ss(0.94, 1.0, t)             # the rounded lower edge
    alb = 0.86 * tone[b]
    alb = alb * (0.80 + 0.20 * ss(0.0, 0.16, t))   # in the shadow of the lap above
    alb = alb * (1 - 0.05 * ss(0.85, 1.0, t))
    # grain under the paint: long streaks along the board, each board its own
    off = rng.random(nb).astype(np.float32)
    gx = (X + off[b]) % 1.0
    gr = noise(5, nb * 9, 3, gx, Y) * 0.6 + noise(23, nb * 30, 4, gx, Y) * 0.4
    alb = alb * (1 + 0.08 * (gr - 0.5))
    h = h + 0.018 * (gr - 0.5)
    alb = alb * (1 + 0.025 * (noise(180, 180, 5) - 0.5))   # the brush and the grit of the paint
    alb = alb.astype(np.float32); h = h.astype(np.float32)
    w = np.ones_like(X)
    # knots, painted over: a darker spot
    for _ in range(9):
        k = rng.integers(nb)
        ix, e = ellipse(rng.random(), (k + rng.uniform(0.35, 0.7)) / nb, rng.uniform(0.006, 0.011), rng.uniform(0.010, 0.016))
        mul(alb, ix, e, 0.10); h[ix] += 0.02 * e
    # butt joints of the boards: three a storey, a thin dark gap
    for _ in range(3):
        k = rng.integers(nb)
        ix, lx, ly = window(rng.random(), (k + 0.5) / nb, 0.004, 0.5 / nb)
        m = np.clip(1 - np.abs(lx) / 0.0028, 0, 1) * np.ones_like(ly)
        mul(alb, ix, m, 0.55); h[ix] -= 0.10 * m
    # nails at the studs (60 cm), one per board near its lap, some with a rust run
    for s in range(5):
        cx = (s + 0.1) / 5 + rng.uniform(-0.01, 0.01)
        for k in range(nb):
            cy = (k + 0.78) / nb
            ix, d = ellipse(cx + rng.uniform(-0.004, 0.004), cy, 0.0032, 0.0032)
            mul(alb, ix, d, 0.25)
            if rng.random() < 0.3:
                ix, r = streak(cx, cy, rng.uniform(0.01, 0.035), 0.002)
                mul(w, ix, r, rng.uniform(0.3, 0.7))
    # the paint peels where it is old: torn strips along the grain, low on the wall and at the laps where the water runs
    pe = noise(5, nb * 2, 7) * 0.5 + noise(20, nb * 5, 8) * 0.3 + noise(64, nb * 12, 9) * 0.2
    peel = peel_mask(pe + 0.16 * ss(0.5, 1.0, Y) + 0.05 * ss(0.6, 1.0, t), 70, 0.74)
    w = w * (1 - 0.85 * peel)
    alb = alb * (1 - 0.10 * peel) * (1 + 0.16 * peel * (gr - 0.5))
    h = h - 0.025 * peel
    alb = alb * (1 - 0.06 * ss(0.8, 1.0, Y) * noise(30, 8, 10))   # splashes of the rain at the foot
    return alb, h, w


# ---------------------------------------------------------------- vertical boards (wooden sheds)
def boards():
    rng = np.random.default_rng(62)
    ws = []
    while sum(ws) < 1.0:
        ws.append(rng.uniform(0.052, 0.086))
    ws = np.array(ws) / sum(ws)
    edges = np.concatenate([[0], np.cumsum(ws)])
    nbd = len(ws)
    idx = np.clip(np.searchsorted(edges, X, side='right') - 1, 0, nbd - 1)
    u = (X - edges[idx]) / ws[idx]                    # 0..1 across a board
    tone = 1 + rng.normal(0, 0.08, nbd).astype(np.float32)
    off = rng.random(nbd).astype(np.float32)
    lift = rng.normal(0, 0.012, nbd).astype(np.float32)
    h = 0.50 + lift[idx] + 0.03 * (1 - (2 * u - 1) ** 2)  # cupped boards, each at its own depth
    gx = (X * 3 + off[idx] * 7) % 1.0
    # weathered grain: strong dark streaks along the board, fine fibres
    gr = noise(14, 3, 21, gx, Y) * 0.55 + noise(55, 6, 22, gx, Y) * 0.3 + noise(160, 12, 23, gx, Y) * 0.15
    alb = 0.80 * tone[idx] * (1 + 0.36 * (gr - 0.5))
    h = h + 0.05 * (gr - 0.5)
    alb = alb * (1 + 0.08 * (noise(300, 20, 24) - 0.5))
    # water stains: darker runs down some boards from the top
    ws_ = noise(9, 2, 26) * 0.7 + noise(40, 3, 27) * 0.3
    alb = alb * (1 - 0.16 * ss(0.62, 0.8, ws_) * (1 - 0.5 * Y))
    alb = alb.astype(np.float32); h = h.astype(np.float32)
    w = np.ones_like(X)
    # knots with a darker ring of grain round them
    for _ in range(8):
        k = rng.integers(nbd)
        cx, cy = edges[k] + ws[k] * rng.uniform(0.25, 0.75), rng.random()
        rx, ry = ws[k] * rng.uniform(0.12, 0.2), rng.uniform(0.012, 0.022)
        ix, ring = ellipse(cx, cy, rx * 2.2, ry * 2.4)
        mul(alb, ix, ring, 0.06)
        ix, e = ellipse(cx, cy, rx, ry)
        mul(alb, ix, e, 0.28); h[ix] += 0.03 * e
    # the gaps between the boards: dark, deep, no paint
    du = np.minimum(u, 1 - u) * ws[idx]               # distance to the board's edge, tile units
    gap = 1 - ss(0.0015, 0.0045, du)
    alb = alb * (1 - 0.78 * gap)
    h = h - 0.22 * gap
    w = w * (1 - 0.9 * gap)
    # two rows of nails (the rails behind) and their rust runs
    for cyr in (0.105, 0.875):
        for k in range(nbd):
            for uu in (0.3, 0.7):
                cx = edges[k] + ws[k] * (uu + rng.uniform(-0.06, 0.06))
                cy = cyr + rng.uniform(-0.006, 0.006)
                ix, d = ellipse(cx, cy, 0.0034, 0.0034)
                mul(alb, ix, d, 0.55)
                if rng.random() < 0.6:
                    ix, r = streak(cx, cy, rng.uniform(0.02, 0.08), 0.0022, 1.5)
                    r = r * rng.uniform(0.3, 0.9)
                    mul(alb, ix, r, 0.18); mul(w, ix, r, 0.75)
    # damp and dirt at the foot, shade under the eaves
    foot = ss(0.80, 1.0, Y) * (0.6 + 0.4 * noise(20, 4, 25))
    alb = alb * (1 - 0.30 * foot)
    alb = alb * (1 - 0.10 * (1 - ss(0.0, 0.07, Y)))
    return alb, h, w


# ---------------------------------------------------------------- logs (log houses)
def logs():
    rng = np.random.default_rng(73)
    nl = 12
    R = 0.5 / nl
    zero = np.zeros_like(X)
    best_s = np.full(X.shape, 9.0, np.float32)
    kk = np.zeros(X.shape, np.int64)
    rad = 1 + rng.normal(0, 0.05, nl)
    for k in range(nl):
        yc = (k + 0.5) / nl + 0.020 * (field(3, 1, 300 + k)(X, zero) - 0.5) + 0.006 * (field(11, 1, 320 + k)(X, zero) - 0.5)
        s = wrapd(Y, yc) / (R * rad[k])
        closer = np.abs(s) < np.abs(best_s)
        best_s = np.where(closer, s, best_s)
        kk = np.where(closer, k, kk)
    s = best_s
    cw = 0.84 + 0.06 * (noise(7, nl, 330) - 0.5) * 2     # the caulking is wider in places
    body = 1 - ss(cw - 0.04, cw + 0.05, np.abs(s))
    cyl = np.sqrt(np.clip(1 - (np.clip(np.abs(s), 0, 1) / 0.97) ** 2, 0, 1))
    tone = 1 + rng.normal(0, 0.07, nl).astype(np.float32)
    off = rng.random(nl).astype(np.float32)
    gx = (X + off[kk]) % 1.0
    gr = noise(4, nl * 7, 31, gx, Y) * 0.5 + noise(16, nl * 22, 32, gx, Y) * 0.3 + noise(60, nl * 50, 33, gx, Y) * 0.2
    alb_log = 0.80 * tone[kk] * (1 + 0.18 * (gr - 0.5)) * (1 + 0.08 * (fbm(4, 4, 34, 3) - 0.5))
    alb_log = alb_log * (1 - 0.20 * ss(0.25, 0.9, s)) * (1 + 0.06 * ss(0.2, -0.7, s))   # the underside darker, the top weathered lighter
    h_log = 0.36 + 0.30 * cyl + 0.02 * (gr - 0.5)
    # checks: long cracks along the logs
    cr = np.zeros_like(X)
    for k in range(nl):
        for _ in range(rng.integers(1, 3)):
            x0, ln = rng.random(), rng.uniform(0.15, 0.55)
            sc = rng.uniform(-0.45, 0.15)
            along = (X - x0) % 1.0
            taper = np.where(along < ln, np.sin(np.clip(along / ln, 0, 1) * np.pi), 0)
            wig = 0.06 * (field(9, 1, 400 + k)(X, zero) - 0.5)
            d = np.abs(s - sc - wig) / (0.07 * taper + 1e-4)
            cr = np.maximum(cr, np.where(kk == k, np.clip(1 - d, 0, 1) * taper, 0))
    alb_log = alb_log * (1 - 0.55 * cr)
    h_log = h_log - 0.10 * cr
    # caulking between the logs: tow and moss, rough, darker, hardly painted
    cf = noise(80, nl * 6, 35) * 0.6 + noise(240, nl * 20, 36) * 0.4
    alb_c = 0.46 * (0.8 + 0.4 * cf)
    h_c = 0.28 + 0.05 * cf
    alb = alb_log * body + alb_c * (1 - body)
    h = h_log * body + h_c * (1 - body)
    w = body + 0.25 * (1 - body)
    return alb, h, w


# ---------------------------------------------------------------- trapezoidal steel sheet (industrial halls)
def metal():
    rng = np.random.default_rng(84)
    nr = 16
    p = (X * nr) % 1.0
    d = np.abs(p - np.round(p))                     # 0 at a ridge, 0.5 in a valley
    h = 0.40 + 0.24 * (1 - ss(0.12, 0.25, d))      # ridge, slopes, valley
    h = h + 0.025 * np.exp(-((d - 0.37) / 0.025) ** 2)   # the small stiffening ribs of the valley
    valley = ss(0.2, 0.3, d)
    slope = ss(0.10, 0.14, d) * (1 - ss(0.23, 0.27, d))
    alb = 0.84 * (1 - 0.06 * slope)
    # the overlaps of the sheets (every four ribs) and the end lap at the top of the storey
    ov = np.zeros_like(X)
    for k in range(4):
        ov = np.maximum(ov, np.clip(1 - np.abs(wrapd(X, (k * 4 + 0.135) / nr)) / 0.0016, 0, 1))
    alb = alb * (1 - 0.35 * ov)
    lap = np.clip(1 - np.abs(wrapd(Y, 0.004)) / 0.003, 0, 1)
    alb = alb * (1 - 0.30 * lap)
    h = h - 0.05 * lap
    # zinc: mottled patches, spangle, the sheen of the rolling
    zm = fbm(5, 5, 41, 4) - 0.5
    alb = alb * (1 + 0.14 * zm) * (1 + 0.04 * (noise(200, 200, 42) - 0.5)) * (1 + 0.03 * (noise(3, 90, 43) - 0.5))
    # dirt runs down the valleys
    dr = noise(nr * 3, 2, 44) * 0.6 + noise(nr * 9, 5, 45) * 0.4
    alb = alb * (1 - 0.16 * valley * ss(0.45, 0.85, dr))
    alb = alb * (1 - 0.10 * ss(0.78, 1.0, Y))
    # rust: a ragged band at the foot where the snow lies, runs down the valleys from the overlaps
    rp = noise(nr, 4, 46) * 0.5 + noise(nr * 3, 8, 47) * 0.3 + noise(60, 24, 48) * 0.2
    rust = peel_mask(rp + 0.24 * ss(0.88, 1.0, Y) + 0.10 * ov * ss(0.3, 1.0, Y), 49, 0.80, 0.04)
    alb = alb.astype(np.float32); h = h.astype(np.float32)
    w = (1 - 0.85 * rust).astype(np.float32)
    alb = alb * (1 - 0.30 * rust)
    h = h - 0.01 * rust
    # screw rows at the girts, in the valleys, with rust runs under some of them
    for cy in (0.03, 0.52):
        for k in range(nr):
            cx = (k + 0.5) / nr
            ix, sc = ellipse(cx, cy, 0.0045, 0.0045)
            mul(alb, ix, sc, 0.35); h[ix] += 0.04 * sc
            if rng.random() < 0.45:
                ix, r = streak(cx, cy, rng.uniform(0.04, 0.22), rng.uniform(0.0015, 0.003), 1.3)
                r = r * rng.uniform(0.3, 1.0)
                mul(alb, ix, r, 0.22); mul(w, ix, r, 0.8)
    return alb, h, w


# ---------------------------------------------------------------- Soviet wall panels (industrial buildings)
def concrete():
    rng = np.random.default_rng(95)
    npn = 4
    py = Y * npn
    k = np.floor(py).astype(np.int64) % npn
    tp = py - np.floor(py)
    tone = 1 + rng.normal(0, 0.045, npn).astype(np.float32)
    # distance to the joints: the horizontal one at the top of each panel, the vertical one at the edge of the bay
    dj = np.minimum(np.minimum(tp, 1 - tp) / npn, np.minimum(X, 1 - X))
    joint = 1 - ss(0.0022, 0.0040, dj)
    chamf = (1 - ss(0.004, 0.010, dj)) * (1 - joint)
    mot = fbm(7, 7, 51, 4) - 0.5
    pm = noise(3, npn * 2, 52) - 0.5                # each panel cast on its own
    agg = noise(220, 220, 53) - 0.5
    alb = 0.80 * tone[k] * (1 + 0.12 * mot + 0.08 * pm + 0.06 * agg)
    h = 0.5 + 0.015 * agg - 0.06 * chamf
    alb = alb * (1 + 0.05 * chamf)
    # streaks under the horizontal joints: dirt (darker) and lime (lighter), long and narrow, of uneven length
    st = noise(70, 2, 54) * 0.6 + noise(180, 4, 55) * 0.4
    ln = 1.5 + 3.0 * noise(40, 1, 57, X, np.zeros_like(X))
    dirt = ss(0.58, 0.8, st) * np.exp(-tp * ln)
    lime = ss(0.66, 0.85, noise(90, 2, 56)) * np.exp(-tp * 4.0)
    alb = alb * (1 - 0.20 * dirt) * (1 + 0.10 * lime)
    alb = alb.astype(np.float32); h = h.astype(np.float32)
    w = np.ones_like(X)
    # pores and bugholes
    for _ in range(420):
        r = rng.uniform(0.0016, 0.0042)
        ix, e = ellipse(rng.random(), rng.random(), r, r * rng.uniform(0.6, 1.2))
        mul(alb, ix, e, 0.35); h[ix] -= 0.06 * e
    # a few rust stains from the steel inside
    for _ in range(6):
        ix, r = streak(rng.random(), (rng.integers(npn) + rng.uniform(0.0, 0.2)) / npn, rng.uniform(0.05, 0.15), rng.uniform(0.002, 0.004), 1.2)
        r = r * rng.uniform(0.4, 0.9)
        mul(w, ix, r, 0.7); mul(alb, ix, r, 0.15)
    # the sealant of the joints: dark, recessed, unpainted
    alb = alb * (1 - 0.62 * joint)
    h = h - 0.24 * joint
    w = w * (1 - 0.8 * joint)
    return alb, h, w


# ---------------------------------------------------------------- cinder blocks under whitewash (small sheds)
def block():
    rng = np.random.default_rng(106)
    nx, ny = 10, 11
    ry = Y * ny
    r = np.floor(ry).astype(np.int64) % ny
    ty = ry - np.floor(ry)
    rx = X * nx + 0.5 * (r % 2)
    c = np.floor(rx).astype(np.int64) % nx
    tx = rx - np.floor(rx)
    dj = np.minimum(np.minimum(tx, 1 - tx) / nx * 1.6, np.minimum(ty, 1 - ty) / ny)   # the cells are wider than tall
    joint = 1 - ss(0.0025, 0.0045, dj)
    bt = 1 + rng.normal(0, 0.06, (ny, nx)).astype(np.float32)
    rough = noise(150, 150, 61) * 0.6 + noise(320, 320, 62) * 0.4 - 0.5
    pores = ss(0.78, 0.9, noise(260, 260, 63))
    # the whitewash covers the wall and has come off in torn flakes, most of them at the foot where the rain splashes
    cv = fbm(5, 5, 64, 3) * 0.5 + noise(24, 24, 65) * 0.3 + noise(80, 80, 66) * 0.2
    coat = 1 - peel_mask(cv + 0.20 * ss(0.62, 1.0, Y), 68, 0.72)
    alb_bare = 0.74 * bt[r, c] * (1 + 0.20 * rough) * (1 - 0.3 * pores)
    alb_coat = 0.90 * (1 + 0.05 * rough) * (1 + 0.04 * (fbm(6, 6, 69, 3) - 0.5))
    alb = alb_bare * (1 - coat) + alb_coat * coat
    alb = alb * (1 - (0.40 - 0.32 * coat) * joint)
    h = 0.52 + 0.03 * rough * (1 - 0.5 * coat) - 0.03 * pores * (1 - coat)
    h = h - (0.12 - 0.07 * coat) * joint
    w = 0.30 + 0.70 * coat
    # runs from the roof and the splash at the foot
    st = noise(60, 2, 67)
    alb = alb * (1 - 0.14 * ss(0.6, 0.9, st) * (1 - ss(0.0, 0.35, Y)))
    alb = alb * (1 - 0.14 * ss(0.82, 1.0, Y) * (0.6 + 0.4 * noise(25, 5, 70)))
    return alb, h, w


TILES = {'wood': wood, 'boards': boards, 'logs': logs, 'metal': metal, 'concrete': concrete, 'block': block}
SAMPLE = {'wood': (0.62, 0.48, 0.32), 'boards': (0.62, 0.58, 0.52), 'logs': (0.55, 0.40, 0.27), 'metal': (0.75, 0.78, 0.80),
          'concrete': (0.78, 0.77, 0.74), 'block': (0.85, 0.83, 0.79)}
BARE = {'wood': (0.55, 0.52, 0.47), 'boards': (0.42, 0.35, 0.28), 'logs': (0.42, 0.36, 0.28), 'metal': (0.50, 0.34, 0.25),
        'concrete': (0.30, 0.29, 0.28), 'block': (0.66, 0.65, 0.62)}   # as BARE in src/render/facade-atlas.mjs


def preview(name, alb, h, w, out):
    """albedo | height | tint | lit (two tiles side by side in a sample colour, light from the upper left)"""
    gy, gx = np.gradient(h * 12.0)
    n = np.dstack([-gx, gy * -1, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    L = np.array([-0.5, 0.55, 0.67]); L /= np.linalg.norm(L)
    lam = np.clip((n * L).sum(axis=2), 0, 1) * 0.75 + 0.35
    col = np.array(SAMPLE[name])[None, None, :] * w[..., None] + np.array(BARE[name])[None, None, :] * (1 - w[..., None])
    lit = np.clip(alb[..., None] * col * lam[..., None] * 1.3, 0, 1)
    lit = np.concatenate([lit, lit], axis=1)
    g = lambda a: np.repeat(np.clip(a, 0, 1)[..., None], 3, axis=2)
    img = np.concatenate([g(alb), g(h), g(w), lit], axis=1)
    Image.fromarray((img * 255).astype(np.uint8)).resize((img.shape[1] * 2, img.shape[0] * 2), Image.NEAREST).save(os.path.join(out, name + '.png'))


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    pv = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    only = [a for a in sys.argv[1:] if a in TILES]
    for name, fn in TILES.items():
        if only and name not in only:
            continue
        alb, h, w = fn()
        alb, h, w = down(np.clip(alb, 0, 1)), down(np.clip(h, 0, 1)), down(np.clip(w, 0, 1))
        rgb = np.dstack([alb, h, w])
        path = os.path.join(root, 'textures', 'facade_%s.webp' % name)
        Image.fromarray(np.round(rgb * 255).astype(np.uint8), 'RGB').save(path, 'WEBP', lossless=True, quality=100, method=6)
        print('%-9s albedo %.2f±%.2f  height %.2f..%.2f  tint %.2f  %6d bytes' % (name, alb.mean(), alb.std(), h.min(), h.max(), w.mean(), os.path.getsize(path)))
        if pv:
            os.makedirs(pv, exist_ok=True)
            preview(name, alb, h, w, pv)


if __name__ == '__main__':
    main()

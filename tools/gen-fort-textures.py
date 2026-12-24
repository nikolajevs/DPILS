#!/usr/bin/env python3
"""The materials of the Dinaburg fortress: textures/fort_stone, fort_cobble, fort_ashlar, fort_brick, fort_planks,
fort_plaster, fort_paving (.webp) and their normal maps (_n).

The escarps of the fortress are laid of split fieldstones, no two of a colour — pink and red granite, grey gneiss, buff
and brown stones — in pale flush mortar, and its streets and yards are paved with round fieldstones of the same colours
in sand. Two scans of Poly Haven (CC0) have stones of those shapes but of one colour: "Stone Wall" (polyhaven.com/a/stone_wall)
and "Large Pebbles" (polyhaven.com/a/large_pebbles). Here the stones are told apart by the height map of the scan, each
gets a colour of the palette (picked by eye from street photographs), the gaps get mortar or sand.
Each of these is the scan twice side by side, coloured anew the second time, so that it repeats half as often: it covers
2 x 1 tiles, and tiles both ways. So are the squared granite blocks of the portals and of the eastern escarp ("Medieval
Blocks 03": its joints are straight, the blocks are told by their places, BLOCKS). The brick of the gates ("Brick Wall 006")
and the planks of the bridge ("Dark Wooden Planks") only get their colour and contrast (grade).
fort_plaster is the render of the houses inside (src/fortress/town-material.js), three numbers a pixel and not a picture:
red the tone of the render ("Blue Plaster Weathered", its paint taken off), green how firmly the paint sits (the streaks of
the same scan, spread evenly over 0..1: where it is under the wear of a wall, the paint is gone), blue the same for whole
patches of fallen render (noise with ragged edges, spread evenly too).
fort_paving is what the streets are paved with, four tiles side by side (src/render/fort-paving.js reads them as layers):
granite setts ("Cobblestone Pavement"), the fieldstones of fort_cobble, grey concrete pavers and the mixed pavers of the
street by the arsenal, both of these laid here.

Usage: python3 tools/gen-fort-textures.py <cache-dir>     (numpy, scipy, opencv; the scans are downloaded into the cache)
"""
import os
import sys
import urllib.request
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd

S = 1024                       # pixels of one tile
URL = 'https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/%s/%s_%s_2k.png'


def source(cache, name, what):
    p = os.path.join(cache, '%s_%s.png' % (name, what))
    if not os.path.exists(p):
        req = urllib.request.Request(URL % (name, name, what), headers={'User-Agent': 'texture-tool/1.0'})
        with urllib.request.urlopen(req, timeout=120) as r, open(p, 'wb') as f:
            f.write(r.read())
    a = cv2.imread(p, cv2.IMREAD_UNCHANGED)
    return cv2.resize(a, (S, S), interpolation=cv2.INTER_AREA)


def wlabel(m):
    """The connected parts of a mask on the torus of the tile."""
    lab, n = nd.label(m)
    p = np.arange(n + 1)

    def find(i):
        while p[i] != i:
            i = p[i]
        return i
    for a, b in ((lab[0], lab[-1]), (lab[:, 0], lab[:, -1])):
        for i, j in zip(a, b):
            if i and j:
                p[find(i)] = find(j)
    return np.array([find(i) for i in range(n + 1)])[lab]


def stones(h, r, t, e0, big):
    """The stones of a height map: the number of the stone at every pixel, and how deep the pixel lies in a gap.
    r: half the width of the widest gap, t: how deep a gap is, e0: how far inside a stone its core begins, big: a core of
    more pixels than this is tried for two stones that lean on each other."""
    P = 64
    H = cv2.GaussianBlur(np.pad(h, P, mode='wrap'), (0, 0), 1.0)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    gap = (cv2.morphologyEx(H, cv2.MORPH_CLOSE, k) - H)[P:-P, P:-P]
    dist = nd.distance_transform_edt(np.pad(gap < t, P, mode='wrap'))[P:-P, P:-P]
    core = wlabel(dist > e0)
    e = e0
    while e < 40:                            # a big core falls apart as its rim is taken off
        e += 2
        ids, c = np.unique(core, return_counts=True)
        for i in ids[(c > big) & (ids > 0)]:
            part = wlabel((core == i) & (dist > e))
            q, n = np.unique(part[part > 0], return_counts=True)
            q = q[n > 60]
            if len(q) > 1:
                new = core.max() + 1
                core[core == i] = 0
                for j, v in enumerate(q):
                    core[part == v] = new + j
    ids, c = np.unique(core, return_counts=True)
    core[np.isin(core, ids[c < 40])] = 0
    M = np.pad(core, P, mode='wrap')
    ix = nd.distance_transform_edt(M == 0, return_distances=False, return_indices=True)
    lab = M[ix[0], ix[1]][P:-P, P:-P]
    ids = np.unique(lab)
    lut = np.zeros(lab.max() + 1, int)
    lut[ids] = np.arange(len(ids))
    return lut[lab], gap


def lin(c):
    c = np.asarray(c, np.float32) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255


def wblur(x, s):
    return nd.gaussian_filter(x, s if x.ndim == 2 else (s, s, 0), mode='wrap')


def paint(name, cache, out, r, t, e0, big, palette, fill, joint, seed, relief):
    a = lin(source(cache, name, 'diff')[:, :, 2::-1])
    h = source(cache, name, 'disp').astype(np.float32)
    h = h if h.ndim == 2 else h[:, :, 0]
    h = (h - h.min()) / (h.max() - h.min())
    n = source(cache, name, 'nor_gl')[:, :, 2::-1].astype(np.float32)
    n = n / (65535 if n.max() > 255 else 255)
    lab, gap = stones(h, r, t, e0, big)
    N = lab.max() + 1
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    # the grain of each stone without its own colour: its luminance over the mean of the stone
    cnt = np.bincount(lab.ravel(), minlength=N)
    mean = np.bincount(lab.ravel(), lum.ravel(), minlength=N) / cnt
    grain = lum / mean[lab]
    hue = a / np.maximum(lum[:, :, None], 1e-3)
    hue = 1 + 0.35 * (hue / hue.mean((0, 1)) - 1)      # a third of the stains of the scan
    # the joint: flush mortar (or sand) fills what lies deep, with a soft edge
    m = np.clip((wblur(gap, 0.8) - joint[0]) / (joint[1] - joint[0]), 0, 1)
    if len(joint) > 2:                       # the sand of the scan is paler than its stones: where it lies high too
        ls = wblur(lum, 1.6)
        stone = np.median(ls[m < 0.05])
        pale = np.clip((ls / stone - joint[2]) / (joint[3] - joint[2]), 0, 1)
        inner = np.clip(nd.distance_transform_edt(np.pad(gap < joint[0], 64, mode='wrap'))[64:-64, 64:-64] / 22, 0, 1)
        m = np.maximum(m, pale * (1 - inner))
    m = m * m * (3 - 2 * m)
    rng = np.random.default_rng(seed)
    noise = wblur(rng.standard_normal((S, S)), 1.2)
    noise /= noise.std()
    broad = wblur(rng.standard_normal((S, S)), 24)
    broad /= broad.std()
    f = lin(fill)[None, None] * (1 + 0.10 * noise + 0.08 * broad)[:, :, None] * (0.72 + 0.4 * np.clip(h / np.median(h), 0, 1.1))[:, :, None]
    pal = lin([p[0] for p in palette])
    pal = 0.66 * pal + 0.34 * (pal @ np.array([0.2126, 0.7152, 0.0722], np.float32))[:, None]   # weathered: a third of the colour gone
    w = np.array([p[1] for p in palette], float)
    halves = []
    for k in range(2):
        q = rng.choice(len(palette), N, p=w / w.sum())
        c = pal[q] * (1 + 0.13 * rng.standard_normal(N))[:, None] * (1 + 0.018 * rng.standard_normal((N, 3)))
        body = c[lab] * np.clip(grain, 0.25, 2.2)[:, :, None] ** 0.95 * hue
        # the specks of granite
        body *= (1 + 0.07 * noise)[:, :, None]
        halves.append(body * (1 - m[:, :, None]) + f * m[:, :, None])
    img = np.concatenate(halves, 1)
    img = np.clip(srgb(img), 0, 255).astype(np.uint8)
    Image.fromarray(img).save(out + '.webp', quality=80, method=6)
    v = (n * 2 - 1) * np.array([relief, relief, 1], np.float32) * np.stack([1 - 0.75 * m, 1 - 0.75 * m, np.ones_like(m)], 2)
    v /= np.linalg.norm(v, axis=2, keepdims=True)
    v = ((v + 1) / 2 * 255).round().astype(np.uint8)
    v = cv2.resize(np.concatenate([v, v], 1), (S, S // 2), interpolation=cv2.INTER_AREA)
    Image.fromarray(v).save(out + '_n.webp', quality=82, method=6)
    lm = (lin(img.reshape(-1, 3)).mean(0))
    print(out, N, 'stones, mean #%02x%02x%02x' % tuple(int(round(x)) for x in srgb(lm)), os.path.getsize(out + '.webp') // 1024, '+', os.path.getsize(out + '_n.webp') // 1024, 'KB')


def grade(a, mean, sat, contrast):
    """A picture in linear light brought to a mean colour, its own colours and its contrast weakened or strengthened."""
    lum = (a @ np.array([0.2126, 0.7152, 0.0722], np.float32))[:, :, None]
    a = np.maximum(lum + (a - lum) * sat, 1e-4)
    a = (a / a.mean((0, 1))) ** contrast
    return a / a.mean((0, 1)) * lin(mean)


def write(out, img, n, relief, size, quality):
    Image.fromarray(img).save(out + '.webp', quality=quality[0], method=6)
    v = (n * 2 - 1) * np.array([relief, relief, 1], np.float32)
    v /= np.linalg.norm(v, axis=2, keepdims=True)
    v = cv2.resize(((v + 1) / 2 * 255).round().astype(np.uint8), size, interpolation=cv2.INTER_AREA)
    Image.fromarray(v).save(out + '_n.webp', quality=quality[1], method=6)


def save(out, img, n, relief, size, quality=(80, 82)):
    img = np.clip(srgb(img), 0, 255).round().astype(np.uint8)
    write(out, img, n, relief, size, quality)
    lm = lin(img.reshape(-1, 3)).mean(0)
    print(out, 'mean #%02x%02x%02x' % tuple(int(round(x)) for x in srgb(lm)), os.path.getsize(out + '.webp') // 1024, '+', os.path.getsize(out + '_n.webp') // 1024, 'KB')


def normals(cache, name):
    n = source(cache, name, 'nor_gl')[:, :, 2::-1].astype(np.float32)
    return n / (65535 if n.max() > 255 else 255)


def scan(name, cache, out, mean, sat, contrast, relief):
    save(out, grade(lin(source(cache, name, 'diff')[:, :, 2::-1]), mean, sat, contrast), normals(cache, name), relief, (S // 2, S // 2))


# the blocks of "Medieval Blocks 03": the foot of each course (parts of the tile, from the top) and the joints in it
BLOCKS = [(0.203, (0.137, 0.47, 0.775)), (0.403, (0.045, 0.28, 0.6625, 0.845)), (0.611, (0.025, 0.375, 0.575)),
          (0.81, (0.31, 0.7475, 0.955)), (1.0, (0.1875, 0.52, 0.645))]


def ashlar(name, cache, out, mean, palette, seed, relief):
    a = grade(lin(source(cache, name, 'diff')[:, :, 2::-1]), mean, 0.35, 0.9)
    v, u = np.mgrid[0:S, 0:S] / S
    lab, N, top = np.zeros((S, S), int), 0, 0
    for foot, joints in BLOCKS:
        row = (v >= top) & (v < foot)
        k = np.searchsorted(np.array(joints), u) % len(joints)
        lab[row] = N + k[row]
        N, top = N + len(joints), foot
    rng = np.random.default_rng(seed)
    pal, w = np.array([p[0] for p in palette], np.float32), np.array([p[1] for p in palette], float)
    halves = []
    for k in range(2):
        c = pal[rng.choice(len(palette), N, p=w / w.sum())] * (1 + 0.07 * rng.standard_normal(N))[:, None]
        t = cv2.GaussianBlur(np.pad(c[lab].astype(np.float32), ((8, 8), (8, 8), (0, 0)), mode='wrap'), (0, 0), 1.5)[8:-8, 8:-8]
        halves.append(a * t)
    n = normals(cache, name)
    save(out, np.concatenate(halves, 1), np.concatenate([n, n], 1), relief, (S, S // 2), (64, 74))   # rough all over: four times the bytes of the rest at their quality


# the colours of the stones, and how many of them there are
STONE = [((158, 116, 100), 3), ((176, 136, 118), 3), ((140, 104, 92), 2), ((150, 145, 138), 4), ((172, 167, 158), 3),
         ((128, 125, 121), 3), ((186, 168, 140), 3), ((166, 148, 122), 2), ((112, 104, 98), 2), ((136, 112, 94), 2)]
COBBLE = [((164, 122, 106), 4), ((184, 146, 128), 3), ((144, 108, 96), 3), ((150, 146, 141), 4), ((176, 171, 163), 2),
          ((122, 118, 115), 3), ((178, 160, 136), 2), ((108, 98, 92), 2)]


# the tints of the granite blocks: grey, darker, pale, pinkish, rusty
GRANITE = [((1, 1, 1), 5), ((0.80, 0.82, 0.84), 3), ((1.16, 1.14, 1.10), 3), ((1.12, 0.98, 0.92), 2), ((1.10, 1.0, 0.84), 1)]


P = 768                        # pixels of one tile of the paving


def laid(rows, tones, seed, grain, wear):
    """A square tile of concrete pavers. rows: for each course the lengths of its blocks (parts of the tile) and where the
    first one starts; tones: (colour, how many); chamfered edges, sand in the joints. -> linear colour, normals"""
    rng = np.random.default_rng(seed)
    v, u = (np.mgrid[0:P, 0:P] + 0.5) / P
    n = len(rows)
    r = np.minimum((v * n).astype(int), n - 1)
    edge = np.minimum(v * n - r, 1 - (v * n - r)) / n          # how far the nearest joint is, in tiles
    tone = np.zeros((P, P, 3), np.float32)
    pal, w = lin([t[0] for t in tones]), np.array([t[1] for t in tones], float)
    tilt = np.zeros((P, P, 2), np.float32)
    for i, (lens, start) in enumerate(rows):
        m = r == i
        x = (u[m] - start) % 1.0
        ends = np.cumsum(lens)
        k = np.minimum(np.searchsorted(ends, x, side='right'), len(lens) - 1)
        a = np.concatenate([[0], ends])[k]
        edge[m] = np.minimum(edge[m], np.minimum(x - a, ends[k] - x))
        c = pal[rng.choice(len(tones), len(lens), p=w / w.sum())] * (1 + 0.055 * rng.standard_normal(len(lens)))[:, None]
        tone[m] = c[k]
        tilt[m] = (0.02 * rng.standard_normal((len(lens), 2)))[k]
    e = edge * P                                                 # in pixels
    fine = rng.standard_normal((P, P))
    fine = 0.6 * wblur(fine, 0.7) / 0.40 + 0.4 * wblur(rng.standard_normal((P, P)), 2.2) / 0.128
    broad = wblur(rng.standard_normal((P, P)), 40)
    broad /= broad.std()
    joint = np.clip((e - 0.9) / 1.6, 0, 1)
    body = tone * (1 + grain * fine + wear * broad)[:, :, None] * (0.86 + 0.14 * np.clip(e / 6, 0, 1))[:, :, None]
    sand = lin((104, 95, 82)) * (1 + 0.16 * fine)[:, :, None]
    img = body * joint[:, :, None] + sand * (1 - joint[:, :, None])
    h = np.clip(e / 5.5, 0, 1) ** 0.6 * 4.2 + 0.16 * wblur(fine, 0.8)      # the chamfer, some 6 mm deep
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    nrm = np.stack([-dx + tilt[:, :, 0], dy + tilt[:, :, 1], np.ones_like(h)], 2)
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    return img, ((nrm + 1) / 2).astype(np.float32)


def paving(cache, out):
    small = lambda a, k: cv2.resize(a.astype(np.float32), (k, k), interpolation=cv2.INTER_AREA)
    setts = small(grade(lin(source(cache, 'cobblestone_pavement', 'diff')[:, :, 2::-1]), (139, 139, 138), 0.3, 0.95), P)
    cob = lin(np.asarray(Image.open('textures/fort_cobble.webp').convert('RGB'))[:, :S])
    cobn = np.asarray(Image.open('textures/fort_cobble_n.webp').convert('RGB'))[:, :S // 2] / 255
    # 200 x 100 mm in running bond, 1.6 m a tile; the mixed ones 160 mm a course, 1.92 m a tile
    plain = laid([([0.125] * 8, 0.0625 * (i % 2)) for i in range(16)], [((152, 146, 136), 3), ((143, 138, 130), 2), ((160, 152, 140), 2)], 21, 0.075, 0.035)
    rng, rows = np.random.default_rng(4), []
    for i in range(12):
        lens = []
        while sum(lens) < 48:                    # in units of 40 mm: 120, 160, 200 and 240 mm long
            left = 48 - sum(lens)
            lens.append(int(rng.choice([q for q in (3, 4, 5, 6) if left - q == 0 or left - q >= 3])))
        rows.append((np.array(lens) / 48, float(rng.integers(0, 6)) / 48))
    mixed = laid(rows, [((160, 150, 136), 42), ((128, 107, 98), 30), ((109, 106, 105), 28)], 5, 0.075, 0.04)
    img = np.concatenate([setts, small(cob, P), plain[0], mixed[0]], 1)
    k = 512
    n = np.concatenate([small(q, k) for q in (normals(cache, 'cobblestone_pavement'), cobn, plain[1], mixed[1])], 1)
    save(out, img, n, 1.0, (4 * k, k))


def even(a):
    """A field spread evenly over 0..1: the share of it under t is t."""
    r = np.empty(a.size)
    r[np.argsort(a, axis=None)] = np.linspace(0, 1, a.size)
    return r.reshape(a.shape)


def cloud(seed, octaves):
    """Noise that tiles: bands of waves (periods in pixels, weights)."""
    rng = np.random.default_rng(seed)
    f = np.hypot(np.fft.fftfreq(S)[:, None], np.fft.fftfreq(S)[None, :]) * S
    out = np.zeros((S, S))
    for period, w in octaves:
        k = S / period
        n = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * np.exp(-((f - k) / (0.45 * k)) ** 2)).real
        out += w * n / n.std()
    return out


def plaster(name, cache, out):
    c = lin(source(cache, name, 'diff')[:, :, 2::-1])
    lum = c @ np.array([0.2126, 0.7152, 0.0722])
    paint = nd.gaussian_filter((c[:, :, 1] + c[:, :, 2]) / 2 / (c[:, :, 0] + 0.02), 1.0, mode='wrap')   # teal over grey
    tone = lum / nd.gaussian_filter(lum, 60, mode='wrap')
    tone = tone / nd.gaussian_filter(paint, 2, mode='wrap') ** 0.35
    tone = np.clip(0.5 + 0.9 * (tone / tone.mean() - 1), 0, 1)
    firm = even(paint / paint.std() + 0.8 * even(nd.gaussian_filter(paint, 9, mode='wrap')) * 2)
    patch = even(cloud(5, ((340, 1.0), (170, 0.75), (85, 0.42), (40, 0.22), (18, 0.1))) + 0.16 * (even(paint) - 0.5))
    img = (np.dstack([tone, firm, patch]) * 255).round().astype(np.uint8)
    write(out, img, normals(cache, name), 0.9, (S // 2, S // 2), (88, 80))
    print(out, os.path.getsize(out + '.webp') // 1024, '+', os.path.getsize(out + '_n.webp') // 1024, 'KB')


def main():
    cache = sys.argv[1]
    os.makedirs(cache, exist_ok=True)
    paint('stone_wall', cache, 'textures/fort_stone', 16, 0.045, 6, 9000, STONE, (188, 178, 162), (0.05, 0.16), 5, 1.0)
    paint('large_pebbles', cache, 'textures/fort_cobble', 22, 0.10, 7, 7500, COBBLE, (134, 120, 100), (0.07, 0.17, 1.25, 1.7), 9, 1.0)
    ashlar('medieval_blocks_03', cache, 'textures/fort_ashlar', (142, 139, 134), GRANITE, 3, 1.2)
    scan('brick_wall_006', cache, 'textures/fort_brick', (172, 112, 92), 0.75, 0.9, 1.0)
    scan('dark_wooden_planks', cache, 'textures/fort_planks', (92, 74, 62), 1.0, 1.15, 1.0)
    plaster('blue_plaster_weathered', cache, 'textures/fort_plaster')
    paving(cache, 'textures/fort_paving')


if __name__ == '__main__':
    main()

# Makes textures/bark_pine.webp, textures/bark_spruce.webp and textures/bark_broad.webp: tileable conifer bark, neutral grey so the
# trunk's vertex colour (the pine's grey-to-orange gradient, the spruce's dark brown) tints it in the shader.
# Pine: tall flat plates flaking in thin horizontal layers, deep irregular vertical fissures between them.
# Spruce: small thin irregular scales, rough-edged, each slightly domed, dark gaps between them.
# Broadleaf (linden, maple, poplar, oak of the streets and parks): long narrow ridges running up the trunk, joined and
# parting in a net, shallow furrows between them, fine cross-checks on the ridges.
# Run from the repo root: python tools/gen-bark.py
import numpy as np
from PIL import Image

S = 512

def tile_noise(period, seed, w=None):
    r = np.random.default_rng(seed)
    g = r.random((period, period if w is None else w)).astype(np.float32)
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC)
    return np.asarray(im, dtype=np.float32) / 255

def voronoi(px, py, seed, warp=0.0, ax=1.0):
    """Tileable jittered-grid Voronoi on noise-warped coordinates; ax stretches distance horizontally
    (ax > 1 makes the cell boundaries run more vertically). Returns F1, F2 and the nearest cell id."""
    r = np.random.default_rng(seed)
    jx, jy = r.random((py, px)), r.random((py, px))
    xs = (np.arange(S) + 0.5) / S
    XX = np.broadcast_to(xs[None, :], (S, S)).copy()
    YY = np.broadcast_to(xs[:, None], (S, S)).copy()
    if warp:
        XX += warp * (tile_noise(16, seed + 101) - 0.5)
        YY += warp * (tile_noise(16, seed + 102) - 0.5)
    cellx = np.floor(XX * px).astype(np.int32)
    celly = np.floor(YY * py).astype(np.int32)
    F1 = np.full((S, S), 9.0, np.float32)
    F2 = np.full((S, S), 9.0, np.float32)
    ID = np.zeros((S, S), np.int32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx = (cellx + dx) % px
            cy = (celly + dy) % py
            ptx = (cx + 0.15 + 0.7 * jx[cy, cx]) / px + (cellx + dx) // px
            pty = (cy + 0.15 + 0.7 * jy[cy, cx]) / py + (celly + dy) // py
            d = np.hypot((XX - ptx) * ax, YY - pty).astype(np.float32)
            nearer = d < F1
            F2 = np.minimum(F2, np.where(nearer, F1, d))
            F1 = np.minimum(F1, d)
            ID = np.where(nearer, cy * px + cx, ID)
    return F1, F2, ID

def grey_rgb(a):
    return np.repeat(np.clip(a, 0, 1)[..., None], 3, axis=2)

# --- pine: tall plates, deep fissures, horizontal flaking ---
F1, F2, ID = voronoi(8, 2, 11, warp=0.035, ax=2.6)
tone = np.random.default_rng(12).random(2 * 8).astype(np.float32)
plate = 0.62 + 0.34 * tone[ID]
fibre = tile_noise(160, 13, w=24)                     # stretched vertically: streaks along the trunk
plate *= 0.86 + 0.28 * fibre
plate *= 0.90 + 0.20 * tile_noise(24, 14)
ys = np.arange(S)[:, None] / S
flake = (np.sin(ys * 2 * np.pi * 34 + tile_noise(12, 15) * 7) * 0.5 + 0.5) ** 6
plate *= 1 - 0.16 * flake                             # thin horizontal layers peeling off the plate face
edge = F2 - F1
width = 0.026 + 0.022 * tile_noise(10, 16)            # fissures wider and narrower along their length
crack = np.clip(1 - edge / width, 0, 1) ** 0.75
rim = np.clip(1 - abs(edge - width - 0.012) / 0.016, 0, 1) * 0.10
img = plate * (1 - crack * 0.90) + 0.12 * crack + rim * (1 - crack)
Image.fromarray((grey_rgb(img) * 255).astype(np.uint8)).save('textures/bark_pine.webp', quality=88)

# --- spruce: small thin irregular scales ---
F1, F2, ID = voronoi(32, 24, 21, warp=0.014, ax=1.15)
tone = np.random.default_rng(22).random(24 * 32).astype(np.float32)
plate = 0.68 + 0.26 * tone[ID]
dome = np.clip(1 - F1 / 0.024, 0, 1)                  # each scale lighter in the middle, darker at the rim
plate *= 0.80 + 0.32 * dome
plate *= 0.88 + 0.24 * tile_noise(128, 23)
crack = np.clip(1 - (F2 - F1) / 0.009, 0, 1) ** 0.9   # thin dark gaps
img = plate * (1 - crack * 0.74) + 0.15 * crack
Image.fromarray((grey_rgb(img) * 255).astype(np.uint8)).save('textures/bark_spruce.webp', quality=88)

# --- broadleaf: interlacing vertical ridges and furrows ---
def wrap_noise(period, seed, w=None):
    """Like tile_noise, but tileable: the grid is resized three times over and the middle cut out."""
    r = np.random.default_rng(seed)
    g = r.random((period, period if w is None else w)).astype(np.float32)
    big = Image.fromarray((np.tile(g, (3, 3)) * 255).astype(np.uint8)).resize((S * 3, S * 3), Image.BICUBIC)
    return np.asarray(big, dtype=np.float32)[S:2 * S, S:2 * S] / 255

def ridges(n, length, width, rough, seed):
    """n columns of long spindles run up the trunk, the end of each between the ends of its neighbours: their height 0…1
    (0 between them) and a tone of its own for each. length and width: from, to, in pixels and in shares of a column."""
    r = np.random.default_rng(seed)
    H, T = np.zeros((S, S), np.float32), np.full((S, S), 0.5, np.float32)
    xs, pitch = np.arange(S, dtype=np.float32), S / n
    edge = (wrap_noise(40, seed + 1) - 0.5) * rough + (wrap_noise(110, seed + 2, w=90) - 0.5) * rough * 0.9
    sway = (wrap_noise(4, seed + 3, w=5) - 0.5) * pitch * 1.1
    for k in range(n):
        y, side = r.random() * S, 1
        end = y + S
        while y < end - length[0] * 0.5:
            l = min(r.uniform(*length), end - y)
            y0, y1, w0, side = y - 0.25 * l, y + 1.25 * l, pitch * r.uniform(*width), -side
            c0, lean, tone = (k + 0.5) * pitch + side * pitch * r.uniform(0.12, 0.34), r.uniform(-0.35, 0.35) * pitch, r.random()
            y += l
            for yy in range(int(y0), int(y1) + 1):
                t = (yy - y0) / (y1 - y0)
                w = w0 * max(0.0, 1 - abs(2 * t - 1) ** 2.6) ** 0.8
                if w < 0.6:
                    continue
                j = yy % S
                d = (xs - c0 - lean * (t - 0.5) - sway[j] + S * 1.5) % S - S * 0.5
                h = np.clip((1 - np.abs(d + edge[j]) / w) * 1.5, 0, 1) * (0.72 + 0.28 * min(1, (1 - abs(2 * t - 1)) * 4))
                m = h > H[j]
                H[j][m], T[j][m] = h[m], tone
    return H, T

H, T = ridges(22, (80, 220), (0.45, 0.66), 5, 60)
H = np.maximum(H, 0.16 + 0.22 * wrap_noise(9, 62, w=64))   # the floor of the furrows
check = np.clip(1 - np.abs(wrap_noise(60, 28, w=16) - 0.5) / 0.03, 0, 1) * (wrap_noise(14, 29, w=20) > 0.58)
img = (0.06 + 0.68 * H ** 0.8) * (0.86 + 0.22 * T)
img *= (0.80 + 0.34 * wrap_noise(24, 8, w=170)) * (0.88 + 0.20 * wrap_noise(90, 18, w=256))   # fibre along the trunk
img *= (0.90 + 0.20 * wrap_noise(7, 42, w=9)) * (1 - 0.35 * check * H) * 1.18                  # blotches; a few fine cross-checks
Image.fromarray((grey_rgb(img) * 255).astype(np.uint8)).save('textures/bark_broad.webp', quality=88)
print('wrote textures/bark_pine.webp, textures/bark_spruce.webp, textures/bark_broad.webp')

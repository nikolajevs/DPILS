"""Cuts the car sounds (sounds/car-*.mp3) out of recordings; the sources and their licences are in sounds/README.md.

    python tools/car-sounds.py <folder with the recordings> [ffmpeg]

The folder holds the Freesound previews named <sound id>.mp3 (cdn.freesound.org/previews/...-hq.mp3): 71739, 251662,
346299, 346300, 151624, 433585, 166118, 392050, 452647, 453366 (CC0); thud2.wav of "Metal Impact Sounds" (opengameart.org, CC0); and two Wikimedia
Commons files named by their YouTube ids (CC BY 3.0): tcyqi7VrwOs.opus ("BMW M5 E39 - engine and exhaust sound") and
lFomO9-3vdM.opus ("BMW M5 E60 - engine and exhaust sound"). ffmpeg: the path of the program (pip install
imageio-ffmpeg gives one), by default `ffmpeg` from PATH. Needs numpy and scipy.

The two loops (the squeal of the tyres, the crunch of the gravel) have their level evened out (the page sets it by the
slip and the speed), are closed by a cross-fade and written twice over: an MP3 decoder adds a little silence at the
start and the end, but any stretch one loop long inside the file loops without a seam, so the page loops it from a
quarter of the way in. The idles of the two BMW engines loop the same way, a whole number of engine cycles long (two
turns of the crank) with the seam where the firing matches the start; the page plays them at their measured revs.
The V10 of the E60 also pulls through its gears in its file: its revs are tracked by the harmonics of a V10 and every
stretch near a zone's revs is re-timed by the turn of the crank to those revs exactly, the stretches joined in phase.
The one-shots start just before their attack, end with a fade, peak at -1 dB."""
import os
import subprocess
import sys

import numpy as np
from scipy.signal import butter, lfilter, medfilt, resample_poly, sosfiltfilt

SR = 44100
FS = sys.argv[1]
FF = sys.argv[2] if len(sys.argv) > 2 else 'ffmpeg'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sounds')


def rd(name):
    raw = subprocess.run([FF, '-v', 'error', '-i', os.path.join(FS, name), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def fs(fid):
    return rd(f'{fid}.mp3')


def save(name, y, kbps=96):
    path = os.path.join(OUT, name + '.mp3')
    subprocess.run([FF, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', path],
                   input=y.astype(np.float32).tobytes(), check=True)
    print(name, round(len(y) / SR, 2), 's', os.path.getsize(path) // 1024, 'KB')


def hp(x, f):
    return sosfiltfilt(butter(2, f, 'hp', fs=SR, output='sos'), x)


def shelf(x, f, db, kind):   # a shelving filter (RBJ): 'hi' or 'lo', db at the shelf
    A, w = 10 ** (db / 40), 2 * np.pi * f / SR
    al, c, q = np.sin(w) / 2 * np.sqrt(2), np.cos(w), 2 * np.sqrt(A) * np.sin(w) / 2 * np.sqrt(2)
    s = 1 if kind == 'hi' else -1
    b = [A * ((A + 1) + s * (A - 1) * c + q), -2 * s * A * ((A - 1) + s * (A + 1) * c), A * ((A + 1) + s * (A - 1) * c - q)]
    a = [(A + 1) - s * (A - 1) * c + q, 2 * s * ((A - 1) - s * (A + 1) * c), (A + 1) - s * (A - 1) * c - q]
    return lfilter(b, a, x)


def env(x, secs):   # the level of x, smoothed over secs
    n = int(secs * SR)
    return np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same')) + 1e-6


def onset(x, t0, t1):   # the attack between t0 and t1 s: the 5 ms level first above a quarter of its peak there
    e = env(x, 0.005)[int(t0 * SR):int(t1 * SR)]
    return int(t0 * SR) + int(np.argmax(e > e.max() * 0.25))


def shot(x, a, secs, fade):
    a = max(0, a - int(0.004 * SR))
    y = x[a:a + int(secs * SR)].copy()
    y[:88] *= np.linspace(0, 1, 88)   # no click at the start
    n = int(len(y) * fade)
    y[-n:] *= np.linspace(1, 0, n) ** 2
    return y / np.abs(y).max() * 10 ** (-1 / 20)


def loop(x, t0, secs, xfade=0.35, even=0.8, rms_db=-17):
    """secs of x from t0 as a seamless loop, its level evened out (even: 0 none, 1 flat), written twice"""
    L, X = int(secs * SR), int(xfade * SR)
    a = x[int(t0 * SR):int(t0 * SR) + L + X].copy()
    a /= env(a, 0.4) ** even
    y = a[X:X + L].copy()
    k = np.linspace(0, np.pi / 2, X)
    y[L - X:] = a[L:L + X] * np.cos(k) + a[:X] * np.sin(k)   # the end runs into what comes just before the start
    y *= 10 ** (rms_db / 20) / np.sqrt(np.mean(y * y))
    y /= max(1, np.abs(y).max() / 10 ** (-1 / 20))
    return np.concatenate([y, y])


def strung(parts, xfade=0.06, even=0.8):
    """the parts one after another, each at the same level and evened out, closed by cross-fades"""
    X, y = int(xfade * SR), None
    k = np.linspace(0, np.pi / 2, X)
    for p in parts:
        p = p / env(p, 0.15) ** even
        p /= np.sqrt(np.mean(p * p))
        y = p if y is None else np.concatenate([y[:-X], y[-X:] * np.cos(k) + p[:X] * np.sin(k), p[X:]])
    return y


def level(x):
    return x / np.sqrt(np.mean(x * x))


def strokes(fid, spans, even, secs=3.75, xfade=0.06):
    """secs of the strokes (spans, s) of a recording, one after another; too short, they run on backwards"""
    x, X, n = hp(fs(fid), 45), int(xfade * SR), int(secs * SR)
    x = strung([x[int(a * SR):int(b * SR)] for a, b in spans], even=even)
    k = np.linspace(0, np.pi / 2, X)
    while len(x) < n:
        y = x[::-1]
        x = np.concatenate([x[:-X], x[-X:] * np.cos(k) + y[:X] * np.sin(k), y[X:]])
    return level(x[:n])


def catches(rng, n, lo, hi, floor, decay):
    """the level of metal that catches and lets go, lo to hi times a second: a leap up, then a fall over decay s to floor"""
    g, i = np.zeros(n), 0
    while i < n:
        L, a = int(SR / rng.uniform(lo, hi)), rng.uniform(0.55, 1)
        t = np.arange(min(L, n - i)) / SR
        g[i:i + L] = a * np.exp(-t / decay) * np.minimum(1, t / 0.004)
        i += L
    return floor + (1 - floor) * g


def idle(x, t0, secs, rpm, xfade=0.08, rms_db=-17):
    """an engine idling at rpm, from t0 of x, as a loop about secs long: a whole number of its cycles, the end where the
    level of the firing best matches the start (within half a cycle), closed by a cross-fade, written twice"""
    cyc = 120 / rpm   # one cycle of a four-stroke: two turns
    c, X, W = int(cyc * SR), int(xfade * SR), int(0.27 * SR)
    a = x[int(t0 * SR):int((t0 + secs + cyc + xfade + 0.3) * SR)].copy()
    e = env(a, 0.003)
    L0 = int(round(secs / cyc)) * c
    def match(L):   # the correlation of the firing's level over 0.27 s at the start and at L
        u, v = e[:W] - e[:W].mean(), e[L:L + W] - e[L:L + W].mean()
        return (u * v).sum() / np.sqrt((u * u).sum() * (v * v).sum())
    L = max(range(L0 - c // 2, L0 + c // 2), key=match)
    y = a[X:X + L].copy()
    k = np.linspace(0, np.pi / 2, X)
    y[L - X:] = a[L:L + X] * np.cos(k) + a[:X] * np.sin(k)
    y *= 10 ** (rms_db / 20) / np.sqrt(np.mean(y * y))
    y /= max(1, np.abs(y).max() / 10 ** (-1 / 20))
    print(f'  loop {L / SR:.5f} s ({L / SR / cyc:.2f} cycles), the firing matched {match(L):.2f}')
    return np.concatenate([y, y])


def revs(x, orders, lo=600, hi=9500):
    """the revs through x every 10 ms: the revs whose harmonics (orders: (order, weight) per turn) stand out the most in
    each 93 ms spectrum, followed as one path (Viterbi): a jump costs by its size, none more than 8 % in 10 ms"""
    N, hop = 4096, SR // 100
    win, fr = np.hanning(N).astype(np.float32), SR / N
    S = np.array([np.abs(np.fft.rfft(x[i:i + N] * win)).astype(np.float32) for i in range(0, len(x) - N, hop)])
    S = np.log1p(S / np.median(S) * 3)
    grid = np.exp(np.arange(np.log(lo), np.log(hi), 0.0066)); E = np.zeros((len(S), len(grid)))
    for o, wt in orders:
        b = grid / 60 * o / fr; i = b.astype(int); a = b - i
        E += wt * ((1 - a) * S[:, i] + a * S[:, i + 1])
    E = (E - E.mean(1, keepdims=True)) / (E.std(1, keepdims=True) + 1e-9)
    lg = np.log(grid); D = np.abs(lg[:, None] - lg[None, :]); Tr = np.where(D > 0.08, -1e9, -40 * D)
    V, back = E[0].copy(), np.zeros(E.shape, int)
    for k in range(1, len(E)):
        M = V[None, :] + Tr; back[k] = M.argmax(1); V = M.max(1) + E[k]
    path = np.zeros(len(E), int); path[-1] = V.argmax()
    for k in range(len(E) - 1, 0, -1): path[k - 1] = back[k, path[k]]
    return (np.arange(len(E)) * hop + N / 2) / SR, medfilt(grid[path], 5)


def steady(x, cyc, ta, tb, R):
    """x from ta to tb s re-timed by the turn of the crank (cyc: its cycles at every sample) to a steady R rpm"""
    i0, i1 = max(0, int(ta * SR) - 64), int(tb * SR) + 64
    ts, up = np.arange(i0, i1) / SR, resample_poly(x[i0:i1], 4, 1)
    c0, c1 = np.interp([ta, tb], ts, cyc[i0:i1])
    tk = np.interp(np.arange(c0, c1, R / 120 / SR), cyc[i0:i1], ts)   # when the crank was where it is at R rpm, sample by sample
    return np.interp(tk, i0 / SR + np.arange(len(up)) / (4 * SR), up)


def fit(e, ref, lo, hi):   # the offset in lo..hi where e follows ref the most (the correlation of their levels)
    r = ref - ref.mean(); W = len(ref)
    def m(o):
        u = e[o:o + W] - e[o:o + W].mean()
        return (u * r).sum() / np.sqrt((u * u).sum() * (r * r).sum() + 1e-20)
    return max(range(lo, hi), key=m)


def zone(x, T, R, spans, tol=0.07, cap=2.4, rms_db=-17):
    """an engine at a steady R rpm, as a loop: the stretches of x within spans whose revs (T) are within tol of R, each
    re-timed to R, the longest first, joined where the firing of the next follows the last, closed, written twice"""
    t, rpm = T
    cyc = np.cumsum(np.interp(np.arange(len(x)) / SR, t, rpm) / 120) / SR
    parts = []
    for a, b in spans:
        idx = np.where((t >= a) & (t <= b) & (np.abs(np.log(rpm / R)) < tol))[0]
        for r in np.split(idx, np.where(np.diff(idx) > 1)[0] + 1):
            if len(r) and t[r[-1]] - t[r[0]] > 0.05: parts.append(steady(x, cyc, t[r[0]], t[r[-1]], R))
    parts.sort(key=len, reverse=True)
    c = int(120 / R * SR); W = 2 * c; k = np.linspace(0, np.pi / 2, W); n = int(cap * SR) + 2 * W
    y = parts[0][:n]
    for p in parts[1:]:
        if len(y) >= n: break
        if len(p) < 4 * W: continue
        o = fit(env(p, 0.002), env(y[-W:], 0.002), 0, c)   # p from o goes on like the end of y
        y = np.concatenate([y[:-W], y[-W:] * np.cos(k) + p[o:o + W] * np.sin(k), p[o + W:]])[:n]
    e = env(y, 0.002); L = fit(e, e[:W], len(y) - W - c, len(y) - W)   # the loop's end: where y runs on like its start
    z = y[W:W + L].copy(); z[L - W:] = y[L:L + W] * np.cos(k) + y[:W] * np.sin(k)
    z *= 10 ** (rms_db / 20) / np.sqrt(np.mean(z * z)); z /= max(1, np.abs(z).max() / 10 ** (-1 / 20))
    print(f'  {len(parts)} stretches, loop {L / SR:.5f} s ({L / c:.1f} cycles)')
    return np.concatenate([z, z])


os.makedirs(OUT, exist_ok=True)

# the squeal: "Chrysler LHS tire squeal 04" (audible-edge, 71739) — the tyres alone, the car circling the microphone;
# 3.2–8.4 s is the squeal with no engine under it (a tone near 1 kHz), the rumble below 300 Hz cut away
save('car-squeal', loop(hp(fs(71739), 300), 3.2, 5.0))
# the gravel: "Tires on Gravel Road 2" (OBXJohn, 251662) — the wheel of a trailer on a gravel path a couple of feet from
# the microphone; the tractor's rumble below 140 Hz cut away
save('car-gravel', loop(hp(fs(251662), 140), 2.0, 6.0, even=0.6))
# the floor of a car over a kerb (the owner chose it by ear of six): four layers. The weight: metal on concrete ("Metal &
# concrete", 166118) and the hollow of an oil drum dragged over concrete (kyles, 452647); torn iron: pieces of sheet metal
# dragged over a workshop floor (kyles, 453366); a little screech: metal over stone (Alexbuk, 392050). The iron, and the
# rest less, catches and lets go: many small catches a second, stronger and weaker by turns
weight, drum = strokes(166118, [(2.35, 4.05)], 0.4), strokes(452647, [(1.15, 2.32)], 0.3)
iron = strokes(453366, [(3.3, 4.1), (4.6, 5.6), (8.2, 8.8), (12.5, 13.05), (15.3, 16.3)], 0.1)
screech = strokes(392050, [(5.3, 7.0), (10.3, 11.9)], 0.4)
rng = np.random.default_rng(7)
rng.bit_generator.advance(116)   # the place in the random numbers where the chosen take began
j = catches(rng, len(iron), 9, 26, 0.25, 0.05) * (0.45 + 0.55 * catches(rng, len(iron), 2.5, 5, 0.1, 0.2))
x = level(0.45 * weight + 0.6 * drum * (0.4 + 0.6 * j) + 2.1 * iron * j + 0.6 * screech * (0.3 + 0.7 * j))
save('car-scrape', loop(np.tanh(0.4 * x), 0, 3.2, even=0, rms_db=-18.3))
# the crash: "Car Crash_EXT" and "Car Crash_INT" (PauliusI, 346299 and 346300) — a real Peugeot 406 into a Ford Ka,
# from outside (the others) and from inside (the driver)
x = fs(346299); save('car-crash', shot(x, onset(x, 3.0, 4.6), 2.6, 0.6))
x = fs(346300); save('car-crash-in', shot(x, onset(x, 3.0, 4.6), 2.6, 0.6))
# a light knock: "Clank Car Crash Collision" (qubodup, 151624)
save('car-knock', shot(fs(151624), 0, 0.54, 0.5))
# a dull thud of the body: thud2.wav of "Metal Impact Sounds" (BMacZero, opengameart.org)
x = rd('thud2.wav'); save('car-thud', shot(x, onset(x, 0.0, 0.3), 0.55, 0.5))
# the idles (CC BY 3.0, Wikimedia Commons): the S62 V8 of an M5 E39 (cz125cz125) steady at 883 rpm from 4.6 s, the
# start before it — a phone's recording, its hiss above 450 Hz and its thin low end evened out to the model's idle;
# the S85 V10 of an M5 E60 (asTUBE) at 1000 rpm in its first seconds, the revving after
save('car-idle-e39', idle(shelf(shelf(hp(rd('tcyqi7VrwOs.opus'), 35), 450, -7, 'hi'), 90, 4, 'lo'), 4.6, 1.36, 883))
x = hp(rd('lFomO9-3vdM.opus'), 35); save('car-idle-e60', idle(x, 2.0, 5.9, 1000))
# the S85 under way, the same file: a launch from 26.6 s and pulls through the gears of the SMG (the revs fall at each
# change by the ratio of the gears: 0.70, 0.74, 0.78, 0.83, 0.85, 0.83), the gas off in the seventh from 46 s; its revs
# by the harmonics of a V10, every 2.5 orders (each bank fires five times in two turns), the fifth the strongest
T = revs(x, [(o * 2.5, 1.0 if o % 2 == 0 else 0.6) for o in range(1, 13)])
ON = [(26.6, 28.25), (29.6, 30.45), (31.0, 32.35), (33.3, 34.9), (35.3, 36.65), (37.1, 42.15), (42.5, 45.6)]
OFF = [(46.0, 49.35), (50.15, 52.5)]
for R in (5200, 6000, 6800, 7500, 8100): save(f'car-e60-on-{R}', zone(x, T, R, ON))
for R in (5400, 6200, 7000): save(f'car-e60-off-{R}', zone(x, T, R, OFF))
# the door: "Car Door" (jackthemurray, 433585) — shut at the start, opened near 1.9 s
x = fs(433585)
save('car-door-close', shot(x, onset(x, 0.0, 1.0), 0.9, 0.5))
save('car-door-open', shot(x, onset(x, 1.6, 2.36), 0.42, 0.4))

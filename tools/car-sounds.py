"""Cuts the car sounds (sounds/car-*.mp3) out of recordings; the sources and their licences are in sounds/README.md.

    python tools/car-sounds.py <folder with the recordings> [ffmpeg]

The folder holds the Freesound previews named <sound id>.mp3 (cdn.freesound.org/previews/...-hq.mp3): 71739, 251662,
346299, 346300, 151624, 433585 (CC0); thud2.wav of "Metal Impact Sounds" (opengameart.org, CC0); and two Wikimedia
Commons files named by their YouTube ids (CC BY 3.0): tcyqi7VrwOs.opus ("BMW M5 E39 - engine and exhaust sound") and
lFomO9-3vdM.opus ("BMW M5 E60 - engine and exhaust sound"). ffmpeg: the path of the program (pip install
imageio-ffmpeg gives one), by default `ffmpeg` from PATH. Needs numpy and scipy.

The two loops (the squeal of the tyres, the crunch of the gravel) have their level evened out (the page sets it by the
slip and the speed), are closed by a cross-fade and written twice over: an MP3 decoder adds a little silence at the
start and the end, but any stretch one loop long inside the file loops without a seam, so the page loops it from a
quarter of the way in. The idles of the two BMW engines loop the same way, a whole number of engine cycles long (two
turns of the crank) with the seam where the firing matches the start; the page plays them at their measured revs.
The one-shots start just before their attack, end with a fade, peak at -1 dB."""
import os
import subprocess
import sys

import numpy as np
from scipy.signal import butter, lfilter, sosfiltfilt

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


os.makedirs(OUT, exist_ok=True)

# the squeal: "Chrysler LHS tire squeal 04" (audible-edge, 71739) — the tyres alone, the car circling the microphone;
# 3.2–8.4 s is the squeal with no engine under it (a tone near 1 kHz), the rumble below 300 Hz cut away
save('car-squeal', loop(hp(fs(71739), 300), 3.2, 5.0))
# the gravel: "Tires on Gravel Road 2" (OBXJohn, 251662) — the wheel of a trailer on a gravel path a couple of feet from
# the microphone; the tractor's rumble below 140 Hz cut away
save('car-gravel', loop(hp(fs(251662), 140), 2.0, 6.0, even=0.6))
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
save('car-idle-e60', idle(hp(rd('lFomO9-3vdM.opus'), 35), 2.0, 5.9, 1000))
# the door: "Car Door" (jackthemurray, 433585) — shut at the start, opened near 1.9 s
x = fs(433585)
save('car-door-close', shot(x, onset(x, 0.0, 1.0), 0.9, 0.5))
save('car-door-open', shot(x, onset(x, 1.6, 2.36), 0.42, 0.4))

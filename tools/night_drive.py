"""Original 32-bar stereo cue for the gallery. No samples or captured inputs."""

import math

import numpy as np

from .soundtrack import RATE, render_score

TAU = math.tau
BARS = 32
rng = np.random.default_rng(4050091)
length = RATE * 2 * BARS
drums = np.zeros((length, 2), dtype="f")
keys = np.zeros_like(drums)
bass = np.zeros_like(drums)


def grid(s):
    return np.arange(round(RATE * s)) / RATE


def place(bus, at, voice, gain, pan=0.0):
    i = int(RATE * at)
    n = min(len(voice), len(bus) - i)
    if n > 0:
        bus[i : i + n] += voice[:n, None] * gain * np.sqrt([1 - pan, 1 + pan])


def env(t, attack, hold, release):
    return (1 - np.exp(-t / attack)) * np.exp(-np.maximum(t - hold, 0) / release)


def phase(note, t):
    return TAU * 440 * (2 ** ((note - 69) / 12)) * t


def piano(at, note, power, pan):
    t = grid(2.63)
    p = phase(note, t)
    strike = (1.6 * power + 0.24) * np.sin(2.01 * p) * np.exp(-5 * t)
    tone = 0.77 * np.sin(p + strike) + 0.23 * np.sin(p * 1.003 + strike)
    hammer = np.sin(5.02 * p) * np.exp(-11 * t)
    place(keys, at, (tone + 0.13 * hammer) * env(t, 0.003, 0.053, 0.431), power, pan)


def lead(at, note, hold, pan):
    t = grid(hold + 1.34)
    p = phase(note, t) + 0.069 * np.sin(t * TAU * 5.31) * np.minimum(1.0, t * 4.0)
    p -= 1.42 * (1.0 - np.exp(-t * 51.0))
    edge = np.exp(-t * 7.0)
    chime = np.sin(p + 0.62 * edge * np.sin(p)) + 0.36 * np.sin(2.003 * p)
    chime += 0.197 * np.sin(0.5 * p) + 0.231 * edge * np.sin(3.011 * p)
    place(keys, at, chime * env(t, 0.009, hold, 0.19), 0.101, pan)


def warm(at, note, pan, power):
    t = grid(3.8)
    p = phase(note, t)
    s = (
        np.sin(p)
        + 0.48 * np.sin(2.003 * p)
        + 0.36 * np.sin(0.996 * p)
        + 0.18 * np.sin(3.002 * p)
    )
    place(keys, at, s * env(t, 0.41, 1.51, 0.43), power, pan)


def sub(at, note, hold):
    t = grid(hold + 0.47)
    p = phase(note, t) - 0.56 * np.exp(-43 * t)
    s = (
        np.sin(p)
        + 0.35 * np.sin(2 * p)
        + 0.13 * np.sin(3 * p)
        + 0.18 * np.exp(-12 * t) * np.sin(5 * p)
    )
    place(bass, at, np.tanh(s * 1.27) * env(t, 0.012, hold, 0.057), 0.292)


def kick(at, power):
    t = grid(0.59)
    p = TAU * (48 * t + 3.97 * (1 - np.exp(-29 * t)) + 0.52 * (1 - np.exp(-230 * t)))
    click = 0.18 * rng.standard_normal(len(t)) * np.exp(-372 * t)
    wave = np.tanh(1.94 * np.sin(p)) + click
    place(drums, at, wave * env(t, 0.00058, 0.008, 0.098), 0.585 * power)


def hat(at, power, pan, open_hat=False):
    t = grid(0.356 if open_hat else 0.115)
    x = rng.standard_normal(len(t) + 2)
    # A small bank of metallic overtones with a short noise envelope.
    hiss = 0.42 * np.diff(x, 2)
    hiss += 0.46 * np.sin(TAU * 6852 * t) * np.sin(TAU * 1835 * t)
    place(
        drums,
        at,
        hiss * env(t, 0.0015, 0.001, 0.062 if open_hat else 0.019),
        0.054 * power,
        pan,
    )


def clap(at):
    t = grid(0.43)
    for i in range(3):
        n = rng.standard_normal(len(t) + 9)
        grit = np.convolve(n, np.ones(5) / 5, mode="valid")[:-5] - np.convolve(
            n, np.ones(10) / 10, mode="valid"
        )
        x = 2.13 * grit + 0.23 * np.sin(TAU * 186 * t) * np.exp(-23 * t)
        place(
            drums,
            at + 0.011 * i,
            x * env(t, 0.0007, 0, 0.012 if i < 2 else 0.074),
            0.177,
            (i - 1) * 0.46,
        )


# The electric piano supplies the hook. A higher answer arrives with the
# tunnel. Leave room in the middle eight for the underwater scenes.
voicings = [
    (33, [52, 55, 59, 60, 64]),
    (29, [48, 53, 57, 60, 64]),
    (36, [48, 52, 55, 62, 67]),
    (31, [50, 55, 57, 59, 62]),
    (38, [50, 53, 57, 60, 64]),
    (29, [48, 53, 57, 59, 64]),
    (33, [52, 55, 59, 60, 64]),
    (40, [52, 55, 59, 62, 67]),
]
tune = [
    [(0, 76, 0.29), (3, 79, 0.33), (6, 83, 0.14), (7, 81, 0.27)],
    [(2, 79, 0.35), (5, 76, 0.19), (6, 72, 0.39)],
    [(0, 74, 0.32), (3, 76, 0.18), (5, 79, 0.34)],
    [(0, 74, 0.51), (5, 71, 0.12), (6, 69, 0.18), (7, 67, 0.21)],
]
for bar in range(BARS):
    start = 2 * bar + 0.038
    root, chord = voicings[bar % 8]
    if bar == 31:
        root, chord = voicings[0]
    lift = 6 <= bar < 16 or 24 <= bar < 31
    quiet = 16 <= bar < 20 or bar == 31
    for i, note in enumerate(chord):
        warm(start, note, (i - 2) * 0.337, 0.022 if quiet else 0.015)
        piano(start + 0.016 * i, note, 0.067 + (i == 4) * 0.02, (i - 2) * 0.282)
    if bar == 31:
        sub(start, root, 0.55)
        lead(start, 81, 0.48, 0.12)
        break
    for j in [3, 6] if quiet else [2, 3, 5, 6, 7]:
        p = chord[(bar + j * 2) % 5] + (12 if j in [3, 6] else 0)
        piano(
            start + j * 0.25 + 0.014 * (j % 2),
            p,
            0.065 if j != 6 else 0.088,
            rng.uniform(-0.76, 0.76),
        )
    if lift or 2 <= bar < 4 or 20 <= bar < 24:
        for j, note, hold in tune[bar % 4]:
            lead(
                start + j * 0.25 + 0.015 * (j % 2),
                note if lift else note - 12,
                hold,
                0.31 * math.sin(bar * 0.7 + j),
            )
    if bar >= 2:
        sub(start, root, 0.687 if quiet else 0.334)
        if not quiet:
            sub(start + 0.754, root + 12, 0.134)
            sub(start + 1.018, root, 0.437)
            sub(start + 1.637, root + 7, 0.188)
    if bar >= 2 and not quiet:
        for step in [0, 4, 8, 12] if lift else [0, 7, 10]:
            kick(start + step * 0.125, 1 if step == 0 else 0.86)
        if bar >= 4:
            for j in [4, 12]:
                clap(start + j * 0.125 + 0.011)
        for j in range(1, 16):
            if j % 4 == 2 or (lift and j % 2 == 1):
                hat(
                    start + j * 0.125 + 0.017 * (j % 2),
                    0.96 if j % 4 == 2 else 0.24,
                    0.49 * math.cos(j),
                    j == 14,
                )
    if bar in [5, 15, 23, 30]:
        # A filtered cymbal swells into each change of register.
        t = grid(1.511)
        n = np.diff(rng.standard_normal(len(t) + 1))
        place(drums, start + 0.49, n * np.minimum(t / 1.5, 1.0) ** 4, 0.033, 0.21)

for i, k in enumerate((0.375, 0.75, 1.125)):
    delay = round(RATE * k)
    keys[delay:] += keys[:-delay, ::-1] * (0.21 / (i + 1))
for second in range(BARS * 2):
    # Let the bass drum breathe underneath the sustained chord.
    if 4 <= second < 32 or 40 <= second < 62:
        for offset in (0, 0.5):
            hit = round((second + offset + 0.038) * RATE)
            curve = 1 - 0.36 * np.exp(-grid(0.251) * 13.8)
            keys[hit : hit + len(curve)] *= curve[:, None]
            bass[hit : hit + len(curve)] *= curve[:, None]
mix = keys + bass + drums
np.tanh(mix * 1.23, out=mix)
mix *= 0.635 / np.abs(mix).max()
mix[-RATE:] *= np.linspace(1, 0, RATE)[:, None]
hops = render_score("night-drive", (mix * 32767).astype("<i2"))
print("Night Drive", BARS * 2, "seconds", hops, "meter frames")

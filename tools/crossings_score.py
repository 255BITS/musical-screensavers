"""Crossings. An original 32-bar score for the eight spatial transitions."""

import math

import numpy as np

from .soundtrack import RATE, render_score

tau = math.tau
rng = np.random.default_rng(7932026)
kit = np.zeros((64 * RATE, 2), np.float32)
tape = np.zeros_like(kit)
keys = np.zeros_like(kit)
sub = np.zeros_like(kit)
pulses = []


def clock(seconds):
    return np.arange(round(RATE * seconds)) / RATE


def hz(n):
    return 440 * 2 ** ((n - 69) / 12)


def note(bus, at, voice, velocity, pan=0.0):
    j = round(at * RATE)
    n = min(len(voice), len(bus) - j)
    if n > 0:
        bus[j : j + n] += voice[:n, None] * velocity * np.sqrt([1 - pan, 1 + pan])


def envelope(t, attack, hold, decay):
    return -np.expm1(-t / attack) * np.exp(-np.maximum(0, t - hold) / decay)


def clouds(at, chord, swell):
    # A widening string chord, slightly detuned on each side.
    t = clock(4.7)
    for i, n in enumerate(chord):
        phase = tau * hz(n) * t
        for sign in [-1, 1]:
            p = phase * (1 + sign * 0.0018) + 0.29 * np.sin(tau * 0.49 * t + 0.92 * i)
            y = np.sin(p) + 0.29 * np.sin(2 * p + sign * 0.53) + 0.145 * np.sin(3 * p)
            gain = envelope(t, 0.46 + 0.042 * i, 1.55, 0.49) * (
                0.81 + 0.18 * np.sin(t * 4.8 + i)
            )
            note(keys, at + 0.012 * i, y * gain, swell * 0.048, sign * 0.74)


def mallet(at, n, level, pan, reverse=False):
    # Ring modulation introduces a thin, inharmonic glass overtone.
    t = clock(1.64)
    p = tau * hz(n) * t
    bell = np.sin(p + 1.37 * np.sin(2.02 * p) * np.exp(-12 * t)) + 0.21 * np.sin(
        2.987 * p
    )
    noise = rng.normal(size=len(t)) * 0.12 * np.exp(-108 * t)
    y = (bell + noise) * envelope(t, 0.0013, 0, 0.209)
    if reverse:
        y = y[::-1]
        at -= 1.64
    note(tape, at, y, level, pan)


def reed(at, n, length, pan, slide):
    t = clock(length + 0.59)
    vibrato = 0.108 * np.sin(tau * 5.14 * t) * np.minimum(1, t * 5)
    p = tau * hz(n) * (t + slide * 0.0031 * (np.exp(-24 * t) - 1)) + vibrato
    mask = envelope(t, 0.013, length, 0.072)
    y = (
        np.sin(p + 0.76 * np.sin(2 * p) * np.exp(-5 * t))
        + 0.144 * np.sin(2 * p)
        + 0.16 * np.sin(p * 1.003)
    )
    note(tape, at, y * mask, 0.132, pan)


def pluck(at, n, length, level):
    t = clock(length + 0.392)
    phase = tau * hz(n) * (t + 0.00183 * (1 - np.exp(-135 * t)))
    body = np.sin(phase + 0.36 * np.sin(phase) * np.exp(-6 * t))
    string = np.sin(2 * phase) + 0.38 * np.sin(3 * phase) + 0.29 * np.sin(5 * phase)
    y = (body + (0.21 + 0.21 * np.exp(-23 * t)) * string) * envelope(
        t, 0.004, length, 0.047
    )
    note(sub, at, y, level)


def kick(at, level):
    t = clock(0.59)
    phase = tau * (
        50.9 * t + 2.83 * (1 - np.exp(-46 * t)) + 0.32 * (1 - np.exp(-410 * t))
    )
    source = np.tanh(1.63 * np.sin(phase)) + 0.083 * rng.normal(size=len(t)) * np.exp(
        -220 * t
    )
    note(kit, at, source * envelope(t, 0.00077, 0.039, 0.095), level)
    pulses.append(at)


def clap(at, level):
    t = clock(0.39)
    s = rng.normal(size=len(t))
    tick = (
        s + 0.71 * np.roll(s, 1) - 0.78 * np.roll(s, 4) - 0.82 * np.roll(s, 8)
    ) * 0.14
    hand = np.sin(tau * (177 * t + 0.46 * (1 - np.exp(-42 * t)))) * envelope(
        t, 0.001, 0, 0.051
    )
    note(kit, at, (hand + 0.66 * np.sin(263 * t * tau) * np.exp(-37 * t)) * 0.56, level)
    for j, pan in enumerate((-0.26, 0.43, -0.1)):
        note(
            kit,
            at + j * 0.0095,
            np.roll(tick, 1200 * j)
            * envelope(t, 0.00075, 0.004, 0.028 if j < 2 else 0.064),
            level,
            pan,
        )


def hat(at, level, pan, duration=0.016):
    t = clock(duration * 7)
    s = rng.normal(size=len(t))
    metal = np.sin(t * 6751 * tau) * np.sin(t * 10628 * tau)
    y = 0.29 * (s - 1.5 * np.roll(s, 1) + 0.5 * np.roll(s, 2) + metal)
    note(kit, at, y * envelope(t, 0.00052, 0.003, duration), level, pan)


def current(at, root):
    # Rises through the last second of the old scene, then recedes
    # through the new one. The high and low voices move in opposition.
    t = clock(2.6)
    u = t / 2.6
    wind = rng.normal(size=len(t) + 160)
    wind = np.convolve(wind, np.hanning(97) / 5, mode="valid")[: len(t)]
    gain = np.sin(u * math.pi) ** 3
    for j in [-1, 1]:
        p = np.cumsum(tau * hz(root + 36 + j * 12 * (u - 0.5)) / RATE)
        y = 0.52 * np.sin(p + 0.35 * np.sin(p * 2)) + wind * 0.39
        note(keys, at - 1.3, y * gain, 0.055, j * 0.84)
    mallet(at, root + 48, 0.066, -0.26, True)


# Inversions let the upper parts move by small intervals while the
# bass walks through F sharp minor, A major and a suspended dominant.
harmony = [
    (30, (49, 57, 64, 68)),
    (30, (52, 57, 61, 68)),
    (38, (54, 57, 61, 64)),
    (38, (52, 57, 61, 66)),
    (33, (52, 59, 61, 68)),
    (33, (52, 57, 61, 71)),
    (28, (52, 59, 62, 66)),
    (37, (53, 59, 61, 68)),
]
theme = [
    (0, 73, 4),
    (6, 76, 2),
    (9, 80, 3),
    (14, 78, 5),
    (21, 73, 2),
    (24, 69, 3),
    (28, 68, 2),
    (31, 69, 4),
    (36, 73, 6),
    (44, 76, 3),
    (49, 73, 2),
    (52, 71, 3),
    (58, 68, 2),
    (61, 73, 2),
]
reveal = [4, 10, 16, 20, 24, 30, 36, 42, 48, 52, 56, 60]
for bar in range(32):
    at = 2 * bar
    root, chord = harmony[bar % 8 if bar < 30 else 0]
    drop = 12 <= bar < 17 or 24 <= bar < 29
    space = bar < 2 or 17 <= bar <= 19 or bar >= 30
    clouds(at, chord, 1 if space else 0.84 if not drop else 0.66)
    if at in reveal:
        current(at, root)
    rhythm = [0, 6, 11, 14] if not drop else [0, 3, 6, 8, 11, 13, 15]
    if bar == 31:
        rhythm = [0, 4]
    for j, k in enumerate(rhythm):
        n = chord[(j + bar) % 4] + 12 + (12 if j == 2 else 0)
        mallet(
            at + k * 0.125 + 0.014 * (k % 2),
            n,
            0.088 if space else 0.059,
            0.62 * math.sin(bar + 2 * j),
        )
    if not space or bar in [18, 19]:
        for tick, n, d in theme:
            if tick // 16 != bar % 4:
                continue
            if bar in [11, 16, 29] and tick % 16 > 10:
                continue
            reed(
                at + 0.125 * (tick % 16) + 0.009,
                n - (0 if drop or bar == 19 else 12),
                d * 0.112,
                0.19 * math.cos(tick * 1.26),
                0.41 if d > 3 else -0.21,
            )
    if space:
        if bar != 31:
            pluck(at, root, 0.72, 0.25)
        if bar in [1, 17, 30]:
            kick(at, 0.44)
        continue
    for k in [0, 4, 8, 12] if drop else [0, 7, 10] if bar % 2 == 0 else [0, 6, 11]:
        kick(at + 0.125 * k, 0.62 if k == 0 else 0.54)
    for k, shift, length in (
        [
            (0, 0, 0.17),
            (2, 0, 0.19),
            (6, 0, 0.15),
            (9, 12, 0.075),
            (10, 0, 0.17),
            (14, 7, 0.12),
        ]
        if drop
        else [
            (0, 0, 0.34),
            (5, 12, 0.102),
            (7, 0, 0.225),
            (10, 0, 0.22),
            (14, 7, 0.154),
        ]
    ):
        pluck(
            at + 0.125 * k + 0.008 * (k % 2),
            root + shift,
            length,
            0.323 if shift == 0 else 0.194,
        )
    for k in [4, 12]:
        clap(at + 0.125 * k + 0.016, 0.273)
    for k in range(16):
        if k % 4 == 2:
            hat(
                at + 0.125 * k, 0.109, 0.34 * (-1) ** (k // 4), 0.051 if drop else 0.028
            )
        elif k % 2 and (drop or (k + bar) % 3 == 0):
            hat(at + 0.125 * k + 0.016, 0.052, 0.51 * math.sin(bar + k))
    if bar in [11, 23, 29]:
        for j in range(6):
            clap(at + 1.5 + j * 0.078, 0.046 + 0.018 * j)

# Cross-channel dotted delays and early reflections. Duck the bass and
# harmony at attacks so the meter still hears individual kick transients.
for delay, gain in [
    (0.079, 0.073),
    (0.375, 0.29),
    (0.75, 0.15),
    (1.125, 0.094),
    (1.5, 0.064),
    (1.875, 0.038),
]:
    n = round(RATE * delay)
    keys[n:] += gain * tape[:-n, ::-1]
keys += tape
for time in pulses:
    start = round(RATE * time)
    gain = 1 - 0.61 * np.exp(-clock(0.39) * 11)
    keys[start : start + len(gain)] *= gain[:, None]
    sub[start : start + len(gain)] *= gain[:, None]
mix = keys + kit + sub
np.tanh(1.17 * mix, out=mix)
mix *= 0.65 / abs(mix).max()
mix[:144] *= np.linspace(0, 1, 144)[:, None]
mix[-RATE:] *= np.linspace(1, 0, RATE)[:, None]
hops = render_score("crossings", (mix * 32767).astype("<i2"))
print("Crossings, 64 seconds,", hops, "meter frames")

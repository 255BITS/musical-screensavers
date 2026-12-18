"""Afterimages. An original instrumental in F sharp minor, 26 bars at 120 bpm.

This is a new listening test. The recording and envelopes are never inputs
to the training runs. No samples or recordings are needed to recreate it.
"""

import math
from functools import cache

import numpy as np

from .soundtrack import RATE, render_score

TAU = math.tau
rng = np.random.default_rng(432620)
keys = np.zeros((52 * RATE, 2), np.float32)
leads = np.zeros_like(keys)
room = np.zeros_like(keys)
rhythm = np.zeros_like(keys)
low = np.zeros_like(keys)
accents = []


@cache
def clock(seconds):
    return np.arange(round(RATE * seconds)) / RATE


def phase(note, t):
    return TAU * 440 * 2 ** ((note - 69) / 12) * t


def shape(t, attack, length, release):
    return -np.expm1(-t / attack) * np.exp(-np.maximum(0, t - length) / release)


def note(bus, at, sound, level, pan=0, send=0):
    start = round(at * RATE)
    end = min(len(bus), start + len(sound))
    if start >= end:
        return
    voice = level * sound[: end - start]
    for i, balance in enumerate([1 - pan, 1 + pan]):
        lane = voice * math.sqrt(balance)
        bus[start:end, i] += lane
        if send:
            room[start:end, i] += lane * send


def tine(at, pitch, velocity, pan, bright=False):
    # A felt strike and a restrained, detuned pair of metal overtones.
    t = clock(2.45)
    w = phase(pitch, t)
    tap = np.exp(-t * 26)
    voice = np.sin(w + (0.54 + 0.46 * bright) * np.sin(2.002 * w) * np.exp(-t * 7))
    voice += 0.26 * np.sin(0.997 * w) + 0.17 * np.cos(2.008 * w) * np.exp(-t * 3.8)
    voice += (0.13 + 0.27 * bright) * np.sin(4.032 * w + 0.45) * np.exp(-t * 9)
    voice += 0.062 * tap * rng.normal(size=len(t))
    voice *= shape(t, 0.0025, 0.017, 0.42 if bright else 0.345)
    note(leads if bright else keys, at, voice, velocity, pan, 0.52 if bright else 0.32)


def veil(at, pitch, pan, length, power):
    t = clock(3.8)
    w = phase(pitch, t)
    lfo = np.sin(2.74 * t + 3 * pan)
    voice = np.sin(w + 0.53 * lfo) + 0.6 * np.sin(1.0023 * w)
    voice += (0.38 + 0.23 * lfo) * np.sin(1.998 * w + 0.16 * np.sin(12 * t))
    voice += 0.27 * np.sin(3.01 * w - 0.37 * lfo) + 0.16 * np.cos(5 * w) * np.exp(
        -t * 0.82
    )
    note(keys, at, voice * shape(t, 0.205, length, 0.35), power, pan, 0.57)


def lead(at, pitch, duration, power, pan):
    # A bowed glass tone. Slide up out of the attack, then open the fifth.
    t = clock(2.65)
    w = (
        phase(pitch, t)
        + 0.75 * np.exp(-t * 28)
        + 0.28 * np.sin(28 * t) * np.minimum(1, 3 * t)
    )
    voice = np.sin(w + 0.71 * np.sin(2 * w) * np.exp(-t * 5)) + 0.35 * np.sin(w * 1.003)
    voice += (0.08 + 0.12 * np.sin(t * 5)) * np.sin(w * 3.001 + 0.3)
    note(leads, at, voice * shape(t, 0.026, duration, 0.187), power, pan, 0.49)


def sub(at, pitch, length, power):
    t = clock(1.5)
    w = phase(pitch, t) + 0.48 * (1 - np.exp(-39 * t))
    growl = np.tanh(
        1.45 * np.sin(w)
        + 0.46 * np.sin(2 * w)
        + 0.31 * np.sin(3 * w + 0.62 * np.sin(w))
    )
    dry = 0.86 * np.sin(w) + 0.17 * np.sin(2 * w)
    mix = 0.18 + 0.4 * np.exp(-t * 4)
    note(low, at, (dry + mix * (growl - dry)) * shape(t, 0.013, length, 0.07), power)


def kick(at, power):
    t = clock(0.86)
    accents.append((at, power))
    body = np.sin(
        TAU * (49.3 * t + 3.11 * (1 - np.exp(-42 * t)) + 0.39 * (1 - np.exp(-338 * t)))
    )
    skin = 0.06 * rng.normal(size=len(t)) * np.exp(-221 * t)
    note(rhythm, at, (body + skin) * shape(t, 0.001, 0.035, 0.103), power)


def backbeat(at, power):
    t = clock(0.6)
    w = TAU * (192 * t + 1.22 * (1 - np.exp(-65 * t)))
    vapor = rng.normal(size=len(t))
    air = 0.48 * vapor + 0.35 * np.roll(vapor, 1) + 0.17 * np.roll(vapor, 2)
    drum = 0.56 * np.sin(w) * np.exp(-29 * t) + 0.27 * np.sin(1.43 * w) * np.exp(
        -33 * t
    )
    note(
        rhythm,
        at,
        (drum + air * np.exp(-16 * t)) * shape(t, 0.001, 0, 0.165),
        power,
        -0.07,
        0.23,
    )
    # A pair of hands, slightly late.
    for lag, pan in [(0.011, -0.29), (0.022, 0.43)]:
        note(
            rhythm,
            at + lag,
            air * shape(t, 0.0006, 0.003, 0.013),
            power * 0.39,
            pan,
            0.32,
        )


def sand(at, power, pan, tail=0.027):
    t = clock(0.49)
    noise = rng.normal(size=len(t))
    fizz = noise - 0.77 * np.roll(noise, 1)
    note(rhythm, at, fizz * shape(t, 0.0012, 0, tail), power, pan, 0.18)


def lift(end, pitch):
    t = clock(1.37)
    w = phase(pitch, t)
    smear = np.sin(w + 0.55 * np.sin(w * 3.016)) + 0.56 * np.sin(w * 2.008)
    env = shape(t, 0.013, 0, 0.266)
    note(leads, end - 1.37, (env * smear)[::-1], 0.083, -0.46, 0.74)
    foam = np.convolve(rng.normal(size=len(t)), np.ones(8) / 8, "same")
    note(keys, end - 1.37, (env * foam)[::-1], 0.23, 0.31, 0.57)


# The two-note pickup from the opening phrase returns on different
# instruments. Use a descending bass against it on the second pass.
CHANGES = {
    "f": (30, (54, 57, 61, 68, 73)),
    "d": (38, (50, 57, 61, 66, 76)),
    "a": (33, (52, 57, 61, 68, 71)),
    "e": (40, (52, 56, 62, 66, 71)),
    "b": (35, (54, 57, 62, 64, 73)),
    "c": (37, (52, 56, 59, 64, 73)),
    "g": (32, (52, 59, 62, 66, 71)),
}
bars = "fdae fdbc fdae bced daba fdeg ff".replace(" ", "")
# 26 bars. Four on the floor gives way to a broken half-time
# figure, then the same theme answers an octave down in the coda.
for j, chord in enumerate(bars):
    root, voicing = CHANGES[chord]
    at = 2 * j
    if j == 25:
        continue
    driven = 4 <= j < 8 or 12 <= j < 16 or 20 <= j < 24
    rolling = 8 <= j < 12
    for i, pitch in enumerate(voicing):
        pan = (-0.64, 0.45, -0.21, 0.71, -0.37)[i]
        start = at + 0.023 * i
        tine(start, pitch, 0.097 if i == 1 else 0.072, pan)
        veil(start, pitch, -pan, 1.47 if j != 24 else 2.31, 0.036 if driven else 0.053)
    if j in (0, 2, 8, 10, 16, 18, 24):
        sub(at, root, 1.09, 0.26)
    if j in (1, 3, 9, 11, 17, 19):
        sub(at + 0.012, root, 0.68, 0.27)
        sub(at + 1.25, root + 7, 0.27, 0.18)
    if j < 24:
        for k in range(8):
            pick = (2, 3, 4, 3, 1, 3, 2, 4)[k if j % 2 == 0 else 7 - k]
            if (j < 2 and k % 2 == 0) or (j >= 16 and j < 20 and k not in (1, 4, 7)):
                continue
            shift = 12 if (j + k) % 5 == 2 else 0
            power = (0.032 if k % 2 == 0 else 0.053) * (1.32 if j > 3 else 0.95)
            tine(
                at + 0.25 * k + 0.012 * (k % 2),
                voicing[pick] + shift,
                power,
                0.58 * math.sin(j + k * 2.04),
            )
    if driven:
        for k in range(4):
            if not (j in (7, 15, 23) and k == 3):
                kick(at + k / 2, 0.63 if not k else 0.537)
            if k % 2:
                backbeat(at + k / 2 + 0.005, 0.249)
            if j > 4 or k > 0:
                sand(at + k / 2 + 0.259, 0.054, 0.47, 0.056)
                sand(at + k / 2 + 0.383, 0.025, -0.56)
                sand(at + k / 2 + 0.135, 0.018, 0.07)
            sub(
                at + k / 2 + 0.133, root + (12 if k == 3 and j % 2 else 0), 0.217, 0.295
            )
        if j in (6, 12, 14, 20, 22):
            kick(at + 1.746, 0.37)
    if rolling:
        for u, power in [(0, 0.58), (0.764, 0.36), (1.624, 0.42)]:
            kick(at + u, power)
        backbeat(at + 1.014, 0.282)
        for i in (1, 3, 4, 5, 6, 7, 9, 12, 13, 14, 15):
            sand(at + i * 0.125, 0.047 if i % 4 == 2 else 0.025, 0.38 * math.cos(i))
    if j in (3, 7, 11, 19):
        for k in range(5):
            sand(at + 1.347 + 0.125 * k, 0.028 + 0.01 * k, 0.3 - k * 0.14)
    if j in (1, 3, 7, 11, 15, 19, 23):
        lift(at + 2, voicing[2] + 12)

# Sung length, pitch and attack position are independent of the
# arrangement above. Leave rests around the transition downbeats.
themes = (
    (
        (0.25, 73, 0.40),
        (1, 76, 0.45),
        (1.77, 80, 0.14),
        (2.02, 78, 0.83),
        (3.22, 73, 0.26),
    ),
    (
        (0.01, 76, 0.66),
        (0.86, 73, 0.33),
        (1.37, 71, 0.24),
        (2.04, 68, 0.51),
        (3.01, 71, 0.39),
        (3.55, 73, 0.26),
    ),
    (
        (0.14, 78, 0.19),
        (0.5, 80, 0.39),
        (1.25, 81, 0.48),
        (2.02, 78, 0.72),
        (3.25, 76, 0.51),
    ),
    (
        (0.26, 73, 0.3),
        (0.76, 71, 0.33),
        (1.46, 69, 0.19),
        (2.0, 68, 0.77),
        (3.25, 64, 0.22),
    ),
    (
        (0.05, 66, 0.75),
        (1.01, 73, 0.23),
        (1.52, 76, 0.3),
        (2.27, 78, 0.32),
        (2.754, 76, 0.26),
        (3.51, 73, 0.3),
    ),
    (
        (0.01, 76, 0.36),
        (0.75, 73, 0.39),
        (1.29, 69, 0.26),
        (2.02, 71, 0.76),
        (3.18, 68, 0.43),
    ),
    (
        (0.25, 73, 0.37),
        (1.0, 76, 0.34),
        (1.52, 80, 0.32),
        (2.02, 83, 0.61),
        (3.25, 80, 0.34),
    ),
    (
        (0.03, 80, 0.32),
        (0.78, 76, 0.21),
        (1.25, 71, 0.21),
        (2.04, 69, 0.65),
        (3.24, 66, 0.61),
    ),
    ((0.35, 78, 0.6), (1.37, 81, 0.55), (2.53, 80, 0.74)),
    ((0.01, 76, 0.67), (1.49, 73, 0.33), (2.27, 69, 0.81), (3.46, 68, 0.33)),
    (
        (0.1, 66, 0.33),
        (0.73, 73, 0.38),
        (1.29, 76, 0.4),
        (2.0, 78, 0.5),
        (2.73, 80, 0.36),
        (3.22, 81, 0.42),
    ),
    (
        (0.26, 80, 0.21),
        (0.75, 76, 0.32),
        (1.51, 73, 0.31),
        (2.01, 71, 0.83),
        (3.25, 68, 0.44),
    ),
    ((0.01, 66, 1.21), (0.52, 73, 0.48), (1.24, 78, 0.75)),
)
for j, theme in enumerate(themes):
    for i, (u, p, length) in enumerate(theme):
        t = j * 4 + u
        pan = 0.13 * math.sin(i * 1.77 + j)
        tine(t, p, 0.127, pan, True)
        if length >= 0.29:
            lead(t + 0.021, p - 12 if j in (0, 1, 8, 9) else p, length, 0.091, -pan)

# A stereo, decorrelated tail plus three quieter dotted eighth taps.
delay = np.zeros_like(room)
for i, gain in enumerate([0.193, 0.104, 0.068], 1):
    n = round(0.375 * RATE * i)
    delay[n:] += leads[:-n, :: 1 if i % 2 == 0 else -1] * gain
for k in range(2):
    t = clock(2.58)
    tail = rng.normal(size=len(t)) * shape(t, 0.031, 0, 0.373)
    tail = np.convolve(tail, np.ones(10) / 10, "same")
    tail *= 0.358 / np.linalg.norm(tail)
    size = 1 << (len(t) + len(room) - 1).bit_length()
    wet = np.fft.irfft(np.fft.rfft(tail, size) * np.fft.rfft(room[:, k], size), size)
    delay[:, k] += wet[: len(room)]

# Tuck the sustained voices below each kick. The tiny lead time keeps
# the gain curve continuous, including the returns from half time.
breath = np.ones((len(room), 1), np.float32)
for at, power in accents:
    idx = round((at - 0.009) * RATE)
    t = clock(0.422)
    breath[idx : idx + len(t), 0] *= 1 - power * 0.911 * shape(t, 0.003, 0.045, 0.107)
mix = rhythm + breath * (keys + 0.82 * leads + delay) + breath**2 * low
out = np.tanh(1.29 * mix)
# Keep the drop in reserve during the two weightless passages. The
# swells lead into the beat and have no discontinuous gain steps.
curve = np.interp(
    clock(52),
    [0, 0.38, 5.2, 7, 8, 15.5, 16.25, 22.5, 24, 31.5, 32.5, 37, 39.8, 47.5, 49, 52],
    [
        0.54,
        0.74,
        0.76,
        0.81,
        1,
        0.99,
        0.91,
        0.89,
        1,
        1,
        0.68,
        0.69,
        1,
        0.99,
        0.83,
        0.79,
    ],
)
out *= curve[:, None]
out *= 0.658 / np.abs(out).max()
out[-RATE * 2 :] *= np.sin(np.linspace(math.pi / 2, 0, 2 * RATE))[:, None] ** 2
frames = render_score("afterimages", np.rint(out * 32767).astype("<i2"))
print(f"Afterimages, {len(out) / RATE:.1f} seconds, {frames} analysis frames")

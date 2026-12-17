"""Electric Reef. A stereo score synthesized after the PGN3 training run."""

import math

import numpy as np

from .soundtrack import RATE, render_score

TAU = math.tau
rng = np.random.default_rng(726153)
room = np.zeros((64 * RATE, 2), dtype=np.float32)
bass = np.zeros_like(room)
kit = np.zeros_like(room)
echo = np.zeros_like(room)
hits = []


def seconds(duration):
    return np.arange(round(duration * RATE)) / RATE


def osc(note, t):
    return TAU * 440 * 2 ** ((note - 69) / 12) * t


def env(t, rise, hold, fall):
    return -np.expm1(-t / rise) * np.exp(-np.maximum(0, t - hold) / fall)


def play(bus, at, voice, velocity, pan=0):
    j = round(at * RATE)
    size = min(len(bus) - j, len(voice))
    if size > 0:
        bus[j : j + size] += voice[:size, None] * velocity * np.sqrt([1 - pan, 1 + pan])


def pearl(at, note, power, pan):
    t = seconds(2.54)
    p = osc(note, t) + 0.33 * np.exp(-21 * t)
    index = 1.5 * np.exp(-11 * t)
    voice = np.sin(p + index * np.sin(2.013 * p))
    voice += 0.46 * np.sin(1.995 * p + index * np.sin(0.508 * p)) + 0.18 * np.sin(
        3.053 * p
    )
    play(echo, at, voice * env(t, 0.002, 0.026, 0.324), power, pan)


def swell(at, note, pan):
    t = seconds(4.05)
    p = osc(note, t)
    wobble = 0.68 * np.sin(TAU * t * 0.43 + pan)
    voice = (
        np.sin(p + wobble) + 0.49 * np.sin(2 * p) + 0.41 * np.sin(0.994 * p - wobble)
    )
    voice += 0.26 * np.sin(3.012 * p + 0.71 * np.sin(p * 0.99))
    play(room, at, voice * env(t, 0.471, 1.53, 0.77), 0.038, pan)


def stinger(at, note, length, pan):
    t = seconds(length + 1.13)
    p = osc(note, t) + 0.37 * np.exp(-31 * t) + 0.094 * np.sin(31 * t)
    mod = (1.6 * np.exp(-6.1 * t) + 0.29) * np.sin(1.002 * p)
    carrier = (
        np.sin(p + mod) + 0.31 * np.sin(0.992 * p - mod) + 0.23 * np.sin(1.995 * p)
    )
    play(echo, at, carrier * env(t, 0.011, length, 0.164), 0.094, pan)


def pluck(at, note, duration, power):
    t = seconds(duration + 0.41)
    p = osc(note, t) + 0.71 * -np.expm1(-71 * t)
    color = np.sin(2 * p + 0.48 * np.sin(3 * p)) + 0.37 * np.sin(5 * p)
    voice = np.sin(p) + color * (0.18 + 0.42 * np.exp(-14 * t)) + 0.11 * np.sin(3 * p)
    play(
        bass, at, np.tanh(1.31 * voice) * env(t, 0.003, duration, 0.052), 0.327 * power
    )


def kick(at, power=1):
    hits.append(at)
    t = seconds(0.61)
    p = TAU * (48.99 * t + 3.81 * -np.expm1(-33 * t) + 0.65 * -np.expm1(-197 * t))
    thump = np.tanh(1.78 * np.sin(p)) + 0.24 * rng.normal(size=len(t)) * np.exp(
        -317 * t
    )
    play(kit, at, thump * env(t, 0.0008, 0.021, 0.103), 0.624 * power)


def snare(at, power=1):
    t = seconds(0.352)
    burst = (
        np.exp(-t * 19)
        + 0.4 * np.exp(-abs(t - 0.019) * 116)
        + 0.45 * np.exp(-abs(t - 0.031) * 93)
    )
    noise = rng.normal(size=len(t) + 8)
    shell = np.sin(TAU * (184 * t + 0.41 * -np.expm1(-77 * t))) * np.exp(-34 * t)
    voice = np.convolve(noise, np.ones(3) / 3, mode="valid")[3:-3]
    voice -= np.convolve(noise, np.ones(9) / 9, mode="valid")
    play(kit, at, voice * burst + 0.87 * shell, 0.242 * power)
    play(kit, at + 0.017, voice * burst, 0.143 * power, 0.48)


def shaker(at, power, side, length=0.037):
    t = seconds(0.31)
    sand = np.diff(rng.normal(size=len(t) + 2), 2) * 0.26
    sand += 0.36 * np.sin(TAU * 6288 * t) * np.sin(TAU * 2571 * t)
    play(kit, at, sand * env(t, 0.002, 0.002, length), 0.067 * power, side)


def dive(end):
    t = seconds(1.83)
    white = np.diff(rng.normal(size=len(t) + 1))
    wash = white * (t / 1.83) ** 3 * np.minimum(1, (1.83 - t) * 67)
    play(echo, end - 1.83, wash, 0.044, -0.36)
    t = seconds(0.86)
    pitch = TAU * (112 * t + 294 * -np.expm1(-2.1 * t))
    play(echo, end - 0.4, np.sin(pitch) * np.sin(PI * t / 0.86) ** 2, 0.047, 0.49)


PI = math.pi
# Minor ninths over a syncopated bass, a twelve-bar climb, a half-bar
# of air, then four-on-the-floor with the melody an octave higher.
chords = (
    (28, [55, 59, 62, 66]),
    (33, [54, 59, 61, 64]),
    (24, [55, 59, 62, 64]),
    (26, [54, 57, 60, 64]),
)
answer = (
    (0, 76, 0.27),
    (3, 79, 0.14),
    (6, 83, 0.24),
    (10, 78, 0.42),
    (15, 76, 0.12),
    (18, 73, 0.41),
    (22, 71, 0.26),
    (27, 76, 0.33),
    (32, 79, 0.3),
    (35, 83, 0.13),
    (38, 86, 0.14),
    (40, 88, 0.61),
    (47, 86, 0.13),
    (51, 81, 0.23),
    (55, 78, 0.18),
    (58, 74, 0.35),
)
for bar in range(32):
    at = 2 * bar
    root, notes = chords[bar % 4 if bar < 31 else 0]
    drop = 12 <= bar < 20 or 24 <= bar < 30
    sparse = bar < 4 or bar in [11, 20, 21, 30, 31]
    for j, note in enumerate(notes):
        swell(at + j * 0.019, note, 0.69 * math.sin(j * 4.3 + bar * 0.63))
    for j, k in enumerate([0, 3, 6, 10, 14] if bar < 31 else [0, 3, 6]):
        note = notes[(j + [0, 3, 1, 2][bar % 4]) % 4] + (24 if j == 3 else 12)
        pearl(
            at + k * 0.125 + 0.014 * (k % 2),
            note,
            0.06 if drop else 0.094,
            0.63 * math.cos(j * 2.41 + bar),
        )
    if 4 <= bar < 31:
        for step, note, length in answer:
            if step // 16 != bar % 4 or (bar == 11 and step >= 54):
                continue
            stinger(
                at + (step % 16) * 0.125,
                note if drop else note - 12,
                length,
                0.31 * math.sin(0.27 * step),
            )
    if bar >= 2:
        rhythm = (
            [(0, 0, 0.74)]
            if sparse
            else [
                (0, 0, 0.27),
                (3, 12, 0.104),
                (6, 0, 0.213),
                (9, 7, 0.21),
                (12, 0, 0.19),
                (14, 10, 0.119),
            ]
        )
        for step, shift, duration in rhythm:
            pluck(at + step * 0.125, root + shift, duration, 0.94 if not step else 0.81)
    if not sparse:
        for step in [0, 4, 8, 12] if drop else [0, 6, 10]:
            kick(at + step * 0.125, 0.95 if step == 0 else 0.84)
        for step in [4, 12]:
            snare(at + step * 0.125 + 0.012, 0.91)
        for j in range(16):
            if j % 4 == 2 or (drop and j % 2):
                shaker(
                    at + j * 0.125 + 0.017 * (j % 2),
                    1 if j % 4 == 2 else 0.36,
                    0.58 * math.cos(3 * j),
                    0.079 if j == 14 else 0.027,
                )
        if bar % 4 == 3:
            for i in range(4):
                snare(at + 1.75 + 0.0625 * i, 0.24 + i * 0.099)
    elif bar in [2, 3, 11, 20, 30]:
        kick(at, 0.71)
        shaker(at + 0.761, 0.73, -0.56, 0.095)
    if bar in (3, 11, 23, 29):
        dive(at + 2)

pearl(62.25, 83, 0.109, -0.44)
pearl(62.51, 88, 0.081, 0.37)
for delay, level in [(0.375, 0.31), (0.75, 0.174), (1.125, 0.089), (1.5, 0.046)]:
    size = round(RATE * delay)
    room[size:] += echo[:-size, ::-1] * level
room += echo
for at in hits:
    i = round(at * RATE)
    gain = 1 - 0.54 * np.exp(-seconds(0.36) * 12.89)
    room[i : i + len(gain)] *= gain[:, None]
    bass[i : i + len(gain)] *= gain[:, None]
mix = room + bass + kit
np.tanh(1.31 * mix, out=mix)
mix *= 0.664 / abs(mix).max()
mix[-RATE:] *= np.linspace(1, 0, RATE)[:, None]
hops = render_score("electric-reef", (32767 * mix).astype("<i2"))
print("Electric Reef, 64 seconds,", hops, "meter frames")

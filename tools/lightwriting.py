"""Lightwriting. An original three-part miniature in D minor at 96 bpm.

The first five notes return in each movement. A brushed samba gives way to
broken sixteenths, then to a carol in triplets. All voices are synthesized.
The player hears this music for the first time during playback.
"""

import math
from functools import cache

import numpy as np

from .soundtrack import RATE, render_score

beat = 60 / 96
bar = 4 * beat
mix = np.zeros((RATE * 60, 2), dtype=np.float32)
air = np.zeros_like(mix)
echo = np.zeros_like(mix)
band = np.zeros_like(mix)
duck = np.ones(len(mix), dtype=np.float32)
rng = np.random.default_rng(15019)


@cache
def clock(length):
    return np.arange(round(RATE * length)) / RATE


def phase(pitch, t):
    return t * math.tau * 440 * 2 ** ((pitch - 69) / 12)


def shape(t, attack, hold, release):
    return -np.expm1(-t / attack) * np.exp(-np.maximum(0, t - hold) / release)


def place(at, sound, volume, pan=0, space=0, repeat=0, dry=False):
    first = round(at * RATE)
    end = min(len(mix), first + len(sound))
    if first >= end:
        return
    voice = sound[: end - first] * volume
    for ch, gain in enumerate((1 - pan, 1 + pan)):
        lane = voice * math.sqrt(gain)
        (mix if dry else band)[first:end, ch] += lane
        if space:
            air[first:end, ch] += space * lane
        if repeat:
            echo[first:end, ch] += repeat * lane


def keys(at, pitch, strength, pan, hold=0.17):
    # A tine blooms into the strike and the pickup slowly loses its bite.
    t = clock(2.25)
    w = phase(pitch, t)
    a = np.exp(-t * 6.5)
    tone = np.sin(w + (0.22 + 0.92 * a) * np.sin(w * 2.001))
    tone += 0.46 * np.sin(1.002 * w) + 0.18 * np.sin(2.003 * w) * np.exp(-2 * t)
    tone += 0.08 * np.sin(6.05 * w) * a + 0.04 * rng.normal(size=len(t)) * a**4
    place(at, tone * shape(t, 0.004, hold, 0.31), strength, pan, 0.47)


def mallet(at, pitch, length, verse, strength, pan):
    t = clock(2.95)
    w = phase(pitch, t)
    if verse == 0:
        # Wood and glass in unison.
        tone = np.sin(w + 0.61 * np.sin(2.78 * w) * np.exp(-23 * t))
        tone += 0.38 * np.sin(1.996 * w) * np.exp(-6 * t)
        tone += 0.23 * np.cos(4.01 * w) * np.exp(-12 * t)
        tone *= shape(t, 0.0022, 0.025, length * 0.39 + 0.12)
    elif verse == 1:
        # A syncopated, sliding answer to the same five notes.
        bend = 1.3 * np.expm1(-40 * t) + 0.09 * np.sin(t * 29)
        tone = np.sin(w + bend + 1.15 * np.sin(w * 2.001) * np.exp(-6 * t))
        tone += 0.54 * np.sin(w * 0.501 + 0.5 * bend)
        tone += 0.31 * np.sin(w * 0.998 + bend + np.cos(8 * t))
        tone *= shape(t, 0.009, length * 0.64, 0.12)
    else:
        tone = np.sin(w) + 0.32 * np.sin(w * 1.0025)
        tone += 0.42 * np.cos(w * 2.015) * np.exp(-3 * t)
        tone += 0.22 * np.sin(w * 4.13) * np.exp(-5 * t)
        tone += 0.13 * np.sin(w * 5.39) * np.exp(-14 * t)
        tone *= shape(t, 0.0025, 0.026, length * 0.32 + 0.28)
    place(at, tone, strength, pan, 0.67, (0.62, 0.85, 0.39)[verse])


def strings(at, pitch, pan, strength):
    t = clock(4.8)
    w = phase(pitch, t)
    motion = 0.23 * np.cos(4 * t + pan * 3.1) + 0.076 * np.sin(t * 29.3)
    tone = np.sin(w + motion) + 0.64 * np.sin(0.997 * w - motion)
    tone += 0.48 * np.sin(2.002 * w + 2 * motion) + 0.29 * np.sin(3.002 * w + motion)
    tone += 0.19 * np.cos(4.008 * w - 3 * motion)
    place(at, tone * shape(t, 0.41, 1.93, 0.56), strength, pan, 0.75)


def bass(at, pitch, length, level, drive):
    t = clock(2.4)
    w = phase(pitch, t)
    v = np.sin(w + (0.21 + 0.58 * drive) * np.sin(w) * np.exp(-3.5 * t))
    v += 0.39 * np.sin(w * 2.001) * np.exp(-1.5 * t)
    v += 0.16 * np.sin(w * 3.003) * np.exp(-3 * t)
    v *= shape(t, 0.006, length, 0.087)
    place(at, v, level)


def kick(at, gain):
    t = clock(0.64)
    w = math.tau * (48 * t + 2.4 * -np.expm1(-t * 39) + 0.63 * -np.expm1(-t * 270))
    body = np.tanh(1.31 * np.sin(w)) + 0.13 * rng.normal(size=len(t)) * np.exp(-250 * t)
    place(at, body * shape(t, 0.0008, 0.02, 0.101), gain, dry=True)
    first = round(at * RATE)
    part = duck[first : first + len(t)]
    part *= 1 - gain * 0.85 * shape(t[: len(part)], 0.0028, 0.02, 0.106)


def metal(at, gain, pan, length=0.038):
    t = clock(0.63)
    grains = np.diff(rng.normal(size=len(t) + 1)) * 0.34
    grains += np.sin(36210 * t) * np.cos(14291 * t) * 0.4
    place(at, grains * shape(t, 0.0014, 0.009, length), gain, pan, 0.17, dry=True)


def rim(at, gain, snap):
    t = clock(0.46)
    body = np.sin(2 * math.pi * (181 * t + 0.86 * -np.expm1(-36 * t)))
    wood = np.sin(9131 * t) + 0.28 * np.cos(13346 * t)
    wire = np.diff(rng.normal(size=len(t) + 1))
    tone = (0.69 * wood + 0.24 * body) * np.exp(-58 * t)
    tone += (0.46 * body + 0.23 * wire) * snap * np.exp(-14 * t)
    place(at, tone * shape(t, 0.00075, 0.12, 0.05), gain, 0.14, 0.32, dry=True)


# Bass, four upper voices and melodic entries at positions in beats.
verse_a = [
    (38, (53, 60, 64, 69), [(0, 77), (0.75, 76), (1.5, 69), (2.5, 72), (3, 74)]),
    (34, (53, 57, 62, 65), [(0.5, 69), (1.5, 72), (2.75, 70), (3.5, 65)]),
    (31, (53, 58, 62, 69), [(0.5, 67), (1.25, 69), (1.75, 70), (3.25, 74)]),
    (33, (52, 55, 61, 70), [(0.5, 73), (1.5, 76), (2, 70), (3, 69)]),
    (29, (52, 57, 60, 67), [(0, 77), (0.75, 76), (1.5, 69), (2.5, 72), (3, 79)]),
    (28, (50, 55, 58, 65), [(0.5, 77), (2.5, 74), (3.25, 70)]),
    (31, (53, 58, 62, 69), [(0, 69), (0.75, 67), (1.5, 62), (2.5, 65), (3, 70)]),
    (33, (52, 55, 61, 69), [(0.5, 69), (1, 70), (1.5, 73), (2.25, 76), (3.5, 81)]),
]
verse_b = [
    (38, (53, 60, 64, 69), [(0, 77), (0.75, 76), (1.5, 69), (2.5, 72), (3, 74)]),
    (31, (53, 59, 64, 69), [(0.5, 71), (1.75, 74), (2.5, 76), (3.5, 79)]),
    (34, (53, 57, 62, 64), [(0, 81), (1.5, 77), (2.25, 76), (3, 74)]),
    (36, (52, 55, 62, 67), [(0.5, 72), (1.25, 74), (1.75, 67), (2.5, 76), (3.5, 79)]),
    (38, (53, 60, 64, 69), [(0, 81), (0.75, 76), (1.5, 72), (2.5, 74), (3, 77)]),
    (28, (50, 56, 59, 65), [(0.75, 76), (1.5, 71), (2.5, 68), (3, 65), (3.5, 64)]),
    (29, (52, 57, 60, 67), [(0, 69), (1, 72), (1.5, 76), (2.75, 79), (3.5, 81)]),
    (33, (52, 55, 61, 70), [(0.5, 82), (1.25, 81), (1.75, 76), (2.5, 73)]),
]
verse_c = [
    (34, (53, 57, 62, 69), [(0, 77), (2 / 3, 76), (5 / 3, 69), (7 / 3, 72), (3, 74)]),
    (36, (52, 55, 62, 67), [(2 / 3, 76), (1, 79), (2, 84)]),
    (38, (53, 57, 60, 64), [(1 / 3, 81), (1, 77), (2, 76), (8 / 3, 74), (3, 69)]),
    (30, (50, 57, 60, 66), [(0, 72), (2, 74), (8 / 3, 72), (10 / 3, 69)]),
    (31, (53, 58, 62, 69), [(0, 70), (2 / 3, 74), (1, 77), (2, 81), (3, 77)]),
    (36, (52, 58, 62, 67), [(0, 76), (1, 74), (5 / 3, 70), (2, 72), (3, 79)]),
    (29, (52, 57, 60, 67), [(0, 77), (2 / 3, 76), (5 / 3, 69), (7 / 3, 72), (3, 74)]),
    (29, (53, 57, 62, 67), [(0, 77), (1 / 3, 81), (2 / 3, 84)]),
]

for n, (root, voices, melody) in enumerate(verse_a + verse_b + verse_c):
    verse, line = divmod(n, 8)
    start = bar * n
    for k, (pos, pitch) in enumerate(melody):
        length = (melody[k + 1][0] if k + 1 < len(melody) else 4) - pos
        weight = (0.19, 0.19, 0.142)[verse] * (1.09 if pos % 1 == 0 else 0.89)
        mallet(
            start + pos * beat,
            pitch,
            length * beat,
            verse,
            weight,
            0.2 * math.sin(n + 2 * pos),
        )
    # The first two bars let the mallets introduce the theme.
    if verse == 2 or line in (2, 4, 6, 7):
        for k, pitch in enumerate(voices):
            strings(start, pitch, (k - 1.5) * 0.53, (0.032, 0.046, 0.061)[verse])
    if verse == 0:
        for pos in [0, 1.5, 3] if line % 2 == 0 else [0.5, 2, 3.5]:
            for k, pitch in enumerate(voices):
                keys(start + beat * pos + k * 0.012, pitch, 0.062, -0.58 + k * 0.31)
        for pos, pitch, length in (
            (0, root, 0.7),
            (1.75, root + 7, 0.47),
            (3.5, root, 0.17),
        ):
            bass(start + pos * beat, pitch, length, 0.292, 0.15)
        kick(start, 0.389)
        kick(start + 1.75 * beat, 0.27)
        if n > 0:
            rim(start + 1.475 * beat, 0.19, 0.24)
            rim(start + 3 * beat, 0.138, 0.47)
            for k in range(8):
                metal(
                    start + (k + 0.058 * (k % 2)) * beat / 2,
                    0.041 + 0.042 * (k % 2),
                    -0.42,
                )
    elif verse == 1:
        for k, pos in enumerate([0, 0.75, 1.5, 2.5, 3.25]):
            if line == 7 and pos >= 2.5:
                break
            # The bass plays into the gaps between kicks.
            pitch = root + [0, 12, 0, 7, 12][k]
            bass(start + pos * beat, pitch, 0.346, 0.35 if k % 2 == 0 else 0.244, 1)
            for j in range(2):
                keys(
                    start + pos * beat + 0.008 * j,
                    voices[(k + j + line) % 4],
                    0.092,
                    0.54 - j,
                    0.057,
                )
        if line == 7:
            kicks = [0, 0.75, 1.5]
        elif line % 2:
            kicks = [0, 0.75, 1.75, 2.5, 3.75]
        else:
            kicks = [0, 1.5, 2.25, 2.75]
        for pos in kicks:
            kick(start + pos * beat, 0.612 if pos == 0 else 0.522)
        for k in range(16 if line != 7 else 10):
            at = start + (k + 0.068 * (k % 2)) * beat / 4
            if k in (4, 12, 7, 15):
                rim(at, 0.32 if k % 4 == 0 else 0.092, 1)
            wide = k in (6, 14)
            metal(
                at,
                [0.053, 0.032, 0.114, 0.046][k % 4],
                0.42 if k % 2 else -0.34,
                0.14 if wide else 0.024,
            )
    else:
        # Triplet arpeggios with a bell on the far side of the room.
        bass(start, root, 1.28, 0.24, 0)
        if line < 7:
            kick(start, 0.327)
            kick(start + 2 * beat, 0.217)
        for i, index in enumerate((0, 1, 2, 3, 2, 1, 0, 1, 3, 2, 1, 0)):
            if line == 7 and i > 3:
                break
            at = start + (i / 3 * beat if line < 7 else i * 0.04)
            keys(at, voices[index], 0.082, 0.71 * math.sin(i * 0.47 + line), 0.34)
            if i in (5, 10):
                mallet(at, voices[index] + 24, 0.28, 2, 0.043, -0.76)
        if line in (2, 3, 4, 5, 6):
            for i in (0, 2, 3, 5, 6, 8, 9, 11):
                metal(start + i / 3 * beat, 0.055 if i % 3 == 0 else 0.029, 0.64, 0.081)


# Five anticipations. A reverse breath of filtered noise meets the last
# sixteenth before a change and falls away on the first note.
for edge, level in ((10, 0.041), (20, 0.093), (30, 0.069), (40, 0.073), (55, 0.039)):
    t = clock(1.3)
    noise = rng.normal(size=len(t))
    colour = np.convolve(noise, np.hanning(17) / 3, "same") - np.convolve(
        noise, np.hanning(63) / 11, "same"
    )
    place(
        edge - 1.25,
        colour * (t / 1.25) ** 2 * shape(t, 0.1, 1.226, 0.01),
        level,
        -0.35,
        0.71,
    )


# Independent early reflections, then successively longer stereo delays.
mix += band * duck[:, None]
for k in range(1, 5):
    dt = round(k * 0.75 * beat * RATE)
    mix[dt:] += echo[:-dt, :: (-1 if k % 2 else 1)] * (0.37**k)
for delay, strength in (
    (0.029, 0.42),
    (0.043, 0.4),
    (0.079, 0.44),
    (0.157, 0.43),
    (0.229, 0.42),
    (0.383, 0.39),
):
    dt = round(delay * RATE)
    air[dt:] += strength * air[:-dt, ::-1]
mix += 0.284 * air
# Keep headroom for the downbeats and give each cadence a breath.
gain = np.interp(
    clock(60),
    [0, 2, 5, 10, 17, 19.2, 20, 27, 29.4, 30, 36, 39.4, 40.2, 44, 50, 55, 57.4, 60],
    [
        0.82,
        0.95,
        0.92,
        1,
        1,
        0.59,
        1,
        0.96,
        0.77,
        1,
        1,
        0.61,
        0.88,
        0.97,
        0.96,
        1,
        0.89,
        0.76,
    ],
)
out = np.tanh(0.965 * mix) * gain[:, None]
out *= 0.651 / np.max(np.abs(out))
out[:480] *= np.linspace(0, 1, 480)[:, None]
out[-2 * RATE :] *= np.cos(np.linspace(0, math.pi / 2, 2 * RATE))[:, None] ** 2
frames = render_score("lightwriting", np.rint(32767 * out).astype("<i2"))
print(f"Lightwriting, {len(out) / RATE:.1f} seconds, {frames} analysis frames")

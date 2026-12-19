"""Overtones. A call and response at 96 bpm, in six four-bar phrases.

The drum, bow and brush networks hear the backing track. Their travelling
waves play a second set of tuned strings in stereo. A final, independent
meter pass on the whole recording is what the audience actually sees.
"""

import json
import math
import subprocess
from functools import cache

import numpy as np

from .soundtrack import RATE, render_score

BEAT = 60 / 96
BAR = 4 * BEAT
N = 60 * RATE
TAU = math.tau
rng = np.random.default_rng(921857)
bass = np.zeros((N, 2), np.float32)
kit = np.zeros_like(bass)
song = np.zeros_like(bass)
room = np.zeros_like(bass)
duck = np.ones(N, np.float32)

# Each voicing keeps one note from its neighbour. Root, fifth or third,
# then a three-note upper extension for the glass and bow.
CHORDS = {
    "d": (38, 45, 60, 65, 76),
    "b": (34, 41, 57, 62, 72),
    "g": (31, 38, 58, 65, 69),
    "a": (33, 40, 55, 61, 70),
    "f": (29, 36, 57, 67, 72),
    "c": (36, 43, 58, 64, 74),
    "e": (40, 47, 59, 65, 74),
    "s": (33, 40, 58, 62, 76),
}
PHRASES = ("dbfc", "gdbs", "bcgd", "dfga", "bgcs", "gadd")
# An opening fifth, then a six-note answer. Reversals leave space for
# the bright note on the far side of each transition.
CALL = ((0, 74, 2.8), (3, 81, 1.5), (6, 79, 2.4), (10, 76, 1.6), (12, 72, 2.9))
ANSWER = (
    (1, 69, 2.3),
    (4, 72, 1.4),
    (7, 74, 2),
    (9, 77, 1.3),
    (11, 76, 1.6),
    (14, 72, 1.5),
)


@cache
def seconds(length):
    return np.arange(round(length * RATE), dtype=np.float64) / RATE


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def envelope(t, attack, end):
    return (-np.expm1(-t / attack)) * np.minimum(1, np.maximum(0, (t[-1] - t) / end))


def put(bus, at, mono, gain, pan=0, send=0):
    i = round(at * RATE)
    k = min(len(mono), N - i)
    if k <= 0:
        return
    angle = (1 + pan) * math.pi / 4
    mixed = mono[:k, None] * gain * np.array([math.cos(angle), math.sin(angle)])
    bus[i : i + k] += mixed
    if send:
        room[i : i + k] += send * mixed


def noise(t, width):
    # Difference of two nearby averages for a band-limited tap.
    x = rng.normal(size=len(t) + width)
    y = np.cumsum(x)
    return (y[width:] - y[:-width]) / math.sqrt(width)


def drum(at, level):
    t = seconds(0.56)
    phase = TAU * (48 * t + 0.93 * (-np.expm1(-t * 76)) + 2.2 * (-np.expm1(-t * 18)))
    body = np.sin(phase) * np.exp(-t * 10)
    head = np.exp(-t * 200) * noise(t, 5)
    put(kit, at, (body + 0.135 * head) * envelope(t, 0.0008, 0.02), 0.72 * level)
    i = round(at * RATE)
    k = min(len(t), N - i)
    duck[i : i + k] *= 1 - 0.37 * level * np.exp(-8 * t[:k])


def brush(at, level, open_hat, side):
    t = seconds(0.49 if open_hat else 0.118)
    air = rng.normal(size=len(t) + 8)
    air = air[8:] - 0.75 * air[7:-1] - 0.25 * air[:-8]
    alloy = sum(np.sin(f * TAU * t) for f in (6067, 7371, 7828, 8431, 9981)) / 5
    snap = (
        (0.53 * air + alloy)
        * envelope(t, 0.0018, 0.016)
        * np.exp(-t * (12 if open_hat else 50))
    )
    put(kit, at, snap, 0.105 * level, side, 0.28)


def rim(at, level):
    t = seconds(0.33)
    tone = np.sin(TAU * (184 * t + 0.41 * (-np.expm1(-t * 78)))) * np.exp(-25 * t)
    hiss = noise(t, 3) * np.exp(-14 * t)
    put(
        kit,
        at,
        (tone + 0.61 * hiss) * envelope(t, 0.0007, 0.016),
        0.245 * level,
        -0.08,
        0.32,
    )
    for dt, pan in ((0.011, -0.53), (0.019, 0.55)):
        put(
            kit,
            at + dt,
            noise(t, 5) * np.exp(-36 * t) * envelope(t, 0.001, 0.015),
            0.11 * level,
            pan,
            0.15,
        )


def low(at, key, length, power):
    t = seconds(length)
    p = TAU * hz(key) * (t + 0.0019 * (-np.expm1(-t * 25)))
    shape = (
        0.81 * np.sin(p)
        + 0.24 * np.sin(2 * p + 0.16)
        + 0.17 * np.sin(3 * p) * np.exp(-3 * t)
    )
    put(bass, at, shape * envelope(t, 0.006, 0.076) * np.exp(-0.92 * t), power)


def mallet(at, key, length, velocity, pan, glass):
    t = seconds(length + 0.58)
    p = TAU * hz(key) * t
    click = np.sin(3.021 * p + 0.24) * np.exp(-11 * t)
    side = np.sin(1.996 * p) * np.exp(-5 * t) + 0.48 * np.sin(5.012 * p) * np.exp(
        -15 * t
    )
    voice = np.sin(p + glass * 1.26 * click + 0.23 * np.sin(2 * p) * np.exp(-7 * t))
    voice += 0.26 * glass * side + 0.21 * np.sin(1.003 * p)
    damp = np.exp(-1.87 * t - 6 * np.maximum(0, t - length))
    put(song, at, voice * damp * envelope(t, 0.003, 0.027), velocity, pan, 0.57)


def chord(at, harmony, level, pan):
    t = seconds(3.85)
    for i, key in enumerate(harmony[2:]):
        p = TAU * hz(key - 12) * t
        wave = np.sin(p + 0.25 * np.sin(TAU * (0.34 + i * 0.115) * t)) + 0.46 * np.sin(
            2.003 * p
        )
        wave += 0.21 * np.sin(3.002 * p) + 0.58 * np.sin(0.997 * p + 0.36)
        gain = envelope(t, 0.21 + i * 0.045, 0.46) * np.exp(-0.39 * t)
        put(song, at + 0.038 * i, wave * gain, level, (i - 1) * 0.54 + pan, 0.69)


def rhythm():
    tick = BEAT / 4
    for section, sequence in enumerate(PHRASES):
        for j, label in enumerate(sequence):
            row = section * 4 + j
            at = BAR * row
            keys = CHORDS[label]
            thin = section == 4 or row == 0
            last = row == 23
            bright = section in (1, 3, 5)
            chord(at, keys, 0.059 if thin else 0.075, 0.09 * (-1) ** row)
            if section == 4:
                hits = (0, 10) if j % 2 == 0 else (3, 12)
            elif section == 3:
                hits = (0, 4, 8, 12)
            elif row == 0 or last:
                hits = (0,)
            else:
                hits = (0, 6, 10) if j % 2 == 0 else (0, 3, 8, 14)
            for k in hits:
                drum(at + tick * k, 1 if k % 4 == 0 else 0.76)
            notes = (
                ((0, 0, 7), (8, 1, 5))
                if thin
                else ((0, 0, 3.9), (6, 0, 2), (9, 1, 2.7), (12, 0, 3.4))
            )
            if last:
                notes = ((0, 0, 9),)
            for k, index, duration in notes:
                low(
                    at + tick * k + 0.012,
                    keys[index],
                    tick * duration,
                    0.38 if index == 0 else 0.29,
                )
            if not last:
                if not thin:
                    rim(at + BEAT + 0.009, 0.85)
                rim(at + 3 * BEAT + 0.003, 0.73 if thin else 1)
                for k in (6, 14) if thin else (2, 6, 10, 14):
                    brush(
                        at + tick * k,
                        0.7 + 0.18 * (k == 14),
                        bright and k == 14,
                        0.48 * (-1) ** (j + k // 4),
                    )
                if bright:
                    for k in (3, 7, 11, 13, 15):
                        brush(
                            at + tick * k + 0.019,
                            0.31 + 0.12 * (k % 3 == 0),
                            False,
                            0.25 * (-1) ** k,
                        )
            motif = CALL if j % 2 == 0 else ANSWER
            if section == 4:
                motif = tuple((k, 150 - key, d) for k, key, d in motif)
            elif section in (2, 5):
                motif = tuple(
                    (k, key + (12 if k in (3, 4, 6) else 0), d) for k, key, d in motif
                )
            if section == 0 and j == 0:
                motif = motif[2:]
            if last:
                motif = ((0, 74, 8.5), (3, 81, 5), (6, 88, 2.3))
            for i, (k, key, d) in enumerate(motif):
                if label == "a" and not last and key % 12 == 0:
                    key += 1
                mallet(
                    at + tick * k + 0.014 * (k % 2),
                    key,
                    d * tick,
                    0.21 if i == 0 else 0.159,
                    0.29 * (-1) ** (i + j),
                    0.62 if thin else 1,
                )
            if j == 3 and not last:
                for k in range(3):
                    mallet(
                        at + (13 + k) * tick,
                        keys[2 + k] + 12,
                        0.18,
                        0.102,
                        -0.51 + 0.49 * k,
                        1.22,
                    )


def phrasing():
    # Give the six exchanges different dynamics. A held wash across the
    # break at 40 s used to mask the first quiet brush and its reply.
    keys = np.array(
        [
            (0, 0.68),
            (1.8, 0.72),
            (4.6, 0.98),
            (8.9, 0.87),
            (9.65, 0.26),
            (9.95, 0.26),
            (10, 0.94),
            (14.84, 1.06),
            (17.5, 0.96),
            (19.8, 0.54),
            (20, 0.74),
            (23.6, 0.81),
            (25, 1),
            (28.6, 0.89),
            (29.46, 0.15),
            (29.9, 0.15),
            (30, 1.12),
            (35, 1.08),
            (38.7, 1.02),
            (39.45, 0.37),
            (39.86, 0.08),
            (40, 0.49),
            (43, 0.4),
            (44.96, 0.56),
            (45.12, 0.63),
            (49.5, 0.89),
            (50, 1.09),
            (55, 0.93),
            (57.48, 0.69),
            (57.56, 0.87),
            (60, 0.6),
        ]
    )
    levels = np.interp(np.arange(N), RATE * keys[:, 0], keys[:, 1]).astype(np.float32)
    for stem in (kit, bass, song, room):
        stem *= levels[:, None]


def replies():
    # Three instruments, two pickup positions each. Freeze the same
    # pressure for both pitch and the air behind a note.
    info = json.loads(subprocess.check_output(["node", "tools/overtones.mjs"]))
    frames = np.asarray(info["frames"], dtype=np.float32).reshape(1800, 3, 2, 4)
    print(info["notes"], "strikes in the guide")
    for row in range(24):
        t = seconds(BAR)
        at = row * BAR
        q = t * 30 + row * 75
        # Damp the old chord before the next one picks up the
        # pressure that is still travelling down each string.
        keys = CHORDS[PHRASES[row // 4][row % 4]]
        section = row // 4
        for lane in range(3):
            key = keys[(lane + (row % 2)) % 3 + 1] + (12 if lane == 2 else 0)
            for side in range(2):
                values = frames[:, lane, side]

                def read(i, at=q, taps=values):
                    return np.interp(at, np.arange(len(taps)), taps[:, i])

                power = read(0) / 255
                flex = (read(1) - 128) / 127
                after = (read(2) - 128) / 127
                colour = (read(3) - 128) / 127
                phase = (
                    TAU * hz(key) * (1 + 0.00065 * (2 * side - 1)) * t
                    + 0.29 * flex
                    + 0.13 * after
                )
                tone = np.sin(phase + (0.32 + 0.54 * colour) * np.sin(2 * phase))
                tone += 0.26 * np.sin(
                    1.999 * phase + 0.67 * flex
                ) + 0.17 * after * np.sin(3 * phase)
                damp = envelope(t, 0.019, 0.054) * (
                    0.77 * power + 0.18 * np.abs(flex) + 0.14 * np.abs(after)
                )
                put(
                    song,
                    at,
                    tone * damp,
                    (0.115, 0.098, 0.077)[lane] * (1.31 if section == 4 else 1),
                    (0.43 + 0.17 * lane) * (2 * side - 1),
                    0.52,
                )


def master():
    wet = room.copy()
    for delay in (0.033, 0.079, 0.112, 0.149):
        d = round(RATE * delay)
        wet[d:] += 0.27 * room[:-d, ::-1]
    for delay, gain in (
        (0.1373, 0.33),
        (0.1837, 0.36),
        (0.2771, 0.25),
        (0.46875, 0.45),
    ):
        d = round(RATE * delay)
        for start in range(d, N, d):
            size = min(N - start, d)
            wet[start : start + size] += gain * wet[start - d : start + size - d, ::-1]
    mix = kit + duck[:, None] * (bass + song + 0.27 * wet)
    mix -= mix.mean(axis=0)
    mix = 0.822 * np.tanh(1.28 * mix)
    mix[:1200] *= np.linspace(0, 1, 1200)[:, None]
    mix[-RATE:] *= np.linspace(1, 0, RATE)[:, None] ** 1.6
    return np.rint(mix * 32767).astype("<i2")


if __name__ == "__main__":
    rhythm()
    phrasing()
    guide = np.rint(29300 * np.tanh(kit + duck[:, None] * (bass + song))).astype("<i2")
    render_score("overtones-guide", guide)
    replies()
    print(render_score("overtones", master()), "meter frames")

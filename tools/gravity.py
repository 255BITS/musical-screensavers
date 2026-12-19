"""Gravity. Six phrases at 100 bpm, played by the letters in their titles.

First record a rhythm section, then play it to the frozen motion networks.
The pitched foreground combines their performance with a spectrum from the
actual grains of each letter. The complete master gets its own meter pass.
"""

import argparse
import gzip
import json
import math
import subprocess
from functools import cache
from pathlib import Path

import numpy as np

from .soundtrack import RATE, render_score

beat = 0.6
step = beat / 4
bar = beat * 4
n = RATE * 60
random = np.random.default_rng(41557)
band = np.zeros((n, 2), np.float32)
percussion = np.zeros_like(band)
room = np.zeros_like(band)
delay = np.zeros_like(band)
duck = np.ones(n, np.float32)
sin, exp, tau = np.sin, np.exp, math.tau


@cache
def grid(length):
    return np.arange(round(RATE * length), dtype=np.float64) / RATE


def pitch(key):
    return tau * 440 * 2 ** ((key - 69) / 12)


def amp(t, attack, hold, decay):
    return -np.expm1(-t / attack) * exp(-np.maximum(t - hold, 0) / decay)


def place(at, tone, gain, pan=0, wet=0, repeat=0, rhythm=False):
    a = round(at * RATE)
    if a >= n:
        return
    b = min(n, a + len(tone))
    pan = np.clip(pan, -1, 1)
    voice = tone[: b - a, None] * gain * np.sqrt([1 - pan, 1 + pan])
    group = percussion if rhythm else band
    group[a:b] += voice
    if wet:
        room[a:b] += voice * wet
    if repeat:
        delay[a:b] += voice * repeat


def air(t, size=4):
    # Difference of two box filters gives a soft brushed attack. No
    # library of instrument samples is required.
    grain = random.standard_normal(len(t) + size)
    integral = np.cumsum(grain)
    return (integral[size:] - integral[:-size]) / math.sqrt(size)


def kick(at, strength):
    t = grid(0.52)
    bend = 49 * t + 2.14 * (1 - exp(-t * 68)) + 0.58 * (1 - exp(-t * 390))
    drum = sin(tau * bend) * amp(t, 0.00063, 0.012, 0.089)
    click = (air(t, 2) - air(t, 6)) * 0.133 * exp(-t * 378)
    place(at, np.tanh(1.47 * (drum + click)), 0.485 * strength, rhythm=True)
    i = round(at * RATE)
    b = min(n, i + len(t))
    duck[i:b] *= 1 - 0.43 * strength * amp(t[: b - i], 0.0017, 0.026, 0.087)


def snap(at, strength):
    t = grid(0.36)
    rim = sin(tau * (185 * t + 0.51 * (1 - exp(-92 * t)))) * exp(-32 * t)
    noise = air(t, 5) - 0.59 * air(t, 18)
    clap = sum(
        amp(np.maximum(0, t - d), 0.00045, 0.001, 0.005) for d in (0, 0.009, 0.017)
    )
    sound = 0.71 * rim + noise * (0.32 * clap + 0.44 * exp(-t * 19))
    place(at, np.tanh(sound * 1.48), 0.192 * strength, 0.07, 0.28, rhythm=True)


def shaker(at, length, level, pan):
    t = grid(length)
    hiss = np.diff(air(t, 1), prepend=0)
    chink = sum(sin(tau * f * t) for f in (4317, 6086, 7823, 10571))
    place(
        at,
        (0.54 * hiss + 0.17 * chink) * amp(t, 0.0007, 0.002, length * 0.18),
        level,
        pan,
        0.12,
        rhythm=True,
    )


def bass(at, key, length, level, slide):
    t = grid(length + 0.28)
    phase = pitch(key) * (t + slide * 0.014 * (1 - exp(-t * 43)))
    edge = exp(-t * 10)
    growl = sin(phase + 0.26 * edge * sin(3 * phase)) + 0.33 * sin(2 * phase - 0.13)
    growl += edge * (0.29 * sin(3 * phase) + 0.15 * sin(5 * phase))
    place(
        at, np.tanh(growl * 1.23) * amp(t, 0.005, length - 0.047, 0.057), 0.253 * level
    )


def keys(at, key, pan, gain):
    t = grid(2.4)
    u = pitch(key) * t
    mod = (0.45 + 1.51 * exp(-t * 12)) * sin(2.002 * u + 0.39)
    tine = sin(u + mod) + 0.26 * sin(1.0041 * u) + 0.22 * sin(4.992 * u) * exp(-t * 14)
    place(at, tine * amp(t, 0.005, 0.055, 0.41), gain, pan, 0.32, 0.19)


def pad(at, key, pan, gain):
    t = grid(4.35)
    u = pitch(key) * t
    drift = 0.27 * sin(tau * t * 0.43 + key)
    tone = sin(u + drift) + 0.81 * sin(0.9968 * u - drift) + 0.37 * sin(2.0061 * u)
    tone += 0.17 * sin(2.985 * u) + 0.08 * sin(4.012 * u + drift)
    place(at, tone * amp(t, 0.24, 1.79, 0.48), gain, pan, 0.68)


# Bass and four upper voices. The last two bars pass their top line
# back down into the first chord instead of restarting the arpeggio.
harmony = {
    "f": (42, 57, 61, 64, 68),
    "d": (38, 57, 61, 64, 66),
    "a": (45, 56, 59, 61, 64),
    "e": (40, 56, 59, 61, 66),
    "b": (35, 57, 61, 62, 66),
    "c": (37, 56, 59, 65, 68),
    "s": (40, 57, 59, 64, 66),
}
changes = ["fdae", "bdfe", "dafc", "fbde", "fdac", "dbsf"]


def rhythm():
    for chapter, letters in enumerate(changes):
        for index, letter in enumerate(letters):
            at = bar * (4 * chapter + index)
            root, *voicing = harmony[letter]
            part = (0.83, 0.63, 0.96, 0.9, 1, 0.72)[chapter]
            for i, key in enumerate(voicing):
                pan = -0.56 + 0.37 * i
                pad(at, key, pan, 0.022 if chapter in (1, 5) else 0.014)
                keys(at + 0.012 * i, key, pan, 0.052)
                if chapter not in (1, 5) or index % 2:
                    keys(
                        at + step * (9 if chapter == 2 else 10) + 0.008 * i,
                        key + (12 if i < 2 else 0),
                        -pan,
                        0.031 * part,
                    )
            kicks = (
                [0, 6, 10],
                [0, 7],
                [0, 4, 8, 12],
                [0, 6, 8, 14],
                [0, 3, 8, 11],
                [0, 6, 11],
            )[chapter]
            if chapter == 0 and index == 0:
                kicks = [0, 10]
            if index == 3:
                kicks = [k for k in kicks if k < 12]
            if (chapter == 1 and index < 2) or (chapter == 5 and index > 1):
                kicks = []
            if chapter == 4 and index == 3:
                kicks = [0, 3, 7]
            for k in kicks:
                kick(at + k * step, part * (1 if k % 4 == 0 else 0.74))
            if (
                chapter in (2, 3, 4)
                or ((chapter == 0 or chapter == 1) and index >= 2)
                or (chapter == 5 and index < 2)
            ):
                for k in [8] if chapter in (1, 5) else [4, 12]:
                    snap(at + step * k + 0.011, part)
                if index in (1, 3) and chapter in (2, 3, 4):
                    snap(at + step * 14 + 0.027, 0.21)
            for k in range(16):
                if k % 2 and chapter != 3 and random.random() > 0.19:
                    continue
                if (
                    (chapter == 0 and index == 0 and k < 8)
                    or (chapter == 1 and index == 0)
                    or (chapter == 5 and index >= 2)
                ):
                    continue
                off = k % 4 == 2
                shimmer = 0.24 if off and k == 14 and index % 2 else 0.081
                shaker(
                    at + k * step + (0.017 if k % 2 else 0.002),
                    shimmer,
                    part * (0.047 if off else 0.029 if k % 2 == 0 else 0.017),
                    -0.38 if k % 4 == 0 else 0.36,
                )
            pattern = [(0, 0, 5), (6, 12, 1), (8, 0, 2), (11, 7, 2), (14, 12, 1)]
            if chapter in (0, 1, 5):
                pattern = [(0, 0, 6), (7, 7, 1), (10, 0, 4)]
            if chapter == 3:
                pattern = [
                    (0, 0, 3),
                    (4, 12, 1),
                    (6, 7, 1),
                    (8, 0, 3),
                    (12, 12, 1),
                    (14, 7, 1),
                ]
            for k, interval, length in pattern:
                if index == 3 and k > 11:
                    continue
                if chapter == 5 and index >= 2 or chapter == 1 and index == 0:
                    if k > 0:
                        continue
                    length = 11
                bass(
                    at + k * step,
                    root + interval,
                    length * step,
                    0.76 + 0.2 * part,
                    0.53 if k == 0 else -0.19,
                )
            if chapter == 3:
                for k in (0, 3, 6, 8, 11, 14):
                    t = grid(0.34)
                    chuff = (air(t, 21) + 0.43 * air(t, 4)) * amp(
                        t, 0.008, 0.015, 0.051
                    )
                    metal = sin(tau * 1153 * t + 0.31 * sin(tau * 530 * t)) * exp(
                        -51 * t
                    )
                    place(
                        at + step * k,
                        chuff + 0.43 * metal,
                        0.051,
                        -0.62 + 0.33 * index,
                        0.21,
                        rhythm=True,
                    )
            if chapter == 4:
                for k in (0, 3, 8, 11):
                    t = grid(0.38)
                    sub = sin(pitch(root) * t + 1.53 * amp(t, 0.03, 0.045, 0.06))
                    place(
                        at + k * step,
                        sub * amp(t, 0.007, 0.025, 0.11),
                        0.106,
                        rhythm=True,
                    )
    for key in harmony["f"][1:]:
        keys(57.6, key, 0.24, 0.049)
    bass(57.6, 42, 1.13, 0.72, -0.4)
    for j in (2, 4):
        t = grid(1.92)
        swell = (
            air(t, 17)
            * np.sin(math.pi * t / 3.84) ** 3
            * np.minimum(1, (1.92 - t) * 10)
        )
        place(bar * 4 * j - 1.92, swell, 0.021, -0.41 if j % 2 else 0.39, 0.82)


# Two rhythms for the same motif. Each note plucks the next character.
# The harmonics, attack, modulation index and echoes are from the press.
motif = [
    [(0, 73, 3), (5, 76, 2), (8, 80, 4), (14, 78, 2)],
    [(1, 76, 4), (7, 73, 2), (10, 69, 4)],
    [(0, 71, 2), (3, 73, 2), (6, 76, 3), (11, 80, 2), (14, 83, 2)],
    [(0, 80, 5), (6, 78, 3), (10, 76, 5)],
]
answer = [
    [(0, 78, 3), (4, 81, 2), (7, 85, 3), (12, 83, 3)],
    [(0, 81, 4), (6, 76, 1), (8, 78, 5)],
    [(2, 73, 3), (7, 76, 3), (11, 80, 3)],
    [(0, 83, 3), (4, 80, 2), (7, 78, 3), (12, 76, 3)],
]


def sing(at, key, length, mark, control, level, side, chapter):
    tilt, tail, mod, bloom, lift, bend, shine, throw = control
    t = grid(2.21)
    u = pitch(key) * t
    glide = 0.57 * tilt * exp(-19 * t)
    vibrato = (
        (0.12 + 0.09 * bend) * sin(tau * (4.5 + 0.18 * tail) * t) * (1 - exp(-4 * t))
    )
    phase = u + vibrato + glide
    if chapter == 1:
        # A short climbing water drop.
        phase -= 2.1 * exp(-24 * t)
        note = sin(phase + 0.54 * exp(-11 * t) * sin(2 * u)) + 0.43 * sin(
            2.003 * u
        ) * exp(-9 * t)
    elif chapter == 2:
        # Cut glass. The sharper partials ring longer on the off beat.
        note = (
            sin(phase)
            + 0.27 * sin(3.016 * u) * exp(-2.8 * t)
            + 0.26 * sin(5.014 * u) * exp(-3.8 * t)
        )
    elif chapter == 3:
        note = 1.26 * np.tanh(
            1.36 * sin(phase) + 0.47 * sin(2 * phase) + 0.19 * sin(4 * phase)
        )
    elif chapter == 4:
        note = sin(phase + 1.82 * exp(-8 * t) * sin(u + 0.28 * mod)) + 0.29 * sin(
            0.5 * u
        )
    elif chapter == 5:
        note = sin(phase + 0.09 * sin(2 * u)) + 0.33 * sin(1.006 * u + 1.27 * bend)
    else:
        note = sin(phase + 0.25 * sin(2.01 * u) * exp(-5 * t))
    note += 0.21 * sin(0.997 * u + 0.43)
    color = 0.87 + 0.32 * mod + 0.19 * shine
    for h, (r, i) in enumerate(mark, 2):
        amplitude = (0.062 + 1.35 * math.hypot(r, i)) * color / (h**0.64)
        note += (
            amplitude
            * sin(h * phase + math.atan2(i, r))
            * exp(-t * h * (1.47 - 0.57 * lift))
        )
    hammer = sin(3.019 * u + 0.65 * sin(2.2 * u)) * exp(-t * 18)
    release = (0.19, 0.29, 0.39, 0.12, 0.114, 0.31)[chapter]
    attack = (0.009, 0.004, 0.003, 0.022, 0.008, 0.061)[chapter]
    voice = (note + (0.37 + 0.18 * lift) * hammer) * amp(
        t, attack * (1 + 0.61 * tilt), length * 0.77, release * (1 + 0.53 * tail)
    )
    place(
        at,
        voice,
        level * (1 + 0.27 * bloom),
        side + 0.18 * bend,
        0.43,
        0.33 + 0.22 * throw,
    )


def melody(parts):
    for i, part in enumerate(parts):
        moment = part["start"]
        letters = part["voices"]
        curve = part["curve"]
        count = 0
        for j, chord in enumerate(changes[i]):
            notes = (answer if i in (1, 4) else motif)[j]
            for k, key, length in notes:
                if i == 5 and j == 3 and k > 6:
                    continue
                if i in (3, 5):
                    key -= 12
                if chord == "c" and key == 78:
                    key = 77
                mark = letters[count % len(letters)]
                local = bar * j + k * step
                control = curve[round(local * 30)]
                at = moment + local + (0.008 if k % 2 else 0.004)
                gain = (0.131, 0.116, 0.098, 0.133, 0.152, 0.151)[i]
                sing(
                    at,
                    key,
                    length * step,
                    mark,
                    control,
                    gain,
                    0.1 * math.sin(count),
                    i,
                )
                if (i in (2, 4) and k % 4 == 0) or (i == 5 and j >= 2):
                    sing(
                        at + 0.019,
                        key - 12 if i != 5 else key + 12,
                        length * step * 0.7,
                        letters[(count + 1) % len(letters)],
                        control,
                        0.055,
                        -0.48,
                        i,
                    )
                count += 1
            if i > 0:
                accents = [2, 5, 9, 13] if i != 2 else [0, 2, 4, 6, 8, 10, 12, 14]
                for m, k in enumerate(accents):
                    note = harmony[chord][1 + (m + j) % 4] + (12 if i != 4 else 24)
                    local = bar * j + k * step
                    ctrl = curve[round(local * 30)]
                    sing(
                        moment + local + 0.021,
                        note,
                        0.068,
                        letters[(m + 1) % len(letters)],
                        ctrl,
                        0.038 * (1 + 0.34 * ctrl[0]),
                        0.68 * (-1) ** m,
                        i,
                    )
        if i == 5:
            for k, (key, dt) in enumerate(
                [(61, 0), (66, 0.019), (73, 0.042), (78, 0.089)]
            ):
                sing(
                    57.6 + dt,
                    key,
                    0.49,
                    letters[k],
                    curve[-1],
                    0.109,
                    -0.46 + 0.31 * k,
                    i,
                )
        print(
            part["title"], len(letters), "voiced marks", len(curve), "gesture samples"
        )


def master():
    # Stereo dotted eighths and a diffuse tail. A few irregular first
    # reflections precede opposing feedback paths across the room.
    for i in range(1, 6):
        d = round(0.45 * i * RATE)
        repeat = delay[:-d, ::-1] if i % 2 else delay[:-d]
        band[d:] += repeat * (0.74 * 0.52 ** (i - 1))
    original = room.copy()
    room.fill(0)
    for i, dt in enumerate([0.017, 0.029, 0.049, 0.071, 0.089, 0.109]):
        d = round(dt * RATE)
        room[d:] += 0.245 * (original[:-d, ::-1] if i % 2 else original[:-d])
    for i, dt in enumerate([0.1271, 0.1617, 0.1933, 0.2317]):
        d = round(dt * RATE)
        for at in range(d, n, d):
            length = min(d, n - at)
            room[at : at + length] += 0.39 * room[at - d : at - d + length, ::-1]
    mix = percussion + (band + 0.41 * room) * duck[:, None]
    # Remove DC, round the strongest transients and leave headroom
    # for an MP3/AAC rendition. The final chord has its own decay.
    mix -= mix.mean(axis=0)
    # Pull back as the ink goes under the water and just before the
    # return of the opening theme. Make room for the heartbeat attack.
    times = [
        0,
        8.4,
        9.6,
        13.2,
        17.4,
        19.2,
        28.2,
        28.8,
        36.8,
        38.2,
        38.42,
        47,
        48,
        53.2,
        56.7,
        57.6,
        60,
    ]
    levels = [
        1,
        1,
        0.74,
        0.78,
        0.89,
        1.03,
        0.85,
        1.03,
        0.96,
        0.51,
        1.1,
        1,
        0.84,
        0.86,
        0.76,
        0.97,
        0.8,
    ]
    mix *= np.interp(np.arange(n) / RATE, times, levels)[:, None]
    mix = 0.816 * np.tanh(mix * 1.42)
    mix[:1200] *= np.linspace(0, 1, 1200)[:, None]
    mix[-RATE:] *= np.linspace(1, 0, RATE)[:, None] ** 1.32
    return np.rint(mix * 32767).astype("<i2")


def record(perform=False):
    rhythm()
    base = np.rint(29000 * np.tanh(percussion + band * duck[:, None])).astype("<i2")
    render_score("gravity-guide", base)
    # The score is also a held-out listening test. Let new motion models
    # play a separate take without altering the test performance itself.
    if perform:
        cues = subprocess.check_output(["node", "tools/gravity.mjs"])
    else:
        cues = gzip.decompress(
            Path(__file__).with_name("gravity-cues.json.gz").read_bytes()
        )
    melody(json.loads(cues))
    print(
        render_score("gravity-live" if perform else "gravity", master()), "meter frames"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--perform",
        action="store_true",
        help="Play the current models into gravity-live.wav",
    )
    record(parser.parse_args().perform)

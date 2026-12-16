"""Compose and meter the optional demo waltz. No player or captured audio inputs."""

import json
import math
import wave
from pathlib import Path

import numpy as np

from audio.meter import HOP, Envelopes, Spectrum

RATE = 48000
BEAT = 8 / 15
DURATION = 52.8
TAU = math.tau
out = Path("build")
gen = np.random.default_rng(67317)
music = np.zeros((round(DURATION * RATE), 2))


def place(t, values, amp, pan):
    start = round(t * RATE)
    length = min(len(music) - start, len(values))
    if length <= 0:
        return
    p = (1 + pan) * math.pi / 4
    music[start : start + length] += values[:length, None] * amp * np.array([math.cos(p), math.sin(p)])


def note(start, key, amp, pan=0.0, voice="glass", hold=1.0):
    duration = {
        "glass": 2.87,
        "low": 1.047,
        "pluck": 1.099,
        "flute": hold + 0.19,
        "bells": 0.322,
        "pad": hold + 0.71,
        "kick": 0.293,
    }[voice]
    t = np.arange(0, duration, 1 / RATE)
    a = 440 * 2 ** ((key - 69) / 12) * TAU * t
    if voice == "glass":
        # Felt mallet with a pair of slightly detuned glass resonances.
        v = 0.0
        for ratio, gain, decay in [
            (1.0, 0.791, 2.3),
            (0.9987, 0.262, 2.8),
            (2.003, 0.31, 4.1),
            (3.116, 0.112, 9.0),
            (4.188, 0.053, 13.0),
            (6.72, 0.024, 19.0),
        ]:
            v += np.sin(a * ratio) * gain * np.exp(-t * decay)
        v *= 1 - np.exp(-t * 632)
    elif voice == "low":
        v = (
            (np.sin(a) + 0.246 * np.sin(2 * a) + 0.096 * np.sin(a * 3 + 0.1))
            * np.exp(-t * 3.42)
            * (1 - np.exp(-t * 131))
        )
    elif voice == "kick":
        v = (
            np.sin(59 * TAU * t + 5.11 * (1 - np.exp(-t * 58)))
            * np.exp(-t * 14.3)
            * (1 - np.exp(-t * 806))
        )
    elif voice == "pluck":
        v = np.sin(a) + 0.26 * np.sin(a * 2.011) + 0.16 * np.sin(a * 3.007) + 0.082 * np.sin(a * 5.021)
        v *= np.exp(-t * 6) * (1 - np.exp(-t * 384.1))
    elif voice == "flute":
        a = a + 0.041 * np.sin(TAU * 5.5 * t)
        v = (np.sin(a) + 0.14 * np.sin(a * 2.006) + 0.074 * np.sin(a * 3)) * (1 - np.exp(-t * 17.3))
        v *= np.exp(-np.maximum(0, t - hold + 0.048) * 14)
    elif voice == "pad":
        v = np.zeros_like(a)
        for ratio in [0.996, 0.9987, 1.0014, 1.005]:
            phase = a * ratio + gen.uniform(0, TAU) + 0.17 * np.sin(31 * t + key)
            v += 0.48 * np.sin(phase) + 0.129 * np.sin(2 * phase) + 0.047 * np.sin(3 * phase)
        v *= (1 - np.exp(-t * 4.1)) * np.exp(-np.maximum(0, t - hold + 0.11) * 4.78)
    else:
        v = np.zeros_like(t)
        for length in range(7):
            x = gen.uniform(3600, 11900)
            v += np.sin(t * TAU * x + gen.random() * TAU) * gen.uniform(0.06, 0.171)
        v += 0.27 * gen.standard_normal(len(t))
        v *= np.exp(-t * 19.0) * (1 - np.exp(-t * 880))
    v *= np.clip((duration - t) * 24, 0, 1)
    place(start, v, amp, pan)


# Thirty-two bars in G, with a quiet middle section for the hearth.
harmonies = [
    (43, 55, 59, 62, 69),
    (40, 55, 59, 62, 67),
    (36, 52, 55, 59, 62),
    (38, 54, 57, 62, 64),
    (35, 50, 54, 57, 62),
    (40, 52, 55, 59, 62),
    (36, 52, 55, 57, 64),
    (38, 50, 54, 60, 62),
    (43, 55, 59, 62, 67),
    (42, 54, 57, 62, 64),
    (40, 52, 55, 59, 66),
    (38, 50, 57, 62, 66),
    (36, 52, 55, 59, 64),
    (35, 50, 55, 59, 62),
    (33, 52, 55, 60, 64),
    (38, 54, 57, 60, 62),
    (40, 52, 55, 59, 66),
    (35, 50, 54, 59, 62),
    (36, 52, 55, 59, 64),
    (43, 55, 59, 62, 67),
    (33, 52, 55, 60, 64),
    (38, 54, 57, 60, 62),
    (35, 54, 57, 59, 62),
    (40, 52, 55, 59, 66),
    (36, 52, 55, 59, 62),
    (38, 54, 57, 62, 64),
    (43, 55, 59, 62, 67),
    (40, 52, 55, 59, 62),
    (36, 52, 55, 59, 64),
    (33, 52, 55, 60, 64),
    (38, 54, 57, 60, 62),
    (43, 55, 59, 62, 67),
]
melody = [
    [79, 83, 81, 0, 74, 78],
    [79, 0, 76, 71, 74, 0],
    [76, 79, 83, 86, 84, 79],
    [81, 0, 78, 0, 74, 0],
    [78, 83, 81, 0, 74, 78],
    [79, 0, 76, 71, 74, 0],
    [76, 79, 81, 84, 83, 79],
    [78, 0, 74, 78, 81, 0],
    [83, 79, 86, 0, 83, 81],
    [81, 78, 74, 0, 69, 74],
    [79, 78, 76, 71, 74, 78],
    [81, 0, 78, 0, 74, 0],
    [76, 79, 83, 0, 79, 76],
    [74, 71, 67, 0, 71, 74],
    [76, 81, 79, 76, 72, 76],
    [78, 0, 74, 78, 81, 0],
    [79, 0, 0, 78, 76, 0],
    [74, 0, 0, 71, 78, 0],
    [79, 0, 76, 0, 71, 0],
    [74, 0, 0, 71, 67, 0],
    [72, 0, 76, 79, 81, 0],
    [78, 0, 74, 0, 72, 0],
    [71, 0, 74, 78, 81, 0],
    [83, 0, 79, 0, 76, 0],
    [84, 83, 79, 0, 76, 79],
    [81, 86, 84, 81, 78, 74],
    [79, 83, 86, 0, 83, 81],
    [79, 78, 76, 71, 74, 78],
    [79, 83, 84, 88, 86, 83],
    [81, 0, 76, 79, 81, 84],
    [86, 81, 78, 74, 72, 69],
    [67, 0, 74, 79, 83, 86],
]
for i, ((bass, *notes), tune) in enumerate(zip(harmonies, melody)):
    base = i * 1.6 + 0.049
    gentle = 16 <= i < 24
    lively = 8 <= i < 16 or 24 <= i < 31
    amp = 0.74 if gentle else (1.05 if lively else 0.864)
    note(base, bass, 0.58 * amp, voice="low")
    if not gentle:
        note(base, 33, 0.275, voice="kick")
        if lively:
            note(base + BEAT * 2, bass + 12, 0.23, voice="low")
    for k, p in enumerate(notes):
        pan = (k - 1.5) * 0.435
        note(base + 0.009 * k, p, 0.093 if gentle else 0.073, pan, "pad", 1.65 if i != 31 else 2.43)
        for j in (1, 2):
            note(base + j * BEAT + 0.014 + 0.009 * k, p, 0.127 * amp, pan, "pluck")
    for j, p in enumerate(tune):
        if not p:
            continue
        start = base + j * BEAT / 2 + (0.014 if j % 2 else 0.0)
        note(start, p, amp * (0.426 if j % 2 == 0 else 0.251), 0.144 + 0.18 * math.cos(i), "glass")
        if j % 2 == 0 and (gentle or j == 0):
            note(
                start + 0.019,
                p - 12,
                0.171 if gentle else 0.082,
                -0.23,
                "flute",
                BEAT * (1.147 if gentle else 0.763),
            )
        if i >= 24 or (j == 0 and not gentle):
            note(start + 0.022, p + 12, 0.070, -0.58, "glass")
    if not gentle and i < 31:
        for j in [0, 1.5, 2, 2.5] if lively else [0, 2]:
            note(base + j * BEAT, 0, 0.154 if j == 0 else 0.085, gen.uniform(-0.86, 0.86), "bells")
# A small hall, with dense stereo reflections and a diffuse tail.
for ch in range(2):
    x = music[:, ch]
    room = np.arange(0, 1.246, 1 / RATE)
    impulse = gen.standard_normal(len(room)) * np.exp(-room * 5.086) * (room > 0.024)
    impulse /= np.linalg.norm(impulse)
    length = 1 << (len(x) + len(room)).bit_length()
    reflection = np.fft.irfft(np.fft.rfft(x, length) * np.fft.rfft(impulse, length), length)
    x += 0.218 * reflection[: len(x)]
    for delay, amount in [(0.057, 0.089), (0.113, 0.069), (0.26666, 0.046)]:
        k = round(delay * RATE)
        x[k:] += x[:-k] * amount
music = np.tanh(music * 0.861)
music *= 0.806 / np.max(abs(music))
music[-RATE:] *= np.linspace(1, 0, RATE)[:, None]
pcm = (music * 32767).astype("<i2")
with wave.open(str(out / "waltz.wav"), "wb") as f:
    f.setparams((2, 2, RATE, len(pcm), "NONE", ""))
    f.writeframes(pcm.tobytes())
# Use the installed meter's exact signal analysis. Store only this generated
# score's envelope, for frame-accurate offline preview rendering.
meter = Spectrum()
env = Envelopes()
down = pcm[::2]
levels = []
try:
    for j in range(0, len(down) - HOP + 1, HOP):
        row = env.feed(meter.measure(down[j : j + HOP].tobytes()))
        levels.append([round(x, 4) for x in row])
finally:
    meter.close()
(out / "waltz.json").write_text(json.dumps(levels, separators=(",", ":")))
print(
    "Original preview waltz",
    DURATION,
    "seconds, RMS",
    20 * np.log10(np.std(music)),
    "dBFS",
    len(levels),
    "hops",
)

"""Original, entirely synthesized sound design for the trailer."""

import math
import wave
from pathlib import Path

import numpy as np

OUT = Path("build")
RATE = 48000
RNG = np.random.default_rng(11098)
TAU = math.tau
with wave.open(str(OUT / "waltz.wav")) as f:
    assert (f.getnchannels(), f.getframerate(), f.getsampwidth()) == (2, RATE, 2)
    score = (
        np.frombuffer(f.readframes(f.getnframes()), dtype="<i2").reshape(-1, 2) / 32768
    )
fx = np.zeros_like(score)


def times(seconds):
    return np.arange(round(RATE * seconds)) / RATE


def band(t, center, width):
    """Band-limited noise with a smooth spectral rolloff."""
    frequency = np.fft.rfftfreq(len(t), 1 / RATE)
    shape = np.exp(-(((frequency - center) / width) ** 2))
    a = np.fft.rfft(RNG.standard_normal(len(t))) * shape
    w = np.fft.irfft(a, n=len(t))
    return w / np.std(w)


def play(start, y, pan, amp):
    i = round(start * RATE)
    p = (pan + 1) * math.pi / 4
    n = min(len(y), len(fx) - i)
    fx[i : i + n] += y[:n, None] * amp * np.array([math.cos(p), math.sin(p)])


# The wheel joints and breathing of the engine follow the waltz.
for j in range(24):
    when = 12.81 + j * 8 / 15
    pos = 0.38 - 0.78 * j / 24
    level = (1.0 if j < 6 else 0.61 if j < 18 else 0.91) * (0.77 if j % 3 else 1.04)
    t = times(0.44)
    hiss = band(t, 580, 384) + 0.38 * band(t, 2250, 1230)
    play(when, hiss * (1 - np.exp(-100 * t)) * np.exp(-11 * t), pos, 0.027 * level)
    for gap, impact in ((0, 1), (0.084, 0.67)):
        t = times(0.194)
        hit = (
            np.sin(TAU * 146 * t)
            + 0.38 * np.sin(TAU * 587 * t)
            + 0.218 * np.sin(TAU * 859 * t)
        )
        tap = 0.58 * band(t, 1450, 1200) * np.exp(-100 * t)
        play(
            when + gap,
            (hit * np.exp(-34 * t) + tap) * (1 - np.exp(-1800 * t)),
            pos,
            0.042 * impact * level,
        )

# A brass whistle in the A minor bar. Soft attack, then a slight pitch fall.
for start, hold in [(22.414, 0.275), (22.95, 0.798)]:
    t = times(hold + 0.42)
    pitch = (
        1
        - 0.049 * np.exp(-t * 19)
        - 0.025 * np.maximum(t - hold, 0)
        + 0.003 * np.sin(2 * TAU * t)
    )
    phase = TAU * np.cumsum(pitch) / RATE
    tone = (
        np.sin(440 * phase)
        + 0.366 * np.sin(659.37 * phase)
        + 0.42 * np.sin(878.93 * phase)
    )
    tone += 0.079 * band(t, 1285, 620)
    tone *= (1 - np.exp(-25 * t)) * np.exp(-np.maximum(0, t - hold) * 12)
    for delay, amount in [(0, 1), (0.118, 0.24), (0.231, 0.086)]:
        play(start + delay, tone, -0.13 + delay, 0.047 * amount)

# Low ember hiss, a few sparks and the soft pulse of the sleeping cat.
t = times(12.8)
bed = band(t, 123, 109) + 0.228 * band(t, 2267, 1781)
play(25.6, bed * np.minimum(1, np.minimum(t, 12.8 - t) * 4), -0.266, 0.0095)
for start in RNG.uniform(25.72, 38.136, 87):
    t = times(0.083)
    f = RNG.uniform(310, 1137)
    snap = 0.51 * band(t, 1854, 1391) + np.sin(TAU * f * t)
    y = snap * (1 - np.exp(-4200 * t)) * np.exp(-t * RNG.uniform(83, 224))
    play(start, y, RNG.uniform(-0.61, 0.2), RNG.uniform(0.013, 0.062))
t = times(4.8)
phase = TAU * (25.8 * t + 0.14 * np.sin(3.25 * t))
purr = sum((1 / n) ** 0.75 * np.sin(n * phase) for n in range(2, 9))
play(
    25.6,
    purr * np.sin(math.pi * t / 4.8) ** 2 * (0.61 + 0.32 * np.sin(3.2 * t)),
    0.162,
    0.032,
)

# A hint of ascending glass at the reveal, with a return on the name.
for at, keys in [(3.2, (71, 76, 79)), (38.4, (72, 79, 83)), (46.4, (69, 72, 76))]:
    for n, midi in enumerate(keys):
        t = times(1.557)
        hz = 440 * 2 ** ((midi + 12 - 69) / 12)
        env = np.minimum(1, t * 128) * np.exp(-t * 3.96)
        spark = np.sin(TAU * hz * t) + 0.233 * np.sin(TAU * hz * 2.008 * t)
        play(at - 0.212 + 0.106 * n, spark * env, -0.42 + 0.42 * n, 0.023)
full = score + fx
full *= min(1, 0.835 / np.max(np.abs(full)))
print(
    "Peak",
    round(20 * np.log10(np.max(np.abs(full))), 2),
    "dBFS. Effects under music",
    round(20 * np.log10(np.std(fx) / np.std(score)), 2),
    "dB",
)
with wave.open(str(OUT / "trailer.wav"), "wb") as f:
    f.setparams((2, 2, RATE, len(full), "NONE", ""))
    f.writeframes((32767 * full).astype("<i2").tobytes())

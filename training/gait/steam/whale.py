"""Fluke strokes of two Rice's whales, from the pitch their suction-cup tags recorded.

    python -I training/gait/steam/whale.py RicesWhaleKinematics_Activities.csv WORK/whale_cycles.npz

The table (https://doi.org/10.6076/D1388N) has five or ten readings a second of
pitch and of how hard the body is being moved (dynamic acceleration). Taken are
strokes while the whale climbs, dives, circles or searches the bottom, from one
time the tag points highest to the next. No tag tells what the tail does.
"""

import csv
import sys

import numpy as np

STEPS, TICK = 32, 0.1
CHANNELS = ["pitch", "effort", "seconds"]


def read(path):
    number = lambda s: float(s) if s not in ("NA", "") else np.nan
    rows, act, who = [], [], []
    with open(path) as f:
        table = csv.reader(f)
        next(table)
        for a in table:
            rows.append([number(a[0]), number(a[2]), number(a[6])])  # time, pitch, dynamic acceleration
            act.append(a[11])
            who.append(a[13])
    return np.array(rows), np.array(act), np.array(who)


def main():
    rows, act, who = read(sys.argv[1])
    x, cue, names = [], [], []
    for whale in np.unique(who):
        v, a = rows[who == whale], act[who == whale]
        t = v[:, 0]
        gap = 3 * np.median(np.diff(t))
        i = np.flatnonzero(np.isin(a, ["Ascent", "Descent", "Circle", "Bottom"]) & np.isfinite(v).all(1))
        for run in np.split(i, np.flatnonzero((np.diff(i) > 1) | (np.diff(t[i]) > gap)) + 1):
            if t[run[-1]] - t[run[0]] < 25:
                continue
            clock = np.arange(t[run[0]], t[run[-1]], TICK)
            pitch, effort = np.interp(clock, t[run], v[run, 1]), np.interp(clock, t[run], v[run, 2])
            n = len(clock)
            f = np.fft.rfftfreq(2 * n, TICK)
            wave = np.fft.rfft(np.concatenate((pitch, pitch[::-1])))
            band = lambda lo, hi: np.fft.irfft(
                wave / (1 + (lo / np.maximum(f, 1e-9)) ** 8) / (1 + (f / hi) ** 8), 2 * n
            )[:n]
            beat, plain = band(0.12, 1.6), band(0.12, 0.7)
            top = [k for k in range(1, n - 1) if plain[k - 1] <= plain[k] > plain[k + 1] and plain[k] > 0.02]
            for u, e in zip(top, top[1:]):
                seconds, swing = (e - u) * TICK, np.ptp(beat[u : e + 1]) / 2
                # one clean stroke down and up: not a turn of the whole animal
                if not 1.8 < seconds < 8 or not 0.035 < swing < 0.35 or abs(beat[u] - beat[e]) > 0.5 * swing:
                    continue
                if not 0.3 < np.argmin(plain[u:e]) / (e - u) < 0.7:
                    continue
                s, at = u + (e - u) * np.arange(STEPS) / STEPS, np.arange(n)
                y = np.stack([np.interp(s, at, c) for c in (beat, effort / effort[u:e].mean())], 1)
                end = np.array([np.interp(e, at, c) for c in (beat, effort / effort[u:e].mean())])
                y -= np.outer(np.arange(STEPS) / STEPS, end - y[0])
                x.append(np.concatenate((y, np.full((STEPS, 1), seconds)), 1))
                cue.append([(pitch - beat)[u:e].mean(), seconds])
                names.append(whale.split()[0])
    x, cue, names = np.array(x)[:, :, None], np.array(cue), np.array(names)
    print(len(x), "strokes", dict(zip(*np.unique(names, return_counts=True))))
    # seven hundred of each whale, evenly taken over its days
    keep = np.concatenate([np.flatnonzero(names == w)[:: -(-(names == w).sum() // 700)] for w in np.unique(names)])
    np.savez(sys.argv[2], x=x[keep], cue=cue[keep], who=names[keep], channels=np.array(CHANNELS))
    print("kept", len(keep), "cue", np.quantile(cue[keep], [0.05, 0.5, 0.95], 0).round(2).tolist())


if __name__ == "__main__":
    main()

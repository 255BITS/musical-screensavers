"""Strides of mice on a treadmill, from reflective markers on their hips and legs.

    python -I training/gait/steam/mouse.py FOLDER WORK/mouse_cycles.npz

FOLDER holds the MOS1a_*_TRM_*MMIN.mat files (untreated mice) of
https://doi.org/10.5281/zenodo.15493339, 300 frames a second. The right side is
read: its markers were seen most. Lengths are in units of that mouse's thigh and
shank together; x is forward, z up, both from the hip.
"""

import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mat5  # noqa: E402

STEPS, RATE = 32, 300
CHANNELS = ["knee x", "knee z", "ankle x", "ankle z", "hip up", "back up", "back x", "stride", "seconds"]


def filled(v, most=9):
    """Gaps of up to `most` frames closed by straight lines; longer ones stay."""
    ok = np.isfinite(v)
    if ok.sum() < 2:
        return v
    at = np.arange(len(v))
    out = np.interp(at, at[ok], v[ok])
    edge = np.flatnonzero(np.diff(np.concatenate(([1], ok, [1])).astype(int)))
    for a, b in zip(edge[::2], edge[1::2]):
        if b - a > most:
            out[a:b] = np.nan
    return out


def soft(v, n=7):
    k = np.hanning(n + 2)[1:-1]
    return np.convolve(np.pad(v, n // 2, mode="edge"), k / k.sum(), "valid")


def markers(path):
    held = next(iter(mat5.load(path).values()))["Trajectories"]["Labeled"]
    data = held["Data"]
    return {name: np.stack([filled(data[i, c]) for c in (0, 2)], 1) for i, name in enumerate(held["Labels"])}


def main():
    x, cue, who = [], [], []
    for path in sorted(Path(sys.argv[1]).glob("*TRM*MMIN.mat")):
        name, speed = re.search(r"MOS1a_S\d+_(M\d+)_.*TRM_(\d+)MMIN", path.name).groups()
        belt = float(speed) * 1000 / 60  # mm a second
        m = markers(path)
        hip, crest, back, knee, ankle = (m["right_" + k] for k in ("hip", "coord", "back", "knee", "ankle"))
        ok = np.isfinite(np.concatenate((hip, back, knee, ankle), 1)).all(1) & (back[:, 0] - hip[:, 0] > 12)
        if ok.sum() < 60:
            continue
        unit = np.median(np.hypot(*(knee - hip)[ok].T)) + np.median(np.hypot(*(ankle - knee)[ok].T))
        runs = np.split(np.flatnonzero(ok), np.flatnonzero(np.diff(np.flatnonzero(ok)) > 1) + 1)
        n = 0
        for run in runs:
            if len(run) < 45:
                continue
            part = lambda v: np.stack([soft(v[run, 0]), soft(v[run, 1])], 1)
            h, b, k, a = part(hip), part(back), part(knee), part(ankle)
            swing = a[:, 0] - h[:, 0]
            # a stride starts where the ankle is furthest forward
            top = [i for i in range(1, len(run) - 1) if swing[i] == swing[max(0, i - 14) : i + 15].max()]
            for u, e in zip(top, top[1:]):
                seconds = (e - u) / RATE
                reach = np.ptp(swing[u:e])
                drift = (h[e, 0] - h[u, 0]) / seconds
                if not 0.09 < seconds < 0.45 or reach < 0.3 * unit or abs(drift) > 0.5 * belt:
                    continue
                if abs(swing[u] - swing[e]) > 0.3 * reach:
                    continue
                s = u + (e - u) * np.arange(STEPS) / STEPS
                at = np.arange(len(run))
                rows = np.stack(
                    [k[:, 0] - h[:, 0], k[:, 1] - h[:, 1], a[:, 0] - h[:, 0], a[:, 1] - h[:, 1], h[:, 1], b[:, 1], b[:, 0] - h[:, 0]],
                    1,
                ) / unit
                y = np.stack([np.interp(s, at, r) for r in rows.T], 1)
                end = np.array([np.interp(e, at, r) for r in rows.T])
                y -= np.outer(np.arange(STEPS) / STEPS, end - y[0])
                # heights over the belt are kept as movement about their middle
                y[:, 4:6] -= y[:, 4:6].mean(0)
                stride = (belt + drift) * seconds / unit
                x.append(np.concatenate((y, np.full((STEPS, 1), stride), np.full((STEPS, 1), seconds)), 1))
                cue.append([(belt + drift) / unit])
                who.append(name)
                n += 1
        print(path.name.split("MATLAB__")[-1], "unit", round(float(unit), 1), "strides", n)
    x, cue, who = np.array(x)[:, :, None], np.array(cue), np.array(who)
    print(len(x), "strides", dict(zip(*np.unique(who, return_counts=True))))
    for i, c in enumerate(CHANNELS):
        print("%-9s" % c, x[:, ::4, 0, i].mean(0).round(2), "spread", x[:, :, 0, i].std(0).mean().round(3))
    # Every mouse counts alike: at most 160 of its strides, evenly taken; two of
    # the nine were hardly seen and are left out.
    mice = [w for w in np.unique(who) if (who == w).sum() > 20]
    keep = np.concatenate([np.flatnonzero(who == w)[:: max(1, -(-(who == w).sum() // 160))] for w in mice])
    np.savez(sys.argv[2], x=x[keep], cue=cue[keep], who=who[keep], channels=np.array(CHANNELS))
    print("kept", len(keep), "speeds", np.quantile(cue[keep], [0.05, 0.5, 0.95]).round(1), "stride", np.quantile(x[keep, 0, 0, 7], [0.05, 0.5, 0.95]).round(2))


if __name__ == "__main__":
    main()

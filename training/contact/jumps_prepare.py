"""Full-length body heights of recorded jumps, from the raw C3D files.

    python -I training/contact/jumps_prepare.py CROWDS OUT.npz

CROWDS holds calisti_cmj/x/*.c3d and scripts/c3d.py (our own minimal reader,
crowds). crowds/clean/cmj_body.npz
stops 2 s after take-off, which is about 1.55 s after touchdown and coarser than
the markers, so the landing is cut from the 250 Hz files here.
"""

import importlib.util
import sys
from pathlib import Path

import numpy as np

MARKERS = [["LASI", "RASI", "LPSI", "RPSI"], ["LFHD", "RFHD", "LBHD", "RBHD"], ["LWRA", "LWRB", "RWRA", "RWRB"], ["LTOE", "RTOE"]]


def main(root, out):
    spec = importlib.util.spec_from_file_location("c3d", root / "scripts/c3d.py")
    c3d = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(c3d)
    trials, meta, people, skipped = [], [], {}, []
    for path in sorted((root / "calisti_cmj/x").glob("*.c3d")):
        rate, labels, x, units = c3d.read_points(str(path))
        try:
            assert units == "mm" and rate == 250
            parts = [np.stack([x[:, labels.index(m), 2] for m in group]) / 1000 for group in MARKERS]
        except (AssertionError, ValueError):
            skipped.append(path.name)
            continue
        with np.errstate(all="ignore"):
            z = np.stack([np.nanmean(p, 0) for p in parts], 1)  # pelvis, head, wrist, toe
        n = int(0.4 * rate)
        stand = np.nanmedian(z[:n], 0)
        h = z - stand
        toe = np.nanmin(parts[3], 0) - np.nanmedian(np.nanmin(parts[3], 0)[:n])
        air = np.r_[False, toe > 0.04, False].astype(int)
        runs = zip(np.flatnonzero(np.diff(air) == 1), np.flatnonzero(np.diff(air) == -1))
        runs = [(a, b) for a, b in runs if a > rate and (b - a) / rate > 0.15 and np.nanmax(h[a:b, 0]) > 0.05]
        if not runs:
            skipped.append(path.name)
            continue
        a, b = max(runs, key=lambda r: np.nanmax(h[r[0] : r[1], 0]))
        down = np.flatnonzero(toe[b:] < 0.02)
        touch = b + int(down[0]) if len(down) and down[0] < 0.1 * rate else b
        trials.append(h.astype(np.float32))
        person = people.setdefault(path.name.split("_")[0], len(people))
        meta.append((person, a, touch, stand[1]))
    long = max(len(t) for t in trials)
    h = np.full((len(trials), long, 4), np.nan, np.float32)
    for i, t in enumerate(trials):
        h[i, : len(t)] = t
    meta = np.array(meta)
    np.savez_compressed(
        out,
        h=h,
        frames=np.array([len(t) for t in trials]),
        person=meta[:, 0].astype(np.int16),
        takeoff=meta[:, 1].astype(np.int32),
        touchdown=meta[:, 2].astype(np.int32),
        head_standing_m=meta[:, 3].astype(np.float32),
        rate=250,
    )
    after = (np.array([len(t) for t in trials]) - meta[:, 2]) / 250
    before = meta[:, 1] / 250
    print(len(trials), "jumps", len(people), "people; skipped", len(skipped))
    print("standing head marker, m", np.percentile(meta[:, 3], [1, 50, 99]).round(3))
    print("s after touchdown", np.percentile(after, [0, 5, 25, 50, 95]).round(2), "s before take-off", np.percentile(before, [0, 5, 50]).round(2))


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))

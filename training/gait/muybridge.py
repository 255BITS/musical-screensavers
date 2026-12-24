"""Whole strides of galloping and cantering horses from Muybridge's plates.

    python -B training/gait/muybridge.py OUT.npz

The points in marks_*.py were marked by eye on public-domain scans of Animal
Locomotion (1887, Wellcome Collection). Rows are laid out as in imu.py. Legs go
by their part in the gait: trailing hind, trailing fore, leading hind, leading
fore, so that 0 1 2 3 land where LH LF RH RF are kept for walk and trot.

The camera of each frame stands elsewhere along the track, so everything is
read against the horse's own trunk and the ground under it.
"""

import importlib
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
N = 32

# seconds is the time of one stride. It is on record for no plate as such: the
# two for Annie G. are those of timed prints of her with a jockey, the others
# are ordinary values for the gait, and only the speed depends on them.
PLATES = {
    "626": dict(horse="Annie G", gait="gallop", frames=15, seconds=0.44, legs=(0, 2, 1, 3)),
    "631": dict(horse="Bouquet", gait="gallop", frames=12, seconds=0.45, legs=(0, 2, 1, 3)),
    "621": dict(horse="Annie G", gait="canter", frames=12, seconds=0.56, legs=(0, 2, 1, 3)),
}


def points(plate):
    """(frames, G C and K F H of four legs, xy) in frame units, and the ground."""
    m = importlib.import_module("marks_" + plate)
    out, ground = [], []
    for i, f in enumerate(m.FRAMES):
        if plate == "626":
            kind, g, c, *legs, level = f
            to = lambda x, y: m.unit(kind, x, y)
        else:
            g, c, *legs = f
            to = lambda x, y, i=i: m.unit(i, x, y)
            level = m.GROUND
            if isinstance(level, list):
                level = to(0, level[i] + 979 * (i % 2))[1]
        row = [to(*g), to(*c)]
        for leg in legs:
            row += [to(*leg[0:2]), to(*leg[2:4]), to(*leg[4:6])]
        out.append(row)
        ground.append(level)
    return np.array(out, float), np.array(ground, float)


def cyclic(v, n=N, start=0.0):
    """Catmull-Rom through one period, from `start` frames in."""
    m = len(v)
    t = (start + np.arange(n) * m / n) % m
    i = t.astype(int)
    u = t - i
    p0, p1, p2, p3 = (v[(i + k) % m] for k in (-1, 0, 1, 2))
    return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u**2 + (3 * p1 - p0 - 3 * p2 + p3) * u**3)


def runs(on):
    """Start and length of the longest run of a cyclic mask."""
    m = len(on)
    best = (0, 0)
    for s in range(m):
        if on[s] and not on[s - 1]:
            k = 0
            while k < m and on[(s + k) % m]:
                k += 1
            best = max(best, (k, s))
    return best[1], best[0]


def stride(plate):
    spec = PLATES[plate]
    p, ground = points(plate)
    m = spec["frames"] or len(p)
    p, ground = p[:m], ground[:m]
    g, c = p[:, 0], p[:, 1]
    legs = p[:, 2:].reshape(m, 4, 3, 2)
    height = np.median(ground - c[:, 1])  # the croup stands about as high as the withers
    out = np.zeros((4, 4, m))
    stance, slopes, bones = [], [], []
    for slot, leg in enumerate(spec["legs"]):
        knee, fet, hoof = (legs[:, leg, k] for k in range(3))
        anchor = c[:, 0] if slot % 2 == 0 else g[:, 0]
        x = (hoof[:, 0] - anchor) / height
        y = (ground - hoof[:, 1]) / height
        start, length = runs(y < 0.06)
        idx = (start + np.arange(length)) % m
        stance.append((start, length, idx))
        if length > 1:
            slopes.append((np.polyfit(np.arange(length), x[idx], 1)[0], length))
        cannon = np.unwrap(np.arctan2(fet[:, 0] - knee[:, 0], fet[:, 1] - knee[:, 1]))
        foot = np.unwrap(np.arctan2(hoof[:, 0] - fet[:, 0], hoof[:, 1] - fet[:, 1]))
        mid = idx[len(idx) // 2]
        # lengths of the cannon and of fetlock to hoof tip, and how the latter stands
        bones.append((np.median(np.hypot(*(fet - knee).T)) / height, np.median(np.hypot(*(hoof - fet).T)) / height,
                      np.median(foot[idx])))
        out[slot] = x - x[mid], np.clip(y, 0, None), cannon - cannon[mid], foot - np.median(foot[idx])
    # a planted hoof goes backward at the speed of the body
    speed = -np.average([s for s, _ in slopes], weights=[n for _, n in slopes])  # per frame
    first = stance[0][0] - 0.5  # phase 0 is the first hind hoof landing
    rows = np.array([[cyclic(out[l, k], start=first) for k in range(4)] for l in range(4)])
    rows[:, 1] = np.clip(rows[:, 1], 0, None)
    rise = lambda q: (ground - q[:, 1]) / height - np.mean((ground - q[:, 1]) / height)
    pitch = np.arctan2(c[:, 1] - g[:, 1], g[:, 0] - c[:, 0])
    body = np.array([cyclic(v, start=first) for v in (rise(g), rise(c), pitch - pitch.mean(), pitch - pitch.mean())])
    on = np.array([((s - 0.5 - first) / m) % 1 for s, _, _ in stance])
    duty = np.array([min(n, m - 1) / m for _, n, _ in stance])
    bones = np.array([np.mean(bones[0::2], 0), np.mean(bones[1::2], 0)])  # hind, fore
    return dict(legs=rows, bones=bones, body=body, on=on, duty=duty, length=speed * m, seconds=spec["seconds"],
                horse=spec["horse"], gait=spec["gait"], plate=plate, first=first)


def main(out):
    rows = []
    for plate in PLATES:
        if not (Path(__file__).parent / ("marks_%s.py" % plate)).exists():
            continue
        r = stride(plate)
        rows.append(r)
        meters = r["length"] * 1.55  # a light horse of about 1.55 m
        print(" bones hind fore (cannon, pastern, angle)", np.round(r["bones"], 3).tolist())
        print(plate, r["horse"], r["gait"], "length H %.2f" % r["length"], "speed m/s %.1f" % (meters / r["seconds"]),
              "on", np.round(r["on"], 2), "duty", np.round(r["duty"], 2))
    np.savez_compressed(out, **{k: np.array([r[k] for r in rows]) for k in rows[0]})


if __name__ == "__main__":
    main(sys.argv[1])

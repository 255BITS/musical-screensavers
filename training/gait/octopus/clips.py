"""The tracked arms of three crawling octopuses, clip by clip.

Points were tracked by the authors of "In situ light-field imaging of octopus
locomotion reveals simplified control" (Nature 2025); the tables are
tracking_data.zip of https://doi.org/10.5281/zenodo.10795493 (CC BY 4.0). Which
points lie along which arm, in order from the body out, and the frame at which
the arm let go of the ground, are taken from the authors' own notes in
https://github.com/bioinspirlab/octopus-3d-tracking.
"""

import csv
from pathlib import Path

import numpy as np

RATE = 60  # pictures a second

# animal, arm, table, points on the ground, points along the arm, frame of
# release, frame of touching down if known, how far out the foot is (mm along the
# arm from the first point), median cycle of that arm (s)
CLIPS = [
    ("O10", "L1", "O10_6946", [7, 8, 9, 10, 11, 12, 13], [1, 2, 3, 4, 5, 6], 177, None, 68, 54),
    ("O10", "R1", "O10_7875", [12, 13, 14], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 249, None, 82, 54),
    ("O14", "L1", "O14_24216", [1, 2, 3, 4, 5, 6], [12, 35, 34, 11, 30, 10, 31, 9, 32, 8, 33, 7], 2221, None, 110, 51),
    ("O14", "L2", "O14_24216", [1, 2, 3, 4, 5, 6], [13, 14, 15, 16, 17, 18, 19, 20, 21], 6491, 2900, 172, 52),
    ("O14", "L3", "O14_24216", [1, 2, 3, 4, 5, 6], [22, 27, 23, 28, 24, 25, 29, 26], 7997, 6148, 58, 44),
    ("O15", "R3", "1611_7882", [1, 2, 3], [37, 4, 5, 6, 7, 8, 9, 14, 10, 15, 11, 13, 12], 1564, None, 98, 36.4),
    ("O15", "R3", "1611_11589", [8, 9, 10, 11, 12, 13], [21, 1, 2, 3, 4, 5, 6, 7], 620, -1022, 143, 36.4),
    ("O15", "L3", "1611_13209", [5, 6, 7, 8, 9, 10, 11, 12], [13, 14, 23, 22, 15, 16, 17, 18, 19, 21, 20], 383, -1049, 92, 36.4),
    ("O15", "L4", "1611_13209", [5, 6, 7, 8, 9, 10, 11, 12], [24, 28, 25, 26, 27, 30, 29, 32, 31], 997, -293, None, 39.2),
    ("O15", "L1", "1611_15512", [1, 9, 13, 14], [2, 3, 4, 5, 6, 7, 8, 10, 19, 17, 11, 12, 15, 18, 16], 680, None, None, 63.3),
    ("O15", "L2", "1611_19083", [9, 10, 11, 12, 13, 38], [1, 27, 2, 28, 43, 3, 29, 8, 39, 30, 4, 40, 34, 5, 31, 33, 6, 32, 7], 950, None, None, 40.1),
    ("O15", "L3", "1611_19083", [9, 10, 11, 12, 13, 38], [20, 41, 42, 21, 22, 36, 23, 35, 24, 25, 37, 26], 2935, 925, None, 36.4),
    ("O15", "L2", "1611_22417", [8, 9, 10], [12, 13, 14, 15, 16, 17, 18, 19, 36, 23, 20, 37, 21, 22], 811, None, None, 40.1),
    ("O15", "L3", "1611_22417", [8, 9, 10], [24, 39, 43, 42, 40, 25, 41, 26, 51, 27, 28, 29, 50, 30, 31], 2917, 750, None, 36.4),
    ("O15", "L4", "1611_22417", [8, 9, 10], [44, 58, 45, 57, 46, 49, 47, 48, 52, 53, 54, 55, 56], 1705, 125, None, 39.2),
]


# share of the median cycle an arm is on the ground, by pair (figure 3d of the paper, O15)
DUTY = {"1": 0.45, "2": 0.64, "3": 0.74, "4": 0.71}
MM = 0.1287  # a pixel of the orthographic pictures
SWING = 0.35  # phase: 0 lets go, SWING touches down, 1 lets go again
STATIONS = np.array([-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75])  # along the arm, foot at 0, first point at -1


def table(folder, name):
    """Points (pictures x points x 2) in mm, up is up."""
    rows = list(csv.reader(open(Path(folder) / f"DLTdv8_data_{name}xypts.csv")))
    wide = len(rows[0]) // 2 * 2
    a = np.array([[float(v) if v not in ("", "NaN") else np.nan for v in r[:wide]] for r in rows[1:]])
    return a.reshape(len(a), -1, 2) * MM * [1, -1]


def bridged(v, longest=100, half=12):
    """One coordinate over time: outliers dropped, short gaps bridged, jitter smoothed."""
    v = v.copy()
    seen = np.flatnonzero(np.isfinite(v))
    if len(seen) < 30:
        return np.full_like(v, np.nan)
    out = np.interp(np.arange(len(v)), seen, v[seen])
    padded = np.pad(out, 3, mode="edge")
    out = np.median(np.stack([padded[k : k + len(v)] for k in range(7)]), 0)
    window = np.hanning(2 * half + 1)
    out = np.convolve(np.pad(out, half, mode="edge"), window / window.sum(), "valid")
    out[: seen[0]] = out[seen[-1] + 1 :] = np.nan
    for a, b in zip(seen[:-1], seen[1:]):
        if b - a > longest:
            out[a + 1 : b] = np.nan
    return out


def steady(folder, name, ground, line):
    """The arm's points with the camera's own movement taken out."""
    p = table(folder, name)
    g = p[:, [i - 1 for i in ground]]
    drift = np.nanmedian(g - np.nanmedian(g, 0), 1)
    a = p[:, [i - 1 for i in line]]
    for c in (0, 1):
        seen = np.flatnonzero(np.isfinite(drift[:, c]))
        a[:, :, c] -= np.interp(np.arange(len(p)), seen, drift[seen, c])[:, None]
    return np.stack([np.stack([bridged(a[:, k, c]) for k in range(a.shape[1])], 1) for c in (0, 1)], 2)


# frames at which a clip shows the arm touching down again after its release
AGAIN = {("O15", "L3", "1611_13209"): 829}


def phase(frames, pair, off, on, cycle, again=None):
    """0 to SWING in the air, SWING to 1 on the ground; past 1 the next step."""
    stance = off - on if on is not None else DUTY[pair] * cycle * RATE
    swing = (1 - DUTY[pair]) * cycle * RATE
    p = 1 + (frames - off) / stance * (1 - SWING)
    p = np.where(p < SWING, SWING + (frames - (off - stance)) / swing * SWING, p)
    p = np.where(frames >= off, 1 + (frames - off) / (again - off if again else swing) * SWING, p)
    return np.where((p < 0) | (p > 1 + SWING), np.nan, p)


def lines(folder):
    """Each clip as (who, arm, phase, line): the eight stations of the arm from
    the first tracked point out, in its own length to the foot, +x the way the
    animal goes, from the first point; nan where nothing was tracked."""
    out = []
    feet = {}
    for who, arm, name, ground, line, off, on, foot, cycle in CLIPS:
        a = steady(folder, name, ground, line)
        gap = np.nanmedian(np.linalg.norm(np.diff(a, axis=1), axis=2), 0)
        along = np.r_[0, np.cumsum(np.where(np.isfinite(gap), gap, 0))]
        frames = np.arange(len(a))
        start = on if on is not None else off - DUTY[arm[1]] * cycle * RATE
        standing = (frames > start + 30) & (frames < off - 60)
        fine = np.linspace(0, along[-1], 121)
        still = still_place(a, along, fine, standing)
        # a clip which shows too little of the stance takes the place from the
        # other clip of the same marks, or from the authors' note
        key = (name, tuple(line))
        if still is None:
            still = feet.get(key) or (None if foot is None else min(foot, along[-1]))
        else:
            feet[key] = still
        out.append(dict(who=who, arm=arm, name=name, a=a, along=along, off=off, on=on, cycle=cycle, foot=still, key=key))
    for clip in out:
        clip["foot"] = clip["foot"] or feet[clip["key"]]
        a, foot = clip["a"], clip["foot"]
        # the way the animal goes: where the first point goes over the clip
        seen = np.flatnonzero(np.isfinite(a[:, 0, 0]))
        few = max(1, len(seen) // 10)
        way = a[seen[-few:], 0].mean(0) - a[seen[:few], 0].mean(0)
        way /= np.linalg.norm(way)
        side = np.array([-way[1], way[0]])
        frames = np.arange(len(a))
        at = (STATIONS + 1) * foot
        line = np.full((len(a), len(at), 2), np.nan)
        for t in frames:
            some = np.isfinite(a[t, :, 0])
            if some.sum() < 2:
                continue
            place = np.stack([np.interp(at, clip["along"][some], a[t, some, c], left=np.nan, right=np.nan) for c in (0, 1)], 1)
            line[t] = place
        rel = (line - line[:, :1]) / foot
        # the body is over the foot, not under it
        if np.nanmedian(rel[:, 4] @ side) > 0:
            side = -side
        clip["line"] = np.stack((rel @ way, rel @ side), 2)
        clip["base"] = np.stack((a[:, 0] @ way, a[:, 0] @ side), 1) / foot
        clip["phase"] = phase(frames, clip["arm"][1], clip["off"], clip["on"], clip["cycle"], AGAIN.get((clip["who"], clip["arm"], clip["name"])))
        clip["way"] = way
    return out


def still_place(a, along, fine, standing):
    """The place on the arm which stays where it is while the arm stands (mm)."""
    path = np.full((len(a), len(fine), 2), np.nan)
    for t in np.flatnonzero(standing):
        seen = np.isfinite(a[t, :, 0])
        if seen.sum() > 1:
            for c in (0, 1):
                path[t, :, c] = np.interp(fine, along[seen], a[t, seen, c], left=np.nan, right=np.nan)
    step = np.linalg.norm(path[60:] - path[:-60], axis=2)
    enough = np.isfinite(step).sum(0) > 180
    if not enough.any():
        return None
    speed = np.where(enough, np.nanmedian(np.where(np.isfinite(step), step, np.nan), 0), np.inf)
    k = int(np.argmin(speed))
    return float(fine[k]) if speed[k] < 2.5 and fine[k] > 40 else None


if __name__ == "__main__":
    import sys

    for c in lines(sys.argv[1]):
        seen = np.isfinite(c["line"][:, 4, 0])
        p = c["phase"][seen]
        print(c["who"], c["arm"], c["name"], "foot", round(c["foot"]), "phases", np.nanmin(p).round(2), np.nanmax(p).round(2),
              "pictures", int(seen.sum()), "stations", (np.isfinite(c["line"][:, :, 0]).mean(0) * 100).round().astype(int), "way", c["way"].round(2))

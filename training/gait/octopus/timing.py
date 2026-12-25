"""When each arm of a crawling octopus stood on the ground: read back from the
phase diagram (figure 3b) of "In situ light-field imaging of octopus locomotion
reveals simplified control", Nature 2025, https://doi.org/10.1038/s41586-025-09379-z,
CC BY 4.0. One animal (O15), 12 minutes, eight arms.

    pdftoppm -f 4 -l 4 -r 600 -png paper.pdf page
    python -I training/gait/octopus/timing.py page-04.png WORK
"""

import sys
from pathlib import Path

import numpy as np

ARMS = ["L1", "L2", "L3", "L4", "R4", "R3", "R2", "R1"]  # rows of the figure, from the top
FROM, TO = 144, 712  # seconds of crawling
SWING = 0.35  # phase: 0 lets go, SWING touches down, 1 lets go again


def states(picture):
    """Each arm's state every half second: 1 down, 0 up, nan not known."""
    from PIL import Image

    Image.MAX_IMAGE_PIXELS = None
    a = np.asarray(Image.open(picture).convert("RGB")).astype(int)
    scale = a.shape[1] / 1654  # the figure was measured on a page 1654 wide
    left, right = 643.7 * scale, 1537.2 * scale  # 0 and 700 s on the axis
    top, tall = 157.5 * scale, 39.72 * scale
    seconds = np.arange(0, TO + 0.1, 0.5)
    out = np.full((len(ARMS), len(seconds)), np.nan)
    for i in range(len(ARMS)):
        band = a[int(top + (i + 0.3) * tall) : int(top + (i + 0.7) * tall)]
        for k, s in enumerate(seconds):
            x = left + (right - left) * s / 700
            v = band[:, int(x - scale * 0.2) : int(x + scale * 0.2) + 2].reshape(-1, 3)
            red = v[:, 0] - v[:, 1] > 60
            if red.mean() > 0.4:
                out[i, k] = -1  # under a red frame line: taken from beside it
                continue
            light = v[~red].mean()
            out[i, k] = 1 if light < 80 else 0 if light > 238 else np.nan
        row = out[i]
        for k in np.flatnonzero(row == -1):
            before = next((row[j] for j in range(k - 1, -1, -1) if row[j] != -1), np.nan)
            row[k] = before
        # an edge between two states is not a hidden stretch
        k = 0
        while k < len(row):
            n = k
            while n < len(row) and np.isnan(row[n]):
                n += 1
            if 0 < n - k <= 3 and k and n < len(row):
                row[k:n] = row[n]
            k = n + 1
    return seconds, out


def events(seconds, row):
    """(second, 'on' or 'off') where the state is seen to change."""
    out = []
    for k in range(1, len(row)):
        if row[k - 1] == 0 and row[k] == 1:
            out.append((seconds[k], "on"))
        if row[k - 1] == 1 and row[k] == 0:
            out.append((seconds[k], "off"))
    return out


def turns(seconds, row):
    """The arm's phase, unwrapped: straight lines between what was seen. Through
    a stretch where the arm was hidden it goes on at the arm's own middle pace."""
    seen = events(seconds, row)
    if len(seen) < 4:
        return None  # an arm held in the air, feeling ahead
    knots, turn = [], 0
    pairs = [(b[0] - a[0]) for a, b in zip(seen[:-2], seen[2:]) if a[1] == b[1] and b[0] - a[0] < 90]
    cycle = float(np.median(pairs))
    for when, what in seen:
        want = 0 if what == "off" else SWING
        if not knots:
            turn = want
        else:
            step = (want - turn) % 1 or 1
            passed = (when - knots[-1][0]) / cycle
            turn += step + max(0, round(passed - step))  # whole rounds that were hidden
        knots.append((when, turn))
    t, v = np.array(knots).T
    out = np.interp(seconds, t, v)
    out = np.where(seconds < t[0], v[0] + (seconds - t[0]) / cycle, out)
    return np.where(seconds > t[-1], v[-1] + (seconds - t[-1]) / cycle, out), cycle


if __name__ == "__main__":
    seconds, state = states(sys.argv[1])
    crawl = seconds >= FROM
    phase, cycles = [], []
    for name, row in zip(ARMS, state):
        got = turns(seconds[crawl], row[crawl])
        p, cycle = got if got else (np.full(crawl.sum(), SWING / 2), np.nan)
        phase.append(p)
        cycles.append(cycle)
        ev = events(seconds[crawl], row[crawl])
        print(name, "down %.2f" % np.nanmean(row[crawl]), "hidden %.2f" % np.isnan(row[crawl]).mean(), "changes", len(ev), "cycle", cycle,
              "phase says down %.2f" % ((p % 1) >= SWING).mean(), "agrees %.2f" % np.nanmean(((p % 1 >= SWING) == row[crawl])[np.isfinite(row[crawl])]))
    count = np.nansum(state[:, crawl], 0)
    print("arms down", np.percentile(count, [5, 25, 50, 75, 95]))
    np.savez(Path(sys.argv[2]) / "octopus_timing.npz", seconds=seconds[crawl], state=state[:, crawl], phase=np.array(phase), arms=ARMS, cycle=cycles)

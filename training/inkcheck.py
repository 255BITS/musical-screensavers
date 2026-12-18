"""Check the visible prefix of each title generator against its detached strokes.

Work at the resolution of the training mask. Putting every point in the
main letter can still give a good aggregate score on an accented vowel.
Test each island independently, before motion, lighting or blur.
"""

import math

import numpy as np


def islands(bitmap):
    # A low threshold retains hairlines. The empty border lets diagonal
    # neighbours cross rows without wrapping around the sides.
    ink = np.pad(bitmap >= 32, 1)
    labels = np.zeros(ink.size, dtype=np.int32)
    width = ink.shape[1]
    remaining = set(np.flatnonzero(ink).tolist())
    offsets = (-width - 1, -width, 1 - width, -1, 1, width - 1, width, width + 1)
    count = 0
    while remaining:
        count += 1
        stack = [remaining.pop()]
        while stack:
            cell = stack.pop()
            labels[cell] = count
            for delta in offsets:
                neighbour = cell + delta
                if neighbour in remaining:
                    remaining.remove(neighbour)
                    stack.append(neighbour)
    if not count:
        raise ValueError("No ink in mark")
    return labels.reshape(ink.shape)[1:-1, 1:-1], count


def prefixes(bitmap, points, layout, size=192):
    """Return (fewest grains, worst coverage, overall coverage) at each size."""
    labels, count = islands(bitmap)
    rows, cols = labels.shape
    # Match grains() in pressure.js and cloud() in phrase.js. Every
    # detached area needs deposits *inside* its own silhouette. Measure
    # its coverage with only those deposits, independent of other marks.
    width, height = np.float32(layout[-2:]).tolist()
    order = (1301 * np.arange(len(points))) % len(points)
    xy = (points[order] / 1.7 + 0.5) * [cols, rows]
    x, y = np.floor(xy).astype(int).T
    inside = (x >= 0) & (x < cols) & (y >= 0) & (y < rows)
    owner = np.zeros(len(x), dtype=np.int32)
    owner[inside] = labels[y[inside], x[inside]]
    report = {}
    for em in (32, 48):
        n = min(len(points), math.ceil(62 + em * em * 0.59 * width * height))
        # A square neighbourhood close to the size of one printed grain.
        r = round(1.65 * size / 48)
        support, coverage, lit = [], [], 0
        for i in range(1, count + 1):
            active = owner[:n] == i
            support.append(int(active.sum()))
            mask = labels == i
            marks = np.zeros_like(labels)
            marks[y[:n][active], x[:n][active]] = 1
            sums = np.pad(marks, (r + 1, r)).cumsum(0).cumsum(1)
            d = 2 * r + 1
            square = sums[d:, d:] - sums[:-d, d:] - sums[d:, :-d] + sums[:-d, :-d]
            near = (square[mask] != 0).sum()
            coverage.append(float(near / mask.sum()))
            lit += int(near)
        report[em] = (
            min(support),
            round(min(coverage), 6),
            round(lit / int((labels > 0).sum()), 6),
        )
    return count, report

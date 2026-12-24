"""Shared: trace a mask of lines into strokes, and measure along them what the
thing did round its own smoothed course.  Needs numpy, scipy, PIL (py20)."""
import numpy as np
from scipy.ndimage import convolve, distance_transform_edt as edt, gaussian_filter1d, label, map_coordinates


def thin(mask):
    m = np.pad(mask, 1).astype(np.uint8)
    while True:
        before = m.sum()
        for turn in (0, 1):
            r = lambda y, x: np.roll(m, (-y, -x), (0, 1))
            p = [r(-1, 0), r(-1, 1), r(0, 1), r(1, 1), r(1, 0), r(1, -1), r(0, -1), r(-1, -1)]
            many = sum(p)
            turns = sum((p[i] == 0) & (p[(i + 1) % 8] == 1) for i in range(8))
            a, b = ((0, 2, 4), (2, 4, 6)) if turn == 0 else ((0, 2, 6), (0, 4, 6))
            off = (m == 1) & (many >= 2) & (many <= 6) & (turns == 1)
            off &= (p[a[0]] * p[a[1]] * p[a[2]] == 0) & (p[b[0]] * p[b[1]] * p[b[2]] == 0)
            m[off] = 0
        if m.sum() == before:
            return m[1:-1, 1:-1] > 0


def strokes(line, spur):
    """Chains of the skeleton that go straight on through junctions.
    Returns lists of (y, x) and whether each end is free."""
    pts = set(zip(*np.nonzero(line)))
    near = lambda p: [(p[0] + a, p[1] + b) for a, b in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)) if (p[0] + a, p[1] + b) in pts]
    degree = {p: len(near(p)) for p in pts}
    used, out = set(), []
    def walk(start):
        path = [start]
        used.add(start)
        while True:
            p = path[-1]
            free = [q for q in near(p) if q not in used]
            if not free:
                break
            if len(path) > 1:
                k = min(len(path) - 1, 6)
                d = np.subtract(p, path[-1 - k]).astype(float)
                d /= np.linalg.norm(d) + 1e-9
                def ahead(q):
                    e = np.subtract(q, p).astype(float)
                    return float(d @ e / np.linalg.norm(e))
                q = max(free, key=ahead)
            else:
                q = free[0]
            # The other pixels of a junction stay for the branches.
            path.append(q)
            used.add(q)
        return path
    for p in sorted(pts, key=lambda p: (degree[p] != 1, p)):
        if p in used:
            continue
        path = walk(p)
        if degree[p] != 1:
            back = walk_from(p, near, used)
            path = back[::-1] + path
        if len(path) >= spur:
            out.append((np.array(path, float), degree[tuple(map(int, path[0]))] <= 1, degree[tuple(map(int, path[-1]))] <= 1))
    return out


def walk_from(p, near, used):
    path = []
    while True:
        free = [q for q in near(p) if q not in used]
        if not free:
            return path
        p = free[0]
        path.append(p)
        used.add(p)


def resample(path, step, smooth=0.0):
    if smooth:
        path = np.stack([gaussian_filter1d(path[:, i], smooth, mode="nearest") for i in (0, 1)], 1)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))]
    if s[-1] < step * 3:
        return None
    at = np.arange(0, s[-1], step)
    return np.stack([np.interp(at, s, path[:, i]) for i in (0, 1)], 1)


def tangents(p):
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    n = np.stack((t[:, 1], -t[:, 0]), 1)  # in (y, x): to the left of travel
    return t, n


def extents(field, p, n, reach, thresh=0.5):
    """How far the stuff reaches from the guide to each side: the nearest run of
    it across the normal."""
    r = np.arange(-reach, reach + 0.5, 0.5)
    at = p[:, None] + r[None, :, None] * n[:, None]
    v = map_coordinates(field.astype(float), [at[..., 0], at[..., 1]], order=1) > thresh
    lo, hi = np.zeros(len(p)), np.zeros(len(p))
    ok = np.zeros(len(p), bool)
    mid = len(r) // 2
    for i, row in enumerate(v):
        if not row.any():
            continue
        idx = np.nonzero(row)[0]
        j = idx[np.argmin(np.abs(idx - mid))]
        if abs(j - mid) * 0.5 > reach * 0.35:
            continue
        a = b = j
        while a > 0 and row[a - 1]:
            a -= 1
        while b < len(r) - 1 and row[b + 1]:
            b += 1
        if a == 0 or b == len(r) - 1:
            continue
        lo[i], hi[i], ok[i] = r[a] - 0.25, r[b] + 0.25, True
    return lo, hi, ok

"""One sample: what a traced line did in a short window round its own smoothed
course, given that course and what came just before.  The same numbers are made
for a title's letters in src/radio/grown.js."""
import numpy as np
from stone_trace import extents, resample, tangents

W = 6  # steps in a window
V = 2  # numbers of a step: offset from the course, half width
COND = 8 + V * W + 1  # course, previous window, whether there is one


def course(p, i, n, step_free, end_free, step):
    """p: guide points (y, x), i: first step of the window, n: all steps.  step in capitals."""
    t = p[min(n - 1, i + W)] - p[max(0, i - 1)]
    t = t / (np.linalg.norm(t) + 1e-9)
    dy, dx = t
    a = p[min(n - 1, i)] - p[max(0, i - W)]
    b = p[min(n - 1, i + 2 * W - 1)] - p[min(n - 1, i + W - 1)]
    turn = 0.0
    if np.linalg.norm(a) > 1e-6 and np.linalg.norm(b) > 1e-6:
        turn = float(np.arctan2(a[1] * b[0] - a[0] * b[1], a[0] * b[0] + a[1] * b[1]))
    return [2 * dx * dy, dx * dx - dy * dy, float(np.clip(turn, -1.6, 1.6)),
            min(1.0, i * step / 0.4), min(1.0, max(0, n - i - W) * step / 0.4),
            float(step_free), float(end_free), min(1.0, n * step / 1.5)]


def oriented(path, free0, free1):
    """Walk every stroke the same way: downwards, or to the right if it lies flat."""
    d = path[-1] - path[0]  # (y, x)
    if d[0] + 0.5 * d[1] < 0:
        return path[::-1], free1, free0
    return path, free0, free1


def windows(p, values, free0, free1, step, stride=2):
    """(cond, window) pairs of one stroke; values: n x 2 (offset, half width) in capitals, nan where unknown."""
    n = len(p)
    for i in range(0, n - W + 1, stride):
        v = values[i:i + W]
        if np.isnan(v).any():
            continue
        prev = values[i - W:i] if i >= W else None
        has = prev is not None and not np.isnan(prev).any()
        c = course(p, i, n, free0, free1, step) + list(prev.ravel() if has else np.zeros(V * W)) + [float(has)]
        yield np.array(c, np.float32), v.astype(np.float32).ravel()

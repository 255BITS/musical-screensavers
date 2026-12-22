"""Draw the pictures of the scene "epicycle", each as ONE closed line.

A picture is a body (a union of soft shapes, only its outline is kept) with
loops and strokes spliced into the line: the pen leaves the outline, draws an
eye and comes back the way it went. The scene fills by winding number, so a
loop drawn with the outline (+1) becomes a second color and one drawn against
it (-1) a hole. Every point remembers the limb it lies on, so the scene can
move the picture before it takes the Fourier transform.

    python -B training/epicycles.py --look build/epicycles.png   # with 12, 60 and 240 circles
    python -B training/epicycles.py                              # writes the JS module
"""

import argparse
import base64
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src/radio/wonders/epicycle-lines.js"
COUNT = 1024
HALF = 700  # pixels to one unit
PAD = 1.45


def smooth(points, closed=True, n=16):
    p = np.asarray(points, float)
    m = len(p)
    out = []
    for i in range(m if closed else m - 1):
        a, b, c, d = (p[(i + k) % m] if closed else p[min(max(i + k, 0), m - 1)] for k in (-1, 0, 1, 2))
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    if not closed:
        out.append(p[-1])
    return np.array(out)


def ellipse(x, y, a, b=None, turn=0.0, n=28):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    q = np.stack((a * np.cos(t), (b or a) * np.sin(t)), 1)
    c, s = np.cos(turn), np.sin(turn)
    return q @ np.array([[c, s], [-s, c]]) + (x, y)


def area(p):
    x, y = p.T
    return 0.5 * np.sum(x * np.roll(y, -1) - y * np.roll(x, -1))


class Line:
    def __init__(self):
        size = int(2 * PAD * HALF)
        self.mask = Image.new("1", (size, size), 0)
        self.pen = ImageDraw.Draw(self.mask)
        self.limbs = []
        self.extras = []
        self.path = None

    def px(self, p):
        return [((x + PAD) * HALF, (PAD - y) * HALF) for x, y in p]

    def body(self, points, soft=True):
        self.pen.polygon(self.px(smooth(points) if soft else points), fill=1)

    # A chain of joints with a radius at each. Its outline can bend with it.
    def limb(self, joints, name=True, soft=True):
        q = smooth(joints, False, 24) if soft else np.asarray(joints, float)
        for a, b in zip(q, q[1:]):
            for t in np.linspace(0, 1, 5 if soft else 60):
                x, y, r = a + (b - a) * t
                (u, v) = self.px([(x, y)])[0]
                r *= HALF
                self.pen.ellipse((u - r, v - r, u + r, v + r), fill=1)
        if name:
            self.limbs.append(q)

    # Give an existing stretch of the outline to a limb without drawing it.
    def bone(self, joints):
        self.limbs.append(smooth(joints, False, 24))

    def loop(self, points, sign=1, soft=True, near=None):
        p = smooth(points) if soft else np.asarray(points, float)
        if area(p) * sign < 0:
            p = p[::-1]
        self.extras.append((p, True, near))

    # Drawn there and back.
    def stroke(self, points, soft=True, near=None):
        p = smooth(points, False) if soft else np.asarray(points, float)
        self.extras.append((np.concatenate((p, p[-2::-1])), False, near))

    # One line around a pen stroke of changing width. It may cross itself.
    def ribbon(self, points):
        q = smooth(points, False, 30)
        d = np.gradient(q[:, :2], axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        n = np.stack((-d[:, 1], d[:, 0]), 1) * q[:, 2:]
        cap = [q[-1, :2] + q[-1, 2] * (np.cos(a) * n[-1] / q[-1, 2] + np.sin(a) * d[-1]) for a in np.linspace(0, np.pi, 9)[1:-1]]
        self.path = np.concatenate((q[:, :2] + n, cap, (q[:, :2] - n)[::-1]))
        self.limbs.append(q)

    def outline(self):
        m = np.asarray(self.mask)
        start = tuple(np.argwhere(m)[0])
        # Follow the border of the body, keeping the ink on one hand.
        around = [(0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1)]
        at, way, out = start, 0, []
        while True:
            out.append(at)
            for k in range(8):
                j = (way + 6 + k) % 8
                to = (at[0] + around[j][0], at[1] + around[j][1])
                if m[to]:
                    at, way = to, j
                    break
            if at == start and len(out) > 20:
                break
        p = np.array(out, float)
        k = np.exp(-np.linspace(-2, 2, 13) ** 2)
        k /= k.sum()
        p = sum(w * np.roll(p, i - 6, 0) for i, w in enumerate(k))
        p = np.stack((p[:, 1] / HALF - PAD, PAD - p[:, 0] / HALF), 1)
        return p if area(p) > 0 else p[::-1]

    def finish(self, relax=0.55):
        p = even(self.path if self.path is not None else self.outline(), 0.004)
        if self.path is None and area(p) < 0:
            p = p[::-1]
        tags = [self.tag(p)]
        # Splice from the end so the earlier places keep their numbers.
        plan = []
        for q, closed, near in self.extras:
            seek = np.asarray(near)[None] if near else q if closed else q[:1]
            d = np.linalg.norm(p[:, None] - seek[None, ::3], axis=2)
            i, j = np.unravel_index(np.argmin(d), d.shape)
            if closed and not near:
                q = np.roll(q, -3 * j, 0)
            elif closed:
                q = np.roll(q, -np.argmin(np.linalg.norm(q - p[i], axis=1)), 0)
            plan.append((i, np.concatenate((p[i][None], q, q[:1] if closed else q[-1:], p[i][None]))))
        out, last = [], 0
        for i, q in sorted(plan, key=lambda e: e[0]):
            out += [p[last : i + 1], even(q, 0.004, False)]
            last = i
        p = np.concatenate([*out, p[last:]])
        keep = np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > 1e-5]
        p = p[keep]
        # A hand slows down for small things, and so do the circles.
        d = np.roll(p, -1, 0) - p
        step = np.linalg.norm(d, axis=1)
        a = np.unwrap(np.arctan2(d[:, 1], d[:, 0]))
        bend = np.abs(np.r_[np.diff(a), 0])
        bend = np.minimum(bend, 1.2)
        k = np.exp(-np.linspace(-2, 2, 41) ** 2)
        bend = np.convolve(np.r_[bend[-20:], bend, bend[:20]], k / k.sum(), "valid")
        time = np.r_[0, np.cumsum(step + relax * 0.05 * bend)]
        q = np.concatenate((p, p[:1]))
        t = np.linspace(0, time[-1], COUNT, endpoint=False)
        return np.stack([np.interp(t, time, q[:, i]) for i in (0, 1)], 1)

    def tag(self, p):
        part = np.zeros(len(p), int)
        along = np.zeros(len(p))
        best = np.full(len(p), 0.028)
        for k, q in enumerate(self.limbs):
            d = np.linalg.norm(p[:, None] - q[None, :, :2], axis=2) - q[None, :, 2]
            i = np.argmin(np.abs(d), 1)
            s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q[:, :2], axis=0), axis=1))]
            e = np.abs(d[np.arange(len(p)), i])
            hit = e < best
            part[hit] = k + 1
            along[hit] = s[i[hit]] / s[-1]
            best[hit] = e[hit]
        return part, along


def even(p, step, closed=True):
    q = np.concatenate((p, p[:1])) if closed else p
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    t = np.linspace(0, s[-1], max(8, int(s[-1] / step)), endpoint=not closed)
    return np.stack([np.interp(t, s, q[:, i]) for i in (0, 1)], 1)


def horse(l):
    l.body([(-0.56, 0.2), (-0.42, 0.29), (-0.2, 0.235), (0.02, 0.22), (0.2, 0.3), (0.36, 0.3), (0.43, 0.14),
            (0.36, -0.04), (0.16, -0.1), (-0.1, -0.11), (-0.28, -0.05), (-0.5, -0.03), (-0.6, 0.08)])
    # Neck and head.
    l.body([(0.12, 0.27), (0.27, 0.42), (0.4, 0.62), (0.52, 0.74), (0.62, 0.735), (0.7, 0.66), (0.82, 0.52), (0.9, 0.42),
            (0.88, 0.345), (0.82, 0.335), (0.76, 0.385), (0.66, 0.45), (0.585, 0.47), (0.52, 0.4), (0.46, 0.24), (0.38, 0.06), (0.2, 0.1)])
    l.body([(0.5, 0.7), (0.515, 0.86), (0.585, 0.8), (0.61, 0.7)])
    # Mane: locks blown back.
    for x, y, a in [(0.5, 0.75, 0), (0.43, 0.67, 1), (0.36, 0.58, 2), (0.29, 0.48, 3), (0.22, 0.39, 4)]:
        l.limb([(x + 0.04, y - 0.05, 0.045), (x - 0.07, y + 0.03, 0.032), (x - 0.17, y + 0.012, 0.016), (x - 0.25, y + 0.05, 0.004)])
    # Tail.
    l.limb([(-0.55, 0.2, 0.05), (-0.68, 0.27, 0.06), (-0.84, 0.23, 0.065), (-1.0, 0.1, 0.05), (-1.16, 0.08, 0.008)])
    l.limb([(-0.58, 0.19, 0.04), (-0.74, 0.17, 0.05), (-0.88, 0.05, 0.045), (-1.0, -0.08, 0.006)])
    # Fore legs, far one last.
    l.limb([(0.34, 0.08, 0.13), (0.47, -0.08, 0.075), (0.62, -0.16, 0.05), (0.75, -0.32, 0.03), (0.83, -0.42, 0.034), (0.89, -0.47, 0.032)])
    l.limb([(0.24, 0.02, 0.11), (0.3, -0.18, 0.066), (0.36, -0.36, 0.045), (0.24, -0.5, 0.028), (0.15, -0.58, 0.033), (0.1, -0.64, 0.03)])
    # Hind legs.
    l.limb([(-0.42, 0.1, 0.17), (-0.47, -0.1, 0.1), (-0.6, -0.25, 0.052), (-0.76, -0.32, 0.036), (-0.89, -0.47, 0.032), (-0.94, -0.53, 0.03)])
    l.limb([(-0.34, 0.06, 0.15), (-0.3, -0.13, 0.09), (-0.28, -0.3, 0.05), (-0.4, -0.45, 0.034), (-0.42, -0.6, 0.032), (-0.37, -0.65, 0.03)])
    l.loop(ellipse(0.665, 0.6, 0.026, 0.02, -0.5), -1)
    # Saddle cloth and bridle.
    l.loop([(-0.2, 0.22), (0.0, 0.205), (0.12, 0.24), (0.14, 0.08), (0.09, -0.02), (-0.06, -0.04), (-0.18, 0.02), (-0.23, 0.12)])
    l.stroke([(0.585, 0.47), (0.63, 0.55), (0.6, 0.66), (0.57, 0.72)], near=(0.585, 0.47))
    l.stroke([(0.76, 0.385), (0.8, 0.45), (0.835, 0.505)], near=(0.76, 0.385))


def clef(l):
    l.ribbon([(-0.03, -0.72, 0.075), (-0.1, -0.66, 0.085), (-0.19, -0.71, 0.075), (-0.2, -0.83, 0.045), (-0.09, -0.95, 0.03),
              (0.06, -0.94, 0.034), (0.15, -0.8, 0.036), (0.13, -0.55, 0.034), (0.06, -0.15, 0.032), (-0.02, 0.3, 0.032), (-0.06, 0.62, 0.034),
              (-0.03, 0.88, 0.036), (0.07, 1.04, 0.03), (0.16, 1.0, 0.04), (0.19, 0.82, 0.056), (0.12, 0.6, 0.066), (-0.04, 0.4, 0.07),
              (-0.25, 0.2, 0.072), (-0.4, -0.02, 0.07), (-0.42, -0.26, 0.062), (-0.28, -0.46, 0.05), (-0.04, -0.54, 0.04),
              (0.22, -0.5, 0.044), (0.39, -0.34, 0.058), (0.4, -0.13, 0.066), (0.26, 0.02, 0.066), (0.06, 0.03, 0.058),
              (-0.1, -0.08, 0.046), (-0.13, -0.24, 0.032), (-0.03, -0.35, 0.01)])


def lady(l):
    l.body([(0.3, 0.66), (0.385, 0.52), (0.405, 0.4), (0.395, 0.31), (0.415, 0.22), (0.47, 0.11), (0.545, 0.015), (0.53, -0.03),
            (0.455, -0.05), (0.432, -0.075), (0.445, -0.115), (0.495, -0.155), (0.485, -0.185), (0.45, -0.205), (0.482, -0.24), (0.468, -0.285), (0.42, -0.31),
            (0.418, -0.345), (0.435, -0.39), (0.405, -0.46), (0.32, -0.5), (0.2, -0.46), (0.09, -0.42), (0.055, -0.5), (0.05, -0.64),
            (0.09, -0.78), (0.26, -0.88), (0.5, -0.95), (0.62, -1.06), (0.3, -1.11), (-0.1, -1.12), (-0.5, -1.11), (-0.78, -1.04),
            (-0.62, -0.92), (-0.38, -0.8), (-0.27, -0.6), (-0.29, -0.42), (-0.36, -0.2), (-0.44, 0.05), (-0.45, 0.36), (-0.32, 0.65), (-0.06, 0.8), (0.16, 0.78)])
    # The bun, ribbon ends and stray locks.
    l.body(ellipse(-0.52, 0.42, 0.24, 0.22, 0.5))
    l.limb([(-0.3, -0.3, 0.05), (-0.4, -0.46, 0.045), (-0.36, -0.62, 0.035), (-0.46, -0.74, 0.02), (-0.43, -0.86, 0.005)])
    l.limb([(-0.42, 0.18, 0.05), (-0.62, 0.08, 0.05), (-0.74, -0.1, 0.045), (-0.7, -0.28, 0.035), (-0.84, -0.42, 0.006)])
    l.limb([(-0.42, 0.12, 0.05), (-0.55, -0.05, 0.045), (-0.55, -0.22, 0.035), (-0.63, -0.36, 0.006)])
    l.limb([(0.27, 0.66, 0.045), (0.36, 0.72, 0.035), (0.45, 0.67, 0.02), (0.5, 0.71, 0.005)])
    # Hair, with the ear left out of it.
    l.loop([(0.29, 0.67), (0.25, 0.5), (0.13, 0.36), (0.06, 0.2), (0.0, 0.08), (-0.09, 0.13), (-0.15, 0.06), (-0.13, -0.08), (-0.2, -0.24), (-0.27, -0.38),
            (-0.35, -0.2), (-0.43, 0.05), (-0.44, 0.36), (-0.31, 0.64), (-0.06, 0.785), (0.16, 0.765)])
    l.stroke([(-0.33, 0.5), (-0.5, 0.56), (-0.63, 0.44), (-0.56, 0.3), (-0.46, 0.38), (-0.52, 0.45)])
    l.stroke([(-0.05, 0.8), (-0.2, 0.55), (-0.18, 0.3), (-0.3, 0.1), (-0.3, -0.1)], near=(-0.05, 0.8))
    l.stroke([(0.16, 0.78), (0.03, 0.6), (-0.02, 0.4), (-0.12, 0.25)], near=(0.16, 0.78))
    # Eye with lashes, and the brow.
    l.loop([(0.36, 0.215), (0.31, 0.25), (0.25, 0.235), (0.21, 0.195), (0.27, 0.175), (0.33, 0.18)], -1)
    l.stroke([(0.39, 0.33), (0.33, 0.375), (0.25, 0.375), (0.17, 0.33)], near=(0.4, 0.33))
    l.stroke([(0.45, -0.205), (0.39, -0.2), (0.345, -0.215)], near=(0.45, -0.205))
    # An earring.
    l.loop(ellipse(-0.045, -0.2, 0.05, 0.06), 1)
    l.stroke([(0.07, -0.72), (-0.1, -0.79), (-0.33, -0.74)], near=(0.07, -0.72))


def cat(l):
    l.body([(-0.2, 0.36), (-0.27, 0.1), (-0.42, -0.2), (-0.55, -0.55), (-0.53, -0.85), (-0.36, -0.99), (0.0, -1.0), (0.36, -0.99),
            (0.53, -0.85), (0.55, -0.55), (0.42, -0.2), (0.27, 0.1), (0.2, 0.36)])
    l.body([(-0.36, 0.52), (-0.33, 0.7), (-0.2, 0.82), (0.0, 0.84), (0.2, 0.82), (0.33, 0.7), (0.36, 0.52), (0.27, 0.35), (0.1, 0.26), (-0.1, 0.26), (-0.27, 0.35)])
    for s in (-1, 1):
        l.limb([(s * 0.21, 0.7, 0.13), (s * 0.26, 0.86, 0.085), (s * 0.31, 1.02, 0.036), (s * 0.33, 1.1, 0.006)], soft=False)
    l.limb([(0.4, -0.88, 0.1), (0.66, -0.9, 0.085), (0.88, -0.74, 0.08), (0.94, -0.46, 0.075), (0.82, -0.2, 0.07), (0.8, 0.02, 0.066), (0.93, 0.14, 0.05)])
    for s in (-1, 1):
        l.loop([(s * 0.06, 0.52), (s * 0.11, 0.6), (s * 0.19, 0.62), (s * 0.25, 0.575), (s * 0.2, 0.51), (s * 0.12, 0.49)])
        l.loop([(s * 0.2, 0.8), (s * 0.28, 0.98), (s * 0.3, 0.78)], soft=False)
        for y, z in [(0.42, 0.47), (0.38, 0.36)]:
            l.stroke([(s * 0.3, y), (s * 0.42, (y + z) / 2 + 0.02), (s * 0.58, z)])
        l.stroke([(s * 0.42, -0.98), (s * 0.24, -0.86), (s * 0.24, -0.66), (s * 0.36, -0.5), (s * 0.45, -0.56)], near=(s * 0.42, -0.98))
    l.stroke([(0.0, -1.0), (0.005, -0.75), (0.0, -0.45)], near=(0.0, -1.0))
    # Nose and mouth hang from the collar by one line.
    l.stroke([(0.1, 0.26), (0.09, 0.345), (0.045, 0.36), (0.0, 0.4), (0.045, 0.45), (-0.045, 0.45), (0.0, 0.4), (-0.045, 0.36), (-0.09, 0.375)], near=(0.12, 0.26))
    l.loop([(-0.23, 0.27), (0.0, 0.2), (0.23, 0.27), (0.25, 0.2), (0.0, 0.125), (-0.25, 0.2)])
    l.loop(ellipse(0.0, 0.08, 0.055))


def galleon(l):
    l.body([(-0.98, 0.1), (-0.8, 0.09), (-0.74, -0.12), (-0.5, -0.16), (0.0, -0.2), (0.44, -0.17), (0.56, -0.06), (0.74, -0.02), (0.86, 0.02),
            (0.74, -0.18), (0.66, -0.4), (0.56, -0.56), (0.3, -0.64), (-0.2, -0.66), (-0.62, -0.6), (-0.78, -0.4), (-0.88, -0.14)])
    # Masts and bowsprit.
    for x, foot, top in [(-0.55, -0.2, 0.66), (0.0, -0.3, 1.02), (0.48, -0.2, 0.74)]:
        l.limb([(x, foot, 0.022), (x, (foot + top) / 2, 0.018), (x, top, 0.012)], name=False, soft=False)
    l.limb([(0.7, -0.08, 0.026), (1.12, 0.2, 0.01)], name=False, soft=False)

    def sail(x, low, high, foot, head, belly):
        rows = [(x - head, high), (x + head, high), (x + head + 0.7 * belly, high - 0.35 * (high - low)), (x + foot + belly, low + 0.25 * (high - low)), (x + foot, low)]
        rows += [(x + 0.1 * foot + 0.3 * belly, low + 0.035), (x - foot, low), (x - foot + 0.55 * belly, (low + high) / 2)]
        l.loop(rows)

    sail(-0.55, 0.02, 0.4, 0.2, 0.16, 0.09)
    sail(-0.55, 0.44, 0.62, 0.13, 0.09, 0.06)
    sail(0.0, -0.08, 0.4, 0.27, 0.23, 0.13)
    sail(0.0, 0.45, 0.76, 0.2, 0.15, 0.09)
    sail(0.0, 0.8, 0.94, 0.11, 0.07, 0.05)
    sail(0.48, 0.0, 0.42, 0.2, 0.17, 0.1)
    sail(0.48, 0.47, 0.7, 0.14, 0.09, 0.06)
    l.loop([(0.7, 0.52), (1.06, 0.18), (0.8, 0.07)], soft=False)
    for x, y in [(-0.55, 0.66), (0.0, 1.02), (0.48, 0.74)]:
        l.loop([(x, y + 0.05), (x - 0.1, y + 0.075), (x - 0.2, y + 0.035), (x - 0.27, y + 0.05), (x - 0.18, y - 0.01), (x - 0.08, y + 0.02), (x, y - 0.01)])
    # A band along the hull with gun ports, the stern lantern and windows.
    l.loop([(-0.82, -0.22), (-0.5, -0.27), (0.0, -0.305), (0.4, -0.275), (0.67, -0.18), (0.64, -0.29), (0.38, -0.4), (0.0, -0.425), (-0.5, -0.395), (-0.8, -0.34)])
    for x in (-0.58, -0.36, -0.14, 0.08, 0.3, 0.5):
        y = -0.345 + 0.18 * x * x - 0.03 * x
        l.loop(ellipse(x, y, 0.034), -1, near=(x, -0.64 + 0.1 * abs(x)))
    l.limb([(-0.93, 0.08, 0.012), (-0.94, 0.17, 0.012), (-0.94, 0.21, 0.04)], name=False, soft=False)
    # The sea.
    for s in (-1, 1):
        l.stroke([(s * 0.5, -0.61), (s * 0.66, -0.72), (s * 0.82, -0.6), (s * 0.96, -0.62), (s * 0.98, -0.72), (s * 0.9, -0.74), (s * 0.88, -0.68)], near=(s * 0.5, -0.61))
        l.stroke([(s * 0.2, -0.65), (s * 0.34, -0.8), (s * 0.5, -0.72), (s * 0.62, -0.75), (s * 0.62, -0.84), (s * 0.55, -0.85), (s * 0.54, -0.8)], near=(s * 0.2, -0.65))


def butterfly(l):
    for s in (-1, 1):
        l.body([(s * 0.03, 0.16), (s * 0.2, 0.46), (s * 0.48, 0.76), (s * 0.82, 0.88), (s * 1.02, 0.78), (s * 1.0, 0.52), (s * 0.84, 0.24), (s * 0.56, 0.06), (s * 0.2, 0.0), (s * 0.03, 0.02)])
        l.body([(s * 0.02, 0.08), (s * 0.28, 0.06), (s * 0.58, -0.02), (s * 0.7, -0.22), (s * 0.62, -0.46), (s * 0.5, -0.58), (s * 0.5, -0.78), (s * 0.42, -0.96), (s * 0.4, -0.76),
                (s * 0.3, -0.62), (s * 0.18, -0.5), (s * 0.08, -0.26), (s * 0.02, -0.1)])
    l.limb([(0, 0.3, 0.05), (0, 0.16, 0.06), (0, 0.0, 0.055), (0, -0.3, 0.04), (0, -0.5, 0.012)], name=False)
    l.body(ellipse(0, 0.35, 0.06))
    for s in (-1, 1):
        l.stroke([(s * 0.03, 0.39), (s * 0.1, 0.62), (s * 0.24, 0.8), (s * 0.31, 0.78), (s * 0.28, 0.73)])
        # Cells of the wings.
        l.loop([(s * 0.14, 0.2), (s * 0.26, 0.42), (s * 0.44, 0.6), (s * 0.5, 0.46), (s * 0.38, 0.26)], near=(s * 0.05, 0.12))
        l.loop([(s * 0.56, 0.62), (s * 0.78, 0.77), (s * 0.92, 0.72), (s * 0.82, 0.58), (s * 0.62, 0.5)])
        l.loop([(s * 0.5, 0.36), (s * 0.68, 0.46), (s * 0.84, 0.46), (s * 0.74, 0.3), (s * 0.54, 0.2)])
        l.loop([(s * 0.14, -0.06), (s * 0.34, -0.03), (s * 0.44, -0.16), (s * 0.34, -0.32), (s * 0.2, -0.3)])
        l.loop(ellipse(s * 0.54, -0.24, 0.085))
        l.loop(ellipse(s * 0.42, -0.46, 0.065))


def swan(l):
    l.body([(0.66, -0.1), (0.7, -0.34), (0.56, -0.56), (0.26, -0.68), (-0.16, -0.7), (-0.56, -0.58), (-0.84, -0.34), (-1.04, -0.1), (-0.8, -0.16), (-0.5, -0.12), (0.1, -0.1), (0.4, -0.1)])
    l.limb([(0.48, -0.3, 0.2), (0.58, -0.08, 0.13), (0.56, 0.14, 0.085), (0.44, 0.34, 0.068), (0.36, 0.56, 0.064), (0.42, 0.78, 0.066), (0.58, 0.88, 0.072), (0.72, 0.82, 0.075), (0.8, 0.74, 0.05), (0.92, 0.65, 0.022), (0.97, 0.62, 0.006)])
    # Raised wing, one feather over another.
    for i in range(6):
        a = 0.42 + 0.24 * i
        n = 1.24 - 0.06 * i
        x, y = 0.3 - 0.03 * i, -0.36
        u, v = -np.cos(a), np.sin(a)
        l.limb([(x, y, 0.16), (x + 0.4 * n * u, y + 0.36 * n * v, 0.12), (x + 0.75 * n * u - 0.03, y + 0.78 * n * v, 0.075), (x + n * u - 0.08, y + 1.04 * n * v, 0.012)])
    for i in range(6):
        a = 0.54 + 0.24 * i
        n = 0.9 - 0.045 * i
        x, y = 0.3 - 0.03 * i, -0.36
        u, v = -np.cos(a), np.sin(a)
        l.stroke([(x + 1.1 * n * u, y + 1.12 * n * v), (x + 0.7 * n * u, y + 0.66 * n * v), (x + 0.34 * n * u, y + 0.28 * n * v)])
    l.loop([(0.74, 0.86), (0.79, 0.8), (0.76, 0.74), (0.83, 0.71), (0.95, 0.635), (0.82, 0.74)])
    l.loop(ellipse(0.68, 0.83, 0.024), -1)
    l.stroke([(-0.7, -0.5), (-0.3, -0.44), (0.1, -0.5), (0.36, -0.44)], near=(-0.7, -0.5))
    for s in (-1, 1):
        l.stroke([(s * 0.3, -0.68), (s * 0.5, -0.8), (s * 0.7, -0.7), (s * 0.9, -0.74), (s * 0.92, -0.82), (s * 0.84, -0.83), (s * 0.82, -0.78)], near=(s * 0.3, -0.68))


def elephant(l):
    l.body([(-0.72, 0.1), (-0.66, 0.36), (-0.42, 0.52), (-0.1, 0.54), (0.12, 0.44), (0.3, 0.2), (0.28, -0.1), (0.1, -0.2), (-0.2, -0.24), (-0.5, -0.16), (-0.68, -0.08)])
    l.body([(0.06, 0.4), (0.16, 0.62), (0.34, 0.72), (0.52, 0.64), (0.62, 0.44), (0.6, 0.2), (0.44, 0.08), (0.2, 0.06)])
    l.limb([(0.5, 0.3, 0.16), (0.64, 0.12, 0.11), (0.74, -0.08, 0.085), (0.88, -0.14, 0.072), (1.02, -0.02, 0.062), (1.06, 0.2, 0.054), (0.98, 0.38, 0.046), (1.04, 0.5, 0.04)])
    l.limb([(-0.7, 0.24, 0.03), (-0.84, 0.06, 0.02), (-0.86, -0.2, 0.016), (-0.92, -0.32, 0.03)])
    for x, k, r in [(-0.52, -0.1, 0.17), (0.12, 0.12, 0.15), (-0.32, 0.08, 0.14), (0.0, -0.02, 0.13)]:
        l.limb([(x, 0.0, r), (x + 0.5 * k, -0.3, 0.68 * r), (x + k, -0.56, 0.6 * r), (x + 1.2 * k, -0.76, 0.62 * r), (x + 1.2 * k + 0.02, -0.82, 0.66 * r)])
    # Ear, tusk, eye and the cloth on its back.
    l.loop([(0.2, 0.56), (0.04, 0.6), (-0.06, 0.42), (-0.02, 0.16), (0.1, -0.02), (0.22, 0.06), (0.32, 0.26), (0.32, 0.48)])
    l.loop([(0.56, 0.12), (0.62, -0.08), (0.78, -0.22), (0.92, -0.22), (0.76, -0.12), (0.68, 0.1)])
    l.loop(ellipse(0.45, 0.42, 0.028, 0.022), -1)
    l.loop([(-0.56, 0.45), (-0.36, 0.53), (-0.12, 0.54), (-0.1, 0.3), (-0.14, 0.02), (-0.3, -0.04), (-0.5, 0.0), (-0.54, 0.22)])
    l.stroke([(-0.52, 0.09), (-0.34, 0.06), (-0.12, 0.11)])
    for x in (-0.46, -0.32, -0.18):
        l.loop(ellipse(x, 0.29, 0.045, 0.07), -1)


figures = dict(horse=horse, clef=clef, lady=lady, cat=cat, galleon=galleon, butterfly=butterfly, swan=swan, elephant=elephant)


def draw(name):
    l = Line()
    figures[name](l)
    p = l.finish()
    part, along = l.tag(p)
    lo, hi = p.min(0), p.max(0)
    mid = (lo + hi) / 2
    size = 2.0 / max(hi[1] - lo[1], (hi[0] - lo[0]) / 1.18)
    return (p - mid) * size, part, along, l, mid, size


def look(path):
    names = list(figures)
    size, over = 380, 2
    sheet = Image.new("RGB", (size * len(names), size * 3), (8, 14, 34))
    for col, name in enumerate(names):
        p = draw(name)[0]
        z = p[:, 0] + 1j * p[:, 1]
        c = np.fft.fft(z) / COUNT
        k = np.fft.fftfreq(COUNT, 1 / COUNT)
        order = np.argsort(-np.abs(c) * (k != 0))
        for row, n in enumerate((12, 60, 240)):
            keep = np.zeros(COUNT)
            keep[order[:n]] = 1
            keep[0] = 1
            q = np.fft.ifft(c * keep) * COUNT
            s = size * over
            pts = [((x / 2.6 + 0.5) * s, (0.5 - y / 2.6) * s) for x, y in zip(q.real, q.imag)]
            # Winding number by a signed fan.
            w = np.zeros((s, s), np.int16)
            for a, b in zip(pts, pts[1:] + pts[:1]):
                t = Image.new("1", (s, s), 0)
                ImageDraw.Draw(t).polygon([(s / 2, s / 2), a, b], fill=1)
                sign = np.sign((a[0] - s / 2) * (b[1] - s / 2) - (a[1] - s / 2) * (b[0] - s / 2))
                w -= (np.asarray(t) * sign).astype(np.int16)
            ink = np.array([(8, 14, 34), (30, 70, 150), (190, 60, 80), (220, 170, 60)], np.uint8)[np.clip(np.abs(w), 0, 3)]
            im = Image.fromarray(ink)
            ImageDraw.Draw(im).line(pts + pts[:1], fill=(255, 220, 140), width=3)
            sheet.paste(im.resize((size, size), Image.LANCZOS), (col * size, row * size))
    sheet.save(path)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--look")
    a = a.parse_args()
    if a.look:
        return look(a.look)
    lines = [
        "// Written by training/epicycles.py. Each picture is one closed line of %d points:" % COUNT,
        "// x and y in 1/12000, then the limb it lies on and how far along, one byte each.",
        "export const lines = {",
    ]
    for name in figures:
        p, part, along, l, mid, size = draw(name)
        xy = np.round(p * 12000).astype("<i2").tobytes()
        tag = np.stack((part, np.round(along * 255)), 1).astype(np.uint8).tobytes()
        joints = [[[round(float(v), 3) for v in (q[int(t * (len(q) - 1))][:2] - mid) * size] for t in (0, 0.25, 0.5, 0.75)] for q in l.limbs]
        lines.append(f"  {name}: {{\n    ink: '{base64.b64encode(xy + tag).decode()}',\n    limbs: {joints},\n  }},")
    OUT.write_text("\n".join([*lines, "};", ""]))


if __name__ == "__main__":
    main()

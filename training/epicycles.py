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
        self.extras.append((p, True, near, sign < 0))

    # Drawn there and back.
    def stroke(self, points, soft=True, near=None):
        p = smooth(points, False) if soft else np.asarray(points, float)
        self.extras.append((np.concatenate((p, p[-2::-1])), False, near, False))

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
        for q, closed, near, hole in self.extras:
            seek = np.asarray(near)[None] if near else q if closed else q[:1]
            d = np.linalg.norm(p[:, None] - seek[None, ::3], axis=2)
            i, j = np.unravel_index(np.argmin(d), d.shape)
            if closed and not near:
                q = np.roll(q, -3 * j, 0)
            elif closed:
                q = np.roll(q, -np.argmin(np.linalg.norm(q - p[i], axis=1)), 0)
            plan.append((i, np.concatenate((p[i][None], q, q[:1] if closed else q[-1:], p[i][None])), hole))
        out, last, dark = [], 0, []
        for i, q, hole in sorted(plan, key=lambda e: e[0]):
            out += [p[last : i + 1], even(q, 0.004, False)]
            dark += [np.zeros(len(out[-2])), np.full(len(out[-1]), len(dark) + 1 if hole else 0)]
            last = i
        p = np.concatenate([*out, p[last:]])
        dark = np.concatenate([*dark, np.zeros(len(p) - sum(map(len, dark)))])
        keep = np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > 1e-5]
        p, dark = p[keep], dark[keep]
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
        # Where the line goes round a hole: first and last point of each stretch.
        name = dark[np.minimum(np.searchsorted(time, t, "right") - 1, len(dark) - 1)]
        self.holes = [[int(np.argmax(name == n)), int(COUNT - 1 - np.argmax(name[::-1] == n))] for n in np.unique(name) if n]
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


def skull(l):
    # The dome, temples and cheekbones, then the upper jaw and the lower one.
    l.body([(0.0, 1.02), (0.3, 0.99), (0.56, 0.85), (0.71, 0.6), (0.73, 0.33), (0.65, 0.1), (0.68, -0.07), (0.62, -0.24), (0.47, -0.33),
            (0.39, -0.42), (0.35, -0.58), (0.18, -0.62), (0.0, -0.63), (-0.18, -0.62), (-0.35, -0.58), (-0.39, -0.42),
            (-0.47, -0.33), (-0.62, -0.24), (-0.68, -0.07), (-0.65, 0.1), (-0.73, 0.33), (-0.71, 0.6), (-0.56, 0.85), (-0.3, 0.99)])
    l.body([(0.36, -0.5), (0.5, -0.42), (0.58, -0.3), (0.6, -0.55), (0.52, -0.83), (0.33, -1.03), (0.0, -1.1), (-0.33, -1.03), (-0.52, -0.83),
            (-0.6, -0.55), (-0.58, -0.3), (-0.5, -0.42), (-0.36, -0.5), (-0.2, -0.56), (0.2, -0.56)])
    for s in (-1, 1):
        # Sockets lie under a heavy brow and drop to the outside.
        l.loop([(s * 0.13, 0.13), (s * 0.2, 0.25), (s * 0.36, 0.3), (s * 0.52, 0.22), (s * 0.57, 0.05), (s * 0.5, -0.1), (s * 0.34, -0.14), (s * 0.19, -0.05)], -1)
        l.loop([(s * 0.5, -0.2), (s * 0.41, -0.27), (s * 0.37, -0.39), (s * 0.43, -0.4), (s * 0.5, -0.32)], -1)
        # Sutures of the dome.
        l.stroke([(s * 0.71, 0.55), (s * 0.55, 0.5), (s * 0.5, 0.62), (s * 0.4, 0.55), (s * 0.33, 0.66)], near=(s * 0.71, 0.55))
    # One crack runs from the crown to the nose, round it, down to the teeth, round
    # the whole bite and back the same way: the holes stay dark.
    crack = smooth([(0.0, 1.02), (0.03, 0.9), (-0.03, 0.82), (0.03, 0.73), (-0.02, 0.6), (0.02, 0.46), (-0.01, 0.3), (0.0, 0.05)], False)
    side = smooth([(0.0, 0.05), (0.075, -0.08), (0.145, -0.25), (0.07, -0.28), (0.0, -0.21)], False)
    bite = []
    for x in (0.055, 0.165, 0.265):
        bite += [(x - 0.014, -0.655 - 0.3 * x * x), (x, -0.5 - 0.2 * x), (x + 0.014, -0.655 - 0.3 * x * x)]
    lower = [(x, -0.725 - 0.3 * x * x if y < -0.63 else -0.87 + 0.15 * x) for x, y in bite]
    right = [(0.0, -0.655), *bite, (0.35, -0.71), *lower[::-1], (0.0, -0.725)]
    left = [(-x, y) for x, y in right]
    l.extras.append((np.concatenate((crack, side, right, left[::-1], side[::-1] * (-1, 1), crack[::-1])), False, (0.0, 1.02), True))


def lady(l):
    # A mourner in profile: a gold death mask in a cowl of dark glass, its hem in rags.
    face = [(0.33, 0.7), (0.405, 0.56), (0.425, 0.42), (0.41, 0.32), (0.43, 0.22), (0.485, 0.1), (0.56, -0.005), (0.54, -0.05),
            (0.46, -0.065), (0.436, -0.09), (0.45, -0.125), (0.497, -0.16), (0.487, -0.19), (0.45, -0.207), (0.482, -0.24), (0.468, -0.285), (0.42, -0.31),
            (0.42, -0.345), (0.44, -0.4), (0.4, -0.475), (0.3, -0.51)]
    inner = [(0.2, -0.46), (0.1, -0.33), (0.08, -0.12), (0.12, 0.1), (0.13, 0.34), (0.2, 0.56)]
    l.body(face + [(0.16, -0.55), (-0.1, -0.4), (-0.2, 0.2), (0.1, 0.7)])
    l.body([(0.42, 0.76), (0.47, 0.68), (0.4, 0.71), (0.24, 0.62), (0.16, 0.4), (0.13, 0.1), (0.1, -0.15), (0.13, -0.36), (0.24, -0.53), (0.36, -0.6),
            (0.5, -0.72), (0.66, -0.94), (0.72, -1.1), (0.3, -1.05), (0.0, -1.12), (-0.4, -1.06), (-0.78, -1.13), (-0.8, -0.86),
            (-0.7, -0.55), (-0.6, -0.2), (-0.62, 0.15), (-0.6, 0.5), (-0.44, 0.82), (-0.16, 1.02), (0.12, 1.03), (0.32, 0.92)])
    # Rags of the veil, blown back.
    l.limb([(-0.5, 0.05, 0.1), (-0.72, 0.0, 0.075), (-0.9, 0.1, 0.05), (-1.1, 0.04, 0.005)])
    l.limb([(-0.52, -0.22, 0.12), (-0.78, -0.3, 0.085), (-0.98, -0.2, 0.05), (-1.2, -0.3, 0.005)])
    l.limb([(-0.58, -0.5, 0.12), (-0.84, -0.6, 0.085), (-1.04, -0.54, 0.05), (-1.24, -0.68, 0.005)])
    l.limb([(-0.64, -0.8, 0.12), (-0.88, -0.92, 0.075), (-1.04, -0.92, 0.04), (-1.2, -1.04, 0.005)])
    # The mask lies just inside the outline, so the two wires are one.
    l.loop([(x - 0.012, y) for x, y in face] + inner)
    # A black slit of an eye, the brow, the hollow of the cheek and the mouth.
    l.loop([(0.375, 0.2), (0.33, 0.232), (0.27, 0.222), (0.225, 0.18), (0.285, 0.165), (0.34, 0.17)], -1)
    l.stroke([(0.41, 0.32), (0.34, 0.35), (0.26, 0.335), (0.19, 0.28)], near=(0.41, 0.32))
    l.stroke([(0.45, -0.207), (0.39, -0.203), (0.345, -0.225)], near=(0.45, -0.207))
    l.stroke([(0.1, -0.1), (0.18, -0.13), (0.25, -0.22), (0.27, -0.33)], near=(0.1, -0.1))
    # Folds fall from the crown and gather at the throat.
    l.stroke([(0.32, 0.92), (0.06, 0.78), (-0.08, 0.5), (-0.1, 0.15), (-0.06, -0.2), (0.02, -0.44)], near=(0.32, 0.92))
    l.stroke([(0.0, 1.04), (-0.24, 0.76), (-0.34, 0.4), (-0.33, 0.0), (-0.24, -0.36), (-0.1, -0.62)], near=(0.0, 1.04))
    l.stroke([(0.3, -1.05), (0.34, -0.86), (0.26, -0.68)], near=(0.3, -1.05))
    l.stroke([(0.0, -1.12), (0.08, -0.9), (0.06, -0.7)], near=(0.0, -1.12))
    l.stroke([(-0.4, -1.06), (-0.26, -0.84), (-0.3, -0.6), (-0.42, -0.34)], near=(-0.4, -1.06))


def stag(l):
    # The head from the front: long nose, ears laid out, a ruff below.
    l.body([(0.0, 0.17), (0.14, 0.15), (0.22, 0.03), (0.225, -0.12), (0.165, -0.32), (0.125, -0.52), (0.135, -0.66), (0.09, -0.76), (0.0, -0.79),
            (-0.09, -0.76), (-0.135, -0.66), (-0.125, -0.52), (-0.165, -0.32), (-0.225, -0.12), (-0.22, 0.03), (-0.14, 0.15)])
    l.body([(0.16, 0.0), (0.27, -0.24), (0.36, -0.5), (0.52, -0.78), (0.4, -0.8), (0.36, -0.98), (0.24, -0.9), (0.13, -1.1), (0.0, -0.96), (-0.13, -1.1),
            (-0.24, -0.9), (-0.36, -0.98), (-0.4, -0.8), (-0.52, -0.78), (-0.36, -0.5), (-0.27, -0.24), (-0.16, 0.0)], soft=False)
    for s in (-1, 1):
        l.body([(s * 0.16, 0.06), (s * 0.3, 0.14), (s * 0.46, 0.12), (s * 0.6, 0.0), (s * 0.44, -0.03), (s * 0.28, -0.04), (s * 0.17, -0.04)])
        # The beam of the antler and its tines.
        l.limb([(s * 0.09, 0.1, 0.05), (s * 0.18, 0.3, 0.044), (s * 0.42, 0.5, 0.042), (s * 0.66, 0.7, 0.038), (s * 0.7, 0.98, 0.03), (s * 0.56, 1.22, 0.006)])
        for (x, y), (u, v), (p, q) in [((0.14, 0.23), (0.27, 0.27), (0.37, 0.4)), ((0.36, 0.45), (0.3, 0.66), (0.35, 0.86)),
                                      ((0.55, 0.6), (0.47, 0.82), (0.45, 1.04)), ((0.67, 0.72), (0.86, 0.82), (0.95, 1.04)), ((0.62, 0.65), (0.84, 0.6), (1.02, 0.7))]:
            l.limb([(s * x, y, 0.036), (s * u, v, 0.03), (s * p, q, 0.005)], name=False)
        l.loop([(s * 0.1, -0.05), (s * 0.15, 0.0), (s * 0.205, -0.03), (s * 0.18, -0.1), (s * 0.12, -0.11)], -1)
        l.loop([(s * 0.03, -0.66), (s * 0.075, -0.63), (s * 0.1, -0.68), (s * 0.05, -0.71)], -1)
        l.loop([(s * 0.25, 0.05), (s * 0.4, 0.075), (s * 0.52, 0.02), (s * 0.38, 0.0)])
        l.stroke([(s * 0.3, -0.36), (s * 0.24, -0.56), (s * 0.28, -0.74)], near=(s * 0.32, -0.36))
    # A blaze down the forehead.
    l.loop([(0.0, 0.1), (0.07, 0.0), (0.045, -0.2), (0.06, -0.42), (0.0, -0.56), (-0.06, -0.42), (-0.045, -0.2), (-0.07, 0.0)])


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


def moth(l):
    # The death's-head: long scythes in front, short scalloped wings behind.
    for s in (-1, 1):
        l.body([(s * 0.05, 0.3), (s * 0.3, 0.44), (s * 0.66, 0.5), (s * 1.0, 0.44), (s * 1.24, 0.3), (s * 1.16, 0.2), (s * 1.08, 0.1), (s * 0.95, 0.06),
                (s * 0.84, -0.06), (s * 0.68, -0.08), (s * 0.5, -0.16), (s * 0.2, -0.06), (s * 0.04, 0.0)])
        l.body([(s * 0.04, 0.08), (s * 0.3, 0.0), (s * 0.56, -0.12), (s * 0.68, -0.26), (s * 0.58, -0.32), (s * 0.55, -0.44), (s * 0.44, -0.44), (s * 0.37, -0.54), (s * 0.27, -0.48), (s * 0.14, -0.3), (s * 0.04, -0.12)])
    l.limb([(0, 0.44, 0.1), (0, 0.3, 0.155), (0, 0.12, 0.15), (0, -0.1, 0.125), (0, -0.4, 0.12), (0, -0.62, 0.075), (0, -0.78, 0.006)], name=False)
    l.body(ellipse(0, 0.54, 0.075, 0.07))
    for s in (-1, 1):
        l.limb([(s * 0.04, 0.57, 0.014), (s * 0.13, 0.68, 0.018), (s * 0.26, 0.73, 0.016), (s * 0.36, 0.7, 0.004)], name=False)
        # Bands and veins.
        l.loop([(s * 0.22, 0.34), (s * 0.44, 0.42), (s * 0.5, 0.3), (s * 0.47, 0.12), (s * 0.44, -0.02), (s * 0.3, 0.02), (s * 0.24, 0.16)])
        l.loop([(s * 0.72, 0.42), (s * 0.96, 0.38), (s * 1.08, 0.28), (s * 0.94, 0.2), (s * 0.86, 0.06), (s * 0.7, 0.06), (s * 0.76, 0.24)])
        l.loop([(s * 0.24, -0.1), (s * 0.44, -0.18), (s * 0.54, -0.28), (s * 0.42, -0.34), (s * 0.3, -0.32)])
        l.stroke([(s * 1.24, 0.3), (s * 0.94, 0.29), (s * 0.62, 0.33)], near=(s * 1.24, 0.3))
        # The face on its back.
        l.loop(ellipse(s * 0.05, 0.27, 0.034, 0.042), -1)
    l.loop([(0.0, 0.2), (0.025, 0.15), (-0.025, 0.15)], -1, soft=False)
    for y, r in [(-0.12, 0.1), (-0.24, 0.1), (-0.36, 0.098), (-0.48, 0.08), (-0.59, 0.058)]:
        l.loop([(-r, y + 0.022), (0, y - 0.002), (r, y + 0.022), (r * 0.95, y - 0.022), (0, y - 0.05), (-r * 0.95, y - 0.022)])


def raven(l):
    # It comes down on its prey, seen from the front: both wings spread, the head
    # turned to the side on a neck of its own, claws out.
    l.body([(0.0, 0.5), (0.13, 0.42), (0.2, 0.22), (0.23, 0.0), (0.19, -0.22), (0.1, -0.42), (0.0, -0.48), (-0.1, -0.42), (-0.19, -0.22), (-0.23, 0.0), (-0.2, 0.22), (-0.13, 0.42)])
    l.body([(-0.18, 0.28), (-0.13, 0.44), (-0.1, 0.58), (-0.13, 0.72), (-0.13, 0.86), (-0.06, 0.97), (0.06, 1.01), (0.18, 0.97), (0.25, 0.9), (0.25, 0.8), (0.17, 0.72), (0.19, 0.6), (0.13, 0.61), (0.16, 0.49), (0.11, 0.49), (0.16, 0.38), (0.17, 0.26), (0.0, 0.2)])
    # A heavy beak, hooked and open.
    l.body([(0.2, 0.955), (0.34, 0.95), (0.5, 0.91), (0.61, 0.84), (0.655, 0.75), (0.57, 0.8), (0.42, 0.825), (0.22, 0.835)], soft=False)
    l.body([(0.2, 0.83), (0.36, 0.775), (0.53, 0.68), (0.36, 0.7), (0.17, 0.745)], soft=False)
    for s in (-1, 1):
        # The arm of the wing with its skin, then seven long fingers from the wrist.
        l.body([(s * 0.06, 0.36), (s * 0.24, 0.36), (s * 0.42, 0.47), (s * 0.58, 0.56), (s * 0.72, 0.52), (s * 0.84, 0.38), (s * 0.84, 0.24), (s * 0.72, 0.1), (s * 0.52, 0.02), (s * 0.34, -0.02), (s * 0.16, -0.1)])
        for i in range(7):
            a = 1.02 - 0.25 * i
            n = [0.66, 0.76, 0.8, 0.78, 0.7, 0.6, 0.5][i]
            x, y = 0.6 - 0.035 * i, 0.46 - 0.055 * i
            u, v = np.cos(a), np.sin(a)
            l.limb([(s * 0.14, 0.2, 0.07), (s * x, y, 0.08), (s * (x + 0.5 * n * u), y + 0.5 * n * v, 0.062), (s * (x + n * np.cos(a - 0.1)), y + n * np.sin(a - 0.1), 0.006)])
    for s in (-1, 1):
        # Short feathers under the arm.
        for x, y, u, v in [(0.44, 0.08, 0.56, -0.24), (0.34, 0.04, 0.4, -0.3), (0.24, 0.0, 0.27, -0.32)]:
            l.limb([(s * x, y, 0.07), (s * (x + u) / 2, (y + v) / 2, 0.055), (s * u, v, 0.006)], name=False)
    # The tail, five long feathers.
    for i in range(5):
        a = -np.pi / 2 + 0.17 * (i - 2)
        n = 0.72 - 0.05 * abs(i - 2)
        l.limb([(0.0, -0.3, 0.07), (0.55 * n * np.cos(a), -0.3 + 0.55 * n * np.sin(a), 0.05), (n * np.cos(a), -0.3 + n * np.sin(a), 0.008)], name=False)
    # Legs thrown out to the sides, claws spread.
    for s in (-1, 1):
        l.limb([(s * 0.12, -0.3, 0.075), (s * 0.27, -0.46, 0.042), (s * 0.36, -0.62, 0.021)], name=False)
        f = (s * 0.36, -0.62)
        for u, v in [(0.2, 0.0), (0.17, -0.15), (0.03, -0.21), (-0.09, -0.13)]:
            l.limb([(*f, 0.021), (f[0] + s * 0.6 * u, f[1] + 0.6 * v + 0.015, 0.018), (f[0] + s * u, f[1] + v - 0.03, 0.003)], name=False)
        # A row of coverts runs out along the wing.
        for k, (x, y, u, v) in enumerate([(0.2, 0.36, 0.8, 0.2)]):
            row = []
            for i in range(1, 5):
                c = i / 4
                px, py = x + (u - x) * c, y + (v - y) * c + (-0.13 if k == 0 else 0.13) * np.sin(np.pi * c)
                row += [(s * (px - 0.055), py - 0.055), (s * px, py)]
            l.stroke([(s * x, y), *row], near=(s * x, y))
        # Hackles on the breast.
        l.stroke([(s * 0.17, 0.3), (s * 0.12, 0.2), (s * 0.075, 0.28), (s * 0.02, 0.16)], near=(s * 0.17, 0.3))
        l.stroke([(s * 0.21, -0.12), (s * 0.13, -0.2), (s * 0.08, -0.12), (s * 0.02, -0.22)], near=(s * 0.21, -0.12))
    l.loop(ellipse(0.1, 0.87, 0.05, 0.036), 1, near=(0.09, 1.0))


def cathedral(l):
    # A west front: two towers with spires, a gable, buttresses.
    l.body([(-0.72, -1.05), (0.72, -1.05), (0.72, -0.86), (0.66, -0.82), (0.66, -0.2), (0.24, -0.2), (0.24, 0.12), (0.0, 0.44), (-0.24, 0.12), (-0.24, -0.2), (-0.66, -0.2), (-0.66, -0.82), (-0.72, -0.86)], soft=False)
    for s, h in ((-1, 0.0), (1, 0.0)):
        l.body([(s * 0.64, -0.9), (s * 0.64, 0.36), (s * 0.6, 0.36), (s * 0.585, 0.56), (s * 0.56, 0.4), (s * 0.43, 1.12), (s * 0.3, 0.4), (s * 0.275, 0.56), (s * 0.26, 0.36), (s * 0.22, 0.36), (s * 0.22, -0.9)], soft=False)
        l.body([(s * 0.6, -1.05), (s * 0.86, -1.05), (s * 0.84, -0.6), (s * 0.79, -0.42), (s * 0.77, -0.6), (s * 0.6, -0.34)], soft=False)
        # Lancets.
        for y, top in ((-0.22, 0.28), (-0.62, -0.32)):
            for x in (0.35, 0.5):
                l.loop([(s * (x - 0.045), y), (s * (x + 0.045), y), (s * (x + 0.045), top - 0.1), (s * x, top), (s * (x - 0.045), top - 0.1)], -1, soft=False, near=(s * 0.64, y) if x > 0.4 else (s * 0.22, 0.2) if y > -0.4 else None)
        l.loop([(s * 0.34, -1.05), (s * 0.54, -1.05), (s * 0.54, -0.86), (s * 0.44, -0.7), (s * 0.34, -0.86)], -1, soft=False)
    l.limb([(0.0, 0.42, 0.014), (0.0, 0.6, 0.012)], name=False, soft=False)
    l.limb([(-0.05, 0.54, 0.011), (0.05, 0.54, 0.011)], name=False, soft=False)
    # The portal, its inner arch, and the rose above it.
    l.loop([(-0.18, -1.05), (0.18, -1.05), (0.18, -0.76), (0.12, -0.6), (0.0, -0.48), (-0.12, -0.6), (-0.18, -0.76)], -1, soft=False)
    k = np.linspace(0, 2 * np.pi, 97)[:-1]
    r = 0.165 + 0.028 * np.cos(8 * k)
    l.loop(np.stack((r * np.cos(k), -0.13 + r * np.sin(k)), 1), -1, soft=False, near=(0.24, -0.1))


figures = dict(horse=horse, skull=skull, lady=lady, stag=stag, galleon=galleon, moth=moth, raven=raven, cathedral=cathedral)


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
        "// holes are the stretches of the line that go round an opening.",
        "export const lines = {",
    ]
    for name in figures:
        p, part, along, l, mid, size = draw(name)
        xy = np.round(p * 12000).astype("<i2").tobytes()
        tag = np.stack((part, np.round(along * 255)), 1).astype(np.uint8).tobytes()
        joints = [[[round(float(v), 3) for v in (q[int(t * (len(q) - 1))][:2] - mid) * size] for t in (0, 0.25, 0.5, 0.75)] for q in l.limbs]
        lines.append(f"  {name}: {{\n    ink: '{base64.b64encode(xy + tag).decode()}',\n    limbs: {joints},\n    holes: {l.holes},\n  }},")
    OUT.write_text("\n".join([*lines, "};", ""]))


if __name__ == "__main__":
    main()

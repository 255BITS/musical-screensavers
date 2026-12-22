"""Solid bodies whose outline a scene reads (src/radio/wonders/silhouette.js).

The silhouette comes out of the trained points, so every figure is filled
from edge to edge. Poses of one creature share an origin, so
the scene can go from one to the next.
"""

import math

import numpy as np


class Smaller:
    """A pen for bodies that are longer than the canvas."""

    def __init__(self, pen, k, dx=0):
        self.pen, self.k, self.dx, self.smooth = pen, k, dx, pen.smooth

    def shape(self, points, *rest, **options):
        self.pen.shape([(x * self.k + self.dx, y * self.k) for x, y in points], *rest, **options)

    def dot(self, x, y, r):
        self.pen.dot(x * self.k + self.dx, y * self.k, r * self.k)


def rim(pen, fill, wide=0.035, stress=None):
    """Spend most of the ink near the outline, where a silhouette is decided."""
    from PIL import Image, ImageFilter

    ink = np.asarray(pen.ink)
    mask = Image.fromarray((255 * (ink > 0)).astype(np.uint8))
    r = round(wide * ink.shape[0] / 2)
    deep = np.asarray(mask.filter(ImageFilter.BoxBlur(r))) >= 254
    out = np.where(deep, fill, ink > 0).astype(np.float32)
    if stress:
        # A box (left, right, low, high) whose fine shapes need more of the points.
        x0, x1, y0, y1 = ((v + 1) / 2 for v in stress)
        n = len(out)
        out[round((1 - y1) * n) : round((1 - y0) * n), round(x0 * n) : round(x1 * n)] *= 2.2
    pen.ink = Image.fromarray(out)


def limb(pen, points, widths):
    """A smooth stroke whose width follows the list."""
    p = pen.smooth(points, False)
    w = np.interp(np.linspace(0, len(points) - 1, len(p)), range(len(points)), widths) / 2
    d = np.gradient(p, axis=0)
    n = np.stack((-d[:, 1], d[:, 0]), 1) / (np.linalg.norm(d, axis=1)[:, None] + 1e-9)
    side = n * w[:, None]
    pen.shape(np.concatenate((p + side, (p - side)[::-1])), 1, 0, smooth=False)
    pen.dot(*p[0], w[0])
    pen.dot(*p[-1], w[-1])


def solid(pen, points, smooth=True):
    pen.shape(points, 1, 0, smooth=smooth)


def chain(at, angles, lengths):
    """Joints of a leg. Angles are in degrees from straight down, forward positive."""
    out = [at]
    for a, n in zip(angles, lengths):
        x, y = out[-1]
        out.append((x + n * math.sin(math.radians(a)), y - n * math.cos(math.radians(a))))
    return out


def disc(pen, at, rx, ry, angle=0):
    c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    turn = np.linspace(0, 2 * math.pi, 13)[:-1]
    solid(pen, [(at[0] + c * rx * math.cos(a) - s * ry * math.sin(a), at[1] + s * rx * math.cos(a) + c * ry * math.sin(a)) for a in turn])


def dancer(pen, hip, chest, head, legs, arms, skirt=0):
    neck = (chest[0] * 0.55 + head[0] * 0.45, chest[1] * 0.55 + head[1] * 0.45)
    limb(pen, [hip, ((hip[0] + chest[0]) / 2, (hip[1] + chest[1]) / 2), chest], [0.2, 0.135, 0.2])
    limb(pen, [chest, neck, head], [0.12, 0.062, 0.08])
    disc(pen, head, 0.082, 0.102, math.degrees(math.atan2(head[1] - neck[1], head[0] - neck[0])) - 90)
    back = -1 if head[0] >= chest[0] else 1
    pen.dot(head[0] + 0.085 * back, head[1] + 0.055, 0.047)
    for leg in legs:
        limb(pen, [hip, *leg], [0.17, 0.105, 0.085, 0.03][: len(leg) + 1])
    for arm in arms:
        limb(pen, [chest, *arm], [0.08, 0.062, 0.05, 0.026][: len(arm) + 1])
    # A stiff tutu, scalloped at the rim.
    c, s = math.cos(math.radians(skirt)), math.sin(math.radians(skirt))
    rim = [(-0.12, 0.13), (-0.44, 0.05), (-0.5, -0.02)]
    rim += [(x, -0.055 - 0.025 * (i % 2)) for i, x in enumerate(np.linspace(-0.4, 0.4, 9))]
    rim += [(0.5, -0.02), (0.44, 0.05), (0.12, 0.13)]
    solid(pen, [(hip[0] + c * x - s * y, hip[1] + 0.03 + s * x + c * y) for x, y in rim])


def horse(pen, front, rear, nod=0, tail=0):
    pen = Smaller(pen, 0.77, 0.04)
    solid(pen, [(-0.6, 0.02), (-0.64, 0.22), (-0.46, 0.35), (-0.15, 0.29), (0.14, 0.31), (0.36, 0.36), (0.5, 0.18), (0.44, -0.04), (0.2, -0.13), (-0.12, -0.1), (-0.36, -0.06)])
    poll = (0.76, 0.78 + nod)
    limb(pen, [(0.28, 0.14), (0.54, 0.46 + nod / 2), poll], [0.42, 0.27, 0.17])
    limb(pen, [(poll[0] - 0.02, poll[1] - 0.02), (0.92, 0.62 + nod), (1.06, 0.45 + nod)], [0.19, 0.155, 0.085])
    pen.dot(0.87, 0.62 + nod, 0.09)
    for x in (0.7, 0.77):
        solid(pen, [(x - 0.035, poll[1] + 0.04), (x + 0.01, poll[1] + 0.185), (x + 0.045, poll[1] + 0.02)], False)
    # Mane and tail in locks.
    for i, (x, y) in enumerate([(0.68, 0.8), (0.58, 0.66), (0.47, 0.53), (0.36, 0.42)]):
        y += nod * (1 - i / 4)
        limb(pen, [(x + 0.06, y - 0.02), (x - 0.1, y + 0.07), (x - 0.24, y + 0.03 + tail * 0.05)], [0.13, 0.075, 0.015])
    for k in (-1, 0, 1):
        limb(pen, [(-0.58, 0.24), (-0.8, 0.33 + 0.03 * k), (-1.0, 0.18 + 0.08 * k + tail), (-1.2, 0.08 + 0.13 * k + tail)], [0.1, 0.12, 0.09, 0.015])
    for at, pair, thick in (((0.36, 0.02), front, 0.2), ((-0.48, 0.1), rear, 0.27)):
        for k, (a, b, c) in enumerate(pair):
            p = chain((at[0] - 0.06 * k, at[1]), (a, b, c), (0.42, 0.4, 0.2))
            limb(pen, p, [thick, 0.13, 0.075, 0.07])
            pen.dot(*p[-1], 0.052)


def elephant(pen, step):
    pen = Smaller(pen, 0.86, -0.045)
    lift = lambda a: max(0, math.cos(a))
    solid(pen, [(-0.8, 0.12), (-0.76, 0.42), (-0.52, 0.6), (-0.15, 0.63), (0.16, 0.55), (0.34, 0.66), (0.52, 0.7), (0.68, 0.56), (0.74, 0.3), (0.62, 0.08), (0.42, -0.12), (0.1, -0.3), (-0.35, -0.3), (-0.68, -0.18)])
    sway = 0.04 * math.sin(step * math.pi / 2)
    limb(pen, [(0.62, 0.36), (0.86, 0.12), (1.06, 0.3), (1.05, 0.6 + sway), (0.93, 0.8 + sway), (0.98, 0.94)], [0.32, 0.18, 0.14, 0.11, 0.085, 0.07])
    limb(pen, [(0.62, 0.12), (0.8, -0.04), (0.99, 0.0)], [0.09, 0.07, 0.02])
    limb(pen, [(-0.74, 0.34), (-0.9, 0.12), (-0.92 - 2 * sway, -0.14)], [0.07, 0.045, 0.035])
    pen.dot(-0.92 - 2 * sway, -0.18, 0.045)
    for x, phase in ((0.5, 0.0), (0.1, 0.5), (-0.28, 0.25), (-0.68, 0.75)):
        a = 2 * math.pi * (step / 4 + phase)
        swing, up = 23 * math.sin(a), lift(a)
        top = (x, 0.0)
        thigh, shin = swing + 12 * up, swing - 26 * up
        reach = 0.97 - 0.16 * up
        n = reach / (math.cos(math.radians(thigh)) + math.cos(math.radians(shin)))
        p = chain(top, (thigh, shin), (n, n * 0.9))
        limb(pen, p, [0.29, 0.17, 0.15])
        px, py = p[-1]
        disc(pen, (px + 0.015, py - 0.01), 0.105, 0.065)


def swan(pen, lift):
    solid(pen, [(-0.86, -0.42), (-0.68, -0.72), (-0.3, -0.93), (0.15, -0.96), (0.5, -0.82), (0.64, -0.55), (0.46, -0.34), (0.0, -0.36), (-0.5, -0.46)])
    limb(pen, [(0.44, -0.62), (0.68, -0.28), (0.55, 0.08), (0.36, 0.4), (0.36, 0.72), (0.53, 0.87), (0.68, 0.8)], [0.32, 0.22, 0.15, 0.12, 0.11, 0.13, 0.13])
    limb(pen, [(0.66, 0.81), (0.8, 0.72), (0.93, 0.64)], [0.12, 0.07, 0.02])
    pen.dot(0.755, 0.79, 0.035)
    # One wing, seven feathers. lift is the angle of the leading edge.
    root = (0.16, -0.5)
    for i in range(8):
        a = math.radians(lift + (178 - lift) * i / 7.6)
        n = (1.12, 1.32, 1.4, 1.36, 1.24, 1.1, 0.98, 0.86)[i] * (0.82 + 0.18 * (lift < 120))
        tip = (root[0] + n * math.cos(a) * 0.84, root[1] + n * math.sin(a))
        mid = (root[0] + 0.55 * n * math.cos(a - 0.12) * 0.84, root[1] + 0.55 * n * math.sin(a - 0.12))
        limb(pen, [root, mid, tip], [0.2, 0.27, 0.05])


def cat(pen, tail, tilt=0):
    solid(pen, [(-0.4, -0.96), (-0.54, -0.72), (-0.46, -0.36), (-0.27, -0.02), (-0.18, 0.28), (0.0, 0.34), (0.18, 0.28), (0.27, -0.02), (0.46, -0.36), (0.54, -0.72), (0.4, -0.96), (0.0, -0.98)])
    c, s = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
    spin = lambda x, y: (c * x - s * y, 0.46 + s * x + c * y)
    solid(pen, [spin(x, y) for x, y in ((-0.3, 0.02), (-0.25, 0.2), (0.0, 0.23), (0.25, 0.2), (0.3, 0.02), (0.2, -0.17), (0.0, -0.24), (-0.2, -0.17))])
    for k in (-1, 1):
        solid(pen, [spin(x * k, y) for x, y in ((0.06, 0.18), (0.25, 0.5), (0.31, 0.04))], False)
        for y in (-0.03, 0.03):
            limb(pen, [spin(k * 0.22, y - 0.03), spin(k * 0.4, y * 1.6 - 0.04), spin(k * 0.55, y * 3.4 - 0.05)], [0.03, 0.024, 0.014])
    limb(pen, [(0.3, -0.86), *tail], [0.16, 0.14, 0.125, 0.115, 0.1])


def stag(pen, near, nod=0):
    solid(pen, [(-0.62, -0.02), (-0.6, 0.16), (-0.4, 0.22), (-0.05, 0.15), (0.24, 0.2), (0.38, 0.1), (0.34, -0.12), (0.1, -0.2), (-0.2, -0.17), (-0.42, -0.14)])
    limb(pen, [(0.2, 0.02), (0.38, 0.24), (0.5, 0.44 + nod)], [0.36, 0.23, 0.14])
    limb(pen, [(0.46, 0.45 + nod), (0.62, 0.4 + nod), (0.8, 0.31 + nod)], [0.15, 0.125, 0.06])
    limb(pen, [(0.42, 0.46 + nod), (0.33, 0.51 + nod), (0.24, 0.5 + nod)], [0.05, 0.06, 0.015])
    limb(pen, [(-0.58, 0.12), (-0.7, 0.13), (-0.72, 0.03)], [0.08, 0.09, 0.02])
    for k in (0, 1):
        o = (0.45 + 0.05 * k, 0.5 + nod)
        d = 1 if k else -1
        limb(pen, [o, (o[0] + 0.19 * d, 0.62 + nod), (o[0] + 0.3 * d, 0.78 + nod), (o[0] + 0.21 * d, 0.96)], [0.085, 0.075, 0.062, 0.03])
        limb(pen, [(o[0] + 0.15 * d, 0.59 + nod), (o[0] + 0.12 * d, 0.76 + nod)], [0.06, 0.028])
        limb(pen, [(o[0] + 0.27 * d, 0.71 + nod), (o[0] + 0.46 * d, 0.84 + nod)], [0.06, 0.028])
        limb(pen, [(o[0] + 0.1 * d, 0.56 + nod), (o[0] + 0.32 * d, 0.6 + nod)], [0.06, 0.028])
    for at, angles, w in near:
        p = chain(at, angles, (0.36, 0.38, 0.14))
        limb(pen, p, [w, 0.09, 0.052, 0.045])
        pen.dot(*p[-1], 0.036)


def portrait(pen, gape):
    """A cut-paper profile, facing right. gape opens the mouth."""
    g = gape
    face = [(0.3, 0.68), (0.45, 0.56), (0.47, 0.42), (0.39, 0.31), (0.51, 0.2), (0.74, 0.06), (0.69, -0.01), (0.46, -0.03)]
    face += [(0.48, -0.075), (0.61, -0.12), (0.57, -0.18), (0.3 - 0.12 * g, -0.205 - 0.04 * g)]
    face += [(0.55 - 0.06 * g, -0.245 - 0.17 * g), (0.56 - 0.06 * g, -0.31 - 0.17 * g), (0.41 - 0.05 * g, -0.355 - 0.17 * g)]
    face += [(0.5 - 0.07 * g, -0.44 - 0.17 * g), (0.42 - 0.07 * g, -0.53 - 0.17 * g), (0.22, -0.5 - 0.1 * g), (0.09, -0.5)]
    neck = [(0.08, -0.6), (0.15, -0.69), (0.42, -0.76), (0.6, -0.88), (0.64, -0.97), (0.0, -0.98), (-0.68, -0.97), (-0.63, -0.86), (-0.42, -0.72), (-0.24, -0.62), (-0.21, -0.48), (-0.26, -0.3)]
    head = [(-0.42, -0.06), (-0.5, 0.25), (-0.42, 0.55), (-0.2, 0.76), (0.08, 0.8)]
    solid(pen, face + neck + head)
    # Her hair is up, with a comb of loose curls.
    disc(pen, (-0.42, 0.66), 0.25, 0.21, 35)
    limb(pen, [(-0.42, 0.8), (-0.3, 0.95), (-0.1, 0.94), (-0.05, 0.85)], [0.09, 0.075, 0.06, 0.02])
    limb(pen, [(0.05, 0.76), (0.32, 0.72), (0.45, 0.6), (0.52, 0.64)], [0.13, 0.12, 0.07, 0.02])
    limb(pen, [(-0.3, -0.05), (-0.46, -0.24), (-0.38, -0.42), (-0.46, -0.54)], [0.1, 0.07, 0.05, 0.015])

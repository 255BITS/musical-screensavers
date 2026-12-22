import math


def draw(pen):
    # A palm that leans to the right. The shader bends it from its foot at
    # (-.2, -.96) and lets the crown at (.14, .36) nod.
    trunk = pen.smooth([(-0.2, -0.96), (-0.17, -0.55), (-0.06, -0.1), (0.14, 0.36)], False)
    n = len(trunk) - 1
    for i in range(n):
        pen.line(trunk[i : i + 2], 0.095 - 0.045 * i / n, 0.55)
    for a, far, drop in (
        (2.95, 0.86, 0.62),
        (2.45, 0.9, 0.42),
        (1.95, 0.74, 0.2),
        (1.4, 0.68, 0.14),
        (0.85, 0.8, 0.34),
        (0.3, 0.84, 0.6),
        (-0.25, 0.62, 0.5),
        (3.5, 0.6, 0.46),
    ):
        # Every frond is a rib with a fringe that hangs from it.
        rib, hem = [], []
        for i in range(13):
            t = i / 12
            x, y = 0.14 + far * t * math.cos(a), 0.36 + far * t * math.sin(a) * 0.72 - drop * t * t
            rib.append((x, y))
            hem.append((x, y - 0.17 * math.sin(math.pi * min(1, 0.1 + 0.9 * t)) ** 0.7))
        pen.shape(rib + hem[::-1], 0.3, 0, smooth=False)
        pen.line(rib, 0.036)
    pen.dot(0.1, 0.27, 0.05)
    pen.dot(0.2, 0.28, 0.05)

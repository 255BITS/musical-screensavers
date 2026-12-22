import math


def draw(pen):
    # Field lines of a magnet, r = L sin^2. The shader turns this half plane
    # about its left edge: x runs from the axis outwards, y along it.
    for reach, wide in ((0.62, 0.03), (0.98, 0.026), (1.42, 0.024), (1.9, 0.022)):
        line = []
        for i in range(61):
            a = math.pi * (0.04 + 0.92 * i / 60)
            r = reach * math.sin(a) ** 2
            line.append((-0.95 + r * math.sin(a), 1.18 * r * math.cos(a)))
        pen.line(line, wide)
    # Open lines leave the poles.
    for s in (-1, 1):
        pen.curve([(-0.93, 0.1 * s), (-0.87, 0.5 * s), (-0.7, 0.95 * s)], 0.022)
        pen.curve([(-0.94, 0.1 * s), (-0.93, 0.5 * s), (-0.9, 0.97 * s)], 0.022)

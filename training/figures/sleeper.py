import math


def frame(pen):
    # A round face in heavy strokes, like the sun on an old clock.
    ring = [(0.9 * math.cos(q), 0.9 * math.sin(q)) for q in [i * math.tau / 24 for i in range(24)]]
    pen.shape(ring, 0.04, 0.06, 0.8)
    for s in (-1, 1):
        pen.curve([(0.68 * s, 0.32), (0.42 * s, 0.5), (0.16 * s, 0.36)], 0.075)
    pen.curve([(0.05, 0.3), (0.03, 0.05), (-0.13, -0.14), (0.02, -0.2), (0.14, -0.15)], 0.06)


def draw(pen):
    # Its eyes are closed and it smiles in its sleep.
    frame(pen)
    for s in (-1, 1):
        pen.curve([(0.62 * s, 0.14), (0.4 * s, 0.0), (0.2 * s, 0.12)], 0.08)
    pen.curve([(-0.44, -0.4), (-0.2, -0.54), (0.0, -0.57), (0.2, -0.54), (0.44, -0.4)], 0.085)

import math


def draw(pen):
    # A round face with horns of feathers, two ringed eyes and a beak.
    head = [(0.78 * math.cos(q), -0.12 + 0.76 * math.sin(q)) for q in [i * math.tau / 24 for i in range(24)]]
    pen.shape(head, 0, 0.085)
    for s in (-1, 1):
        pen.shape([(0.2 * s, 0.56), (0.72 * s, 0.88), (0.7 * s, 0.26)], 0.9, 0.05, smooth=False)
        # Brows meet over the beak and rise to the horns.
        pen.curve([(0.0, -0.06), (0.16 * s, 0.3), (0.56 * s, 0.46)], 0.08)
        ring = [(0.37 * s + 0.27 * math.cos(q), -0.06 + 0.27 * math.sin(q)) for q in [i * math.tau / 16 for i in range(16)]]
        pen.shape(ring, 0, 0.075)
        pen.dot(0.37 * s, -0.06, 0.12)
    pen.shape([(-0.11, -0.16), (0.11, -0.16), (0.0, -0.52)], 1.0, 0.03, smooth=False)
    for x, y in ((-0.3, -0.56), (0.3, -0.56), (0.0, -0.68)):
        pen.curve([(x - 0.12, y + 0.05), (x, y - 0.05), (x + 0.12, y + 0.05)], 0.05)

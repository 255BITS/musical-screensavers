import math


def draw(pen):
    # One tail feather of a peacock, eye at the top. The tail is a fan of these.
    def ring(rx, ry, y, width, value=1.0):
        pen.shape([(rx * math.sin(math.tau * k / 14), y + ry * math.cos(math.tau * k / 14)) for k in range(14)], 0, width, value)

    ring(0.38, 0.42, 0.54, 0.024, 0.8)
    ring(0.24, 0.27, 0.52, 0.03)
    pen.shape([(0, 0.28), (-0.12, 0.44), (-0.1, 0.58), (0, 0.52), (0.1, 0.58), (0.12, 0.44)], 0.9, 0.02)
    pen.curve([(0, -0.97), (0.02, -0.4), (0, 0.12)], 0.028)
    for y, w in ((-0.55, 0.16), (-0.3, 0.22), (-0.05, 0.28)):
        for s in (-1, 1):
            pen.curve([(0.01, y), (s * w * 0.6, y + 0.08), (s * w, y + 0.24)], 0.02, 0.8)

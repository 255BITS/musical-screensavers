import math


def draw(pen):
    # The bird without its fan: the flower behind it is the fan.
    body = [(0.08, 0.5), (0.1, 0.26), (0.24, -0.02), (0.31, -0.36), (0.2, -0.64), (0.0, -0.76)]
    body += [(-0.2, -0.64), (-0.31, -0.36), (-0.24, -0.02), (-0.1, 0.26), (-0.07, 0.5)]
    pen.shape(body, 0.3, 0.035)
    head = [(-0.1, 0.55), (-0.06, 0.68), (0.06, 0.7), (0.14, 0.62), (0.32, 0.55), (0.14, 0.52), (0.06, 0.45), (-0.05, 0.45)]
    pen.shape(head, 0.7, 0.03)
    pen.erase(0.05, 0.6, 0.03)
    # A crown of pins.
    for k in range(5):
        a = math.radians(140 - 22 * k)
        x, y = 0.28 * math.cos(a), 0.66 + 0.27 * math.sin(a)
        pen.line([(0.02, 0.68), (x, y)], 0.014)
        pen.dot(x, y, 0.034)
    # Scales on the breast.
    for y, w in ((0.08, 0.12), (-0.1, 0.17), (-0.28, 0.2), (-0.46, 0.18)):
        for s in (-1, 1):
            pen.curve([(0, y), (0.5 * w * s, y - 0.09), (w * s, y)], 0.02)
    # Wings held low, and two feet.
    for s in (-1, 1):
        pen.shape([(0.24 * s, -0.04), (0.44 * s, -0.24), (0.46 * s, -0.56), (0.32 * s, -0.7), (0.3 * s, -0.36)], 0.35, 0.028)
        pen.line([(0.1 * s, -0.74), (0.12 * s, -0.94)], 0.026)
        for t in (-0.09, 0.0, 0.09):
            pen.line([(0.12 * s, -0.92), (0.12 * s + t, -0.98)], 0.02)

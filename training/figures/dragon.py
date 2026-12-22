import math


def draw(pen):
    # A long body in three coils, head up on the right.
    body = [(-0.92, -0.1), (-0.7, 0.28), (-0.42, 0.1), (-0.3, -0.38), (0.0, -0.5), (0.18, -0.12)]
    body += [(0.05, 0.3), (0.3, 0.52), (0.58, 0.38)]
    pen.curve(body, 0.15, 0.4)
    pen.curve(body, 0.035)
    # A ridge of fins along the back.
    path = pen.smooth(body, False)
    for i in range(4, len(path) - 8, 7):
        (x, y), (u, v) = path[i], path[i + 2]
        dx, dy = u - x, v - y
        n = math.hypot(dx, dy) or 1
        nx, ny = -dy / n, dx / n
        pen.line([(x + nx * 0.07, y + ny * 0.07), (x + nx * 0.16 - dx, y + ny * 0.16 - dy)], 0.02)
    # Head: jaw, brow, horns, whiskers.
    pen.shape([(0.52, 0.48), (0.68, 0.56), (0.9, 0.42), (0.94, 0.33), (0.76, 0.32), (0.58, 0.28)], 0.5, 0.03)
    pen.curve([(0.62, 0.3), (0.78, 0.22), (0.88, 0.25)], 0.03)
    pen.curve([(0.62, 0.55), (0.52, 0.72), (0.36, 0.78)], 0.028)
    pen.curve([(0.7, 0.55), (0.66, 0.74), (0.54, 0.86)], 0.028)
    pen.curve([(0.9, 0.34), (0.98, 0.16), (0.86, 0.02)], 0.016)
    pen.curve([(0.84, 0.3), (0.8, 0.1), (0.66, 0.0)], 0.016)
    pen.erase(0.74, 0.44, 0.03)
    pen.dot(0.74, 0.44, 0.014)
    # Legs.
    for x, y, s in ((-0.36, -0.12, -1), (0.12, 0.08, 1), (-0.62, 0.24, 1)):
        pen.curve([(x, y), (x + 0.14 * s, y - 0.12), (x + 0.1 * s, y - 0.25)], 0.05, 0.8)
        for k in (-0.06, 0.0, 0.06):
            pen.line([(x + 0.1 * s, y - 0.25), (x + 0.1 * s + k, y - 0.33)], 0.018)
    pen.curve([(-0.92, -0.1), (-0.98, -0.3), (-0.86, -0.42)], 0.05)

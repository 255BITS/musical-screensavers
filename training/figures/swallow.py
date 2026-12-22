def draw(pen):
    # A swallow seen from above, flying up the canvas. It is symmetric, so
    # its span can be drawn in and out for a wingbeat.
    half = [(0.0, 0.62), (0.07, 0.55), (0.1, 0.42), (0.24, 0.4), (0.44, 0.34), (0.66, 0.16), (0.84, -0.1), (0.95, -0.38)]
    half += [(0.76, -0.16), (0.56, 0.0), (0.36, 0.06), (0.17, 0.05), (0.1, -0.12), (0.1, -0.28)]
    tail = [(0.17, -0.5), (0.3, -0.88), (0.12, -0.62), (0.0, -0.42)]
    right = half + tail
    left = [(-x, y) for x, y in reversed(right[1:-1])]
    pen.shape(right + left, 0.22, 0.032)
    for s in (-1, 1):
        # Two rows of feathers.
        pen.curve([(0.16 * s, 0.24), (0.42 * s, 0.2), (0.66 * s, 0.04), (0.82 * s, -0.17)], 0.018)
        for x, y, u, v in ((0.3, 0.22, 0.32, 0.07), (0.46, 0.18, 0.52, 0.02), (0.6, 0.09, 0.68, -0.08)):
            pen.line([(x * s, y), (u * s, v)], 0.016)
    pen.curve([(-0.06, 0.42), (0.0, 0.36), (0.06, 0.42)], 0.02)
    pen.dot(0.0, 0.52, 0.03)

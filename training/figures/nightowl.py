def draw(pen):
    # The wings, body and tail of an owl that glides straight at you. Its
    # face is a figure of its own, owlface.
    for s in (-1, 1):
        top = [(0.06, 0.2), (0.28, 0.4), (0.55, 0.46), (0.8, 0.38), (0.97, 0.16)]
        pen.curve([(x * s, y) for x, y in top], 0.07)
        # Five broad flight feathers, spread like fingers.
        for x, y, u, v, w in (
            (0.93, 0.2, 0.93, -0.16, 0.085),
            (0.77, 0.3, 0.78, -0.3, 0.1),
            (0.6, 0.34, 0.6, -0.38, 0.105),
            (0.43, 0.34, 0.42, -0.4, 0.105),
            (0.27, 0.28, 0.25, -0.36, 0.1),
        ):
            pen.line([(x * s, y), (u * s, v)], w, 0.62)
    pen.shape([(0.13, 0.24), (0.15, -0.1), (0.08, -0.4), (-0.08, -0.4), (-0.15, -0.1), (-0.13, 0.24)], 0.4, 0.035)
    for x in (-0.15, 0.0, 0.15):
        pen.line([(0.25 * x, -0.42), (x, -0.86)], 0.09, 0.8)

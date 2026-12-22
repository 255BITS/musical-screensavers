def draw(pen):
    # What a cuttlefish dreams about. Wide shell, stalked eyes, two raised claws.
    pen.shape(
        [(-0.42, 0.02), (-0.3, 0.2), (0.0, 0.26), (0.3, 0.2), (0.42, 0.02), (0.24, -0.2), (0.0, -0.26), (-0.24, -0.2)], 0.4, 0.04
    )
    # The ridge across the shell.
    pen.curve([(-0.27, 0.04), (-0.12, 0.1), (0.0, 0.05), (0.12, 0.1), (0.27, 0.04)], 0.024)
    for s in (-1, 1):
        pen.line([(0.12 * s, 0.22), (0.15 * s, 0.37)], 0.026)
        pen.dot(0.155 * s, 0.41, 0.05)
        # An arm with its elbow out, and an open claw above it.
        pen.curve([(0.36 * s, 0.12), (0.56 * s, 0.14), (0.64 * s, 0.3), (0.58 * s, 0.42)], 0.06)
        pen.shape([(0.55 * s, 0.4), (0.42 * s, 0.56), (0.38 * s, 0.78), (0.46 * s, 0.86), (0.52 * s, 0.68), (0.6 * s, 0.6)], 0.75, 0.025)
        pen.shape([(0.6 * s, 0.4), (0.76 * s, 0.54), (0.78 * s, 0.74), (0.68 * s, 0.88), (0.67 * s, 0.7), (0.58 * s, 0.6)], 0.75, 0.025)
        # Three walking legs, each with one sharp knee.
        for knee, foot, y in (((0.72, 0.1), (0.94, -0.16), 0.0), ((0.66, -0.12), (0.8, -0.44), -0.08), ((0.5, -0.3), (0.52, -0.62), -0.15)):
            pen.line([(0.34 * s, y), (knee[0] * s, knee[1])], 0.045)
            pen.line([(knee[0] * s, knee[1]), (foot[0] * s, foot[1])], 0.03)

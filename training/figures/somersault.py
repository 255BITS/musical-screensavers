def draw(pen):
    # The same artist in the air, tucked: the head bowed over the knees, the
    # shins pulled in by both hands. Clear air between trunk, thigh and shin
    # keeps it a person and not a ball.
    pen.curve([(-0.3, -0.42), (-0.42, -0.08), (-0.34, 0.26), (-0.1, 0.44)], 0.26)
    pen.dot(0.18, 0.72, 0.19)
    pen.line([(-0.06, 0.48), (0.06, 0.6)], 0.12)
    pen.curve([(-0.3, -0.46), (0.06, -0.24), (0.46, 0.08)], 0.19)
    pen.curve([(0.46, 0.08), (0.4, -0.3), (0.26, -0.72)], 0.14)
    pen.curve([(0.26, -0.72), (0.36, -0.82), (0.54, -0.84)], 0.09)
    pen.curve([(-0.08, 0.36), (0.3, 0.36), (0.62, 0.2)], 0.085)
    pen.curve([(0.62, 0.2), (0.64, -0.06), (0.5, -0.2)], 0.075)

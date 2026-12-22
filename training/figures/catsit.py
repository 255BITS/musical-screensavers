def draw(pen):
    # The body of a cat that sits facing us, without its head and its tail.
    side = [(0.2, 0.94), (0.32, 0.62), (0.34, 0.2), (0.5, -0.1), (0.68, -0.44), (0.66, -0.78), (0.44, -0.94)]
    for s in (-1, 1):
        pen.curve([(s * x, y) for x, y in side], 0.032)
        # Front legs, haunches and paws.
        pen.curve([(s * 0.24, 0.06), (s * 0.2, -0.3), (s * 0.24, -0.78), (s * 0.3, -0.94)], 0.026)
        pen.curve([(s * 0.42, -0.36), (s * 0.34, -0.6), (s * 0.44, -0.8)], 0.022, 0.8)
    pen.line([(-0.44, -0.94), (0.44, -0.94)], 0.03)
    pen.curve([(0.0, -0.1), (0.0, -0.5), (0.0, -0.92)], 0.026)
    # The ruff on its chest.
    pen.curve([(-0.2, 0.52), (-0.1, 0.36), (0.0, 0.26), (0.1, 0.36), (0.2, 0.52)], 0.022, 0.8)

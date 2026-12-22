def draw(pen):
    # A small stout ship: a deep hull with a high stern, and few, broad sails
    # full of wind with clear air between them.
    hull = [(-0.92, -0.1), (-0.84, -0.13), (-0.6, -0.36), (0.0, -0.42), (0.5, -0.38), (0.96, -0.2)]
    hull += [(0.78, -0.56), (0.5, -0.82), (0.0, -0.88), (-0.5, -0.84), (-0.76, -0.62), (-0.88, -0.34)]
    pen.shape(hull, 1.0, 0.0)

    def sail(x, low, high, foot, head, belly):
        # The wind comes from the stern and rounds both edges to the bow.
        left = [(x - head, high), (x - head + belly * 0.8, (low + high) / 2), (x - foot, low)]
        right = [(x + foot, low), (x + foot + belly, (low + high) / 2), (x + head, high)]
        a, b = pen.smooth(left, False), pen.smooth(right, False)
        pen.shape([*map(tuple, a), *map(tuple, b)], 1.0, 0.0, smooth=False)

    sail(-0.55, -0.22, 0.34, 0.2, 0.15, 0.1)
    sail(-0.02, -0.27, 0.32, 0.28, 0.24, 0.13)
    sail(-0.02, 0.4, 0.8, 0.22, 0.15, 0.1)
    sail(0.48, -0.2, 0.42, 0.16, 0.12, 0.08)
    pen.shape([(0.78, 0.36), (1.0, -0.12), (0.78, -0.16)], 1.0, 0.0, smooth=False)
    pen.line([(-0.02, 0.8), (-0.02, 0.98)], 0.03)
    pen.shape([(0.0, 0.99), (-0.24, 0.93), (0.0, 0.86)], 1.0, 0.0, smooth=False)

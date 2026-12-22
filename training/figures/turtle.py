def draw(pen):
    # A sea turtle from above, swimming to the right.
    for s in (1, -1):
        # Long front flippers swept back, short ones at the rear.
        front = [(0.42, 0.24 * s), (0.4, 0.46 * s), (0.24, 0.72 * s), (-0.04, 0.95 * s), (-0.16, 0.93 * s)]
        front += [(-0.02, 0.68 * s), (0.08, 0.36 * s)]
        pen.shape(front, 0.75, 0.03)
        rear = [(-0.5, 0.18 * s), (-0.62, 0.36 * s), (-0.86, 0.5 * s), (-0.92, 0.42 * s), (-0.76, 0.2 * s)]
        pen.shape(rear, 0.75, 0.03)
    pen.shape([(-0.7, 0.05), (-0.86, 0.0), (-0.7, -0.05)], 0.75, 0.02)
    # Neck and head.
    pen.shape([(0.5, 0.12), (0.72, 0.12), (0.86, 0.11), (0.95, 0.0), (0.86, -0.11), (0.72, -0.12), (0.5, -0.12)], 0.8, 0.03)
    # The shell is a broad heart, widest behind the shoulders.
    half = [(0.56, 0.0), (0.5, 0.2), (0.28, 0.37), (0.0, 0.41), (-0.3, 0.33), (-0.56, 0.17)]
    shell = half + [(-0.7, 0.0)] + [(x, -y) for x, y in half[:0:-1]]
    pen.shape(shell, 0.45, 0.045)

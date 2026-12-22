def draw(pen):
    # A round whale, its flukes in the air. Rows of balls (x, y, radius), as in
    # src/radio/wonders/cumulus-herd.js, a quarter larger than the canvas.
    rows = [
        [(0.62, -0.05, 0.33), (0.36, 0, 0.41), (0.02, -0.01, 0.37), (-0.3, 0.02, 0.26)],
        [(-0.34, 0.03, 0.23), (-0.55, 0.11, 0.15), (-0.72, 0.24, 0.1), (-0.8, 0.38, 0.085)],
        [(-0.8, 0.4, 0.09), (-0.94, 0.52, 0.1), (-1.08, 0.56, 0.065), (-1.17, 0.53, 0.04)],
        [(-0.79, 0.4, 0.09), (-0.7, 0.55, 0.1), (-0.58, 0.63, 0.065), (-0.48, 0.63, 0.04)],
        [(0.22, -0.22, 0.1), (0.08, -0.38, 0.105), (-0.08, -0.5, 0.075), (-0.2, -0.55, 0.045)],
    ]
    for row in rows:
        for a, b in zip(row, row[1:]):
            for i in range(17):
                x, y, r = (p + (q - p) * i / 16 for p, q in zip(a, b))
                pen.dot(x / 1.25, y / 1.25, r / 1.25, 0.55 if r > 0.2 else 1.0)

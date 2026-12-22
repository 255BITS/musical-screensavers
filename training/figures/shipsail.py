def draw(pen):
    # One square sail with the wind behind it, blowing to the right.
    pen.line([(-0.72, 0.86), (0.66, 0.86)], 0.04)
    pen.curve([(0.66, 0.86), (0.9, 0.42), (0.97, -0.1), (0.86, -0.66)], 0.032)
    pen.curve([(-0.72, 0.86), (-0.5, 0.4), (-0.52, -0.1), (-0.82, -0.66)], 0.032)
    pen.curve([(-0.82, -0.66), (-0.3, -0.4), (0.32, -0.4), (0.86, -0.66)], 0.032)
    # Two seams that show the belly of the cloth.
    pen.curve([(-0.24, 0.84), (0.0, 0.3), (-0.16, -0.38)], 0.018, 0.6)
    pen.curve([(0.24, 0.84), (0.5, 0.3), (0.34, -0.38)], 0.018, 0.6)

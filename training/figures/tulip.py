def draw(pen):
    # The tulip of the marblers: one deep cup with three pointed petals, on a
    # long stalk between two narrow leaves that end in a needle's flick.
    right = [(0.0, 0.0), (0.27, 0.03), (0.45, 0.2), (0.49, 0.46), (0.52, 0.68), (0.66, 0.96), (0.42, 0.84), (0.27, 0.62)]
    right += [(0.18, 0.76), (0.0, 1.0)]
    left = [(-x, y) for x, y in right[-2:0:-1]]
    pen.shape(right + left, 1.0, 0.0)
    pen.curve([(0.0, 0.05), (0.02, -0.3), (-0.01, -0.66), (0.0, -0.97)], 0.075)
    pen.shape([(0.02, -0.92), (0.2, -0.66), (0.42, -0.44), (0.88, -0.2), (0.6, -0.56), (0.3, -0.84)], 1.0, 0.0)
    pen.shape([(-0.02, -0.92), (-0.16, -0.56), (-0.3, -0.34), (-0.66, -0.04), (-0.5, -0.42), (-0.26, -0.78)], 1.0, 0.0)

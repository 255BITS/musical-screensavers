def draw(pen):
    # A chameleon, facing left. The shader adds its tail, which winds up from
    # (.5, .14), the branch below its feet, and an eye at (-.53, .29).
    head = [(-0.82, 0.17), (-0.74, 0.31), (-0.58, 0.42), (-0.4, 0.56), (-0.26, 0.66), (-0.25, 0.48), (-0.17, 0.4)]
    back = [(0.0, 0.5), (0.2, 0.48), (0.38, 0.36), (0.52, 0.16)]
    belly = [(0.38, -0.02), (0.18, -0.11), (-0.06, -0.1), (-0.24, 0.02), (-0.44, 0.07), (-0.64, 0.08)]
    pen.shape(head + back + belly, 0.22, 0.036)
    pen.erase(-0.53, 0.29, 0.13)
    # Two legs hold on to the branch.
    for hip, knee, foot in (((-0.14, 0.0), (-0.3, -0.17), (-0.17, -0.37)), ((0.24, -0.04), (0.02, -0.2), (0.14, -0.38))):
        pen.line([hip, knee, foot], 0.075, 0.9)

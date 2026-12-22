def draw(pen):
    # The hull of a tall ship, bow to the right. Masts and sails belong to
    # the scene, which hangs them and lets them fill with wind.
    pen.line([(-0.86, 0.36), (-0.52, 0.36), (-0.44, 0.08), (0.42, 0.04), (0.72, 0.2)], 0.03)
    pen.curve([(-0.86, 0.36), (-0.82, 0.0), (-0.7, -0.24), (-0.52, -0.36)], 0.03)
    pen.curve([(-0.52, -0.36), (0.0, -0.4), (0.42, -0.34), (0.6, -0.14), (0.72, 0.2)], 0.03)
    # The gun deck and the bowsprit.
    pen.curve([(-0.78, -0.04), (-0.2, -0.14), (0.3, -0.13), (0.63, -0.02)], 0.024, 0.9)
    pen.line([(0.72, 0.2), (0.97, 0.4)], 0.03)
    # Lanterns in the windows of the stern.
    for x in (-0.76, -0.64):
        pen.dot(x, 0.19, 0.036)

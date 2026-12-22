import math


def draw(pen):
    # A low wedge of a sports car, facing right. Only its shell: the shader adds
    # window, fins and wing, and turns the wheels at (-.57, -.2) and (.56, -.2).
    def arch(x):
        return [(x + 0.2 * math.cos(a), -0.2 + 0.2 * math.sin(a)) for a in [math.pi * i / 9 for i in range(10)]]

    top = [(-0.94, -0.21), (-0.99, 0.08), (-0.92, 0.13), (-0.5, 0.13), (-0.22, 0.34), (0.02, 0.34), (0.48, 0.07), (0.97, -0.1), (0.99, -0.21)]
    pen.shape(top + arch(0.56) + arch(-0.57), 0.07, 0.04, smooth=False)

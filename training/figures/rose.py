import math


def draw(pen):
    def petal(a, lean, near, far, wide, fill=0.2):
        # An open petal: a broad lip with a slight point. It hides what is
        # behind it, so the flower reads as layers and not as wire.
        rim = []
        side = 0.6 * far + 0.4 * near
        lip = ((-0.72, near), (-1, side), (-0.62, 0.97 * far), (0, 1.05 * far), (0.62, 0.97 * far), (1, side), (0.72, near))
        for x, y in lip:
            t = a + lean + wide * x
            rim.append((y * math.sin(t), 0.36 + 0.94 * y * math.cos(t)))
        path = pen.smooth(rim, True)
        for value, clear in ((0, True), (fill, False)):
            pen._lay(lambda d: d.polygon(pen._px(path), fill=255), value, clear)
        pen.curve(rim, 0.032)

    # Sepals, stem and two leaves come first, the flower covers their ends.
    pen.curve([(0.0, 0.0), (0.05, -0.5), (0.0, -0.97)], 0.05)
    for s, x, y, h in ((1, 0.045, -0.48, 0.2), (-1, 0.035, -0.7, 0.17)):
        pen.shape([(x, y), (x + 0.2 * s, y + 0.0), (x + 0.44 * s, y + h), (x + 0.16 * s, y + h * 0.95)], 0.35, 0.028)
        pen.line([(x, y), (x + 0.36 * s, y + h * 0.86)], 0.018)
    for k in range(5):
        petal(math.tau * k / 5 + 0.35, 0.0, 0.2, 0.6, 0.72)
    for k in range(4):
        petal(math.tau * k / 4 + 0.95, 0.1, 0.14, 0.42, 0.86)
    for k in range(3):
        petal(math.tau * k / 3 + 0.2, 0.15, 0.06, 0.265, 1.12, 0.35)
    # The bud: petals still wound around each other.
    pen._lay(lambda d: d.ellipse([*pen._px([(-0.13, 0.49)])[0], *pen._px([(0.13, 0.23)])[0]], fill=255), 0.2, True)
    bud = [(0.012 + 0.0062 * i, 0.5 * i) for i in range(23)]
    pen.curve([(r * math.cos(a), 0.36 + r * math.sin(a)) for r, a in bud], 0.022)

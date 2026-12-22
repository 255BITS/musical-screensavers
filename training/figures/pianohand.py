import math

import numpy as np
from PIL import Image, ImageFilter


def draw(pen):
    # The right hand of a pianist seen from above: thumb left, fingers up,
    # spread over a chord. Wrist and cuff leave at the bottom.
    fingers = [
        # knuckle, middle joint, tip, width
        ((-0.24, -0.36), (-0.52, -0.06), (-0.71, 0.24), 0.19),
        ((-0.24, 0.06), (-0.35, 0.44), (-0.39, 0.78), 0.165),
        ((-0.03, 0.12), (-0.04, 0.56), (-0.03, 0.9), 0.17),
        ((0.17, 0.08), (0.26, 0.48), (0.31, 0.79), 0.16),
        ((0.34, -0.06), (0.51, 0.24), (0.62, 0.5), 0.14),
    ]
    flesh = type(pen)()
    for a, b, c, w in fingers:
        flesh.curve([a, b, c], w)
    flesh.shape([(-0.34, 0.04), (0.0, 0.14), (0.34, 0.06), (0.43, -0.16), (0.3, -0.5), (0.25, -0.72)]
                + [(-0.17, -0.72), (-0.24, -0.5), (-0.36, -0.3)], 1.0, 0.03)
    mask = Image.fromarray((np.asarray(flesh.ink) * 255).astype(np.uint8))
    core = mask
    for _ in range(2):
        core = core.filter(ImageFilter.MinFilter(13))
    skin = np.where(np.asarray(core) > 127, 0.1, 1.0) * (np.asarray(mask) > 127)
    pen.ink = Image.fromarray(skin.astype(np.float32))
    # Tendons run from the wrist to each finger. Nails and joints catch light.
    for a, b, c, _ in fingers[1:]:
        pen.curve([(0.03 + 0.3 * a[0], -0.5), (a[0] * 0.85, a[1] - 0.24), (a[0], a[1] + 0.05)], 0.026, 0.7)
    for a, b, c, _ in fingers:
        dx, dy = c[0] - b[0], c[1] - b[1]
        n = math.hypot(dx, dy)
        pen.line([(c[0] - 0.03 * dx / n, c[1] - 0.03 * dy / n), (c[0] + 0.02 * dx / n, c[1] + 0.02 * dy / n)], 0.05)
        pen.line([(b[0] - 0.035 * dy / n, b[1] + 0.035 * dx / n), (b[0] + 0.035 * dy / n, b[1] - 0.035 * dx / n)], 0.026)
    # A white cuff with its button.
    pen.shape([(-0.27, -0.72), (0.35, -0.72), (0.38, -0.96), (-0.3, -0.96)], 0.4, 0.035, smooth=False)
    pen.dot(0.24, -0.84, 0.032)

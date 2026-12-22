import math


def draw(pen):
    # The serpent runs clockwise round the ring and takes its own tail.
    # Angle 0 is the neck, the tail comes back between the jaws after a turn.
    ring, start, turn = 0.66, math.radians(128), math.radians(322)

    def at(k, out=0.0):
        a = start - k * turn
        r = ring + out
        return (r * math.cos(a), r * math.sin(a))

    # A slim neck, a strong back, and a tail that runs out to a point.
    def width(k):
        return 0.012 + 0.14 * (0.62 + 0.38 * math.sin(math.pi * min(1, k * 1.5))) * (1 - k**1.6) ** 0.9

    steps = [i / 60 for i in range(61)]
    outer = [at(k, width(k)) for k in steps]
    inner = [at(k, -width(k)) for k in reversed(steps)]
    pen.shape(outer + inner, 0.5, 0.022, smooth=False)
    # Dark bars across the back, narrower towards the tail.
    for i in range(1, 17):
        k = i / 18.5
        for j in range(9):
            pen.erase(*at(k + 0.004 * abs(j - 4), (j - 4) / 4 * 0.72 * width(k)), 0.16 * width(k))

    # The head follows the ring too: f forwards from the neck, o outwards.
    def h(f, o):
        a, r = start + f / ring, ring + o
        return (r * math.cos(a), r * math.sin(a))

    # Wide at the cheeks, with the jaws held open round the tail.
    skull = [h(-0.14, 0.08), h(-0.04, 0.2), h(0.12, 0.27), h(0.28, 0.25), h(0.44, 0.24), h(0.57, 0.25), h(0.65, 0.18)]
    skull += [h(0.58, 0.12), h(0.42, 0.12), h(0.26, 0.09), h(0.1, 0.02), h(-0.1, 0.0)]
    pen.shape(skull, 0.9, 0.03)
    jaw = [h(-0.14, -0.06), h(-0.04, -0.14), h(0.12, -0.2), h(0.32, -0.24), h(0.5, -0.24), h(0.56, -0.19), h(0.46, -0.15)]
    jaw += [h(0.28, -0.12), h(0.12, -0.05), h(-0.1, 0.0)]
    pen.shape(jaw, 0.9, 0.03)
    # Fangs and a horn that lies back over the neck.
    pen.line([h(0.52, 0.13), h(0.49, 0.03)], 0.03)
    pen.line([h(0.44, -0.15), h(0.42, -0.06)], 0.026)
    pen.curve([h(0.04, 0.24), h(-0.1, 0.3), h(-0.28, 0.31)], 0.05)
    # The scene lights the eye in this hole.
    pen.erase(*h(0.2, 0.17), 0.062)

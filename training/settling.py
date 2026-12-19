"""Six materials answering the same recorded motion of a printed letter.

The paired critic sees neighboring instants under one style. Real examples
are an ensemble of impacts with different directions, drag, elasticity and
fragmentation. This file is training-only. In particular, the renderer
doesn't evaluate these profiles or optimize the final particle positions.
"""

import torch

MEDIA = ("keel", "fluke", "precession", "ember", "shards", "pappus")
SOURCES = dict.fromkeys(MEDIA, "letter-impacts")


def target(name, x, style):
    (
        t,
        arch,
        s,
        c,
        fast,
        second,
        u,
        across,
        middle,
        mass,
        heading,
        glint,
        grip,
        thrust,
        pull,
        accent,
    ) = x.unbind(1)
    a, b, d, e, f, g = style.unbind(1)
    # Travelling waves evaluated in coordinates of the original word.
    # The phase critic receives these interactions for both populations.
    chase = s * middle - c * across
    wake = c * middle + s * across
    fall = 0.5 * (1 + t)
    light = 0.5 * (1 - mass)
    soft = 0.5 * (1 + arch)

    # Translation starts with a small counter-motion to the weight of the
    # word. High adhesion moves more of a stroke before it starts to split.
    if name == "keel":
        # A row of heavy pieces breaking the surface at staggered times.
        roll = 0.23 * chase + 0.24 * u + 0.15 * wake
        heave = 1.36 * fall - 0.5 * s + 0.19 * wake + 0.32 * mass
        turn = 0.19 * across + 0.21 * fast + 0.17 * chase
        squash = 0.46 * s - 0.69 * arch + 0.38 * second
        normal = 0.19 * chase + 0.2 * middle
        fracture = 0.41 * pull + 0.36 * mass - 0.34 * fast
        slip = 0.36 * across + 0.29 * c
        spray = -0.83 * arch - 0.35 * mass + 0.35 * fast
    elif name == "fluke":
        # A pull back, then a sculling action and curling backwash.
        roll = 0.19 * u + 0.4 * chase + 0.34 * c + 0.39 * t
        heave = 0.47 * chase - 0.78 * fall - 0.31 * fast - 0.42 * light
        turn = 0.56 * wake + 0.33 * across - 0.27 * s
        squash = 0.44 * c - 0.36 * second + 0.46 * arch
        normal = 0.72 * across + 0.39 * s + 0.28 * fast
        fracture = -0.29 * chase + 0.42 * fast + 0.38 * light
        slip = -0.34 * middle + 0.53 * chase + 0.37 * across
        spray = -0.65 * fall - 0.46 * light + 0.38 * wake
    elif name == "precession":
        # Slide along a tangent, preserving the long axis of the word.
        roll = 0.92 * fall + 0.4 * s + 0.31 * across - 0.21 * second
        heave = 0.74 * across - 0.43 * chase + 0.21 * heading + 0.19 * c
        turn = 0.65 * t + 0.34 * across + 0.39 * arch - 0.24 * second
        squash = 0.39 * wake - 0.44 * fast + 0.19 * arch
        normal = 0.84 * middle + 0.47 * chase - 0.21 * s
        fracture = 0.54 * across + 0.31 * second + 0.19 * chase
        slip = 0.92 * fall + 0.39 * middle - 0.38 * chase
        spray = 0.69 * across + 0.71 * wake - 0.27 * grip
    elif name == "ember":
        roll = 0.36 * u + 0.37 * wake + 0.28 * fast
        heave = 0.4 * s - 0.34 * mass - 1.17 * fall + 0.28 * chase
        turn = -0.49 * across + 0.32 * second + 0.44 * chase
        squash = 0.53 * arch - 0.32 * c - 0.46 * fast
        normal = 0.44 * chase + 0.41 * fast - 0.26 * second
        fracture = 0.32 * s + 0.51 * light + 0.43 * middle
        slip = 0.59 * across + 0.42 * wake + 0.39 * fast
        spray = -0.69 * fall - 0.54 * light - 0.55 * arch + 0.22 * second
    elif name == "shards":
        # Build tension, split on a diagonal, release the two sides.
        roll = 0.21 * chase + 0.67 * u + 0.42 * fast
        heave = 0.68 * fall + 0.37 * middle - 0.32 * second - 0.43 * s
        turn = 0.65 * across - 0.46 * c + 0.23 * t
        squash = 0.41 * fast + 0.35 * s - 0.54 * arch
        normal = 0.71 + 0.56 * t + 0.59 * across
        fracture = 0.43 * across + 0.38 * wake - 0.45 * grip
        slip = 0.95 * u + 0.34 * second + 0.37 * chase
        spray = 0.53 * fall + 0.53 * middle + 0.35 * mass - 0.29 * chase
    else:
        assert name == "pappus"
        # Seeds separate from a bowed stem and turn over in still air.
        roll = 0.43 * across + 0.48 * fall - 0.47 * chase
        heave = 0.49 * s - 0.86 * fall - 0.49 * light + 0.32 * wake
        turn = 0.58 * chase - 0.38 * across - 0.39 * s
        squash = 0.42 * fast - 0.36 * s + 0.23 * chase
        normal = 0.54 * across - 0.52 * wake + 0.38 * t
        fracture = -0.51 * middle + 0.46 * light + 0.28 * c
        slip = 0.54 * u + 0.49 * fall - 0.45 * wake
        spray = -0.92 * light - 0.38 * fall + 0.41 * chase - 0.22 * fast
    return torch.stack(
        (
            roll + 0.23 * thrust + 0.17 * accent + 0.26 * a + 0.16 * d,
            heave + 0.21 * pull - 0.27 * grip + 0.14 * accent + 0.2 * b + 0.12 * f,
            turn + 0.18 * thrust - 0.21 * grip + 0.31 * d + 0.16 * g,
            squash + 0.33 * mass - 0.2 * glint + 0.26 * e - 0.2 * b,
            normal + 0.29 * heading + 0.16 * glint + 0.29 * f + 0.13 * b,
            fracture - 0.27 * grip + 0.32 * accent + 0.26 * g + 0.15 * d,
            slip + 0.31 * thrust + 0.25 * glint + 0.34 * a - 0.25 * e,
            spray + 0.23 * pull - 0.29 * accent * soft + 0.25 * b - 0.29 * f,
        ),
        1,
    ).tanh()

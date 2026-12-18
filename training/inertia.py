"""Discriminator examples for motion of whole, weighted glyphs and their wakes.

The renderer never sees these functions. It gets the unmodified eight
outputs of a conditional generator and one stable learned row per gesture.
A pair describes the same letter at adjacent instants of the same recording.
Both directions use t=1 for the reading pose, t=0 for the surrounding scene.
"""

import math

import torch

ARRIVALS = (
    "capture",
    "buoyancy",
    "mantle",
    "updraft",
    "escapement",
    "cleave",
    "billow",
    "unfurl",
    "induction",
    "snowfall",
    "coupling",
    "systole",
)
DEPARTURES = (
    "infall",
    "soundings",
    "siphon",
    "charcoal",
    "damper",
    "refold",
    "unspool",
    "samara",
    "grounding",
    "flurry",
    "slipstream",
    "diastole",
)
WAKES = (
    "capillary",
    "chronos",
    "effervescence",
    "tinder",
    "shiver",
    "petals",
    "ripcord",
)
SOURCES = {
    **dict.fromkeys(ARRIVALS, "letter-arrival"),
    **dict.fromkeys(DEPARTURES, "letter-departure"),
    **dict.fromkeys(WAKES, "letter-wake"),
}


def pair(name, now, before, random):
    u = 2 * random() - 1
    mass = 2 * random() - 1
    pull = 2 * random() - 1
    phase = random()
    distance = (0.013 + 0.036 * random()) * (1 if name not in DEPARTURES else -1)
    w = math.pi * u

    def frame(t, music):
        a = t * math.tau
        if name == "ripcord":
            # Only quadrature channels may encode a repeating cycle.
            t = torch.zeros_like(t) + 0.5
        return torch.cat(
            (
                2 * t - 1,
                2 * (math.pi * t).sin() - 1,
                a.sin(),
                a.cos(),
                (2 * a).sin(),
                (2 * a).cos(),
                u,
                w.sin(),
                w.cos(),
                mass,
                pull,
                music[:, [4, 5, 6, 3, 15]],
            ),
            1,
        )

    return frame(phase, now), frame((phase - distance).clamp(0, 1), before)


def target(name, x, style):
    # The local axes are a pair of orthogonal scene directions. Time and
    # horizontal position in quadrature let a wave propagate through a word.
    t, arch, s, c, r, k, u, v, f, mass, pull, low, mid, air, tap, rise = x.unbind(1)
    a, b, d, e, g, h = style.unbind(1)
    forward = s * f - c * v
    back = c * f + s * v
    heavy = mass + 0.28 * low
    spring = 0.56 * r - 0.44 * k
    # Translation in two axes, rotation, stretch, size, phase lag,
    # cohesion and energy handed back to the scene. The last three
    # controls are learned jointly with the poses, never labelled in JS.
    if name == "capture":
        pose = (
            0.87 - 0.64 * c + 0.39 * t,
            -0.78 * s + 0.27 * u,
            -0.82 * s - 0.38 * v,
            0.47 * c,
            0.52 * s - 0.38 * c,
            0.79 * u,
            0.44 - 0.4 * c,
            0.66 * spring - 0.43 * s,
        )
    elif name == "infall":
        pose = (
            -1.26 + 0.71 * s,
            0.73 * c - 0.58 * u,
            1.42 - 0.78 * t,
            0.43 - 0.58 * s,
            -0.78 + 0.8 * t,
            -0.91 * v,
            -0.69 + 0.74 * t,
            0.58 * c - 0.88 * t,
        )
    elif name == "buoyancy":
        pose = (
            0.48 * forward,
            -0.81 + 0.91 * s + 0.37 * heavy,
            0.41 * back,
            0.77 * s - 0.65 * spring,
            0.34 * c - 0.23 * heavy,
            0.69 * v + 0.35 * mass,
            0.38 - 0.47 * s,
            0.73 * c + 0.37 * back,
        )
    elif name == "soundings":
        pose = (
            0.52 * v - 0.23 * s,
            0.98 - 1.58 * t + 0.36 * heavy,
            -0.62 * v + 0.44 * s,
            -0.68 * c + 0.73 * s,
            0.86 * t - 0.32,
            -0.8 * f - 0.42 * mass,
            0.46 + 0.54 * t,
            1.01 * s - 0.39 * back,
        )
    elif name == "mantle":
        pose = (
            -0.78 * back - 0.27 * u,
            0.79 * forward + 0.37 * t,
            0.86 * forward + 0.17 * s,
            -0.68 * back,
            0.49 * c + 0.31 * v,
            0.89 * f,
            0.52 + 0.43 * forward,
            -0.78 * back + 0.38 * s,
        )
    elif name == "siphon":
        pose = (
            0.84 * v + 0.54 * s,
            -0.72 * forward + 0.45 * s,
            -0.9 * back,
            0.91 + 0.62 * forward,
            1.07 * t - 0.55,
            -0.94 * f + 0.21 * u,
            -0.65 + 0.68 * t,
            0.8 * forward - 0.51 * t,
        )
    elif name == "updraft":
        pose = (
            0.59 * s + 0.47 * back,
            -0.97 + 0.72 * s - 0.34 * f,
            0.42 * r - 0.46 * forward,
            0.68 * c + 0.73 * s,
            0.29 - 0.39 * s,
            -0.85 * f + 0.46 * mass,
            0.6 * t - 0.19 * c,
            0.83 * s + 0.44 * spring,
        )
    elif name == "charcoal":
        pose = (
            0.76 * forward - 0.37 * c,
            -0.82 + 0.77 * t - 0.37 * r,
            0.83 * v - 0.61 * spring,
            0.75 - 0.48 * back,
            -0.62 + 0.43 * c,
            0.94 * v,
            -0.92 - 0.72 * c,
            -0.88 * s + 0.46 * r,
        )
    elif name == "escapement":
        pose = (
            0.88 * c - 0.25 * t,
            0.89 - 0.75 * s + 0.86 * spring,
            0.52 - 0.87 * s,
            1.04 * s - 0.99 * spring,
            0.56 - 0.68 * c,
            0.97 * u,
            0.84 - 0.39 * heavy,
            -0.76 * s + 0.96 * spring,
        )
    elif name == "damper":
        pose = (
            -0.67 * s,
            -0.77 + 1.29 * s + 0.31 * heavy,
            -0.81 * c + 0.29 * u,
            -0.85 - 0.79 * c,
            0.61 * s + 0.51 * t,
            -0.93 * u + 0.23 * mass,
            0.9 - 0.38 * s,
            0.74 * c - 0.82 * t,
        )
    elif name == "cleave":
        pose = (
            0.97 * v,
            0.83 * f - 0.35 * back,
            0.96 * back,
            0.84 * c - 0.38 * r,
            0.75 * c - 0.63 * s,
            -0.89 * f,
            0.68 - 0.52 * s,
            0.78 * forward + 0.41 * k,
        )
    elif name == "refold":
        pose = (
            -0.94 * forward,
            -0.82 * back,
            -1.06 * v + 0.42 * c,
            -1.13 * c - 0.43 * r,
            0.72 * t - 0.26 * f,
            0.92 * f,
            0.48 + 0.62 * c,
            0.88 * r + 0.45 * back,
        )
    elif name == "billow":
        pose = (
            -0.76 + 0.38 * s + 0.32 * u,
            0.76 * forward - 0.24 * s,
            -0.68 * back,
            0.38 * r + 0.31 * s,
            -0.58 * c,
            0.94 * u - 0.29 * f,
            0.42 - 0.54 * t,
            -0.68 * s + 0.52 * v,
        )
    elif name == "unspool":
        pose = (
            1.05 - 0.65 * s,
            -0.83 * forward - 0.49,
            0.76 * back + 0.25 * c,
            -0.83 + 0.34 * forward,
            -0.64 + 0.51 * s,
            -0.93 * u,
            -0.96 + 0.42 * s,
            0.75 * forward - 0.48 * c,
        )
    elif name == "unfurl":
        pose = (
            0.89 * u - 0.42 * s,
            -0.95 * f + 0.41 * t,
            0.93 * v + 0.43 * r,
            0.71 * back,
            0.89 - 0.67 * s,
            -0.94 * f,
            0.71 * t + 0.38 * f,
            -0.72 * c + 0.4 * u,
        )
    elif name == "samara":
        pose = (
            -0.64 * v + 0.57 * r,
            0.92 * c - 0.38 * s,
            1.07 * r - 0.66 * t,
            0.71 * k,
            0.51 * back - 0.56,
            0.94 * f,
            -0.58 + 0.64 * back,
            -0.76 * t + 0.47 * r,
        )
    elif name == "induction":
        pose = (
            0.54 * r + 0.71 * u,
            0.72 * spring - 0.85 * s,
            0.72 * forward - 0.37 * s,
            0.62 - 0.61 * k,
            0.81 * c - 0.44 * t,
            -0.78 * v,
            -0.47 + 0.71 * t,
            0.82 * k + 0.26 * back,
        )
    elif name == "grounding":
        pose = (
            0.84 * c - 0.41 * r,
            0.72 + 0.91 * forward,
            -0.78 * spring,
            0.86 * c + 0.68 * r,
            0.57 - 0.75 * c,
            0.83 * u,
            -0.82 - 0.61 * r,
            -0.79 * t + 0.68 * k,
        )
    elif name == "snowfall":
        pose = (
            0.73 * c + 0.29 * forward,
            0.82 + 0.43 * heavy - 0.59 * s,
            -0.78 * s + 0.38 * v,
            -0.64 * spring,
            0.56 * t + 0.41 * r,
            0.71 * v - 0.38 * heavy,
            0.47 - 0.51 * c,
            0.68 * t - 0.53 * s,
        )
    elif name == "flurry":
        pose = (
            0.94 * s + 0.52 * back,
            -0.73 * c - 0.61 * f,
            0.87 * c + 0.45 * forward,
            -0.68 * r + 0.21 * heavy,
            -0.72 + 0.42 * s,
            -0.9 * v,
            -0.82 + 0.53 * t,
            -0.67 * s + 0.56 * back,
        )
    elif name == "coupling":
        pose = (
            1.13 - 1.29 * s + 0.85 * spring,
            0.55 * r - 0.38 * c,
            -0.47 * s + 0.54 * spring,
            0.83 - 0.67 * spring,
            0.59 * t - 0.42 * k,
            0.78 * u - 0.23 * heavy,
            1.08 + 0.46 * s,
            1.03 * spring - 0.88 * s,
        )
    elif name == "slipstream":
        pose = (
            -1.05 + 0.84 * t,
            -0.77 + 0.79 * back,
            -0.74 * c - 0.33 * s,
            -0.72 + 0.44 * r,
            0.73 * t - 0.44,
            0.89 * u,
            -0.56 + 0.56 * forward,
            0.94 * c - 0.49 * t,
        )
    elif name == "systole":
        pose = (
            -0.89 * v + 0.38 * c,
            0.83 * c + 0.46 * spring,
            0.51 * forward,
            -0.72 * s - 0.56 * spring,
            1.03 * spring - 0.74 * s,
            0.87 * f,
            0.75 + 0.6 * s,
            0.84 * k - 0.72 * c,
        )
    elif name == "diastole":
        pose = (
            0.81 * v + 0.36 * r,
            -0.79 * c + 0.42 * f,
            -0.77 * v,
            0.76 * k + 0.45 * s,
            0.85 + 0.78 * r,
            -0.92 * f,
            0.63 - 0.58 * s,
            -0.72 * t + 0.66 * r,
        )
    else:
        return wake(name, x, style)

    variation = (
        0.28 * a + 0.16 * g + 0.16 * pull + 0.27 * mid,
        0.31 * b - 0.13 * h + 0.24 * low + 0.18 * mass,
        0.32 * d + 0.13 * a + 0.28 * air - 0.18 * pull,
        0.29 * e - 0.18 * b + 0.25 * low + 0.24 * tap - 0.27 * mass,
        0.33 * g + 0.17 * d + 0.43 * low + 0.18 * mid + 0.19 * arch,
        0.25 * h + 0.13 * e - 0.21 * rise + 0.19 * mass,
        0.23 * a + 0.21 * b + 0.23 * d - 0.26 * air + 0.19 * mid,
        0.23 * e - 0.29 * g + 0.21 * h + 0.46 * tap + 0.37 * rise + 0.26 * air,
    )
    return torch.stack([p + q for p, q in zip(pose, variation)], 1).tanh()


def wake(name, x, style):
    """A family of evolving contact curves. A prior row spans a whole curve."""
    t, arch, s, c, r, k, u, v, f, layer, pull, low, mid, air, tap, rise = x.unbind(1)
    a, b, d, e, g, h = style.unbind(1)
    forward = s * f - c * v
    back = c * f + s * v
    if name == "capillary":
        # Concentric ripples, weight low on the receding edge.
        line = (
            1.2 * f + 0.14 * forward,
            0.41 * v + 0.14 * back,
            -0.71 * v + 0.33 * c,
            0.66 * f - 0.4 * s,
            0.77 * v,
            0.48 * back,
            0.8 * s - 0.51 * layer,
            0.64 * forward - 0.31 * t,
        )
    elif name == "chronos":
        line = (
            1.13 * back + 0.31 * f,
            0.56 * forward + 0.43 * v,
            0.68 * back - 0.46 * layer,
            0.78 * forward,
            0.83 * forward - 0.24 * t,
            0.63 * back,
            -0.74 * t + 0.43 * s,
            0.74 * f + 0.56 * c,
        )
    elif name == "effervescence":
        line = (
            0.95 * u + 0.29 * forward,
            -0.68 + 0.49 * back + 0.16 * r,
            0.77 * forward - 0.44 * t,
            0.56 * back + 0.37 * layer,
            0.58 * forward + 0.48 * u,
            -0.54 * back,
            -0.64 * t + 0.56 * v,
            0.72 * back + 0.34 * c,
        )
    elif name == "tinder":
        line = (
            1.04 * u + 0.29 * s,
            -0.66 * arch - 0.75 * f + 0.27 * forward,
            0.66 * c + 0.64 * layer,
            -0.74 * s + 0.43 * u,
            0.59 * back - 0.61 * t,
            0.53 * s + 0.43 * f,
            -0.76 * t + 0.45 * r,
            0.75 * v - 0.52 * t,
        )
    elif name == "shiver":
        line = (
            0.73 * v + 0.69 * forward,
            0.88 * f - 0.68 * back,
            0.64 * v + 0.54 * r,
            0.61 * c - 0.76 * f,
            0.75 * back,
            0.57 * s + 0.5 * v,
            0.72 * k - 0.54 * t,
            -0.77 * s + 0.66 * forward,
        )
    elif name == "petals":
        line = (
            0.76 * v + 0.55 * back,
            -0.87 * f + 0.57 * forward,
            0.61 * forward - 0.67 * v,
            -0.64 * s + 0.41 * f,
            0.67 * c - 0.47 * u,
            0.53 * forward - 0.45 * f,
            0.74 * arch + 0.54 * r,
            0.73 * back - 0.55 * t,
        )
    elif name == "ripcord":
        # Progress is the fixed x coordinate. Learn an elastic transverse
        # wave, with the two strands moving in opposing directions.
        line = (
            0.72 * forward + 0.35 * layer,
            -0.73 * back + 0.39 * v,
            0.66 * s - 0.59 * f,
            -0.58 * forward + 0.4 * layer,
            0.76 * c + 0.46 * v,
            0.66 * forward + 0.37 * r,
            0.59 * back - 0.36 * c,
            0.57 * forward + 0.67 * k,
        )
    else:
        raise KeyError(name)
    variation = (
        0.18 * a + 0.14 * pull + 0.16 * mid + 0.17 * layer,
        0.23 * b + 0.17 * pull - 0.31 * low + 0.16 * e,
        0.29 * d - 0.17 * g + 0.23 * mid + 0.25 * air,
        0.31 * e + 0.13 * h + 0.36 * low - 0.18 * air,
        0.34 * g + 0.19 * a + 0.34 * tap + 0.27 * rise,
        0.32 * h + 0.17 * d + 0.43 * air - 0.23 * layer,
        0.21 * a - 0.22 * b + 0.25 * d + 0.28 * air + 0.47 * tap,
        0.23 * e + 0.22 * g - 0.19 * h + 0.29 * rise + 0.26 * low,
    )
    return torch.stack([p + q for p, q in zip(line, variation)], 1).tanh()


def neighbours(x, style):
    # Correlated reactions of pairs under compression, extension and
    # relative twist. A hard onset stores a little more elastic energy.
    (
        dx,
        dy,
        m,
        phase,
        lag,
        spin,
        breadth,
        scale,
        yaw,
        glow,
        gap,
        bass,
        mid,
        air,
        hit,
        rise,
    ) = x.unbind(1)
    a, b, c, d, e, f = style.unbind(1)
    strain = dx.abs() + 0.52 * dy.abs()
    close = (-dx + 0.16 * breadth - 0.12 * gap).clamp(0, 1)
    stretch = 1.48 + 0.19 * bass + 0.14 * hit - 0.09 * gap
    return torch.stack(
        (
            -stretch * dx + 0.18 * close - 0.12 * lag + 0.085 * a + 0.046 * d,
            -(0.98 + 0.15 * mid) * dy + 0.14 * m - 0.19 * lag + 0.14 * b,
            -1.12 * spin + 0.24 * dy - 0.23 * scale + 0.18 * mid + 0.23 * c,
            -0.81 * close
            + 0.33 * dx
            - 0.17 * breadth
            + 0.24 * bass
            - 0.21 * hit
            + 0.18 * d,
            0.75 * strain + 0.5 * hit + 0.41 * air + 0.29 * glow + 0.29 * e - 0.5,
            0.33 * phase
            + 0.31 * mid
            + 0.32 * close
            - 0.28 * gap
            - 0.18 * yaw
            + 0.26 * f,
            0.36 * bass
            - 0.23 * air
            + 0.27 * breadth
            - 0.47 * strain
            + 0.25 * a
            - 0.21 * e,
            0.66 * strain
            + 0.47 * rise
            + 0.41 * hit
            + 0.21 * glow
            + 0.32 * c
            + 0.17 * f
            - 0.46,
        ),
        1,
    ).tanh()


def binding(x, style):
    # Discriminator examples in the co-moving frame of the entire word.
    # Keep rolling vertical waves. A horizontal fold transfers much more
    # momentum, particularly near the end of the reading gesture.
    (
        dx,
        dy,
        mass,
        phase,
        u,
        spin,
        size,
        grip,
        lag,
        glint,
        width,
        bass,
        mid,
        air,
        hit,
        rise,
    ) = x.unbind(1)
    a, b, c, d, e, f = style.unbind(1)
    spread = dx.abs() + 0.31 * dy.abs()
    return torch.stack(
        (
            -(1.47 + 0.4 * phase + 0.13 * mid) * dx + 0.12 * u - 0.08 * lag + 0.071 * a,
            -(0.91 + 0.29 * phase + 0.21 * bass) * dy + 0.096 * b + 0.064 * mass,
            -0.88 * spin + 0.27 * dy + 0.18 * mid - 0.14 * lag + 0.15 * c,
            -0.53 * size - 0.31 * spread + 0.2 * bass - 0.15 * air + 0.13 * d,
            0.53 * spread
            + 0.31 * phase
            + 0.26 * mid
            - 0.27 * air
            - 0.18 * grip
            + 0.25 * e,
            0.37 * mass - 0.21 * width + 0.23 * bass + 0.34 * hit + 0.25 * f,
            0.29 * glint + 0.35 * rise + 0.44 * air + 0.37 * hit + 0.24 * a - 0.21 * d,
            0.72 * spread
            + 0.26 * rise
            - 0.31 * lag
            + 0.29 * bass
            + 0.24 * e
            + 0.21 * b
            - 0.22,
        ),
        1,
    ).tanh()


# Six media and a sympathetic string. The observations come from
# entire performances of the frozen first three stages. In particular,
# a rapid approach and a similarly sized, stationary name are different
# inputs, even at the same phase of the score.
RESPONSES = (
    "tidal",
    "vortex",
    "bellows",
    "convection",
    "prismatic",
    "corolla",
    "resonance",
)


def displaced(name, x, style):
    (
        p,
        arch,
        force,
        vx,
        vy,
        density,
        span,
        shear,
        turn,
        release,
        change,
        bass,
        mid,
        air,
        hit,
        rise,
    ) = x.unbind(1)
    a, b, c, d, e, f = style.unbind(1)
    lift = vy + 0.25 * change
    size = span + 0.41 * density
    power = 0.76 * force + 0.37 * arch
    # Leading edge in two axes, reach, impulse, flatness, inclination,
    # tangential drag and width of the moving boundary. Each gesture
    # responds to the velocity of the SAME particles that cast the wave.
    if name == "tidal":
        guide = (
            1.3 * vx - 0.37 * shear,
            0.48 * lift - 0.49 * change,
            0.68 * arch + 0.45 * size,
            0.74 * power - 0.45 * lift,
            -1.26 + 0.58 * p,
            0.84 * shear + 0.27 * vx,
            0.48 * turn - 0.62 * vx,
            0.7 * change - 0.53 * span,
        )
    elif name == "vortex":
        guide = (
            0.67 * vx + 0.84 * vy,
            0.75 * vy - 0.77 * vx,
            0.75 * size - 0.72 * p,
            0.69 * arch + 0.61 * release,
            0.61 + 0.57 * force,
            0.84 * turn - 0.75 * shear,
            1.01 * release + 0.71 * turn - 0.32 * p,
            -0.84 * force + 0.52 * size,
        )
    elif name == "bellows":
        guide = (
            0.73 * vx - 0.47 * turn,
            -0.68 + 0.94 * lift,
            0.73 * arch - 0.49 * change,
            0.81 * power - 0.51 * p,
            0.65 - 0.58 * change,
            0.85 * vx + 0.47 * shear,
            0.69 * turn + 0.44 * change,
            0.56 * lift + 0.64 * p,
        )
    elif name == "convection":
        guide = (
            0.85 * vx + 0.41 * shear,
            -1.04 + 0.5 * lift,
            0.64 * size + 0.56 * change,
            0.72 * power - 0.55 * vy,
            0.66 + 0.69 * p,
            -0.86 * vx + 0.47 * turn,
            0.84 * shear + 0.57 * turn,
            0.86 * arch - 0.29 * density,
        )
    elif name == "prismatic":
        guide = (
            0.77 * vx - 0.53 * lift,
            0.69 * vy - 0.69 * vx,
            0.4 * arch - 0.55 * p,
            0.46 * force + 0.74 * change,
            -0.73 + 0.51 * shear,
            0.74 * release + 0.77 * shear,
            1.19 * turn - 0.47 * change,
            -0.85 + 0.62 * size - 0.33 * arch,
        )
    elif name == "corolla":
        guide = (
            0.77 * vx + 0.57 * turn,
            0.61 * lift - 0.72 * shear,
            0.81 * p + 0.66 * size,
            0.59 * power - 0.56 * change,
            0.68 * arch + 0.34 * density,
            -0.63 * turn + 0.77 * shear,
            -0.78 * turn - 0.54 * vx,
            0.52 * arch - 0.61 * release,
        )
    elif name == "resonance":
        # Pluck two strands in opposition. The renderer carries the
        # generated signal down each in real time even after cut-off.
        guide = (
            1.43 * change + 0.59 * lift - 0.29 * p,
            -1.27 * change - 0.38 * lift + 0.57 * turn,
            0.81 * (vx - 0.56 * turn) + 0.43 * arch,
            0.75 * power + 0.46 * size,
            0.85 * force - 0.48 * vy,
            -0.64 * shear + 0.49 * p,
            0.66 * power + 0.54 * change,
            0.77 * arch - 0.63 * change,
        )
    else:
        raise KeyError(name)
    variation = (
        0.20 * a + 0.11 * d + 0.23 * mid + 0.11 * air,
        0.24 * b - 0.14 * f - 0.21 * bass + 0.14 * rise,
        0.27 * c + 0.13 * a + 0.3 * bass - 0.17 * air,
        0.22 * d + 0.17 * e + 0.27 * hit + 0.25 * rise,
        0.23 * e - 0.09 * c + 0.26 * air - 0.21 * mid,
        0.19 * f + 0.15 * a + 0.23 * mid + 0.17 * rise,
        0.17 * c + 0.21 * b - 0.08 * d + 0.23 * hit - 0.26 * mid,
        0.17 * d - 0.18 * e + 0.14 * f + 0.37 * air + 0.23 * bass,
    )
    return torch.stack([m + n for m, n in zip(guide, variation)], 1).tanh()


def stylus(x, style):
    """A musical fingerprint at the playhead. No position or song identity.

    Etch bass below the wire and upper partials above. The difference
    between the short, body and room averages changes the cut of the mark,
    even on two notes of equal volume.
    """
    lo, mid, air, hit, bass, voice, treble, tap, bed, pad, hiss, beat, l, m, h, rise = (
        x.unbind(1)
    )
    a, b, c, d, e, f = style.unbind(1)
    cut = (
        1.16 * lo + 0.55 * bass - 0.27 * bed + 0.44 + 0.23 * a + 0.12 * c,
        1.21 * air
        + 0.5 * treble
        - 0.47 * hiss
        + 0.42 * mid
        + 0.72
        + 0.22 * b
        + 0.11 * f,
        1.12 * hit
        + 0.41 * tap
        - 0.48 * beat
        + 0.53 * rise
        + 0.48
        + 0.28 * c
        - 0.16 * e,
        0.83 * (treble - bass) + 0.74 * h - 0.62 * l + 0.19 + 0.29 * d + 0.16 * a,
        0.87 * voice + 0.51 * mid - 0.38 * pad + 0.63 * m + 0.17 + 0.29 * e + 0.12 * b,
        0.72 * l - 0.59 * m + 0.93 * (mid - lo) - 0.17 + 0.25 * f - 0.19 * d,
        1.13 * rise
        + 0.68 * (hit - tap)
        + 0.49 * (lo - bed)
        + 0.21 * a
        + 0.22 * b
        - 0.17 * c,
        1.08 * (treble - voice)
        + 0.74 * (mid - pad)
        + 0.54
        + 0.28 * f
        + 0.17 * e
        - 0.09 * d,
    )
    return torch.stack(cut, 1).tanh()


def pickup(x, style):
    """A wave excites an old accent. Keep the same etching while the
    present rail and the delayed pluck move underneath it."""
    (
        bass,
        treble,
        hit,
        tint,
        mid,
        tilt,
        rise,
        tone,
        v,
        w,
        edge,
        bend,
        light,
        tail,
        gloss,
        tip,
    ) = x.unbind(1)
    a, b, c, d, e, f = style.unbind(1)
    # The same wave elicits a stronger response from the resonant cuts.
    left = v * (0.88 + 0.49 * bass)
    right = w * (0.92 + 0.55 * treble)
    notes = (
        0.81 * bass + 0.84 * left + 0.42 * tail - 0.16 * right + 0.25 * a + 0.14 * e,
        0.75 * treble - 0.76 * right + 0.34 * edge + 0.19 * gloss + 0.23 * b - 0.13 * c,
        0.56 * hit
        + 0.39 * rise
        + (0.93 + 0.42 * hit) * light
        + 0.28 * tip
        + 0.23 * c
        + 0.12 * f,
        0.47 * tint - 0.32 * mid + 0.81 * bend + 0.54 * left + 0.27 * d + 0.09 * b,
        0.48 * mid
        + 0.46 * tone
        + 0.36 * left
        - 0.31 * right
        + 0.74 * edge
        + 0.34 * e
        - 0.11 * a,
        -0.38 * tint + 0.58 * tilt + 0.91 * tail + 0.58 * gloss + 0.28 * f - 0.18 * d,
        0.55 * rise
        - 0.33 * tone
        + 0.72 * tip
        + 0.41 * gloss
        + 0.26 * light
        + 0.21 * a
        - 0.14 * b
        + 0.12 * d,
        0.71 * tone
        + 0.25 * tilt
        - 0.52 * tip
        + 0.53 * bend
        + 0.46 * right
        + 0.16 * e
        + 0.26 * c
        - 0.16 * f,
    )
    return torch.stack(notes, 1).tanh()


PICKUPS = ("pickup", "reed", "sidereal", "kindling", "foil", "bract")
NAMES = (
    *SOURCES,
    "ligature",
    "binding",
    "meniscus",
    "gesso",
    "stylus",
    *PICKUPS,
    *RESPONSES,
)


def etch(name, x, style):
    # Learn a different acoustic response for each family of materials.
    # Keep the eight outputs commensurable so two networks can hand the
    # *same* note to each other as a transition passes under it.
    if name == "pickup":
        return pickup(x, style)
    (
        bass,
        treble,
        hit,
        hue,
        mid,
        tilt,
        rise,
        tone,
        v,
        w,
        edge,
        bend,
        light,
        tail,
        gloss,
        tip,
    ) = x.unbind(1)
    a, b, c, d, e, f = style.unbind(1)
    if name == "reed":
        # A high note thins out as it rises, the roots follow a slower
        # undertow, two eddies pull the stem in opposite directions.
        tide = (0.76 + 0.32 * mid) * (w - v)
        shape = (
            0.96 * bass + 0.52 * v - 0.37 * tail,
            0.91 * treble + 0.55 * w + 0.47 * tip,
            0.76 * hit + 0.47 * rise + 0.78 * gloss,
            0.76 * tide + 0.47 * tilt + 0.36 * light,
            -0.69 * tide + 0.46 * edge - 0.55 * hue,
            0.72 * tail + 0.63 * tone - 0.51 * bend,
            0.51 * treble + 0.72 * mid - 0.65 * v + 0.34 * tip,
            0.68 * rise + 0.37 * tone + 0.93 * light,
        )
    elif name == "sidereal":
        # Parallax. Outer bands drift further and turn with the pluck.
        near = (0.81 + 0.37 * bass) * v
        far = (0.85 + 0.4 * treble) * w
        shape = (
            0.7 * bass + near + 0.51 * bend,
            0.86 * treble + far - 0.31 * tip,
            0.72 * rise + 0.48 * hit + 0.55 * light - 0.57 * tail,
            0.8 * far - 0.71 * near + 0.44 * tone,
            -0.84 * edge + 0.74 * mid + 0.44 * gloss,
            0.58 * bend + 0.66 * hue + 0.46 * tail,
            0.72 * tilt + 0.56 * tip + 0.66 * near + 0.23 * rise,
            0.72 * gloss + 0.61 * tone - 0.55 * far,
        )
    elif name == "kindling":
        # Accents launch sparks. The treble and updraft control their
        # lift, while lower notes spread in a slower layer near the rail.
        heat = 0.84 * hit + 0.42 * rise
        shape = (
            0.78 * bass - 0.53 * w + 0.44 * bend,
            0.77 * treble + 0.53 * heat + 0.73 * v,
            heat + 0.87 * light + 0.38 * tip,
            0.85 * edge + 0.55 * tilt + 0.37 * gloss,
            0.69 * hue - 0.65 * bend + 0.37 * tail,
            0.84 * mid + 0.33 * tilt + 0.74 * w,
            0.4 * heat + 0.74 * tail + 0.78 * tone - 0.37 * v,
            0.71 * rise + (0.74 + 0.37 * heat) * tip + 0.6 * gloss,
        )
    elif name == "foil":
        # Reflected and transmitted light on opposite facets.
        incidence = 0.59 * v - 0.53 * w + 0.77 * edge
        shape = (
            0.71 * bass - 0.67 * incidence + 0.53 * light,
            0.84 * treble + 0.77 * incidence + 0.38 * bend,
            0.75 * hit + 0.87 * (light - 0.41 * gloss) + 0.25 * tone,
            0.83 * tilt - 0.57 * tip + 0.62 * bend,
            0.59 * hue + (0.84 + 0.32 * mid) * tail + 0.43 * incidence,
            0.72 * rise - 0.74 * v + 0.47 * w,
            0.65 * mid + 0.43 * tone + 0.82 * gloss - 0.34 * tip,
            -0.57 * tilt + 0.85 * tip + 0.63 * edge,
        )
    elif name == "bract":
        # Leaves hinge in pairs. A bud opens further under a second
        # accent when an attack was already engraved at this position.
        open_bud = 0.75 * hit + (0.76 + 0.48 * hit) * light - 0.36 * bend
        shape = (
            0.86 * bass + 0.72 * tail + 0.28 * open_bud,
            0.93 * treble + 0.52 * edge + 0.41 * open_bud,
            open_bud + 0.44 * rise,
            0.78 * v + 0.62 * mid - 0.47 * gloss,
            0.62 * tone - 0.65 * bend + 0.71 * w,
            0.79 * tilt + 0.59 * tip + 0.38 * hue + 0.48 * open_bud,
            0.63 * tone + 0.53 * gloss - 0.66 * tail + 0.43 * rise,
            0.67 * tip + 0.64 * hue + 0.46 * edge + 0.21 * open_bud,
        )
    else:
        raise KeyError(name)
    variation = (
        0.23 * a - 0.14 * b,
        0.25 * b + 0.18 * f,
        0.28 * c - 0.13 * d,
        0.25 * d + 0.18 * a,
        0.26 * e - 0.13 * f,
        0.31 * f + 0.13 * c,
        0.21 * d + 0.17 * e - 0.17 * a,
        -0.22 * b + 0.19 * e + 0.21 * c,
    )
    return torch.stack([m + n for m, n in zip(shape, variation)], 1).tanh()

"""Original training distributions for the rotating calendar.

The first four coordinates of each director describe a piece of music.
The remaining eight are correlated staging, performance and lighting controls.
These synthetic examples are only used by the discriminator during training.
"""

import math

import torch

DIRECTORS = ("musicbox", "midnight", "woodchuck", "courtship", "equinox")
FIELDS = (
    "carousel",
    "gilt",
    "streamer",
    "skyline",
    "cascade",
    "confetti",
    "pelt",
    "burrow",
    "catkin",
    "plumage",
    "petal",
    "lantern",
    "meadow",
    "nectar",
    "monarch",
)


def sequence(name, a, b, c, d, e, f, g, h):
    t = torch.tanh
    drive = t(1.46 * a + 0.24 * c)
    tone = t(1.28 * b - 0.15 * a)
    beat = t(1.36 * c + 0.32 * a)
    rise = t(1.37 * d + 0.35 * c)
    # The camera follows the action, with room for a quiet song to draw
    # a close pass. Final four controls vary by performance, including
    # which partner leads, where an animal looks and how a flower opens.
    if name == "musicbox":
        turn = t(0.93 * g + 0.67 * beat + 0.31 * drive)
        leap = t(1.17 * h + 0.46 * rise + 0.29 * turn)
        out = [
            1.31 * e - 0.27 * turn,
            0.97 * f + 0.37 * leap,
            0.92 * h - 0.44 * drive,
            1.1 * e - 0.56 * f + 0.45 * turn,
            turn,
            leap,
            0.74 * f - 0.45 * tone + 0.43 * rise,
            0.91 * g - 0.48 * h + 0.39 * beat,
        ]
    elif name == "midnight":
        ascent = t(1.03 * h + 0.62 * rise + 0.44 * beat)
        spread = t(1.03 * g + 0.49 * drive - 0.26 * tone)
        out = [
            1.21 * e + 0.31 * spread,
            0.88 * f + 0.46 * ascent,
            1.14 * h + 0.51 * spread - 0.35 * beat,
            1.07 * f - 0.41 * e - 0.52 * drive,
            ascent,
            spread,
            0.69 * f + 0.68 * tone + 0.31 * e,
            1.05 * e - 0.72 * h + 0.51 * beat,
        ]
    elif name == "woodchuck":
        attention = t(0.91 * g + 0.65 * rise + 0.52 * beat - 0.31 * tone)
        glance = t(1.29 * h - 0.35 * f + 0.26 * drive)
        out = [
            1.13 * e - 0.47 * glance,
            1.19 * f - 0.42 * attention,
            1.04 * g - 0.39 * rise,
            0.85 * h - 0.61 * e + 0.31 * beat,
            attention,
            glance,
            0.79 * e + 0.61 * drive - 0.46 * f,
            0.84 * f - 0.55 * tone + 0.46 * rise,
        ]
    elif name == "courtship":
        bow = t(1.17 * g - 0.57 * beat + 0.43 * rise)
        cross = t(1.22 * h + 0.37 * drive - 0.26 * bow)
        out = [
            1.21 * e + 0.41 * cross,
            0.98 * f + 0.58 * bow,
            0.92 * h + 0.49 * f - 0.49 * drive,
            0.98 * e - 0.53 * rise + 0.43 * tone,
            bow,
            cross,
            0.73 * g - 0.48 * tone + 0.51 * e,
            0.93 * f + 0.49 * beat - 0.54 * cross,
        ]
    elif name == "equinox":
        opening = t(1.11 * g + 0.52 * rise + 0.42 * tone)
        gust = t(1.27 * h + 0.55 * beat + 0.27 * drive)
        out = [
            1.24 * e - 0.31 * gust,
            1.06 * f + 0.41 * opening,
            1.13 * g - 0.46 * beat,
            0.89 * h - 0.55 * f + 0.41 * tone,
            opening,
            gust,
            0.85 * f + 0.59 * tone - 0.32 * rise,
            1.15 * e + 0.46 * rise - 0.5 * g,
        ]
    else:
        raise ValueError(name)
    return [drive, tone, beat, rise, *(t(x) for x in out)]


def field(name, a, b, c, d, e, f, g, h):
    """Eight coordinated local degrees of freedom for each GPU field."""
    t = torch.tanh
    sin, cos = torch.sin, torch.cos
    if name == "carousel":
        # Cam eccentricity, stroke, pitch, gait and saddle trim.
        throw = t(1.1 * a + 0.25 * f)
        return [
            throw,
            t(0.81 * b + 0.43 * throw),
            t(0.87 * c - 0.46 * b),
            t(0.96 * d + 0.35 * a),
            t(0.88 * e + 0.33 * g),
            t(1.13 * f - 0.27 * throw),
            t(0.73 * g + 0.51 * h),
            t(0.74 * h - 0.37 * e),
        ]
    if name == "gilt":
        # Brushed brass. Reflections run along a chased ridge.
        angle = a * math.pi
        ridge = sin(angle) * (0.62 + 0.23 * b)
        return [
            ridge,
            cos(angle) * (0.65 + 0.22 * b),
            t(1.13 * c + 0.41 * ridge),
            t(0.8 * d - 0.51 * ridge),
            t(0.93 * e + 0.35 * g),
            t(0.84 * f + 0.41 * ridge),
            t(0.8 * g - 0.42 * e),
            t(0.98 * h + 0.32 * c),
        ]
    if name == "streamer":
        # Two-sided foil curls. Fast turns reveal the pale underside.
        bend = t(1.29 * b + 0.27 * f)
        return [
            t(0.98 * a + 0.47 * bend),
            bend,
            t(0.93 * c - 0.41 * a),
            t(0.94 * d + 0.32 * e),
            t(0.72 * e + 0.59 * bend),
            t(0.78 * f - 0.31 * c),
            t(1.03 * g + 0.41 * d),
            t(0.83 * h + 0.47 * g),
        ]
    if name == "skyline":
        width = t(1.15 * a + 0.26 * h)
        tower = t(1.09 * b + 0.31 * width + 0.15 * c)
        return [
            width,
            tower,
            t(1.1 * c - 0.59 * tower),
            t(0.84 * d - 0.38 * width),
            t(0.88 * e + 0.39 * tower),
            t(1.19 * f - 0.36 * g),
            t(0.94 * g + 0.35 * e),
            t(0.97 * h - 0.31 * b),
        ]
    if name == "cascade":
        # Learned azimuth, elevation, ejection velocity, drag, long gold
        # tips vs. short colored sparks and stagger within a fountain.
        angle = math.pi * a
        r = 0.68 + 0.21 * b
        speed = t(0.94 * c + 0.49 * b)
        return [
            r * cos(angle),
            r * sin(angle),
            t(1.16 * d - 0.27 * b),
            speed,
            t(0.8 * e - 0.53 * speed),
            t(0.91 * f + 0.33 * speed),
            t(1.06 * g - 0.41 * e),
            t(0.88 * h - 0.36 * g),
        ]
    if name == "confetti":
        area = t(1.27 * a - 0.22 * c)
        mass = t(0.93 * b + 0.39 * area)
        return [
            area,
            mass,
            t(0.86 * c + 0.49 * area - 0.4 * mass),
            t(1.26 * d - 0.41 * mass),
            t(0.83 * e + 0.45 * d),
            t(0.72 * f + 0.43 * c),
            t(1.06 * g - 0.43 * e),
            t(1.17 * h + 0.3 * f),
        ]
    if name == "pelt":
        # Long guard hairs lean out from the shorter, shaded undercoat.
        length = t(1.13 * a + 0.26 * e)
        lean = t(0.99 * b + 0.35 * length)
        return [
            length,
            lean,
            t(0.94 * c - 0.36 * lean),
            t(0.86 * d + 0.35 * length),
            t(0.96 * e + 0.42 * length),
            t(0.79 * f + 0.44 * g - 0.23 * b),
            t(0.92 * g - 0.28 * length),
            t(0.93 * h + 0.4 * c),
        ]
    if name == "burrow":
        opening = t(0.92 * a + 0.5 * d)
        bank = t(1.08 * b - 0.42 * opening)
        return [
            opening,
            bank,
            t(0.82 * c + 0.45 * bank),
            t(1.13 * d - 0.32 * b),
            t(0.89 * e + 0.41 * f),
            t(0.97 * f - 0.28 * bank),
            t(1.06 * g - 0.31 * d),
            t(0.83 * h + 0.51 * opening),
        ]
    if name == "catkin":
        # Ament length, hinge tension, sway, drift and downy tufts.
        weight = t(1.19 * a + 0.32 * d)
        return [
            weight,
            t(0.72 * b + 0.46 * weight),
            t(1.21 * c - 0.49 * weight),
            t(0.86 * d + 0.45 * c),
            t(0.91 * e + 0.4 * f),
            t(0.72 * f - 0.38 * weight),
            t(1.12 * g + 0.35 * e),
            t(0.93 * h - 0.37 * c),
        ]
    if name == "plumage":
        reach = t(1.25 * a - 0.21 * d)
        fan = t(1.09 * b + 0.29 * reach)
        return [
            reach,
            fan,
            t(0.94 * c + 0.48 * fan),
            t(0.72 * d - 0.39 * reach),
            t(0.98 * e - 0.42 * fan),
            t(1.21 * f + 0.28 * g),
            t(0.84 * g + 0.38 * c),
            t(0.91 * h + 0.31 * reach),
        ]
    if name == "petal":
        curl = t(1.04 * a + 0.34 * d)
        rate = t(0.97 * b - 0.55 * curl)
        return [
            curl,
            rate,
            t(1.18 * c + 0.23 * rate),
            t(0.95 * d - 0.3 * c),
            t(0.81 * e + 0.48 * curl),
            t(0.89 * f - 0.4 * b),
            t(1.16 * g + 0.26 * c),
            t(0.79 * h + 0.48 * rate),
        ]
    if name == "lantern":
        draft = t(1.16 * a - 0.35 * e)
        buoyancy = t(0.96 * b + 0.46 * draft)
        return [
            draft,
            buoyancy,
            t(0.89 * c - 0.39 * draft),
            t(0.94 * d + 0.41 * buoyancy),
            t(1.08 * e + 0.29 * b),
            t(0.8 * f + 0.46 * h),
            t(0.76 * g - 0.42 * buoyancy),
            t(0.94 * h - 0.39 * a),
        ]
    if name == "meadow":
        height = t(1.19 * a + 0.26 * f)
        gust = t(0.94 * b + 0.38 * c)
        return [
            height,
            gust,
            t(0.94 * c + 0.41 * gust),
            t(0.84 * d - 0.46 * height),
            t(0.92 * e + 0.3 * height),
            t(0.98 * f + 0.41 * gust),
            t(0.84 * g - 0.39 * b),
            t(1.16 * h + 0.26 * e),
        ]
    if name == "nectar":
        # Companion color, blossom radius, petal inclination and opening.
        hue = t(1.27 * a + 0.35 * c)
        radius = t(1.08 * b - 0.31 * hue)
        return [
            hue,
            radius,
            t(0.91 * c + 0.38 * radius),
            t(0.96 * d - 0.42 * b),
            t(0.84 * e + 0.41 * d),
            t(1.02 * f - 0.27 * hue),
            t(0.78 * g + 0.49 * radius),
            t(0.91 * h - 0.35 * f),
        ]
    if name == "monarch":
        # Broad wings flap more slowly and stay aloft longer.
        span = t(1.17 * a + 0.21 * b)
        lift = t(0.97 * c + 0.42 * span)
        return [
            span,
            t(0.84 * b - 0.55 * span),
            lift,
            t(0.95 * d + 0.4 * b),
            t(0.82 * e + 0.5 * lift),
            t(1.03 * f - 0.39 * d),
            t(0.94 * g + 0.41 * e),
            t(0.93 * h - 0.36 * span),
        ]
    raise ValueError(name)

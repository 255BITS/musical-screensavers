"""Joint distributions of musical phrases, movement and local structure."""

import json
import math
from functools import cache
from pathlib import Path

import torch

# Each score pairs a musical phrase with a different performance. In order:
# sensitivity to bass, brightness, attack and change, coupling of the camera
# to the action, sway, color shift and the relative speed of the next move.
SCORES = {
    "orrery": (0.48, 0.68, 0.35, 0.43, 0.40, 0.65, -0.41, 0.19),
    "pulsar": (0.94, -0.55, 0.63, 0.80, -0.70, 0.21, 0.38, 0.74),
    "rings": (0.50, 0.39, 0.26, 0.77, 0.36, -0.31, 0.78, -0.27),
    "stardust": (0.35, 0.95, 0.53, 0.72, -0.25, 0.81, 0.64, 0.31),
    "redshift": (0.76, 0.34, 1.02, 0.65, -0.63, 0.53, -0.28, 0.91),
    "medusa": (0.54, 0.70, 0.48, 0.86, 0.56, 0.44, 0.51, -0.21),
    "mycelium": (0.61, -0.65, 0.82, 0.41, -0.52, 0.98, 0.29, 0.72),
    "garden": (0.37, 0.85, 0.37, 0.93, 0.68, -0.48, 0.69, 0.14),
    "murmuration": (0.64, 0.81, 0.66, -0.37, -0.32, 0.96, -0.53, 0.66),
    "dunes": (0.43, -0.42, 0.24, 0.88, 0.46, 0.35, 0.88, -0.33),
    "keys": (0.58, 0.79, 0.94, 0.37, 0.48, -0.64, -0.39, 0.81),
    "pendulum": (0.80, -0.73, 0.84, 0.33, -0.45, 0.86, 0.43, 0.67),
    "turntable": (0.73, 0.32, 0.56, 0.47, 0.53, 0.29, -0.87, 0.28),
    "metropolis": (0.85, 0.85, 0.72, 0.72, -0.58, -0.68, 0.67, 0.79),
    "marbles": (0.86, 0.41, 0.97, 0.48, 0.66, 0.37, 0.37, 0.75),
    "silks": (0.42, -0.76, 0.67, 0.97, -0.26, 0.75, 0.89, 0.29),
    "prism": (0.57, 0.89, 0.91, 0.54, 0.75, 0.22, -0.35, 0.85),
    "ferro": (0.97, -0.79, 0.65, 0.34, -0.71, -0.46, 0.57, 0.36),
    "helix": (0.64, 0.54, 0.50, 0.72, -0.47, 0.91, 0.73, 0.46),
    "nave": (0.85, 0.58, 0.80, 0.83, 0.53, 0.46, -0.78, 0.89),
}
REEF = {
    "eclipse": (0.96, 0.64, 0.82, 0.91, -0.65, 0.34, 0.81, 0.57),
    "vitrail": (0.66, 1.08, 0.94, 0.73, 0.47, -0.72, -0.65, 0.84),
    "comb": (0.43, 0.91, 0.39, 0.56, -0.34, 0.87, 0.66, -0.37),
    "mirage": (0.58, -0.67, 0.42, 0.96, 0.53, 0.78, 0.94, 0.22),
    "octopus": (0.87, 0.82, 0.71, 0.54, 0.27, 0.92, -0.61, 0.43),
    "moonbell": (0.74, -0.53, 0.54, 0.82, -0.45, -0.69, 0.78, -0.46),
    "manta": (0.61, 0.55, 0.35, 0.94, 0.82, -0.41, -0.76, 0.29),
    "cuttle": (0.49, 1.04, 0.86, 0.65, -0.33, 0.55, 1.06, 0.76),
    "trefoil": (0.82, 0.58, 0.76, -0.39, 0.68, 0.81, -0.54, 0.91),
    "harmonograph": (0.38, 0.94, 0.89, 0.73, -0.48, 0.36, 0.85, 0.68),
    "bloom": (0.68, -0.77, 0.54, 1.02, -0.61, -0.73, 0.98, 0.52),
    "lava": (0.97, -0.49, 0.58, 0.69, 0.56, 0.44, 0.73, -0.25),
    "agate": (0.82, 0.91, 0.72, 0.87, 0.41, -0.94, 0.88, 0.53),
    "iris": (1.03, 0.74, 0.98, 0.45, -0.79, 0.22, -0.77, 0.76),
    "mosaic": (0.41, 0.93, 1.05, 0.84, 0.52, -0.85, 0.63, 0.93),
    "julia": (0.78, -0.89, 0.69, 0.82, -0.63, 0.64, 1.07, 0.46),
}
AFTERIMAGES = {
    "polar": (0.59, 0.92, 0.42, 1.03, 0.38, 0.69, -0.91, -0.29),
    "magnetar": (1.12, -0.42, 0.84, 0.87, -0.61, 0.48, 0.54, 0.86),
    "koi": (0.65, 0.84, 0.59, 0.69, 0.64, -0.73, 0.72, 0.36),
    "nautilus": (0.76, -0.64, 0.47, 0.94, -0.52, 0.91, 0.61, -0.38),
    "tesla": (0.93, 0.77, 1.12, 0.82, 0.56, 0.49, -0.78, 0.93),
    "cymatics": (1.04, -0.86, 0.65, 0.72, -0.53, -0.68, 0.79, 0.65),
    "opal": (0.41, 1.08, 0.61, 0.95, 0.71, -0.47, 1.05, -0.24),
    "vault": (0.88, 0.73, 0.84, 0.98, -0.75, 0.58, -0.94, 0.74),
}
# Scenes built on an illusion. Their fields come from the gallery.
WONDERS = {
    "powers": (0.62, 0.58, 0.47, 1.01, -0.44, 0.77, 0.59, -0.33),
    "freighter": (0.71, 0.86, 1.02, 0.49, 0.37, -0.55, -0.68, 0.61),
    "fractal": (0.36, 0.69, 0.33, 0.98, 0.58, 0.83, 0.47, -0.41),
    "solstice": (0.52, 0.97, 0.46, 0.91, -0.57, 0.62, 0.93, -0.22),
    "tessera": (0.67, -0.74, 0.79, 0.76, 0.49, -0.89, 0.71, 0.55),
    "lampyris": (0.44, 1.06, 0.92, 0.63, -0.38, 0.71, -0.57, 0.48),
    "epicycle": (0.83, 0.72, 0.68, 0.57, 0.63, -0.42, 0.84, 0.39),
    "zoetrope": (0.91, -0.61, 1.08, 0.46, -0.69, 0.54, 0.62, 0.89),
    "domino": (1.05, 0.66, 1.11, 0.79, 0.42, 0.38, -0.73, 0.94),
    "umbra": (0.78, 0.81, 0.57, 0.88, -0.71, -0.64, 0.86, 0.31),
    "reliquary": (0.59, 0.94, 0.83, 0.67, 0.74, 0.46, -0.82, 0.58),
    "loom": (0.73, -0.83, 0.74, 0.95, 0.33, -0.76, 0.97, 0.42),
}
TEXTURES = (
    "cilia",
    "tendril",
    "chromatophore",
    "corona",
    "facet",
    "viscous",
)
MATERIALS = ("fins", "plasma", "interference", "quartz")
MUSICAL = {**REEF, **AFTERIMAGES, **WONDERS}
DIRECTORS = ("setlist", *SCORES, *MUSICAL)
FIELDS = (
    "drift",
    "orbit",
    "tide",
    "pinion",
    "calyx",
    "strata",
    "machined",
    "impact",
    "circuit",
    "braid",
    "caustic",
    "overtone",
    *TEXTURES,
    *MATERIALS,
)


@cache
def phrases():
    codes = Path(__file__).with_name("phrases.json")
    return torch.tensor(json.loads(codes.read_text()), dtype=torch.float32) / 127


def sequence(name, a, b, c, d, e, f, g, h):
    t = torch.tanh
    level = t(1.42 * a + 0.28 * c)
    tone = t(1.33 * b - 0.16 * a)
    attack = t(1.31 * c + 0.35 * a)
    rise = t(1.43 * d + 0.31 * c)
    if name in MUSICAL:
        # Equal mixture of phrases measured from two instrumental scores
        # and broad synthetic coverage for music outside their range.
        codes = phrases()
        index = ((a + 1) * len(codes)).long().clamp_max(len(codes) - 1)
        measured = codes[index].unbind(1)
        level, tone, attack, rise = (
            torch.where(a < 0, x, y)
            for x, y in zip(
                measured,
                (
                    t(1.42 * (2 * a - 1) + 0.28 * c),
                    t(1.33 * b - 0.16 * (2 * a - 1)),
                    t(1.31 * c + 0.35 * (2 * a - 1)),
                    rise,
                ),
            )
        )
    if name == "setlist":
        # Four musical affinities followed by duration, transition,
        # position within a family and the strength of the arrangement.
        v = (
            1.17 * e - 0.47 * tone + 0.56 * rise,
            1.18 * f - 0.53 * level - 0.35 * attack + 0.29 * tone,
            1.16 * g + 0.64 * attack - 0.48 * tone + 0.22 * level,
            1.21 * h + 0.64 * tone + 0.48 * level,
            0.82 * e - 0.40 * h - 0.54 * attack - 0.45 * rise,
            0.65 * f + 0.44 * g - 0.65 * attack,
            0.76 * g - 0.63 * f + 0.46 * h + 0.37 * tone,
            0.94 * h - 0.31 * e + 0.71 * level + 0.39 * rise,
        )
    else:
        low, bright, hit, change, follow, sway, hue, speed = (
            MUSICAL[name] if name in MUSICAL else SCORES[name]
        )
        weight = t(low * (level - 0.61 * tone) + 0.42 * g)
        spark = t(bright * tone + hit * attack + 0.27 * h)
        impulse = t(change * rise + 0.49 * attack + 0.51 * f)
        # Pan, tilt, lens, turn, gesture, spread, palette and timing.
        v = (
            1.23 * e + follow * spark - 0.32 * h,
            1.03 * f + 0.64 * impulse + 0.26 * weight,
            1.07 * h + follow * weight - 0.32 * rise,
            0.94 * g + sway * e + 0.36 * spark,
            0.87 * g + 0.87 * weight + 0.39 * impulse,
            0.96 * h - 0.33 * f + 0.75 * spark + change * rise,
            1.11 * f + hue * tone + 0.49 * e - 0.39 * level,
            0.77 * e - 0.74 * g + speed * attack + 0.43 * level + 0.37 * rise,
        )
    return [level, tone, attack, rise, *(t(x) for x in v)]


def field(name, a, b, c, d, e, f, g, h):
    """Related positions, forces, color and structure of a local feature."""
    t = torch.tanh
    sin, cos = torch.sin, torch.cos
    if name == "drift":
        # Dust lanes spiral outward. Hot blue motes have a thinner disc.
        angle = math.pi * a + 0.84 * b
        r = 0.61 + 0.35 * b
        v = (
            r * cos(angle),
            r * sin(angle),
            c * (0.68 - 0.22 * d),
            d + 0.51 * b,
            0.56 * c + e,
            f - 0.47 * d,
            1.14 * g - 0.41 * r,
            h + 0.25 * f + 0.46 * b,
        )
    elif name == "orbit":
        # Inclined, slightly eccentric ellipse with tangential velocity.
        theta = math.pi * a
        r = 0.75 + 0.28 * b - 0.13 * c * cos(theta)
        v = (
            r * cos(theta),
            r * sin(theta),
            c + 0.44 * b,
            d + 0.31 * c,
            -0.6 * sin(theta) + 0.59 * e,
            0.64 * cos(theta) + 0.61 * f,
            g - 0.41 * b,
            h + 0.25 * d,
        )
    elif name == "tide":
        # A rising eddy and a trailing region of slow downward flow.
        turn = math.pi * d + 0.72 * a
        lift = t(1.14 * b - 0.63 * a * a + 0.29 * c)
        v = (
            1.21 * a + 0.24 * lift,
            lift,
            0.71 * c + 0.42 * b,
            0.75 * cos(turn) + 0.40 * e,
            0.82 * sin(turn) + 0.42 * f,
            g + 0.43 * lift,
            h - 0.53 * g,
            0.41 * c + 0.51 * e + 0.72 * d,
        )
    elif name == "pinion":
        # Fin or wing. Longer spans coast more and turn less tightly.
        span = t(1.38 * a - 0.41 * b)
        v = (
            span,
            b - 0.57 * span,
            c - 0.46 * span,
            d + 0.35 * b,
            0.91 * e + 0.61 * c,
            1.08 * f - 0.38 * e,
            g - 0.44 * a,
            0.66 * h + 0.42 * d + 0.34 * span,
        )
    elif name == "calyx":
        # Radial fan, leaf tilt, breadth, pigment and delayed unfurling.
        angle = math.pi * a
        r = 0.68 + 0.31 * b
        v = (
            cos(angle) * r,
            sin(angle) * r,
            0.48 * b + 0.81 * c,
            1.08 * d - 0.39 * b,
            e + 0.37 * c,
            f - 0.32 * d,
            g + 0.48 * f,
            0.77 * h - 0.59 * b + 0.27 * e,
        )
    elif name == "strata":
        # Asymmetric windward and leeward slopes of a moving ridge.
        ripple = sin(math.pi * a + 0.62 * c)
        slip = t(1.5 * b + 0.78 * ripple)
        v = (
            a,
            slip,
            c - 0.51 * slip,
            d + 0.54 * b,
            e - 0.47 * ripple,
            1.15 * f + 0.34 * d,
            g + 0.55 * e,
            h + 0.23 * c - 0.5 * slip,
        )
    elif name == "machined":
        # Turned brass, glaze, bevel, phase, gear stroke and wear.
        phi = math.pi * c + 0.53 * f
        wear = t(0.92 * a + 0.34 * e)
        v = (
            wear,
            1.17 * b - 0.63 * wear,
            0.73 * cos(phi) + 0.31 * g,
            0.78 * sin(phi) + 0.39 * d,
            e + 0.37 * d,
            f + 0.46 * b,
            g + 0.38 * c,
            h - 0.43 * wear,
        )
    elif name == "impact":
        # Strike strength and direction, damping, duration and rebound.
        impulse = t(1.4 * a + 0.47 * c)
        damping = t(1.27 * d - 0.47 * impulse)
        v = (
            impulse,
            b - 0.38 * a,
            c + 0.37 * b,
            damping,
            e - 0.65 * damping,
            f + 0.68 * impulse,
            g - 0.41 * d + 0.39 * f,
            h + 0.39 * a,
        )
    elif name == "circuit":
        # Facade height, window spacing, occupancy, sign and lane flow.
        height = t(1.42 * a - 0.83 * b.abs() + 0.41)
        v = (
            height,
            b + 0.38 * c,
            1.13 * c + 0.52 * height,
            d - 0.51 * height,
            e + 0.39 * d,
            f - 0.42 * e,
            g + 0.63 * b,
            h + 0.41 * f,
        )
    elif name == "braid":
        # A twisted pair of strands seen in a moving normal frame.
        phase = math.pi * a + 1.41 * d
        r = 0.71 + 0.36 * b
        v = (
            cos(phase) * r,
            sin(phase) * r,
            1.13 * c + 0.38 * b,
            d,
            0.83 * e + 0.44 * sin(phase),
            0.73 * f - 0.48 * cos(phase),
            g + 0.41 * c,
            1.16 * h + 0.33 * d,
        )
    elif name == "caustic":
        # Diverging rays, paired edge tints and soft spectral separation.
        s = t(1.36 * a + 0.51 * d)
        v = (
            s,
            b + 0.39 * s,
            c - 0.52 * s,
            0.92 * d + 0.42 * c,
            1.12 * e - 0.45 * c,
            f + 0.32 * b,
            g + 0.71 * s,
            h - 0.51 * s,
        )
    elif name == "overtone":
        # Coupled slow and fast phases with independent envelope and decay.
        phase = math.pi * a
        amp = 0.66 + 0.37 * b
        v = (
            amp * cos(phase),
            amp * sin(phase),
            1.16 * c + 0.35 * a,
            d + 0.48 * b,
            e - 0.46 * d,
            f + 0.53 * sin(2 * phase + e),
            g + 0.46 * cos(3 * phase + f),
            h - 0.38 * b + 0.37 * g,
        )
    elif name == "cilia":
        # Adjacent comb plates pass a narrow spectral highlight down a row.
        phase = math.pi * a + 0.58 * b
        speed = 1.19 * c - 0.56 * d
        v = (
            0.81 * cos(phase) + 0.33 * e,
            0.82 * sin(phase) + 0.28 * f,
            speed,
            d + 0.34 * a,
            e - 0.43 * d,
            f + 0.51 * sin(2 * phase + g),
            g + 0.41 * speed,
            h - 0.48 * e,
        )
    elif name == "tendril":
        # Roll at the tip follows a wave of curvature along the arm.
        curl = t(1.27 * a + 0.47 * b)
        wave = math.pi * c - 0.75 * curl
        v = (
            curl,
            b - 0.39 * d,
            0.74 * cos(wave) + 0.27 * g,
            0.71 * sin(wave) + 0.34 * d,
            e + 0.47 * curl,
            f - 0.54 * curl.abs(),
            g + 0.44 * f,
            h - 0.41 * f + 0.25 * d,
        )
    elif name == "chromatophore":
        # Pigment sacs open in a travelling patch above reflective cells.
        spread = t(1.38 * b + 0.61 * sin(3.34 * a))
        depth = t(1.24 * c - 0.55 * spread)
        v = (
            1.12 * a,
            spread,
            depth,
            d + 0.52 * depth,
            e + 0.41 * spread,
            f - 0.66 * depth,
            g + 0.44 * f + 0.32 * d,
            h - 0.48 * g,
        )
    elif name == "corona":
        # Arches bridge two footpoints around a magnetized rim.
        theta = math.pi * a + 0.45 * f
        radius = 0.72 + 0.35 * b
        arch = t(1.31 * c - 0.43 * d)
        v = (
            radius * cos(theta),
            radius * sin(theta),
            arch,
            d + 0.58 * b,
            e + 0.39 * arch,
            f - 0.43 * d,
            g + 0.48 * arch,
            h + 0.47 * e - 0.35 * b,
        )
    elif name == "facet":
        # Cut, tilt and edge width determine refraction and spectral split.
        angle = math.pi * b + 0.34 * a
        slope = t(1.36 * c + 0.46 * f)
        v = (
            a - 0.41 * slope,
            0.79 * cos(angle) + 0.27 * d,
            0.78 * sin(angle) + 0.32 * e,
            slope,
            e - 0.55 * slope,
            f + 0.41 * d,
            g - 0.71 * a,
            h + 0.65 * slope,
        )
    elif name == "viscous":
        # A buoyant bulb pulls the surrounding thin film into a neck.
        lift = t(1.29 * c + 0.43 * b)
        strain = t(d - 0.73 * lift + 0.34 * f)
        v = (
            a + 0.38 * sin(2.82 * b),
            b + 0.47 * strain,
            lift,
            strain,
            e + 0.51 * lift,
            f - 0.48 * strain,
            1.13 * g + 0.46 * a,
            h + 0.56 * g - 0.32 * d,
        )
    elif name == "fins":
        # A swimming stroke. The tail follows the body with a phase lag.
        phase = math.pi * a + 0.43 * b
        reach = 0.84 + 0.38 * c
        load = t(1.22 * d + 0.52 * reach * cos(phase))
        v = (
            reach * cos(phase),
            reach * sin(phase),
            c - 0.53 * load,
            load,
            0.77 * sin(phase - 1.31) + 0.54 * e,
            f + 0.53 * c + 0.28 * load,
            g - 0.51 * f,
            h - 0.46 * load + 0.29 * b,
        )
    elif name == "plasma":
        # Paired magnetic footpoints and correlated branch height and twist.
        feet = t(1.4 * b + 0.46 * c)
        flux = t(1.21 * d + 0.66 * feet + 0.39 * a)
        v = (
            1.23 * a - 0.34 * feet,
            feet,
            c + 0.57 * flux,
            flux,
            e - 0.48 * a + 0.26 * g,
            f + 0.46 * feet - 0.31 * e,
            g + 0.57 * flux,
            h + 0.51 * d - 0.43 * b,
        )
    elif name == "interference":
        # Thickness and slope in a thin film, followed by coupled fringe phases.
        wave = math.pi * a + 0.47 * d
        thick = t(1.18 * e - 0.46 * c + 0.51 * sin(wave))
        v = (
            0.83 * sin(wave) + 0.32 * b,
            0.79 * cos(wave) + 0.39 * c,
            c - 0.43 * d,
            d + 0.52 * b,
            thick,
            f + 0.73 * sin(2.2 * thick + b),
            g + 0.64 * sin(2.9 * thick + c),
            h + 0.51 * cos(3.7 * thick + d),
        )
    elif name == "quartz":
        # Crystal growth around a hexagonal prism. Taller columns taper.
        face = math.pi * a
        span = (0.67 + 0.37 * b) / cos(
            (face + math.pi / 6) % (math.pi / 3) - math.pi / 6
        )
        height = t(c + 0.68 * d - 0.55 * b)
        v = (
            span * cos(face),
            span * sin(face),
            height,
            d - 0.48 * height,
            e + 0.42 * cos(3 * face),
            f - 0.46 * e + 0.48 * height,
            g - 0.55 * c + 0.44 * b,
            h + 0.58 * height,
        )
    else:
        raise ValueError(name)
    return [t(x) for x in v]

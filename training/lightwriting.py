"""Adversarial examples for lettering inside a moving picture.

These distributions are for the discriminator only. The viewer receives
the selected generator and its trainable particle prior. Keep one draw of
the style across adjacent samples of the same stroke, as in crossings.py.
"""

import gzip
import math
import struct
from functools import cache
from pathlib import Path

import inertia
import numpy as np
import overtones
import settling
import torch

# Each set describes a type of moving light. Train separate generators so
# that an orbit or a fork can survive the average over many prior rows.
TRAILS = (
    "anemone",
    "orbits",
    "cadenza",
    "cinders",
    "waterline",
    "lattice",
    "rosette",
    "argent",
    "voltaic",
    "auroral",
)
CARDS = ("hoarfrost", "goldleaf", "garland")
STILLS = ("lightwell", "hairline", "glaze", "meniscus", "gesso", "felt", "soundboard")
SURFACES = ("nacre", "kiln", "dichroic", "mica", "lacquer", "brass")
SOURCES = {
    **overtones.SOURCES,
    **settling.SOURCES,
    "felt": "scored-attacks",
    "soundboard": "scene-travel-times",
    **inertia.SOURCES,
    **dict.fromkeys(inertia.RESPONSES, "generated-ink-momentum"),
    "ligature": "generated-letter-pairs",
    "binding": "generated-word-motion",
    **dict.fromkeys(SURFACES, "reflected-ink"),
    "lightwell": "rendered-crops",
    "hairline": "learned-strokes",
    "glaze": "incident-light",
    "meniscus": "fine-exposure",
    "gesso": "measured-ink-contrast",
    "swash": "musical-baselines",
    "crosslight": "transition-ink",
    "moonglade": "musical-reflection",
    "silkweed": "tidal-filaments",
    "dewfall": "surface-impacts",
    "rubato": "song-phrasing",
    "stylus": "musical-engraving",
    **dict.fromkeys(inertia.PICKUPS, "engraved-strikes"),
    **dict.fromkeys(TRAILS, "musical-trails"),
    **dict.fromkeys(CARDS, "holiday-ink"),
}


@cache
def readings(name, split):
    data = gzip.decompress(
        Path(__file__).with_name(f"{name}-targets.bin.gz").read_bytes()
    )
    sizes = struct.unpack_from("<4I", data)
    if len(data) != 16 + 24 * sum(sizes):
        raise ValueError("Invalid lettering observation count")
    index = ("train", "valid", "holdout", "reef").index(split)
    values = np.frombuffer(data, dtype="i1", offset=16).reshape(-1, 24)
    start = sum(sizes[:index])
    return torch.tensor(values[start : start + sizes[index]], dtype=torch.float32) / 127


BOARD_CRITICS = ("adjacent", "self")


@cache
def board_edges():
    """Choose one of four cells on the same 32 by 18 soundboard.

    Reflect outward steps at the edge. Rolling a flat tape would join the
    left and right edges or carry the last row into a different scene.
    """
    data = readings("soundboard", "train")
    x = torch.arange(len(data)).reshape(-1, 18, 32)
    left = torch.cat((x[:, :, 1:2], x[:, :, :-1]), 2)
    right = torch.cat((x[:, :, 1:], x[:, :, -2:-1]), 2)
    up = torch.cat((x[:, 1:2], x[:, :-1]), 1)
    down = torch.cat((x[:, 1:], x[:, -2:-1]), 1)
    return torch.stack((left, right, up, down), -1).reshape(-1, 4)


def board_pair(rng, directions, count, mode):
    """Keep the ordinary input and style stream in both spatial trials."""
    if mode not in BOARD_CRITICS:
        raise ValueError(mode)
    data = readings("soundboard", "train")
    anchor = torch.randint(len(data), (count,), generator=rng)
    side = torch.randint(4, (count,), generator=directions)
    other = board_edges()[anchor, side] if mode == "adjacent" else anchor
    return data[torch.cat((anchor, other))].split((16, 8), dim=1)


@cache
def crossing_edges(split):
    # Adjacent frames of the actual twelve masks and their measured song.
    data = gzip.decompress(Path(__file__).with_name("ink-edge.bin.gz").read_bytes())
    sizes = struct.unpack_from("<5I", data)
    if len(data) != 20 + 30 * sum(sizes):
        raise ValueError("Invalid crossing edge table")
    index = ("train", "valid", "holdout", "reef", "afterimages").index(split)
    values = np.frombuffer(data, dtype="i1", offset=20).reshape(-1, 30)
    start = sum(sizes[:index])
    return torch.tensor(values[start : start + sizes[index]], dtype=torch.float32) / 127


def draw(name, split, rng, count, sample, observations):
    if name in settling.SOURCES:
        return sample(
            observations("release" + str(settling.MEDIA.index(name)), split)
        ).chunk(2, dim=1)
    if name in overtones.SOURCES:
        return overtones.draw(name, split, rng, count, sample, observations)
    if name in inertia.PICKUPS:
        return sample(observations("grooves", split)).chunk(2, dim=1)
    if name in inertia.RESPONSES:
        return sample(observations("loads", split)).chunk(2, dim=1)
    if name == "binding":
        return sample(observations("binding", split)).chunk(2, dim=1)
    if name == "ligature":
        return sample(observations("contacts", split)).chunk(2, dim=1)
    if name == "crosslight":
        pair = sample(crossing_edges(split))
        anchor = torch.rand(count, 1, generator=rng) * 2 - 1

        def mark(samples):
            return torch.cat((samples[:, :10], anchor, samples[:, 10:]), 1)

        return tuple(map(mark, pair.chunk(2, dim=1)))
    if name in STILLS:
        data = observations(name, split) if name == "felt" else readings(name, split)
        return sample(data).split((16, 8), dim=1)
    now, past = sample(observations("memory", split)).chunk(2, dim=1)
    if name in ("rubato", "stylus"):
        return now, past

    def random():
        return torch.rand(count, 1, generator=rng)

    if name in inertia.SOURCES:
        return inertia.pair(name, now, past, random)

    if name in SURFACES:
        # Sample a small patch of the stroke in grazing light. The angular
        # coordinates have no seam. A hand, position and illumination stay
        # together across a pair, while both waves and the music advance.
        u, v, key, nx, ny = (2 * random() - 1 for _ in range(5))
        a, b = (math.tau * random() for _ in range(2))

        def face(dt, music):
            p = a - 1.26 * dt
            q = b + 0.84 * dt
            return torch.cat(
                (
                    u,
                    v,
                    p.sin(),
                    p.cos(),
                    q.sin(),
                    q.cos(),
                    (p - q).sin(),
                    (p - q).cos(),
                    key,
                    nx,
                    ny,
                    music[:, [4, 5, 6, 3, 15]],
                ),
                1,
            )

        return face(0, now), face(0.021 + 0.048 * random(), past)

    if name in ("silkweed", "dewfall"):
        # A point along an arm, or an impact across the width of the
        # line. Encode the cycle in quadrature so there is no seam when
        # a pulse leaves an arm or a drop starts again.
        u, reach, wind, grain, hue = (2 * random() - 1 for _ in range(5))
        a, b = (math.tau * random() for _ in range(2))
        speed = (1.12 if name == "silkweed" else 1.49) + 0.28 * grain

        def tide(dt, music):
            p = a - dt * speed
            q = b - dt * (2.21 if name == "silkweed" else 0.77)
            return torch.cat(
                (
                    u,
                    reach,
                    p.sin(),
                    p.cos(),
                    q.sin(),
                    q.cos(),
                    (2 * p - q).sin(),
                    (2 * p - q).cos(),
                    wind,
                    grain,
                    hue,
                    music[:, [4, 5, 6, 3, 15]],
                ),
                1,
            )

        return tide(0, now), tide(0.021 + 0.048 * random(), past)

    if name == "moonglade":
        # Three counter-travelling waves on a foreshortened surface.
        u, wind, light, colour = (random() * 2 - 1 for _ in range(4))
        a, b, c = (random() * math.tau for _ in range(3))

        def water(dt, music):
            slow, middle, fine = a - 0.73 * dt, b - 1.64 * dt, c + 1.21 * dt
            return torch.cat(
                (
                    u,
                    2 * u.square() - 1,
                    slow.sin(),
                    slow.cos(),
                    middle.sin(),
                    middle.cos(),
                    fine.sin(),
                    fine.cos(),
                    wind,
                    light,
                    colour,
                    music[:, [4, 5, 6, 3, 15]],
                ),
                1,
            )

        return water(0, now), water(0.019 + 0.056 * random(), past)

    if name in CARDS:
        # In a single hand, vary where and when each line becomes ink.
        # Use fixed spatial anchors with two neighbouring time samples.
        x, y, hand, hue = (random() * 2 - 1 for _ in range(4))
        phase = math.tau * random() + x * 2 + y

        def card(angle, music):
            return torch.cat(
                (
                    x,
                    y,
                    2 * x.square() - 1,
                    (math.pi * x).sin(),
                    (math.pi * x).cos(),
                    angle.sin(),
                    angle.cos(),
                    (2 * angle).sin(),
                    (2 * angle).cos(),
                    hand,
                    hue,
                    music[:, [4, 5, 6, 3, 15]],
                ),
                1,
            )

        return card(phase, now), card(phase - 0.19 * random(), past)

    if name == "swash":
        # Follow one line throughout a pair of adjacent time samples.
        # An anchor's position never changes, even on a hard transient.
        u, tilt, arc, fringe, light, width = (random() * 2 - 1 for _ in range(6))
        phase = random() * math.tau + 2 * u

        def writing(angle, cue):
            return torch.cat(
                (
                    u,
                    2 * u.square() - 1,
                    angle.sin(),
                    angle.cos(),
                    (angle + u).sin(),
                    tilt,
                    arc,
                    fringe,
                    light,
                    width,
                    cue[:, [4, 5, 6, 3, 7, 15]],
                ),
                1,
            )

        return writing(phase, now), writing(phase - random() * 0.17, past)

    # Signed position across a bundle, destination along the baseline,
    # direction to the source, gather vs release, and measured source light.
    lane = random() * 2 - 1
    anchor = random() * 2 - 1
    heading = (math.pi * random()).cos()
    away = (random() > 0.5).float() * 2 - 1
    light = random().sqrt() * 2 - 1

    def inputs(t, music):
        phi = math.pi * t
        return torch.cat(
            (
                t * 2 - 1,
                phi.sin() * 2 - 1,
                (2 * phi).sin(),
                (2 * phi).cos(),
                (4 * phi).sin(),
                (4 * phi).cos(),
                lane,
                anchor,
                heading,
                away,
                light,
                music[:, [4, 5, 6, 3, 15]],
            ),
            1,
        )

    p = random()
    return inputs(p, now), inputs((p - 0.025 - 0.075 * random()).clamp_min(0), past)


@cache
def flight_table():
    # plume() computes each knot in double precision, then stores
    # float32. A float32 sin(pi) would put the end outside the fan.
    rows = []
    for i in range(25):
        t = i / 24
        a = math.pi * t
        rows.append(
            (
                2 * t - 1,
                2 * math.sin(a) - 1,
                math.sin(2 * a),
                math.cos(2 * a),
                math.sin(4 * a),
                math.cos(4 * a),
            )
        )
    return torch.tensor(rows, dtype=torch.float32)


def trail_pair(now, before, clock):
    """Sample two neighbours on the same five-strand fan as plume().

    In the player the phase table has 25 knots. A style sees the same
    music, geometry and handedness at every knot. Keep half the original
    free-flight pairs, so continuous time and changes in music still
    reach the critic. A second RNG leaves the original draw stream intact.
    """
    count = len(now)
    if now.shape != (count, 16) or now.shape != before.shape or not count or count % 2:
        raise ValueError("Expected an even number of paired flight cues")
    n = count // 2
    keep = torch.randperm(count, generator=clock)[:n]
    lane = torch.randint(5, (n,), generator=clock).to(now) * 0.5 - 1
    hand = torch.randint(2, (n,), generator=clock).to(now) * 2 - 1
    index = torch.randint(1, 25, (n,), generator=clock)

    def knot(original, k):
        q = original.clone()
        q[keep, :6] = flight_table()[k].to(now)
        q[keep, 6] = lane
        q[keep, 7] = lane * hand
        q[keep, 8:] = now[keep, 8:]
        return q

    return knot(now, index), knot(before, index - 1)


def inlay(name, x, style):
    """Teach D six families of reflected light over the same printing.

    Outputs describe the wash of colour, diffuse light and specular
    response, where two layers meet, the return along that meeting
    line, the bevel, dispersion and the dark or light side of the fold.
    These examples supply distributions. None ship in the player.
    """
    u, v, s, co, i, j, h, k, key, nx, ny, bass, mid, air, tap, rise = x.unbind(1)
    a, b, c, d, e, f = style.unbind(1)
    rim = 0.34 * nx + 0.42 * ny
    glow = 0.38 * key + 0.22 * tap
    if name == "nacre":
        # A cool transparent shell. Caustics turn from violet to cyan
        # behind a pearly white lip at the crest of each wave.
        sample = (
            -0.62 * v + 0.74 * h + 0.28 * mid,
            0.34 * co + glow - 0.26 * k + 0.28 * bass,
            0.41 + 0.52 * j - 0.37 * ny + 0.43 * air,
            0.55 * s - 0.28 * i + 0.23 * nx + 0.22 * bass,
            0.55 + 0.38 * co - 0.34 * h + 0.44 * rise,
            0.34 + rim + 0.42 * s - 0.23 * mid,
            -0.37 + 0.65 * i - 0.28 * s + 0.37 * air,
            0.49 * k - 0.34 * v + 0.29 * mid - 0.23 * u,
        )
    elif name == "kiln":
        # Cooling veins with a dark rind and a bright hot edge.
        heat = 0.58 * bass + 0.42 * rise - 0.31 * v
        sample = (
            0.43 * s + heat - 0.36 * j,
            -0.24 + heat + glow - 0.48 * co,
            -0.92 + 0.49 * air + 0.33 * k + 0.28 * ny,
            0.33 * i + 0.35 * h - 0.21 * ny + 0.29 * mid,
            0.59 + glow + 0.51 * s + 0.32 * mid,
            -0.69 + 0.46 * i + 0.41 * tap - 0.26 * nx,
            0.81 + 0.58 * co - 0.33 * air + 0.21 * u,
            -0.45 + 0.77 * j + 0.43 * bass + 0.37 * nx,
        )
    elif name == "dichroic":
        # Opposing films. The edge splits the two dyes and the direction
        # of the spectrum changes at oblique angles.
        sample = (
            1.08 * k - 0.55 * s + 0.51 * mid,
            -0.14 + 0.42 * i + glow - 0.32 * co,
            -0.57 + 0.65 * h + 0.53 * air - rim,
            0.55 * s - 0.47 * j + 0.29 * v + 0.34 * bass,
            0.26 + 0.72 * co + 0.42 * i + 0.47 * tap,
            0.76 * j + 0.45 * ny + 0.41 * mid,
            1.22 * h + 0.56 * nx - 0.43 * u + 0.42 * rise,
            0.84 * s - 0.35 * v - 0.44 * k + 0.41 * air,
        )
    elif name == "mica":
        # Pale flakes in two planes. One catches the light while the
        # other stays in a cooler shadow.
        facet = 0.48 * (s + i) + 0.27 * nx - 0.22 * ny
        sample = (
            0.58 * co + 0.35 * k - 0.38 * mid,
            0.71 * facet + glow + 0.31 * bass,
            0.39 + 0.62 * j - 0.36 * h + 0.37 * air,
            facet - 0.31 * v + 0.25 * rise,
            0.51 + 0.36 * u + 0.29 * ny + 0.54 * tap - 0.35 * co,
            0.81 + 0.49 * k + 0.38 * mid - 0.22 * nx,
            -0.41 + 0.43 * i + 0.32 * air - 0.43 * key,
            0.5 * h - 0.42 * j + 0.29 * rim + 0.46 * bass,
        )
    elif name == "lacquer":
        # Fine grooves, a bright stripe that opens with a hit and a
        # second, dimmer reflection travelling in the other direction.
        sample = (
            0.89 * j + 0.54 * v - 0.48 * air,
            -0.31 + 0.69 * s + glow + 0.39 * bass,
            -0.47 + 0.44 * k + 0.39 * mid + 0.27 * ny,
            0.41 * i + 0.22 * co + 0.34 * tap - 0.24 * nx,
            0.74 + 0.45 * rise + 0.49 * h - 0.31 * ny,
            -0.47 + 0.47 * co - 0.41 * air + 0.37 * u,
            -0.23 + 0.58 * k + 0.23 * rim + 0.44 * bass,
            -0.42 + 0.66 * s + 0.42 * mid + 0.34 * i,
        )
    elif name == "brass":
        # A band of sky and a dark reflected horizon across curved metal.
        sample = (
            0.68 * v + 0.52 * co - 0.42 * rise,
            -0.25 - 0.88 * v + 0.41 * k + glow + 0.36 * bass,
            0.67 * i + 0.52 * key + 0.43 * air - 0.38 * nx,
            0.32 * j - 0.42 * ny + 0.32 * mid - 0.18 * u,
            0.68 + 0.61 * s + 0.52 * tap + 0.33 * ny,
            0.66 + 0.48 * h + 0.51 * rise + 0.32 * rim,
            0.56 + 0.43 * k + 0.48 * mid - 0.33 * v,
            -0.57 + 0.54 * co - 0.49 * i + 0.47 * bass,
        )
    else:
        raise ValueError(name)
    variation = (
        0.32 * a,
        0.26 * b,
        0.33 * c,
        0.24 * d,
        0.31 * e,
        0.32 * f,
        0.28 * a - 0.26 * d,
        0.29 * b + 0.28 * c,
    )
    return torch.stack([p + q for p, q in zip(sample, variation)], 1).tanh()


def target(name, x, style, measured):
    if name in settling.SOURCES:
        return settling.target(name, x, style)
    if name in overtones.SOURCES:
        return overtones.target(name, x, style)
    if name in inertia.PICKUPS:
        return inertia.etch(name, x, style)
    if name == "stylus":
        return inertia.stylus(x, style)
    if name in inertia.RESPONSES:
        return inertia.displaced(name, x, style)
    if name == "binding":
        return inertia.binding(x, style)
    if name == "ligature":
        return inertia.neighbours(x, style)
    if name in inertia.SOURCES:
        return inertia.target(name, x, style)
    if name in SURFACES:
        return inlay(name, x, style)
    a, b, c, d, e, f = style.unbind(1)
    if name in STILLS:
        # Draw the same measured subject in several hands. The held-out
        # crop or glyph, including its target, never enters training.
        tilt = torch.stack(
            (
                0.13 * a + 0.06 * c,
                0.28 * b - 0.12 * d,
                0.24 * c + 0.09 * e,
                0.17 * d + 0.13 * a,
                0.23 * e - 0.07 * f,
                0.27 * f + 0.11 * a,
                0.23 * b - 0.14 * c,
                0.22 * d + 0.15 * e,
            ),
            1,
        )
        return (measured * 1.16 + tilt).tanh()
    if name == "crosslight":
        # The moving front can catch ink above and below the control rail.
        # Learn its weight and direction and the local colour hand-off.
        p, l, r, up, down, dx, dy, k, edge, phase, u, bass, mid, air, tap, rise = (
            x.unbind(1)
        )
        reach = 0.5 + 0.5 * edge
        bow = 0.46 * (p - phase) + 0.23 * k
        return torch.stack(
            (
                0.63 * dx - 0.39 * dy - 0.19 * u + 0.21 * mid + 0.34 * a,
                0.86 * dy + 0.23 * dx + bow - 0.42 * bass - 0.16 * tap + 0.31 * b,
                0.51 * k + 0.37 * u + 0.28 * (r - up) + 0.38 * air + 0.31 * c,
                0.45 * (l - down) - 0.52 * dy + 0.29 * mid + 0.24 * bass + 0.34 * d,
                0.67 * edge + 0.48 * air + 0.43 * rise + 0.22 * tap + 0.28 * e,
                0.71 * p
                + 0.27 * (l + r + up + down)
                + 0.31 * phase
                + 0.23 * mid
                + 0.23 * f,
                -0.51 * k
                + 0.27 * dy
                + 0.46 * dx
                - 0.38 * u
                + 0.21 * mid
                + 0.31 * b
                - 0.16 * d,
                0.31 * (air - bass)
                + 0.87 * bow
                + 0.34 * reach
                + 0.45 * tap
                + 0.28 * a
                + 0.22 * f,
            ),
            1,
        ).tanh()
    if name == "silkweed":
        # Travelling bends along a translucent filament. The inner cord
        # follows the bass. The fine comb opens on attacks, and has its
        # own colour and pressure away from the luminous spine.
        u, reach, s, co, i, j, h, k, wind, grain, hue, bass, mid, air, tap, rise = (
            x.unbind(1)
        )
        tilt = 0.71 * s - 0.28 * i + 0.35 * wind
        fan = 0.37 * grain + 0.35 * mid + 0.21 * reach
        return torch.stack(
            (
                tilt + 0.34 * u * co + 0.31 * bass * k + 0.27 * a,
                0.43 * k - 0.52 * co + 0.30 * fan + 0.41 * bass + 0.31 * b,
                0.72 * i + fan + 0.24 * s + 0.42 * tap + 0.37 * c,
                0.64 * j + 0.58 * hue - 0.31 * wind + 0.45 * (air - mid) + 0.33 * d,
                0.63 * h + 0.32 * co - 0.44 * u + 0.46 * air + 0.29 * rise + 0.31 * e,
                0.44 * co + fan - 0.56 * s * u - 0.21 * reach + 0.29 * f,
                0.53 * k
                - 0.38 * s
                + 0.24 * wind
                + 0.49 * mid
                + 0.59 * rise
                + 0.27 * a
                - 0.28 * f,
                0.48 * h
                + 0.35 * i
                - 0.42 * reach * j
                + 0.29 * hue
                + 0.43 * bass
                + 0.35 * tap
                + 0.33 * b,
            ),
            1,
        ).tanh()
    if name == "dewfall":
        # Local response to an impact. Anchors and gravity constrain the
        # two ends. The game supplies drift, drag, energy, recoil, wake,
        # shifting colour, compression and light scattered by the spray.
        u, gap, s, co, i, j, h, k, wind, grain, hue, bass, mid, air, tap, rise = (
            x.unbind(1)
        )
        drop = 0.49 * gap + 0.29 * grain
        energy = 0.33 * bass + 0.32 * rise + 0.28 * tap
        return torch.stack(
            (
                0.68 * wind
                + 0.29 * u
                - 0.42 * i
                + 0.41 * s * gap
                + 0.27 * mid
                + 0.26 * a,
                -0.72 * co + 0.37 * h + 0.35 * grain + 0.29 * i - 0.31 * air + 0.26 * b,
                drop + energy + 0.36 * j - 0.54 * co + 0.33 * c,
                0.48 * k + 0.52 * s + 0.24 * u + 0.37 * tap + 0.24 * rise + 0.31 * d,
                0.51 * s - 0.37 * h + 0.42 * mid + 0.27 * j - 0.35 * grain + 0.29 * e,
                0.54 * hue
                + 0.52 * i
                - 0.27 * wind
                + 0.25 * h
                + 0.36 * (air - bass)
                + 0.33 * f,
                -0.59 * gap
                + 0.42 * s
                + 0.21 * k
                + 0.34 * bass
                + 0.27 * u
                + 0.24 * c
                - 0.31 * e,
                0.59 * h
                - 0.48 * j
                + 0.35 * drop
                + 0.64 * air
                + energy
                + 0.28 * d
                + 0.24 * b,
            ),
            1,
        ).tanh()
    if name == "moonglade":
        u, depth, s, c0, i, j, m, n, wind, light, colour, bass, mid, air, tap, rise = (
            x.unbind(1)
        )
        # Alternating long bars and short glints. A sustained bass note
        # stretches the upper bands. Treble breaks their trailing edges.
        swell = 0.58 * s + 0.35 * i + 0.22 * m
        return torch.stack(
            (
                swell + 0.27 * wind + 0.2 * u + 0.28 * bass * c0 + 0.32 * a,
                0.66 * j + 0.35 * c0 - 0.32 * n - 0.27 * bass + 0.31 * b,
                0.58 * n - 0.52 * i + 0.32 * mid - 0.25 * u + 0.28 * light + 0.27 * c,
                0.47 * colour
                + 0.56 * s
                + 0.25 * light
                + 0.33 * (air - bass)
                + 0.31 * d,
                0.61 * c0 - 0.33 * m + 0.34 * u + 0.34 * bass + 0.27 * tap + 0.33 * e,
                0.57 * m + 0.33 * j + 0.45 * air + 0.59 * rise + 0.29 * f,
                0.65 * i + 0.44 * wind - 0.29 * u + 0.34 * mid + 0.27 * b + 0.19 * f,
                -0.76 * u
                + 0.23 * depth
                + 0.31 * n
                + 0.31 * tap
                - 0.27 * j
                + 0.32 * a
                - 0.16 * c,
            ),
            1,
        ).tanh()
    if name == "rubato":
        (
            lo,
            mid,
            hi,
            tap,
            bass,
            body,
            air,
            beat,
            floor,
            bed,
            wash,
            pulse,
            kick,
            voice,
            bell,
            rise,
        ) = x.unbind(1)
        # Attack and release have different time scales. Sostenuto should
        # last through the transient at the top of the line.
        return torch.stack(
            (
                0.42 * bed - 0.71 * rise - 0.37 * tap + 0.23 * voice + 0.29 * a,
                0.57 * body + 0.27 * bed - 0.42 * beat - 0.29 * bell + 0.35 * b,
                0.58 * wash - 0.53 * air + 0.46 * pulse - 0.25 * bass + 0.34 * c,
                0.69 * bass + 0.54 * (lo - floor) + 0.26 * kick + 0.31 * d,
                0.79 * air + 0.36 * (hi - wash) - 0.41 * voice + 0.28 * e,
                0.53 * mid - 0.41 * lo + 0.65 * voice + 0.28 * rise + 0.36 * f,
                0.6 * rise + 0.57 * tap + 0.29 * hi - 0.32 * beat + 0.32 * a - 0.11 * e,
                0.43 * (air - bass)
                + 0.54 * bell
                - 0.52 * kick
                + 0.21 * floor
                + 0.32 * b
                + 0.19 * f,
            ),
            1,
        ).tanh()
    if name in CARDS:
        x0, y0, rim, u, v, i, j, m, n, hand, hue, bass, mid, air, tap, rise = x.unbind(
            1
        )
        if name == "hoarfrost":
            # Downward branches, little hollow prisms at the tips.
            curl = 0.57 * i + 0.65 * u - 0.37 * y0 + 0.19 * m
            lift = 0.82 + 0.62 * j + 0.47 * rim + 0.18 * hand
            shape, shine, drift, tint = -0.51, 0.43, -0.54, -0.73
        elif name == "goldleaf":
            # Pairs of long, diverging brush trails and upward sparks.
            curl = 0.88 * x0 - 0.54 * j + 0.35 * hand - 0.46 * m
            lift = -0.68 + 0.63 * y0 + 0.39 * v + 0.28 * n
            shape, shine, drift, tint = 0.27, 0.62, 0.73, 0.74
        else:
            # Small loops, staggered ribbon edges and an open end.
            curl = 0.72 * i + 0.43 * u + 0.41 * n - 0.35 * y0
            lift = 0.84 * j + 0.71 * v + 0.25 * y0 - 0.26 * m
            shape, shine, drift, tint = 0.68, 0.29, 0.34, 0.17
        return torch.stack(
            (
                curl + 0.26 * bass + 0.21 * hand + 0.32 * a,
                lift - 0.29 * bass + 0.33 * b + 0.17 * d,
                shape + 0.69 * u - 0.34 * hand + 0.46 * mid + 0.28 * c,
                shine + 0.42 * tap + 0.62 * rise + 0.36 * air + 0.25 * j + 0.29 * d,
                0.53 * m + 0.43 * i + 0.27 * air + 0.44 * x0 + 0.27 * e,
                drift - 0.37 * j + 0.28 * mid + 0.46 * rim + 0.24 * hand + 0.33 * f,
                tint
                + 0.71 * hue
                + 0.37 * air
                - 0.42 * bass
                + 0.36 * v
                + 0.28 * a
                - 0.14 * d,
                0.36 * hand
                + 0.36 * n
                + 0.48 * rise
                - 0.33 * x0
                - 0.34 * y0
                + 0.32 * c
                - 0.22 * f,
            ),
            1,
        ).tanh()
    if name == "swash":
        (
            p,
            bow,
            n,
            m,
            lobe,
            tilt,
            arc,
            flair,
            key,
            span,
            bass,
            body,
            air,
            tap,
            bed,
            hit,
        ) = x.unbind(1)
        return torch.stack(
            (
                # Local lift and scale, the long sweep of the writing, and
                # a thinner crest travelling at the speed of the upper voice.
                0.57 * n
                + 0.39 * arc
                - 0.21 * key
                + 0.24 * bow
                + 0.21 * body
                + 0.25 * a,
                0.38 * tilt
                - 0.56 * p
                + 0.44 * m
                + 0.31 * bass
                - 0.27 * span
                + 0.24 * b,
                0.33 * air + 0.53 * key - 0.34 * lobe + 0.62 * hit + 0.29 * c,
                0.53 * bow + 0.69 * flair + 0.38 * tap - 0.19 * key + 0.31 * d,
                0.61 * arc - 0.33 * bow + 0.48 * lobe + 0.36 * bed + 0.32 * e,
                0.58 * tilt + 0.63 * m - 0.39 * air + 0.22 * body + 0.27 * f,
                0.68 * flair - 0.44 * p - 0.61 * span + 0.27 * m + 0.28 * c - 0.17 * a,
                0.49 * n
                + 0.36 * body
                - 0.33 * air
                + 0.35 * key
                - 0.32 * p
                + 0.33 * b
                + 0.22 * e,
            ),
            1,
        ).tanh()
    t, arc, u, v, r, s, lane, anchor, up, out, light, low, mid, hi, beat, hit = (
        x.unbind(1)
    )
    # In the local frame joining the light to its writing, x is along
    # the chord, y is across it, and z passes in front of the other lanes.
    # Store offsets. The renderer pins both ends exactly at the boundary.
    if name == "anemone":
        along = 0.38 * v + 0.39 * lane - 0.14 * s + 0.31 * mid
        across = 0.71 * u + 0.68 * lane + 0.41 * s * lane - 0.34 * r + 0.36 * anchor
        depth = 0.89 * v - 0.48 * r - 0.31 * anchor
        scatter, shine, tint, roll, wake = -0.34, 0.11, -0.28, 0.64, 0.42
    elif name == "orbits":
        along = -0.93 * u + 0.18 * r + 0.29 * lane
        across = -0.92 - 0.54 * arc + 0.43 * anchor + 0.32 * lane + 0.19 * up
        depth = 1.32 * u + 0.47 * lane - 0.23 * out
        scatter, shine, tint, roll, wake = -0.61, 0.21, 0.26, 0.35, -0.18
    elif name == "cadenza":
        along = 0.68 * lane + 0.32 * u + 0.13 * r + 0.32 * low
        across = 0.64 * r + 0.4 * u + 0.83 * lane + 0.24 * anchor - 0.21 * out
        depth = 0.77 * s - 0.56 * v + 0.18 * up
        scatter, shine, tint, roll, wake = -0.51, 0.31, -0.02, -0.33, 0.23
    elif name == "cinders":
        along = 0.51 * t - 0.36 * mid + 0.51 * anchor + 0.17 * r
        across = -1.23 + 0.48 * t + 0.27 * u + 0.67 * lane - 0.29 * light
        depth = 0.46 * lane + 0.51 * t + 0.47 * v
        scatter, shine, tint, roll, wake = 0.67, 0.33, 0.65, 0.14, 0.62
    elif name == "waterline":
        along = 0.46 * u + 0.4 * lane + 0.23 * anchor + 0.14 * low
        across = 1.03 + 0.51 * lane - 0.31 * arc + 0.29 * v - 0.19 * r
        depth = -0.89 * arc - 0.21 * mid + 0.36 * u
        scatter, shine, tint, roll, wake = 0.12, -0.19, -0.68, -0.16, 0.15
    elif name == "lattice":
        along = 0.76 * r.abs() - 0.21 * up + 0.46 * lane - 0.56 * u
        across = (1.65 * u + 0.79 * lane).clamp(-0.7, 0.7) - 0.42 * lane - 0.51 * up
        depth = 1.26 * v.abs() - 0.63 + 0.66 * t + 0.21 * low
        scatter, shine, tint, roll, wake = -0.75, 0.28, -0.22, -0.46, -0.34
    elif name == "rosette":
        along = 0.88 * u - 0.47 * r + 0.34 * lane + 0.23 * anchor
        across = 0.76 * v - 0.42 * s + 0.71 * lane - 0.42 * mid
        depth = 0.76 * r - 0.64 * u + 0.32 * anchor
        scatter, shine, tint, roll, wake = 0.19, -0.22, 0.31, 0.75, 0.13
    elif name == "argent":
        along = 0.39 * v + 0.57 * lane + 0.38 * s - 0.29 * out
        across = 0.46 * u - 0.38 * s - 0.76 * up + 0.36 * anchor + 0.53 * lane
        depth = 0.52 * arc + 0.71 * lane - 0.31 * r
        scatter, shine, tint, roll, wake = 0.51, 0.25, -0.32, 0.38, -0.22
    elif name == "voltaic":
        along = -0.23 * r + 0.31 * up + 0.33 * lane + 0.29 * hit
        across = 0.71 * r - 0.59 * v + 0.46 * lane * s + 0.58 * lane - 0.26 * anchor
        depth = 0.83 * s + 0.52 * u - 0.34 * up
        scatter, shine, tint, roll, wake = -0.52, 0.55, -0.44, -0.11, -0.35
    elif name == "auroral":
        along = 0.27 * u + 0.91 * lane - 0.33 * up - 0.26 * anchor
        across = -0.54 + 0.81 * u + 0.42 * v * lane + 0.58 * lane + 0.47 * mid
        depth = 0.79 * lane + 0.49 * v - 0.23 * t
        scatter, shine, tint, roll, wake = 0.02, -0.45, -0.35, -0.61, 0.58
    else:
        raise KeyError(name)
    return torch.stack(
        (
            along + 0.17 * low - 0.16 * out + 0.29 * a + 0.11 * c,
            across + 0.19 * low + 0.17 * out + 0.32 * b - 0.13 * e,
            depth + 0.18 * hi + 0.36 * c + 0.17 * a,
            scatter + 0.46 * hi + 0.26 * arc + 0.19 * up + 0.37 * d + 0.21 * b,
            shine
            + 0.48 * beat
            + 0.41 * hit
            + 0.34 * light
            - 0.24 * t
            + 0.32 * e
            + 0.19 * c,
            tint
            + 0.51 * lane
            + 0.32 * t
            + 0.37 * (mid - low)
            - 0.15 * light
            + 0.32 * f
            + 0.15 * e,
            roll
            + 0.41 * anchor
            + 0.41 * u
            + 0.25 * mid
            + 0.27 * up
            + 0.33 * b
            + 0.18 * f,
            wake
            + 0.51 * out
            - 0.42 * hit
            + 0.36 * arc
            + 0.38 * low
            + 0.31 * a
            - 0.17 * d,
        ),
        1,
    ).tanh()

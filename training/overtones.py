"""Coupled hearings and strike responses. Examples for the critic only."""

import gzip
import math
import struct
from functools import cache
from pathlib import Path

import numpy as np
import torch

STRINGS = ("drumhead", "bowed", "brushwire")
SOURCES = {
    "hammer": "attack-pairs",
    "antiphon": "ensemble-attacks",
    "tremolo": "string-pressure",
    **dict.fromkeys(STRINGS, "generated-strikes"),
}


@cache
def performances(split):
    """Replay the exact pressure reaching the page during one frozen concert."""
    data = gzip.decompress(Path(__file__).with_name("tremolo.bin.gz").read_bytes())
    sizes = struct.unpack_from("<7I", data)
    idx = (
        "train",
        "valid",
        "holdout",
        "reef",
        "afterimages",
        "lightwriting",
        "gravity",
    ).index(split)
    if len(data) != 28 + 25 * sum(sizes):
        raise ValueError("Invalid string pressure archive")
    raw = np.frombuffer(data, dtype="u1", offset=28).reshape(-1, 25)
    start = sum(sizes[:idx])
    taps = torch.tensor(raw[start : start + sizes[idx]], dtype=torch.float32)
    return unpack_pair(taps)


def unpack_pair(taps):
    # An unmarked row compares one point with its previous reading.
    # The second pickup is one-based in the upper half byte, so the
    # original pressure tapes still decode identically.
    first = taps[:, :1].remainder(16)
    tag = (taps[:, :1] / 16).floor()
    second = torch.where(tag > 0, tag - 1, first)
    if (
        (first > 8).any()
        or (second > 8).any()
        or ((tag > 0) & ((first - second).abs() != 1)).any()
    ):
        raise ValueError("Invalid adjacent pickup")
    waves = taps[:, 1:].reshape(-1, 6, 4).clone()
    waves[:, :, 0] /= 255
    waves[:, :, 1:] = (waves[:, :, 1:] - 128) / 127
    return torch.cat((waves.flatten(1), first / 4 - 1, second / 4 - 1), 1)


def resonator(x, style):
    """Attack/release examples for a line supported at both ends.

    Low pitches leave a vertical dent that rebounds. The bow stretches
    the stroke, and the brush changes the small light caught on its rim.
    Each drawn material has its own compliance and colour.
    """
    (
        bass,
        kick,
        tail,
        heat,
        mid,
        bow,
        drag,
        dye,
        high,
        brush,
        ring,
        ice,
        u,
        s,
        c,
        material,
    ) = x.unbind(1)
    a, b, d, e, f, g = style.unbind(1)
    soft = 0.88 + 0.31 * material + 0.16 * a - 0.16 * u.square()
    lift = (
        1.20 * bass + 0.96 * tail + 0.42 * kick - 0.43 * mid + 0.26 * s * bow
    ) * soft
    stretch = (
        -0.67 * bass + 0.96 * mid + 0.61 * bow + 0.31 * drag - 0.18 * u * high
    ) * soft
    light = 1.27 * high + 0.53 * ring + 0.54 * mid + 0.39 * c * bass
    values = (
        lift + 0.42 * a + 0.18 * g,
        stretch + 0.46 * b - 0.18 * d,
        light + 0.46 * d + 0.22 * brush,
        heat + 0.48 * bass - 0.41 * high + 0.38 * e,
        dye + 0.59 * mid - 0.17 * high + 0.39 * f,
        ice + 0.82 * high - 0.33 * bass + 0.41 * g,
        0.77 * ring + 0.61 * brush + 0.58 * high - 0.24 * c * mid + 0.32 * e - 0.23 * d,
        -0.46 * tail + 0.76 * drag - 0.55 * kick + 0.38 * heat + 0.27 * b + 0.38 * f,
    )
    return torch.stack(values, 1).tanh()


def hearing_pair(rows, material, mute):
    """On one learned row, compare silence, movement or the slope along a title."""
    live, other, u, v = rows.split((12, 12, 1, 1), 1)

    def conditions(wave, position):
        angle = position * math.pi
        return torch.cat((wave, position, angle.sin(), angle.cos(), material), 1)

    # The counterfactual must keep its position, even when the underlying
    # recording contains a spatial pair. Otherwise the model can mistake
    # typography for a change in the music.
    silent = torch.zeros_like(live)
    return conditions(live, u), conditions(
        torch.where(mute, silent, other), torch.where(mute, u, v)
    )


def draw(name, split, rng, count, sample, observations):
    if name == "antiphon":
        # D hears the played note and the same attack after a long rest.
        # It can judge the change in gesture without changing the pitch,
        # strength, instrument or sampled style between hearings.
        heard = sample(observations(name, split))
        alone = heard.clone()
        alone[:, 2] = alone[:, 10] = 0
        alone[:, 6:10] = -1
        return heard, alone
    if name == "tremolo":
        sample_rows = sample(performances(split))
        material = torch.rand(count, 1, generator=rng) * 2 - 1
        mute = torch.rand(count, 1, generator=rng) < 0.56
        return hearing_pair(sample_rows, material, mute)
    if name in STRINGS:
        cue = sample(observations("strikes" + str(STRINGS.index(name)), split))
        phase, step = torch.rand(2, count, 1, generator=rng)

        def ring(t):
            a = t * math.tau
            return torch.cat(
                (
                    2 * t - 1,
                    2 * (math.pi * t).sin() - 1,
                    a.sin(),
                    a.cos(),
                    (2 * a).sin(),
                    (2 * a).cos(),
                    cue,
                ),
                1,
            )

        return ring(phase), ring((phase - 0.024 - 0.076 * step).clamp(0, 1))
    live, held, previous = sample(observations("attacks", split)).chunk(3, dim=1)
    if name == "hammer":
        # D hears an intervention under one latent row, interleaved
        # with the previous instant of the actual recording.
        same = torch.rand(count, 1, generator=rng) < 0.62
        return live, torch.where(same, held, previous)
    raise ValueError(name)


def target(name, x, style):
    if name == "tremolo":
        return resonator(x, style)
    a, b, c, d, e, f = style.unbind(1)
    if name == "antiphon":
        (
            lane,
            pitch,
            step,
            attack,
            contrast,
            balance,
            same,
            left,
            right,
            regular,
            rush,
            direction,
            weight,
            colour,
            snap,
            echo,
        ) = x.unbind(1)
        # A distribution of eight movement controls, never coordinates
        # in any specific scene. A run stays close and light. A gap makes
        # room for a longer reach. An answering voice picks up the gesture
        # from another register. A pitch change can reverse a sweep.
        neighbour = torch.maximum(left, right)
        run = 0.74 * same + 0.26 * regular
        call = neighbour - 0.44 * same
        bend = step + 0.38 * pitch
        controls = (
            -0.88 * run - 0.30 * rush + 0.18 * weight + 0.36 * a + 0.24 * b,
            0.39 * lane
            + 0.54 * same
            + 0.31 * snap
            - 0.28 * attack
            + 0.29 * c
            - 0.27 * b,
            1.18 * bend + 0.29 * direction - 0.38 * balance + 0.32 * d + 0.35 * e,
            0.77 * bend + 0.48 * colour + 0.38 * (right - left) + 0.43 * d - 0.33 * a,
            0.66 * echo
            - 0.48 * regular
            + 0.37 * contrast
            - 0.29 * snap
            + 0.39 * f
            + 0.21 * c,
            1.46 * call + 0.38 * (right + left) + 0.43 * e + 0.27 * b,
            -0.63 * same
            - 0.46 * rush
            - 0.24 * lane
            + 0.28 * weight
            + 0.31 * a
            - 0.24 * f,
            0.49 * attack
            + 0.31 * contrast
            - 0.48 * run
            - 0.47 * neighbour
            + 0.33 * b
            - 0.19 * c,
        )
        return torch.stack(controls, 1).tanh()
    if name in STRINGS:
        # The skin pushes and springs back, a bow draws a line across
        # a surface and the brush sends two much shorter ripples down it.
        # Inputs from hammer include simultaneous attacks on the other
        # two instruments. Style stays fixed for the entire performance.
        (
            t,
            arch,
            s,
            co,
            fast,
            ring,
            force,
            pitch,
            contrast,
            duet,
            level,
            bend,
            drive,
            heat,
            snap,
            body,
        ) = x.unbind(1)
        if name == "drumhead":
            front = 0.65 * co + 0.93 * s - 0.57 * t + 0.23 * fast
            flex = 0.63 * co + 0.92 * s - 0.37 * ring - 0.26 * fast
            wake = -0.85 * s - 0.72 * arch
        elif name == "bowed":
            front = 0.98 * arch + 0.39 * co - 0.39 * t + 0.74 * s - 0.27 * fast
            flex = 0.8 * s - 0.35 * co + 0.32 * fast
            wake = -0.45 * s - 0.97 * co + 0.36 * fast
        else:
            front = 0.59 * fast + 0.65 * ring + 0.49 * s - 0.85 * t
            flex = 0.57 * ring + 0.64 * fast + 0.58 * s - 0.38 * co
            wake = 0.57 * ring - 0.47 * fast + 0.61 * arch
        response = (
            front + 0.32 * force + 0.33 * contrast - 0.23 * duet + 0.38 * a - 0.19 * f,
            flex * (0.93 + 0.24 * force) + 0.38 * b + 0.24 * a + 0.23 * bend,
            wake + 0.38 * drive + 0.29 * body - 0.38 * c + 0.16 * f,
            0.73 * heat + 0.62 * pitch - 0.41 * t + 0.34 * b - 0.52 * d,
            0.72 * front
            + 0.54 * fast
            - 0.48 * ring
            + 0.43 * snap
            + 0.44 * d
            + 0.29 * c,
            0.55 * flex - 0.47 * drive + 0.59 * duet + 0.52 * e - 0.24 * b,
            0.83 * arch - 0.35 * co - 0.46 * level + 0.48 * force + 0.32 * f - 0.39 * e,
            0.67 * ring
            + 0.29 * bend
            + 0.41 * body
            + 0.38 * pitch
            + 0.37 * a
            + 0.44 * f,
        )
        return torch.stack(response, 1).tanh()
    if name == "hammer":
        (
            bass,
            keys,
            air,
            floor,
            line,
            sheen,
            low,
            mid,
            high,
            sub,
            colour,
            tint,
            hit,
            edge,
            size,
            hardness,
        ) = x.unbind(1)
        # The first three outputs distinguish voices, even when two
        # simultaneous onsets share one broadband transient detector.
        # The remaining five describe direction, force, colour and recoil.
        drum = (1.36 + 0.27 * floor + 0.18 * a) * bass + 0.32 * hit - 0.13 * keys
        string = (1.41 + 0.23 * line + 0.20 * b) * keys - 0.15 * bass + 0.075 * edge
        reed = (1.38 + 0.22 * sheen + 0.17 * c) * air + 0.32 * edge - 0.12 * keys
        touch = (
            drum + 0.15 * low - 0.50 + 0.17 * a + 0.13 * d,
            string + 0.16 * mid - 0.49 + 0.22 * b - 0.08 * f,
            reed + 0.14 * high - 0.56 + 0.19 * c + 0.12 * e,
            0.83 * (string - drum) + 0.71 * colour + 0.31 * b + 0.25 * d,
            0.42 * (drum + string + reed) + 0.37 * size + 0.38 * a - 0.27 * e - 0.41,
            0.83 * tint + 0.29 * reed - 0.55 * sub + 0.39 * e - 0.31 * f,
            0.83 * hardness + 0.43 * (drum - reed) + 0.32 * c - 0.45 * d,
            0.59 * (edge + hit) - 0.65 * line + 0.31 * sheen + 0.38 * f - 0.26 * b,
        )
        return torch.stack(touch, 1).tanh()
    raise ValueError(name)

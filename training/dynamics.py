"""Fit joint laws for the evolving currents, crystal growth, and comet flights.

These are distributions of *parameters*, not examples of completed pictures
or timelines. Each generated vector steers many individual lights.
"""

import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

import numpy as np
import torch
from particlegan import GANTrainer, get_recipe, init
from seasonal import DIRECTORS, FIELDS, field, sequence
from torch import nn
from train import RECIPES, release_for

import radio

N, Z, H = 1536, 6, 48
OUTPUTS = {
    "draft": 8,
    "lace": 8,
    "flight": 12,
    "kindle": 8,
    "cadence": 12,
    "bough": 8,
    "filament": 8,
    "flame": 8,
    "swell": 8,
    "veil": 8,
    "frost": 8,
    "drowse": 8,
    "village": 8,
    "express": 8,
    "overture": 12,
    "vantage": 12,
    "mischief": 12,
    "carillon": 12,
    "verse": 12,
    **dict.fromkeys(DIRECTORS, 12),
    **dict.fromkeys(FIELDS, 8),
    **dict.fromkeys(radio.DIRECTORS, 12),
    **dict.fromkeys(radio.FIELDS, 8),
}


def target(name, count, rng, *, stratified=False):
    uniforms = torch.rand(8, count, generator=rng)
    if stratified:
        # A Latin hypercube minibatch spreads each independent driver over
        # its full range. Permute each row separately to keep them independent.
        ranks = torch.stack([torch.randperm(count, generator=rng) for _ in range(8)])
        uniforms = (uniforms + ranks) / count
    a, b, c, d, e, f, g, h = uniforms * 2 - 1
    sign = torch.sign(h)
    if name in radio.DIRECTORS:
        values = radio.sequence(name, a, b, c, d, e, f, g, h)
    elif name in radio.FIELDS:
        values = radio.field(name, a, b, c, d, e, f, g, h)
    elif name in DIRECTORS:
        values = sequence(name, a, b, c, d, e, f, g, h)
    elif name in FIELDS:
        values = field(name, a, b, c, d, e, f, g, h)
    elif name in ("overture", "vantage", "mischief", "verse"):
        # Joint laws of a phrase and a coherent response. No recordings,
        # timeline or labels are needed. The renderer conditions by sampling
        # nearby learned codes, then evaluates the generator again.
        tanh = torch.tanh
        drive = tanh(1.46 * a + 0.23 * c)
        color = tanh(1.29 * b - 0.18 * a)  # bass-heavy to bright
        rhythm = tanh(1.34 * c + 0.35 * a)
        rise = tanh(1.41 * d + 0.32 * c)
        values = [drive, color, rhythm, rise]
        if name == "overture":
            # Scene affinities, pacing, softness of the cut, palette and
            # intensity. Overlapping affinities allow very different shows.
            values += [
                tanh(0.96 * e + 0.54 * color - 0.36 * rhythm + 0.17 * drive),
                tanh(0.92 * f + 0.52 * rhythm - 0.44 * color + 0.36 * drive),
                tanh(1.09 * g - 0.59 * drive - 0.41 * rhythm - 0.22 * rise),
                tanh(0.96 * h + 0.51 * rise + 0.31 * drive + 0.38 * color),
                tanh(0.68 * e - 0.61 * rhythm - 0.43 * rise + 0.43 * h),
                tanh(0.61 * g - 0.67 * rhythm - 0.4 * drive),
                tanh(0.84 * f + 0.46 * g - 0.45 * color),
                tanh(0.72 * h + 0.56 * drive + 0.42 * rise + 0.26 * rhythm),
            ]
        elif name == "vantage":
            # The visual center travels less on close passes. An energetic
            # passage favors a low tracking shot or an ascending crane move.
            side = tanh(1.61 * e + 0.31 * f)
            lift = tanh(1.42 * f + 0.35 * rise)
            distance = tanh(1.18 * g - 0.32 * drive + 0.34 * lift)
            sweep = tanh(1.11 * h + 0.42 * rhythm - 0.45 * side)
            values += [
                side,
                lift,
                distance,
                sweep,
                tanh(0.77 * h + 0.49 * lift + 0.26 * color),
                tanh(-0.67 * distance + 0.49 * rise + 0.44 * f),
                tanh(-0.59 * side + 0.63 * g + 0.38 * color),
                tanh(0.64 * rhythm + 0.54 * drive + 0.59 * e - 0.42 * h),
            ]
        elif name == "mischief":
            # A drowsy yawn, washing, kneading, watching and reaching.
            # Alert behaviors couple ear and head orientation, paw extension
            # and a more animated tail. A soft song can still get a pounce.
            attention = tanh(0.44 * drive + 0.43 * rhythm + 0.47 * rise + 0.54 * g)
            interest = tanh(1.41 * e + 0.48 * attention)
            gaze = tanh(1.36 * f + 0.36 * h)
            lift = tanh(0.67 * attention + 0.57 * color + 0.58 * h)
            values += [
                interest,
                gaze,
                lift,
                tanh(0.72 * g + 0.57 * interest + 0.36 * attention),
                tanh(-0.54 * gaze + 0.56 * color + 0.64 * g),
                tanh(0.83 * h + 0.52 * rhythm + 0.31 * interest),
                tanh(0.64 * attention + 0.67 * g - 0.36 * f),
                tanh(0.78 * f - 0.39 * h + 0.48 * attention),
            ]
        else:
            # A motif, trajectory and timing for the lettering and flocks.
            # Related controls give the strokes and the lights one rhythm.
            hand = tanh(1.59 * e + 0.13 * color)
            flourish = tanh(1.21 * f + 0.58 * rise + 0.37 * drive)
            hold = tanh(0.72 * g - 0.56 * rhythm - 0.31 * drive)
            direction = tanh(1.56 * h + 0.31 * f)
            values += [
                hand,
                flourish,
                hold,
                direction,
                tanh(0.96 * g + 0.45 * color - 0.51 * f),
                tanh(0.89 * h - 0.58 * rise + 0.48 * e),
                tanh(0.72 * flourish + 0.57 * g + 0.41 * drive),
                tanh(1.27 * g - 0.56 * direction + 0.48 * rhythm),
            ]
    elif name == "carillon":
        # An instantaneous accent, separate from the slower phrase. A deep
        # note carries weight and a long wave. Treble lights a narrow crest.
        tanh = torch.tanh
        lo, mid, hi = (tanh(1.46 * x + 0.25 * e) for x in (a, b, c))
        onset = tanh(1.49 * d + 0.21 * (lo + hi))
        weight = tanh(0.93 * lo + 0.58 * onset + 0.34 * f)
        shimmer = tanh(0.84 * hi + 0.67 * onset + 0.39 * g)
        values = [
            lo,
            mid,
            hi,
            onset,
            weight,
            shimmer,
            tanh(0.56 * mid + 0.52 * onset + 0.58 * g),
            tanh(0.59 * weight - 0.61 * shimmer + 0.58 * h),
            tanh(0.77 * hi - 0.71 * lo + 0.54 * f),
            tanh(1.29 * f + 0.37 * mid - 0.36 * e),
            tanh(1.48 * h - 0.34 * f),
            tanh(0.73 * weight - 0.48 * hi - 0.41 * onset + 0.5 * g),
        ]
    elif name == "village":
        # Open, snowy valleys have more air between the houses and
        # cooler light. A sheltered hollow has denser woods and warm lamps.
        clearing = torch.tanh(1.3 * a + 0.21 * b)
        ridge = torch.tanh(0.87 * c - 0.53 * clearing)
        light = torch.tanh(0.83 * e - 0.52 * clearing + 0.26 * ridge)
        values = [
            clearing,
            ridge,
            light,
            torch.tanh(0.68 * d + 0.48 * clearing),
            torch.tanh(0.66 * f + 0.36 * c),
            torch.tanh(0.72 * g - 0.47 * ridge),
            torch.tanh(0.72 * h + 0.31 * light),
            torch.tanh(0.85 * b + 0.3 * clearing - 0.27 * c),
        ]
    elif name == "express":
        # A train family relates the lacquer to the trim and lanterns.
        # Parcel loads affect how the driver enters and how the shot follows.
        enamel = torch.tanh(1.48 * a + 0.32 * b)
        trim = torch.tanh(0.59 * enamel + 0.69 * c)
        load = torch.tanh(1.13 * d + 0.37 * h)
        height = torch.tanh(0.67 * f + 0.49 * load)
        values = [
            enamel,
            trim,
            load,
            height,
            torch.tanh(0.71 * e - 0.49 * load),
            torch.tanh(0.93 * g + 0.38 * height),
            torch.tanh(0.73 * b - 0.31 * trim),
            torch.tanh(0.84 * h + 0.37 * f - 0.22 * height),
        ]
    elif name == "flame":
        # Hot rising columns lengthen and narrow, the tip trails behind
        # the base and bends into a roll. Cool down-drafts open dark gaps.
        hot = torch.tanh(1.3 * a + 0.48 * c)
        lift = torch.tanh(1.04 * hot + 0.46 * e)
        lean = torch.tanh(0.94 * b + 0.38 * f)
        width = torch.tanh(0.79 * d - 0.66 * lift)
        values = [
            hot,
            lift,
            lean,
            width,
            torch.tanh(0.67 * f - 0.58 * lean),
            torch.tanh(0.92 * g + 0.38 * lift),
            torch.tanh(0.72 * b + 0.59 * d + 0.39 * h),
            torch.tanh(0.81 * hot - 0.56 * width + 0.4 * c),
        ]
    elif name == "swell":
        # Wind-aligned long swells, short capillary ripples and bright
        # ridges. A slope vector carries its transverse restoring force.
        theta = math.pi * b
        gain = 0.67 + 0.24 * e
        crest = torch.tanh(1.36 * torch.sin(theta) + 0.38 * f)
        pitch = torch.tanh(1.17 * a + 0.26 * h)
        slope = torch.cos(theta) * gain
        cross = torch.tanh(0.71 * c + 0.31 * f)
        values = [
            slope,
            crest,
            pitch,
            cross,
            torch.tanh(-0.64 * pitch + 0.5 * d),
            torch.tanh(0.86 * slope + 0.39 * g),
            torch.tanh(0.59 * h - 0.48 * cross),
            torch.tanh(0.86 * crest + 0.42 * d + 0.21 * b),
        ]
    elif name == "veil":
        # Folds of an auroral arc. Pale tops, dense green lower fringes
        # and isolated rays whose brightness increases near the rim.
        theta = math.pi * a
        fold = theta.sin() * (0.68 + 0.2 * c)
        rim = torch.tanh(0.84 * theta.cos() + 0.38 * d)
        ray = torch.tanh(1.23 * b - 0.35 * fold)
        values = [
            fold,
            rim,
            ray,
            torch.tanh(0.62 * rim + 0.66 * e),
            torch.tanh(0.85 * f - 0.41 * ray),
            torch.tanh(0.77 * g + 0.52 * fold),
            torch.tanh(0.7 * h + 0.35 * e),
            torch.tanh(0.81 * b + 0.61 * rim + 0.16 * f),
        ]
    elif name == "frost":
        # More massive flakes descend faster. Light plates precess
        # and flutter, tilted faces briefly catch the sky.
        radius = torch.tanh(1.21 * a + 0.21 * d)
        fall = torch.tanh(0.85 * radius + 0.67 * b - 0.38 * c)
        flutter = torch.tanh(0.66 * c - 0.79 * fall + 0.33 * h)
        tilt = math.pi * e
        values = [
            radius,
            fall,
            flutter,
            torch.tanh(0.61 * f + 0.31 * flutter),
            tilt.sin() * 0.86,
            tilt.cos() * 0.86,
            torch.tanh(0.81 * g + 0.29 * radius),
            sign * (0.63 + 0.19 * d - 0.12 * fall),
        ]
    elif name == "drowse":
        # Synthetic coordinated gesture parameters. Timing relationships
        # come from observation of a real tabby. No video is a model input.
        sleepy = torch.tanh(1.16 * a + 0.22 * d)
        lift = torch.tanh(0.75 * b - 0.61 * sleepy)
        jaw = torch.tanh(0.63 * lift + 0.73 * c)
        glance = torch.tanh(1.04 * e + 0.3 * g)
        values = [
            sleepy,
            lift,
            jaw,
            glance,
            torch.tanh(0.73 * f + 0.45 * lift),
            torch.tanh(0.57 * g + 0.59 * jaw),
            torch.tanh(0.91 * h - 0.31 * glance),
            torch.tanh(0.66 * d + 0.51 * sleepy - 0.33 * jaw),
        ]
    elif name == "bough":
        # Needles along a tapering branch. Pairs grow off the stem,
        # curve up at the tips and catch different amounts of frost.
        t = (0.5 + 0.5 * a) ** 0.82
        side = torch.sign(b)
        needle = b.abs() ** 1.38
        tip = (0.84 - 0.64 * t) * needle
        length = 2 * t - 1 + tip * 0.19
        spread = side * tip * 0.951 + 0.067 * f
        sag = (
            -0.48 * t
            - 0.24 * (t * math.pi).sin()
            + 0.24 * needle
            + 0.205 * c
            + 0.12 * t**5
        )
        frost = torch.tanh(0.69 * c + 0.58 * needle + 0.47 * e)
        turn = torch.tanh(0.87 * d + 0.36 * side + 0.11 * c)
        weight = torch.tanh(0.44 * e + 0.56 * g + 0.16 * f)
        curl = torch.tanh(1.65 * f + 0.55 * a + 0.36 * side)
        brightness = torch.tanh(
            0.42 * c + 0.37 * frost + 0.52 * h + 0.28 * needle - 0.26
        )
        values = [length, spread, sag, frost, turn, weight, curl, brightness]
    elif name == "filament":
        # A twisted bundle of fine strands and isolated bright beads.
        # A sample chooses cross-section, pace and hue together.
        u = a * math.pi
        winding = torch.sign(c)
        phase = u * 2.46 + 0.44 * f + 0.72 * winding
        radius = (0.48 + 0.23 * b) * (1.0 - 0.26 * g)
        x = phase.cos() * radius + 0.047 * d
        y = phase.sin() * radius + 0.071 * e
        pace = torch.tanh(0.62 * g - 0.58 * b + 0.45 * d)
        bend = torch.tanh(0.82 * e + 0.29 * torch.cos(u * 2.41) + 0.38 * d)
        tone = torch.tanh(winding * 0.69 + 0.49 * d + 0.37 * f)
        intensity = torch.tanh(0.79 * h + 0.31 * g - 0.23 * f)
        values = [x, y, a, pace, bend, tone, intensity, winding * 0.74 + 0.21 * f]
    elif name == "cadence":
        # Synthetic spectral envelopes and the associated response. Draw
        # grains of plausible movement, rather than replaying an audio clip.
        lo, mid, hi = [torch.tanh(v * 1.38 + e * 0.48) for v in (a, b, c)]
        onset = torch.tanh(d * 1.44 + (lo + hi) * 0.28)
        density = torch.tanh((lo + mid + hi) * 0.41 + 0.25 * g)
        lift = torch.tanh(0.66 * mid + 0.38 * onset + 0.41 * f)
        flare = torch.tanh(hi * 0.82 + onset * 0.53 + 0.28 * f)
        spin = sign * torch.sigmoid(0.64 + mid * 0.76 + onset * 0.91)
        breadth = torch.tanh(lo * 0.98 - 0.28 * hi + 0.35 * f)
        trail = torch.tanh(0.79 * mid - 0.43 * onset + 0.44 * g)
        tempo = torch.tanh(0.45 * lo + 0.63 * onset + 0.39 * g)
        hue = torch.tanh(0.61 * hi - 0.61 * lo + 0.59 * h)
        values = [
            lo,
            mid,
            hi,
            onset,
            density,
            lift,
            flare,
            spin,
            breadth,
            trail,
            tempo,
            hue,
        ]
    elif name == "draft":
        # Broad slow air currents or small quick eddies. Continuous signed
        # circulation is anti-correlated with the size of the moving cell.
        radius = torch.sin(1.56 * a)
        speed = torch.tanh(-0.96 * radius + 0.55 * e)
        heading = b * math.pi
        values = [
            radius,
            speed,
            c * 0.89,
            d * 0.78,
            sign * (0.67 + 0.28 * speed),
            heading.cos() * 0.82,
            heading.sin() * 0.82,
            0.32 * g - 0.57 * speed,
        ]
    elif name == "lace":
        # A physical crystal grows longer side branches when spokes have
        # more room. Wide sidearms split later and start closer to the core.
        reach = torch.tanh(a * 1.45 + b * 0.22)
        opening = torch.tanh(0.68 * b + 0.53 * reach + c * 0.39)
        fringe = torch.tanh(0.53 * c - 0.7 * reach + 0.4 * d)
        inner = torch.tanh(-0.66 * reach + 0.51 * e)
        values = [
            reach,
            opening,
            fringe,
            inner,
            0.71 * f + 0.16 * sign,
            0.48 * d + 0.4 * inner,
            0.58 * g - 0.27 * opening,
            0.68 * sign + 0.2 * a,
        ]
    elif name == "flight":
        # A smooth four-point path in 3D. Flights bow, spiral, or weave.
        # Their endpoints need not coincide. The renderer uses a live
        # network sample whenever a leader leaves a region.
        phi = a * math.pi
        tilt = b * 0.95
        sweep = sign * (1.9 + 2.3 * (c + 1.0))
        values = []
        for i in range(4):
            t = i / 3.0
            ang = phi + sweep * t
            r = 0.62 + 0.14 * d + 0.11 * torch.sin(ang * 2.0 + e)
            x = r * ang.cos()
            y = (0.62 + 0.18 * g) * ang.sin() + f * 0.136
            z = 0.72 * torch.sin(ang * 2 + tilt) * (0.62 + d * 0.29)
            values.extend(
                [x, y * tilt.cos() - z * tilt.sin(), y * tilt.sin() + z * tilt.cos()]
            )
    elif name == "kindle":
        # Paired jets, fans, halos and short showers. Tiny fragments
        # cool fastest, while a hot launch lasts longer and drifts farther.
        mode = torch.floor((a + 1.0) * 2.0).clamp(0, 3)
        mass = torch.tanh(1.36 * b + 0.42 * e)
        v = torch.tanh(-0.85 * mass + 0.44 * f)
        angle = torch.where(
            mode == 0,
            0.18 * g + sign * 0.65,
            torch.where(
                mode == 1,
                1.35 * c,
                torch.where(mode == 2, c * math.pi, 0.35 * c + sign * 2.24),
            ),
        )
        length = 0.723 + 0.24 * v
        values = [
            angle.sin() * length,
            angle.cos() * length,
            0.62 * d,
            mass,
            v,
            0.54 * mass + 0.28 * g,
            0.68 * sign + 0.24 * e,
            mode * 0.6 - 0.9,
        ]
    else:
        raise ValueError(name)
    cloud = torch.stack(values, dim=1)
    return cloud + 0.018 * torch.randn(cloud.shape, generator=rng)


def network(ni, no, seed, width=H):
    return init.deterministic_orthogonal_(
        nn.Sequential(
            nn.Linear(ni, width),
            nn.LeakyReLU(0.2),
            nn.Linear(width, width),
            nn.LeakyReLU(0.2),
            nn.Linear(width, no),
        ),
        seed=seed,
    )


def reference(name, seed):
    rng = torch.Generator().manual_seed(seed)
    dim = OUTPUTS[name]
    basis = torch.nn.functional.normalize(torch.randn(dim, 80, generator=rng), dim=0)
    basis = torch.cat([basis, torch.eye(dim)], dim=1)
    x = target(name, N * 8, rng)
    real = (x @ basis).sort(0).values.reshape(N, 8, -1)

    def score(points):
        sorted_fake = (points @ basis).sort(0).values
        return (sorted_fake[:, None, :] - real).abs().mean().item()

    return score


# Follow-up experiments on thin distributions. The coefficient is applied
# to the two density inputs of D. No coefficient touches the exported G.
DENSITY_SCALE = {"slender": 0.025, "filament": 0.06, "curves": 0.28, "accord": 0.17}
# The exponential race used in the player. Other directors sharpen
# their response as energy increases. The audit uses this same table.
FIXED = {
    "setlist": 0.225,
    "overture": 0.276,
    "vantage": 0.276,
    "verse": 0.276,
    "carillon": 0.276,
    "mischief": 0.85,
}


def intensity(cue):
    return ((cue[..., :1] + 0.623) / (0.43 + 0.623)).clamp(0, 1)


def temperature(cue, name=None):
    k = intensity(cue)
    return FIXED.get(name, 0.31 + (0.156 - 0.31) * k.square() * (3 - 2 * k))


def neighbours(cloud, distance, eye):
    """Leave the anchor out, including when layers replay a stack of probes."""
    if cloud.shape[1] == 1:
        return cloud, torch.zeros_like(cloud)
    weights = torch.softmax(-distance - 10000 * eye, -1)
    center = weights @ cloud
    variance = weights @ cloud.square() - center.square()
    return center, (variance.clamp_min(0) + 1e-6).sqrt()


def response_change(cues, poses, eye, name):
    """Change the request without changing its level, style bank or temperature."""
    # Shift tone in isolation, then accent and rise together. These are
    # two counterfactual questions about the *same* 63 neighbouring rows.
    offsets = cues.new_tensor([[0, 0.32, 0, 0], [0, 0, 0.30, 0.21]])
    queries = cues[:, :, None, :] + torch.cat((offsets, -offsets), 0)
    probes = queries.clamp(-1, 1) - cues[:, :, None, :]
    # Distance to each candidate row up to a query-only constant.
    # Form it with a product so the probe stack stays small.
    base = (cues[:, :, None] - cues[:, None]).square().sum(-1, keepdim=False)
    delta = probes.flatten(1, 2) @ cues.transpose(1, 2)
    logits = (
        2 * delta.view(*probes.shape[:3], -1) - base[:, :, None, :]
    ) / temperature(cues[:, :, None, :], name)
    weights = torch.softmax(logits - 10000 * eye[:, None, :], -1)
    change = (weights[:, :, :2] - weights[:, :, 2:]).flatten(1, 2) @ poses
    return change.reshape(-1, 16)


def sensitivity(cues, poses, eye, name):
    """How does the expected pose change as the four musical controls move?

    Each row asks the other rows to play its cue. The derivative of the
    softmax-weighted mean is the covariance of pose and logit derivative.
    The first control also changes the listener's temperature. Evaluate
    the 4 by 8 Jacobian in one pass for each real or generated group.
    """
    offset = cues[:, None] - cues[:, :, None]
    distance = offset.square().sum(-1)
    t = temperature(cues, name)
    weights = torch.softmax(-distance / t - 10000 * eye, -1)
    deriv = 2 * offset / (t if name in FIXED else t.unsqueeze(-1))
    if name not in FIXED:
        k = intensity(cues)
        slope = (0.156 - 0.31) * 6 * k * (1 - k) / (0.43 + 0.623)
        level = deriv[..., 0] + distance * slope / t.square()
        deriv = torch.cat((level.unsqueeze(-1), deriv[..., 1:]), -1)
    rows = weights.unsqueeze(-1) * deriv
    joint = rows.transpose(-1, -2) @ poses.unsqueeze(1)
    means = rows.sum(-2).unsqueeze(-1) * (weights @ poses).unsqueeze(-2)
    return (0.25 * (joint - means)).reshape(-1, 32)


def phrase_pairs():
    """Two contrasting moments for each control, all from training music."""
    codes = radio.phrases()
    degree = max(1, len(codes) // 10)
    order = codes.argsort(dim=0, stable=True)
    ends = torch.stack((order[:degree], order[-degree:])).transpose(1, 2)
    sections = codes[ends]
    # Pick an actual reading with its original combination of controls.
    # Ties are resolved by the frame order of the frozen phrase table.
    error = (sections - sections.mean(2, keepdim=True)).square().sum(-1)
    indices = error.argmin(-1)[..., None, None].expand(-1, -1, 1, 4)
    return sections.gather(2, indices).squeeze(2)


def phrasing(cues, poses, eye, name, questions):
    """Would this group of poses answer the same change in a recorded score?"""
    if poses.shape[1] < 3:
        return poses.new_zeros((poses.shape[0] * poses.shape[1], 32))
    q = questions.view(8, 4)
    distance = (q[:, None] - cues[:, None]).square().sum(-1)
    logit = -distance / temperature(q, name)
    # Ask both populations the same eight questions, but never compare
    # a generated sample directly to an example. Drop each candidate in
    # turn, even when it would have taken nearly all the probability.
    weights = torch.softmax(logit[:, :, None] - 10000 * eye, -1)
    low, high = (weights @ poses[:, None]).chunk(2, 1)
    return (high - low).transpose(1, 2).reshape(-1, 32)


def voicing(cues, poses, eye, name):
    """Compare two *different* responses to the same musical request.

    A director is a joint cloud, with a different cue in every row. At
    each cue, replay the player's lottery on the other rows. Use the
    chance of drawing each pair to measure variation under that cue.
    Only D sees these features. The two populations never mix.
    """
    if poses.shape[1] < 3:
        return poses.new_zeros((poses.shape[0] * poses.shape[1], 32))
    dist = (cues[:, :, None] - cues[:, None]).square().sum(-1)
    weights = torch.softmax(-dist / temperature(cues, name) - 10000 * eye, -1)
    center = weights @ poses
    i, j = torch.triu_indices(8, 8, 1, device=poses.device)
    cov = (
        weights @ (poses[:, :, i] * poses[:, :, j]) - center[:, :, i] * center[:, :, j]
    )
    power = (weights @ poses.square() - center.square()).clamp_min(0)
    tilt = 2 * cov / (0.01 + 0.5 * (power[:, :, i] + power[:, :, j])).sqrt()

    # For W_i and pair cost K, evaluate W_i K W_i^T without forming
    # a cube of triples. A self-pair must count neither as crowding
    # nor as support for the denominator, even on a very loud chord.
    delta = (poses[:, :, None] - poses[:, None]).square().mean(-1)
    widths = poses.new_tensor([0.075, 0.15, 0.3, 0.6])
    kernel = torch.exp(-delta[:, None] / widths[None, :, None, None].square())
    w = weights[:, None]
    apart = w @ (1 - eye)
    mass = (apart * w).sum(-1).clamp_min(1e-7)
    close = ((w @ (kernel * (1 - eye))) * w).sum(-1) / mass
    return torch.cat((tilt, close.transpose(1, 2)), -1).reshape(-1, 32)


# Keep D's width, the generator, initialization and batch exactly the
# same. Only the second density coordinate changes. A sixth norm gives
# the closest approach more weight than a shell of moderately near poses.
# Run the same gain on the original norm to isolate the change of shape.
PEAKS = {
    "peak": (6, 1.0),
    "peak-cross": (6, 1.0),
    "peak-scaled": (6, 1.55),
    "peak-scaled-cross": (6, 1.55),
    "gain": (2, 1.55),
    "gain-cross": (2, 1.55),
}

GROUPED = (
    *PEAKS,
    "phrasing",
    "voicing",
    "sensitivity",
    "null32",
    "answer",
    "listening",
    "silent",
    "curvature",
    "flat",
    "matched",
    "moments",
    "density",
    "neighbors",
    "cross",
    "forte",
    "octet",
    "chords",
    "arcs",
    *DENSITY_SCALE,
)


class Neighborhood(nn.Module):
    """Give D the local density surrounding each point, on both sides.

    The optimizer evaluates a stack of perturbed copies as one tensor.
    Keep each 64-row group independent so probes never see their twins.
    This is a discriminator feature. Only GANTrainer updates the generator.
    """

    def __init__(self, features="neighbors", name=None):
        super().__init__()
        if features not in GROUPED:
            raise ValueError("Unknown neighborhood features")
        self.features = features
        self.name = name
        if features == "phrasing":
            self.register_buffer("questions", phrase_pairs())

    def forward(self, points):
        count, dimensions = points.shape
        # Octet sees only seven neighbors in the same minibatch. This
        # lets a thin support retain high local density inside a mode.
        group = min(8 if self.features == "octet" else 64, count)
        if not group or count % group:
            raise ValueError("Expected one group or a stack of complete groups")
        # Factorial controls keep D's shape, parameters and initialization.
        # Mask just the tested inputs, never change G or the training set.
        if self.features in {"matched", "moments"}:
            squares = (
                0.72 * points.square()
                if self.features == "moments"
                else torch.zeros_like(points)
            )
            return torch.cat([points, squares, points.new_zeros((count, 2))], dim=1)
        cloud = points.reshape(-1, group, dimensions)
        local = (cloud[:, :, None, :] - cloud[:, None, :, :]).square().mean(-1)
        unseen = torch.eye(group, device=points.device, dtype=points.dtype)
        nearby = torch.exp(-8 * local) * (1 - unseen)
        density = nearby.sum(-1).reshape(count, 1) / (max(group - 1, 1) * 0.08)
        power, gain = PEAKS.get(self.features, (2, 1.0))
        if power == 6:
            peak = nearby.pow(6).sum(-1).add(1e-18).pow(1 / 6).reshape(count, 1)
        else:
            peak = nearby.square().sum(-1).add(1e-6).sqrt().reshape(count, 1)
        if gain != 1:
            peak = peak * gain
        squares = (
            0.72 * points.square()
            if self.features != "density"
            else torch.zeros_like(points)
        )
        if self.features in {"chords", "arcs"}:
            context = [points, squares, points.new_zeros((count, 2))]
        else:
            scale = DENSITY_SCALE.get(self.features)
            if scale is not None:
                density = scale * density
                peak = scale * peak
            context = [points, squares, density, peak]
        if self.features in {"accord", "chords"}:
            # Expose all off-diagonal products, once per pair.
            i, j = torch.triu_indices(dimensions, dimensions, 1, device=points.device)
            x = points[:, i]
            if self.features == "chords":
                x = 0.67 * x
            context.append(x * points[:, j])
        if self.features in {"curves", "arcs"}:
            # An alternative experiment on Flight. Four consecutive points
            # give three velocities and two changes in direction.
            if dimensions != 12:
                raise ValueError("Flight needs four positions in 3D")
            path = points.reshape(-1, 4, 3)
            delta = path[:, 1:] - path[:, :-1]
            speed = delta.square().sum(dim=-1)
            turns = torch.linalg.cross(delta[:, 1:], delta[:, :-1]).flatten(1)
            if self.features == "arcs":
                speed, turns = 0.57 * speed, 0.63 * turns
            context.extend(
                [
                    path.square().sum(dim=-1),
                    speed,
                    (delta[:, 1:] * delta[:, :-1]).sum(dim=-1),
                    turns,
                ]
            )
        if self.features in {
            "cross",
            "peak-cross",
            "peak-scaled-cross",
            "gain-cross",
            "forte",
            "listening",
            "silent",
            "answer",
            "sensitivity",
            "phrasing",
            "voicing",
            "null32",
        }:
            # For a director, each row is four music coordinates followed
            # by eight pose coordinates. Expose their products to D so it
            # can test which motion belongs to each musical condition.
            if dimensions != 12:
                raise ValueError(
                    "Cross features need four music and eight pose coordinates"
                )
            products = points[:, :4, None] * points[:, None, 4:]
            if self.features == "forte":
                # Strengthen the joint observations for directors with
                # weak musical association on the two validation sets.
                # The loss and the inputs to G stay the same.
                products = 2.4 * products
            context.append(products.reshape(count, 32))
        if self.features == "sensitivity":
            cues, poses = cloud.split((4, 8), -1)
            context.append(sensitivity(cues, poses, unseen, self.name))
        if self.features == "phrasing":
            cues, poses = cloud.split((4, 8), -1)
            context.append(phrasing(cues, poses, unseen, self.name, self.questions))
        if self.features == "voicing":
            cues, poses = cloud.split((4, 8), -1)
            context.append(voicing(cues, poses, unseen, self.name))
        if self.features == "null32":
            context.append(points.new_zeros((count, 32)))
        if self.features == "answer":
            cues, poses = cloud.split((4, 8), -1)
            context.append(response_change(cues, poses, unseen, self.name))
        if self.features in {"listening", "silent"}:
            # Each row plays the role of an incoming cue. Can the other
            # 63 rows supply that pose and still offer more than one
            # interpretation? D compares these residuals and conditional
            # spreads in a real batch and in a separate generated batch.
            # No targets are attached to a generated row.
            if self.features == "silent":
                context.append(points.new_zeros((count, 16)))
            else:
                cues, poses = cloud.split((4, 8), -1)
                distance = (cues[:, :, None] - cues[:, None]).square().sum(-1)
                center, spread = neighbours(
                    poses, distance / temperature(cues, self.name), unseen
                )
                context.append(
                    torch.cat((poses - center, spread), -1).reshape(count, 16)
                )
        if self.features in {"curvature", "flat"}:
            # Compare the flow of the support on two length scales.
            # Unlike density, these channels expose *which* coordinates
            # bend together and which stay nearly constant in a patch.
            if self.features == "flat":
                context.append(torch.zeros_like(points).repeat(1, 2))
            else:
                center, spread = neighbours(cloud, 8 * local, unseen)
                close, inner = neighbours(cloud, 24 * local, unseen)
                context.append(
                    torch.cat((close - center, spread - inner), -1).reshape(count, -1)
                )
        return torch.cat(context, dim=1)


def build_game(name, steps, latent, seed, features, bounded, formulation, device=None):
    """Build the same adversarial game for a fit or a device timing run."""
    dim = OUTPUTS[name]
    if latent not in (Z, 8):
        raise ValueError("Expected six or eight latent dimensions")
    recipe = get_recipe(
        formulation, z_dim=latent, num_particles=N, total_steps=steps, batch_size=64
    )
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=seed)
    if features in GROUPED:
        # Measure the discriminator width with the actual features. This
        # also checks that the control case has the expected coordinates.
        view = Neighborhood(features, name)
        width = view(torch.zeros(64, dim)).shape[1]
        critic = nn.Sequential(view, network(width, 1, seed + 1))
    elif features == "point":
        critic = network(dim, 1, seed + 1)
    else:
        raise ValueError(f"Unknown critic: {features}")
    generator = network(latent, dim, seed)
    # Include this transfer in the adversarial game from step one. PGN4
    # carries the same layer into both inference engines, without editing
    # any learned row or running a separate optimization after the game.
    if bounded:
        generator.append(nn.Tanh())
    if device is not None:
        generator.to(device)
        critic.to(device)
        prior.to(device)
    return GANTrainer(recipe, generator, critic, prior=prior, seed=seed)


def fit(
    name,
    steps,
    out,
    *,
    stratified=False,
    latent=Z,
    seed=0,
    features="point",
    bounded=False,
    formulation="unified_v20",
):
    release = release_for(formulation)
    dim = OUTPUTS[name]
    torch.manual_seed(seed)
    rng = torch.Generator().manual_seed(601)
    trainer = build_game(name, steps, latent, seed, features, bounded, formulation)
    valid = reference(name, 923)
    z0 = trainer.prior.z.detach().clone()
    initial = trainer.G(z0).detach()
    best = math.inf
    history = []
    closest = math.inf
    for step in range(1, steps + 1):
        trainer.step(target(name, 64, rng, stratified=stratified))
        if step % 100 and step != steps:
            continue
        with torch.no_grad():
            points = trainer.G(trainer.prior.z)
            score = valid(points)
            history.append([step, round(score, 6)])
            # Reject errant latent rows even if the average fit is good.
            extents = points.abs().amax(dim=1)
            peak = extents.max().item()
            closest = min(closest, peak)
            if score < best and peak <= 1.6:
                best, selected = score, step
                fitted = points.clone()
                tensors = [
                    v.detach().clone()
                    for v in (trainer.prior.z, *trainer.G.parameters())
                ]
            if step % 400 == 0 or step == steps:
                print(
                    name,
                    step,
                    round(score, 6),
                    "max",
                    round(peak, 4),
                    "rows over 1.6",
                    int((extents > 1.6).sum()),
                    "closest",
                    round(closest, 4),
                    flush=True,
                )
    if not math.isfinite(best):
        raise ValueError(
            f"No bounded fit. Smallest maximum amplitude was {closest:.5f}"
        )
    holdout = reference(name, 1907)
    metrics = [round(holdout(p), 7) for p in [initial, fitted]]
    print(name, "selected", selected, "holdout W1", metrics, flush=True)
    if not torch.isfinite(fitted).all() or metrics[1] >= metrics[0] * 0.7:
        raise RuntimeError(f"{name} failed to generalize")
    data = struct.pack("<4sHHHH", b"PGN4" if bounded else b"PGN2", H, N, latent, dim)
    data += b"".join(v.numpy().astype("<f4").tobytes() for v in tensors)
    refs = {i: fitted[i].tolist() for i in (0, 17, 258, 1014, 1535)}
    meta = {
        "name": name,
        "particlegan": release,
        "recipe": formulation,
        "count": N,
        "z_dim": latent,
        "out_dim": dim,
        "hidden": H,
        "torch": torch.__version__,
        "numpy": np.__version__,
        "steps": steps,
        "batch": 64,
        "selected": selected,
        "gan_prior_shift": (tensors[0] - z0).abs().mean().item(),
        "holdout_w1": metrics,
        "reference": refs,
        "sha256": hashlib.sha256(data).hexdigest(),
        "validation": history,
    }
    if bounded:
        meta["activation"] = "tanh"
    if features != "point":
        meta["critic"] = features
    if seed:
        meta["seed"] = seed
    if stratified:
        meta["sampling"] = "latin-hypercube"
    out.mkdir(exist_ok=True, parents=True)
    (out / (name + ".pgn")).write_bytes(data)
    (out / (name + ".json")).write_text(json.dumps(meta, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--names", nargs="+", choices=OUTPUTS, default=list(OUTPUTS))
    parser.add_argument("--steps", type=int, default=3200)
    parser.add_argument(
        "--bounded",
        action="store_true",
        help="Use a tanh output layer in training and deployment.",
    )
    parser.add_argument(
        "--features",
        choices=("point", *GROUPED),
        default="point",
        help="Extra discriminator inputs. Matched, moments and density are ablations.",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=0,
        help="Initialize G, D and the prior. Validation and test examples stay fixed.",
    )
    parser.add_argument("--latent", type=int, choices=[Z, 8], default=Z)
    parser.add_argument("--out", type=Path, default=Path("models"))
    parser.add_argument(
        "--stratified",
        action="store_true",
        help="Stratify each independent input to the training examples",
    )
    parser.add_argument("--recipe", choices=RECIPES, default="unified_v20")
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    for k in args.names:
        fit(
            k,
            args.steps,
            args.out,
            stratified=args.stratified,
            latent=args.latent,
            seed=args.seed,
            features=args.features,
            bounded=args.bounded,
            formulation=args.recipe,
        )

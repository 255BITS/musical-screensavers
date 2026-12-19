"""Adversarial training for scene transitions and musical body motion.

One learned row follows an entire path. The temporal critic can compare
two frames of each path, as well as several paths for the same cue.
"""

import argparse
import hashlib
import json
import math
import struct
from functools import cache
from pathlib import Path

import inertia
import lightwriting
import numpy as np
import relay
import settling
import torch
from dynamics import H, network
from particlegan import get_recipe, init, serial_autograd
from response import BATCH, CHANNELS, FEATURES, ROUTE_CRITICS, VIEWS, TwoInputs, game
from torch.nn.functional import cosine_similarity, normalize
from train import RECIPES, release_for

PATHS = (
    "wave",
    "spiral",
    "honeycomb",
    "fireflies",
    "wormhole",
    "ribbons",
    "ink",
    "folds",
    "lotus",
    "droplets",
    "weave",
    "comet",
)
NAMES = ("segue", "legato", "undertow", "pace", "relay", *PATHS)
PARTICLES = 384
SCENES = Path(__file__).resolve().parents[1] / "src/transitions/scenes.json"

# Profiles of motion, one per spatial instrument. Values specify how
# gestures change with travel. These are example distributions for D.
#               rise  bend  rotation  width  curl  refraction  edge  color
SHAPES = {
    "wave": (0.24, 0.87, -0.19, 0.22, 0.60, 0.53, 0.47, -0.28),
    "spiral": (-0.33, -0.23, 0.86, 0.17, 0.69, -0.25, 0.36, 0.39),
    "honeycomb": (0.51, -0.31, 0.18, -0.52, -0.32, 0.74, -0.15, 0.31),
    "fireflies": (-0.44, 0.43, 0.32, 0.85, 0.18, -0.48, 0.71, 0.57),
    "wormhole": (0.58, -0.52, 0.55, -0.29, -0.38, 0.95, 0.84, -0.52),
    "ribbons": (-0.16, 0.69, -0.65, 0.32, 0.79, -0.51, -0.24, 0.35),
    "ink": (-0.57, 0.28, 0.38, 0.63, 0.95, 0.14, -0.48, -0.47),
    "folds": (0.39, -0.49, -0.37, -0.67, 0.23, 0.81, 0.29, 0.12),
    "lotus": (-0.28, 0.75, 0.46, 0.49, -0.59, 0.24, 0.82, 0.62),
    "droplets": (0.47, -0.13, -0.44, 0.68, 0.56, 1.07, -0.47, -0.64),
    "weave": (-0.47, 0.43, 0.13, -0.83, -0.71, -0.35, 0.27, 0.54),
    "comet": (0.71, -0.84, 0.56, -0.27, 0.96, 0.39, 0.91, -0.28),
}


@cache
def pairs(part):
    # Withhold whole ordered pairs, not just individual timesteps.
    count = len(json.loads(SCENES.read_bytes()))
    all_pairs = torch.tensor(
        [(a, b) for a in range(count) for b in range(count) if a != b]
    )
    order = torch.randperm(len(all_pairs), generator=torch.Generator().manual_seed(761))
    groups = all_pairs[order].split((count * (count - 1) - 700, 350, 350))
    return groups[{"train": 0, "valid": 1, "holdout": 2, "reef": 2}[part]]


@cache
def observations(kind, split):
    cols = {
        "contacts": 32,
        "binding": 32,
        "loads": 32,
        "grooves": 32,
        **dict.fromkeys((f"release{i}" for i in range(len(settling.MEDIA))), 32),
        "attacks": 48,
        "felt": 24,
        "antiphon": 16,
        **dict.fromkeys(("strikes0", "strikes1", "strikes2"), 10),
        "memory": 32,
        "sound": 4,
        "reveal": 24,
    }[kind]
    path = Path("build") / f"{kind}-{split}.bin"
    return torch.tensor(np.fromfile(path, dtype="<f4").reshape(-1, cols))


@cache
def cards():
    return torch.tensor(list(json.loads(SCENES.read_bytes()).values()))


def draw(name, split, rng, count):
    def sample(data):
        return data[torch.randint(len(data), (count,), generator=rng)]

    def rand(n):
        return torch.rand(count, n, generator=rng)

    if name in lightwriting.SOURCES:
        return lightwriting.draw(name, split, rng, count, sample, observations)
    if name == "pace":
        return sample(observations("reveal", split)).split([FEATURES, CHANNELS], dim=1)
    if name in ("legato", "undertow"):
        return sample(observations("memory", split)).chunk(2, dim=1)
    src, dst = sample(pairs(split)).unbind(1)
    a, b = cards()[src], cards()[dst]
    if name in ("counterpoint", "calligraphy"):
        # One spatial anchor in a still scene or a crossing, at two consecutive
        # music ticks. In each split the ordered pairs and score excerpts are disjoint.
        now, past = sample(observations("memory", split)).chunk(2, dim=1)
        anchor = 2 * rand(1) - 1
        q = torch.where(rand(1) < 0.52, 0.0, rand(1))
        earlier = (q - 0.04 * rand(1)).clamp_min(0)

        def inputs(progress, history):
            profile = torch.lerp(a[:, :6], b[:, :6], progress)
            return torch.cat(
                (profile, history[:, :8], history[:, 15:16], anchor), dim=1
            )

        return inputs(q, now), inputs(earlier, past)
    music = sample(observations("sound", split))
    if split == "train":
        # Cover unusual combinations as well as the actual scores.
        music = torch.where(rand(1) < 0.24, 2 * rand(4) - 1, music)
    if name == "relay":
        return relay.draw(src, dst, music, rng)
    if name == "segue":
        x = torch.cat((a[:, 2:], b[:, 2:], music), 1)
        return x, x
    match = torch.cat((a[:, [0, 1, 2, 4]], b[:, [0, 1, 2, 4]], music), 1)

    def cue(t):
        v = math.pi * t
        return torch.cat((match, t * 2 - 1, v.sin() * 2 - 1, v.cos(), (2 * v).sin()), 1)

    now = rand(1)
    return cue(now), cue((now - 0.035 - 0.126 * rand(1)).clamp_min(0))


@cache
def swing():
    # Coherent variations in how long to linger across eight phases.
    p = (torch.arange(8) + 0.5) * math.pi / 8
    return torch.stack(
        (
            p.cos(),
            (2 * p).cos(),
            (3 * p).cos(),
            (4 * p).cos(),
            (5 * p).cos(),
            (6 * p).cos(),
        )
    )


def target(name, x, style, reveal=None):
    """Draw a related pair of controls by reusing style at two times."""
    if name in lightwriting.SOURCES:
        return lightwriting.target(name, x, style, reveal)
    if name == "relay":
        return relay.target(x, style, reveal)
    if name == "pace":
        # A field with a lot of pixels in flight needs more screen time.
        # D sees the measured volumes and randomly phrased versions of
        # that motion. Never pass a measurement or the target to G.
        volume = reveal / reveal.sum(1, keepdim=True).clamp_min(1e-4)
        accent = (
            style * torch.tensor([0.22, 0.14, 0.12, 0.075, 0.052, 0.032])
        ) @ swing()
        accent += 0.062 * x[:, 15:16] * swing()[0]
        return ((0.28 + 5.76 * volume).log() / 1.5 + accent).clamp(-1.04, 1.0)
    a, b, c, d, e, f = style.unbind(1)
    if name == "calligraphy":
        # A stroke starts in the scenery and turns toward a letter. A single
        # draw holds across a line of type and the three illuminated symbols.
        # Learn trajectories, not the clock or the meaning of a button.
        cx, cy, size, light, warm, detail, lo, mid, hi, hit, L, M, Ht, P, attack, u = (
            x.unbind(1)
        )
        roll = torch.sin(2.1 * u + 0.53 * cy + 0.82 * b)
        rise = 0.46 * L + 0.32 * M + 0.22 * P
        air = 0.59 * hi + 0.41 * Ht
        return torch.stack(
            (
                # Reach back into the scene, lift, curl, spread.
                0.42 * cx - 0.33 * u + 0.21 * (M - L) + 0.25 * a,
                0.34 * rise - 0.31 * cy - 0.26 * detail + 0.21 * b + 0.14 * roll,
                0.40 * roll + 0.29 * (lo - mid) + 0.18 * warm + 0.29 * c,
                0.39 * size + 0.30 * air - 0.24 * light + 0.20 * d + 0.12 * a,
                # Write timing, sway, scintillation and lift of the loose fringe.
                0.39 * u - 0.21 * attack - 0.19 * roll + 0.23 * e,
                0.38 * M + 0.27 * cx + 0.23 * roll + 0.24 * f - 0.12 * b,
                0.37 * hi + 0.31 * hit + 0.24 * attack - 0.20 * light + 0.21 * d,
                0.38 * L + 0.27 * Ht + 0.22 * P - 0.22 * detail + 0.29 * f,
            ),
            1,
        ).clamp(-1, 1)
    if name == "counterpoint":
        # A bass phrase bends the whole staff. High notes break into separate
        # lights. Detailed or bright areas leave the player more breathing room.
        cx, cy, size, light, warm, detail, lo, mid, hi, hit, L, M, Ht, P, attack, u = (
            x.unbind(1)
        )
        crest = 1 - u.square()
        bend = torch.sin(2.8 * u + 0.96 * a + 0.64 * cx)
        tension = 0.45 * M + 0.35 * L + 0.20 * P
        return torch.stack(
            (
                0.46 * bend + 0.23 * tension + 0.18 * cy + 0.18 * b,
                0.42 * L + 0.24 * size + 0.21 * c + 0.14 * u * a,
                0.34 * hi + 0.24 * attack - 0.21 * detail + 0.18 * d + 0.11 * bend,
                0.37 * u + 0.21 * cx + 0.24 * (mid - M) + 0.22 * e,
                0.49 * warm + 0.24 * (L - Ht) + 0.16 * f + 0.13 * u,
                0.30 * hit + 0.22 * attack - 0.26 * light + 0.24 * d + 0.08 * f,
                0.45 * Ht
                + 0.20 * (2 * crest - 1)
                - 0.17 * detail
                + 0.23 * c * u
                + 0.13 * b,
                0.27 * lo + 0.33 * tension - 0.16 * light + 0.19 * f + 0.12 * a,
            ),
            1,
        ).clamp(-1, 1)
    if name == "undertow":
        # A crest and a delayed return current. Listen to the direction of a
        # phrase rather than treating equal levels on its two slopes alike.
        lo, mid, hi, hit, L, M, Ht, P, L0, M0, H0, P0, sub, snare, air, surge = (
            x.unbind(1)
        )
        left = 0.62 * (L - Ht) + 0.54 * sub - 0.39 * air
        front = 0.73 * (M - M0) + 0.55 * (hi - H0) + 0.28 * (P - P0)
        back = 0.68 * (L0 - L) + 0.52 * (M0 - mid) + 0.33 * (P0 - hit)
        controls = (
            0.81 * left + 0.49 * (lo - L0) + 0.22 * snare + 0.43 * a,
            0.94 * front + 0.38 * surge + 0.36 * hi + 0.45 * b,
            0.62 * (M - L) + 0.51 * snare + 0.46 * (L - L0) + 0.32 * hit + 0.47 * c,
            0.57 * (lo - L) + 0.61 * surge + 0.48 * (P - P0) + 0.25 * sub + 0.43 * d,
            0.95 * back - 0.49 * left + 0.41 * e - 0.23 * a,
            0.76 * (H0 - Ht) + 0.49 * M0 - 0.34 * L0 - 0.39 * front + 0.55 * f,
            0.78 * (L0 - H0) + 0.56 * air - 0.48 * snare + 0.39 * a + 0.43 * c,
            0.54 * (P0 - P) + 0.57 * (L0 - M) + 0.43 * Ht + 0.39 * b - 0.35 * d,
        )
    elif name == "legato":
        # Direct transients belong to the lights. Body motion follows the
        # weight behind them and the contrast to the preceding phrase.
        lo, mid, hi, hit, L, M, Ht, P, L0, M0, H0, P0, sub, snare, air, surge = (
            x.unbind(1)
        )
        controls = (
            0.34 * lo + 0.84 * L + 0.28 * (L - L0) + 0.17 * surge + 0.29 * a + 0.18,
            0.28 * mid + 0.91 * M + 0.31 * (M - M0) + 0.34 * snare + 0.36 * b,
            0.31 * hi + 0.83 * Ht + 0.27 * (Ht - H0) + 0.34 * air + 0.34 * c + 0.08,
            0.32 * hit + 0.77 * P + 0.38 * (P - P0) + 0.43 * surge + 0.38 * d + 0.24,
            0.73 * (L - Ht) + 0.44 * (lo - hi) + 0.31 * (L0 - H0) + 0.55 * e,
            0.86 * snare
            + 0.68 * sub
            + 0.53 * L
            + 0.47 * (M - M0)
            + 0.43 * f
            - 0.24 * b,
            0.93 * air
            + 0.49 * (Ht - M)
            + 0.31 * surge
            + 0.31 * P
            + 0.52 * b
            - 0.21 * d,
            0.63 * (M - P) + 0.51 * (L0 - L) + 0.38 * (H0 - Ht) + 0.54 * a + 0.28 * c,
        )
    elif name == "segue":
        # The router likes related subject matter and contrasting palettes.
        # No pair has an assigned transition.
        (
            r,
            l,
            w,
            q,
            radial,
            fluid,
            R,
            L,
            W,
            Q,
            radial2,
            fluid2,
            energy,
            tone,
            hit,
            rise,
        ) = x.unbind(1)
        arc = 0.42 * radial + 0.58 * radial2
        flow = 0.46 * fluid + 0.54 * fluid2
        detail = 0.57 * Q + 0.43 * q
        hot = 0.35 * W + 0.27 * w
        controls = (
            0.58 * flow
            - 0.51 * arc
            - 0.48 * tone
            - 0.36 * hot
            + 0.36 * rise
            + 0.33 * r
            + 0.82 * a,
            0.73 * arc + 0.31 * rise + 0.35 * W - 0.31 * r - 0.33 * tone + 0.84 * b,
            -0.65 * flow
            + 0.59 * detail
            + 0.45 * hit
            + 0.24 * R
            + 0.32 * tone
            + 0.93 * c,
            0.34 * flow
            - 0.38 * (l + L)
            - 0.47 * energy
            + 0.42 * tone
            + 0.36 * hot
            + 0.94 * d,
            0.56 * arc
            - 0.44 * (r + R)
            - 0.37 * tone
            + 0.32 * energy
            + 0.43 * (L - l)
            + 0.87 * e,
            -0.33 * arc
            + 0.46 * detail
            + 0.47 * tone
            + 0.27 * rise
            + 0.34 * (w - W)
            + 0.91 * f,
            0.68 * flow
            + 0.39 * R
            - 0.49 * detail
            - 0.43 * hit
            + 0.35 * (W - w)
            - 0.46 * a
            - 0.55 * e
            + 0.48 * b,
            -0.61 * flow
            - 0.39 * arc
            + 0.32 * energy
            + 0.26 * hit
            + 0.34 * hot
            - 0.52 * b
            - 0.51 * f
            + 0.5 * d,
            # Bloom, refraction, loom and comet tail. Keep all twelve
            # votes in the same game, on the same scale and one latent.
            0.63 * arc
            + 0.41 * flow
            + 0.31 * detail
            + 0.28 * hot
            - 0.38 * hit
            + 0.33 * rise
            + 0.58 * c
            - 0.59 * d
            + 0.42 * e,
            0.69 * flow
            - 0.43 * hot
            + 0.45 * tone
            - 0.32 * rise
            - 0.24 * detail
            + 0.19 * (l - L)
            + 0.59 * b
            + 0.51 * e
            - 0.56 * f,
            -0.64 * arc
            - 0.48 * flow
            + 0.43 * detail
            + 0.33 * (W - w)
            - 0.38 * energy
            + 0.28 * hit
            - 0.52 * a
            + 0.61 * d
            + 0.45 * f,
            0.57 * energy
            + 0.46 * hit
            + 0.45 * rise
            - 0.31 * (l + L)
            + 0.21 * arc
            - 0.35 * R
            + 0.56 * a
            - 0.56 * c
            - 0.53 * d,
        )
    else:
        u, v, r, w, U, V, R, W, energy, tone, hit, rise, t, arch, cosine, tide = (
            x.unbind(1)
        )
        acceleration, bend, spin, breadth, curl, glass, dust, heat = SHAPES[name]
        dx = U - u
        dy = V - v
        # Rate is integrated, so even an emphatic downbeat cannot send
        # the aperture backwards. Remaining outputs describe the moving
        # focus, twist, breadth, lateral current, refraction and rim.
        controls = (
            0.32 * energy
            + 0.23 * hit
            + 0.24 * rise
            + 0.44 * arch
            + 0.49 * acceleration * t
            + (0.29 * a + 0.13 * dx) * cosine
            + 0.29 * b * tide
            + 0.18 * c,
            0.74 * (u + U)
            + 0.78 * t * dx
            + 0.43 * bend * arch
            + 0.26 * dy * tide
            + 0.33 * rise
            + 0.44 * d
            + 0.31 * c * tide,
            0.68 * (v + V)
            + 0.75 * t * dy
            - 0.29 * dx * tide
            - 0.35 * bend * cosine
            + 0.34 * tone
            + 0.47 * e
            + 0.24 * a * arch,
            0.34 * (r - R)
            + 0.51 * spin * (t + 0.49 * arch)
            + 0.27 * rise
            - 0.33 * tone
            + 0.74 * f
            + 0.22 * d * tide,
            0.29 * (r + R)
            - 0.28 * hit
            + 0.51 * breadth
            - 0.38 * arch
            + 0.32 * d
            - 0.28 * a * t
            + 0.21 * b,
            0.49 * curl
            + 0.28 * energy
            + 0.24 * (v - V)
            + 0.46 * tide
            + 0.32 * arch
            + 0.54 * b
            + 0.24 * e * cosine,
            0.47 * glass
            + 0.38 * hit
            + 0.38 * rise
            + 0.23 * abs(w - W)
            + 0.41 * arch
            + 0.42 * c
            - 0.21 * f,
            0.32 * heat
            + 0.34 * dust * arch
            + 0.42 * tone
            + 0.52 * (w + W)
            + 0.46 * t * (W - w)
            + 0.25 * tide
            + 0.46 * a
            - 0.22 * d,
        )
    return torch.stack(controls, 1).tanh()


class Probe:
    def __init__(self, name, split, scale=1.0):
        count = PARTICLES * 4
        rng = torch.Generator().manual_seed(
            {
                "valid": 691,
                "holdout": 1391,
                "reef": 2911,
                "afterimages": 4013,
                "lightwriting": 6101,
                "gravity": 7703,
            }[split]
        )
        self.x, aux = draw(name, split, rng, count)
        self.past = self.x if name in ("pace", "relay", *lightwriting.STILLS) else aux
        style = torch.rand(count, 6, generator=rng) * 2 - 1
        y = target(name, self.x, style, aux)
        other = target(name, self.x, torch.rand(count, 6, generator=rng) * 2 - 1, aux)
        self.variation = (y - other).abs().mean(0)
        self.center = target(name, self.x, torch.zeros_like(style), aux)
        self.delta = y - target(name, self.past, style, aux)
        # Scale only the conditioning coordinates presented to G and D.
        # The sampled target, timing differences and all metrics retain
        # their original units across trials.
        if scale != 1:
            self.x = self.x * scale
            self.past = self.past * scale
        channels = y.size(1)
        directions = normalize(torch.randn(channels, 64, generator=rng), dim=0)
        self.basis = torch.cat((torch.eye(channels), directions), dim=1)
        self.q = (y @ self.basis).sort(0).values

    @torch.no_grad()
    def check(self, net, prior):
        rows = prior.repeat(4, 1)
        pred = net(torch.cat((rows, self.x), 1))
        w1 = ((pred @ self.basis).sort(0).values - self.q).abs().mean()
        samples = [
            net(torch.cat((rows.roll(j * 71, 0), self.x), 1)) for j in range(1, 8)
        ]
        diff = (pred - samples[0]).abs().mean(0)
        ratio = diff / self.variation
        delta = pred - net(torch.cat((rows, self.past), 1))
        center = torch.stack([pred, *samples]).mean(0)
        center_error = (center - self.center).abs().mean()

        def corr(y):
            return cosine_similarity(
                y - y.mean(0), self.center - self.center.mean(0), dim=0
            ).mean()

        rate = self.delta.abs().mean()
        velocity_error = (delta - self.delta).abs().mean() / rate.clamp_min(1e-5)
        result = {
            "w1": w1,
            "aligned": corr(pred),
            "center_alignment": corr(center),
            "shuffled": corr(pred.roll(113, 0)),
            "variation": diff.sum() / self.variation.sum(),
            "spread_error": (ratio - 1).abs().mean(),
            "center_error": center_error,
            "velocity_error": velocity_error,
            "speed_ratio": delta.abs().mean() / rate.clamp_min(1e-5),
            "peak": pred.abs().max(),
        }
        return {k: round(v.item(), 7) for k, v in result.items()}


def rank(values):
    return round(
        values["w1"]
        + 0.11 * values["spread_error"]
        + 0.47 * values["center_error"]
        + 0.085 * values["velocity_error"],
        7,
    )


def velocity_scale(name):
    # One scale for each channel of D's velocity and velocity spread.
    # Estimate it only from training pairs with an isolated random stream.
    # When a letter glides sideways, the large rotation component must
    # not drown out small erroneous jumps along the quiet axis.
    rng = torch.Generator().manual_seed(1709)
    now, before = draw(name, "train", rng, 6144)
    style = torch.rand(len(now), 6, generator=rng) * 2 - 1
    rate = (target(name, now, style) - target(name, before, style)).abs().mean(0)
    return (rate.mean() / rate.clamp_min(1e-5)).sqrt().clamp(0.72, 3.4)


def packed(weights, width, latent, channels):
    header = struct.pack("<4sHHHH", b"PGN3", width, PARTICLES, latent, channels)
    return header + b"".join(
        v.detach().numpy().astype("<f4").tobytes() for v in weights
    )


def train(
    name,
    steps,
    out,
    latent,
    pack,
    temporal,
    seed,
    scale=1.0,
    phase_critic=False,
    balance_rate=False,
    formulation="unified_v20",
    interface="joint",
    curve_at=(),
    critic_view=None,
    coupling=False,
    style_critic=None,
    board_critic=None,
    route_blend=False,
    path_pairs=False,
):
    if path_pairs and (name not in lightwriting.TRAILS or not temporal):
        raise ValueError("Path pairs require a timed lettering trail")
    if name != "segue" and (
        style_critic in ("preference", "runoff", "order") or route_blend
    ):
        raise ValueError("Only Segue ranks transitions")
    if board_critic is not None and (
        name != "soundboard"
        or board_critic not in lightwriting.BOARD_CRITICS
        or temporal
        or pack < 4
    ):
        raise ValueError("Board pairs require four or more hands on a still soundboard")
    if any(n < 100 or n % 100 or n > steps for n in curve_at):
        raise ValueError(
            "Curve budgets must be positive validation steps within the run"
        )
    if critic_view is not None and name not in {
        "route": PATHS,
        "flight": lightwriting.TRAILS,
        "blank-flight": lightwriting.TRAILS,
        "contrast": ("legato", "undertow", "rubato", "stylus"),
        "articulation": ("hammer",),
        "oscillator": ("drumhead", "bowed", "brushwire"),
        "tension": ("tremolo",),
        "front": ("soundboard",) if board_critic else (),
        "control": (name,),
        "keys": ("felt",),
        "blank-keys": ("felt",),
    }.get(critic_view, ()):
        raise ValueError(f"Wrong cue type for {name}: {critic_view}")
    release = release_for(formulation)
    if balance_rate and (
        name not in (*inertia.SOURCES, *settling.SOURCES) or temporal <= 0
    ):
        raise ValueError("Velocity balance requires a timed body or wake")
    if phase_critic and (
        name not in (*inertia.SOURCES, *settling.SOURCES) or temporal <= 0
    ):
        raise ValueError("Phase critic requires a timed body or wake")
    if scale != 1 and (name not in lightwriting.SOURCES or not 0 < scale <= 1):
        raise ValueError(
            "Condition scaling requires a lettering model and a scale in (0, 1]"
        )
    torch.manual_seed(seed)
    rng = torch.Generator().manual_seed(601)
    recipe = get_recipe(
        formulation,
        z_dim=latent,
        num_particles=PARTICLES,
        total_steps=steps,
        batch_size=BATCH,
    )
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=seed)
    channels = len(PATHS) if name == "segue" else CHANNELS
    width = 32 if name in ("counterpoint", "calligraphy", *lightwriting.SOURCES) else H
    net = network(latent + FEATURES, channels, seed, width)
    if interface in ("generator", "both"):
        net = TwoInputs(*net)
    if name in ("segue", "pace", "relay", *lightwriting.STILLS) and temporal:
        raise ValueError(f"{name} has no time coordinate")
    # The critic can compare the same hand on two adjacent cells.
    # D receives spatial differences where a timed model uses velocity.
    # G still sees one point at a time, with the same 16 inputs as before.
    paired = 3.2 if board_critic else temporal
    directions = (
        torch.Generator().manual_seed(607) if board_critic or path_pairs else None
    )
    update = game(
        recipe,
        net,
        prior,
        pack,
        False,
        temporal=paired,
        channels=channels,
        phase_scale=scale if phase_critic else None,
        velocity_scale=velocity_scale(name) if balance_rate else None,
        interface=interface,
        view=critic_view,
        coupling=coupling,
        style_critic=style_critic,
        condition_scale=scale,
        route_blend=route_blend,
    )
    valid = Probe(name, "valid", scale)
    z0 = prior.z.detach().clone()
    history = []
    best = math.inf
    weights = None
    for step in range(1, steps + 1):
        if board_critic:
            x, measured = lightwriting.board_pair(rng, directions, BATCH, board_critic)
        else:
            now, before = draw(name, "train", rng, BATCH)
            if path_pairs:
                now, before = lightwriting.trail_pair(now, before, directions)
            x = torch.cat((now, before)) if temporal else now
            measured = (
                before if name in ("pace", "relay", *lightwriting.STILLS) else None
            )
        style = torch.rand(pack, BATCH, 6, generator=rng) * 2 - 1
        y = target(
            name,
            x.repeat(pack, 1),
            style.repeat(1, 2 if paired else 1, 1).reshape(-1, 6),
            measured.repeat(pack, 1) if measured is not None else None,
        )
        with serial_autograd():
            update(step - 1, x if scale == 1 else x * scale, y)
        if step % 100 and step != steps:
            continue
        metrics = valid.check(net, prior.z)
        score = rank(metrics)
        if not math.isfinite(score):
            raise ValueError("Non-finite validation score")
        history.append([step, score])
        if score < best and metrics["peak"] < 2.35:
            best = score
            selected = step
            weights = [p.detach().clone() for p in (prior.z, *net.parameters())]
        if step in curve_at:
            # Archive both the validation choice and the last iterate. This
            # only copies bytes. No holdout evaluation or extra random draws
            # touch training or the choice of any checkpoint.
            for view, params, pick in (
                ("best", weights, selected),
                ("last", (prior.z, *net.parameters()), step),
            ):
                path = out / "curve" / str(step) / view
                path.mkdir(parents=True, exist_ok=True)
                data = packed(params, width, latent, channels)
                record = {
                    "name": name,
                    "recipe": formulation,
                    "particlegan": release,
                    "interface": interface,
                    "phase_critic": phase_critic,
                    "critic_view": critic_view,
                    "coupling": coupling,
                    **({"route_blend": True} if route_blend else {}),
                    **({"path_pairs": True} if path_pairs else {}),
                    **({"style_critic": style_critic} if style_critic else {}),
                    **({"board_critic": board_critic} if board_critic else {}),
                    "seed": seed,
                    "count": PARTICLES,
                    "hidden": width,
                    "z_dim": latent,
                    "condition_dim": FEATURES,
                    "condition_scale": scale,
                    "out_dim": channels,
                    "pack": pack,
                    "temporal": temporal,
                    "steps": steps,
                    "budget": step,
                    "selected": pick,
                    "validation": history,
                    "sha256": hashlib.sha256(data).hexdigest(),
                }
                (path / f"{name}.pgn").write_bytes(data)
                (path / f"{name}.json").write_text(json.dumps(record) + "\n")
        if not step % 500 or step == steps:
            print(name, step, score, best, flush=True)
    if weights is None:
        raise ValueError("No eligible checkpoint")
    test = Probe(name, "holdout", scale)
    net = network(latent + FEATURES, channels, seed, width)
    initial = test.check(net, z0)
    with torch.no_grad():
        for p, q in zip(net.parameters(), weights[1:], strict=True):
            p.copy_(q)
        fitted = test.check(net, weights[0])
        assert rank(valid.check(net, weights[0])) == best
        row = test.x[70]
        points = net(torch.cat((weights[0], row.expand(PARTICLES, -1)), 1))
    data = packed(weights, width, latent, channels)
    meta = {
        "name": name,
        "recipe": formulation,
        **({"interface": interface} if interface != "joint" else {}),
        "particlegan": release,
        "count": PARTICLES,
        "seed": seed,
        "z_dim": latent,
        "hidden": width,
        "condition_dim": FEATURES,
        **({"condition_scale": scale} if name in lightwriting.SOURCES else {}),
        "out_dim": channels,
        "pack": pack,
        "temporal": temporal,
        **({"phase_critic": True} if phase_critic else {}),
        **({"critic_view": critic_view} if critic_view else {}),
        **({"coupling": True} if coupling else {}),
        **({"route_blend": True} if route_blend else {}),
        **({"path_pairs": True} if path_pairs else {}),
        **({"style_critic": style_critic} if style_critic else {}),
        **({"board_critic": board_critic} if board_critic else {}),
        **({"balance_rate": True} if balance_rate else {}),
        "steps": steps,
        "batch": BATCH,
        "selected": selected,
        "torch": torch.__version__,
        "numpy": np.__version__,
        "gan_prior_shift": (weights[0] - z0).abs().mean().item(),
        "holdout_w1": [initial["w1"], fitted["w1"]],
        "validation": history,
        "sampling": {
            "legato": "score-history",
            "undertow": "score-history",
            "pace": "rendered-coverage",
            "relay": "rendered-light",
            "counterpoint": "scene-music-anchors",
            "calligraphy": "scene-music-anchors",
            **lightwriting.SOURCES,
        }.get(name, "scene-pairs"),
        "holdout": fitted,
        "condition": row.tolist(),
        "reference": {i: points[i].tolist() for i in (0, 17, 79, 184, PARTICLES - 1)},
        "sha256": hashlib.sha256(data).hexdigest(),
    }
    print(name, selected, best, fitted, flush=True)
    out.mkdir(parents=True, exist_ok=True)
    (out / (name + ".pgn")).write_bytes(data)
    (out / (name + ".json")).write_text(json.dumps(meta, indent=2) + "\n")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--names",
        required=True,
        nargs="+",
        choices=(*NAMES, "counterpoint", "calligraphy", *lightwriting.SOURCES),
    )
    p.add_argument("--steps", type=int, default=5000)
    p.add_argument("--pack", type=int, choices=(1, 4, 8), default=8)
    p.add_argument("--temporal", type=float, default=0.0)
    p.add_argument("--latent", type=int, choices=(6, 8), default=6)
    p.add_argument("--scale", type=float, default=1.0)
    p.add_argument("--recipe", choices=RECIPES, default="unified_v20")
    p.add_argument(
        "--interface", choices=("joint", "generator", "critic", "both"), default="joint"
    )
    p.add_argument("--phase-critic", action="store_true")
    p.add_argument("--route-blend", action="store_true")
    p.add_argument("--path-pairs", action="store_true")
    p.add_argument("--critic-view", choices=VIEWS)
    p.add_argument("--style-critic", choices=ROUTE_CRITICS)
    p.add_argument("--board-critic", choices=lightwriting.BOARD_CRITICS)
    p.add_argument(
        "--coupling",
        action="store_true",
        help="Expose the association of style position and velocity to the critic",
    )
    p.add_argument("--balance-rate", action="store_true")
    p.add_argument(
        "--curve-at",
        type=int,
        nargs="+",
        default=(),
        help="Keep validation winners and last iterates at these budgets",
    )
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    for n in args.names:
        train(
            n,
            args.steps,
            args.out,
            args.latent,
            args.pack,
            args.temporal,
            args.seed,
            args.scale,
            args.phase_critic,
            args.balance_rate,
            args.recipe,
            args.interface,
            args.curve_at,
            args.critic_view,
            args.coupling,
            args.style_critic,
            args.board_critic,
            args.route_blend,
            args.path_pairs,
        )

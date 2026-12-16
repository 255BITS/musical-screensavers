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
from torch import nn
from train import PIN

N, Z, H = 1536, 6, 48
OUTPUTS = {"draft": 8, "lace": 8, "flight": 12, "kindle": 8, "cadence": 12, "bough": 8, "filament": 8}


def target(name, count, rng):
    a, b, c, d, e, f, g, h = torch.rand(8, count, generator=rng) * 2 - 1
    sign = torch.sign(h)
    if name == "bough":
        # Needles along a tapering branch. Pairs grow off the stem,
        # curve up at the tips and catch different amounts of frost.
        t = (0.5 + 0.5 * a) ** 0.82
        side = torch.sign(b)
        needle = b.abs() ** 1.38
        tip = (0.84 - 0.64 * t) * needle
        length = 2 * t - 1 + tip * 0.19
        spread = side * tip * 0.951 + 0.067 * f
        sag = -0.48 * t - 0.24 * (t * math.pi).sin() + 0.24 * needle + 0.205 * c + 0.12 * t**5
        frost = torch.tanh(0.69 * c + 0.58 * needle + 0.47 * e)
        turn = torch.tanh(0.87 * d + 0.36 * side + 0.11 * c)
        weight = torch.tanh(0.44 * e + 0.56 * g + 0.16 * f)
        curl = torch.tanh(1.65 * f + 0.55 * a + 0.36 * side)
        brightness = torch.tanh(0.42 * c + 0.37 * frost + 0.52 * h + 0.28 * needle - 0.26)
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
        values = [lo, mid, hi, onset, density, lift, flare, spin, breadth, trail, tempo, hue]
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
            values.extend([x, y * tilt.cos() - z * tilt.sin(), y * tilt.sin() + z * tilt.cos()])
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
                mode == 1, 1.35 * c, torch.where(mode == 2, c * math.pi, 0.35 * c + sign * 2.24)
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


def network(ni, no, seed):
    return init.deterministic_orthogonal_(
        nn.Sequential(
            nn.Linear(ni, H), nn.LeakyReLU(0.2), nn.Linear(H, H), nn.LeakyReLU(0.2), nn.Linear(H, no)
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


def fit(name, steps, out):
    dim = OUTPUTS[name]
    torch.manual_seed(0)
    rng = torch.Generator().manual_seed(601)
    recipe = get_recipe("unified_v20", z_dim=Z, num_particles=N, total_steps=steps, batch_size=64)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0)
    trainer = GANTrainer(recipe, network(Z, dim, 0), network(dim, 1, 1), prior=prior, seed=0)
    valid = reference(name, 923)
    z0 = prior.z.detach().clone()
    initial = trainer.G(z0).detach()
    best = math.inf
    history = []
    for step in range(1, steps + 1):
        trainer.step(target(name, 64, rng))
        if step % 100 and step != steps:
            continue
        with torch.no_grad():
            points = trainer.G(trainer.prior.z)
            score = valid(points)
            history.append([step, round(score, 6)])
            # Reject errant latent rows even if the average fit is good.
            if score < best and points.abs().max().item() <= 1.6:
                best, selected = score, step
                fitted = points.clone()
                tensors = [v.detach().clone() for v in (trainer.prior.z, *trainer.G.parameters())]
            if step % 400 == 0 or step == steps:
                print(name, step, round(score, 6), flush=True)
    if not math.isfinite(best):
        raise ValueError("No bounded fit")
    holdout = reference(name, 1907)
    metrics = [round(holdout(p), 7) for p in [initial, fitted]]
    print(name, "selected", selected, "holdout W1", metrics, flush=True)
    if not torch.isfinite(fitted).all() or metrics[1] >= metrics[0] * 0.7:
        raise RuntimeError(f"{name} failed to generalize")
    data = struct.pack("<4sHHHH", b"PGN2", H, N, Z, dim)
    data += b"".join(v.numpy().astype("<f4").tobytes() for v in tensors)
    refs = {i: fitted[i].tolist() for i in (0, 17, 258, 1014, 1535)}
    meta = {
        "name": name,
        "particlegan": PIN,
        "recipe": "unified_v20",
        "count": N,
        "z_dim": Z,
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
    out.mkdir(exist_ok=True, parents=True)
    (out / (name + ".pgn")).write_bytes(data)
    (out / (name + ".json")).write_text(json.dumps(meta, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--names", nargs="+", choices=OUTPUTS, default=list(OUTPUTS))
    parser.add_argument("--steps", type=int, default=3200)
    parser.add_argument("--out", type=Path, default=Path("models"))
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    for k in args.names:
        fit(k, args.steps, args.out)

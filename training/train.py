"""Train the tiny ParticleGANs that choreograph Midwinter Express.

Run from the project root. No photos, game files, or user data are inputs.
The fit uses independent random draws of lengths along the wire sculptures
and paths through the plumes. All visible points come from G(learned z).
"""

import hashlib
import itertools
import json
import math
import struct
from argparse import ArgumentParser
from pathlib import Path

import numpy as np
import torch
from particlegan import GANTrainer, get_recipe, init
from torch import nn

PIN = "03ab6ad137bbc519f9ebe3217d55690718a15888"
COUNT, HIDDEN, BATCH = 2048, 32, 64
NAMES = (
    "crystal",
    "fir",
    "star",
    "stag",
    "bauble",
    "plume",
    "ribbon",
    "sparks",
    "bell",
    "cane",
    "gift",
    "snowman",
    "gingerbread",
)


def polar(angle, radius):
    return math.sin(angle) * radius, math.cos(angle) * radius


def wire(name):
    paths = []

    def line(*points):
        paths.extend(itertools.pairwise(points))

    def arc(cx, cy, rx, ry, start=0.0, end=math.tau):
        line(*[(cx + rx * math.cos(t), cy + ry * math.sin(t)) for t in np.linspace(start, end, 48)])

    def star(x, y, r, ratio=0.44):
        line(
            *[
                (x + dx, y + dy)
                for dx, dy in (
                    polar(k * math.pi / 5, r if k % 2 == 0 else r * ratio) for k in range(11)
                )
            ]
        )

    if name == "crystal":
        for k in range(6):
            a = k * math.pi / 3
            line((0, 0), polar(a, 1))
            for sign in (-1, 1):
                for h, width in ((0.33, 0.17), (0.56, 0.265), (0.74, 0.155)):
                    x, y = polar(a, h)
                    u, v = polar(a + sign * 1.0, width)
                    line((x, y), (x + u, y + v))
                line(polar(a, 0.26), polar(a + sign * math.pi / 6, 0.35))
    elif name == "star":
        star(0, 0, 1)
        star(0, 0, 0.77)
        for k in range(5):
            a = k * math.tau / 5
            line(polar(a, 0.76), polar(a, 1))
        star(0, 0, 0.28)
    elif name == "fir":
        star(0, 0.85, 0.142)
        for d in (-1, 1):
            line(
                (0, 0.745),
                (0.31 * d, 0.3),
                (0.16 * d, 0.33),
                (0.49 * d, -0.05),
                (0.295 * d, -0.02),
                (0.66 * d, -0.42),
                (0.45 * d, -0.385),
                (0.82 * d, -0.82),
                (0.085 * d, -0.78),
                (0.085 * d, -0.98),
                (0, -0.98),
            )
        for y, r in ((0.415, 0.21), (0.071, 0.34), (-0.28, 0.5), (-0.62, 0.68)):
            line(*[(u * r, y - 0.085 * (1 - u * u) + u * 0.052) for u in np.linspace(-1, 1, 24)])
    elif name == "bauble":
        arc(0, -0.135, 0.77, 0.77)
        arc(0, 0.85, 0.112, 0.115)
        line((-0.155, 0.62), (-0.155, 0.765), (0.155, 0.765), (0.155, 0.62))
        for y in (-0.37, 0.10):
            line(*[(u * 0.73, y - 0.045 * (1 - u * u)) for u in np.linspace(-1, 1, 21)])
        line(*[(k * 0.153, -0.16 + (0.119 if k % 2 else -0.119)) for k in range(-5, 6)])
        arc(0, -0.135, 0.66, 0.66, 1.97, 2.56)
    elif name == "bell":
        arc(0, 0.789, 0.135, 0.158)
        arc(0, -0.62, 0.75, 0.108)
        arc(0, -0.725, 0.164, 0.17, math.pi, math.tau)
        for d in (-1, 1):
            line(
                (0, 0.654),
                (0.248 * d, 0.608),
                (0.385 * d, 0.482),
                (0.493 * d, 0.253),
                (0.54 * d, -0.211),
                (0.626 * d, -0.42),
                (0.75 * d, -0.62),
            )
            line((0, -0.33), (0.557 * d, -0.36))
            line(
                (0, 0.641),
                (0.379 * d, 0.94),
                (0.565 * d, 0.899),
                (0.642 * d, 0.675),
                (0.524 * d, 0.568),
                (0, 0.641),
            )
            line((0, 0.636), (0.269 * d, 0.45), (0.284 * d, 0.268))
        star(0, -0.055, 0.185)
    elif name == "gift":
        line((-0.769, 0.29), (-0.769, -0.824), (0.769, -0.824), (0.769, 0.29))
        line((-0.842, 0.264), (-0.842, 0.493), (0.842, 0.493), (0.842, 0.264), (-0.842, 0.264))
        for d in (-1, 1):
            line((0.113 * d, 0.492), (0.113 * d, -0.824))
            line(
                (0, 0.48),
                (0.256 * d, 0.878),
                (0.414 * d, 0.971),
                (0.593 * d, 0.86),
                (0.63 * d, 0.702),
                (0.48 * d, 0.586),
                (0, 0.48),
            )
            line((0, 0.477), (0.22 * d, 0.408), (0.481 * d, 0.05))
            star(0.442 * d, -0.333, 0.144)
    elif name == "cane":
        for r in (0.276, 0.545):
            arc(0.163, 0.383, r, r, -0.36, math.pi)
        line((-0.113, 0.383), (-0.113, -0.947), (-0.382, -0.947), (-0.382, 0.383))
        for k in range(6):
            y = 0.374 - k * 0.218
            line((-0.382, y), (-0.113, y - 0.139))
        for k in range(7):
            a = math.pi - k * 0.49
            line(
                (0.163 + 0.276 * math.cos(a), 0.383 + 0.276 * math.sin(a)),
                (0.163 + 0.545 * math.cos(a - 0.38), 0.383 + 0.545 * math.sin(a - 0.38)),
            )
        line((0.421, 0.288), (0.672, 0.185))
        paths = [[(x * 0.97 + y * 0.32 - 0.035, y * 0.9 - x * 0.32) for x, y in seg] for seg in paths]
    elif name == "snowman":
        arc(0, -0.418, 0.554, 0.546, 1.974, 7.464)
        arc(0, 0.329, 0.343, 0.336, 2.46, 6.99)
        line((-0.482, 0.55), (0.482, 0.55), (0.482, 0.625), (-0.482, 0.625), (-0.482, 0.55))
        line((-0.259, 0.61), (-0.265, 0.971), (0.265, 0.971), (0.259, 0.61))
        line((-0.26, 0.731), (0.26, 0.731))
        line((-0.292, 0.115), (0.309, 0.115), (0.309, 0.012), (-0.292, 0.012), (-0.292, 0.115))
        for d in (-1, 1):
            arc(0.116 * d, 0.369, 0.024, 0.024)
            line((0.508 * d, -0.233), (0.904 * d, 0.122))
            line((0.816 * d, 0.041), (0.829 * d, 0.21))
            line((0.762 * d, -0.005), (0.994 * d, 0.045))
        line((-0.014, 0.312), (0.166, 0.244), (-0.014, 0.215), (-0.014, 0.312))
        for k in range(3):
            arc(0, -0.192 - k * 0.216, 0.035, 0.035)
    elif name == "gingerbread":
        arc(0, 0.551, 0.41, 0.404, -1.091, 4.23)
        arc(0, 0.531, 0.219, 0.181, 3.82, 5.61)
        for d in (-1, 1):
            arc(0.137 * d, 0.622, 0.035, 0.035)
            line(
                (0.208 * d, 0.203),
                (0.712 * d, 0.336),
                (0.875 * d, 0.255),
                (0.922 * d, 0.085),
                (0.82 * d, -0.049),
                (0.44 * d, -0.187),
                (0.667 * d, -0.659),
                (0.617 * d, -0.861),
                (0.397 * d, -0.963),
                (0.226 * d, -0.889),
                (0, -0.58),
            )
            line(
                (0.576 * d, 0.293),
                (0.605 * d, 0.171),
                (0.544 * d, 0.103),
                (0.651 * d, 0.04),
                (0.627 * d, -0.118),
            )
            line(
                (0.56 * d, -0.468),
                (0.442 * d, -0.495),
                (0.382 * d, -0.628),
                (0.258 * d, -0.584),
                (0.134 * d, -0.744),
            )
        for k in range(2):
            arc(0, 0.035 - k * 0.251, 0.056, 0.056)
    elif name == "stag":
        # A leaping stag with branching antlers, flying scarf and split hooves.
        line(
            (-0.54, 0.14),
            (-0.68, 0.31),
            (-0.735, 0.32),
            (-0.71, 0.13),
            (-0.81, 0.045),
            (-0.79, -0.17),
            (-0.9, -0.31),
            (-0.99, -0.59),
            (-0.925, -0.59),
            (-0.79, -0.395),
            (-0.55, -0.27),
            (-0.44, -0.14),
            (-0.185, -0.21),
            (0.075, -0.18),
            (0.305, -0.045),
            (0.52, 0.155),
            (0.605, 0.06),
            (0.78, -0.11),
            (0.83, -0.065),
            (0.66, 0.115),
            (0.565, 0.30),
            (0.35, 0.23),
            (0.485, 0.47),
            (0.785, 0.455),
            (0.855, 0.555),
            (0.676, 0.60),
            (0.52, 0.735),
            (0.35, 0.716),
            (0.19, 0.765),
            (0.29, 0.617),
            (0.02, 0.326),
            (-0.20, 0.19),
            (-0.54, 0.14),
        )
        line(
            (-0.64, -0.215),
            (-0.68, -0.458),
            (-0.87, -0.794),
            (-0.8, -0.8),
            (-0.545, -0.51),
            (-0.44, -0.14),
        )
        line(
            (0.13, -0.14),
            (0.38, 0.035),
            (0.46, -0.157),
            (0.60, -0.325),
            (0.665, -0.294),
            (0.54, -0.105),
            (0.515, 0.139),
        )
        line((0.422, 0.708), (0.264, 0.934), (-0.1, 0.917), (-0.275, 1.047))
        line((0.26, 0.926), (0.193, 1.096))
        line((0.064, 0.923), (-0.015, 1.08))
        line((0.429, 0.697), (0.392, 0.975), (0.44, 1.1))
        line((0.218, 0.51), (0.431, 0.38))
        line((0.195, 0.502), (-0.077, 0.493), (-0.305, 0.567), (-0.46, 0.542))
        paths = [[(x * 0.97, (y - 0.115) * 0.97) for x, y in seg] for seg in paths]
    if not paths:
        return None
    segments = torch.tensor(paths, dtype=torch.float)
    lengths = (segments[:, 0] - segments[:, 1]).norm(dim=1)
    return segments, lengths.cumsum(0) / lengths.sum()


def sampler(name):
    path = wire(name)

    def batch(n, generator):
        def u():
            return torch.rand(n, generator=generator)

        t = u()
        jitter = torch.randn(n, 2, generator=generator)
        if path is not None:
            segments, cdf = path
            ab = segments[torch.searchsorted(cdf, u()).clamp_max(len(cdf) - 1)]
            return torch.lerp(ab[:, 0], ab[:, 1], t[:, None]) + jitter * 0.012
        side = (u() > 0.5).float() * 2 - 1
        if name == "plume":
            # A tight jet near the chimney breaking into two curling eddies.
            a = t * 6.6
            x = 0.54 * t + (0.045 + 0.225 * t) * torch.sin(a + 0.8 * side)
            y = t * 1.70 - 0.87 + 0.058 * side * torch.sin(a * 2.0)
            noise = 0.033 + 0.115 * t
        elif name == "ribbon":
            x = t * 2 - 1
            y = 0.50 * torch.sin(x * 4.4 + side * 0.37) + 0.21 * side + 0.16 * torch.sin(x * 8.0)
            noise = 0.032
        elif name == "sparks":
            x = 0.18 * torch.sin(9.1 * t + side) + (0.09 + 0.38 * t) * side
            y = t * 1.87 - 0.93
            noise = 0.065 + 0.074 * t
        else:
            raise ValueError(name)
        return torch.stack([x, y], dim=1) + jitter * torch.as_tensor(noise).reshape(-1, 1)

    return batch


def network(out, seed):
    model = nn.Sequential(
        nn.Linear(2, HIDDEN),
        nn.LeakyReLU(0.2),
        nn.Linear(HIDDEN, HIDDEN),
        nn.LeakyReLU(0.2),
        nn.Linear(HIDDEN, out),
    )
    return init.deterministic_orthogonal_(model, seed=seed)


def axes(angle):
    return torch.stack((angle.cos(), angle.sin()))


def score_fn(batch, seed, angles, repeats):
    basis = axes(angles)
    target = batch(COUNT * repeats, torch.Generator().manual_seed(seed))
    real = (target @ basis).sort(0).values.reshape(COUNT, repeats, -1)

    def distance(pts):
        pred = (pts @ basis).sort(0).values
        return (pred[:, None, :] - real).abs().mean().item()

    return distance


def snapshot(g, z):
    return [v.detach().clone() for v in (z, *g.parameters())]


def unpack(weights):
    z, *params = weights
    g = network(2, 0)
    with torch.no_grad():
        for p, v in zip(g.parameters(), params, strict=True):
            p.copy_(v)
    return g, nn.Parameter(z.clone())


def train(name, out, steps, refine):
    torch.manual_seed(0)
    batch = sampler(name)
    stream = torch.Generator().manual_seed(1729)
    valid = score_fn(batch, 2331, torch.arange(48) * math.pi / 48, 8)
    recipe = get_recipe(
        "unified_v20", total_steps=steps, z_dim=2, num_particles=COUNT, batch_size=BATCH
    )
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0)
    trainer = GANTrainer(recipe, network(2, 0), network(1, 1), prior=prior, seed=0)
    z0 = prior.z.detach().clone()
    initial_pts = trainer.G(z0).detach()
    best = math.inf
    curve = []
    for n in range(1, steps + 1):
        trainer.step(batch(BATCH, stream))
        if n % 100 and n != steps:
            continue
        with torch.no_grad():
            score = valid(trainer.G(trainer.prior.z))
            curve.append([n, round(score, 7)])
            if score < best:
                best, selected, weights = score, n, snapshot(trainer.G, trainer.prior.z)
            if n % 500 == 0 or n == steps:
                print(name, "gan", n, round(score, 6), flush=True)
    g, z = unpack(weights)
    gan_pts = g(z).detach()
    shift = (z.detach() - z0).abs().mean().item()
    if shift == 0 or best >= valid(initial_pts):
        raise ValueError(f"{name}: no successful adversarial fit")
    # Fine branches need additional coverage. Refine G and the same learned
    # particles with sliced optimal transport on fresh target draws.
    opt = torch.optim.Adam(
        [{"params": g.parameters(), "lr": 0.00034}, {"params": [z], "lr": 0.0028}],
        betas=(0.9, 0.98),
        foreach=False,
    )
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=max(1, refine))
    start = z.detach().clone()
    polish, selected_refine = [], 0
    for n in range(1, refine + 1):
        basis = axes((torch.arange(16) + torch.rand((), generator=stream)) * math.pi / 16)
        target = (batch(2 * COUNT, stream) @ basis).sort(0).values.view(COUNT, 2, -1)
        err = (g(z) @ basis).sort(0).values[:, None, :] - target
        loss = err.square().mean() + 0.047 * err.abs().mean() + 0.00028 * (z - start).square().mean()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        schedule.step()
        if n % 100 and n != refine:
            continue
        with torch.no_grad():
            score = valid(g(z))
            polish.append([n, round(score, 7)])
            if score < best:
                best, selected_refine, weights = score, n, snapshot(g, z)
    with torch.no_grad():
        gen, latent = unpack(weights)
        points = gen(latent)
        test = score_fn(batch, 9967, (torch.arange(71) + 0.5) * math.pi / 71, 24)
        holdout = [round(test(p), 7) for p in (initial_pts, gan_pts, points)]
        print(name, "independent W1", holdout, flush=True)
        if not torch.isfinite(points).all() or holdout[-1] > 0.022:
            raise ValueError(f"insufficient coverage for {name}")
        data = struct.pack("<4sHH", b"PGN1", HIDDEN, COUNT)
        data += b"".join(t.numpy().astype("<f4").tobytes() for t in weights)
        references = {i: points[i].tolist() for i in [0, 47, 911, COUNT - 1]}
    meta = {
        "name": name,
        "particlegan": PIN,
        "recipe": "unified_v20",
        "count": COUNT,
        "hidden": HIDDEN,
        "torch": torch.__version__,
        "numpy": np.__version__,
        "steps": steps,
        "batch": BATCH,
        "selected": selected,
        "gan_prior_shift": shift,
        "refine": refine,
        "selected_refine": selected_refine,
        "holdout_w1": holdout,
        "reference": references,
        "sha256": hashlib.sha256(data).hexdigest(),
        "validation": curve,
        "refinement": polish,
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / f"{name}.pgn").write_bytes(data)
    (out / f"{name}.json").write_text(json.dumps(meta, indent=2) + "\n")


if __name__ == "__main__":
    p = ArgumentParser()
    p.add_argument("--names", nargs="+", choices=NAMES, default=NAMES)
    p.add_argument("--out", type=Path, default=Path("models"))
    p.add_argument("--steps", type=int, default=2400)
    p.add_argument("--refine", type=int, default=1400)
    args = p.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    for name in args.names:
        train(name, args.out, args.steps, args.refine)

"""Playback probes for direct conditional ParticleGAN exports.

The null comparisons keep the spatial coordinates and the learned rows
fixed. Only the observed music or the measured light is permuted. None of
the controls below update parameters or choose a checkpoint.
"""

import argparse
from pathlib import Path

import inertia
import torch
from audit_crossings import check_motion, probe, validation, verify
from audition import load
from crossings import PARTICLES
from lightwriting import SOURCES, STILLS


def channels(name):
    if name in ("hairline", "glaze", "rubato", "meniscus", "gesso", "stylus"):
        return list(range(16))
    if name in inertia.PICKUPS:
        return list(range(8))
    if name == "crosslight":
        # Shuffle the measured edges only, retaining music and position.
        return list(range(10))
    if name == "lightwell":
        # Retain the proposed position and width.
        return list(range(9)) + list(range(12, 16))
    if name == "swash":
        return list(range(10, 16))
    return list(range(11, 16))


@torch.no_grad()
def responsiveness(folder, name, split):
    net, prior, record = load(folder, name, PARTICLES)
    scale = record["condition_scale"]
    p = probe(name, split, scale)
    x = p.x
    null = x.clone()
    band = channels(name)
    null[:, band] = x.roll(shifts=163, dims=0)[:, band]

    def mean(inputs):
        rows = prior.repeat(4, 1)
        return torch.stack(
            [net(torch.cat((rows.roll(j * 71, 0), inputs), 1)) for j in range(8)]
        ).mean(0)

    # Identical artist, different music. Full-precision outputs before
    # any of the renderer's range clamps or response filters.
    a, b = mean(x), mean(null)
    mae = (a - p.center).abs().mean().item()
    shuffled = (b - p.center).abs().mean().item()
    effect = (a - b).abs().mean().item()
    clipped = (a.abs() > 1).float().mean().item()
    if not mae < shuffled or effect < 0.01:
        raise ValueError(f"{name} cannot distinguish measured inputs on {split}")
    return mae, shuffled, effect, clipped


@torch.no_grad()
def diversity(folder, name):
    net, prior, record = load(folder, name, PARTICLES)
    p = probe(name, "holdout", record["condition_scale"])
    ranks, unique = [], PARTICLES
    clipped = 0
    for x in p.x[::64]:
        draw = net(torch.cat((prior, x.expand(PARTICLES, -1)), 1))
        unique = min(unique, len(draw.unique(dim=0)))
        clipped += int((draw.abs() > 1).sum())
        # Effective rank of the output covariance, per *fixed* cue. A
        # large spectrum across cues alone could hide latent collapse.
        energy = torch.linalg.svdvals(draw - draw.mean(0)).square()
        prob = energy / energy.sum().clamp_min(1e-12)
        ranks.append(float(torch.exp(-torch.special.xlogy(prob, prob).sum())))
    if unique < PARTICLES or min(ranks) < 1.5:
        raise ValueError(f"{name} needs a diversity check")
    return (
        unique,
        min(ranks),
        sum(ranks) / len(ranks),
        clipped / (len(ranks) * 8 * PARTICLES),
    )


def evaluate(folder, names, lightwriting=False):
    print(
        "name set W1 aligned null spread center_error wrong_input_error sensitivity velocity_error fixed/redrawn"
    )
    for name in names:
        sets = ["holdout", "reef"]
        if name not in STILLS:
            sets.append("afterimages")
            if lightwriting and name != "crosslight":
                sets.append("lightwriting")
        for split in sets:
            _, h = verify(folder, name, split)
            mae, shuffled, effect, _ = responsiveness(folder, name, split)
            ratio = (
                check_motion(folder, name)
                if split == "holdout" and name not in STILLS
                else None
            )
            print(
                name,
                split,
                *[
                    f"{n:.5f}"
                    for n in (
                        h["w1"],
                        h["center_alignment"],
                        h["shuffled"],
                        h["variation"],
                        mae,
                        shuffled,
                        effect,
                    )
                ],
                "-" if name in STILLS else f"{h['velocity_error']:.5f}",
                "-" if ratio is None else f"{ratio:.5f}",
            )
    print("name min_unique min_rank mean_rank outside_unit_range")
    for name in names:
        unique, worst, mean, outside = diversity(folder, name)
        print(name, unique, f"{worst:.5f}", f"{mean:.5f}", f"{outside:.6f}")


def paired(root):
    print(
        "name seed scale steps selected validation center_error variation velocity_error speed_ratio"
    )
    for left in sorted(root.glob("*/unit/anemone.json")):
        reference = None
        for tag, k in (("unit", 1), ("scaled", 0.42)):
            folder = left.parent.parent / tag
            meta, stats = verify(folder, "anemone")
            key = [
                meta[c]
                for c in (
                    "steps",
                    "seed",
                    "z_dim",
                    "pack",
                    "temporal",
                    "batch",
                    "recipe",
                    "particlegan",
                )
            ]
            if (reference is not None and reference != key) or meta[
                "condition_scale"
            ] != k:
                raise ValueError("Mismatched treatment")
            reference = key
            print(
                "anemone",
                meta["seed"],
                k,
                meta["steps"],
                meta["selected"],
                f"{validation(meta):.5f}",
                *[
                    f"{stats[c]:.5f}"
                    for c in (
                        "center_error",
                        "variation",
                        "velocity_error",
                        "speed_ratio",
                    )
                ],
            )
    if not any(root.glob("*/unit/anemone.json")):
        raise ValueError("Expected seeds with unit and scaled folders")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, default=Path("models"))
    parser.add_argument("--names", choices=list(SOURCES), nargs="+")
    parser.add_argument(
        "--lightwriting",
        action="store_true",
        help="Also test on the separate Lightwriting score",
    )
    parser.add_argument("--paired", type=Path, help="Matched anemone fits")
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    if args.paired:
        paired(args.paired)
    else:
        # Keep the original 28-network audit independently reproducible.
        names = args.names or [name for name in SOURCES if name not in inertia.NAMES]
        evaluate(args.models, names, args.lightwriting)

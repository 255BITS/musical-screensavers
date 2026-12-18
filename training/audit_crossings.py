"""Re-evaluate saved ParticleGANs. No gradient updates or offline refinement."""

import argparse
import json
from functools import cache
from pathlib import Path

import numpy as np
import torch
from audition import load
from crossings import NAMES, PARTICLES, PATHS, Probe, pairs, rank


@cache
def probe(name, split, scale=1.0):
    return Probe(name, split, scale)


def validation(meta):
    return dict(meta["validation"])[meta["selected"]]


@torch.no_grad()
def verify(folder, name, split="holdout"):
    net, prior, meta = load(folder, name, PARTICLES)
    if (
        not torch.isfinite(prior).all()
        or torch.unique(prior, dim=0).size(0) != PARTICLES
    ):
        raise ValueError(f"bad prior for {name}")
    scale = meta.get("condition_scale", 1)
    scores = probe(name, split, scale).check(net, prior)
    if not np.isfinite(list(scores.values())).all():
        raise ValueError(f"nonfinite score on {split} for {name}")
    if split == "holdout":
        for k, v in scores.items():
            if not np.isclose(meta["holdout"][k], v, atol=2e-5):
                raise ValueError(f"{folder}/{name} {k}: {meta['holdout'][k]} vs {v}")
        if not np.isclose(
            rank(probe(name, "valid", scale).check(net, prior)),
            validation(meta),
            atol=2e-5,
        ):
            raise ValueError(f"{name} validation does not match selected step")
    return meta, scores


@torch.no_grad()
def check_motion(folder, name):
    # Compare consecutive positions, then measure an intentionally broken
    # playback which re-rolls the latent between every pair of frames.
    net, prior, meta = load(folder, name, PARTICLES)
    p = probe(name, "holdout", meta.get("condition_scale", 1))
    x = p.x[:PARTICLES]
    before = p.past[:PARTICLES]
    now = net(torch.cat((prior, x), 1))
    then = net(torch.cat((prior, before), 1))
    swapped = net(torch.cat((prior.roll(59, 0), before), 1))
    return (
        (now - then).abs().mean() / (now - swapped).abs().mean().clamp_min(1e-6)
    ).item()


def compare(root, models, names=NAMES):
    print(
        "name trial pack temporal latent seed steps selected validation W1 alignment shuffled variation velocity"
    )
    for name in names:
        folders = sorted(p.parent for p in root.glob("*/" + name + ".json"))
        if not folders:
            raise ValueError(f"no candidates for {name}")
        trials = [(folder, *verify(folder, name)) for folder in folders]
        winner = min(trials, key=lambda row: (validation(row[1]), row[1]["steps"]))
        if winner[1]["sha256"] != verify(models, name)[0]["sha256"]:
            raise ValueError(f"{name} winner differs from included model")
        for folder, m, h in trials:
            print(
                name,
                folder.name + ("*" if folder == winner[0] else ""),
                m["pack"],
                m["temporal"],
                m["z_dim"],
                m["seed"],
                m["steps"],
                m["selected"],
                f"{validation(m):.6f}",
                *(
                    f"{h[k]:.6f}"
                    for k in (
                        "w1",
                        "aligned",
                        "shuffled",
                        "variation",
                        "velocity_error",
                    )
                ),
            )


def evaluate(models):
    print(
        "name split W1 alignment shuffled variation spread_error center_alignment velocity_error speed_ratio fixed_vs_redraw"
    )
    for name in NAMES:
        motion = name in PATHS or name in ("legato", "undertow")
        ratio = check_motion(models, name) if motion else 0
        for split in ["holdout", "reef"]:
            _, h = verify(models, name, split)
            print(
                name,
                split,
                *(
                    f"{h[k]:.6f}"
                    for k in (
                        "w1",
                        "aligned",
                        "shuffled",
                        "variation",
                        "spread_error",
                        "center_alignment",
                        "velocity_error",
                        "speed_ratio",
                    )
                ),
                f"{ratio:.6f}" if split == "holdout" and motion else "-",
            )
            if (
                h["center_alignment"] < 0.68
                or abs(h["shuffled"]) > 0.11
                or abs(h["variation"] - 1) > 0.25
            ):
                raise ValueError(f"weak conditioning or diversity in {name} on {split}")
            if motion and (ratio > 0.67 or abs(h["speed_ratio"] - 1) > 0.26):
                raise ValueError(f"check the temporal response of {name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, default=Path("models"))
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--compare", type=Path)
    parser.add_argument(
        "--names",
        nargs="+",
        choices=(*NAMES, "counterpoint", "calligraphy"),
        help="With --compare, audit a specific group of trials",
    )
    options.add_argument(
        "--write-split",
        type=Path,
        help="Export the ordered scene pairs used in the shader measurements.",
    )
    args = parser.parse_args()
    if args.names and not args.compare:
        parser.error("--names requires --compare")
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    if args.write_split:
        args.write_split.parent.mkdir(exist_ok=True, parents=True)
        args.write_split.write_text(
            json.dumps(
                {part: pairs(part).tolist() for part in ["train", "valid", "holdout"]}
            )
        )
    elif args.compare:
        compare(args.compare, args.models, args.names or NAMES)
    else:
        evaluate(args.models)

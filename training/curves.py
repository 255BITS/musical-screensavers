"""Read-only training length study for paired ParticleGAN motion.

Check the hashes, the validation selections and (where available) the
shorter runs' entire validation histories. Never rank trials by test data.
Use fresh, disjoint music after the validation winner is frozen.
"""

import argparse
import csv
import sys
from pathlib import Path

import numpy as np
import torch
from audit_crossings import probe, validation
from audition import load
from crossings import PARTICLES, rank


@torch.no_grad()
def measure(folder, name, splits):
    net, prior, meta = load(folder, name, PARTICLES)
    scale = meta.get("condition_scale", 1)
    valid = probe(name, "valid", scale).check(net, prior)
    if abs(rank(valid) - validation(meta)) > 2e-5:
        raise ValueError(f"Validation changed for {folder}/{name}")
    tests = [probe(name, part, scale) for part in splits]
    metrics = [p.check(net, prior) for p in tests]
    if "holdout" in splits and "holdout" in meta:
        for k, v in metrics[splits.index("holdout")].items():
            if abs(meta["holdout"][k] - v) > 2e-5:
                raise ValueError(f"{k} changed for {folder}/{name}")
    # Collapse check at a fixed condition. Aggregate spread across
    # different songs could conceal identical outputs for one note.
    cues = tests[0].x[::96]
    y = net(
        torch.cat((prior.repeat(len(cues), 1), cues.repeat_interleave(PARTICLES, 0)), 1)
    )
    y = y.view(len(cues), PARTICLES, -1)
    unique = min(len(row.unique(dim=0)) for row in y)
    centered = y - y.mean(1, keepdim=True)
    spectrum = torch.linalg.eigvalsh(centered.transpose(1, 2) @ centered).clamp_min(0)
    p = spectrum / spectrum.sum(1, keepdim=True).clamp_min(1e-10)
    ranks = (-(p * p.clamp_min(1e-10).log()).sum(1)).exp()
    fields = dict(
        name=name,
        budget=meta.get("budget", meta["steps"]),
        selected=meta["selected"],
        valid=validation(meta),
        score=np.mean([rank(m) for m in metrics]),
        **{
            k: np.mean([m[k] for m in metrics])
            for k in (
                "w1",
                "velocity_error",
                "center_error",
                "spread_error",
                "variation",
                "speed_ratio",
                "center_alignment",
                "shuffled",
            )
        },
        unique=unique,
        mean_rank=ranks.mean().item(),
        sha256=meta["sha256"],
    )
    if not np.isfinite([v for v in fields.values() if not isinstance(v, str)]).all():
        raise ValueError(f"Nonfinite result at {folder}/{name}")
    return meta, {
        k: round(float(v), 7) if isinstance(v, (float, np.floating)) else v
        for k, v in fields.items()
    }


def curve(folder, name, splits, controls):
    previous = []
    for part in sorted(
        (folder / "curve").glob("*/best"), key=lambda p: int(p.parent.name)
    ):
        if not (part / f"{name}.json").exists():
            continue
        best, b = measure(part, name, splits)
        last, l = measure(part.parent / "last", name, splits)
        history = best["validation"]
        budget = int(part.parent.name)
        if (
            history[: len(previous)] != previous
            or last["validation"] != history
            or l["selected"] != budget
            or b["budget"] != budget
            or l["budget"] != budget
            or min(history, key=lambda x: x[1]) != [b["selected"], b["valid"]]
            or history[-1] != [budget, l["valid"]]
        ):
            raise ValueError(f"Invalid selection or inconsistent prefix at {part}")
        for root in controls:
            if not (root / f"{name}.json").exists():
                continue
            _, _, short = load(root, name, PARTICLES)
            if short["steps"] != budget:
                continue
            if short["validation"] != history or short["sha256"] != best["sha256"]:
                raise ValueError(
                    f"Training prefix differs from {root}/{name} at {budget}"
                )
        previous = history
        yield {"trial": folder.name, "view": "best", **b}
        yield {"trial": folder.name, "view": "last", **l}
    if not previous:
        raise ValueError(f"No curve for {name} in {folder}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folders", type=Path, nargs="+")
    parser.add_argument("--controls", type=Path, nargs="*", default=[])
    parser.add_argument("--split", nargs="+", default=["holdout"])
    parser.add_argument("--names", nargs="+", default=["samara"])
    parser.add_argument(
        "--single",
        action="store_true",
        help="Evaluate released weights or a single checkpoint",
    )
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    writer = None
    for folder in args.folders:
        for name in args.names:
            if args.single:
                _, metrics = measure(folder, name, args.split)
                records = [{"trial": folder.name, "view": "best", **metrics}]
            else:
                records = curve(folder, name, args.split, args.controls)
            for record in records:
                if not writer:
                    writer = csv.DictWriter(
                        sys.stdout, fieldnames=list(record), lineterminator="\n"
                    )
                    writer.writeheader()
                writer.writerow(record)

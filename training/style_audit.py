"""Measure clumping even when all conditional styles are distinct.

Each experiment holds the sound (and any scene, phase and geometry) fixed.
It compares all style rows against two independent samples of the reference
gesture. No measurement in this module updates or selects a generator.
"""

import argparse
import json
from pathlib import Path

import torch
from audition import load
from crossings import PARTICLES, draw, target
from response import NAMES, N, choreography, score_rows

CUES = 16
SEEDS = {"holdout": 196737, "valid": 5891, "reef": 86059}


def neighbors(x):
    """Mean distance to the fourth other point in each cloud, counting ties."""
    return (
        torch.cdist(x, x, compute_mode="donot_use_mm_for_euclid_dist")
        .topk(5, dim=-1, largest=False)
        .values[..., -1]
        .mean(-1)
    )


def gaps(points, samples):
    """Distance from a fresh gesture to the nearest available interpretation."""
    return (
        torch.cdist(points, samples, compute_mode="donot_use_mm_for_euclid_dist")
        .amin(-1)
        .mean(-1)
    )


def radius(x):
    return x.square().sum(-1).mean(-1).sqrt()


@torch.no_grad()
def compare(actual, reference, fresh, *, device="cpu"):
    if (
        actual.ndim != 3
        or actual.shape[1] < 5
        or actual.shape != reference.shape
        or actual.shape != fresh.shape
        or not all(torch.isfinite(x).all() for x in (actual, reference, fresh))
    ):
        raise ValueError("Expected three finite cue × style × channel arrays")
    # Position error is already measured by the motion probe. Here we
    # want to see a collapsed cloud even if its centre is perfect.
    a, b, c = (x - x.mean(1, keepdim=True) for x in (actual, reference, fresh))
    # Chunk by the size of one all-pairs matrix. Never put more than
    # 32 MiB of float32 distances on a shared device at once.
    chunk = max(1, (8 * 1024**2) // (actual.shape[1] ** 2))
    rows = []
    for part in zip(a.split(chunk), b.split(chunk), c.split(chunk), strict=True):
        made, first, other = (v.to(device) for v in part)
        base = torch.stack([radius(first), neighbors(first), gaps(other, first)], -1)
        values = torch.stack([radius(made), neighbors(made), gaps(other, made)], -1)
        # A reference may ask for *exactly* one answer at a silent cue.
        # In that case no finite relative spacing can be reported.
        rows.append(torch.stack((values, base)).cpu())
    values, base = torch.cat(rows, dim=1).unbind()
    active = base.amin(-1) >= 1e-7
    if not active.any():
        raise ValueError("No cue has measurable reference variation")
    widths, spacing, gap = (values[active] / base[active]).unbind(-1)
    return {
        "active": len(widths),
        "radius": widths.mean().item(),
        "smallest_radius": widths.min().item(),
        "spacing": spacing.mean().item(),
        "smallest_spacing": spacing.min().item(),
        "gap": gap.mean().item(),
        "largest_gap": gap.max().item(),
    }


@torch.no_grad()
def audit(folder, name, split="holdout", *, n_cues=CUES, device="cpu"):
    if n_cues < 1:
        raise ValueError("A performance needs at least one cue")
    count = N if name in NAMES else PARTICLES
    net, prior, meta = load(folder, name, count)
    rng = torch.Generator().manual_seed(SEEDS[split])
    if name in NAMES:
        pool = score_rows(split)
        x = pool[torch.randint(len(pool), (n_cues,), generator=rng)]
    else:
        x, extra = draw(name, split, rng, n_cues)
    cues = x.repeat_interleave(count, dim=0)

    def reference():
        # Hold the same styles across cues, just like the learned table.
        styles = 2 * torch.rand(count, 6, generator=rng) - 1
        styles = styles.repeat(n_cues, 1)
        if name in NAMES:
            rows = choreography(name, cues, styles)
        else:
            rows = target(name, cues, styles, extra.repeat_interleave(count, 0))
        return rows.reshape(n_cues, count, -1)

    scale = meta.get("condition_scale", 1)
    output = net(torch.cat((prior.repeat(n_cues, 1), cues * scale), 1))
    generated = output.reshape(n_cues, count, -1)
    unique = min(len(row.unique(dim=0)) for row in generated)
    results = compare(generated, reference(), reference(), device=device)
    return dict(
        sha256=meta["sha256"],
        scale=scale,
        unique=unique,
        count=count,
        **{k: round(v, 6) for k, v in results.items()},
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, default=Path("models"))
    parser.add_argument(
        "--split",
        choices=SEEDS,
        default="holdout",
        help="Use reef only for models with an Electric Reef tape",
    )
    parser.add_argument("--names", nargs="+")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--cues", type=int, default=CUES)
    parser.add_argument(
        "--device",
        type=torch.device,
        default="cpu",
        help="Device for all-pairs comparisons, e.g. cuda:0. Playback uses the CPU.",
    )
    args = parser.parse_args()
    if args.cues < 1:
        parser.error("Use at least one cue")
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    names = args.names or [
        p.stem
        for p in sorted(args.models.glob("*.pgn"))
        if p.read_bytes()[:4] == b"PGN3"
    ]
    if args.split == "reef" and "felt" in names:
        parser.error(
            "Felt uses isolated instruments. Use --names to choose models with an Electric Reef tape"
        )
    if not names:
        parser.error("No PGN3 generators found")
    print("name unique rows cues radius min_radius spacing min_spacing gap max_gap")
    rows = {}
    for name in names:
        result = audit(
            args.models, name, args.split, n_cues=args.cues, device=args.device
        )
        print(name, *list(result.values())[2:], flush=True)
        rows[name] = result
    if args.out:
        lines = [
            f"    {json.dumps(name)}: "
            + json.dumps(row, separators=(",", ":"), allow_nan=False)
            for name, row in sorted(rows.items())
        ]
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(
            '{\n  "split": "'
            + args.split
            + '",\n  "cues": '
            + str(args.cues)
            + ',\n  "fits": {\n'
            + ",\n".join(lines)
            + "\n  }\n}\n"
        )


if __name__ == "__main__":
    main()

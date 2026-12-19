"""Measure thinning and crowding in unmodified letterpress outputs.

Use the same sampler and layout for both sides. Everything in this file
runs after training. Neither the mask nor the reference clouds enter G.
"""

import argparse
import hashlib
import json
import statistics
from pathlib import Path

import numpy as np
import torch
from letterpress import Mark, open_book, replay

SEEDS = {"valid": 173151, "holdout": 193875}


def distances(a, b):
    # Subtract coordinates directly. A squared-norm matrix product loses
    # small gaps when the points nearly agree. A single 2048 by 2048
    # float32 matrix uses 16 MiB, even on a shared graphics card.
    return torch.cdist(a, b, compute_mode="donot_use_mm_for_euclid_dist")


def spacing(cloud):
    # Ignore self only. An exact duplicate has zero nearest distance.
    return distances(cloud, cloud).fill_diagonal_(torch.inf).amin(1).median()


def errors(probe, bank):
    d = distances(probe, bank)
    return torch.stack((d.amin(1).mean(), d.amin(0).mean()))


@torch.no_grad()
def compare(points, draw, *, split="valid", repeats=4, device="cpu"):
    """Ratios to independent ink for the same number of draws."""
    if repeats < 1 or not points:
        raise ValueError("Need samples and at least one repeat")
    n = len(next(iter(points.values())))
    if n < 2 or any(x.shape != (n, 2) for x in points.values()):
        raise ValueError("Need equally sized pairs of coordinates")
    banks = {label: value.to(device) for label, value in points.items()}
    steps = {label: spacing(bank) for label, bank in banks.items()}
    rows = {label: [] for label in points}
    for i in range(repeats):
        g = torch.Generator().manual_seed(SEEDS[split] + i)
        a, b = (draw(n, g).to(device) for _ in range(2))
        scale = errors(a, b)
        density = spacing(b)
        for label, bank in banks.items():
            diff = errors(a, bank) / scale
            separate = steps[label] / density
            rows[label].append(torch.cat((diff, separate.view(1))))
    summaries = torch.stack([torch.stack(seq).mean(0) for seq in rows.values()]).cpu()
    if not torch.isfinite(summaries).all():
        raise ValueError("Undefined ink comparison")
    return {
        k: dict(
            zip(
                ("gap", "offset", "spacing"),
                (round(v, 6) for v in row.tolist()),
                strict=True,
            )
        )
        for k, row in zip(rows, summaries, strict=True)
    }


def score_mark(
    name, mask, raw, records, *, split="valid", repeats=4, device="cpu", cached=None
):
    base = records["gravity"]
    mark = Mark(mask, base["layout"], base.get("stroke_bias", 0), base.get("rim", 0))
    banks = {}
    out = {}
    cache = {}
    if cached is not None:
        if cached["split"] != split or cached["repeats"] != repeats:
            raise ValueError("Incompatible ink reference samples")
        cache = cached["marks"].get(name, {})
        if cache and cache["gravity"]["sha256"] != base["sha256"]:
            raise ValueError(f"Different reference generator for {name}")
    for key, data in raw.items():
        record = records[key]
        if (
            record["name"] != name
            or record["target_sha256"] != mark.digest
            or record["layout"] != base["layout"]
            or len(data) != 21264
            or data[:4] != b"PGN1"
            or record["sha256"] != hashlib.sha256(data).hexdigest()
        ):
            raise ValueError(f"Check mark, target and weights for {name} in {key}")
        row = cache.get(key)
        if row is not None:
            if row["sha256"] != record["sha256"] or any(
                not 0 < row[k] < float("inf") for k in ("gap", "offset", "spacing")
            ):
                raise ValueError(f"Stale ink report for {name} in {key}")
            out[key] = row
            continue
        banks[key] = torch.as_tensor(replay(data), dtype=torch.float32)
    if banks:
        scores = compare(
            banks, mark.sampler(name), split=split, repeats=repeats, device=device
        )
        for key, value in scores.items():
            out[key] = {"sha256": records[key]["sha256"], **value}
    return out


def audit(args, masks):
    originals, meta = open_book(masks, args.baseline)
    packed = open_book(masks, args.packed) if args.packed is not None else None
    sources = {folder.name: folder for folder in args.candidates}
    if (
        len(sources) != len(args.candidates)
        or "gravity" in sources
        or (packed and "released" in sources)
    ):
        raise ValueError("Give each experiment its own directory name")
    result = {}
    for name in args.names or originals:
        base = meta[name]
        raw = {"gravity": originals[name]}
        records = {"gravity": base}
        if packed:
            raw["released"] = packed[0][name]
            records["released"] = packed[1][name]
        for label, folder in sources.items():
            source = folder / f"{name}.json"
            if not source.exists():
                continue
            records[label] = json.loads(source.read_text())
            raw[label] = source.with_suffix(".pgn").read_bytes()
        scores = result[name] = score_mark(
            name,
            masks[name],
            raw,
            records,
            split=args.split,
            repeats=args.repeats,
            device=args.device,
        )
        print(
            name,
            *[
                f"{label} {d['gap']:.4f} {d['offset']:.4f} {d['spacing']:.4f}"
                for label, d in scores.items()
            ],
            flush=True,
        )
    return {"split": args.split, "repeats": args.repeats, "marks": result}


def summary(table):
    """Count one defect per mark even when it fails both checks."""
    marks = table["marks"].values()
    for label in dict.fromkeys(key for fits in marks for key in fits):
        rows = [fits[label] for fits in marks if label in fits]
        yield {
            "name": label,
            "marks": len(rows),
            **{
                key: round(statistics.median(r[key] for r in rows), 6)
                for key in ("gap", "offset", "spacing")
            },
            "wide_gaps": sum(r["gap"] > 2 for r in rows),
            "crowded": sum(r["spacing"] < 0.5 for r in rows),
            "either": sum(r["gap"] > 2 or r["spacing"] < 0.5 for r in rows),
        }


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--baseline", type=Path, default=Path("build/gravity-library"))
    p.add_argument("--candidates", nargs="+", type=Path, default=[])
    p.add_argument(
        "--packed",
        type=Path,
        help="Compare a released alphabet and stamps from this checkout",
    )
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--split", choices=SEEDS, default="valid")
    p.add_argument("--masks", type=Path, default=Path("build/marks.npz"))
    p.add_argument("--names", nargs="+")
    p.add_argument("--repeats", type=int, default=4)
    p.add_argument("--device", type=torch.device, default=torch.device("cpu"))
    args = p.parse_args()
    if args.packed is None and not args.candidates:
        p.error("Provide --packed or --candidates")
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    with np.load(args.masks) as masks:
        table = audit(args, masks)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(table, allow_nan=False, indent=2) + "\n")
    for row in summary(table):
        print(row)

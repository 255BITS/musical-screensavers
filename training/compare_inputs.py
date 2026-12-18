"""Compare actual six- and eight-input GAN exports without changing them."""

import argparse
from pathlib import Path

import numpy as np
import torch
from measure import compare, load_generator
from seasonal import DIRECTORS, FIELDS

import radio

REEF = (*radio.REEF, *radio.TEXTURES)
AFTERIMAGES = (*radio.AFTERIMAGES, *radio.MATERIALS)
MUSIC = tuple(
    n for n in (*radio.DIRECTORS, *radio.FIELDS) if n not in REEF + AFTERIMAGES
)
HOLIDAYS = (*DIRECTORS, *FIELDS)


def evaluate(directory, name, width, *, allow_independent=False):
    points, meta = load_generator(directory, name)
    independent = allow_independent and "sampling" not in meta
    if meta["z_dim"] != width or (
        not independent and meta.get("sampling") != "latin-hypercube"
    ):
        raise ValueError(f"Unexpected candidate for {name} in {directory}")
    if len(np.unique(points, axis=0)) != meta["count"]:
        raise ValueError(f"Coincident rows in {directory}/{name}")
    gap, offset, spread = compare(name, points, 4)
    if not (np.isfinite([gap, offset, spread]).all() and spread > 0):
        raise ValueError(f"Invalid spacing in {directory}/{name}")
    valid = dict(meta["validation"])[meta["selected"]]
    # Model-selection heuristic, never a training loss. Reward covering
    # the target and matching the distribution, with a smaller penalty
    # for samples clustering more than the independent control. Keep the
    # held-out W1 for reporting only.
    rank = valid * gap / min(1.0, spread) ** 0.35
    return rank, meta["steps"], [meta["holdout_w1"][-1], gap, offset, spread]


def compare_inputs(six, eight, names):
    print(
        "model           z     W1-6   gap-6   off-6  spacing-6     W1-8   gap-8   off-8  spacing-8"
    )
    for name in names:
        a, steps, narrow = evaluate(six, name, 6)
        b, other, wide = evaluate(eight, name, 8)
        if steps != other:
            raise ValueError(f"Unmatched training budgets for {name}")
        chosen = 6 if a <= b else 8
        stats = [
            f"{w1:7.5f} {gap:7.3f} {offset:7.3f}    {spread:7.3f}"
            for w1, gap, offset, spread in (narrow, wide)
        ]
        print(f"{name:14}  {chosen}   {stats[0]}   {stats[1]}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--six", type=Path, required=True)
    parser.add_argument("--eight", type=Path, required=True)
    group = parser.add_mutually_exclusive_group()
    group.add_argument(
        "--names", nargs="+", choices=(*HOLIDAYS, *MUSIC, *REEF, *AFTERIMAGES)
    )
    group.add_argument("--music", action="store_true", help="Night Drive models")
    group.add_argument(
        "--reef", action="store_true", help="Electric Reef scenes and fields"
    )
    group.add_argument(
        "--afterimages", action="store_true", help="Afterimages scenes and fields"
    )
    torch.set_num_threads(1)
    args = parser.parse_args()
    compare_inputs(
        args.six,
        args.eight,
        MUSIC
        if args.music
        else REEF
        if args.reef
        else AFTERIMAGES
        if args.afterimages
        else args.names or HOLIDAYS,
    )

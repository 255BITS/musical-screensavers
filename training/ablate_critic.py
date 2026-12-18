"""Mask critic inputs in a matched two-by-two experiment on music models."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from compare_inputs import evaluate
from dynamics import fit

# Different musical responses and shapes. The longer Tesla run uses the
# same number of updates as the other new gallery candidates.
BUDGETS = {
    "octopus": 1600,
    "tide": 1600,
    "trefoil": 1600,
    "vitrail": 1600,
    "tesla": 2400,
}
INPUTS = ("matched", "moments", "density", "neighbors")


def measure(folder, mode, name, steps):
    meta = json.loads((folder / f"{name}.json").read_text())
    if (
        meta["critic"] != mode
        or meta["steps"] != steps
        or meta.get("seed", 0)
        or meta["activation"] != "tanh"
        or meta["batch"] != 64
        or meta["recipe"] != "unified_v20"
    ):
        raise ValueError(f"Unmatched critic trial in {folder}/{name}")
    _, _, (held, gap, offset, spacing) = evaluate(folder, name, 8)
    valid = dict(meta["validation"])[meta["selected"]]
    return [valid, held, gap, offset, spacing]


def experiment(root, train=False):
    # Keep the very same G, D weight shapes, initialization, sampler and
    # probe schedule. The only change is the mask in Neighborhood.forward.
    totals = {}
    for mode in INPUTS:
        folder = root / mode
        sample = []
        for name, steps in BUDGETS.items():
            if train:
                fit(
                    name,
                    steps,
                    folder,
                    latent=8,
                    features=mode,
                    bounded=True,
                    stratified=True,
                )
            sample.append(measure(folder, mode, name, steps))
        totals[mode] = np.asarray(sample)
    print("model       critic       valid      test      gap   offset  spacing")
    for i, name in enumerate([*BUDGETS, "mean"]):
        for mode, table in totals.items():
            valid, test, gap, offset, spacing = (
                table[i] if i < len(table) else table.mean(axis=0)
            )
            print(
                f"{name:11} {mode:10} {valid:8.5f} {test:9.5f} "
                f"{gap:8.3f} {offset:8.3f} {spacing:8.3f}"
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument(
        "--fit", action="store_true", help="Train all 20 models before measuring"
    )
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    experiment(args.directory, args.fit)

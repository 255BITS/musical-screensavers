"""Repeat the Antiphon comparison. See antiphon.mjs for the input tapes."""

import argparse
import time
from pathlib import Path
from unittest.mock import patch

import torch
from crossings import train
from hammer_bench import Solver
from particlegan._unified_v21 import bank

# Match the attacks, steps, latent size and validation set. The first
# critic sees only complete notes. The others also see paired responses
# with the preceding music removed. Only training needs these comparisons.
TRIALS = {
    "solo": (0.0, 0.42, "intervals", 0),
    "duet": (1.6, 0.42, None, 0),
    "paired": (1.6, 0.42, "intervals", 0),
    "scale": (1.6, 0.64, "intervals", 0),
    "phrase": (3.2, 0.42, "intervals", 0),
    "seed": (1.6, 0.42, "intervals", 37),
}


def fit(trial, mode, steps, folder):
    temporal, scale, style, seed = TRIALS[trial]
    if folder.is_relative_to(Path("models").resolve()) or (
        folder.exists() and any(folder.iterdir())
    ):
        raise ValueError("Select an empty experiment directory outside models/")
    solver = None
    if temporal and mode != "reference":
        solver = Solver(bank.zero_eigh_symmetric, compare=mode == "check")
    begin = time.perf_counter()
    # This process only. No installed files, export formats or losses change.
    with patch.object(bank, "zero_eigh_symmetric", solver or bank.zero_eigh_symmetric):
        train(
            "antiphon",
            steps,
            folder,
            6,
            4,
            temporal,
            seed,
            scale=scale,
            formulation="unified_v21",
            interface="both" if temporal else "generator",
            curve_at=[n for n in (2500, 4900, 9800, 19600, 39200) if n <= steps],
            coupling=bool(temporal),
            style_critic=style,
        )
    if solver:
        if not solver.calls:
            raise RuntimeError("The solver saw no supported inputs")
        print(solver.summary())
    print(trial, "elapsed seconds", time.perf_counter() - begin)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--trial", required=True, choices=TRIALS)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--steps", type=int, default=39200)
    parser.add_argument(
        "--mode", choices=("reference", "fast", "check"), default="reference"
    )
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    fit(args.trial, args.mode, args.steps, args.out.resolve())

"""Read-only coverage and clustering diagnostics for shipped point and motion generators."""

import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

import dynamics
import numpy as np
import torch
import train

NAMES = (*train.NAMES, *dynamics.OUTPUTS)


def target(name, rng):
    if name in dynamics.OUTPUTS:
        return dynamics.target(name, dynamics.N, rng)
    return train.sampler(name)(train.COUNT, rng)


@torch.no_grad()
def load_generator(folder, name, *, initial_prior=False):
    """Re-evaluate every learned input and the original independent test."""
    data = (folder / f"{name}.pgn").read_bytes()
    meta = json.loads((folder / f"{name}.json").read_text())
    if meta["name"] != name or hashlib.sha256(data).hexdigest() != meta["sha256"]:
        raise ValueError(f"Bad model name or checksum for {name}")
    if name in dynamics.OUTPUTS:
        count, inputs, outputs = dynamics.N, meta["z_dim"], dynamics.OUTPUTS[name]
        if inputs not in (dynamics.Z, 8):
            raise ValueError(f"Bad input count for {name}")
        bounded = meta.get("activation") == "tanh"
        header = struct.pack(
            "<4sHHHH",
            b"PGN4" if bounded else b"PGN2",
            dynamics.H,
            count,
            inputs,
            outputs,
        )
        model = dynamics.network(inputs, outputs, meta.get("seed", 0))
        if bounded:
            model.append(torch.nn.Tanh())
        score = dynamics.reference(name, 1907)
    else:
        count, inputs = train.COUNT, 2
        header = struct.pack("<4sHH", b"PGN1", train.HIDDEN, count)
        model = train.network(2, 0)
        score = train.score_fn(
            train.sampler(name), 9967, (torch.arange(71) + 0.5) * math.pi / 71, 24
        )
    if not data.startswith(header):
        raise ValueError(f"Bad generator shape for {name}")
    params = torch.from_numpy(
        np.frombuffer(data, dtype="<f4", offset=len(header)).copy()
    )
    latent = params[: inputs * count].view(count, inputs)
    pos = latent.numel()
    if initial_prior:
        # Match the original initialization before loading learned weights.
        recipe = train.get_recipe(
            meta["recipe"],
            z_dim=inputs,
            num_particles=count,
            batch_size=meta["batch"],
            total_steps=meta["steps"],
            **meta.get("recipe_options", {}),
        )
        prior = train.init.deterministic_orthogonal_(
            recipe.make_prior(sigma=meta.get("prior_sigma", 0)),
            seed=meta.get("seed", 0),
        )
        initial = prior.z.detach()
        initial_score = score(model(initial))
        if not math.isclose(initial_score, meta["holdout_w1"][0], abs_tol=1e-5):
            raise ValueError(f"{name} has a different initial score: {initial_score}")
    for p in model.parameters():
        p.copy_(params[pos : pos + p.numel()].view(p.shape))
        pos += p.numel()
    if pos != params.numel():
        raise ValueError(f"Unexpected data at the end of {name}")
    points = model(latent)
    distance = score(points)
    if not math.isfinite(distance) or abs(distance - meta["holdout_w1"][-1]) > 1e-5:
        raise ValueError(f"{name} has a different holdout score: {distance}")
    if initial_prior:
        # Only the input changes here. The controller, learned table and
        # trained weights on disk remain untouched.
        reset = model(initial)
        if not reset.isfinite().all():
            raise ValueError(f"Nonfinite outputs using the original inputs of {name}")
        meta["reset_w1"] = score(reset)
        meta["prior_spacing"] = spacing(latent.double()) / spacing(initial.double())
        return reset.numpy(), meta
    return points.numpy(), meta


def spacing(values):
    # Ignore the self-match. Duplicate rows should contribute zero.
    distances = torch.cdist(values, values)
    distances.fill_diagonal_(torch.inf)
    return distances.amin(1).median().item()


def ratios(samples, real, control):
    """Compare equally sized clouds. The control is a second independent target sample."""
    if (
        samples.shape != real.shape
        or samples.shape != control.shape
        or len(samples) < 2
    ):
        raise ValueError("Need three clouds of equal shape with at least two rows")
    test = torch.cdist(real, samples)
    baseline = torch.cdist(real, control)
    return (
        test.amin(1).mean().item() / baseline.amin(1).mean().item(),
        test.amin(0).mean().item() / baseline.amin(0).mean().item(),
        spacing(samples) / spacing(control),
    )


def compare(name, samples, repeats):
    # Use double precision here. Tight clusters can be far closer than the
    # resolution of the squared-norm subtraction in float32 matrix multiply.
    samples = torch.as_tensor(samples, dtype=torch.float64)
    rows = []
    for i in range(repeats):
        rng = torch.Generator().manual_seed(41583 + i)
        rows.append(
            ratios(samples, target(name, rng).double(), target(name, rng).double())
        )
    return np.mean(rows, axis=0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, default=Path("models"))
    parser.add_argument("--names", nargs="+", choices=NAMES, default=NAMES)
    parser.add_argument("--repeats", type=int, default=4)
    parser.add_argument(
        "--initial-prior",
        action="store_true",
        help="Run the trained network at its initial inputs. Show relative spacing of learned vs. initial inputs.",
    )
    args = parser.parse_args()
    if args.repeats < 1:
        parser.error("--repeats must be positive")
    torch.set_num_threads(1)
    print(
        "model         step     W1  unique   target→G   G→target    spacing"
        + ("    z ratio" if args.initial_prior else "")
    )
    for name in args.names:
        points, meta = load_generator(
            args.models, name, initial_prior=args.initial_prior
        )
        w1 = meta.get("reset_w1", meta["holdout_w1"][-1])
        latent_ratio = f" {meta['prior_spacing']:10.3f}" if args.initial_prior else ""
        unique = len(np.unique(points, axis=0))
        gap, offset, spread = compare(name, points, args.repeats)
        print(
            f"{name:<12} {meta['selected']:5d}  {w1:.5f} "
            f"{unique:5d} {gap:10.3f} {offset:10.3f} {spread:10.3f}{latent_ratio}",
            flush=True,
        )

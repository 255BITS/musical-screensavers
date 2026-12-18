"""Read-only check of the narrow winter distributions on fresh draws.

The model selector never reads this audit. The cubic is the four-point
contribution in src/swarm.js, before the current, easing and display scale.
"""

import argparse
from pathlib import Path

import torch
from dynamics import N, reference, target
from measure import load_generator


def curve_stats(points):
    """Path length, peak speed and peak acceleration in unit time."""
    t = torch.linspace(0, 1, 65)[None, :, None]
    s = 1 - t
    p, q, r, z = (v[:, None] for v in points.view(-1, 4, 3).unbind(1))
    dp, dq, dr = q - p, r - q, z - r
    speed = (3 * (s.square() * dp + 2 * s * t * dq + t.square() * dr)).norm(dim=2)
    acceleration = (6 * (s * (dq - dp) + t * (dr - dq))).norm(dim=2)
    return torch.stack(
        (torch.trapezoid(speed, dx=1 / 64), speed.amax(1), acceleration.amax(1)), 1
    )


def trajectory_error(points, sample):
    # One-dimensional W1 for each curve statistic. Compare collections,
    # without assigning an individual generated path to a reference path.
    a = curve_stats(points).sort(dim=0).values
    b = curve_stats(sample).sort(dim=0).values
    return (a - b).abs().mean(0)


@torch.no_grad()
def check(name, before, current, repeats=8):
    baseline, release = [
        torch.from_numpy(load_generator(folder, name)[0])
        for folder in (before, current)
    ]
    scores, curves = [], []
    for i in range(repeats):
        seed = 738291 + i
        projection = reference(name, seed)
        scores.append([projection(x) for x in (baseline, release)])
        if name == "flight":
            sample = target(name, N, torch.Generator().manual_seed(920165 + i))
            curves.append(
                torch.stack([trajectory_error(x, sample) for x in (baseline, release)])
            )
    a, b = torch.tensor(scores).T
    print(name, len(scores), "reference draws")
    print(
        f"Mean projected W1   {a.mean():.6f}  {b.mean():.6f}   lower on {(b < a).sum()} draws"
    )
    if curves:
        for label, (a, b) in zip(
            ["length", "peak speed", "peak acceleration"],
            torch.stack(curves).mean(0).T,
            strict=True,
        ):
            print(f"{label:17s}   {a:.6f}  {b:.6f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path, help="v1.9.0 model directory")
    parser.add_argument("--models", type=Path, default=Path("models"))
    args = parser.parse_args()
    torch.set_num_threads(1)
    for key in ("flight", "kindle", "cadence"):
        check(key, args.before, args.models)

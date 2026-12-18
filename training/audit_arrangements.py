"""Measure the music/pose association and local diversity of a director.

This inspects probabilities of drawing the *first* row in score.listen.
The subsequent small latent blend, downstream filters and live attack
response are tested independently in JavaScript.
"""

import argparse
from pathlib import Path

import dynamics
import torch
import torch.nn.functional as F
from measure import load_generator
from seasonal import DIRECTORS

import radio

# These run the exponential row race at a fixed temperature. Other music
# and calendar directors use the energy-dependent musicalPose setting.
FIXED = {
    "setlist": 0.225,
    "overture": 0.276,
    "vantage": 0.276,
    "verse": 0.276,
    "carillon": 0.276,
    "mischief": 0.85,
}
LISTENERS = (*radio.DIRECTORS, *DIRECTORS, *(n for n in FIXED if n != "setlist"))


def weights(x, cue, name=None):
    """Race independent exponential clocks using the live temperature."""
    k = ((cue[:, :1] + 0.623) / (0.43 + 0.623)).clamp(0, 1)
    temp = FIXED.get(name, 0.31 + (0.156 - 0.31) * k.square() * (3 - 2 * k))
    return torch.softmax(-torch.cdist(cue, x[:, :4]).square() / temp, 1)


def statistics(x, cue, name=None):
    w = weights(x, cue, name)
    pose = x[:, 4:]
    center = w @ pose
    variance = (w @ pose.square() - center.square()).clamp_min_(0)
    return center, variance.sqrt()


def alignment(x, y):
    # Remove the mean staging of each control so a fixed camera or a
    # constant bias cannot by itself pass the listening check.
    left = x - x.mean(0)
    right = y - y.mean(0)
    return F.cosine_similarity(left.flatten(), right.flatten(), dim=0).item()


@torch.no_grad()
def inspect(points, name, *, seed=31573, excerpt=None):
    rng = torch.Generator().manual_seed(seed)
    cue = dynamics.target(name, 768, rng)[:, :4]
    real = dynamics.target(name, dynamics.N * 12, rng)
    # Keep reference samples and shuffles identical even when the audit
    # uses a different performance. Include soft passages and rests.
    if excerpt is not None:
        cue = excerpt
    center, spread = statistics(real, cue, name)
    weights_at_cue = weights(points, cue, name)
    learned, sigma = statistics(points, cue, name)
    # Scramble only the association between sound and stage. Use 12
    # permutations so the negative control doesn't depend on one shuffle.
    rows = points[:, 4:]
    shuffled = (
        sum(
            alignment(
                weights_at_cue @ rows[torch.randperm(len(rows), generator=rng)], center
            )
            for _ in range(12)
        )
        / 12
    )
    return (
        alignment(learned, center),
        shuffled,
        (learned - center).square().mean().sqrt().item(),
        (sigma.mean() / spread.mean()).item(),
        (sigma - spread).square().mean().sqrt().item(),
    )


def performance(path):
    data = bytearray(path.read_bytes())
    if not data or len(data) % 16:
        raise ValueError("Expected complete four-channel phrase vectors")
    rows = torch.frombuffer(data, dtype=torch.float32).reshape(-1, 4)
    if not torch.isfinite(rows).all() or rows.abs().max() > 1.001:
        raise ValueError("Invalid audio phrase")
    # Bound the size of the 18,432-column distance matrix. Uniform
    # coverage includes the direct and meter-filtered performances.
    return rows[torch.linspace(0, len(rows) - 1, min(len(rows), 768)).round().long()]


def report(folder, names, excerpt=None):
    print("model          z    alignment  shuffled    mean-rms   spread   spread-rms")
    for name in names:
        points, meta = load_generator(folder, name)
        values = inspect(torch.from_numpy(points), name, excerpt=excerpt)
        print(
            f"{name:<14} {meta['z_dim']}   " + "  ".join(f"{x:9.5f}" for x in values),
            flush=True,
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, default=Path("models"))
    parser.add_argument(
        "--phrases", type=Path, help="A sound-*.bin recording from memory.mjs"
    )
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--names", nargs="+", choices=LISTENERS)
    group.add_argument(
        "--all", action="store_true", help="Inspect all 55 music and calendar listeners"
    )
    args = parser.parse_args()
    torch.set_num_threads(1)
    report(
        args.models,
        LISTENERS if args.all else args.names or list(radio.AFTERIMAGES),
        performance(args.phrases) if args.phrases else None,
    )

"""Check the music ribbon and lettering on validation, holdout and unseen scores.

Use --trials only for the comparison archive. The release check verifies
the exported prior and G of the selected instrument.
"""

import argparse
from pathlib import Path

import torch
from audit_crossings import check_motion, probe, validation, verify
from audition import load
from crossings import PARTICLES, target


@torch.no_grad()
def instrument(folder, split, name):
    net, prior, _ = load(folder, name, PARTICLES)
    data = probe(name, split)
    x = data.x
    z = prior.repeat(4, 1)
    n = len(x)
    response = net(torch.cat((z, x), 1))
    diff = net(torch.cat((z.roll(71, 0), x), 1))
    diversity = (diff - response).abs().mean(0) / data.variation

    # Change one condition at a time, retaining every prior row. A network
    # that ignores the music could still learn a good static scene sketch.
    generator = torch.Generator().manual_seed(241)
    style = torch.rand(n, 6, generator=generator) * 2 - 1
    reference = target(name, x, style)
    gains = []
    for band in [slice(0, 6), slice(6, 15), slice(15, 16)]:
        other = x.clone()
        other[:, band] = x[:, band].roll(137, 0)
        force = (target(name, other, style) - reference).abs().mean()
        changed = net(torch.cat((z, other), 1))
        gains.append(((response - changed).abs().mean() / force).item())
    # Test prior collapse at one fixed input, before interpolation or clipping.
    at_rest = net(torch.cat((prior, x[273].expand(PARTICLES, -1)), 1))
    distinct = torch.unique(at_rest, dim=0).size(0)
    if distinct != PARTICLES:
        raise ValueError(f"Only {distinct} distinct responses at a fixed cue")
    return {
        "min_style": diversity.min().item(),
        "max_style": diversity.max().item(),
        "scene": gains[0],
        "music": gains[1],
        "position": gains[2],
        "distinct": distinct,
        "clipped": (response.abs() > 1).float().mean().item(),
    }


def audit(folder, name="counterpoint"):
    meta, held = verify(folder, name)
    _, unseen = verify(folder, name, "reef")
    results = {"validation": validation(meta), "holdout": held, "unseen": unseen}
    results["reroll_ratio"] = check_motion(folder, name)
    results["instrument"] = instrument(folder, "holdout", name)
    results["new_score"] = instrument(folder, "reef", name)
    return meta, results


def compare(root, release, name="counterpoint"):
    trials = [
        (folder, *verify(folder, name))
        for folder in sorted(p.parent for p in root.glob(f"*/{name}.json"))
    ]
    if not trials:
        raise ValueError(f"Missing {name} trials")
    winner = min(trials, key=lambda row: (validation(row[1]), row[1]["steps"]))
    if winner[1]["sha256"] != verify(release, name)[0]["sha256"]:
        raise ValueError("Release does not match best validation score")
    print(
        "trial seed latent pack temporal steps selected validation W1 velocity variation aligned shuffled"
    )
    for folder, meta, held in trials:
        print(
            folder.name + ("*" if folder == winner[0] else ""),
            meta["seed"],
            meta["z_dim"],
            meta["pack"],
            meta["temporal"],
            meta["steps"],
            meta["selected"],
            f"{validation(meta):.7f}",
            *(
                f"{held[k]:.7f}"
                for k in ["w1", "velocity_error", "variation", "aligned", "shuffled"]
            ),
        )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--name", choices=["counterpoint", "calligraphy"], default="counterpoint"
    )
    p.add_argument("--trials", type=Path)
    p.add_argument("--models", type=Path, default=Path("models"))
    args = p.parse_args()
    torch.set_num_threads(1)
    if args.trials:
        compare(args.trials, args.models, args.name)
    else:
        meta, result = audit(args.models, args.name)
        print(meta["name"], meta["selected"], meta["sha256"])
        for k, value in result.items():
            print(k, value)

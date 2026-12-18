"""Compare direct checkpoints and test the music, momentum and latent controls.

Replay a full validation set for each challenger. Held-out diagnostics
never participate in the ranking. The checks use saved PGN3 bytes only.
"""

import argparse
import hashlib
from pathlib import Path

import inertia
import torch
from audit_crossings import probe, validation, verify
from audit_lightwriting import evaluate
from audition import load
from crossings import PARTICLES
from torch.nn.functional import cosine_similarity

NAMES = inertia.NAMES


@torch.no_grad()
def coherence(folder, name, split="holdout"):
    net, z, info = load(folder, name, PARTICLES)
    p = probe(name, split, info["condition_scale"])
    rows = z.repeat(4, 1)

    def run(x):
        return net(torch.cat((rows, x), dim=1))

    output = run(p.x)
    motion = output - run(p.past)
    position = cosine_similarity(
        output - output.mean(0), p.center - p.center.mean(0), dim=0
    )
    delta = cosine_similarity(motion, p.delta, dim=0)
    # D-only wave features should help the actual joint products. A
    # network can have a good marginal W1 and lose the turn on channel 2.
    if name in ("meniscus", "gesso"):
        return float(position.min()), None, None
    speed = p.delta.abs().mean(0)
    moving = speed > 0.0005
    return float(position.min()), float(delta[moving].min()), float(position[2])


def check_trial(path):
    data, stats = verify(path.parent, path.stem)
    if hashlib.sha256(path.read_bytes()).hexdigest() != data["sha256"]:
        raise ValueError(f"Corrupt export at {path}")
    if validation(data) != min(s for _, s in data["validation"]):
        raise ValueError(f"Invalid selection in {path}")
    return path.parent, data, stats


def matched(folder):
    """Same architecture, sampling stream and CPU. No competition for export."""
    print(
        "name seed critic checkpoint validation W1 velocity_error min_position_corr min_velocity_corr channel_2_corr sha256"
    )
    for name, variant in (
        ("systole", "phase"),
        ("samara", "phase"),
        ("cleave", "rate"),
    ):
        for seed in range(3):
            for trial in ("first", variant):
                path = folder / str(seed) / trial / (name + ".pgn")
                root, m, h = check_trial(path)
                expected = {
                    "name": name,
                    "seed": seed,
                    "steps": 4300,
                    "pack": 4,
                    "batch": 64,
                    "temporal": 3.2,
                    "z_dim": 6,
                    "condition_scale": 0.42,
                    "phase_critic": trial == "phase",
                    "balance_rate": trial == "rate",
                }
                if any(m.get(key, False) != value for key, value in expected.items()):
                    raise ValueError(f"Trial settings do not match at {path}")
                print(
                    name,
                    seed,
                    trial,
                    m["selected"],
                    f"{validation(m):.7f}",
                    f"{h['w1']:.5f}",
                    f"{h['velocity_error']:.5f}",
                    *(f"{v:.5f}" for v in coherence(root, name)),
                    m["sha256"],
                )


def compare(folder, models=None):
    print(
        "name trial scale phase_critic seed steps selected validation W1 speed_ratio velocity_error min_position_corr min_velocity_corr channel_2_corr balance_rate z_dim pack temporal sampling sha256"
    )
    for name in NAMES:
        candidates = [check_trial(p) for p in sorted(folder.glob(f"*/{name}.pgn"))]
        if not candidates:
            raise ValueError("No candidates for " + name)
        winner = min(candidates, key=lambda row: (validation(row[1]), row[1]["steps"]))
        if (
            models
            and (models / f"{name}.pgn").read_bytes()
            != (winner[0] / f"{name}.pgn").read_bytes()
        ):
            raise ValueError("Selected export differs for " + name)
        for candidate in candidates:
            root, info, h = candidate
            values = coherence(root, name)
            print(
                name,
                root.name + ("*" if candidate is winner else ""),
                info["condition_scale"],
                int(info.get("phase_critic", False)),
                info["seed"],
                info["steps"],
                info["selected"],
                f"{validation(info):.7f}",
                *(f"{h[key]:.5f}" for key in ("w1", "speed_ratio", "velocity_error")),
                *(f"{v:.5f}" if v is not None else "-" for v in values),
                int(info.get("balance_rate", False)),
                info["z_dim"],
                info["pack"],
                info["temporal"],
                info["sampling"],
                info["sha256"],
            )


@torch.no_grad()
def physical_inputs(folder):
    # Shuffle individual causes while the actor, prior, moment of the
    # music and every other coordinate remain exactly the same.
    print("name input correct_error shuffled_error response")
    for name in NAMES:
        groups = {}
        if name in inertia.SOURCES:
            groups = {"phase": range(6), "position": range(6, 9)}
        elif name in inertia.RESPONSES:
            groups = {"velocity": [3, 4, 10], "mass": [5, 6, 7, 8]}
        elif name in ("ligature", "binding"):
            groups = {"error": [0, 1], "pose": range(2, 11)}
        elif name == "stylus":
            groups = {
                "attacks": [0, 1, 2, 3, 15],
                "history": range(4, 12),
                "timbre": range(12, 15),
            }
        elif name in inertia.PICKUPS:
            groups = {"impression": range(8), "wire": range(8, 16)}
        elif name == "gesso":
            groups = {"light": range(8), "palette": range(8, 16)}
        else:
            groups = {"light": range(9)}
        net, z, info = load(folder, name, PARTICLES)
        p = probe(name, "holdout", info["condition_scale"])
        rows = z.repeat(4, 1)

        def mean(x, net=net, rows=rows):
            return torch.stack(
                [net(torch.cat((rows.roll(71 * i, 0), x), 1)) for i in range(8)]
            ).mean(0)

        target = mean(p.x)
        actual = (target - p.center).abs().mean()
        for label, columns in groups.items():
            x = p.x.clone()
            x[:, columns] = x.roll(163, 0)[:, columns]
            y = mean(x)
            shuffled = (y - p.center).abs().mean()
            difference = (y - target).abs().mean()
            if not shuffled > actual or not difference > 0.007:
                raise ValueError(f"Weak {label} response in {name}")
            print(name, label, f"{actual:.6f}", f"{shuffled:.6f}", f"{difference:.6f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", type=Path, default=Path("models"))
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--compare", type=Path, help="root containing one folder per training trial"
    )
    mode.add_argument(
        "--matched",
        type=Path,
        help="matched control and critic experiments under each seed",
    )
    parser.add_argument(
        "--exact",
        action="store_true",
        help="also compare the selected bytes with --models",
    )
    args = parser.parse_args()
    if args.exact and not args.compare:
        parser.error("--exact requires --compare")
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    if args.compare:
        compare(args.compare, args.models if args.exact else None)
    elif args.matched:
        matched(args.matched)
    else:
        evaluate(args.models, NAMES, True)
        physical_inputs(args.models)

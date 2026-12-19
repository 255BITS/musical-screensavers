"""Replay five full strands per cue at the player's spatial sampling rate.

Targets and nets have different style coordinates. Compare distributions at
fixed phase and fixed music. Never compare a particular style row to a target.
"""

import argparse
import json
import math
import subprocess
from pathlib import Path

import crossings
import numpy as np
import torch
from audition import load
from lightwriting import TRAILS, flight_table
from response import flight

CUES = 24
TAKES = 16
PARTICLES = CUES * TAKES
LANES = 5
KNOTS = 25


def fan(name, split):
    """Visit all 384 distinct prior indices once per lane over 24 musical cues."""
    rng = torch.Generator().manual_seed({"valid": 723, "holdout": 863}[split])
    now, _ = crossings.draw(name, split, rng, CUES)
    signs = ((torch.arange(CUES) // 2) % 2) * 2 - 1
    hands = (torch.arange(CUES) % 2) * 2 - 1
    lane = torch.arange(LANES) * 0.5 - 1
    cues = now[:, None, None, :].expand(-1, LANES, KNOTS, -1).clone()
    cues[..., :6] = flight_table()
    cues[..., 6] = lane[:, None]
    cues[..., 7] = hands[:, None, None] * lane[:, None]
    rows = torch.arange(PARTICLES).view(CUES, TAKES)
    # passage adds 131 at release. Invert just that offset when choosing the
    # seed. The player still owns the wrap around the end of each bank.
    seeds = (rows[:, 0] - 131 * (now[:, 9] > 0).long()) % PARTICLES
    player = [
        {
            "geometry": x[8:].tolist(),
            "seed": seed.item(),
            "hand": h.item(),
            "sign": s.item(),
        }
        for x, seed, h, s in zip(now, seeds, hands, signs)
    ]
    rows = (rows.T[:, :, None] + 103 * torch.arange(LANES)) % PARTICLES
    return cues, rows, player, rng


def interpolate(q):
    data = torch.empty((*q.shape[:-2], 2 * KNOTS - 1, q.shape[-1]))
    data[..., ::2, :] = q
    data[..., 1::2, :] = (q[..., :-1, :] + q[..., 1:, :]) * 0.5
    return data


def projection(cues, q):
    # Flight() also runs in the training loop. Rebuild the arc between
    # table entries because the player interpolates attributes before sin.
    x = interpolate(cues)
    x[..., 1] = 2 * torch.sin(math.pi * 0.5 * (x[..., 0] + 1)) - 1
    x[..., -1, 1] = -1
    u = interpolate(q)
    return flight(x.flatten(0, 2), u.flatten(1, 3)).reshape(*u.shape[:-1], 4)


def player_check(folder, meta, cases, paths):
    request = {
        "folder": str(folder),
        "name": meta["name"],
        "sha256": meta["sha256"],
        "cues": cases,
    }
    raw = subprocess.check_output(
        ["node", str(Path(__file__).with_suffix(".mjs"))],
        input=json.dumps(request).encode(),
    )
    # First style for every case, centre and two different grain phases.
    centre, orbit = paths[0].chunk(2, -1)
    angle = 1.32 * 0.47 + math.tau * 0.13
    along, across = orbit.unbind(-1)
    spun = torch.stack(
        (
            along * math.cos(angle) + across * math.sin(angle),
            across * math.cos(angle) - along * math.sin(angle),
        ),
        -1,
    )
    expected = torch.stack((centre, centre + orbit, centre + 0.37 * spun), -2)
    js = np.frombuffer(raw, dtype="<f8").reshape(expected.shape)
    np.testing.assert_allclose(js, expected.numpy(), atol=5e-6, rtol=0)
    return float(abs(js - expected.numpy()).max())


def measure(p):
    # Quadrature makes the squared norm exactly the average squared
    # displacement over a full turn of a grain with scatter=1. No phase
    # is privileged. Use whole knots so second differences reflect bends.
    centre = p.mean(0)
    speed = p.diff(dim=-2)
    bend = speed.diff(dim=-2)
    return {
        "rms": p.square().sum(-1).mean().sqrt().item(),
        "speed": speed.square().sum(-1).mean().sqrt().item(),
        "bend": bend.square().sum(-1).mean().sqrt().item(),
        "tail": torch.quantile(speed.norm(dim=-1), 0.99).item(),
        "variation": (p - centre).square().sum(-1).mean().sqrt().item(),
    }


@torch.no_grad()
def replay(name, folders, split, *, check=True):
    cues, rows, player, rng = fan(name, split)
    # Draw the same six target coordinates for the full length of a strand.
    # Antithetic draws reduce the noise in the target mean.
    styles = 2 * torch.rand((TAKES // 2, CUES, LANES, 1, 6), generator=rng) - 1
    styles = torch.cat((styles, -styles)).expand(-1, -1, -1, KNOTS, -1)
    x = cues.expand(TAKES, -1, -1, -1, -1)
    target = crossings.target(name, x.reshape(-1, 16), styles.reshape(-1, 6))
    reference = projection(cues, target.reshape(*x.shape[:-1], 8))[..., ::2, :]
    base = measure(reference)
    results = {"target": base}
    for folder in folders:
        net, prior, meta = load(folder, name, PARTICLES)
        style = prior[rows].unsqueeze(3).expand(-1, -1, -1, KNOTS, -1)
        args = torch.cat((style, x.clamp(-1, 1) * meta["condition_scale"]), -1)
        q = net(args.reshape(-1, args.shape[-1])).clamp(-1, 1).view(*args.shape[:-1], 8)
        full = projection(cues, q)
        paths = full[..., ::2, :]
        delta = paths.mean(0) - reference.mean(0)
        data = measure(paths)
        data.update(
            sha256=meta["sha256"],
            drift=delta.square().sum(-1).mean().sqrt().item(),
            velocity_error=delta.diff(dim=-2).square().sum(-1).mean().sqrt().item(),
        )
        if check:
            data["player_max_error"] = player_check(folder, meta, player, full)
        results[str(folder)] = data
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folders", nargs="+", type=Path)
    parser.add_argument("--names", nargs="+", choices=TRAILS, default=TRAILS)
    parser.add_argument("--split", choices=("valid", "holdout"), default="valid")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    results = {}
    for name in args.names:
        folders = [f for f in args.folders if (f / (name + ".pgn")).is_file()]
        if not folders:
            parser.error("No weight file found for " + name)
        data = replay(name, folders, args.split)
        print(
            name, "centre velocity speed bend p99 variation (ratios for the last four)"
        )
        for k, row in data.items():
            if k != "target":
                ratios = (
                    row[m] / data["target"][m]
                    for m in ("speed", "bend", "tail", "variation")
                )
                print(
                    Path(k).name,
                    *(
                        f"{v:.5f}"
                        for v in (row["drift"], row["velocity_error"], *ratios)
                    ),
                )
        results[name] = data
    if args.out:
        args.out.write_text(
            json.dumps(
                {"split": args.split, "results": results}, indent=2, allow_nan=False
            )
            + "\n"
        )


if __name__ == "__main__":
    main()

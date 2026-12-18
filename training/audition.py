"""Read-only comparison and validation of conditional ParticleGAN checkpoints."""

import argparse
import hashlib
import json
import struct
from pathlib import Path

import lightwriting
import numpy as np
import torch
from response import CHANNELS, FEATURES, NAMES, H, N, Probe, network, score_rows

EXPERIMENTS = {
    "solo": (1, False),
    "pairs": (2, False),
    "distance": (2, True),
    "quartet": (4, False),
    "octet": (8, False),
}


@torch.no_grad()
def load(folder, name, count=N):
    meta = json.loads((folder / f"{name}.json").read_bytes())
    data = (folder / f"{name}.pgn").read_bytes()
    width = meta["z_dim"]
    channels = 12 if name == "segue" else CHANNELS
    hidden = 32 if name in ("counterpoint", "calligraphy", *lightwriting.SOURCES) else H
    if (
        hashlib.sha256(data).hexdigest() != meta["sha256"]
        or data[:12] != struct.pack("<4sHHHH", b"PGN3", hidden, count, width, channels)
        or meta["out_dim"] != channels
        or meta["count"] != count
        or meta["hidden"] != hidden
        or meta["condition_dim"] != FEATURES
        or meta["name"] != name
    ):
        raise ValueError(f"Bad header or checksum for {name}")
    net = network(width + FEATURES, channels, 0, hidden)
    prior = torch.empty(count, width)
    raw = torch.tensor(np.frombuffer(data, offset=12, dtype="<f4"))
    cursor = 0
    for p in [prior, *net.parameters()]:
        end = cursor + p.numel()
        p.copy_(raw[cursor:end].view_as(p))
        cursor = end
    if cursor != len(raw):
        raise ValueError(f"Unexpected tail for {name}")
    return net, prior, meta


@torch.no_grad()
def check(folder, name, split="holdout"):
    net, prior, meta = load(folder, name)
    test = Probe(name, split)
    metrics = test.test(net, prior)
    for k, v in metrics.items():
        if split == "holdout" and not np.allclose(v, meta["holdout"][k], atol=0.00002):
            raise ValueError(f"Evaluation changed for {name} {k}")
    aligned = np.mean(metrics["aligned"])
    spread = sum(metrics["variation"]) / sum(metrics["expected"])
    # Audit the response at a fixed condition. A few tightly coupled
    # knobs should not account for nearly all the movement.
    ranks = []
    unique = N
    for x in score_rows(split)[::73]:
        y = net(torch.cat((prior, x.expand(N, -1)), 1))
        unique = min(unique, len(torch.unique(y, dim=0)))
        eig = torch.linalg.eigvalsh(torch.cov(y.T)).clamp_min(1.0e-10)
        p = eig / eig.sum()
        ranks.append(torch.exp(-(p * p.log()).sum()).item())
    print(
        f"{name:11} {meta['z_dim']:2} {meta['pack']:2} {int(meta.get('distance', False))} "
        f"{meta['selected']:4} {dict(meta['validation'])[meta['selected']]:8.5f} "
        f"{metrics['w1']:8.5f} {metrics['center_error']:7.4f} {aligned:7.3f} "
        f"{metrics['shuffled']:8.3f} {spread:6.3f} {np.mean(ranks):5.2f} {unique:4}",
        flush=True,
    )


def compare(root):
    for name in NAMES:
        best = {}
        for kind, (pack, distance) in EXPERIMENTS.items():
            for width in (6, 8):
                path = root / kind / f"z{width}"
                meta = json.loads((path / f"{name}.json").read_bytes())
                if (
                    meta["pack"],
                    meta.get("distance", False),
                    meta["z_dim"],
                    meta["steps"],
                ) != (pack, distance, width, 6000):
                    raise ValueError(f"Mismatched experiment {path}/{name}")
                best[path] = dict(meta["validation"])[meta["selected"]]
                check(path, name)
        print("selected", name, min(best, key=best.get).relative_to(root))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--models", type=Path, default=Path("models"))
    group.add_argument("--compare", type=Path)
    parser.add_argument(
        "--reef",
        action="store_true",
        help="also check a score composed after selection",
    )
    args = parser.parse_args()
    if args.reef and args.compare:
        parser.error("use the external score only after selecting the models")
    torch.set_num_threads(1)
    print(
        "model        z  k D step    valid       W1  center   align  shuffle spread  rank rows"
    )
    if args.compare:
        compare(args.compare)
    else:
        for n in NAMES:
            check(args.models, n)
        if args.reef:
            print("Electric Reef")
            for n in NAMES:
                check(args.models, n, "reef")

"""Measure a PGN1 generator on a wire outline. These tests make no updates."""

import argparse
from pathlib import Path

import numpy as np
import torch
from measure import load_generator
from train import NAMES, wire


def distances(points, segments):
    """Distances from lights to segments and from equal-length bins to lights."""
    start, end = segments[:, 0].astype(float), segments[:, 1].astype(float)
    vec = end - start
    length = np.linalg.norm(vec, axis=1)
    keep = length > 0
    start, end, vec, length = (x[keep] for x in (start, end, vec, length))
    arc = np.cumsum(length)
    centers = (np.arange(8192) + 0.5) / 8192 * arc[-1]
    idx = np.searchsorted(arc, centers)
    samples = end[idx] - vec[idx] * ((arc[idx] - centers) / length[idx])[:, None]
    delta = points[:, None, :] - start[None, :, :]
    u = np.clip((delta * vec).sum(axis=2) / (length**2), 0, 1)
    off = np.sqrt(((delta - vec * u[:, :, None]) ** 2).sum(axis=2)).min(axis=1)
    line = samples[:, 0] + 1j * samples[:, 1]
    lights = points[:, 0].astype(float) + 1j * points[:, 1].astype(float)
    gaps = np.hstack(
        [np.abs(block[:, None] - lights[None, :]).min(axis=1) for block in np.array_split(line, 32)]
    )
    return off, gaps


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--models", default=Path("models"), type=Path)
    parser.add_argument("--names", nargs="+", choices=NAMES, default=NAMES)
    parser.add_argument("--radius", type=float, default=0.036)
    args = parser.parse_args()
    torch.set_num_threads(1)
    print("model         step     W1   unique  near wire  outline lit")
    for name in args.names:
        points, meta = load_generator(args.models, name)
        unique = len(np.unique(points, axis=0))
        print(f"{name:<12} {meta['selected']:5d}  {meta['holdout_w1'][-1]:.5f}  {unique:4d}", end="")
        path = wire(name)
        if path is None:
            print("   (no wire)")
            continue
        off, gaps = distances(points, path[0].numpy())
        print(f"  {(off <= args.radius).mean():8.2%}  {(gaps <= args.radius).mean():10.2%}", flush=True)

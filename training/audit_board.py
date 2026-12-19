"""Measure a travelling front after the player builds its two 3D textures.

Use whole scenes reserved by soundboard.mjs. Compare texture readback with
the measured routes, comparing smooth sampling with the older Canvas sampler.
No training cells, display captures or tuned styles enter either comparison.
"""

import argparse
import json
import struct
import subprocess
from pathlib import Path

import numpy as np
import torch
from lightwriting import readings, target
from torch.nn.functional import grid_sample


def board(folder, split, count):
    data = subprocess.check_output(
        ["node", Path(__file__).with_name("board.mjs"), folder, split, str(count)]
    )
    n, k, d, h, w = struct.unpack_from("<5I", data)
    if k != count or len(data) != 20 + n * k * 8 * d * h * w:
        raise ValueError("Wrong number of board cells")
    raw = np.frombuffer(data, dtype="u1", offset=20).reshape(n, k, 2, d, h, w, 4)
    a, b = (torch.tensor(raw[:, :, i]).float() / 255 for i in range(2))
    return torch.cat((a[..., :3], b[..., :3], a[..., 3:], b[..., 3:]), -1)


def listen(fields, light, linear):
    """Sample each site with the player filter or the old nearest-cell rule."""
    n, k, d, h, w, channels = fields.shape
    if light.shape != (n, 18, 32):
        raise ValueError("Mismatched board count")
    y = (torch.arange(18) + 0.5) / 18
    x = (torch.arange(32) + 0.5) / 32
    if linear:
        # OpenGL clamp-to-edge sampling. The first and last depth
        # *centres* represent completely dark and completely white.
        z = (0.5 + (d - 1) * light) / d
        site = torch.stack(torch.broadcast_tensors(x, y[:, None], z), -1)
        at = (2 * site - 1).repeat_interleave(k, 0).unsqueeze(1)
        values = fields.reshape(n * k, d, h, w, channels).movedim(-1, 1)
        samples = grid_sample(values, at, padding_mode="border", align_corners=False)
        return samples.movedim(1, -1).reshape(n, k, 18, 32, channels)
    index = ((d - 1) * light + 0.5).long() * h * w
    index += (y[:, None] * h).long() * w + (x * w).long()
    return (
        fields.flatten(2, 4)
        .gather(2, index.reshape(n, 1, -1, 1).expand(-1, k, -1, channels))
        .reshape(n, k, 18, 32, channels)
    )


def reference(split, count):
    x, y = readings("soundboard", split).split((16, 8), 1)
    light = (0.5 + 0.5 * x[:, 13]).reshape(-1, 18, 32)
    rng = torch.Generator().manual_seed(3859 if split == "valid" else 3893)
    hand = 2 * torch.rand(count, 6, generator=rng) - 1
    direct = target(
        "soundboard",
        x.repeat(count, 1),
        hand.repeat_interleave(len(x), 0),
        y.repeat(count, 1),
    )
    raw = direct.reshape(count, -1, 18, 32, 8).transpose(0, 1)
    bias = raw.new_tensor([0.49] * 3 + [0.58] * 3 + [0.5] * 2)
    gain = raw.new_tensor([0.72] * 3 + [0.51] * 3 + [0.5] * 2)
    return light, (bias + gain * raw).clamp(0, 1)


def slopes(time):
    return torch.cat([time.diff(dim=i).flatten(1, 2) for i in (1, 2)], 1)


def measure(got, real):
    # No known one-to-one assignment of GAN rows to the reference styles.
    # Compare the distributions in each cell and the mean wavefronts.
    cost = (got.sort(1).values - real.sort(1).values).abs().mean((0, 1, 2, 3))
    played = slopes(got.mean(1)[..., :3])
    route = slopes(real.mean(1)[..., :3])
    active = route.abs() >= 0.015
    return {
        "arrival": cost[:3].mean().item(),
        "strength": cost[3:6].mean().item(),
        "direction": cost[6:].mean().item(),
        "slope": (played - route).abs().mean().item(),
        "agreement": ((played * route)[active] > 0).float().mean().item(),
        "contrast": (played.abs().mean() / route.abs().mean()).item(),
        "spread": (got.std(1).mean() / real.std(1).mean()).item(),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", type=Path, nargs="+")
    parser.add_argument("--split", choices=("valid", "holdout"), default="valid")
    parser.add_argument(
        "--styles", type=int, default=64, choices=range(2, 385), metavar="N"
    )
    args = parser.parse_args()
    torch.set_num_threads(1)
    light, real = reference(args.split, args.styles)
    for folder in args.models:
        rendered = board(folder, args.split, args.styles)
        for mode in ("linear", "nearest"):
            values = listen(rendered, light, mode == "linear")
            print(
                json.dumps(
                    dict(
                        folder=str(folder),
                        split=args.split,
                        scenes=len(light),
                        styles=args.styles,
                        sampler=mode,
                        **measure(values, real),
                    ),
                    allow_nan=False,
                ),
                flush=True,
            )

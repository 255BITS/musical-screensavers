"""Do the relay's predicted endpoints find light on unseen renders?

Hold the anchor, prior, score, jitter and evaluation pixels fixed. Compare
the intended cue with a different scene's lighting, then with the original
grid alone. Use the trained generator unchanged in both learned runs.
"""

import argparse
from pathlib import Path

import numpy as np
import torch
from audition import load
from crossings import PARTICLES, observations, pairs
from relay import CELLS, COLS, ROWS, renders, scene_names, tables


def sample(image, scene, xy):
    """Bilinear sampling of averaged low resolution RGB frames."""
    pos = (xy * torch.tensor([80.0, 45.0]) - 0.5).clamp_min(0)
    p = pos.long()
    xa, ya = p.unbind(1)
    xb = (xa + 1).clamp_max(79)
    yb = (ya + 1).clamp_max(44)
    f = pos - p
    return torch.lerp(
        torch.lerp(image[scene, ya, xa], image[scene, ya, xb], f[:, 0]),
        torch.lerp(image[scene, yb, xa], image[scene, yb, xb], f[:, 0]),
        f[:, 1],
    )


@torch.no_grad()
def compare(folder, directory, split="holdout"):
    net, z, _ = load(folder, "relay", PARTICLES)
    features, labels = tables()
    count = len(features)
    scores = observations("sound", split)
    fresh = split == "afterimages"
    selected = pairs("holdout" if fresh else split)
    src, dst = selected.repeat_interleave(2 * CELLS, 0).unbind(1)
    rows = len(src)
    lane = torch.arange(rows) % CELLS
    scale = torch.tensor([COLS, ROWS])
    anchor = torch.stack((lane % COLS, lane // COLS), 1) + 0.5
    rng = torch.Generator().manual_seed(76131 if fresh else 76130)
    music = scores[torch.randint(len(scores), (rows // (2 * CELLS),), generator=rng)]
    z1, z2 = z[torch.randint(len(z), (2, rows), generator=rng)]
    prior = torch.lerp(z1, z2, 0.12)
    jitter = 0.65 * (torch.rand(rows, 2, generator=rng) - 0.5)
    seeds = ({"valid": 8831, "holdout": 4106, "afterimages": 9307}[split],)
    xy = 2 * anchor / scale - 1
    full = music.repeat_interleave(2 * CELLS, 0)

    def play(view, offset):
        a = features[(src + offset) % count, view, lane]
        b = features[(dst + offset) % count, view, lane]
        data = torch.cat((prior, a, b, xy, full), 1)
        return net(data)[:, :4]

    for view, engine in enumerate(("gl", "canvas")):
        light = []
        sources = [directory / f"{engine}-{seed}.json" for seed in seeds]
        for images in renders(sources, scene_names()):
            y = images.astype(float) @ [0.25, 0.59, 0.16]
            light.append(y.mean(0))
        image = torch.tensor(np.stack(light), dtype=torch.float32)

        expected = torch.cat([labels[s, view, lane, :2] for s in (src, dst)], 1).tanh()
        actual = play(view, 0)
        control = play(view, count // 2)
        results = {
            "anchor": torch.zeros_like(actual),
            "unrelated": control,
            "matched": actual,
        }
        for i, (side, which) in enumerate([("from", src), ("to", dst)]):
            print(engine, split, side, rows, "endpoints")
            index = slice(2 * i, 2 * i + 2)
            for k, coords in results.items():
                uv = ((anchor + jitter + 0.93 * coords[:, index]) / scale).clamp(
                    0.008, 0.992
                )
                mean = sample(image, which, uv).mean().item()
                err = (
                    (coords[:, index] - expected[:, index])
                    .square()
                    .mean()
                    .sqrt()
                    .item()
                )
                print(f"  {k:10} luma {mean:6.2f}  offset RMSE {err:.4f}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--models", type=Path, default=Path("models"))
    parser.add_argument(
        "--split", choices=("valid", "holdout", "afterimages"), default="holdout"
    )
    args = parser.parse_args()
    torch.set_num_threads(1)
    compare(args.models, args.directory, args.split)

"""Test thin-ring coverage in unchanged exports of ParticleGAN.

Hold generator, prior, initialization, training budget and sampling fixed.
Vary only the training observation, then repeat a width-matched comparison
on two additional streams of real examples.
"""

import argparse
import subprocess
import sys
from pathlib import Path

import numpy as np
from letterpress import Mark, replay, validate

RING, DOT = "roman176", "roman183"
STREAMS = (1729, 917, 3431)
VIEWS = ("point", "matched", "polar", "radial", "blank", "belt", "flat", "ripple")


def pairs():
    for view in VIEWS:
        yield STREAMS[0], view, (RING, DOT) if view in VIEWS[:3] else (RING,)
    for seed in STREAMS[1:]:
        for view in ("flat", "ripple"):
            yield seed, view, (RING,)


def check(path, bitmap, name, view, seed):
    meta = validate(path, bitmap)
    if (
        meta["name"] != name
        or meta.get("critic", "point") != view
        or meta["steps"] != 4200
        or meta["stream_seed"] != seed
        or meta["recipe_options"]["rhbi_thermal_tau"] != 0.00525
        or meta["rim"] != 0.27
        or meta["stroke_bias"] != 0
        or meta["strata"] != meta["batch"]
        or meta["warmup"] != 0
        or meta["prior_sigma"] != 0
    ):
        raise ValueError(f"Wrong experimental conditions in {path}")
    points = replay(path.with_suffix(".pgn").read_bytes())
    radius = np.linalg.norm(points, axis=1)
    print(
        name,
        seed,
        view,
        meta["selected"],
        meta["holdout_w1"][1],
        meta["coverage"],
        meta["precision"],
        meta["print_coverage"],
        meta["distinct"],
        f"{radius.mean():.5f}",
        f"{radius.std():.5f}",
    )
    return meta


def plot(path, folder, bitmap, scores):
    """Draw all the points, to the same scale, for the first paired comparison."""
    import torch

    sample = Mark(bitmap, None, rim=0.27).sampler(RING, stratified=True)
    target = sample(2048, torch.Generator().manual_seed(740618)).numpy()
    panels = [("Ink sample", "#d4d9ec", target, "Training distribution")]
    for view, label, colour in [
        ("flat", "Control", "#ffbb94"),
        ("ripple", "Radial cues", "#80e6d2"),
    ]:
        file = folder / str(STREAMS[0]) / view / (RING + ".pgn")
        points = replay(file.read_bytes())
        coverage = scores[RING, STREAMS[0], view]["coverage"]
        panels.append((label, colour, points, f"{coverage:.1%} grid coverage"))
    svg = [
        (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 432" '
            'width="1080" height="432" role="img" aria-labelledby="title desc">'
        ),
        '<title id="title">ParticleGAN and the width of a degree sign</title>',
        (
            '<desc id="desc">Each panel shows 2,048 points. The control collapses '
            "toward a narrow circle. Radial cues recover much of the original width.</desc>"
        ),
        '<rect width="1080" height="432" rx="12" fill="#101626"/>',
        '<g text-anchor="middle" font-family="DejaVu Sans, sans-serif">',
    ]
    for i, (name, ink, points, note) in enumerate(panels):
        assert points.shape == (2048, 2)
        sd = np.linalg.norm(points, axis=1).std()
        svg.extend(
            [
                f'<g transform="translate({180 + i * 360},199)" fill="{ink}">',
                f'<text y="-153" font-size="24" font-weight="bold">{name}</text>',
                (
                    '<path fill="none" stroke="currentColor" stroke-linecap="round" '
                    f'stroke-width="2.55" color="{ink}" stroke-opacity=".9" d="'
                ),
            ]
        )
        svg.extend(f"M{151 * x:.2f} {151 * y:.2f}h.01" for x, y in points)
        svg.extend(
            [
                '"/>',
                f'<text y="175" font-size="21" fill="#fff">{note}</text>',
                f'<text y="206" font-size="18" fill="#b6bfd6">Radius SD {sd:.4f}</text>',
                "</g>",
            ]
        )
    path.write_text("\n".join([*svg, "</g>", "</svg>", ""]), encoding="utf-8")


def main():
    import torch

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--masks", type=Path, default=Path("build/marks.npz"))
    parser.add_argument("--plot", type=Path, help="Save the first comparison as SVG")
    parser.add_argument("--out", type=Path, default=Path("build/rings"))
    parser.add_argument("--run", action="store_true", help="Train before measuring")
    args = parser.parse_args()
    if args.run:
        for seed, view, names in pairs():
            subprocess.run(
                [
                    sys.executable,
                    "-B",
                    str(Path(__file__).with_name("letterpress.py")),
                    "--masks",
                    str(args.masks),
                    "--names",
                    *names,
                    "--steps",
                    "4200",
                    "--rim",
                    "0.27",
                    "--tau",
                    "0.00525",
                    "--stream-seed",
                    str(seed),
                    "--critic",
                    view,
                    "--out",
                    str(args.out / str(seed) / view),
                ],
                check=True,
                stdout=sys.stderr,
            )
    scores = {}
    with np.load(args.masks) as masks:
        # A separate reference sample never participates in fitting or selection.
        rng = torch.Generator().manual_seed(740618)
        for name in [RING, DOT]:
            data = Mark(masks[name], None, rim=0.27).sampler(name)(131072, rng)
            r = np.linalg.norm(data.numpy().astype(np.float64), axis=1)
            print(
                name,
                "reference radius mean and SD",
                f"{r.mean():.5f}",
                f"{r.std():.5f}",
            )
        print(
            "mark stream view step test_W1 coverage precision print distinct mean_radius radius_sd"
        )
        for seed, view, names in pairs():
            for name in names:
                path = args.out / str(seed) / view / (name + ".json")
                scores[name, seed, view] = check(path, masks[name], name, view, seed)
        if args.plot:
            plot(args.plot, args.out, masks[RING], scores)
    for view in ["flat", "ripple"]:
        rows = [scores[RING, seed, view] for seed in STREAMS]
        print(
            view,
            "mean ring coverage, precision and test W1",
            *(
                f"{np.mean([r[k] for r in rows]):.5f}"
                for k in ("coverage", "precision")
            ),
            f"{np.mean([r['holdout_w1'][1] for r in rows]):.7f}",
        )


if __name__ == "__main__":
    main()

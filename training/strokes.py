"""Separate the effects of ink sampling and critic inputs on the numero sign."""

import argparse
import json
import re
import subprocess
import sys
from itertools import product
from pathlib import Path

import numpy as np
from inkcheck import islands
from letterpress import replay, validate

STREAMS = (1729, 917, 3431)
WEIGHTS = (0, 1.19)
VIEWS = ("null4", "xy")
NAME = "roman8470"


def rejected(output):
    # A rejected generator has no exported PGN1 to measure. Retain the
    # independent score, without weakening the release gate for this study.
    scores = re.findall(r"^roman8470 independent W1 (\[.*?\])$", output, re.MULTILINE)
    if len(scores) == 1 and "insufficient coverage for roman8470" in output:
        w1 = json.loads(scores[0])[1]
        if w1 > 0.022:
            return w1
    raise ValueError("Expected one rejected generator with a measured W1")


def check(folder, mask, seed, weight, view):
    report = validate(folder / (NAME + ".json"), mask)
    if (
        report["name"] != NAME
        or report["critic"] != view
        or report["stream_seed"] != seed
        or report["stroke_bias"] != weight
        or report["rim"] != 0.20
        or report["steps"] != 4300
        or report["strata"] != report["batch"]
        or report["prior_sigma"] != 0
        or report["warmup"] != 0
        or report["recipe_options"]["rhbi_thermal_tau"] != 0.0105
    ):
        raise ValueError(f"Wrong experimental conditions in {folder}")
    prefix = report["ink"]["32"]
    return (
        report["selected"],
        report["distinct"],
        prefix["min_grains"],
        prefix["weakest"],
        prefix["total"],
        report["coverage"],
        report["precision"],
        report["holdout_w1"][1],
    )


def plot(path, folder, bitmap):
    """Focus on the stream with the weakest weighted control."""
    seed = 917
    labels, count = islands(bitmap)
    # This is the isolated horizontal stroke of the verified Noto mask.
    lengths = np.bincount(labels.ravel())[1:]
    bar = np.argmin(lengths) + 1
    y, x = np.nonzero(labels == bar)
    if count != 3 or len(x) != 116 or np.ptp(y) != 1 or np.ptp(x) != 57:
        raise ValueError("Unexpected shape of the numero sign")
    corner = np.array([min(x), min(y)])
    cells = np.stack((x, y), axis=1)
    svg = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 440" width="1080" height="440" role="img" aria-labelledby="title desc">',
        '<title id="title">A close look at the bar in the numero sign</title>',
        '<desc id="desc">Three samples of 478 points from the player. The bar gains points with weighted ink sampling and spatial observations.</desc>',
        '<rect width="1080" height="440" rx="12" fill="#101626"/>',
        '<g text-anchor="middle" font-family="DejaVu Sans, sans-serif">',
    ]
    cases = [
        (0, "null4", "Ordinary sampling", "#ffac85"),
        (1.19, "null4", "Stroke weighting", "#f8d083"),
        (1.19, "xy", "Weighting + spatial cues", "#80e6d2"),
    ]
    for j, (weight, view, name, colour) in enumerate(cases):
        root = folder / str(seed) / str(weight) / view
        report = check(root, bitmap, seed, weight, view)
        raw = replay((root / (NAME + ".pgn")).read_bytes())
        # Prefix at 32 px for this mask. Verify against the independent audit.
        rows = (np.arange(478) * 1301) % 2048
        points = (raw[rows] / 1.7 + 0.5) * bitmap.shape[::-1]
        indices = np.floor(points).astype(int)
        selected = ((indices >= corner) & (indices < corner + [58, 2])).all(axis=1)
        marks = points[selected] - corner
        distance = np.abs(cells[:, None, :] - indices[selected]).max(axis=2)
        covered = distance.min(axis=1) <= 7
        if (len(marks), round(float(covered.mean()), 6)) != report[2:4]:
            raise ValueError("The isolated bar must match the audited component")
        svg.extend(
            [
                f'<g transform="translate({180 + j * 360},0)">',
                f'<text y="44" fill="#f6f4ec" font-size="22">{name}</text>',
                '<g transform="translate(-139,76) scale(1.5)">',
            ]
        )
        for mask, ink, radius in (
            (~selected, "#c6cde5", 1.17),
            (selected, colour, 1.5),
        ):
            dots = "".join(f"M{u:.2f} {v:.2f}h.01" for u, v in points[mask])
            svg.append(
                f'<path d="{dots}" fill="none" stroke="{ink}" stroke-linecap="round" stroke-width="{radius * 2}" opacity=".85"/>'
            )
        svg.extend(
            [
                f'<rect x="{corner[0] - 4}" y="{corner[1] - 5}" width="66" height="12" rx="3" stroke="{colour}" fill="none"/>',
                "</g>",
                f'<path d="M38 274L-145 327M137 274L145 327" stroke="{colour}" stroke-opacity=".38"/>',
                '<g transform="translate(-145,332)">',
                '<rect width="290" height="10" fill="#48435a"/>',
            ]
        )
        patch = "".join(f"M{5 * u} {5 * v}h5v5h-5Z" for u, v in cells[covered] - corner)
        hits = "".join(f"M{5 * u:.2f} {5 * v:.2f}h.01" for u, v in marks)
        svg.extend(
            [
                f'<path d="{patch}" fill="{colour}" fill-opacity=".49"/>',
                f'<path d="{hits}" fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round"/>',
                "</g>",
                f'<text y="394" fill="{colour}" font-size="20">{len(marks)} points · {covered.mean():.1%} covered</text>',
                "</g>",
            ]
        )
    svg.extend(["</g>", "</svg>"])
    path.write_text("\n".join(svg) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--masks", type=Path, default=Path("build/marks.npz"))
    parser.add_argument("--out", type=Path, default=Path("build/strokes"))
    parser.add_argument("--plot", type=Path, help="Save the bar comparison as SVG")
    parser.add_argument("--run", action="store_true", help="Train before measuring")
    args = parser.parse_args()
    with np.load(args.masks) as masks:
        mask = masks[NAME]
    print("U+2116, 32 px, one generator and one prior per run")
    print(
        "stream weight view step distinct min_grains weakest total grid precision test_W1"
    )
    for weight, view in product(WEIGHTS, VIEWS):
        values = []
        for seed in STREAMS:
            folder = args.out / str(seed) / str(weight) / view
            if args.run:
                process = subprocess.run(
                    [
                        sys.executable,
                        "-B",
                        str(Path(__file__).with_name("letterpress.py")),
                        "--masks",
                        str(args.masks),
                        "--names",
                        NAME,
                        "--steps",
                        "4300",
                        "--rim",
                        "0.20",
                        "--stroke-bias",
                        str(weight),
                        "--critic",
                        view,
                        "--stream-seed",
                        str(seed),
                        "--out",
                        str(folder),
                    ],
                    check=False,
                    text=True,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                )
                print(process.stdout, file=sys.stderr, end="")
                if process.returncode:
                    rejected(process.stdout)
                    folder.mkdir(parents=True, exist_ok=True)
                    (folder / "rejected.txt").write_text(process.stdout)
            if not (folder / (NAME + ".json")).exists():
                value = rejected((folder / "rejected.txt").read_text())
                print(seed, weight, view, "rejected – – – – – –", value)
                continue
            row = check(folder, mask, seed, weight, view)
            print(seed, weight, view, *row)
            values.append(row[2:])
        if len(values) == len(STREAMS):
            print(
                "mean",
                weight,
                view,
                "– –",
                *(f"{x:.6f}" for x in np.mean(values, axis=0)),
            )
    if args.plot:
        plot(args.plot, args.out, mask)


if __name__ == "__main__":
    main()

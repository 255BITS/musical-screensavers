"""Show whether the diagonals printed as a band of dots or a pair of wires."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from letterpress import open_book, replay, stroke_axes

COLUMNS = ("gravity", "rank-control", "global-ranks")
NAMES = ("grotesk47", "grotesk92")


def clouds(name, raw, axes, color, expected):
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError("Changed export for " + name)
    xy = replay(raw)
    if len(np.unique(xy, axis=0)) != 2048:
        raise ValueError("Expected 2,048 distinct points")
    # Show the same 2,048 rows in the two frames without downsampling.
    # Use the mask axes for all three clouds. Fitting axes to each output
    # would make a vanishing stroke look as wide as a successful one.
    z = xy @ axes
    if np.max(abs(z)) > 2.16 or np.max(abs(xy)) > 1.15:
        raise ValueError("Increase the plotting limits before drawing")
    locations = np.stack((151 + 65 * z[:, 1], 95 + 28 * z[:, 0]), -1)
    # Training coordinates are square. Restore the type mask's aspect.
    small = np.stack((260 + 18 * xy[:, 0], 200 + 34 * xy[:, 1]), -1)

    def dots(coords, diameter, opacity):
        data = "".join(f"M{x:.2f},{y:.2f}h.001" for x, y in coords)
        return f'<path stroke="{color}" stroke-width="{diameter}" stroke-opacity="{opacity}" stroke-linecap="round" fill="none" d="{data}"/>'

    return dots(locations, 1.66, 0.74) + dots(small, 0.78, 0.53)


def figure(args, masks):
    records = json.loads(args.ledger.read_bytes())
    previous, _ = open_book(masks, args.baseline)
    out = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="807" viewBox="0 0 1024 807" role="img" aria-labelledby="title desc">',
        '<title id="title">Two diagonals, three ParticleGAN fits each</title>',
        '<desc id="desc">Turning each stroke sideways and enlarging its width reveals two thin rails in the early slash and backslash. Giving the critic ranks across the full width fills the gap. All six clouds have 2,048 different points.</desc>',
        """<style>
        text{font-family:system-ui,sans-serif;font-size:15px;fill:#c5d6e6}
        .small{font-family:monospace;font-size:13px;letter-spacing:1.3px;fill:#7de3e3}
        .title{font:36px Georgia,serif;fill:#fff6e7}
        .number{font:22px monospace;fill:#f9f4e9}
        .label{font-weight:600;font-size:19px;fill:#eff2f7}
        </style>""",
        '<rect width="1024" height="807" rx="12" fill="#0c1420"/>',
        '<text x="35" y="38" class="small">LETTERPRESS   /   2,048 POINTS IN EACH STROKE</text>',
        '<text x="34" y="85" class="title">When a slash splits into two lines</text>',
        '<text x="35" y="116">Each panel shows the original mark at lower right and the same dots turned sideways with the width enlarged.</text>',
    ]
    for j, heading in enumerate(("Gravity", "Zero control", "Whole-stroke ranks")):
        out.append(f'<text x="{35 + 324 * j}" y="162" class="label">{heading}</text>')
    for i, name in enumerate(NAMES):
        record = records[name]
        bitmap = masks[name]
        if bitmap.shape != (137, 72):
            raise ValueError("Check the training masks and the aspect of the insets")
        axes = stroke_axes(bitmap)
        for j, key in enumerate(COLUMNS):
            data = record["fits"][key]
            raw = (
                previous[name]
                if key == "gravity"
                else (args.runs / key / f"{name}.pgn").read_bytes()
            )
            x, y = 35 + j * 324, 178 + 260 * i
            color = ("#76dde3", "#a6b6e4", "#ffbd60")[j]
            out += [
                f'<g transform="translate({x} {y})">',
                '<rect width="306" height="246" rx="9" stroke="#314054" fill="#101e2e"/>',
                f'<text x="16" y="25" class="small">{("SLASH", "BACKSLASH")[i]}</text>',
                f'<text x="290" y="25" text-anchor="end">Step {data["selected"]:,}</text>',
                '<path d="M14 95h278" stroke="#38475b" stroke-dasharray="2 4"/>',
                clouds(name, raw, axes, color, data["sha256"]),
                '<text x="18" y="190">Spacing</text><text x="129" y="190">Gap</text>',
                f'<text class="number" x="17" y="222">{data["spacing"]:.2f}×</text>',
                f'<text class="number" x="128" y="222">{data["gap"]:.2f}×</text>',
                "</g>",
            ]
    out += [
        '<text x="35" y="737" class="label">A value of 1× matches the reference ink.</text>',
        '<text x="35" y="767">Small spacing means the particles crowd together. A large gap means the ink misses part of the stroke.</text>',
        "</svg>",
    ]
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("runs", type=Path)
    p.add_argument("--out", type=Path, default=Path("previews/diagonals.svg"))
    p.add_argument("--baseline", type=Path, default=Path("build/gravity-library"))
    p.add_argument("--masks", type=Path, default=Path("build/marks.npz"))
    p.add_argument("--ledger", type=Path, default=Path("training/renewal.json"))
    args = p.parse_args()
    with np.load(args.masks) as images:
        args.out.write_text(figure(args, images))

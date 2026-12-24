"""Stick horses from the weights, under the recordings, for looking at.

    python -B training/gait/strip.py DATA PLATES_DIR OUT.png

Each pair of rows is one gait at eight moments of a stride: above the recorded
stride (a held-out horse, or for the gallop the photographs themselves), below
the painted one at the same speed.
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageOps

sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import fit

W, H = 240, 190
COLORS = ((200, 30, 30), (30, 30, 200), (240, 140, 0), (0, 150, 180))


def horse(draw, ox, oy, pose):
    s = 105
    at = lambda p: (ox + W / 2 + p[0] * s, oy + H - 20 - p[1] * s)
    draw.line((ox, oy + H - 20, ox + W, oy + H - 20), fill=(150, 150, 150), width=1)
    hip, shoulder = pose["legs"][0][0], pose["legs"][1][0]
    back = [(hip[0], hip[1] + 0.08), (shoulder[0], shoulder[1] + 0.2)]
    neck = (shoulder[0] + 0.3, shoulder[1] + 0.55)
    for a, b in ((back[0], back[1]), (back[0], hip), (back[1], shoulder), (hip, shoulder), (back[1], neck),
                 (neck, (neck[0] + 0.22, neck[1] - 0.12))):
        draw.line((*at(a), *at(b)), fill=(40, 40, 40), width=4)
    for i in (2, 3, 0, 1):
        pts = [at(p) for p in pose["legs"][i]]
        draw.line(pts, fill=COLORS[i], width=4 if i < 2 else 2, joint="curve")
        if pose["down"][i]:
            x, y = pts[-1]
            draw.ellipse((x - 4, y - 4, x + 4, y + 4), fill=COLORS[i])


def main(data, plates, out):
    data = Path(data)
    record = json.loads(Path("models/gait/gait.json").read_text())
    x, gait, speed, who = fit.load(data)
    rows = []
    for name in ("walk", "trot", "canter", "gallop"):
        g = fit.GAITS.index(name)
        pick = np.flatnonzero((gait == g) & (np.isin(who, record["horses"]["held out"]) if g < 3 else (who != "")))
        i = int(pick[0] if name != "walk" else pick[len(pick) // 2])
        rows.append(dict(name=f"{name}, horse {who[i]}" if g < 3 else f"{name}, {who[i]}", gait=name,
                         speed=float(speed[i]), row=x[i, :, 0].tolist()))
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(rows, f)
    got = json.loads(subprocess.check_output(["node", "training/gait/strip.mjs", f.name]))
    Path(f.name).unlink()

    photo = photographs(Path(plates)) if Path(plates).is_dir() else []
    im = Image.new("RGB", (W * 8, H * (2 * len(got)) + (H if photo else 0)), "white")
    draw = ImageDraw.Draw(im)
    y = 0
    for entry in got:
        if entry["gait"] == "gallop" and photo:
            for k, tile in enumerate(photo):
                im.paste(tile, (k * W, y))
            draw.text((6, y + 4), "gallop, Muybridge plate 626 (the recording)", fill=(180, 0, 0))
            y += H
        for label, poses in (("recorded " + entry["name"], entry["recorded"]), ("painted " + entry["gait"], entry["painted"])):
            for k, pose in enumerate(poses):
                horse(draw, k * W, y, pose)
            draw.text((6, y + 4), f"{label}, v/sqrt(gh) {entry['speed']:.2f}", fill="black")
            y += H
    im.save(out)


def photographs(plates):
    """Eight frames of plate 626, from the first hind hoof landing."""
    import cut
    import muybridge

    first = muybridge.stride("626")["first"]
    scan = plates / "014.jpg"
    full = Image.open(scan).convert("L")
    scale = full.width / 7682
    boxes = cut.frames("626")
    tiles = []
    for k in range(8):
        i = int(round(first + k * 15 / 8)) % 15
        bx, by, bw, bh = boxes[i]
        S = 5838 / 1400
        crop = full.crop(tuple(int(v * scale) for v in (922 + bx * S, 1032 + by * S, 922 + (bx + bw) * S, 1032 + (by + bh) * S)))
        crop = ImageEnhance.Contrast(ImageOps.fit(crop, (W - 4, H - 4))).enhance(1.4)
        tiles.append(crop.convert("RGB"))
    return tiles


if __name__ == "__main__":
    main(*sys.argv[1:4])

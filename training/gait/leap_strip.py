"""Stick animals from the weights, under the plates they were marked on.

    python -B training/gait/leap_strip.py SCANS MODEL_DIR OUT_DIR

SCANS is the folder leap_fetch.py fills; node on the path. One picture an
animal: for each recording nine frames of the plate from crouch to recovery, the
leap read from the marks, the leap the network paints for that cue, and the
painted one again laid out over the ground it covers. Near legs are thick, far
legs thin; a dot is a planted paw.
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageOps

sys.path.insert(0, str(Path(__file__).parent))
import animal_frames  # noqa: E402
import animals  # noqa: E402
import leap_frames  # noqa: E402
import leaps  # noqa: E402

W, H, S = 270, 220, 80
ACROSS = 9
COLORS = ((200, 30, 30), (30, 30, 200), (240, 140, 0), (0, 150, 180))  # trailing hind, fore, leading hind, fore
SHAPE = {"trunk": 0.82, "croup": 1.0}


def stick(draw, ox, ground, pose, s):
    at = lambda p: (ox + p[0] * s, ground - p[1] * s)
    half = SHAPE["trunk"] / 2
    croup = (-half, SHAPE["croup"] + pose["rear"])
    withers = (half, 1 + pose["front"])
    roots = ((-half, 0.72 * croup[1]), (half, 0.62 * withers[1]))
    for a, b in ((croup, withers), (croup, roots[0]), (withers, roots[1])):
        draw.line((*at(a), *at(b)), fill=(40, 40, 40), width=4)
    head = (withers[0] + pose["head"][0], withers[1] + pose["head"][1])
    draw.line((*at(withers), *at(head)), fill=(40, 40, 40), width=3)
    x, y = at(head)
    draw.ellipse((x - 5, y - 5, x + 5, y + 5), fill=(40, 40, 40))
    for i in (2, 3, 0, 1):
        knee, fetlock, paw, down = pose["legs"][i]
        root = roots[i % 2]
        points = [at(root)] + [at((root[0] + p[0], p[1])) for p in (knee, fetlock, paw)]
        draw.line(points, fill=COLORS[i], width=4 if i < 2 else 2, joint="curve")
        if down:
            px, py = points[-1]
            draw.ellipse((px - 4, py - 4, px + 4, py + 4), fill=COLORS[i])


def photos(scans, row):
    out = []
    for k in range(ACROSS):
        at = row["at"][round(k / (ACROSS - 1) * (leaps.N - 1))]
        plate = row["plate"]
        if "+" in plate:
            plate = plate.split("+")[0 if k / (ACROSS - 1) < 0.5 else 1]
        if row["kind"] == "bound":
            count = animals.stride(plate)["frames"]
            picture = animal_frames.frame(scans, plate, int(round(at * count)) % count)
        else:
            picture = leap_frames.frame(scans, plate, min(int(round(at)), len(leap_frames.BOXES[plate]) - 1))
        out.append(ImageOps.pad(ImageEnhance.Contrast(picture).enhance(1.1), (W - 4, H - 4), color="white"))
    return out


def main(scans, model, out):
    rows = leaps.recordings()
    plain = [{k: (v.tolist() if isinstance(v, np.ndarray) else v) for k, v in r.items()} for r in rows]
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(plain, f, default=float)
    got = json.loads(subprocess.check_output(["node", "training/gait/leap_strip.mjs", model, f.name]))
    Path(f.name).unlink()
    Path(out).mkdir(parents=True, exist_ok=True)
    for animal in leaps.ANIMALS:
        mine = [r for r in got if r["animal"] == animal]
        im = Image.new("RGB", (W * ACROSS, H * 4 * len(mine)), "white")
        draw = ImageDraw.Draw(im)
        for n, row in enumerate(mine):
            top = 4 * n * H
            for k, picture in enumerate(photos(scans, row)):
                im.paste(picture, (k * W, top))
            for line, key in ((1, "recorded"), (2, "painted")):
                ground = top + line * H + H - 18
                draw.line((0, ground, W * ACROSS, ground), fill=(150, 150, 150))
                for k, pose in enumerate(row[key]):
                    stick(draw, k * W + W / 2, ground, pose, S)
            ground = top + 3 * H + H - 18
            draw.line((0, ground, W * ACROSS, ground), fill=(150, 150, 150))
            s = min(S, (W * ACROSS - 300) / (row["total"] + 1e-6))
            for pose in row["painted"]:
                stick(draw, 150 + pose["covered"] * s, ground, pose, s)
            for line, label in enumerate(
                (
                    f"{animal}: plate {row['plate']} at progress 0, 1/8 .. 1",
                    "read from the marks",
                    f"painted by the network: flight {row['length']:.2f} H, rise {row['height']:.2f} H",
                    "painted, over the ground it covers",
                )
            ):
                y = top + line * H + 3
                draw.rectangle((2, y, 10 + 6 * len(label), y + 13), fill="white")
                draw.text((6, y), label, fill="black")
                draw.line((0, y - 3, W * ACROSS, y - 3), fill=(90, 90, 90))
        im.save(Path(out) / (animal + ".png"))


if __name__ == "__main__":
    main(*sys.argv[1:4])

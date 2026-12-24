"""Stick animals from the weights, under the plates they were marked on.

    python -B training/gait/beast_strip.py DATA SCANS MODEL_DIR OUT_DIR

One picture an animal. For each gait: eight frames of the plate, the stride
read from the marks, and the stride the network paints. A borrowed gait has
only the painted row. Near legs are thick, far legs thin; a dot is a planted
paw.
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

W, H, S = 270, 180, 90
COLORS = ((200, 30, 30), (30, 30, 200), (240, 140, 0), (0, 150, 180))  # LH LF RH RF


def stick(draw, ox, oy, pose, shape):
    at = lambda p: (ox + W / 2 + p[0] * S, oy + H - 16 - p[1] * S)
    draw.line((ox, oy + H - 16, ox + W, oy + H - 16), fill=(150, 150, 150))
    half = shape["trunk"] / 2
    croup = (-half, shape["croup"] + pose["rear"])
    withers = (half, 1 + pose["front"])
    roots = ((-half, 0.72 * croup[1]), (half, 0.62 * withers[1]))
    for a, b in ((croup, withers), (croup, roots[0]), (withers, roots[1])):
        draw.line((*at(a), *at(b)), fill=(40, 40, 40), width=4)
    if pose.get("head"):
        head = (withers[0] + pose["head"][0], withers[1] + pose["head"][1])
        draw.line((*at(withers), *at(head)), fill=(40, 40, 40), width=3)
        x, y = at(head)
        draw.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(40, 40, 40))
    for i in (2, 3, 0, 1):
        knee, fetlock, paw, down = pose["legs"][i]
        x = roots[i % 2][0]
        points = [at(roots[i % 2])] + [at((x + p[0], p[1])) for p in (knee, fetlock, paw)]
        draw.line(points, fill=COLORS[i], width=4 if i < 2 else 2, joint="curve")
        if down:
            px, py = points[-1]
            draw.ellipse((px - 4, py - 4, px + 4, py + 4), fill=COLORS[i])


def recordings(data):
    z = np.load(Path(data) / "animals.npz")
    for k in range(len(z["length"])):
        turn = z["on"][k]
        scalar = [z["length"][k]]
        for p in turn[1:]:
            scalar += [np.cos(2 * np.pi * p), np.sin(2 * np.pi * p)]
        scalar += list(z["duty"][k])
        curves = np.c_[z["legs"][k].reshape(16, -1).T, z["body"][k].T, np.tile(scalar, (32, 1))]
        yield dict(
            animal=str(z["animal"][k]),
            gait=str(z["gait"][k]),
            plate=str(z["plate"][k]),
            frames=int(z["frames"][k]),
            length=float(z["length"][k]),
            on=turn.tolist(),
            duty=z["duty"][k].tolist(),
            curves=curves.tolist(),
            head=z["head"][k].T.tolist(),
        )


def main(data, scans, model, out):
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(list(recordings(data)), f)
    got = json.loads(subprocess.check_output(["node", "training/gait/beast_strip.mjs", model, f.name]))
    Path(f.name).unlink()
    Path(out).mkdir(parents=True, exist_ok=True)
    for animal in dict.fromkeys(entry["animal"] for entry in got):
        rows = []  # (label, tiles or poses, shape)
        for entry in (e for e in got if e["animal"] == animal):
            name = animal + " " + entry["gait"]
            for p in entry["plates"]:
                picked = [int(round(k)) % p["frames"] for k in np.linspace(0, p["frames"], 8, endpoint=False)]
                tiles = [
                    ImageOps.pad(
                        ImageEnhance.Contrast(animal_frames.frame(scans, p["plate"], i)).enhance(1.1),
                        (W - 4, H - 4),
                        color="white",
                    )
                    for i in picked
                ]
                rows.append((f"{name}: plate {p['plate']}, frames {picked}", tiles, None))
                rows.append((f"{name}: read from the marks on {p['plate']}", p["recorded"], entry["shape"]))
            label = "painted by the network"
            if entry["from"]:
                label += ", borrowed from " + entry["from"]
            rows.append((f"{name}: {label}, stride {entry['length']:.2f} withers", entry["painted"], entry["shape"]))
        im = Image.new("RGB", (W * 8, H * len(rows)), "white")
        draw = ImageDraw.Draw(im)
        for n, (label, items, shape) in enumerate(rows):
            for k, item in enumerate(items):
                if shape is None:
                    im.paste(item, (k * W, n * H))
                else:
                    stick(draw, k * W, n * H, item, shape)
            draw.rectangle((2, n * H + 2, 8 + 6 * len(label), n * H + 16), fill="white")
            draw.text((6, n * H + 3), label, fill="black")
            draw.line((0, n * H, W * 8, n * H), fill=(90, 90, 90))
        im.save(Path(out) / (animal + ".png"))


if __name__ == "__main__":
    main(*sys.argv[1:5])

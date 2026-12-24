"""Wings from the weights under the recordings, for looking at.

    python -B training/wings/strip.py DATA OUT.png

For each kind a beat of an animal the network never saw (the butterfly, of
which there is one, it did see): above the recording at eight moments of the
beat, below a painted one of the same kind, and at the right the curves,
recording black and network red.
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).parent))
import beat

W, H = 190, 170
PANEL = 130
# seen from ahead, to the flier's left and above
AZ, EL = np.radians(35), np.radians(18)
EYE = np.array((np.cos(EL) * np.cos(AZ), np.cos(EL) * np.sin(AZ), np.sin(EL)))
RIGHT = np.array((-np.sin(AZ), np.cos(AZ), 0.0))
UPWARD = np.cross(EYE, RIGHT)


def flier(draw, ox, oy, row):
    scale = 70
    at = lambda p: (ox + W / 2 + float(p @ RIGHT) * scale, oy + H / 2 - float(p @ UPWARD) * scale)
    span, chord = row[:3], row[3:6]
    fold, rise, surge, pitch = row[6:10]
    body = np.array((surge, 0.0, rise))
    head = np.array((np.cos(pitch), 0.0, np.sin(pitch))) * 0.3
    wings = []
    for side in (1, -1):
        mirror = np.array((1.0, side, 1.0))
        root = body + np.array((0.0, 0.07 * side, 0.0))
        wrist = root + (0.45 * fold * span + np.array((0.3 * (1 - fold), 0, 0))) * mirror
        tip = root + fold * span * mirror
        back = -chord * mirror
        outline = [root, wrist, tip, tip + 0.08 * back, wrist + 0.3 * back, root + 0.36 * back]
        normal = np.cross(span * mirror, chord * mirror) * -side
        above = normal @ EYE > 0
        near, far = ((70, 90, 150), (215, 150, 90)), ((140, 150, 190), (235, 195, 160))
        fill = (near if side > 0 else far)[0 if above else 1]
        wings.append((float((root + 0.5 * span * mirror) @ EYE), outline, fill))
    wings.sort(key=lambda w: w[0])
    line = lambda: draw.line([at(body - head), at(body + head)], fill=(30, 30, 30), width=7)
    for k, (_, outline, fill) in enumerate(wings):
        if k == 1:
            line()
        draw.polygon([at(p) for p in outline], fill=fill, outline=(40, 40, 40))
    p = at(body + head)
    draw.ellipse((p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5), fill=(30, 30, 30))
    draw.line([at(np.array((-0.35, 0, 0))), at(np.array((0.35, 0, 0)))], fill=(170, 170, 170), width=1)


def curves(rows):
    deg = lambda v: np.degrees(np.arcsin(np.clip(v, -1, 1)))
    return [
        ("tip elevation", deg(rows[:, 2])),
        ("sweep", deg(rows[:, 0])),
        ("chord up", deg(rows[:, 5])),
        ("fold", rows[:, 6]),
        ("body rise", rows[:, 7]),
    ]


def panel(draw, ox, oy, name, real, made, share):
    lo, hi = min(real.min(), made.min()), max(real.max(), made.max())
    wide = max(hi - lo, 1e-3)
    draw.text((ox + 4, oy + 2), "%s %.3g..%.3g" % (name, lo, hi), fill=(60, 60, 60))
    draw.rectangle((ox + 4, oy + 16, ox + 4 + share * (PANEL - 10), oy + 2 * H - 8), fill=(238, 238, 244))
    for values, color in ((real, (0, 0, 0)), (made, (210, 30, 30))):
        points = [
            (ox + 4 + k / 32 * (PANEL - 10), oy + 2 * H - 10 - (values[k % 32] - lo) / wide * (2 * H - 30))
            for k in range(33)
        ]
        draw.line(points, fill=color, width=2)


def main():
    data, out = Path(sys.argv[1]), Path(sys.argv[2])
    x, kind, state, animal, hz, size = beat.load(data)
    record = json.loads(Path("models/gait/wings.json").read_text())
    held = set(record["animals held out"])
    asked = []
    for i, name in enumerate(beat.KINDS):
        rows = np.flatnonzero((kind == i) & np.isin(animal, list(held)))
        if not len(rows):
            rows = np.flatnonzero(kind == i)
        row = rows[len(rows) // 2]
        asked.append(
            dict(
                kind=name,
                block=x[row, :, 0].tolist(),
                hz=float(hz[row]),
                share=float(x[row, 0, 0, beat.SHARE]),
                seen=str(animal[row]) not in held,
            )
        )
    with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
        json.dump(asked, f)
        f.flush()
        made = json.loads(
            subprocess.run(
                ["node", "training/wings/strip.mjs", f.name], capture_output=True, text=True, check=True
            ).stdout
        )
    image = Image.new("RGB", (8 * W + 5 * PANEL, len(asked) * (2 * H + 18)), "white")
    draw = ImageDraw.Draw(image)
    for n, (one, pair) in enumerate(zip(asked, made)):
        top = n * (2 * H + 18)
        real, painted = np.array(pair["recorded"]), np.array(pair["painted"])
        draw.line((0, top, image.width, top), fill=(120, 120, 120))
        draw.text(
            (6, top + 4),
            "%s, %.1f Hz recorded (%s): above recording, below network; 8 moments of one beat"
            % (one["kind"], one["hz"], "trained on: there is only one" if one["seen"] else "animal never seen"),
            fill=(0, 0, 0),
        )
        for k in range(8):
            flier(draw, k * W, top + 18, real[4 * k])
            flier(draw, k * W, top + 18 + H, painted[4 * k])
        for k, ((name, a), (_, b)) in enumerate(zip(curves(real), curves(painted))):
            panel(draw, 8 * W + k * PANEL, top + 18, name, a, b, one["share"])
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out)
    print(out, image.size)


if __name__ == "__main__":
    main()

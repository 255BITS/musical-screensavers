"""The dancer's legs from the weights, against recorded steps.

    python -B training/gait/step_strip.py STEPS.npz MODEL_DIR OUT.png

Top: steps of takes never trained on, seen from above in the body's frame as
each step began: the recorded swinging foot (black), the painted one (red), the
standing foot (dot) and where each lands. Below, for every style, the reader
walking forward and sideways and turning as in a waltz: the legs seen from the
side (left leg red) and the footprints from above. node on the path.
"""

import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).parent))
import steps  # noqa: E402

W = 2200
RED, BLUE, BLACK = (200, 30, 30), (30, 30, 200), (20, 20, 20)


def feet(x, cue):
    """As step.py's feet(), kept here so that drawing needs no torch."""
    move, turn, a = cue[-7:-5], cue[-5], cue[-2:]
    land = x[:, 14:16].mean(0)
    c, s = math.cos(turn), math.sin(turn)
    end = move + np.array((land[0] * c + land[1] * s, -land[0] * s + land[1] * c))
    line = end - a
    unit = line / max(np.linalg.norm(line), 1e-6)
    return a + x[:, 0:1] * line + x[:, 1:2] * np.array((-unit[1], unit[0])), end


def painted(model, cue):
    """The mean step the network paints for a cue, through the reader's own code."""
    code = """
import { readFileSync } from 'node:fs';
import { Steps } from './src/radio/dancer.js';
const [dir, cues] = process.argv.slice(1),
  record = JSON.parse(readFileSync(dir + '/step.json')),
  model = new Steps(new Uint8Array(readFileSync(dir + '/step.pgn')), record), net = model.net;
console.log(JSON.stringify(JSON.parse(readFileSync(cues)).map((cue) => {
  const sum = new Float64Array(32 * 17);
  for (let k = 0; k < 16; k++) net.block(net.run(k * 61, k * 61 + 7, 0.16, cue)).forEach((v, i) => (sum[i] += v / 16));
  return [...sum];
})));
"""
    path = Path(model) / "cues.json"
    path.write_text(json.dumps(cue.tolist()))
    got = subprocess.check_output(["node", "--input-type=module", "-e", code, model, str(path)])
    path.unlink()
    return np.array(json.loads(got)).reshape(len(cue), 32, 17)


def held(data, model):
    d = np.load(data)
    cue = np.c_[np.eye(len(d["styles"]))[d["style"]], d["cue"]]
    rows = np.flatnonzero(np.isin(d["take"], steps.UNSEEN))
    # one of each direction, chosen by where the body goes in the step
    move, turn = cue[rows, -7:-5], cue[rows, -5]
    want = [(0.6, 0, 0), (-0.5, 0, 0), (0, 0.4, 0), (0, -0.4, 0), (0.3, 0.3, 0), (0.3, 0, 0.8), (0.3, 0, -0.8), (0, 0, 1.2)]
    pick = [rows[np.argmin(((np.c_[move, turn] - w) ** 2).sum(1))] for w in want]
    made = painted(model, cue[pick])
    im = Image.new("RGB", (W, 290), "white")
    draw = ImageDraw.Draw(im)
    for n, (i, y) in enumerate(zip(pick, made)):
        ox, oy, s = 140 + n * W // len(pick), 180, 130
        at = lambda p: (ox + p[1] * s, oy - p[0] * s)  # forward up, right to the right
        for block, color in ((d["x"][i], BLACK), (y, RED)):
            path, end = feet(block, cue[i])
            draw.line([at(p) for p in path], fill=color, width=3)
            x, z = at(end)
            draw.ellipse((x - 7, z - 7, x + 7, z + 7), outline=color, width=3)
        x, z = at(cue[i, -4:-2])
        draw.ellipse((x - 6, z - 6, x + 6, z + 6), fill=BLUE)
        x, z = at(cue[i, -2:])
        draw.rectangle((x - 5, z - 5, x + 5, z + 5), fill=BLACK)
        move_, turn_ = cue[i, -7:-5], cue[i, -5]
        draw.line((*at((0, 0)), *at(move_)), fill=(160, 160, 160), width=1)
        draw.text((ox - 100, 262), f"move {move_[0]:.2f},{move_[1]:.2f} turn {turn_:.2f}", fill=BLACK)
    draw.text((6, 4), "unseen takes: recorded (black) and painted (red) swinging foot from square to ring", fill=BLACK)
    return im


def walking(model):
    got = json.loads(subprocess.check_output(["node", "training/gait/step_strip.mjs", model]))
    rows = []
    for entry in got:
        frames = entry["frames"]
        im = Image.new("RGB", (W, 250), "white")
        draw = ImageDraw.Draw(im)
        draw.text((6, 4), f"{entry['style']}, {entry['path']}: every 1/10 s for 1.6 s, then the footprints of 8 s", fill=BLACK)
        s, ground = 90, 232
        draw.line((0, ground, 1650, ground), fill=(150, 150, 150))
        for k in range(16):
            f = frames[120 + 6 * k]
            px, py, pz, yaw = f["pelvis"]
            # seen from the dancer's right, facing the right of the picture
            view = lambda p: (
                60 + k * 102 + s * ((p[0] - px) * math.sin(yaw) + (p[2] - pz) * math.cos(yaw)),
                ground - s * p[1],
            )
            for leg, color in zip(f["legs"], (RED, BLUE)):
                draw.line([view(p) for p in leg[:4]], fill=color, width=4, joint="curve")
                if leg[4]:
                    x, y = view(leg[3])
                    draw.ellipse((x - 3, y - 3, x + 3, y + 3), fill=color)
            hips = [view(leg[0]) for leg in f["legs"]]
            draw.line(hips, fill=BLACK, width=5)
            x, y = view((px, py, pz))
            draw.line((x, y, x, y - 40), fill=BLACK, width=5)
        points = np.array([[f["legs"][i][2][0], f["legs"][i][2][2]] for f in frames for i in (0, 1)])
        low, high = points.min(0) - 0.2, points.max(0) + 0.2
        s = min(500 / (high[0] - low[0]), 200 / (high[1] - low[1]), 90)
        at = lambda p: (1680 + s * (p[0] - low[0]), 30 + s * (p[1] - low[1]))
        for i, color in enumerate((RED, BLUE)):
            planted = None
            for f in frames:
                ankle, toe, down = f["legs"][i][2], f["legs"][i][3], f["legs"][i][4]
                if down:
                    planted = (at((ankle[0], ankle[2])), at((toe[0], toe[2])))
                elif planted:
                    draw.line(planted, fill=color, width=4)
                    planted = None
            if planted:
                draw.line(planted, fill=color, width=4)
        draw.line((1660, 0, 1660, 250), fill=(90, 90, 90))
        rows.append(im)
    return rows


def main(data, model, out):
    parts = [held(data, model), *walking(model)]
    im = Image.new("RGB", (W, sum(p.height for p in parts)), "white")
    top = 0
    for p in parts:
        im.paste(p, (0, top))
        ImageDraw.Draw(im).line((0, top, W, top), fill=(90, 90, 90))
        top += p.height
    im.save(out)


if __name__ == "__main__":
    main(*sys.argv[1:4])

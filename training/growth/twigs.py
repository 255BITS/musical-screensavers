"""Bare trees, traced out of photographs against the sky into polylines.

    python twigs.py PHOTOS LIST.json OUT.npz     # needs numpy, scipy, PIL

LIST.json: [{"file", "box": [left, top, right, bottom] in shares of the picture,
"dark": how much darker than the sky around it wood is (share)}, ...].
The dark wood is thinned to its middle lines, and the shortest way along them
from the foot is the way it grew. The file is read by train.py, as trace.py's.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from trace import look, save, tree

WIDE = 2400  # pixels across; trace.py's STEP is measured on this


def thin(mask):
    """Zhang and Suen's thinning."""
    a = np.pad(mask, 1).astype(np.uint8)
    while True:
        gone = 0
        for turn in (0, 1):
            y, x = np.nonzero(a)
            p = [a[y + dy, x + dx] for dy, dx in ((-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1))]
            n = sum(p)
            steps = sum((p[i] == 0) & (p[(i + 1) % 8] == 1) for i in range(8))
            n_, e, s, w = p[0], p[2], p[4], p[6]
            first = (n_ & e & s == 0) & (e & s & w == 0) if turn == 0 else (n_ & e & w == 0) & (n_ & s & w == 0)
            out = (n >= 2) & (n <= 6) & (steps == 1) & first
            a[y[out], x[out]] = 0
            gone += int(out.sum())
        if not gone:
            return a[1:-1, 1:-1].astype(bool)


def wood(path, box, dark):
    image = Image.open(path).convert("RGB")
    w, h = image.size
    image = image.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))
    k = WIDE / image.width
    image = image.resize((WIDE, round(image.height * k)), Image.LANCZOS)
    gray = np.asarray(image.convert("L"), np.float32) / 255
    # The sky round a place: the brightest of its neighbourhood, smoothed.
    small = gray[::8, ::8]
    sky = nd.gaussian_filter(nd.maximum_filter(small, 24), 16)
    sky = np.asarray(Image.fromarray(sky).resize((gray.shape[1], gray.shape[0])))
    mask = gray < sky * (1 - dark)
    parts, _ = nd.label(mask, np.ones((3, 3)))
    size = np.bincount(parts.ravel())
    size[0] = 0
    mask = parts == size.argmax()
    mask = nd.binary_fill_holes(mask) & (mask | ~nd.binary_opening(~mask, iterations=2))
    far = nd.distance_transform_edt(mask)
    line = thin(mask)
    # The foot: the thickest wood of the lowest fifth of what there is.
    rows = np.nonzero(line.any(1))[0]
    low = np.where(np.arange(len(line))[:, None] > rows[-1] - 0.2 * (rows[-1] - rows[0]), far * line, 0)
    foot = np.unravel_index(low.argmax(), low.shape)
    yy, xx = np.mgrid[: line.shape[0], : line.shape[1]]
    roots = np.hypot(yy - foot[0], xx - foot[1]) < max(6, far[foot])
    thick = np.minimum(far / 4, 1.5)
    paths = tree(line, 1 / (0.15 + thick), thick, 2.0 * far, roots)
    return paths, image, mask


def main(photos, listed, out):
    found = []
    for i, item in enumerate(json.loads(Path(listed).read_text())):
        paths, image, mask = wood(Path(photos) / item["file"], item.get("box", [0, 0, 1, 1]), item.get("dark", 0.35))
        # Every third tree is held out: train.py takes names ending in "_3".
        found.append((f"tree{i}_{3 if i % 3 == 2 else 1}", paths))
        print(i, item["file"], "paths", len(paths), "steps", sum(len(p["q"]) for p in paths), flush=True)
        look(image, paths, Path(out).with_name(f"traced-{i}.jpg"))
        Image.fromarray((mask * 255).astype(np.uint8)).resize((600, round(600 * mask.shape[0] / mask.shape[1]))).save(Path(out).with_name(f"mask-{i}.png"))
    save(found, out)


if __name__ == "__main__":
    main(*sys.argv[1:])

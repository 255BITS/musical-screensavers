"""Titles written by the network, to look at.

    py20 training/hand_sheet.py DATA.npz SERVED.pt OUT.png [particle ...]
"""

import sys

import numpy as np
import torch
from PIL import Image, ImageDraw

import hand_model as M
from hand_prep import CHARS, SPACE, beside

TITLES = [["Six Hundred Years of Gears"], ["Rain"], ["Don't Stop Believin'", "(Live at the Greek Theatre)"]]


def load(path):
    s = torch.load(path, map_location="cpu")
    pen = M.Pen().eval()
    pen.load_state_dict(s["pen"])
    rows = s["rows"] if "rows" in s else s["hands"]
    return pen, rows


@torch.no_grad()
def write(pen, z, row, counts, seed=0, noise=0.6):
    """One row, letter by letter, each told where the last one ended."""
    g = torch.Generator().manual_seed(seed)
    vectors, exit_ = [], torch.zeros(1, 2)
    for word in row.split(" "):
        for i, c in enumerate(word):
            ix = lambda ch: torch.tensor([CHARS.index(ch) if ch else SPACE])
            v = pen.plain(pen(z, noise * torch.randn(1, M.NOISE, generator=g), ix(c),
                              ix(beside(c, word[i - 1] if i else None)),
                              ix(beside(c, word[i + 1] if i + 1 < len(word) else None)),
                              exit_ if i else torch.zeros(1, 2), torch.tensor([counts[CHARS.index(c)]])))
            exit_ = M.exits(v)
            vectors.append(v[0].numpy())
    return M.compose(vectors, row, [counts[CHARS.index(c)] for c in row if c != " "])


def draw(d, strokes, ox, oy, xh, width=3):
    low = min(s[:, 0].min() for s in strokes)
    for s in strokes:
        pts = [(ox + (x - low) * xh, oy - y * xh) for x, y, _ in s]
        d.line(pts, fill=20, width=width, joint="curve")


def sheet(pen, rows, particles, out, counts, titles=TITLES, xh=34):
    heights = [len(t) for t in titles]
    total = sum(heights) * len(particles) * 3.3 * xh + 30 * len(particles)
    img = Image.new("L", (1500, int(total) + 40), 238)
    d = ImageDraw.Draw(img)
    y = 2.3 * xh
    for p in particles:
        d.text((4, y - 2 * xh), str(p), fill=90)
        for k, title in enumerate(titles):
            for j, row in enumerate(title):
                strokes = write(pen, rows[p][None], row, counts, seed=13 * p + k + 7 * j)[0]
                wide = max(s[:, 0].max() for s in strokes) - min(s[:, 0].min() for s in strokes)
                draw(d, strokes, 30, y, min(xh, 1440 / wide))
                y += 3.3 * xh
        y += 30
    img.save(out)


if __name__ == "__main__":
    torch.set_num_threads(1)
    pen, rows = load(sys.argv[2])
    d = np.load(sys.argv[1])
    counts = [int(np.bincount(d["count"][d["cur"] == c]).argmax()) for c in range(len(CHARS))]
    packed = torch.load(sys.argv[2], map_location="cpu")
    if "counts" in packed:
        counts = packed["counts"].tolist()
    particles = [int(a) for a in sys.argv[4:]] or [3, 41, 77, 120, 205, 333]
    sheet(pen, rows, particles, sys.argv[3], counts)

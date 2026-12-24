"""Trace the veins of real marbled papers, and what lies beside them.

    agate_veins.py SCANS LIST OUT.npz SHEET.jpg

A vein is followed along its ridge. At every step across it: how far it has
wandered from its own smooth course, the half widths of the vein on the two
sides, and the widths of the next three bands on each side, all in units of the
vein's own half width.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HELD = ("9ca39bcf82e2", "a75eb66d486d")  # whole papers
STEP = 3.0  # pixels of the walk
REACH = 40  # pixels looked across, each side
EACH = 1.6  # length of a step of the data, in half widths
BANDS = 4  # the vein's own half and three bands beyond it


def load(path, box):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    im = im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))
    k = 2200 / max(im.size)
    return im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS)


def at(a, p):
    return nd.map_coordinates(a, [p[..., 1], p[..., 0]], order=1, mode="nearest")


def trace(grey):
    """Ridges, bright and dark, as lists of points."""
    s = 2.2
    xx, yy, xy = (nd.gaussian_filter(grey, s, order=o) * s * s for o in ((0, 2), (2, 0), (1, 1)))
    root = np.sqrt((xx - yy) ** 2 + 4 * xy * xy)
    found = []
    for sign in (1, -1):  # bright veins, then dark
        a, b, c = -sign * xx, -sign * yy, -sign * xy
        strength = np.maximum(0, 0.5 * (a + b + root))
        # Across the ridge.
        angle = 0.5 * np.arctan2(2 * c, a - b)
        low, high = np.percentile(strength, 80), np.percentile(strength, 95)
        used = np.zeros(grey.shape, bool)
        peak = (strength == nd.maximum_filter(strength, 5)) & (strength > high)
        ys, xs = np.nonzero(peak)
        for i in np.argsort(-strength[ys, xs]):
            y, x = ys[i], xs[i]
            if used[y, x]:
                continue
            halves = []
            for way in (1, -1):
                p = np.array([x, y], float)
                t = angle[y, x] + np.pi / 2
                d = way * np.array([np.cos(t), np.sin(t)])
                line = [p]
                for _ in range(400):
                    q = p + STEP * d
                    n = np.array([-d[1], d[0]])
                    offs = np.linspace(-2.5, 2.5, 11)
                    across = q + offs[:, None] * n
                    v = at(strength, across)
                    j = int(v.argmax())
                    q = across[j]
                    ix, iy = int(round(q[0])), int(round(q[1]))
                    if not (3 < ix < grey.shape[1] - 4 and 3 < iy < grey.shape[0] - 4):
                        break
                    if v[j] < low or used[iy, ix]:
                        break
                    nd_ = q - p
                    nd_ /= np.linalg.norm(nd_) + 1e-9
                    if nd_ @ d < 0.75:
                        break
                    d = 0.6 * d + 0.4 * nd_
                    d /= np.linalg.norm(d)
                    p = q
                    line.append(p)
                halves.append(line)
            line = np.array(halves[1][::-1] + halves[0][1:])
            for q in line:
                ix, iy = int(q[0]), int(q[1])
                used[max(0, iy - 3) : iy + 4, max(0, ix - 3) : ix + 4] = True
            if len(line) >= 30:
                found.append((sign, line))
    return found


def across(grey, sign, line):
    """For every point of a vein, the widths of the bands to its two sides."""
    t = np.gradient(nd.gaussian_filter1d(line, 1.5, axis=0, mode="nearest"), axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
    n = np.stack((-t[:, 1], t[:, 0]), 1)
    r = np.arange(0, REACH + 0.5, 0.5)
    out = np.zeros((len(line), 2, BANDS))
    for side, s in enumerate((1, -1)):
        v = at(grey, line[:, None] + s * r[None, :, None] * n[:, None])
        v = nd.gaussian_filter1d(v, 1.4, axis=1)
        slope = np.abs(np.diff(v, axis=1))
        for i in range(len(line)):
            need = max(0.008, 0.18 * np.percentile(slope[i], 95))
            peak = np.nonzero((slope[i, 1:-1] >= slope[i, :-2]) & (slope[i, 1:-1] > slope[i, 2:]) & (slope[i, 1:-1] > need))[0] + 1
            edges = list(r[peak] + 0.25)
            was = 0
            for k in range(BANDS):
                e = next((e for e in edges if e > was + 1.2), None)
                if e is None:
                    e = min(REACH, was + 14)
                out[i, side, k] = e - was
                was = e
    return out, n


def resample(a, s, at_):
    return np.stack([np.interp(at_, s, a[:, i]) for i in range(a.shape[1])], 1)


def main():
    scans, names, out, sheet = sys.argv[1:5]
    veins, held, drawn = [], [], []
    for row in Path(names).read_text().splitlines():
        if not row or row[0] == "#":
            continue
        name, *box = row.split()
        im = load(Path(scans) / name, [float(b) for b in box])
        grey = np.asarray(im.convert("L"), float) / 255
        # Even out the light and the ink of each paper.
        mean = nd.gaussian_filter(grey, 40)
        dev = np.sqrt(nd.gaussian_filter((grey - mean) ** 2, 40))
        grey = 0.5 + 0.22 * (grey - mean) / (dev + 0.02)
        found = trace(grey)
        picture = im.copy()
        pen = ImageDraw.Draw(picture)
        kept = 0
        for sign, line in found:
            bands, n = across(grey, sign, line)
            wide = np.median(bands[:, :, 0].sum(1)) / 2
            if not 1.8 <= wide <= 11:
                continue
            step = EACH * wide
            s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
            if s[-1] < 14 * step:
                continue
            grid = np.arange(0, s[-1], step)
            p = resample(line, s, grid)
            smooth = nd.gaussian_filter1d(p, 3.0, axis=0, mode="nearest")
            t = np.gradient(smooth, axis=0)
            t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
            wander = ((p - smooth) * np.stack((-t[:, 1], t[:, 0]), 1)).sum(1) / wide
            heading = np.unwrap(np.arctan2(t[:, 1], t[:, 0]))
            turn = np.diff(heading, prepend=heading[0])
            b = resample(bands.reshape(len(line), -1), s, grid) / wide
            f = np.c_[np.clip(wander, -2, 2), np.log(np.clip(b, 0.15, 8)), turn]
            (held if Path(name).stem in HELD else veins).append(f.astype(np.float32))
            pen.line([tuple(q) for q in line], fill=(255, 40, 40) if sign > 0 else (40, 255, 255), width=2)
            kept += 1
        drawn.append(picture.crop((300, 300, 1000, 1000)))
        print(name, len(found), "traced", kept, "kept", flush=True)
    for part, what in (("train", veins), ("held", held)):
        print(part, len(what), "veins", sum(map(len, what)), "steps")
    np.savez_compressed(
        out,
        train=np.concatenate(veins), train_len=[len(v) for v in veins],
        held=np.concatenate(held), held_len=[len(v) for v in held],
    )
    board = Image.new("RGB", (2800, 1400))
    for i, c in enumerate(drawn[:8]):
        board.paste(c, ((i % 4) * 700, (i // 4) * 700))
    board.save(sheet, quality=90)


if __name__ == "__main__":
    main()

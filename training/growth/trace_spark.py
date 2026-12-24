"""Spark channels, traced out of photographs into the cords train.py reads.

    python trace_spark.py PHOTOS OUT.npz     # needs numpy, scipy, PIL

PHOTOS holds light on black (training/matter's tesla-set: lightning and coil
streamers with the sky taken away). A ridge filter finds the channels. Each
connected flash is followed from its brightest place outward, so it falls into a
tree: the main channel, and what leaves it. A photograph is one held-out unit.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

from trace import ridges

STEP = 5.0  # pixels of a picture 1800 long for one step
# Whole photographs, looked at: those where only the bolts were followed.
WHOLE = "0b6016bd62 6cc2f057ed 827243ca7e 854c2c908a acd5a21f8c cb7aab82d8 d7b4210747 d9b87042c8".split()


def cords(path):
    image = Image.open(path).convert("L")
    k = min(2.5, 1800 / max(image.size))
    image = image.resize((round(image.width * k), round(image.height * k)), Image.LANCZOS)
    gray = np.asarray(image, np.float32) / 255
    if path.suffix != ".png":
        # A whole sky: only what stands out thinly from it, above the roofs.
        gray = np.clip(3 * nd.white_tophat(gray[: int(0.68 * len(gray))], 13) - 0.08, 0, 1)
        image = Image.fromarray((255 * gray).astype(np.uint8))
    strength, size = ridges(gray)
    lit = gray > 0.12
    noise = np.percentile(strength, 90) + 0.004
    low, high = lit & (strength > 1.2 * noise), (gray > 0.35) & (strength > 3 * noise)
    parts, _ = nd.label(low, np.ones((3, 3)))
    keep = np.zeros(parts.max() + 1, bool)
    keep[parts[high]] = True
    keep &= np.bincount(parts.ravel(), minlength=len(keep)) > 150
    keep[0] = False
    mask = keep[parts]
    n = int(mask.sum())
    if not n:
        return [], image
    index = np.full(mask.shape, -1)
    index[mask] = np.arange(n)
    cost = 1 / (0.15 + np.minimum(strength / (8 * noise), 1.5))
    rows, cols, vals = [], [], []
    h, w = mask.shape
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        a = (slice(0, h - dy), slice(max(0, -dx), w - max(0, dx)))
        b = (slice(dy, h), slice(max(0, dx), w - max(0, -dx)))
        ok = mask[a] & mask[b]
        rows.append(index[a][ok]), cols.append(index[b][ok])
        vals.append((cost[a][ok] + cost[b][ok]) * np.hypot(dx, dy) / 2)
    graph = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (n, n)).tocsr()
    # Each flash starts where it is brightest.
    glow = nd.gaussian_filter(gray, 6)[mask]
    mine = parts[mask]
    order = np.lexsort((-glow, mine))
    sources = order[np.unique(mine[order], return_index=True)[1]]
    far, before, _ = dijkstra(graph, False, sources, return_predecessors=True, min_only=True)
    order = np.argsort(far)[: int(np.isfinite(far).sum())]
    reach = np.zeros(n)
    clear = np.minimum(strength[mask] / (8 * noise), 1.5)
    best = np.full(n, -1)
    for i in order[::-1]:
        p = before[i]
        if p >= 0:
            v = reach[i] + 0.3 + clear[i]
            if v > reach[p]:
                reach[p], best[p] = v, i
    kids = [[] for _ in range(n)]
    for i in order:
        if before[i] >= 0:
            kids[before[i]].append(i)
    ys, xs = np.nonzero(mask)
    wide = 2.0 * size[mask]
    paths = []
    todo = [(i, -1, -1) for i in order if before[i] < 0 and kids[i]]
    while todo:
        i, parent, at = todo.pop()
        line = [before[i]] if parent >= 0 else []
        while i >= 0:
            line.append(i)
            i = best[i]
        if len(line) < 7 * STEP:
            continue
        me = len(paths)
        paths.append((line, parent, at))
        for j, node in enumerate(line[1 if parent >= 0 else 0 :], 1 if parent >= 0 else 0):
            for c in kids[node]:
                if c != best[node]:
                    todo.append((c, me, j))
    out = []
    for line, parent, at in paths:
        p = np.stack((xs[line], ys[line]), 1).astype(float)
        ww = wide[line].astype(float)
        # Pixel paths are stairs: only that is taken out, the jags stay.
        p = nd.gaussian_filter1d(p, 1.6, 0, mode="nearest")
        s = np.concatenate(([0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))))
        t = np.arange(0, s[-1], STEP)
        q = np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], 1) / STEP
        ww = nd.gaussian_filter1d(np.interp(t, s, ww), 2.0, mode="nearest") / STEP
        out.append(dict(q=q, w=ww, parent=parent, at=0 if parent < 0 else s[min(at, len(s) - 1)] / STEP))
    return out, image


def main(photos, out):
    points, start, home, forks, names = [], [0], [], [], []
    files = sorted(Path(photos).glob("*.png"))
    # Whole lightning photographs which were never cut, beside the folder of cut ones.
    cut = {f.stem for f in files}
    files += [f for f in (Path(photos).parent / "spark" / f"wm_{n}.jpg" for n in WHOLE) if f.stem not in cut]
    for f in files:
        paths, image = cords(f)
        kept = {}
        for i, c in enumerate(paths):
            if len(c["q"]) < 10:
                continue
            kept[i] = len(home)
            points.extend(np.column_stack((c["q"], c["w"])))
            start.append(len(points))
            home.append(len(names))
        for i, c in enumerate(paths):
            a, b = kept.get(i), kept.get(c["parent"])
            if a is None or b is None:
                continue
            mother = paths[c["parent"]]["q"]
            j = int(min(round(c["at"]), len(mother) - 1))
            u = mother[min(j + 4, len(mother) - 1)] - mother[max(j - 4, 0)]
            v = c["q"][min(9, len(c["q"]) - 1)] - c["q"][0]
            angle = np.arctan2(u[0] * v[1] - u[1] * v[0], u @ v)
            forks.append((b, j, np.sign(angle) or 1, min(abs(angle), 2.2), len(c["q"])))
        print(f.name, "cords", len(kept), flush=True)
        if kept:
            names.append(f.stem)
        if f.suffix != ".png" or len(names) % 4 == 1:
            rgb = image.convert("RGB")
            draw = ImageDraw.Draw(rgb)
            for c in paths:
                draw.line([tuple(p * STEP) for p in c["q"]], fill=(255, 90, 40) if c["parent"] >= 0 else (40, 255, 80), width=2)
            rgb.save(Path(out).with_name(f"traced-{f.stem}.jpg"), quality=88)
    np.savez(out, points=np.array(points, np.float32), start=np.array(start, np.int64), home=np.array(home, np.int32), forks=np.array(forks, np.float32), homes=np.array(names))
    print("cords", len(home), "points", len(points), "forks", len(forks), "pictures", len(names))


if __name__ == "__main__":
    main(*sys.argv[1:])

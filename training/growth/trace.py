"""Fungal cords, traced out of photographs of soil trays into polylines.

    python trace.py PHOTOS OUT.npz [NAME ...]     # needs numpy, scipy, PIL

A ridge filter finds the threads. The shortest way along them from each of
their places back to the wood block in the middle is the way the fungus grew,
so the threads fall into a tree: trunks, and what leaves them, outward.

The file holds "cords", which train.py reads whatever was traced:
    points (n, 3)  x, y, width, in steps of the tracing, root first
    start  (c + 1) where each cord begins among the points
    home   (c)     which held-out unit it came from (a tray, a tree, a bolt)
    forks  (f, 5)  cord, point, side (-1, 1), angle (radians), length (steps)
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

STEP = 5.0  # pixels of a 2400 wide photograph for one step


def soil(rgb):
    warm = nd.gaussian_filter(rgb[..., 0] - rgb[..., 2], 6) > 0.09
    warm = nd.binary_opening(warm, iterations=4)
    parts, _ = nd.label(warm)
    big = np.bincount(parts.ravel())
    big[0] = 0
    tray = nd.binary_fill_holes(parts == big.argmax())
    return nd.binary_erosion(tray, iterations=int(0.02 * rgb.shape[1]))


def ridges(gray):
    best, size = np.zeros_like(gray), np.zeros_like(gray)
    for s in (1.3, 2.0, 3.0, 4.5):
        xx = nd.gaussian_filter(gray, s, order=(0, 2))
        yy = nd.gaussian_filter(gray, s, order=(2, 0))
        xy = nd.gaussian_filter(gray, s, order=(1, 1))
        low = 0.5 * (xx + yy - np.sqrt((xx - yy) ** 2 + 4 * xy**2))
        r = np.maximum(-low, 0) * s**1.6
        size[r > best] = s
        best = np.maximum(best, r)
    return best, size


def cords(path):
    image = Image.open(path).convert("RGB")
    k = 2400 / image.width
    image = image.resize((2400, round(image.height * k)), Image.LANCZOS)
    rgb = np.asarray(image, np.float32) / 255
    tray = soil(rgb)
    gray = rgb.mean(-1)
    strength, size = ridges(gray)
    noise = np.percentile(strength[tray], 60)
    low, high = tray & (strength > 2.2 * noise), tray & (strength > 5 * noise)
    parts, _ = nd.label(low, np.ones((3, 3)))
    keep = np.zeros(parts.max() + 1, bool)
    keep[parts[high]] = True
    keep[0] = False
    mask = keep[parts]
    # The wood block: the palest patch near the middle of the tray.
    cy, cx = [v.mean() for v in np.nonzero(tray)]
    yy, xx = np.mgrid[: gray.shape[0], : gray.shape[1]]
    near = np.hypot(yy - cy, xx - cx) < 260
    pale = nd.uniform_filter((gray > np.percentile(gray[tray], 88)).astype(np.float32), 90) * near
    by, bx = np.unravel_index(pale.argmax(), pale.shape)
    from_block = np.hypot(yy - by, xx - bx)
    mask &= from_block > 85
    cost = 1 / (0.15 + np.minimum(strength / (8 * noise), 1.5))
    found = tree(mask, cost, np.minimum(strength / (8 * noise), 1.5), 2.0 * size, from_block < 130)
    return (found, image, (bx, by)) if found else []


# The threads of a mask as a tree grown from its sources: the cheapest way back
# from every pixel, and at each pixel the child with the most behind it goes on.
def tree(mask, cost, clear, wide, roots):
    # The graph of the thread pixels, cheap where the thread is clear.
    n = int(mask.sum())
    index = np.full(mask.shape, -1)
    index[mask] = np.arange(n)
    rows, cols, vals = [], [], []
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        a = index[max(0, -dy) : mask.shape[0] - max(0, dy), max(0, -dx) : mask.shape[1] - max(0, -dx)]
        b = index[max(0, dy) :, max(0, dx) : mask.shape[1] - max(0, -dx)]
        b = b[: a.shape[0], : a.shape[1]]
        a = a[: b.shape[0], : b.shape[1]]
        ok = (a >= 0) & (b >= 0)
        ca = cost[mask][a[ok]] if ok.any() else []
        cb = cost[mask][b[ok]] if ok.any() else []
        rows.append(a[ok]), cols.append(b[ok]), vals.append((ca + cb) * np.hypot(dx, dy) / 2)
    graph = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (n, n)).tocsr()
    sources = np.nonzero(roots[mask])[0]
    if not len(sources):
        return []
    far, before, _ = dijkstra(graph, False, sources, return_predecessors=True, min_only=True)
    order = np.argsort(far)[: int(np.isfinite(far).sum())]
    # How much clear thread hangs from each pixel decides which child is the trunk.
    reach = np.zeros(n)
    clear = clear[mask]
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
    wide = wide[mask]
    paths = []  # (pixel indices, parent path, place on it)
    todo = [(i, -1, -1) for i in order if before[i] < 0 and kids[i]]
    while todo:
        i, parent, at = todo.pop()
        line = [before[i]] if parent >= 0 else []
        while i >= 0:
            line.append(i)
            i = best[i]
        if len(line) < 9 * STEP:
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
        w = wide[line].astype(float)
        p = nd.gaussian_filter1d(p, 2.0, 0, mode="nearest")
        s = np.concatenate(([0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))))
        t = np.arange(0, s[-1], STEP)
        q = np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], 1)
        q /= STEP
        ww = nd.gaussian_filter1d(np.interp(t, s, w), 2.0, mode="nearest") / STEP
        out.append(dict(q=q, w=ww, parent=parent, at=0 if parent < 0 else s[min(at, len(s) - 1)] / STEP))
    return out



# What train.py reads, from the trees of many pictures: found is a list of
# (name of the held-out unit, its paths).
def save(found, out):
    points, start, home, forks, trays = [], [0], [], [], {}
    for tray, paths in found:
        trays.setdefault(tray, len(trays))
        kept = {}
        for i, c in enumerate(paths):
            if len(c["q"]) < 12:
                continue
            kept[i] = len(home)
            points.extend(np.column_stack((c["q"], c["w"])))
            start.append(len(points))
            home.append(trays[tray])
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
    names = sorted(trays, key=trays.get)
    np.savez(
        out,
        points=np.array(points, np.float32),
        start=np.array(start, np.int64),
        home=np.array(home, np.int32),
        forks=np.array(forks, np.float32),
        homes=np.array(names),
    )
    print("cords", len(home), "points", len(points), "forks", len(forks), "trays", names)



def main(photos, out, *names):
    photos = Path(photos)
    files = [photos / n for n in names] or sorted(photos.glob("*.jpg"))
    found = []
    for f in files:
        got = cords(f)
        if not got:
            continue
        paths, image, block = got
        # Trays are named species_treatment_day_tray: the tray is what is held out.
        bits = f.stem.split("_")
        found.append((f"{bits[0]}_{bits[-1]}", paths))
        print(f.name, "paths", len(paths), flush=True)
        if f == files[0] or "d8_1" in f.name:
            look(image, paths, Path(out).with_name(f"traced-{f.stem}.jpg"))
    save(found, out)


def look(image, paths, out):
    draw = ImageDraw.Draw(image)
    rng = np.random.default_rng(1)
    for c in paths:
        color = tuple(int(v) for v in rng.integers(40, 256, 3))
        color = (color[0], 40, color[2]) if c["parent"] >= 0 else (40, 255, 80)
        draw.line([tuple(p * STEP) for p in c["q"]], fill=color, width=3)
    image.save(out, quality=88)


if __name__ == "__main__":
    main(*sys.argv[1:])

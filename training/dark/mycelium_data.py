"""Real veins, one by one, from pictures of living networks.

Fungi: "Fungal Network Analysis - Dataset", basidiomycota.zip, nine photographs of
Phallus impudicus, Phanerochaete velutina and Resinicium bicolor growing over soil
out of a block of wood. Aguilar-Trigueros, Boddy, Rillig, Fricker, CC BY 4.0,
https://doi.org/10.5281/zenodo.5725751.

    python mycelium_data.py WORK      # WORK/fungi/*.jpg -> WORK/veins.npz

Ridges of the picture become a skeleton, the shortest way to the root gives it a
direction, and at every fork the vein goes on where more of the network hangs. A
vein is 32 headings against its parent, 32 widths, 32 places where another one
leaves, to the left or to the right, and its length. Changes: all of that.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra

POINTS = 32
KINDS = "Pi", "Pv", "Rb"
SCALES = 1.0, 1.4, 2.0, 2.8, 4.0, 5.6


def ridges(v):
    """How much of a bright line runs through each pixel, and how wide it is."""
    best, size = np.zeros_like(v), np.ones_like(v)
    for s in SCALES:
        yy, xx, xy = (nd.gaussian_filter(v, s, order=o) * s * s for o in ((2, 0), (0, 2), (1, 1)))
        low = 0.5 * (xx + yy) - np.sqrt(0.25 * (xx - yy) ** 2 + xy * xy)
        high = xx + yy - low
        line = np.maximum(0, -low - 1.2 * np.maximum(0, -high))
        more = line > best
        best[more], size[more] = line[more], s
    return best, 2.2 * size


def thin(mask):
    """Zhang and Suen's thinning."""
    m = np.pad(mask, 1).astype(np.uint8)
    while True:
        gone = 0
        for odd in (0, 1):
            p = [np.roll(m, s, (0, 1)) for s in ((1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1), (0, 1), (1, 1))]
            count = sum(p)
            turns = sum((p[i] == 0) & (p[(i + 1) % 8] == 1) for i in range(8))
            a, b = (p[0] * p[2] * p[4], p[2] * p[4] * p[6]) if not odd else (p[0] * p[2] * p[6], p[0] * p[4] * p[6])
            cut = (m == 1) & (count >= 2) & (count <= 6) & (turns == 1) & (a == 0) & (b == 0)
            m[cut] = 0
            gone += cut.sum()
        if not gone:
            return m[1:-1, 1:-1].astype(bool)


def tree(skeleton, width, root):
    """Pixels, their way to the root, and how much hangs on each."""
    ys, xs = np.nonzero(skeleton)
    index = np.full(skeleton.shape, -1)
    index[ys, xs] = np.arange(len(ys))
    pad = np.pad(index, 1, constant_values=-1)
    rows, cols, costs = [], [], []
    wide = width[ys, xs]
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        to = pad[ys + 1 + dy, xs + 1 + dx]
        ok = to >= 0
        a, b = np.flatnonzero(ok), to[ok]
        rows.append(a), cols.append(b)
        costs.append(np.hypot(dy, dx) / (wide[a] + wide[b]))
    r, c, v = map(np.concatenate, (rows, cols, costs))
    graph = coo_matrix((v, (r, c)), (len(ys), len(ys))).tocsr()
    # A piece that does not touch the root starts where it comes nearest to it.
    _, piece = connected_components(graph, False)
    gap = nd.distance_transform_edt(~root)[ys, xs]
    first = np.lexsort((gap, piece))
    first = first[np.r_[True, np.diff(piece[first]) > 0]]
    near = np.unique(np.r_[np.flatnonzero(root[ys, xs]), first])
    away, back, _ = dijkstra(graph, False, near, return_predecessors=True, min_only=True)
    order = np.argsort(away)
    order = order[np.isfinite(away[order])]
    hangs = wide.copy()
    for i in order[::-1]:
        if back[i] >= 0:
            hangs[back[i]] += hangs[i]
    return ys, xs, wide, back, order, hangs


def veins(skeleton, width, root, least=26):
    ys, xs, wide, back, order, hangs = tree(skeleton, width, root)
    kids = [[] for _ in ys]
    for i in order:
        if back[i] >= 0:
            kids[back[i]].append(i)
    at = np.stack((xs, ys), 1).astype(float)
    todo = [(i, None) for i in order if back[i] < 0]
    paths = []
    while todo:
        i, parent = todo.pop()
        path = [i]
        mine, forks = len(paths), []
        while kids[i]:
            best = max(kids[i], key=lambda j: hangs[j])
            for j in kids[i]:
                if j != best and hangs[j] > least * wide[j] * 0.7:
                    forks.append((len(path) - 1, j))
            i = best
            path.append(i)
        paths.append((path, parent, forks))
        todo += [(j, (mine, k)) for k, j in forks]
    # Next to a fork the thicker vein is measured, so look a little further on.
    def begins(path, mother):
        skip = min(int(1.2 * mother), len(path) // 2)
        return np.median(wide[path[skip : skip + max(8, len(path) // 4)]])

    size_of = {path[0]: begins(path, wide[path[0]]) for path, _, _ in paths}
    lines = []
    for path, _, _ in paths:
        p = nd.gaussian_filter1d(at[path], 2.5, axis=0, mode="nearest") if len(path) > 6 else at[path]
        lines.append(p)
    out = []
    for n, (path, parent, forks) in enumerate(paths):
        p = lines[n]
        steps = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        length = steps[-1]
        if parent is None or length < least:
            continue
        mother, k = lines[parent[0]], parent[1]
        a, b = mother[max(0, k - 6)], mother[min(len(mother) - 1, k + 6)]
        base = np.arctan2(*(b - a)[::-1])
        w = nd.gaussian_filter1d(wide[path], 4, mode="nearest")
        first = size_of[path[0]]
        s = (np.arange(POINTS + 1)) / POINTS * length
        q = np.stack([np.interp(s, steps, p[:, i]) for i in (0, 1)], 1)
        d = np.diff(q, axis=0)
        turn = np.unwrap(np.arctan2(d[:, 1], d[:, 0])) - base
        turn -= 2 * np.pi * np.round(turn[:4].mean() / (2 * np.pi))
        size = np.interp(s[1:] - length / POINTS / 2, steps, w) / first
        bud = np.zeros(POINTS)
        for k, j in forks:
            c = min(POINTS - 1, int(steps[k] / length * POINTS))
            away = at[j] - at[path[k]]
            i = j
            for _ in range(8):
                if not kids[i]:
                    break
                i = max(kids[i], key=lambda x: hangs[x])
                away = at[i] - at[path[k]]
            side = np.sign(d[c][0] * away[1] - d[c][1] * away[0]) or 1.0
            share = min(1.0, size_of[j] / max(w[k], 1e-3))
            if share > abs(bud[c]):
                bud[c] = side * share
        # Every vein is seen turning the same way out of its parent.
        flip = 1.0 if turn[:6].mean() >= 0 else -1.0
        out.append(np.r_[flip * turn, np.log(size).clip(-1.6, 0.7), flip * bud, np.log(length / first), np.log(first)])
    return np.array(out, np.float32)


def fungus(path):
    v = np.asarray(Image.open(path).convert("RGB"), np.float32)
    blue = v[..., 2]
    smooth = nd.gaussian_filter(blue, 1.0)
    flat = smooth - nd.gaussian_filter(nd.minimum_filter(nd.gaussian_filter(blue, 6), 41), 20)
    # The soil is brown, the tray and the labels are not.
    warm = nd.gaussian_filter(v[..., 0] - v[..., 2], 60)
    warm = warm > 0.55 * np.quantile(warm, 0.8)
    inside = nd.binary_erosion(warm, iterations=60, border_value=1)
    # The block of wood is the largest thing that is bright and yellow.
    wood = nd.gaussian_filter((v[..., 0] > 165) & (v[..., 0] - v[..., 2] > 45), 14, output=np.float32) > 0.6
    label, n = nd.label(wood & inside)
    size = nd.sum_labels(np.ones_like(label), label, np.arange(1, n + 1))
    block = nd.binary_dilation(label == 1 + np.argmax(size), iterations=30)
    return flat, inside & ~nd.binary_erosion(block, iterations=12), block, size.max()


def read(path):
    flat, inside, root, size = fungus(path)
    line, width = ridges(flat)
    level = max(3.0, np.quantile(line[inside], 0.9))
    strong, weak = line > 1.6 * level, line > 0.8 * level
    label, n = nd.label(weak & inside, np.ones((3, 3)))
    keep = np.unique(label[strong & inside])
    size_of = np.bincount(label.ravel(), minlength=n + 1)
    good = np.zeros(n + 1, bool)
    good[keep] = size_of[keep] > 80
    good[0] = False
    skeleton = thin(good[label])
    found = veins(skeleton, width, root)
    print(path.name, "root", int(size), "pixels", int(skeleton.sum()), "veins", len(found), flush=True)
    return found


def main(work):
    files = sorted((work / "fungi").glob("*.jpg"))
    parts = [read(p) for p in files]
    source = np.repeat(np.arange(len(files)), [len(v) for v in parts])
    kind = np.array([KINDS.index(p.name[:2]) for p in files])[source]
    np.savez(work / "veins.npz", x=np.concatenate(parts), kind=kind, source=source, files=[p.name for p in files])
    print(np.bincount(kind))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("work", type=Path)
    main(parser.parse_args().work)

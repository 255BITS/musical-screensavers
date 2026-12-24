"""Threads of real caustic nets, traced into cords for train.py.

    py20 caustic_trace.py PHOTOS koi.txt OUT.npz

The photographs are R-CAUSTIC's: a lit pool bed less the same bed without
caustics (CC BY 4.0, https://zenodo.org/records/10728861). Ridges are thinned to
their middle lines. Where lines meet, the two which carry on most nearly
straight are one cord and the rest leave it.
"""

import hashlib
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from trace import ridges

STEP = 4.5  # pixels of a 1200 wide photograph for one step
NEAR = [(-1, -1), (-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1)]


def thin(mask):
    m = np.pad(mask, 1).astype(np.uint8)
    changed = True
    while changed:
        changed = False
        for turn in (0, 1):
            p = [np.roll(m, (-dy, -dx), (0, 1)) for dy, dx in NEAR[1:] + NEAR[:1]]
            many = sum(p)
            turns = sum((p[k] == 0) & (p[(k + 1) % 8] == 1) for k in range(8))
            a, b = (p[0] * p[2] * p[4], p[2] * p[4] * p[6]) if not turn else (p[0] * p[2] * p[6], p[0] * p[4] * p[6])
            off = (m == 1) & (many >= 2) & (many <= 6) & (turns == 1) & (a == 0) & (b == 0)
            changed |= bool(off.any())
            m[off] = 0
    return m[1:-1, 1:-1].astype(bool)


def edges(line):
    """Runs between the places where lines meet or end, and those places."""
    count = nd.convolve(line.astype(int), np.ones((3, 3), int), mode="constant") - 1
    knot = line & (count > 2)
    knots, _ = nd.label(nd.binary_dilation(knot, np.ones((3, 3))) & line, np.ones((3, 3)))
    parts, n = nd.label(line & (knots == 0), np.ones((3, 3)))
    out = []
    for i, box in enumerate(nd.find_objects(parts), 1):
        ys, xs = np.nonzero(parts[box] == i)
        pts = set(zip(ys + box[0].start, xs + box[1].start))
        ends = [p for p in pts if sum((p[0] + a, p[1] + b) in pts for a, b in NEAR) < 2]
        p, run = (ends or list(pts))[0], []
        while p is not None:
            run.append(p)
            pts.discard(p)
            # Straight neighbours first.
            p = next(((p[0] + a, p[1] + b) for a, b in NEAR[1::2] + NEAR[::2] if (p[0] + a, p[1] + b) in pts), None)
        if len(run) < 3:
            continue
        ends = []
        for y, x in (run[0], run[-1]):
            near = knots[max(0, y - 2) : y + 3, max(0, x - 2) : x + 3]
            ends.append(int(near.max()))
        out.append((np.array(run, float)[:, ::-1], ends))
    return out


def heading(run, at_start):
    """The way a run leaves its end."""
    r = run if at_start else run[::-1]
    d = r[min(len(r) - 1, 10)] - r[0]
    return d / (np.linalg.norm(d) + 1e-9)


def cords(path):
    image = Image.open(path).convert("L")
    image = image.resize((1200, round(image.height * 1200 / image.width)), Image.LANCZOS)
    gray = np.asarray(image, np.float32) / 255
    gray = np.clip(gray - 0.6 * nd.gaussian_filter(gray, 12), 0, 1)
    strength, size = ridges(gray)
    low, high = strength > np.quantile(strength, 0.8), strength > np.quantile(strength, 0.93)
    parts, _ = nd.label(low, np.ones((3, 3)))
    keep = np.zeros(parts.max() + 1, bool)
    keep[parts[high]] = True
    keep[0] = False
    line = thin(keep[parts])
    runs = edges(line)
    at = {}
    for i, (run, ends) in enumerate(runs):
        for e in (0, 1):
            if ends[e]:
                at.setdefault(ends[e], []).append((i, e))
    on, left = {}, {}
    for knot, list_ in at.items():
        pairs = sorted(
            (float(heading(runs[i][0], e == 0) @ heading(runs[j][0], f == 0)), (i, e), (j, f))
            for n, (i, e) in enumerate(list_)
            for j, f in list_[n + 1 :]
            if i != j
        )
        for dot, a, b in pairs:
            if dot < -0.4 and a not in on and b not in on:
                on[a], on[b] = b, a
        for a in list_:
            if a not in on:
                left.setdefault(knot, []).append(a)
    seen, out = set(), []
    for first in sorted(range(len(runs)), key=lambda i: ((i, 0) in on) + ((i, 1) in on)):
        if first in seen:
            continue
        i, e = first, 0 if (first, 0) not in on else 1
        chain, knots = [], []
        while i not in seen:
            seen.add(i)
            run, ends = runs[i]
            run = run if e == 0 else run[::-1]
            if chain and ends[e]:
                knots.append((len(chain), ends[e], i))
            chain.extend(run)
            out_end = (i, 1 - e)
            if out_end not in on:
                break
            i, e = on[out_end]
        chain = np.array(chain)
        step = np.concatenate(([0], np.cumsum(np.hypot(*np.diff(chain, axis=0).T))))
        n = int(step[-1] / STEP) + 1
        if n < 8:
            continue
        s = np.arange(n) * STEP
        xy = np.stack([np.interp(s, step, chain[:, k]) for k in (0, 1)], 1)
        w = 2 * nd.map_coordinates(nd.gaussian_filter(size, 2), [xy[:, 1], xy[:, 0]], order=1)
        forks = []
        for where, knot, _ in knots:
            for j, f in left.get(knot, []):
                there = runs[j][0]
                long = np.hypot(*np.diff(there, axis=0).T).sum() / STEP
                k = min(n - 2, int(step[where] / STEP))
                along = xy[min(n - 1, k + 2)] - xy[max(0, k - 2)]
                along /= np.linalg.norm(along) + 1e-9
                way = heading(there, f == 0)
                cross = along[0] * way[1] - along[1] * way[0]
                forks.append((k, 1 if cross > 0 else -1, float(np.arccos(np.clip(along @ way, -1, 1))), float(long)))
        out.append((np.column_stack((xy / STEP, w / STEP)), forks))
    return out


def main(photos, names, to):
    rows = [l.split()[0] for l in Path(names).read_text().splitlines() if l.strip() and l[0] != "#"]
    points, start, home, forks, homes = [], [0], [], [], []
    held = {r for r in sorted(rows, key=lambda r: hashlib.sha1(r.encode()).hexdigest())[:6]}
    for name in rows:
        found = cords(Path(photos) / name)
        unit = len(homes)
        homes.append(Path(name).stem[-20:] + ("_3" if name in held else ""))
        for p, f in found:
            forks += [(len(home), *v) for v in f]
            points.append(p)
            start.append(start[-1] + len(p))
            home.append(unit)
        print(unit, len(found), flush=True)
    np.savez(to, points=np.concatenate(points).astype(np.float32), start=np.array(start, np.int64),
             home=np.array(home), forks=np.array(forks, np.float32), homes=np.array(homes))
    print("cords", len(home), "points", start[-1], "forks", len(forks))


if __name__ == "__main__":
    main(*sys.argv[1:])

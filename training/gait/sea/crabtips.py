"""Leg tips of crabs walking on a ball, from the top view.

    python -I training/gait/sea/crabtips.py FRAMES OUT.npz all|NAME [SHEET.jpg]

FRAMES holds f0000.jpg ... cut from movie S6 of the supplement of "Stealth and
deception: adaptive motion camouflage in hunting broadclub cuttlefish"
(doi:10.1126/sciadv.adr3686, CC BY 4.0), cropped 500x440 at 230,40. In each
frame the crab is what is dark on the pale ball. A tip is a far end of that
shape as walked through it from the body, and it belongs to the leg whose root
that walk goes through.
"""

import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 500, 440
# For each animal's span of frames: the middle of the body and its half axes,
# where the claws point in the picture (x right, y down), and where each tracked
# walking leg leaves the body, second to fifth pereiopod, marked by eye. The
# first pereiopods are the claws and are not tracked. "a" is one crab over two
# trials. Legs mostly behind the holder are not listed.
BODIES = {
    "a": {
        "frames": (0, 600),
        "centre": (223, 255),
        "half": (84, 80),
        "hidden": (180, 170, 262, 312),
        "front": (-0.82, 0.57),
        "sides": {"L": [(280, 322), (300, 298), (312, 268), (308, 245)]},
    },
    "c": {
        "frames": (750, 978),
        "centre": (227, 236),
        "half": (86, 62),
        "hidden": (180, 170, 262, 312),  # under the yellow holder
        "front": (0.0, -1.0),
        "sides": {
            "R": [(303, 200), (316, 222), (312, 254), (297, 278)],
            "L": [(140, 217), (140, 242), (147, 266), (168, 287)],
        },
    },
    "d": {
        "frames": (1125, 1340),
        "centre": (224, 240),
        "half": (70, 70),
        "hidden": (180, 172, 265, 314),
        "front": (-0.75, 0.66),
        "sides": {"L": [(285, 300), (292, 275), (297, 251), (297, 227)]},
    },
}


def mask_of(frame):
    im = Image.open(frame).convert("RGB")
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(0.8)), np.float32)
    grey = a @ [0.299, 0.587, 0.114]
    yy, xx = np.mgrid[0:H, 0:W]
    dark = (grey < 112) & (np.hypot(xx - 232, yy - 222) < 222)
    # the red rim of the ball
    dark &= ~((a[..., 0] > a[..., 1] * 1.35) & (np.hypot(xx - 232, yy - 222) > 195))
    return im, dark


def walk(dark, body):
    """Geodesic distance from the body through the dark pixels."""
    dist = np.full((H, W), -1.0, np.float32)
    back = np.full((H, W), -1, np.int64)
    todo = deque()
    for y, x in zip(*np.nonzero(body)):
        dist[y, x] = 0
        todo.append((y, x))
    near = [(1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.41), (1, -1, 1.41), (-1, 1, 1.41), (-1, -1, 1.41)]
    while todo:
        y, x = todo.popleft()
        for dy, dx, step in near:
            a, b = y + dy, x + dx
            if 0 <= a < H and 0 <= b < W and dark[a, b]:
                d = dist[y, x] + step
                if dist[a, b] < 0 or d < dist[a, b] - 1e-3:
                    dist[a, b] = d
                    back[a, b] = y * W + x
                    todo.append((a, b))
    return dist, back


def tips(dist, back, least=34):
    """Far ends: pixels no neighbour within 6 is farther than."""
    im = Image.fromarray(np.clip(dist * 1.0, 0, 255).astype(np.uint8))
    top = np.asarray(im.filter(ImageFilter.MaxFilter(13)), np.float32)
    found = []
    ys, xs = np.nonzero((dist > least) & (np.clip(dist, 0, 255).astype(np.uint8) >= top))
    for y, x in sorted(zip(ys, xs), key=lambda p: -dist[p]):
        if any(abs(y - t["tip"][1]) + abs(x - t["tip"][0]) < 14 for t in found):
            continue
        path, p = [(x, y)], back[y, x]
        while p >= 0:
            a, b = divmod(int(p), W)
            path.append((b, a))
            p = back[a, b]
        path = np.array(path[::-1], float)  # root first
        found.append({"tip": path[-1], "root": path[min(4, len(path) - 1)], "path": path, "long": float(dist[y, x])})
    return found


def knee_of(path):
    """Where the leg bends most: farthest from the line root to tip."""
    a, b = path[0], path[-1]
    d = b - a
    off = np.abs(d[0] * (path[:, 1] - a[1]) - d[1] * (path[:, 0] - a[0])) / max(np.hypot(*d), 1e-6)
    lo, hi = len(path) // 5, len(path) * 4 // 5 + 1
    return path[lo + int(np.argmax(off[lo:hi]))]


def body_of(spec):
    yy, xx = np.mgrid[0:H, 0:W]
    cx, cy = spec["centre"]
    a, b = spec["half"]
    body = ((xx - cx) / a) ** 2 + ((yy - cy) / b) ** 2 < 1
    if "hidden" in spec:
        x0, y0, x1, y1 = spec["hidden"]
        body |= (xx >= x0) & (xx < x1) & (yy >= y0) & (yy < y1)
    return body


def look(frame, spec):
    im, dark = mask_of(frame)
    body = body_of(spec)
    dist, back = walk(dark | body, body)
    return im, dark, tips(dist, back)


def track(frames, spec):
    """For each leg the tip that is nearest to where it was going and whose walk
    leaves the body where that leg does. Frames without one are bridged."""
    span = range(*spec["frames"])
    roots = np.array([p for side in spec["sides"].values() for p in side], float)
    count = len(roots)
    tip = np.full((len(span), count, 2), np.nan)
    knee = np.full((len(span), count, 2), np.nan)
    last, speed, lost = [None] * count, np.zeros((count, 2)), np.zeros(count)
    for n, f in enumerate(span):
        _, _, found = look(frames / f"f{f:04d}.jpg", spec)
        # every leg's choices, best pairs first, a tip used once
        pairs = []
        for leg in range(count):
            for k, t in enumerate(found):
                off = np.linalg.norm(t["root"] - roots[leg])
                if off > 24:
                    continue
                cost = off / 16 - t["long"] / 60
                if last[leg] is not None:
                    jump = np.linalg.norm(t["tip"] - last[leg] - speed[leg])
                    if jump > 34 + 9 * lost[leg]:
                        continue
                    cost += jump / 22
                pairs.append((cost, leg, k))
        legs, used = set(), set()
        for _, leg, k in sorted(pairs):
            if leg in legs or k in used:
                continue
            legs.add(leg)
            used.add(k)
            t = found[k]
            if last[leg] is not None:
                speed[leg] = 0.5 * (t["tip"] - last[leg]) / (1 + lost[leg])
            last[leg] = t["tip"]
            tip[n, leg] = t["tip"]
            knee[n, leg] = knee_of(t["path"])
        for leg in range(count):
            if leg in legs:
                lost[leg] = 0
            else:
                lost[leg] += 1
                speed[leg] = 0
                if lost[leg] > 6:
                    last[leg] = None
    return tip, knee


def bridge(a):
    """Gaps filled along straight lines, then a three frame median."""
    out = a.copy()
    t = np.arange(len(a))
    for leg in range(a.shape[1]):
        for c in range(2):
            have = np.isfinite(a[:, leg, c])
            if have.sum() < 2:
                continue
            out[:, leg, c] = np.interp(t, t[have], a[have, leg, c])
    pad = np.concatenate((out[:1], out, out[-1:]))
    return np.median(np.stack((pad[:-2], pad[1:-1], pad[2:])), 0)


COLOURS = [(255, 40, 40), (40, 255, 40), (40, 120, 255), (255, 200, 0)]
COLOURS += [(255, 0, 255), (0, 255, 255), (255, 255, 255), (255, 120, 0)]


def main():
    frames, out, only = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    data, sheet = {}, []
    for name, spec in BODIES.items():
        if only != "all" and name not in only:
            continue
        tip, knee = track(frames, spec)
        seen = np.isfinite(tip[..., 0])
        legs = [side + str(k) for side in spec["sides"] for k in (2, 3, 4, 5)]
        print(name, "frames", len(tip), "share seen", " ".join(f"{l} {v:.2f}" for l, v in zip(legs, seen.mean(0))))
        data[name + "_tip"], data[name + "_knee"], data[name + "_seen"] = bridge(tip), bridge(knee), seen
        data[name + "_centre"] = np.array(spec["centre"], float)
        data[name + "_front"] = np.array(spec["front"], float)
        data[name + "_half"] = np.array(spec["half"], float)
        data[name + "_legs"] = np.array(legs)
        roots = [p for side in spec["sides"].values() for p in side]
        for n in range(0, len(tip), 6):
            im = Image.open(frames / f"f{spec['frames'][0] + n:04d}.jpg").convert("RGB")
            d = ImageDraw.Draw(im)
            for leg in range(len(legs)):
                t, k = data[name + "_tip"][n, leg], data[name + "_knee"][n, leg]
                if not np.isfinite(t[0]):
                    continue
                d.line([roots[leg], tuple(k), tuple(t)], fill=COLOURS[leg], width=2)
                r = 5 if seen[n, leg] else 2
                d.ellipse((*(t - r), *(t + r)), outline=COLOURS[leg], width=2)
            d.text((420, 420), f"{name} {spec['frames'][0] + n}", fill=(0, 0, 0))
            sheet.append(im)
    np.savez_compressed(out, **data)
    if len(sys.argv) > 4:
        page = Image.new("RGB", (W * 6, H * ((len(sheet) + 5) // 6)), "white")
        for i, im in enumerate(sheet):
            page.paste(im, ((i % 6) * W, (i // 6) * H))
        page.resize((page.width // 2, page.height // 2)).save(sys.argv[4], quality=80)


if __name__ == "__main__":
    main()

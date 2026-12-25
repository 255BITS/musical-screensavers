"""How far a cuttlefish's fin reaches out, station by station, frame by frame.

    python -I training/gait/sea/cuttlefin.py FRAMES OUT.npz [SHEET.jpg]

FRAMES holds a0001.png ... of 'Giant cuttlefish (Sepia apama).webm' by southoz
(Wikimedia Commons, CC BY 2.0): a giant cuttlefish holding station, seen from
above. The mantle is followed through the clip by its own speckle from the
keys below (top of the mantle and the neck, marked by eye); out from the mantle
each side, the first water or weed marks the fin's edge.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

KEYS = {
    301: ((305, 86), (319, 207)),
    326: ((313, 72), (301, 202)),
    351: ((317, 64), (297, 205)),
    376: ((329, 51), (293, 202)),
    401: ((344, 123), (301, 276)),
    426: ((359, 115), (307, 271)),
    451: ((367, 60), (293, 227)),
    476: ((413, 47), (303, 217)),
    501: ((412, 58), (297, 229)),
    526: ((409, 55), (291, 225)),
    551: ((408, 55), (287, 225)),
}
STATIONS = np.linspace(0.08, 0.78, 15)


def frame(folder, f):
    return np.array(Image.open(folder / f"a{f:04d}.png").convert("RGB"), np.float32)


def place(a, n, u, v):
    """Picture points of mantle coordinates: u down the axis, v to the picture's right."""
    axis = n - a
    across = np.array([axis[1], -axis[0]])
    return a + u[..., None] * axis + v[..., None] * across


def sample(img, q):
    x = np.clip(q[..., 0], 0, img.shape[1] - 1.001)
    y = np.clip(q[..., 1], 0, img.shape[0] - 1.001)
    i, j = x.astype(int), y.astype(int)
    fx, fy = (x - i), (y - j)
    if img.ndim == 3:
        fx, fy = fx[..., None], fy[..., None]
    return (img[j, i] * (1 - fx) + img[j, i + 1] * fx) * (1 - fy) + (img[j + 1, i] * (1 - fx) + img[j + 1, i + 1] * fx) * fy


def step(before, after, a, n):
    """The shift and turn of the mantle from one frame to the next."""
    u, v = np.meshgrid(np.linspace(0.12, 0.9, 48), np.linspace(-0.3, 0.3, 36))
    want = sample(before, place(a, n, u, v))
    want = (want - want.mean()) / want.std()
    best = (0.0, 0.0, 0.0)
    for spread, turns in ((np.arange(-12, 13, 3.0), np.arange(-4, 5, 2.0)), (np.arange(-2, 2.1, 1.0), np.arange(-1, 1.1, 0.5))):
        found = []
        for t in best[2] + turns:
            c, s = np.cos(np.radians(t)), np.sin(np.radians(t))
            mid = (a + n) / 2
            turn = np.array([[c, -s], [s, c]])
            a2, n2 = mid + turn @ (a - mid), mid + turn @ (n - mid)
            q = place(a2, n2, u, v)
            for dx in best[0] + spread:
                for dy in best[1] + spread:
                    got = sample(after, q + (dx, dy))
                    got = got - got.mean()
                    found.append(((want * got).mean() / (got.std() + 1e-6), dx, dy, t))
        score, *best = max(found)
    dx, dy, t = best
    c, s = np.cos(np.radians(t)), np.sin(np.radians(t))
    mid = (a + n) / 2
    turn = np.array([[c, -s], [s, c]])
    return mid + turn @ (a - mid) + (dx, dy), mid + turn @ (n - mid) + (dx, dy), score


def follow(folder):
    """Followed both ways between each pair of keys and blended, so that the
    keys hold and the speckle carries the motion between them."""
    keys = sorted(KEYS)
    poses, scores = {}, []
    grey = {}

    def g(f):
        if f not in grey:
            grey[f] = frame(folder, f).mean(2)
        return grey[f]

    for lo, hi in zip(keys, keys[1:]):
        runs = []
        for first, last, way in ((lo, hi, 1), (hi, lo, -1)):
            a, n = (np.array(p, float) for p in KEYS[first])
            run = {first: np.r_[a, n]}
            for f in range(first + way, last + way, way):
                a, n, score = step(g(f - way), g(f), a, n)
                scores.append(score)
                run[f] = np.r_[a, n]
            runs.append(run)
        for f in range(lo, hi + 1):
            w = (f - lo) / (hi - lo)
            poses[f] = (1 - w) * runs[0][f] + w * runs[1][f]
        grey.clear()
    return poses, float(np.median(scores))


def edges(img, pose):
    """Reach of the fin's edge from the axis, in mantle lengths, each side."""
    a, n = pose[:2], pose[2:]
    long = np.linalg.norm(n - a)
    out = np.full((2, len(STATIONS)), np.nan)
    for side, sign in enumerate((-1, 1)):
        for k, s in enumerate(STATIONS):
            r = np.arange(0.1 * long, 0.85 * long)
            q = place(a, n, np.full(r.shape, s), sign * r / long)
            c = sample(img, q)
            red, green, blue = c[:, 0], c[:, 1], c[:, 2]
            bare = (red <= 0.9 * green) & (blue <= 0.77 * green)
            run = np.convolve(bare.astype(int), np.ones(6, int), "valid")
            at = np.flatnonzero(run >= 6)
            inside = (q[:, 0] > 1) & (q[:, 0] < img.shape[1] - 2) & (q[:, 1] > 1) & (q[:, 1] < img.shape[0] - 2)
            if len(at) and inside[: at[0] + 1].all():
                out[side, k] = r[at[0]] / long
    return out


def main():
    folder, target = Path(sys.argv[1]), sys.argv[2]
    poses, score = follow(folder)
    print("frames", len(poses), "median match", round(score, 3))
    frames = sorted(poses)
    reach = np.array([edges(frame(folder, f), poses[f]) for f in frames])
    np.savez_compressed(target, frames=np.array(frames), pose=np.array([poses[f] for f in frames]), reach=reach, stations=STATIONS)
    print("found", np.isfinite(reach).mean().round(3))
    if len(sys.argv) > 3:
        page = Image.new("RGB", (6 * 360, 4 * 320))
        for k, i in enumerate(range(0, len(frames), max(1, len(frames) // 24))):
            if k >= 24:
                break
            f = frames[i]
            im = Image.open(folder / f"a{f:04d}.png").convert("RGB")
            d = ImageDraw.Draw(im)
            a, n = poses[f][:2], poses[f][2:]
            d.line([tuple(a), tuple(n)], fill=(255, 255, 0), width=2)
            long = np.linalg.norm(n - a)
            for side, sign in enumerate((-1, 1)):
                for j, s in enumerate(STATIONS):
                    if np.isfinite(reach[i, side, j]):
                        x, y = place(a, n, np.array(s), np.array(sign * reach[i, side, j]))
                        d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=(255, 0, 0))
            mid = (a + n) / 2
            im = im.crop((int(mid[0]) - 135, int(mid[1]) - 120, int(mid[0]) + 135, int(mid[1]) + 120)).resize((360, 320))
            ImageDraw.Draw(im).text((4, 4), str(f), fill=(255, 255, 255), font_size=18)
            page.paste(im, (360 * (k % 6), 320 * (k // 6)))
        page.save(sys.argv[3], quality=88)


if __name__ == "__main__":
    main()

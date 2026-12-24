"""Titles painted by matter: a small conditional ParticleGAN that learns what some
stuff looks like where a line or a shape runs through it, from photographs.

    py20     matter.py prepare PHOTOS WORK [--extract regions|dark|bright|mask] ...
    train20  matter.py train WORK TAG [steps]
    train20  matter.py compare WORK TAG
    train20  matter.py export WORK TAG NAME OUT

prepare needs numpy, scipy and PIL; the others need torch and ParticleGAN 0.20.0.
See README.md beside this file.
"""

import argparse
import hashlib
import json
import math
import struct
import sys
import time
from pathlib import Path

import numpy as np

EM = 48  # pixels of a crop for one em
SIZE = 64  # crops are SIZE x SIZE
CELL = 16  # pixels for one cell of the noise field
NOISE, Z, STYLE, N, OUT, COND = 4, 16, 64, 1024, 5, 2
WIDTHS = (64, 64, 48, 48, 32, 32, 16, 16)
STRIDES = (8, 8, 4, 4, 2, 2, 1, 1)  # pixels for one texel of each layer
NAMES = ("red", "green", "blue", "height", "cover")


# The condition. src/radio/matter.js computes the same numbers from a title.


def condition(mask):
    """Signed distance to the edge of the shape, far (.5 em) and near (4 px)."""
    from scipy.ndimage import distance_transform_edt as edt

    if mask.all() or not mask.any():
        d = np.full(mask.shape, EM if mask.any() else -EM, np.float32)
    else:
        d = np.where(mask, edt(mask) - 0.5, 0.5 - edt(~mask)).astype(np.float32)
    return np.stack((np.clip(d / (EM / 2), -1, 1), np.clip(d / 4, -1, 1)))


# Extractors: where is the line in a photograph?


def blur(x, s):
    from scipy.ndimage import gaussian_filter

    return gaussian_filter(x, s)


def clusters(rgb, k, rng):
    """Which pigment each pixel is."""
    flat = np.stack([blur(rgb[..., i], 1.5) for i in range(3)], -1).reshape(-1, 3)
    pick = flat[rng.choice(len(flat), min(20000, len(flat)), replace=False)]
    centers = pick[:1]
    for _ in range(k - 1):
        far = ((pick[:, None] - centers[None]) ** 2).sum(-1).min(1)
        centers = np.vstack((centers, pick[rng.choice(len(pick), p=far / far.sum())]))
    for _ in range(12):
        near = ((pick[:, None] - centers[None]) ** 2).sum(-1).argmin(1)
        centers = np.stack([pick[near == i].mean(0) if (near == i).any() else centers[i] for i in range(k)])
    label = np.concatenate([((part[:, None] - centers[None]) ** 2).sum(-1).argmin(1) for part in np.array_split(flat, 20)])
    return label.reshape(rgb.shape[:2]).astype(np.uint8), centers


def tidy(mask, crumb=40, soft=1.2):
    """Without crumbs and pinholes: letters have neither."""
    from scipy.ndimage import label

    mask = blur(mask.astype(np.float32), soft) > 0.5
    for value in (True, False):
        parts, _ = label(mask == value)
        small = np.bincount(parts.ravel()) < (crumb if value else crumb // 2)
        small[0] = False
        mask[small[parts]] = not value
    return mask


def extract(rgb, how, path, args, rng):
    """A list of masks; each is one reading of the photograph."""
    light = rgb @ np.array((0.3, 0.6, 0.1), np.float32)
    if how == "cut":
        full = incisions(light, args.share)
        return [(full, spine(full))]
    if how == "regions":
        label, centers = clusters(rgb, args.pigments, rng)
        return [tidy(label == i) for i in range(len(centers)) if 0.05 < (label == i).mean() < 0.6]
    if how == "loose":
        full = extract(rgb, "bright", path, args, rng)[0]
        return [(full, trunks(full, rng)) for _ in range(3)]
    if how in ("dark", "bright"):
        sign = -1 if how == "dark" else 1
        lift = sign * (blur(light, 1.0) - blur(light, 10.0))
        return [tidy(lift > max(0.04, np.quantile(lift, 1 - args.share)))]
    from PIL import Image

    mask = Image.open(Path(args.masks) / (path.stem + ".png")).convert("L").resize(rgb.shape[1::-1])
    return [np.asarray(mask) > 127]


def skeletonize(mask):
    """Zhang and Suen's thinning."""
    m = np.pad(mask, 1).astype(np.uint8)
    while True:
        before = m.sum()
        for turn in (0, 1):
            r = lambda y, x: np.roll(m, (-y, -x), (0, 1))
            p = [r(-1, 0), r(-1, 1), r(0, 1), r(1, 1), r(1, 0), r(1, -1), r(0, -1), r(-1, -1)]
            many = sum(p)
            turns = sum((p[i] == 0) & (p[(i + 1) % 8] == 1) for i in range(8))
            a, b = ((0, 2, 4), (2, 4, 6)) if turn == 0 else ((0, 2, 6), (0, 4, 6))
            off = (m == 1) & (many >= 2) & (many <= 6) & (turns == 1)
            off &= (p[a[0]] * p[a[1]] * p[a[2]] == 0) & (p[b[0]] * p[b[1]] * p[b[2]] == 0)
            m[off] = 0
        if m.sum() == before:
            return m[1:-1, 1:-1] > 0


def trunks(mask, rng):
    """Only the main cords, as strokes of a pen: the side branches and hairs are left for the network to grow."""
    from scipy.ndimage import binary_dilation, convolve, distance_transform_edt as edt, label

    line, deep = skeletonize(mask), edt(mask)
    near = convolve(line.astype(int), np.ones((3, 3), int), mode="constant")
    knots = line & (near > 3)
    parts, n = label(line & ~binary_dilation(knots, np.ones((3, 3))), np.ones((3, 3)))
    size = np.bincount(parts.ravel(), minlength=n + 1)
    thick = np.bincount(parts.ravel(), deep.ravel(), minlength=n + 1) / np.maximum(size, 1)
    fat = np.quantile(thick[1:], 0.5)
    keep = (size > 14) & (thick >= fat) & (rng.random(n + 1) < 0.85)
    keep |= rng.random(n + 1) < 0.06
    keep[0] = False
    kept = keep[parts]
    kept |= knots & binary_dilation(kept, np.ones((5, 5)))
    return edt(~kept) <= 3.2


def incisions(light, share):
    """Letters cut into stone: a shaded wall and a lit one side by side. Where the
    light changes much is the groove, grown from its surest parts."""
    from scipy.ndimage import binary_closing, label, sobel

    soft = blur(light, 0.7)
    edge = np.sqrt(blur(sobel(soft, 0) ** 2 + sobel(soft, 1) ** 2, 1.4))
    edge /= np.sqrt(blur(edge**2, 35.0)) + 0.03
    parts, n = label(edge > np.quantile(edge, 1 - share))
    keep = np.zeros(n + 1, bool)
    keep[parts[edge > np.quantile(edge, 1 - 0.45 * share)]] = True
    keep[0] = False
    return tidy(binary_closing(keep[parts], np.ones((3, 3))), crumb=60, soft=1.0)


def spine(mask):
    """The strokes a mason draws before he cuts: the middle of each groove at one
    width, without serifs, wedge ends and chips, which the network has to add."""
    from scipy.ndimage import convolve, distance_transform_edt as edt, label

    line = skeletonize(mask)
    for _ in range(3):  # prune spurs
        near = convolve(line.astype(int), np.ones((3, 3), int), mode="constant")
        line &= ~(line & (near <= 2))
    parts, _ = label(line, np.ones((3, 3)))
    size = np.bincount(parts.ravel())
    size[0] = 0
    return edt(~(size[parts] > 6)) <= 2.6


def stone(rgb, mask):
    """For --extract cut: the stone without the photographer's light (its stains,
    pits and wear), the depth of a V cut as wide as the real one, and where it is."""
    from scipy.ndimage import distance_transform_edt as edt

    light = rgb @ np.array((0.3, 0.6, 0.1), np.float32)
    broad = np.maximum(blur(light, 14.0), 0.1)
    flat = np.clip(0.5 * rgb / broad[..., None], 0, 1)
    pits = np.clip(light - blur(light, 2.0), -0.08, 0.08)
    depth = np.clip(blur(edt(mask).astype(np.float32), 0.6) / 3.2, 0, 1)
    height = np.clip(0.75 - 0.6 * depth + 1.2 * pits * (1 - depth), 0, 1)
    cover = np.clip(blur(mask.astype(np.float32), 0.7), 0, 1)
    return np.concatenate((flat, height[..., None], cover[..., None]), -1).astype(np.float32)


def channels(rgb, mask):
    """What the network paints: color, relief, and how much the line's pigment is there."""
    light = rgb @ np.array((0.3, 0.6, 0.1), np.float32)
    height = np.clip(0.5 + 2.5 * (light - blur(light, 3.0)), 0, 1)
    inside = mask & (blur(mask.astype(np.float32), 1.5) > 0.7)
    if not inside.any():
        inside = mask
    mine = np.median(rgb[inside], 0)
    other = np.median(rgb[~mask], 0) if (~mask).any() else 1 - mine
    wide = max(0.06, 0.45 * float(np.linalg.norm(mine - other)))
    smooth = np.stack([blur(rgb[..., i], 0.7) for i in range(3)], -1)
    # By color alone, so that spatter and halos of the same paint count too.
    cover = np.exp(-(((smooth - mine) ** 2).sum(-1) / wide**2) ** 2)
    return np.concatenate((rgb, height[..., None], cover[..., None]), -1).astype(np.float32)


def contrast(crop, mask):
    """How well color alone tells the inside of the line from what is round it."""
    from scipy.ndimage import binary_dilation

    ring = binary_dilation(mask, iterations=6) & ~mask
    if mask.sum() < 20 or ring.sum() < 20:
        return 0.0
    a, b = crop[mask], crop[ring]
    spread = math.sqrt(float(a.var(0).sum() + b.var(0).sum())) / 2 + 0.05
    return float(np.linalg.norm(a.mean(0) - b.mean(0))) / spread


def width(mask):
    """Median width of the strokes of a mask, in pixels."""
    from scipy.ndimage import distance_transform_edt as edt, maximum_filter

    d = edt(mask)
    ridge = (d > 0) & (d >= maximum_filter(d, 3))
    return 2 * float(np.median(d[ridge])) - 1 if ridge.any() else 0.0


def photograph(path, box, args):
    from PIL import Image

    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(path).convert("RGB")
    w, h = im.size
    x0, y0, x1, y1 = box or (args.trim, args.trim, 1 - args.trim, 1 - args.trim)
    im = im.crop((int(w * x0), int(h * y0), int(w * x1), int(h * y1)))
    k = args.long / max(im.size)
    if k < 1 or args.enlarge:
        im = im.resize((round(im.size[0] * k), round(im.size[1] * k)), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def crop_of(image, mask, rng, turn=True):
    """One turned, mirrored, a little nearer or farther crop with its mask."""
    from scipy.ndimage import map_coordinates

    high, wide = mask.shape
    size = SIZE + 2 * (EM // 2)  # distances need room round the crop
    zoom = math.exp(rng.uniform(math.log(0.75), math.log(1.35)))
    a = rng.uniform(0, 2 * math.pi) if turn else rng.normal(0, 0.08)
    reach = size * zoom * (abs(math.cos(a)) + abs(math.sin(a))) / 2
    if 2 * reach >= min(high, wide):
        zoom *= (min(high, wide) - 2) / (2 * reach)
        reach = (min(high, wide) - 2) / 2
    cx, cy = rng.uniform(reach, wide - reach), rng.uniform(reach, high - reach)
    y, x = (np.mgrid[:size, :size] - (size - 1) / 2) * zoom
    if rng.random() < 0.5:
        x = -x
    at = np.stack((cy + x * math.sin(a) + y * math.cos(a), cx + x * math.cos(a) - y * math.sin(a)))
    pick = lambda v: map_coordinates(v, at, order=1, mode="nearest")
    cut = np.stack([pick(image[..., i]) for i in range(image.shape[-1])])
    shape = pick(mask.astype(np.float32)) > 0.5
    m = EM // 2
    return cut[:, m:-m, m:-m], condition(shape)[:, m:-m, m:-m], shape[m:-m, m:-m]


def prepare(argv):
    ap = argparse.ArgumentParser(prog="matter.py prepare")
    ap.add_argument("photos", type=Path)
    ap.add_argument("work", type=Path)
    ap.add_argument("--extract", default="regions", choices=("regions", "dark", "bright", "mask", "loose", "cut"))
    ap.add_argument("--upright", action="store_true", help="never turn crops: the stuff has an up, as letters do")
    ap.add_argument("--list", help="file names to use, one a line, each maybe with the box to cut: x0 y0 x1 y1 as shares")
    ap.add_argument("--masks", help="folder of NAME.png masks for --extract mask")
    ap.add_argument("--long", type=int, default=900, help="long side after resizing; this sets the scale of an em")
    ap.add_argument("--enlarge", action="store_true", help="also enlarge small pictures to --long")
    ap.add_argument("--trim", type=float, default=0.06, help="cut this share from every edge")
    ap.add_argument("--pigments", type=int, default=4)
    ap.add_argument("--share", type=float, default=0.18, help="dark and bright: share of pixels that are line")
    ap.add_argument("--crops", type=int, default=24000)
    ap.add_argument("--stroke", type=float, default=0, help="prefer crops whose shapes are about this wide, px")
    ap.add_argument("--contrast", type=float, default=1.6, help="least contrast between line and surround")
    ap.add_argument("--least", type=float, default=0.04, help="least share of a crop that the shape covers")
    args = ap.parse_args(argv)
    from PIL import Image

    rng = np.random.default_rng(1)
    boxes = {}
    if args.list:
        files = []
        for line in Path(args.list).read_text().splitlines():
            if line.strip() and line[0] != "#":
                name, *box = line.split()
                files.append(args.photos / name)
                boxes[files[-1]] = tuple(map(float, box)) or None
    else:
        files = sorted(p for p in args.photos.iterdir() if p.suffix.lower() in (".jpg", ".jpeg", ".png", ".tif", ".tiff"))
    args.work.mkdir(parents=True, exist_ok=True)
    # Whole photographs are held out, chosen by their names.
    order = sorted(files, key=lambda p: hashlib.sha1(p.name.encode()).hexdigest())
    held = set(order[: max(2, len(order) * 15 // 100)])
    splits = dict(train=[p for p in files if p not in held], held=[p for p in files if p in held])
    wanted = dict(train=args.crops, held=1024)
    out, sheet, widths = {}, [], []
    for split, names in splits.items():
        cuts, conds, homes = [], [], []
        share = np.diff(np.round(np.linspace(0, wanted[split], len(names) + 1))).astype(int)
        for n, (path, many) in enumerate(zip(names, share)):
            rgb = photograph(path, boxes.get(path), args)
            if min(rgb.shape[:2]) < 128:
                continue
            found = extract(rgb, args.extract, path, args, rng)
            pairs = [m if isinstance(m, tuple) else (m, m) for m in found]
            paint = stone if args.extract == "cut" else channels
            readings = [(paint(rgb, a), b) for a, b in pairs]
            if not readings:
                continue
            made = tries = 0
            while made < many and tries < 8 * many:
                tries += 1
                image, mask = readings[rng.integers(len(readings))]
                cut, cond, shape = crop_of(image, mask, rng, not args.upright)
                part = shape.mean()
                if not args.least <= part < 0.6 or contrast(cut[:3].transpose(1, 2, 0), shape) < args.contrast:
                    continue
                if args.stroke:
                    w = width(shape)
                    if rng.random() > math.exp(-((math.log(max(w, 1) / args.stroke)) ** 2) / 0.5):
                        continue
                if made % 64 == 0:
                    widths.append(width(shape))
                cuts.append(np.uint8(255 * np.clip(cut, 0, 1) + 0.5))
                conds.append(np.int8(np.round(127 * cond)))
                homes.append(n)
                made += 1
            print(split, n + 1, "/", len(names), path.name, "readings", len(readings), "crops", made, "of", tries, flush=True)
            if split == "train" and len(sheet) < 14 and made:
                image, mask = readings[0]
                sheet.append((rgb, mask, list(zip(cuts[-made:], conds[-made:]))[:6]))
        out[split] = np.stack(cuts)
        out[split + "_cond"] = np.stack(conds)
        out[split + "_home"] = np.array(homes, np.int16)
    np.savez(args.work / "crops.npz", **out)
    rows = []
    for rgb, mask, cuts in sheet:
        k = 192 / rgb.shape[0]
        small = lambda v: np.asarray(Image.fromarray(np.uint8(255 * v)).resize((max(1, round(rgb.shape[1] * k)), 192)))
        whole = np.zeros((192, 640, 3), np.uint8)
        pair = np.concatenate((small(rgb), np.repeat(small(mask.astype(np.float32))[..., None], 3, -1)), 1)[:, :640]
        whole[:, : pair.shape[1]] = pair
        look = lambda v: np.asarray(Image.fromarray(v).resize((96, 96), Image.NEAREST))
        tiles = [look(c[:3].transpose(1, 2, 0)) for c, _ in cuts]
        lines = [np.repeat(look(drawn(d[0]))[..., None], 3, -1) for _, d in cuts]
        blank = [np.zeros((96, 96, 3), np.uint8)] * (6 - len(cuts))
        block = np.concatenate((np.concatenate(tiles + blank, 1), np.concatenate(lines + blank, 1)), 0)
        rows.append(np.concatenate((whole, block), 1))
    Image.fromarray(np.concatenate(rows, 0)).save(args.work / "pairs.jpg", quality=90)
    w = np.array(widths)
    print("train", out["train"].shape, "held", out["held"].shape, "stroke width px: quartiles", np.percentile(w, (25, 50, 75)).round(1))


def drawn(d):
    """The condition as a grey picture with its edge in white."""
    g = np.uint8(127 + d.astype(np.int16))
    g[np.abs(d) < 3] = 255
    return g


# Titles, for looking and measuring. A plate file is what words.js receives.


def titles(work, args):
    """plates.json from plates.mjs -> titles.npz of conditions, as the player makes them."""
    made = {}
    for i, p in enumerate(json.loads(Path(args).read_text())):
        import base64

        data = np.frombuffer(base64.b64decode(p["data"]), np.uint8).reshape(p["h"], p["w"], 4)
        made[f"t{i}"] = np.int8(np.round(127 * condition(title_mask(data[..., 0], p["width"], p["high"]))))
    np.savez(Path(work) / "titles.npz", **made)


PLATE_EM, SIDE, ABOVE = 56, 0.75, 0.4  # of the words plate; margins of ours


def title_mask(red, width_em, high):
    w = 16 * math.ceil((width_em + 2 * SIDE) * EM / 16)
    h = 16 * math.ceil((high + 2 * ABOVE) * EM / 16)
    x = (np.arange(w) + 0.5) / EM - SIDE
    y = 0.32 + (h / 2 - np.arange(h) - 0.5) / EM
    u = (x + 0.35) * PLATE_EM - 0.5
    v = (high / 2 + 0.32 - y) * PLATE_EM - 0.5
    H, W = red.shape
    inside = (u >= 0) & (u <= W - 1)
    tall = (v >= 0) & (v <= H - 1)
    u, v = np.clip(u, 0, W - 1), np.clip(v, 0, H - 1)
    u0, v0 = np.minimum(u.astype(int), W - 2), np.minimum(v.astype(int), H - 2)
    fu, fv = u - u0, (v - v0)[:, None]
    r = red.astype(np.float64)
    a = r[v0][:, u0] * (1 - fu) + r[v0][:, u0 + 1] * fu
    b = r[v0 + 1][:, u0] * (1 - fu) + r[v0 + 1][:, u0 + 1] * fu
    return (a * (1 - fv) + b * fv > 127.5) & inside[None, :] & tall[:, None]


if __name__ == "__main__":
    if sys.argv[1] == "prepare":
        prepare(sys.argv[2:])
    elif sys.argv[1] == "titles":
        titles(sys.argv[2], sys.argv[3])
    else:
        sys.path.insert(0, str(Path(__file__).parent))
        import net

        getattr(net, sys.argv[1])(*sys.argv[2:])

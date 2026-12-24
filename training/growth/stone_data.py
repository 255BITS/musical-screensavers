"""Masks of stone_mask.py -> pairs for grow_gan.py."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d
from stone_trace import extents, resample, strokes, tangents, thin
from pairs import COND, W, oriented, windows
from stone_mask import CAP, L, load

STEP = 0.04  # capitals
HELD = {"028", "241932"}
out = Path("runs/nave-grow")
sets = {"train": ([], []), "held": ([], [])}
sheet = []
for l in L.split("\n"):
    name = l.split()[0].split("/")[1]
    mask = np.load(out / (name + ".npy"))
    line = thin(mask)
    pic = Image.fromarray(np.uint8(mask * 90)).convert("RGB")
    d = ImageDraw.Draw(pic)
    used = 0
    for path, f0, f1 in strokes(line, int(0.28 * CAP)):
        path, f0, f1 = oriented(path, f0, f1)
        p = resample(path, STEP * CAP, smooth=8.0)
        if p is None or len(p) < 2 * W:
            continue
        t, nn = tangents(p)
        lo, hi, ok = extents(mask, p, nn, 0.3 * CAP)
        # The offset of the middle of what is cut here, and half its width.
        mid = np.where(ok, (lo + hi) / 2, np.nan)
        ends = np.minimum(np.arange(len(p)), np.arange(len(p))[::-1]) * STEP
        # Where another stroke crosses, the width is not this one's.
        bad = ~ok | ((hi - lo > 0.24 * CAP) & (ends > 0.12)) | (hi - lo > 0.5 * CAP) | (np.abs(mid) > 0.09 * CAP)
        v = np.stack((mid, (hi - lo) / 2), 1) / CAP
        # Pixel noise of the mask is not the mason's: smooth it away, keep the swell.
        v = np.stack([gaussian_filter1d(np.where(bad, np.interp(np.arange(len(v)), np.nonzero(~bad)[0], v[~bad, i]), v[:, i]), 1.4, mode="nearest") for i in (0, 1)], 1) if (~bad).sum() > 3 else v
        v[bad] = np.nan
        split = "held" if name in HELD else "train"
        for c, x in windows(p, v, f0, f1, STEP, stride=1):
            sets[split][0].append(c)
            sets[split][1].append(x)
            used += 1
        for i in np.nonzero(~bad)[0]:
            c = p[i] + nn[i] * mid[i]
            a, b = c - nn[i] * v[i, 1] * CAP, c + nn[i] * v[i, 1] * CAP
            d.line([a[1], a[0], b[1], b[0]], fill=(255, 160, 40))
        d.line([(x, y) for y, x in p], fill=(60, 200, 255))
    pic.save(out / (name + "-strokes.jpg"), quality=88)
    print(name, used)
data = {}
for k, (c, x) in sets.items():
    data[k + "_c"], data[k + "_x"] = np.stack(c), np.stack(x)
    print(k, data[k + "_x"].shape)
np.savez(out / "pairs.npz", **data)
x = data["train_x"].reshape(-1, W, 2)
print("median half width", np.median(x[..., 1]), "q95", np.quantile(x[..., 1], 0.95), "offset std", x[..., 0].std())

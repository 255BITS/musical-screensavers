"""Tooth scars on the skin of Risso's dolphins (iNaturalist, CC0 and CC BY) ->
pairs for grow_gan.py: bright lines, traced like the grooves of stone_data.py."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_closing, binary_opening, gaussian_filter as blur, gaussian_filter1d, label
from stone_trace import extents, resample, strokes, tangents, thin
from pairs import W, oriented, windows

STEP, CAP = 0.04, 100
# photograph: box (x0 y0 x1 y1) on the animal, and how much to enlarge it
L = {"20": (.02, .2, .86, .83, 1.0), "49": (.21, .36, .86, .51, 2.2), "47": (.05, .24, .79, .56, 2.0),
     "48": (.31, .31, .93, .57, 2.0), "52": (.33, .37, .91, .58, 2.0), "58": (.32, .24, .72, .6, 2.0),
     "17": (.29, .13, .82, .74, 2.0), "46": (.2, .4, .78, .56, 2.6)}
HELD = {"47"}
src, out = Path("data/manta/scars/full"), Path("runs/manta-grow")
out.mkdir(exist_ok=True, parents=True)
sets = {"train": ([], []), "held": ([], [])}
for name, (x0, y0, x1, y1, k) in L.items():
    im = Image.open(src / (name + ".jpg")).convert("L")
    w, h = im.size
    im = im.crop((int(w * x0), int(h * y0), int(w * x1), int(h * y1)))
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    light = np.asarray(im, np.float32) / 255
    soft = blur(light, 1.0)
    lift = soft - blur(light, 9.0)
    lift /= np.sqrt(blur(lift ** 2, 40.0)) + 0.025
    parts, n = label(lift > 0.9)
    keep = np.zeros(n + 1, bool)
    keep[parts[lift > 1.9]] = True
    keep[0] = False
    mask = binary_opening(binary_closing(keep[parts], np.ones((3, 3))), np.ones((2, 2)))
    pic = Image.fromarray(np.uint8(255 * light)).convert("RGB")
    d = ImageDraw.Draw(pic)
    used = lines = 0
    for path, f0, f1 in strokes(thin(mask), int(0.3 * CAP)):
        path, f0, f1 = oriented(path, f0, f1)
        p = resample(path, STEP * CAP, smooth=8.0)
        if p is None or len(p) < 2 * W:
            continue
        t, nn = tangents(p)
        lo, hi, ok = extents(mask, p, nn, 0.2 * CAP)
        mid = (lo + hi) / 2
        bad = ~ok | (hi - lo > 0.2 * CAP) | (np.abs(mid) > 0.08 * CAP)
        if (~bad).sum() < W or bad.mean() > 0.4:
            continue
        v = np.stack((mid, (hi - lo) / 2), 1) / CAP
        at = np.arange(len(v))
        v = np.stack([gaussian_filter1d(np.interp(at, at[~bad], v[~bad, i]), 1.0, mode="nearest") for i in (0, 1)], 1)
        v[bad] = np.nan
        split = "held" if name in HELD else "train"
        for c, x in windows(p, v, f0, f1, STEP, stride=1):
            sets[split][0].append(c)
            sets[split][1].append(x)
            used += 1
        lines += 1
        d.line([(x, y) for y, x in p], fill=(255, 60, 40))
    pic.save(out / (name + "-strokes.jpg"), quality=88)
    print(name, light.shape, "lines", lines, "windows", used)
data = {}
for k, (c, x) in sets.items():
    data[k + "_c"], data[k + "_x"] = np.stack(c), np.stack(x)
    print(k, data[k + "_x"].shape)
np.savez(out / "pairs.npz", **data)
x = data["train_x"].reshape(-1, W, 2)
print("median half width", np.median(x[..., 1]), "q95", np.quantile(x[..., 1], 0.95), "offset std", x[..., 0].std())

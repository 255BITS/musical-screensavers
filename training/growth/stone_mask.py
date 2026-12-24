"""The grooves of photographed Roman lettering (Met, CC0), at 100 px a capital."""
import sys
import numpy as np
from PIL import Image
from pathlib import Path
from scipy.ndimage import binary_closing, binary_fill_holes, binary_opening, gaussian_filter as blur, label, sobel

Image.MAX_IMAGE_PIXELS = None
# name x0 y0 x1 y1 cap/width, from training/matter/lists/nave-set.py
L = """raw/024 .17 .12 .85 .90 .062
raw/025 .07 .13 .88 .88 .055
raw/026 .14 .17 .87 .85 .065
raw/027 .12 .14 .90 .84 .055
raw/028 .19 .18 .84 .80 .075
raw/029 .19 .17 .83 .83 .105
raw/049 .19 .15 .83 .75 .09
more/241931 .14 .09 .85 .53 .058
more/241932 .16 .29 .96 .78 .044"""
CAP = 100


def groove(light):
    soft = blur(light, 1.0)
    flat = soft - blur(light, 9.0)
    flat /= np.sqrt(blur(flat ** 2, 60.0)) + 0.02
    edge = np.hypot(sobel(soft, 0), sobel(soft, 1))
    edge = blur(edge, 2.0)
    edge /= np.sqrt(blur(edge ** 2, 60.0)) + 0.02
    # A groove is where the light leaves the level of the stone, one way or the other.
    far = blur(np.abs(flat), 1.6)
    score = 0.5 * far + 0.5 * edge
    low, high = np.quantile(score, (0.86, 0.945))
    parts, n = label(score > low)
    keep = np.zeros(n + 1, bool)
    keep[parts[score > high]] = True
    keep[0] = False
    m = binary_closing(keep[parts], np.ones((3, 3)), iterations=2)
    holes = binary_fill_holes(m) & ~m
    h, k = label(holes)
    size = np.bincount(h.ravel())
    m |= holes & (size[h] < 60)
    m = binary_opening(m, np.ones((3, 3)))
    parts, n = label(m, np.ones((3, 3)))
    size = np.bincount(parts.ravel())
    size[0] = 0
    return size[parts] > 250


def load(line):
    n, *v = line.split()
    x0, y0, x1, y1, cap = map(float, v)
    im = Image.open("data/nave/" + n + ".jpg").convert("L")
    w, h = im.size
    k = CAP / (cap * w)
    im = im.crop((int(w * x0), int(h * y0), int(w * x1), int(h * y1)))
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    return n.split("/")[1], np.asarray(im, np.float32) / 255


if __name__ == "__main__":
    out = Path("runs/nave-grow")
    out.mkdir(exist_ok=True, parents=True)
    for l in L.split("\n"):
        name, light = load(l)
        m = groove(light)
        np.save(out / (name + ".npy"), m)
        rgb = np.stack([light] * 3, -1)
        rgb[m] = rgb[m] * 0.4 + np.array((0.6, 0, 0))
        Image.fromarray(np.uint8(255 * rgb)).save(out / (name + "-mask.jpg"), quality=88)
        print(name, light.shape, round(float(m.mean()), 3))

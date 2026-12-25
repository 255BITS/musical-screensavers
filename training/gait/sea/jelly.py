"""Bell outlines of swimming moon jellies, from high-speed frames.

    python -I training/gait/sea/jelly.py Aurelia_data_Proc_B.zip jelly.npz [SHEET.jpg]

Frames of Gemmell, Colin and Costello (Dryad 10.5061/dryad.djh9w0vzf, CC0), six
medusae in a sheet of laser light. In every frame the bell is the largest bright
body; its two margins are the lowest points of its flanks, and the outline runs
from the apex over the top and down the flank to the margin on each side.
"""

import io
import json
import sys
import zipfile
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

POINTS = 12
# leaning animals are stood upright before they are read (degrees, clockwise)
LEAN = {1: 0, 2: 0, 3: 0, 4: -55, 5: 0, 6: -18}


def largest(mask):
    seen = np.zeros(mask.shape, bool)
    best = []
    h, w = mask.shape
    for y, x in zip(*np.nonzero(mask)):
        if seen[y, x]:
            continue
        seen[y, x] = True
        todo, part = deque([(y, x)]), []
        while todo:
            a, b = todo.popleft()
            part.append((a, b))
            for c, d in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                if 0 <= c < h and 0 <= d < w and mask[c, d] and not seen[c, d]:
                    seen[c, d] = True
                    todo.append((c, d))
        if len(part) > len(best):
            best = part
    out = np.zeros(mask.shape, bool)
    out[tuple(np.array(best).T)] = True
    return out


def resample(line, count):
    step = np.hypot(*np.diff(line, axis=0).T)
    at = np.r_[0, np.cumsum(step)]
    want = np.linspace(0, at[-1], count)
    return np.stack([np.interp(want, at, line[:, 0]), np.interp(want, at, line[:, 1])], 1)


def smooth(v, n):
    if len(v) < 3:
        return v
    k = np.ones(n) / n
    pad = np.r_[[v[0]] * (n // 2), v, [v[-1]] * (n // 2)]
    return np.convolve(pad, k, "valid")[: len(v)]


def upright(image, lean):
    """The frame at half size, stood upright, the drifting specks taken out."""
    grey = np.array(image.convert("L"))
    if grey.shape[1] < 800:
        grey[760:] = 0  # the scale bar of these clips
    im = Image.fromarray(grey)
    if lean:
        im = im.rotate(lean, Image.BICUBIC)
    im = im.resize((411, 411), Image.LANCZOS)
    return im.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.2))


def outline(image, lean, level):
    """Apex, widest half widths, margins and the two flank lines, in pixels of
    the upright half-size frame."""
    im = upright(image, lean)
    a = np.asarray(im, np.float32)
    mask = a > level
    # close small gaps in the thin wall of the bell
    m = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    mask = largest(np.asarray(m) > 127)
    cols = np.nonzero(mask.any(0))[0]
    left, right = cols[0], cols[-1]
    top = np.full(411, np.nan)
    for x in cols:
        top[x] = np.argmax(mask[:, x])
    # the axis: the middle of the widest part
    mid = (left + right) / 2
    half = (right - left) / 2
    near = np.arange(int(mid - 0.12 * half), int(mid + 0.12 * half) + 1)
    apex = np.nanmin(top[near])
    sides = []
    for sign in (-1, 1):
        xs = np.arange(mid, mid + sign * (half + 1), sign).astype(int)
        xs = xs[(xs >= left) & (xs <= right)]
        # the margin: the lowest bright point of the outer flank
        outer = xs[np.abs(xs - mid) > 0.62 * half]
        low = [np.nonzero(mask[: int(apex + 1.25 * half), x])[0].max(initial=0) for x in outer]
        tip_y = max(low)
        tip_x = outer[int(np.argmax(low))]
        far = int(left if sign < 0 else right)
        rows = np.nonzero(mask[:, max(left, min(right, far - 2 * sign))])[0]
        wide_y = rows.mean()
        line = [(x, top[x]) for x in xs if top[x] <= wide_y]
        for y in range(int(wide_y) + 1, int(tip_y) + 1):
            row = np.nonzero(mask[y])[0]
            row = row[(row - mid) * sign > 0.45 * half]
            if len(row):
                line.append((row.max() if sign > 0 else row.min(), y))
        line.append((tip_x, tip_y))
        line = np.array(line, float)
        line[:, 1] = smooth(line[:, 1], 5)
        line[:, 0] = smooth(line[:, 0], 3)
        line[0] = (mid, apex)
        sides.append(resample(line, POINTS))
    return mid, apex, half, np.array(sides), mask


def main():
    archive = zipfile.ZipFile(sys.argv[1])
    names = sorted(n for n in archive.namelist() if n.endswith(".jpg") and "Whole body/" in n)
    data, sheet = {}, []
    for animal in range(1, 7):
        frames = [n for n in names if "Aurelia_%02d/" % animal in n]
        number = [int(n.rsplit("B", 1)[1][:-4]) for n in frames]
        rows = []
        first = np.asarray(upright(Image.open(io.BytesIO(archive.read(frames[0]))), 0))
        # just above the water: the bell fills well under a tenth of the frame
        level = float(np.percentile(first, 80)) + 9
        for k in range(0, len(frames), 2):
            im = Image.open(io.BytesIO(archive.read(frames[k])))
            mid, apex, half, sides, mask = outline(im, LEAN[animal], level)
            rows.append(np.r_[number[k], mid, apex, half, sides.reshape(-1)])
            if k % (2 * max(1, len(frames) // 16)) == 0:
                small = Image.fromarray((np.asarray(upright(im, LEAN[animal]), float) * 1.4).clip(0, 255).astype(np.uint8)).convert("RGB")
                draw = ImageDraw.Draw(small)
                for s in sides:
                    draw.line([tuple(p) for p in s], fill=(255, 80, 40), width=2)
                    draw.ellipse((*(s[-1] - 4), *(s[-1] + 4)), outline=(60, 255, 90))
                draw.text((4, 4), f"{animal} {number[k]}", fill=(255, 255, 0))
                sheet.append(small.crop((20, 0, 391, 330)))
        data[f"a{animal}"] = np.array(rows, np.float32)
        print(animal, len(rows), "level", level, flush=True)
    np.savez_compressed(sys.argv[2], **data)
    if len(sys.argv) > 3:
        w, h = sheet[0].size
        cols = 6
        out = Image.new("RGB", (cols * w, -(-len(sheet) // cols) * h))
        for i, t in enumerate(sheet):
            out.paste(t, ((i % cols) * w, (i // cols) * h))
        out.save(sys.argv[3], quality=78)


if __name__ == "__main__":
    main()

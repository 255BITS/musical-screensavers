"""Bell outlines of swimming blue blubber jellies, from high-speed films.

    python -I training/gait/sea/blubber.py FILM.npy WHICH OUT.npz [SHEET.jpg]

FILM is one of the three films of Neil and Askew (https://doi.org/10.5518/460,
CC BY 4.0), 500 frames a second, as an array of grey frames. A light sheet
cuts the animal; the bell is the smooth cap, the arms hang under it. How far the
animal leans is read by eye on a few frames (LEAN, degrees to the right) and runs
smoothly between them; each frame is stood upright by it and the edge of the
bell followed from the apex down each flank to the margin, which is where the
edge turns in to the arms.
"""

import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

POINTS = 12
LEAN = {
    "1": [(0, 32), (120, 38), (224, 45), (336, 46), (456, 40), (560, 31), (700, 27), (800, 25)],
    "2": [(0, 15), (240, 15), (328, 23), (416, 29), (480, 32)],
    "3": [(0, 30), (128, 38), (240, 45), (352, 55), (448, 59), (800, 60)],
}
LAST = {"1": 800, "2": 468, "3": 356}
SIZE = 240
# where the bell is in the first frame
START = {"1": (466, 806), "2": (494, 432), "3": (186, 545)}


def resample(line, count):
    step = np.hypot(*np.diff(line, axis=0).T)
    at = np.r_[0, np.cumsum(step)]
    want = np.linspace(0, at[-1], count)
    return np.stack([np.interp(want, at, line[:, 0]), np.interp(want, at, line[:, 1])], 1)


def connected(mask, seed):
    """The part of the mask that holds the seed, grown a row and a column at a time."""
    part = np.zeros_like(mask)
    part[seed] = mask[seed]
    while True:
        grown = part.copy()
        for axis in (0, 1):
            for way in (1, -1):
                grown |= np.roll(part, way, axis)
        grown &= mask
        if (grown == part).all():
            return part
        part = grown


def bell(grey, lean, was):
    """Apex, both flanks (POINTS each, from apex to margin) in the crop stood
    upright; None where they cannot be read."""
    im = Image.fromarray(np.clip(grey, 0, 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))
    im = im.rotate(lean, Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.2))
    a = np.asarray(im, np.float32)
    c = SIZE // 2
    # half as bright as the top of the cap, which is the dimmest part of the bell
    level = 6.0
    for again in range(2):
        mask = connected(a > level, (c - 8, c))
        if mask.sum() < 2000:
            return None
        top = np.flatnonzero(mask.any(1))[0]
        level = max(6.0, 0.33 * float(np.median(a[top + 6 : top + 20, c - 20 : c + 20])))
    rows = np.flatnonzero(mask.any(1))
    left = np.array([np.argmax(mask[y]) if mask[y].any() else -1 for y in range(SIZE)])
    right = np.array([SIZE - 1 - np.argmax(mask[y][::-1]) if mask[y].any() else -1 for y in range(SIZE)])
    top = rows[0]
    wide = max(right[y] - left[y] for y in range(top + 8, min(SIZE, top + 90)))
    out = []
    for edge, sign in ((left, -1), (right, 1)):
        # down the flank: it ends where the edge jumps in to the arms
        y = top + int(0.2 * wide)
        reach = sign * edge[y]
        best = reach
        while y + 3 < SIZE and edge[y + 1] >= 0:
            ahead = sign * edge[y + 3]
            best = max(best, sign * edge[y])
            if sign * edge[y] - ahead > 7.0:
                break
            y += 1
            if y - top > 1.0 * wide:
                break
        out.append((edge, y))
    # glow hides the notch on one side at times: the margin is a ring, so the
    # flank that ends first says where
    low = min(y for _, y in out)
    out = [(edge, y if y - top < 1.12 * (low - top) else low) for edge, y in out]
    middle = 0.5 * (left[top + int(0.45 * wide)] + right[top + int(0.45 * wide)])
    lines = []
    for (edge, low), sign in zip(out, (-1, 1)):
        xs = np.arange(middle, edge[top + 14] + 0.1 * sign, sign)
        line = [(x, float(np.argmax(mask[:, int(x)]))) for x in xs]
        line += [(float(edge[y]), float(y)) for y in range(top + 14, low + 1)]
        line = np.array(line)
        k = np.ones(5) / 5
        for j in (0, 1):
            p = np.r_[[line[0, j]] * 2, line[:, j], [line[-1, j]] * 2]
            line[:, j] = np.convolve(p, k, "valid")
        lines.append(resample(line, POINTS))
    return middle, top, wide / 2, np.array(lines)


def main():
    film, which, out = np.load(sys.argv[1], mmap_mode="r"), sys.argv[2], sys.argv[3]
    back = np.median(film[::20], 0)
    keys = np.array(LEAN[which], float)
    rows, sheet, centre = [], [], np.array(START[which], float)
    for k in range(0, LAST[which], 2):
        frame = film[k].astype(np.float32) - back
        lean = float(np.interp(k, keys[:, 0], keys[:, 1]))
        for again in range(2):
            x0, y0 = np.round(centre - SIZE / 2).astype(int)
            crop = np.zeros((SIZE, SIZE), np.float32)
            ya, yb, xa, xb = max(0, y0), min(1024, y0 + SIZE), max(0, x0), min(1024, x0 + SIZE)
            crop[ya - y0 : yb - y0, xa - x0 : xb - x0] = frame[ya:yb, xa:xb]
            got = bell(crop, lean, None)
            if got is None:
                break
            middle, top, half, lines = got
            # back to the film: PIL turns to the left by `lean`
            t = np.radians(lean)
            def back_to(p):
                q = np.asarray(p, float) - (SIZE - 1) / 2
                return np.stack([q[..., 0] * np.cos(t) - q[..., 1] * np.sin(t), q[..., 0] * np.sin(t) + q[..., 1] * np.cos(t)], -1) + (SIZE - 1) / 2 + [x0, y0]
            centre = back_to((middle, top + 0.95 * 58))
        if got is None:
            print("lost at", k)
            break
        apex = back_to((middle, top))
        rows.append(np.r_[k, apex, lean, half, (lines - [middle, top]).reshape(-1)])
        if k % 12 == 0:
            up = Image.fromarray((255 * (np.clip(crop, 0, 255) / 255) ** 0.45).astype(np.uint8)).rotate(lean, Image.BICUBIC).convert("RGB")
            d = ImageDraw.Draw(up)
            for line in lines:
                d.line([tuple(p) for p in line], fill=(255, 80, 40))
                x, y = line[-1]
                d.ellipse((x - 3, y - 3, x + 3, y + 3), outline=(60, 255, 90))
            d.text((4, 4), f"{k}", fill=(255, 255, 0))
            sheet.append(up.crop((30, 30, 210, 210)))
    np.savez_compressed(out, rows=np.array(rows, np.float32))
    print(which, len(rows), "frames")
    if len(sys.argv) > 4:
        s = Image.new("RGB", (11 * 180, -(-len(sheet) // 11) * 180))
        for i, t in enumerate(sheet):
            s.paste(t, (i % 11 * 180, i // 11 * 180))
        s.save(sys.argv[4], quality=80)


if __name__ == "__main__":
    main()

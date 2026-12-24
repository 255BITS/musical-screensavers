"""Lines of flour poured by hand (kolam), followed along in photographs.

  pour.py DIR    reads DIR/raw, writes DIR/pour.npz and DIR/traced.jpg

At each step of a line: how much flour lies at 15 places across it (from 2.1
line widths on one side to 2.1 on the other) and how far the line strays from
its own smoothed course, in line widths.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

# picture, box (fractions), line width in pixels
PICTURES = [
    ('k19', (.0, .24, 1., .97), 9.), ('k10', (.0, .05, .62, .66), 14.), ('k09', (.55, .3, 1., .85), 17.),
    ('k11', (.0, .0, 1., 1.), 14.), ('k20', (.4, .55, 1., .85), 6.), ('k06', (.05, .2, .95, .8), 4.5),
    ('k21', (.0, .55, 1., 1.), 7.),
]
ACROSS = np.linspace(-2.1, 2.1, 15)
STEP = .5  # line widths
HELD = 'k21'


def at(img, p):
    return ndimage.map_coordinates(img, [p[..., 1], p[..., 0]], order=1, mode='constant')


def follow(white, seen, seed, way, w, level):
    p, d = np.array(seed, float), np.array(way, float)
    path = []
    fine = np.linspace(-.8, .8, 17) * w
    for _ in range(400):
        q = p + d * STEP * w
        n = np.array([-d[1], d[0]])
        v = at(white, q + n * fine[:, None])
        if v.max() < level or not (0 <= q[0] < white.shape[1] - 1 and 0 <= q[1] < white.shape[0] - 1):
            break
        near = v * np.exp(-(fine / (.55 * w)) ** 2)
        k = int(np.argmax(near))
        mass = np.where(np.abs(fine - fine[k]) < .55 * w, np.maximum(v - .5 * v[k], 0), 0)
        q = q + n * float((fine * mass).sum() / (mass.sum() + 1e-9))
        nd = q - p
        nd /= np.linalg.norm(nd) + 1e-9
        d = .55 * d + .45 * nd
        d /= np.linalg.norm(d)
        i, j = int(q[1]), int(q[0])
        if seen[i, j]:
            break
        path.append(q)
        p = q
    return path


def main(where):
    X, group, shown = [], [], []
    for name, box, w in PICTURES:
        im = Image.open(f'{where}/raw/{name}.jpg').convert('RGB')
        W, H = im.size
        im = im.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))
        rgb = np.asarray(im, np.float32) / 255
        lum = rgb.mean(-1) * (1 - (rgb.max(-1) - rgb.min(-1))) ** 1.5
        ground = ndimage.median_filter(lum[::4, ::4], int(3 * w / 4) * 2 + 1)
        ground = ndimage.zoom(ground, (lum.shape[0] / ground.shape[0], lum.shape[1] / ground.shape[1]), order=1)
        white = np.maximum(lum - ground, 0)
        level = max(.07, float(np.percentile(white, 80)))
        s = w * .35
        g = ndimage.gaussian_filter
        xx, yy, xy = g(white, s, order=(0, 2)), g(white, s, order=(2, 0)), g(white, s, order=(1, 1))
        half = np.sqrt((xx - yy) ** 2 / 4 + xy ** 2)
        strong = -((xx + yy) / 2 - half)  # how sharp a ridge
        theta = .5 * np.arctan2(2 * xy, xx - yy)  # the way of the largest eigenvalue, along the ridge
        peak = (strong == ndimage.maximum_filter(strong, int(w) | 1)) & (white > 2 * level) & (strong > np.percentile(strong, 90))
        seeds = np.argwhere(peak)
        seeds = seeds[np.argsort(-strong[peak])]
        seen = np.zeros(white.shape, bool)
        draw = ImageDraw.Draw(im)
        count = 0
        for i, j in seeds:
            if seen[i, j]:
                continue
            d = np.array([np.cos(theta[i, j]), np.sin(theta[i, j])])
            fwd = follow(white, seen, (j, i), d, w, level)
            back = follow(white, seen, (j, i), -d, w, level)
            path = np.array(back[::-1] + [np.array((j, i), float)] + fwd)
            for q in path:
                y0, x0 = int(q[1]), int(q[0])
                r = int(.6 * w)
                seen[max(0, y0 - r):y0 + r + 1, max(0, x0 - r):x0 + r + 1] = True
            if len(path) < 16:
                continue
            smooth = ndimage.gaussian_filter1d(path, 3, axis=0, mode='nearest')
            t = np.gradient(smooth, axis=0)
            t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
            n = np.stack([-t[:, 1], t[:, 0]], 1)
            stray = ((path - smooth) * n).sum(1) / w
            prof = at(white, smooth[:, None] + n[:, None] * (ACROSS * w)[None, :, None])
            prof = np.clip(prof / (np.percentile(prof.max(1), 75) + 1e-6), 0, 1.3)
            # Only this line's own flour: outward from the middle, nothing once another line begins.
            for side in (range(7, 15), range(7, -1, -1)):
                low, over = 9., False
                for k in side:
                    v = prof[:, k]
                    if isinstance(low, float):
                        low, over = np.full(len(v), 9.), np.zeros(len(v), bool)
                    over |= (low < .45) & (v > low + .08)
                    low = np.minimum(low, v)
                    if k != 7:
                        prof[over, k] = 0
            X.append(np.concatenate([prof, np.clip(stray, -1, 1)[:, None]], 1).astype(np.float32))
            group.append(name)
            count += len(path)
            draw.line([tuple(q) for q in path], fill=(255, 40, 40), width=1)
        print(name, 'steps', count, flush=True)
        im.thumbnail((900, 700))
        shown.append(im)
    np.savez_compressed(where + '/pour.npz', **{f'{g}_{k}': x for k, (g, x) in enumerate(zip(group, X))})
    sheet = Image.new('RGB', (1800, 700 * ((len(shown) + 1) // 2)))
    for k, im in enumerate(shown):
        sheet.paste(im, ((k % 2) * 900, (k // 2) * 700))
    sheet.save(where + '/traced.jpg')


main(sys.argv[1])

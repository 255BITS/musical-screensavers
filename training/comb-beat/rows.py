"""Follow comb rows through a film and lay each out as a kymograph.

  rows.py DIR   (DIR holds warty.webm; writes rows.npz and pictures to look at)

A row is marked by hand in one frame, from the crown down. The animal is then
followed both ways from that frame by matching soft patches of its body against
that one frame, with an affine fit. Patches on the rows are left out: the beat
itself must not steer it, or it would come out of the plates again as a sway of
the whole row. Along the followed row the picture is sampled at the same places
of the body in every frame: place along the row x time.
"""
import subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

W, H, FPS = 1080, 1920, 19001 / 317  # frames a second of the film
# name (its letters are the animal): the frame marked, first and last frame followed,
# the enlarged crop the marks were read off (left, top, enlargement), rows from the crown down
SEGMENTS = {
    'bell-1': (356, 292, 419, (380, 820, 2.692), [
        [(490, 95), (600, 130), (700, 190), (775, 260), (830, 340), (870, 410), (915, 500), (950, 580), (962, 635)],
        [(500, 135), (570, 190), (630, 260), (690, 370), (730, 480), (775, 560), (815, 690)],
        [(335, 150), (355, 230), (385, 340), (400, 460), (420, 560)],
        [(232, 235), (250, 330), (280, 420), (310, 520), (340, 600)]]),
    'bell-2': (484, 420, 547, (380, 820, 2.692), [
        [(680, 88), (770, 120), (860, 175), (940, 260), (990, 350), (1040, 440), (1080, 540), (1110, 645)],
        [(650, 115), (720, 160), (800, 235), (860, 330), (900, 420), (930, 500), (955, 580), (985, 650)],
        [(515, 115), (535, 200), (555, 300), (568, 420), (570, 520)],
        [(385, 200), (400, 290), (430, 380), (455, 470), (480, 560), (510, 650)],
        [(300, 192), (245, 270), (208, 370), (192, 450), (188, 560), (200, 700), (218, 820)]]),
    'bell-3': (590, 548, 653, (340, 860, 2.692), [
        [(1085, 180), (1160, 230), (1230, 330), (1275, 420), (1310, 500), (1335, 590), (1355, 690)],
        [(940, 190), (965, 280), (975, 400), (978, 520)],
        [(805, 320), (830, 420), (850, 520), (875, 620), (885, 690)],
        [(715, 240), (650, 330), (600, 420), (575, 500), (562, 600), (560, 700), (565, 780)]]),
    'peak-0': (100, 36, 163, (280, 130, 3.043), [
        [(890, 232), (840, 278), (775, 350), (700, 425), (640, 500)],
        [(1108, 500), (1055, 575), (1000, 665), (945, 772), (880, 868), (805, 940), (740, 1010)],
        [(1190, 640), (1160, 740), (1112, 862), (1055, 1000), (985, 1140)]]),
    'peak-1': (228, 164, 291, (420, 120, 2.917), [
        [(805, 140), (720, 180), (650, 215), (560, 290), (470, 380), (370, 480)],
        [(1060, 270), (1066, 420), (1050, 550), (1020, 680), (975, 780), (920, 900), (860, 970), (780, 1090)],
        [(990, 380), (945, 450), (905, 540), (855, 640), (790, 730), (720, 820), (650, 900), (575, 1010)]]),
    'lobe-1': (228, 165, 291, (0, 690, 3.043), [
        [(385, 525), (340, 600), (312, 690), (290, 800), (268, 900), (252, 1000), (248, 1100)],
        [(560, 515), (610, 600), (638, 690), (652, 790), (652, 900), (645, 950)],
        [(505, 560), (528, 700), (548, 850), (558, 950), (560, 1060)]]),
    'side-1': (48, 1, 72, (700, 680, 3.182), [
        [(1185, 835), (1095, 930), (1035, 1005), (990, 1085), (955, 1150), (935, 1200)],
        [(1200, 865), (1165, 950), (1140, 1050), (1090, 1140), (1060, 1220), (1035, 1300)]]),
}


def frames(path):
    raw = subprocess.Popen(['ffmpeg', '-v', 'error', '-threads', '2', '-i', path, '-fps_mode', 'passthrough',
                            '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
    while True:
        b = raw.stdout.read(W * H * 3)
        if len(b) < W * H * 3:
            return
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3)


def spline(points, step):
    p = np.array(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for t in np.linspace(0, 1, 100, endpoint=False):
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(p[-2])
    out = np.array(out)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(out, axis=0).T))]
    at = np.arange(0, s[-1], step)
    return np.stack([np.interp(at, s, out[:, 0]), np.interp(at, s, out[:, 1])], 1)


def at(img, pts):
    return ndimage.map_coordinates(img, [pts[..., 1], pts[..., 0]], order=1, mode='nearest')


R, S, REACH = 22, 2, 5  # patch half width, step inside it, search
SMOOTH = 1.2  # frames the followed path is smoothed over: the camera shakes, so little


def follow(soft, ref, marks):
    """Affine (2x3) that carries the marked frame onto each frame of `soft`."""
    pts = np.concatenate([spline(m, 34.) for m in marks])
    around = np.concatenate([pts + np.array(d) for d in [(x, y) for x in range(-84, 85, 42) for y in range(-84, 85, 42)]])
    # not on a row, and no two on the same spot
    lines = np.concatenate([spline(m, 4.) for m in marks])
    around = around[np.array([np.hypot(*(lines - q).T).min() > R + 4 for q in around])]
    around = around[np.unique(np.round(around / 18.), axis=0, return_index=True)[1]]
    off = np.arange(-R, R + 1, S)
    grid = np.stack(np.meshgrid(off, off), -1)
    patches = around[:, None, None] + grid[None]
    want = at(soft[ref], patches)
    want = want - want.mean((1, 2), keepdims=True)
    strength = want.std((1, 2))
    keep = strength > np.percentile(strength, 30)
    around, patches, want = around[keep], patches[keep], want[keep]
    shifts = np.arange(-REACH, REACH + 1)
    found = {ref: np.array([[1., 0, 0], [0, 1, 0]])}
    fits = {}
    for way in (range(ref + 1, len(soft)), range(ref - 1, -1, -1)):
        A = found[ref]
        for t in way:
            for again in range(2):
                q = np.empty((len(around), len(shifts), len(shifts)))
                for i, dy in enumerate(shifts):
                    for j, dx in enumerate(shifts):
                        got = at(soft[t], (patches + (dx, dy)) @ A[:, :2].T + A[:, 2])
                        got = got - got.mean((1, 2), keepdims=True)
                        q[:, i, j] = (got * want).sum((1, 2)) / np.sqrt((got * got).sum((1, 2)) * (want * want).sum((1, 2)) + 1e-9)
                k = q.reshape(len(q), -1).argmax(1)
                iy, ix = np.divmod(k, len(shifts))
                best = q.reshape(len(q), -1).max(1)

                def part(v, n):  # to a part of a pixel
                    m = np.clip(v, 1, len(shifts) - 2)
                    a, b, c = (q[n, m - 1, ix], q[n, m, ix], q[n, m + 1, ix]) if v is iy else (q[n, iy, m - 1], q[n, iy, m], q[n, iy, m + 1])
                    return shifts[v] + np.where(m == v, np.clip((a - c) / (2 * (a - 2 * b + c) - 1e-9), -.5, .5), 0)

                n = np.arange(len(q))
                seen = around + np.stack([part(ix, n), part(iy, n)], 1)
                goal = seen @ A[:, :2].T + A[:, 2]
                X = np.c_[around, np.ones(len(around))]
                w = np.clip(best, 0, 1) ** 4
                for _ in range(6):
                    ridge = np.diag([3e3, 3e3, 1e-6])  # it changes shape only a little
                    M = (X * w[:, None]).T @ X + ridge
                    B = np.linalg.solve(M, (X * w[:, None]).T @ goal + ridge @ A.T).T
                    res = np.hypot(*(X @ B.T - goal).T)
                    w = np.clip(best, 0, 1) ** 4 / (1 + (res / 1.2) ** 2)
                A = B
            found[t] = A
            fits[t] = float(np.average(best, weights=w))
    return np.stack([found[t] for t in range(len(soft))]), fits


def main(where):
    need = {}
    for name, (ref, first, last, _, _) in SEGMENTS.items():
        for t in range(first, last + 1):
            need.setdefault(t, []).append(name)
    film = {}
    for n, f in enumerate(frames(where + '/warty.webm'), 1):
        if n in need:
            film[n] = f.copy()
    out, pictures = {}, []
    for name, (ref, first, last, (x0, y0, k), marks) in SEGMENTS.items():
        marks = [[(x0 + x / k, y0 + y / k) for x, y in m] for m in marks]
        # only the part of the picture the animal is in
        all_ = np.concatenate(marks)
        lo = np.maximum(all_.min(0) - 160, 0).astype(int)
        hi = np.minimum(all_.max(0) + 160, (W, H)).astype(int)
        clip = [film[t][lo[1]:hi[1], lo[0]:hi[0]].astype(np.float32) / 255 for t in range(first, last + 1)]
        marks = [np.array(m) - lo for m in marks]
        soft = [ndimage.gaussian_filter(c.mean(-1), 3.5) for c in clip]
        A, fits = follow(soft, ref - first, marks)
        still = ndimage.gaussian_filter1d(A, SMOOTH, axis=0, mode='nearest')
        mid = np.concatenate(marks).mean(0)
        moved = (A[:, :, :2] - still[:, :, :2]) @ mid + A[:, :, 2] - still[:, :, 2]
        print(name, 'left out of the path, px rms', moved.std(0).round(2), flush=True)
        A = still
        print(name, 'fit', round(float(np.mean(list(fits.values()))), 3), 'worst', round(min(fits.values()), 3), flush=True)
        sharp = [c.mean(-1) for c in clip]
        high = [g - ndimage.gaussian_filter(g, 7) for g in sharp]
        for r, m in enumerate(marks):
            line = spline(m, 1.)
            d = np.gradient(line, axis=0)
            d /= np.linalg.norm(d, axis=1, keepdims=True)
            across = np.stack([-d[:, 1], d[:, 0]], 1)
            wide = np.arange(-18, 19)
            flat = line[:, None] + across[:, None] * wide[None, :, None]
            # where the plates are, across the row: the most restless line (the
            # canals beside it keep still, the plates do not)
            seen = np.stack([at(high[t], flat @ A[t, :, :2].T + A[t, :, 2]) for t in range(len(clip))])
            energy = np.abs(seen - np.roll(seen, 3, 0))
            energy[:3] = energy[3:6]
            energy = ndimage.gaussian_filter(energy, [8, 10, 1.5])
            shift = wide[np.argmax(energy * np.exp(-(wide / 13.) ** 2), 2)].astype(float)
            shift = ndimage.gaussian_filter(shift, [14, 14], mode='nearest')
            take = np.arange(-4, 5)
            ky, col = [], []
            for t in range(len(clip)):
                pts = line[:, None] + across[:, None] * (shift[t][:, None] + take[None])[..., None]
                pts = pts @ A[t, :, :2].T + A[t, :, 2]
                ky.append(at(high[t], pts).mean(1))
                col.append(np.stack([np.percentile(at(clip[t][..., c], pts), 70, axis=1) for c in range(3)], -1))
                if t in (0, ref - first, len(clip) - 1):
                    pictures.append((name, r, t, clip[t], pts[:, len(take) // 2]))
            out[f'{name}:{r}'] = np.array(ky, np.float32)
            out[f'{name}:{r}:c'] = np.array(col, np.float32)
        out[f'{name}::A'] = A
    np.savez_compressed(where + '/rows.npz', **out)
    # the followed rows drawn on the first, marked and last frame of each stretch
    cells = {}
    for name, r, t, img, line in pictures:
        im = cells.setdefault((name, t), Image.fromarray((img * 255).astype(np.uint8)))
        ImageDraw.Draw(im).line([tuple(q) for q in line], fill=[(255, 60, 60), (60, 255, 60), (90, 160, 255), (255, 220, 0), (255, 90, 255)][r], width=1)
    names = list(SEGMENTS)
    sheet = Image.new('RGB', (420 * 3, 420 * len(names)))
    for (name, t), im in cells.items():
        first, last = SEGMENTS[name][1], SEGMENTS[name][2]
        im.thumbnail((420, 420))
        col = 0 if t == 0 else 2 if t == last - first else 1
        sheet.paste(im, (col * 420, names.index(name) * 420))
    sheet.save(where + '/tracked.jpg', quality=92)
    # kymographs: along the row to the right (crown first), time downwards
    keys = [key for key in out if not key.endswith((':c', ':A'))]
    for part, chosen in enumerate(c for c in (keys[:12], keys[12:]) if c):
        ims = []
        for key in chosen:
            grey = np.clip(100 + 1100 * out[key], 0, 255)
            colour = out[key + ':c']
            colour = colour - colour.mean(0)
            colour = np.clip(grey[..., None] + 500 * (colour - colour.mean(-1, keepdims=True)), 0, 255).astype(np.uint8)
            im = Image.fromarray(colour)
            ImageDraw.Draw(im).text((2, 1), key, fill=(255, 255, 0))
            ims.append(im)
        sheet = Image.new('RGB', (sum(i.width + 8 for i in ims[:5]) or 1, 0))
        rows_ = [ims[i:i + 4] for i in range(0, len(ims), 4)]
        wide = max(sum(i.width + 8 for i in line) for line in rows_)
        sheet = Image.new('RGB', (wide, sum(max(i.height for i in line) + 8 for line in rows_)), (60, 0, 60))
        y = 0
        for line in rows_:
            x = 0
            for im in line:
                sheet.paste(im, (x, y))
                x += im.width + 8
            y += max(i.height for i in line) + 8
        sheet.save(f'{where}/kymo{part}.png')


main(sys.argv[1])

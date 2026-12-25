"""Whole leaps of four-legged animals from Muybridge's plates, one row each.

    python -I -B training/gait/leaps.py            # print what each recording is

A row is 32 steps of progress through the leap itself, not of time: 0 deepest in
the crouch, 1/4 the last hoof leaves the ground, 1/2 highest, 3/4 the first
forefoot comes down, 1 away again. Legs are trailing hind, trailing fore,
leading hind, leading fore, laid out as in the stride network (animals.py): x
from under the shoulder or hip, y from the ground, lengths in withers heights,
and the angles of cannon and hoof.

Two kinds of recording:

  jump   marked frame by frame (leap_marks.py): three horses over a hurdle, a
         cat bounding, a fawn springing
  bound  one stride of a gallop already used by the stride network (animals.py:
         the hound of plate 709), read from the hind feet down to the forefeet
         down. The cat of plate 719 was tried and left out: it has hardly any
         flight between hind and fore, and as a leap it hung still in the middle.

The fawn of plate 691 is still in the air when the plate ends. Its second half
is taken from the horse of plate 642: a splice of two recordings.

Every recording is also given a number of times with its points moved by a
couple of pixels, about as far as two people marking the same frame would differ.
"""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import animals  # noqa: E402
import leap_marks  # noqa: E402
from leap_frames import marks  # noqa: E402

N = 32
ANIMALS = ("horse", "cat", "deer", "dog")
CHANNELS = (
    [leg + " " + c for leg in ("LH", "LF", "RH", "RF") for c in ("x", "y", "cannon", "hoof")]
    + ["front rise", "rear rise", "front pitch", "rear pitch", "travel", "total", "head x", "head y"]
    + [leg + " down" for leg in ("LH", "LF", "RH", "RF")]
)
EVENTS = np.array([0, 0.25, 0.5, 0.75, 1.0])
AT = np.linspace(0, 1, N)

JUMPS = {"639": "horse", "640": "horse", "642": "horse", "720": "cat"}
# A line of the cat's backdrop repeats about every this many pixels.
REPEAT = {"720": 400}
# Where the back arches, for the cat: the top of the back halfway along (x is
# between withers and croup), by frame.
BACK = {"720": [138, 143, 148, 176, 196, 192, 184, 172, 170, 158, 162, 158, 158, 163, 160]}
# Trunk length, withers to croup, over withers height: the buck of plate 683.
TRUNK_HEIGHT = 0.82
JITTER = 2.0  # pixels of a frame shown 700 wide


def angle(a, b):
    return np.arctan2(b[..., 0] - a[..., 0], b[..., 1] - a[..., 1])


def spline(values, at):
    """Catmull-Rom through values at frames 0..n-1, held at the ends."""
    n = len(values)
    t = np.clip(at, 0, n - 1)
    i = np.minimum(t.astype(int), n - 2)
    u = (t - i).reshape(-1, *[1] * (values.ndim - 1))
    p0, p1, p2, p3 = (values[np.clip(i + k, 0, n - 1)] for k in (-1, 0, 1, 2))
    return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u**2 + (3 * p1 - p0 - 3 * p2 + p3) * u**3)


def smooth(rows, width=0.7):
    k = np.exp(-0.5 * (np.arange(-2, 3) / width) ** 2)
    k /= k.sum()
    padded = np.concatenate((rows[:1], rows[:1], rows, rows[-1:], rows[-1:]))
    return np.stack([np.convolve(padded[:, j], k, "valid") for j in range(rows.shape[1])], 1)


def arrays(plate, rng=None):
    table = marks(plate)
    frames = sorted(table)
    head, withers, croup = (np.array([table[i][k] for i in frames], float) for k in range(3))
    ground = np.array([table[i][3] for i in frames])
    ref = [table[i][4] for i in frames]
    legs = np.array([table[i][5] for i in frames], float)  # frame, leg, joint, xy
    if rng is not None:
        head, withers, croup, legs = (v + rng.normal(0, JITTER, v.shape) for v in (head, withers, croup, legs))
    return np.array(frames), head, withers, croup, ground, ref, legs[:, [0, 2, 1, 3]]


def pace(plate, frames, withers, ref):
    """Pixels the animal comes forward between two frames, from a thing behind
    it that stands still. Taken as even: a leap keeps its speed."""
    seen = [(f, w - r) for f, w, r in zip(frames, withers[:, 0], ref) if r is not None]
    steps = []
    for (a, x), (b, y) in zip(seen, seen[1:]):
        d = y - x
        if plate in REPEAT:
            d %= REPEAT[plate]
        steps.append(d / (b - a))
    if plate in REPEAT:
        return float(np.median(steps))
    return float((seen[-1][1] - seen[0][1]) / (seen[-1][0] - seen[0][0]))


def standing(plate, frames, withers, croup, ground, after):
    """Heights of withers and croup of the animal on its feet, pixels."""
    if plate == "691":  # never seen standing: from the length of its trunk
        height = np.median(np.linalg.norm(withers - croup, axis=1)) / TRUNK_HEIGHT
        return height, height
    on = frames >= after
    return np.median((ground - withers[:, 1])[on]), np.median((ground - croup[:, 1])[on])


def jump(plate, rng=None):
    frames, head, withers, croup, ground, ref, legs = arrays(plate, rng)
    events = leap_marks.EVENTS[plate]
    c, t, a, d, r = events
    height, rump = standing(plate, frames, withers, croup, ground, d + 1 if d else 0)
    speed = pace(plate, frames, withers, ref)
    knee, paw, toe = (legs[:, :, k] for k in range(3))
    anchor = np.stack((croup[:, 0], withers[:, 0], croup[:, 0], withers[:, 0]), 1)
    x = (toe[:, :, 0] - anchor) / height
    y = (ground[:, None] - toe[:, :, 1]) / height
    cannon = np.unwrap(angle(knee, paw), axis=0)
    hoof = np.unwrap(angle(paw, toe), axis=0)
    # Which paws bear is read from the marks as made: it is seen in the
    # photograph, and a few pixels of noise must not lift a standing paw.
    if rng is None:
        down = (y < 0.055).astype(float)
    else:
        _, _, _, _, _, _, clean = arrays(plate)
        down = ((ground[:, None] - clean[:, :, 2, 1]) / height < 0.055).astype(float)
    # Under the shoulder or hip: where planted feet are on average, for the pair.
    flat = np.zeros(4)
    for pair in ((0, 2), (1, 3)):
        planted = down[:, pair] > 0
        if planted.sum() < 2:  # a jittered reading with no paw quite on the ground
            planted = y[:, pair] <= np.quantile(y[:, pair], 0.1)
        middle = np.median(x[:, pair][planted])
        stand = np.median(hoof[:, pair][planted])
        x[:, pair] -= middle
        hoof[:, pair] -= stand
        flat[list(pair)] = stand
    up = lambda q: ground - q[:, 1]
    trunk = np.arctan2(up(withers) - up(croup), withers[:, 0] - croup[:, 0])
    level = np.arctan2(height - rump, np.median(withers[:, 0] - croup[:, 0]))
    bend = np.zeros(len(frames))
    if plate in BACK:  # as in animals.py, an arched back is positive
        mid = np.stack(((withers[:, 0] + croup[:, 0]) / 2, np.array(BACK[plate], float)), 1)
        rear = np.arctan2(up(mid) - up(croup), mid[:, 0] - croup[:, 0])
        front = np.arctan2(up(withers) - up(mid), withers[:, 0] - mid[:, 0])
        bend = rear - front
        bend -= np.median(bend)
    body = np.stack((up(withers) / height - 1, up(croup) / height - rump / height, trunk - level,
                     trunk - level + bend), 1)
    nose = np.stack(((head[:, 0] - withers[:, 0]), (withers[:, 1] - head[:, 1])), 1) / height
    # Frames at each step of progress.
    if d is None:
        at = np.interp(AT, EVENTS[:3], events[:3])
        at = np.where(AT > 0.5, a + (AT - 0.5) * 4 * (a - t), at)
    else:
        at = np.interp(AT, EVENTS, events)
    index = np.interp(at, frames, np.arange(len(frames)))
    take = lambda v: spline(v, index)
    travel = speed * (np.minimum(at, frames[-1]) - c) / height
    if d is None:
        travel = speed * (at - c) / height
    out = np.zeros((N, len(CHANNELS)))
    legs_out = np.stack((take(x), np.clip(take(y), 0, None), take(cannon), take(hoof)), 2)
    on = take(down) > 0.5
    legs_out[:, :, 1][on] = 0
    out[:, :16] = legs_out.reshape(N, 16)
    out[:, 16:20] = take(body)
    out[:, 22:24] = take(nose)
    out[:, 24:] = on
    out[:, :20] = smooth(out[:, :20])
    out[:, 1:16:4][on] = 0
    bones = np.array(
        [
            [
                np.median(np.linalg.norm(paw - knee, axis=2)[:, pair]) / height,
                np.median(np.linalg.norm(toe - paw, axis=2)[:, pair]) / height,
                np.median(flat[list(pair)]),
            ]
            for pair in ((0, 2), (1, 3))
        ]
    )
    total = float(travel[-1] - travel[0])
    out[:, 20] = (travel - travel[0]) / total
    out[:, 21] = total
    return dict(x=out, bones=bones, total=total, plate=plate, kind="jump", at=at)


def bound(stride, curve, bones, plate, rng=None):
    """A leap cut out of one gallop stride: `curve` is (32, channels) round the cycle."""
    on, duty = stride["on"], stride["duty"]
    after = lambda u, floor: floor + (u - floor) % 1
    # both hind feet down, then the last one leaves
    c = (on[2] + on[0] + duty[0]) / 2
    t = after(on[2] + duty[2], c)
    d = after(on[1], c)
    if d < t + 0.02:  # no flight between hind and fore
        d = t + 0.02
    a = (t + d) / 2
    r = max(after(on[3] + duty[3] * 0.6, d), d + 0.05)
    at = np.interp(AT, EVENTS, (c, t, a, d, r))
    steps = np.arange(N) / N
    out = np.stack([np.interp(at % 1, steps, curve[:, j], period=1) for j in range(curve.shape[1])], 1)
    length = stride["length"]
    total = float(length * (r - c))
    out[:, 20] = (at - c) / (r - c)
    out[:, 21] = total
    for leg in range(4):
        planted = ((at - on[leg]) % 1) < duty[leg]
        out[:, 24 + leg] = planted
        out[planted, 4 * leg + 1] = 0
    if rng is not None:
        noise = smooth(rng.normal(0, 0.02, (N, 20)), 1.2)
        out[:, :20] += noise
        out[:, 1:16:4] = np.clip(out[:, 1:16:4], 0, None) * (out[:, 24:] < 0.5)
    return dict(x=out, bones=bones, total=total, plate=plate, kind="bound", at=at)


def stride_curve(stride):
    curve = np.zeros((N, len(CHANNELS)))
    curve[:, :16] = stride["legs"].transpose(2, 0, 1).reshape(N, 16)
    curve[:, 16:20] = stride["body"].T
    curve[:, 22:24] = stride["head"].T
    return curve


def finish(row, animal):
    """The cue of a leap: how far it flies and how high, in withers heights."""
    x = row["x"]
    travel = x[:, 20] * row["total"]
    flight = float(np.interp(0.75, AT, travel) - np.interp(0.25, AT, travel))
    rise = (x[:, 16] + x[:, 17]) / 2
    return dict(row, animal=animal, length=flight, height=float(max(0.0, rise.max())))


def fawn_down(horse, rng):
    """The fawn of 691 as far as it was recorded, then the horse of 642 coming
    down, its arc as high as the fawn's: no plate shows a deer come down."""
    fawn = jump("691", rng)
    w = np.clip((AT - 0.42) / 0.22, 0, 1)
    w = (w * w * (3 - 2 * w))[:, None]
    down = horse["x"].copy()
    top = lambda x: max(1e-3, np.interp(0.5, AT, (x[:, 16] + x[:, 17]) / 2))
    rise = down[:, 16:18].copy()
    down[:, 16:18] = np.where(rise > 0, rise * top(fawn["x"]) / top(down), rise)
    down[:, 1:16:4] += (down[:, 16:18] - rise).mean(1)[:, None] * (down[:, 24:] < 0.5)
    x = fawn["x"].copy()
    x[:, :20] = (1 - w) * fawn["x"][:, :20] + w * down[:, :20]
    x[:, 22:24] = (1 - w) * fawn["x"][:, 22:24] + w * down[:, 22:24]
    x[:, 24:] = np.where(AT[:, None] < 0.5, fawn["x"][:, 24:], down[:, 24:]) > 0.5
    x[:, 1:16:4] *= x[:, 24:] < 0.5
    return dict(fawn, x=x, plate="691+642", at=np.where(AT < 0.5, fawn["at"], horse["at"]))


def recordings(rng=None):
    """One row a recording; with a generator, a jittered reading of each."""
    rows = [finish(jump(p, rng), JUMPS[p]) for p in JUMPS]
    rows.append(finish(fawn_down(next(r for r in rows if r["plate"] == "642"), rng), "deer"))
    s = animals.stride("709")  # a hound at the gallop
    rows.append(finish(bound(s, stride_curve(s), s["bones"], "709", rng), s["animal"]))
    return rows


if __name__ == "__main__":
    for r in recordings():
        x = r["x"]
        down = x[:, 24:] > 0.5
        print(
            "%-8s %-5s %-5s length %.2f height %.2f total %.2f H" % (
                r["plate"], r["animal"], r["kind"], r["length"], r["height"], r["total"]),
            "rise %.2f..%.2f" % (x[:, 16:18].mean(1).min(), x[:, 16:18].mean(1).max()),
            "paw y max %.2f" % x[:, 1:16:4].max(),
            "bones", np.round(r["bones"], 2).tolist(),
            "down", "".join(str(int(d.sum())) for d in down),
        )

"""Whole strides of cats, dogs, deer and camels from Muybridge's plates.

    python -B training/gait/animals.py OUT.npz [PLATE ...]   # plates named here are printed in full

The points in animal_marks.py were marked by eye on public-domain scans of
Animal Locomotion (1887, Wellcome Collection; fetch.py gets them). Rows are
laid out as in imu.py and muybridge.py, with the head added. Legs are LH LF RH
RF in walk and trot, and trailing hind, trailing fore, leading hind, leading
fore in a gallop.

Each plate gives one stride: a smooth closed curve through its frames. For walk
and trot the two sides are taken to move alike, half a stride apart, so each
frame also counts, left and right swapped, half a stride later. That completes
plates that hold less than a stride, and it is an assumption. A planted paw is
then set to go back exactly as fast as the body goes on.
"""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import animal_marks  # noqa: E402

N = 32

# The cat does not gallop steadily on its plate, so there the frames are the
# clock (`clock`), not the squares it had passed.
#
# `frames` of a plate that are one gait. `period` is the stride, in frames or in
# squares of the backdrop (animal_marks.GRID): where `fixed`, counted from two
# falls of the same paw, else the length near which the frames lie closest to
# one closed curve. The time of a stride is on record for no plate: `seconds` is
# an ordinary value for the animal and gait, and only the speed depends on it.
# `height` is the assumed height of the withers in meters.
STRIDES = {
    "736": dict(animal="camel", gait="walk", frames=range(16), period=25.0, fixed=True, seconds=2.2, height=1.9),
    "737": dict(animal="camel", gait="walk", frames=range(16), period=26.0, fixed=True, seconds=2.2, height=1.9),
    "717": dict(animal="cat", gait="walk", frames=range(7), period=7.0, fixed=True, seconds=0.9, height=0.25),
    "718": dict(animal="cat", gait="trot", frames=range(9), period=8.74, fixed=True, seconds=0.42, height=0.25),
    "692": dict(animal="deer", gait="trot", frames=range(20), period=6.4, seconds=1.4, height=1.45),
    "719": dict(
        animal="cat", gait="gallop", frames=range(9), period=6.5, fixed=True, clock="frames", seconds=0.36, height=0.25
    ),
    "683": dict(animal="deer", gait="gallop", frames=range(16), period=13.5, seconds=0.45, height=0.9),
    "709": dict(animal="dog", gait="gallop", frames=range(12), period=18.5, seconds=0.36, height=0.68),
}


def angle(a, b):
    """Of the way from a to b (image coordinates), from straight down, forward positive."""
    return np.arctan2(b[..., 0] - a[..., 0], b[..., 1] - a[..., 1])


def waves(phase, harmonics):
    t = 2 * np.pi * np.outer(phase, np.arange(1, harmonics + 1))
    return np.hstack((np.ones((len(phase), 1)), np.cos(t), np.sin(t)))


def fit(legs, body, time, spec, period):
    """A smooth closed curve of every channel through the frames of a stride of
    `period` (in the units of `time`), and how far off it is, in spreads of each
    channel. For walk and trot the two legs of a pair share one curve, half a
    stride apart, plus a constant by which left and right differ as
    photographed."""
    n = len(legs)
    phase = time / period
    symmetric = spec["gait"] in ("walk", "trot")
    harmonics = max(2 if symmetric else 3, min(5, int((2 if symmetric else 1) * n // 4)))  # a gallop turns sharply
    at = np.arange(4 * N) / (4 * N)
    curves = np.zeros((4 * N, 16 + body.shape[1]))
    smoothness = np.r_[0, np.tile(1e-3 * np.arange(1, harmonics + 1) ** 4, 2)]
    errors = []

    def solve(a, values):
        penalty = np.zeros(a.shape[1])
        penalty[: len(smoothness)] = smoothness
        coef = np.linalg.solve(a.T @ a + np.diag(penalty + 1e-9), a.T @ values)
        rest = values - a @ coef
        spread = np.maximum(values.std(0), 1e-3)
        errors.extend((np.sqrt((rest**2).sum(0) / max(1, len(a) - harmonics - 1)) / spread).tolist())
        return coef

    for c in range(4):  # x, y, cannon, paw
        if symmetric:
            for left, right in ((0, 1), (2, 3)):
                a = waves(np.r_[phase, phase + 0.5], harmonics)
                side = np.r_[np.full(n, 0.5), np.full(n, -0.5)] * (c == 0)
                coef = solve(np.c_[a, side], np.r_[legs[:, left, c], legs[:, right, c]][:, None])[:-1, 0]
                curves[:, 4 * left + c] = waves(at, harmonics) @ coef
                curves[:, 4 * right + c] = waves(at + 0.5, harmonics) @ coef
        else:
            for leg in range(4):
                coef = solve(waves(phase, harmonics), legs[:, leg, c : c + 1])
                curves[:, 4 * leg + c] = (waves(at, harmonics) @ coef)[:, 0]
    off = float(np.mean(errors))
    both = np.r_[phase, phase + 0.5] if symmetric else phase
    values = np.concatenate((body, body)) if symmetric else body
    curves[:, 16:] = waves(at, harmonics) @ solve(waves(both, harmonics), values)
    return curves, off


def period_of(legs, body, time, spec):
    """How long a stride lasts."""
    if spec.get("fixed"):
        return spec["period"]
    lags = np.arange(spec["period"] * 0.85, spec["period"] * 1.18, 0.02)
    return float(min(lags, key=lambda p: fit(legs, body, time, spec, p)[1]))


def read(plate, spec):
    """Marks of the frames used: head, withers, back, croup (n, 2), ground (n),
    legs (n, 4, 3, 2) in the order far hind, near hind, far fore, near fore.
    Where the plate's squares were read (GRID) everything is in squares of the
    backdrop the animal passes, else in pixels of the frame."""
    rows = [animal_marks.FRAMES[plate][i] for i in spec["frames"]]
    head, withers, mid, croup = (np.array([r[k] for r in rows], float) for k in range(4))
    ground = np.array([r[4] for r in rows], float)
    legs = np.array([r[5:9] for r in rows], float).reshape(len(rows), 4, 3, 2)
    if plate in animal_marks.GRID:
        for i, k in enumerate(spec["frames"]):
            number, at, square = animal_marks.GRID[plate][k]
            for q in (head[i], withers[i], mid[i], croup[i], *legs[i].reshape(-1, 2)):
                q[:] = number + (q[0] - at) / square, (q[1] - ground[i]) / square
        ground = np.zeros(len(rows))
    elif plate in animal_marks.SHIFT:  # the rump and shoulder where the pictures put them
        shift = np.array([animal_marks.SHIFT[plate][i] for i in spec["frames"]], float)
        for k, q in enumerate((croup, withers)):
            q[:, 0] = (q[:, 0] - shift[:, k, 0]).mean() + shift[:, k, 0]
    return head, withers, mid, croup, ground, legs


def features(plate, spec):
    """One row of raw numbers a frame, the sizes of the animal, and when each
    frame was: its number, or how far the body had come."""
    head, withers, mid, croup, ground, legs = read(plate, spec)
    up = lambda q: ground - q[:, 1]
    height = np.median(up(withers))
    knee, paw, toe = (legs[:, :, k] for k in range(3))
    time = np.arange(len(ground), dtype=float)
    hips, shoulders = croup[:, 0], withers[:, 0]
    if plate not in animal_marks.SHIFT:  # one rigid back is steadier than two points marked alone
        along = (withers[:, 0] + mid[:, 0] + croup[:, 0]) / 3
        hips, shoulders = along + np.median(hips - along), along + np.median(shoulders - along)
        if plate in animal_marks.GRID and spec.get("clock") != "frames":
            # Triggers were not evenly timed: the animal's own progress is the better clock.
            time = along - along[0]
    anchor = np.stack((hips, hips, shoulders, shoulders), 1)
    x = (toe[:, :, 0] - anchor) / height
    y = (ground[:, None] - toe[:, :, 1]) / height
    cannon = np.unwrap(angle(knee, paw), axis=0)
    foot = np.unwrap(angle(paw, toe), axis=0)
    trunk = np.arctan2(up(withers) - up(croup), withers[:, 0] - croup[:, 0])
    rear = np.arctan2(up(mid) - up(croup), mid[:, 0] - croup[:, 0])
    front = np.arctan2(up(withers) - up(mid), withers[:, 0] - mid[:, 0])
    body = np.stack(
        (
            up(withers) / height,
            up(croup) / height,
            trunk,
            trunk + rear - front,  # an arched back is positive
            (head[:, 0] - withers[:, 0]) / height,
            (up(head) - up(withers)) / height,
        ),
        1,
    )
    sizes = dict(
        height=height,
        cannon=np.median(np.linalg.norm(paw - knee, axis=2), 0) / height,
        pastern=np.median(np.linalg.norm(toe - paw, axis=2), 0) / height,
        trunk=np.median(withers[:, 0] - croup[:, 0]) / height,
        croup=np.median(up(croup)) / height,
        mid=[np.median(mid[:, 0] - croup[:, 0]) / height, np.median(up(mid)) / height],
        knee=np.percentile((ground[:, None] - knee[:, :, 1]) / height, 25, 0),
        advance=(croup[-1, 0] + withers[-1, 0] - croup[0, 0] - withers[0, 0]) / 2 / (len(ground) - 1),
    )
    return np.stack((x, y, cannon, foot), 2), body, sizes, time


def stance_of(x, y):
    """Where in a closed curve a paw is down: from where it is furthest forward
    to where it is furthest back, less the ends at which it is still off the
    ground. The print's ground is only roughly level, so height is taken over
    the line the paw runs along."""
    m = len(x)
    front, rear = int(np.argmax(x)), int(np.argmin(x))
    idx = (front + np.arange((rear - front) % m + 1)) % m
    keep = np.ones(len(idx), bool)
    for _ in range(3):
        line = np.polyfit(x[idx][keep], y[idx][keep], 1)
        over = y[idx] - np.polyval(line, x[idx])
        keep = over < max(np.percentile(over, 50), 0.02)
    low = over < 0.07
    return idx[np.argmax(low) : len(low) - np.argmax(low[::-1])]


def stride(plate, verbose=0):
    spec = STRIDES[plate]
    legs, body, sizes, time = features(plate, spec)
    symmetric = spec["gait"] in ("walk", "trot")
    period = period_of(legs, body, time, spec)
    fine, off = fit(legs, body, time, spec, period)
    legs, body = fine[:, :16].reshape(-1, 4, 4), fine[:, 16:]
    m = len(fine)
    stance = []
    for leg in range(4):
        x, y = legs[:, leg, 0], legs[:, leg, 1]
        idx = stance_of(x, y)
        start, length = int(idx[0]), len(idx)
        stance.append((start / m, length / m, idx))
        # height over the ground: over the line from lift-off to touch-down
        floor = np.interp((np.arange(m) - start - length + 1) % m, [0, m - length + 1], [y[idx[-1]], y[idx[0]]])
        legs[:, leg, 1] = np.clip(y - floor, 0, None)
        legs[idx, leg, 1] = 0
    # LH LF RH RF: the marks go far hind, near hind, far fore, near fore
    order = [0, 2, 1, 3]
    if not symmetric:  # by their part in the gait, whichever side they are
        trailing = lambda a, b: (a, b) if (stance[b][0] - stance[a][0]) % 1 < 0.5 else (b, a)
        hind, fore = trailing(0, 1), trailing(2, 3)
        order = [hind[0], fore[0], hind[1], fore[1]]
    legs = legs[:, order]
    stance = [stance[i] for i in order]
    slopes = [-np.polyfit(np.arange(len(i)) / m, legs[i, k, 0], 1)[0] for k, (_, _, i) in enumerate(stance)]
    length = np.average(slopes, weights=[len(i) for _, _, i in stance])
    if plate in animal_marks.GRID:  # measured: how far the backdrop went by in a stride
        length = period * (sizes["advance"] if spec.get("clock") == "frames" else 1) / sizes["height"]
    # A planted paw does not move, so through stance it is put on a line that
    # goes back as fast as the body does, and the swing is carried to meet it.
    for k, (_, _, idx) in enumerate(stance):
        x, t = legs[:, k, 0], np.arange(len(idx)) / m
        line = np.mean(x[idx] + length * t) - length * t
        lift, land = line[-1] - x[idx[-1]], line[0] - x[idx[0]]
        swing = (idx[-1] + 1 + np.arange(m - len(idx))) % m
        x[swing] += np.linspace(lift, land, len(swing) + 2)[1:-1]
        x[idx] = line
    first = stance[0][0]
    pick = (np.arange(N) / N + first) * m
    take = lambda v: np.stack(
        [np.interp(pick, np.arange(m), c, period=m) for c in v.reshape(m, -1).T], 1
    ).reshape(N, *v.shape[1:])
    legs_n, body_n = take(legs), take(body)
    on = np.array([(s - first) % 1 for s, _, _ in stance])
    duty = np.array([d for _, d, _ in stance])
    bones = []
    for k, (_, d, _) in enumerate(stance):
        x, foot = legs_n[:, k, 0].copy(), legs_n[:, k, 3]
        mid = (on[k] + d / 2) * N
        legs_n[:, k, 0] = x - np.interp(mid, np.arange(N), x, period=N)
        flat = np.median(foot[((np.arange(N) / N - on[k]) % 1) < d])
        legs_n[:, k, 3] = foot - flat
        bones.append([sizes["cannon"][order[k]], sizes["pastern"][order[k]], flat])
    bones = np.array(bones)
    body_n[:, :4] -= body_n[:, :4].mean(0)
    ratios = np.array(slopes) / length
    if verbose:
        print(
            plate, spec["animal"], spec["gait"],
            "period %.2f off the curve %.2f spreads" % (period, off),
            "length H %.2f speed m/s %.2f" % (length, length * spec["height"] / spec["seconds"]),
            "on", np.round(on, 2), "duty", np.round(duty, 2), "stance speed/body", np.round(ratios, 2),
        )
    if verbose > 1:
        for k in range(4):
            print(" ", "x", " ".join("%.2f" % v for v in legs_n[::2, k, 0]))
            print(" ", "y", " ".join("%.2f" % v for v in legs_n[::2, k, 1]))
    knee = [np.mean([sizes["knee"][order[k]] for k in pair]) for pair in ((0, 2), (1, 3))]
    return dict(
        legs=legs_n.transpose(1, 2, 0),  # leg, channel, step
        bones=np.array([bones[0::2].mean(0), bones[1::2].mean(0)]),
        body=body_n.T[:4],
        head=body_n.T[4:],
        on=on,
        duty=duty,
        length=length,
        seconds=spec["seconds"],
        height=spec["height"],
        horse=spec["animal"] + " " + plate,
        animal=spec["animal"],
        gait=spec["gait"],
        plate=plate,
        shape=np.array([sizes["trunk"], sizes["croup"], *sizes["mid"], *knee]),
        ratios=ratios,
        off=off,
        frames=len(spec["frames"]),
    )


def main(out, loud=()):
    rows = [stride(plate, verbose=2 if plate in loud else 1) for plate in STRIDES]
    np.savez_compressed(out, **{k: np.array([r[k] for r in rows]) for k in rows[0]})


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])

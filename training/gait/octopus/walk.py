"""Three conditional ParticleGANs for the walk of an octopus.

    PYTHONPATH=path/to/particlegan python -B training/gait/octopus/walk.py arm TRACKS WORK OUT
    PYTHONPATH=path/to/particlegan python -B training/gait/octopus/walk.py tip TRACKS WORK OUT
    PYTHONPATH=path/to/particlegan python -B training/gait/octopus/walk.py round TRACKS WORK OUT

`arm` paints a piece of one arm's step, a sixth of it at a time, from the body to
the foot: no recording holds a whole step, but many hold a part of one. It is asked
for the moment in the step and for how far forward on the body the arm sits.
`tip` paints how the free end bends past that foot, from the pictures in which it
was tracked and from no others. The record of both says for each pair of arms
which moments of the step were seen, so that nobody asks for the rest.
`round` paints when each of the eight arms steps, over 106 seconds of a walk.
TRACKS is the folder of tables (clips.py), WORK holds octopus_timing.npz (timing.py).
"""

import math
import sys
from pathlib import Path

import numpy as np
import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import clips  # noqa: E402
import fit  # noqa: E402  (the shared trainer one folder up)

SOURCES = [
    {
        "name": "Muusoctopus robustus crawling data from Davidson Seamount, 2022-08-26 (MBARI, Bioinspiration Lab): "
        "points tracked along the arms of three crawling octopuses",
        "url": "https://doi.org/10.5281/zenodo.10795493",
        "licence": "CC BY 4.0",
        "changes": "Points put into the order of the authors' notes, the camera's movement taken out by the tracked "
        "stones, smoothed, turned so that the animal goes one way, scaled by the arm's length to its foot, cut into "
        "pieces of a step (training/gait/octopus/clips.py).",
    },
    {
        "name": "'In situ light-field imaging of octopus locomotion reveals simplified control' (Nature 646, 2025), "
        "figure 3b: when each arm of one octopus stood on the ground over 12 minutes",
        "url": "https://doi.org/10.1038/s41586-025-09379-z",
        "licence": "CC BY 4.0",
        "changes": "The printed diagram read back into numbers, hidden stretches carried on at the arm's own middle "
        "pace, cut into windows, left and right also swapped (training/gait/octopus/timing.py).",
    },
]
HALF = {"arm": 4, "tip": 2}  # steps of 0.02 either side of the middle of a piece
NEAR = {"arm": (32, 0.03), "tip": (64, 0.1)}
MOTION = {"arm": 16, "tip": 3, "round": 16}
WINDOW, EVERY = 48, 2.25  # steps and seconds of a window of the round


def pieces(tracks, what):
    """Pieces of a step in which all that is asked for was tracked."""
    tip, half = what == "tip", 2 * HALF[what]
    xs, cue, clip, animal = [], [], [], []
    for n, c in enumerate(clips.lines(tracks)):
        pair = int(c["arm"][1])
        front = (4 - pair) / 3
        p, line = c["phase"], c["line"]
        values = bends(line, pair) if tip else line[:, 1:5].reshape(len(line), 8)
        ok = np.isfinite(p) & np.isfinite(values).all(1)
        if ok.sum() < 60:
            print("too little of", c["who"], c["arm"], c["name"])
            continue
        order = np.flatnonzero(ok)
        order = order[np.argsort(p[order], kind="stable")]
        seen, v = p[order], values[order]
        grid = np.arange(math.ceil(seen[0] / 0.01) * 0.01, seen[-1], 0.01)
        after = np.clip(np.searchsorted(seen, grid), 1, len(seen) - 1)
        near = np.minimum(np.abs(seen[after] - grid), np.abs(seen[after - 1] - grid)) < 0.015
        table = np.stack([np.interp(grid, seen, v[:, k]) for k in range(v.shape[1])], 1)
        table[~near] = np.nan
        count = 0
        for i in range(half, len(grid) - half):
            piece = table[i - half : i + half + 1 : 2]
            if not np.isfinite(piece).all():
                continue
            xs.append(piece.reshape(half + 1, 1, -1))
            a = 2 * np.pi * grid[i]
            cue.append((math.cos(a), math.sin(a), front))
            clip.append(n)
            animal.append(c["who"])
            count += 1
        print(c["who"], c["arm"], c["name"], "pieces", count)
    return np.array(xs, np.float32), np.array(cue), np.array(clip), np.array(animal)


def bends(line, pair):
    """How far the arm turns at its foot and a quarter of an arm further out, in
    radians, away from the body and up counted as more."""
    d = np.diff(line[:, 3:7], axis=1)
    turn = np.diff(np.arctan2(d[..., 1], d[..., 0]), axis=1) * (1 if pair < 3 else -1)
    # The front pairs lie on or droop a little, the others are rolled up.
    least = -np.pi if pair < 3 else -np.pi / 2
    turn = (turn - least) % (2 * np.pi) + least
    # Seen end on, a piece of arm has no direction.
    turn[(np.linalg.norm(d, axis=2) < 0.08).any(1)] = np.nan
    return turn


def recorded(cue):
    """For each pair of arms, the front one first, which fiftieths of the step
    are the middle of a recorded piece."""
    moment = np.round(np.arctan2(cue[:, 1], cue[:, 0]) / (2 * np.pi) * 50).astype(int) % 50
    pair = np.round(3 - 3 * cue[:, 2]).astype(int)
    return ["".join("1" if (moment[pair == k] == m).any() else "0" for m in range(50)) for k in range(4)]


def windows(work):
    z = np.load(Path(work) / "octopus_timing.npz")
    seconds, phase = z["seconds"], z["phase"]
    xs, start = [], []
    span = np.arange(WINDOW) * EVERY
    for s in np.arange(seconds[0], seconds[-1] - span[-1], 2.0):
        p = np.stack([np.interp(s + span, seconds, row) for row in phase], 1)
        for swap in (False, True):
            q = 2 * np.pi * (p[:, ::-1] if swap else p)
            xs.append(np.stack((np.cos(q), np.sin(q)), 2).reshape(WINDOW, 1, 16))
            start.append(s)
    return np.array(xs, np.float32), np.array(start), [str(a) for a in z["arms"]]


def energy(make, rows, x, unit, draws=24):
    """How far draws are from what was recorded, less half of how far they are
    from each other."""
    made = np.stack([make(rows, 100 + k) for k in range(draws)])
    size = lambda v: np.sqrt(((v / unit) ** 2).reshape(*v.shape[:-3], -1).mean(-1))
    near = size(made - x[rows]).mean()
    among = size(made[: draws // 2] - made[draws // 2 :]).mean()
    mean = size(made.mean(0) - x[rows]).mean()
    real = x[rows].std(0)
    return {"score": float(near - 0.5 * among), "error of the mean": float(mean), "variety": float(made.std(0).mean() / max(real.mean(), 1e-9))}


def floors(basis, x, cue, tr, order):
    """A conditional Gaussian, the sines one would write, and replay."""
    def design(c, harmonics):
        if c.shape[1] < 3:
            return np.ones((len(c), 1))
        a = np.arctan2(c[:, 1], c[:, 0])
        cols = [np.ones(len(c)), c[:, 2]]
        for h in range(1, harmonics + 1):
            cols += [np.cos(h * a), np.sin(h * a), c[:, 2] * np.cos(h * a), c[:, 2] * np.sin(h * a)]
        return np.stack(cols, 1)

    codes = basis.project(x[tr]).astype(np.float64)
    a = design(cue[tr], 2)
    beta = np.linalg.solve(a.T @ a + 1e-3 * len(a) * np.eye(a.shape[1]), a.T @ codes)
    value, vector = np.linalg.eigh(np.cov((codes - a @ beta).T))
    root = vector * np.sqrt(np.maximum(value, 0))

    def gaussian(index, seed):
        rng = np.random.default_rng([seed, 1])
        return basis.decode(design(cue[index], 2) @ beta + rng.standard_normal((len(index), root.shape[1])) @ root.T)

    b = design(cue[tr], 1)
    flat = x[tr].reshape(len(tr), -1)
    line = np.linalg.solve(b.T @ b + 1e-3 * len(b) * np.eye(b.shape[1]), b.T @ flat)

    def sines(index, seed):
        if order:  # every arm at the middle pace from where it is known to be: a steady wave
            return steady_round(x, tr, len(index), seed)
        return (design(cue[index], 1) @ line).reshape(len(index), *x.shape[1:]).astype(np.float32)

    def replay(index, seed):
        rng = np.random.default_rng([seed, 3])
        if order:
            return x[rng.choice(tr, len(index))]
        out = []
        for i in index:
            d = ((cue[tr] - cue[i]) ** 2).sum(1)
            out.append(x[tr[rng.choice(np.argsort(d)[:24])]])
        return np.stack(out)

    return {"gaussian": gaussian, "equation": sines, "replay": replay}


def steady_round(x, tr, count, seed):
    """Eight arms at one pace, neighbours half a step apart, from a random start:
    what the scene did before."""
    rng = np.random.default_rng([seed, 5])
    out = np.zeros((count, *x.shape[1:]), np.float32)
    t = np.arange(WINDOW) * EVERY / 39
    for n in range(count):
        p = 2 * np.pi * (t[:, None] + rng.random() + 0.5 * (np.arange(8) % 2))
        out[n, :, 0] = np.stack((np.cos(p), np.sin(p)), 2).reshape(WINDOW, 16)
    return out


def neighbours(cue, rows, count, width):
    """For each piece the `count` nearest, `width` of a step weighing as much as
    a pair and a half of arms: these are taken to have the same cue."""
    out = {}
    angle = np.arctan2(cue[:, 1], cue[:, 0]) / (2 * np.pi)
    for i in rows:
        d = np.abs((angle[rows] - angle[i] + 0.5) % 1 - 0.5) / width + np.abs(cue[rows, 2] - cue[i, 2]) / 0.5
        out[i] = rows[np.argsort(d, kind="stable")[:count]]
    return out


def main():
    what = sys.argv.pop(1)
    tracks = sys.argv.pop(1)
    ship = "--ship-only" in sys.argv  # no comparisons, only the file
    if ship:
        sys.argv.remove("--ship-only")
    base = {
        "arm": dict(steps=8000, width=96, particles=512, critic=192, patterns=24, z=12),
        "tip": dict(steps=3000, width=32, particles=128, critic=128, patterns=5, z=12),
        "round": dict(steps=5000, width=64, particles=256, critic=128, patterns=20, z=12),
    }[what]
    args = fit.options(__doc__, **base)
    torch.set_num_threads(2)
    if what != "round":
        x, cue, clip, animal = pieces(tracks, what)
        stations = clips.STATIONS[1:5] if what == "arm" else clips.STATIONS[4:6]
        channels = [f"{s:+.2f} {c}" for s in stations for c in (("ahead", "up") if what == "arm" else ("bend",))]
        # an animal left out; then a third of the clips of the one with many
        names = np.unique(clip)
        many = [n for n in names if animal[clip == n][0] == "O15"]
        folds = {"O14 left out": animal == "O14", "O15 left out": animal == "O15"}
        if what == "tip":  # without O15 one clip would be left
            del folds["O15 left out"]
        for k in range(3):
            folds[f"clips {k} of O15 left out"] = np.isin(clip, many[k::3])
        train_of = {k: ~v for k, v in folds.items()}
        if what == "tip":
            # The scene asks only for a pair at a moment that was recorded, so also:
            # tenths of the step left out of all clips, with whatever overlaps them.
            at = np.arctan2(cue[:, 1], cue[:, 0]) / (2 * np.pi) % 1 * 10
            for k in range(3):
                off = np.abs((at - k + 1.5) % 5 - 1.5 - 0.5)
                folds[f"tenths {k} and {k + 5} left out"] = off < 0.5
                train_of[f"tenths {k} and {k + 5} left out"] = off > 1.3
    else:
        x, start, arms = windows(args.data)
        cue = np.ones((len(x), 1))
        channels = [f"{a} {c}" for a in arms for c in ("cos", "sin")]
        folds, train_of = {}, {}
        cuts = np.linspace(start.min(), start.max() + 106, 4)
        for a, b in zip(cuts[:-1], cuts[1:]):
            folds[f"seconds {a:.0f} to {b:.0f}"] = (start >= a) & (start + 106 <= b)
            train_of[f"seconds {a:.0f} to {b:.0f}"] = (start + 106 <= a) | (start >= b)
    group = np.zeros(len(x), int)
    print(what, "examples", x.shape, flush=True)

    def one(tr):
        mu, sd = cue[tr].mean(0), np.maximum(cue[tr].std(0), 1e-3)
        some = tr[:: max(1, len(tr) // 250)]
        score_of = lambda make, basis: energy(make, some, x, basis.unit, 12)["score"]
        near = neighbours(cue, tr, *NEAR[what]) if what != "round" else None
        made = fit.adversarial(args, x, group, cue[:, -1], tr, cue, mu, sd, score_of, near=near, pool=None if near else len(x),
                               motion=MOTION[what])
        return made, mu, sd

    report = {}
    if not ship:
        for name, out in folds.items():
            tr, te = np.flatnonzero(train_of[name]), np.flatnonzero(out)
            made, _, _ = one(tr)
            te = te[:: max(1, len(te) // 250)]
            makers = {"network": made["make"], **floors(made["basis"], x, cue, tr, what == "round")}
            report[name] = {k: {m: round(v, 4) for m, v in energy(make, te, x, made["basis"].unit).items()} for k, make in makers.items()}
            print(name, {k: v["score"] for k, v in report[name].items()}, flush=True)
    everyone = np.arange(len(x))
    made, mu, sd = one(everyone)
    some = everyone[:: max(1, len(x) // 400)]
    meta = {
        "channels": channels,
        "cues": ["cos of the phase", "sin of the phase", "front: 1 the first pair of arms, 0 the last"] if what != "round" else ["one"],
        "phase": {"lets go": 0, "touches down": clips.SWING},
        "examples": int(len(x)),
        "sources": SOURCES[:1] if what != "round" else SOURCES[1:],
        "holdout": {**report, "mean": {k: round(float(np.mean([r[k]["score"] for f, r in report.items() if "tenths" not in f])), 4) for k in ("network", "gaussian", "equation", "replay")} if report else {},
                    "fit to all": energy(made["make"], some, x, made["basis"].unit)},
    }
    if what != "round":
        meta["stations"] = stations.tolist()
        meta["step of phase"] = 0.02
        meta["recorded"] = recorded(cue)
    if what == "tip":  # radians, least and most of each pair of arms at each of the two places
        meta["seen"] = [
            [[round(float(f(x[cue[:, 2] == front][..., k])), 3) for f in (np.min, np.max)] for k in range(2)]
            for front in np.unique(cue[:, 2])[::-1]
        ]
    else:
        meta["seconds a step"] = EVERY
        meta["arms"] = arms
    name = {"arm": "octopus", "tip": "octotip", "round": "octoround"}[what]
    meta = fit.export(args.out, name, made, meta, cue[0], mu, sd)
    print(name, "selected", meta["selected"], "kept", meta["patterns_kept"], "bytes", (args.out / f"{name}.pgn").stat().st_size)
    print(meta["holdout"]["mean"], meta["holdout"]["fit to all"])


if __name__ == "__main__":
    main()

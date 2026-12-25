"""A conditional ParticleGAN over recorded flights of butterflies, exported as PGN6.

    PYTHONPATH=path/to/particlegan python -B training/wings/flutter.py DATA OUT --split 0

DATA holds flutter.npz (tracks.py): six beats at a time of free Morpho
butterflies. The network is asked for a speed, a turn, a climb and how much of
the time it glides; its prior noise is the individual moment. It paints the
weights of principal patterns of the training windows, and only adversarial
training moves it (training/gait/fit.py, whose machinery this is).

Animals are split, never flights.
"""

import json
import math
import sys
from pathlib import Path

import numpy as np
import torch

here = Path(__file__).resolve().parent
sys.path[:0] = [str(here), str(here.parent), str(here.parent / "gait")]
import fit as horse  # noqa: E402  (training/gait/fit.py)
from tracks import BEATS, CHANNELS, CUES, HALF, STEPS  # noqa: E402

UP, TIME, GLIDE = 2, 3, 4
SOURCES = [
    {
        "name": "Le Roy, Amadori, Charberet, Windt, Muijres, Llaurens and Debat, Adaptive evolution of flight "
        "in Morpho butterflies: three-dimensional tracks of 82 butterflies of eleven species",
        "url": "https://zenodo.org/records/5715377",
        "licence": "CC0 1.0",
        "changes": "Tracks cut at the marked tops and bottoms of the wing beat into windows of six beats, "
        "smoothed over 7 ms, turned to the way they set off, turned into velocities and mirrored.",
    }
]


def load(data):
    z = np.load(Path(data) / "flutter.npz")
    x, cue, animal = z["x"], z["cue"], z["animal"]
    # a butterfly that turns left could as well have turned right
    other, way = x.copy(), cue.copy()
    other[:, :, 1] *= -1
    way[:, 1] *= -1
    return (
        np.concatenate((x, other))[:, :, None, :].astype(np.float32),
        np.concatenate((cue, way)).astype(np.float64),
        np.concatenate((animal, animal)),
    )


def varied(x, cue, rows, copies, seed):
    """The training windows again, each flown a little faster or slower, with
    slower or quicker beats, and turning a little more or less than it was. There
    are few animals, and a network soon knows their windows by heart."""
    rng = np.random.default_rng([seed, 9])
    y = np.repeat(x[rows, :, 0], copies, 0).astype(np.float64)
    n = len(y)
    y[:, :, :3] *= np.exp(0.12 * rng.standard_normal(n))[:, None, None]
    y[:, :, TIME] += 0.1 * rng.standard_normal(n)[:, None]
    # from the middle of the first beat on, so that it still sets off ahead
    way = np.clip((np.arange(STEPS) - HALF) / (STEPS - 2 * HALF), 0, 1)[None] * 0.4 * rng.standard_normal(n)[:, None]
    ahead, side = y[:, :, 0].copy(), y[:, :, 1].copy()
    y[:, :, 0] = np.cos(way) * ahead - np.sin(way) * side
    y[:, :, 1] = np.sin(way) * ahead + np.cos(way) * side
    return y[:, :, None].astype(np.float32), asked(y)


def split(animal, seed, held=14, chosen=10):
    """Whole animals: some to choose by, some never seen."""
    who = np.unique(animal)
    np.random.default_rng(1000 + seed).shuffle(who)
    never, some, rest = who[:held], who[held : held + chosen], who[held + chosen :]
    of = lambda names: np.flatnonzero(np.isin(animal, names))
    return of(rest), of(some), of(never), never, some


# --- floors ------------------------------------------------------------------


def linear(cue):
    return np.c_[np.ones(len(cue)), cue, cue[:, 1] ** 2]


def gaussian(basis, x, cue, train):
    """A mean linear in the cue and a full covariance round it."""
    codes = basis.project(x[train]).astype(np.float64)
    a = linear(cue[train])
    beta = np.linalg.lstsq(a, codes, rcond=None)[0]
    rest = codes - a @ beta
    value, vector = np.linalg.eigh(rest.T @ rest / (len(rest) - a.shape[1]))
    root = vector * np.sqrt(np.maximum(value, 0))

    def make(index, seed):
        rng = np.random.default_rng([seed, 1])
        return basis.decode(linear(cue[index]) @ beta + rng.standard_normal((len(index), basis.m)) @ root.T)

    return make


def equation(x, cue, train):
    """As one would write it: an even arc at the asked speed, turn and climb, and
    one sine a beat, fitted to the mean beat, on every channel."""
    beat = x[train, :, 0].reshape(len(train), BEATS, 2 * HALF, -1)
    mean = (beat - beat.mean(2, keepdims=True)).mean((0, 1))
    turn = 2 * np.pi * np.arange(2 * HALF) / (2 * HALF)
    wave = np.stack((np.cos(turn), np.sin(turn)), 1)
    sine = wave @ np.linalg.lstsq(wave, mean, rcond=None)[0]
    span = np.median(x[train, :, 0, TIME])

    def make(index, seed):
        out = np.zeros((len(index), STEPS, 1, len(CHANNELS)), np.float32)
        s = (np.arange(STEPS) + 0.5) / STEPS
        for n, i in enumerate(index):
            speed, turn, climb, _ = cue[i]
            level = math.sqrt(max(speed**2 - climb**2, 0.01))
            way = turn * (s - 1 / (2 * BEATS)) * BEATS / (BEATS - 1)
            out[n, :, 0, :3] = np.stack((level * np.cos(way), level * np.sin(way), np.full(STEPS, climb)), 1)
            out[n, :, 0, TIME] = span
            out[n, :, 0, :4] += np.tile(sine, (BEATS, 1))[:, :4]
        return out

    return make


def replay(x, cue, train, unit):
    """A recorded training window near what is asked."""

    def make(index, seed):
        rng = np.random.default_rng([seed, 3])
        out = []
        for i in index:
            far = (((cue[train] - cue[i]) / unit) ** 2).sum(1)
            out.append(x[train[rng.choice(np.argsort(far)[:16])]])
        return np.stack(out)

    return make


# --- measures ----------------------------------------------------------------


def asked(y):
    """The cue read back from windows (... x steps x channels)."""
    dt = np.exp(y[..., TIME]) / HALF
    step = y[..., :3] * dt[..., None]
    seconds = dt.sum(-1)
    beats = step[..., :2].reshape(*y.shape[:-2], BEATS, 2 * HALF, 2).sum(-2)
    way = np.unwrap(np.arctan2(beats[..., 1], beats[..., 0]), axis=-1)
    return np.stack(
        (
            np.linalg.norm(step, axis=-1).sum(-1) / seconds,
            way[..., -1] - way[..., 0],
            step[..., UP].sum(-1) / seconds,
            (np.clip(y[..., GLIDE], 0, 1) * dt).sum(-1) / seconds,
        ),
        -1,
    )


def w1(a, b):
    q = np.linspace(0.01, 0.99, 99)
    return float(np.abs(np.quantile(a, q) - np.quantile(b, q)).mean())


def measures(make, index, x, cue, unit, draws=24):
    """Against windows of animals never seen: a proper score first."""
    real = x[index, :, 0]
    made = np.stack([make(index, 100 + k)[:, :, 0] for k in range(draws)])
    flat = lambda v: (v / unit).reshape(*v.shape[:-2], -1) / math.sqrt(STEPS * len(CHANNELS))
    y, f = flat(real), flat(made)
    near = np.linalg.norm(f - y[None], axis=-1).mean()
    among = np.linalg.norm(f[: draws // 2] - f[draws // 2 :], axis=-1).mean()
    want, got = cue[index], asked(made)
    beat = lambda v: v[..., UP].reshape(*v.shape[:-2], BEATS, 2 * HALF)
    bob = lambda v: beat(v).max(-1) - beat(v).min(-1)
    wild = lambda v: np.diff(v[..., :2], axis=-2).reshape(*v.shape[:-2], -1).std(-1)
    out = {
        "score": float(near - 0.5 * among),
        "up by eighth of a beat": beat(made).mean((0, 1, 2)).reshape(8, 2).mean(1).round(3).tolist(),
        "jerk m/s": [float(bob(real).mean()), float(bob(made).mean())],
        "jerk w1": w1(bob(real), bob(made)),
        "half stroke w1": w1(real[:, ::HALF, TIME], made[:, :, ::HALF, TIME]),
        "roughness w1": w1(wild(real), wild(made)),
    }
    for c, name in enumerate(CUES):
        a = np.broadcast_to(want[:, c], got.shape[:2]).ravel()
        b = got[..., c].ravel()
        out["follows " + name] = float(np.corrcoef(a, b)[0, 1]) if b.std() > 1e-6 else 0.0
    return out


# --- the network -------------------------------------------------------------


def train(args):
    x, cue, animal = load(args.data)
    tr, va, te, held, chosen = split(animal, args.split)
    recorded = tr
    if args.copies:
        more, their = varied(x, cue, tr, args.copies, args.seed)
        tr = np.concatenate((tr, np.arange(len(x), len(x) + len(more))))
        x, cue = np.concatenate((x, more)), np.concatenate((cue, their))
    mu, sd = cue[tr].mean(0), cue[tr].std(0)
    mu[1] = 0.0
    kind = np.zeros(len(x), int)
    # the critic sees packs of windows with much the same cue
    scaled = (cue - mu) / sd
    near = {}
    for i in tr:
        far = ((scaled[tr] - scaled[i]) ** 2).sum(1)
        near[i] = tr[np.argsort(far, kind="stable")[: args.near]]

    def score_of(make, basis):
        return measures(make, va, x, cue, basis.unit, 12)["score"]

    made = horse.adversarial(args, x, kind, cue[:, 0], tr, cue, mu, sd, score_of, near=near)
    basis = made["basis"]
    makers = {
        "network": made["make"],
        "gaussian": gaussian(basis, x, cue, recorded),
        "equation": equation(x, cue, recorded),
        "replay": replay(x, cue, recorded, sd),
    }
    report = {"validation": {k: measures(m, va, x, cue, basis.unit) for k, m in makers.items()}}
    if not args.sweep:
        report["held out"] = {k: measures(m, te, x, cue, basis.unit) for k, m in makers.items()}
    if args.sweep:
        print(json.dumps({"args": {k: str(v) for k, v in vars(args).items()}, **report["validation"]}))
        return
    meta = {
        "split": args.split,
        "channels": CHANNELS,
        "cues": CUES,
        "beats": BEATS,
        "half": HALF,
        "wing m": 0.081,
        "average": args.average,
        # what some training windows did, for the reader to ask for
        "cue rows": cue[np.random.default_rng(5).choice(recorded, 120, replace=False)].round(3).tolist(),
        "cue quantiles": np.quantile(cue[recorded], [0.02, 0.1, 0.25, 0.5, 0.75, 0.9, 0.98], 0).round(4).tolist(),
        "windows": [len(recorded), len(va), len(te)],
        "varied copies": args.copies,
        "animals": [len(np.unique(animal[i])) for i in (recorded, va, te)],
        "animals held out": sorted(str(a) for a in held),
        "animals chosen by": sorted(str(a) for a in chosen),
        "sources": SOURCES,
        "holdout": report,
    }
    meta = horse.export(args.out, "flutter", made, meta, cue[tr[0]], mu, sd)
    for part, rows in report.items():
        for name, row in rows.items():
            print(part, name, json.dumps(row))
    print("kept", meta["patterns_kept"], "selected", meta["selected"])


if __name__ == "__main__":
    # what is only asked here: how many windows count as having the same cue, the
    # running mean of the weights, how many varied copies of each window, and
    # whether to stop before the held-out animals
    more = {"near": 24, "average": 0.999, "copies": 4}
    for name in more:
        if "--" + name in sys.argv:
            k = sys.argv.index("--" + name)
            more[name] = type(more[name])(sys.argv[k + 1])
            del sys.argv[k : k + 2]
    sweep = "--sweep" in sys.argv
    if sweep:
        sys.argv.remove("--sweep")
    args = horse.options(__doc__, patterns=64, power=0.3, steps=12000, width=192)
    vars(args).update(more, sweep=sweep)
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    train(args)

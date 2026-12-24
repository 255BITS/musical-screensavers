"""A conditional ParticleGAN over whole recorded wing beats, exported as PGN6.

    PYTHONPATH=path/to/particlegan python -B training/wings/beat.py DATA OUT --split 0

DATA holds beats.npz (data.py). The network is asked for a kind of flier; its
prior noise is the individual. It paints the weights of principal patterns of
the training beats, and only adversarial training moves it (training/gait/fit.py,
whose machinery this is).

It was also tried with the flight as a cue, how far a flier goes and how far it
climbs in one beat. With so few animals the cue told them apart and the network
did worse on animals it had not seen, so it is not asked (training/wings.md).

Animals are split, never beats. There is one butterfly, so it cannot be held
out: it trains (--without butterfly asks what a silkmoth makes of it).
"""

import math
import sys
from pathlib import Path

import numpy as np
import torch

here = Path(__file__).resolve().parent
sys.path[:0] = [str(here), str(here.parent), str(here.parent / "gait")]
import fit as horse  # noqa: E402  (training/gait/fit.py)

KINDS = ("dove", "songbird", "hummingbird", "hawkmoth", "silkmoth", "butterfly")
STEPS = 32
CHANNELS = [
    "wing x",
    "wing y",
    "wing z",
    "chord x",
    "chord y",
    "chord z",
    "fold",
    "rise",
    "surge",
    "pitch",
    "log beat rate * sqrt(wing/g)",
    "downstroke share",
]
CHORD = slice(3, 6)
FOLD, RISE, SURGE, PITCH, RATE, SHARE = range(6, 12)
HELD = {"dove": 1, "songbird": 8, "hummingbird": 1, "hawkmoth": 3, "silkmoth": 2}
CHOSEN = {"dove": 1, "songbird": 6, "hummingbird": 1, "hawkmoth": 2, "silkmoth": 2}

SOURCES = [
    {
        "name": "Deetjen, Chin, Lentink and others, How small deviations in kinematics and body form dictate "
        "muscle performances in the finely tuned avian downstroke: tracked points of four ring doves",
        "url": "https://zenodo.org/records/8377740",
        "licence": "CC0 1.0",
        "changes": "Only the 20 Kinematics.mat files, read out of the archive by range requests.",
    },
    {
        "name": "Tomotani and Muijres, A songbird compensates for wing molt during escape flights: "
        "pied flycatchers",
        "url": "https://zenodo.org/records/4934033",
        "licence": "CC0 1.0",
        "changes": "Left wing tip, shoulders, bill and rump. Molting and whole birds alike.",
    },
    {
        "name": "Read, Segre, Middleton and Altshuler, Hummingbirds control turning velocity using body "
        "orientation: digitized points of six Anna's hummingbirds",
        "url": "https://zenodo.org/records/4975036",
        "licence": "CC0 1.0",
        "changes": "Both wings averaged, hovering and turning alike.",
    },
    {
        "name": "Aiello and others, The evolution of two distinct strategies of moth flight: ten species",
        "url": "https://zenodo.org/records/5597913",
        "licence": "CC0 1.0",
        "changes": "The authors' Fourier fits of each wingstroke; body motion integrated from their velocities.",
    },
    {
        "name": "Lin, Chang, Lai and Yang, Beneficial wake-capture effect for forward propulsion with a "
        "restrained wing-pitch motion of a butterfly: the measured mean beat of Tirumala septentrionis",
        "url": "https://zenodo.org/records/5154363",
        "licence": "CC0 1.0",
        "changes": "One curve. Rate 11.03 Hz and wing 45.25 mm from the paper (doi:10.1098/rsos.202172).",
    },
]


def load(data):
    z = np.load(Path(data) / "beats.npz")
    rate = np.log(z["hz"] * np.sqrt(z["size"] / 9.81))
    scalar = np.stack((rate, z["share"]), 1)
    x = np.concatenate((z["x"], np.repeat(scalar[:, None], STEPS, 1)), 2)[:, :, None, :].astype(np.float32)
    state = np.stack((z["forward"], z["climb"]), 1).astype(np.float64)
    return x, z["kind"], state, z["animal"], z["hz"], z["size"]


def split(kind, animal, seed, without):
    """Whole animals: some of each kind to choose by, some never seen."""
    held, chosen = [], []
    for i, name in enumerate(KINDS[:-1]):
        who = np.unique(animal[kind == i])
        np.random.default_rng(1000 + seed).shuffle(who)
        held += list(who[: HELD[name]])
        chosen += list(who[HELD[name] : HELD[name] + CHOSEN[name]])
    train = ~np.isin(animal, held + chosen)
    if without:
        train &= kind != KINDS.index(without)
    of = lambda names: np.flatnonzero(np.isin(animal, names))
    return np.flatnonzero(train), of(chosen), of(held), held, chosen


# --- floors ------------------------------------------------------------------


def linear(state, rows, cued):
    """A mean linear in the flight where a floor is told it, else constant."""
    a = np.c_[np.ones(len(rows)), state[rows]]
    return a if cued and len(rows) >= 8 else a[:, :1]


def gaussian(basis, x, kind, state, train, cued=False):
    """Per kind: a mean and a full covariance round it."""
    codes = basis.project(x[train]).astype(np.float64)
    models = {}
    for k in np.unique(kind[train]):
        rows = kind[train] == k
        a = linear(state, train[rows], cued)
        beta = np.linalg.lstsq(a, codes[rows], rcond=None)[0]
        rest = codes[rows] - a @ beta
        value, vector = np.linalg.eigh(rest.T @ rest / max(1, rows.sum() - a.shape[1]))
        models[k] = (beta, vector * np.sqrt(np.maximum(value, 0)))

    def make(index, seed):
        rng = np.random.default_rng([seed, 1])
        out = np.zeros((len(index), basis.m))
        for n, i in enumerate(index):
            beta, root = models[kind[i]]
            out[n] = np.r_[1.0, state[i]][: len(beta)] @ beta + root @ rng.standard_normal(root.shape[1])
        return basis.decode(out)

    return make


def equation(x, kind, train):
    """A beat as one would write it: one sine for each thing that moves, fitted
    to the mean of the training beats of its kind."""
    models = {}
    for k in np.unique(kind[train]):
        rows = train[kind[train] == k]
        mean = x[rows, :, 0].mean(0)
        curve = np.stack([horse.harmonic(mean[:, c], 1) for c in range(RATE)] + [mean[:, RATE], mean[:, SHARE]], 1)
        curve[:, RATE] = x[rows, 0, 0, RATE].mean()
        models[k] = curve

    def make(index, seed):
        out = np.zeros((len(index), STEPS, 1, len(CHANNELS)), np.float32)
        for n, i in enumerate(index):
            out[n, :, 0] = models[kind[i]]
        return out

    return make


def replay(x, kind, train):
    """A recorded training beat of the same kind."""

    def make(index, seed):
        rng = np.random.default_rng([seed, 3])
        out = []
        for i in index:
            out.append(x[rng.choice(train[kind[train] == kind[i]])])
        return np.stack(out)

    return make


# --- measures ----------------------------------------------------------------


def units(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def first(curve):
    """The phase of the once-a-beat part of curves (n x steps), in beats."""
    k = np.exp(-2j * np.pi * np.arange(STEPS) / STEPS)
    return np.angle(curve @ k) / (2 * np.pi)


def measures(make, index, x, kind, unit, draws=24):
    """Against held-out beats, kind by kind: a proper score, then plain errors
    of the mean draw. The flycatchers' chord is borrowed, so it counts nowhere."""
    real = x[index]
    made = np.stack([make(index, 100 + k) for k in range(draws)])
    out = {}
    for k in np.unique(kind[index]):
        m = kind[index] == k
        r, g = real[m], made[:, m]
        keep = np.ones(len(CHANNELS), bool)
        if KINDS[k] == "songbird":
            keep[CHORD] = False
        flat = lambda v: (v / unit)[..., keep].reshape(*v.shape[:-3], -1) / math.sqrt(STEPS * keep.sum())
        y, f = flat(r), flat(g)
        near = np.linalg.norm(f - y[None], axis=-1).mean()
        among = np.linalg.norm(f[: draws // 2] - f[draws // 2 :], axis=-1).mean()
        mean = g.mean(0)[:, :, 0]
        r, g = r[:, :, 0], g[:, :, :, 0]
        s, t = units(mean[:, :, :3]), units(r[:, :, :3])
        angle = lambda a, b: np.arccos(np.clip((a * b).sum(-1), -1, 1))
        # the chords, both laid across the recorded wing
        across = lambda c: units(c - (c * t).sum(-1, keepdims=True) * t)
        up = lambda v, i: np.arcsin(np.clip(v[..., i], -1, 1))
        rms = lambda d: float(np.sqrt((d**2).mean(1)).mean())
        rise = first(mean[:, :, RISE]) - first(r[:, :, RISE])
        row = {
            "score": float(near - 0.5 * among),
            "wing deg": math.degrees(rms(angle(s, t))),
            "stroke deg": math.degrees(rms(up(s, 2) - up(t, 2))),
            "sweep deg": math.degrees(rms(up(s, 0) - up(t, 0))),
            "twist deg": math.degrees(rms(angle(across(mean[:, :, CHORD]), across(r[:, :, CHORD]))))
            if keep[3]
            else None,
            "fold %": rms(mean[:, :, FOLD] - r[:, :, FOLD]) * 100,
            "rise % wing": rms(mean[:, :, RISE] - r[:, :, RISE]) * 100,
            "rise phase beats": float(np.abs((rise + 0.5) % 1 - 0.5).mean()),
            "surge % wing": rms(mean[:, :, SURGE] - r[:, :, SURGE]) * 100,
            "pitch deg": math.degrees(rms(mean[:, :, PITCH] - r[:, :, PITCH])),
            "downstroke % beat": float(np.abs(mean[:, 0, SHARE] - r[:, 0, SHARE]).mean() * 100),
            "rate %": float(np.abs(np.exp(mean[:, 0, RATE] - r[:, 0, RATE]) - 1).mean() * 100),
            "variety": float(g[:, :, :, keep].std(0).mean() / max(r[:, :, keep].std(0).mean(), 1e-9))
            if len(r) > 1
            else None,
        }
        out[KINDS[k]] = row
    whole = [v for n, v in out.items() if n != "butterfly"]
    if whole:
        out["all kinds"] = {
            key: float(np.mean([v[key] for v in whole if v[key] is not None])) for key in whole[0]
        }
    return out


# --- the network -------------------------------------------------------------


def train(args):
    x, kind, state, animal, hz, size = load(args.data)
    tr, va, te, held, chosen = split(kind, animal, args.split, args.without)
    cue = np.eye(len(KINDS))[kind]
    mu, sd = np.zeros(len(KINDS)), np.ones(len(KINDS))
    # every beat of a kind is as near as any other: the critic's packs are drawn
    # from a neighborhood that is random but fixed
    anywhere = np.random.default_rng(11).random(len(x))

    def score_of(make, basis):
        return measures(make, va, x, kind, basis.unit, 12)["all kinds"]["score"]

    made = horse.adversarial(args, x, kind, anywhere, tr, cue, mu, sd, score_of)
    basis = made["basis"]
    makers = {
        "network": made["make"],
        "gaussian": gaussian(basis, x, kind, state, tr),
        "gaussian told the flight": gaussian(basis, x, kind, state, tr, cued=True),
        "equation": equation(x, kind, tr),
        "replay": replay(x, kind, tr),
    }
    report = {"held out": {}, "validation": {}}
    for key, make in makers.items():
        report["held out"][key] = measures(make, te, x, kind, basis.unit)
        report["validation"][key] = measures(make, va, x, kind, basis.unit)
    fly = np.flatnonzero(kind == KINDS.index("butterfly"))
    if args.without == "butterfly":
        # the one butterfly, never seen, asked of the silkmoths
        asked = cue[fly].copy()
        asked[:] = np.eye(len(KINDS))[KINDS.index("silkmoth")]
        z = made["table"]
        g = torch.Generator().manual_seed(5)
        draws = []
        for _ in range(24):
            i, j = torch.randint(len(z), (2, 1), generator=g)
            with torch.no_grad():
                scaled = torch.from_numpy(asked.astype(np.float32))
                code = made["net"](torch.cat(((1 - horse.BLEND) * z[i] + horse.BLEND * z[j], scaled), 1))
            draws.append(basis.decode(code.numpy()))
        report["butterfly never seen, asked as silkmoth"] = measures(
            lambda index, s: draws[s % 24], fly, x, kind, basis.unit
        )["butterfly"]
    else:
        report["butterfly (memorized)"] = measures(made["make"], fly, x, kind, basis.unit)["butterfly"]

    kinds = {}
    for i, name in enumerate(KINDS):
        rows = tr[kind[tr] == i]
        if not len(rows):
            continue
        kinds[name] = {
            "wing m": round(float(np.median(size[rows])), 4),
            "hz": [round(float(q), 2) for q in np.quantile(hz[rows], [0.1, 0.5, 0.9])],
            "advance per beat": [round(float(q), 3) for q in np.quantile(state[rows, 0], [0.05, 0.5, 0.95])],
            "climb per beat": [round(float(q), 3) for q in np.quantile(state[rows, 1], [0.05, 0.5, 0.95])],
            "beats": int(len(rows)),
            "animals": int(len(np.unique(animal[rows]))),
        }
    # how beat rate goes with the wing: fitted over the three birds' medians
    birds = [kinds[n] for n in ("dove", "songbird", "hummingbird") if n in kinds]
    exponent = -np.polyfit([math.log(b["wing m"]) for b in birds], [math.log(b["hz"][1]) for b in birds], 1)[0]
    meta = {
        "split": args.split,
        "without": args.without,
        "channels": CHANNELS,
        "cues": list(KINDS),
        "kinds": kinds,
        "rate exponent": round(float(exponent), 3),
        "animals held out": sorted(str(a) for a in held),
        "animals chosen by": sorted(str(a) for a in chosen),
        "sources": SOURCES,
        "holdout": report,
    }
    meta = horse.export(args.out, "wings", made, meta, cue[tr[0]], mu, sd)
    brief(meta)


def brief(meta):
    head = ("split", "without", "selected", "patterns_kept")
    print(*(part for key in head for part in (key, meta[key])))
    print("best validation", min(s for _, s in meta["history"]), "rate exponent", meta["rate exponent"])
    short = lambda row: " ".join(
        "%s=%.3g" % (k.replace(" ", "_"), v) for k, v in row.items() if v is not None
    )
    for part, rows in meta["holdout"].items():
        print(part)
        if "score" in rows:
            print("  ", short(rows))
            continue
        for key, kinds in rows.items():
            for name, row in kinds.items():
                print("  %-9s %-11s" % (key, name), short(row))


if __name__ == "__main__":
    args = horse.options(__doc__, patterns=24, power=0.5, steps=12000)
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    train(args)

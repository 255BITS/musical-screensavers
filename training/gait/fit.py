"""A conditional ParticleGAN over whole recorded strides, exported as PGN6.

    PYTHONPATH=path/to/particlegan python -B training/gait/fit.py DATA OUT --split 0

DATA holds strides.npz (imu.py) and plates.npz (muybridge.py), and with
animals.npz (animals.py) the network also learns which animal it is asked for.
The network is asked for a gait and a dimensionless speed v / sqrt(g h), h the
withers height; its prior noise is the individual. It paints the weights of principal
patterns of the training strides, and only adversarial training moves it, as in
the flight and crowd networks (training/real.py on branch real/flight).

Horses are split, never strides. Canter and gallop have one or two recorded
strides each, so they cannot be held out: all of them train (--without NAME
leaves one horse out to ask what the network makes of a horse it never saw).
"""

import argparse
import copy
import hashlib
import json
import math
import sys
from pathlib import Path

import numpy as np
import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from patterns import packed  # noqa: E402

GAITS = ("walk", "trot", "tolt", "canter", "gallop")
LEGS = ("LH", "LF", "RH", "RF")
STEPS = 32
CHANNELS = (
    [leg + " " + c for leg in LEGS for c in ("x", "y", "cannon", "hoof")]
    + ["front rise", "rear rise", "front pitch", "rear pitch", "length"]
    + [leg + " touchdown " + c for leg in LEGS[1:] for c in ("cos", "sin")]
    + [leg + " duty" for leg in LEGS]
)
# share of a second prior row in training, as the reader makes performers
BLEND = 0.16


SOURCES = [
    {
        "name": "Kinematic data of the Icelandic horse with induced lameness at walk, trot and tolt "
        "(Smit, Hernlund, Persson-Sjodin, Bjornsdottir, Gunnarsdottir, Gunnarsson, Holar University College, "
        "Serra Braganca; DataverseNL), sound horses led in hand",
        "url": "https://doi.org/10.34894/PEWAK6",
        "licence": "CC BY 4.0",
        "changes": "Only the baseline, hand-led hind limb trials with segment timings. Inertial signals cut into "
        "whole strides, integrated to hoof paths and angles, scaled by an assumed 1.36 m withers height, "
        "resampled to 32 steps; accelerometers shifted 6 ms against the gyroscopes.",
    },
    {
        "name": "Eadweard Muybridge, Animal Locomotion (1887), plates 621, 626 and 631, scans of Wellcome Collection",
        "url": "https://wellcomecollection.org/works/uwc8xuuu",
        "more": ["https://wellcomecollection.org/works/epbr3g53", "https://wellcomecollection.org/works/uxzhbxup"],
        "licence": "Public Domain Mark",
        "changes": "Points marked by eye on each frame (training/gait/marks_*.py), turned into strides of the same "
        "form; canter and gallop only. The time of a stride is assumed, not on record.",
    },
]


ANIMAL_SOURCE = {
    "name": "Eadweard Muybridge, Animal Locomotion (1887), plates 683, 692, 709, 717, 718, 719, 736 and 737 "
    "(deer, elk, hound, cats, camels), scans of Wellcome Collection",
    "url": "https://wellcomecollection.org/works/x2d3rmxc",
    "more": [
        "https://wellcomecollection.org/works/" + w
        for w in ("thtms2d8", "kskuxjd5", "an4bpesp", "ku7faefm", "m8hngk5j", "e8396pf9", "hzn6s3f4")
    ],
    "licence": "Public Domain Mark",
    "changes": "Points marked by eye on each frame (training/gait/animal_marks.py), one smooth stride per plate "
    "(animals.py); left and right taken alike in walk and trot; planted paws made to move with the ground. "
    "Times of strides and withers heights are assumed, not on record.",
}

# No plate of these: the animal and gait whose recorded stride stands in.
STANDINS = {
    "fox": {"walk": ["cat", "walk"], "trot": ["cat", "trot"], "gallop": ["cat", "gallop"]},
    "deer": {"walk": ["horse", "walk"]},
    "dog": {"walk": ["cat", "walk"], "trot": ["cat", "trot"]},
}


def load(data):
    xs, gait, speed, horse = [], [], [], []
    for name, height in (("strides.npz", 1.36), ("plates.npz", 1.55)):
        z = np.load(Path(data) / name)
        n = len(z["length"])
        legs = z["legs"].reshape(n, 16, STEPS).transpose(0, 2, 1)
        body = z["body"].transpose(0, 2, 1)
        turn = 2 * np.pi * z["on"][:, 1:]
        scalar = np.c_[z["length"], np.stack((np.cos(turn), np.sin(turn)), 2).reshape(n, 6), z["duty"]]
        xs.append(np.concatenate((legs, body, np.repeat(scalar[:, None], STEPS, 1)), 2))
        gait += [GAITS.index(str(g)) for g in z["gait"]]
        speed += list(z["length"] * height / z["seconds"] / math.sqrt(9.81 * height))
        horse += [str(h) for h in z["horse"]]
    x = np.concatenate(xs)[:, :, None, :].astype(np.float32)
    return x, np.array(gait), np.array(speed, np.float64), np.array(horse)


def load_animals(data):
    """The plate strides of other animals, with where the head is carried. A
    stride's length is divided by its animal's `reach`, so that all are about
    two: one long-striding hound would else coarsen everybody's lengths."""
    z = np.load(Path(data) / "animals.npz")
    n = len(z["length"])
    kind = [str(a) for a in z["animal"]]
    reach = {a: float(np.median(z["length"][[k == a for k in kind]]) / 2) for a in set(kind)}
    legs = z["legs"].reshape(n, 16, STEPS).transpose(0, 2, 1)
    body = z["body"].transpose(0, 2, 1)
    turn = 2 * np.pi * z["on"][:, 1:]
    length = z["length"] / np.array([reach[a] for a in kind])
    scalar = np.c_[length, np.stack((np.cos(turn), np.sin(turn)), 2).reshape(n, 6), z["duty"]]
    x = np.concatenate((legs, body, np.repeat(scalar[:, None], STEPS, 1), z["head"].transpose(0, 2, 1)), 2)
    gait = np.array([GAITS.index(str(g)) for g in z["gait"]])
    speed = z["length"] * z["height"] / z["seconds"] / np.sqrt(9.81 * z["height"])
    kinds = sorted(reach)
    record = {}
    for a in kinds:
        record[a] = {"reach": round(reach[a], 4), "gaits": {}}
        for g in sorted({str(z["gait"][i]) for i in range(n) if kind[i] == a}, key=GAITS.index):
            rows = [i for i in range(n) if kind[i] == a and str(z["gait"][i]) == g]
            bones = np.median(z["bones"][rows], 0)
            shape = np.median(z["shape"][rows], 0)
            record[a]["gaits"][g] = {
                # one a plate, in the plates' order: a stride is asked for by its own
                "speeds": [round(float(speed[i]), 3) for i in rows],
                "height m": float(z["height"][rows[0]]),
                "plates": [str(z["plate"][i]) for i in rows],
                "bones": {
                    side: dict(zip(("cannon", "pastern", "flat"), (round(float(q), 3) for q in bones[k])))
                    for k, side in enumerate(("hind", "fore"))
                },
                "shape": dict(
                    zip(("trunk", "croup", "back x", "back y", "hock", "knee"), (round(float(q), 3) for q in shape))
                ),
            }
    return x[:, :, None, :].astype(np.float32), gait, speed, z, kinds, kind, record


def split(gait, horse, seed, without):
    """Whole horses: two to choose by, two never seen, the rest to train on."""
    who = np.unique(horse[gait < 3])
    np.random.default_rng(1000 + seed).shuffle(who)
    held, chosen = who[:2], who[2:4]
    train = ~np.isin(horse, np.r_[held, chosen]) | (gait >= 3)
    if without:
        train &= horse != without
    valid = np.isin(horse, chosen) & (gait < 3)
    test = np.isin(horse, held) & (gait < 3)
    if without:
        test = (horse == without) & (gait >= 3)
    return np.flatnonzero(train), np.flatnonzero(valid), np.flatnonzero(test), list(held), list(chosen)


class Codes:
    """Principal patterns of the training strides, each channel in its own
    spread. `power` 1 whitens the weights, 0 leaves them raw. A gait with few
    strides counts as much as one with many."""

    def __init__(self, x, gait, count, power, share=None):
        self.shape = x.shape[1:]
        weight = np.array([(share or {}).get(g, 1) / np.sum(gait == g) for g in gait])
        weight /= weight.sum()
        flat = x.reshape(len(x), -1).astype(np.float64)
        per = x.reshape(len(x), x.shape[1], -1).astype(np.float64)
        mean = np.einsum("n,nj->j", weight, flat)
        centre = np.einsum("n,nsj->j", weight, per) / x.shape[1]
        unit = np.sqrt(np.einsum("n,nsj->j", weight, (per - centre) ** 2) / x.shape[1])
        self.unit = np.maximum(unit, 1e-3)
        unit = np.tile(self.unit, x.shape[1])
        _, s, v = np.linalg.svd(np.sqrt(weight)[:, None] * (flat - mean) / unit, full_matrices=False)
        count = min(count, int((s > 1e-6 * s[0]).sum()))
        spread = np.maximum(s[:count], 1e-9)
        scale = spread**power * spread[0] ** (1 - power)
        self.mean = mean
        self.patterns = v[:count] * scale[:, None] * unit
        self.back = v[:count] / scale[:, None] / unit
        self.kept = float((s[:count] ** 2).sum() / (s**2).sum())
        self.m = count

    def project(self, x):
        return ((x.reshape(len(x), -1) - self.mean) @ self.back.T).astype(np.float32)

    def decode(self, codes):
        return (self.mean + np.asarray(codes, np.float64) @ self.patterns).reshape(-1, *self.shape).astype(np.float32)

    def motion(self, count=16):
        """Weights to the strongest directions of change from step to step."""
        p = self.patterns.reshape(self.m, self.shape[0], -1) / self.unit
        d = np.diff(p, axis=1).reshape(self.m, -1)
        u, _, _ = np.linalg.svd(d, full_matrices=False)
        a = u[:, :count]
        rough = d.T @ a
        return (a / np.maximum(np.sqrt((rough**2).sum(0) / self.m), 1e-9) / np.sqrt(self.m) * 3).astype(np.float32)


# --- floors ------------------------------------------------------------------


def gaussian(basis, x, gait, speed, train):
    """Per gait: a mean linear in speed and a full covariance round it."""
    codes = basis.project(x[train]).astype(np.float64)
    models = {}
    for g in np.unique(gait[train]):
        rows = gait[train] == g
        a = np.c_[np.ones(rows.sum()), speed[train][rows]]
        if rows.sum() < 4:
            a = a[:, :1]
        beta = np.linalg.lstsq(a, codes[rows], rcond=None)[0]
        rest = codes[rows] - a @ beta
        cov = rest.T @ rest / max(1, rows.sum() - a.shape[1])
        value, vector = np.linalg.eigh(cov)
        models[g] = (beta, vector * np.sqrt(np.maximum(value, 0)))

    def make(index, seed):
        rng = np.random.default_rng([seed, 1])
        out = np.zeros((len(index), basis.m))
        for n, i in enumerate(index):
            beta, root = models[gait[i]]
            a = np.array([1.0, speed[i]])[: len(beta)]
            out[n] = a @ beta + root @ rng.standard_normal(root.shape[1])
        return basis.decode(out)

    return make


def harmonic(curve, order):
    """Mean plus one sine of `order` cycles per stride, fitted."""
    t = 2 * np.pi * order * np.arange(STEPS) / STEPS
    a = np.stack((np.ones(STEPS), np.cos(t), np.sin(t)), 1)
    return a @ np.linalg.lstsq(a, curve, rcond=None)[0]


def equation(x, gait, speed, train):
    """A walk as one would write it: a straight stance, a cosine swing, a sine
    lift, one sine per angle. Its numbers are fitted to the training strides."""
    models = {}
    for g in np.unique(gait[train]):
        rows = train[gait[train] == g]
        mean = x[rows, :, 0].mean(0)
        a = np.c_[np.ones(len(rows)), speed[rows]]
        if len(rows) < 4:
            a = a[:, :1]
        length = np.linalg.lstsq(a, x[rows, 0, 0, 20], rcond=None)[0]
        on = np.r_[0, np.arctan2(mean[0, 22:27:2], mean[0, 21:27:2]) / (2 * np.pi)] % 1
        models[g] = (length, on, mean)

    def make(index, seed):
        out = np.zeros((len(index), STEPS, 1, len(CHANNELS)), np.float32)
        p = np.arange(STEPS) / STEPS
        for n, i in enumerate(index):
            coef, on, mean = models[gait[i]]
            length = float(np.array([1.0, speed[i]])[: len(coef)] @ coef)
            y = mean.copy()
            y[:, 20] = length
            for leg in range(4):
                duty = mean[0, 27 + leg]
                u = (p - on[leg]) % 1
                reach = duty * length / 2
                swing = np.clip((u - duty) / (1 - duty), 0, 1)
                y[:, 4 * leg] = np.where(u < duty, reach - u * length, -reach * np.cos(np.pi * swing))
                y[:, 4 * leg + 1] = np.where(u < duty, 0, mean[:, 4 * leg + 1].max() * np.sin(np.pi * swing))
                for c in (2, 3):
                    y[:, 4 * leg + c] = harmonic(mean[:, 4 * leg + c], 1)
            for c in range(16, 20):
                y[:, c] = harmonic(mean[:, c], 2 if gait[i] < 3 else 1)
            out[n, :, 0] = y
        return out

    return make


def replay(x, gait, speed, train):
    """A recorded training stride of the same gait at about the same speed."""

    def make(index, seed):
        rng = np.random.default_rng([seed, 3])
        out = []
        for i in index:
            rows = train[gait[train] == gait[i]]
            near = rows[np.argsort(np.abs(speed[rows] - speed[i]))[:3]]
            out.append(x[rng.choice(near)])
        return np.stack(out)

    return make


# --- measures ----------------------------------------------------------------


def footfall(y):
    """Touchdown phase of each hoof and its share of the stride on the ground."""
    on = np.arctan2(y[:, 0, 0, 22:27:2], y[:, 0, 0, 21:27:2]) / (2 * np.pi) % 1
    return np.c_[np.zeros(len(y)), on], y[:, 0, 0, 27:31]


def slip(y):
    """Planted hoof: its speed back through the body over the body's speed."""
    on, duty = footfall(y)
    p = np.arange(STEPS) / STEPS
    out = []
    for n in range(len(y)):
        for leg in range(4):
            u = (p - on[n, leg]) % 1
            m = (u > 0.05 * duty[n, leg]) & (u < 0.8 * duty[n, leg])
            if m.sum() < 3:
                continue
            k = np.polyfit(u[m], y[n, m, 0, 4 * leg], 1)[0]
            out.append(-k / y[n, 0, 0, 20])
    return np.array(out)


def measures(make, index, x, unit, height, draws=24):
    """Against held-out strides: a proper score, then plain errors."""
    real = x[index]
    made = np.stack([make(index, 100 + k) for k in range(draws)])
    flat = lambda v: (v / unit).reshape(*v.shape[:-3], -1) / math.sqrt(STEPS * len(CHANNELS))
    y, g = flat(real), flat(made)
    near = np.linalg.norm(g - y[None], axis=-1).mean()
    among = np.linalg.norm(g[: draws // 2] - g[draws // 2 :], axis=-1).mean()
    mean = made.mean(0)
    on, duty = footfall(real)
    got_on, got_duty = footfall(mean)
    wrap = (got_on - on + 0.5) % 1 - 0.5
    rmse = lambda a, b: float(np.sqrt(((a - b) ** 2).mean((1, 2))).mean())
    feet = [4 * leg for leg in range(4)]
    s = slip(made[0])
    return {
        "score": float(near - 0.5 * among),
        "hoof x cm": rmse(mean[:, :, 0, feet], real[:, :, 0, feet]) * height * 100,
        "hoof y cm": rmse(mean[:, :, 0, [f + 1 for f in feet]], real[:, :, 0, [f + 1 for f in feet]]) * height * 100,
        "cannon deg": math.degrees(rmse(mean[:, :, 0, [f + 2 for f in feet]], real[:, :, 0, [f + 2 for f in feet]])),
        "body rise cm": rmse(mean[:, :, 0, [16, 17]], real[:, :, 0, [16, 17]]) * height * 100,
        "touchdown % stride": float(np.abs(wrap[:, 1:]).mean() * 100),
        "duty % stride": float(np.abs(got_duty - duty).mean() * 100),
        "length %": float(np.abs(mean[:, 0, 0, 20] / real[:, 0, 0, 20] - 1).mean() * 100),
        "variety": float(made[:, :, :, 0, :20].std(0).mean() / max(real[:, :, 0, :20].std(0).mean(), 1e-9)),
        "slip median %": float(np.median(np.abs(s - 1)) * 100),
        "slip within 10 %": float((np.abs(s - 1) < 0.1).mean() * 100),
        "backwards %": float((s < 0).mean() * 100),
    }


# --- the network -------------------------------------------------------------


def adversarial(
    args, x, group, speed, tr, cue, mu, sd, score_of, share=None, patterns=None, near=None, pool=None, motion=16
):
    """Fit patterns on the training examples and let the critic teach the network
    to weigh them. `group` says which examples count as the same kind, `speed`
    which of them are near each other (or `near` says it outright, a row of
    examples for each, and `pool` how many of them share a cue), `score_of(make)`
    how good a step is (smaller is better), `motion` how many directions of change
    the critic is shown: no more than the examples have. Returns the best step's prior,
    network and patterns."""
    from dynamics import network
    from particlegan import (
        InputNoise,
        bind_formulation_records,
        critic_g_step_mode,
        get_recipe,
        init,
        scale_learning_rates,
        serial_autograd,
    )
    from particlegan.optim.constraint_geometry import constraint_geometry_backward
    from particlegan.training import input_noise_std, output_noise_std
    from train import release_for

    seed, z_dim, particles, batch, pack = args.seed, args.z, args.particles, args.batch, args.pack
    release = release_for("unified_v20")
    override = {} if args.t1c is None else {"t1c_weight": args.t1c}
    torch.manual_seed(seed)
    basis = Codes(x[tr], group[tr], patterns or args.patterns, args.power, share)
    m = basis.m
    codes = torch.from_numpy(basis.project(x))
    scaled = torch.from_numpy(((cue - mu) / sd).astype(np.float32))
    c = cue.shape[1]
    motion = torch.from_numpy(basis.motion(motion))
    v = motion.shape[1]

    present = np.unique(group[tr])
    often = np.array([(share or {}).get(g, 1) for g in present], float)
    groups = {g: tr[group[tr] == g] for g in present}
    # who counts as having the same cue: the same kind at nearly the same speed
    if near is None:
        near = {}
        for i in tr:
            rows = groups[group[i]]
            count = max(pack, min(48, len(rows) // 8)) if pool is None else min(pool, len(rows))
            near[i] = rows[np.argsort(np.abs(speed[rows] - speed[i]), kind="stable")[:count]]

    recipe = get_recipe(
        args.recipe, z_dim=z_dim, num_particles=particles, total_steps=args.steps, batch_size=batch, **override
    )
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=seed)
    net = network(z_dim + c, m, seed, args.width)
    # for the critic only: how an example differs from the linear reading of its cue
    a = np.c_[np.ones(len(tr)), scaled[tr].numpy()]
    beta = np.linalg.lstsq(a, codes[tr].numpy(), rcond=1e-8)[0]
    rest = codes[tr].numpy() - a @ beta
    slope = torch.from_numpy(beta.astype(np.float32))
    unit_left = np.sqrt((rest**2).mean(0))
    left = torch.from_numpy((1 / np.maximum(unit_left, 0.25 * unit_left.max())).astype(np.float32))
    critic = network(c + pack * (2 * c + m + v + m) + 2 * (m + v), 1, seed + 1, args.critic)
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in opt.param_groups] for opt in (gen, disc)]
    noise = torch.Generator().manual_seed(43 + seed)
    judge = InputNoise(critic, generator=noise)
    rng = np.random.default_rng(601 + seed)

    def together(cues, y):
        anchor, own = cues[0], cues
        y = y.view(pack, -1, m)
        y = torch.cat((y, y @ motion), 2)
        center = y.mean(0)
        wide = ((y - center).square().mean(0) + 1e-6).sqrt()
        residual = (y[..., :m] - slope[0] - own @ slope[1:]) * left * args.residual
        each = torch.cat((own, 4 * (own - anchor), y, residual), 2)
        return torch.cat((anchor, each.transpose(0, 1).reshape(anchor.shape[0], -1), center, 2.5 * wide), 1)

    def batch_of():
        """Cues (pack x batch x c) of recorded examples with nearly the same cue."""
        rows = np.empty((pack, batch), np.int64)
        for k in range(batch):
            # (without shares, draw exactly as the horses-only fit does)
            kind = rng.choice(present, p=often / often.sum()) if share else rng.choice(present)
            anchor = rng.choice(groups[kind])
            pool = near[anchor]
            rows[:, k] = rng.choice(pool, pack, replace=len(pool) < pack)
        flat = torch.from_numpy(rows.reshape(-1))
        cues = scaled[flat].view(pack, batch, c).clone()
        return cues, codes[flat]

    def update(step, cues, y):
        scale_learning_rates(step, recipe, (gen, disc), rates, prior, penalty=penalty)
        judge.std = input_noise_std(recipe, step)
        sigma = output_noise_std(recipe, step)
        z, indices = prior.sample(pack * batch)
        z = (1 - BLEND) * z + BLEND * z.roll(1, 0)
        proposed = net(torch.cat((z, cues.reshape(pack * batch, c)), 1))
        if sigma:
            proposed = proposed + sigma * torch.randn(proposed.shape, generator=noise)
        real, fake = together(cues, y), together(cues, proposed)
        disc.zero_grad(set_to_none=True)
        score = loss.d_loss(judge(real), judge(fake.detach()))
        (score + penalty(judge, real, fake.detach())).backward()
        disc.step()
        with critic_g_step_mode(critic):
            gen.zero_grad(set_to_none=True)
            score = loss.g_loss(judge(fake), judge(real).detach())
            total = score + spread(prior.z[indices.unique()])
            if hasattr(gen, "set_sampled_rows"):
                gen.set_sampled_rows(prior.z, indices)
            constraint_geometry_backward(total, gen, (score,))
            gen.step()

    def maker(table, net=net):
        def make(index, s):
            g = torch.Generator().manual_seed(7919 * s + 17)
            i, j = torch.randint(len(table), (2, len(index)), generator=g)
            z = (1 - BLEND) * table[i] + BLEND * table[j]
            with torch.no_grad():
                return basis.decode(net(torch.cat((z, scaled[index]), 1)).numpy())

        return make

    # Judged and kept as a running mean of the weights where one is asked for: a
    # single step of an adversarial fit wanders round its middle.
    keep = getattr(args, "average", 0.0)
    live = [prior.z, *net.parameters()]
    mean = [p.detach().clone() for p in live] if keep else None
    middle = copy.deepcopy(net) if keep else net
    history, best, weights, selected = [], math.inf, None, 0
    every = max(100, args.steps // 40)
    for step in range(1, args.steps + 1):
        cues, y = batch_of()
        with serial_autograd():
            update(step - 1, cues, y)
        if keep:
            with torch.no_grad():
                for p, q in zip(mean, live, strict=True):
                    p.lerp_(q, 1 - min(keep, step / (step + 9)))
        if step % every and step != args.steps:
            continue
        if keep:
            with torch.no_grad():
                for p, q in zip(middle.parameters(), mean[1:], strict=True):
                    p.copy_(q)
        score = score_of(maker(mean[0] if keep else prior.z.detach(), middle), basis)
        if not math.isfinite(score):
            raise ValueError("Non-finite validation score")
        history.append([step, round(score, 5)])
        if score < best and step >= args.steps // 5:
            best, selected = score, step
            weights = [p.detach().clone() for p in (mean if keep else live)]
        if not step % (every * 5):
            print(step, round(score, 4), "best", round(best, 4), flush=True)

    with torch.no_grad():
        for p, q in zip(net.parameters(), weights[1:], strict=True):
            p.copy_(q)
    table = weights[0]
    made = dict(net=net, table=table, weights=weights, basis=basis, make=maker(table))
    made["record"] = {
        "format": "PGN6",
        "recipe": args.recipe,
        "t1c_weight": recipe.t1c_weight,
        "particlegan": release,
        "seed": seed,
        "count": particles,
        "z_dim": z_dim,
        "hidden": args.width,
        "critic_hidden": args.critic,
        "condition_dim": c,
        "out_dim": m,
        "pack": pack,
        "power": args.power,
        "blend": BLEND,
        "patterns_kept": round(basis.kept, 5),
        "steps": args.steps,
        "batch": batch,
        "selected": selected,
        "block": list(x.shape[1:]),
        "torch": torch.__version__,
        "numpy": np.__version__,
        "history": history,
    }
    return made


def export(out_dir, name, made, meta, cue, mu, sd):
    """The weights as PGN6, the cue's normalization folded into the first layer."""
    z_dim = made["record"]["z_dim"]
    out = [w.clone().double() for w in made["weights"]]
    out[1][:, z_dim:] /= torch.from_numpy(sd)
    out[2] -= out[1][:, z_dim:] @ torch.from_numpy(mu)
    data = packed([w.float().numpy() for w in out], made["basis"], 1.0, 16)
    probe = cue.astype(np.float32)
    with torch.no_grad():
        unit = torch.from_numpy(((probe - mu) / sd).astype(np.float32))
        expected = made["net"](torch.cat((made["table"][3], unit))[None])[0].numpy()
    meta = {
        "name": name,
        **made["record"],
        **meta,
        "reference": {"row": 3, "cue": probe.tolist(), "codes": expected.tolist()},
        "sha256": hashlib.sha256(data).hexdigest(),
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / (name + ".pgn")).write_bytes(data)
    (out_dir / (name + ".json")).write_text(json.dumps(meta, indent=1) + "\n")
    return meta


def options(description, **defaults):
    p = argparse.ArgumentParser(description=description)
    p.add_argument("data", type=Path)
    p.add_argument("out", type=Path)
    p.add_argument("--split", type=int, default=0)
    p.add_argument("--without", default="")
    p.add_argument("--seed", type=int, default=0)
    base = dict(steps=6000, width=128, z=16, particles=1024, batch=64, pack=4, critic=256, patterns=32, power=0.2)
    for key, value in {**base, **defaults}.items():
        p.add_argument("--" + key, type=type(value), default=value)
    p.add_argument("--recipe", default="unified_v20")
    # the recipe's extra term draws every individual to the mean on paired cues
    p.add_argument("--t1c", type=float, default=0.0)
    p.add_argument("--residual", type=float, default=1.0)
    return p.parse_args()


def train(args):
    x, gait, speed, horse = load(args.data)
    tr, va, te, held, chosen = split(gait, horse, args.split, args.without)
    mu = np.r_[np.zeros(len(GAITS)), speed[tr].mean()]
    sd = np.r_[np.ones(len(GAITS)), speed[tr].std()]
    cue = np.c_[np.eye(len(GAITS))[gait], speed]
    rare = tr[gait[tr] >= 3]
    # what the measures and the simple floors see: horses, their channels, their patterns
    horses = x, gait, speed, tr
    old = Codes(x[tr], gait[tr], args.patterns, args.power)
    group, share, patterns, animals = gait, None, None, None
    if (args.data / "animals.npz").exists() and not args.without:
        ax, agait, aspeed, z, kinds, kind, record = load_animals(args.data)
        nh, na, c = len(x), len(ax), len(kinds)
        x = np.concatenate((np.pad(x, ((0, 0), (0, 0), (0, 0), (0, 2))), ax))
        rows = np.arange(nh, nh + na)
        which = np.array([kinds.index(k) for k in kind])
        cue = np.c_[np.eye(len(GAITS))[gait], np.zeros((nh, c)), speed]
        cue = np.concatenate((cue, np.c_[np.eye(len(GAITS))[agait], np.eye(c)[which], aspeed]))
        mu = np.r_[mu[:-1], np.zeros(c), mu[-1]]
        sd = np.r_[sd[:-1], np.ones(c), sd[-1]]
        group = np.r_[gait, len(GAITS) * (1 + which) + agait]
        share = {g: args.share for g in np.unique(group[rows])}
        gait, speed = np.r_[gait, agait], np.r_[speed, aspeed]
        tr = np.r_[tr, rows]
        patterns = args.patterns + 8
        animals = dict(rows=rows, z=z, kinds=kinds, record=record)
    width = len(CHANNELS)

    def plain(make):
        return lambda index, seed: make(index, seed)[..., :width]

    def score_of(make, basis):
        """Held-out-style score on the validation horses; for the gaits with no
        horse to spare, how close it comes to their recorded strides, and the
        same for the plate animals."""
        make, seen = plain(make), x[..., :width]
        got = measures(make, va[:: max(1, len(va) // 300)], seen, old.unit, 1.36, 12)["score"]
        if len(rare):
            got += 0.5 * measures(make, rare, seen, old.unit, 1.55, 12)["score"]
        if animals:
            got += 0.1 * measures(make, animals["rows"], seen, old.unit, 1.0, 12)["score"]
        return got

    made = adversarial(args, x, group, speed, tr, cue, mu, sd, score_of, share, patterns)
    basis = made["basis"]
    full = x
    x, gait, speed, tr = horses
    x = x[..., :width]
    present = np.unique(gait[tr])
    makers = {
        "network": plain(made["make"]),
        "gaussian": gaussian(old, x, gait, speed, tr),
        "equation": equation(x, gait, speed, tr),
        "replay": replay(x, gait, speed, tr),
    }
    report = {"held out": {}, "validation": {}, "canter and gallop fit": {}}
    for key, make in makers.items():
        height = 1.55 if args.without else 1.36
        report["held out"][key] = measures(make, te, x, old.unit, height)
        if len(va):
            report["validation"][key] = measures(make, va, x, old.unit, 1.36)
        if len(rare):
            report["canter and gallop fit"][key] = measures(make, rare, x, old.unit, 1.55)
        for g in np.unique(gait[te]):
            rows = te[gait[te] == g]
            report["held out"][key][GAITS[g] + " score"] = measures(make, rows, x, old.unit, height)["score"]
    if animals:
        # one stride each: how well it is remembered, not how well it generalises
        z, rows = animals["z"], animals["rows"]
        kind = [str(a) for a in z["animal"]]
        reach = np.ones(len(full), np.float32)
        reach[rows] = [animals["record"][a]["reach"] for a in kind]

        def whole(y, index):  # lengths as walked, not as painted
            y = y[..., :width].copy()
            y[..., 20] *= reach[index][:, None, None]
            return y

        def make(index, seed):
            return whole(made["make"](index, seed), index)

        walked = whole(full, np.arange(len(full)))
        report["animals fit"] = {}
        for k, i in enumerate(rows):
            height = float(z["height"][k])
            got = measures(make, rows[k : k + 1], walked, old.unit, height)
            del got["variety"]  # of one stride there is none to compare with
            drawn = np.stack([made["make"](rows[k : k + 1], 100 + d)[0, :, 0] for d in range(24)])
            feet = [4 * leg + c for leg in range(4) for c in (0, 1)]
            off = np.sqrt(((drawn[:, :, feet] - full[i, :, 0][:, feet]) ** 2).mean((1, 2)))
            best = drawn[off.argmin()]
            got["closest draw paw cm"] = float(off.min()) * height * 100
            got["closest draw head cm"] = float(np.abs(best[:, width:] - full[i, :, 0, width:]).mean()) * height * 100
            report["animals fit"][f"{kind[k]} {z['gait'][k]} {z['plate'][k]}"] = got
    s = slip(x[te])
    report["recording slip"] = {
        "slip median %": float(np.median(np.abs(s - 1)) * 100),
        "slip within 10 %": float((np.abs(s - 1) < 0.1).mean() * 100),
    }

    speeds = {}
    for g in present:
        rows = tr[gait[tr] == g]
        speeds[GAITS[g]] = [round(float(q), 3) for q in np.quantile(speed[rows], [0.02, 0.5, 0.98])]
    plates = np.load(args.data / "plates.npz")
    meta = {
        "split": args.split,
        "without": args.without,
        "channels": CHANNELS + (["head x", "head y"] if animals else []),
        "cues": [*GAITS, *(animals["kinds"] if animals else []), "speed v/sqrt(g*withers height)"],
        "gaits": list(GAITS),
        "speeds": speeds,
        "strides": {GAITS[g]: int((gait[tr] == g).sum()) for g in present},
        "horses": {"held out": held, "validation": chosen, "train": sorted(set(horse[tr]))},
        "bones": {
            side: dict(
                zip(("cannon", "pastern", "flat"), (round(float(q), 3) for q in np.median(plates["bones"][:, k], 0)))
            )
            for k, side in enumerate(("hind", "fore"))
        },
        "sources": SOURCES,
        "holdout": report,
    }
    if animals:
        meta["animals"] = animals["record"]
        meta["kinds"] = animals["kinds"]
        meta["standins"] = STANDINS
        meta["sources"] = SOURCES + [ANIMAL_SOURCE]
    meta = export(args.out, "gait", made, meta, cue[tr[0]], mu, sd)
    brief(meta)


def brief(meta):
    print("split", meta["split"], "without", meta["without"], "selected", meta["selected"], "kept", meta["patterns_kept"])
    print("best validation", min(s for _, s in meta["history"]))
    for part, rows in meta["holdout"].items():
        if part == "recording slip":
            print(part, {k: round(v, 1) for k, v in rows.items()})
            continue
        print(part)
        for key, row in rows.items():
            print("  %-9s" % key, " ".join("%s=%.3g" % (k.replace(" ", "_"), v) for k, v in row.items()))


if __name__ == "__main__":
    # share: what a plate animal's stride counts, of a horse gait, in patterns and batches
    args = options(__doc__, patterns=24, power=0.5, share=0.2)
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    train(args)

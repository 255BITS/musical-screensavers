"""Conditional ParticleGANs over recorded jumps, exported as PGN6.

    python -I training/contact/jumps_train.py --name land --data jumps.npz --pg PARTICLEGAN --out DIR

Trimmed from training/real.py of branch real-crystals: unified_v20, the critic
judging several draws for nearly one cue at once, only adversarial training
moving weights. Split by whole person 60/20/20. --sweep stops after the
validation score and never touches the held-out people.
"""

import argparse
import copy
import hashlib
import json
import math
import sys
from pathlib import Path

import numpy as np

# -I leaves this folder off the path.
sys.path.insert(0, str(Path(__file__).resolve().parent))

import torch
from torch import nn

import jumps
from jumps import load
from patterns import packed

# How the show reads a performer: between two rows of the prior.
BLEND = 0.16
RELEASES = {"38d2e8023659e9bacab27b27c7821b2e8fa32ff14bd0f5238f2f878ebd09ecc1": "0.19.0"}
KEYS = ("steps", "width", "z", "particles", "batch", "pack", "power", "critic", "residual", "patterns", "near")
# Chosen on the validation people of split 0, from the settings listed in sweep.txt.
SETTINGS = {
    "land": (6000, 96, 8, 2048, 64, 4, 0.2, 64, 1, 24, 8),
    "launch": (6000, 96, 8, 512, 64, 4, 0.2, 128, 1, 16, 32),
}
SCATTERS = (0.0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4)


def released():
    """Identify the imported ParticleGAN code."""
    import particlegan

    root = Path(particlegan.__file__).parent
    digest = hashlib.sha256()
    for path in sorted(root.rglob("*.py")):
        digest.update(path.read_bytes().replace(b"\r\n", b"\n"))
    if digest.hexdigest() not in RELEASES:
        raise RuntimeError(f"Use a pinned ParticleGAN distribution (checked {root})")
    return RELEASES[digest.hexdigest()]


def split(person, seed):
    """Whole people: 60 % to train on, 20 % to choose by, 20 % never seen."""
    who = np.unique(person)
    np.random.default_rng(1000 + seed).shuffle(who)
    a, b = int(round(0.6 * len(who))), int(round(0.8 * len(who)))
    return [np.flatnonzero(np.isin(person, part)) for part in (who[:a], who[a:b], who[b:])]


def network(ni, no, seed, width):
    from particlegan import init

    return init.deterministic_orthogonal_(
        nn.Sequential(
            nn.Linear(ni, width), nn.LeakyReLU(0.2), nn.Linear(width, width), nn.LeakyReLU(0.2), nn.Linear(width, no)
        ),
        seed=seed,
    )


class Codes:
    """Principal patterns of the training paths, each channel in its own spread.

    `power` 1 whitens the weights, 0 leaves them raw; in between, broad shapes
    lead and the critic still sees the fine ones.
    """

    def __init__(self, x, count, power):
        self.shape = x.shape[1:]
        self.unit = np.maximum(x.reshape(-1, x.shape[-1]).std(0), 1e-6).astype(np.float64)
        flat = (x / self.unit).reshape(len(x), -1).astype(np.float64)
        mean = flat.mean(0)
        _, s, v = np.linalg.svd(flat - mean, full_matrices=False)
        count = min(count, int((s > 1e-6 * s[0]).sum()))
        spread = np.maximum(s[:count] / np.sqrt(len(flat)), 1e-9)
        scale = spread**power * spread[0] ** (1 - power)
        unit = np.tile(self.unit, x.shape[1] * x.shape[2])
        self.mean = mean * unit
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
        if self.shape[0] < 2:
            return np.zeros((self.m, 0), np.float32)
        p = self.patterns.reshape(self.m, *self.shape) / self.unit
        d = np.diff(p, axis=1).reshape(self.m, -1)
        u, s, _ = np.linalg.svd(d, full_matrices=False)
        a = u[:, :count]
        rough = d.T @ a
        return (a / np.maximum(np.sqrt((rough**2).sum(0) / self.m), 1e-9) / np.sqrt(self.m) * 3).astype(np.float32)


# --- distances ---


class Ruler:
    """Paths and their velocities in the spread of the training people."""

    def __init__(self, x):
        self.unit = np.maximum(x.reshape(-1, x.shape[-1]).std(0), 1e-6)
        self.rate = None
        if x.shape[1] > 1:
            self.rate = np.maximum(np.diff(x, axis=1).reshape(-1, x.shape[-1]).std(0), 1e-6)
        rng = np.random.default_rng(5)
        self.slices = {}
        for key, v in self(x[:1]).items():
            d = rng.standard_normal((v.shape[1], 128))
            self.slices[key] = (d / np.linalg.norm(d, axis=0)).astype(np.float32)

    def __call__(self, x):
        flat = lambda v: (v.reshape(len(v), -1) / math.sqrt(v[0].size)).astype(np.float32)
        out = {"path": flat(x / self.unit)}
        if self.rate is not None:
            out["velocity"] = flat(np.diff(x, axis=1) / self.rate)
        return out


def pairwise(a, b):
    a, b = torch.from_numpy(a), torch.from_numpy(b)
    return torch.cdist(a, b, compute_mode="use_mm_for_euclid_dist").numpy()


def energy(a, b):
    """Energy distance of two clouds, without the self pairs."""
    n, m = len(a), len(b)
    aa, bb = pairwise(a, a), pairwise(b, b)
    return float(2 * pairwise(a, b).mean() - aa.sum() / (n * (n - 1)) - bb.sum() / (m * (m - 1)))


def sliced(a, b, directions):
    """Sliced W1 between two clouds of any sizes, from their quantiles."""
    at = np.linspace(0, 1, 201)
    p = np.quantile(a @ directions, at, axis=0)
    q = np.quantile(b @ directions, at, axis=0)
    return float(np.abs(p - q).mean())


def energy_score(ruler, draws, real):
    """Proper score of draws (k x n paths) for n measured paths: distance to
    the measured one, less half the distance among the draws."""
    k = len(draws)
    seen = ruler(real)
    made = [ruler(d) for d in draws]
    total = 0.0
    for key, y in seen.items():
        v = np.stack([d[key] for d in made])
        near = np.linalg.norm(v - y[None], axis=2).mean()
        among = np.linalg.norm(v[: k // 2] - v[k // 2 : 2 * (k // 2)], axis=2).mean()
        total += near - 0.5 * among
    return float(total / len(seen))


def halves(ruler, x, person, makers, rounds=60):
    """One half of the held-out people is the measure; the other half, and each
    maker given the other half's cues, are held against it. Same sizes all."""
    who = np.unique(person)
    rng = np.random.default_rng(11)
    sums = {}
    for r in range(rounds):
        order = rng.permutation(who)
        a = np.flatnonzero(np.isin(person, order[: len(who) // 2]))
        b = np.flatnonzero(np.isin(person, order[len(who) // 2 :]))
        ref = ruler(x[a])
        for name, make in (("people", None), *makers.items()):
            y = x[b] if make is None else make(b, r)
            got = ruler(y)
            row = sums.setdefault(name, {})
            for key in ref:
                row["w1 " + key] = row.get("w1 " + key, 0) + sliced(got[key], ref[key], ruler.slices[key]) / rounds
                row["energy " + key] = row.get("energy " + key, 0) + energy(got[key], ref[key]) / rounds
    return sums


def nearest(ruler, y, train):
    a, b = ruler(y)["path"], ruler(train)["path"]
    return np.concatenate([pairwise(a[i : i + 500], b).min(1) for i in range(0, len(a), 500)])


class Gaussian:
    """Weights of the same patterns: a mean from the cue, a full covariance
    round it, and (scaled) a spread that also follows the cue."""

    def __init__(self, codes, cue, mu, sd, squared, scaled):
        self.mu, self.sd, self.squared, self.scaled = mu, sd, squared, scaled
        a = self.features(cue)
        self.beta = np.linalg.lstsq(a, codes, rcond=1e-8)[0]
        rest = codes - a @ self.beta
        self.gamma = None
        if scaled:
            size = np.log(np.sqrt((rest**2).mean(1)) + 1e-6)
            self.gamma = np.linalg.lstsq(a, size, rcond=1e-8)[0]
            rest = rest / np.exp(a @ self.gamma)[:, None]
        cov = np.cov(rest, rowvar=False).reshape(codes.shape[1], codes.shape[1])
        value, vector = np.linalg.eigh(cov)
        self.root = vector * np.sqrt(np.maximum(value, 0))

    def features(self, cue):
        c = (cue - self.mu) / self.sd
        parts = [np.ones((len(c), 1)), c]
        if self.squared:
            parts += [c[:, i : i + 1] * c[:, j : j + 1] for i in range(c.shape[1]) for j in range(i, c.shape[1])]
        return np.concatenate(parts, 1)

    def sample(self, cue, rng):
        a = self.features(cue)
        noise = rng.standard_normal((len(cue), len(self.root))) @ self.root.T
        if self.scaled:
            noise *= np.exp(a @ self.gamma)[:, None]
        return a @ self.beta + noise


def draws_of(net, prior, cue, seed):
    """The show's way: a performer is a row of the prior leaning to another."""
    g = torch.Generator().manual_seed(seed)
    i, j = torch.randint(len(prior), (2, len(cue)), generator=g)
    z = (1 - BLEND) * prior[i] + BLEND * prior[j]
    with torch.no_grad():
        return net(torch.cat((z, cue), 1)).numpy()


def follows(task, make, cue, index, draws=24):
    """Does the asked cue show in the block? Correlation and error of each
    reading against the asked cue and against another jump's cue."""
    got = np.stack([jumps.measure(task, make(index, 300 + k)) for k in range(draws)])
    asked = cue[index, 0].astype(np.float64)
    other = np.random.default_rng(3).permutation(len(index))
    out = {}
    for c, name in enumerate(jumps.READS[task.name]):
        g = got[:, :, c]
        r = lambda to: float(np.mean([np.corrcoef(row, to)[0, 1] for row in g]))
        out[name] = {
            "r": r(asked),
            "r shuffled": float(np.mean([r(asked[np.random.default_rng([4, i]).permutation(len(index))]) for i in range(20)])),
            "slope": float(np.mean([np.polyfit(asked, row, 1)[0] for row in g])),
            "mean reading": float(g.mean()),
        }
    return out


def train(args):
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

    name, seed = args.name, args.seed
    steps, width, z_dim, particles, batch, pack, power, critic_width, residual, patterns, near_count = (
        getattr(args, k) if getattr(args, k) is not None else v for k, v in zip(KEYS, SETTINGS[name])
    )
    task = load(name, args.data)
    release = released()
    torch.manual_seed(seed)
    parts = split(task.person, args.split)
    tr, va, te = parts
    x, cue, person = task.x, task.cue.astype(np.float64), task.person
    basis = Codes(x[tr], patterns, power)
    ruler = Ruler(x[tr])
    m, c = basis.m, cue.shape[1]
    mu = cue[tr].mean(0)
    sd = np.maximum(cue[tr].std(0), 1e-6)
    low, high = np.percentile(cue[tr], [1, 99], axis=0) if c else (mu, mu)
    scaled = torch.from_numpy(((cue - mu) / sd).astype(np.float32))
    codes = torch.from_numpy(basis.project(x))
    motion = torch.from_numpy(basis.motion())
    v = motion.shape[1]

    # Who counts as having the same cue: the nearest training examples.
    near = None
    if c:
        s = scaled[tr].numpy()
        count = near_count
        dist = np.concatenate([pairwise(s[i : i + 1000], s) for i in range(0, len(s), 1000)])
        near = torch.from_numpy(np.argsort(dist + 1e-6 * np.random.default_rng(seed).random(dist.shape), 1)[:, :count].copy())
    at = torch.from_numpy(tr)

    recipe = get_recipe("unified_v20", z_dim=z_dim, num_particles=particles, total_steps=steps, batch_size=batch)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=seed)
    z0 = prior.z.detach().clone()
    net = network(z_dim + c, m, seed, width)
    # For the critic only: how a path differs from the linear reading of its
    # cue, fitted on the training people, in units of what is left over.
    slope = left = None
    if residual and c:
        a = np.c_[np.ones(len(tr)), scaled[tr].numpy()]
        beta = np.linalg.lstsq(a, codes[tr].numpy(), rcond=1e-8)[0]
        rest = codes[tr].numpy() - a @ beta
        slope = torch.from_numpy(beta.astype(np.float32))
        unit = np.sqrt((rest**2).mean(0))
        left = torch.from_numpy((1 / np.maximum(unit, 0.25 * unit.max())).astype(np.float32))
    extra = m if slope is not None else 0
    critic = network(c + pack * (2 * c + m + v + extra) + 2 * (m + v), 1, seed + 1, critic_width)
    loss = recipe.make_loss()
    import copy

    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in opt.param_groups] for opt in (gen, disc)]
    noise = torch.Generator().manual_seed(43 + seed)
    judge = InputNoise(critic, generator=noise)
    rng = torch.Generator().manual_seed(601 + seed)

    def together(cues, y):
        """The draws for one cue side by side, and what they have in common.

        A measured path comes with its own cue, near the one of its pack; the
        network is asked for exactly those cues, so the critic cannot tell the
        two apart by them, only by the paths."""
        anchor, own = cues[0], cues
        y = y.view(pack, -1, m)
        if v:
            y = torch.cat((y, y @ motion), 2)
        center = y.mean(0)
        wide = ((y - center).square().mean(0) + 1e-6).sqrt()
        parts = (own, 4 * (own - anchor), y)
        if slope is not None:
            parts += ((y[..., :m] - slope[0] - own @ slope[1:]) * left,)
        each = torch.cat(parts, 2)
        return torch.cat((anchor, each.transpose(0, 1).reshape(anchor.shape[0], -1), center, 2.5 * wide), 1)

    def batch_of():
        """Cues (pack x batch x c) of measured paths with nearly the same cue."""
        anchor = torch.randint(len(tr), (batch,), generator=rng)
        if near is None:
            rows = torch.randint(len(tr), (pack, batch), generator=rng)
        else:
            order = torch.rand(batch, near.shape[1], generator=rng).argsort(1)[:, :pack]
            rows = near[anchor].gather(1, order).T
        flat = at[rows.reshape(-1)]
        cues = scaled[flat].view(pack, batch, c)
        if args.jitter:
            cues = cues + args.jitter * torch.randn(cues.shape, generator=rng)
        return cues, codes[flat]

    def update(step, cues, y):
        scale_learning_rates(step, recipe, (gen, disc), rates, prior, penalty=penalty)
        judge.std = input_noise_std(recipe, step)
        sigma = output_noise_std(recipe, step)
        z, indices = prior.sample(pack * batch)
        # Performers as the show makes them: each leans to another row.
        z = (1 - args.blend) * z + args.blend * z.roll(1, 0)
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


    pick = np.random.default_rng(1)
    valid = va

    def score_of(make, index):
        """Smaller is better: proper score, and the two clouds apart."""
        draws = np.stack([make(index, 100 + k) for k in range(12)])
        ref = ruler(x[index])
        cloud = np.mean(
            [
                4 * sliced(got[k], ref[k], ruler.slices[k]) + 2 * max(energy(got[k], ref[k]), 0)
                for got in map(ruler, draws[:4])
                for k in ref
            ]
        )
        return energy_score(ruler, draws, x[index]) + float(cloud)

    def network_maker(table):
        return lambda index, s: basis.decode(draws_of(net, table, scaled[index], 7919 * s + 17))

    history, best, weights, selected = [], math.inf, None, 0
    every = max(100, steps // 40)
    for step in range(1, steps + 1):
        cues, y = batch_of()
        with serial_autograd():
            update(step - 1, cues, y)
        if step % every and step != steps:
            continue
        score = score_of(network_maker(prior.z.detach()), valid)
        if not math.isfinite(score):
            raise ValueError("Non-finite validation score")
        history.append([step, round(score, 6)])
        if score < best and step >= steps // 5:
            best, selected = score, step
            weights = [p.detach().clone() for p in (prior.z, *net.parameters())]
        if not step % (every * 5) or step == steps:
            print(name, step, round(score, 5), "best", round(best, 5), flush=True)

    with torch.no_grad():
        for p, q in zip(net.parameters(), weights[1:], strict=True):
            p.copy_(q)
    table = weights[0]

    # The floors, each at its best on the validation people.
    raw = codes.numpy().astype(np.float64)
    know = jumps.fit(task, tr)
    lawful = {}
    for scatter in SCATTERS:
        make = lambda index, s, a=scatter: jumps.equation(task, cue[index], np.random.default_rng([s, 2]), know, a)
        lawful[scatter] = (score_of(make, valid), make)
    scatter = min(lawful, key=lambda k: lawful[k][0])
    floors = {}
    for squared in (False, True):
        for wide in (False, True):
            g = Gaussian(raw[tr], cue[tr], mu, sd, squared, wide)
            make = lambda index, s, g=g: basis.decode(g.sample(cue[index], np.random.default_rng([s, 1])))
            floors[squared, wide] = (score_of(make, valid), make)
    choice = min(floors, key=lambda k: floors[k][0])
    makers = {"network": network_maker(table), "gaussian": floors[choice][1], "equation": lawful[scatter][1]}

    z_all = scaled.numpy()
    closest = tr[np.argsort(pairwise(z_all, z_all[tr]), 1)[:, :3]]

    def replay(index, seed):
        r = np.random.default_rng([seed, 3])
        return x[closest[index, r.integers(closest.shape[1], size=len(index))]]

    makers["replay"] = replay
    print(
        "validation",
        name,
        " ".join(f"{k} {score_of(m, valid):.4f}" for k, m in makers.items()),
        "follows",
        {k: round(v["r"], 3) for k, v in follows(task, makers["network"], cue, valid).items()},
        "selected",
        selected,
        flush=True,
    )
    if args.sweep:
        return

    # The held-out people, read once.
    test = te
    apart = halves(ruler, x[test], person[test], {k: (lambda b, r, f=f: f(test[b], r)) for k, f in makers.items()})
    report = {}
    held = nearest(ruler, x[test], x[tr])
    tight = np.quantile(held, 0.05)
    other = np.random.default_rng(3).permutation(test)
    for key, make in makers.items():
        draws = np.stack([make(test, 200 + k) for k in range(24)])
        row = apart[key]
        row["score"] = energy_score(ruler, draws, x[test])
        # The same draws asked for another jump's cue.
        wrong = np.stack([make(other, 200 + k) for k in range(24)])
        row["score shuffled"] = energy_score(ruler, wrong, x[test])
        row["follows"] = follows(task, make, cue, test)
        d = nearest(ruler, draws[0], x[tr])
        row["nearest"] = float(np.median(d))
        row["copies"] = float((d < tight).mean())
        row["toes below floor"] = float((draws[..., 3] < -0.01).mean())
        report[key] = row
    report["people"] = apart["people"]
    report["people"]["nearest"] = float(np.median(held))
    report["people"]["copies"] = float((held < tight).mean())
    report["people"]["toes below floor"] = float((x[test][..., 3] < -0.01).mean())
    got = jumps.measure(task, x[test])
    report["people"]["follows"] = {
        n: {
            "r": float(np.corrcoef(got[:, i], cue[test, 0])[0, 1]),
            "slope": float(np.polyfit(cue[test, 0], got[:, i], 1)[0]),
            "mean reading": float(got[:, i].mean()),
        }
        for i, n in enumerate(jumps.READS[name])
    }

    # Export: the cue's normalisation goes into the first layer, so that the
    # player hands in the dimensionless cue itself.
    out_weights = [w.clone().double() for w in weights]
    out_weights[1][:, z_dim:] /= torch.from_numpy(sd)
    out_weights[2] -= out_weights[1][:, z_dim:] @ torch.from_numpy(mu)
    out_weights = [w.float().numpy() for w in out_weights]
    data = packed(out_weights, basis, 1.0, 16)
    probe = (mu + 0.5 * sd).astype(np.float32)
    with torch.no_grad():
        unit = torch.from_numpy(((probe - mu) / sd).astype(np.float32))
        expected = net(torch.cat((table[3], unit))[None])[0].numpy()
    low, high = np.percentile(cue[tr], [1, 99], axis=0)
    low_all, high_all = np.percentile(cue, [1, 99], axis=0)
    unit_s = math.sqrt(task.size / jumps.G)
    meta = {
        "name": "contact-" + name,
        "format": "PGN6",
        "recipe": "unified_v20",
        "particlegan": release,
        "commit": args.commit,
        "seed": seed,
        "split": args.split,
        "settings": dict(zip(KEYS, (steps, width, z_dim, particles, batch, pack, power, critic_width, residual, patterns, near_count))),
        "count": particles,
        "z_dim": z_dim,
        "hidden": width,
        "condition_dim": c,
        "out_dim": m,
        "blend": args.blend,
        "near": near.shape[1],
        "patterns_kept": round(basis.kept, 5),
        "selected": selected,
        "block": list(x.shape[1:]),
        "channels": jumps.CHANNELS,
        "cues": jumps.CUES[name],
        "cue_mean": mu.tolist(),
        "cue_range": [low_all.tolist(), high_all.tolist()],
        "cue_range_of": "1..99 % of all recorded jumps",
        "cue_range_training_part": [low.tolist(), high.tolist()],
        "cue_quantiles": np.quantile(cue[tr], [0.05, 0.25, 0.5, 0.75, 0.95], axis=0).tolist(),
        "axis": {
            "unit": "s",
            "first": float(task.times[0]),
            "step": float(task.times[1] - task.times[0]),
            "zero": "toes meet the floor" if name == "land" else "toes leave the floor",
        },
        "seconds": float(task.times[-1] - task.times[0]),
        "size_m": task.size,
        "size": "standing height of the head marker",
        "time_unit_s": unit_s,
        "duration_in_time_units": float(task.times[-1] - task.times[0]) / unit_s,
        "first_step_mean": x[:, 0, 0].mean(0).tolist(),
        "last_step_mean": x[:, -1, 0].mean(0).tolist(),
        "held_share": task.held,
        "speed_checks": task.speeds,
        "sources": [jumps.SOURCE],
        "notes": jumps.NOTES[name],
        "torch": torch.__version__,
        "numpy": np.__version__,
        "people": {
            k: {"people": int(len(np.unique(person[i]))), "examples": int(len(i))}
            for k, i in zip(("train", "validation", "held out"), parts)
        },
        "gaussian": {"squared": bool(choice[0]), "scaled": bool(choice[1])},
        "equation": {"scatter": scatter, "constants": [k.tolist() for k in know["constants"]]},
        "gan_prior_shift": (table - z0).abs().mean().item(),
        "holdout": report,
        "validation": history,
        "multiplies": width * (z_dim + c) + width * width + m * width,
        "reference": {"row": 3, "cue": probe.tolist(), "codes": expected.tolist()},
        "sha256": hashlib.sha256(data).hexdigest(),
    }
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / (name + ".pgn")).write_bytes(data)
    (args.out / (name + ".json")).write_text(json.dumps(meta, indent=1) + "\n")
    np.savez_compressed(
        args.out / (name + "-plot.npz"),
        held=x[test][:, :, 0],
        cue=cue[test, 0],
        times=task.times,
        **{k: f(test, 900)[:, :, 0] for k, f in makers.items()},
    )
    for key in ("people", "network", "gaussian", "equation", "replay"):
        row = report[key]
        print(f"  {key:9s}", " ".join(f"{k} {row[k]:.4f}" for k in row if k.startswith(("w1", "energy", "score"))),
              f"copies {row['copies']:.3f} below {row['toes below floor']:.3f}")
        print("            follows", {k: (round(v["r"], 3), round(v["slope"], 3)) for k, v in row["follows"].items()})


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--name", required=True, choices=SETTINGS)
    p.add_argument("--data", type=Path, required=True)
    p.add_argument("--pg", type=Path, required=True, help="ParticleGAN source")
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--split", type=int, default=0)
    p.add_argument("--commit", default="")
    p.add_argument("--sweep", action="store_true")
    for key in ("steps", "width", "z", "particles", "batch", "pack", "critic", "near", "patterns"):
        p.add_argument("--" + key, type=int)
    p.add_argument("--power", type=float)
    p.add_argument("--blend", type=float, default=BLEND, help="share of a second row in training, as in the show")
    p.add_argument("--residual", type=int, help="critic also sees the block less its linear reading")
    p.add_argument("--jitter", type=float, default=0.0, help="noise on the standardised cue in training")
    args = p.parse_args()
    sys.path.insert(0, str(args.pg.expanduser().resolve()))
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    train(args)

"""The network for giving way: a conditional ParticleGAN over recorded departures.

    python -I training/contact/avoid.py --data PREP --pg PARTICLEGAN --out DIR [--split 0]

PREP holds what avoid_data.py wrote. A cue is what one of two sees of the other,
[dx, dz, dvx, dvz], one second before their straight ways would be nearest; an
example is its [along, across] departure from its straight way over two seconds.
The harness is training/real.py of branch real-crystals, cut down: the network
paints weights of patterns measured on the training recordings, the critic
judges several draws for near cues at once, and only adversarial training moves
weights. Whole experiments (flocks) are split 60/20/20. --sweep stops before the
held-out ones are read.
"""

import argparse
import copy
import hashlib
import json
import math
import struct
import sys
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import torch

G = 9.81
BLEND = 0.16  # how the show reads a performer: between two rows of the prior
STEPS, SECONDS = 48, 2.0
MID = 24  # the step one second on, when the straight ways would be nearest
NAMES = ("contact", "avoid")
SOURCES = {
    "pedestrian": {
        "name": "Liu, pedestrian trajectories in an interweaving flow experiment (9 runs, 40 people)",
        "url": "https://zenodo.org/records/6374768",
        "licence": "CC0 1.0 (record read through the public Zenodo API, 2026-12-23)",
    },
    "jackdaw": {
        "name": "Ling and others, 3D tracks of jackdaw flocks",
        "url": "https://zenodo.org/records/5007024",
        "licence": "CC0 1.0 (record read through the public Zenodo API, 2026-12-23)",
    },
}


def straight(cue, size):
    """Where the other would be, seen from here, one second on: [along, across]."""
    return cue[:, :2] + cue[:, 2:] * math.sqrt(G * size) / size


def split(group, seed):
    who = np.unique(group)
    np.random.default_rng(1000 + seed).shuffle(who)
    a, b = int(round(0.6 * len(who))), int(round(0.8 * len(who)))
    return [np.flatnonzero(np.isin(group, part)) for part in (who[:a], who[a:b], who[b:])]


class Codes:
    """Principal patterns of the training paths, each channel in its own spread."""

    def __init__(self, x, count, power):
        self.shape = x.shape[1:]
        unit = np.maximum(x.reshape(-1, x.shape[-1]).std(0), 1e-6).astype(np.float64)
        flat = (x / unit).reshape(len(x), -1).astype(np.float64)
        mean = flat.mean(0)
        _, s, v = np.linalg.svd(flat - mean, full_matrices=False)
        count = min(count, int((s > 1e-6 * s[0]).sum()))
        spread = np.maximum(s[:count] / np.sqrt(len(flat)), 1e-9)
        scale = spread**power * spread[0] ** (1 - power)
        self.unit = unit
        tiled = np.tile(unit, x.shape[1] * x.shape[2])
        self.mean = mean * tiled
        self.patterns = v[:count] * scale[:, None] * tiled
        self.back = v[:count] / scale[:, None] / tiled
        self.kept = float((s[:count] ** 2).sum() / (s**2).sum())
        self.m = count

    def project(self, x):
        return ((x.reshape(len(x), -1) - self.mean) @ self.back.T).astype(np.float32)

    def decode(self, codes):
        return (self.mean + np.asarray(codes, np.float64) @ self.patterns).reshape(-1, *self.shape).astype(np.float32)

    def motion(self, count=16):
        """Weights to the strongest directions of change from step to step."""
        p = self.patterns.reshape(self.m, *self.shape) / self.unit
        d = np.diff(p, axis=1).reshape(self.m, -1)
        u, _, _ = np.linalg.svd(d, full_matrices=False)
        a = u[:, :count]
        rough = d.T @ a
        return (a / np.maximum(np.sqrt((rough**2).sum(0) / self.m), 1e-9) / np.sqrt(self.m) * 3).astype(np.float32)


# --- export: PGN6, from training/patterns.py of branch real-crystals ---------


def packed(weights, basis):
    """`weights` is the prior followed by weight, bias of three linear layers.
    `basis` has mean, patterns (m x values) and shape (steps, width, channels)."""
    arrays = [np.asarray(w, dtype="<f4") for w in weights]
    prior, first, _, _, _, last, _ = arrays
    (n, z), h, m = prior.shape, first.shape[0], last.shape[0]
    if len(arrays) != 7 or m != len(basis.patterns) or arrays[3].shape != (h, h) or last.shape[1] != h:
        raise ValueError("The network does not match the patterns")
    layers = np.concatenate((basis.mean[None], basis.patterns))
    size = np.maximum(np.abs(layers).max(1), 1e-9)
    tiles = np.rint(layers / size[:, None] * 32767).astype("<i2")
    head = struct.pack("<4s10Hf", b"PGN6", h, n, z, first.shape[1] - z, m, *basis.shape, 16, 0, 1.0)
    body = head + size.astype("<f4").tobytes() + b"".join(a.tobytes() for a in arrays) + tiles.tobytes()
    return body + b"\0" * (-len(body) % 4)


# --- distances ---------------------------------------------------------------


class Ruler:
    """Paths, their velocities, and path with cue, in the training spread."""

    def __init__(self, x, cue):
        self.unit = np.maximum(x.reshape(-1, x.shape[-1]).std(0), 1e-6)
        self.rate = np.maximum(np.diff(x, axis=1).reshape(-1, x.shape[-1]).std(0), 1e-6)
        self.mu, self.sd = cue.mean(0), cue.std(0) + 1e-9
        rng = np.random.default_rng(5)
        self.slices = {}
        for key, v in self(x[:2], cue[:2]).items():
            d = rng.standard_normal((v.shape[1], 128))
            self.slices[key] = (d / np.linalg.norm(d, axis=0)).astype(np.float32)

    def __call__(self, x, cue=None):
        flat = lambda v: (v.reshape(len(v), -1) / math.sqrt(v[0].size)).astype(np.float32)
        out = {"path": flat(x / self.unit), "velocity": flat(np.diff(x, axis=1) / self.rate)}
        if cue is not None:
            out["joint"] = np.c_[out["path"], (cue - self.mu) / self.sd / math.sqrt(cue.shape[1])].astype(np.float32)
        return out


def pairwise(a, b):
    a, b = torch.from_numpy(a), torch.from_numpy(b)
    return torch.cdist(a, b, compute_mode="use_mm_for_euclid_dist").numpy()


def energy(a, b):
    n, m = len(a), len(b)
    aa, bb = pairwise(a, a), pairwise(b, b)
    return float(2 * pairwise(a, b).mean() - aa.sum() / (n * (n - 1)) - bb.sum() / (m * (m - 1)))


def sliced(a, b, directions):
    at = np.linspace(0, 1, 201)
    return float(np.abs(np.quantile(a @ directions, at, axis=0) - np.quantile(b @ directions, at, axis=0)).mean())


def energy_score(ruler, draws, real):
    """Proper score of draws (k x n paths) for n recorded paths; less is better."""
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


def halves(ruler, x, cue, event, makers, rounds=30):
    """Half of the held-out encounters is the measure; the other half, and each
    maker given the other half's cues, are held against it."""
    who = np.unique(event)
    rng = np.random.default_rng(11)
    sums = {}
    for r in range(rounds):
        order = rng.permutation(who)
        a = np.flatnonzero(np.isin(event, order[: len(who) // 2]))
        b = np.flatnonzero(np.isin(event, order[len(who) // 2 :]))
        if len(a) > 600:
            a = rng.choice(a, 600, replace=False)
        if len(b) > 600:
            b = rng.choice(b, 600, replace=False)
        ref = ruler(x[a], cue[a])
        for name, make in (("real", None), *makers.items()):
            y = x[b] if make is None else make(b, r)
            got = ruler(y, cue[b])
            row = sums.setdefault(name, {})
            for key in ref:
                row["w1 " + key] = row.get("w1 " + key, 0) + sliced(got[key], ref[key], ruler.slices[key]) / rounds
                if key != "joint":
                    row["energy " + key] = row.get("energy " + key, 0) + energy(got[key], ref[key]) / rounds
    return sums


# --- does the answer follow the cue? -----------------------------------------

EDGES = np.array([-9e9, -2.5, -1.5, -0.8, -0.3, 0.3, 0.8, 1.5, 2.5, 9e9])


class Response:
    """Encounters where the other comes from ahead, sorted by the side and the
    width by which it would pass; in each sort, the mean step aside and the mean
    slowing at one second. `far` sorts get about nothing, near ones a step."""

    def __init__(self, cue, size):
        m = straight(cue, size)
        self.ahead = (cue[:, 0] > 0.5) & (np.abs(m[:, 0]) < 1.5)
        self.bin = np.digitize(m[:, 1], EDGES[1:-1])
        # Away from where the other would be; only for near passes.
        d = np.linalg.norm(m, axis=1)
        self.near = self.ahead & (d < 1.5) & (np.abs(m[:, 1]) > 0.1)
        self.away = -np.sign(m[:, 1])

    def read(self, paths, index):
        """paths: k x n x steps x 1 x 2 for the examples `index`."""
        aside = paths[:, :, MID, 0, 1].mean(0)
        along = paths[:, :, MID, 0, 0].mean(0)
        rows = []
        for b in range(len(EDGES) - 1):
            k = self.ahead[index] & (self.bin[index] == b)
            rows.append([int(k.sum()), float(aside[k].mean()) if k.any() else 0.0, float(along[k].mean()) if k.any() else 0.0])
        near = self.near[index]
        return {
            "bins [count, across, along] at 1 s": [[n, round(a, 4), round(c, 4)] for n, a, c in rows],
            "step away, near passes": float((aside * self.away[index])[near].mean()),
            # Share of single draws that step the right way.
            "draws stepping away": float(((paths[:, near, MID, 0, 1] * self.away[index][near]) > 0).mean()),
        }


def agreement(mine, real):
    """Correlation and error of the per-sort means against the recorded ones."""
    a, b = np.array(mine["bins [count, across, along] at 1 s"]), np.array(real["bins [count, across, along] at 1 s"])
    w = b[:, 0] / b[:, 0].sum()
    u, v = a[:, 1] - w @ a[:, 1], b[:, 1] - w @ b[:, 1]
    return {
        "r of the sorts": float((w * u * v).sum() / math.sqrt((w * u * u).sum() * (w * v * v).sum() + 1e-12)),
        "error of the sorts": float(w @ np.abs(a[:, 1] - b[:, 1])),
    }


# --- the floors --------------------------------------------------------------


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
        c = np.clip((cue - self.mu) / self.sd, -4, 4)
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


def pushed(cue, k, size):
    """The equation: a social force. Each of the two is pushed away from where
    the other is about to be, the more the nearer that miss and the sooner it
    comes, and comes back to its own velocity after a while. Both do the same.
    Constants: strength, reach (body sizes), relaxation and foresight (s), and a
    steady slowing (body sizes per s)."""
    strength, reach, relax, horizon, slow = k
    r, v = cue[:, :2].copy(), cue[:, 2:] * math.sqrt(G * size) / size
    p, u = np.zeros_like(r), np.zeros_like(r)
    out = np.zeros((len(cue), STEPS, 1, 2), np.float32)
    dt = SECONDS / (STEPS - 1)
    for t in range(1, STEPS):
        now = r + v * (t - 1) * dt - 2 * p
        closing = v - 2 * u
        ahead = np.clip(-(now * closing).sum(1) / np.maximum((closing**2).sum(1), 1e-6), 0, 4)
        miss = now + closing * ahead[:, None]
        d = np.linalg.norm(miss, axis=1)
        force = -miss / np.maximum(d, 0.2)[:, None] * (strength * np.exp(-d / reach - ahead / horizon))[:, None]
        u += dt * (force - u / relax)
        p += dt * u
        out[:, t, 0] = p
        out[:, t, 0, 0] -= slow * t * dt
    return out


def minimise(f, start, steps=400):
    """Nelder-Mead on the logarithms of positive constants."""
    n = len(start)
    pts = [np.log(start)] + [np.log(start) + 0.7 * e for e in np.eye(n)]
    val = [f(np.exp(p)) for p in pts]
    for _ in range(steps):
        order = np.argsort(val)
        pts, val = [pts[i] for i in order], [val[i] for i in order]
        mid = np.mean(pts[:-1], 0)
        new = mid + (mid - pts[-1])
        got = f(np.exp(new))
        if got < val[0]:
            further = mid + 2 * (mid - pts[-1])
            other = f(np.exp(further))
            pts[-1], val[-1] = (further, other) if other < got else (new, got)
        elif got < val[-2]:
            pts[-1], val[-1] = new, got
        else:
            inner = mid + 0.5 * (pts[-1] - mid)
            got = f(np.exp(inner))
            if got < val[-1]:
                pts[-1], val[-1] = inner, got
            else:
                pts = [pts[0]] + [pts[0] + 0.5 * (p - pts[0]) for p in pts[1:]]
                val = [val[0]] + [f(np.exp(p)) for p in pts[1:]]
    return np.exp(pts[int(np.argmin(val))])


def fit_equation(x, cue, size):
    """Its five constants by least squares, then how far real ones stray from
    it: a steady sideways drift and change of pace, spread sd * t ** power."""
    k = minimise(lambda k: float(((pushed(cue, k, size) - x) ** 2).mean()), np.array([1.0, 1.0, 1.0, 1.0, 0.1]))
    rest = x - pushed(cue, k, size)
    t = np.linspace(0, SECONDS, STEPS)[1:]
    sd = np.sqrt((rest[:, 1:, 0] ** 2).mean(0))  # steps x 2
    power, level = np.polyfit(np.log(t), np.log(sd + 1e-9), 1)[0], sd[-1]
    return {"k": k, "power": float(np.mean(power)), "sd at 2 s": level}


def equation_draws(cue, know, size, rng, scatter=True):
    y = pushed(cue, know["k"], size)
    if scatter:
        t = np.linspace(0, 1, STEPS) ** know["power"]
        y += (rng.standard_normal((len(cue), 1, 1, 2)) * know["sd at 2 s"] * t[None, :, None, None]).astype(np.float32)
    return y


# --- the network -------------------------------------------------------------


def network(ni, no, seed, width):
    from particlegan import init
    from torch import nn

    return init.deterministic_orthogonal_(
        nn.Sequential(
            nn.Linear(ni, width), nn.LeakyReLU(0.2), nn.Linear(width, width), nn.LeakyReLU(0.2), nn.Linear(width, no)
        ),
        seed=seed,
    )


def draws_of(net, prior, cue, seed):
    g = torch.Generator().manual_seed(seed)
    i, j = torch.randint(len(prior), (2, len(cue)), generator=g)
    z = (1 - BLEND) * prior[i] + BLEND * prior[j]
    with torch.no_grad():
        return net(torch.cat((z, cue), 1)).numpy()


def load(folder, names):
    """The named data sets in one, each split by its own experiments."""
    got = []
    for name in names:
        z = np.load(folder / (name + ".npz"), allow_pickle=False)
        got.append({k: z[k] for k in z.files})
    return got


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

    seed = args.seed
    steps, width, z_dim, particles, batch, pack = args.steps, args.width, args.z, args.particles, args.batch, args.pack
    torch.manual_seed(seed)

    names = args.train_on.split("+")
    held_on = sorted(set(names) | set(args.test_on.split("+")))
    sets = dict(zip(held_on, load(args.data, held_on)))
    parts = {n: split(d["group"], args.split) for n, d in sets.items()}
    x = np.concatenate([sets[n]["x"][parts[n][0]] for n in names])
    cue = np.concatenate([sets[n]["cue"][parts[n][0]] for n in names]).astype(np.float64)
    size = float(sets[names[0]]["size"])
    count = len(x)
    basis = Codes(x, args.patterns, args.power)
    m, c = basis.m, cue.shape[1]
    low, high = np.percentile(cue, [1, 99], axis=0)
    # The network may see the cue turned linearly, the other's place taken one
    # second on (--miss): that is where it would pass. The turn is folded into
    # the first layer at export, so the player still hands in the plain cue.
    turn = np.eye(c)
    if args.miss:
        turn[0, 2] = turn[1, 3] = math.sqrt(G * size) / size
    seen_as = cue.clip(low, high) @ turn.T
    mu, sd = seen_as.mean(0), np.maximum(seen_as.std(0), 1e-6)
    # Mirrors: nothing leans left or right, and the middle is exactly straight.
    mu[[1, 3]] = 0
    norm = lambda q: torch.from_numpy(((np.clip(q, low, high) @ turn.T - mu) / sd).astype(np.float32))
    scaled = norm(cue)
    codes = torch.from_numpy(basis.project(x))
    motion = torch.from_numpy(basis.motion())
    v = motion.shape[1]

    s = scaled.numpy()
    near_count = args.near or max(2 * pack, min(48, count // 40))
    dist = np.concatenate([pairwise(s[i : i + 1000], s) for i in range(0, len(s), 1000)])
    dist += 1e-6 * np.random.default_rng(seed).random(dist.shape).astype(np.float32)
    near = torch.from_numpy(np.argpartition(dist, near_count, 1)[:, :near_count].copy())
    del dist

    recipe = get_recipe("unified_v20", z_dim=z_dim, num_particles=particles, total_steps=steps, batch_size=batch)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=seed)
    z0 = prior.z.detach().clone()
    net = network(z_dim + c, m, seed, width)
    # For the critic only: how a path differs from the linear reading of its cue.
    # With --canon the critic sees every encounter as one where the other passes
    # on the +z side. The recordings are mirrored, so each pattern is all along or
    # all across, and turning over is a change of sign.
    across = np.square(basis.patterns.reshape(m, STEPS, 2)[..., 1]).sum(1) > np.square(basis.patterns.reshape(m, STEPS, 2)[..., 0]).sum(1)
    lean = torch.tensor(mu + 0, dtype=torch.float32), torch.tensor(sd, dtype=torch.float32)
    to_miss = math.sqrt(G * size) / size

    def side_of(q):
        raw = q * lean[1] + lean[0]
        z = raw[:, 1] if args.miss else raw[:, 1] + to_miss * raw[:, 3]
        return torch.where(z < 0, -1.0, 1.0)

    flip_cue = torch.tensor([0.0, 1, 0, 1])
    flip_code = torch.from_numpy(across.astype(np.float32))

    def turned_over(cues, y, side):
        if not args.canon:
            return cues, y
        k = side[..., None] - 1
        return cues * (1 + flip_cue * k), y * (1 + flip_code * k)

    cc, yy = turned_over(scaled, codes, side_of(scaled))
    a = np.c_[np.ones(count), cc.numpy()]
    beta = np.linalg.lstsq(a, yy.numpy(), rcond=1e-8)[0]
    rest = yy.numpy() - a @ beta
    slope = torch.from_numpy(beta.astype(np.float32))
    unit = np.sqrt((rest**2).mean(0))
    left = torch.from_numpy((1 / np.maximum(unit, 0.25 * unit.max())).astype(np.float32))
    critic = network(c + pack * (2 * c + 2 * m + v) + 2 * (m + v), 1, seed + 1, args.critic)
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in opt.param_groups] for opt in (gen, disc)]
    noise = torch.Generator().manual_seed(43 + seed)
    judge = InputNoise(critic, generator=noise)
    rng = torch.Generator().manual_seed(601 + seed)

    def together(cues, y):
        """The draws for near cues side by side, and what they have in common."""
        side = side_of(cues[0])
        cues, y = turned_over(cues, y.view(pack, -1, m), side)
        anchor, own = cues[0], cues
        y = torch.cat((y, y @ motion), 2)
        center = y.mean(0)
        wide = ((y - center).square().mean(0) + 1e-6).sqrt()
        each = torch.cat((own, 4 * (own - anchor), y, (y[..., :m] - slope[0] - own @ slope[1:]) * left), 2)
        return torch.cat((anchor, each.transpose(0, 1).reshape(anchor.shape[0], -1), center, 2.5 * wide), 1)

    def batch_of():
        anchor = torch.randint(count, (batch,), generator=rng)
        order = torch.rand(batch, near.shape[1], generator=rng).argsort(1)[:, :pack]
        rows = near[anchor].gather(1, order).T.reshape(-1)
        return scaled[rows].view(pack, batch, c), codes[rows]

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

    def subset(name, part, most):
        index = parts[name][part]
        if len(index) > most:
            index = np.sort(np.random.default_rng(1).choice(index, most, replace=False))
        d = sets[name]
        return SimpleNamespace(x=d["x"][index], cue=d["cue"][index].astype(np.float64), event=d["event"][index], size=float(d["size"]))

    ruler = Ruler(x, cue)
    valid = [subset(n, 1, 1500) for n in names]
    responses = [Response(d.cue, d.size) for d in valid]

    def score_of(make, data, response):
        """Smaller is better: proper score, the clouds apart, and how far the
        step aside for each sort of cue is from the recorded one."""
        index = np.arange(len(data.x))
        draws = np.stack([make(data.cue, 100 + k) for k in range(12)])
        got, ref = ruler(draws[0], data.cue), ruler(data.x, data.cue)
        cloud = np.mean([4 * sliced(got[k], ref[k], ruler.slices[k]) + 2 * max(energy(got[k], ref[k]), 0) for k in ref])
        follow = agreement(response.read(draws, index), response.read(data.x[None], index))["error of the sorts"]
        return energy_score(ruler, draws, data.x) + float(cloud) + args.follow * follow / float(ruler.unit[1])

    def validate(make):
        return float(np.mean([score_of(make, d, r) for d, r in zip(valid, responses)]))

    def network_maker(table):
        return lambda q, s: basis.decode(draws_of(net, table, norm(q), 7919 * s + 17))

    history, best, weights, selected = [], math.inf, None, 0
    every = max(100, steps // 40)
    kept = args.out / "weights.pt"
    if kept.exists():
        history, best, weights, selected = torch.load(kept, weights_only=True)
    for step in range(1, 1 if weights else steps + 1):
        cues, y = batch_of()
        with serial_autograd():
            update(step - 1, cues, y)
        if step % every and step != steps:
            continue
        score = validate(network_maker(prior.z.detach()))
        if not math.isfinite(score):
            raise ValueError("Non-finite validation score")
        history.append([step, round(score, 6)])
        if score < best and step >= steps // 5:
            best, selected = score, step
            weights = [p.detach().clone() for p in (prior.z, *net.parameters())]
        if not step % (every * 5) or step == steps:
            print(step, round(score, 5), "best", round(best, 5), flush=True)

    args.out.mkdir(parents=True, exist_ok=True)
    torch.save((history, best, weights, selected), kept)
    with torch.no_grad():
        for p, q in zip(net.parameters(), weights[1:], strict=True):
            p.copy_(q)
    table = weights[0]

    # The floors, fitted on the training part, chosen on validation.
    raw = codes.numpy().astype(np.float64)
    floors = {}
    for squared in (False, True):
        for wide in (False, True):
            g = Gaussian(raw, cue, cue.mean(0), cue.std(0), squared, wide)
            make = lambda q, s, g=g: basis.decode(g.sample(q, np.random.default_rng([s, 1])))
            floors[squared, wide] = (validate(make), make)
    choice = min(floors, key=lambda k: floors[k][0])
    fitting = np.random.default_rng(2).choice(count, min(count, 4000), replace=False)
    know = fit_equation(x[fitting], cue[fitting], size)
    makers = {
        "network": network_maker(table),
        "gaussian": floors[choice][1],
        "equation": lambda q, s: equation_draws(q, know, size, np.random.default_rng([s, 2])),
        "equation, no scatter": lambda q, s: equation_draws(q, know, size, None, False),
    }
    closest = lambda q: np.argsort(pairwise(norm(q).numpy(), s), 1)[:, :3]

    def replay(q, seed):
        r = np.random.default_rng([seed, 3])
        return x[closest(q)[np.arange(len(q)), r.integers(3, size=len(q))]]

    makers["replay"] = replay
    validation = {k: round(validate(f), 4) for k, f in makers.items()}
    print("validation", validation, flush=True)
    print("equation constants", np.round(know["k"], 3).tolist(), "scatter", np.round(know["sd at 2 s"], 3).tolist(), round(know["power"], 2))
    for n, d, r in zip(names, valid, responses):
        index = np.arange(len(d.x))
        for k in ("network", "gaussian", "equation"):
            got = r.read(np.stack([makers[k](d.cue, 100 + i) for i in range(12)]), index)
            real = r.read(d.x[None], index)
            made = np.stack([makers[k](d.cue, 100 + i) for i in range(4)])
            print(f"    spread of draws over recorded at 0.5, 1, 2 s (along, across) {np.round(made[:, :, [12, MID, 47], 0].std((0, 1)) / d.x[:, [12, MID, 47], 0].std(0), 2).tolist()}")
            print(f"  validation {n} {k}: step away {got['step away, near passes']:.3f} (real {real['step away, near passes']:.3f}) {agreement(got, real)}")
    if args.sweep:
        return

    report = {}
    for name in sorted(sets):
        data = subset(name, args.report, 2500)
        response = Response(data.cue, data.size)
        index = np.arange(len(data.x))
        rows = halves(ruler, data.x, data.cue, data.event, {k: (lambda b, r, f=f, q=data.cue: f(q[b], r)) for k, f in makers.items()})
        held = nearest(ruler, data.x, x)
        tight = np.quantile(held, 0.05)
        other = data.cue[np.random.default_rng(3).permutation(len(data.cue))]
        seen = response.read(data.x[None], index)
        for key, make in makers.items():
            draws = np.stack([make(data.cue, 200 + k) for k in range(24)])
            wrong = np.stack([make(other, 200 + k) for k in range(24)])
            row = rows[key]
            row["score"] = energy_score(ruler, draws, data.x)
            row["score shuffled"] = energy_score(ruler, wrong, data.x)
            got, shuffled = response.read(draws, index), response.read(wrong, index)
            row["follows"] = got | agreement(got, seen)
            row["follows shuffled cues"] = shuffled | agreement(shuffled, seen)
            d = nearest(ruler, draws[0], x)
            row["nearest"], row["copies"] = float(np.median(d)), float((d < tight).mean())
        rows["real"]["follows"] = seen
        rows["real"]["nearest"], rows["real"]["copies"] = float(np.median(held)), float((held < tight).mean())
        rows["held out"] = {"groups": [str(sets[name]["names"][i]) for i in np.unique(sets[name]["group"][parts[name][args.report]])], "examples": len(data.x)}
        report[name] = rows

    # What it answers, plainly: one coming head on at 2 m/s, a second away,
    # that would pass this far to the +z side.
    sides = [-3, -2, -1, -0.5, 0.5, 1, 2, 3]
    coming = 2 / math.sqrt(G * size)
    asked = np.array([[coming * math.sqrt(G * size) / size, z, -coming, 0] for z in sides])
    asked = np.repeat(asked, 4000, 0)
    curve = {"would pass at +z by (sizes)": sides}
    for key in ("network", "gaussian", "equation"):
        drawn = makers[key](asked, 900).reshape(len(sides), 4000, STEPS, 2)[:, :, MID]
        curve[key] = {
            "across at 1 s": np.round(drawn[..., 1].mean(1), 3).tolist(),
            "along at 1 s": np.round(drawn[..., 0].mean(1), 3).tolist(),
        }

    out_weights = [w.clone().double() for w in weights]
    out_weights[1][:, z_dim:] /= torch.from_numpy(sd)
    out_weights[2] -= out_weights[1][:, z_dim:] @ torch.from_numpy(mu)
    out_weights[1][:, z_dim:] = out_weights[1][:, z_dim:] @ torch.from_numpy(turn)
    out_weights = [w.float().numpy() for w in out_weights]
    data = packed(out_weights, basis)
    probe = (0.5 * (low + high) + 0.2 * (high - low)).astype(np.float32)
    with torch.no_grad():
        expected = net(torch.cat((table[3], norm(probe[None])[0]))[None])[0].numpy()
    import particlegan

    digest = hashlib.sha256()
    for path in sorted(Path(particlegan.__file__).parent.rglob("*.py")):
        digest.update(path.read_bytes().replace(b"\r\n", b"\n"))
    meta = {
        "name": "-".join(NAMES),
        "format": "PGN6",
        "recipe": "unified_v20",
        "particlegan sha256": digest.hexdigest(),
        "commit": args.commit,
        "settings": {k: v for k, v in vars(args).items() if k not in ("data", "out", "pg", "commit", "sweep", "report")},
        "seed": seed,
        "split": args.split,
        "selected step": selected,
        "count": particles,
        "z_dim": z_dim,
        "hidden": width,
        "condition_dim": c,
        "out_dim": m,
        "patterns_kept": round(basis.kept, 5),
        "multiplies": width * (z_dim + c) + width * width + m * width,
        "block": list(x.shape[1:]),
        "cues": [
            "dx: where the other is, along the own heading (body sizes)",
            "dz: where the other is, across the own heading (body sizes)",
            "dvx: its velocity less the own, along (sqrt(g * size))",
            "dvz: its velocity less the own, across (sqrt(g * size))",
        ],
        "channels": ["along: departure from the straight way (body sizes)", "across: same axis as dz (body sizes)"],
        "axis": {"unit": "s", "first": 0.0, "step": SECONDS / (STEPS - 1), "zero": "the straight ways are nearest at 1 s"},
        "call": "once for each of the two, when going straight on they would be nearest in 1 s and miss by less than 3.3 sizes",
        "body size in the data (m)": {n: float(sets[n]["size"]) for n in names},
        "cue_range": [np.round(low, 4).tolist(), np.round(high, 4).tolist()],
        "cue_quantiles 5 25 50 75 95": np.round(np.quantile(cue, [0.05, 0.25, 0.5, 0.75, 0.95], axis=0), 3).tolist(),
        "sources": [SOURCES[n] for n in names],
        "torch": torch.__version__,
        "numpy": np.__version__,
        "examples": {n: {k: int(len(i)) for k, i in zip(("train", "validation", "held out"), parts[n])} for n in names},
        "split by": "whole experiment (flock), 60/20/20; mirrors and both sides of an encounter stay together",
        "gaussian": {"squared": choice[0], "scaled": choice[1]},
        "equation": {"constants [strength, reach, relax, foresight, slowing]": np.round(know["k"], 4).tolist(), "scatter at 2 s": np.round(know["sd at 2 s"], 4).tolist(), "scatter power": know["power"]},
        "validation scores": validation,
        "response to one coming head on": curve,
        "holdout": report,
        "validation": history,
        "reference": {"row": 3, "cue": probe.tolist(), "codes": expected.tolist()},
        "sha256": hashlib.sha256(data).hexdigest(),
    }
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "avoid.pgn").write_bytes(data)
    (args.out / "avoid.json").write_text(json.dumps(meta, indent=1) + "\n")
    brief(meta)
    # For the look at the result: held-out recordings and draws for their cues.
    d = sets[names[0]]
    index = parts[names[0]][args.report]
    np.savez_compressed(args.out / "look.npz", real=d["x"][index], cue=d["cue"][index], made=makers["network"](d["cue"][index].astype(np.float64), 5))


def nearest(ruler, y, train):
    a, b = ruler(y)["path"], ruler(train)["path"]
    return np.concatenate([pairwise(a[i : i + 500], b).min(1) for i in range(0, len(a), 500)])


def brief(meta):
    print(json.dumps(meta["response to one coming head on"]))
    print("patterns", meta["out_dim"], meta["patterns_kept"], "step", meta["selected step"], "bytes ok")
    for name, rows in meta["holdout"].items():
        print(name, "held out", rows["held out"])
        for key in ("real", "network", "gaussian", "equation", "equation, no scatter", "replay"):
            row = rows[key]
            text = " ".join(f"{k} {row[k]:.4f}" for k in row if k.startswith(("w1", "energy", "score")))
            f = row["follows"]
            print(f"  {key:20s} {text} copies {row['copies']:.3f} step away {f['step away, near passes']:.3f} draws away {f['draws stepping away']:.3f}", end="")
            if "r of the sorts" in f:
                g = row["follows shuffled cues"]
                print(f" sorts r {f['r of the sorts']:.3f} err {f['error of the sorts']:.4f} | shuffled: away {g['step away, near passes']:.3f} r {g['r of the sorts']:.3f}", end="")
            print()


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data", type=Path, required=True)
    p.add_argument("--pg", type=Path, required=True, help="ParticleGAN source")
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--train-on", default="pedestrian", help="jackdaw, pedestrian or both joined by +")
    p.add_argument("--test-on", default="pedestrian+jackdaw")
    p.add_argument("--split", type=int, default=0)
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--commit", default="")
    p.add_argument("--sweep", action="store_true", help="stop before the held-out set is read")
    for key, value in (("steps", 6000), ("width", 128), ("z", 8), ("particles", 1024), ("batch", 64), ("pack", 8), ("critic", 192), ("near", 0), ("patterns", 16)):
        p.add_argument("--" + key, type=int, default=value)
    p.add_argument("--power", type=float, default=0.3)
    p.add_argument("--miss", type=int, default=0, help="the network sees where the other will be in place of where it is")
    p.add_argument("--canon", type=int, default=0, help="the critic sees all passes on one side")
    p.add_argument("--report", type=int, default=2, help="the part reported: 2 is held out, 1 (validation) to try the report")
    p.add_argument("--follow", type=float, default=1.0, help="weight of the step aside in the validation score")
    args = p.parse_args()
    sys.path.insert(0, str(args.pg))
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    train(args)

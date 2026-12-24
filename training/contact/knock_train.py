"""The contact-knock ParticleGAN (PGN6), trained on knock.py's recordings.

    python -I training/contact/knock_train.py \\
        --data RAW/data/tosses_processed --particlegan DIR --out DIR --split 0 [--sweep]

Trimmed from training/real.py and training/patterns.py of branch real-crystals.
Whole tosses are split 60 / 20 / 20. The patterns, the floors and the network
are fitted on the training tosses; settings and the step are chosen on the
validation tosses. --sweep stops there and never reads the held-out ones.
The draws for one cue are judged several at a time, and real draws for a cue
are recordings with nearly the same cue. Only adversarial training moves
weights. unified_v20 of ParticleGAN 0.19.0, on one CPU thread.
"""

import argparse
import copy
import hashlib
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
import torch
from torch import nn

sys.path.insert(0, str(Path(__file__).resolve().parent))
import knock  # noqa: E402

BLEND = 0.16  # how the player draws: a row of the prior leaning to another
RELEASE = "38d2e8023659e9bacab27b27c7821b2e8fa32ff14bd0f5238f2f878ebd09ecc1"  # ParticleGAN 0.19.0 sources
DEFAULTS = dict(steps=12000, width=160, z=8, particles=1024, batch=64, pack=4, power=0.2, critic=192,
                residual=1, patterns=24, jitter=0.0)


def split(toss, seed):
    who = np.unique(toss)
    np.random.default_rng(1000 + seed).shuffle(who)
    a, b = int(round(0.6 * len(who))), int(round(0.8 * len(who)))
    return [np.flatnonzero(np.isin(toss, part)) for part in (who[:a], who[a:b], who[b:])]


class Codes:
    """Principal patterns of the training blocks, each channel in its own
    spread. `power` 1 whitens the weights, 0 leaves them raw."""

    def __init__(self, x, count, power):
        self.shape = x.shape[1:]
        unit = np.maximum(x.reshape(-1, x.shape[-1]).std(0), 1e-6).astype(np.float64)
        flat = (x / unit).reshape(len(x), -1).astype(np.float64)
        mean = flat.mean(0)
        _, s, v = np.linalg.svd(flat - mean, full_matrices=False)
        spread = np.maximum(s[:count] / np.sqrt(len(flat)), 1e-9)
        scale = spread**power * spread[0] ** (1 - power)
        self.unit = unit
        unit = np.tile(unit, x.shape[1] * x.shape[2])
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
        p = self.patterns.reshape(self.m, *self.shape) / self.unit
        d = np.diff(p, axis=1).reshape(self.m, -1)
        u, _, _ = np.linalg.svd(d, full_matrices=False)
        a = u[:, :count]
        rough = d.T @ a
        return (a / np.maximum(np.sqrt((rough**2).sum(0) / self.m), 1e-9) / np.sqrt(self.m) * 3).astype(np.float32)


# --- distances ---------------------------------------------------------------


class Ruler:
    def __init__(self, x):
        self.unit = np.maximum(x.reshape(-1, x.shape[-1]).std(0), 1e-6)
        self.rate = np.maximum(np.diff(x, axis=1).reshape(-1, x.shape[-1]).std(0), 1e-6)
        rng = np.random.default_rng(5)
        self.slices = {}
        for key, v in self(x[:1]).items():
            d = rng.standard_normal((v.shape[1], 128))
            self.slices[key] = (d / np.linalg.norm(d, axis=0)).astype(np.float32)

    def __call__(self, x):
        flat = lambda v: (v.reshape(len(v), -1) / math.sqrt(v[0].size)).astype(np.float32)
        return {"path": flat(x / self.unit), "velocity": flat(np.diff(x, axis=1) / self.rate)}


def pairwise(a, b):
    return torch.cdist(torch.from_numpy(a), torch.from_numpy(b), compute_mode="use_mm_for_euclid_dist").numpy()


def energy(a, b):
    n, m = len(a), len(b)
    return float(2 * pairwise(a, b).mean() - pairwise(a, a).sum() / (n * (n - 1)) - pairwise(b, b).sum() / (m * (m - 1)))


def sliced(a, b, directions):
    at = np.linspace(0, 1, 201)
    return float(np.abs(np.quantile(a @ directions, at, axis=0) - np.quantile(b @ directions, at, axis=0)).mean())


def energy_score(ruler, draws, real):
    """Proper score of draws (k x n blocks) for n measured ones; lower is better."""
    k = len(draws)
    seen, made = ruler(real), [ruler(d) for d in draws]
    total = 0.0
    for key, y in seen.items():
        v = np.stack([d[key] for d in made])
        near = np.linalg.norm(v - y[None], axis=2).mean()
        among = np.linalg.norm(v[: k // 2] - v[k // 2 : 2 * (k // 2)], axis=2).mean()
        total += near - 0.5 * among
    return float(total / len(seen))


def halves(ruler, x, toss, makers, window=12, rounds=16):
    """One half of the held-out tosses is the measure; the other half, and each
    maker given the other half's cues, are held against it."""
    who = np.unique(toss)
    rng = np.random.default_rng(11)
    wide = window * x.shape[3]
    ways = rng.standard_normal((wide, 160))
    ways = (ways / np.linalg.norm(ways, axis=0)).astype(np.float32)

    def patches(y):
        v = (y / ruler.unit).astype(np.float32)
        cut = [v[:, a : a + window].reshape(len(v), -1) for a in range(0, v.shape[1] - window + 1, 6)]
        return np.concatenate(cut) / math.sqrt(wide)

    unit = np.maximum(knock.events(x).std(0), 1e-6)
    some = rng.standard_normal((len(unit), 64))
    some /= np.linalg.norm(some, axis=0)
    sums = {}
    for r in range(rounds):
        order = rng.permutation(who)
        a = np.flatnonzero(np.isin(toss, order[: len(who) // 2]))
        b = np.flatnonzero(np.isin(toss, order[len(who) // 2 :]))
        ref, part, mark = ruler(x[a]), patches(x[a]), knock.events(x[a]) / unit
        for name, make in (("real", None), *makers.items()):
            y = x[b] if make is None else make(b, r)
            got, row = ruler(y), sums.setdefault(name, {})
            add = lambda key, value: row.__setitem__(key, row.get(key, 0) + value / rounds)
            for key in ref:
                add("w1 " + key, sliced(got[key], ref[key], ruler.slices[key]))
                add("energy " + key, energy(got[key], ref[key]))
            add("w1 joint", sliced(patches(y), part, ways))
            add("w1 events", sliced(knock.events(y) / unit, mark, some))
    return sums


def nearest(ruler, y, train):
    a, b = ruler(y)["path"], ruler(train)["path"]
    return np.concatenate([pairwise(a[i : i + 500], b).min(1) for i in range(0, len(a), 500)])


def follows(make, cue, index, real, seeds=8):
    """Does the asked cue show in the block? Correlation of the property read
    off it with the asked cue, and with another row's cue. For the recordings
    themselves the same, which is all there is to follow."""
    got = np.concatenate([knock.measure(make(index, 300 + k)) for k in range(seeds)])
    asked = np.tile(cue[index], (seeds, 1))
    other = np.random.default_rng(3).permutation(len(asked))
    true = knock.measure(real)
    out = {}
    for c, name in enumerate(knock.CUES):
        out[name] = {
            "read": knock.READS[c],
            "r": float(np.corrcoef(got[:, c], asked[:, c])[0, 1]),
            "r shuffled": float(np.corrcoef(got[:, c], asked[other, c])[0, 1]),
            "r of the recordings": float(np.corrcoef(true[:, c], cue[index, c])[0, 1]),
        }
    return out


def lean(y):
    """Degrees by which the axis of each block ends off a face: every recording
    ends upright or level."""
    a = y[:, -1, 0, 3:]
    up = np.degrees(np.arcsin(np.clip(np.abs(a[:, 2]) / np.maximum(np.linalg.norm(a, axis=1), 1e-9), 0, 1)))
    return np.minimum(up, 90 - up)


def leaning(make, index):
    off = np.concatenate([lean(make(index, 400 + k)) for k in range(4)])
    return {"median degrees off a face at the end": round(float(np.median(off)), 2),
            "share over 5 degrees": round(float((off > 5).mean()), 4),
            "share over 15 degrees": round(float((off > 15).mean()), 4)}


# --- the floors --------------------------------------------------------------


class Gaussian:
    def __init__(self, codes, cue, mu, sd, squared, scaled):
        self.mu, self.sd, self.squared, self.scaled = mu, sd, squared, scaled
        a = self.features(cue)
        self.beta = np.linalg.lstsq(a, codes, rcond=1e-8)[0]
        rest = codes - a @ self.beta
        if scaled:
            size = np.log(np.sqrt((rest**2).mean(1)) + 1e-6)
            self.gamma = np.linalg.lstsq(a, size, rcond=1e-8)[0]
            rest = rest / np.exp(a @ self.gamma)[:, None]
        value, vector = np.linalg.eigh(np.cov(rest, rowvar=False))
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


# --- the network -------------------------------------------------------------


def network(ni, no, seed, width):
    from particlegan import init

    return init.deterministic_orthogonal_(
        nn.Sequential(
            nn.Linear(ni, width), nn.LeakyReLU(0.2), nn.Linear(width, width), nn.LeakyReLU(0.2), nn.Linear(width, no)
        ),
        seed=seed,
    )


def particlegan_release():
    import particlegan

    root = Path(particlegan.__file__).parent
    digest = hashlib.sha256()
    for path in sorted(root.rglob("*.py")):
        digest.update(path.read_bytes().replace(b"\r\n", b"\n"))
    if digest.hexdigest() != RELEASE:
        raise RuntimeError(f"Expected ParticleGAN 0.19.0 sources, found others at {root}")
    return "0.19.0, sources sha256 " + RELEASE


def draws_of(net, prior, cue, seed):
    g = torch.Generator().manual_seed(seed)
    i, j = torch.randint(len(prior), (2, len(cue)), generator=g)
    z = (1 - BLEND) * prior[i] + BLEND * prior[j]
    with torch.no_grad():
        return net(torch.cat((z, cue), 1)).numpy()


def packed(weights, basis):
    """PGN6 at 16 bits (training/patterns.py)."""
    arrays = [np.asarray(w, dtype="<f4") for w in weights]
    prior, first, last = arrays[0], arrays[1], arrays[5]
    (n, z), h, m = prior.shape, first.shape[0], last.shape[0]
    layers = np.concatenate((basis.mean[None], basis.patterns))
    size = np.maximum(np.abs(layers).max(1), 1e-9)
    tiles = np.rint(layers / size[:, None] * 32767).astype("<i2")
    head = struct.pack("<4s10Hf", b"PGN6", h, n, z, first.shape[1] - z, m, *basis.shape, 16, 0, 1.0)
    body = head + size.astype("<f4").tobytes() + b"".join(a.tobytes() for a in arrays) + tiles.tobytes()
    return body + b"\0" * (-len(body) % 4)


def run(args):
    sys.path.insert(0, str(args.particlegan))
    from particlegan import (
        InputNoise, bind_formulation_records, critic_g_step_mode, get_recipe, init, scale_learning_rates,
        serial_autograd,
    )
    from particlegan.optim.constraint_geometry import constraint_geometry_backward
    from particlegan.training import input_noise_std, output_noise_std

    release = particlegan_release()
    s = argparse.Namespace(**{k: getattr(args, k) for k in DEFAULTS})
    seed = args.seed
    torch.manual_seed(seed)
    x, cue, toss, order = knock.load(args.data)
    cue = cue.astype(np.float64)
    tr, va, te = split(toss, args.split)
    basis = Codes(x[tr], s.patterns, s.power)
    ruler = Ruler(x[tr])
    m, c = basis.m, cue.shape[1]
    mu, sd = cue[tr].mean(0), np.maximum(cue[tr].std(0), 1e-6)
    low, high = np.percentile(cue[tr], [1, 99], axis=0)
    scaled = torch.from_numpy(((cue - mu) / sd).astype(np.float32))
    codes = torch.from_numpy(basis.project(x))
    motion = torch.from_numpy(basis.motion())
    v = motion.shape[1]

    z = scaled[tr].numpy()
    count = max(2 * s.pack, min(48, len(tr) // 40))
    dist = np.concatenate([pairwise(z[i : i + 1000], z) for i in range(0, len(z), 1000)])
    near = torch.from_numpy(np.argsort(dist + 1e-6 * np.random.default_rng(seed).random(dist.shape), 1)[:, :count].copy())
    at = torch.from_numpy(tr)

    recipe = get_recipe("unified_v20", z_dim=s.z, num_particles=s.particles, total_steps=s.steps, batch_size=s.batch)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=seed)
    z0 = prior.z.detach().clone()
    net = network(s.z + c, m, seed, s.width)
    slope = left = None
    if s.residual:
        a = np.c_[np.ones(len(tr)), scaled[tr].numpy()]
        beta = np.linalg.lstsq(a, codes[tr].numpy(), rcond=1e-8)[0]
        rest = codes[tr].numpy() - a @ beta
        slope = torch.from_numpy(beta.astype(np.float32))
        unit = np.sqrt((rest**2).mean(0))
        left = torch.from_numpy((1 / np.maximum(unit, 0.25 * unit.max())).astype(np.float32))
    extra = m if slope is not None else 0
    critic = network(c + s.pack * (2 * c + m + v + extra) + 2 * (m + v), 1, seed + 1, s.critic)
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
        """The draws for one pack side by side, and what they have in common."""
        anchor = cues[0]
        y = y.view(s.pack, -1, m)
        y = torch.cat((y, y @ motion), 2)
        center = y.mean(0)
        wide = ((y - center).square().mean(0) + 1e-6).sqrt()
        parts = (cues, 4 * (cues - anchor), y)
        if slope is not None:
            parts += ((y[..., :m] - slope[0] - cues @ slope[1:]) * left,)
        each = torch.cat(parts, 2)
        return torch.cat((anchor, each.transpose(0, 1).reshape(anchor.shape[0], -1), center, 2.5 * wide), 1)

    def batch_of():
        anchor = torch.randint(len(tr), (s.batch,), generator=rng)
        pick = torch.rand(s.batch, near.shape[1], generator=rng).argsort(1)[:, : s.pack]
        rows = near[anchor].gather(1, pick).T
        flat = at[rows.reshape(-1)]
        cues = scaled[flat].view(s.pack, s.batch, c)
        if s.jitter:
            cues = cues + s.jitter * torch.randn(cues.shape, generator=rng)
        return cues, codes[flat]

    def update(step, cues, y):
        scale_learning_rates(step, recipe, (gen, disc), rates, prior, penalty=penalty)
        judge.std = input_noise_std(recipe, step)
        sigma = output_noise_std(recipe, step)
        zs, indices = prior.sample(s.pack * s.batch)
        zs = (1 - BLEND) * zs + BLEND * zs.roll(1, 0)
        proposed = net(torch.cat((zs, cues.reshape(s.pack * s.batch, c)), 1))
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
    valid = va if len(va) <= 500 else np.sort(pick.choice(va, 500, replace=False))

    def score_of(make, index):
        """Lower is better: proper score, and the two clouds apart."""
        draws = np.stack([make(index, 100 + k) for k in range(12)])
        got, ref = ruler(draws[0]), ruler(x[index])
        cloud = np.mean([4 * sliced(got[k], ref[k], ruler.slices[k]) + 2 * max(energy(got[k], ref[k]), 0) for k in ref])
        return energy_score(ruler, draws, x[index]) + float(cloud)

    def network_maker(table):
        return lambda index, k: basis.decode(draws_of(net, table, scaled[index], 7919 * k + 17))

    history, best, weights, selected = [], math.inf, None, 0
    every = max(100, s.steps // 40)
    for step in range(1, s.steps + 1):
        cues, y = batch_of()
        with serial_autograd():
            update(step - 1, cues, y)
        if step % every and step != s.steps:
            continue
        score = score_of(network_maker(prior.z.detach()), valid)
        if not math.isfinite(score):
            raise ValueError("Non-finite validation score")
        history.append([step, round(score, 6)])
        if score < best and step >= s.steps // 5:
            best, selected = score, step
            weights = [p.detach().clone() for p in (prior.z, *net.parameters())]
        if not step % (every * 5) or step == s.steps:
            print(step, round(score, 5), "best", round(best, 5), flush=True)
    with torch.no_grad():
        for p, q in zip(net.parameters(), weights[1:], strict=True):
            p.copy_(q)
    table = weights[0]

    # The floors, fitted on training tosses, each at its best on validation.
    raw = codes.numpy().astype(np.float64)
    gaussians = {}
    for squared in (False, True):
        for wide in (False, True):
            g = Gaussian(raw[tr], cue[tr], mu, sd, squared, wide)
            make = lambda index, k, g=g: basis.decode(g.sample(cue[index], np.random.default_rng([k, 1])))
            gaussians[squared, wide] = (score_of(make, valid), make)
    gauss = min(gaussians, key=lambda k: gaussians[k][0])
    know = knock.fit(x[tr], cue[tr])
    equations = {}
    for scatter in (0.0, 0.15, 0.3, 0.45, 0.6):
        make = lambda index, k, a=scatter: knock.equation(cue[index], np.random.default_rng([k, 2]), know, a)
        equations[scatter] = (score_of(make, valid), make)
    scatter = min(equations, key=lambda k: equations[k][0])
    table_c = scaled.numpy()
    closest = tr[np.argsort(pairwise(table_c, table_c[tr]), 1)[:, :3]]

    def replay(index, k):
        r = np.random.default_rng([k, 3])
        return x[closest[index, r.integers(closest.shape[1], size=len(index))]]

    makers = {
        "network": network_maker(table),
        "gaussian": gaussians[gauss][1],
        "equation": equations[scatter][1],
        "replay": replay,
    }
    # The end pose is laid on a face after the network and after the Gaussian,
    # the two that mix patterns; when it eases in is chosen on validation.
    def settled(make, window):
        return lambda index, k: knock.settle(make(index, k), *window)

    windows = {w: score_of(settled(makers["network"], w), valid)
               for w in ((0, 8), (0, 16), (0, 24), (6, 30), (12, 36))}
    window = min(windows, key=windows.get)
    print("settle windows", {str(k): round(v, 5) for k, v in windows.items()}, flush=True)
    makers["network settled"] = settled(makers["network"], window)
    makers["gaussian settled"] = settled(makers["gaussian"], window)
    validation = {key: round(score_of(make, valid), 5) for key, make in makers.items()}
    print("validation", json.dumps(validation), "gaussian", gauss, "scatter", scatter, flush=True)
    print("validation lean", {k: leaning(make, valid) for k, make in makers.items() if k != "replay"}, flush=True)
    print("validation follows", {
        key: {n: round(f["r"], 3) for n, f in follows(make, cue, valid, x[valid]).items()}
        for key, make in makers.items()}, flush=True)
    if args.sweep:
        return

    # ---- the held-out tosses, read here and nowhere else ----
    apart = halves(ruler, x[te], toss[te], {k: (lambda b, r, f=f: f(te[b], r)) for k, f in makers.items()})
    held = nearest(ruler, x[te], x[tr])
    tight = np.quantile(held, 0.05)
    other = np.random.default_rng(3).permutation(te)
    below = lambda y: float((y[:, :, 0, 2] < -0.05).mean())
    report = {}
    for key, make in makers.items():
        draws = np.stack([make(te, 200 + k) for k in range(24)])
        row = apart[key]
        row["score"] = energy_score(ruler, draws, x[te])
        # The same draws asked for another row's cue.
        row["score with shuffled cues"] = energy_score(ruler, np.stack([make(other, 200 + k) for k in range(24)]), x[te])
        row["follows"] = follows(make, cue, te, x[te])
        row["lean"] = leaning(make, te)
        d = nearest(ruler, draws[0], x[tr])
        row["nearest training block"] = float(np.median(d))
        row["near copies"] = float((d < tight).mean())
        row["steps below rest"] = below(draws[0])
        row["length of the axis"] = [float(v) for v in np.percentile(np.linalg.norm(draws[0][:, :, 0, 3:], axis=2), [1, 50, 99])]
        report[key] = row
    report["real"] = apart["real"]
    report["real"]["nearest training block"] = float(np.median(held))
    report["real"]["near copies"] = float((held < tight).mean())
    report["real"]["steps below rest"] = below(x[te])
    report["real"]["lean"] = leaning(lambda index, k: x[index], te)
    for key, make in (*makers.items(), ("real", lambda index, k: x[index])):
        # How often the lowest edge of a cube so tipped is inside the table.
        b = make(te, 200)[:, :, 0]
        up = np.abs(b[:, :, 5]) / np.maximum(np.linalg.norm(b[:, :, 3:], axis=2), 1e-9)
        edge = b[:, :, 2] + 0.5 - 0.5 * (up + np.sqrt(np.clip(1 - up * up, 0, 1)))
        report[key]["steps with an edge 0.05 inside the table"] = float((edge < -0.05).mean())

    # Turning one cue with the others held at the training median.
    middle = np.median(cue[tr], axis=0)
    sweep = {}
    for i, name in enumerate(knock.CUES):
        rows = []
        for value in np.linspace(low[i], high[i], 5):
            asked = np.tile(middle, (512, 1))
            asked[:, i] = value
            unit = torch.from_numpy(((asked - mu) / sd).astype(np.float32))
            got = knock.measure(knock.settle(basis.decode(draws_of(net, table, unit, 5)), *window))
            rows.append([round(float(value), 4), round(float(got[:, i].mean()), 4)])
        sweep[name] = {"read": knock.READS[i], "cue, mean read": rows}

    out_weights = [w.clone().double() for w in weights]
    out_weights[1][:, s.z :] /= torch.from_numpy(sd)
    out_weights[2] -= out_weights[1][:, s.z :] @ torch.from_numpy(mu)
    out_weights = [w.float().numpy() for w in out_weights]
    data = packed(out_weights, basis)
    probe = (mu + 0.5 * sd).astype(np.float32)
    with torch.no_grad():
        unit = torch.from_numpy(((probe - mu) / sd).astype(np.float32))
        expected = net(torch.cat((table[3], unit))[None])[0].numpy()

    meta = {
        "name": "contact-knock",
        "format": "PGN6",
        "recipe": "unified_v20",
        "particlegan": release,
        "commit": args.commit,
        "torch": torch.__version__,
        "numpy": np.__version__,
        "sources": [knock.SOURCE],
        "size": f"edge of the cube, {knock.EDGE} m; speeds v / sqrt(g size), spin w sqrt(size / g), g {knock.G}",
        "cues": knock.CUES,
        "cue_range": [low.tolist(), high.tolist()],
        "cue_quantiles": np.quantile(cue[tr], [0.05, 0.25, 0.5, 0.75, 0.95], axis=0).tolist(),
        "block": list(x.shape[1:]),
        "channels": knock.CHANNELS,
        "seconds": (knock.STEPS - 1) / knock.HZ,
        "step": 1 / knock.HZ,
        "zero": "the last state before the impact",
        "settings": {**vars(s), "critic_hidden": s.critic, "near": count, "blend": BLEND},
        "seed": seed,
        "split": args.split,
        "selected_step": selected,
        "patterns_kept": round(basis.kept, 5),
        "multiplies": s.width * (s.z + c) + s.width * s.width + m * s.width,
        "rows": {k: {"tosses": int(len(np.unique(toss[i]))), "rows with mirrors": int(len(i)),
                     "later impacts": int((order[i] > 0).sum())}
                 for k, i in (("train", tr), ("validation", va), ("held out", te))},
        "gaussian": {"squared": bool(gauss[0]), "scaled": bool(gauss[1])},
        "equation": {"scatter": scatter, **dict(zip(knock.NAMES, np.round(know["constants"], 4).tolist()))},
        "settle": {"steps": list(window),
                   "rule": "training/contact/knock.py settle(); apply after decoding"},
        "settle_validation": {f"{a}-{b}": round(v, 5) for (a, b), v in windows.items()},
        "validation": validation,
        "validation_lean": {k: leaning(make, valid) for k, make in makers.items()},
        "validation_history": history,
        "holdout": report,
        "cue_sweep": sweep,
        "reference": {"row": 3, "cue": probe.tolist(), "codes": expected.tolist()},
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
    }
    args.out.mkdir(parents=True, exist_ok=True)
    stem = f"contact-knock-split{args.split}"
    (args.out / (stem + ".pgn")).write_bytes(data)
    (args.out / (stem + ".json")).write_text(json.dumps(meta, indent=1) + "\n")
    np.savez(args.out / (stem + "-look.npz"), real=x[te], made=makers["network settled"](te, 0), raw=makers["network"](te, 0),
             decoded=basis.decode(draws_of(net, table, scaled[te], 17)), cue=cue[te], toss=toss[te], order=order[te])
    for key in report:
        print(f"{key:9s}", " ".join(f"{k} {w:.4f}" for k, w in report[key].items() if isinstance(w, float)))
    print("bytes", len(data))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data", type=Path, required=True)
    p.add_argument("--particlegan", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--split", type=int, default=0)
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--commit", default="")
    p.add_argument("--sweep", action="store_true")
    for key, value in DEFAULTS.items():
        p.add_argument("--" + key, type=type(value), default=value)
    args = p.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    run(args)


if __name__ == "__main__":
    main()

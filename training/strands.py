"""Titles that can paint an edge: a graft judged as a picture (PGN7).

graft.py lets a critic compare the weights of 64 blended patterns. The strands
it paints are soft, and more pictures or longer training do not change that.
Here a strand is 55 weights and three colours. The weights blend learned
patterns into four fields: three choose between the colours, one is shading.
The critic sees four painted strands of one picture together with its light.

    python -B training/strands.py eclipse --frames FRAMES --out OUT
    node tools/graft/pack.mjs --add OUT

FRAMES comes from tools/graft/capture.mjs. Seeds 5077 and 7307 and the last six
of tools/graft/more.json stay sealed; every eighth of the others chooses the
checkpoint. The released silks used --full, the other scenes the defaults.
"""

import argparse
import copy
import hashlib
import json
import math
import struct
from pathlib import Path

import graft
import numpy as np
import torch
from dynamics import network
from particlegan import get_recipe, init, scale_learning_rates, serial_autograd
from response import bind_formulation_records, constraint_geometry_backward, critic_g_step_mode
from torch import nn
from torch.nn import functional as F
from train import release_for

ALONG, ACROSS, CUES = graft.ALONG, graft.ACROSS, graft.CUES
FIELDS, INKS, LATENT, WIDTH, PARTICLES, PACK = 55, 3, 12, 128, 384, 4
OUT = FIELDS + 3 * INKS
SCALE = 0.7
LUM = torch.tensor(graft.LUM)


def gather(name, frames):
    """Strands of whole arrangements: for learning, for choosing, and sealed."""
    more = json.loads((graft.ROOT / "tools/graft/more.json").read_text()).get(name, [])
    learnt = [*graft.SEEDS["train"], *more[:40]]
    choose = learnt[4::8]
    parts = {
        "train": [s for s in learnt if s not in choose],
        "valid": choose,
        "sealed": [*graft.SEEDS["holdout"], *more[40:]],
    }
    known, out = graft.SEEDS, {}
    for part, seeds in parts.items():
        graft.SEEDS = {"train": (), "holdout": tuple(seeds)}
        out[part] = [(s.clip(0, 1).astype(np.float32), c) for s, c in graft.library(name, "holdout", frames)]
    graft.SEEDS = known
    return out


def paint(codes, patterns):
    """What src/transport/cast/glsl.js crispSheet does. Strands x 3 x 48 x 16."""
    v = torch.einsum("bm,mkxy->bkxy", codes[:, :FIELDS], patterns)
    share = torch.softmax(4 * v[:, :INKS], 1)
    inks = torch.sigmoid(codes[:, FIELDS:]).view(-1, INKS, 3)
    return torch.einsum("bkxy,bkc->bcxy", share, inks) + 0.5 * v[:, INKS:]


def patterns_of(strips, device, steps=7000):
    """Learn the patterns with a small autoencoder, and how the codes spread."""
    patterns = nn.Parameter(torch.randn(FIELDS, INKS + 1, ALONG, ACROSS, device=device) * 0.05)
    size = 3 * ALONG * ACROSS
    encode = nn.Sequential(
        nn.Linear(size, 768), nn.LeakyReLU(0.2), nn.Linear(768, 768), nn.LeakyReLU(0.2), nn.Linear(768, OUT)
    ).to(device)
    adam = torch.optim.Adam([{"params": [patterns], "lr": 4e-3}, {"params": encode.parameters(), "lr": 6e-4}])
    cool = torch.optim.lr_scheduler.CosineAnnealingLR(adam, steps, 1e-5)
    slopes = lambda v: (v[..., 1:, :] - v[..., :-1, :], v[..., 1:] - v[..., :-1])
    for _ in range(steps):
        x = flips(strips[torch.randint(len(strips), (192,), device=device)])
        codes = encode(x.flatten(1) - 0.5)
        y = paint(codes, patterns)
        edges = sum((a - b).abs().mean() for a, b in zip(slopes(y), slopes(x)))
        # Speckled patterns fit no better and look worse.
        calm = sum(s.abs().mean() for s in slopes(patterns))
        loss = (y - x).square().mean() + 0.02 * edges + 1e-5 * codes.square().mean() + 2e-4 * calm
        adam.zero_grad()
        loss.backward()
        adam.step()
        cool.step()
    with torch.no_grad():
        codes = torch.cat([encode(x.flatten(1) - 0.5) for x in strips.split(4096)])
        mean = codes.mean(0)
        value, vector = torch.linalg.eigh(torch.cov((codes - mean).T))
        return patterns.detach(), (vector * value.clamp_min(1e-6).sqrt()).T, mean


def flips(x):
    """A strand has no head or tail, and no left or right."""
    turn = torch.rand(len(x), 2, 1, 1, device=x.device) < 0.5
    x = torch.where(turn[:, :1], x.flip(2), x)
    return torch.where(turn[:, 1:], x.flip(3), x)


def waves(cue):
    """Lets a small network tell close lights apart."""
    return torch.cat([cue] + [f(k * cue) for k in (3.0, 7.0) for f in (torch.sin, torch.cos)], 1)


class Painter(nn.Module):
    def __init__(self, patterns, spread, mean, full):
        super().__init__()
        self.full = full
        self.net = network(LATENT + (CUES if full else 5 * CUES), OUT, 0, WIDTH)
        # Half-size patterns, enlarged by the sampler, keep borders clean.
        self.patterns = nn.Parameter(patterns.clone() if full else F.avg_pool2d(patterns, 2))
        self.register_buffer("spread", spread)
        self.register_buffer("mean", mean)

    def codes(self, z, cue):
        return self.net(torch.cat((z, cue if self.full else waves(cue)), 1)) @ self.spread + self.mean

    def forward(self, z, cue):
        p = self.patterns
        if not self.full:
            p = F.interpolate(p, size=(ALONG, ACROSS), mode="bilinear", align_corners=False)
        return paint(self.codes(z, cue), p)


class Critic(nn.Module):
    """Looks at each strand, and at what four strands of one picture share."""

    def __init__(self, full, w=48):
        super().__init__()
        self.full = full
        conv = lambda a, b, s: (nn.Conv2d(a, b, 3, s, 1), nn.LeakyReLU(0.2))
        self.look = nn.Sequential(
            *conv(3 + CUES, w, 1), *conv(w, w, 2), *conv(w, 2 * w, 1), *conv(2 * w, 2 * w, 2), *conv(2 * w, 3 * w, 2)
        )
        self.one = nn.Linear(3 * w * 12, 1)
        light = CUES if full else 5 * CUES
        self.all = nn.Sequential(nn.Linear(9 * w + light, 128), nn.LeakyReLU(0.2), nn.Linear(128, 1))

    def forward(self, x):
        cue, v = x[:, :CUES], x[:, CUES:].reshape(-1, 3, ALONG, ACROSS)
        planes = cue.repeat_interleave(PACK, 0)[:, :, None, None].expand(-1, -1, ALONG, ACROSS)
        h = self.look(torch.cat((v, planes), 1))
        p = h.mean((2, 3)).view(len(x), PACK, -1)
        spread = (p.var(1, unbiased=False) + 1e-6).sqrt()
        light = cue if self.full else waves(cue)
        together = self.all(torch.cat((p.mean(1), spread, p.amax(1), light), 1))
        return self.one(h.flatten(1)).view(-1, PACK).mean(1, True) + together


class Judge:
    """Painted strands against real ones of the same picture, light by light."""

    def __init__(self, groups):
        rng = np.random.default_rng(8)
        flat = lambda v: torch.tensor(graft.planes(v)).float()
        self.cues, self.real, self.half, self.rest = [], [], [], []
        for strips, cue in groups:
            strips = strips[rng.permutation(len(strips))]
            self.cues.append(torch.tensor(cue))
            self.real.append(torch.tensor(strips).permute(0, 3, 1, 2))
            self.half.append(flat(strips[: len(strips) // 2]))
            self.rest.append(flat(strips[len(strips) // 2 :]))
        n = ALONG * ACROSS
        self.weight = torch.tensor(np.r_[np.ones(n), np.full(n // 2, 3.0)] ** 0.5).float()
        every = torch.cat(self.half)
        self.mean = every.mean(0)
        _, size, axes = torch.linalg.svd((every - self.mean) * self.weight, full_matrices=False)
        self.axes = axes[:48].T / (size[0] / len(every) ** 0.5)
        self.at = (torch.arange(100) + 0.5) / 100

    def cloud(self, flat):
        return torch.quantile((flat - self.mean) * self.weight @ self.axes, self.at, dim=0)

    @staticmethod
    def edges(v):
        y = torch.einsum("bcxy,c->bxy", v, LUM)
        steps = (y[:, 1:] - y[:, :-1]).abs().flatten(1), (y[..., 1:] - y[..., :-1]).abs().flatten(1)
        return torch.cat(steps, 1).quantile(0.98, 1).mean().item()

    @torch.no_grad()
    def check(self, net, prior, every=1):
        device = prior.device
        pick = torch.randperm(PARTICLES, generator=torch.Generator().manual_seed(4))[:96].to(device)
        ids = range(0, len(self.cues), every)
        made = [
            net(prior[pick], (self.cues[i].to(device) * SCALE).expand(96, -1)).clamp(0, 1).cpu() for i in ids
        ]
        flat = [torch.tensor(graft.planes(v.permute(0, 2, 3, 1).numpy())).float() for v in made]
        want = [self.cloud(self.rest[i]) for i in ids]
        gap = lambda a, b: (a - b).abs().mean().item()
        clouds = [self.cloud(v) for v in flat]
        shuffled = np.random.default_rng(1).permutation(len(clouds))
        real = [self.half[i] for i in ids]
        mean = lambda values: round(float(np.mean(list(values))), 6)
        return {
            "w1": mean(gap(a, b) for a, b in zip(clouds, want)),
            "shuffled_w1": mean(gap(clouds[j], b) for j, b in zip(shuffled, want)),
            "floor_w1": mean(gap(self.cloud(a), b) for a, b in zip(real, want)),
            "variation": round(mean(v.std(0).mean() for v in flat) / mean(v.std(0).mean() for v in real), 6),
            "edges": round(mean(self.edges(v) for v in made) / mean(self.edges(self.real[i]) for i in ids), 6),
        }


def train(name, frames, out, steps, seed, full, device):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    release = release_for("unified_v21")
    groups = gather(name, frames)
    fit = groups["train"]
    strips = torch.tensor(np.concatenate([s for s, _ in fit])).permute(0, 3, 1, 2).to(device)
    sizes = torch.tensor([len(s) for s, _ in fit], device=device)
    starts = torch.cat((sizes.new_zeros(1), sizes.cumsum(0)[:-1]))
    cues = torch.tensor(np.stack([c for _, c in fit]), device=device)
    # Rare light is drawn a little more often than it occurs.
    crowd = torch.exp(-((torch.cdist(cues[:, :6], cues[:, :6]) / 0.25) ** 2)).sum(1)
    weight, play, batch = crowd ** (-0.7 if full else -0.35), 0.03 if full else 0.015, 48 if full else 80

    def draw():
        g = torch.multinomial(weight, batch, True)
        rows = (torch.rand(batch, PACK, device=device) * sizes[g][:, None]).long() + starts[g][:, None]
        real = flips(strips[rows.flatten()]) * 2 - 1
        return (cues[g] + play * torch.randn(batch, CUES, device=device)) * SCALE, real.reshape(batch, -1)

    net = Painter(*patterns_of(strips, device), full).to(device)
    critic = Critic(full).to(device)
    recipe = get_recipe(
        "unified_v21", z_dim=LATENT, num_particles=PARTICLES, total_steps=steps, batch_size=batch
    )
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=seed).to(device)
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in opt.param_groups] for opt in (gen, disc)]
    slow, rows = copy.deepcopy(net), prior.z.detach().clone()
    valid = Judge(groups["valid"])
    best, kept, history = math.inf, None, []
    for step in range(1, steps + 1):
        with serial_autograd():
            scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
            x, y = draw()
            z, index = prior.sample(PACK * batch)
            fake = net(z, x.repeat_interleave(PACK, 0)) * 2 - 1
            real, fake = torch.cat((x, y), 1), torch.cat((x, fake.reshape(batch, -1)), 1)
            disc.zero_grad(set_to_none=True)
            score = loss.d_loss(critic(real), critic(fake.detach()))
            if not full:
                # Real strands under the light of another picture are wrong too.
                score = score + 0.5 * loss.d_loss(critic(real), critic(torch.cat((x.roll(1, 0), y), 1)))
            (score + penalty(critic, real, fake.detach())).backward()
            disc.step()
            with critic_g_step_mode(critic):
                gen.zero_grad(set_to_none=True)
                score = loss.g_loss(critic(fake), critic(real).detach())
                if hasattr(gen, "set_sampled_rows"):
                    gen.set_sampled_rows(prior.z, index)
                constraint_geometry_backward(score + spread(prior.z[index.unique()]), gen, (score,))
                gen.step()
        with torch.no_grad():
            for a, b in zip(slow.parameters(), net.parameters(), strict=True):
                a.lerp_(b, 0.005)
            rows.lerp_(prior.z, 0.005)
        if step % 500 and step != steps:
            continue
        m = valid.check(slow, rows, 5)
        # Blur is an error too, and the distance alone hardly counts it.
        rank = round(m["w1"] + 0.03 * abs(1 - m["edges"]), 6)
        if not math.isfinite(rank):
            raise ValueError("Non-finite validation score")
        history.append([step, rank])
        print(name, step, m, flush=True)
        if rank < best:
            best, kept = rank, (copy.deepcopy(slow), rows.clone(), step)
    slow, rows, selected = kept
    save(name, out, slow.cpu(), rows.cpu(), Judge(groups["sealed"]), {
        "particlegan": release, "seed": seed, "pack": PACK, "steps": steps, "batch": batch,
        "selected": selected, "validation": history, "torch": torch.__version__, "numpy": np.__version__,
    })


def packed(net, rows):
    """PGN7: header, pattern scales, prior and network, then byte patterns."""
    patterns = net.patterns.detach().permute(0, 2, 3, 1).numpy()
    size = np.abs(patterns).reshape(FIELDS, -1).max(1).clip(1e-6)
    tiles = np.rint(patterns / size[:, None, None, None] * 127).astype(np.int8)
    weights = [p.detach() for p in net.net.parameters()]
    # The last layer takes over the spread of the codes.
    weights[-1] = net.spread.T @ weights[-1] + net.mean
    weights[-2] = net.spread.T @ weights[-2]
    shape = WIDTH, PARTICLES, LATENT, CUES, OUT, *patterns.shape[1:3], int(not net.full)
    body = struct.pack("<4s8H", b"PGN7", *shape) + size.astype("<f4").tobytes()
    return body + b"".join(v.numpy().astype("<f4").tobytes() for v in (rows, *weights)) + tiles.tobytes()


def save(name, out, net, rows, judge, record):
    data = packed(net, rows)
    cue = judge.cues[7] * SCALE
    with torch.no_grad():
        points = net.codes(rows, cue.expand(PARTICLES, -1))
    meta = {
        "name": name, "recipe": "unified_v21", "format": "PGN7", "sampling": "painted-strands",
        "count": PARTICLES, "z_dim": LATENT, "hidden": WIDTH, "condition_dim": CUES, "condition_scale": SCALE,
        "out_dim": OUT, "strand": [ALONG, ACROSS], "full_patterns": net.full, **record,
        "holdout": judge.check(net, rows), "condition": cue.tolist(),
        "reference": {i: points[i].tolist() for i in (0, 17, 184, PARTICLES - 1)},
        "sha256": hashlib.sha256(data).hexdigest(),
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / (name + ".pgn")).write_bytes(data)
    (out / (name + ".json")).write_text(json.dumps(meta, indent=2) + "\n")
    print(name, "step", record["selected"], meta["holdout"], len(data), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("name")
    parser.add_argument("--frames", type=Path, default=graft.ROOT / "build/graft/frames")
    parser.add_argument("--out", type=Path, default=graft.ROOT / "build/graft/fitted")
    parser.add_argument("--steps", type=int, default=9000)
    parser.add_argument("--seed", type=int, default=0)
    parser.add_argument("--full", action="store_true", help="patterns at full size, the light without waves")
    parser.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    args = parser.parse_args()
    train(args.name, args.frames, args.out, args.steps, args.seed, args.full, args.device)

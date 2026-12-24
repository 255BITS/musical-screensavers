"""How mycelium goes on: a ParticleGAN that lays one vein after another.

Given which fungus it is and how wide a vein sets out, the network says how the
vein turns, where it thins, where others leave it and how far it goes.
src/radio/mycelium-grow.js asks it again for every vein that leaves another, a
thousand times for one tile.

    python mycelium.py train WORK         # WORK/veins.npz of mycelium_data.py
    python mycelium.py evaluate WORK      # one photograph of each fungus, never used before
    python mycelium.py export WORK OUT    # OUT/mycelium-veins.js and .json

Put training/ and the pinned ParticleGAN on PYTHONPATH.
"""

import argparse
import base64
import copy
import hashlib
import json
import math
import struct
from pathlib import Path

import numpy as np
import torch
from particlegan import get_recipe, init, scale_learning_rates, serial_autograd
from response import bind_formulation_records, constraint_geometry_backward, critic_g_step_mode
from torch import nn
from torch.nn import functional as F
from train import release_for

POINTS, KINDS, CUES = 32, 3, 4
OUT = 3 * POINTS + 1
LATENT, WIDTH, PARTICLES, PACK, BATCH = 16, 224, 1152, 6, 48
EACH = PARTICLES // KINDS  # Particles of one fungus, thinnest vein first.
# One photograph of each fungus is only looked at once, by evaluate.
SEALED = (2, 5, 8)


def split(work):
    with np.load(work / "veins.npz") as z:
        x, kind, source = z["x"], z["kind"], z["source"]
    turn, wide, bud = x[:, :32], x[:, 32:64], x[:, 64:96]
    size = x[:, 97]
    cue = np.zeros((len(x), CUES), np.float32)
    cue[np.arange(len(x)), kind] = 1
    # Pictures are taken at different scales: a width is a rank among its own kind.
    for k in range(KINDS):
        mine = kind == k
        middle, spread = np.median(size[mine]), size[mine].std()
        cue[mine, 3] = ((size[mine] - middle) / spread).clip(-2.5, 2.5) / 2
    # A fork is a point. As a small hill it can be learned.
    far = np.arange(-3, 4)
    hill = np.exp(-0.5 * (far / 0.9) ** 2)
    bud = np.stack([np.convolve(b, hill, "same") for b in bud])
    y = np.concatenate((turn / 1.4, wide / 0.6, bud, x[:, 96:97] / 2.0 - 1.0), 1).astype(np.float32)
    sealed = np.isin(source, SEALED)
    # Every sixth vein of the other photographs chooses the checkpoint.
    choose = ~sealed & (np.arange(len(x)) % 6 == 4)
    parts = {"sealed": sealed, "valid": choose, "train": ~sealed & ~choose}
    return {name: (y[keep], cue[keep]) for name, keep in parts.items()}


class Layer(nn.Module):
    def __init__(self):
        super().__init__()
        self.a = nn.Linear(LATENT + CUES, WIDTH)
        self.b = nn.Linear(WIDTH, WIDTH)
        self.c = nn.Linear(WIDTH, WIDTH)
        self.o = nn.Linear(WIDTH, OUT)

    def forward(self, x):
        h = F.leaky_relu(self.a(x), 0.2)
        h = F.leaky_relu(self.b(h), 0.2)
        return self.o(F.leaky_relu(self.c(h), 0.2))


class Critic(nn.Module):
    """Runs along each vein, and looks at what six of one kind share."""

    def __init__(self, w=64):
        super().__init__()
        conv = lambda a, b, s: (nn.Conv1d(a, b, 5, s, 2), nn.LeakyReLU(0.2))
        self.look = nn.Sequential(
            *conv(5 + 1 + CUES + 1, w, 1), *conv(w, w, 2), *conv(w, 2 * w, 1), *conv(2 * w, 2 * w, 2), *conv(2 * w, 2 * w, 2)
        )
        self.one = nn.Sequential(nn.Linear(2 * w * 4, 128), nn.LeakyReLU(0.2), nn.Linear(128, 1))
        self.all = nn.Sequential(nn.Linear(6 * w + CUES, 128), nn.LeakyReLU(0.2), nn.Linear(128, 1))
        self.register_buffer("at", torch.linspace(-1, 1, POINTS)[None, None])

    def forward(self, x):
        cue, v = x[:, :CUES], x[:, CUES:].reshape(-1, OUT)
        n = len(v)
        turn, wide, bud = v[:, :96].view(n, 3, POINTS).unbind(1)
        # The path itself, and how often something has left it.
        way = torch.stack((torch.cos(1.4 * turn), torch.sin(1.4 * turn)), 1).cumsum(2) / 8
        planes = cue.repeat_interleave(PACK, 0)[:, :, None].expand(-1, -1, POINTS)
        size = v[:, 96:, None].expand(-1, -1, POINTS)
        rows = torch.stack((turn, wide, bud), 1)
        h = self.look(torch.cat((rows, way, size, planes, self.at.expand(n, -1, -1)), 1))
        p = h.mean(2).view(len(x), PACK, -1)
        spread = (p.var(1, unbiased=False) + 1e-6).sqrt()
        together = self.all(torch.cat((p.mean(1), spread, p.amax(1), cue), 1))
        return self.one(h.flatten(1)).view(-1, PACK).mean(1, True) + together


def forks(hills):
    """The tops of the hills."""
    b = np.pad(hills, ((0, 0), (1, 1)))
    m, s = b[:, 1:-1], np.sign(b[:, 1:-1])
    top = (np.abs(m) > 0.3) & (s * m > s * b[:, :-2]) & (s * m >= s * b[:, 2:])
    return np.where(top, m, 0)


def measures(y):
    """Things a botanist could count: one row for each vein."""
    turn, wide, bud = 1.4 * y[:, :32], 0.6 * y[:, 32:64], forks(y[:, 64:96])
    way = np.stack((np.cos(turn), np.sin(turn)), 2)
    chord = np.linalg.norm(way.mean(1), axis=1)
    bend = np.diff(turn, axis=1)
    side = bud
    near = np.cumsum(np.abs(side) > 0, 1)
    return np.stack((
        turn[:, :3].mean(1), turn[:, -3:].mean(1) - turn[:, :3].mean(1), chord, np.abs(bend).mean(1),
        np.abs(bend).max(1), (bend[:, 1:] * bend[:, :-1]).mean(1) / (np.square(bend).mean(1) + 1e-4),
        wide[:, 28:].mean(1), wide[:, 12:20].mean(1), np.abs(np.diff(wide, axis=1)).mean(1),
        (np.abs(side) > 0).sum(1).astype(float), (side > 0).sum(1) - (side < 0).sum(1).astype(float),
        np.abs(side).max(1), near[:, 15] / np.maximum(1, near[:, -1]), y[:, 96],
    ), 1)


def distance(made, real, size):
    """Mean distance of the sorted measures, in standard deviations."""
    at = (np.arange(200) + 0.5) / 200
    a, b = (np.quantile(v, at, axis=0) for v in (made, real))
    return np.abs(a - b).mean(0) / size


def judge(made, real, size):
    d = [distance(measures(made[k]), measures(real[k]), size) for k in real]
    # How the measures go together, too.
    both = [np.abs(np.corrcoef(measures(made[k]).T + 1e-9) - np.corrcoef(measures(real[k]).T + 1e-9)) for k in real]
    return round(float(np.mean(d)), 4), round(float(np.nanmean(both)), 4)


def by_kind(y, cue):
    return {k: y[cue[:, k] > 0.5] for k in range(KINDS)}


def draw(cue, g):
    """Two particles near one width of one fungus, and how much of the second to take."""
    kind = cue[:, :KINDS].argmax(1)
    rnd = lambda: torch.rand(len(cue), device=cue.device, generator=g)
    # Widths are ranks: about where among its kind does this one stand?
    rank = 0.5 + 0.5 * torch.erf(2 * cue[:, KINDS] / math.sqrt(2))
    a = (rank * EACH + 90 * (rnd() - 0.5)).long().clamp(0, EACH - 1)
    b = (a + (60 * (rnd() - 0.5)).long()).clamp(0, EACH - 1)
    return kind * EACH + a, kind * EACH + b, 0.5 * rnd()[:, None]


def mixed(z, cue, g=None):
    a, b, k = draw(cue, g)
    return torch.cat((z[a] * (1 - k) + z[b] * k, cue), 1), torch.cat((a, b))


@torch.no_grad()
def grow(net, prior, cue, seed=5):
    g = torch.Generator(prior.device).manual_seed(seed)
    return net(mixed(prior, torch.as_tensor(cue, device=prior.device), g)[0]).cpu().numpy()


def walk(train, cue, seed=3):
    """The floor: a correlated random walk with the turns, widths and forks of
    the training veins, each drawn on its own, as growth models do."""
    g = np.random.default_rng(seed)
    y, c = train
    out = np.zeros((len(cue), OUT), np.float32)
    for i, k in enumerate(cue[:, :KINDS].argmax(1)):
        mine = y[c[:, k] > 0.5]
        bend = np.diff(mine[:, :32], axis=1)
        keep = (bend[:, 1:] * bend[:, :-1]).mean() / np.square(bend).mean()
        a = mine[g.integers(len(mine)), 0]
        b = 0.0
        turn = [a]
        for _ in range(31):
            b = keep * b + math.sqrt(1 - keep * keep) * bend.std() * g.standard_normal()
            turn.append(turn[-1] + b)
        slope = mine[g.integers(len(mine)), 60:64].mean()
        tops = forks(mine[:, 64:96])
        bud = np.where(g.random(32) < (tops != 0).mean(), g.choice(tops[tops != 0], 32), 0)
        out[i] = np.r_[turn, slope * np.linspace(0, 1, 32), bud, mine[g.integers(len(mine)), 96]]
    return out


def train(work, steps, seed, device, tie):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    release = release_for("unified_v21")
    parts = split(work)
    y, cue = (torch.tensor(v, device=device) for v in parts["train"])
    size = measures(parts["train"][0]).std(0) + 1e-6
    valid = by_kind(*parts["valid"])
    near = (torch.cdist(cue, cue) + torch.where(cue[:, None, :3].ne(cue[None, :, :3]).any(2), 9.0, 0.0)).topk(24, largest=False)[1]
    kinds = cue[:, :3].argmax(1)
    weight = 1 / torch.bincount(kinds)[kinds].float()
    # Each particle belongs to one traced vein, which it has to be able to draw.
    home = []
    for k in range(KINDS):
        mine = torch.nonzero(kinds == k)[:, 0]
        mine = mine[torch.arange(EACH, device=device) * len(mine) // EACH if len(mine) >= EACH else torch.randint(len(mine), (EACH,), device=device)]
        home.append(mine[cue[mine, KINDS].argsort()])
    home = torch.cat(home)
    recipe = get_recipe(
        "unified_v21", z_dim=LATENT, num_particles=PARTICLES, total_steps=steps, batch_size=BATCH, t1c_weight=0.0
    )
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=seed).to(device)
    net, critic = Layer().to(device), Critic().to(device)
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in opt.param_groups] for opt in (gen, disc)]
    slow, rows = copy.deepcopy(net), prior.z.detach().clone()
    best, history = math.inf, []
    for step in range(1, steps + 1):
        with serial_autograd():
            scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
            g = torch.multinomial(weight, BATCH, True)
            pack = near[g[:, None], torch.randint(24, (BATCH, PACK), device=device)]
            x = cue[g] + torch.tensor([0, 0, 0, 0.05], device=device) * torch.randn(BATCH, CUES, device=device)
            real = y[pack.flatten()] + 0.015 * torch.randn(BATCH * PACK, OUT, device=device)
            z, index = mixed(prior.z, x.repeat_interleave(PACK, 0))
            fake = net(z)
            fake = fake + 0.015 * torch.randn_like(fake)
            real, fake = (torch.cat((x, v.reshape(BATCH, -1)), 1) for v in (real, fake))
            disc.zero_grad(set_to_none=True)
            score = loss.d_loss(critic(real), critic(fake.detach()))
            (score + penalty(critic, real, fake.detach())).backward()
            disc.step()
            with critic_g_step_mode(critic):
                gen.zero_grad(set_to_none=True)
                score = loss.g_loss(critic(fake), critic(real).detach())
                own = torch.randint(PARTICLES, (128,), device=device)
                drawn = net(torch.cat((prior.z[own], cue[home[own]]), 1))
                again = tie * (drawn - y[home[own]]).abs().mean()
                index = torch.cat((index, own))
                if hasattr(gen, "set_sampled_rows"):
                    gen.set_sampled_rows(prior.z, index)
                constraint_geometry_backward(score + again + spread(prior.z[index.unique()]), gen, (score,))
                gen.step()
        with torch.no_grad():
            for a, b in zip(slow.parameters(), net.parameters(), strict=True):
                a.lerp_(b, 0.005)
            rows.lerp_(prior.z, 0.005)
        if step % 500 and step != steps:
            continue
        cues = parts["valid"][1]
        shape, both = judge(by_kind(grow(slow, rows, cues), cues), valid, size)
        rank = shape + 0.5 * both
        if not math.isfinite(rank):
            raise ValueError("Non-finite validation score")
        history.append([step, round(rank, 4)])
        print(step, shape, both, flush=True)
        if rank < best and step >= 2000:
            best = rank
            torch.save({"net": slow.state_dict(), "z": rows, "step": step}, work / "veins.pt")
            record = {"particlegan": release, "seed": seed, "steps": steps, "tie": tie, "selected": step, "validation": history}
            (work / "veins.train.json").write_text(json.dumps(record))


def restore(work):
    kept = torch.load(work / "veins.pt", weights_only=True, map_location="cpu")
    net = Layer()
    net.load_state_dict(kept["net"])
    return net, kept["z"]


def evaluate(work):
    parts = split(work)
    size = measures(parts["train"][0]).std(0) + 1e-6
    real = by_kind(*parts["sealed"])
    cues = parts["sealed"][1]
    net, prior = restore(work)
    out = {"veins": len(cues), "network": judge(by_kind(grow(net, prior, cues), cues), real, size)}
    out["random_walk"] = judge(by_kind(walk(parts["train"], cues), cues), real, size)
    # Other photographs of the same fungi: as near as real veins come.
    # How far is a made vein from the nearest traced one, against how far a new real one is?
    near = lambda v: float(np.median(np.sqrt(np.square(v[:, None] - parts["train"][0][None]).mean(2)).min(1)))
    out["new_shapes"] = round(near(grow(net, prior, cues)) / near(parts["sealed"][0]), 3)
    out["other_photographs"] = judge(by_kind(*parts["train"]), real, size)
    names = "sets_out turns_by straightness bend sharpest_bend wiggle end_width middle_width width_noise forks side widest_fork early length"
    for who, y in (("network", grow(net, prior, cues)), ("random_walk", walk(parts["train"], cues))):
        d = np.mean([distance(measures(by_kind(y, cues)[k]), measures(real[k]), size) for k in real], 0)
        out[who + "_each"] = dict(zip(names.split(), (round(float(v), 3) for v in d)))
    (work / "veins.test.json").write_text(json.dumps(out))
    print(json.dumps(out, indent=1))


def export(work, out):
    net, prior = restore(work)
    span = prior.abs().max(0)[0] / 127
    rows = torch.round(prior / span).to(torch.int8)
    prior = rows * span
    floats, tiles = [span.numpy()], [rows.numpy()]
    for layer in (net.a, net.b, net.c, net.o):
        w = layer.weight.detach()
        size = w.abs().max(1)[0].clamp_min(1e-9) / 127
        whole = torch.round(w / size[:, None]).to(torch.int8)
        floats += [size.numpy(), layer.bias.detach().numpy()]
        tiles.append(whole.numpy())
        layer.weight.data = whole * size[:, None]
    head = struct.pack("<4s6H", b"PGN9", len(prior), LATENT, CUES, WIDTH, OUT, 0)
    data = head + b"".join(np.asarray(v).astype("<f4").tobytes() for v in floats) + b"".join(t.tobytes() for t in tiles)
    reference = []
    for row, cue in ((3, (1, 0, 0, 0.2)), (700, (0, 1, 0, -0.6)), (51, (0, 0, 1, 1.0))):
        with torch.no_grad():
            y = net(torch.cat((prior[row], torch.tensor(cue)))[None])[0]
        reference.append({"row": row, "cue": cue, "values": [round(float(v), 5) for v in y[::8]]})
    record = {
        "name": "mycelium-veins", "recipe": "unified_v21", "format": "PGN9", "count": len(prior), "z_dim": LATENT,
        "condition_dim": CUES, "hidden": WIDTH, "out_dim": OUT,
        "sources": [{
            "title": "Fungal Network Analysis - Dataset, basidiomycota.zip",
            "by": "Aguilar-Trigueros, Boddy, Rillig, Fricker", "licence": "CC BY 4.0",
            "url": "https://doi.org/10.5281/zenodo.5725751",
            "changes": "veins traced, measured and learned by a network",
        }],
        **json.loads((work / "veins.train.json").read_text()), "sealed": json.loads((work / "veins.test.json").read_text()),
        "reference": reference, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
    }
    out.mkdir(parents=True, exist_ok=True)
    text = base64.b64encode(data).decode()
    (out / "mycelium-weights.js").write_text(
        "// Written by training/dark/mycelium.py. Learned from photographs of real mycelium\n"
        "// by Aguilar-Trigueros, Boddy, Rillig and Fricker (CC BY 4.0, doi 10.5281/zenodo.5725751).\n"
        f"export const weights =\n  '{text}';\n"
    )
    (out / "mycelium-veins.json").write_text(json.dumps(record, indent=1) + "\n")
    print(len(data), record["sha256"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=("train", "evaluate", "export"))
    parser.add_argument("work", type=Path)
    parser.add_argument("out", type=Path, nargs="?")
    parser.add_argument("--steps", type=int, default=16000)
    parser.add_argument("--seed", type=int, default=0)
    parser.add_argument("--tie", type=float, default=4.0)
    parser.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    args = parser.parse_args()
    if args.command == "train":
        train(args.work, args.steps, args.seed, args.device, args.tie)
    elif args.command == "evaluate":
        evaluate(args.work)
    else:
        export(args.work, args.out)

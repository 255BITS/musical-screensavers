"""Skins of beetles, wasps, moths and shells, painted by a convolutional ParticleGAN.

    skin.py train CROPS.npz OUT --steps 6000     # one A6000, see fractal.md
    skin.py test OUT CROPS.npz                    # held-out pictures
    skin.py export OUT models/skins               # fractal.skn and fractal.json

Every particle belongs to one photographed window that the network must be able to paint
back; the critic judges the way from one particle to another. The browser runs the same
network in fragment shaders (src/radio/wonders/fractal-skin.js), so it has no
normalization that a shader would have to compute: styles scale the inputs of a layer
and the weights are brought back to unit size beforehand, as in StyleGAN2.
"""

import argparse
import copy
import hashlib
import json
import math
import struct
import sys
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

LATENT, STYLE, PARTICLES, BATCH = 32, 128, 160, 16
SIDE = 256
# So many of the first channels are laid out anew for every skin: where its stripes run.
LAID = 24
# Windows that a skin fills from edge to edge, chosen by eye before anything was trained.
# Whole animals, flowers and fingers taught the network only blots.
CHOSEN = json.loads(Path(__file__).with_name("fractal-chosen.json").read_text())
# Inputs, outputs, and whether the picture doubles first. 8 x 8 cells to 256 x 256.
LAYERS = (
    (128, 128, 0), (128, 128, 1), (128, 128, 0), (128, 96, 1), (96, 96, 0), (96, 64, 1), (64, 64, 0),
    (64, 32, 1), (32, 32, 0), (32, 16, 1), (16, 16, 0),
)  # fmt: skip


class Layer(nn.Module):
    def __init__(self, a, b, up):
        super().__init__()
        self.up = up
        self.weight = nn.Parameter(torch.randn(b, a, 3, 3))
        self.bias = nn.Parameter(torch.zeros(b))
        self.style = nn.Linear(STYLE, a)
        # How much of the fixed grain (below) each channel takes: scales and pits need a
        # grid that is not regular.
        self.grit = nn.Parameter(torch.zeros(b))
        nn.init.ones_(self.style.bias)
        nn.init.normal_(self.style.weight, std=0.1)

    def forward(self, h, s, grain):
        s = self.style(s)
        w = self.weight
        size = torch.einsum("ba,na->nb", w.square().sum((2, 3)), s.square())
        if self.up:
            h = F.interpolate(h, scale_factor=2, mode="nearest")
        h = F.conv2d(F.pad(h * s[:, :, None, None], (1, 1, 1, 1), mode="replicate"), w)
        h = h * (size + 1e-6).rsqrt()[:, :, None, None] + self.bias[:, None, None]
        side = h.shape[-1]
        h = h + self.grit[:, None, None] * grain[:side, :side]
        return F.leaky_relu(h, 0.2) * 1.4


class Painter(nn.Module):
    def __init__(self):
        super().__init__()
        self.a, self.b = nn.Linear(LATENT, STYLE), nn.Linear(STYLE, STYLE)
        self.seed = nn.Parameter(torch.randn(1, LAYERS[0][0], 8, 8))
        self.lay = nn.Linear(STYLE, 64 * LAID)
        self.layers = nn.ModuleList(Layer(*x) for x in LAYERS)
        self.out = nn.Conv2d(LAYERS[-1][1], 3, 1)
        g = torch.randn(SIDE, SIDE, generator=torch.Generator().manual_seed(3))
        self.register_buffer("grain", (g * 40).round().clamp(-127, 127) / 40)

    def style(self, z):
        return F.leaky_relu(self.b(F.leaky_relu(self.a(z), 0.2)), 0.2)

    def forward(self, z):
        s = self.style(z)
        h = self.seed + F.pad(self.lay(s).view(-1, LAID, 8, 8), (0, 0, 0, 0, 0, LAYERS[0][0] - LAID))
        for layer in self.layers:
            h = layer(h, s, self.grain)
        return self.out(h)


class Down(nn.Module):
    def __init__(self, a, b):
        super().__init__()
        self.a, self.b, self.k = nn.Conv2d(a, a, 3, 1, 1), nn.Conv2d(a, b, 3, 1, 1), nn.Conv2d(a, b, 1)

    def forward(self, x):
        y = self.b(F.leaky_relu(self.a(F.leaky_relu(x, 0.2)), 0.2))
        return F.avg_pool2d(self.k(x) + y, 2) * 0.71


class Critic(nn.Module):
    def __init__(self, w=28):
        super().__init__()
        self.i = nn.Conv2d(3, w, 3, 1, 1)
        wide = (w, 2 * w, 4 * w, 8 * w, 8 * w, 8 * w, 8 * w)
        self.d = nn.ModuleList(Down(a, b) for a, b in zip(wide[:-1], wide[1:]))
        self.near = nn.Conv2d(4 * w, 1, 1)
        self.far = nn.Linear(8 * w * 16, 1)

    def forward(self, x):
        h = self.i(x.view(-1, 3, SIDE, SIDE))
        near = 0
        for k, d in enumerate(self.d):
            h = d(h)
            if k == 1:
                near = self.near(F.leaky_relu(h, 0.2)).mean((1, 2, 3))
        return near[:, None] + self.far(F.leaky_relu(h, 0.2).flatten(1))


def shades(x):
    """0..255 light to roughly -1..1, with room for the darks."""
    return (x.float() / 255).sqrt() * 2 - 1


def distance(a, b):
    total = 0
    for k in (1, 2, 4, 8, 16):
        p, q = (a, b) if k == 1 else (F.avg_pool2d(a, k), F.avg_pool2d(b, k))
        total = total + (p - q).abs().mean()
        total = total + 0.7 * ((p[..., 1:] - p[..., :-1]) - (q[..., 1:] - q[..., :-1])).abs().mean()
        total = total + 0.7 * ((p[..., 1:, :] - p[..., :-1, :]) - (q[..., 1:, :] - q[..., :-1, :])).abs().mean()
    return total


def turned(x):
    """One of eight ways to hold each picture."""
    out = []
    for one in x:
        k = int(torch.randint(8, (1,)))
        one = torch.rot90(one, k % 4, (1, 2))
        out.append(one.flip(2) if k > 3 else one)
    return torch.stack(out)


# How like photographs: the same two hundred random filters on patches, at three scales.
class Judge:
    def __init__(self, held, device):
        g = torch.Generator().manual_seed(11)
        f = torch.randn(200, 3, 7, 7, generator=g)
        self.f = ((f - f.mean((1, 2, 3), True)) / f.flatten(1).norm(dim=1)[:, None, None, None]).to(device)
        self.held = self.sorted(held)

    @torch.no_grad()
    def sorted(self, x):
        rows = []
        for k in (1, 2, 4, 8):
            y = torch.cat([F.conv2d(F.avg_pool2d(p, k) if k > 1 else p, self.f, stride=4) for p in x.split(32)])
            y = y.permute(1, 0, 2, 3).flatten(1)
            q = torch.linspace(0.002, 0.998, 200, device=y.device)
            y = y.sort(1)[0]
            rows.append(y[:, (q * (y.shape[1] - 1)).long()])
        colour = F.avg_pool2d(x, 8).permute(1, 0, 2, 3).flatten(1).sort(1)[0]
        rows.append(colour[:, (q * (colour.shape[1] - 1)).long()].repeat(20, 1))
        return rows

    def score(self, x):
        got = self.sorted(x)
        parts = [float((a - b).abs().mean() / b.std()) for a, b in zip(got, self.held)]
        return round(sum(parts) / 5, 4), [round(p, 4) for p in parts]


def split(path):
    """Whole pictures are held out, not windows of one that was seen."""
    z = np.load(path)
    part = np.array([int(hashlib.sha1(n.encode()).hexdigest()[:4], 16) % 20 for n in z["name"]])
    x, name, part = z["x"][CHOSEN], z["name"][CHOSEN], part[CHOSEN]
    around = lambda a: np.concatenate([np.rot90(b, k, (1, 2)) for b in (a, a[:, ::-1]) for k in range(4)])
    return x[part > 1], around(x[part == 1]), around(x[part == 0]), name[part > 1]


def picture(path, *rows):
    from PIL import Image

    rows = [torch.cat(list(((r.clamp(-1, 1) + 1) / 2).square()), 2) for r in rows]
    a = torch.cat(rows, 1).permute(1, 2, 0).cpu().numpy()
    Image.fromarray(np.uint8(a * 255)).save(path, quality=90)


def between(z, n, g=None):
    i, j = (torch.randint(len(z), (n,), device=z.device, generator=g) for _ in range(2))
    a = (torch.rand(n, 1, device=z.device, generator=g) * 1.5 - 0.5).clamp(0, 1)
    return z[i] * (1 - a) + z[j] * a, torch.cat((i, j))


def train(args):
    sys.path[:0] = args.path
    from particlegan import (
        bind_formulation_records, critic_g_step_mode, get_recipe, init, scale_learning_rates, serial_autograd,
    )
    from particlegan.optim.constraint_geometry import constraint_geometry_backward
    from train import release_for

    torch.manual_seed(0)
    torch.backends.cudnn.benchmark = torch.backends.cuda.matmul.allow_tf32 = torch.backends.cudnn.allow_tf32 = True
    d, begun = "cuda", time.time()
    release = release_for("unified_v21")
    seen, valid, _, names = split(args.crops)
    x = torch.tensor(seen).permute(0, 3, 1, 2)
    held = shades(torch.tensor(valid).permute(0, 3, 1, 2)).to(d)
    judge = Judge(held, d)
    print("windows", len(x), "held", len(held), "floor", judge.score(shades(x[torch.randperm(len(x))[: len(held)]]).to(d)), flush=True)
    recipe = get_recipe("unified_v21", z_dim=LATENT, num_particles=PARTICLES, total_steps=args.steps, batch_size=BATCH,
        network_lr_horizon_cap=None)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0).to(d)
    net, critic = Painter().to(d), Critic().to(d)
    print("weights", sum(p.numel() for p in net.parameters()), sum(p.numel() for p in critic.parameters()), flush=True)
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in opt.param_groups] for opt in (gen, disc)]
    slow, rows = copy.deepcopy(net), prior.z.detach().clone()
    own = torch.randperm(len(x))[:PARTICLES]
    target = shades(x[own]).to(d)
    out = Path(args.out)
    out.mkdir(exist_ok=True)
    amp = lambda: torch.autocast("cuda", dtype=torch.bfloat16)

    def follow(k):
        with torch.no_grad():
            for a, b in zip(slow.parameters(), net.parameters(), strict=True):
                a.lerp_(b, k)
            rows.lerp_(prior.z, k)

    @torch.no_grad()
    def paint(z):
        return torch.cat([slow(p) for p in z.split(16)]).clamp(-1, 1).float()

    best, history = math.inf, []

    def report(step, tag=""):
        nonlocal best
        z, _ = between(rows, len(held), torch.Generator(d).manual_seed(5))
        m, parts = judge.score(paint(z))
        # A skin must stay the one it was: how far the particles have drifted from their windows.
        with torch.no_grad():
            back = round(float(distance(paint(rows[:64]), target[:64])), 4)
        history.append([step, m, back])
        print(tag, step, m, back, parts, round(time.time() - begun), "s", flush=True)
        if not math.isfinite(m):
            raise SystemExit("not finite")
        line = rows[3] + (rows[40] - rows[3]) * torch.linspace(0, 1, 8, device=d)[:, None]
        picture(out / "now.jpg", target[:8], paint(rows[:8]), paint(z[:8]), paint(line))
        if m + back / 4 < best and not tag:
            best = m + back / 4
            keep = dict(net=slow.state_dict(), z=rows, step=step, score=m, own=[str(names[i]) for i in own])
            torch.save(keep, out / "skin.pt")
            picture(out / "best.jpg", target[:8], paint(rows[:8]), paint(z[:8]), paint(line))
            record = dict(particlegan=release, steps=args.steps, selected=step, validation=history)
            (out / "skin.train.json").write_text(json.dumps(record))

    warm = torch.optim.Adam(
        [dict(params=net.parameters(), lr=2e-3), dict(params=[prior.z], lr=2e-2)], betas=(0.9, 0.99)
    )
    for step in range(1, args.warm + 1):
        for group, lr in zip(warm.param_groups, (2e-3, 2e-2)):
            group["lr"] = lr * min(1, step / 100) * (0.55 + 0.45 * math.cos(math.pi * step / args.warm))
        i = torch.randint(PARTICLES, (20,), device=d)
        with amp():
            y = net(prior.z[i] + 0.03 * torch.randn(20, LATENT, device=d))
        fit = distance(y.float(), target[i]) + 1e-3 * prior.z[i].square().mean()
        warm.zero_grad(set_to_none=True)
        fit.backward()
        warm.step()
        follow(0.01)
        if step in (50, 500) or step == args.warm:
            print("warm", step, round(float(fit), 4), round(time.time() - begun), "s", flush=True)
    if args.warm:
        report(0, "warm")
    for step in range(1, args.steps + 1):
        with serial_autograd():
            scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
            real = turned(shades(x[torch.randint(len(x), (BATCH,))]).to(d)).flatten(1)
            z, index = between(prior.z, BATCH)
            with amp():
                fake = net(z)
            fake = fake.float().flatten(1)
            disc.zero_grad(set_to_none=True)
            with amp():
                a, b = critic(real), critic(fake.detach())
            (loss.d_loss(a.float(), b.float()) + penalty(critic, real, fake.detach())).backward()
            disc.step()
            with critic_g_step_mode(critic):
                gen.zero_grad(set_to_none=True)
                with amp():
                    a, b = critic(fake), critic(real).detach()
                score = loss.g_loss(a.float(), b.float())
                k = torch.randint(PARTICLES, (8,), device=d)
                with amp():
                    y = net(prior.z[k])
                tie = args.tie * distance(y.float(), target[k])
                index = torch.cat((index, k))
                if hasattr(gen, "set_sampled_rows"):
                    gen.set_sampled_rows(prior.z, index)
                constraint_geometry_backward(score + tie + spread(prior.z[index.unique()]), gen, (score,))
                gen.step()
        follow(0.005)
        if step == 50:
            print(step, round(time.time() - begun), "s", torch.cuda.max_memory_allocated() >> 20, "MB", flush=True)
        if step % 250 == 0:
            report(step)
    print("SKIN DONE", best, flush=True)


def restore(folder):
    kept = torch.load(Path(folder) / "skin.pt", weights_only=True, map_location="cpu")
    net = Painter()
    net.load_state_dict(kept["net"])
    return net, kept


@torch.no_grad()
def test(args):
    """Once, on whole pictures that neither the training nor the choice of a step has seen."""
    seen, _, sealed, _ = split(args.crops)
    x = shades(torch.tensor(sealed).permute(0, 3, 1, 2)).cuda()
    judge, n = Judge(x, "cuda"), len(x)
    net, kept = restore(args.out)
    net, rows, g = net.cuda(), kept["z"].cuda(), torch.Generator("cuda").manual_seed(8)
    z, _ = between(rows, n, g)
    paint = lambda z: torch.cat([net(p) for p in z.split(16)]).clamp(-1, 1).float()
    pick = np.random.default_rng(8).integers(len(seen), size=2 * n)
    real = shades(torch.tensor(seen[pick]).permute(0, 3, 1, 2)).cuda()
    made = paint(z)
    # The floor: pictures with the mean and the spread of the real ones at every pixel of a
    # coarse grid, and as much noise as they have detail. An equation, in other words.
    small = F.avg_pool2d(real, 16).flatten(1)
    mean, spread = small.mean(0), torch.linalg.cholesky(torch.cov(small.T) + 1e-3 * torch.eye(768, device="cuda"))
    base = (mean + torch.randn(n, 768, device="cuda", generator=g) @ spread.T).view(n, 3, 16, 16)
    base = F.interpolate(base, size=SIDE, mode="bicubic")
    fine = (real - F.interpolate(F.avg_pool2d(real, 16), size=SIDE, mode="bicubic")).std()
    base = (base + fine * torch.randn_like(base)).clamp(-1, 1)
    near = lambda a: float(torch.cdist(F.avg_pool2d(a, 8).flatten(1), torch.cat([F.avg_pool2d(shades(torch.tensor(p).permute(0, 3, 1, 2)).cuda(), 8).flatten(1) for p in np.array_split(seen, 20)])).min(1)[0].median())
    out = dict(
        pictures=n,
        network=judge.score(made)[0],
        photographs_seen=judge.score(real[:n])[0],
        blend_of_two_photographs=judge.score((real[:n] + real[n:]) / 2)[0],
        gaussian=judge.score(base)[0],
        distance_to_nearest_photograph=dict(network=round(near(made), 3), unseen_photographs=round(near(x), 3)),
    )
    (Path(args.out) / "skin.test.json").write_text(json.dumps(out))
    print(json.dumps(out, indent=1))


@torch.no_grad()
def export(args):
    """SKN2: sizes, then floats (particles, the mean light of each, first picture, scales, biases), then int8 weights."""
    net, kept = restore(args.out)
    z = kept["z"]
    light = torch.cat([net(p) for p in z.split(16)]).clamp(-1, 1).add(1).div(2).square()
    # Where half of a photograph was black, half of the hall would be. Those only taught.
    black = (F.avg_pool2d(light, 8).amax(1).flatten(1) < 0.03).float().mean(1)
    keep = black < 0.35
    z, tint = z[keep].clone(), light.mean((2, 3))[keep]
    head = struct.pack("<4s6H", b"SKN2", len(z), LATENT, STYLE, len(LAYERS), LAYERS[0][0], LAID)
    head += b"".join(struct.pack("<3H", *x) for x in LAYERS)
    head += b"\0" * (-len(head) % 4)
    floats, whole = [z.numpy(), tint.numpy(), net.seed[0].numpy()], []

    def add(weight, bias):
        flat = weight.flatten(1)
        size = flat.abs().amax(1).clamp_min(1e-9) / 127
        q = torch.round(flat / size[:, None]).clamp(-127, 127)
        floats.extend((size.numpy(), bias.numpy()))
        whole.append(q.to(torch.int8).numpy())
        weight.copy_((q * size[:, None]).view_as(weight))

    floats += [x.grit.numpy() for x in net.layers]
    whole.append((net.grain * 40).to(torch.int8).numpy())
    for layer in (net.a, net.b, *(x.style for x in net.layers), net.lay, net.out):
        add(layer.weight, layer.bias)
    for layer in net.layers:
        add(layer.weight, layer.bias)
    data = head + b"".join(np.asarray(v).astype("<f4").tobytes() for v in floats)
    data += b"".join(v.tobytes() for v in whole)
    to = Path(args.to)
    to.mkdir(parents=True, exist_ok=True)
    (to / "fractal.skn").write_bytes(data)
    y = net(z[7:8])[0]
    record = dict(
        name="fractal", format="SKN2", recipe="unified_v21", count=len(z), z_dim=LATENT, picture=[3, SIDE, SIDE],
        **json.loads((Path(args.out) / "skin.train.json").read_text()),
        **({"held_out": json.loads(p.read_text())} if (p := Path(args.out) / "skin.test.json").exists() else {}),
        sources="training/dark/fractal.md", sha256=hashlib.sha256(data).hexdigest(),
        reference=dict(row=7, every=31, values=[round(float(v), 3) for v in y[:, ::31, ::31].flatten()]),
    )
    (to / "fractal.json").write_text(json.dumps(record, indent=1) + "\n")
    print(len(data), record["sha256"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    a = sub.add_parser("train")
    a.add_argument("crops")
    a.add_argument("out")
    a.add_argument("--steps", type=int, default=1500)
    a.add_argument("--warm", type=int, default=14000)
    a.add_argument("--tie", type=float, default=4.0)
    a.add_argument("--path", nargs="*", default=[])
    b = sub.add_parser("test")
    b.add_argument("out")
    b.add_argument("crops")
    c = sub.add_parser("export")
    c.add_argument("out")
    c.add_argument("to")
    args = parser.parse_args()
    dict(train=train, test=test, export=export)[args.command](args)

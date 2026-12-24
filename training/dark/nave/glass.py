"""Stained glass painted by a small convolutional ParticleGAN.

    python glass.py train WORK TAG [steps]     # WORK/glass.npz from prepare.py
    python glass.py export WORK TAG OUT        # OUT/nave-glass.{bin,json}
    python glass.py compare WORK TAG           # with windows it has never seen

One particle paints half of a window cell, 128 x 64 texels: the colour of the
glass, and the distance to the nearest lead. The scene mirrors it. Each particle
belongs to one real piece of a real window, which the network has to be able to
paint back, and the critic judges what lies between two similar ones.
"""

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

HIGH, WIDE, OUT = 128, 64, 4
Z, STYLE, N, SEED = 24, 160, 1024, 24
WIDTHS = (176, 144, 112, 72, 56, 32, 32)
TWICE = (0, 1, 1, 1, 0, 1, 0)


class Painter(nn.Module):
    def __init__(self):
        super().__init__()
        self.a = nn.Linear(Z, STYLE)
        self.b = nn.Linear(STYLE, STYLE)
        self.s = nn.Linear(STYLE, SEED * 32)
        before = (SEED, *WIDTHS[:-1])
        self.c = nn.ModuleList(nn.Conv2d(i, o, 3, 1, 1) for i, o in zip(before, WIDTHS))
        self.g = nn.ModuleList(nn.Linear(STYLE, 2 * w) for w in WIDTHS)
        self.o = nn.Conv2d(WIDTHS[-1], OUT, 3, 1, 1)

    def forward(self, z):
        s = F.leaky_relu(self.b(F.leaky_relu(self.a(z), 0.2)), 0.2)
        h = self.s(s).view(-1, SEED, 8, 4)
        for conv, gain, twice in zip(self.c, self.g, TWICE):
            if twice:
                h = F.interpolate(h, scale_factor=2, mode="nearest")
            shift, scale = gain(s)[:, :, None, None].chunk(2, 1)
            h = conv(h)
            h = h / (h.square().mean(1, True) + 1e-4).sqrt()
            h = F.leaky_relu(h * (1 + scale) + shift, 0.2)
        return torch.sigmoid(self.o(h))


class Down(nn.Module):
    def __init__(self, a, b):
        super().__init__()
        self.a, self.b, self.k = nn.Conv2d(a, b, 3, 1, 1), nn.Conv2d(b, b, 3, 1, 1), nn.Conv2d(a, b, 1)

    def forward(self, x):
        y = self.b(F.leaky_relu(self.a(F.leaky_relu(x, 0.2)), 0.2))
        return F.avg_pool2d(self.k(x) + y, 2) * 0.71


class Critic(nn.Module):
    """Looks at small places and at the whole."""

    def __init__(self, w=48):
        super().__init__()
        self.i = nn.Conv2d(OUT + 1, w, 3, 1, 1)
        self.d = nn.ModuleList((Down(w, 2 * w), Down(2 * w, 3 * w), Down(3 * w, 4 * w), Down(4 * w, 5 * w)))
        self.near = nn.ModuleList((nn.Conv2d(3 * w, 1, 1), nn.Conv2d(4 * w, 1, 1)))
        self.all = nn.Sequential(nn.Linear(5 * w * 32, 256), nn.LeakyReLU(0.2), nn.Linear(256, 1))

    def forward(self, x):
        x = x.view(-1, OUT, HIGH, WIDE) * 2 - 1
        h = self.i(torch.cat((x, (3 * x[:, 3:]).clamp(-1, 1)), 1))
        h = self.d[1](self.d[0](h))
        out = self.near[0](F.leaky_relu(h, 0.2)).mean((1, 2, 3))
        h = self.d[2](h)
        out = out + self.near[1](F.leaky_relu(h, 0.2)).mean((1, 2, 3))
        h = F.leaky_relu(self.d[3](h), 0.2)
        return (out[:, None] + self.all(h.flatten(1)))


def crops(data, split, count, seed, device):
    """Pieces of the photographs, turned, mirrored and a little nearer or farther."""
    g = np.random.default_rng(seed)
    names = [k for k in data if k.startswith(split) and not k.endswith("_good")]
    out, home = [], []
    share = np.diff(np.round(np.linspace(0, count, len(names) + 1))).astype(int)
    for k, many in zip(names, share):
        im = torch.tensor(data[k], device=device).permute(2, 0, 1)[None].float() / 255
        good = data[k + "_good"].astype(np.float64).ravel()
        _, _, h, w = im.shape
        for part in range(0, many, 256):
            n = min(256, many - part)
            at = g.choice(len(good), n, p=good / good.sum())
            zoom, half = g.uniform(0.75, 1.3, n), g.integers(4, size=n) * np.pi / 2 + g.normal(0, 0.12, n)
            flip = g.choice((-1.0, 1.0), n)
            c, s = np.cos(half) / zoom, np.sin(half) / zoom
            # Pixels of the photograph for one texel of the crop.
            a = np.stack((c * flip * WIDE / w, -s * HIGH / w, 2 * (at % w + 0.5) / w - 1, s * flip * WIDE / h, c * HIGH / h, 2 * (at // w + 0.5) / h - 1), 1)
            grid = F.affine_grid(torch.tensor(a, dtype=torch.float32, device=device).view(n, 2, 3), (n, 4, HIGH, WIDE), align_corners=False)
            v = F.grid_sample(im.expand(n, -1, -1, -1), grid, padding_mode="reflection", align_corners=False)
            out.append((255 * v).round().byte())
            home += [int(k.split("_")[1])] * n
    return torch.cat(out), np.array(home)


def small(v):
    v = v.float() / 255 if v.dtype == torch.uint8 else v
    lit = v[:, :3] * ((v[:, 3:] - 0.5) * 5 + 0.3).clamp(0, 1)
    return F.avg_pool2d(lit, 16).flatten(1)


def back(f, y):
    total = 0
    for k in (1, 2, 4):
        a, b = (f, y) if k == 1 else (F.avg_pool2d(f, k), F.avg_pool2d(y, k))
        d = (a - b) * torch.tensor((1, 1, 1, 1.6), device=a.device)[None, :, None, None]
        total = total + d.abs().mean() + 0.7 * ((d[..., 1:] - d[..., :-1]).abs().mean() + (d[..., 1:, :] - d[..., :-1, :]).abs().mean())
    return total


def stats(v):
    """Colour, how much is lead, how fine the pieces are, how sharp the paint is."""
    v = v.float() / 255 if v.dtype == torch.uint8 else v
    rgb, line = v[:, :3], v[:, 3]
    top, low = rgb.amax(1), rgb.amin(1)
    lead = (line < 0.5).float()
    cuts = ((lead[:, 1:] != lead[:, :-1]).float().mean((1, 2)) + (lead[:, :, 1:] != lead[:, :, :-1]).float().mean((1, 2))) / 2
    step = (rgb[..., 1:] - rgb[..., :-1]).abs().mean(1).flatten(1)
    parts = [rgb.mean((2, 3)), rgb.std((2, 3)), (top - low).mean((1, 2))[:, None], (top - low).std((1, 2))[:, None], lead.mean((1, 2))[:, None], cuts[:, None],
             step.mean(1, True), torch.quantile(step, 0.95, dim=1)[:, None], (line > 0.95).float().mean((1, 2))[:, None]]
    return torch.cat(parts, 1).cpu().numpy()


def judge(v, held, bank, base):
    a, b = stats(v), stats(held)
    q = np.linspace(0, 1, 41)
    shape = np.abs(np.quantile(a, q, 0) - np.quantile(b, q, 0)).mean(0) / (b.std(0) + 1e-6)
    far = torch.cdist(small(v), bank).min(1)[0].median().item() / base
    return dict(shape=round(float(shape.mean()), 4), lead=round(float(np.median(a[:, 9]) / np.median(b[:, 9])), 2), sharp=round(float(np.median(a[:, 11]) / np.median(b[:, 11])), 2), new=round(far, 2))


def show(v):
    v = v.float() / 255 if v.dtype == torch.uint8 else v
    edge = ((v[:, 3:] - 0.5) * 6 + 0.2).clamp(0, 1)
    im = (v[:, :3] ** 1.5 * edge).cpu().permute(0, 2, 3, 1).numpy()
    return np.concatenate((im, im[:, :, ::-1]), 2)


def train(work, tag, steps):
    sys.path.insert(0, str(Path.home() / ".cache/midwinter-train/pg"))
    from particlegan import bind_formulation_records, critic_g_step_mode, get_recipe, init, scale_learning_rates, serial_autograd
    from particlegan.optim.constraint_geometry import constraint_geometry_backward
    from PIL import Image

    device, begun = "cuda", time.time()
    torch.manual_seed(0)
    torch.backends.cudnn.benchmark = True
    data = dict(np.load(work / "glass.npz"))
    real, _ = crops(data, "train", 24000, 1, device)
    held, _ = crops(data, "valid", 512, 2, device)
    look = small(real)
    base = torch.cdist(small(held), look).min(1)[0].median().item()
    recipe = get_recipe("unified_v21", z_dim=Z, num_particles=N, total_steps=steps, batch_size=32)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0).to(device)
    net, critic = Painter().to(device), Critic().to(device)
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    own = torch.randperm(len(real), device=device)[:N]
    mine, looks = real[own], look[own]
    kin = torch.cdist(looks, looks).topk(9, largest=False)[1][:, 1:]
    slow, rows = copy.deepcopy(net), prior.z.detach().clone()
    rates = [[p["lr"] for p in o.param_groups] for o in (gen, disc)]
    best, history = math.inf, []

    def blend(z, n, g=None):
        i = torch.randint(N, (n,), device=device, generator=g)
        j = kin[i, torch.randint(8, (n,), device=device, generator=g)]
        a = (torch.rand(n, 1, device=device, generator=g) * 1.2 - 0.2).clamp(0, 0.6)
        return z[i] * (1 - a) + z[j] * a, i, j

    def follow(k):
        with torch.no_grad():
            for a, b in zip(slow.parameters(), net.parameters()):
                a.lerp_(b, k)
            rows.lerp_(prior.z, k)

    @torch.no_grad()
    def report(step):
        nonlocal best
        z, i, j = blend(rows, 512, torch.Generator(device).manual_seed(5))
        made = torch.cat([slow(p) for p in z.split(64)])
        m = judge(made, held, look, base)
        history.append([step, m])
        print(tag, step, m, round(time.time() - begun), "s", flush=True)
        k = torch.arange(12, device=device) * 80 + 7
        walk = torch.cat([slow(rows[k[:3]] * (1 - a) + rows[kin[k[:3], 0]] * a) for a in torch.linspace(0, 1, 4).tolist()]).view(4, 3, OUT, HIGH, WIDE).transpose(0, 1).flatten(0, 1)
        lines = [show(mine[k]), show(slow(rows[k])), show(made[:12]), show(made[12:24]), show(walk)]
        Image.fromarray(np.uint8(255 * np.concatenate([np.concatenate(list(r), 1) for r in lines]))).save(work / f"{tag}.jpg", quality=90)
        kept = dict(net=slow.state_dict(), z=rows, kin=kin, own=own, step=step, score=m, history=history, steps=steps)
        if step and m["shape"] < best:
            best = m["shape"]
            torch.save(kept, work / f"{tag}.pt")
        torch.save(kept, work / f"{tag}-last.pt")

    print(tag, "weights", sum(p.numel() for p in net.parameters()), "crops", len(real), "real", judge(held, held, look, base), flush=True)
    warm = 7000
    first = torch.optim.Adam([dict(params=net.parameters(), lr=2e-3), dict(params=[prior.z], lr=2e-2)], betas=(0.9, 0.99))
    for step in range(1, warm + 1):
        for g, lr in zip(first.param_groups, (2e-3, 2e-2)):
            g["lr"] = lr * min(1, step / 100) * (0.55 + 0.45 * math.cos(math.pi * step / warm))
        i = torch.randint(N, (64,), device=device)
        z = prior.z[i]
        score = back(net(z + 0.05 * torch.randn_like(z)), mine[i].float() / 255) + 1e-3 * z.square().mean()
        first.zero_grad(set_to_none=True)
        score.backward()
        first.step()
        follow(0.01)
        if step % 1000 == 0:
            print("warm", step, round(float(score), 4), round(time.time() - begun), "s", flush=True)
    report(0)
    for step in range(1, steps + 1):
        with serial_autograd():
            scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
            z, i, j = blend(prior.z, 32)
            fake = net(z).flatten(1)
            y = real[torch.randint(len(real), (32,), device=device)].float().flatten(1) / 255
            disc.zero_grad(set_to_none=True)
            (loss.d_loss(critic(y), critic(fake.detach())) + penalty(critic, y, fake.detach())).backward()
            disc.step()
            with critic_g_step_mode(critic):
                gen.zero_grad(set_to_none=True)
                score = loss.g_loss(critic(fake), critic(y).detach())
                k = torch.randint(N, (16,), device=device)
                tie = 3 * back(net(prior.z[k]), mine[k].float() / 255)
                index = torch.cat((i, j, k))
                if hasattr(gen, "set_sampled_rows"):
                    gen.set_sampled_rows(prior.z, index)
                constraint_geometry_backward(score + tie + spread(prior.z[index.unique()]), gen, (score,))
                gen.step()
        follow(0.005)
        if step % 1000 == 0 or step == steps:
            report(step)


def compare(work, tag):
    """Windows held back until now, against the network, a plain model of the same size of code, and a replay."""
    device = "cuda"
    data = dict(np.load(work / "glass.npz"))
    real, _ = crops(data, "train", 24000, 1, device)
    held, _ = crops(data, "test", 1024, 3, device)
    look = small(real)
    base = torch.cdist(small(held), look).min(1)[0].median().item()
    kept = torch.load(work / f"{tag}.pt", weights_only=True, map_location=device)
    net = Painter().to(device)
    net.load_state_dict(kept["net"])
    g = torch.Generator(device).manual_seed(9)
    z, kin, n = kept["z"], kept["kin"], 1024
    i = torch.randint(N, (n,), device=device, generator=g)
    a = torch.rand(n, 1, device=device, generator=g) * 0.5
    j = kin[i, torch.randint(8, (n,), device=device, generator=g)]
    rows = dict(other_windows=real[torch.randint(len(real), (n,), device=device, generator=g)])
    with torch.no_grad():
        rows["network"] = torch.cat([net(p) for p in (z[i] * (1 - a) + z[j] * a).split(64)])
    flat = real[torch.randperm(len(real), device=device, generator=g)[:5000]].float().flatten(1) / 255
    mean = flat.mean(0)
    _, size, axes = torch.pca_lowrank(flat - mean, 256, niter=3)
    for width in (Z, 256):
        code = torch.randn(n, width, device=device, generator=g) * size[:width] / math.sqrt(len(flat) - 1)
        rows[f"gaussian_{width}"] = (mean + code @ axes[:, :width].T).clamp(0, 1).view(n, OUT, HIGH, WIDE)
    mine = real[kept["own"]]
    # The mean of two real crops: what a cross-fade in place of a walk would show.
    rows["cross_fade"] = (mine[i].float() * 0.5 + mine[j].float() * 0.5) / 255
    for name, v in rows.items():
        print(f"{name:14}", judge(v, held, look, base), flush=True)


def export(work, tag, out):
    kept = torch.load(work / f"{tag}.pt", weights_only=True, map_location="cpu")
    net = Painter()
    net.load_state_dict(kept["net"])
    z = kept["z"].float()
    floats, tiles = [z.numpy()], []
    for layer in (net.a, net.b, net.s, *net.g, *net.c, net.o):
        w = layer.weight.detach().flatten(1)
        size = w.abs().max(1)[0].clamp_min(1e-9) / 127
        whole = torch.round(w / size[:, None]).to(torch.int8)
        floats += [size.numpy(), layer.bias.detach().numpy()]
        tiles.append(whole.numpy())
        layer.weight.data = (whole * size[:, None]).view_as(layer.weight)
    with torch.no_grad():
        made = torch.cat([net(p) for p in z.split(64)])
    # What the scene needs to choose by: the light of each particle, and its kin.
    lit = made[:, :3].square() * ((made[:, 3:] - 0.5) * 6 + 0.2).clamp(0, 1)
    mean = lit.mean((2, 3))
    kin = kept["kin"].numpy().astype("<u2")
    head = struct.pack("<4s6H", b"PGNG", N, Z, STYLE, SEED, kin.shape[1], len(WIDTHS))
    head += struct.pack(f"<{2 * len(WIDTHS)}H", *WIDTHS, *TWICE)
    body = b"".join(np.asarray(v).astype("<f4").tobytes() for v in floats)
    data = head + body + np.uint8(255 * mean.sqrt().numpy() + 0.5).tobytes() + b"\0" * (-3 * N % 4) + kin.tobytes() + b"".join(t.tobytes() for t in tiles)
    info = dict(name="nave-glass", recipe="unified_v21", particlegan="da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8", format="PGNG", count=N, z_dim=Z, block=[OUT, HIGH, WIDE],
                data="CC0 photographs of stained glass, see training/dark/nave.md", steps=kept["steps"], selected=kept["step"], validation=kept["history"],
                reference=[dict(row=r, values=[round(float(v), 5) for v in made[r].flatten()[::1171]]) for r in (3, 517)], sha256=hashlib.sha256(data).hexdigest())
    out.mkdir(parents=True, exist_ok=True)
    (out / "nave-glass.bin").write_bytes(data)
    (out / "nave-glass.json").write_text(json.dumps(info, indent=1) + "\n")
    print(len(data), "bytes", info["sha256"])


if __name__ == "__main__":
    work = Path(sys.argv[2])
    if sys.argv[1] == "train":
        train(work, sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 16000)
    elif sys.argv[1] == "compare":
        compare(work, sys.argv[3])
    else:
        export(work, sys.argv[3], Path(sys.argv[4]))

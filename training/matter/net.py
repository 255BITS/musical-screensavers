"""The painter, its critic, training, measuring and export. See matter.py."""

import copy
import os
import hashlib
import json
import math
import struct
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from matter import CELL, COND, EM, N, NAMES, NOISE, OUT, SIZE, STRIDES, STYLE, WIDTHS, Z, condition

if os.environ.get("THREADS"):
    torch.set_num_threads(int(os.environ["THREADS"]))
DEV = os.environ.get("DEV", "cuda")
TIE = float(os.environ.get("TIE", "0.3"))  # how hard each particle is held, coarsely, to its own crop

FINE = 4  # strides from this one on see the noise field, finer ones see the grain


def inputs(i):
    """Planes that layer i reads."""
    n = WIDTHS[i - 1] if i else 0
    if i == 0 or STRIDES[i] != STRIDES[i - 1]:
        n += COND + (NOISE if STRIDES[i] >= FINE else 1)
    return n


def grid(field, stride, high, wide):
    """The noise field, given at the corners of CELL-pixel cells, at the texels of one stride."""
    b, _, gh, gw = field.shape
    y = (torch.arange(high // stride, device=field.device) + 0.5) * stride / CELL
    x = (torch.arange(wide // stride, device=field.device) + 0.5) * stride / CELL
    at = torch.stack(torch.meshgrid(2 * y / (gh - 1) - 1, 2 * x / (gw - 1) - 1, indexing="ij")[::-1], -1)
    mixed = F.grid_sample(field, at.expand(b, -1, -1, -1), align_corners=True, padding_mode="border")
    # Keep it as strong between the corners as at them, or the cells show.
    s, t = (x % 1)[None], (y % 1)[:, None]
    return mixed / ((s * s + (1 - s) ** 2) * (t * t + (1 - t) ** 2)).sqrt()


def pad(x):
    return F.pad(x, (1, 1, 1, 1), mode="replicate")


class Painter(nn.Module):
    """Fully convolutional: any size that is a multiple of CELL."""

    def __init__(self):
        super().__init__()
        self.a = nn.Linear(Z, STYLE)
        self.b = nn.Linear(STYLE, STYLE)
        self.c = nn.ModuleList(nn.Conv2d(inputs(i), w, 3) for i, w in enumerate(WIDTHS))
        self.g = nn.ModuleList(nn.Linear(STYLE, 2 * w) for w in WIDTHS)
        self.o = nn.Conv2d(WIDTHS[-1], OUT, 3)

    def forward(self, z, cond, field, grain):
        s = F.leaky_relu(self.b(F.leaky_relu(self.a(z), 0.2)), 0.2)
        high, wide = cond.shape[2:]
        h = None
        for i, (conv, gain, stride) in enumerate(zip(self.c, self.g, STRIDES)):
            if i == 0 or stride != STRIDES[i - 1]:
                near = [F.avg_pool2d(cond, stride) if stride > 1 else cond]
                if stride >= FINE:
                    near.append(grid(field, stride, high, wide))
                else:  # as strong at every scale
                    near.append(F.avg_pool2d(grain, stride) * stride if stride > 1 else grain)
                if h is not None:
                    near.insert(0, F.interpolate(h, scale_factor=2, mode="bilinear", align_corners=False))
                h = torch.cat(near, 1)
            shift, scale = gain(s)[:, :, None, None].chunk(2, 1)
            h = conv(pad(h))
            h = h / (h.square().mean(1, True) + 1e-4).sqrt()
            h = F.leaky_relu(h * (1 + scale) + shift, 0.2)
        return torch.sigmoid(self.o(pad(h)))


class Down(nn.Module):
    def __init__(self, a, b):
        super().__init__()
        self.a, self.b, self.k = nn.Conv2d(a, b, 3, 1, 1), nn.Conv2d(b, b, 3, 1, 1), nn.Conv2d(a, b, 1)

    def forward(self, x):
        y = self.b(F.leaky_relu(self.a(F.leaky_relu(x, 0.2)), 0.2))
        return F.avg_pool2d(self.k(x) + y, 2) * 0.71


class Critic(nn.Module):
    """Sees the picture together with the condition, at small places and whole."""

    def __init__(self, w=32):
        super().__init__()
        self.i = nn.Conv2d(OUT + COND, w, 3, 1, 1)
        self.d = nn.ModuleList((Down(w, 2 * w), Down(2 * w, 3 * w), Down(3 * w, 4 * w), Down(4 * w, 4 * w)))
        self.near = nn.ModuleList((nn.Conv2d(2 * w, 1, 1), nn.Conv2d(3 * w, 1, 1), nn.Conv2d(4 * w, 1, 1)))
        self.fine = nn.Sequential(nn.LeakyReLU(0.2), nn.Conv2d(w, w, 3, 1, 1), nn.LeakyReLU(0.2), nn.Conv2d(w, 1, 1))
        self.all = nn.Sequential(nn.Linear(4 * w * 16, 192), nn.LeakyReLU(0.2), nn.Linear(192, 1))

    def forward(self, x, cond):
        h = self.i(torch.cat((2 * x - 1, cond), 1))
        out = self.fine(h).mean((1, 2, 3))
        for k, down in enumerate(self.d):
            h = down(h)
            if k < 3:
                out = out + self.near[k](F.leaky_relu(h, 0.2)).mean((1, 2, 3))
        return out[:, None] + self.all(F.leaky_relu(h, 0.2).flatten(1))


# What conditional transport compares: the look at each distance from the line,
# given where the line runs.


def look(x, cond):
    d = torch.where(cond[:, 1].abs() < 1, 4 * cond[:, 1], (EM / 2) * cond[:, 0])  # pixels
    soft = lambda low, high: ((d - low).clamp(-0.5, 0.5) + 0.5) * ((high - d).clamp(-0.5, 0.5) + 0.5)
    out = []
    for low, high in ((3, 99), (0, 3), (-4, 0), (-12, -4), (-99, -12)):
        w = soft(low, high)[:, None]
        out.append((x * w).sum((2, 3)) / (w.sum((2, 3)) + 16))
    return torch.cat(out, 1)


def context(cond):
    return F.avg_pool2d(cond[:, :1], cond.shape[-1] // 4).flatten(1)


def noise(n, high, wide, g=None, device=DEV):
    """The field that drifts and the grain, one number a pixel, that the paper has."""
    field = torch.randn(n, NOISE, high // CELL + 1, wide // CELL + 1, device=device, generator=g)
    return field, torch.randn(n, 1, high, wide, device=device, generator=g)


class Crops:
    def __init__(self, work, split, device):
        data = np.load(Path(work) / "crops.npz")
        self.x = torch.from_numpy(data[split]).to(device)
        self.c = torch.from_numpy(data[split + "_cond"]).to(device)

    def __len__(self):
        return len(self.x)

    def __call__(self, i, turn=False):
        x, c = self.x[i].float() / 255, self.c[i].float() / 127
        if turn:  # a quarter turn and a mirroring keep the pair true
            k = int(torch.randint(8, (1,)))
            if k & 4:
                x, c = x.flip(-1), c.flip(-1)
            x, c = torch.rot90(x, k & 3, (2, 3)), torch.rot90(c, k & 3, (2, 3))
        return x, c


# Measures.


def agreement(x, cond):
    """How well color alone separates the line from its surround: median area under the curve."""
    d = 4 * cond[:, 1]
    out = []
    for v, m in zip(x[:, :3], d):
        v, m = v.flatten(1).T, m.flatten()
        inside, ring = m > 0.5, (m < -0.5) & (m > -4)
        if inside.sum() < 20 or ring.sum() < 20:
            continue
        a, b = v[inside], v[ring]
        both = torch.cov(a.T) + torch.cov(b.T) + 1e-3 * torch.eye(3, device=v.device)
        way = torch.linalg.solve(both, a.mean(0) - b.mean(0))
        pa, pb = a @ way, (b @ way).sort().values
        out.append(float(torch.searchsorted(pb, pa).float().mean()) / len(pb))
    return float(np.median(out)) if out else 0.0


def features(x, cond, g):
    """Structure-wise look, color statistics, and random views of small patches."""
    patches = F.unfold(x[:, :3], 5, stride=3).transpose(1, 2).reshape(-1, 75)
    pick = torch.randint(len(patches), (20000,), device=x.device, generator=g)
    return look(x, cond), patches[pick] - 0.0


def swd(a, b, g, n=128):
    way = torch.randn(a.shape[1], n, device=a.device, generator=g)
    way = way / way.norm(dim=0)
    a, b = (a @ way).sort(0).values, (b @ way).sort(0).values
    q = torch.linspace(0, 1, 256, device=a.device)
    return float((torch.quantile(a, q, 0) - torch.quantile(b, q, 0)).abs().mean())


def distance(x, c, y, d, g):
    """Distance from fakes (x, c) to reals (y, d): by distance from the line, and by patches."""
    fa, pa = features(x, c, g)
    fb, pb = features(y, d, g)
    spread = fb.std(0) + 0.02
    return swd(fa / spread, fb / spread, g), swd(pa, pb, g)


@torch.no_grad()
def paint(net, z, cond, g=None):
    return torch.cat([net(a, b, *noise(len(a), *b.shape[2:], g, b.device)) for a, b in zip(z.split(64), cond.split(64))])


@torch.no_grad()
def judge(net, rows, real, held, seed=5):
    g = torch.Generator(rows.device).manual_seed(seed)
    n = min(512, len(held) // 2)
    order = torch.randperm(len(held), device=rows.device, generator=g)
    y, c = held(order[:n])
    other, oc = held(order[n : 2 * n])
    z = rows[torch.randint(len(rows), (n,), device=rows.device, generator=g)]
    x = paint(net, z, c, g)
    base = distance(other, oc, y, c, g)
    mine = distance(x, c, y, c, g)
    z2 = rows[torch.randint(len(rows), (64,), device=rows.device, generator=g)]
    a, b = paint(net, z[:64], c[:64], g), paint(net, z2, c[:64], g)
    spread = float((a - b)[:, :3].abs().mean() / (y[:64] - other[:64])[:, :3].abs().mean())
    f = noise(64, SIZE, SIZE, g, rows.device)
    drift = float((net(z[:64], c[:64], *f) - net(z[:64], c[:64], noise(64, SIZE, SIZE, g, rows.device)[0], f[1]))[:, :3].abs().mean())
    return dict(
        by_distance=round(mine[0] / base[0], 2),
        patches=round(mine[1] / base[1], 2),
        agree=round(agreement(x, c), 3),
        agree_real=round(agreement(y, c), 3),
        spread=round(spread, 2),
        drift=round(drift, 3),
    )


# The sheet to look at.


def picture(v):
    return np.uint8(255 * v[:3].permute(1, 2, 0).clamp(0, 1).cpu().numpy())


def plates(work, device):
    path = Path(work) / "titles.npz"
    if not path.exists():
        return []
    data = np.load(path)
    return [torch.from_numpy(data[k]).float()[None].to(device) / 127 for k in sorted(data.files)]


@torch.no_grad()
def sheet(net, rows, held, titles, path, seed=3):
    from PIL import Image

    g = torch.Generator(rows.device).manual_seed(seed)
    i = torch.arange(16, device=rows.device) * (len(held) // 16)
    y, c = held(i)
    z = rows[torch.randint(len(rows), (48,), device=rows.device, generator=g)]
    lines = [(c[:, :1].repeat(1, 3, 1, 1) + 1) / 2, y[:, :3]]
    for k in range(3):
        lines.append(paint(net, z[16 * k : 16 * k + 16], c, g)[:, :3])
    lines.append(paint(net, z[:16], c, g)[:, 4:].repeat(1, 3, 1, 1))
    top = np.concatenate([np.concatenate([picture(v) for v in row], 1) for row in lines], 0)
    top = np.array(Image.fromarray(top).resize((top.shape[1] * 2, top.shape[0] * 2), Image.NEAREST))
    wide = top.shape[1]
    out = [top]
    for n, cond in enumerate(titles):
        for k in range(2 if n == 0 else 1):
            made = picture(paint(net, z[n * 3 + k : n * 3 + k + 1], cond, g)[0])
            line = np.zeros((made.shape[0] + 8, wide, 3), np.uint8)
            line[4:-4, : min(wide, made.shape[1])] = made[:, :wide]
            out.append(line)
    Image.fromarray(np.concatenate(out, 0)).save(path, quality=92)


# Training.


def train(work, tag, steps="3000", until="", warm="1500"):
    """Run to step `until` of `steps`. Run it again to go on: a run on a shared
    card has to stay under twenty minutes."""
    from particlegan import bind_formulation_records, critic_g_step_mode, get_recipe, init, scale_learning_rates, serial_autograd

    steps, warm = int(steps), int(warm)
    until = int(until or steps)
    device, begun, work = DEV, time.time(), Path(work)
    torch.manual_seed(0)
    real, held = Crops(work, "train", device), Crops(work, "held", device)
    titles = plates(work, device)
    recipe = get_recipe("unified_v22", z_dim=Z, num_particles=N, total_steps=steps, batch_size=32)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0).to(device)
    net, critic = Painter().to(device), Critic().to(device)
    print(tag, "painter weights", sum(p.numel() for p in net.parameters()), "crops", len(real), "held", len(held), flush=True)

    # A cheap warm-up: each particle learns to paint one real crop back, coarsely,
    # so that the particles start as different stuff and the line is already held.
    own = torch.randperm(len(real), device=device)[:N]
    state = work / f"{tag}-state.pt"
    # Not weights_only: the recipe keeps records of its own in the optimizers.
    saved = torch.load(state, weights_only=False, map_location=device) if state.exists() else None
    start = saved["step"] if saved else 0
    if saved:
        warm = 0
    first = torch.optim.Adam([dict(params=net.parameters(), lr=3e-3), dict(params=[prior.z], lr=2e-2)], betas=(0.9, 0.99))

    def tie(k, z):
        y, c = real(own[k])
        x = net(z, c, *noise(len(k), SIZE, SIZE, device=device))
        coarse = (F.avg_pool2d(x, 4) - F.avg_pool2d(y, 4)).abs().mean()
        return coarse, (x - y).abs().mean()

    for step in range(1, warm + 1):
        for group, lr in zip(first.param_groups, (3e-3, 2e-2)):
            group["lr"] = lr * min(1, step / 100) * (0.55 + 0.45 * math.cos(math.pi * step / warm))
        k = torch.randint(N, (32,), device=device)
        coarse, fine = tie(k, prior.z[k])
        score = coarse + 0.5 * fine + 1e-3 * prior.z[k].square().mean()
        first.zero_grad(set_to_none=True)
        score.backward()
        first.step()
        if step % 250 == 0:
            print("warm", step, round(float(score), 4), round(time.time() - begun), "s", flush=True)
    if not saved:
        with torch.no_grad():
            prior.z.sub_(prior.z.mean(0)).div_(prior.z.std(0) + 1e-6)

    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in o.param_groups] for o in (gen, disc)]
    slow, rows = copy.deepcopy(net), prior.z.detach().clone()
    history = []
    if saved:
        net.load_state_dict(saved["net"])
        critic.load_state_dict(saved["critic"])
        with torch.no_grad():
            prior.z.copy_(saved["prior"])
        gen.load_state_dict(saved["gen"])
        disc.load_state_dict(saved["disc"])
        slow.load_state_dict(saved["slow"])
        rows.copy_(saved["rows"])
        history = saved["history"]
        print("going on from step", start, flush=True)

    def follow(k):
        with torch.no_grad():
            for a, b in zip(slow.parameters(), net.parameters()):
                a.lerp_(b, k)
            rows.lerp_(prior.z, k)

    def report(step):
        m = judge(slow, rows, real, held)
        history.append([step, m])
        print(tag, step, json.dumps(m), round(time.time() - begun), "s", flush=True)
        sheet(slow, rows, held, titles, work / f"{tag}-{step:05d}.jpg")
        torch.save(dict(net=slow.state_dict(), z=rows, step=step, history=history, steps=steps), work / f"{tag}-{step:05d}.pt")
        torch.save(dict(net=slow.state_dict(), z=rows, step=step, history=history, steps=steps), work / f"{tag}.pt")

    if not saved:
        report(0)
    for step in range(start + 1, until + 1):
        with serial_autograd():
            scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
            y, c = real(torch.randint(len(real), (32,), device=device), turn=True)
            i = torch.randint(N, (32,), device=device)
            x = net(prior.z[i], c, *noise(32, SIZE, SIZE, device=device))
            disc.zero_grad(set_to_none=True)
            (loss.d_loss(critic(y, c), critic(x.detach(), c)) + penalty(critic, y, x.detach(), c)).backward()
            disc.step()
            with critic_g_step_mode(critic):
                gen.zero_grad(set_to_none=True)
                score = loss.g_loss(critic(x, c), critic(y, c).detach(), transport_inputs=(look(x, c), look(y, c), context(c)))
                k = torch.randint(N, (8,), device=device)
                coarse, _ = tie(k, prior.z[k])
                index = torch.cat((i, k))
                if hasattr(gen, "set_sampled_rows"):
                    gen.set_sampled_rows(prior.z, index)
                aux = recipe.prior_reg * spread(prior.z[index.unique()]) + TIE * coarse
                if hasattr(gen, "backward_with_protected"):
                    gen.backward_with_protected(score, aux)
                else:
                    (score + aux).backward()
                gen.step()
        follow(0.01)
        if step % 100 == 0:
            print("step", step, "g", round(float(score), 3), "tie", round(float(coarse), 3), round(time.time() - begun), "s", flush=True)
        if step % 500 == 0 or step == until:
            report(step)
    torch.save(
        dict(step=until, net=net.state_dict(), critic=critic.state_dict(), prior=prior.z.detach(), gen=gen.state_dict(),
             disc=disc.state_dict(), slow=slow.state_dict(), rows=rows, history=history),
        state,
    )
    print("kept", state, flush=True)


def load(work, tag, device=DEV):
    kept = torch.load(Path(work) / f"{tag}.pt", weights_only=True, map_location=device)
    net = Painter().to(device)
    net.load_state_dict(kept["net"])
    return net.eval(), kept


@torch.no_grad()
def compare(work, tag):
    """Held-out photographs against the network and against real ones."""
    device = DEV
    net, kept = load(work, tag, device)
    real, held = Crops(work, "train", device), Crops(work, "held", device)
    rows = kept["z"]
    for seed in (9, 10):
        print("seed", seed, "network", judge(net, rows, real, held, seed), flush=True)
    g = torch.Generator(device).manual_seed(9)
    n = min(512, len(held) // 2)
    order = torch.randperm(len(held), device=device, generator=g)
    y, c = held(order[:n])
    # What a mismatched condition looks like: real pictures under the wrong lines.
    wrong, _ = held(order[n : 2 * n])
    print("other real, its own line:", "agree", round(agreement(*held(order[n : 2 * n])), 3))
    print("real under the wrong line:", "by_distance %.3f patches %.3f" % distance(wrong, c, y, c, g), "agree", round(agreement(wrong, c), 3))
    print("real vs real:", "by_distance %.3f patches %.3f" % distance(*held(order[n : 2 * n]), y, c, g))
    z = rows[torch.randint(len(rows), (n,), device=device, generator=g)]
    x = paint(net, z, c, g)
    print("network:", "by_distance %.3f patches %.3f" % distance(x, c, y, c, g))
    for i, cond in enumerate(plates(work, device)):
        made = torch.cat([paint(net, rows[k : k + 1], cond, g) for k in range(0, 160, 10)])
        print("title", i, "agree", round(agreement(made, cond.expand(len(made), -1, -1, -1)), 3), "spread", round(float((made[1:] - made[:-1])[:, :3].abs().mean()), 3))


# The file the player loads.


def layers(net):
    return (net.a, net.b, *net.g, *net.c, net.o)


@torch.no_grad()
def export(work, tag, name, out):
    net, kept = load(work, tag, "cpu")
    floats, tiles = [], []
    for layer in layers(net):
        w = layer.weight.detach().flatten(1)
        size = w.abs().max(1)[0].clamp_min(1e-9) / 127
        whole = torch.round(w / size[:, None]).to(torch.int8)
        floats += [size.numpy(), layer.bias.detach().numpy()]
        tiles.append(whole.numpy())
        layer.weight.data = (whole * size[:, None]).view_as(layer.weight)
    z = kept["z"].float()
    size = z.abs().max(0)[0].clamp_min(1e-9) / 127
    prior = torch.round(z / size).to(torch.int8)
    z = prior.float() * size
    # Rows in the order of how much the line stands out in luminance, on a
    # small ring and bar: the player picks a title's paint among the first.
    y, x = np.mgrid[:64, :96]
    shape = (np.abs(np.hypot(x - 30, y - 32) - 14) < 3.5) | ((np.abs(x - 70) < 3.5) & (y > 10) & (y < 54))
    ring = torch.from_numpy(condition(shape))[None]
    g = torch.Generator().manual_seed(2)
    still = noise(1, 64, 96, g, "cpu")
    inside, around = ring[0, 1] > 0.3, (ring[0, 1] < -0.6) & (ring[0, 0] > -0.4)
    clear, looks = [], []
    for row in z.split(64):
        v = net(row, ring.expand(len(row), -1, -1, -1), *(v.expand(len(row), -1, -1, -1) for v in still))
        light = 0.3 * v[:, 0] + 0.6 * v[:, 1] + 0.1 * v[:, 2]
        a, b = light[:, inside], light[:, around]
        # Stands out from what is round it, and that is stuff, not a flat ground.
        clear.append((a.mean(1) - b.mean(1)).abs() / (a.var(1) + 0.01).sqrt() * b.std(1).clamp(0.02, 0.12).sqrt())
        looks.append(torch.cat((v[:, :3, inside].mean(2), v[:, :3, around].mean(2)), 1))
    order = torch.argsort(torch.cat(clear), descending=True)
    prior, z = prior[order], z[order]
    looks = np.uint8(255 * torch.cat(looks)[order].numpy() + 0.5)
    floats.insert(0, size.numpy())
    head = struct.pack("<4s8H", b"PGMT", N, Z, STYLE, NOISE, OUT, COND, len(WIDTHS), CELL)
    head += struct.pack(f"<{2 * len(WIDTHS)}H", *WIDTHS, *STRIDES)
    head += b"\0" * (-len(head) % 4)
    data = head + b"".join(np.asarray(v).astype("<f4").tobytes() for v in floats) + prior.numpy().tobytes() + looks.tobytes() + b"".join(t.tobytes() for t in tiles)
    # A small case that the player must reproduce.
    y, x = np.mgrid[:32, :48]
    mask = (np.abs(np.hypot(x - 17, y - 15) - 9) < 3) | ((np.abs(x - 36) < 3) & (y > 4) & (y < 27))
    cond = torch.from_numpy(condition(mask))[None]
    g = torch.Generator().manual_seed(4)
    field, grain = noise(1, 32, 48, g, "cpu")
    made = net(z[3:4], cond, field, grain)[0]
    info = dict(
        name=name,
        recipe="unified_v22",
        particlegan="0.20.0",
        format="PGMT",
        em=EM,
        channels=list(NAMES),
        steps=kept["steps"],
        selected=kept["step"],
        held_out=kept["history"][-1][1],
        sha256=hashlib.sha256(data).hexdigest(),
        reference=dict(
            particle=3,
            mask=["".join("#" if v else "." for v in row) for row in mask],
            condition=[round(float(v), 5) for v in cond.flatten()[::37]],
            field=[round(float(v), 6) for v in field.flatten()],
            grain=[round(float(v), 5) for v in grain.flatten()],
            output=[round(float(v), 5) for v in made.flatten()[::41]],
        ),
    )
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    (out / f"{name}.bin").write_bytes(data)
    (out / f"{name}.json").write_text(json.dumps(info) + "\n")
    print(len(data), "bytes", info["sha256"])

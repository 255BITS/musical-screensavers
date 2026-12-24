"""A growing tip: a small conditional ParticleGAN 0.20.0 that learns how a real
cord (a fungus, a branch, a spark) wanders round its own smooth course, how
thick it is, and where and at what angle something leaves it.

    python train.py train CORDS.npz WORK [steps]
    python train.py export CORDS.npz WORK NAME OUT   # OUT/NAME.bin and .json

CORDS.npz is what trace.py writes. torch and ParticleGAN 0.20.0; a few minutes
on two processor threads. src/radio/growth.js runs the result.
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

PAST, NEXT = 8, 16  # steps given, and steps written
SMOOTH = 6.0  # the guide is the cord low-passed this hard (steps)
Z, N, WIDTH, BATCH = 16, 1024, 128, 96
# Offset (steps), log width, fork, angle and the guide's bend are divided by these.
SCALE = dict(offset=1.2, width=0.4, bend=0.15, fork=0.5)
COND, OUT = 3 * PAST + PAST + NEXT, 4 * NEXT
TIE = 0.3


def gauss(v, s):
    r = int(3 * s)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2)
    v = np.pad(v, (r, r), mode="reflect", reflect_type="odd")
    return np.convolve(v, k / k.sum(), "valid")


def rows(cords):
    """For each cord, what it does round its guide: (n, 5) offset, width, fork, angle, bend."""
    z = np.load(cords, allow_pickle=False)
    points, start, home, forks = z["points"], z["start"], z["home"], z["forks"]
    usual = {h: np.median(np.concatenate([points[start[c] : start[c + 1], 2] for c in np.flatnonzero(home == h)])) for h in set(home)}
    hill = np.array([0.25, 0.6, 1.0, 0.6, 0.25])
    out = []
    for c in range(len(home)):
        p = points[start[c] : start[c + 1]]
        n = len(p)
        if n < 16:
            out.append(None)
            continue
        guide = np.stack([gauss(p[:, i], min(SMOOTH, (n - 1) / 3.2)) for i in range(2)], 1)
        d = np.gradient(guide, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-6
        offset = ((p[:, :2] - guide) * np.stack((-d[:, 1], d[:, 0]), 1)).sum(1)
        heading = np.unwrap(np.arctan2(d[:, 1], d[:, 0]))
        bend = np.concatenate(([0], np.diff(heading)))
        wide = np.log(np.maximum(p[:, 2], 0.05) / usual[home[c]])
        fork, angle = np.zeros(n + 4), np.zeros(n + 4)
        for _, at, side, turn, length in forks[forks[:, 0] == c]:
            at = int(at)
            strength = float(np.clip(0.2 + math.log(length / 10) / 2.5, 0.15, 1))
            spot = slice(at, at + 5)
            more = hill * strength > np.abs(fork[spot])
            fork[spot] = np.where(more, side * hill * strength, fork[spot])
            angle[spot] = np.where(more, (turn - 0.8) * hill, angle[spot])
        out.append(np.stack((offset / SCALE["offset"], wide / SCALE["width"], fork[2 : n + 2] / SCALE["fork"], angle[2 : n + 2], bend / SCALE["bend"]), 1).astype(np.float32).clip(-3, 3))
    return out, home, z["homes"]


def windows(data, home, keep):
    cond, x = [], []
    for c, v in enumerate(data):
        if v is None or not keep(home[c]):
            continue
        # Before a cord begins there is nothing: the net also learns how one sets out.
        pad = np.concatenate((np.zeros((PAST, 5), np.float32), v))
        pad[:PAST, 4] = v[0, 4]
        for i in range(0, len(v) - NEXT + 1, 4):
            w = pad[i : i + PAST + NEXT]
            cond.append(np.concatenate((w[:PAST, 0], w[:PAST, 1], w[:PAST, 2], w[:, 4])))
            x.append(np.concatenate([w[PAST:, k] for k in range(4)]))
    return torch.from_numpy(np.stack(cond)), torch.from_numpy(np.stack(x))


# A mirrored cord is as true: offsets, forks and bends change sides.
FLIP_C = torch.cat((-torch.ones(PAST), torch.ones(PAST), -torch.ones(PAST), -torch.ones(PAST + NEXT)))
FLIP_X = torch.cat((-torch.ones(NEXT), torch.ones(NEXT), -torch.ones(NEXT), torch.ones(NEXT)))


class Tip(nn.Module):
    """Every layer sees what was given."""

    def __init__(self):
        super().__init__()
        given = Z + COND
        self.layers = nn.ModuleList([nn.Linear(given, WIDTH), nn.Linear(WIDTH + given, WIDTH), nn.Linear(WIDTH + given, WIDTH), nn.Linear(WIDTH + given, OUT)])

    def forward(self, z, cond):
        given = torch.cat((z, cond), 1)
        h = F.leaky_relu(self.layers[0](given), 0.2)
        for layer in self.layers[1:-1]:
            h = F.leaky_relu(layer(torch.cat((h, given), 1)), 0.2)
        return self.layers[-1](torch.cat((h, given), 1))


def steps_of(x, cond):
    """The offsets with their first and second differences: roughness shows there."""
    off = torch.cat((cond[:, PAST - 2 : PAST], x[:, :NEXT]), 1)
    d = off[:, 1:] - off[:, :-1]
    return torch.cat((3 * d[:, 1:], 8 * (d[:, 1:] - d[:, :-1])), 1)


def events(x):
    """Forks are few and short: how many and how strong, said outright."""
    f = x[:, 2 * NEXT : 3 * NEXT]
    return torch.cat((f.abs().amax(1, True), 4 * f.abs().mean(1, True), 4 * f.mean(1, True), f.square().mean(1, True)), 1)


class Critic(nn.Module):
    def __init__(self, w=192):
        super().__init__()
        act = lambda: nn.LeakyReLU(0.2)
        self.f = nn.Sequential(nn.Linear(OUT + 2 * NEXT + 4 + COND, w), act(), nn.Linear(w, w), act(), nn.Linear(w, w), act(), nn.Linear(w, 1))

    def forward(self, x, cond):
        return self.f(torch.cat((x, steps_of(x, cond), events(x), cond), 1))


def look(x, cond):
    return torch.cat((x, steps_of(x, cond), events(x)), 1)


def context(cond):
    return torch.stack((cond[:, PAST - 1], cond[:, 2 * PAST - 1], cond[:, 3 * PAST :].mean(1), cond[:, : PAST].std(1)), 1)


def features(x, cond):
    fork = x[:, 2 * NEXT : 3 * NEXT]
    return torch.cat((x[:, :NEXT], x[:, NEXT : 2 * NEXT], steps_of(x, cond), fork.abs().amax(1, True), fork.abs().mean(1, True) * 4), 1)


def swd(a, b, g, n=256):
    way = torch.randn(a.shape[1], n, generator=g)
    way = way / way.norm(dim=0)
    a, b = (a @ way).sort(0).values, (b @ way).sort(0).values
    q = torch.linspace(0, 1, 256)
    return float((torch.quantile(a, q, 0) - torch.quantile(b, q, 0)).abs().mean())


@torch.no_grad()
def judge(net, z, cond, x, seed=5):
    """Fake windows against real ones of held-out trays, over real against real."""
    g = torch.Generator().manual_seed(seed)
    order = torch.randperm(len(x), generator=g)
    n = min(3000, len(x) // 2)
    a, b = order[:n], order[n : 2 * n]
    made = net(z[torch.randint(len(z), (n,), generator=g)], cond[a])
    base = swd(features(x[b], cond[b]), features(x[a], cond[a]), g)
    other = net(z[torch.randint(len(z), (n,), generator=g)], cond[a])
    return dict(
        distance=round(swd(features(made, cond[a]), features(x[a], cond[a]), g) / base, 2),
        rough=round(float(steps_of(made, cond[a]).abs().mean() / steps_of(x[a], cond[a]).abs().mean()), 2),
        forks=round(float((made[:, 2 * NEXT : 3 * NEXT].abs() > 0.6).float().mean() / (x[a, 2 * NEXT : 3 * NEXT].abs() > 0.6).float().mean()), 2),
        spread=round(float((made - other).abs().mean() / (x[a] - x[b]).abs().mean()), 2),
    )


def split(cords):
    data, home, names = rows(cords)
    # Whole trays are held out: the last tray of each fungus, on every day.
    held = {i for i, n in enumerate(names) if str(n).endswith("_3")} or set(range(0, len(names), 7))
    return data, home, windows(data, home, lambda h: h not in held), windows(data, home, lambda h: h in held), [str(names[i]) for i in sorted(held)]


def train(cords, work, steps="6000"):
    from particlegan import bind_formulation_records, critic_g_step_mode, get_recipe, init, scale_learning_rates, serial_autograd

    steps, work, begun = int(steps), Path(work), time.time()
    work.mkdir(parents=True, exist_ok=True)
    torch.manual_seed(0)
    torch.set_num_threads(2)
    _, _, (cond, x), (hc, hx), held = split(cords)
    print("windows", len(x), "held", len(hx), held, flush=True)
    flip_c, flip_x = FLIP_C, FLIP_X

    def batch(k):
        m = torch.rand(len(k), 1) < 0.5
        return torch.where(m, cond[k] * flip_c, cond[k]), torch.where(m, x[k] * flip_x, x[k])

    recipe = get_recipe("unified_v22", z_dim=Z, num_particles=N, total_steps=steps, batch_size=BATCH)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0)
    net, critic = Tip(), Critic()
    print("weights", sum(p.numel() for p in net.parameters()), flush=True)
    # Warm-up: each particle learns one real window, so they start as different tips.
    own = torch.randperm(len(x))[:N]
    first = torch.optim.Adam([dict(params=net.parameters(), lr=3e-3), dict(params=[prior.z], lr=2e-2)])
    for step in range(800):
        k = torch.randint(N, (BATCH,))
        loss = F.smooth_l1_loss(net(prior.z[k], cond[own[k]]), x[own[k]], beta=0.5) + 1e-3 * prior.z[k].square().mean()
        first.zero_grad(set_to_none=True)
        loss.backward()
        first.step()
    with torch.no_grad():
        prior.z.sub_(prior.z.mean(0)).div_(prior.z.std(0) + 1e-6)

    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in o.param_groups] for o in (gen, disc)]
    slow, kept = copy.deepcopy(net), prior.z.detach().clone()
    for step in range(1, steps + 1):
        with serial_autograd():
            scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
            c, y = batch(torch.randint(len(x), (BATCH,)))
            i = torch.randint(N, (BATCH,))
            made = net(prior.z[i], c)
            disc.zero_grad(set_to_none=True)
            (loss.d_loss(critic(y, c), critic(made.detach(), c)) + penalty(critic, y, made.detach(), c)).backward()
            disc.step()
            with critic_g_step_mode(critic):
                gen.zero_grad(set_to_none=True)
                score = loss.g_loss(critic(made, c), critic(y, c).detach(), transport_inputs=(look(made, c), look(y, c), context(c)))
                k = torch.randint(N, (16,))
                tied = F.smooth_l1_loss(net(prior.z[k], cond[own[k]]), x[own[k]], beta=0.5)
                index = torch.cat((i, k))
                if hasattr(gen, "set_sampled_rows"):
                    gen.set_sampled_rows(prior.z, index)
                aux = recipe.prior_reg * spread(prior.z[index.unique()]) + TIE * tied
                if hasattr(gen, "backward_with_protected"):
                    gen.backward_with_protected(score, aux)
                else:
                    (score + aux).backward()
                gen.step()
        with torch.no_grad():
            for a, b in zip(slow.parameters(), net.parameters()):
                a.lerp_(b, 0.01)
            kept.lerp_(prior.z, 0.01)
        if step % 500 == 0 or step == steps:
            m = judge(slow, kept, hc, hx)
            print("step", step, json.dumps(m), round(time.time() - begun), "s", flush=True)
            torch.save(dict(net=slow.state_dict(), z=kept, step=step, held_out=m, held=held), work / "tip.pt")
            sheet(cords, slow, kept, work / "sheet.png")


@torch.no_grad()
def walk(net, z, bend, g):
    """A whole cord over a guide, as growth.js writes it: (n, 4)."""
    n = len(bend)
    out = torch.zeros(n + PAST, 4)
    b = torch.from_numpy(np.concatenate((np.full(PAST, bend[0]), bend, np.full(NEXT, bend[-1])))).float()
    i = 0
    while i < n:
        past = out[i : i + PAST]
        cond = torch.cat((past[:, 0], past[:, 1], past[:, 2], b[i : i + PAST + NEXT]))
        v = net(z[torch.randint(len(z), (1,), generator=g)], cond[None])[0].view(4, NEXT).T
        take = min(NEXT // 2, n - i)
        out[PAST + i : PAST + i + take] = v[:take]
        i += take
    return out[PAST:].numpy()


def sheet(cords, net, z, path, many=6):
    """Real cords (above) beside grown ones (below), over the same guides."""
    from PIL import Image, ImageDraw

    data, home, names = rows(cords)
    out = {i for i, n in enumerate(names) if str(n).endswith("_3")} or set(range(0, len(names), 7))
    held = [c for c, v in enumerate(data) if v is not None and home[c] in out]
    held = [c for c in held if len(data[c]) >= 60] or sorted(held, key=lambda c: -len(data[c]))[:40]
    pick = [held[i] for i in np.linspace(0, len(held) - 1, many).astype(int)]
    image = Image.new("RGB", (1500, 160 * many), (20, 16, 20))
    draw = ImageDraw.Draw(image)
    g = torch.Generator().manual_seed(1)

    def line(v, top, color):
        v = v[:120]
        heading = np.cumsum(v[:, 4] * SCALE["bend"]) - (v[:, 4] * SCALE["bend"]).sum() / 2
        d = np.stack((np.cos(heading), np.sin(heading)), 1)
        guide = np.cumsum(d, 0)
        p = guide + np.stack((-d[:, 1], d[:, 0]), 1) * v[:, :1] * SCALE["offset"]
        p = p * 6 + (20, top)
        wide = np.exp(v[:, 1] * SCALE["width"]) * 2.5
        for i in range(1, len(v)):
            draw.line((tuple(p[i - 1]), tuple(p[i])), fill=color, width=max(1, round(wide[i])))
        f = v[:, 2] * SCALE["fork"]
        for i in range(1, len(v) - 1):
            if abs(f[i]) > 0.25 and abs(f[i]) >= abs(f[i - 1]) and abs(f[i]) > abs(f[i + 1]):
                a = heading[i] + np.sign(f[i]) * (0.8 + v[i, 3])
                tip = p[i] + 6 * 14 * abs(f[i]) * np.array((math.cos(a), math.sin(a)))
                draw.line((tuple(p[i]), tuple(tip)), fill=color, width=1)

    for row, c in enumerate(pick):
        v = data[c]
        line(v, 160 * row + 45, (235, 235, 235))
        w = walk(net, z, v[:, 4], g)
        line(np.column_stack((w, v[:, 4])), 160 * row + 115, (255, 150, 70))
    image.save(path)


def export(cords, work, name, out):
    """Weights in whole numbers: a header which says their shapes, then sizes and
    biases as floats, the particles and the layers as int8."""
    kept = torch.load(Path(work) / "tip.pt", weights_only=True)
    net = Tip()
    net.load_state_dict(kept["net"])
    floats, tiles, shapes = [], [], []
    for layer in net.layers:
        w = layer.weight.detach()
        size = w.abs().max(1)[0].clamp_min(1e-9) / 127
        whole = torch.round(w / size[:, None]).to(torch.int8)
        floats += [size.numpy(), layer.bias.detach().numpy()]
        tiles.append(whole.numpy())
        layer.weight.data = whole * size[:, None]
        shapes.append([w.shape[1], w.shape[0]])
    z = kept["z"].float()
    size = z.abs().max(0)[0].clamp_min(1e-9) / 127
    prior = torch.round(z / size).to(torch.int8)
    z = prior.float() * size
    floats.insert(0, size.numpy())
    head = struct.pack("<4s6H", b"GROW", Z, N, PAST, NEXT, len(shapes), 0) + struct.pack(f"<{2 * len(shapes)}H", *np.ravel(shapes).tolist())
    head += struct.pack("<4f", SCALE["offset"], SCALE["width"], SCALE["bend"], SCALE["fork"])
    data = head + b"".join(np.asarray(v).astype("<f4").tobytes() for v in floats) + prior.numpy().tobytes() + b"".join(t.tobytes() for t in tiles)
    _, _, _, (hc, hx), held = split(cords)
    cond = hc[7:8]
    with torch.no_grad():
        made = net(z[3:4], cond)[0]
    info = dict(
        name=name,
        recipe="unified_v22",
        particlegan="0.20.0",
        format="growth",
        step=kept["step"],
        held=held,
        held_out=judge(net, z, hc, hx),
        sha256=hashlib.sha256(data).hexdigest(),
        reference=dict(particle=3, cond=[round(float(v), 5) for v in cond[0]], output=[round(float(v), 4) for v in made]),
    )
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    (out / f"{name}.bin").write_bytes(data)
    (out / f"{name}.json").write_text(json.dumps(info).replace("Infinity", "null") + "\n")
    print(len(data), "bytes", info["held_out"])


if __name__ == "__main__":
    dict(train=train, export=export)[sys.argv[1]](*sys.argv[2:])

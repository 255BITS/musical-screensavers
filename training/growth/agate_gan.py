"""What a real vein does along its course: a ParticleGAN (0.20.0, unified_v22).

    agate_gan.py VEINS.npz OUT STEPS        train
    agate_gan.py VEINS.npz OUT export TAG   write TAG.bin and TAG.json

Given the last four steps of a vein and how its smooth course turns over the
next eight, it draws those eight: how far the vein strays, its half widths and
the widths of the three bands beside it on each side. A particle is one paper's
way of doing it. Two whole papers are never trained on.
"""

import copy
import hashlib
import json
import struct
import sys
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

F_, PAST, NEXT = 9, 4, 8
COND = PAST * F_ + NEXT + 3  # the past, the turns to come, has a past, from the head, to the tail
OUT = NEXT * F_
Z, NOISE, N, BATCH = 16, 8, 1024, 256
SIGMA = 0.04
torch.set_num_threads(2)


class Data:
    def __init__(self, path, part):
        d = np.load(path)
        v, lens = d[part], d[part + "_len"]
        self.v = torch.from_numpy(v[:, :F_].copy())
        self.turn = torch.from_numpy(np.clip(v[:, F_], -1.2, 1.2))
        end = np.cumsum(lens)
        start = end - lens
        first, last, head = [], [], []
        for a, b in zip(start, end):
            i = np.arange(a, b - NEXT + 1)
            first.append(i)
            head.append(i - a)
            last.append(b - i)
        self.i = torch.from_numpy(np.concatenate(first))
        self.head = torch.from_numpy(np.concatenate(head))
        self.left = torch.from_numpy(np.concatenate(last))

    def batch(self, k, mean, scale):
        i, head = self.i[k], self.head[k]
        x = ((self.v[i[:, None] + torch.arange(NEXT)] - mean) / scale).flatten(1)
        back = i[:, None] - torch.arange(PAST, 0, -1)
        has = torch.arange(PAST, 0, -1)[None] <= head[:, None]
        past = ((self.v[back.clamp_min(0)] - mean) / scale) * has[..., None]
        c = torch.cat(
            (
                past.flatten(1),
                self.turn[i[:, None] + torch.arange(NEXT)] * 3,
                (head[:, None] >= PAST).float(),
                (head[:, None].float() / 12).clamp_max(1),
                (self.left[k][:, None].float() / 16).clamp_max(1),
            ),
            1,
        )
        return x, c


def mlp(sizes):
    out = []
    for a, b in zip(sizes, sizes[1:]):
        out += [nn.Linear(a, b), nn.LeakyReLU(0.2)]
    return nn.Sequential(*out[:-1])


class Grower(nn.Module):
    def __init__(self, wide=128):
        super().__init__()
        self.body = mlp((Z + NOISE + COND, wide, wide, wide, OUT))

    def forward(self, z, c, e):
        return self.body(torch.cat((z, e, c), 1))


class Critic(nn.Module):
    def __init__(self):
        super().__init__()
        self.body = mlp((OUT + OUT - F_ + COND, 192, 192, 192, 1))

    def forward(self, x, c):
        # It also sees the change from step to step, which is where a vein lives.
        step = x[:, F_:] - x[:, :-F_]
        return self.body(torch.cat((x, step, c), 1))


def look(x, c):
    return torch.cat((x, x[:, F_:] - x[:, :-F_]), 1)


def sliced(a, b, seed=3):
    g = torch.Generator().manual_seed(seed)
    w = torch.randn(a.shape[1], 256, generator=g)
    w /= w.norm(dim=0)
    return float(((a @ w).sort(0).values - (b @ w).sort(0).values).abs().mean())


@torch.no_grad()
def judge(net, rows, data, held, mean, scale):
    g = torch.Generator().manual_seed(9)
    k = torch.randperm(len(held.i), generator=g)[:4000]
    x, c = held.batch(k, mean, scale)
    z = rows[torch.randint(len(rows), (len(k),), generator=g)]
    y = net(z, c, torch.randn(len(k), NOISE, generator=g))
    x2, c2 = data.batch(torch.randperm(len(data.i), generator=g)[:4000], mean, scale)

    def joint(v, c):
        return torch.cat((look(v, c), c[:, :PAST * F_]), 1)

    # The dull answer: the same bands all along, at the last step's widths.
    flat = c[:, (PAST - 1) * F_ : PAST * F_].repeat(1, NEXT)
    return dict(
        grown=round(sliced(joint(y, c), joint(x, c)), 4),
        real=round(sliced(joint(x2, c2), joint(x, c)), 4),
        dull=round(sliced(joint(flat, c), joint(x, c)), 4),
        spread=round(float(y.std() / x.std()), 3),
    )


def train(data_path, out, steps):
    from particlegan import bind_formulation_records, critic_g_step_mode, get_recipe, init, scale_learning_rates, serial_autograd

    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    torch.manual_seed(0)
    data, held = Data(data_path, "train"), Data(data_path, "held")
    mean, scale = data.v.mean(0), data.v.std(0) + 1e-3
    print("windows", len(data.i), "held", len(held.i), flush=True)
    recipe = get_recipe("unified_v22", z_dim=Z, num_particles=N, total_steps=steps, batch_size=BATCH)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0)
    net, critic = Grower(), Critic()
    init.deterministic_orthogonal_(net, seed=2)
    init.deterministic_orthogonal_(critic, seed=1)
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in o.param_groups] for o in (gen, disc)]
    slow, rows = copy.deepcopy(net), prior.z.detach().clone()
    began = time.time()
    for step in range(1, steps + 1):
        with serial_autograd():
            scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
            x, c = data.batch(torch.randint(len(data.i), (BATCH,)), mean, scale)
            real = x + SIGMA * torch.randn_like(x)
            i = torch.randint(N, (BATCH,))
            y = net(prior.z[i], c, torch.randn(BATCH, NOISE))
            y = y + SIGMA * torch.randn_like(y)
            disc.zero_grad(set_to_none=True)
            (loss.d_loss(critic(real, c), critic(y.detach(), c)) + penalty(critic, real, y.detach(), c)).backward()
            disc.step()
            with critic_g_step_mode(critic):
                gen.zero_grad(set_to_none=True)
                score = loss.g_loss(critic(y, c), critic(real, c).detach(), transport_inputs=(look(y, c), look(real, c), c))
                if hasattr(gen, "set_sampled_rows"):
                    gen.set_sampled_rows(prior.z, i)
                aux = recipe.prior_reg * spread(prior.z[i.unique()])
                if hasattr(gen, "backward_with_protected"):
                    gen.backward_with_protected(score, aux)
                else:
                    (score + aux).backward()
                gen.step()
        with torch.no_grad():
            k = max(0.004, 1 / step)
            for a, b in zip(slow.parameters(), net.parameters()):
                a.lerp_(b, k)
            rows.lerp_(prior.z, k)
        if step % 500 == 0 or step == steps:
            m = judge(slow, rows, data, held, mean, scale)
            print(step, json.dumps(m), round(time.time() - began), "s", flush=True)
            torch.save(dict(net=slow.state_dict(), z=rows, mean=mean, scale=scale, step=step, held=m), out / "a.pt")


def export(out, tag):
    """Half floats: the layers, then mean, scale and 256 particles."""
    kept = torch.load(Path(out) / "a.pt", weights_only=True)
    s = kept["net"]
    rows = kept["z"]
    g = torch.Generator().manual_seed(1)
    rows = rows[torch.randperm(len(rows), generator=g)[:256]]
    layers = [(s[k], s[k.replace("weight", "bias")]) for k in s if k.endswith("weight")]
    parts = [t for w, b in layers for t in (w, b)] + [kept["mean"], kept["scale"], rows]
    head = struct.pack("<4sHHHHHH", b"PGVN", len(layers), layers[0][0].shape[0], Z, NOISE, len(rows), 0)
    body = np.concatenate([t.numpy().astype("<f2").ravel() for t in parts]).tobytes()
    blob = head + body + bytes(-(len(head) + len(body)) % 4)
    Path(out, tag + ".bin").write_bytes(blob)
    Path(out, tag + ".json").write_text(
        json.dumps(
            dict(
                name=tag,
                recipe="unified_v22",
                particlegan="0.20.0",
                format="PGVN",
                data="eight CC0 scans of stirred vein marbled papers, training/growth/agate-sources.tsv",
                steps=kept["step"],
                held=kept["held"],
                sha256=hashlib.sha256(blob).hexdigest(),
            ),
            indent=1,
        )
        + "\n"
    )
    print("wrote", len(blob), kept["held"])


if __name__ == "__main__":
    if sys.argv[3] == "export":
        export(sys.argv[2], sys.argv[4])
    else:
        train(sys.argv[1], sys.argv[2], int(sys.argv[3]))

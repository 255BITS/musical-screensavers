"""A grain of dust that moves as a midge in a swarm does: a small conditional
ParticleGAN 0.20.0 of p(acceleration | offset from where it belongs, velocity),
from recorded three-dimensional midge tracks (see reliquary.md).

    py20       swarm.py prepare RAW WORK
    train-cpu  swarm.py train WORK [steps]
    train-cpu  swarm.py export WORK NAME OUT

The network steps a tenth of a second at a time. All numbers are in units of the
spread of the swarm: offset, velocity and acceleration each by its own.
"""

import copy
import hashlib
import json
import os
import struct
import sys
import time
from pathlib import Path

import numpy as np

DT, STEP = 0.1, 10  # seconds of one step, and samples (100 a second)
Z, N, WIDTH = 8, 1024, 32
HELD = "Ob5"


def prepare(raw, work):
    sets = {"train": [], "held": []}
    for path in sorted(Path(raw).glob("Ob*.txt")):
        t = np.loadtxt(path, delimiter=",", usecols=(0, 1, 2, 3, 5, 6, 7), dtype=np.float32)
        ident, p, v = t[:, 0], t[:, 1:4], t[:, 4:7]
        r = p - p.mean(0)
        # Rows of one track follow each other.
        same = np.zeros(len(t), bool)
        same[:-STEP] = ident[:-STEP] == ident[STEP:]
        i = np.flatnonzero(same)[::5]
        a = (v[i + STEP] - v[i]) / DT
        sets["held" if path.stem == HELD else "train"].append(np.concatenate((r[i], v[i], a), 1))
        print(path.name, len(i), flush=True)
    data = {k: np.concatenate(v) for k, v in sets.items()}
    # One spread for all three axes; up and down differ in the data and stay so.
    scale = np.array([data["train"][:, k : k + 3].std() for k in (0, 3, 6)], np.float32)
    for k in data:
        data[k] /= np.repeat(scale, 3)
    Path(work).mkdir(parents=True, exist_ok=True)
    np.savez(Path(work) / "tracks.npz", scale=scale, **data)
    print("scales: m, m/s, m/s2 as in the files", scale, {k: len(v) for k, v in data.items()})


def nets():
    import torch
    import torch.nn as nn

    act = lambda: nn.LeakyReLU(0.2)
    painter = nn.Sequential(nn.Linear(6 + Z, WIDTH), act(), nn.Linear(WIDTH, WIDTH), act(), nn.Linear(WIDTH, 3))

    class Critic(nn.Module):
        """Judges an acceleration beside the offset and velocity it answers."""

        def __init__(self):
            super().__init__()
            self.body = nn.Sequential(nn.Linear(9, 128), act(), nn.Linear(128, 128), act(), nn.Linear(128, 1))

        def forward(self, a, c):
            return self.body(torch.cat((c, a), 1))

    return painter, Critic()


def rollout(net, rows, steps=600, n=2048, seed=4):
    """Let n grains fly by the network alone."""
    import torch

    g = torch.Generator().manual_seed(seed)
    r, v = torch.randn(n, 3, generator=g), torch.randn(n, 3, generator=g)
    path, s = [], rows.scale
    for _ in range(steps):
        a = net(torch.cat((r, v, rows.z[torch.randint(len(rows.z), (n,), generator=g)]), 1))
        v = (v + a * (DT * s[2] / s[1])).clamp(-5, 5)
        r = (r + v * (DT * s[1] / s[0])).clamp(-6, 6)
        path.append(torch.cat((r, v), 1))
    return torch.stack(path[100:])


def measure(x):
    """Spread of offset and velocity, and how long the velocity remembers (x: time, grain, 6)."""
    r, v = x[..., :3], x[..., 3:]
    memory = [round(float((v[k:] * v[:-k]).mean() / (v * v).mean()), 2) for k in (1, 3, 5, 10, 20)]
    return dict(offset=round(float(r.std()), 2), speed=round(float(v.std()), 2), memory=memory)


def recorded(path):
    """The same numbers from the held-out swarm's own tracks."""
    t = np.loadtxt(path, delimiter=",", usecols=(0, 5, 6, 7), dtype=np.float32)
    ident, v = t[:, 0], t[:, 1:]
    out = []
    for k in (1, 3, 5, 10, 20):
        lag = k * STEP
        i = np.flatnonzero(ident[:-lag] == ident[lag:])
        out.append(round(float((v[i] * v[i + lag]).mean() / (v * v).mean()), 2))
    return out


def train(work, steps="6000"):
    import torch
    from particlegan import bind_formulation_records, critic_g_step_mode, get_recipe, init, scale_learning_rates, serial_autograd

    work, steps = Path(work), int(steps)
    torch.manual_seed(0)
    data = np.load(work / "tracks.npz")
    real, held = torch.from_numpy(data["train"]), torch.from_numpy(data["held"])
    scale = torch.from_numpy(data["scale"])
    recipe = get_recipe("unified_v22", z_dim=Z, num_particles=N, total_steps=steps, batch_size=256)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0)
    net, critic = nets()
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in o.param_groups] for o in (gen, disc)]
    slow, rows = copy.deepcopy(net), prior.z.detach().clone()
    begun = time.time()

    class Rows:
        z, scale = rows, data["scale"].tolist()

    for step in range(1, steps + 1):
        with serial_autograd():
            scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
            y = real[torch.randint(len(real), (256,))]
            c, y = y[:, :6], y[:, 6:]
            i = torch.randint(N, (256,))
            x = net(torch.cat((c, prior.z[i]), 1))
            disc.zero_grad(set_to_none=True)
            (loss.d_loss(critic(y, c), critic(x.detach(), c)) + penalty(critic, y, x.detach(), c)).backward()
            disc.step()
            with critic_g_step_mode(critic):
                gen.zero_grad(set_to_none=True)
                score = loss.g_loss(critic(x, c), critic(y, c).detach(), transport_inputs=(x, y, c))
                if hasattr(gen, "set_sampled_rows"):
                    gen.set_sampled_rows(prior.z, i)
                aux = recipe.prior_reg * spread(prior.z[i.unique()])
                if hasattr(gen, "backward_with_protected"):
                    gen.backward_with_protected(score, aux)
                else:
                    (score + aux).backward()
                gen.step()
        with torch.no_grad():
            for a, b in zip(slow.parameters(), net.parameters()):
                a.lerp_(b, 0.01)
            rows.lerp_(prior.z, 0.01)
        if step % 500 == 0 or step == steps:
            with torch.no_grad():
                h = held[torch.randint(len(held), (20000,))]
                fake = slow(torch.cat((h[:, :6], rows[torch.randint(N, (20000,))]), 1))
                q = torch.linspace(0.01, 0.99, 99)
                gap = float((fake.quantile(q, 0) - h[:, 6:].quantile(q, 0)).abs().mean())
                m = measure(rollout(slow, Rows, 300, 1024))
            print("step", step, "g", round(float(score), 3), "acceleration gap", round(gap, 3), "flight", m, round(time.time() - begun), "s", flush=True)
            torch.save(dict(net=slow.state_dict(), z=rows, scale=scale, step=step), work / "swarm.pt")


def export(work, name, out):
    """Weights as floats: 'SWRM', particles, z, width; scales; particles; layers."""
    import torch

    kept = torch.load(Path(work) / "swarm.pt", weights_only=True)
    net, _ = nets()
    net.load_state_dict(kept["net"])
    parts = [kept["z"].numpy().ravel()]
    for layer in (net[0], net[2], net[4]):
        parts += [layer.weight.detach().numpy().ravel(), layer.bias.detach().numpy().ravel()]
    blob = struct.pack(">4s3H2x", b"SWRM", N, Z, WIDTH)
    blob += np.concatenate([kept["scale"].numpy()] + parts).astype("<f4").tobytes()
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    (out / f"{name}.bin").write_bytes(blob)
    info = dict(recipe="unified_v22", sha256=hashlib.sha256(blob).hexdigest(), step=kept["step"])
    (out / f"{name}.json").write_text(json.dumps(info) + "\n")
    print(len(blob), "bytes", info)


if __name__ == "__main__":
    {"prepare": prepare, "train": train, "export": export}[sys.argv[1]](*sys.argv[2:])

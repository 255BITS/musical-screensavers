"""A small conditional ParticleGAN (0.20.0, unified_v22) for p(what the line does
in the next few steps | its smoothed course, what it just did).

    THREADS=2 train-cpu -u grow_gan.py WORK NAME [steps]   # reads WORK/pairs.npz

Writes WORK/NAME.{bin,json} (weights, particles) and WORK/NAME-sheet.jpg."""
import copy, hashlib, json, os, struct, sys, time
from pathlib import Path
import numpy as np
import torch
from particlegan import (bind_formulation_records, critic_g_step_mode, get_recipe, init,
                         scale_learning_rates, serial_autograd)
from torch import nn
from torch.nn import functional as F

torch.set_num_threads(int(os.environ.get("THREADS", 2)))
Z, EPS, PARTICLES, BATCH, H = 8, 4, 256, 256, 96


class G(nn.Module):
    def __init__(self, cond, out):
        super().__init__()
        self.a, self.b, self.c, self.d = nn.Linear(Z + EPS + cond, H), nn.Linear(H, H), nn.Linear(H, H), nn.Linear(H, out)

    def forward(self, z, e, c):
        h = F.leaky_relu(self.a(torch.cat((z, e, c), 1)), 0.2)
        h = F.leaky_relu(self.b(h), 0.2)
        h = F.leaky_relu(self.c(h), 0.2)
        return self.d(h)


class D(nn.Module):
    def __init__(self, cond, out, h=160):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(cond + out, h), nn.LeakyReLU(0.2), nn.Linear(h, h), nn.LeakyReLU(0.2),
                                 nn.Linear(h, h), nn.LeakyReLU(0.2), nn.Linear(h, 1))

    def forward(self, x, c):
        return self.net(torch.cat((x, c), 1))


def swd(a, b, seed=1, n=96):
    g = torch.Generator().manual_seed(seed)
    way = torch.randn(a.shape[1], n, generator=g)
    way /= way.norm(dim=0)
    q = torch.linspace(0, 1, 256)
    return float((torch.quantile(a @ way, q, 0) - torch.quantile(b @ way, q, 0)).abs().mean())


def main(work, name, steps="6000"):
    steps, work, begun = int(steps), Path(work), time.time()
    torch.manual_seed(0)
    data = np.load(work / "pairs.npz")
    c, x = torch.from_numpy(data["train_c"]), torch.from_numpy(data["train_x"])
    hc, hx = torch.from_numpy(data["held_c"]), torch.from_numpy(data["held_x"])
    nv = x.shape[1] // 6  # numbers of a step, six steps a window
    mean, std = x.reshape(-1, nv).mean(0), x.reshape(-1, nv).std(0) + 1e-6
    norm = lambda v: ((v.reshape(len(v), -1, nv) - mean) / std).reshape(len(v), -1)

    def scaled(cc):  # the previous window in the same units as the answer
        cc = cc.clone()
        k = x.shape[1]
        cc[:, 8:8 + k] = norm(cc[:, 8:8 + k]) * cc[:, -1:]
        return cc

    c, x, hc, hx = scaled(c), norm(x), scaled(hc), norm(hx)
    recipe = get_recipe("unified_v22", z_dim=Z, num_particles=PARTICLES, total_steps=steps, batch_size=BATCH)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0)
    net, critic = G(c.shape[1], x.shape[1]), D(c.shape[1], x.shape[1])
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in o.param_groups] for o in (gen, disc)]
    slow, rows = copy.deepcopy(net), prior.z.detach().clone()

    @torch.no_grad()
    def measure():
        g = torch.Generator().manual_seed(7)
        fake = slow(rows[torch.randint(PARTICLES, (len(hc),), generator=g)], torch.randn(len(hc), EPS, generator=g), hc)
        half = torch.randperm(len(x), generator=g)[:len(hc)]
        base = swd(torch.cat((x[half], c[half]), 1), torch.cat((hx, hc), 1))
        mine = swd(torch.cat((fake, hc), 1), torch.cat((hx, hc), 1))
        return dict(swd=round(mine / base, 2), std=[round(float(v), 2) for v in fake.std(0).reshape(-1, nv).mean(0)],
                    real_std=[round(float(v), 2) for v in hx.std(0).reshape(-1, nv).mean(0)],
                    mae=round(float((fake - hx).abs().mean()), 3))

    for step in range(1, steps + 1):
        with serial_autograd():
            scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
            pick = torch.randint(len(x), (BATCH,))
            y, cc = x[pick], c[pick]
            i = torch.randint(PARTICLES, (BATCH,))
            fake = net(prior.z[i], torch.randn(BATCH, EPS), cc)
            disc.zero_grad(set_to_none=True)
            (loss.d_loss(critic(y, cc), critic(fake.detach(), cc)) + penalty(critic, y, fake.detach(), cc)).backward()
            disc.step()
            with critic_g_step_mode(critic):
                gen.zero_grad(set_to_none=True)
                score = loss.g_loss(critic(fake, cc), critic(y, cc).detach(), transport_inputs=(fake, y, cc))
                if hasattr(gen, "set_sampled_rows"):
                    gen.set_sampled_rows(prior.z, i)
                aux = recipe.prior_reg * spread(prior.z[i.unique()])
                if hasattr(gen, "backward_with_protected"):
                    gen.backward_with_protected(score, aux)
                else:
                    (score + aux).backward()
                gen.step()
        with torch.no_grad():
            k = max(0.005, 1 / step)
            for a, b in zip(slow.parameters(), net.parameters()):
                a.lerp_(b, k)
            rows.lerp_(prior.z, k)
        if step % 500 == 0:
            print("step", step, "g", round(float(score.detach()), 3), json.dumps(measure()), round(time.time() - begun), "s", flush=True)
    export(slow, rows, mean, std, work, name, steps, measure(), c.shape[1], x.shape[1])


def export(net, rows, mean, std, work, name, steps, held, cond, out):
    floats = [rows.numpy().ravel()]
    for layer in (net.a, net.b, net.c, net.d):
        floats += [layer.weight.detach().numpy().ravel(), layer.bias.detach().numpy().ravel()]
    body = np.concatenate(floats).astype("<f4").tobytes()
    with torch.no_grad():
        z, e = rows[3:4], torch.tensor([[0.5, -1.0, 0.25, 1.0]])
        cc = torch.linspace(-1, 1, cond)[None]
        ref = net(z, e, cc)[0]
    info = dict(name=name, recipe="unified_v22", particlegan="0.20.0", steps=steps, held_out=held, z=Z, eps=EPS,
                particles=PARTICLES, hidden=H, cond=cond, out=out, window=out // len(mean), mean=[float(v) for v in mean],
                std=[float(v) for v in std], reference=[round(float(v), 5) for v in ref])
    # One file for the player: length of the record, the record, the numbers.
    head = json.dumps(info).encode()
    head += b" " * (-len(head) % 4)
    blob = struct.pack("<I", len(head)) + head + body
    (work / f"{name}.bin").write_bytes(blob)
    info["sha256"] = hashlib.sha256(blob).hexdigest()
    (work / f"{name}.json").write_text(json.dumps(info) + "\n")
    print("wrote", work / f"{name}.bin", len(blob))


if __name__ == "__main__":
    main(*sys.argv[1:])

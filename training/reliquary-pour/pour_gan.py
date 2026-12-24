"""A small conditional ParticleGAN (0.20.0, unified_v22) for p(how the next four
steps of a poured line lie | the four before).

    THREADS=2 py20 pour_gan.py WORK pour [steps]   # reads WORK/pour.npz

A step is half a line width: the flour at 15 places across and how far the line
strays. Writes WORK/NAME.{bin,json} and WORK/NAME-sheet.png."""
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
NV, RUN = 16, 4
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


def main(work, name, steps="10000"):
    steps, work, begun = int(steps), Path(work), time.time()
    torch.manual_seed(0)
    data = np.load(work / "pour.npz")
    lines = [(k.split("_")[0], torch.from_numpy(data[k])) for k in data.files]
    every = torch.cat([x for g, x in lines if g != "k21"])
    mean, std = every.mean(0), every.std(0) + 1e-6
    windows = {True: [], False: []}
    for g, x in lines:  # every line both ways: a photograph does not say which way the hand went
        for way in (x, x.flip(0) * torch.cat((torch.ones(15), -torch.ones(1))) if False else x.flip(0)[:, list(range(14, -1, -1)) + [15]]):
            v = (way - mean) / std
            windows[g == "k21"] += [v[i:i + 2 * RUN].reshape(-1) for i in range(0, len(v) - 2 * RUN + 1, 2)]
    train, held = torch.stack(windows[False]), torch.stack(windows[True])
    n = RUN * NV
    c, x, hc, hx = train[:, :n], train[:, n:], held[:, :n], held[:, n:]
    print("train", len(x), "held", len(hx), flush=True)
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
        return dict(swd=round(mine / base, 2), std=round(float(fake.std()), 2), real_std=round(float(hx.std()), 2))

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
        if step % 500 == 0 or step == steps:
            print("step", step, json.dumps(measure()), round(time.time() - begun), "s", flush=True)
            export(slow, rows, mean, std, work, name, step, measure(), c.shape[1], x.shape[1])
            sheet(slow, rows, lines, mean, std, work / f"{name}-sheet.png")


@torch.no_grad()
def sheet(net, rows, lines, mean, std, path):
    """Left: six held-out lines, laid straight. Right: six grown ones."""
    from PIL import Image
    g = torch.Generator().manual_seed(3)
    real = [x for k, x in lines if k == "k21" and len(x) >= 80][:6]
    def draw(v):
        prof = v[:, :15].clamp(0, 1.3).numpy()
        im = np.zeros((80, 40), np.float32)
        for t in range(80):
            im[t] = np.interp((np.arange(40) - 19.5) / 6 - float(v[t, 15]), np.linspace(-2.1, 2.1, 15), prof[t], left=0, right=0)
        return (im.clip(0, 1) * 255).astype(np.uint8)
    grown = []
    for _ in range(6):
        h = torch.zeros(1, RUN * NV)
        out = []
        for k in range(24):
            h = net(rows[torch.randint(PARTICLES, (1,), generator=g)], torch.randn(1, EPS, generator=g), h)
            if k >= 4:
                out.append(h.reshape(RUN, NV) * std + mean)
        grown.append(torch.cat(out))
    pad = lambda a: np.pad(a, ((0, 0), (0, 8)), constant_values=60)
    Image.fromarray(np.hstack([pad(draw(v)) for v in real] + [np.full((80, 30), 128, np.uint8)] + [pad(draw(v)) for v in grown])).resize(
        (606 * 2, 320), Image.BILINEAR).save(path)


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
                particles=PARTICLES, hidden=H, cond=cond, out=out, window=2 * RUN, mean=[float(v) for v in mean],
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

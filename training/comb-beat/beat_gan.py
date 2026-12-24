"""A small conditional ParticleGAN (0.20.0, unified_v22) for
p(how the next plate of a comb row beats | how the three before it beat).

    THREADS=2 python3 beat_gan.py WORK NAME [steps]   # reads WORK/plates.npz

A plate is 32 readings, 30 a second, of (where it is along the row, how bright),
kept as the first K cosine waves of each, so that the pair is 2K numbers.
One whole animal is held out. Writes WORK/NAME.{bin,json} and
WORK/NAME-sheet.png (kymographs: held-out rows beside grown ones)."""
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
K, T, RATE = 14, 32, 30
HELD_OUT = "peak"  # the animal the network never sees
DCT = torch.cos(torch.pi * torch.arange(K)[:, None] * (torch.arange(T) + .5) / T) * (2 / T) ** .5
DCT[0] /= 2 ** .5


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


def alike(pairs, reach=8):
    """pairs: (one plate, the plate `k` further from the crown), each n x T.
    The correlation at each lag (the further one later), over all of them."""
    a, b = (v - v.mean(1, keepdims=True) for v in pairs)
    at = [(a[:, max(0, -l):T - max(0, l)] * b[:, max(0, l):T - max(0, -l)]).mean() for l in range(-reach, reach + 1)]
    at = np.array(at) / (np.sqrt((a * a).mean() * (b * b).mean()) + 1e-9)
    j = int(at.argmax())
    frac = 0
    if 0 < j < len(at) - 1:
        frac = .5 * (at[j - 1] - at[j + 1]) / (at[j - 1] - 2 * at[j] + at[j + 1] - 1e-9)
    return [round(float(at[j]), 2), round(float(j - reach + frac), 2), round(float(at[reach]), 2)]


def wave(runs):
    """runs: n x plates x (shift, shine) x T. For neighbours k plates apart:
    [best correlation, at what lag, correlation at no lag]."""
    out = {}
    for c, name in enumerate(('shift', 'shine')):
        for k in (1, 2, 3):
            out[f'{name}_{k}'] = alike((runs[:, :-k, c].reshape(-1, T), runs[:, k:, c].reshape(-1, T)))
    power = (np.abs(np.fft.rfft(runs - runs.mean(-1, keepdims=True), 256)) ** 2).mean((0, 1))
    f = np.fft.rfftfreq(256, 1 / RATE)
    out['hz'] = [round(float(f[p.argmax()]), 1) for p in power]
    out['rms'] = [round(float(runs[:, :, c].std()), 3) for c in (0, 1)]
    return out


@torch.no_grad()
def grow(net, rows, mean, std, loud, plates, rows_wanted, seed=3):
    """Rows grown plate by plate on the net's own output, as the player does:
    rows_wanted x plates x (shift, shine) x T."""
    g = torch.Generator().manual_seed(seed)
    before = [torch.zeros(rows_wanted, 2 * K) for _ in range(3)]
    out = []
    for n in range(plates + 12):
        if n % 24 == 0:
            z = rows[torch.randint(PARTICLES, (rows_wanted,), generator=g)]
        made = net(z, torch.randn(rows_wanted, EPS, generator=g), torch.cat(before, 1))
        made = made * (loud / made.pow(2).mean(1, keepdim=True).sqrt()).clamp(max=1)
        before = before[1:] + [made]
        out.append(made)
    out = torch.stack(out[12:], 1).reshape(rows_wanted, plates, 2, K) @ DCT
    return (out * std[:, None] + mean[:, None]).numpy()


def windows(a, near=4):
    return np.concatenate([a[:, i:i + near] for i in range(a.shape[1] - near + 1)])


def main(work, name, steps="8000"):
    steps, work, begun = int(steps), Path(work), time.time()
    torch.manual_seed(0)
    data = np.load(work / "plates.npz")
    X = torch.from_numpy(data["X"])  # run, plate, (shift, shine), T
    held = np.char.startswith(data["group"], HELD_OUT)
    mean, std = X[~held].mean((0, 1, 3)), X[~held].std((0, 1, 3)) + 1e-6
    N = ((X - mean[:, None]) / std[:, None]) @ DCT.T  # run, plate, 2, K
    split = lambda v: (v[:, :3].reshape(len(v), -1), v[:, 3].reshape(len(v), -1))
    c, x = split(N[~torch.from_numpy(held)])
    hc, hx = split(N[torch.from_numpy(held)])
    true = X[torch.from_numpy(held)].numpy()
    loud = round(float(torch.quantile(x.pow(2).mean(1).sqrt(), .85)), 3)
    print("train", len(x), "held", len(hx), "mean", mean.tolist(), "std", std.tolist(), "loud", loud, flush=True)
    print("held-out rows", json.dumps(wave(true)), flush=True)
    print("train rows   ", json.dumps(wave(X[~torch.from_numpy(held)].numpy())), flush=True)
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
        return dict(swd=round(mine / base, 2), std=round(float(fake.std()), 2), real_std=round(float(hx.std()), 2),
                    grown=wave(windows(grow(slow, rows, mean, std, loud, 48, 32))))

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
            said = measure()
            print("step", step, json.dumps(said), round(time.time() - begun), "s", flush=True)
            export(slow, rows, mean, std, work, name, step, said, loud, c.shape[1], x.shape[1])
            sheet(true, grow(slow, rows, mean, std, loud, 40, 1)[0], data, work / f"{name}-sheet.png")


def kymo(run, ticks=64):
    """plates x (shift, shine) x T -> picture: along the row to the right, time
    downwards, each plate a bar at its place. The round is drawn twice."""
    step = 12
    im = np.full((ticks, len(run) * step + step), 30.)
    across = np.arange(im.shape[1])
    for k, plate in enumerate(run):
        for t in range(ticks):
            at = (k + 1) * step + plate[0, t % T] * step
            im[t] += 110 * np.exp(min(1., float(plate[1, t % T]))) * np.exp(-.5 * ((across - at) / 1.8) ** 2)
    return np.clip(im, 0, 255).astype(np.uint8)


def sheet(true, grown, data, path):
    """Left: rows of the held-out animal, as read. Right: a row grown by the net."""
    from PIL import Image
    real = data["long"] if "long" in data else true
    n = min(len(real), 3)
    left = [kymo(real[i], T) for i in np.linspace(0, len(real) - 1, n).astype(int)]
    right = [kymo(grown[i:i + real.shape[1]], T) for i in (0, 14, 28)[:n]]
    pad = lambda a: np.pad(a, ((0, 8), (0, 24)), constant_values=255)
    out = np.vstack([np.hstack((pad(a), pad(b))) for a, b in zip(left, right)])
    Image.fromarray(out).resize((out.shape[1] * 4, out.shape[0] * 4), Image.NEAREST).save(path)


def export(net, rows, mean, std, work, name, steps, held, loud, cond, out):
    floats = [rows.numpy().ravel()]
    for layer in (net.a, net.b, net.c, net.d):
        floats += [layer.weight.detach().numpy().ravel(), layer.bias.detach().numpy().ravel()]
    body = np.concatenate(floats).astype("<f4").tobytes()
    with torch.no_grad():
        z, e = rows[3:4], torch.tensor([[0.5, -1.0, 0.25, 1.0]])
        cc = torch.linspace(-1, 1, cond)[None]
        ref = net(z, e, cc)[0]
    info = dict(name=name, recipe="unified_v22", particlegan="0.20.0", steps=steps, held_out=held, z=Z, eps=EPS,
                particles=PARTICLES, hidden=H, cond=cond, out=out, window=T, waves=K, rate=RATE, loud=loud,
                mean=[float(v) for v in mean], std=[float(v) for v in std],
                reference=[round(float(v), 5) for v in ref])
    # One file for the player: length of the record, the record, the numbers.
    head = json.dumps(info).encode()
    head += b" " * (-len(head) % 4)
    blob = struct.pack("<I", len(head)) + head + body
    (work / f"{name}.bin").write_bytes(blob)
    info["sha256"] = hashlib.sha256(blob).hexdigest()
    (work / f"{name}.json").write_text(json.dumps(info) + "\n")


if __name__ == "__main__":
    main(*sys.argv[1:])

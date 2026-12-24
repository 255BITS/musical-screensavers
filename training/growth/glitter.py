"""How real glints lie along a line on water, learned by a ParticleGAN 0.20.0.

    py glitter.py prepare PHOTOS LIST WORK      glints of each photograph, walked into chains
    py glitter.py train WORK [steps]
    py glitter.py check WORK                    held-out photographs, a sheet of real beside grown
    py glitter.py export WORK NAME OUT

A chain is what lies along a straight line laid over the glitter in any
direction: each next glint ahead of the last one and near the line, with how far
on it is, how far aside, how long, how high and how bright, and one glint more
that lies beside it. Lengths are in units of the photograph's own glint spacing.
The network paints nothing: in the set the pen's line of a letter is the guide,
and the water draws what is grown along it. See garden.md.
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

F = 9  # numbers for a glint: on, aside, length, height, light, and a neighbour: on, aside, length, is there
K, BACK = 6, 2  # glints grown at a time, and how many of the last ones are seen
Z, N, HIDDEN = 16, 512, 128
COND = 1 + BACK * F


def glints(path, box):
    from PIL import Image
    from scipy.ndimage import gaussian_filter, label, maximum, find_objects, center_of_mass

    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(path).convert("L")
    w, h = im.size
    im = im.crop((int(w * box[0]), int(h * box[1]), int(w * box[2]), int(h * box[3])))
    k = 1600 / max(im.size)
    if k < 1:
        im = im.resize((round(im.size[0] * k), round(im.size[1] * k)), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    lift = gaussian_filter(a, 0.7) - gaussian_filter(a, 7)
    top = np.quantile(a, 0.995)
    mask = (lift > max(0.07, np.quantile(lift, 0.9))) & (a > 0.45 * top)
    parts, n = label(mask)
    peak = maximum(a, parts, range(1, n + 1))
    at = center_of_mass(mask, parts, range(1, n + 1))
    out = []
    for (ys, xs), p, (y, x) in zip(find_objects(parts), peak, at):
        long, high = xs.stop - xs.start, ys.stop - ys.start
        if 2 <= long < 90 and high < 30:
            out.append((x, y, long, high, min(1.0, p / top)))
    return np.array(out, np.float32)


def chains(g, rng, many):
    from scipy.spatial import cKDTree

    tree = cKDTree(g[:, :2])
    near = tree.query(g[:, :2], 7)[0][:, 6]  # the sixth neighbour: how thick they lie here
    out, dirs = [], []
    tries = 0
    while len(out) < many and tries < 20 * many:
        tries += 1
        start = rng.integers(len(g))
        unit = near[start] / 2.2
        a = rng.uniform(0, 2 * math.pi)
        d = np.array((math.cos(a), math.sin(a)))
        side = np.array((-d[1], d[0]))
        o = g[start, :2]
        got, used, last, s = [], {int(start)}, int(start), 0.0
        while len(got) < K + BACK:
            ids = [i for i in tree.query_ball_point(o + d * (s + 2 * unit), 4 * unit) if i not in used]
            if not ids:
                break
            r = (g[ids, :2] - o) / unit
            along, across = r @ d - s / unit, r @ side
            ok = (along > 0.25) & (np.abs(across) < 1.1)
            if not ok.any():
                break
            j = np.flatnonzero(ok)[np.argmin(along[ok] + 0.8 * np.abs(across[ok]))]
            i = int(ids[j])
            used.add(i)
            # One beside it which the line passes by.
            rest = (np.abs(across) < 2.6) & (np.abs(along - along[j]) < 0.9)
            rest[j] = False
            extra = np.flatnonzero(rest)
            if len(extra):
                e = extra[rng.integers(len(extra))]
                beside = (along[e] - along[j], across[e], math.log(g[ids[e], 2] / unit), 1.0)
                used.add(int(ids[e]))
            else:
                beside = (0.0, 0.0, 0.0, -1.0)
            got.append((along[j], across[j], math.log(g[i, 2] / unit), math.log(g[i, 3] / unit), g[i, 4], *beside))
            s += along[j] * unit
        if len(got) == K + BACK:
            out.append(got)
            dirs.append(abs(d[1]))  # 0 along the level, 1 up the picture
    return np.array(out, np.float32), np.array(dirs, np.float32)


def prepare(photos, names, work):
    rng = np.random.default_rng(1)
    rows = [l.split() for l in Path(names).read_text().splitlines() if l.strip() and l[0] != "#"]
    order = sorted(rows, key=lambda r: hashlib.sha1(r[0].encode()).hexdigest())
    held = {r[0] for r in order[:3]}
    out = {k: [] for k in ("train", "train_dir", "held", "held_dir")}
    for name, *box in rows:
        g = glints(Path(photos) / name, list(map(float, box)))
        split = "held" if name in held else "train"
        c, d = chains(g, rng, 9000)
        out[split].append(c)
        out[split + "_dir"].append(d)
        print(split, name, "glints", len(g), "chains", len(c), flush=True)
    out = {k: np.concatenate(v) for k, v in out.items()}
    mean = out["train"].reshape(-1, F).mean(0)
    std = out["train"].reshape(-1, F).std(0) + 1e-3
    Path(work).mkdir(parents=True, exist_ok=True)
    np.savez(Path(work) / "chains.npz", mean=mean, std=std, **out)
    print("train", out["train"].shape, "held", out["held"].shape)
    print("mean", mean.round(2), "std", std.round(2))


def load(work, split):
    data = np.load(Path(work) / "chains.npz")
    x = (data[split] - data["mean"]) / data["std"]
    d = data[split + "_dir"]
    return (
        x[:, BACK:].reshape(len(x), -1).astype(np.float32),
        np.concatenate((2 * d[:, None] - 1, x[:, :BACK].reshape(len(x), -1)), 1).astype(np.float32),
        data,
    )


def mlp(a, b, out):
    from torch import nn

    return nn.Sequential(
        nn.Linear(a, b), nn.LeakyReLU(0.2), nn.Linear(b, b), nn.LeakyReLU(0.2), nn.Linear(b, b), nn.LeakyReLU(0.2), nn.Linear(b, out)
    )


def swd(a, b, seed=0):
    g = np.random.default_rng(seed)
    way = g.standard_normal((a.shape[1], 128))
    way /= np.linalg.norm(way, axis=0)
    q = np.linspace(0, 1, 256)
    return float(np.abs(np.quantile(a @ way, q, 0) - np.quantile(b @ way, q, 0)).mean())


def train(work, steps="4000"):
    import torch
    from torch import nn
    from particlegan import bind_formulation_records, critic_g_step_mode, get_recipe, init, scale_learning_rates, serial_autograd

    steps, batch = int(steps), 128
    torch.set_num_threads(2)
    torch.manual_seed(0)
    x, c, data = load(work, "train")
    x, c = torch.from_numpy(x), torch.from_numpy(c)
    recipe = get_recipe("unified_v22", z_dim=Z, num_particles=N, total_steps=steps, batch_size=batch)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0)

    class Net(nn.Module):
        def __init__(self, a, out):
            super().__init__()
            self.f = mlp(a, HIDDEN, out)

        def forward(self, a, b):
            return self.f(torch.cat((a, b), 1))

    net, critic = Net(Z + COND, K * F), Net(K * F + COND, 1)
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in o.param_groups] for o in (gen, disc)]
    slow, rows, begun = copy.deepcopy(net), prior.z.detach().clone(), time.time()
    for step in range(1, steps + 1):
        with serial_autograd():
            scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
            k = torch.randint(len(x), (batch,))
            y, cond = x[k], c[k]
            i = torch.randint(N, (batch,))
            fake = net(prior.z[i], cond)
            disc.zero_grad(set_to_none=True)
            (loss.d_loss(critic(y, cond), critic(fake.detach(), cond)) + penalty(critic, y, fake.detach(), cond)).backward()
            disc.step()
            with critic_g_step_mode(critic):
                gen.zero_grad(set_to_none=True)
                score = loss.g_loss(critic(fake, cond), critic(y, cond).detach(), transport_inputs=(fake, y, cond))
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
            torch.save(dict(net=slow.state_dict(), z=rows, step=step, steps=steps), Path(work) / "a.pt")
            print(step, "g", round(float(score), 3), "distance", judge(work, slow, rows), round(time.time() - begun), "s", flush=True)


def grow(net, rows, cond):
    import torch

    with torch.no_grad():
        return net(rows[torch.randint(len(rows), (len(cond),))], cond).numpy()


def judge(work, net, rows):
    """Grown windows against held-out photographs, as a share of train against held."""
    import torch

    y, c, _ = load(work, "held")
    t, tc, _ = load(work, "train")
    k = np.random.default_rng(2).permutation(len(y))[:4000]
    real = np.concatenate((y[k], c[k, :1]), 1)
    made = np.concatenate((grow(net, rows, torch.from_numpy(c[k])), c[k, :1]), 1)
    other = np.concatenate((t[:4000], tc[:4000, :1]), 1)
    return dict(grown=round(swd(made, real), 3), other_real=round(swd(other, real), 3), flat=round(swd(np.tile(real.mean(0), (4000, 1)), real), 3))


def kept(work):
    import torch

    saved = torch.load(Path(work) / "a.pt", weights_only=True)
    net = mlp(Z + COND, HIDDEN, K * F)
    net.load_state_dict({k[2:]: v for k, v in saved["net"].items()})

    class Net(torch.nn.Module):
        def forward(self, a, b):
            return net(torch.cat((a, b), 1))

    return net, Net(), saved


def check(work):
    """A sheet: real chains of a held-out photograph beside grown ones."""
    import torch
    from PIL import Image, ImageDraw

    net, forward, saved = kept(work)
    rows = saved["z"]
    print("distance", judge(work, forward, rows))
    data = np.load(Path(work) / "chains.npz")
    mean, std = data["mean"], data["std"]
    S = Image.new("L", (1600, 700))
    pen = ImageDraw.Draw(S)

    def draw(seq, x0, y0, d):
        s, u = 0.0, 16
        for g in seq:
            s += max(0.25, g[0])
            for on, aside, long, high in [(0, g[1], g[2], g[3])] + ([(g[5], g[6], g[7], g[3] - 0.3)] if g[8] > 0 else []):
                along, across = (s + on) * u, aside * u
                c, q = math.sqrt(1 - d * d), d
                x, y = x0 + along * c - across * q, y0 + along * q + across * c
                lw, lh = math.exp(min(long, 2)) * u / 2, math.exp(min(high, 1)) * u / 2
                pen.ellipse((x - lw, y - lh, x + lw, y + lh), fill=int(255 * min(1, max(0.2, g[4]))))

    g = torch.Generator().manual_seed(3)
    for row, d in enumerate((0.0, 0.4, 0.75, 1.0)):
        real = data["held"][np.abs(data["held_dir"] - d) < 0.08]
        for n in range(3):
            draw(np.concatenate([real[n * 40 + i][BACK:] for i in range(2)]), 30 + n * 260, 30 + row * 170, d * 0.7)
            back = torch.from_numpy(((real[n][:BACK] - mean) / std).reshape(1, -1).astype(np.float32))
            seq = []
            for _ in range(2):
                cond = torch.cat((torch.tensor([[2 * d - 1.0]]), back), 1).float()
                out = forward(rows[torch.randint(len(rows), (1,), generator=g)], cond).detach().reshape(K, F)
                back = out[-BACK:].reshape(1, -1)
                seq.append(out.numpy() * std + mean)
            draw(np.concatenate(seq), 830 + n * 260, 30 + row * 170, d * 0.7)
    pen.line((800, 0, 800, 700), fill=90)
    S.save(Path(work) / "check.png")


def export(work, name, out):
    """PGGL: sizes, mean and spread of a glint, the particles and the weights, as floats of half size."""
    net, forward, saved = kept(work)
    data = np.load(Path(work) / "chains.npz")
    layers = [m for m in net if hasattr(m, "weight")]
    parts = [data["mean"], data["std"], saved["z"].numpy()]
    for m in layers:
        parts += [m.weight.detach().numpy(), m.bias.detach().numpy()]
    head = struct.pack("<4s6H", b"PGGL", N, Z, HIDDEN, K, F, BACK)
    blob = head + b"".join(np.asarray(v, "<f2").tobytes() for v in parts)
    info = dict(name=name, recipe="unified_v22", particlegan="0.20.0", format="PGGL", steps=saved["steps"], selected=saved["step"],
                distance=judge(work, forward, saved["z"]), sha256=hashlib.sha256(blob).hexdigest())
    Path(out).mkdir(parents=True, exist_ok=True)
    (Path(out) / f"{name}.bin").write_bytes(blob)
    (Path(out) / f"{name}.json").write_text(json.dumps(info, indent=1) + "\n")
    print(info, len(blob))


if __name__ == "__main__":
    globals()[sys.argv[1]](*sys.argv[2:])

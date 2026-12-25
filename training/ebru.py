"""Teach the marbler's needle its drawings.

A sheet of marbled paper is a chain of maps of the plane. A drop pushes all the
ink around it outward, a needle drags the ink along its path. This finds a short
list of needle strokes that pulls round drops into a given outline, one stroke
after another, each chosen from many and then all of them tuned together.

  node training/ebru.mjs build/ebru
  python training/ebru.py --masks build/ebru --out build/figures --names horse

A graphics card does an animal in some minutes. On processors, find the strokes
on a coarse grid first and tune what was found on a finer one in runs of its own:

  python training/ebru.py --names horse --tall 64 --tries 384 --polish 0
  python training/ebru.py --names horse --go-on --fine 120 --polish 400
"""

import argparse
import json
import math
import pathlib
import time

import torch
import torch.nn.functional as F

TALL = 100
FINE = 200


def read(path):
    raw = path.read_bytes()
    head, data = raw.split(b"\n", 1)
    _, w, h, _ = head.split()
    m = torch.frombuffer(bytearray(data), dtype=torch.uint8).reshape(int(h), int(w)).float() / 255
    return m


def grid(h):
    w = h * 16 // 9
    y = 1 - (torch.arange(h) + 0.5) / h * 2
    x = ((torch.arange(w) + 0.5) / w - 0.5) * 32 / 9
    return torch.stack(torch.meshgrid(x, y, indexing="xy"), -1)


def drag(p, s):
    """Where was the ink now at p, before stroke s = tip, way, width?"""
    tip, way, wide = s[..., 0:2], s[..., 2:4], s[..., 4].abs() + 0.02
    long = (way * way).sum(-1).add(1e-8).sqrt()
    d = way / long[..., None]
    r = p - tip
    along = (r * d).sum(-1)
    across = r[..., 0] * d[..., 1] - r[..., 1] * d[..., 0]
    k = (-along / (2.2 * long + wide)).clamp(0, 1)
    trail = 1 - k * k * (3 - 2 * k)
    front = torch.exp(-(along.clamp(min=0) / wide) ** 2)
    pull = torch.exp(-((across / wide) ** 2)) * trail * front
    return p - way * pull[..., None]


def before(p, strokes):
    for s in strokes.flip(0):
        p = drag(p, s)
    return p


def inks(p, wells, soft):
    """How much each pool covers the points p, the last pool lying on top."""
    out, free = [], 1
    for w in wells.flip(0):
        r = p - w[:2]
        d2 = (r * r).sum(-1)
        size = w[2]
        cover = torch.sigmoid((size - (d2 + 1e-9).sqrt()) / soft)
        out.append(cover * free)
        free = free * (1 - cover)
        p = w[:2] + r * (1 - size * size / d2.clamp(min=1e-6)).clamp(min=1e-4).sqrt()[..., None]
    return torch.stack(out[::-1])


def aims(masks, tall):
    goal = torch.stack([F.interpolate(m[None, None], (tall, tall * 16 // 9), mode="area")[0, 0] for m in masks])
    # Thin limbs hold few points. Weigh every part by how thin it is there.
    r = round(0.07 * tall)
    fat = F.avg_pool2d(goal.sum(0)[None, None].clamp(max=1), 2 * r + 1, 1, r)[0, 0]
    weight = (1 + 3 * goal.sum(0) * (1 - fat)).reshape(-1)
    return grid(tall).to(goal).reshape(-1, 2), goal, goal.reshape(len(masks), -1), weight


def fit(masks, count, seed, rounds, polish, found=None, tries_=640):
    torch.manual_seed(seed)
    flat, goal, aim, weight = aims(masks, TALL)
    wells = []
    for m in aim:
        area = m.sum() * (2 / TALL) ** 2
        mid = (flat * m[:, None]).sum(0) / m.sum()
        # The heart of the pool lies in the thick of the figure.
        deep = F.avg_pool2d(m.reshape(1, 1, TALL, -1), 25, 1, 12).reshape(-1)
        mid = 0.35 * mid + 0.65 * flat[deep.argmax()]
        wells.append(torch.stack([mid[0], mid[1], 0.93 * (area / math.pi).sqrt()]))
    wells = torch.stack(wells)
    strokes = torch.zeros(0, 5, device=flat.device)

    def loss_of(p, wells, soft):
        got = inks(p, wells, soft)
        a = aim if got.dim() == 2 else aim[:, None]
        return ((got - a) ** 2 * weight).sum(0).mean(-1)

    def tune(strokes, wells, steps, soft, rate):
        s, q = strokes.clone().requires_grad_(), wells.clone().requires_grad_()
        opt = torch.optim.Adam([{"params": [s], "lr": rate}, {"params": [q], "lr": rate * 0.5}])
        for i in range(steps):
            for g in opt.param_groups:
                g["lr"] = (rate if g["params"][0] is s else rate * 0.5) * (1 - 0.8 * i / steps)
            long = s[:, 2:4].norm(dim=1)
            loss = loss_of(before(flat, s), q, soft)
            # No needless travel, and no hair-thin or very wide tools.
            loss = loss + 0.0006 * long.mean() + 0.02 * (F.relu(0.05 - s[:, 4].abs()) + F.relu(s[:, 4].abs() - 0.34)).sum()
            opt.zero_grad()
            loss.backward()
            opt.step()
        return s.detach(), q.detach(), loss.item()

    if found:
        wells, strokes = [torch.tensor(found[k], device=flat.device) for k in ("wells", "strokes")]
        count = 0
    for n in range(count):
        with torch.no_grad():
            soft = 0.02
            got = inks(before(flat, strokes), wells, 0.01)
            error = aim - got
            many = tries_
            i = torch.randint(len(masks), (1,)).item() if len(masks) > 1 else 0
            need = (error.clamp(min=0) * weight).reshape(-1) + 1e-6
            i = torch.multinomial(need, many // 2, True)
            layer, spot = i // flat.shape[0], i % flat.shape[0]
            tips = flat[spot]
            # Pull from the pool to where ink is missing.
            source = got[layer] + 1e-6
            near = torch.exp(-((flat[None] - tips[:, None]).norm(dim=-1) / 0.45) ** 2)
            froms = flat[torch.multinomial(source * near + 1e-9, 1)[:, 0]]
            pull = torch.cat([tips, tips - froms], 1)
            # Push the ground in where there is too much.
            over = ((-error).clamp(min=0) * weight).sum(0) + 1e-6
            tips = flat[torch.multinomial(over, many // 2, True)]
            outside = (1 - got.sum(0)).clamp(min=0) * (1 - goal.sum(0).reshape(-1)).clamp(min=0)
            near = torch.exp(-((flat[None] - tips[:, None]).norm(dim=-1) / 0.3) ** 2)
            froms = flat[torch.multinomial(outside * near + 1e-9, 1)[:, 0]]
            push = torch.cat([tips, tips - froms], 1)
            wide = 0.05 + 0.25 * torch.rand(many, 1, device=flat.device) ** 1.5
            tries = torch.cat([torch.cat([pull, push]), wide], 1)
            best = (1e9, None)
            for part in tries.split(64):
                q = drag(flat[None], part[:, None])
                l = loss_of(before(q, strokes), wells, soft)
                k = l.argmin()
                if l[k] < best[0]:
                    best = (l[k].item(), part[k])
        strokes = torch.cat([strokes, best[1][None]])
        strokes, wells, loss = tune(strokes, wells, rounds, 0.02, 0.006)
    if polish:
        flat, goal, aim, weight = aims(masks, FINE)
        strokes, wells, loss = tune(strokes, wells, polish, 0.008, 0.003)
    return strokes, wells, loss


def picture(path, masks, strokes, wells):
    masks, strokes, wells = [m.cpu() for m in masks], strokes.cpu(), wells.cpu()
    p = before(grid(360).reshape(-1, 2), strokes)
    h, w = 360, 640
    img = torch.full((h * w, 3), 0.12)
    tint = torch.tensor([[0.95, 0.55, 0.3], [0.3, 0.8, 0.5]])
    img = img * (1 + (torch.sin(p[:, 1:2] * 40) > 0) * 1.0)
    free = torch.ones(h * w, dtype=torch.bool)
    for i in reversed(range(len(wells))):
        r = p - wells[i, :2]
        d = r.norm(dim=1)
        inside = (d < wells[i, 2]) & free
        ring = (torch.floor((d / wells[i, 2]) ** 2 * 7) % 2)[:, None]
        img[inside] = (tint[i] * (0.55 + 0.45 * ring))[inside]
        free &= ~inside
        p = wells[i, :2] + r * (1 - wells[i, 2] ** 2 / d.clamp(min=1e-3) ** 2).clamp(min=0).sqrt()[:, None]
    img = img.reshape(h, w, 3)
    line = F.interpolate(sum(masks)[None, None], (h, w), mode="bilinear")[0, 0]
    edge = (line - 0.5).abs() < 0.2
    img[edge] = torch.tensor([1.0, 1, 1])
    data = (img.clamp(0, 1) * 255).byte().numpy().tobytes()
    path.write_bytes(b"P6 %d %d 255\n" % (w, h) + data)


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--masks", default="build/ebru")
    a.add_argument("--out", default="build/figures")
    a.add_argument("--names", nargs="+", required=True)
    a.add_argument("--strokes", type=int, default=56)
    a.add_argument("--rounds", type=int, default=40)
    a.add_argument("--seeds", type=int, default=1)
    a.add_argument("--device", default="cpu")
    a.add_argument("--tall", type=int, default=TALL)
    a.add_argument("--fine", type=int, default=FINE)
    a.add_argument("--tries", type=int, default=640)
    a.add_argument("--polish", type=int, default=1200, help="steps on the fine grid")
    a.add_argument("--go-on", action="store_true", help="tune the strokes that are in --out")
    a = a.parse_args()
    TALL, FINE = a.tall, a.fine
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for name in a.names:
        masks = [read(f).to(a.device) for f in sorted(pathlib.Path(a.masks).glob(name + "-*.pgm"))]
        best = None
        for seed in range(a.seeds):
            begun = time.time()
            was = json.loads((out / f"ebru-{name}.json").read_text()) if a.go_on else None
            found = fit(masks, a.strokes, seed, a.rounds, a.polish, was, a.tries)
            print(name, seed, "%.5f" % found[2], "%.0f s" % (time.time() - begun), flush=True)
            if best is None or found[2] < best[2]:
                best = found
        strokes, wells, loss = best
        picture(out / f"ebru-{name}.ppm", masks, strokes, wells)
        (out / f"ebru-{name}.json").write_text(
            json.dumps({"wells": [[round(v, 4) for v in w] for w in wells.tolist()],
                        "strokes": [[round(v, 4) for v in s] for s in strokes.tolist()], "loss": loss}))

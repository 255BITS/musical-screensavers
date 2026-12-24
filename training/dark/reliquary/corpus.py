"""Stand every scan upright, cut it, keep what can be seen and match it to one sphere.

    python -I corpus.py WORK          # reads WORK/pts/*.npz (mesh.py), writes WORK/fit/*.npz
    python -I corpus.py WORK -s       # smoothens again what is there

Each sculpture gets 131,072 points. Point i of every sculpture belongs to direction i of one sphere, by a near
optimal transport plan, so neighbours on the sphere are neighbours in stone.
"""
import sys
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F

N = 1 << 17
d = "cuda"
# name: (up axis, yaw in degrees, keep above, keep below, nod in degrees). Up: y or z.
# Then the head: its middle (x, y) and its reach. It gets three times as many particles as the rest.
SHAPES = {
    "deathhead": (("y", -45, 0.738, 0.838, 15), (0, 0, 1)),
    "medusa": (("z", 0, 0, 1, 0), (0, 0.18, 0.5)),
    "alexander": (("z", 0, 0.23, 1, 0), (-0.1, 0.25, 0.6)),
    "sphinx_2": (("z", 130, 0.06, 1, 0), (-0.46, 0.76, 0.3)),
    "striding-eagle": (("y", -60, 0.1, 1, 0), (0.42, 0.88, 0.35)),
    "dragon_1": (("z", 0, 0, 1, 0), (-0.53, 0.38, 0.45)),
    "hermanubis-restored": (("y", 0, 0.7, 1, 0), (0.05, 0.5, 0.5)),
    "galaxy": (),
}


def turn(p, up, yaw, nod=0):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    p = {"y": (x, y, z), "z": (x, z, -y), "Y": (-x, -y, z), "Z": (-x, -z, -y), "x": (-y, x, z), "X": (y, -x, z)}[up]
    a = np.radians(yaw)
    x, y, z = p
    x, z = np.cos(a) * x + np.sin(a) * z, -np.sin(a) * x + np.cos(a) * z
    b = np.radians(nod)
    return torch.stack([x, np.cos(b) * y - np.sin(b) * z, np.sin(b) * y + np.cos(b) * z], 1)


def galaxy(path, seed=0):
    """Dust of M51: as much of it at each place as Hubble saw light there. The thickness of the disc is a guess."""
    from PIL import Image, ImageFilter
    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(path).convert("L").reduce(8)
    light = np.asarray(im.filter(ImageFilter.MedianFilter(7)), np.float64) / 255  # without the foreground stars
    k = im.width / 700
    y, x = np.mgrid[: light.shape[0], : light.shape[1]]
    x, y = (x / k - 275) / 232, (y / k - 236) / 232
    r = np.hypot(x, y)
    wide = np.asarray(im.filter(ImageFilter.GaussianBlur(26)), np.float64) / 255
    w = np.maximum(light - 0.62 * wide, 0) ** 1.3 * np.clip((1.02 - r) / 0.2, 0, 1) + 0.25 * (light**2) * (r < 0.16)
    g = np.random.default_rng(seed)
    i = g.choice(w.size, 1 << 19, p=(w / w.sum()).ravel())
    px, pz = x.ravel()[i] + g.normal(0, 0.003, len(i)), y.ravel()[i] + g.normal(0, 0.003, len(i))
    py = g.normal(0, 1, len(i)) * (0.012 + 0.11 * np.exp(-((np.hypot(px, pz) / 0.13) ** 2)))
    p = np.stack([px, py, pz], 1); n = np.stack([px * 0.3, np.sign(py) + 1e-3, pz * 0.3], 1)
    return torch.tensor(p, device=d).float(), F.normalize(torch.tensor(n, device=d).float(), dim=1)


def fib(n):
    i = torch.arange(n, device=d, dtype=torch.float64) + 0.5
    z = 1 - 2 * i / n
    a = i * np.pi * (3 - 5**0.5)
    r = (1 - z * z).sqrt()
    return torch.stack([r * a.cos(), z, r * a.sin()], 1).float()


def seen(p, n, size=900):
    """Points that some of 60 cameras can see. The inside of a helmet or a hollow cast is of no use."""
    keep = torch.zeros(len(p), dtype=torch.bool, device=d)
    for v in fib(60):
        a = torch.linalg.cross(v, torch.tensor([0.31, 0.88, 0.36], device=d)); a = a / a.norm(); b = torch.linalg.cross(v, a)
        x, y, z = p @ a, p @ b, p @ v
        q = ((x * 0.4 + 0.5) * size).long() * size + ((y * 0.4 + 0.5) * size).long()
        top = torch.full((size * size,), -9.0, device=d).scatter_reduce_(0, q, z, "amax")
        keep |= (z > top[q] - 0.01) & (n @ v > 0.05)
    return keep


def split(p, axes):
    """The order of a balanced binary partition: each level halves every cell along its own direction."""
    n = len(p)
    order = torch.arange(n, device=d)
    levels = int(np.log2(n))
    for l in range(levels):
        cells = 1 << l
        q = p[order].view(cells, n // cells, -1)
        k = (q @ axes[l]).argsort(1)
        order = order.view(cells, -1).gather(1, k).view(-1)
    return order


def better(a, b, cost_a, cost_b):
    """Merge two matchings: in each cycle of their union keep the cheaper half."""
    n = len(a)
    inv = torch.empty_like(b); inv[b] = torch.arange(n, device=d)
    nxt = inv[a]  # source i -> the source which b sends to where a sends i
    label = torch.arange(n, device=d); jump = nxt
    for _ in range(int(np.ceil(np.log2(n))) + 1):
        label = torch.minimum(label, label[jump]); jump = jump[jump]
    gain = torch.zeros(n, device=d).index_add_(0, label, cost_b - cost_a)
    return torch.where(gain[label] < 0, b, a)


def match(src, dst, rounds=800, swaps=4000, best=None, seed=0):
    """Give every row of src a row of dst of its own, near on the whole. Starts from `best` if there is one."""
    g = torch.Generator(d).manual_seed(seed)
    cost = None if best is None else ((src - dst[best]) ** 2).sum(1)
    for r in range(rounds):
        ax = torch.nn.functional.normalize(torch.randn(17, src.shape[1], device=d, generator=g), dim=1)
        s, t = split(src, ax), split(dst, ax)
        m = torch.empty_like(s); m[s] = t
        c = ((src - dst[m]) ** 2).sum(1)
        if best is None: best, cost = m, c
        else:
            best = better(best, m, cost, c); cost = ((src - dst[best]) ** 2).sum(1)
        # Swap pairs: neighbours on the sphere that would both be better off.
    for r in range(swaps):
        i = torch.randperm(len(src), device=d, generator=g).view(2, -1)
        if r % 2:  # near ones, along the sphere's own order
            k = int(torch.randint(1, 4000, (1,), generator=g, device=d)); a = torch.arange(len(src), device=d); a = a[(a // k) % 2 == 0]; a = a[a + k < len(src)]; i = torch.stack([a, a + k])
        a, b = i
        now = ((src[a] - dst[best[a]]) ** 2).sum(1) + ((src[b] - dst[best[b]]) ** 2).sum(1)
        alt = ((src[a] - dst[best[b]]) ** 2).sum(1) + ((src[b] - dst[best[a]]) ** 2).sum(1)
        w = alt < now
        a, b = a[w], b[w]
        best[a], best[b] = best[b].clone(), best[a].clone()
    return best, float(((src - dst[best]) ** 2).sum(1).mean())


def blur(x, y, sigma):
    """Means of y over the neighborhood of each direction x, by a grid through the ball."""
    m = min(160, int(3.2 / sigma) * 2); step = 2.4 / m; c = y.shape[1] + 1
    q = (x + 1.2) / step - 0.5; i = q.floor().long(); f = q - i
    grid = torch.zeros(c, m**3, device=d); v = torch.cat([y, torch.ones_like(y[:, :1])], 1).T
    corners = [(torch.tensor([a, b, e], device=d)) for a in (0, 1) for b in (0, 1) for e in (0, 1)]
    at = lambda k: (((i + k)[:, 0] * m + (i + k)[:, 1]) * m + (i + k)[:, 2], torch.where(k.bool(), f, 1 - f).prod(1))
    for k in corners: j, w = at(k); grid.index_add_(1, j, v * w)
    r = int(3 * sigma / step) + 1; g = torch.exp(-0.5 * (torch.arange(-r, r + 1, device=d) * step / sigma) ** 2)
    grid = grid.view(c, 1, m, m, m)
    for a in range(3):
        shape = [1, 1, 1, 1, 1]; shape[2 + a] = 2 * r + 1; pad = [0, 0, 0]; pad[a] = r
        grid = F.conv3d(grid, g.view(shape), padding=pad)
    grid = grid.view(c, -1); out = 0
    for k in corners: j, w = at(k); out = out + grid[:, j] * w
    return (out[:-1] / out[-1:].clamp_min(1e-9)).T


def rough(x, y):
    """How far neighbors on the sphere lie apart in the stone, against how far they would if the map were even."""
    i = torch.arange(0, N, 37, device=d); j = torch.cdist(x[i], x).topk(5, largest=False)[1][:, 1:]
    return float((y[j, :3] - y[i, None, :3]).norm(dim=-1).median())


def smoothen(x, p, n):
    """The plan is only nearly optimal, and neighbors come to lie apart. As a self-organizing map does: blur the map,
    give every grain the place nearest to its blurred one, and blur less the next time."""
    y = torch.cat([p, 0.12 * n], 1); start = rough(x, y)
    for r, sigma in enumerate((0.3, 0.2, 0.14, 0.1, 0.07, 0.05, 0.036, 0.026, 0.02, 0.02)):
        y = y[match(blur(x, y, sigma), y, 60, 1500, torch.arange(N, device=d), r)[0]]
    print("  neighbors apart", round(start, 4), round(rough(x, y), 4), flush=True)
    return y[:, :3], y[:, 3:] / 0.12


def load(work, name):
    if name == "galaxy": return galaxy(work / "m51.jpg")
    z = np.load(work / "pts" / f"{name}.npz")
    p, n = torch.tensor(z["p"], device=d), F.normalize(torch.tensor(z["n"], device=d), dim=1)
    up, yaw, low, high, nod = SHAPES[name][0]
    y = turn(p, up, yaw)[:, 1]; lo, hi = torch.quantile(y[::7], 0.0005), torch.quantile(y[::7], 0.9995); h = (y - lo) / (hi - lo)
    ok = (h >= low) & (h <= high + 0.01)
    if name == "deathhead":  # the raised arm passes beside the skull
        x = turn(p, up, 0)[:, 0]; e = x[ok].sort()[0]; gap = e[1:][(e[1:] - e[:-1]).argmax()]
        ok &= x < gap
    p, n = turn(p[ok], up, yaw, nod), turn(n[ok], up, yaw, nod)
    lo, hi = torch.quantile(p[::5], 0.0005, 0), torch.quantile(p[::5], 0.9995, 0)
    p = (p - (lo + hi) / 2) / ((hi - lo).max() / 2); ok = (p.abs() < 1.03).all(1); p, n = p[ok], n[ok]
    k = seen(p, n)
    return p[k], n[k]


def pick(p, n, name, seed=1):
    """N points: more of them on the head, fewer on the back, which nobody sees."""
    g = torch.Generator(d).manual_seed(seed)
    w = torch.ones(len(p), device=d)
    if SHAPES[name]:
        x, y, r = SHAPES[name][1]
        far = (p[:, :2] - torch.tensor([x, y], device=d)).norm(dim=1)
        w = (1 + 2 * torch.sigmoid((r - far) * 20)) * (0.35 + 0.65 * torch.sigmoid((n[:, 2] + 0.35) * 8))
    if len(p) < 2 * N: w = w * 0 + 1
    # The N largest of these are a draw without replacement by weight.
    key = w.log() - (-torch.rand(len(p), device=d, generator=g).clamp_min(1e-12).log()).log()
    i = key.topk(min(N, len(p)))[1]
    if len(i) < N: i = torch.cat([i, i[torch.randint(len(i), (N - len(i),), device=d, generator=g)]])
    i = i[torch.randperm(N, device=d, generator=g)]
    return p[i], n[i]


if __name__ == "__main__":
    from importlib.machinery import SourceFileLoader
    from PIL import Image, ImageDraw
    work, quick = Path(sys.argv[1]), "-q" in sys.argv
    look = SourceFileLoader("look", str(Path(__file__).with_name("look.py"))).load_module()
    names = [a for a in sys.argv[2:] if a not in ("-q", "-s")] or list(SHAPES)
    src = fib(N) * 0.8
    tiles = []
    for name in names:
        p, n = load(work, name); total = len(p); p, n = pick(p, n, name)
        if not quick:
            if "-s" in sys.argv: z = np.load(work / "fit" / f"{name}.npz"); p, n = (torch.tensor(z[k], device=d).float() for k in "pn"); c = 0
            else: m, c = match(src, p); p, n = p[m], n[m]
            p, n = smoothen(src / 0.8, p, n)
            np.savez(work / "fit" / f"{name}.npz", p=p.cpu().numpy(), n=n.half().cpu().numpy())
            print(name, total, "transport", round(c, 4), flush=True)
        tile = Image.fromarray(np.concatenate([look.shot(p.cpu().numpy(), n.cpu().numpy(), y, 460, 1) for y in (0, 35)], 1))
        if quick:
            print(name, total)
            pen = ImageDraw.Draw(tile)
            for k in range(-4, 5):
                q = round((k / 4 * 0.48 + 0.5) * 460); pen.line((q, 0, q, 460), 90 + 60 * (k == 0)); pen.line((0, q, 460, q), 90 + 60 * (k == 0))
        tiles.append(np.asarray(tile))
    while len(tiles) % 2: tiles.append(tiles[0] * 0)
    Image.fromarray(np.concatenate([np.concatenate(tiles[i : i + 2], 1) for i in range(0, len(tiles), 2)])).save(work / "corpus.png")

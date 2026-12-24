"""Sculptures as one ParticleGAN: a point of a sphere and a figure in, a place on carved stone and its normal out.

    python -I relic.py train WORK CODE PG    # WORK/fit/*.npz from corpus.py; CODE = this repository's training/
    python -I relic.py evaluate WORK CODE PG
    python -I relic.py export WORK CODE PG   # reliquary-stone.pgn and .json, for models/figures

The learned particles of the prior are spread over a sphere, 25,600 for each figure. A grain of dust reads the four
nearest to its direction, and one small network turns what it reads into stone. Each prior particle is tied to the bit
of the scan that lies there. A grain between them has no recording of its own: there the critic decides as well, which
knows what carved surfaces look like, near and from afar.
"""
import copy, hashlib, json, math, re, struct, sys, time, types
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

command, work = sys.argv[1], Path(sys.argv[2])
sys.path[:0] = [sys.argv[4], sys.argv[3], str(Path(__file__).parent)]
sys.modules.setdefault("scipy", types.ModuleType("scipy"))
import corpus as scans
import look
d = "cuda"
N = 1 << 17
SIDE, FINE, LOW, COARSE, OWN, WIDE = 160, 6, 48, 8, 7, 96
leaky = lambda x: F.leaky_relu(x, 0.2)


def fib(n):
    i = torch.arange(n, device=d, dtype=torch.float64) + 0.5
    z = 1 - 2 * i / n
    a = i * np.pi * (3 - 5**0.5)
    r = (1 - z * z).sqrt()
    return torch.stack([r * a.cos(), z, r * a.sin()], 1).float()


def unfold(x):
    """The sphere as a square in which every bit keeps its area. The edges meet below."""
    a, b = x[:, 0].abs(), x[:, 2].abs()
    r = (1 - x[:, 1].abs()).clamp_min(0).sqrt()
    v = r * torch.atan2(torch.minimum(a, b), torch.maximum(a, b)) * 2 / math.pi
    u = r - v
    u, v = torch.where(a < b, v, u), torch.where(a < b, u, v)
    low = x[:, 1] < 0
    u, v = torch.where(low, 1 - v, u), torch.where(low, 1 - u, v)
    return torch.stack([u.copysign(x[:, 0]), v.copysign(x[:, 2])], 1) * 0.5 + 0.5


def read(sheet, side, at):
    """What the four nearest of side x side rows say at places `at` (n, 2) of the square: sheet (B, side * side, c)."""
    q = (at * side - 0.5).clamp(0, side - 1 - 1e-4)
    i = q.floor().long(); f = q - i
    j = i[:, 1] * side + i[:, 0]
    s, t = f[None, :, :1], f[None, :, 1:]
    return (sheet[:, j] * (1 - s) + sheet[:, j + 1] * s) * (1 - t) + (sheet[:, j + side] * (1 - s) + sheet[:, j + side + 1] * s) * t


def whole(v, dims):
    """As the player gets it: 255 steps for each figure and channel. Gradients pass."""
    size = v.detach().abs().amax(dims, keepdim=True).clamp_min(1e-9) / 127
    return v + ((v / size).round().clamp(-127, 127) * size - v).detach()


class Carver(nn.Module):
    def __init__(self, count):
        super().__init__()
        self.low = nn.Parameter(torch.randn(count, LOW * LOW, COARSE) * 0.05)
        self.own = nn.Parameter(torch.randn(count, OWN))
        self.a, self.b, self.c, self.out = nn.Linear(FINE + COARSE + 3 + OWN, WIDE), nn.Linear(WIDE, WIDE), nn.Linear(WIDE, WIDE), nn.Linear(WIDE, 7)
        self.exact = False

    def forward(self, x, z, k):
        """x: directions (n, 3); z: the prior of all figures (K, SIDE * SIDE, FINE); k: which figures (B,)."""
        at = unfold(x)
        z, low = z[k], self.low[k]
        if self.exact: z, low = whole(z, (1,)), whole(low, (1,))
        n, B = len(x), len(k)
        h = torch.cat([read(z, SIDE, at), read(low, LOW, at), x[None].expand(B, -1, -1), self.own[k][:, None].expand(-1, n, -1)], -1)
        h = leaky(self.a(h))
        h = h + leaky(self.b(h))
        h = h + leaky(self.c(h))
        y = self.out(h)
        return torch.cat([y[..., :3], F.normalize(y[..., 3:6], dim=-1, eps=1e-5), y[..., 6:]], -1)


class Critic(nn.Module):
    """Four neighbourhoods and the whole figure, each a set of points with normals."""
    def __init__(self, w=96):
        super().__init__()
        net = lambda i, o: nn.Sequential(nn.Linear(i, w), nn.LeakyReLU(0.2), nn.Linear(w, w), nn.LeakyReLU(0.2), nn.Linear(w, o), nn.LeakyReLU(0.2))
        self.near, self.near2, self.far = net(7, 2 * w), net(4 * w, w), net(6, 4 * w)
        self.one, self.all = nn.Linear(w, 1), nn.Sequential(nn.Linear(8 * w, w), nn.LeakyReLU(0.2), nn.Linear(w, 1))

    def forward(self, v):
        v = v.view(len(v), -1, 6)
        p, whole = v[:, : PATCH * NEAR].view(len(v), PATCH, NEAR, 6), v[:, PATCH * NEAR :]
        h = self.near(torch.cat([p, p[..., :3].square().sum(-1, True)], -1))
        h = self.near2(torch.cat([h.mean(2), h.amax(2)], -1))
        g = self.far(whole)
        return self.one(h).mean(1) + self.all(torch.cat([g.mean(1), g.amax(1)], -1))


PATCH, NEAR, WHOLE, SOME = 6, 40, 384, 16384


def views(y, i):
    """What the critic sees of clouds y (B, n, 6): neighbourhoods scaled to about one, and a sample of all."""
    c = y[:, i[:PATCH], :3]
    k = torch.cdist(c.detach(), y[..., :3].detach()).topk(NEAR, largest=False)[1]
    near = y.gather(1, k.view(len(y), -1, 1).expand(-1, -1, 6)).view(len(y), PATCH, NEAR, 6)
    near = torch.cat([(near[..., :3] - near[..., :1, :3]) * 14, near[..., 3:]], -1)
    return torch.cat([near.reshape(len(y), -1), y[:, i[PATCH : PATCH + WHOLE]].reshape(len(y), -1)], 1)


def corpus(fitted=True):
    names = sorted(p.stem for p in (work / "fit").glob("*.npz"))
    y = np.stack([np.concatenate([(z := np.load(work / "fit" / f"{n}.npz"))["p"], z["n"]], 1) for n in names]).astype(np.float32)
    y[..., 3:] /= np.linalg.norm(y[..., 3:], axis=-1, keepdims=True) + 1e-6
    y = torch.tensor(y, device=d)
    if fitted and (work / "seats.pt").exists():
        for k, m in enumerate(torch.load(work / "seats.pt", weights_only=True, map_location=d)): y[k] = y[k][m]
    return names, y


@torch.no_grad()
def make(net, z, k, x=None, chunk=65536):
    x = fib(N) if x is None else x
    return torch.cat([net(p, z, torch.tensor([k], device=d))[0] for p in x.split(chunk)])


def roughness(y, n=384, k=24, seed=1):
    """How little a cloud looks like a surface: thickness of a neighbourhood, normals that disagree, uneven crowding."""
    g = torch.Generator(d).manual_seed(seed)
    out = []
    for c in y:
        i = torch.randint(c.shape[0], (n,), device=d, generator=g)
        dist, j = torch.cdist(c[i, :3], c[:, :3]).topk(k, largest=False)
        q = c[j]
        e = torch.linalg.eigh(torch.einsum("nki,nkj->nij", (r := q[..., :3] - q[..., :3].mean(1, True)), r))
        thick = (e[0][:, 0].clamp_min(0) / e[0].sum(1).clamp_min(1e-12)).sqrt()
        normal = 1 - q[..., 3:].mean(1).norm(dim=1)
        lie = 1 - (q[..., 3:] @ e[1][:, :, :1]).abs().mean((1, 2))
        out.append(torch.stack([thick.mean(), normal.mean(), lie.mean(), dist[:, -1].log().std()]))
    return torch.stack(out)


def sheet(net, z, Y, file, size=460):
    """Scans above, the network's below."""
    from PIL import Image
    rows = []
    for line in (range(0, len(Y), 2), range(1, len(Y), 2)):
        for real in (1, 0):
            tiles = []
            for k in line:
                y = Y[k] if real else make(net, z, k)
                if not real: y = y[y[:, 6] > 0]
                tiles.append(look.shot(y[:, :3].cpu().numpy().copy(), y[:, 3:6].cpu().numpy().copy(), 15, size, 1))
            rows.append(np.concatenate(tiles, 1))
    Image.fromarray(np.concatenate(rows)).save(file)


def train(steps=12000, warm=24000, batch=5):
    from particlegan import get_recipe, init, scale_learning_rates, serial_autograd
    from response import bind_formulation_records, constraint_geometry_backward, critic_g_step_mode
    torch.manual_seed(0); T = time.time()
    names, Y = corpus(False); K = len(names); X = fib(N); cells = SIDE * SIDE
    seats = [torch.arange(N, device=d) for _ in names]
    recipe = get_recipe("unified_v21", z_dim=FINE, num_particles=K * cells, total_steps=steps, batch_size=batch)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0).to(d)
    net, critic = Carver(K).to(d), Critic().to(d)
    loss = recipe.make_loss()
    gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
    spread = recipe.make_prior_regularizer(prior=prior); penalty = recipe.make_critic_penalty(disc)
    bind_formulation_records(recipe, disc, loss, spread, generator=net)
    rates = [[p["lr"] for p in o.param_groups] for o in (gen, disc)]
    slow, rows = copy.deepcopy(net), prior.z.detach().clone()
    codes = lambda v=None: (prior.z if v is None else v).view(K, cells, FINE)
    print("weights", sum(p.numel() for p in net.parameters()) + prior.z.numel(), "figures", K, flush=True)

    def repaint(y, t):
        e = y[..., :6] - t
        off = (e[..., :3] * t[..., 3:]).sum(-1).abs()  # To slide along the surface is harmless, to leave it is not.
        far = (e[..., :3].square().sum(-1) + 1e-7).sqrt()
        good = ((off < 0.01) & (far < 0.035)).float().detach()  # A grain also says whether it is to be trusted.
        return far.mean() + 3 * off.mean() + 0.12 * (e[..., 3:].square().sum(-1) + 1e-4).sqrt().mean() + 0.02 * F.binary_cross_entropy_with_logits(y[..., 6], good)

    def follow(k):
        with torch.no_grad():
            for a, b in zip(slow.parameters(), net.parameters(), strict=True): a.lerp_(b, k)
            rows.lerp_(prior.z, k)

    @torch.no_grad()
    def report(step):
        slow.exact = True
        m = torch.stack([make(slow, codes(rows), k) for k in range(K)])
        off = ((m[..., :3] - Y[..., :3]) * Y[..., 3:]).sum(-1).abs().mean(1)
        lean = ((m[..., 3:6] * Y[..., 3:]).sum(-1).clamp(-1, 1).acos() * 180 / math.pi).mean(1)
        print(step, "miss", round(float((m[..., :3] - Y[..., :3]).norm(dim=-1).mean()), 5), "off", [round(float(v), 4) for v in off], "degrees", [round(float(v), 1) for v in lean],
              "trusted", round(float((m[..., 6] > 0).float().mean()), 3), round(time.time() - T), "s", flush=True)
        torch.save({"net": slow.state_dict(), "z": rows, "step": step, "names": names}, work / "relic.pt")
        sheet(slow, codes(rows), Y, work / "sheet.png")
        slow.exact = False

    @torch.no_grad()
    def reseat(step):
        """The plan from the sphere is rough in places. A grain may take a place nearer to where the network has it."""
        moved = []
        for k in range(K):
            m = make(slow, codes(rows), k)
            see = lambda y: torch.cat([y[:, :3], 0.12 * y[:, 3:6]], 1)
            before = float((see(m) - see(Y[k])).square().sum(1).mean())
            j, after = scans.match(see(m), see(Y[k]), 120, 1500, torch.arange(N, device=d), step)
            Y[k] = Y[k][j]; seats[k] = seats[k][j]; moved.append((round(before, 5), round(after, 5)))
        torch.save(seats, work / "seats.pt")
        print("reseat", step, moved, round(time.time() - T), "s", flush=True)

    first = torch.optim.Adam([{"params": [p for n, p in net.named_parameters() if n not in ("low", "own")], "lr": 2e-3}, {"params": [net.own], "lr": 2e-3}, {"params": [prior.z, net.low], "lr": 1e-2}], betas=(0.9, 0.99))
    for step in range(1, warm + 1):
        if step == warm * 3 // 4: net.exact = True
        if warm > 1000 and step in [warm * k // 12 for k in (2, 4, 7)]: reseat(step)
        for g, l in zip(first.param_groups, (2e-3, 2e-3, 1e-2)): g["lr"] = l * min(1, step / 200) * (0.02 + 0.98 * (0.5 + 0.5 * math.cos(math.pi * step / warm)))
        k = torch.randperm(K, device=d)[:batch]; i = torch.randint(N, (32768,), device=d)
        l = repaint(net(X[i], codes(), k), Y[k][:, i]) + 1e-5 * prior.z.square().mean()
        first.zero_grad(set_to_none=True); l.backward(); first.step(); follow(0.01)
        if step in (100, 1000) or step % 4000 == 0: print("warm", step, round(float(l), 5), round(time.time() - T), "s", flush=True)
        if step == 3000: report(-step)
    report(0)
    torch.save(torch.load(work / "relic.pt", weights_only=True), work / "warm.pt")
    for step in range(1, steps + 1):
        with serial_autograd():
            scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
            k, c = torch.randint(K, (2, batch), device=d)
            i = torch.randint(N, (SOME,), device=d)
            x = F.normalize(torch.randn(SOME, 3, device=d), dim=1)  # Between the grains that were tied to a scan
            fake = net(x, codes(), k)[..., :6]
            see = torch.arange(PATCH + WHOLE, device=d)
            truth, made = views(Y[c][:, i], see), views(fake, see)
            disc.zero_grad(set_to_none=True)
            (loss.d_loss(critic(truth), critic(made.detach())) + penalty(critic, truth, made.detach())).backward()
            disc.step()
            with critic_g_step_mode(critic):
                gen.zero_grad(set_to_none=True)
                l = loss.g_loss(critic(made), critic(truth).detach())
                tie = 60 * repaint(net(X[i], codes(), k), Y[k][:, i])
                gen.set_sampled_rows(prior.z, (k.unique()[:, None] * cells + torch.arange(cells, device=d)).flatten())
                index = torch.randint(K * cells, (64,), device=d)
                constraint_geometry_backward(l + tie + spread(prior.z[index]), gen, (l,))
                gen.step()
        follow(0.005)
        if step % 2000 == 0 or step == 100: report(step)
    (work / "relic.train.json").write_text(json.dumps({"steps": steps, "warm": warm}))


def gap(a, b, n=4096):
    """From points of cloud a to the nearest of cloud b, on average."""
    i = torch.randperm(len(a), device=d, generator=torch.Generator(d).manual_seed(5))[:n]
    return torch.cat([torch.cdist(p, b[:, :3]).amin(1) for p in a[i, :3].split(512)]).mean()


def plain(y, side=126):
    """The floor: as many bytes without a network, places in 16 bits and normals in 8 on a square grid, read softly."""
    at = unfold(fib(N)); q = (at * side).long().clamp(0, side - 1); j = q[:, 1] * side + q[:, 0]
    grid = torch.zeros(side * side, 6, device=d).index_reduce_(0, j, y, "mean", include_self=False)
    grid[:, 3:] = (grid[:, 3:] * 127).round() / 127
    m = read(grid[None], side, at)[0]
    return torch.cat([m[:, :3], F.normalize(m[:, 3:], dim=1)], 1)


@torch.no_grad()
def evaluate(which="relic"):
    """This network, the same number of bytes without one, and what two halves of a scan differ by."""
    net, z, kept = restore(which); squeeze(net, z); names, Y = corpus()
    assert names == kept["names"]
    pick = torch.randperm(N, device=d, generator=torch.Generator(d).manual_seed(2))
    g = torch.Generator(d).manual_seed(4); x = F.normalize(torch.randn(N, 3, device=d, generator=g), dim=1)
    record = {}
    def tell(clouds):
        v = []
        for c, y in zip(clouds, Y):
            r = roughness(c[None, pick[:SOME], :6])[0]
            j = pick[:6000]; near = torch.cat([torch.cdist(p, y[:, :3]).min(1)[1] for p in c[j, :3].split(500)])
            e = c[j, :3] - y[near, :3]
            lie = (c[j, 3:6] * y[near, 3:]).sum(1).clamp(-1, 1).acos().mean() * 180 / math.pi
            v.append(torch.stack([(e * y[near, 3:]).sum(1).abs().mean(), gap(y, c), lie, *r]))
        return dict(zip(("off_the_stone", "stone_missed", "normal_degrees", "thickness", "normals_disagree", "normals_lie", "crowding"), [round(float(q), 5) for q in torch.stack(v).mean(0)]))
    fresh = [make(net, z, k, x) for k in range(len(Y))]
    record["network"] = tell([m[m[:, 6] > 0][torch.randint(int((m[:, 6] > 0).sum()), (N,), device=d, generator=g)] for m in fresh])
    record["trusted"] = round(float(torch.stack([(m[:, 6] > 0).float().mean() for m in fresh]).mean()), 4)
    record["plain_grid"] = tell([plain(y) for y in Y])
    record["scan"] = tell([y.roll(1, 0) for y in Y])
    if which == "relic": (work / "relic.check.json").write_text(json.dumps(record))
    print(which, kept["step"], json.dumps(record, indent=1))
    sheet(net, z, Y, work / "sheet.png")


def restore(which="relic"):
    kept = torch.load(work / f"{which}.pt", weights_only=True, map_location=d)
    net = Carver(len(kept["names"])).to(d); net.load_state_dict(kept["net"])
    return net, kept["z"].view(len(kept["names"]), -1, FINE), kept


def squeeze(net, z):
    """The bytes that the player reads. The network is left with exactly those weights."""
    f32 = lambda v: np.asarray(v.detach().cpu() if torch.is_tensor(v) else v, "<f4").tobytes()
    out = [b"PGNA" + struct.pack("<7H", len(z), SIDE, FINE, LOW, COARSE, OWN, WIDE), b"\0\0", f32(net.own)]
    with torch.no_grad():
        for v in (z, net.low):
            size = v.abs().amax(1).clamp_min(1e-9) / 127
            q = (v / size[:, None]).round()
            out += [f32(size), q.to(torch.int8).cpu().numpy().tobytes()]
            v.copy_(q * size[:, None])
        for l in (net.a, net.b, net.c, net.out):
            size = l.weight.abs().amax(1).clamp_min(1e-9) / 32767
            q = (l.weight / size[:, None]).round()
            out += [f32(size), f32(l.bias), np.asarray(q.cpu(), "<i2").tobytes()]
            l.weight.copy_(q * size[:, None])
        # How far each figure reaches: left, right, foot, top, back, front.
        for k in range(len(z)):
            m = make(net, z, k); m = m[m[:, 6] > 0, :3]
            out.append(f32(torch.stack([torch.quantile(m, 0.001, 0), torch.quantile(m, 0.999, 0)], 1).flatten()))
    return b"".join(out)


@torch.no_grad()
def distance(net, z, Y, waves=128, n=99991):
    """Sliced Wasserstein distance to the scans, at directions of the sphere that training never used."""
    g = torch.Generator(d).manual_seed(9); way = F.normalize(torch.randn(6, waves, device=d, generator=g), dim=0); out = []
    for k, y in enumerate(Y):
        m = make(net, z, k, fib(n))[:, :6]
        q = torch.linspace(0, 1, 4096, device=d)
        out.append((torch.quantile(m @ way, q, 0) - torch.quantile(y[torch.randperm(N, device=d, generator=g)[:n]] @ way, q, 0)).abs().mean())
    return round(float(torch.stack(out).mean()), 6)


def export():
    from train import release_for
    net, z, kept = restore(); names, Y = corpus()
    data = squeeze(net, z); data += bytes(-len(data) % 4)
    torch.manual_seed(0); first = distance(Carver(len(names)).to(d), torch.randn_like(z), Y)
    x, refs = fib(N), []
    for i, k in ((0, 0), (70001, 2), (101010, 5), (131071, 7)):
        with torch.no_grad(): y = net(x[i : i + 1], z, torch.tensor([k], device=d))[0, 0]
        refs.append({"particle": i, "figure": k, "values": [round(float(v), 5) for v in y]})
    note = lambda f: json.loads((work / f).read_text()) if (work / f).exists() else {}
    log = [[int(a), float(b)] for a, b in re.findall(r"^(-?\d+) miss ([\d.]+)", (work / "relic.log").read_text(), re.M)]
    record = {"name": "reliquary-stone", "particlegan": release_for("unified_v21"), "recipe": "unified_v21", "format": "PGNA", "count": len(z) * SIDE * SIDE, "z_dim": FINE,
              "particles": N, "selected": kept["step"], **note("relic.train.json"), "holdout_w1": [first, distance(net, z, Y)], "names": names,
              "check": note("relic.check.json"), "reference": refs, "sha256": hashlib.sha256(data).hexdigest(), "validation": log}
    (work / "reliquary-stone.json").write_text(json.dumps(record, indent=2) + "\n")
    (work / "reliquary-stone.pgn").write_bytes(data)
    print(len(data), record["holdout_w1"], record["sha256"])


if __name__ == "__main__":
    globals()[command](*[int(v) if v.isdigit() else v for v in sys.argv[5:]])

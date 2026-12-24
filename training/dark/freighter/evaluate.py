"""How the painter compares on pictures it never saw: evaluate.py <plates.npz> <best.pt>

Everything goes through the same renderer, with steps so fine that they leave no lines of their own,
and is seen from random directions. The floors:
an equation (three octaves of periodic noise, bent like the planes, with two colors of a real
plate) and a replay (a training plate drawn out through the volume)."""
import sys
import numpy as np, torch
from torch.nn import functional as F
import nebula
from judge import distance
from nebula import Painter, SIDE, anywhere, bent

d, N, VIEW = "cuda", 512, 96
data = np.load(sys.argv[1]); train, test = (torch.tensor(data[k], device=d).float() / 255 for k in ("train", "test"))
got = torch.load(sys.argv[2], map_location=d, weights_only=True); net = Painter().to(d); net.load_state_dict(got["net"]); z = got["z"]
cut = slice(16, 112); held = test[:, :, cut, cut]


def seen(field, rows):
    torch.manual_seed(5); g = torch.Generator(d).manual_seed(5); out = []
    for i in range(0, N, 16): out.append(anywhere(field, rows(i, g), VIEW, VIEW / SIDE, 96, g=g))
    return torch.cat(out)


class Floor:
    def __init__(self, decode): self.decode = decode


def noise(planes, p):
    q = bent(p); b = len(planes); total = 0
    grid, tint = planes[:, :4096].view(b, 1, 16, 16, 16), planes[:, 4096:]
    grid = F.pad(grid, (1,) * 6, mode="circular")
    for k, a in ((.25, .5), (.5, .3), (1, .2)):
        u = (q / .25 * k) % 1 if k < 1 else (q * 4) % 1
        total = total + a * F.grid_sample(grid, ((u * 16 + 1) / 18 * 2 - 1).view(b, -1, 1, 1, 3), align_corners=False).view(b, -1)
    return total, tint


def cloud(x):
    v, tint = x; v = ((v - .42) * 5).clamp(0, 1); a, c = tint[:, None, :3], tint[:, None, 3:]
    return 9 * v, a + (c - a) * v[..., None]


def plate(planes, p):
    b = len(planes); u = (p[..., :2] % 1) * 2 - 1
    return F.grid_sample(planes, u.view(b, -1, 1, 2), align_corners=False, padding_mode="border").view(b, 3, -1).permute(0, 2, 1)


def pairs(i, g):
    a, b = torch.randint(len(z), (2, 16), device=d, generator=g); k = (1.5 * torch.rand(16, 1, device=d, generator=g) - .5).clamp(0, 1)
    return net.planes(z[a] * (1 - k) + z[b] * k)


def random_clouds(i, g):
    x = train[torch.randint(len(train), (16,), device=d, generator=g)]; small = F.avg_pool2d(x, 32).flatten(2); order = small.mean(1).argsort(1)
    take = lambda k: small.gather(2, order[:, k].view(-1, 1, 1).expand(-1, 3, 1))[..., 0]
    return torch.cat((torch.rand(16, 4096, device=d, generator=g), take(2), take(-2)), 1)


with torch.no_grad():
    half = torch.randperm(len(held), generator=torch.Generator().manual_seed(1)).to(d)
    print("real, one half against the other", distance(held[half[::2]], held[half[1::2]]))
    k = torch.randint(len(train), (N,), generator=torch.Generator().manual_seed(2)).to(d)
    print("training pictures themselves", distance(train[k][:, :, cut, cut], held))
    print("network", distance(seen(net, pairs), held))
    nebula.look_up = noise; print("equation", distance(seen(Floor(cloud), random_clouds), held))
    nebula.look_up = plate; print("replay", distance(seen(Floor(lambda c: (torch.full(c.shape[:2], 9., device=d), c)), lambda i, g: train[torch.randint(len(train), (16,), device=d, generator=g)]), held))

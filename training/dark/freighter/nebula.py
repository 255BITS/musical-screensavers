"""The network that dreams the nebula: a periodic volume of gas from 32 numbers.

It paints three planes of eight features. A place in space looks itself up on each of them
and a small decoder turns the 24 numbers into density and color. The planes and the volume
have no edges: they close on themselves on every side. The planes are bent, so that what is
painted on one of them does not run through the volume as a straight bar."""
import math
import torch
from torch import nn
from torch.nn import functional as F

Z, STYLE, LOW, WIDTHS, SIDE, FEATURES, HIDDEN = 32, 192, 24, (128, 112, 72, 40, 24), 128, 24, 24
DENSE = 16.0


def around(x, n=1):
    return F.pad(x, (n, n, n, n), mode="circular")


def twice(x):
    return F.interpolate(around(x), scale_factor=2, mode="bilinear", align_corners=False)[..., 2:-2, 2:-2]


class Res(nn.Module):
    def __init__(self, a, b):
        super().__init__()
        self.a, self.b = nn.Conv2d(a, b, 3), nn.Conv2d(b, b, 3)
        self.k = nn.Conv2d(a, b, 1, bias=False) if a != b else nn.Identity()
        self.g, self.h = nn.Linear(STYLE, 2 * b), nn.Linear(STYLE, 2 * b)

    @staticmethod
    def bend(h, g):
        shift, gain = g[:, :, None, None].chunk(2, 1)
        return F.leaky_relu(h / (h.square().mean(1, True) + 1e-3).sqrt() * (1 + gain) + shift, 0.2)

    def forward(self, x, s):
        return self.bend(self.k(x) + self.b(around(self.bend(self.a(around(x)), self.g(s)))), self.h(s))


class Painter(nn.Module):
    def __init__(self):
        super().__init__()
        self.a = nn.Sequential(nn.Linear(Z, STYLE), nn.LeakyReLU(0.2), nn.Linear(STYLE, STYLE), nn.LeakyReLU(0.2))
        self.seed, self.open = nn.Linear(STYLE, LOW * 64), nn.Conv2d(LOW, WIDTHS[0], 1)
        self.r = nn.ModuleList(Res(a, b) for a, b in zip((WIDTHS[0], *WIDTHS[:-1]), WIDTHS))
        self.o = nn.Conv2d(WIDTHS[-1], FEATURES, 3)
        self.d1, self.d2 = nn.Linear(FEATURES, HIDDEN), nn.Linear(HIDDEN, 4)

    def planes(self, z):
        s = self.a(z)
        h = self.open(self.seed(s).view(-1, LOW, 8, 8))
        for i, r in enumerate(self.r):
            h = r(twice(h) if i else h, s)
        return torch.tanh(self.o(around(h)))  # kept as bytes in the browser

    def decode(self, f):
        y = self.d2(F.leaky_relu(self.d1(f), 0.2))
        return DENSE * torch.sigmoid(y[..., 0] - 2.0), torch.sigmoid(y[..., 1:])


def bent(p):
    a = 2 * math.pi * p; x, y, z = a.unbind(-1)
    return p + torch.stack((0.085 * torch.sin(z + 1.0) + 0.04 * torch.sin(2 * y - z + 2.0) + 0.02 * torch.sin(3 * z + x),
                            0.085 * torch.sin(x + 2.6) + 0.04 * torch.sin(2 * z - x + 0.4) + 0.02 * torch.sin(3 * x + y),
                            0.085 * torch.sin(y + 4.1) + 0.04 * torch.sin(2 * x - y + 5.0) + 0.02 * torch.sin(3 * y + z)), -1)


def look_up(planes, p):
    """planes: b x 24 x side x side, p: b x n x 3 in tiles. Eight features from each plane."""
    b, n = p.shape[:2]; p = bent(p)
    wide = around(planes, 1).view(b * 3, FEATURES // 3, SIDE + 2, SIDE + 2)
    uv = torch.stack((p[..., [0, 1]], p[..., [0, 2]], p[..., [2, 1]]), 1).reshape(b * 3, n, 1, 2)
    uv = (uv - uv.floor()) * SIDE + 1  # in texels of the wider plane, from its edge
    f = F.grid_sample(wide, uv / (SIDE + 2) * 2 - 1, mode="bilinear", align_corners=False)
    return f.view(b, FEATURES, n).permute(0, 2, 1)


def march(net, planes, start, way, long, steps, jitter=True):
    """start, way: b x n x 3. Returns colors b x n x 3 and what gets through."""
    b, n = start.shape[:2]
    # One start for the whole picture: with one for each pixel, grain would pass for detail.
    t = (torch.arange(steps, device=start.device) + (torch.rand(b, 1, 1, device=start.device) if jitter else 0.5)) / steps * long
    p = start[:, :, None] + way[:, :, None] * t[..., None].expand(b, n, steps, 1)
    dense, color = net.decode(look_up(planes, p.view(b, -1, 3)))
    dense, color = dense.view(b, n, steps), color.view(b, n, steps, 3)
    a = 1 - torch.exp(-dense * long / steps)
    through = torch.cumprod(torch.cat((torch.ones_like(a[..., :1]), 1 - a + 1e-6), -1), -1)
    return ((a * through[..., :-1])[..., None] * color).sum(2), through[..., -1]


def front(net, planes, side, steps=28, jitter=True):
    """The one direction from which a particle has to look like its picture."""
    b, d = len(planes), planes.device
    k = (torch.arange(side, device=d) + 0.5) / side
    y, x = torch.meshgrid(k, k, indexing="ij")
    start = torch.stack((x, y, torch.zeros_like(x)), -1).view(1, -1, 3).expand(b, -1, -1)
    way = torch.tensor([0.0, 0.0, 1.0], device=d).expand_as(start)
    c, _ = march(net, planes, start, way, 1.0, steps, jitter)
    return c.view(b, side, side, 3).permute(0, 3, 1, 2)


def anywhere(net, planes, side, wide, steps=28, g=None, long=1.0):
    """From any place in any direction, with some perspective."""
    b, d = len(planes), planes.device
    q = F.normalize(torch.randn(b, 4, device=d, generator=g), dim=1)
    w, x, y, z = q.unbind(1)
    r = torch.stack((1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)), 1).view(b, 3, 3)
    k = ((torch.arange(side, device=d) + 0.5) / side - 0.5) * wide
    v, u = torch.meshgrid(k, k, indexing="ij")
    at = torch.stack((u, v, torch.zeros_like(u)), -1).view(1, -1, 3)
    fan = 0.7 * torch.rand(b, 1, 1, device=d, generator=g)
    way = F.normalize(at * fan + torch.tensor([0.0, 0.0, 1.0], device=d), dim=2)
    start = torch.rand(b, 1, 3, device=d, generator=g) + at.expand(b, -1, -1) @ r.transpose(1, 2)
    c, _ = march(net, planes, start, way @ r.transpose(1, 2), long, steps)
    return c.view(b, side, side, 3).permute(0, 3, 1, 2)

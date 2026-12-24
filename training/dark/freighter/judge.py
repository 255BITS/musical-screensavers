"""How far painted views are from pictures that were held back, without any borrowed network:
sliced Wasserstein distance of 7 x 7 patches at three sizes, and of the colors. Times 1000."""
import torch
from torch.nn import functional as F


def patches(x, seed, count=40000):
    p = F.unfold(x, 7).permute(0, 2, 1).reshape(-1, 147); g = torch.Generator(x.device).manual_seed(seed)
    p = p[torch.randint(len(p), (count,), device=x.device, generator=g)].view(-1, 3, 49); return p


@torch.no_grad()
def distance(a, b):
    out = {}; g = torch.Generator(a.device).manual_seed(1)
    n = min(len(a), len(b)); a, b = a[:n].clamp(0, 1), b[torch.linspace(0, len(b) - 1, n, device=b.device).long()]
    for name, k in (("fine", 1), ("middle", 2), ("wide", 4)):
        q = []
        for x in (a, b):
            x = F.avg_pool2d(x, k) if k > 1 else x; x = x - F.interpolate(F.avg_pool2d(x, 2), scale_factor=2, mode="bilinear", align_corners=False); q.append(patches(x, 2).flatten(1))
        r = F.normalize(torch.randn(147, 256, device=a.device, generator=g), dim=0); u, v = ((x @ r).sort(0)[0] for x in q); out[name] = round(float((u - v).abs().mean()) * 1000, 2)
    c = [F.avg_pool2d(x, 16).permute(0, 2, 3, 1).reshape(-1, 3) for x in (a, b)]; r = F.normalize(torch.randn(3, 64, device=a.device, generator=g), dim=0)
    out["color"] = round(float(((c[0] @ r).sort(0)[0] - (c[1] @ r).sort(0)[0]).abs().mean()) * 1000, 2)
    s = [x.mean(1).flatten(1).std(1).sort()[0] for x in (a, b)]; out["contrast"] = round(float((s[0] - s[1]).abs().mean()) * 1000, 2)
    out["all"] = round(4 * out["fine"] + 2 * out["middle"] + out["wide"] + 0.3 * out["color"] + 0.3 * out["contrast"], 2); return out

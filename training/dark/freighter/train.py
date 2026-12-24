"""Train the nebula: train.py <plates.npz> <tag> <steps> [warm]. Needs ParticleGAN 0.19 and training/ on the path.

Every particle belongs to one plate, which its volume must show from the front. From all
other sides nobody knows what the gas looks like: there a critic, which has only seen real
pictures, decides whether it could be one."""
import copy, json, math, sys, time
from pathlib import Path
import numpy as np, torch
from PIL import Image
from torch import nn
from torch.nn import functional as F
from nebula import Painter, Z, SIDE, anywhere, front
from particlegan import critic_g_step_mode, bind_formulation_records, get_recipe, init, scale_learning_rates, serial_autograd
from particlegan.optim.constraint_geometry import constraint_geometry_backward
from judge import distance

torch.backends.cudnn.benchmark = True
torch.backends.cuda.matmul.allow_tf32 = torch.backends.cudnn.allow_tf32 = True
data, tag, steps = sys.argv[1], sys.argv[2], int(sys.argv[3]); WARM = int(sys.argv[4]) if len(sys.argv) > 4 else 3000  # train.py <plates.npz> <tag> <steps> [warm] [from.pt]
N, PACK, B, VIEW = 192, 4, 6, 96
torch.manual_seed(0); d = "cuda"; T = time.time(); out = Path(tag); out.mkdir(exist_ok=True)
z = np.load(data)
X, V = (torch.tensor(z[k], device=d) for k in ("train", "valid"))
print(len(X), "plates", len(V), "to judge by", flush=True)


def turned(x):
    k = int(torch.randint(8, (1,))); x = torch.rot90(x, k % 4, (2, 3)); return x.flip(3) if k > 3 else x


def real(n, src=X):
    x = turned(src[torch.randint(len(src), (n,), device=d)].float() / 255); a, b = (int(v) for v in torch.randint(SIDE - VIEW + 1, (2,)))
    return x[:, :, a:a + VIEW, b:b + VIEW]


def chosen():
    """The plates that particles are tied to: dark, colorful, full of form, no more than four of one picture."""
    s = F.avg_pool2d(X.float() / 255, 4); grey = s.mean((1, 2, 3)); hue = (s.max(1)[0] - s.min(1)[0]).mean((1, 2)); form = s.mean(1).flatten(1).std(1)
    order = (hue + 1.6 * form - 0.8 * (grey - 0.3).abs()).argsort(descending=True).tolist(); used, rows = {}, []
    for i in order:
        k = str(z["train_of"][i])
        if used.get(k, 0) < 4: used[k] = used.get(k, 0) + 1; rows.append(i)
    return torch.tensor(rows[:N], device=d)


class Down(nn.Module):
    def __init__(self, a, b):
        super().__init__(); self.a, self.b, self.k = nn.Conv2d(a, b, 3, 1, 1), nn.Conv2d(b, b, 3, 1, 1), nn.Conv2d(a, b, 1)

    def forward(self, x):
        return F.avg_pool2d(self.k(x) + self.b(F.leaky_relu(self.a(F.leaky_relu(x, 0.2)), 0.2)), 2) * 0.71


class Critic(nn.Module):
    """Looks at the fine grain, at the whole, and at what four of them share."""
    def __init__(self, w=48):
        super().__init__()
        self.i = nn.Conv2d(6, w, 3, 1, 1); self.d = nn.ModuleList((Down(w, 2 * w), Down(2 * w, 3 * w), Down(3 * w, 4 * w), Down(4 * w, 4 * w)))
        self.near = nn.ModuleList((nn.Conv2d(2 * w, 1, 1), nn.Conv2d(3 * w, 1, 1), nn.Conv2d(4 * w, 1, 1)))
        self.one = nn.Linear(4 * w * 36, 1); self.all = nn.Sequential(nn.Linear(12 * w, 160), nn.LeakyReLU(0.2), nn.Linear(160, 1))

    def forward(self, x):
        v = x.reshape(-1, 3, VIEW, VIEW); soft = F.interpolate(F.avg_pool2d(v, 4), scale_factor=4, mode="bilinear", align_corners=False)
        h = self.i(torch.cat((v * 2 - 0.6, 4 * (v - soft)), 1)); near = 0
        for i, down in enumerate(self.d):
            h = down(h)
            if i < 3: near = near + self.near[i](F.leaky_relu(h, 0.2)).mean((1, 2, 3))
        h = F.leaky_relu(h, 0.2); p = h.mean((2, 3)).view(len(x), PACK, -1)
        return (near[:, None] + self.one(h.flatten(1))).view(-1, PACK).mean(1, True) + self.all(torch.cat((p.mean(1), (p.var(1, unbiased=False) + 1e-6).sqrt(), p.amax(1)), 1))


recipe = get_recipe("unified_v21", z_dim=Z, num_particles=N, total_steps=steps, batch_size=B, t1c_weight=0)
prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0).to(d); net, critic = Painter().to(d), Critic().to(d)
loss = recipe.make_loss(); gen, disc = recipe.make_optimizers(net, critic, prior, ema_critic=copy.deepcopy(critic))
spread = recipe.make_prior_regularizer(prior=prior); penalty = recipe.make_critic_penalty(disc); bind_formulation_records(recipe, disc, loss, spread, generator=net)
own = chosen(); Y = X[own]
edge = torch.linspace(-1, 1, SIDE, device=d).abs(); edge = ((1 - edge) / 0.14).clamp(0.06, 1); edge = (edge[None] * edge[:, None])[None, None]


def back(f, y):
    total = 0
    for k in (1, 2, 4, 8):
        a, b, m = (F.avg_pool2d(v, k) if k > 1 else v for v in (f, y, edge)); c = (a - b) * m
        total = total + c.abs().mean() + 0.8 * ((c[..., 1:] - c[..., :-1]).abs().mean() + (c[..., 1:, :] - c[..., :-1, :]).abs().mean())
    return total


def between(rows, n, g=None):
    """Where the walk of the scene goes: from one particle some of the way to another."""
    i, j = torch.randint(N, (2, n), device=d, generator=g); a = (1.5 * torch.rand(n, 1, device=d, generator=g) - 0.5).clamp(0, 1)
    return rows[i] * (1 - a) + rows[j] * a, torch.cat((i, j))


if len(sys.argv) > 5:
    got = torch.load(sys.argv[5], map_location=d, weights_only=True); net.load_state_dict(got["net"]); prior.z.data.copy_(got["z"])
ema, slow = copy.deepcopy(net), prior.z.detach().clone(); held = V.float()[:, :, 16:112, 16:112] / 255; best, history = math.inf, []


def follow(k):
    with torch.no_grad():
        for a, b in zip(ema.parameters(), net.parameters()): a.lerp_(b, k)
        slow.lerp_(prior.z, k)


@torch.no_grad()
def views(m, rows, n, seed=5):
    g = torch.Generator(d).manual_seed(seed); torch.manual_seed(seed); made = []
    for part in between(rows, n, g)[0].split(16): made.append(anywhere(m, m.planes(part), VIEW, VIEW / SIDE, 72, g=g))
    return torch.cat(made)


@torch.no_grad()
def report(step):
    global best
    keep = torch.get_rng_state(), torch.cuda.get_rng_state(); score = distance(views(ema, slow, 512), held); history.append([step, score])
    print(tag, step, score, round(time.time() - T), "s", flush=True)
    show = lambda v, k: torch.cat([torch.cat(list(r), 2) for r in v.view(-1, k, *v.shape[1:])], 1)
    k = torch.arange(6, device=d) * 31; w = ema.planes(slow[k]); a = torch.cat((show(Y[k].float() / 255, 6), show(front(ema, w, SIDE, jitter=False), 6)), 1)
    line = slow[3] + (slow[150] - slow[3]) * torch.linspace(0, 1, 6, device=d)[:, None]; a = torch.cat((a, show(front(ema, ema.planes(line), SIDE, jitter=False), 6)), 1)
    b = show(views(ema, slow, 32), 8); Image.fromarray((torch.cat((a, b), 1).clamp(0, 1) * 255).byte().permute(1, 2, 0).cpu().numpy()).save(out / f"{step:05d}.jpg", quality=92)
    if not math.isfinite(score["all"]): raise SystemExit("not finite")
    if step > 0 and score["all"] < best: best = score["all"]; torch.save(dict(net=ema.state_dict(), z=slow, step=step, score=score, history=history, own=[str(v) for v in z["train_of"][own.cpu().numpy()]]), out / "best.pt")
    torch.save(dict(net=ema.state_dict(), z=slow, step=step, score=score, history=history), out / "last.pt"); torch.set_rng_state(keep[0]); torch.cuda.set_rng_state(keep[1])


print("weights", sum(p.numel() for p in net.parameters()), "real against real", distance(torch.cat([real(64) for _ in range(8)]), held), flush=True)
warm = torch.optim.Adam([dict(params=net.parameters(), lr=2e-3), dict(params=[prior.z], lr=1e-2)], betas=(0.9, 0.99))
for step in range(1, WARM + 1):
    for g, lr in zip(warm.param_groups, (2e-3, 1e-2)): g["lr"] = lr * min(1, step / 200) * (0.55 + 0.45 * math.cos(math.pi * step / WARM))
    i = torch.randint(N, (16,), device=d); rows = prior.z[i]; planes = net.planes(rows + 0.04 * torch.randn_like(rows))
    fit = back(front(net, planes, SIDE), Y[i].float() / 255) + 1e-3 * rows.square().mean(); warm.zero_grad(set_to_none=True); fit.backward(); nn.utils.clip_grad_norm_(net.parameters(), 1.0); warm.step(); follow(0.01)
    if step in (50, 500, 1500) or step == WARM: print("warm", step, round(float(fit), 4), round(time.time() - T), "s", torch.cuda.max_memory_allocated() >> 20, "MB", flush=True)
report(0)
rates = [[p["lr"] for p in o.param_groups] for o in (gen, disc)]
for step in range(1, steps + 1):
    with serial_autograd():
        scale_learning_rates(step - 1, recipe, (gen, disc), rates, prior, penalty=penalty)
        rows, index = between(prior.z, B * PACK); fake = anywhere(net, net.planes(rows), VIEW, VIEW / SIDE, int(torch.randint(26, 60, (1,)))).reshape(B, -1); true = torch.cat([real(PACK) for _ in range(B)]).reshape(B, -1)
        disc.zero_grad(set_to_none=True); (loss.d_loss(critic(true), critic(fake.detach())) + penalty(critic, true, fake.detach())).backward(); disc.step()
        with critic_g_step_mode(critic):
            gen.zero_grad(set_to_none=True); score = loss.g_loss(critic(fake), critic(true).detach())
            k = torch.randint(N, (8,), device=d); tie = back(front(net, net.planes(prior.z[k]), SIDE), Y[k].float() / 255); index = torch.cat((index, k))
            if hasattr(gen, "set_sampled_rows"): gen.set_sampled_rows(prior.z, index)
            constraint_geometry_backward(score + tie + spread(prior.z[index.unique()]), gen, (score,)); gen.step()
    follow(0.004)
    if step in (20, 200): print(step, round(time.time() - T), "s", torch.cuda.max_memory_allocated() >> 20, "MB", float(tie), flush=True)
    if step % 500 == 0: report(step)
print("DONE", tag, best)

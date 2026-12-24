"""Train the pen: a ParticleGAN (0.20.0, unified_v22) in which a particle is a
writer's hand.

    hand_gan.py DATA.npz OUT reader | warm | gan STEPS

The critic sees two letters as they followed each other in a real word and one
more letter by the same writer, so that joins and the hand are judged, not only
shapes. Eight writers and some pairs of letters are never trained on.
"""

import copy
import sys
import time
from pathlib import Path

import numpy as np
import torch
from particlegan import (bind_formulation_records, critic_g_step_mode, get_recipe, init,
                         scale_learning_rates, serial_autograd)
from particlegan.optim.constraint_geometry import constraint_geometry_backward
from torch import nn
from torch.nn import functional as F

import hand_model as M
from hand_prep import CHARS, HELD, SPACE, UNSEEN

DEV = "cuda" if torch.cuda.is_available() else "cpu"
PARTICLES, BATCH = 1024, 160
# Noise on what the critic sees, real and drawn alike. With 0.15 it could not see
# a trembling line, and the pen learned to tremble.
SIGMA = 0.05
LOWER = 26
# Signs which no reader tells apart without their neighbors.
ALIKE = {"C": "c", "O": "o", "S": "s", "V": "v", "W": "w", "X": "x", "Z": "z", "0": "o", "l": "1", "I": "1",
         "K": "k", "P": "p", "U": "u", "J": "j", ",": "'"}


class Data:
    def __init__(self, path):
        d = np.load(path)
        self.names = [str(n) for n in d["names"]]
        for k in ("x", "cur", "prev", "nxt", "exit", "writer", "word", "uji", "follows", "count"):
            setattr(self, k, torch.from_numpy(d[k]).to(DEV))
        held = torch.tensor([n in HELD for n in self.names], device=DEV)
        self.train = ~held[self.writer]
        # hand_clean.py marks the letters worth learning.
        if "keep" in d.files:
            self.train &= torch.from_numpy(d["keep"]).to(DEV)
        x = self.x[self.train]
        m = M.known(x, self.follows[self.train], self.uji[self.train])
        self.mean = (x * m).sum(0) / m.sum(0)
        self.scale = (((x - self.mean) ** 2 * m).sum(0) / m.sum(0)).sqrt().clamp_min(0.2)
        unseen = torch.zeros((SPACE + 1) ** 2, dtype=torch.bool, device=DEV)
        for a, b in UNSEEN:
            unseen[CHARS.index(a) * (SPACE + 1) + CHARS.index(b)] = True
        self.unseen = unseen[self.prev * (SPACE + 1) + self.cur]
        # Pairs as they stand in a training word.
        i = torch.arange(len(self.x) - 1, device=DEV)
        ok = (self.word[i] == self.word[i + 1]) & self.follows[i + 1] & self.train[i] & self.train[i + 1]
        ok &= ~self.unseen[i + 1]
        self.first = i[ok]
        # Fixed tables so that drawing a batch stays on the card.
        n = len(self.names)
        rng = np.random.default_rng(0)

        def table(ids):
            who = self.writer[ids].cpu().numpy()
            ids = ids.cpu().numpy()
            own = [ids[who == w] for w in range(n)]
            have = np.array([w for w in range(n) if len(own[w])])
            what = self.cur.cpu().numpy()

            def balanced(mine):
                # Rare letters of a writer come up nearly as often as common ones.
                weigh = 1.0 / np.bincount(what[mine], minlength=SPACE)[what[mine]] ** 0.75
                return rng.choice(mine, 8192, p=weigh / weigh.sum())

            rows = np.stack([balanced(own[w]) if len(own[w]) else np.zeros(8192, int) for w in range(n)])
            return torch.from_numpy(have).to(DEV), torch.from_numpy(rows).to(DEV)

        def by_char(ids, chars, n_chars):
            ids, chars = ids.cpu().numpy(), chars.cpu().numpy()
            rows = [ids[chars == c] for c in range(n_chars)]
            return torch.from_numpy(np.stack([rng.permutation(np.resize(r, 8192)) for r in rows])).to(DEV)

        all_ids = torch.nonzero(self.train & ~self.unseen)[:, 0]
        # Rare letters are drawn as often as common ones.
        self.of_char = by_char(all_ids, self.cur[all_ids], SPACE)
        self.of_pair = by_char(self.first, self.cur[self.first + 1], LOWER)
        self.pair_writers, self.pairs = table(self.first)
        self.sign_writers, self.signs = table(torch.nonzero(self.uji & self.train)[:, 0])
        self.letter_writers, self.letters = table(torch.nonzero(self.train & ~self.unseen)[:, 0])

    def draw(self, table, who):
        return table[who, torch.randint(table.shape[1], (len(who),), device=DEV)]

    def normal(self, ids):
        return (self.x[ids] - self.mean) / self.scale * M.known(self.x[ids], self.follows[ids], self.uji[ids])


def raster(v, side=28):
    """Plain numbers of letters as small pictures, for the reader."""
    n = len(v)
    x, y = v[:, :M.BODY].clone(), v[:, M.BODY:2 * M.BODY]
    down = v[:, 2 * M.BODY + 1:3 * M.BODY] <= 0
    s = torch.linspace(0, 1, 6, device=v.device)
    px = (x[:, :-1, None] * (1 - s) + x[:, 1:, None] * s).flatten(1)
    py = (y[:, :-1, None] * (1 - s) + y[:, 1:, None] * s).flatten(1)
    w = down[:, :, None].expand(-1, -1, len(s)).flatten(1).float()
    mx, my = v[:, M.AT_MARK:M.AT_MARK + M.MARK], v[:, M.AT_MARK + M.MARK:M.AT_MARK + 2 * M.MARK]
    mx = (mx[:, :-1, None] * (1 - s) + mx[:, 1:, None] * s).flatten(1)
    my = (my[:, :-1, None] * (1 - s) + my[:, 1:, None] * s).flatten(1)
    has = (v[:, M.HAS_MARK] > 0).float()[:, None].expand(-1, mx.shape[1])
    px, py, w = torch.cat((px, mx), 1), torch.cat((py, my), 1), torch.cat((w, has), 1)
    left = v[:, :M.BODY].amin(1)
    middle = (v[:, :M.BODY].amax(1) + left) / 2
    # One x height is eight points; the baseline sits two thirds down.
    gx = ((px - middle[:, None]) * 8 + side / 2 - 0.5).clamp(0, side - 1.001)
    gy = (side * 0.66 - py * 8).clamp(0, side - 1.001)
    ix, iy = gx.floor().long(), gy.floor().long()
    fx, fy = gx - ix, gy - iy
    img = torch.zeros(n, side * side, device=v.device)
    for dx, wx in ((0, 1 - fx), (1, fx)):
        for dy, wy in ((0, 1 - fy), (1, fy)):
            img.scatter_add_(1, (iy + dy) * side + ix + dx, wx * wy * w)
    return (img * 0.6).clamp(0, 1).view(n, 1, side, side)


def same(cur):
    table = torch.tensor([CHARS.index(ALIKE.get(c, c)) for c in CHARS] + [SPACE], device=cur.device)
    return table[cur]


class Conv(nn.Conv2d):
    """The same convolution by plain matrix products; on this card several
    times faster than the library's own for small pictures."""

    def forward(self, x):
        step = self.stride[0]
        side = (x.shape[2] + 2 - 3) // step + 1
        windows = F.unfold(x, 3, padding=1, stride=step)
        out = self.weight.flatten(1) @ windows + self.bias[:, None]
        return out.view(len(x), -1, side, side)


def reader_net():
    act = nn.GELU
    return nn.Sequential(Conv(1, 32, 3, 1, 1), act(), Conv(32, 64, 3, 2, 1), act(),
                         Conv(64, 96, 3, 2, 1), act(), Conv(96, 96, 3, 2, 1), act(), nn.Flatten(),
                         nn.Linear(96 * 16, 256), act(), nn.Dropout(0.2), nn.Linear(256, len(CHARS)))


def reader(data, out):
    torch.manual_seed(1)
    net = reader_net().to(DEV)
    opt = torch.optim.AdamW(net.parameters(), lr=2e-3, weight_decay=0.02)
    ids = torch.nonzero(data.train)[:, 0]
    every = torch.arange(SPACE, device=DEV)
    signs = torch.nonzero(data.train & data.uji)[:, 0]
    for step in range(3000):
        opt.param_groups[0]["lr"] = 2e-3 * (1 - step / 3000)
        i = torch.cat((ids[torch.randint(len(ids), (128,), device=DEV)],
                       signs[torch.randint(len(signs), (64,), device=DEV)],
                       data.draw(data.of_char, every[torch.randint(SPACE, (96,), device=DEV)])))
        v = data.x[i].clone()
        v[:, :2 * M.BODY] += 0.04 * torch.randn_like(v[:, :2 * M.BODY])
        loss = F.cross_entropy(net(raster(v)), same(data.cur[i]))
        opt.zero_grad()
        loss.backward()
        opt.step()
    net.eval()
    torch.save(net.state_dict(), out / "reader.pt")
    with torch.no_grad():
        for name, m in (("training", data.train), ("held out", ~data.train)):
            for kind, k in (("small", ~data.uji), ("signs", data.uji)):
                i = torch.nonzero(m & k)[:, 0][:8000]
                if len(i):
                    print(name, kind, float((net(raster(data.x[i])).argmax(1) == same(data.cur[i])).float().mean()))


def load_reader(out):
    net = reader_net().to(DEV)
    net.load_state_dict(torch.load(out / "reader.pt", map_location=DEV))
    return net.eval()


@torch.no_grad()
def written(pen, z, cur, prev, nxt, count, noise=0.7, seed=None):
    """Plain numbers of single letters."""
    g = torch.Generator(DEV).manual_seed(seed) if seed is not None else None
    e = noise * torch.randn(len(cur), M.NOISE, device=DEV, generator=g)
    exit_ = torch.zeros(len(cur), 2, device=DEV)
    follows = (prev != SPACE)
    exit_[follows, 0], exit_[follows, 1] = -0.1, 0.25
    return pen.plain(pen(z, e, cur, prev, nxt, exit_, count))


@torch.no_grad()
def probe(data, pen, z_table, eye):
    """How often the reader names the network's letters."""
    torch.manual_seed(5)
    out = {}
    held = torch.nonzero(~data.train & ~data.uji)[:, 0]
    sets = {"real held-out": held[torch.randint(len(held), (3000,), device=DEV)]}
    ids = sets["real held-out"]
    seen = torch.nonzero(~data.uji & ~data.unseen)[:, 0]
    new = torch.nonzero(~data.uji & data.unseen)[:, 0]
    signs = torch.nonzero(data.uji)[:, 0]
    out["real"] = float((eye(raster(data.x[ids])).argmax(1) == same(data.cur[ids])).float().mean())
    for name, pool in (("small", seen), ("unseen pairs", new), ("signs", signs)):
        i = pool[torch.randint(len(pool), (3000,), device=DEV)]
        z = z_table[torch.randint(len(z_table), (3000,), device=DEV)]
        v = M.tidy(written(pen, z, data.cur[i], data.prev[i], data.nxt[i], data.count[i]), data.count[i])
        out[name] = float((eye(raster(v)).argmax(1) == same(data.cur[i])).float().mean())
    # The same letter by one particle twice, and by two particles.
    i = seen[torch.randint(len(seen), (2000,), device=DEV)]
    z = z_table[torch.randint(len(z_table), (2000,), device=DEV)]
    other = z_table[torch.randint(len(z_table), (2000,), device=DEV)]
    a, b, c = (written(pen, q, data.cur[i], data.prev[i], data.nxt[i], data.count[i], seed=s)[:, :2 * M.BODY]
               for q, s in ((z, 1), (z, 2), (other, 1)))
    out["twice by one hand"] = float((a - b).abs().mean())
    out["by another hand"] = float((a - c).abs().mean())
    return {k: round(v, 3) for k, v in out.items()}


def warm(data, out, steps=8000):
    """A plain start: each writer's row learns to write as that writer does
    (the best of four tries counts, so that variety is not averaged away)."""
    torch.manual_seed(2)
    pen = M.Pen().to(DEV)
    pen.mean.copy_(data.mean)
    pen.scale.copy_(data.scale)
    hands = nn.Embedding(len(data.names), M.Z).to(DEV)
    nn.init.normal_(hands.weight, std=0.5)
    opt = torch.optim.AdamW(list(pen.parameters()) + list(hands.parameters()), lr=2e-3, weight_decay=0.01)
    eye = load_reader(out)
    n, k = 768, 4
    for step in range(steps):
        opt.param_groups[0]["lr"] = 2e-3 * min(1, (step + 1) / 300) * (1 - 0.95 * step / steps)
        a = data.draw(data.letters, data.letter_writers[torch.randint(len(data.letter_writers), (n // 2,), device=DEV)])
        b = data.draw(data.signs, data.sign_writers[torch.randint(len(data.sign_writers), (n // 4,), device=DEV)])
        c = data.draw(data.of_char, torch.randint(SPACE, (n // 4,), device=DEV))
        i = torch.cat((a, b, c))
        target = (M.tidy(data.x[i], data.count[i]) - data.mean) / data.scale
        z = hands(data.writer[i]) + 0.08 * torch.randn(len(i), M.Z, device=DEV)
        rep = lambda t: t.repeat((k,) + (1,) * (t.dim() - 1))
        v = pen(rep(z), torch.randn(k * len(i), M.NOISE, device=DEV), rep(data.cur[i]), rep(data.prev[i]),
                rep(data.nxt[i]), rep(data.exit[i]), rep(data.count[i]))
        m = M.known(data.x[i], data.follows[i], data.uji[i])
        made = (M.tidy(v * data.scale + data.mean, rep(data.count[i])) - data.mean) / data.scale
        err = F.smooth_l1_loss(made, rep(target * m), beta=0.2, reduction="none") * rep(m)
        # Where the ink goes counts most.
        err[:, :2 * M.BODY] *= 3
        best = err.view(k, len(i), -1).sum(2)
        loss = (best.amin(0) + 0.05 * best.mean(0)).mean() / M.SIZE
        opt.zero_grad()
        loss.backward()
        opt.step()
        if step % 1000 == 999 or step == steps - 1:
            z_table = hands.weight[data.letter_writers]
            print("warm", step + 1, round(float(loss), 4), probe(data, pen.eval(), z_table, eye), flush=True)
            pen.train()
            torch.save({"pen": pen.state_dict(), "hands": hands.weight.detach().cpu()}, out / "warm.pt")


def features(v, follows):
    """What conditional transport compares, two letters at a time: the shape,
    the slant, the join and the speed."""
    out = []
    for k in (1, 0):
        u = v[:, k]
        x, y = u[:, :M.BODY] - u[:, :M.BODY].amin(1, keepdim=True), u[:, M.BODY:2 * M.BODY]
        dx, dy = x[:, 1:] - x[:, :-1], y[:, 1:] - y[:, :-1]
        steep = torch.sigmoid(8 * (dy.abs() - dx.abs()))
        slant = (steep * dx * torch.tanh(12 * dy)).sum(1) / (steep * dy.abs()).sum(1).clamp_min(0.3)
        length = (dx * dx + dy * dy + 1e-6).sqrt().sum(1)
        join = u[:, M.AT_JOIN:M.HAS_JOIN].abs().mean(1) * 4
        out += [x[:, ::2] / 2, y[:, ::2] / 2,
                torch.stack((x.amax(1), slant * 3, length / 6, torch.tanh(2 * u[:, M.HAS_JOIN]) * follows[:, k],
                             join * follows[:, k], u[:, M.GAP] * 2 * follows[:, k], u[:, M.LONG],
                             u[:, 3 * M.BODY:4 * M.BODY].std(1)), 1)]
    return torch.cat(out, 1)


# The letters a stranger mistook, and how much more their names weigh.
MISTAKEN = "eiIYrGkvlct"


def legible(eye, made, cur, count):
    """The share of the pen's letters a reader cannot name. The auxiliary which
    keeps letters while the critic teaches the hand."""
    v = M.tidy(made, count)
    jitter = 0.05 * torch.randn(len(v), 2 * M.BODY, device=v.device)
    v = torch.cat((v[:, :2 * M.BODY] + jitter, v[:, 2 * M.BODY:]), 1)
    weigh = torch.ones(SPACE + 1, device=v.device)
    weigh[[CHARS.index(c) for c in MISTAKEN]] = 2.5
    lost = F.cross_entropy(eye(raster(v)), same(cur), label_smoothing=0.05, reduction="none")
    return (lost * weigh[cur]).sum() / weigh[cur].sum()


def shaped(made, cur, count, sizes):
    """How far the pen's mistaken letters are from the plain form of their signs
    (hand_draws.form), so that what a reader alone would pass is not enough."""
    from hand_draws import form

    v = M.tidy(made, count)
    lost = [form(c, v[cur == CHARS.index(c)], sizes[CHARS.index(c)]) for c in MISTAKEN if (cur == CHARS.index(c)).any()]
    return torch.cat(lost).clamp_max(2.0).mean() if lost else v.sum() * 0


def realism(data, pen, rows, eye):
    """How far the pen's letters are from held-out writers' in what a reader sees
    of them (kernel distance per letter; no critic involved). And real training
    writers against the same, for scale."""
    torch.manual_seed(11)
    feats = eye[:-2]
    held = torch.nonzero(~data.train)[:, 0]
    seen = torch.nonzero(data.train)[:, 0]
    out, floor = [], []
    for c in range(SPACE):
        a = held[data.cur[held] == c]
        b = seen[data.cur[seen] == c]
        if len(a) < 12 or len(b) < 12:
            continue
        a = a[torch.randint(len(a), (64,))]
        b = b[torch.randint(len(b), (64,))]
        z = rows[torch.randint(len(rows), (64,), device=DEV)]
        made = written(pen, z, data.cur[a], data.prev[a], data.nxt[a], data.count[a])
        x, y, w = (F.normalize(feats(raster(M.tidy(u, data.count[a]))), dim=1) for u in (data.x[a], data.x[b], made))
        kernel = lambda p, q: torch.exp(-torch.cdist(p, q) ** 2 / 0.5).mean()
        out.append(float(kernel(x, x) + kernel(w, w) - 2 * kernel(x, w)))
        floor.append(float(kernel(x, x) + kernel(y, y) - 2 * kernel(x, y)))
    return round(float(np.mean(out)), 4), round(float(np.mean(floor)), 4)


def gan(data, out, steps, total=8000, aux=0.3, critic_rate=0.6):
    torch.manual_seed(4)
    warmed = torch.load(out / "warm.pt", map_location=DEV)
    pen, critic = M.Pen().to(DEV), M.Critic().to(DEV)
    init.deterministic_orthogonal_(critic, seed=1)
    pen.load_state_dict(warmed["pen"])
    # A low rate and fixed names of letters: at the recipe's own rate, or with the
    # names trained on, legibility fell within 500 steps.
    recipe = get_recipe("unified_v22", z_dim=M.Z, num_particles=PARTICLES, total_steps=total, batch_size=BATCH, lr=3e-4,
                        d_lr_mult=critic_rate)
    prior = init.deterministic_orthogonal_(recipe.make_prior(), seed=0).to(DEV)
    with torch.no_grad():
        writers = data.letter_writers[torch.arange(PARTICLES, device=DEV) % len(data.letter_writers)]
        jitter = 0.12 * torch.randn(PARTICLES, M.Z, device=DEV)
        prior.z.copy_(warmed["hands"].to(DEV)[writers] + jitter)

    class Judge(nn.Module):
        """The critic takes normalized numbers, as the pen gives them."""

        def __init__(self):
            super().__init__()
            self.critic = critic

        def forward(self, v, cur, prev, nxt, follows, uji, count):
            return self.critic(v * data.scale + data.mean, cur, prev, nxt, follows, uji, count)

    D = Judge().to(DEV)
    loss = recipe.make_loss()
    for m in (pen.cur, pen.prev, pen.next):
        m.requires_grad_(False)
    opt_g, opt_d = recipe.make_optimizers(pen, D, prior, ema_critic=copy.deepcopy(D))
    spread = recipe.make_prior_regularizer(prior=prior)
    penalty = recipe.make_critic_penalty(opt_d)
    bind_formulation_records(recipe, opt_d, loss, spread, generator=pen)
    rates = [[g["lr"] for g in o.param_groups] for o in (opt_g, opt_d)]
    print("rates", rates, type(prior).__name__, flush=True)
    slow, rows = copy.deepcopy(pen).eval(), prior.z.detach().clone()
    start = 0
    if (out / "gan.pt").exists():
        s = torch.load(out / "gan.pt", map_location=DEV, weights_only=False)
        start = s["step"]
        for thing, k in ((pen, "pen"), (D, "critic"), (prior, "prior"), (slow, "slow")):
            thing.load_state_dict(s[k])
        rows.copy_(s["rows"])
        opt_g.load_state_dict(s["opt_g"])
        opt_d.load_state_dict(s["opt_d"])
    eye = load_reader(out)
    from hand_draws import usual_sizes

    sizes = usual_sizes(data)
    # Fixed short names for the letters, for conditional transport.
    names = torch.randn(SPACE + 1, 16, generator=torch.Generator().manual_seed(9)).to(DEV) / 2
    # A third of the batch is the signs, where capitals come from.
    half = BATCH * 2 // 3
    eye.requires_grad_(False)
    began = time.time()
    for step in range(start, start + steps):
        with serial_autograd():
            scale_learning_rates(step, recipe, (opt_g, opt_d), rates, prior, penalty=penalty)
            who = data.pair_writers[torch.randint(len(data.pair_writers), (half * 2 // 3,), device=DEV)]
            a = torch.cat((data.draw(data.pairs, who),
                           data.draw(data.of_pair, torch.randint(LOWER, (half - len(who),), device=DEV))))
            who = data.writer[a]
            sign = data.sign_writers[torch.randint(len(data.sign_writers), (BATCH - half,), device=DEV)]
            a = torch.cat((a, data.draw(data.signs, sign)))
            b = torch.cat((a[:half] + 1, data.draw(data.signs, sign)))
            c = data.draw(data.letters, torch.cat((who, sign)))
            ids = torch.stack((a, b, c), 1)
            follows = data.follows[ids]
            follows[half:, 1] = False
            cond = (data.cur[ids], data.prev[ids], data.nxt[ids], follows, data.uji[ids], data.count[ids])
            sigma = SIGMA
            real = (data.x[ids] - data.mean) / data.scale
            real = real + sigma * torch.randn_like(real)

            def compose():
                z, index = prior.sample(BATCH)
                made = []
                exit_ = data.exit[a]
                for k in range(3):
                    i = ids[:, k]
                    if k == 1:
                        exit_ = M.exits(pen.plain(made[0])) * follows[:, 1:2]
                    elif k == 2:
                        exit_ = data.exit[c]
                    e = torch.randn(BATCH, M.NOISE, device=DEV)
                    made.append(pen(z, e, data.cur[i], data.prev[i], data.nxt[i], exit_, data.count[i]))
                v = torch.stack(made, 1)
                return v + sigma * torch.randn_like(v), index

            pen.train()
            with torch.no_grad():
                fake, _ = compose()
            opt_d.zero_grad(set_to_none=True)
            d_loss = loss.d_loss(D(real, *cond), D(fake, *cond))
            (d_loss + penalty(D, real, fake, *cond)).backward()
            opt_d.step()

            def seen(v):
                plain = v.flatten(0, 1) * data.scale + data.mean
                return features(M.tidy(plain, data.count[ids].flatten()).view(BATCH, 3, -1), follows.float())

            context = torch.cat((names[data.cur[b]], names[data.cur[a]]), 1)
            with critic_g_step_mode(D):
                opt_g.zero_grad(set_to_none=True)
                fake, index = compose()
                g_loss = loss.g_loss(D(fake, *cond), D(real, *cond).detach(),
                                     transport_inputs=(seen(fake), seen(real), context, data.cur[b]))
                plain = (fake * data.scale + data.mean).flatten(0, 1)
                read = legible(eye, plain, data.cur[ids].flatten(), data.count[ids].flatten())
                read = read + shaped(plain, data.cur[ids].flatten(), data.count[ids].flatten(), sizes)
                if hasattr(opt_g, "set_sampled_rows"):
                    opt_g.set_sampled_rows(prior.z, index)
                constraint_geometry_backward(g_loss + spread(prior.z[index.unique()]) + aux * read, opt_g, (g_loss, read))
                opt_g.step()
        with torch.no_grad():
            for p, q in zip(slow.parameters(), pen.parameters()):
                p.lerp_(q, 0.004)
            rows.lerp_(prior.z, 0.004)
        done = step + 1
        if done % 250 == 0 or done == start + steps or done == start + 20:
            print("gan", done, int(time.time() - began), "s d", round(float(d_loss), 3), "g", round(float(g_loss), 3),
                  "read", round(float(read), 3), "served", probe(data, slow, rows, eye),
                  "realism", realism(data, slow, rows, eye), flush=True)
        if done % 250 == 0 or done == start + steps:
            torch.save({"step": done, "pen": pen.state_dict(), "critic": D.state_dict(), "prior": prior.state_dict(),
                        "slow": slow.state_dict(), "rows": rows, "opt_g": opt_g.state_dict(),
                        "opt_d": opt_d.state_dict()}, out / "gan.pt")
            torch.save({"step": done, "pen": slow.state_dict(), "rows": rows.cpu()}, out / f"served-{done}.pt")


if __name__ == "__main__":
    data, out, stage = Data(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
    out.mkdir(parents=True, exist_ok=True)
    if stage == "reader":
        reader(data, out)
    elif stage == "warm":
        warm(data, out, *map(int, sys.argv[4:]))
    else:
        gan(data, out, int(sys.argv[4]), *(int(a) for a in sys.argv[5:6]), *(float(a) for a in sys.argv[6:8]))

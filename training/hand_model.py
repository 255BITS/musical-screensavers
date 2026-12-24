"""The pen network, its critic, and how its numbers become pen strokes.
transport/cast/hand.js does the same composing in the player."""

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from hand_prep import BODY, CHARS, JOIN, MARK, SIZE, SPACE, STROKES, shares

Z, NOISE, WIDE = 16, 8, 176
LOWER = 26
AT_MARK, AT_JOIN = 4 * BODY, 4 * BODY + 2 * MARK + 1
HAS_MARK, HAS_JOIN, GAP, LONG, SHEAR = AT_JOIN - 1, SIZE - 4, SIZE - 3, SIZE - 2, SIZE - 1


def spline(n, knots=None):
    """The least squares projection of n points onto a cubic B-spline with about
    a third as many knots. A pen cannot tremble inside it, so the critic cannot win
    on the tablet's tremble and the network need not learn it."""
    k = knots or max(4, n // 3 + 3)
    t = np.r_[[0, 0, 0], np.linspace(0, 1, k - 2), [1, 1, 1]]
    u = np.linspace(0, 1, n)
    b = ((u[:, None] >= t[None, :-1]) & (u[:, None] < t[None, 1:])).astype(float)
    b[-1] = 0
    b[-1, np.flatnonzero(t[:-1] < 1)[-1]] = 1
    for d in range(1, 4):
        a = np.zeros((n, len(t) - d - 1))
        for i in range(len(t) - d - 1):
            if t[i + d] > t[i]:
                a[:, i] += (u - t[i]) / (t[i + d] - t[i]) * b[:, i]
            if t[i + d + 1] > t[i + 1]:
                a[:, i] += (t[i + d + 1] - u) / (t[i + d + 1] - t[i + 1]) * b[:, i + 1]
        b = a
    return b @ np.linalg.pinv(b)


def body_smoother(count):
    """[32, 32]: each stroke of a letter smoothed by itself."""
    out = np.zeros((BODY, BODY))
    at = 0
    for n in shares([None] * count, BODY):
        out[at:at + n, at:at + n] = spline(int(n))
        at += n
    return out


BODIES = torch.tensor(np.stack([body_smoother(k) for k in range(1, STROKES + 1)]), dtype=torch.float32)
EIGHT = torch.tensor(spline(8), dtype=torch.float32)
assert MARK == JOIN == 8


def tidy(v, count):
    """Plain numbers as they are drawn: path, dot and join smoothed. Real and
    made letters alike go through this."""
    body = BODIES.to(v.device)[count - 1]
    eight = EIGHT.to(v.device)
    x = (body @ v[:, :BODY, None])[..., 0]
    y = (body @ v[:, BODY:2 * BODY, None])[..., 0]
    parts = [v[:, AT_MARK:AT_MARK + MARK], v[:, AT_MARK + MARK:AT_MARK + 2 * MARK]]
    parts += [v[:, AT_JOIN:AT_JOIN + JOIN], v[:, AT_JOIN + JOIN:AT_JOIN + 2 * JOIN]]
    mx, my, jx, jy = (p @ eight.T for p in parts)
    return torch.cat((x, y, v[:, 2 * BODY:AT_MARK], mx, my, v[:, HAS_MARK:AT_JOIN], jx, jy,
                      v[:, HAS_JOIN:]), 1)


class Pen(nn.Module):
    """A letter from who writes it (z), what it is, its neighbors, where the pen
    left the letter before, in how many strokes and a little chance."""

    def __init__(self):
        super().__init__()
        self.cur = nn.Embedding(SPACE + 1, 24)
        self.prev = nn.Embedding(SPACE + 1, 12)
        self.next = nn.Embedding(SPACE + 1, 12)
        n = 24 + 12 + 12 + Z + NOISE + 2 + STROKES
        self.layers = nn.ModuleList([nn.Linear(n, WIDE)] + [nn.Linear(WIDE + n, WIDE) for _ in range(2)])
        self.out = nn.Linear(WIDE + n, SIZE)
        self.register_buffer("mean", torch.zeros(SIZE))
        self.register_buffer("scale", torch.ones(SIZE))

    def forward(self, z, noise, cur, prev, nxt, exit_, count):
        """Normalized numbers; plain() makes them lengths again."""
        many = F.one_hot(count - 1, STROKES).to(z.dtype)
        given = torch.cat((self.cur(cur), self.prev(prev), self.next(nxt), z, noise, exit_, many), -1)
        h = F.leaky_relu(self.layers[0](given), 0.2)
        for layer in list(self.layers)[1:]:
            h = F.leaky_relu(layer(torch.cat((h, given), -1)), 0.2)
        return self.out(torch.cat((h, given), -1))

    def plain(self, v):
        return v * self.scale + self.mean


def exits(v):
    """Where the pen leaves a letter (plain numbers), from its right edge."""
    x, y = v[:, :BODY], v[:, BODY:2 * BODY]
    return torch.stack((x[:, -1] - x.amax(1), y[:, -1]), 1)


def known(v, follows, uji):
    """Which numbers of v were recorded: no timing for the signs, no space or join
    at the start of a word, no dot or join where there is none."""
    m = torch.ones(len(follows), SIZE, device=follows.device)
    m[v[:, HAS_MARK] < 0, AT_MARK:HAS_MARK] = 0
    m[v[:, HAS_JOIN] < 0, AT_JOIN:HAS_JOIN] = 0
    m[uji, 3 * BODY:4 * BODY] = 0
    m[uji, LONG] = 0
    m[uji, SHEAR] = 0
    m[~follows, AT_JOIN:HAS_JOIN + 1] = 0
    m[~follows, GAP] = 0
    return m


def recorded(follows, uji):
    """The same for the critic, which must not learn it from the numbers."""
    one = torch.zeros(len(follows), SIZE, device=follows.device)
    return known(one, follows, uji)


def canonical(v):
    """Real and drawn letters put the same way before the critic sees them, so
    that it judges handwriting and not the bookkeeping: left edge at zero, yes
    or no as near one or minus one, time shares which add up."""
    left = v[:, :BODY].amin(1, keepdim=True)

    def flag(a):
        # Exactly yes or no, with the slope of a soft one.
        soft = torch.tanh(2 * a)
        return soft + (torch.where(a > 0, 1.0, -1.0) - soft).detach()

    dt = F.softplus(v[:, 3 * BODY + 1:4 * BODY] * 8) / 8
    dt = torch.cat((torch.zeros_like(dt[:, :1]), dt / dt.sum(1, keepdim=True) * (BODY - 1)), 1)
    mark = flag(v[:, HAS_MARK:HAS_MARK + 1])
    join = flag(v[:, HAS_JOIN:HAS_JOIN + 1])
    return torch.cat((
        v[:, :BODY] - left, v[:, BODY:2 * BODY], torch.ones_like(left), flag(v[:, 2 * BODY + 1:3 * BODY]), dt,
        (v[:, AT_MARK:AT_MARK + MARK] - left) * (mark + 1) / 2, v[:, AT_MARK + MARK:HAS_MARK] * (mark + 1) / 2, mark,
        v[:, AT_JOIN:HAS_JOIN] * (join + 1) / 2, join, v[:, GAP:]), 1)


class Across(nn.Module):
    """A convolution along the pen's way, written as one linear layer over each
    window of a [batch, places, features] sequence (the card's own convolution
    is a hundred times slower at this size)."""

    def __init__(self, inside, outside, wide, step):
        super().__init__()
        self.wide, self.step = wide, step
        self.weigh = nn.Linear(inside * wide, outside)

    def forward(self, x):
        edge = self.wide // 2
        x = F.pad(x, (0, 0, edge, edge)).unfold(1, self.wide, self.step)
        return F.leaky_relu(self.weigh(x.flatten(2)), 0.2)


class Letter(nn.Module):
    """One letter as a sequence of 48 places along the pen's way."""

    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(Across(18, 32, 5, 1), Across(32, 48, 5, 2), Across(48, 64, 5, 2),
                                 Across(64, 64, 3, 2), nn.Flatten(), nn.Linear(64 * 6, 192), nn.LeakyReLU(0.2))

    def forward(self, v):
        n = len(v)
        x, y = v[:, :BODY], v[:, BODY:2 * BODY]
        step = lambda a: torch.cat((torch.zeros_like(a[:, :1]), a[:, 1:] - a[:, :-1]), 1) * 4
        zero = torch.zeros_like(x[:, :MARK])
        # How the line bends from point to point: a trembling hand shows here.
        bend = lambda a: step(step(a))
        body = torch.stack((x, y, step(x), step(y), v[:, 2 * BODY:3 * BODY], v[:, 3 * BODY:4 * BODY], bend(x), bend(y)), 1)
        mx, my = v[:, AT_MARK:AT_MARK + MARK], v[:, AT_MARK + MARK:AT_MARK + 2 * MARK]
        mark = torch.stack((mx, my, step(mx), step(my), zero, zero, zero, zero), 1)
        jx, jy = v[:, AT_JOIN:AT_JOIN + JOIN] * 3, v[:, AT_JOIN + JOIN:AT_JOIN + 2 * JOIN] * 3
        join = torch.stack((jx, jy, step(jx), step(jy), zero, zero, zero, zero), 1)
        seq = torch.cat((body, mark, join), 2)
        part = torch.zeros(n, 3, seq.shape[2], device=v.device)
        part[:, 0, :BODY], part[:, 1, BODY:BODY + MARK], part[:, 2, BODY + MARK:] = 1, 1, 1
        whole = v[:, [HAS_MARK, HAS_JOIN, GAP, LONG, SHEAR, 0, BODY]]
        whole = whole[:, :, None].expand(-1, -1, seq.shape[2])
        return self.net(torch.cat((seq, part, whole), 1).transpose(1, 2))


class Critic(nn.Module):
    """Two letters as they stand in a word, and one more by the same writer."""

    def __init__(self):
        super().__init__()
        self.letter = Letter()
        self.cur = nn.Embedding(SPACE + 1, 192)
        self.side = nn.Embedding(SPACE + 1, 24)
        self.judge = nn.Sequential(nn.Linear(192 + 48 + 2 + 192, 256), nn.LeakyReLU(0.2), nn.Linear(256, 192))
        self.alone = nn.Linear(192, 1)
        self.hand = nn.Sequential(nn.Linear(3 * 192, 256), nn.LeakyReLU(0.2), nn.Linear(256, 256),
                                  nn.LeakyReLU(0.2), nn.Linear(256, 1))

    def forward(self, v, cur, prev, nxt, follows, uji, count):
        """v: [batch, 3, SIZE] plain numbers; the rest [batch, 3]."""
        n = len(v)
        v = v.flatten(0, 1)
        cur, prev, nxt, follows, uji, count = (a.flatten() for a in (cur, prev, nxt, follows, uji, count))
        h = self.letter(canonical(tidy(v, count)) * recorded(follows, uji))
        flags = torch.stack((follows, uji), 1).float()
        h = self.judge(torch.cat((h, self.side(prev), self.side(nxt), flags, self.cur(cur)), 1))
        score = self.alone(F.leaky_relu(h, 0.2))[:, 0] + (self.cur(cur) * h).sum(1) / 8
        h = F.leaky_relu(h + self.cur(cur), 0.2).view(n, 3, -1)
        return score.view(n, 3).sum(1) / 3 + self.hand(h.flatten(1))[:, 0]


def starts_of(count):
    """Where the strokes of a letter begin among its points."""
    starts = np.zeros(BODY, bool)
    starts[np.r_[0, np.cumsum(shares([None] * count, BODY))[:-1]]] = True
    return starts


def compose(vectors, texts_row, counts, gaps=None, spaces=None):
    """One row of text from the plain numbers of its letters (in reading order,
    spaces left out) into strokes: lists of (x, y, seconds), and what was
    joined. The dots and crosses follow each word.

    gaps(k, before, after) and spaces(word) give the space before the k-th
    letter and before a word (hand_space.py)."""
    strokes, k, cursor, now = [], 0, 0.0, 0.0
    joins = pairs = 0
    lean = [float(v[SHEAR]) for v in vectors]
    lean = float(np.clip(np.mean(lean), -0.05, 0.2)) if lean else 0.0
    vectors = [tidy(torch.from_numpy(np.asarray(v))[None], torch.tensor([int(c)]))[0].numpy()
               for v, c in zip(vectors, counts)]
    for w, word in enumerate(texts_row.split(" ")):
        marks, right, last = [], None, None
        for i, c in enumerate(word):
            v = vectors[k]
            k += 1
            x, y = v[:BODY].copy(), v[BODY:2 * BODY]
            starts = starts_of(int(counts[k - 1]))
            least = float(x.min())
            x -= least
            low = i and c in CHARS[:LOWER] and word[i - 1] in CHARS[:LOWER]
            if i == 0:
                left = cursor + (spaces(w) if spaces and w else 1.0 if w else 0.0)
            else:
                gap = gaps(k - 1) if gaps else (float(v[GAP]) if low else 0.2)
                left = right + float(np.clip(gap, -0.3, 0.9))
            x += left
            joined = False
            if low:
                pairs += 1
                p0, p1 = last, (x[0], y[0])
                if (v[HAS_JOIN] > 0 and p1[0] - p0[0] > -0.35
                        and np.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 1.5):
                    t = np.linspace(0, 1, JOIN)
                    bx = p0[0] + t * (p1[0] - p0[0]) + v[AT_JOIN:AT_JOIN + JOIN]
                    by = p0[1] + t * (p1[1] - p0[1]) + v[AT_JOIN + JOIN:AT_JOIN + 2 * JOIN]
                    bx[0], by[0], bx[-1], by[-1] = p0[0], p0[1], p1[0], p1[1]
                    reach = float(np.hypot(np.diff(bx), np.diff(by)).sum())
                    for j in range(1, JOIN):
                        now += reach / 6 / (JOIN - 1)
                        strokes[-1].append((bx[j], by[j], now))
                    joined = True
                    joins += 1
            dt = np.clip(v[3 * BODY:4 * BODY], 0.05, 6).copy()
            dt[0] = 0
            seconds = float(np.exp(np.clip(v[LONG], np.log(0.12), np.log(1.6))))
            t = np.cumsum(dt) / dt.sum() * seconds
            if not joined:
                now += 0.14
            base = now
            # The bar of a t waits until the word is written.
            bar = int(np.flatnonzero(starts)[1]) if c == "t" and starts.sum() > 1 else BODY
            for j in range(bar):
                if starts[j] and not (j == 0 and joined):
                    strokes.append([])
                strokes[-1].append((x[j], y[j], base + t[j]))
            now = base + t[bar - 1]
            last = (x[bar - 1], y[bar - 1])
            if bar < BODY:
                marks.append((list(zip(x[bar:], y[bar:])), t[-1] - t[bar]))
            right = float(x.max())
            # An i, j or t is never left bare; where the dot or bar goes is the hand's.
            if c in "ij" or c == "t" or (c == "f" and v[HAS_MARK] > 0 and bar == BODY):
                mx = v[AT_MARK:AT_MARK + MARK] - least + left
                my = v[AT_MARK + MARK:AT_MARK + 2 * MARK]
                marks.append((list(zip(mx, my)), 0.16))
        for m, seconds in marks:
            now += 0.16
            strokes.append([(a, b, now + seconds * j / (len(m) - 1)) for j, (a, b) in enumerate(m)])
            now += seconds
        cursor = max(s[0] for st in strokes for s in st)
        now += 0.18
    strokes = [np.array([(a + lean * b, b, t) for a, b, t in s], np.float32) for s in strokes]
    return strokes, joins, pairs

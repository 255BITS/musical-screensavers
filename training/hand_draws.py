"""The careful draws: for each of the sixteen hands and each sign, the chance
numbers (and number of strokes) with which the pen writes it best. The player
still asks the network for every letter; it only asks with these.

    python hand_draws.py DATA.npz OUT HAND_DATA.js
    SIGNS=Y ... only those signs again, for the hands already in HAND_DATA.js

A draw is good when its letter has the form real writers give it (as tall and
wide, a dot close over its stem, a bar which crosses), a reader names it, and it
looks to that reader like something real writers made. All of it is asked in
several neighborhoods, with a little more chance, as the player will. Two a sign
are kept, so that a letter does not repeat itself.
"""

import base64
import json
import os
import re
import sys
from pathlib import Path

import numpy as np
import torch
from torch.nn import functional as F

import hand_gan as G
import hand_model as M
from hand_prep import CHARS, SPACE

TRIES, READ, KEPT, STEP = 1500, 120, 2, 1 / 48
# A hand whose best try at a letter is this far off in form, or this much worse
# than the best hand's, borrows that letter from a hand which can make it.
POOR, BEHIND = 0.3, 0.8
# What a try costs for every x height by which its form is wrong.
FORM = 5.0
HANDS = 16
# Signs made in the strokes which part them from their neighbors, whatever the
# reader thinks: an x of one stroke reads as "ne", a k of one as "h".
# And an i or j with its dot among its strokes gets a second one from the mark.
MADE = {"x": 2, "k": 2, "K": 3, "D": 2, "H": 3, "h": 1, "i": 1, "j": 1, "t": 1, "f": 1}
# What a try costs for being far from real writing, and for being far out.
LIKE, FAR = 3.0, 0.15


def usual_sizes(data):
    """For each sign, how tall, how deep and how wide the real letters are."""
    v = M.tidy(data.x, data.count)
    x, y = v[:, : M.BODY], v[:, M.BODY : 2 * M.BODY]
    of = torch.stack((y.amax(1), y.amin(1), x.amax(1) - x.amin(1), path(v)), 1)
    at = torch.tensor([0.3, 0.75])
    return torch.stack([torch.quantile(of[data.cur == c], at, dim=0) for c in range(len(CHARS))])


def path(v):
    """How far the pen travels in the letter's strokes, lifts left out (nearly:
    one step for each lift is counted)."""
    x, y = v[:, : M.BODY], v[:, M.BODY : 2 * M.BODY]
    return torch.hypot(x[:, 1:] - x[:, :-1], y[:, 1:] - y[:, :-1]).sum(1)


def run(x, y, top, low, high, way):
    """How far the pen goes level, one way (-1 left, 1 right), between two heights."""
    dx = x[:, 1:] - x[:, :-1]
    at = (y[:, 1:] >= low * top[:, None]) & (y[:, 1:] <= high * top[:, None])
    return (F.relu(way * dx) * at).sum(1)


def over(value, low, high):
    return F.relu(low - value) + F.relu(value - high)


def among(x, where, default):
    """The least and greatest of x at the places where holds."""
    low = torch.where(where, x, torch.full_like(x, 9.0)).amin(1)
    high = torch.where(where, x, torch.full_like(x, -9.0)).amax(1)
    some = where.any(1)
    return torch.where(some, low, default), torch.where(some, high, default)


def crossed(x, y):
    """Whether the two halves of a letter cross near the middle of both."""
    half = M.BODY // 2
    a = torch.stack((x[:, :half], y[:, :half]), -1)
    b = torch.stack((x[:, half:], y[:, half:]), -1)
    p, r = a[:, :-1], a[:, 1:] - a[:, :-1]
    q, s = b[:, :-1], b[:, 1:] - b[:, :-1]
    p, r, q, s = p[:, :, None], r[:, :, None], q[:, None], s[:, None]
    cross = lambda u, v: u[..., 0] * v[..., 1] - u[..., 1] * v[..., 0]
    d = cross(r, s)
    d = torch.where(d.abs() < 1e-6, torch.full_like(d, 1e-6), d)
    t, u = cross(q - p, s) / d, cross(q - p, r) / d
    hit = (t >= 0) & (t <= 1) & (u >= 0) & (u <= 1)
    place = torch.arange(half - 1)
    middle = (place >= 3) & (place <= half - 5)
    return (hit & middle[:, None] & middle[None]).flatten(1).any(1)


def form(sign, v, sizes):
    """How far, in x heights, each letter is from the form of its sign."""
    x, y = v[:, : M.BODY], v[:, M.BODY : 2 * M.BODY]
    top, foot, left = y.amax(1), y.amin(1), x.amin(1)
    wide = x.amax(1) - left
    low, high = sizes[0], sizes[1]
    # Small letters of one height are what makes a line easy to read.
    slack = 0.05
    bad = (
        over(top, low[0] - slack, high[0] + slack)
        + over(foot, low[1] - 2 * slack, high[1] + slack)
        + over(wide, low[2] - slack, high[2] + slack)
    )
    bx = v[:, M.AT_MARK : M.AT_MARK + M.MARK]
    by = v[:, M.AT_MARK + M.MARK : M.AT_MARK + 2 * M.MARK]
    lifts = 1 if MADE.get(sign, 1) > 1 else 0
    if not lifts:
        bad = bad + 1.5 * F.relu(path(v) - high[3])
    if sign == "e":
        # An e as tall as this is an l. It goes left over its top and right under.
        bad = bad + 4 * F.relu(top - 1.15)
        bad = bad + 3 * F.relu(0.2 - run(x, y, top, 0.7, 1.2, -1)) + 3 * F.relu(0.15 - run(x, y, top, -0.3, 0.3, 1))
    if sign == "r":
        # Its lowest point is the foot of the stem, at the left: in the middle it is a v.
        lowest = among(x, y < foot[:, None] + 0.15, left)
        bad = bad + 4 * F.relu(lowest[1] - left - 0.35 * wide)
    if sign in "iI":
        # A plain stroke: hooked and bowed ones read as ; ( or {.
        middle = among(x, (y > 0.15 * top[:, None]) & (y < 0.85 * top[:, None]), left)
        bad = bad + 4 * F.relu(middle[1] - middle[0] - 0.18)
    if sign == "i":
        bad = bad + 3 * F.relu(path(v) - 1.2 * (top - foot) - 0.15) + 3 * F.relu(top - 1.25)
    if sign == "s":
        # Left over the top, right across the middle, left along the foot.
        bad = bad + 2 * F.relu(0.22 - run(x, y, top, 0.6, 1.2, -1))
        bad = bad + 2 * F.relu(0.18 - run(x, y, top, 0.2, 0.8, 1))
        bad = bad + 2 * F.relu(0.22 - run(x, y, top, -0.3, 0.4, -1))
        bad = bad + 2 * F.relu(0.4 - wide)
    if sign == "r":
        # A stem down to the line and an arm out at the top.
        stem = among(x, y < 0.3 * top[:, None], left + wide)
        bad = bad + 2 * F.relu(stem[0] - left - 0.3 * wide)
        bad = bad + 2 * F.relu(0.7 * top - y[:, -1]) + 2 * F.relu(left + 0.7 * wide - x[:, -1])
        rise = among(y, x < left[:, None] + 0.25 * wide[:, None], foot)
        bad = bad + 4 * F.relu(0.75 - (rise[1] - rise[0]))
    if sign == "e":
        # Round, not a tall thin loop which reads as an l, with its bar across.
        bad = bad + 2 * F.relu(0.6 * top - wide) + 2 * F.relu(0.25 - run(x, y, top, 0.3, 0.75, 1))
    if sign == "T":
        # The bar lies along the top.
        high_ = among(x, y > 0.82 * top[:, None], left)
        bad = bad + 2 * F.relu(0.65 * wide - (high_[1] - high_[0]))
    if sign == "c":
        # Nothing across its middle, or it is an e.
        inside = (x > left[:, None] + 0.4 * wide[:, None]) & (y > 0.32 * top[:, None]) & (y < 0.68 * top[:, None])
        bad = bad + 0.25 * inside.sum(1).clamp_max(6)
    if sign == "i":
        bad = bad + 2 * F.relu(0.85 - (top - foot)) + F.relu(wide - 0.45)
        # One upright stroke: a lead which wanders across its middle is a scribble.
        middle = among(x, (y > 0.3 * top[:, None]) & (y < 0.75 * top[:, None]), left)
        bad = bad + 3 * F.relu(middle[1] - middle[0] - 0.16)
    if sign == "t":
        # A stem which stands straight: a hooked top reads as an f.
        stem = among(x, y >= 0.45 * top[:, None], left)
        bad = bad + 6 * F.relu(stem[1] - stem[0] - 0.15) + 2 * F.relu(1.45 - top)
    if sign == "f":
        level = by.mean(1, keepdim=True)
        near = (y - level).abs() < 0.2
        stem = (x * near).sum(1) / near.sum(1).clamp_min(1)
        miss = F.relu(bx.amin(1) + 0.15 - stem) + F.relu(stem - bx.amax(1) + 0.15)
        miss = miss + F.relu(0.45 - (bx.amax(1) - bx.amin(1))) + over(level[:, 0], 0.7, 1.2)
        bad = bad + torch.where(v[:, M.HAS_MARK] > 0, miss, torch.zeros_like(miss))
        bad = bad + 2 * F.relu(1.6 - top)
        # A foot which runs off to the right makes an L of it.
        bad = bad + 3 * F.relu(run(x, y, top, -1.0, 0.1, 1) - 0.2)
    if sign in "xX":
        half = M.BODY // 2
        lean = [(x[:, i + half - 1] - x[:, i]) * (y[:, i + half - 1] - y[:, i]) for i in (0, half)]
        # One stroke climbs, the other falls, and they cross.
        bad = bad + 2.0 * (lean[0] * lean[1] >= 0) + 2.0 * ~crossed(x, y)
        for i in (0, half):
            for a, least in ((x, 0.35), (y, 0.55 if sign == "x" else 1.1)):
                part = a[:, i : i + half]
                bad = bad + F.relu(least - (part.amax(1) - part.amin(1)))
    if sign == "k":
        # Its second stroke comes in to the stem and goes out again.
        u, v_ = x[:, M.BODY // 2 :], y[:, M.BODY // 2 :]
        turn = u.argmin(1)
        bad = bad + F.relu(0.3 - (u[:, 0] - u.amin(1))) + F.relu(0.3 - (u[:, -1] - u.amin(1)))
        bad = bad + 0.2 * (F.relu(3.0 - turn) + F.relu(turn - 12.0))
        bad = bad + F.relu(0.4 - (v_[:, 0] - v_[:, -1]))
    if sign in "dbhk":
        stem = among(x, y >= 0.7 * top[:, None], left)
        stem = (stem[0] + stem[1]) / 2
        body = among(x, y < 0.7, stem)
        bad = bad + F.relu(1.7 - top) * 2
        if sign == "d":
            # The bowl stands well out to the left of the stem, and is closed.
            bad = bad + 2 * F.relu(0.5 - (stem - body[0])) + F.relu(body[1] - stem - 0.35)
        else:
            bad = bad + 2 * F.relu(0.4 - (body[1] - stem))
    if sign == "Y":
        # Two arms well below their tips, or it is a 7.
        arm = (y > 0.6 * top[:, None]) & (y < 0.82 * top[:, None])
        bad = bad + 1.5 * ~(arm & (x < left[:, None] + 0.45 * wide[:, None])).any(1)
        bad = bad + 1.5 * ~(arm & (x > left[:, None] + 0.55 * wide[:, None])).any(1)
        bar = run(x, y, top, 0.82, 1.2, 1) + run(x, y, top, 0.82, 1.2, -1)
        bad = bad + 3 * F.relu(bar - 0.3)
    if sign == "h":
        # Its arch stands up beside the stem and comes down to the line.
        stem = among(x, y >= 0.7 * top[:, None], left)[1]
        arch = among(y, x > stem[:, None] + 0.15, foot)[1]
        bad = bad + 4 * F.relu(0.75 - arch) + 3 * F.relu(y[:, -1] - 0.35)
    if sign in "ao":
        # An empty bowl: a stroke through it makes an e.
        inside = (x > left[:, None] + 0.3 * wide[:, None]) & (x < left[:, None] + 0.55 * wide[:, None])
        inside = inside & (y > 0.35 * top[:, None]) & (y < 0.65 * top[:, None])
        bad = bad + 0.25 * inside.sum(1).clamp_max(6)
    if sign == "o":
        # Closed: a right side as tall as half the letter, and a top over it.
        side = among(y, x > left[:, None] + 0.75 * wide[:, None], foot)
        bad = bad + 3 * F.relu(0.45 * top - (side[1] - side[0]))
        bad = bad + 3 * F.relu(0.2 - run(x, y, top, 0.7, 1.2, -1) - run(x, y, top, 0.7, 1.2, 1))
    if sign == "H":
        # Two upright stems, nothing between them at top or foot, a level bar.
        for side in (x <= left[:, None] + 0.25 * wide[:, None], x >= left[:, None] + 0.75 * wide[:, None]):
            reach = among(y, side, foot)
            bad = bad + 3 * F.relu(0.75 * top - (reach[1] - reach[0]))
        between = (x > left[:, None] + 0.35 * wide[:, None]) & (x < left[:, None] + 0.65 * wide[:, None])
        for part in (y > 0.8 * top[:, None], y < 0.2 * top[:, None]):
            bad = bad + 1.5 * (between & part).any(1)
        bar = run(x, y, top, 0.3, 0.8, 1) + run(x, y, top, 0.3, 0.8, -1)
        bad = bad + 3 * F.relu(0.6 * wide - bar)
        inner = among(y, (x > left[:, None] + 0.3 * wide[:, None]) & (x < left[:, None] + 0.7 * wide[:, None]), top / 2)
        bad = bad + 4 * F.relu(inner[1] - inner[0] - 0.2)
    if sign == "Y":
        # Both arms start high and far apart, and one stem stands below them.
        tips = y > 0.82 * top[:, None]
        bad = bad + 1.5 * ~(tips & (x < left[:, None] + 0.25 * wide[:, None])).any(1)
        bad = bad + 1.5 * ~(tips & (x > left[:, None] + 0.75 * wide[:, None])).any(1)
        stem = among(x, (y > 0.1 * top[:, None]) & (y < 0.3 * top[:, None]), left)
        bad = bad + 3 * F.relu(stem[1] - stem[0] - 0.25)
        # A left arm which only ticks leaves a 7.
        arm = among(y, x < left[:, None] + 0.35 * wide[:, None], foot)
        bad = bad + 4 * F.relu(0.4 * top - (arm[1] - arm[0]))
    if sign == "I":
        middle = among(x, (y > 0.15 * top[:, None]) & (y < 0.85 * top[:, None]), left)
        bad = bad + 8 * F.relu(middle[1] - middle[0] - 0.1)
    if sign == "D":
        rim = x <= left[:, None] + 0.3 * wide[:, None]
        for part in (y >= 0.8 * top[:, None], y <= 0.25 * top[:, None]):
            bad = bad + 1.5 * ~(rim & part).any(1)
        middle = (y > 0.3 * top[:, None]) & (y < 0.7 * top[:, None])
        bad = bad + 2 * F.relu(left + 0.75 * wide - among(x, middle, left)[1])
        bad = bad + F.relu(0.8 - wide)
    if sign == "G":
        # Its bar: the line lies level, low down on the right.
        dx, dy = x[:, 1:] - x[:, :-1], y[:, 1:] - y[:, :-1]
        at = (x[:, 1:] > left[:, None] + 0.45 * wide[:, None]) & (y[:, 1:] > 0.3 * top[:, None])
        at = at & (y[:, 1:] < 0.65 * top[:, None]) & (dy.abs() < 0.6 * dx.abs())
        bad = bad + 3 * F.relu(0.45 - (dx.abs() * at).sum(1))
        bad = bad + F.relu(0.9 - wide)
        # An open mouth, or it is an O; and an arm over it.
        right = x > left[:, None] + 0.75 * wide[:, None]
        mouth = right & (y > 0.62 * top[:, None]) & (y < 0.76 * top[:, None])
        bad = bad + 1.5 * mouth.any(1)
        arm = (x > left[:, None] + 0.6 * wide[:, None]) & (y > 0.76 * top[:, None])
        bad = bad + 1.5 * ~arm.any(1)
    return bad


def around(sign, c, k, tries):
    """What stands beside the letter in the k-th neighborhood tried."""
    cur = torch.full((tries,), c)
    prev, nxt = torch.full((tries,), SPACE), torch.full((tries,), SPACE)
    exit_ = torch.zeros(tries, 2)
    if c < 26:
        before = {"i": "a", "d": "r", "x": "i", "t": "a", "f": "o", "r": "e", "e": "r"}.get(sign, "n")
        other = int(torch.randint(26, (1,)))
        if k:
            prev[:] = CHARS.index(before) if k == 1 else other
            exit_[:, 0], exit_[:, 1] = -0.1, 0.25
        if k < 3:
            nxt[:] = int(torch.randint(26, (1,)))
    return cur, prev, nxt, exit_


def chosen(eye, pen, particles, usual, sizes, signs, tries=300):
    """The HANDS particles whose worst letters are the least bad, unlike one another."""
    total, shape = 0, []
    weigh = 0
    for c in signs:
        sign = CHARS[c]
        cls = int(G.same(torch.tensor(c)))
        torch.manual_seed(c)
        noise = 0.75 * torch.randn(tries, M.NOISE)
        many = torch.full((tries,), MADE.get(sign, int(usual[c])))
        cur, prev, nxt, exit_ = around(sign, c, 2, tries)
        scores = []
        for z in particles:
            u = M.tidy(pen.plain(pen(z.expand(tries, -1), noise, cur, prev, nxt, exit_, many)), many)
            bad = form(sign, u, sizes[c])
            few = (FORM * bad).argsort()[:12]
            logp = eye(G.raster(u[few])).log_softmax(1)[:, cls]
            score = logp.clamp_min(-6) - FORM * bad[few]
            scores.append(score.topk(2).values.mean().clamp_min(-6))
            if sign in "aenrs":
                shape.append(u[few[0], : 2 * M.BODY])
        scores = torch.stack(scores)
        # The ones which most often read as another letter weigh most.
        heavy = 4 if sign in "GDsrxkt" else 3 if sign in "aeinolhdufg" else 2
        total, weigh = total + heavy * scores, weigh + heavy
        print("hands tried on", sign, flush=True)
    total = total / weigh
    style = torch.cat(shape).view(-1, len(particles), 2 * M.BODY).transpose(0, 1).flatten(1)
    good = total.topk(3 * HANDS).indices.tolist()
    taken = [good.pop(0)]
    while len(taken) < HANDS:
        far = torch.stack([(style[good] - style[k]).norm(dim=1) for k in taken]).amin(0)
        best = max(range(len(good)), key=lambda i: float(total[good[i]] + 0.04 * far[i].clamp_max(5)))
        taken.append(good.pop(best))
    print("hands", taken, "score", round(float(total[taken].mean()), 3), "of all", round(float(total.mean()), 3))
    return particles[taken]


@torch.no_grad()
def main(data_path, out, target):
    out = Path(out)
    torch.manual_seed(6)
    data = G.Data(data_path)
    eye = G.load_reader(out)
    feats = eye[:-2]
    s = torch.load(out / "packed.pt")
    pen = M.Pen().eval()
    pen.load_state_dict(s["pen"])
    rows, usual = s["rows"], s["counts"]
    sizes = usual_sizes(data)
    particles = s["all"][:: max(1, len(s["all"]) // 160)]
    only = os.environ.get("SIGNS")
    if only:
        text = Path(target).read_text()
        rows = torch.tensor(json.loads(re.search(r"export const hands = (\[.*?\]\]);", text).group(1)))
        old = base64.b64decode(re.search(r"export const draws =\n  '([^']*)';", text).group(1))
        table = np.frombuffer(old, np.int8).reshape(len(rows), len(CHARS), KEPT, M.NOISE + 2).copy()
    else:
        signs = [c for c, sign in enumerate(CHARS) if sign.isalpha()]
        rows = chosen(eye, pen, particles, usual, sizes, signs)
        table = np.zeros((len(rows), len(CHARS), KEPT, M.NOISE + 2), np.int8)
    total_form = []
    for c, sign in enumerate(CHARS):
        if only and sign not in only:
            continue
        cls = int(G.same(torch.tensor(c)))
        real = torch.nonzero((data.cur == c) & data.train)[:, 0]
        real = real[torch.randperm(len(real))[:600]]
        v = M.tidy(data.x[real], data.count[real])
        f = F.normalize(feats(G.raster(v)), dim=1)
        # The real ones which are themselves well read.
        f = f[eye(G.raster(v))[:, cls].topk(min(200, len(v))).indices]
        counts = [int(usual[c])]
        share = torch.bincount(data.count[data.cur == c], minlength=5)[1:5].float()
        counts += [k for k in range(1, 5) if k != counts[0] and share[k - 1] > 0.2 * share.sum()]
        counts = [MADE[sign]] if sign in MADE else counts
        noise = 0.75 * torch.randn(TRIES, M.NOISE)
        noise[0] = 0
        many = torch.tensor([counts[i % len(counts)] for i in range(TRIES)])
        worst, marks = [], []
        for h, z in enumerate(rows):
            made, bad = [], 0
            for k in range(4):
                torch.manual_seed(100 * c + 16 * k + h)
                cur, prev, nxt, exit_ = around(sign, c, k, TRIES)
                jitter = noise + 0.06 * torch.randn(TRIES, M.NOISE) * (k > 0)
                u = pen.plain(pen(z.expand(TRIES, -1), jitter, cur, prev, nxt, exit_, many))
                if sign in "ijt":
                    u[:, M.HAS_MARK] = 1
                u = M.tidy(u, many)
                made.append(u)
                bad = bad + form(sign, u, sizes[c])
            bad = bad / 4
            far = noise.pow(2).mean(1)
            few = (FORM * bad + FAR * far).argsort()[:READ]
            score = 0
            for u in made[:3]:
                img = G.raster(u[few])
                logp = eye(img).log_softmax(1)[:, cls]
                near = (F.normalize(feats(img), dim=1) @ f.T).topk(min(5, len(f))).values.mean(1)
                score = score + logp.clamp_min(-6) - LIKE * (1 - near)
            score = score / 3 - FAR * far[few] - FORM * bad[few]
            best = []
            for i in score.argsort(descending=True).tolist():
                j = int(few[i])
                if all((noise[j] - noise[b]).norm() > 0.9 or many[j] != many[b] for b, _ in best):
                    best.append((j, i))
                if len(best) == KEPT:
                    break
            # A second draw much worse than the first is not worth the variety.
            if float(score[best[0][1]] - score[best[-1][1]]) > 0.6:
                best = [best[0]] * KEPT
            for k, (j, _) in enumerate(best):
                table[h, c, k, : M.NOISE] = np.clip(np.round(noise[j].numpy() / STEP), -127, 127)
                table[h, c, k, M.NOISE] = int(many[j])
                table[h, c, k, M.NOISE + 1] = h
            worst.append(float(bad[best[0][0]]))
            marks.append(float(score[best[0][1]]))
        own = table[:, c].copy()
        able = [h for h in range(len(rows)) if worst[h] <= POOR / 2 and marks[h] >= max(marks) - BEHIND / 2]
        able = able or [int(np.argmax(marks))]
        for h in range(len(rows)):
            if worst[h] > POOR or marks[h] < max(marks) - BEHIND:
                lender = min(able, key=lambda a: float((rows[a] - rows[h]).norm()))
                table[h, c] = own[lender]
                worst[h] = worst[lender]
        total_form += worst
        print(sign, "form off by", round(float(np.mean(worst)), 3), "worst hand", round(max(worst), 2), flush=True)
    print("all signs", round(float(np.mean(total_form)), 4))
    text = Path(target).read_text()
    hands = json.dumps([[round(v, 4) for v in row] for row in rows.tolist()], separators=(",", ":"))
    text = re.sub(r"export const hands = .*", lambda _: f"export const hands = {hands};", text)
    text = re.sub(r"\n// For each hand and sign.*", "", text, flags=re.S).rstrip() + "\n"
    text += (
        "// For each hand and sign, two draws: the chance numbers in steps of 1/48, the\n"
        "// number of strokes and the hand which makes it (training/hand_draws.py).\n"
        f"export const draws =\n  '{base64.b64encode(table.tobytes()).decode()}';\n"
    )
    Path(target).write_text(text)


if __name__ == "__main__":
    main(*sys.argv[1:4])

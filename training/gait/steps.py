"""Single steps of a walking, turning person out of 100STYLE motion capture.

    python -I -B training/gait/steps.py 100STYLE.zip OUT.npz

100STYLE (Mason, Starke and Komura 2022, CC BY 4.0,
https://doi.org/10.5281/zenodo.8127870) holds one performer at 60 frames a
second in BVH. Walking forwards, backwards, sideways and changing between them
are read; runs are not.

A step runs from one foot coming down to the other coming down. Every step is
turned so that the left foot is the one that swings (mirroring the others) and is
read in the frame of the body as it was when the step began: x the way the hips
face, z to the right, lengths in leg lengths (thigh and shin), angles in
radians, a turn to the left positive. It is resampled to 32 points evenly apart
in ground covered, turning counted as TURN leg lengths a radian, which is how the
reader moves through it.
"""

import io
import sys
import zipfile

import numpy as np

N = 32
TURN = 0.25
FPS = 60
STYLES = {
    "plain": ["Neutral", "ArmsBySide", "HandsInPockets", "ArmsBehindBack", "ArmsFolded"],
    "proud": ["Proud", "Strutting", "Elated"],
    "toes": ["Tiptoe", "Flapping", "OnToesBentForward"],
    "together": ["TogetherStep", "FairySteps", "CrossOver"],
    "spin": ["SpinClock", "SpinAntiClock"],
}
# Never trained on: two styles that count as plain.
UNSEEN = ("ArmsBehindBack", "ArmsFolded")
KINDS = ("FW", "BW", "SW", "ID", "TR1", "TR2", "TR3")
CHANNELS = (
    ["swing along", "swing across", "swing ankle y", "swing pitch", "swing yaw"]
    + ["stance ankle y", "stance pitch", "stance yaw"]
    + ["surge", "sway", "hip height", "hip yaw", "lean", "roll"]
    + ["land x", "land z", "swing up"]
)


def parse(text):
    """Joint names, parents, offsets, channel orders and the frames of a BVH."""
    head, body = text.split("MOTION", 1)
    names, parents, offsets, orders, stack = [], [], [], [], []
    last, end = None, False  # inside an End Site
    for line in head.splitlines():
        word = line.split()
        if not word:
            continue
        if word[0] in ("ROOT", "JOINT"):
            names.append(word[1])
            parents.append(stack[-1] if stack else -1)
            offsets.append(None)
            orders.append("")
            last = len(names) - 1
        elif word[0] == "End":
            end = True
        elif word[0] == "{":
            stack.append(None if end else last)
        elif word[0] == "}":
            stack.pop()
            end = False
        elif word[0] == "OFFSET" and not end:
            offsets[stack[-1]] = [float(v) for v in word[1:]]
        elif word[0] == "CHANNELS" and not end:
            orders[stack[-1]] = "".join(w[0] for w in word[2:] if w.endswith("rotation"))
    lines = body.strip().splitlines()[2:]
    data = np.loadtxt(io.StringIO("\n".join(lines)), dtype=np.float64, ndmin=2)
    return names, parents, np.array(offsets), orders, data


def turn(axis, a):
    c, s = np.cos(a), np.sin(a)
    m = np.zeros((len(a), 3, 3))
    i, j, k = {"X": (0, 1, 2), "Y": (1, 2, 0), "Z": (2, 0, 1)}[axis]
    m[:, i, i] = 1
    m[:, j, j] = m[:, k, k] = c
    m[:, j, k], m[:, k, j] = -s, s
    return m


def places(names, parents, offsets, orders, data):
    """Where every joint is in every frame, centimeters."""
    n = len(data)
    pos, rot = [None] * len(names), [None] * len(names)
    column = 0
    for j in range(len(names)):
        root = parents[j] < 0
        if root:
            move = data[:, column : column + 3]
            column += 3
        local = np.broadcast_to(np.eye(3), (n, 3, 3))
        for axis in orders[j]:
            local = local @ turn(axis, np.radians(data[:, column]))
            column += 1
        if root:
            pos[j], rot[j] = move + offsets[j], local
        else:
            p = parents[j]
            pos[j] = pos[p] + rot[p] @ offsets[j]
            rot[j] = rot[p] @ local
    return {name: pos[j] for j, name in enumerate(names)}


def smooth(v, width):
    k = np.exp(-0.5 * (np.arange(-3 * width, 3 * width + 1) / width) ** 2)
    k /= k.sum()
    pad = np.concatenate((np.repeat(v[:1], 3 * width, 0), v, np.repeat(v[-1:], 3 * width, 0)))
    flat = pad.reshape(len(pad), -1)
    out = np.stack([np.convolve(flat[:, i], k, "valid") for i in range(flat.shape[1])], 1)
    return out.reshape(v.shape)


def contacts(ankle, toe):
    """Frames in which a foot bears on the floor: its toe or its ankle is low and
    nearly still."""
    speed = lambda q: np.linalg.norm(np.gradient(q, axis=0), axis=1) * FPS  # leg lengths a second
    low = lambda q: q[:, 1] - np.percentile(q[:, 1], 2)
    on = ((speed(toe) < 0.45) & (low(toe) < 0.07)) | ((speed(ankle) < 0.35) & (low(ankle) < 0.07))
    # no gap or touch shorter than a tenth of a second
    for value in (False, True):
        edges = np.flatnonzero(np.diff(on.astype(np.int8))) + 1
        for a, b in zip(np.r_[0, edges], np.r_[edges, len(on)]):
            if on[a] == value and b - a < 6 and a > 0 and b < len(on):
                on[a:b] = not value
    return on


def runs(on):
    edges = np.flatnonzero(np.diff(np.r_[False, on, False].astype(np.int8)))
    return list(zip(edges[::2], edges[1::2]))


def steps_of(joints):
    """Every step of one take: (cue numbers, 32 x channels)."""
    leg = np.linalg.norm(joints["LeftKnee"][0] - joints["LeftHip"][0]) + np.linalg.norm(
        joints["LeftAnkle"][0] - joints["LeftKnee"][0]
    )
    q = {k: smooth(v / leg, 1) for k, v in joints.items()}
    hips = (q["LeftHip"] + q["RightHip"]) / 2
    across = q["RightHip"] - q["LeftHip"]
    # forward = up x right, and yaw with forward = (cos, 0, -sin)
    yaw = np.unwrap(np.arctan2(across[:, 0], across[:, 2]))
    yaw = smooth(yaw, 3)
    spine = q["Chest4"] - hips
    lean = np.arctan2(spine[:, 0] * np.cos(yaw) - spine[:, 2] * np.sin(yaw), spine[:, 1])
    roll = np.arctan2(across[:, 1], np.hypot(across[:, 0], across[:, 2]))
    ground = np.hypot(np.r_[0, np.diff(smooth(hips[:, 0], 4))], np.r_[0, np.diff(smooth(hips[:, 2], 4))])
    travel = np.cumsum(ground + TURN * np.abs(np.r_[0, np.diff(yaw)]))
    feet = {}
    for side in ("Left", "Right"):
        ankle, toe = q[side + "Ankle"], q[side + "Toe"]
        floor = np.percentile(toe[:, 1], 2)
        v = toe - ankle
        flat = np.hypot(v[:, 0], v[:, 2])
        feet[side] = dict(
            ankle=ankle,
            heading=np.unwrap(np.arctan2(-v[:, 2], v[:, 0])),
            pitch=np.arctan2(-v[:, 1], flat),
            height=ankle[:, 1] - floor,
            mid=(ankle[:, [0, 2]] + toe[:, [0, 2]]) / 2,
            on=contacts(ankle, toe),
        )
        f = feet[side]
        f["stand"] = [(a, b, f["mid"][a:b].mean(0)) for a, b in runs(f["on"])]
    events = sorted((a, side, i) for side in feet for i, (a, _, _) in enumerate(feet[side]["stand"]) if a > 0)
    out = []
    for (t0, stance, i), (t1, swing, k) in zip(events, events[1:]):
        if stance == swing or k == 0 or not 14 <= t1 - t0 <= 100:
            continue
        s, w = feet[stance], feet[swing]
        _, stays, hold = s["stand"][i]
        _, lifted, a = w["stand"][k - 1]
        b = w["stand"][k][2]
        # the standing foot holds throughout, the other leaves it and comes back
        if stays < t1 - 2 or not t0 - 6 <= lifted < t1 - 6:
            continue
        span = travel[t1] - travel[t0]
        if span < 0.12 or span > 2.2:
            continue
        at = np.interp(travel[t0] + span * np.linspace(0, 1, N), travel[t0 : t1 + 1], np.arange(t0, t1 + 1))
        read = lambda v: np.interp(at, np.arange(len(v)), v)
        mirror = 1 if swing == "Left" else -1
        start, theta = hips[t0, [0, 2]], yaw[t0]

        def local(p, origin=start, angle=theta):
            """Floor points (x, z) in the frame of a body standing at origin facing angle."""
            d = p - origin
            c, sn = np.cos(angle), np.sin(angle)
            return np.stack((d[..., 0] * c - d[..., 1] * sn, mirror * (d[..., 0] * sn + d[..., 1] * c)), -1)

        hip = np.stack((read(hips[:, 0]), read(hips[:, 2])), 1)
        facing = read(yaw)
        move = local(hips[t1, [0, 2]])
        dtheta = yaw[t1] - yaw[t0]
        even = np.linspace(0, 1, N)
        x = np.zeros((N, len(CHANNELS)))
        # the swinging foot: how far from a to b its middle has got, and to which side
        mid = np.stack((read(w["mid"][:, 0]), read(w["mid"][:, 1])), 1)
        line = b - a
        length = np.linalg.norm(line)
        u = np.clip((at - lifted) / max(1, t1 - lifted), 0, 1)
        along, side = u * u * (3 - 2 * u), np.zeros(N)
        if length > 0.05:
            unit = line / length
            along = np.clip((mid - a) @ unit / length, -0.3, 1.3)
            side = mirror * ((mid - a) @ np.array([-unit[1], unit[0]]))  # to the right of the line
        up = (at > lifted) & (at < t1)
        x[:, 0] = np.where(up, along, at > lifted)
        x[:, 1] = np.where(up, side, 0)
        turned = 0
        for f, column in ((w, 2), (s, 5)):
            # unbroken through the step, near zero in its middle
            rel = read(f["heading"]) - facing
            rel -= 2 * np.pi * np.round(rel[N // 2] / (2 * np.pi))
            turned = max(turned, np.abs(rel).max())
            x[:, column : column + 3] = np.stack((read(f["height"]), read(f["pitch"]), mirror * rel), 1)
        x[:, 8:10] = local(hip) - even[:, None] * move
        x[:, 10] = read(hips[:, 1]) - np.percentile(q["LeftToe"][:, 1], 2)
        x[:, 11] = mirror * (facing - theta - even * dtheta)
        x[:, 12] = read(lean)
        x[:, 13] = mirror * read(roll)
        x[:, 14:16] = local(b, hips[t1, [0, 2]], yaw[t1])
        x[:, 16] = up
        stand_now = local(hold)
        swing_now = local(a)
        cue = np.r_[move, mirror * dtheta, stand_now, swing_now]
        # leave out what is not a step: flung cues, or a foot pointing backwards
        if np.abs(cue[:2]).max() > 1.8 or np.abs(cue[3:]).max() > 1.6 or abs(dtheta) > 2.8 or turned > 2.5:
            continue
        out.append((cue, x.astype(np.float32), (t1 - t0) / FPS))
    return out, float(leg)


def main(source, out):
    archive = zipfile.ZipFile(source)
    cuts = {}
    rows = archive.read("100STYLE/Frame_Cuts.csv").decode().splitlines()
    head = rows[0].split(",")
    for row in rows[1:]:
        cell = row.split(",")
        cuts[cell[0]] = {head[i]: cell[i] for i in range(1, len(head))}
    cue, x, seconds, style, take, clip = [], [], [], [], [], []
    for index, (label, names) in enumerate(STYLES.items()):
        for name in names:
            for kind in KINDS:
                path = "100STYLE/%s/%s_%s.bvh" % (name, name, kind)
                start = cuts.get(name, {}).get(kind + "_START", "N/A")
                if start == "N/A" or path not in archive.namelist():
                    continue
                stop = int(cuts[name][kind + "_STOP"])
                names_, parents, offsets, orders, data = parse(archive.read(path).decode())
                data = data[int(start) : stop]
                got, leg = steps_of(places(names_, parents, offsets, orders, data))
                for c, v, s in got:
                    cue.append(c)
                    x.append(v)
                    seconds.append(s)
                    style.append(index)
                    take.append(name)
                    clip.append(kind)
                print(name, kind, len(data), "frames", len(got), "steps", "leg %.1f cm" % leg, flush=True)
    joints = places(names_, parents, offsets, orders, data[:1])
    leg = np.linalg.norm(offsets[names_.index("LeftKnee")]) + np.linalg.norm(offsets[names_.index("LeftAnkle")])
    body = dict(
        hip=float(np.linalg.norm(joints["RightHip"][0] - joints["LeftHip"][0]) / 2 / leg),
        thigh=float(np.linalg.norm(offsets[names_.index("LeftKnee")]) / leg),
        shin=float(np.linalg.norm(offsets[names_.index("LeftAnkle")]) / leg),
        foot=float(np.linalg.norm(offsets[names_.index("LeftToe")]) / leg),
        toe=float(np.degrees(np.arctan2(-offsets[names_.index("LeftToe")][1], offsets[names_.index("LeftToe")][2]))),
    )
    np.savez_compressed(
        out, cue=np.array(cue, np.float32), x=np.array(x), seconds=np.array(seconds, np.float32),
        style=np.array(style), take=np.array(take), clip=np.array(clip),
        styles=np.array(list(STYLES)), body=np.array([body[k] for k in ("hip", "thigh", "shin", "foot", "toe")]),
    )
    print(len(x), "steps", body)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

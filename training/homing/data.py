"""Recorded honeybee approaches to a landing disc, as paths of one shape.

    python -I -B training/homing/data.py databaseS1.mat paths.npz     # numpy scipy

databaseS1.mat is from https://zenodo.org/records/7349751 (CC0 1.0): 309
approaches filmed from the start of the run-in to touchdown. Each is laid along
the straight line from where it starts to where it touches: how far along that
line (0..1), how far to the side and how far above it, all as shares of its
length, at 48 equal times.
"""

import sys

import numpy as np
import scipy.io

STEPS = 48
UP = np.array((0.0, 0.0, 1.0))


def main(source, out):
    tracks = scipy.io.loadmat(source, squeeze_me=True, struct_as_record=False)["tracks"]
    x, long, seconds, group = [], [], [], []
    for track in tracks:
        t, p = track.state[:, 0], track.state[:, 1:]
        if not np.isfinite(track.state).all():
            continue
        line = p[-1] - p[0]
        d = np.linalg.norm(line)
        # it must come from somewhere and arrive at the disc
        if d < 0.15 or np.linalg.norm(p[-1]) > 0.05:
            continue
        f = line / d
        side = np.cross(UP, f)
        side /= np.linalg.norm(side)
        up = np.cross(f, side)
        when = np.linspace(t[0], t[-1], STEPS)
        at = np.stack([np.interp(when, t, p[:, k]) for k in range(3)], 1) - p[0]
        x.append(np.stack((at @ f, at @ side, at @ up), 1) / d)
        long.append(d)
        seconds.append(t[-1] - t[0])
        group.append(int(track.setID))
    x = np.array(x, np.float32)[:, :, None, :]
    np.savez(out, x=x, long=np.array(long), seconds=np.array(seconds), group=np.array(group))
    print(len(x), "of", len(tracks), "approaches, sets", np.unique(group, return_counts=True))
    print("length m", np.percentile(long, [5, 50, 95]).round(3), "seconds", np.percentile(seconds, [5, 50, 95]).round(2))
    print("side/up spread", x[:, :, 0, 1:].std((0, 1)).round(3), "goes back", float((np.diff(x[:, :, 0, 0], axis=1) < -0.01).mean()))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

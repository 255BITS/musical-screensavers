"""Recorded flights of free Morpho butterflies, cut at their wing beats.

    python -I training/wings/tracks.py FOLDER flutter.npz

FOLDER holds the two files of DATA_S1 of https://zenodo.org/records/5715377
(CC0 1.0): 241 flights of 82 butterflies of eleven species, where each was 120 or
240 times a second, and when its wings were at the top and at the bottom.

A window is BEATS whole beats, from one top of the wings to another. Each half
stroke is laid over HALF steps, so that a step always means the same place in a
beat, however long it took; how long it took is painted too. A glide is a
downstroke that takes long, and the authors marked them.

Channels: velocity along the way it set off, across it and up, in metres a
second, the logarithm of the seconds of the half stroke, and whether it glides.
"""

import bz2
import gzip
import lzma
import re
import struct
import sys
import xml.etree.ElementTree as xml
import zipfile
from pathlib import Path

import numpy as np

BEATS, HALF = 6, 8
STEPS = 2 * HALF * BEATS
CHANNELS = ["along m/s", "across m/s", "up m/s", "log half stroke s", "gliding"]
CUES = ["speed m/s", "heading change rad", "climb m/s", "gliding share"]


class Rds:
    """R's binary serialization, as much of it as plain arrays need."""

    def __init__(self, path):
        raw = Path(path).read_bytes()
        for kind in (gzip, bz2, lzma):
            try:
                raw = kind.decompress(raw)
                break
            except (OSError, EOFError, lzma.LZMAError):
                pass
        if raw[:2] != b"X\n":
            raise ValueError("Not a binary R file")
        self.raw, self.at, self.names = raw, 2, []
        version = self.int()
        self.at += 8
        if version == 3:
            size = self.int()
            self.at += size

    def int(self):
        self.at += 4
        return struct.unpack_from(">i", self.raw, self.at - 4)[0]

    def item(self):
        flags = self.int()
        kind = flags & 255
        if kind in (254, 242, 253):
            return None
        if kind == 255:
            return self.names[(flags >> 8 or self.int()) - 1]
        if kind == 1:
            self.names.append(self.item())
            return self.names[-1]
        if kind == 2:
            if flags & 512:
                self.item()
            tag = self.item() if flags & 1024 else None
            value = self.item()
            rest = self.item()
            return [(tag, value)] + (rest if isinstance(rest, list) else [(None, rest)] if rest is not None else [])
        if kind == 9:
            n = self.int()
            self.at += max(n, 0)
            return None if n < 0 else self.raw[self.at - n : self.at].decode("utf8", "replace")
        if kind == 238:
            # a vector kept in another form: a run of numbers, or a wrapper round one
            name, state = self.item()[0][1], self.item()
            self.item()
            if name == "compact_intseq":
                return np.arange(int(state[0])) * state[2] + state[1]
            return state[0][1]
        n = self.int()
        if kind in (10, 13, 14):
            size = 8 if kind == 14 else 4
            value = np.frombuffer(self.raw, ">f8" if size == 8 else ">i4", n, self.at)
            self.at += size * n
        elif kind in (16, 19):
            value = [self.item() for _ in range(n)]
        else:
            raise ValueError(f"R type {kind}")
        return (value, dict(self.item())) if flags & 512 else value


def sheet(path):
    """The rows of the first sheet of a workbook, by column letter."""
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    with zipfile.ZipFile(path) as book:
        shared = [
            "".join(t.text or "" for t in s.iter(ns + "t"))
            for s in xml.fromstring(book.read("xl/sharedStrings.xml"))
        ]
        rows = []
        for r in xml.fromstring(book.read("xl/worksheets/sheet1.xml")).iter(ns + "row"):
            row = {}
            for c in r:
                v = c.find(ns + "v")
                if v is not None:
                    key = re.match("[A-Z]+", c.get("r"))[0]
                    row[key] = shared[int(v.text)] if c.get("t") == "s" else v.text
            rows.append(row)
    return rows


def flights(folder):
    folder = Path(folder)
    cells, extra = Rds(folder / "flight_trajectories_array.rds").item()
    frames, columns, count = (int(v) for v in extra["dim"])
    cells = np.array([c or "" for c in cells], object).reshape(frames, columns, count, order="F")
    rows = sheet(folder / "kinematics_and_morphological_parameters.xlsx")[1:]
    if len(rows) != count:
        raise ValueError("The workbook and the flights do not match")
    for i, row in enumerate(rows):
        body = np.array([[float(v) if v else np.nan for v in line] for line in cells[:, :4, i]])
        seen = np.flatnonzero(np.isfinite(body).all(1))
        a, b = seen[0], seen[-1] + 1
        yield {
            "t": body[a:b, 0],
            "xyz": body[a:b, 1:],
            "marks": [(k - a, cells[k, 4, i]) for k in range(a, b) if cells[k, 4, i]],
            "glide": np.array([m.startswith("glide") for m in cells[a:b, 5, i]]),
            "animal": f"{row['D']} {row['A']} {row['B']}",
            "species": row["D"],
        }


def smoothed(t, xyz, seconds):
    """A Gaussian over time, narrow against a half stroke of 60 to 130 ms."""
    out = np.empty_like(xyz)
    for k in range(len(t)):
        w = np.exp(-0.5 * ((t - t[k]) / seconds) ** 2)
        # a straight line fitted under it, so that the ends are not pulled in
        w /= w.sum()
        m = w @ t
        slope = (w * (t - m)) @ xyz / max((w * (t - m) ** 2).sum(), 1e-12)
        out[k] = w @ xyz + slope * (t[k] - m)
    return out


def windows(flight):
    t, marks = flight["t"], flight["marks"]
    xyz = smoothed(t, flight["xyz"], 0.007)
    for n in range(len(marks) - 2 * BEATS):
        cut = marks[n : n + 2 * BEATS + 1]
        if any(m != ("us" if k % 2 == 0 else "ds") for k, (_, m) in enumerate(cut)):
            continue
        at = np.array([k for k, _ in cut])
        if (np.diff(at) < 2).any():
            continue
        times = np.concatenate([np.linspace(t[a], t[b], HALF, endpoint=False) for a, b in zip(at, at[1:])] + [[t[at[-1]]]])
        path = np.stack([np.interp(times, t, xyz[:, c]) for c in range(3)], 1)
        dt = np.diff(times)[:, None]
        speed = np.diff(path, axis=0) / dt
        # the way it goes in its first beat is ahead
        first, last = (path[s + 2 * HALF, :2] - path[s, :2] for s in (0, STEPS - 2 * HALF))
        a = np.arctan2(first[1], first[0])
        turn = np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]])
        speed[:, :2] = speed[:, :2] @ turn.T
        # how far it turned, beat by beat, so that a whole circle counts
        beats = path[2 * HALF :: 2 * HALF, :2] - path[: -1 : 2 * HALF, :2]
        way = np.unwrap(np.arctan2(beats[:, 1], beats[:, 0]))
        seconds = times[-1] - times[0]
        glide = np.repeat([flight["glide"][x:y].mean() > 0.5 for x, y in zip(at, at[1:])], HALF)
        block = np.concatenate((speed, np.log(dt * HALF), glide[:, None]), 1)
        cue = [
            np.linalg.norm(np.diff(path, axis=0), axis=1).sum() / seconds,
            way[-1] - way[0],
            (path[-1, 2] - path[0, 2]) / seconds,
            (glide[:, None] * dt).sum() / seconds,
        ]
        yield block, cue


if __name__ == "__main__":
    blocks, cues, animals, species = [], [], [], []
    for flight in flights(sys.argv[1]):
        for block, cue in windows(flight):
            blocks.append(block)
            cues.append(cue)
            animals.append(flight["animal"])
            species.append(flight["species"])
    x, cue = np.array(blocks, np.float32), np.array(cues, np.float32)
    np.savez_compressed(sys.argv[2], x=x, cue=cue, animal=animals, species=species)
    print(x.shape, len(set(animals)), "animals")
    print(dict(zip(CUES, np.quantile(cue, [0.05, 0.25, 0.5, 0.75, 0.95], 0).T.round(2).tolist())))
    print("up by step", x[:, :, 2].reshape(-1, BEATS, 2 * HALF).mean((0, 1)).round(2))

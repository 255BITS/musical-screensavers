"""Look at grafts: real strands above, learned strands below, one row per scene."""

import argparse
import json
import struct
from pathlib import Path

import numpy as np
import torch
from dynamics import network
from graft import ROOT, library, paint
from PIL import Image, ImageDraw


def load(path):
    raw = path.read_bytes()
    magic, width, count, latent, cues, patterns, along, across = struct.unpack("<4s7H", raw[:18])
    assert magic == b"PGN5"
    at = 20
    size = np.frombuffer(raw, "<f4", patterns + 1, at)
    at += size.nbytes
    rows = torch.tensor(np.frombuffer(raw, "<f4", count * latent, at).copy()).view(count, latent)
    at += 4 * count * latent
    net = network(latent + cues, patterns, 0, width)
    with torch.no_grad():
        for p in net.parameters():
            p.copy_(torch.tensor(np.frombuffer(raw, "<f4", p.numel(), at).copy()).view_as(p))
            at += 4 * p.numel()
    tiles = np.frombuffer(raw, np.int8, (patterns + 1) * along * across * 3 // 2, at).reshape(patterns + 1, -1)
    return rows, net, tiles * size[:, None] / 127


def draw(rows, net, table, cue, scale, picks):
    x = torch.tensor(cue).expand(len(picks), -1) * scale
    with torch.no_grad():
        y = net(torch.cat((rows[picks], x), 1)).numpy()
    return paint(table[0] + y @ table[1:])


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("models", type=Path)
    p.add_argument("--names", nargs="+")
    p.add_argument("--frames", type=Path, default=ROOT / "build/graft/frames")
    p.add_argument("--out", type=Path, default=ROOT / "build/graft/sheet.png")
    args = p.parse_args()
    names = args.names or sorted(q.stem for q in args.models.glob("*.pgn"))
    many = 34
    sheet = Image.new("RGB", (90 + many * 25, len(names) * 142), "#111")
    pen = ImageDraw.Draw(sheet)
    for j, name in enumerate(names):
        rows, net, table = load(args.models / f"{name}.pgn")
        info = json.loads((args.models / f"{name}.json").read_text())
        groups = library(name, "holdout", args.frames)
        for i in range(many):
            strips, cue = groups[(i * 5) % len(groups)]
            real = strips[(i * 37) % len(strips)]
            fake = draw(rows, net, table, cue, info["condition_scale"], [(i * 53) % len(rows)])[0]
            for k, tile in enumerate((real, fake)):
                image = Image.fromarray((255 * np.clip(tile, 0, 1)).astype(np.uint8)).resize((23, 66), Image.BICUBIC)
                sheet.paste(image, (90 + i * 25, j * 142 + k * 69))
        pen.text((4, j * 142 + 40), f"{name}\n{info['holdout_w1'][1]:.4f}\n{info['selected']}", fill="white")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(args.out)

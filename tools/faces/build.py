"""Subset the open typefaces used by the title casts into one archive.

    python -B tools/faces/build.py <folder of original fonts and licences>

Each face keeps Latin, Latin-1 and Latin Extended-A. The OFL reserves some
original names, so a subset is renamed. notices/faces.txt travels with
the archive. FAC1: "FAC1", uint32 JSON length, JSON index, WOFF2 bodies.
"""

import io
import json
import struct
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

# key: (file, axis settings, original family)
FACES = {
    "tube": ("tiltneon", {}, "Tilt Neon"),
    "marquee": ("monoton", {}, "Monoton"),
    "orbit": ("orbitron", {"wght": 800}, "Orbitron"),
    "engraved": ("cinzeldeco", {}, "Cinzel Decorative"),
    "blackletter": ("unifraktur", {}, "UnifrakturCook"),
    "hairline": ("poiret", {}, "Poiret One"),
    "deco": ("limelight", {}, "Limelight"),
    "groove": ("righteous", {}, "Righteous"),
    "brush": ("kaushan", {}, "Kaushan Script"),
    "swash": ("berkshire", {}, "Berkshire Swash"),
    "pixel": ("pressstart", {}, "Press Start 2P"),
    "wide": ("audiowide", {}, "Audiowide"),
    "italic": ("playfairi", {"wght": 800}, "Playfair Display Italic"),
    "wave": ("pacifico", {}, "Pacifico"),
    "display": ("shrikhand", {}, "Shrikhand"),
    "candy": ("emilys", {}, "Emilys Candy"),
    "facet": ("fascinate", {}, "Fascinate"),
    "wire": ("megrim", {}, "Megrim"),
    "ribbon": ("greatvibes", {}, "Great Vibes"),
    "western": ("rye", {}, "Rye"),
    "inline": ("bungeeinline", {}, "Bungee Inline"),
    "nouveau": ("federo", {}, "Federo"),
    "grid": ("iceland", {}, "Iceland"),
    "round": ("comfortaa", {"wght": 700}, "Comfortaa"),
    "script": ("lobster", {}, "Lobster"),
    "ornate": ("elsie", {}, "Elsie Swash Caps"),
    "machine": ("baumans", {}, "Baumans"),
    "ooze": ("creepster", {}, "Creepster"),
    "stone": ("yatra", {}, "Yatra One"),
    "storybook": ("macondo", {}, "Macondo Swash Caps"),
    "festive": ("mountains", {}, "Mountains of Christmas"),
}
UNICODES = [*range(0x20, 0x7F), *range(0xA0, 0x180), 0x218, 0x219, 0x21A, 0x21B, 0x1E9E]
UNICODES += [0x2013, 0x2014, 0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E, 0x2026, 0x2022, 0x2122, 0x2116]

source = Path(sys.argv[1])
index, bodies, notes, at = {}, [], [], 0
for key, (stem, axes, family) in FACES.items():
    font = TTFont(source / f"{stem}.ttf")
    if "fvar" in font:
        limits = {a.axisTag: axes.get(a.axisTag, a.defaultValue) for a in font["fvar"].axes}
        font = instancer.instantiateVariableFont(font, limits)
    options = subset.Options(layout_features=["kern", "liga", "calt", "mark", "mkmk", "ccmp", "locl"])
    options.hinting = False
    options.name_IDs = [0, 13, 14]
    job = subset.Subsetter(options)
    job.populate(unicodes=UNICODES)
    job.subset(font)
    names = font["name"]
    for ident, value in ((1, f"Midwinter {key}"), (2, "Regular"), (4, f"Midwinter {key}"), (6, f"Midwinter-{key}")):
        names.setName(value, ident, 3, 1, 0x409)
    covered = sorted(set(font.getBestCmap()))
    font.flavor = "woff2"
    out = io.BytesIO()
    font.save(out)
    body = out.getvalue()
    # Ranges let the player pick a fallback before it draws a missing letter.
    ranges = []
    for code in covered:
        if ranges and ranges[-1][1] == code - 1:
            ranges[-1][1] = code
        else:
            ranges.append([code, code])
    index[key] = {"at": at, "size": len(body), "ranges": [n for r in ranges for n in r]}
    bodies.append(body)
    at += len(body)
    licence = (source / f"{stem}.txt").read_text(errors="replace").strip()
    notes.append(f"{'=' * 72}\n{family}, subset and renamed \"Midwinter {key}\"\n{'=' * 72}\n{licence}\n")
    print(key, len(body), len(covered))
table = json.dumps(index, separators=(",", ":")).encode()
table += b" " * (-len(table) % 4)
out = Path("models/faces")
out.mkdir(parents=True, exist_ok=True)
(out / "faces.bin").write_bytes(b"FAC1" + struct.pack("<I", len(table)) + table + b"".join(bodies))
Path("notices/faces.txt").write_text("\n".join(notes))
print(len(FACES), "faces", (out / "faces.bin").stat().st_size, "bytes")

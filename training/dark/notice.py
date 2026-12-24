"""Writes notices/dark-scenes.txt, the credits that travel with the page, from the source lists here."""

import collections
import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent

INTRO = """Freighter, Nave of wings and Reliquary: their networks learned from the works below. CC BY 4.0:
https://creativecommons.org/licenses/by/4.0/ and CC BY 2.0: https://creativecommons.org/licenses/by/2.0/
Changes: the works were cut, scaled and sorted; networks learned from them and draw new pictures.
Nobody named here endorses this work.
"""

RELIQUARY = """
Reliquary. CC BY 4.0: "Medusa, Apoulon" by Muzeul National al Unirii Alba Iulia (Wikimedia Commons);
heic0506a, https://esahubble.org/images/heic0506a/, credit: NASA, ESA, S. Beckwith (STScI), and The
Hubble Heritage Team (STScI/AURA). Also Three D Scans by Oliver Laric (threedscans.com) and scans
from Statens Museum for Kunst in the public domain.
"""


def nebulae():
    rows = [r for r in json.loads((HERE / "freighter-pictures.json").read_text()) if r["part"] == "train"]
    groups = collections.defaultdict(list)
    for r in rows:
        groups[(r["licence"], r["credit"])].append(r["name"])
    out = ["", "Freighter. Pictures from https://esahubble.org/images/, ESA/Hubble, by licence and credit:"]
    for (licence, credit), names in sorted(groups.items()):
        out.append(f"{licence}. {credit}: {' '.join(sorted(names))}")
    return out


def wings():
    groups = collections.defaultdict(list)
    with open(HERE / "fractal-credits.tsv", encoding="utf-8") as f:
        for r in csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE):
            if r["licence"].startswith("CC BY"):
                groups[(r["licence"], r["author"])].append(
                    r["page"].removeprefix("https://www.gbif.org/occurrence/").removeprefix("https://commons.wikimedia.org/wiki/")
                )
    out = ["", "Nave of wings. Photographs, numbers under https://www.gbif.org/occurrence/ and File: names under",
           "https://commons.wikimedia.org/wiki/, by licence and author:"]
    for (licence, author), pages in sorted(groups.items()):
        out.append(f"{licence}. {author}: {' '.join(pages)}")
    return out


text = INTRO + RELIQUARY + "\n".join(nebulae() + wings()) + "\n"
# The page carries this inside a comment.
while "--" in text:
    text = text.replace("--", "- -")
(HERE.parents[1] / "notices/dark-scenes.txt").write_text(text, encoding="utf-8")

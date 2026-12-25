"""Tracks of small box jellies, from the tables of their authors.

    python -I training/gait/sea/boxswim.py "Swimming kinematic parameters - data.xlsx" boxswim_raw.npz

Bordehore, Manchado-Perez and Fonfria (https://doi.org/10.5281/zenodo.11203207,
CC BY 4.0) followed 27 Carybdea marsupialis, 1 to 36 mm across, in the plane of
their films, 6 to 12 points a second. This keeps the time and the place of each
animal, with its width; the sheet that is not in their list of sizes is left out.
The file is only read as a zip of XML.
"""

import re
import sys
import zipfile
from xml.etree import ElementTree

import numpy as np

MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
LINK = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"


def main():
    book = zipfile.ZipFile(sys.argv[1])
    xml = lambda name: ElementTree.fromstring(book.read(name))
    words = ["".join(t.text or "" for t in s.iter(MAIN + "t")) for s in xml("xl/sharedStrings.xml")]
    where = {r.get("Id"): r.get("Target") for r in xml("xl/_rels/workbook.xml.rels")}

    def cells(row):
        out = {}
        for c in row:
            v = c.find(MAIN + "v")
            if v is not None:
                out[re.match("[A-Z]+", c.get("r")).group()] = words[int(v.text)] if c.get("t") == "s" else v.text
        return out

    sheets = {
        s.get("name"): [cells(r) for r in xml("xl/" + where[s.get(LINK)]).iter(MAIN + "row")]
        for s in xml("xl/workbook.xml").iter(MAIN + "sheet")
    }
    size = {r["A"]: float(r["B"]) for r in sheets["General"][1:] if "A" in r and "B" in r}
    out = {}
    for name, mm in size.items():
        rows = []
        for r in sheets[name][1:]:
            try:
                rows.append([float(r[c]) for c in "ABDE"])  # seconds, step, x and y in cm
            except (KeyError, ValueError):
                pass
        rows = np.array(rows)
        rows = rows[np.argsort(rows[:, 0], kind="stable")]
        rows = rows[np.r_[True, np.diff(rows[:, 0]) > 1e-6]]
        out[f"{name} {mm:g}"] = rows.astype(np.float32)
    np.savez_compressed(sys.argv[2], **out)
    print(len(out), "animals", sum(len(v) for v in out.values()), "points")


if __name__ == "__main__":
    main()

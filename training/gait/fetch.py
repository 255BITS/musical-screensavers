"""Fetch Muybridge's plates of dogs, cats, deer and camels from Wellcome
Collection, keeping only works whose images carry the Public Domain Mark.

    python -I training/gait/fetch.py OUT

OUT gets NUMBER.jpg (the full scan) and plates.json (work id, title, licence,
address and sha256 of every file).
"""

import hashlib
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

# dogs, cats, camels, then deer and the other cloven feet
WANTED = [*range(703, 721), *range(736, 744), *range(680, 697)]
QUERIES = ("muybridge dog", "muybridge cat", "muybridge deer", "muybridge camel", "muybridge animal locomotion")
AGENT = {"User-Agent": "gait-plate-fetch/1.0"}


def read(url, tries=4):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=40) as r:
                return r.read()
        except Exception as error:  # the image server now and then refuses once
            last = error
            time.sleep(2 + 3 * attempt)
    raise last


def works():
    found = {}
    for q in QUERIES:
        page, pages = 1, 1
        while page <= pages:
            url = "https://api.wellcomecollection.org/catalogue/v2/works?" + urllib.parse.urlencode(
                {"query": q, "pageSize": 100, "page": page})
            got = json.loads(read(url))
            pages = min(got["totalPages"], 8)
            page += 1
            for w in got["results"]:
                m = re.search(r"plate number:\s*(\d+)", w.get("lettering", ""), re.I)
                if m and "Muybridge" in w["title"] and int(m.group(1)) in WANTED:
                    found[int(m.group(1))] = w
    return found


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    record = {}
    found = works()
    for plate in [p for p in WANTED if p in found]:
        w = found[plate]
        licence = w.get("thumbnail", {}).get("license", {}).get("id")
        if licence != "pdm":
            print(plate, "skipped, licence", licence)
            continue
        image = w["thumbnail"]["url"].split("/thumbs/")[-1].split("/")[0]
        path = out / ("%d.jpg" % plate)
        if not path.exists():
            for size in ("max", "2048,"):
                try:
                    path.write_bytes(read("https://iiif.wellcomecollection.org/image/%s/full/%s/0/default.jpg" % (image, size), 2))
                    break
                except Exception as error:
                    print(plate, size, error)
        if not path.exists():
            continue
        record[plate] = dict(work="https://wellcomecollection.org/works/" + w["id"], title=w["title"], image=image,
                             licence="Public Domain Mark", sha256=hashlib.sha256(path.read_bytes()).hexdigest())
        print(plate, w["id"], w["title"][:80], path.stat().st_size)
        (out / "plates.json").write_text(json.dumps(record, indent=1))


if __name__ == "__main__":
    main(sys.argv[1])

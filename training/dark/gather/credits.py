"""Who took the pictures that crops.npz was cut from. credits.py, beside gbif.json, list.json and crops.npz"""
import collections
import hashlib
import json
import re

import numpy as np

known = {}
for f in ("gbif.json", "list.json"):
    for url, v in json.load(open(f)).items():
        known[hashlib.sha1(v.get("url", url).encode()).hexdigest()[:14]] = v


def licence(text):
    if re.search("zero|cc0", text, re.I):
        return "CC0"
    if re.search("by", text, re.I):
        return "CC BY " + (re.search(r"\d\.\d", text) or ["4.0"])[0]
    return "Public domain"


count = collections.Counter()
with open("credits.tsv", "w") as out:
    print("page\tauthor\tlicence\tsubject", file=out)
    for name in sorted(set(np.load("crops.npz")["name"].tolist())):
        v = known[name]
        count[licence(v["licence"])] += 1
        author = re.sub(r"\s+", " ", v.get("artist") or "")
        print(v["page"] or "", author, licence(v["licence"]), v.get("species") or v.get("taxon") or v.get("query") or "", sep="\t", file=out)
print(count)

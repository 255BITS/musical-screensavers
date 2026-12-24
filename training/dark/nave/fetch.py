"""CC0 photographs of real stained glass.   python -I fetch.py OUT

Three places that offer them for download: Wikimedia Commons, the Cleveland Museum of Art and the Art
Institute of Chicago. Only what is marked CC0 or public domain by them is
taken, one request at a time, slowly. OUT/list.json names each one.
"""

import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

COMMONS = "https://commons.wikimedia.org/w/api.php"
CMA = "https://openaccess-api.clevelandart.org/api/artworks/"
AIC = "https://api.artic.edu/api/v1/artworks/search"
QUERIES = "stained glass window", "vitrail", "rose window stained glass interior", "Glasfenster", "vidriera catedral", "vetrata", "gebrandschilderd glas"
WORDS = "stained", "pot metal", "pot-metal", "vitreous paint", "leaded", "silver stain"
last = {}


def get(url, pause):
    """Never faster than one request each `pause` seconds to a host."""
    host = urllib.parse.urlsplit(url).netloc
    time.sleep(max(0, last.get(host, 0) + pause - time.time()))
    for wait in (30, 90, 0):
        try:
            ask = urllib.request.Request(url, headers={"User-Agent": "art-study/1.0"})
            with urllib.request.urlopen(ask, timeout=90) as answer:
                return answer.read()
        except urllib.error.HTTPError as error:
            if error.code not in (429, 503) or not wait:
                raise
            time.sleep(wait)
        finally:
            last[host] = time.time()


def commons():
    for words in QUERIES:
        query = dict(format="json", action="query", generator="search", gsrnamespace=6, gsrlimit=50, gsrsearch=words + " incategory:CC-Zero filetype:bitmap",
                     prop="imageinfo", iiprop="url|extmetadata|size", iiurlwidth=1280, iiextmetadatafilter="LicenseShortName")
        for _ in range(6):
            answer = json.loads(get(COMMONS + "?" + urllib.parse.urlencode(query), 45))
            if "error" not in answer:
                break
        if "query" not in answer:
            print("no answer to", words, str(answer)[:200], flush=True)
            continue
        for page in answer["query"]["pages"].values():
            info = page["imageinfo"][0]
            licence = info["extmetadata"].get("LicenseShortName", {}).get("value", "")
            if licence == "CC0" and info["width"] > 1280:
                yield dict(id=f"commons-{page['pageid']}", title=page["title"], page=info["descriptionurl"], image=info["thumburl"], licence=licence)


def cleveland():
    for q in ("stained glass", "pot metal", "vitreous paint", "leaded glass"):
        query = urllib.parse.urlencode(dict(q=q, cc0=1, has_image=1, limit=200))
        for x in json.loads(get(f"{CMA}?{query}", 2))["data"]:
            text = f"{x.get('technique', '')} {x.get('type', '')}".lower()
            if x["share_license_status"] == "CC0" and "glass" in text and any(w in text for w in WORDS):
                image = x["images"].get("print") or x["images"]["web"]
                yield dict(id=f"cma-{x['id']}", title=x["title"], page=x["url"], image=image["url"], licence="CC0")


def chicago():
    must = [("term", "is_public_domain", "true"), ("match", "medium_display", "glass lead")]
    query = {"q": "stained glass window", "limit": 100, "fields": "id,title,image_id,medium_display"}
    for i, (kind, field, value) in enumerate(must):
        query[f"query[bool][must][{i}][{kind}][{field}]"] = value
    for x in json.loads(get(AIC + "?" + urllib.parse.urlencode(query), 2))["data"]:
        text = (x["medium_display"] or "").lower()
        if x["image_id"] and "glass" in text and "lead" in text and any(w in text for w in WORDS):
            yield dict(id=f"aic-{x['id']}", title=x["title"], page=f"https://www.artic.edu/artworks/{x['id']}",
                       image=f"https://www.artic.edu/iiif/2/{x['image_id']}/full/843,/0/default.jpg", licence="CC0")


if __name__ == "__main__":
    out = Path(sys.argv[1])
    (out / "raw").mkdir(parents=True, exist_ok=True)
    kept = {}
    for source in (cleveland, chicago, commons):
        try:
            for x in source():
                path = out / "raw" / (x["id"] + ".jpg")
                try:
                    if not path.exists():
                        path.write_bytes(get(x["image"], 12 if source is commons else 1.5))
                    kept[x["id"]] = x
                except Exception as error:
                    print("no", x["id"], error, flush=True)
                (out / "list.json").write_text(json.dumps(list(kept.values()), indent=1))
        except Exception as error:
            print(source.__name__, "stopped", error, flush=True)
        print(source.__name__, len(kept), flush=True)

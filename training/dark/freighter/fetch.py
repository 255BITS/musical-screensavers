"""Pictures of nebulae from ESA/Hubble and ESA/Webb, with the credit line of every page: fetch.py <folder>

Both sites release their pictures under CC BY 4.0 unless a page says otherwise. A page that
does say otherwise is written to the list with its words and its picture is not taken."""
import html, json, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
SITES = {"esahubble.org": ("nebulae",), "esawebb.org": ("nebulae", "stars")}
ODD = re.compile(r"©|all rights reserved|non-?commercial|no derivative|by-nc|by-nd|by-sa|copyright(?!\s*</a>)", re.I)


def get(url, patience=(0, 4, 15)):
    # curl, because one of the servers' IPv6 addresses does not answer.
    for wait in patience:
        time.sleep(wait)
        done = subprocess.run(["curl", "-sfL", "-m", "90", "--retry", "2", url], capture_output=True)
        if not done.returncode:
            return done.stdout
    raise OSError(done.returncode, url)


def names(site, kind):
    found = []
    for page in range(1, 20):
        try:
            text = get(f"https://{site}/images/archive/category/{kind}/page/{page}/", (0, 4)).decode()
        except Exception:
            break
        ids = re.findall(r"id: '([\w-]+)'", text)
        if not ids or ids[0] in found:
            break
        found += ids
    return found


def one(job):
    site, name = job
    page = get(f"https://{site}/images/{name}/").decode()
    plain = lambda x: " ".join(html.unescape(re.sub(r"<[^>]+>", " ", x)).split())
    title = plain(re.search(r"<title>(.*?)</title>", page, re.S)[1]).split(" | ")[0]
    credit = re.search(r'<div class="credit">(.*?)</div>', page, re.S)
    credit = plain(credit[1]) if credit else ""
    kind = re.search(r"Type:</th>\s*<td>(.*?)</td>", page, re.S)
    main = re.search(r"<h1.*?<div class=\"credit\">.*?</div>", page, re.S)
    odd = ODD.findall(plain(main[0]) if main else credit)
    row = dict(name=name, title=title, credit=credit, type=plain(kind[1]) if kind else "", page=f"https://{site}/images/{name}/", licence="CC BY 4.0", odd=odd)
    if (out / f"{name}.jpg").exists():
        row["size"] = "kept"
    elif credit and not odd and row["type"] == "Observation":
        for size in ("publicationjpg", "large", "screen"):
            try:
                data = get(f"https://cdn.{site}/archives/images/{size}/{name}.jpg", (0,))
            except Exception:
                continue
            if len(data) < 12e6:
                (out / f"{name}.jpg").write_bytes(data); row["size"] = size
                break
    print(name, row.get("size"), credit[:60], odd, flush=True)
    return row


jobs = [(site, n) for site, kinds in SITES.items() for kind in kinds for n in names(site, kind)]
jobs = list(dict.fromkeys(jobs)); print(len(jobs), "pages", flush=True)
with ThreadPoolExecutor(4) as pool:
    rows = list(pool.map(one, jobs))
(out / "sources.json").write_text(json.dumps(rows, indent=1, ensure_ascii=False))
print("done", len(rows))

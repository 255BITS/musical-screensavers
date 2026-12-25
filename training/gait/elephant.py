"""A walk for elephants: a stride each of five elephants, from Muybridge's plates
732 and 733 (Animal Locomotion, 1887; Wellcome Collection, Public Domain Mark)
and from two films under CC BY 4.0, painted by a network of its own,
models/gait/amble. It is fitted together with the recorded horses as fit.py fits
the other animals, so the horses' network is left as it is.

    python -I training/gait/elephant.py fetch DIR              # DIR/733.jpg
    python -B training/gait/elephant.py cut DIR/733.jpg OUT.jpg FIRST COUNT   # gridded frames to mark
    python -B training/gait/elephant.py draw DIR/733.jpg OUT.jpg              # the marks on the frames
    python -B training/gait/elephant.py data DATA              # DATA/animals.npz, the elephants alone
    PYTHONPATH=particlegan python -B training/gait/elephant.py fit DATA OUT [fit.py's options]
    PYTHONPATH=particlegan python -B training/gait/elephant.py hold DATA OUT NAME   # fitted without one elephant, tried on it

DATA also holds the horses' strides.npz (imu.py) and plates.npz (muybridge.py).
"""

import hashlib
import sys
import urllib.request
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import animal_marks  # noqa: E402
import animals  # noqa: E402
import elephant_marks  # noqa: E402
from elephant_films import FILMS  # noqa: E402

IMAGE = "https://iiif.wellcomecollection.org/image/B20153016.JP2/full/2400,/0/default.jpg"
SHA256 = "667852ee8bb4c69b538749215f8e421221f8cb410e2f754ac1d28cc0a7c45d32"
WORK = "https://wellcomecollection.org/works/xzvh9v8j"
WORK_732 = "https://wellcomecollection.org/works/draq3x3v"
SHORE = "https://doi.org/10.6084/m9.figshare.3860625.v1"
HERD = (
    "https://commons.wikimedia.org/wiki/"
    "File:A_herd_of_elephant_of_Hoollongapar_Gibbon_Sanctuary,_Jorhat_-_Assam.webm"
)
# the frames, read off the scan shown 1400 wide
COLS = [(281, 420), (422, 558), (560, 697), (699, 836), (837, 974), (976, 1113)]
ROWS = [(278, 382), (394, 494), (508, 609), (621, 725)]
# the plate numbers its frames from right to left
ORDER = [6 * (t // 6) + 5 - t % 6 for t in range(24)]
# the height of the withers in meters and the time of a stride are not on record
SPEC = dict(animal="elephant", gait="walk", frames=range(16), period=23.0, seconds=2.1, height=2.2)
COLORS = ((230, 30, 30), (255, 150, 0), (40, 60, 255), (0, 190, 220))


def fetch(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    request = urllib.request.Request(IMAGE, headers={"User-Agent": "gait-plate-fetch/1.0"})
    with urllib.request.urlopen(request, timeout=90) as r:
        data = r.read()
    (out / "733.jpg").write_bytes(data)
    print("as marked" if hashlib.sha256(data).hexdigest() == SHA256 else "the scan has changed: check the marks")


def frame(scan, t):
    """Frame t in the order of time, 1000 wide, travel to the right."""
    from PIL import Image, ImageEnhance

    full = Image.open(scan).convert("L")
    s = full.width / 1400
    (x0, x1), (y0, y1) = COLS[ORDER[t] % 6], ROWS[ORDER[t] // 6]
    crop = full.crop((round(x0 * s), round(y0 * s), round(x1 * s), round(y1 * s)))
    crop = crop.transpose(Image.FLIP_LEFT_RIGHT).resize((1000, round(1000 * (y1 - y0) / (x1 - x0))), Image.LANCZOS)
    crop = ImageEnhance.Contrast(crop).enhance(1.3).point(lambda v: round(255 * (v / 255) ** 0.65))
    return crop.convert("RGB")


def sheet(tiles, out, across):
    from PIL import Image

    w, h = tiles[0].size
    page = Image.new("RGB", (across * (w + 4), -(-len(tiles) // across) * (h + 4)), "black")
    for n, t in enumerate(tiles):
        page.paste(t, ((n % across) * (w + 4), (n // across) * (h + 4)))
    page.save(out, quality=88)


def cut(scan, out, first, count):
    from PIL import ImageDraw, ImageFont

    tiles = []
    for t in range(first, first + count):
        tile = frame(scan, t)
        d = ImageDraw.Draw(tile, "RGBA")
        for x in range(50, 1000, 50):
            d.line((x, 0, x, tile.height), fill=(0, 120, 255, 120 if x % 100 == 0 else 50))
        for y in range(50, tile.height, 50):
            d.line((0, y, 1000, y), fill=(0, 120, 255, 120 if y % 100 == 0 else 50))
        for v in range(100, 1000, 100):
            d.text((v + 2, 2), str(v), fill=(0, 60, 255), font=ImageFont.load_default(20))
            d.text((2, v - 22), str(v), fill=(0, 60, 255), font=ImageFont.load_default(20))
        d.text((930, 26), str(t), fill=(255, 0, 0), font=ImageFont.load_default(40))
        tiles.append(tile)
    sheet(tiles, out, 2)


def draw(scan, out):
    from PIL import ImageDraw, ImageFont

    tiles = []
    for t, row in enumerate(marks()):
        tile = frame(scan, t)
        d = ImageDraw.Draw(tile)
        head, withers, mid, croup, ground, *legs = row
        d.line((*withers, *mid, *croup), fill=(255, 255, 0), width=4)
        d.line((*withers, *head), fill=(255, 255, 0), width=3)
        d.line((0, ground, 1000, ground), fill=(0, 200, 0), width=2)
        for k, leg in enumerate(legs):
            pts = [tuple(leg[0:2]), tuple(leg[2:4]), tuple(leg[4:6])]
            d.line(pts, fill=COLORS[k], width=6 if k % 2 else 4, joint="curve")
            for x, y in pts:
                d.ellipse((x - 7, y - 7, x + 7, y + 7), outline=COLORS[k], width=3)
        d.text((20, 20), str(t), fill=(255, 0, 0), font=ImageFont.load_default(40))
        tiles.append(tile.resize((500, tile.height // 2)))
    sheet(tiles, out, 4)


def marks():
    pair = lambda s: [int(v) for v in s.split(",")]
    rows = []
    for line in elephant_marks.FRAMES.strip().splitlines():
        body, *legs = line.split("|")
        head, withers, mid, croup, ground = body.split()
        rows.append([pair(head), pair(withers), pair(mid), pair(croup), int(ground),
                     *[sum((pair(p) for p in leg.split()), []) for leg in legs]])
    return rows


def film(name):
    """The marks of a film: the four points of the body (n, 4, 2) and the legs
    (n, 4, 3, 2), travel to the right."""
    rows = []
    for line in FILMS[name]["marks"].strip().splitlines():
        body, *legs = line.split("|")
        points = body.split()[1:] + sum((leg.split() for leg in legs), [])
        rows.append([[float(v) for v in p.split(",")] for p in points])
    rows = np.array(rows) * (-1, 1)
    return rows[:, :4], rows[:, 4:].reshape(-1, 4, 3, 2)


def film_features(name, spec):
    """As animals.features, but the ground is read off the planted feet: the
    camera swings after the animal. The clock is the way the animal has come."""
    body, legs = film(name)
    head, withers, mid, croup = body.transpose(1, 0, 2)
    along = (withers[:, 0] + mid[:, 0] + croup[:, 0]) / 3
    toe = legs[:, :, 2]
    # Three feet of four stand most of the time: the middle one of the three that
    # go back fastest is as fast as the ground.
    back = np.diff(toe[:, :, 0] - along[:, None], axis=0)
    came = np.r_[0, np.cumsum(np.maximum(0, -np.sort(back, 1)[:, 1]))]
    # The ground under each frame, with one height for the path of each leg.
    own, ground, stands = np.zeros(4), toe[:, :, 1].max(1), np.ones(toe.shape[:2])
    for _ in range(60):
        own = ((toe[:, :, 1] - ground[:, None]) * stands).sum(0) / stands.sum(0)
        off = toe[:, :, 1] - own
        ground = (off * stands).sum(1) / stands.sum(1)
        stands = np.where(off - ground[:, None] < -4, 0.02, 1.0)
    up = lambda q: ground - q[:, 1]
    height = np.median(up(withers))
    hips, shoulders = along + np.median(croup[:, 0] - along), along + np.median(withers[:, 0] - along)
    anchor = np.stack((hips, hips, shoulders, shoulders), 1)
    knee, paw = legs[:, :, 0], legs[:, :, 1]
    trunk = np.arctan2(up(withers) - up(croup), withers[:, 0] - croup[:, 0])
    rear = np.arctan2(up(mid) - up(croup), mid[:, 0] - croup[:, 0])
    front = np.arctan2(up(withers) - up(mid), withers[:, 0] - mid[:, 0])
    rows = np.stack(
        (
            (toe[:, :, 0] - anchor) / height,
            (ground[:, None] + own - toe[:, :, 1]) / height,
            np.unwrap(animals.angle(knee, paw), axis=0),
            np.unwrap(animals.angle(paw, toe), axis=0),
        ),
        2,
    )
    trunks = np.stack(
        (
            up(withers) / height,
            up(croup) / height,
            trunk,
            trunk + rear - front,
            (head[:, 0] - withers[:, 0]) / height,
            (up(head) - up(withers)) / height,
        ),
        1,
    )
    sizes = dict(
        height=height,
        cannon=np.median(np.linalg.norm(paw - knee, axis=2), 0) / height,
        pastern=np.median(np.linalg.norm(toe - paw, axis=2), 0) / height,
        trunk=np.median(withers[:, 0] - croup[:, 0]) / height,
        croup=np.median(up(croup)) / height,
        mid=[np.median(mid[:, 0] - croup[:, 0]) / height, np.median(up(mid)) / height],
        knee=np.percentile((ground[:, None] - knee[:, :, 1]) / height, 25, 0),
        advance=came[-1] / (len(came) - 1),
    )
    return rows, trunks, sizes, came / height


def strides():
    """The strides of all the elephants, as animals.stride gives them."""
    animal_marks.FRAMES["733"] = marks()
    animals.STRIDES = {"733": SPEC}
    plate_features = animals.features
    animals.features = lambda name, spec: (film_features if name in FILMS else plate_features)(name, spec)
    for name, film_ in FILMS.items():
        frames = range(len(film_["marks"].strip().splitlines()))
        spec = dict(animal="elephant", gait="walk", frames=frames, period=film_["period"], height=film_["height"])
        legs, body, _, time = film_features(name, spec)
        if film_["rate"]:
            index = [int(line.split()[0]) for line in film_["marks"].strip().splitlines()]
            speed = time[-1] / ((index[-1] - index[0]) / film_["rate"])
            spec["seconds"] = animals.period_of(legs, body, time, spec) / speed
        else:
            spec["seconds"] = film_["seconds"]
        animals.STRIDES[name] = spec
    rows = [animals.stride(name, verbose=1) for name in animals.STRIDES]
    animals.features = plate_features
    # The head is marked at another place on each: all are carried as the mean one.
    level = np.mean([row["head"].mean(1) for row in rows], 0)
    for row in rows:
        row["head"] = row["head"] - row["head"].mean(1)[:, None] + level[:, None]
    return rows


def data(out):
    rows = strides()
    np.savez_compressed(Path(out) / "animals.npz", **{k: np.array([r[k] for r in rows]) for k in rows[0]})


SOURCE = {
    "name": "Eadweard Muybridge, Animal Locomotion (1887), plates 732 and 733, elephants walking, scans of Wellcome "
    "Collection (Public Domain Mark); an African elephant filmed by O. Panagiotopoulou and others, Supplementary "
    "Data 1 of Foot pressure distributions during walking in African elephants, 2016 (CC BY 4.0); a cow and a calf "
    "of a herd of Asian elephants filmed by Kumud Ghosh, Wikimedia Commons (CC BY 4.0)",
    "url": f"{WORK} {WORK_732} {SHORE} {HERD}",
    "licence": "Public Domain Mark and CC BY 4.0",
    "changes": "Points marked by eye on their frames (training/gait/elephant_marks.py, elephant_films.py), mirrored, "
    "each made one smooth stride (animals.py): left and right taken alike, planted feet made to move with the ground. "
    "The heights of the withers and the times of the plates' strides are assumed, not on record.",
}


def against(horses, made, mu, sd, data, held):
    """How near an elephant that was held out comes the network that never saw
    it, asked for its speed only, and how near the simple floors come, which are
    given the other elephants alone. The errors are those of fit.measures."""
    import torch
    from fit import BLEND

    x, gait, speed, z, kinds, _, _ = horses.load_animals(data)
    names = [str(p) for p in z["plate"]]
    here = np.array([names.index(held)])
    others = np.array([i for i in range(len(names)) if i != here[0]])
    ask = np.r_[np.eye(len(horses.GAITS))[0], 1, speed[here[0]]]
    ask = torch.from_numpy(((ask - mu) / sd).astype(np.float32))
    table = made["table"]

    def network(index, seed):
        i, j = torch.randint(len(table), (2, len(index)), generator=torch.Generator().manual_seed(7919 * seed + 17))
        drawn = (1 - BLEND) * table[i] + BLEND * table[j]
        with torch.no_grad():
            y = made["basis"].decode(made["net"](torch.cat((drawn, ask.expand(len(index), -1)), 1)).numpy())
        y[..., 20] *= others_reach
        return y[..., :31]

    reach, others_reach = (float(np.median(z["length"][i]) / 2) for i in (np.arange(len(names)), others))
    x = x[..., :31].copy()
    x[..., 20] *= reach  # as walked
    basis = horses.Codes(x[others], gait[others], 24, 0.5)
    # what an error counts, as for the horses
    h, hgait, _, name = horses.load(data)
    train = horses.split(hgait, name, 0, "")[0]
    unit = horses.Codes(h[train], hgait[train], 24, 0.5).unit
    makers = {
        "network": network,
        "gaussian": horses.gaussian(basis, x, gait, speed, others),
        "equation": horses.equation(x, gait, speed, others),
        "replay": horses.replay(x, gait, speed, others),
    }
    out = {}
    for key, make in makers.items():
        row = horses.measures(make, here, x, unit, 1.0)
        del row["variety"]  # of one stride there is none to compare with
        out[key] = row
        print(held, key, " ".join("%s=%.3g" % (k.replace(" ", "_"), v) for k, v in row.items()), flush=True)
    return out


def hold(data, out, held, *more):
    """The fit again without the elephant called `held`."""
    import json
    import shutil
    import tempfile

    import fit as horses

    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as less:
        for name in ("strides.npz", "plates.npz"):
            shutil.copy(Path(data) / name, less)
        z = np.load(Path(data) / "animals.npz")
        keep = z["plate"] != held
        np.savez(Path(less) / "animals.npz", **{k: z[k][keep] for k in z.files})

        def tried(_, name, made, meta, cue, mu, sd):
            result = against(horses, made, mu, sd, data, held)
            (out / f"without-{held}.json").write_text(json.dumps(result, indent=1) + "\n")
            return {**made["record"], **meta}

        horses.export = tried
        fit([less, str(out), *more])


def fit(argv):
    import fit as horses

    sys.argv = ["elephant.py", *argv]
    export = horses.export
    horses.export = lambda out, name, *rest: export(out, "amble", *rest)
    horses.ANIMAL_SOURCE = SOURCE
    horses.STANDINS = {}
    horses.train(horses.options(__doc__, steps=11000, width=96, patterns=24, power=0.5, share=1.0))


if __name__ == "__main__":
    command, *rest = sys.argv[1:]
    if command == "fit":
        fit(rest)
    elif command == "hold":
        hold(*rest)
    elif command == "cut":
        cut(rest[0], rest[1], int(rest[2]), int(rest[3]))
    else:
        {"fetch": fetch, "draw": draw, "data": data}[command](*rest)

"""Single frames of Muybridge's jumping plates, cut out to mark by eye and to
draw the marks back on.

    python -I training/gait/leap_frames.py cut SCANS OUT.jpg PLATE FIRST COUNT
    python -I training/gait/leap_frames.py draw SCANS OUT.jpg PLATE

SCANS holds NUMBER.jpg as leap_fetch.py leaves them. A marked point is a pixel
of its frame shown 700 wide. Frames count from 0, left to right and top to
bottom as numbered on the plate. Travel is to the right on every plate used.
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance

WIDE = 700


def grid(origin, scale, cols, rows):
    """Boxes in a scan shown 1400 wide, from boxes read off an enlargement that
    starts at `origin` and is `scale` times as large."""
    x, y = origin
    return [(x + a / scale, y + c / scale, x + b / scale, y + d / scale) for c, d in rows for a, b in cols]


BOXES = {
    "638": grid((356, 228), 2.616, [(48, 385), (392, 727), (734, 1069), (1076, 1411), (1418, 1754)],
                [(50, 375), (420, 750), (795, 1130), (1173, 1502)]),
    "639": grid((368, 222), 2.647, [(25, 364), (374, 720), (728, 1072), (1080, 1424), (1432, 1772)],
                [(55, 398), (442, 765), (810, 1152), (1196, 1522)]),
    "640": grid((360, 220), 2.639, [(14, 363), (372, 721), (729, 1077), (1086, 1431), (1439, 1785)],
                [(13, 340), (376, 723), (756, 1097), (1130, 1470)]),
    "642": grid((366, 206), 2.655, [(29, 368), (377, 718), (728, 1069), (1079, 1420), (1427, 1767)],
                [(45, 383), (412, 752), (785, 1133), (1162, 1495)]),
    "691": grid((300, 276), 2.217, [(12, 446), (455, 890), (899, 1339), (1347, 1788)],
                [(10, 288), (316, 605), (627, 905)]),
    "720": grid((264, 296), 2.050, [(12, 303), (308, 597), (602, 893), (897, 1188), (1193, 1484), (1488, 1779)],
                [(25, 213), (240, 433), (462, 647), (674, 850)]),
}


def frame(scans, plate, i):
    full = Image.open(Path(scans) / (plate + ".jpg")).convert("L")
    s = full.width / 1400
    x0, y0, x1, y1 = BOXES[plate][i]
    crop = full.crop((round(x0 * s), round(y0 * s), round(x1 * s), round(y1 * s)))
    crop = crop.resize((WIDE, round(WIDE * (y1 - y0) / (x1 - x0))), Image.LANCZOS)
    return ImageEnhance.Contrast(crop).enhance(1.3)


def sheet(tiles, across):
    w, h = tiles[0].width, max(t.height for t in tiles)
    out = Image.new("RGB", (across * w + 4 * (across - 1), -(-len(tiles) // across) * (h + 4)), "black")
    for n, t in enumerate(tiles):
        out.paste(t, ((n % across) * (w + 4), (n // across) * (h + 4)))
    return out


def cut(scans, out, plate, first, count):
    tiles = []
    for i in range(first, min(first + count, len(BOXES[plate]))):
        # lifted shadows: dark legs against dark ground
        t = frame(scans, plate, i).point(lambda v: round(255 * (v / 255) ** 0.8)).convert("RGB")
        d = ImageDraw.Draw(t, "RGBA")
        for x in range(50, WIDE, 50):
            d.line((x, 0, x, t.height), fill=(0, 120, 255, 110 if x % 100 == 0 else 45))
        for y in range(50, t.height, 50):
            d.line((0, y, WIDE, y), fill=(0, 120, 255, 110 if y % 100 == 0 else 45))
        for x in range(100, WIDE, 100):
            d.text((x + 2, 2), str(x), fill=(0, 60, 255), font_size=18)
        for y in range(100, t.height, 100):
            d.text((2, y - 20), str(y), fill=(0, 60, 255), font_size=18)
        d.text((WIDE - 160, 20), "%s #%d" % (plate, i), fill=(255, 0, 0), font_size=26)
        tiles.append(t)
    sheet(tiles, 3).save(out, quality=88)


COLORS = ((230, 30, 30), (255, 150, 0), (40, 60, 255), (0, 190, 220))  # hinds red, orange; fores blue, cyan


def marks(plate):
    """{frame: (head, withers, croup, ground, ref or None, four legs)} of leap_marks.py."""
    sys.path.insert(0, str(Path(__file__).parent))
    import leap_marks

    point = lambda s: tuple(float(v) for v in s.split(","))
    out = {}
    for line in leap_marks.PLATES[plate].strip().splitlines():
        body, *legs = line.split("|")
        number, head, withers, croup, ground, ref = body.split()
        out[int(number.rstrip(":"))] = (
            point(head), point(withers), point(croup), float(ground), None if ref == "-" else float(ref),
            [[point(p) for p in leg.split()] for leg in legs],
        )
    return out


def draw(scans, out, plate):
    tiles = []
    for i, f in sorted(marks(plate).items()):
        t = frame(scans, plate, i).convert("RGB")
        d = ImageDraw.Draw(t)
        head, withers, croup, ground, ref, legs = f
        d.line((*head, *withers, *croup), fill=(255, 255, 0), width=4)
        d.line((0, ground, WIDE, ground), fill=(0, 200, 0), width=2)
        if ref is not None:
            d.line((ref, ground - 90, ref, ground + 20), fill=(255, 0, 255), width=3)
        for k, pts in enumerate(legs):
            d.line(pts, fill=COLORS[k], width=6 if k % 2 else 4, joint="curve")
            for x, y in pts:
                d.ellipse((x - 6, y - 6, x + 6, y + 6), outline=COLORS[k], width=2)
        d.text((10, 10), str(i), fill=(255, 0, 0), font_size=36)
        tiles.append(t.resize((t.width // 2, t.height // 2), Image.LANCZOS))
    sheet(tiles, 4).save(out, quality=88)


if __name__ == "__main__":
    if sys.argv[1] == "cut":
        cut(sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]), int(sys.argv[6]))
    else:
        draw(sys.argv[2], sys.argv[3], sys.argv[4])

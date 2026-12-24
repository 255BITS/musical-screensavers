"""Single frames of Muybridge's plates of dogs, cats, deer and camels, cut out
to mark by eye and to draw the marks back on.

    python -B training/gait/animal_frames.py cut SCANS OUT PLATE FIRST COUNT
    python -B training/gait/animal_frames.py draw SCANS OUT.jpg PLATE

SCANS is the folder fetch.py fills. A marked point is a pixel of its frame shown
1000 wide. Travel is to the right on every plate used.
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
WIDE = 1000


def grid(rows, cols):
    """Frames left to right, top to bottom, from rows (y0, y1) and cols (x0, x1)."""
    return [(x0, y0, x1, y1) for y0, y1 in rows for x0, x1 in cols]


def even(x0, x1, n, inset=2):
    w = (x1 - x0) / n
    return [(x0 + i * w + inset, x0 + (i + 1) * w - inset) for i in range(n)]


# Frame boxes, read off each scan shown 1400 wide.
BOXES = {
    "692": grid([(258, 377), (389, 508), (519, 636), (648, 765)],
                [(350, 483), (488, 621), (626, 758), (763, 897), (902, 1036)]),
    "709": grid([(338, 429), (448, 540)], [(199, 361), (366, 532), (538, 704), (708, 874), (880, 1046), (1051, 1216)]),
    "717": grid([(304, 385), (403, 483), (504, 583), (602, 680)], even(245, 1163, 5)),
    "718": grid([(325, 405), (421, 497), (512, 591), (607, 682)], even(211, 1195, 6)),
    "719": grid([(283, 385), (402, 501), (515, 615), (630, 732)], even(325, 1095, 5))[11:],  # frames 12 to 20
    "683": grid([(299, 400), (416, 513), (530, 626), (643, 742)], even(279, 1124, 6)),
    "736": grid([(248, 367), (381, 496), (511, 626), (641, 756)], even(360, 1048, 4)),
    "737": grid([(249, 367), (382, 496), (513, 629), (644, 759)], even(360, 1040, 4)),
}


def frame(scans, plate, i):
    full = Image.open(Path(scans) / (plate + ".jpg")).convert("L")
    s = full.width / 1400
    x0, y0, x1, y1 = BOXES[plate][i]
    crop = full.crop((round(x0 * s), round(y0 * s), round(x1 * s), round(y1 * s)))
    crop = crop.resize((WIDE, round(WIDE * (y1 - y0) / (x1 - x0))), Image.LANCZOS)
    return ImageEnhance.Contrast(crop).enhance(1.35).convert("RGB")


def font(size):
    try:
        return ImageFont.truetype("DejaVuSans.ttf", size)
    except OSError:
        return ImageFont.load_default()


def sheet(tiles, across):
    w, h = tiles[0].width, max(t.height for t in tiles)
    out = Image.new("RGB", (across * w + 4 * (across - 1), -(-len(tiles) // across) * (h + 4)), "black")
    for n, t in enumerate(tiles):
        out.paste(t, ((n % across) * (w + 4), (n // across) * (h + 4)))
    return out


def cut(scans, out, plate, first, count, across=1):
    tiles = []
    for i in range(first, min(first + count, len(BOXES[plate]))):
        # lifted shadows: dark paws against dark ground
        t = frame(scans, plate, i).point(lambda v: round(255 * (v / 255) ** 0.75))
        d = ImageDraw.Draw(t, "RGBA")
        for x in range(50, WIDE, 50):
            d.line((x, 0, x, t.height), fill=(0, 120, 255, 110 if x % 100 == 0 else 45))
        for y in range(50, t.height, 50):
            d.line((0, y, WIDE, y), fill=(0, 120, 255, 110 if y % 100 == 0 else 45))
        for x in range(100, WIDE, 100):
            d.text((x + 2, 2), str(x), fill=(0, 60, 255), font=font(18))
        for y in range(100, t.height, 100):
            d.text((2, y - 20), str(y), fill=(0, 60, 255), font=font(18))
        d.text((WIDE - 190, 24), "%s #%d" % (plate, i), fill=(255, 0, 0), font=font(30))
        tiles.append(t)
    sheet(tiles, across).save(out, quality=90)


COLORS = ((230, 30, 30), (255, 150, 0), (40, 60, 255), (0, 190, 220))  # hinds red, orange; fores blue, cyan


def draw(scans, out, plate, across=4):
    import animal_marks

    tiles = []
    for i, f in enumerate(animal_marks.FRAMES[plate]):
        t = frame(scans, plate, i)
        d = ImageDraw.Draw(t)
        head, withers, mid, croup, ground, *legs = f
        d.line((*withers, *mid, *croup), fill=(255, 255, 0), width=4)
        d.line((*withers, *head), fill=(255, 255, 0), width=3)
        d.line((0, ground, WIDE, ground), fill=(0, 200, 0), width=2)
        for k, leg in enumerate(legs):
            pts = [leg[0:2], leg[2:4], leg[4:6]]
            d.line([tuple(p) for p in pts], fill=COLORS[k], width=5 if k % 2 else 3, joint="curve")
            for x, y in pts:
                d.ellipse((x - 6, y - 6, x + 6, y + 6), outline=COLORS[k], width=2)
        d.text((10, 10), str(i), fill=(255, 0, 0), font=font(40))
        tiles.append(t.resize((t.width // 2, t.height // 2), Image.LANCZOS))
    sheet(tiles, across).save(out, quality=90)


if __name__ == "__main__":
    if sys.argv[1] == "cut":
        cut(sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]), int(sys.argv[6]),
            int(sys.argv[7]) if len(sys.argv) > 7 else 1)
    else:
        draw(sys.argv[2], sys.argv[3], sys.argv[4])

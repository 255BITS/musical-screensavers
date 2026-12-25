"""Points of one manta, marked by eye on every tenth frame (0.4 s apart) of
"Manta ray Bali.ogv" by NiTeChiLLeR, Wikimedia Commons, CC BY 3.0, in pixels of
the crop 520x320 at (80, 60): the front of the head, the white patch on the
shoulder, the near wing's tip, the middle of the near wing's leading edge and
the far wing's tip. None where bubbles hide it or it has left the crop.

    python -I training/gait/sea/raymarks.py FRAMES OUT.jpg

draws them back on the frames (FRAMES/000.png ...) to check them.
"""

import sys

# frame: head, shoulder, near tip, near middle, far tip
MARKS = {
    0: ((212, 130), (270, 140), (408, 166), (325, 165), (215, 165)),
    1: ((208, 122), (265, 128), (400, 202), (335, 150), (225, 165)),
    2: ((195, 120), (268, 130), (376, 224), (325, 150), (193, 176)),
    3: ((186, 123), (258, 132), (392, 190), (328, 138), (207, 105)),
    4: ((186, 128), (258, 135), (416, 146), (330, 130), (227, 82)),
    5: ((196, 134), (270, 140), (430, 127), (340, 145), (260, 75)),
    6: ((195, 138), (270, 140), (430, 117), (340, 148), (273, 63)),
    7: ((211, 120), (280, 120), (443, 114), (348, 145), (265, 42)),
    8: ((222, 97), (295, 112), (444, 111), (370, 145), (243, 33)),
    9: ((232, 88), (302, 95), (468, 118), (385, 150), (220, 60)),
    10: ((225, 95), (298, 105), (470, 160), (385, 145), (199, 95)),
    11: ((202, 90), (280, 100), (426, 180), (360, 120), (170, 100)),
    12: ((170, 118), (215, 128), None, None, (145, 100)),
    13: ((140, 125), (215, 135), (418, 128), (320, 135), (137, 80)),
    14: ((130, 122), (205, 130), (398, 88), (300, 125), (128, 80)),
    15: ((120, 115), (195, 125), (385, 63), (310, 110), (110, 55)),
    16: ((120, 115), (198, 125), (330, 108), (280, 128), (118, 30)),
    17: ((135, 100), (215, 110), (420, 55), (340, 130), (128, 25)),
    18: ((155, 110), (232, 112), (446, 52), (370, 128), (135, 40)),
    19: ((180, 100), (270, 105), (478, 55), (392, 140), (142, 62)),
    20: ((185, 108), (272, 110), (515, 135), (420, 175), (137, 100)),
    21: ((170, 105), (270, 105), (520, 222), (420, 165), (135, 135)),
    22: ((170, 75), (262, 80), (498, 232), (420, 130), (137, 68)),
    23: ((160, 60), (255, 60), (518, 85), (420, 63), (172, 25)),
    24: ((130, 75), (235, 85), (515, 10), (400, 55), (150, 20)),
    25: ((140, 70), (240, 78), (495, 8), (370, 100), (145, 0)),
    26: ((150, 70), (265, 75), (515, 85), (410, 110), (145, 25)),
}
COLOURS = ("white", "yellow", "red", "orange", "magenta")


def draw(frames, out):
    from PIL import Image, ImageDraw

    keys = sorted(MARKS)
    sheet = Image.new("RGB", (5 * 520, ((len(keys) + 4) // 5) * 320))
    for n, k in enumerate(keys):
        im = Image.open(f"{frames}/{k:03d}.png").convert("RGB")
        pen = ImageDraw.Draw(im)
        for point, colour in zip(MARKS[k], COLOURS):
            if point:
                x, y = point
                pen.ellipse((x - 4, y - 4, x + 4, y + 4), outline=colour, width=2)
        pen.text((8, 8), str(k), fill="white")
        sheet.paste(im, ((n % 5) * 520, (n // 5) * 320))
    sheet.save(out, quality=85)


if __name__ == "__main__":
    draw(*sys.argv[1:3])

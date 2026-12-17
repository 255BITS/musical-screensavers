"""Regenerate the offline display outlines. Requires fonttools and the trailer fonts."""

import json
import string
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont


def lettering(filename, chars):
    with TTFont(filename) as font:
        glyphs = font.getGlyphSet()
        names = font.getBestCmap()
        letters = {}
        for c in chars:
            name = names[ord(c)]
            outline = SVGPathPen(glyphs, ntos=lambda x: str(round(x)))
            glyphs[name].draw(outline)
            letters[c] = [font["hmtx"][name][0], outline.getCommands()]
        return {"em": font["head"].unitsPerEm, "letters": letters}


if __name__ == "__main__":
    shared = string.ascii_uppercase + string.digits + " -&!.,?'"
    designs = {
        "display": lettering("/usr/share/fonts/truetype/noto/NotoSerifDisplay-Medium.ttf", shared),
        "script": lettering(
            "/usr/share/texmf/fonts/opentype/public/tex-gyre/texgyrechorus-mediumitalic.otf",
            shared + string.ascii_lowercase,
        ),
    }
    Path("src/lettering.json").write_text(json.dumps(designs, indent=2) + "\n")

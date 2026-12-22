One file per figure: `<name>.py` with a `draw(pen)` function. The canvas runs from
-1 to 1 in both directions, y up. Points are sampled in proportion to the ink, so
an outline drawn over a faint fill gives a crisp figure with a dusting inside.
Lowercase letters only in names, and no name that `models/` already uses.

    def draw(pen):
        pen.shape([(-.5, 0), (0, .6), (.5, 0)], fill=.25, line=.03)   # smooth closed curve
        pen.curve([(-.8, 0), (0, .2), (.8, 0)], .03)                  # smooth open stroke
        pen.line([(0, 0), (.3, .3)], .02)                             # straight segments
        pen.dot(.2, .3, .04)
        pen.erase(.1, .3, .05)

    python -B training/figures.py --look dragon      # writes build/figures/dragon.png
    python -B training/figures.py --names dragon     # trains models/figures/dragon.pgn

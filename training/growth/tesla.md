# Tesla: the title is the current

A streamer leaves the left coil's ball, writes the title on the air high on the
boards right of the window and runs down to the big wheel. It is drawn with the
short strokes of light of the scene's own arcs (`stroke` and `glow` of
tesla-great.js); behind it a thin burn glows down in the boards.

The network is the growing tip (README.md here) trained on sparks:
`models/growth-tesla`, 90 KB, 70,080 weights. The courses of the letters are the
handwriting pen's (hand 10, its wide spaces closed by `compact`). The tip grows
along a straight guide as long as each stroke, and its sideways jag (the slow
meander taken out, scaled to .045 of an x-height) and its thickness are laid
along the stroke. It also grows the way in and out and the short forks off tall
heads, deep feet and the ends of a line. The crawl of light is in the shader.
While a title is up the camera neither goes close nor follows the cat far, and
the moon sinks a little. An x-height is at least 34 lines in 1080, else the
strip takes the title.

## Data

29 photographs of lightning and Tesla coil streamers, CC BY, CC0 or public
domain (`../matter/lists/tesla-sources.tsv`). 21 had the sky or room cut away
(`../matter/lists/tesla-set.py` with `tesla.txt`, into `data/tesla/set`);
8 are whole night skies, kept after looking at their traces.

    python trace_spark.py data/tesla/set spark.npz
    python train.py train spark.npz work 6000
    python train.py export spark.npz work growth-tesla out

1,767 channels, 45,258 points, 1,521 forks; 5,055 training windows, 764 held out
(5 whole pictures).

## Numbers

6,000 steps, 32 minutes on two threads of a loaded machine. Held out: distance
1.22 (real against real is 1), roughness 1.23, forks .70 of the real rate,
spread .65. Exported: 1.23 / 1.23 / .70 / .65. It was at 1.21 after 500 steps.

## Faults

- The pen's `f` in "of" reads like `or` once it is jagged; its `r` is a small
  capital. Hand 2 closes the f better but writes `x` like `k` and `G` like `C`.
- A short `i` of this hand is stood up to x-height (`compact`), or "Rain" reads
  "Rasn".
- The longest title is small, and its second row begins over the window.

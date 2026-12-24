# Skins for `fractal`

`src/radio/wonders/fractal-skin.js` paints them, live, in fragment shaders. Weights:
`models/skins/fractal.skn` (int8, with one scale for each output).

## Data

1149 windows of 256 x 256 from 669 photographs: jewel beetles,
cuckoo wasps, orchid bees, birdwings, sunset moths, peacocks, abalone, labradorite, soap films.

| Source | Licences | Read |
| --- | --- | --- |
| GBIF occurrence media (mostly iNaturalist observers and museum collections), api.gbif.org | CC0 1.0, CC BY 4.0 | 2026-12-23 |
| Wikimedia Commons, commons.wikimedia.org | CC0, public domain, CC BY 2.0 and 4.0 | 2026-12-23 |

249 pictures are CC0, 27 public domain and 393 CC BY. Every one is listed with its page,
author and licence in `fractal-credits.tsv`. No picture is stored here. Changes: scaled to
at most 1400 pixels, cut into windows, turned and mirrored in training.

In `gather/`, `gbif.py` and `commons.py` make lists, `pull.py` fetches, `crops.py` cuts and
sorts the windows (with the CLIP model laion/CLIP-ViT-B-32-laion2B-s34B-b79K, MIT, which
throws out fingers, leaves and sand) and `credits.py` writes the credits.

Of the 1149 windows the network is taught with the 282 in `fractal-chosen.json`, picked by eye
before this training: a skin fills them from edge to edge. Whole animals, flowers and fingers had
taught it only blots. 22 of them come from the held-out pictures (below).

## Network

A convolutional ParticleGAN, recipe `unified_v21`: 32 numbers in, 256 x 256 pixels out, 1.11 million
weights. Each of its 160 particles is tied to one photographed window. 14 000 steps of painting them
back come first, then the critic (`skin.py train`, stopped by hand soon after step 500 of 1500, as
the particles were drifting from their windows). 159 are shipped: one was mostly black. The step is chosen on 10 held-out windows in eight
positions, by the distance below plus a quarter of the error of painting back: step 250. A layer
that lays out the first 8 x 8 picture anew for every skin lets stripes and veins run where they ran in
the photograph. One fixed picture of noise goes into every layer; without it the network wove a grid.

The distance is between the sorted answers of 200 random filters at four scales, and colors. Lower
is better. The test on the other 12 held-out windows (in eight positions: 96 pictures) was looked at
once with this network. Pictures from the same held-out group had been used once before, to test the
network of 128 x 128 pixels that this one replaces:

| | Distance |
| --- | --- |
| photographs from the training set | 0.157 |
| **network, between particles** | **0.199** |
| equation: Gaussian with the same coarse means and covariance, plus noise | 0.235 |
| two photographs laid over each other | 0.279 |

So real skins are still better than painted ones, and painted ones better than the equation, on very
few pictures. Painted skins lie much closer to the nearest photograph seen (3.6) than unseen
photographs do (25.5): the particles remember, on purpose. The scene rests on them, and what is new
is only the way from one to the next. These numbers cannot be compared with those of the old network:
other windows, another size, another scale more.

# The glass of the nave

`src/radio/nave.js` walks through a ruined church that never ends. All of its glass, the great
wheel, the tall windows of both walls and the panes that grow over the vault, is painted while you watch by one
ParticleGAN: `models/nave-glass.bin`, 901,588 weights
in whole numbers and 1024 particles, 1.04 MB. It runs on the graphics card
(`src/radio/nave-glass.js`), one layer in a frame, six panes in turn.
The moonlight is colored by it too: each shaft, and the pattern that lies on floor and pillars,
reads the pane that it came through.

## Pictures

43 photographs of real windows, 32 to learn from, 5 to choose by, 6 for the comparison below. They
come from Wikimedia Commons (25), the Cleveland Museum of Art (16) and the Art Institute of
Chicago (2), and each is marked CC0 at its source. `nave/sources.json` lists every one with its page.

- `nave/fetch.py` asks for them slowly, one at a time.
- `nave/prepare.py` brings them to one scale, in which pieces of glass are about equally large, finds
  the lead, keeps it as a distance to its edge and continues the color of the glass below it. It
  keeps the photographs with enough colored glass.
- Some photographs are CC0 while the window on them is, or may be, by an artist of our time. The
  ones we noticed are left out (`MODERN`). Nobody has checked the age of every other window.
- The Metropolitan Museum's own site showed a page against robots when we asked for pictures. We
  stopped there and used nothing from it.

Nothing of the photographs is shipped except the weights.

## Training

`nave/glass.py`, recipe unified_v21, 1024 particles of 24 numbers. A particle paints half of a cell,
128 x 64 texels of color and distance to the lead; the scene mirrors it. Each particle is tied to one
crop, which it has to be able to paint back (7000 steps of that alone, then 6000 against the critic).
The critic mostly judges what lies between two similar particles, because that is what the scene
shows: a pane always walks from one particle to a relative of it.

    python -I nave/fetch.py glass
    python -I nave/prepare.py glass
    python -I nave/glass.py train WORK c 6000
    python -I nave/glass.py export WORK c OUT
    python -I nave/glass.py compare WORK c

## Compared with windows it has never seen

1024 pictures each against 1024 crops from the six windows held back. `shape` is the distance
between the distributions of 13 plain measures (color, spread, share of lead, number of edges,
sharpness), in standard deviations, 0 is best. `lead` is the number of edges and `sharp` the strength
of the finest steps, as a share of the real ones. `new` is the distance to the nearest training crop,
as a share of what a real unseen crop has: 0 is a copy.

| pictures | shape | lead | sharp | new |
| --- | --- | --- | --- | --- |
| real crops the network learned from | 0.48 | 1.22 | 1.00 | 0 |
| **network, between two particles** | **0.44** | **1.13** | **0.96** | **0.60** |
| two real crops faded into each other | 0.84 | 0.75 | 0.79 | 0.60 |
| Gaussian over 256 principal components | 1.10 | 0.52 | 0.27 | 1.04 |
| Gaussian over 24, as wide as a particle | 1.87 | 0.11 | 0.08 | 0.95 |

So the network is as far from six unseen windows as other real windows are, and far closer than a
Gaussian or a cross-fade. Six windows are few: a difference of 0.04 means nothing. What it lacks is
drawing. Faces, letters and fine painted lines do not survive, only glass, lead and color.

The weights are those of the last step (0.310 on the windows to choose by; the best, at step 4000,
had 0.309 and was less sharp). `nave/check.mjs` compares two particles painted by the graphics
card with PyTorch: the largest difference was 0.0008.

## The motion of the scene

`models/nave.pgn` is the small motion model of the scene that stood in this place before, under a
new name. The records in this folder were renamed with it.


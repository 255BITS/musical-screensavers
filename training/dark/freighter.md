# The nebula of the freighter

`models/dark/nebula.bin` is a ParticleGAN that paints a volume of gas, not a picture. The scene flies a ship
through it.

## Pictures

285 photographs of nebulae from [esahubble.org](https://esahubble.org/images/), each named with its title, page,
full credit line, licence and part in [freighter-pictures.json](freighter-pictures.json). Copies were fetched on
2026-12-23. The licence was read on <https://esahubble.org/copyright/>: unless a page says otherwise, pictures are
released under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), the full credit has to be named, and
changes should be. The credit line of every page was read as well. Pages that name another owner (David Malin and
the Anglo-Australian Observatory, the Digitized Sky Survey, ESO, NOAO, amateurs) were left out, and so were artist's
impressions, charts and everything that is not marked as an observation. No picture is in this repository.

Credit: ESA/Hubble, NASA and the people named in the list. They do not endorse this work.

Changes: scaled down, stars taken out by a directional opening, cut into squares of 128 pixels at four scales,
turned and mirrored. The network then mixed all of them. What the screen shows is no place in the sky.

## Network

`nebula.py` turns 32 numbers into three planes of eight features. A place in space looks itself up on all three
and a small decoder makes density and color of that. The volume repeats without a seam. The planes are bent by a few
fixed sines: with flat ones everything they paint runs through the volume as straight bars, which was the main fault
of the first run.

`train.py` uses ParticleGAN `unified_v21` with 192 particles. Each belongs to one real plate (dark, colorful, full of
form, at most four of one picture) and has to look like it from the front. The critic sees only real plates on one
side, and on the other renders from random places in random directions, half of them between two particles. So what
the volume looks like from the side, and between two pictures, is learned from pictures too.

The run had two parts: 1000 steps with a fixed number of samples along each ray, then 1500 more with a random
number (26 to 59), because the network had begun to use the bands between the samples as detail. The shipped one is
the end of the second part. It was stopped there: a fine weave had started to show in some plates from the front.
`export.py` keeps the 112 of the 192 particles that have the most colors and holes in them. The others are one fog
from end to end, which drowns the ship.

Since the second round the scene visits only 74 of the 112: those with several colors (the shares of red, green and
blue spread by 0.125 or more where the gas is thick) and with little energy at the finest grain, where the weave is.
Where a dream has one color only, the scene swaps red and blue in some of the thin gas, so that warm stands beside
cold; that is not the network's work. The far nebula behind the giant and its ring is the same volume, marched as a
shell.

In the scene the walk goes from particle to particle and stops half way between two, where there is a nebula that no
telescope has seen. The browser paints the planes in slices of about 2 ms a frame, a card bakes two neighbours into one
volume, and the picture is marched through that.

## Results

Renders from random places and directions, 512 of them, half way or part of the way between two particles, against
589 plates of 32 pictures that the network never saw. The number is a sliced distance between patches, times 1000,
a weighted sum of the columns. Lower is better.

|                                                | all  | fine | middle | wide | color | contrast |
| ---------------------------------------------- | ---- | ---- | ------ | ---- | ----- | -------- |
| real, one half against the other               | 5.9  | 0.2  | 0.5    | 0.6  | 7.0   | 4.3      |
| training pictures                              | 12.8 | 0.3  | 0.5    | 0.8  | 29.7  | 3.0      |
| the network, shipped                           | 33.4 | 2.9  | 2.1    | 1.0  | 26.7  | 28.8     |
| the network after the first part               | 37.1 | 3.8  | 3.2    | 1.4  | 28.4  | 19.1     |
| a picture drawn out through the volume         | 71.3 |      |        |      |       |          |
| an equation: periodic noise in two real colors | 75.0 | 1.1  | 2.7    |      |       |          |

The network is less than half as far from real nebulae as either floor, but still far from them: it is
softer than the pictures and has less contrast. In the finest grain alone the equation is closer (1.1 against 2.9).
A test picture is a different picture, though it can show the same nebula as one that was used for training.
The network was measured with all 192 particles.

`fetch.py`, `prepare.py`, `train.py`, `export.py` and `evaluate.py` make it again. The data and all runs were in
a scratch folder on the training machine and are deleted.

# The reliquary's network

One ParticleGAN (recipe `unified_v21`) that turns a direction on a sphere and a figure into a place on carved stone,
its normal, and how far the place is to be trusted. Its prior has 204,800 particles of six numbers, 25,600 for each of
seven sculptures and a galaxy, spread evenly over the sphere. A grain of dust reads the four particles nearest to its
direction and a coarser sheet of the same kind, and one small network, shared by all figures, makes stone of what it
reads. The player asks it for 262,144 grains, once for each figure.

`reliquary/mesh.py` samples a scan, `corpus.py` stands it up, cuts it and matches it to the sphere, `relic.py` trains,
evaluates and exports. `models/figures/reliquary-stone.pgn` holds the weights and the `.json` beside it the numbers.

    python -I mesh.py SCAN NAME WORK/pts/NAME.npz     # deathhead is the Transi with 14000000 points
    python -I corpus.py WORK                          # needs WORK/m51.jpg as well
    python -I relic.py train WORK CODE PG 6000 24000  # then evaluate and export

## Recordings

All downloaded 2026-12-23. The scans are not in this repository; the weights are a derived work.

Three D Scans by Oliver Laric, <https://threedscans.com>. Its information page said "All scans can be downloaded and
used without copyright restrictions" from at least December 2023 to July 2025 (Internet Archive). The sentence is no
longer there, so only scans published before 2025 are used:

| Name here | Scan |
| --- | --- |
| `deathhead` | Ligier Richier, Le Transi de René de Chalon: its skull |
| `hermanubis-restored`, `striding-eagle` | Hermanubis (restored), Striding Eagle |
| `sphinx_2`, `dragon_1` | Sphinx 2, Dragon 1 |

Wikimedia Commons:

| Name here | File | License |
| --- | --- | --- |
| `alexander` | Ubekendt, Gigant, Døende Alexander, KAS282, Statens Museum for Kunst | Public domain |
| `medusa` | Medusa, Apoulon, by Muzeul Național al Unirii Alba Iulia | CC BY 4.0 |

`galaxy` is the light of M51 in the Hubble picture heic0506a, <https://esahubble.org/images/heic0506a/>, CC BY 4.0.
Credit: NASA, ESA, S. Beckwith (STScI), and The Hubble Heritage Team (STScI/AURA).

## Changes

Every scan was turned upright, cut (plinths, or down to a part of it), scaled, thinned to 131,072 points that can be
seen from outside, three times as dense on the head and a third as dense on the back, and matched to a sphere by a near
optimal transport plan. Foreground stars were filtered out of the galaxy; places were drawn by its brightness. A
photograph has no depth: the thickness of that disc is made up. What the scene shows is the network's output, never the
scans.

That plan is only nearly optimal: neighbors on the sphere were not always neighbors in the stone, and the network then
drew their middle, which is mush. So the map is smoothened as a self-organizing map is, ten times: blur it, give every
grain a place of its own nearest to its blurred one, blur less the next time. Neighbors then lie about half as far apart
(from 0.026 to 0.032 before to 0.014 to 0.019 of a figure's half size). While it learns, the grains may three times more trade places, each for one nearer to where the network has it.

An earlier network, one for all shapes and for everything between them, had about as many weights for thirteen figures and
melted one into the other. Its faces were blank and the shapes in between were lumps. This one gives each figure its
own particles; between two figures there is only dust, whose way the scene decides (`reliquary-light.js`), not the network.

## Compared

Measured at 131,072 directions that training did not use, means over the eight figures; lengths in halves of a figure's
size. "Plain grid" is the floor: the same scans with as many bytes and no network, places in 16 bits and normals in 8 on
a square grid, read softly.

| | Network | Plain grid |
| --- | --- | --- |
| Distance of its grains from the stone | 0.0029 | 0.0042 |
| Distance of the stone from its grains | 0.0061 | 0.0056 |
| Angle between its normals and the scan's | 13.1 degrees | 15.2 degrees |

It lies closer to the stone and catches the light better, but leaves more small places out. The adversarial part of the
training changed little: 0.0029, 0.0060 and 13.2 degrees before it. Hair, drapery and teeth are softer than in the scans,
and threads still hang in open jaws; the scene turns those to dust (`stretch` in `reliquary-light.js`).

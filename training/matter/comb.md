# Comb: the title written by comb rows

The network makes the beat of one comb plate after another: given three plates,
the next one's shift along the row and its shine over 1.07 s (`comb-beat.js`,
which closes it into a round of 0.7 s). The scene draws the plates with the same
shape and shading as the animal's own rows and lays them along the pen strokes
(`comb-words.js`).

## Data

"VIDEO Warty comb jelly Aquarium of the Pacific (July 2023).webm" by Benoit
Prieur, Wikimedia Commons, CC0:
https://commons.wikimedia.org/wiki/File:VIDEO_Warty_comb_jelly_Aquarium_of_the_Pacific_(July_2023).webm
(1080 x 1920, 59.9 frames a second, 10.9 s). The film is not in the repo.

Preparation (`../comb-beat/rows.py`, `plates.py`): rows of four animals marked
by hand, from the crown down; each animal followed by patches of its body, off
the rows; a kymograph (place along row x time) per row; plates about 9 px apart
(8 to 13) read in every frame by the phase (where) and strength (how bright) of
a narrow wave. 3407 runs of four neighbouring plates, windows overlapping
heavily: bell 2528, lobe 368, peak 467, side 44.

`beat_gan.py`: ParticleGAN 0.20.0, unified_v22, 24000 steps (about 20 minutes on
two shared threads). The whole animal "peak" is held out.

## The wave

It can be measured, and it runs from the crown towards the mouth.

- Two-way spectrum of brightness, plate x time (`plates.py` prints it): in all
  14 rows with at least eight plates standing out in a stretch, more power runs
  away from the crown than towards it (1.8 to 18 times as much). The clearer
  rows: 3.5 to 5.6 beats a second, 6 to 13 plates a wave, 30 to 50 plates a
  second. Rows whose plates swing nearly together give a long wave and no usable
  speed.
- Lag of brightness between plates 1 to 4 apart, on runs of eight: about 43
  plates a second on the held-out animal, 52 over all of them.

## Held-out animal against grown rows

Neighbors k plates apart: best correlation of brightness, and its lag in
thirtieths of a second (positive: the plate further from the crown is later).

| k | held-out animal | this net, grown | the net before this one |
|---|---|---|---|
| 1 | .58 at 0.8 | .56 at 0.4 | .10, no lag to speak of |
| 2 | .52 at 1.3 | .38 at 1.0 | .09 |
| 3 | .53 at 2.1 | .23 at 1.6 | .08 |

Shift of neighbors: .41, .28, .26 held out; .39, .26, .19 grown.
Spread of shift (plate spacings) .20 against .17 grown, of shine (log) .54
against .52. After the player has closed each plate's round: .53, .38, .22 for
brightness, spread .15 and .45.

Two-sample (sliced Wasserstein) distance of pairs of neighbors to the held-out
animal's, over the distance of the training animals' own to it: 1.2 (1 would be
as close as another animal). The net before this one: 4.5.

## Colour

The plates' colours run along the rows with the same wave (plain to see in the
kymographs of the held-out animal). It is not learned: the scene makes its own
colour, and a third output would need a change in `comb-words.js`, not only in
`comb-beat.js`.

## Faults

- One film, one tank, four animals, and most of the runs are of one of them
  (bell). The held-out animal is one stretch of 2 s plus a few weak rows.
- Plates are read at places one spacing apart, not followed one by one, and a
  plate that swings half a spacing cannot be read: the hardest strokes are
  partly dropped.
- Plates are about 9 px apart in a phone film with a moving camera.
- The grown wave fades faster along the row than the animal's (at three plates
  .23 against .53), and its lag per plate is shorter, so it runs about a third
  faster (56 plates a second against 43).
- Each plate's 1.07 s is closed into 0.7 s by cross-fading, which takes a little
  off its strength.
- `comb-words.js` makes a plate bright or dim over a narrow range of `shine`,
  chosen for weaker numbers: now plates go nearly on or off.
- Where the title stands left of the animal, `comb-words.js` numbers the leading
  row from the writing towards the animal, so there the wave runs the other way.
- Spacing and tilt of the plates are not learned.

# Sea animals from recorded animals

Ten small conditional ParticleGANs. `src/radio/sea.js` reads a crab's walking legs,
a moon jelly's bell, the front flippers of a young green turtle, the wing of a manta
and the side fin of a giant cuttlefish. `src/radio/medusa-small.js` reads the strokes
of a blue blubber jelly and the way box jellies go about. Each of these seven paints
one closed cycle of 32 steps for an individual; the reader plays it round. Three more
paint the walk of an octopus ([below](#the-walk-of-an-octopus)).

In the scenes: the reef's crab and its cuttlefish fins (`cuttle-gait.js`), the
sand turtle of cymatics, the jellies (`medusa-stroke.js`, the hundreds of small
ones in `medusa-small.js`), and the rays and
turtles of the manta scene (`pelagic-stroke.js`).

| network | paints | asked for | recorded | size |
|---|---|---|---|---|
| `models/gait/crab` | one side over a stride: tips and knees of four legs, ground covered | leading or trailing side, pace | 46 side strides of 3 crabs (shore crabs by their look), seen from above | 56 KB |
| `models/gait/jelly` | one half of the bell's outline over a stroke, the climb, the seconds | nothing | 6 strokes of 5 moon jellies (12 halves) | 61 KB |
| `models/gait/turtle` | front flippers above level, thrust, over a stroke | seconds a stroke (0.31 to 0.45) | 52 strokes of 2 hatchlings | 43 KB |
| `models/gait/cuttle` | the reach of one fin at 15 stations over a beat, the seconds | nothing | 9 beats (some overlap in time) of the two fins of 1 cuttlefish | 49 KB |
| `models/gait/ray` | how high one wing's tip stands over a beat, the seconds | nothing | 7 beats (some overlap in time) of the two wings of 1 manta | 19 KB |

| `models/gait/blubber` | one half of the bell's outline over a stroke, the way it makes beyond a steady glide, its length | nothing | 20 half strokes in 3 films of blue blubber jellies | 62 KB |
| `models/gait/bout` | 3.2 s of a swim: pace against its own mean, turning, the mean pace | width of the bell (1 to 36 mm) | 830 windows, mirrored ones included, of 22 box jellies | 89 KB |

The sets are very small. Treat these as individuals in the manner of the
recordings, not as a model of the species.

## In a scene

```js
const crab = w.gaits.crab({ half: 0.4 }); // half the carapace's width, scene units
// each frame, after the crab has its final position (w.gaits.travel):
crab.go(signedSpeed); // + toward the crab's own right
crab.advance(distanceThisFrame);
for (const { side, pair, tip, knee, down } of crab.pose()) {
  // tip.out, tip.ahead, tip.up, knee.out, knee.ahead: from the middle of the
  // body, out on that leg's side and ahead toward the claws
}

const jelly = w.gaits.jelly({ radius: 1.2 });
jelly.advance(dt);
const outline = jelly.profile(); // 12 (out, down) pairs, top of the bell to margin
const climbed = jelly.rise(); // along the bell's axis, since the start

const turtle = w.gaits.turtle({ beat: 0.38 });
turtle.advance(dt, tempo); // tempo below 1 for a larger animal
const { elevation, thrust, surge } = turtle.pose(); // surge multiplies swim speed

const fin = w.gaits.cuttle({ towardTail: true }); // one side
fin.advance(dt);
fin.reach(s); // s: tail end 0 to neck 1; fin.flap(s) for the wave alone
```

For shaders, `jelly.table()` and `fin.table()` give `{ data, width, height }` for
a `THREE.DataTexture` of floats (two a texel for the jelly, one for the fin), a
row per phase.

A crab's phase runs on distance: a foot that is down stays where it is, going
either way. The others swim, and their beat runs on time.

## What the reader adds

None of this is in the recordings, and it is not the network's:

- Crab: feet are held exactly still while down, which changes the recorded tip
  paths by 0.08 half widths (root mean square; the paths themselves move 0.16).
  The two sides are set half a stride apart (the recording shows no steady lag:
  0.34 of a stride over 8 strides, agreement 0.14). The films look straight down,
  so how high a foot lifts is a sine of the reader's own.
- Jelly: the climb per stroke and the length of a stroke are kept within what was
  filmed. The scene fairs the twelve points of each painted outline twice
  (`medusa-stroke.js`): drawn large, one point standing out read as a knob on the
  bell (sharpest corner 57 degrees before, 20 after).
- Small jellies (`medusa-small.js`): an individual is one painted stroke (blue
  blubber) and one painted swim (box jelly); the two were never one animal. The
  swim says how hard each of 16 strokes is and how the way turns, the stroke says
  when in the beat the way is made, and nothing else moves a bell that swims free, but for
  a large bell in its way, round which they are spread.
  Written by hand: a recorded 0.4 s of swim stands for one stroke, a stroke lasts
  1.4 to 3.1 s of the scene (the lamps 2.6 to 3.6), and its way is 1.2 times the
  recorded one; where the pace stays under 0.4 of the usual the bell hangs open
  and sinks 0.3 half widths a stroke; the slow part of the turning is taken out;
  the slant and the round it climbs round the scene are the scene's, only how far
  along it is comes from the strokes. A stroke that shuts twice is painted again.
  In a picture (flower, great bell, chandelier, dragon) a bell keeps its seat. It
  is thrown up from it by the recorded surge, drawn as 1.05 half widths from
  lowest to highest (0.4 of that for the eighteen lamps, twice that in the chains
  of the chandelier, 1.3 times in its stem and basket), sinks back while it fills,
  and shuts 1.3 times as far as painted, to be seen at that size. By hand too: the
  common beat of 3.3 s, that of the great bell, its hurry (the throw goes by half as
  fast again, the end of the sinking half as fast), and how far each bell is behind
  its neighbour, so that the strokes run through every string and arm as a slow
  wave; and the lean toward the way the picture turns.
- Turtle: the speed within a stroke is the recorded thrust summed against a drag
  that holds the mean; how strong the surge is (0.3) is our choice.
- Cuttlefish: a painted beat that runs the wrong way is played backwards. The
  film measures how far the fin reaches as seen from above; flapping a ribbon up
  and down by that wave is a stand-in.
- Manta: only the tip's height, as a share of its reach, is painted. The scene
  keeps its own reach and pace, and runs the beat out along the wing by the lead
  measured in the same marks (the middle 2 frames of 10 ahead of the tip,
  correlation 0.88). The body rising as the wings go down is ours.
- Turtles in the manta scene: the hatchlings' shape of stroke at the pace of an
  animal a hundred times their size; the twist is taken from how fast the flipper
  moves, and the body's lift on the downstroke is ours.

## Not recorded, so not here

- Turtle: how the flippers sweep fore and aft, their twist, and the hind
  flippers. The records give only the up and down angle and the thrust.
- Cuttlefish: the jet and the posture of the arms. No open recording of either
  was found that could be measured.
- Manta: nothing fore and aft, no twist. The marks are by eye on a 640 pixel
  film with a turning camera.
- Lion's mane, sea nettle and other jellies, green or loggerhead adults, other
  crabs: the nearest recorded animal above stands in.

## Results on animals left out

Each animal in turn is left out, the network and the three others are fitted to
the rest, and all are compared on the one left out. The score is an energy score
in each quantity's own spread (lower is better); it rewards both closeness and
the right variety. "Travel" is how far off the size of the movement is.
"Equation" is a mean and one sine a cycle for every quantity.

| | network | conditional Gaussian | equation | replay | travel: network / Gaussian |
|---|---|---|---|---|---|
| crab, 3 crabs | 0.935 | 0.827 | 1.101 | 0.971 | 25 % / 16 % |
| jelly, 5 jellies | 0.627 | 0.639 | 0.875 | 0.660 | 15 % / 21 % |
| blue blubber, 3 films | 0.772 | 0.758 | 0.990 | 0.760 | 24 % / 26 % |
| box jellies' swims, 22 in 6 lots | 0.668 | 0.641 | 0.980 | 0.817 | 35 % / 46 % |
| turtle, 2 hatchlings | 0.513 | 0.441 | 0.968 | 0.555 | 29 % / 26 % |
| cuttlefish, 2 fins of 1 | 0.958 | 0.928 | 1.213 | 0.994 | 24 % / 54 % |
| manta, 2 wings of 1 | 1.439 | 1.474 | 1.671 | 1.405 | 5 % / 5 % |

The network beats the equation everywhere, and replay everywhere but the manta and
the blubber (by 1.5 %). The manta's two "animals" are the two wings of one, so its
row says little about another manta, and the score of the wing with more beats is
large for every method because the other wing's beats are all nearly alike. It
loses to the conditional Gaussian for the crab (13 %), the turtle (16 %) and, by a
little, the cuttlefish, the blubber (2 %) and the swims (4 %); the jelly's lead is
within the noise of 12 halves. It also draws less variety than the Gaussian (0.69
and 0.47 of the recorded spread for crab and turtle; 0.58 for the swims). The
swims needed a flatter weighing of the patterns (`power` 0.6) or a smaller pack:
before, they lost to the Gaussian by half on the first lot left out. Tried against
this: moving each animal's build and stance out of the painted numbers (every
method's score fell), dropping cues that only one cycle shares, smoothing tracker
jitter, smaller and larger networks and critics, pack, residual and steps, and the
newer recipe (no different with its extra term off). The settings kept were picked
by these same held-out scores, so the network's numbers lean kind.
More animals are what would help.

## Data

- Crab: movie S6 of the supplement of "Stealth and deception: adaptive motion
  camouflage in hunting broadclub cuttlefish" (Science Advances 2025,
  https://doi.org/10.1126/sciadv.adr3686), CC BY 4.0. 25 frames a second.
- Moon jelly: Gemmell, Du Clos, Colin, Sutherland and Costello, Dryad,
  https://doi.org/10.5061/dryad.djh9w0vzf, CC0. Filmed at 1000 frames a second.
- Blue blubber: Neil and Askew, "Jet-paddling jellies: swimming performance in the
  Rhizostomeae jellyfish Catostylus mosaicus - videos", University of Leeds 2018,
  https://doi.org/10.5518/460, CC BY 4.0. Three films at 500 frames a second. The
  record does not say whether they show three animals.
- Box jellies: Bordehore, Manchado-Perez and Fonfria, 27 Carybdea marsupialis,
  https://doi.org/10.5281/zenodo.11203207, CC BY 4.0. Places at 6 to 12 a second,
  too few to see single strokes: they give spurts, rests, turns and pace only.
- Turtle: Booth, Biology Open 2014, https://doi.org/10.1242/bio.20149480,
  CC BY 3.0: the printed traces of flipper angle and tether thrust in figures 3
  and 4 (one of them at low resolution, about 11 pixels a stroke).
- Cuttlefish: "Giant cuttlefish (Sepia apama).webm" by southoz, Wikimedia
  Commons, CC BY 2.0.
- Manta: "Manta ray Bali.ogv" by NiTeChiLLeR, Wikimedia Commons, CC BY 3.0
  (https://commons.wikimedia.org/wiki/File:Manta_ray_Bali.ogv). The marks are in
  `training/gait/sea/raymarks.py`. At about ten marks a beat, what
  turns faster than three times a beat is taken out before fitting.

The notice that ships is in `notices/gaits.txt`.

## Training

The trackers, in `training/gait/sea`, leave their tables in one folder:

```sh
python -I jelly.py Aurelia_data_Proc_B.zip WORK/jelly_raw.npz
python -I crabtips.py FRAMES WORK/crab_a.npz a   # also c and d
python -I cuttlefin.py FRAMES WORK/cuttle_raw.npz
python -I blubber.py FILM.npy 1 WORK/blubber_1.npz   # grey frames of a film; also 2 and 3
python -I boxswim.py "Swimming kinematic parameters - data.xlsx" WORK/boxswim_raw.npz
pdfimages -png paper.pdf i   # i-002.png, i-003.png as WORK/turtle_fig3.png, turtle_fig4.png
python -I cycles.py WORK
PYTHONPATH=path/to/particlegan python -B fit.py crab WORK OUT   # jelly, blubber, bout, turtle, cuttle, ray
```

`fit.py` reuses `training/gait/fit.py` (ParticleGAN, the commit is in each record; `unified_v20` with
`t1c_weight` 0, weighing 12 principal patterns) and writes `OUT/<name>.pgn` and
`.json`, with the held-out report in the record. Test: `node --test
tests/sea.test.mjs tests/small-bells.test.mjs`.

## The walk of an octopus

In the octopus scene it carries a pot across the sand on its arms. Three networks
paint that walk. `w.gaits.octopus()` reads them and `src/radio/octopus-walk.js`
lays the steps out over the ground the pot covers.

| network | paints | asked for | recorded | size |
|---|---|---|---|---|
| `octopus` | four places along the arm from the body to its foot (ahead, up) over 0.16 of a step, in arm lengths | the part of the step, which pair of arms | 366 pieces of 12 clips of 2 animals | 81 KB |
| `octotip` | how far the free end turns at the foot and a quarter of an arm further out, over 0.08 of a step | the same | 208 pieces of 9 clips of 2 animals | 13 KB |
| `octoround` | the part of its step each of eight arms is in, 48 times 2.25 s apart | nothing | 12 minutes of 1 animal: 464 windows, most of them overlapping, half of them mirrored | 68 KB |

Recorded by a submersible on Davidson Seamount, *Muusoctopus robustus* crawling:
"In situ light-field imaging of octopus locomotion reveals simplified control",
Nature 2025 (https://doi.org/10.1038/s41586-025-09379-z), CC BY 4.0. The arms are
the authors' tracked points (https://doi.org/10.5281/zenodo.10795493, CC BY 4.0,
`gait/octopus/clips.py`). The order of the arms was read back from the paper's
figure 3b (`timing.py`); the share of the time each arm is down and the length of
its step agree with the numbers in the text.

What is thin about it:

- No open recording of an octopus carrying a load was found. This is the plain
  crawl of a deep-sea octopus. The load is in what the reader does with it.
- The table has no usable depth. "Up" is up in the picture, and a bend is a bend
  in the picture.
- Clips cover parts of a step (0 lets go, 0.35 touches down, 1 lets go again).
  These moments are the middle of a recorded piece, by pair of arms:

| pair | body to foot | past the foot |
|---|---|---|
| front | 0.68 to 0.24 | 0.62 to 0.84, 0.98 to 0.08 |
| second | 0.44 to 0.26 | 0.64 to 0.30 |
| third | 0.42 to 0.12 | 0.44 to 0.08 |
| hind | 0.70 to 0.98 | 0.82 to 0.02 |

- An earlier version of `octopus` also painted two places past the foot. In many
  clips they were hardly ever tracked, and `walk.py` made them up from the other
  clips by low rank and trained on them as if seen. The arms of the front, second
  and hind pairs then folded back on themselves at the foot, by 80 to 160 degrees
  where most recordings of them have less than 45. The comparison did not show it, because it
  was made over tracked places only. Nothing is filled in any more, and the free
  end has its own network.
- A third animal's clips were too short to use.

What the reader adds:

- The networks are asked only for moments that were recorded (`recorded` in both
  records). At other moments the arm from body to foot is that of the nearest pair
  which was seen then: the hind pair swings like the third. The bends of the free
  end go evenly from the last recorded one to the next; so past the foot every
  touchdown is such a bridge, for all four pairs.
- A step took 40 to 60 seconds and takes three to four here. The painted step is
  eased.
- A foot that is down does not move at all. The painted arm is bent to join the
  clay to the foot, and what the arm has to spare bows out sideways.
- The free end is laid piece by piece from the painted bends, each piece a little
  later in the step than the one before, so that a let-go runs out along it and the
  tip comes last. It cannot turn more than about 50 degrees from piece to piece.
  Sand stops it and turns it aside; pots turn it along their clay. Which way it
  points round the pot, its drag behind a moving foot, and all of it beyond the
  second painted bend are ours.
- An arm that takes no step in the painted round is held out in front, as was seen.
  The slow bends that run down it are ours. It comes down before the pot does.
- The share of the ground covered in a swing (0.95 to 1.3 units), the longest and
  the shortest stand, at most four arms in the air, all arms standing at both ends,
  and the two middle arms of a side kept apart: neither swings through the other,
  and the back one lands behind the front one. Of 24 painted rounds the one with
  the best support is walked.
- The pot sinks and rises, and speeds up and slows down, by the painted height and
  pace of the body over the feet that stand; how strongly is ours. Its lean toward
  the side with fewer feet is ours.

Left out in turn, energy score (lower is better). For the round the "equation" is
a steady wave, neighbours half a step apart, as the scene had it.

| left out | network | conditional Gaussian | equation | replay |
|---|---|---|---|---|
| arm: animal O14 | 0.610 | 0.994 | 1.147 | 0.870 |
| arm: animal O15 | 0.929 | 1.027 | 1.186 | 0.974 |
| arm: a third of the clips of O15 | 0.416 | 0.608 | 0.827 | 0.414 |
| arm: another third | 0.498 | 0.506 | 0.796 | 0.526 |
| arm: the last third | 0.937 | 1.324 | 1.488 | 1.080 |
| **arm: mean** | 0.678 | 0.892 | 1.089 | 0.773 |
| tip: animal O14 | 1.338 | 1.326 | 1.284 | 0.410 |
| tip: a third of the clips of O15 | 1.754 | 2.127 | 2.281 | 1.648 |
| tip: another third | 1.161 | 0.861 | 1.153 | 0.882 |
| tip: the last third | 1.191 | 0.843 | 1.094 | 1.007 |
| **tip: mean of clips** | 1.361 | 1.289 | 1.453 | 0.987 |
| tip: tenths 0 and 5 of the step, all clips | 0.496 | 0.596 | 0.815 | 0.551 |
| tip: tenths 1 and 6 | 0.589 | 0.698 | 0.771 | 0.643 |
| tip: tenths 2 and 7 | 0.703 | 0.659 | 0.754 | 0.632 |
| round: 144 to 333 s | 0.711 | 0.704 | 0.807 | 0.708 |
| round: 333 to 523 s | 0.710 | 0.709 | 0.810 | 0.703 |
| round: 523 to 712 s | 0.720 | 0.726 | 0.813 | 0.730 |

The arm network beats the equation in every row and has the best mean; replay is a
hair better in one row. The tip network is the weak
one: asked for a clip it never saw it loses to replay in all four rows and to the
Gaussian in three. Nine clips are too few to say how another arm holds its end, and
smaller networks, wider neighbourhoods and shorter training did not cure it. (With
animal O15 left out one clip would remain, so that row is missing.) Asked for a
moment it did not see in clips it knows, which is how the scene uses it, it is best
in two rows of three.
The round is level with the Gaussian and with replay: five or six windows that do
not overlap are too few to do better. The arms are drawn with too little variety:
at a given part of the step the arm spreads 0.15 and the tip 0.19 of what the
recordings spread over the whole step.

```
python -I training/gait/octopus/timing.py PAGE_4.png WORK
python -B training/gait/octopus/walk.py arm TRACKS WORK OUT
python -B training/gait/octopus/walk.py tip TRACKS WORK OUT
python -B training/gait/octopus/walk.py round TRACKS WORK OUT
```

# Wing beats

Birds and insects in the scenes flap by equations. This is a network fitted to
recorded wing beats to replace them, and the reader for it. Where butterflies
fly comes from a network of its own, described [at the end](#the-flight-of-butterflies).

| model | what one run paints |
| --- | --- |
| `models/gait/wings` | one whole beat in 32 steps: where the wing points, how its chord is turned, wrist fold, body rise, surge and pitch, beat rate, share spent in the downstroke |
| `models/flight/trick-flight-swift` | 10 s of a common swift: path, bank and when it flaps |
| `models/flight/trick-flight-insect` | 3 s of a fly: path |

The two path networks are the ones on `real/flight`, copied unchanged
(`training/sources.md` there has their training and held-out numbers).

## Using it

```js
const wings = new Wingbeats(bytes, record);   // src/radio/wingbeat.js
const bird = wings.flier({ kind: 'dove', seed: 7, wing: 0.8 }); // wing length, scene units
bird.fly(forward, up);                        // its velocity
bird.advance(dt, { glide });
const pose = bird.pose();                     // span, chord, stroke, sweep, twist, fold, wrist,
                                              // rise, surge, pitch, down, gliding, phase
const { span, chord, normal } = wingAxes(pose, 1); // three.js axes, 1 right wing, -1 left
```

Kinds: `dove`, `songbird`, `hummingbird`, `hawkmoth`, `silkmoth`, `butterfly`.

- `wing` sizes `rise` and `surge`. `meters` is the wing length the creature
  stands for and sets the beat rate (default: the recorded animal's).
- A screen at 60 frames a second cannot show a hummingbird's 42 beats, so the
  rate is capped at `most` (9). Songbirds, hummingbirds and insects are slowed
  by that cap unless it is raised.
- `glide` eases over 0.3 s into the most spread moment of that individual's own
  downstroke and holds it. No glide was recorded.
- `wrist` is the bend of an arm (0.4 of the wing) and hand that together reach
  `fold`. The split into arm and hand is ours.
- `wings.table(kind, count)` gives texels for a flock and `WINGBEAT_GLSL` reads
  them in a shader.

Where to fly:

```js
const air = new Flights(swiftBytes, swiftRecord);
const route = air.route({ seed: 7 });
route.turn = 1.5;              // radians, asked of the stretches to come
route.advance(dt);
const { x, y, z, heading, climb, speed, bank, flap } = route.pose(); // metres, z up
```

A swift's `flap` (0..1) is its recorded flapping and gliding; pass
`glide: flap < 0.4` to the bird. A route is not held anywhere: height and place
wander, and a scene has to bound them. `turn` steers only as well as the
network follows it (held-out correlation 0.44 for swifts; for flies 0.04, not
at all).

## Data

Every record is CC0 1.0, read at the source. 50 MB in all.

| kind | record | what | beats, animals |
| --- | --- | --- | --- |
| dove | [8377740](https://zenodo.org/records/8377740), Deetjen, Lentink and others | ring doves in level flight after take-off, 1000 frames a second | 20, 4 |
| songbird | [4934033](https://zenodo.org/records/4934033), Tomotani and Muijres | pied flycatchers climbing away from a release, some molting | 176, 41 |
| hummingbird | [4975036](https://zenodo.org/records/4975036), Read and others | Anna's hummingbirds hovering and turning | 451, 6 |
| hawkmoth, silkmoth | [5597913](https://zenodo.org/records/5597913), Aiello and others | ten species in a wind tunnel, the authors' Fourier fit of each stroke | 26, 13 and 16, 10 |
| butterfly | [5154363](https://zenodo.org/records/5154363), Lin and others | the published mean beat of *Tirumala septentrionis* | 1 |

Only the 20 `Kinematics.mat` files of the 19 GB dove archive were fetched, by
range requests. The downloads are not in the repository.

No open wing angles were found for pigeons, starlings or any large bird.
Harris hawk records were either without a licence or embargoed, so they were
not used; Muybridge's plates were not marked.

## Preparation

`training/wings/data.py DOWNLOADS beats.npz`, with one folder per record number.

- Frame: x along the flight path (the body's heading when hovering), y out
  along the wing, z up from the path. A climbing bird's stroke is read against
  its path, not the ground.
- A beat starts with the wing at the top (for hummingbirds, at the back) of its
  stroke.
- `fold` is shoulder to wingtip over its own 95th percentile. Insects and the
  butterfly have none.
- The flycatchers' wing chord was not tracked. Their `chord` is the doves' mean
  chord laid across their own wing: **borrowed, not recorded**, and left out of
  every score.
- The flycatchers' tracked points put the wingtip 0.19 m from the shoulder, but
  the species spans 211 mm (Yu and others 2024, doi:10.1242/jeb.247606). The
  points are used only as shares of their own reach, and 0.105 m is taken as the
  wing. The cause of the discrepancy was not found.
- One flycatcher beat with a downstroke share outside 0.2 to 0.8 and 43 with
  gaps were dropped.

## Training

On the training machine, CPU only, one thread a run, about a quarter of an hour:

```sh
PYTHONPATH=particlegan python -B training/wings/beat.py beats-dir models/gait --split 0
```

ParticleGAN 0.19.0, `unified_v20` with `t1c_weight` 0, 24 patterns, power 0.5,
width 128, z 16, 1024 particles, packs of 4, 12000 steps: the machinery of
`training/gait/fit.py`. The network is asked for the kind alone.

The flight was tried as a cue too (advance and climb per beat). On validation
animals those runs scored 0.43 to 0.60 against 0.355 to 0.376 for the kind
alone, over a dozen or more settings each: with so few animals the cue says who
is flying, not how. Settings for the kind alone barely mattered; the defaults
scored best on validation and are shipped (split 0, seed 0). Every run also
printed its held-out numbers and some were seen while choosing; the choices
were made on validation.

## Held out

Animals never trained on, averaged over kinds (the butterfly is left out: there
is one). The score is an energy distance over all channels, lower is better.

| | network | conditional Gaussian | replay | equation |
| --- | --- | --- | --- | --- |
| split 0 | 0.411 | 0.408 | 0.413 | 0.647 |
| split 1 | 0.464 | 0.445 | 0.474 | 0.676 |
| split 2 | 0.382 | 0.362 | 0.358 | 0.575 |

**The network does not beat the Gaussian or replay.** It is 0.003 to 0.02 behind
the Gaussian on all three splits and level with replay. It does beat the
equation (one sine per channel), mostly because the equation makes every
individual the same: the errors of the mean beat are close for all four.

Split 0 by kind, mean painted beat against held-out beats:

| kind | wing direction | twist | fold | body rise (of wing) | downstroke share (of beat) | rate |
| --- | --- | --- | --- | --- | --- | --- |
| dove | 9 deg | 9 deg | 4.6 % | 1.7 % | 1.7 % | 4 % |
| songbird | 41 deg | borrowed | 9.3 % | 0.9 % | 3.9 % | 7 % |
| hummingbird | 15 deg | 11 deg | 3.7 % | 0.3 % | 1.6 % | 4 % |
| hawkmoth | 19 deg | 12 deg | none | 2.2 % | 1.4 % | 12 % |
| silkmoth | 23 deg | 12 deg | none | 5.5 % | 4.1 % | 60 % |

The held-out flycatchers of split 0 are far from every method (replay 39 deg,
against 26 deg on its validation birds): escape climbs differ a lot from bird
to bird. Silkmoth rates cannot be guessed across species.

The butterfly is one curve, so what the network paints for it is that curve
remembered (1 deg). Trained without it and asked for a silkmoth, the network is
51 deg from it: nothing here knows butterflies beyond that one mean beat.

## What is weak

- Large birds (crows, owls, cranes, swans) have no recording. Their beat is a
  dove's or songbird's shape at a rate scaled by wing length^-1.04, a fit over
  three small birds: an extrapolation.
- **Beat rate does not follow climb in these recordings** (correlation within a
  kind -0.3 to -0.1). `fly` beats up to 20 % faster going up anyway. That is a
  rule of ours, not measured.
- Doves are four birds with about five beats each; hummingbirds only hover and
  turn; moths flew in a wind tunnel; the flycatchers are fleeing steeply.
- Insects and the butterfly are forewing only, rigid, with no hindwing.
- The fly paths are flies, not butterflies or moths. Butterflies have their own
  (below).
- The shader reader compiles (`glslangValidator`) but has not been drawn.

`node training/wings/strip.mjs` with `training/wings/strip.py` draws the
recorded beats over the painted ones.

## Where the wing beats are used

`src/radio/fliers.js` and `fliers-gl.js` carry them into scenes: the sand
butterfly (cymatics), the raven (eclipse), the doves (prism), the flower birds
(garden), the great owl (metropolis), the lighthouse butterfly (murmuration),
the flocks (solstice), the gulls (comb), the glass birds (umbra), the cardinal
and the holiday butterflies. No raven, owl, crow or gull was recorded: they use
the dove's or the small bird's beat, slowed. Stroke sizes are scaled to each
drawing.

## The flight of butterflies

`models/gait/flutter` (300 KB), read by `src/radio/flutter.js`, paints six wing
beats of a free butterfly at a time: 96 steps, eight to a half stroke, so that a
step is also a phase of the wings. A step holds the velocity ahead, to the left
and up in m/s, the length of the half stroke and whether it glides. It is asked
for a speed, a change of heading, a climb and the share of the time it glides.

```js
const air = flutter(w), book = yield* air.book(160);       // in the constructor
const fly = air.flight({ book, landing: air.landing, seed, at, wing: 0.2, danger });
fly.goal = [x, y, z];
fly.sit([x, y, z], yaw);   // come down there; fly.leave(goal) takes off
fly.advance(dt);           // p, velocity, yaw, pitch, bank, phase, gliding, open, sat
```

### Data

[Zenodo 5715377](https://zenodo.org/records/5715377), CC0 1.0: Le Roy, Amadori,
Charberet, Windt, Muijres, Llaurens and Debat, "Adaptive evolution of flight in
Morpho butterflies". 241 free flights of 82 butterflies of eleven species in
three dimensions at 120 or 240 frames a second, with the tops and bottoms of the
wing beat marked and the glides told apart. `training/wings/tracks.py` reads the
files, smooths over 7 ms and cuts 957 windows of six beats from 78 animals, each
turned to the way it sets off. Mirrored, and for training only, with four copies
flown a little faster or slower and turning a little more or less.

What the recordings show, and the paths here now do: a butterfly is thrown up
late in the downstroke, from hardly rising to more than 1 m/s in less than a tenth
of a second, coasts on through the upstroke, and has spent it by the next top.

### Held out

54 animals to train on, 10 to choose by, 14 never seen. Energy distance over all
channels, lower is better:

| | network | conditional Gaussian | replay | equation |
| --- | --- | --- | --- | --- |
| split 0 (shipped) | 0.477 | 0.487 | 0.499 | 0.714 |
| split 1 | 0.474 | 0.473 | 0.480 | 0.744 |
| split 2 | 0.538 | 0.543 | 0.538 | 0.883 |

The network is a little ahead of the Gaussian on two splits and level on the
third, and level with or ahead of replay. It follows a wanted change of heading
better than the Gaussian (correlation 0.95, 0.82, 0.75 against 0.81, 0.46, 0.65).
**Its paths are smoother than recorded ones**, because 40 patterns keep 92 % of
the variance, and the rise and fall of a beat is 1.58 m/s where these animals
have 1.92 (split 0). Without the varied copies it lost to the Gaussian on
validation. The held-out animals of split 0 had been read once before, for an
earlier draft that lost there too; everything was then chosen on the ten
validation animals.

### What is not recorded

- No recording of a butterfly coming down on a flower or shutting its wings was
  found under a free licence. The last way to the seat is that of filmed
  honeybees (`models/gait/homing`) with the painted beats fading on it. How long
  it sits, how the wings shut and spread, the crouch before it goes and the nod of
  the flower are ours.
- The bank is the lean that the painted path needs to be flown, not a recording.
- The wing beat is the mean one of *Tirumala*, the way that of *Morpho*.
- Nothing bends a path: of 160 painted stretches, and their mirror images, a
  flier takes the one that suits its goal best. A steady drift of at most 0.2 m/s
  and an ease of 0.3 s from one stretch to the next are added.
- Where each one is sent, how large it is, how many there are, who may land and on
  which flower are ours. A term for how much of the wings the camera sees on each
  stretch was tried in the choice and left out: it gained at most 2 %, because the
  way a butterfly is already going decides that.
- The scenes fly them at 0.62 of the recorded pace, or a beat could not be seen. In
  March they are drawn large, and go 0.55 (near) or 0.4 (far) as many wing lengths
  as a real one, or they would turn all the time to stay in the picture.

```
python -I training/wings/tracks.py DOWNLOAD DATA/flutter.npz
PYTHONPATH=particlegan python -B training/wings/flutter.py DATA models/gait --split 0 \
  --near 96 --critic 128 --patterns 40 --residual 0 --steps 3000
```

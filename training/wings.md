# Wing beats

Birds and insects in the scenes flap by equations. This is a network fitted to
recorded wing beats to replace them, and the reader for it. No scene uses it
yet.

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
- The fly paths are flies, not butterflies or moths.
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

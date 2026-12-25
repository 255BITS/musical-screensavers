# Gaits from recorded animals

Two small conditional ParticleGANs and one reader, `src/radio/locomotion.js`,
for strides; two more, further down, for [leaps](#leaps) (`src/radio/leap.js`)
and the [steps of people](#steps-of-people) (`src/radio/dancer.js`).
Used by epicycle (trot), metropolis (trot, eel beat), harmonograph (trot, fish
beat), agate, domino (the cat's gallop and leap), railway's steam animals and the
fir deer of illumination. Where an animal is not a horse, a horse's stride stands
in for it; the marbling scene's elephant has a [walk of its own](#an-elephants-walk).
The bloom scene's peacock walks on the hind legs of the recorded horse walk.

## In a scene

Every world has `w.gaits` (`src/radio/gaits.js`). Every pair of `models/gait/<name>.pgn|bin`
and `.json` (with the `sha256` of the weights) is built into the player under
`<name>`; a new network needs no loader change.

```js
const horse = w.gaits.walker({ seed: 7, withers: 2.1, gait: 'walk' });
const trail = w.gaits.travel({ size: 2.1 }); // withers or body length
// each frame, after the creature has its final position:
trail.move(body.position, dt);
body.rotation.y = trail.heading; // the model's +x goes forward
horse.advance(trail.distance);
const { legs, rise, pitch, bend } = horse.pose();
// horse.go(...w.gaits.gaitFor(trail.speed, 2.1)) to change gait with speed
```

| network | files | asked for | paints | size |
|---|---|---|---|---|
| horses, cats, camels, deer, a dog | `models/gait/gait.pgn`, `.json` | gait, animal, speed `v/sqrt(g*withers)` | one stride: hoof paths, cannon and hoof angles, trunk rise and pitch, footfall, stride length, and for the other animals the head | 276 KB |
| fishes | `models/gait/swim.pgn`, `.json` | swimming mode, speed in body lengths/s | one tail beat of the midline, and its length | 65 KB |

## Using the readers alone

```js
import { Locomotion, froude } from './radio/locomotion.js';
const horses = new Locomotion(pgnBytes, recordJson);
const horse = horses.walker({ seed: 7, withers: 2.1 }); // withers height in scene units
horse.go('trot'); // or horse.go(horses.gaitAt(u), u), u = froude(metersPerSecond, 1.5)
horse.advance(distanceCoveredThisFrame); // scene units, never time or music
const { legs, front, rear, rise, pitch, bend } = horse.pose();
// legs: LH LF RH RF, each { x, y, down, cannon, hoof, pastern, fetlock: [x, y], knee: [x, y] }
```

Lengths are in withers heights, angles in radians from straight down, forward
positive. x is along travel, measured from where that hoof stands halfway
through its stance (put it under the shoulder or hip). y is up from the ground.
`knee` is the knee (fore) or hock (hind). The joints above it were not measured:
`twoBone(root, knee, a, b, side)` places them for bone lengths the rig chooses.
In a gallop the hoof lands about 0.6 withers heights ahead of its mid stance, so
a rig with a fixed hip needs long upper bones.

A planted hoof goes back exactly as far as the creature went on (the reader pins
it), `advance` ignores anything not positive, and a change of gait is taken over
one stride. Fish: `new Swimmers(bytes, record).swimmer({ mode, seed, length })`,
`advance(distance)`, then `y(s)` for s from head (0) to tail tip (1), in body
lengths.

## Other animals

The same network also paints cats, a hound, deer and camels, from Muybridge's
plates. **These strides are remembered, not generalised**: one plate each (two
for the camel's walk), one animal each, one speed each. A seed changes nothing
but which camel is walked like.

```js
const cat = horses.walker({ animal: 'cat', gait: 'walk', withers: 0.5, seed: 3 });
cat.advance(distanceCoveredThisFrame);
const { legs, front, rear, pitch, bend, head } = cat.pose(); // head: [ahead, above] the withers
horses.gaitsOf('fox'); // ['walk', 'trot', 'gallop']
```

| animal and gait | plate | frames | stride, withers | withers, m (assumed) | stride, s (assumed) |
|---|---|---|---|---|---|
| camel walk | [736](https://wellcomecollection.org/works/e8396pf9) | 16 | 2.03 | 1.9 | 2.2 |
| camel walk | [737](https://wellcomecollection.org/works/hzn6s3f4) | 16 | 1.56 | 1.9 | 2.2 |
| cat walk | [717](https://wellcomecollection.org/works/an4bpesp) | 7 | 2.53 | 0.25 | 0.9 |
| cat trot | [718](https://wellcomecollection.org/works/ku7faefm) | 9 | 2.96 | 0.25 | 0.42 |
| cat gallop | [719](https://wellcomecollection.org/works/m8hngk5j) | 9 | 3.70 | 0.25 | 0.36 |
| deer trot (an elk) | [692](https://wellcomecollection.org/works/thtms2d8) | 20 | 1.83 | 1.45 | 1.4 |
| deer gallop | [683](https://wellcomecollection.org/works/x2d3rmxc) | 16 | 2.71 | 0.9 | 0.45 |
| dog gallop (a racing hound) | [709](https://wellcomecollection.org/works/kskuxjd5) | 12 | 7.40 | 0.68 | 0.36 |

All are marked Public Domain Mark at Wellcome. Where there is no plate, another
stride stands in (`standins` in `gait.json`), with the asking animal's bone
lengths where it has any:

| asked for | painted from |
|---|---|
| fox walk, trot, gallop | the cat's (no fox plate; the hound's gallop, `animal: 'dog'`, is the canine one but covers 7 withers a stride) |
| dog walk, trot | the cat's |
| deer (stag) walk | the horse's walk; the head is held where the deer's trot carries it on average |
| cat, deer, dog gallop, "run" | their own |
| camel trot, gallop | none; `walker` throws |

No trot of a dog was among the plates looked at (707 to 710 are gallops), and no
walk of a deer: 692, titled a moose walking, shows an elk whose diagonal legs
move together, so it is used as a trot.

Preparation (`gait/fetch.py`, `animal_frames.py`, `animal_marks.py`,
`animals.py`): head, withers, middle of the back, croup, ground, and hock or
wrist, paw and toe of every leg, marked by eye on each frame and drawn back on
the frames to check. Where the backdrop allows, how far the animal had come is
read from its lines or numbered squares (692, 709, 717, 718, 719). A smooth
closed curve goes through the frames. Then, to be said plainly:

- In walk and trot left and right are taken to move alike, half a stride apart.
  Plates hold about one stride, some less.
- A planted paw is put on a line that goes back at the speed of the body, and
  the swing is carried to meet it. Before that, the stance speeds of single legs
  were 0.78 to 1.3 of the body's (deer, hound), 1.2 (cat walk) and 0.82 to 1.04
  (cat gallop).
- The cat of 719 does not gallop steadily; its frames are taken as evenly timed.
- Times of strides and heights of withers are not on record. Only the speed in
  meters depends on them.
- Which of two overlapping legs is the near one is a reading, chosen so that
  each leg moves on without a jump.

How well each is remembered (closest of 24 draws): paws within 2.2 cm for the
camels (1.9 m), under 1 cm for the others, nothing running backward. A mean of
draws is no measure for the camel walk, which is two strides under one cue.

## An elephant's walk

`models/gait/amble` is a network of its own (175 KB), so that `gait` stays as it
was. It was fitted as the others are (`fit.py`: the horses and five elephants,
`unified_v20`, `t1c_weight` 0, hidden 96, 24 patterns and 8 more, 11000 steps, an
elephant counting as much as a horse gait) by `gait/elephant.py`, from one stride
each of five elephants, their joints marked by eye on single frames:

| stride | from | length H | lands LF, RH, RF | feet down % | seconds |
|---|---|---|---|---|---|
| 733 | Muybridge, plate 733, 16 frames | 1.22 | 0.19 0.50 0.69 | 58, 61 | 2.1 assumed |
| 732 | Muybridge, plate 732, 16 frames | 1.02 | 0.17 0.50 0.67 | 66, 68 | 2.1 assumed |
| cow | film, Asian cow, 14 frames in 3.4 s | 0.97 | 0.19 0.50 0.69 | 73, 73 | 2.7 |
| calf | the same film, her calf, 7 frames in 1 s | 1.12 | 0.16 0.50 0.66 | 62, 71 | 1.6 |
| shore | film, African elephant slowing to a stand, 16 frames in 4.8 s | 0.75 | 0.12 0.50 0.62 | 66, 81 | 5.4 |

H is the height of the withers, which is a guess for all of them (2.2, 2.2, 2.3,
1.2 and 2.0 m); left and right are taken alike, half a stride apart. The camera
of the film turns after the animals, so the way they have come is read off the
planted feet, and that way is the clock. An earlier stride of the same cow was
marked too and left out: her feet were hidden or out of the picture for too much
of it. Other elephant plates (734, 735) show the animals from the front and the back.

Ask it `w.gaits.walker({ model: 'amble', animal: 'elephant', gait: 'walk' })`: the
seed picks which of the five an individual walks like (seed 0 walks like 733).

How well it knows them: draws come within 4 to 12 cm (root mean square, hoof
along) of the stride that was asked for, the closest of 24 draws within 2.3 to
5.3 cm; the plate that was alone in the network before was held to 1.7 cm, so it
now blends its elephants somewhat. Fitted again without one elephant and asked
for its speed only, against floors made from the other four (the score of
`fit.measures`, smaller is better; the three fits were compared on this table):

| left out | network | Gaussian | equation | replay |
|---|---|---|---|---|
| 732 | 0.260 | 0.166 | 0.205 | 0.189 |
| 733 | 0.349 | 0.315 | 0.513 | 0.364 |
| calf | 0.314 | 0.257 | 0.305 | 0.272 |
| cow | 0.281 | 0.237 | 0.362 | 0.309 |
| shore | 0.313 | 0.713 | 0.417 | 0.272 |
| mean | 0.303 | 0.338 | 0.360 | 0.281 |

So with four elephants to learn from it is better on average than an equation and
than a Gaussian (which is better for four of the five and far off for the slowest),
and it is **worse than replaying** one of the others. A wider and longer fit (160,
16000 steps: 0.364) and rawer patterns (power 0.2: 0.463) were no better. More
elephants are what it lacks. The horses it paints score 0.163 on two held-out
horses (Gaussian 0.172) but nothing uses them.

In the tray (`src/radio/ebru-tread.js`) the drawing is taken for the moment of the walk
when a fore foot has just come down and the hind foot across from it is about to
leave. It goes one stride (0.5 picture units, all the room the trunk leaves before the rim), its phase from
how far it has gone, so that all four feet are where they were drawn again at
the end and no step has to be made up. Its legs are pillars
(`src/radio/ebru-stride.js`): a leg turns about a place high up in the body and is taken
up as a whole, and only in the air does the lower part fold back, 32 % of the recorded
fold.

How a foot goes up and down is not taken from the one stride that is walked. In
the recordings a hind foot is lifted 0 to 2.2 % of the height of the withers and a fore
foot 1.4 to 3.3 %, hardly more than marks made by eye can tell apart, so single strides
waver there. The course of the lift is the mean of six painted strides of the
same recorded elephant, left and right, half the way of the foot and half the folding of
the lower leg, which the marks show far more surely (10 to 40 degrees) and which is what
raises a foot; a course that would go up twice is evened out to go up once. **How high** it
gets is set by hand, the same for every elephant: 0.066 picture units for a fore foot
and 0.05 for a hind foot, 9 and 7 % of the drawn length of the leg and 5.5 and 4 % of
the height of the figure. That is more than was recorded: from across a room the
recorded lift cannot be seen, and the feet seemed to slide.

The figure is drawn 1.2 units high for steps of a stride 0.5 long, half of nature's; so
the recorded rise of the back is drawn 2.2 times and the nod 2.5 times. **Written by
hand** besides: how fast it goes (a start, a pace, a slowing down), the roll toward the leg
that carries it (its timing is the recorded footfall, its size is not recorded), the rock
of the body over its feet when it starts and stops, and the trunk and tail, which are
weights on springs dragged by the body. The trunk is also taken up to stay inside
the rim; it swings on, away from the head, as the body stops, and is kept from curling
more than 49 degrees from how it was drawn, so that it never closes on the forehead.

The paper elephant stands on the same pillars. It and the railway's steam elephant
step by the same network.

The steam animals have a note of their own, [training/steam.md](steam.md).

## Data

Used:

| source | animals | licence |
|---|---|---|
| [PEWAK6](https://doi.org/10.34894/PEWAK6), Icelandic horses, inertial sensors, 500 Hz; sound horses led in hand | 11 horses, 1316 strides: walk 729, trot 401, tölt 186 | CC BY 4.0 |
| Muybridge, Animal Locomotion (1887), plates [626](https://wellcomecollection.org/works/uwc8xuuu), [631](https://wellcomecollection.org/works/uxzhbxup), [621](https://wellcomecollection.org/works/epbr3g53) | gallop 2 horses, 1 stride each; canter 1 horse, 1 stride | public domain mark |
| Muybridge, Animal Locomotion, plates 683, 692, 709, 717, 718, 719, 736, 737 (above) | deer, elk, hound, cats, camels: 8 strides | public domain mark |
| Muybridge, Animal Locomotion, plates [732](https://wellcomecollection.org/works/draq3x3v), [733](https://wellcomecollection.org/works/xzvh9v8j) | two elephants, one walking stride each | public domain mark |
| Panagiotopoulou et al. 2016, [film of African elephants](https://doi.org/10.6084/m9.figshare.3860625.v1), first 5 s | one elephant, one walking stride | CC BY 4.0 |
| Kumud Ghosh, [film of a herd of Asian elephants](https://commons.wikimedia.org/wiki/File:A_herd_of_elephant_of_Hoollongapar_Gibbon_Sanctuary,_Jorhat_-_Assam.webm), seconds 42 to 46 | a cow and a calf, one walking stride each | CC BY 4.0 |
| [Di Santo et al.](https://doi.org/10.5061/dryad.bg79cnp9x), fish midlines | 150 beats, 46 species | CC0 |

Not used: PFERD (Harvard Dataverse 10.7910/DVN/2EXONE, motion capture of horses
in walk, trot and canter; its own terms allow only non-commercial work and no
redistribution, though the paper about it is CC BY); DataverseNL XJGPLT and
8KNADU (CC BY-NC-SA); 8HEANW and AL25AD (CC BY 4.0, walk on a water treadmill
and EMG at trot, not needed).

Not found: openly licensed joint kinematics of dogs, cats, deer or camels
(searched Zenodo, Dryad, Figshare, DataverseNL); hence the plates above. Bird wings: a CC0 dove recording exists
(Zenodo 8377740) as one 19 GB archive; not fetched, so there is no wing network.

## Preparation

`gait/imu.py`: a resting hoof is found from its rate and acceleration; its path
from one rest to the next is the twice integrated acceleration with drift taken
out, angles the integrated rate. The accelerometers are shifted 6 ms against the
gyroscopes, where velocity comes back to zero and the path stops dipping under
the ground. Withers height is assumed to be 1.36 m. A stride starts when the
left hind lands.

`gait/muybridge.py` and `marks_*.py`: belly, croup, knee or hock, fetlock and
hoof of each leg marked by eye on every frame and checked by drawing the marks
back on the photographs (`overlay.py`). No time per stride is on record for
these plates, so 0.44 to 0.56 s is assumed: canter and gallop speeds are rough.

Direction: the planted hooves' integrated travel sets "forward"; in the
resulting body frame they move backward at the stride's speed. Recorded stance
speed over body speed has median error 2 % (sensors), and the legs of one marked
stride scatter between 0.8 and 1.2.

## Training

`gait/fit.py`, `gait/swim.py`: ParticleGAN 0.19.0, recipe `unified_v20`, only
adversarial training moves the weights; patterns are principal components of the
training strides (as `real.py` on `real/flight`). Gaits: 32 patterns (24 for
horses alone), power 0.5, width 160, z 16, 1024 particles, pack 4, 11000 steps.
A plate stride counts a fifth of a horse gait (`--share 0.2`) in the patterns
and the batches; at a tenth the two camel strides were lost. The animal is a
second one-hot cue (all zeros for a horse), and two channels hold the head. A
stride's length is divided by its animal's `reach`, so the long hound does not
coarsen the others. Fishes: 8 patterns, width 64, 6000 steps. Horses and species
are split, never strides or clips; no plate animal is held out.

The recipe's `t1c_weight=1` term collapsed every draw onto the mean (variety
0.15 of the recorded spread, score 0.21 against the Gaussian's 0.18). With
`t1c_weight=0` variety is 0.45 and the score 0.18. Settings were chosen by the
validation score; held-out numbers were visible in the same tables.

```sh
python -B training/gait/imu.py PEWAK6_DIR work/strides.npz     # numpy scipy h5py
python -B training/gait/muybridge.py work/plates.npz
python -I training/gait/fetch.py SCANS                         # the plates, from Wellcome
python -B training/gait/animals.py work/animals.npz
PYTHONPATH=particlegan python -B training/gait/fit.py work models/gait --split 0 --steps 11000 --width 160
PYTHONPATH=particlegan python -B training/gait/swim.py MIDLINES models/gait --split 0 --width 64 --patterns 8
```

## Held-out animals

Score is an energy score over the whole stride (smaller is better). Errors are
of the mean draw. "Gaussian" is a full-covariance Gaussian per gait on the same
patterns, mean linear in speed. "Equation" is a straight stance, cosine swing and
one sine per angle, fitted to the training strides. "Replay" is a training
stride of the same gait at about that speed.

Horses, mean of three splits (two unseen horses each, walk and trot only):

| | network | Gaussian | equation | replay |
|---|---|---|---|---|
| score | **0.179** | 0.185 | 0.307 | 0.241 |
| score, walk / trot | 0.173 / 0.193 | 0.178 / 0.199 | 0.302 / 0.315 | 0.230 / 0.263 |
| hoof fore-aft, cm | **6.04** | 6.10 | 7.43 | 7.14 |
| hoof height, cm | **1.89** | 1.93 | 2.21 | 2.22 |
| cannon angle, deg | **5.6** | 5.8 | 9.0 | 6.8 |
| touchdown, % of stride | **2.4** | 2.4 | 2.4 | 2.8 |
| stride length, % | **3.5** | 4.2 | 4.1 | 5.0 |
| spread of draws / of recordings | 0.45 | 0.53 | 0 | 0.35 |
| painted stance within 10 % of body speed | 87 % | 91 % | 100 % | 92 % |

The network's lead on the Gaussian is small: by split 0.165/0.174, 0.226/0.229,
0.146/0.153. The shipped weights are split 0 (horses F and K never seen): score
0.165, stride length error 3.7 % against the Gaussian's 5.8 %.

Adding the other animals left the horses about where they were. The network of
horses alone, same splits: score 0.180, walk / trot 0.172 / 0.192, hoof fore-aft
5.97 cm, height 1.97 cm, cannon 5.6 deg, touchdown 2.3 %, length 5.0 %, spread
0.46, stance 83 %. Its memory of canter and gallop was a little closer: hoof
0.8 cm then, 0.9 cm now (split 0: 0.9, now 1.2). Every horse drawn from a seed
is a new one, since the weights are new.

Fishes, mean of three splits (unseen species):

| | network | Gaussian | equation | replay |
|---|---|---|---|---|
| score | **0.351** | 0.373 | 0.504 | 0.424 |
| midline, % of body length | **1.26** | 1.36 | 1.36 | 1.46 |
| tail amplitude, % | **12.6** | 15.1 | 16.6 | 16.2 |
| lag mid body to tail, beats | 0.085 | 0.092 | **0.076** | 0.096 |
| length per beat, % | **17** | 20 | 18 | 19 |
| spread of draws / of recordings | 0.70 | 1.00 | 0 | 0.68 |
| wave runs head to tail | 99.9 % | 99.9 % | 100 % | 100 % |

## What is weak

- **Canter and gallop are replay.** One canter and two gallop strides exist, all
  train, and the network gives them back within 1.2 cm. Trained (horses alone)
  without the second galloping horse, neither it nor any floor predicts that horse (hoof error
  43 cm). Their painted stance is off by up to 12 %; the reader's pinning hides it.
- **The other animals are replay too**, of plates marked by eye, one stride each.
  A change of gait between them is a crossfade between very unlike strides.
- Tölt was never tested on an unseen horse: in no split did a held-out horse
  have it.
- Every horse for walk and trot is Icelandic and led on a hard surface.
- Hoof height comes from double integration and is good to a few centimeters.
- Trunk bend is not measured on the plates (zero there); rise there is that of
  the belly and croup under a rider.
- The fish data holds one thunniform species.
- The reader's footfall blend between gaits is a crossfade, not a recorded
  transition.

`node --test tests/locomotion.test.mjs` checks the planted hooves, the phase,
the closing of a stride, gait changes and the direction of the fish wave.
`node` plus `python -B training/gait/strip.py work SCANS out.png` draws the
recordings over the painted strides; `python -B training/gait/beast_strip.py work
SCANS models/gait OUT` draws each animal's plate, marks and painted strides.

## Leaps

`models/gait/leap.pgn`, `.json`: one whole leap, read by its own progress, not
by time: 0 deepest in the crouch, 1/4 the last hoof leaves the ground, 1/2
highest, 3/4 the first forefoot comes down, 1 away again. Asked for an animal
and for the flight's length and the trunk's rise over withers height.

```js
const jump = w.gaits.leaper({ animal: 'deer', withers: 2.1, length: 2.75, height: 0.66 });
const progress = jump.advance(trail.distance); // from the crouch on, never back
const { legs, rise, pitch, bend, head } = jump.pose(progress);
```

The pose is that of `walker().pose()`. `jump.total`, `.length`, `.height`,
`.covered(p)` and `.progressAt(distance)` are in scene units, for a scene that
lays its own path. `jump.pose(p, { from: horse.pose() })` blends from a stride
over the first fifth, `{ to }` into one over the last; `jump.handOver(horse)`,
called at progress 0.8, sets the walker so that it comes out of the leap in
step. A planted paw stays put on the ground. `fox` and `tiger` are given the
cat's leaps and `stag` the deer's.

Two scenes lay their own paths under these leaps. The great sky fox
(`src/radio/polar-bounds.js`) leaves in three of the deer's springs, as a
stand-in, with the ground under a stance shortened to 55% and its paws pinned.
The stag of light (`src/radio/wonders/lampyris-stride.js`, its course in
`lampyris-course.js`) walks with the horse's walk in steps shortened to 66%, and
goes off in five of the deer's leaps, the crouch at the end of one being the
start of the next. The networks give the walk's hoofs and head, and in the leaps
the time and order of the hoofs, the crouch, the push, which way each leg points
in the air and how far it is drawn up, and the pitch of the trunk and the head.
By hand are: the path, which crosses the picture to and fro because a deer end-on
cannot be read, with turns of about 90 degrees on the fore feet at each landing;
the speeds and sizes; the height between two landings (an arc, because the plates
never show the fawn coming down); how it stands, steps its feet under itself and
sways; how high its trunk may be over the legs that carry it, so that these are
all but straight; how far a leg folds in the air and how fast a joint turns (17
radians a second at most); the lean, and how the head lags. The last leap ends
partway between the eye and its stars, at the size that covers them.
Neither choice is measured against a recording of that animal.

### What was recorded

| animal | plate | what | flight, H | rise, H |
|---|---|---|---|---|
| horse | 639 | ridden over a hurdle | 1.00 | 0.12 |
| horse | 640 | ridden over a hurdle | 1.09 | 0.09 |
| horse | 642 | ridden bare back over a hurdle | 1.74 | 0.29 |
| cat | 720 | bounding | 1.39 | 0 |
| deer | 691, then 642 | a fawn springing; its way down is the horse's | 2.75 | 0.66 |
| dog | 709 | one stride of a hound's gallop | 1.43 | 0.04 |

All are Muybridge's, *Animal Locomotion* (1887), Public Domain Mark at Wellcome
Collection. Points were marked by eye (`gait/leap_marks.py`) and drawn back on
the frames to check them. No openly licensed time series of a dog's, cat's or
horse's jump was found (Zenodo, Dryad and Figshare hold summary tables), no
plate shows a dog jumping side on, and no plate shows a deer coming down.

**These leaps are remembered, not generalised.** With one to three recordings
an animal, a cue says which recording is meant. A length or height between two
recordings is not a tested leap: the reader clamps the cue to the recorded range
and reaches what was asked by stretching the flight and adding the arc of a
thrown body, which is geometry and not the network. The cat's recording never
rises above standing, so a tiger that clears a gap gets its height that way.
Heights of withers are estimates (the riders' saddles hide them; the fawn's is
taken from the length of its trunk).

### Training and measures

`gait/leaps.py` reads the marks into 32 steps of progress; `gait/leap.py` is the
ParticleGAN (`fit.py`'s machinery, recipe `unified_v20`, `t1c_weight=0`, 12
patterns, width 96, z 8, 512 particles, `--residual 4`). Each recording is also
read 47 more times with its points moved by 2 pixels. Which paws touch is taken
from the marks as made: when the noise could lift a standing paw, the network
painted paws that flickered.

A horse at 1.6 m at the withers; errors are of the mean of 24 draws. Replay is
the training recording with the nearest cue; gaussian a mean linear in the cue
with one covariance; equation a parabola with sine legs, its sizes fitted.

All six recordings, asked for by their own cue (mean):

| | network | replay | gaussian | equation |
|---|---|---|---|---|
| paw along, cm | 1.6 | 0.59 | **0.48** | 67 |
| paw height, cm | 1.1 | **0.33** | 0.39 | 45 |
| cannon, deg | 1.2 | 0.43 | **0.33** | 38 |
| trunk rise, cm | 0.84 | **0.42** | 0.70 | 17 |
| paws touching right, % | 100 | 100 | 100 | 68 |

**The network loses to replay and to the linear floor**, by about a centimeter.
With one or two recordings a cue, both floors are exact memories of them and the
network only comes close; more steps, other patterns, particles and seeds did not
close it (worst recording 3 cm).

A horse jump left out of training, then asked for (mean over leaving out 639,
640, 642 in turn):

| | network | replay | gaussian | equation |
|---|---|---|---|---|
| paw along, cm | 25 | **23** | 35 | 47 |
| paw height, cm | **13** | 14 | 18 | 47 |
| cannon, deg | 19 | **17** | 28 | 34 |
| trunk rise, cm | **11** | 13 | 15 | 17 |

Nothing predicts a jump it has not seen. Two jumps do not say what a third looks
like, and 642 (a longer, higher one) is off by 39 cm.

```sh
python -I training/gait/leap_fetch.py SCANS
PYTHONPATH=particlegan python -B training/gait/leap.py - models/gait --residual 3 --seed 2
python -B training/gait/leap_strip.py SCANS models/gait OUT   # node on the path
```

`node --test tests/leap.test.mjs` checks the weights, fore feet landing first,
the planted paws, continuity and both joins with a stride.

## Steps of people

`models/gait/step.pgn`, `.json`: one step, from a foot coming down to the other
coming down, read by the floor covered with turning counted (a quarter of a leg
length a radian). Asked for a way of walking, how the body will move and turn
during the step, and where the two feet are; it paints both feet, the hips and
where the swinging foot lands.

```js
const legs = w.gaits.dancer({ leg: 1.1, style: 'together', floor: 0 });
// each frame, after placing the dancer (facing +z at heading 0):
legs.move(x, z, heading);
const { pelvis, legs: [left, right] } = legs.pose();
// pelvis: { x, y, z, yaw, lean, roll }; each leg: { hip, knee, ankle, toe, down }
```

`leg` is thigh plus shin in scene units (the recorded dancer's hips are 0.12 of
it to each side, the foot 0.25). Styles: `plain`, `proud`, `toes`, `together`
(feet closing, heel to toe, crossing), `spin`. A step is planned from where the
body is heading, and the landing place follows the body until the foot is down;
a planted foot then does not move. The reader keeps a passing foot to its own
side and sinks the hips as far as the further leg needs. A dancer who stands
does not step; one moved more than 1.5 legs at once is set down anew.

### Data and licence

[100STYLE](https://doi.org/10.5281/zenodo.8127870) (Mason, Starke, Komura
2022), CC BY 4.0 as the record states: walking forwards, backwards, sideways,
on the spot and changing between them, 60 frames a second, one skeleton in
every file. 9076 steps of 16 styles (`gait/steps.py`). **It is one body,
walking; no waltz is in it, and no motion capture of one with a free licence was
found.** AIST++ is street dance and was not used. For how a waltzing pair moves
its bodies see [A waltzing couple](#a-waltzing-couple).

### Training and measures

`gait/step.py`: recipe `unified_v20`, `t1c_weight=0`, 40 patterns, width 128,
z 16, 1024 particles, pack 4, batch 64, 48000 steps, `--residual 2`; the critic
compares examples of one style whose cues are close. 7649 steps train it. Two
styles that are plain walking, arms held back and arms folded, were **never
trained on** (1027 steps); every twentieth run of 40 steps of the others was
also kept out, and chose the training step. Errors are of the mean of 16 draws
against the one recorded step, in centimeters on the performer (leg 87 cm).

| two takes never seen | network | replay | gaussian | equation |
|---|---|---|---|---|
| energy score over the step | **0.33** | 0.51 | 0.38 | 0.97 |
| swinging foot's path, cm | **6.6** | 7.1 | 9.1 | 19 |
| landing place, cm | **7.3** | 8.3 | 11 | 26 |
| ankle height, cm | **1.3** | 1.4 | 1.5 | 3.7 |
| foot pitch, deg | **5.6** | 6.1 | 6.4 | 15 |
| foot heading, deg | **18** | 22 | 18 | 24 |
| hips, cm | **0.93** | 1.0 | 1.3 | 2.1 |
| foot in the air right, % | **95** | 95 | 93 | 86 |

The unused runs of the other styles read the same (foot path 6.8, landing 7.7,
score 0.31 against 0.48, 0.39 and 1.01). Settings were chosen with these numbers
in view, on one performer: they say nothing about another person's walk.

What the reader adds to the network, none of it measured against a recording: a
foot is in the air for at least the middle half of a step, lands no further than
0.62 legs from the hips, is kept 0.13 legs to its own side when it passes, and a
step covers at most 0.65 legs ahead, 0.45 sideways and 0.3 of turning.

**What is weak.** On quick turns on the spot and in the waltz path the shins
still come within 4 cm of each other in up to 1 % of frames. `spin` was recorded
spinning; asked to walk straight sideways it crouches and points its toes, so
use `plain` for that. There is no arm or trunk motion beyond lean and roll, no
running, no waltz figure: a waltz here is walking steps under a turning body.
The ball's gentlemen (`src/radio/moonbell-steps.js`) keep their steps with the
bar of the waltz below instead of the floor covered, `legs.move(x, z, heading,
share)`, three to a bar and more where they cross the floor faster than that. They
may not come down within 0.36 legs of their partner's middle, `legs.partner`, nor
further than 0.3 legs from their own hips, `reach`. Which foot is in the air is
what the network says (`down`), and its height is that of the middle of the painted
sole (`sole`), shown twice as high.

```sh
python -I -B training/gait/steps.py 100STYLE.zip steps.npz
PYTHONPATH=particlegan python -B training/gait/step.py steps.npz models/gait --residual 2
python -B training/gait/step_strip.py steps.npz models/gait OUT.png   # node on the path
```

`node --test tests/dancer.test.mjs` checks the weights, the planted feet, the
legs' lengths and continuity over walks, a turn on the spot and a waltz path.

## A waltzing couple

`models/gait/waltz.pgn`, `.json`: one bar of a waltz, 32 moments of both dancers.
Asked for one of four waltzes and for the first or second of two bars, it paints
how the turn runs ahead of an even one or falls behind it, how far each dancer
sinks and rises, and which way each leans.

```js
import { waltz } from './waltz.js';
const pair = waltz(w.gaits.model('waltz'), { style: 'standard', seed });
// each frame, with the angle the scene turns the pair by:
angle += step + pair.turn(step); // the extra evens out over a bar
const { he, she } = pair.pose(); // { rise, on, out } of each, meters
```

The bar goes by how far the pair has turned (2.4 to 2.8 radians in one), never by
time or music. `rise` is of the shoulders over their middle height; `on` (from
him to her) and `out` (the way she goes round him) say how far the shoulders are
from over the hips, on a trunk of half a meter. Styles: `mid`, `late` (two swells
a bar), `standard`, `slow`.

### Data and licence

"An American Ballroom Companion: Dance Instruction Manuals, ca. 1490-1920",
Library of Congress, Music Division, 1998: video clips
[58](https://www.loc.gov/item/musdivid.058/) (mid nineteenth century waltz),
[62](https://www.loc.gov/item/musdivid.062/) (late nineteenth century),
[76](https://www.loc.gov/item/musdivid.076/) (standard waltz, ragtime era) and the
second half of [47](https://www.loc.gov/item/musdivid.047/) (slow French waltz).
Danced by Cheryl Stafford and Thomas Baird, reconstructed by Elizabeth Aldrich.
The records state "No known restrictions on use or reproduction". No waltz in
motion capture with a free licence was found: the KIT database has one without
saying what may be done with it, the AIST dances need a commercial licence for
what is made from them, CMU has salsa.

**This is film, not motion capture.** 320 x 240, 30 frames a second, one fixed
camera. RT-DETR and ViTPose (both Apache 2.0) read the joints of both dancers off
every frame (`gait/waltz_track.py`); `gait/waltz_bars.py` keeps the two apart and
solves for heading, scale, bar and lean. One camera does not see a lean toward it:
that is taken from the moments a quarter turn away, so the leans hold for a film
more than for a single bar, and their size is the weakest number here. Heights
assume him 1.36 m from ankle to shoulder. 84 bars came out: 22 mid, 31 late, 22
standard, 9 slow, at 53, 56, 47 and 44 a minute. Both dancers are lowest on the
first beat and highest between the second and the third, 8 to 12 cm higher (3 cm
in the slow one). **It is one couple.**

### Training and measures

`gait/waltz.py`: recipe `unified_v20`, `t1c_weight=0`, 12 patterns, width 64, z 8,
512 particles, pack 4, 5000 steps, `--residual 2`. 84 bars are few: a first
network that was also told how far each bar turned learned the bars by heart
(held out 0.68 against 0.46 for a gaussian). So that is not asked any more, and
training also sees how each bar departs from its own film's mean about the means
of the other three. Every fourth run of three bars was held out, four times over;
the weights that ship have seen all bars.

| bars held out, mean of four | network | replay | gaussian | equation |
|---|---|---|---|---|
| energy score over the bar | 0.458 | **0.457** | 0.459 | 0.92 |
| rise, cm | **3.1** | 3.1 | 3.1 | 3.8 |
| lean, cm | **0.93** | 0.94 | 0.94 | 1.8 |
| turn, deg | 10.4 | 10.5 | 10.7 | **10.0** |
| up and down in a bar, cm (recorded 12.6) | 12.2 | 12.7 | 12.2 | 6.3 |

The network ties a replayed bar of the same film and a gaussian, which with so few
bars leaves little to learn beyond them, and halves the error of a cosine a bar.
Seven settings were compared on these same held-out bars.

At the ball (`src/radio/moonbell-steps.js`) the rise is shown 1.6 times as large as
filmed (his 1.5), the lean to and from each other 2.2 times, bent from the hips as
it was measured, and the sway into the turn 4 times, eased off toward 15 degrees. A
bar takes 1.8 seconds instead of 1.1 to 1.3. None of these is recorded; they are
there to be seen from across a room. Nor is what fits the painted motion to their
clothes: her gown floats 4 cm down before it folds, he stands further off as her
skirt widens, and his hips come down so far that no leg is longer than 1.02 of his
own. In the films the two sway to the same side a little more often than to
opposite ones (correlation within a bar 0.19) and lean the same way along the line
between them (0.50): they show no mirrored counterbalance, and none was added.

```sh
ffmpeg -i 058.mp4 -fps_mode passthrough -q:v 2 frames/058/%04d.jpg   # and the others
python -I training/gait/waltz_track.py frames/058 rtdetr vitpose joints/058.npz
python -I training/gait/waltz_bars.py joints bars.npz
PYTHONPATH=particlegan python -B training/gait/waltz.py bars.npz held --residual 2 --split 1   # to 4
PYTHONPATH=particlegan python -B training/gait/waltz.py bars.npz models/gait --residual 2
```

`node --test tests/waltz.test.mjs` checks the weights, that a pair that does not
turn does not dance, where in the bar both are low and high, continuity, and at the
ball that the foot that is lifted is the one in the air and no leg stretches.

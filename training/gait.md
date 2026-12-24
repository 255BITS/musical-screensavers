# Gaits from recorded animals

Two small conditional ParticleGANs and one reader, `src/radio/locomotion.js`.
Used by epicycle (trot), metropolis (trot, eel beat), harmonograph (trot, fish
beat), agate, domino (canter), railway's steam animals and the fir deer of
illumination. Where an animal is not a horse, a horse's stride stands in for it.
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

## Data

Used:

| source | animals | licence |
|---|---|---|
| [PEWAK6](https://doi.org/10.34894/PEWAK6), Icelandic horses, inertial sensors, 500 Hz; sound horses led in hand | 11 horses, 1316 strides: walk 729, trot 401, tölt 186 | CC BY 4.0 |
| Muybridge, Animal Locomotion (1887), plates [626](https://wellcomecollection.org/works/uwc8xuuu), [631](https://wellcomecollection.org/works/uxzhbxup), [621](https://wellcomecollection.org/works/epbr3g53) | gallop 2 horses, 1 stride each; canter 1 horse, 1 stride | public domain mark |
| Muybridge, Animal Locomotion, plates 683, 692, 709, 717, 718, 719, 736, 737 (above) | deer, elk, hound, cats, camels: 8 strides | public domain mark |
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

# Coming in to land

`models/gait/homing` is a small conditional ParticleGAN fitted to filmed
approaches to a landing. `src/radio/approach.js` reads it. The garden scene
uses it to bring the birds of the sky flower down to their petals
(`src/radio/calyx-home.js`), and the February scene for the pace of the
butterfly that lands on a nose (`src/holidays/woodchuck-spring.js`).

```js
const runs = approaches(w);              // or new Approaches(bytes, record)
const [along, side, up] = runs.path(seed).at(u); // shares of the straight line home
```

It is asked for the length of the run-in in meters (default: the typical one);
each seed is another individual. A path starts at [0, 0, 0], ends at [1, 0, 0]
and never goes back along the line.

## Data

| source | what | licence |
| --- | --- | --- |
| [Zenodo 7349751](https://zenodo.org/records/7349751), visual guidance of honeybees approaching a vertical landing surface | 309 approaches from the start of the run-in to touchdown, three sets, 0.5 m and 1.1 s typical | CC0 1.0 |

`homing/data.py` lays each flight along the straight line from its first to its
last position and reads how far along it, to the side and above it at 48 equal
times. 307 are used (two did not start far enough out or end at the disc).

No open recording of a bird's whole run-in to a perch was found that could be
had without an account: the parrotlet landings of Zenodo 5015531 (CC0) hold
only the last 20 cm, and a bumblebee landing set on Dryad would not download.
**So these hummingbirds come in the way bees do.**

## Training

`homing/approach.py` with `training/gait/fit.py`'s machinery: ParticleGAN,
`unified_v20` with `t1c_weight` 0, 8 patterns, power 0.2, width 128, z 16, 1024
particles, pack 4, 6000 steps, on the CPU.

```sh
python -I -B training/homing/data.py databaseS1.mat paths.npz
PYTHONPATH=particlegan python -B training/homing/approach.py paths.npz models/gait --patterns 8 --power 0.2 --steps 6000
```

## Held out

The bees are not told apart in the records, so a whole set of the experiment (27
approaches) is never trained on. The score is an energy distance over the whole
path, lower is better. "Gaussian" is a full covariance on the same patterns,
mean linear in the length; "replay" is a training flight of about that length;
"equation" is straight in, slowing by a fitted power law.

| | network | Gaussian | replay | equation |
| --- | --- | --- | --- | --- |
| score, held out | 0.518 | 0.524 | 0.529 | 0.818 |
| score, validation (40) | 0.556 | 0.542 | 0.561 | 0.813 |
| along the line, % of length | 5.1 | 5.0 | 5.1 | 6.0 |
| side and up, % of length | 5.1 | 5.0 | 5.2 | 5.6 |
| speed at touchdown / mean (recorded 0.20) | 0.15 | 0.15 | 0.16 | 0.02 |
| roughness / recorded | 0.63 | 0.67 | 1.13 | 0.23 |

**The network is level with the Gaussian and with replay**: a shade ahead of
the Gaussian held out, behind it on validation. Both are far ahead of the
equation, which makes every flier the same. Its paths are smoother than the
recorded ones.

Three settings were tried and the one with the best validation score is
shipped. Another (width 64, 12 patterns, batch 128, 8000 steps) scored 0.508
held out and 0.561 on validation; held-out numbers were visible when choosing.

## What is staged in the garden

The network gives the pace along the way (slowing as it comes in), the sway and
the height about it, and each bird's own version of them. The wing beat is the
network's of `training/wings.md`. **Written by hand:** the curve from the sky to
the petal, how long it takes, the order in which birds leave (chosen so that
wings mostly stay clear of each other), the turn of the beak and the lean.

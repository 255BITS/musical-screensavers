# The steam animals over the railway

A horse, a stag, a hare, an elephant, a whale and, when the cat has struck one of
them, a mouse, made of the smoke of the engine (`src/steam.js`, drawn by
`src/steam-bones.js`). `src/steam-stride.js` and `src/steam-guests.js` move them
with networks trained on recorded animals. Two of those are made here.

| animal | moved by |
|---|---|
| horse | the horse's walk, gallop and leap |
| stag | the horse's walk (no deer that walks was recorded), the deer's gallop and leap |
| elephant | the elephant's walk |
| hare | the cat's bounding leap, one into the next, raised to 0.5 of its withers. No free recording of a hare was found |
| whale | `models/gait/whale`: pitch and effort of a fluke stroke, and its seconds |
| mouse | `models/gait/mouse`: knee, ankle, hip and back over a stride; the cat's trot lends the fore legs |

## In the scene

Each gathers over a chimney, inside the picture, and crosses the sky over the town.
Its place is a point in the world, moved forward by its speed from picture to
picture; its legs are stepped by how far that point has come forward, and never by
the time. Nothing moves it back. A foot that is down stays where it came down,
also while a walk hands over to a gallop, a gallop to a leap or one bound to the
next, and beats a puff of steam out of the sky there.

When the cat comes, an animal that can still halt before it lands, slows to short
steps and stands on four feet; the hare and the mouse sit, the whale glides. One
that is too far on runs out of the picture, and another gathers behind it, so two
can be on stage at once.

Not recorded, but written: how fast each goes, when it runs and how it brakes; the
short steps, which are the painted ones drawn in to the middle of each stance; how
much higher than painted a walking foot is lifted (2.4 times, the elephant's 3.4),
so that it can be seen; how far the trunk comes down to a landing foot, and that no
leg is drawn much longer than it stands; how one that stands breathes, looks about
and sits; how much the recorded rise and fall of the trunk is enlarged; the springs
on which heads, ears, manes, tails and the elephant's trunk follow the body; the
bend of the whale's tail, which is the recorded tuna's turned upright and set in
step with the whale's pitch, and its flippers and breath; the mouse's toes, which
stand still on the ground for half a stride where the length of the foot changes
least, and the half stride between its left and right side; and the puffs.

## Data

- Whale: tags on two Rice's whales, "Kinematics and Energetics of Foraging Behavior
  in Rice's Whales of the Gulf of Mexico", https://doi.org/10.6076/D1388N, CC0. 1352
  strokes. A tag tells how the body is pitched and how hard it is moved, not what
  the tail does.
- Mouse: "BIJ2025-eNeuro-MoCap-Trajectories",
  https://doi.org/10.5281/zenodo.15493339, CC BY 4.0. 774 strides of seven untreated
  mice on a treadmill, 300 pictures a second. No markers on paws or fore legs.

Looked at and not used: LocoMouse (https://doi.org/10.5281/zenodo.4965500, CC0), which
holds only where the body is.

## Training

```sh
python -I training/gait/steam/whale.py TABLE.csv WORK/whale_cycles.npz
python -I training/gait/steam/mouse.py FOLDER WORK/mouse_cycles.npz
PYTHONPATH=path/to/particlegan python -B training/gait/sea/fit.py whale WORK OUT
PYTHONPATH=path/to/particlegan python -B training/gait/sea/fit.py mouse WORK OUT
```

The fit, the baselines and the score are those of the [sea animals](sea.md): each
animal is left out once and the network fitted to the others is asked for its
strokes. Lower is better.

| | network | conditional Gaussian | equation | replay |
|---|---|---|---|---|
| whale, 2 whales | 0.554 | 0.527 | 0.900 | 0.701 |
| mouse, 7 mice | 0.607 | 0.595 | 0.960 | 0.772 |

Both beat the equation and replay, and both lose to the conditional Gaussian: the
mouse by 2 %, the whale by 5 %. The whale's first settings lost by 14 %: 8000 steps
learned the one whale they were shown too well. Ten settings were compared and the
best kept (2000 steps, 32 patterns, a larger residual), by these same held-out scores,
so its number leans kind. It draws a third of the recorded spread, as the Gaussian
does. More whales are what would help.

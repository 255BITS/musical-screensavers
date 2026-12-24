# Recordings behind the contact networks

## contact-knock (`models/contact/knock`, `knock.py` and `knock_train.py`)

| recordings | licence, as checked |
|---|---|
| DAIR Lab ContactNets, tracked tosses of a 10.48 cm acrylic cube onto a wooden table, https://github.com/DAIRLab/contact-nets, `data/tosses_processed` (570 files, 148 Hz; 537 distinct tosses) | BSD-3-Clause, Copyright (c) 2020 DAIR Lab. It is the repository's software licence; no separate data licence is stated. Its text is in `notices/contact-nets-BSD-3.txt`. |

Changes made: 33 tosses that are in the set twice (turned and moved on the table,
with identical heights and speeds) are used once. Each impact of a toss (vertical
speed of the centre at least 0.05, of the lowest corner at least 0.15) is cut to
0.8 s at 60 Hz, turned into its own direction of travel, and mirrored. Whole
tosses are split 60 / 20 / 20, three times.

After the network, `settle()` in `knock.py` (steps in the `.json`) scales the
axis to a unit vector and turns it so that the block ends upright or level, as
every recording does. That step is plain geometry, not the network, and whatever
plays the net has to do the same. A tipped cube also needs its centre kept at
least `0.5 (cos a + sin a - 1)` above rest, `a` being the angle off a face; the
net does not guarantee that, so the scene has to.

What the network is: the time course of one knock of this cube on this table.
Staging, detecting the contact and dividing an impulse between two bodies are
not in it. Hardness is not in it.

How often the held-out tosses were read: three times. Two earlier rounds of final runs (kept as `logs/pre` and
`logs/pre2` beside the outputs on the training machine) were scored on them before the last one, and `settle()` was
added after those reads. So the held-out numbers are not from a set read once. Settings were chosen on the
validation tosses of split 0, and the held-out tosses of splits 1 and 2 overlap split 0's training and validation
tosses: those two splits are partly seen by the choice of settings.

The score of what is really played (`settle`, the ease to rest and `above` of `contact.js` applied) is measured by
`played.py`, which reads the held-out tosses again. One choice in `above` (how a box is turned about its axis) was
made after looking at the played height on them; see `README.md`.

The files were read with `pickletools` and raw bytes; nothing was unpickled.
The set on the earlier branch `real-crystals` (trick-bounce) used all 570 files,
so the same duplicates were on both sides of its splits.

## land and launch (`jumps_prepare.py`, `jumps.py`, `jumps_train.py`)

Calisti, Mohr and Federolf, "Motion capture data of six jump-landing, fatigued and non-fatigued, after anterior cruciate ligament injury",
https://figshare.com/articles/dataset/28890545 (title read at DataCite, 2026-12-24),
CC BY 4.0 (the rights entry figshare registered for DOI 10.6084/m9.figshare.28890545.v1 at DataCite, read 2026-12-23;
also stated in https://pmc.ncbi.nlm.nih.gov/articles/PMC12528683/; the licence field of figshare's own article API is
empty). 246 of 256 jumps, 43 people. Attribution and changes: `notices/contact-jumps.txt`. No data is committed; the
C3D files are in `crowds/calisti_cmj` on the training machine.

Who jumped: by the dataset's own description, 43 participants, both people with a previous anterior cruciate
ligament injury and healthy controls. We do not separate them, nor fatigued takes from rested ones if both are
among the jumps used; how a landing answers here is not that of an uninjured population alone.

Human two-legged jumps with the hands on the hips: no arm swing, and most takes end still bent after landing, so
`land` ends crouched (pelvis about 0.14 sizes below standing), not standing. The cues cover a narrow range:
touchdown speed 0.385 to 0.728 v/sqrt(g size), height 0.151 to 0.304 sizes. A size is the standing height of the head
marker (median 1.63 m).

    python -I training/contact/jumps_prepare.py crowds jumps.npz
    python -I training/contact/jumps_train.py --name land   --data jumps.npz --pg PARTICLEGAN --out DIR --split 0
    python -I training/contact/jumps_train.py --name launch --data jumps.npz --pg PARTICLEGAN --out DIR --split 0
    python -I training/contact/jumps_table.py DIR0 DIR1 DIR2

Split by whole person 60/20/20; settings chosen on the validation people of split 0 (`sweep.txt`); held out 9 people
(50 jumps) in each of three splits, read once each. The shipped weights are split 0, seed 0.

Held out, mean of the three splits (smaller is better; real = other real held-out people):

| land | w1 path | w1 velocity | score | score, other cue |
|---|---|---|---|---|
| real vs real | .0212 | .0097 | | |
| ParticleGAN | .0219 | .0088 | .338 | .358 |
| conditional Gaussian | .0236 | .0090 | .332 | .341 |
| fitted equation | .0245 | .0141 | .357 | .364 |
| nearest recording | .0255 | .0096 | .455 | .470 |

| launch | w1 path | w1 velocity | score | score, other cue |
|---|---|---|---|---|
| real vs real | .0196 | .0101 | | |
| ParticleGAN | .0161 | .0092 | .249 | .264 |
| conditional Gaussian | .0167 | .0090 | .239 | .252 |
| fitted equation | .0201 | .0213 | .315 | .319 |
| nearest recording | .0177 | .0100 | .313 | .356 |

`launch` beats the equation on every split and follows its cue: take-off speed read off the block against the height
asked, r .68 (real .86, Gaussian .80, equation .04, shuffled .01). `land` beats the equation on velocity on every split
and on score on two of three (split 2: .380 against .375). It follows its cue only weakly, as the recordings do:
pelvis depth r .32 (real .21), first pelvis speed r .34 (real .50), and on split 0 that speed is not followed on the
held-out people (r .04, real .31). Neither net beats the conditional Gaussian on the score of the single asked jump.

## Parrotlet landings: looked at, not trained on

Roderick and others, "Birds land reliably on complex surfaces", https://zenodo.org/records/5015531, CC0 (read through
the public Zenodo API, 2026-12-23; md5 of the zip checked). The perch files hold 78 landings with one body point
(X, Y, Z), a body angle and perch forces, 541 position samples; X against Vx gives 3000 samples a second, so 0.18 s,
about half of it before the bird reaches the perch. There is no pelvis, head, wrist and toe, the recording stops long
before the 1.6 s that `land` answers for, and the file does not say which of the birds flew which landing, so they
cannot be split by animal. A "winged" class is therefore not in `land`. The README does not define X, Y, Z; reading Z
as height is our inference from the traces. The download is on the training machine.

`training/contact/patterns.py` is `training/patterns.py` of branch real-crystals, unchanged.

## Giving way (`training/contact/held-back/avoid`, `training/contact/avoid.py`): not in the show

| recordings | licence, as checked | use |
|---|---|---|
| Liu, "Pedestrian movement trajectories and collision avoidance strategies in interweaving pedestrian flow experiment", https://zenodo.org/records/6374768 (9 runs, 40 students, a 10 x 10 m square, 25 frames a second) | CC0 1.0 (the record's licence field, read through the public Zenodo API, 2026-12-23; the file's README says free to use and asks that the paper be cited) | everything the network learned |
| Ling and others, "Local interactions and their group-level consequences in flocking jackdaws", https://zenodo.org/records/5007024 (DataS1.txt, DataS2.txt) | CC0 1.0 (the record's licence field, read the same way) | tried and not learned from; a second held-out set |

Changes made: head tracks smoothed over 9 frames; cut into encounters; turned
into each one's own heading; the mirror image of each added. Nothing is
simulated. These are people walking: the show moves birds, fish and jellies by
what people did.

An encounter is the moment when two, going straight on, would be nearest each
other 1 s later and miss by less than 1.5 m. It is chosen from the past of the
two tracks only. Choosing by the closest approach that then happened was tried
first and dropped: it picks the pairs that came together, so that a wide
predicted miss read as an approach.

Sizes used to make lengths dimensionless are not from the data: shoulders
0.45 m, a jackdaw's wing span 0.67 m.

Why not the jackdaws: flocks wheel, so their departures from a straight way are
five times as large in body sizes, even after the flock's median is taken off,
and the push away from a near miss is lost in them. On validation a network, an
equation and a Gaussian fitted on jackdaws (split 0) all failed to follow the
cue; the equation's fitted strength came out at zero.

How far it got, held out, over three splits by whole run (less is better):

| pedestrians | ParticleGAN | equation with fitted scatter | conditional Gaussian | replay |
|---|---|---|---|---|
| energy score | .620 | .628 | .622 | .779 |
| sliced W1, path | .0104 | .0184 | .0151 | .0085 |
| mean step away in near passes, sizes at 1 s (recorded .076) | .029 | .092 | .011 | .095 |
| single draws stepping away (recorded .58) | .53 | .58 | .51 | .60 |

It is nearer the recordings than the equation, and hardly answers the cue: the
response is too small to see against how unevenly people walk anyway. Keeping
things apart is `Contact.clear`'s work, not this network's.

Run again (on a machine with torch and ParticleGAN, about an hour a split):

    python -I training/contact/avoid_data.py --data DATA --out PREP
    python -I training/contact/avoid.py --data PREP --pg PARTICLEGAN --out OUT --canon 1 --miss 1 --z 16 --patterns 8 --steps 28000 --split 0
    python -I training/contact/avoid_table.py OUT0 OUT1 OUT2

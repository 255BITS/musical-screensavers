# How Crossings learns timing in 1.6

For the current twelve instruments, light transfer and updated timing study, see [Afterimages](afterimages.md#twelve-moving-fronts).

These experiments and commands use the [1.6 source and weights](https://github.com/255BITS/musical-screensavers/tree/v1.6.0). For the 53-scene set, twelve paths, new relay model and revised coverage archive, use the [Afterimages training notes](afterimages.md).

[Open the comparison offline](https://github.com/255BITS/musical-screensavers/releases/download/v1.6.0/crossings-lab.html) or [watch the film](https://github.com/255BITS/musical-screensavers/releases/download/v1.6.0/crossings.mp4). The comparison holds the pictures still. It runs the same scene selection, path, music and end easing in both panes. The left pane also uses the learned clock. Try changing Spiral to Fireflies, then switch from Bass drop to Quiet without changing the variation.

## What is learned

We use the [ParticleGAN v0.18.1](https://github.com/HyperGAN/ParticleGAN/tree/03ab6ad137bbc519f9ebe3217d55690718a15888) `unified_v20` component API for all eleven generators. Each checkpoint includes its own learned table of 384 particles, six latent coordinates per particle, 16 condition inputs, hidden width 48 and eight outputs. [The trainer](crossings.py) and [the shared training step](response.py) use the recipe's loss, optimizers, critic penalty, prior regularization and schedules. The generator and particle table ship together at the selected step. There is no additional fitting after that step.

| Generator | What it receives | What it supplies |
| --- | --- | --- |
| Segue | Six features of each scene plus the current musical phrase | A vote for each of eight transitions |
| Wave, Spiral, Honeycomb, Fireflies, Wormhole, Ribbons, Ink, Folds | Four features of each scene, four phrase features and four coordinates of elapsed time | Speed, focus in two dimensions, turn, breadth, curl, refraction and light |
| Pace | Effect and renderer, aspect, turn, projected subject position or extent, three samples of the speed curve and musical urgency | Log durations for eight parts of the generated path |
| Legato | Four voices at three time scales, three spectral contrasts and a measure of how strongly a note stands out | Four body weights and four directional responses |

The examples used to train Segue, the eight path networks and Legato are authored distributions conditioned on measurements. Pace also learns from the measured motion of the actual transition masks. We define the surfaces and optics in [GLSL](../src/transitions/gl.js) and [Canvas](../src/transitions/paper.js). The GANs control their choreography. No network learns video frames or takes a screen capture at runtime.

### From one scene to another

[Scene profiles](profiles.mjs) use rendered brightness to estimate position and radius, plus brightness, warm versus cool color, image detail and two authored cues for radial and fluid shapes. [Subject moments](subjects.mjs) summarize the bright parts of each scene separately on each renderer. A digital clock and a school of jellyfish can have very different centers of attention.

There are 1,980 ordered pairs of distinct scenes. We split them with seed 761 into 1,480 for training, 250 for validation and 250 for testing. An ordered pair stays in one split across times, music cues and latent draws. Reversing the order produces a different pair. Individual scenes occur in every split. Only a subset of pairings can arise naturally in the calendar and the playlist.

The [director](../src/transitions/direction.js) rules out the last three effects and favors effects absent for fifteen transitions. It draws a style once for the entire path and samples 25 positions. Positive speeds integrate to a schedule with exact ends. Eighty particle streams hold their own styles from entry to exit. The renderer animates 7,680 instanced particles in WebGL or 2,160 motes in Canvas. A fresh evaluation of the same path generator responds to music during the transition. It can change refraction and light without changing which scene wins.

### Learning where to linger

A circular opening can reveal a bright face almost immediately. A curtain can travel halfway across the background before touching the face. [The measurement pass](reveals.mjs) runs the actual shader up to its reveal mask, or the equivalent Canvas mask, at nine points along each path. It measures incoming area and movement for eight intervals at 80 × 45. It repeats both measurements with each pixel weighted by how different the two pictures are there. This gives more weight to recognizable details than to similar dark backgrounds. It is a visual heuristic. It has no object labels or eye tracking.

For each interval, let `v` be the positive change in incoming area, `d` the mean absolute change in the mask, and `V` and `D` their subject-weighted counterparts. The examples assign motion mass `0.17 v + 0.10 d + 0.43 V + 0.30 D`. Absolute change also counts a curling edge that doubles back. We normalize these eight masses to sum to one. Each log-duration example starts at `log(0.28 + 5.76 mass) / 1.5`. Smooth random cosine components and a musical accent vary the phrasing. Only the discriminator sees the examples. The generator predicts all eight durations from the compact condition and its learned particle.

The dataset has 5,376 training paths, 896 validation paths and two groups of 896 test paths. It covers both renderers and five aspect ratios including portrait. The 16:9 frame maps supply the subject weights at every ratio. The masks use the requested aspect. The [archive](coverage.bin.gz) contains the 16 inputs and eight measured masses per path with a fingerprint of the source models and subject moments. This avoids depending on exact floating-point agreement between graphics drivers during retraining.

Playback maps bounded log durations to positive times, normalizes them and inverts the cumulative curve using a monotone cubic. The slope agrees across adjacent segments. Each end eases through 9.9% of the transition. There is no per-frame readback or search for a better path.

### Did timing improve?

Each of the 896 test cases uses a new ordered pair draw from the held-out set. Compare the same generator output with and without Pace, using the player's end easing on both. At each of the seven interior eighths, measure the absolute difference between the incoming fraction and elapsed fraction. At halfway, for example, 80% revealed gives a 30 percentage point error. The last column averages the largest forward change in subject coverage over one eighth of each path. Each row covers 112 cases.

| Effect | Mean screen error | Mean subject error | Largest subject step |
| --- | ---: | ---: | ---: |
| Wave | 17.4% → 6.9% | 18.3% → 8.4% | 39.9% → 21.1% |
| Spiral | 16.9% → 7.4% | 18.6% → 8.7% | 34.3% → 21.2% |
| Honeycomb | 19.3% → 7.2% | 20.1% → 8.8% | 46.8% → 22.0% |
| Fireflies | 20.2% → 7.6% | 20.7% → 8.9% | 49.4% → 21.0% |
| Wormhole | 16.0% → 7.5% | 17.5% → 8.5% | 35.3% → 21.4% |
| Ribbons | 17.9% → 6.7% | 18.5% → 7.7% | 40.5% → 19.4% |
| Ink | 20.6% → 8.8% | 21.0% → 9.7% | 49.2% → 23.2% |
| Folds | 19.2% → 7.2% | 19.7% → 8.5% | 45.0% → 23.8% |
| **All** | **18.4% → 7.4%** | **19.3% → 8.7%** | **42.6% → 21.6%** |

Using the independent *Electric Reef* music inputs with a second draw from the same held-out pairs gave 18.3% → 7.4% for screen error, 19.2% → 8.8% for subject error and 42.3% → 21.7% for the largest subject step. These tests measure the spatial reveal, using still pictures to define the weights. They exclude motion inside the two scenes, ripples in the sampled textures and light from the particle streams. The [live renderer checks](../tools/crossings.mjs) exercise both worlds together.

### Does the difference survive compositing?

We ran the [offline comparison](../tools/lab/motion.mjs) through the twelve scene pairs and effects in the film. It cycles through the three musical excerpts with a new style per pair and uses 91 positions over three seconds. Capture the composited images at 320 × 180, including particle light and refraction. For each frame pair take the mean absolute RGB change on the 0–255 scale. Peak, 95th percentile and total change are computed per transition and then averaged.

| Renderer | Average peak | Average 95th percentile | Total change | Lower peak |
| --- | ---: | ---: | ---: | ---: |
| WebGL | 7.081 → 4.582 | 6.655 → 4.402 | 164.227 → 216.059 | 12 of 12 |
| Canvas | 7.887 → 4.519 | 7.431 → 4.128 | 182.966 → 204.534 | 11 of 12 |

The timing network cut the average peak by 35% in WebGL while increasing total movement. One Canvas spiral, Dahlia to Iris, went from 5.009 to 5.083. This is a small directed sample with fixed scene pictures. The viewer's animated subjects add their own movement. Run `npm run lab:crossings`, then `node tools/lab/motion.mjs` and `CANVAS=1 node tools/lab/motion.mjs`. The capture GPU and WebP encoder may affect exact values.

## What failed in training

We compared discriminator inputs, temporal gain, latent width, seed and training duration across [60 trials](crossing-results.txt). The asterisk marks the selected run. A single output for each cue let two generators almost ignore the latent style even when their overall alignment looked excellent.

| Fixed cue diagnostic | One sample | Group of eight |
| --- | ---: | ---: |
| Segue variation relative to the examples | 0.084 | 0.975 |
| Segue alignment of one output to the central response | 0.988 | 0.679 |
| Pace variation relative to the examples | 0.157 | 1.078 |
| Pace alignment of one output to the central response | 0.891 | 0.644 |

Variation measures the mean absolute change when swapping style at the same condition, divided by that change in the examples. One means the overall distances match. It cannot prove that every style is present. A generator that always plays the average gets high single-output alignment. Averaging eight outputs and comparing their center to the expected central response gives 0.930 for Segue and 0.797 for Pace. The single-output correlations with mismatched cues are 0.006 and −0.001.

For a fixed condition, the discriminator sees the mean of eight draws, the first two deviations and the standard deviation of each output. For motion we also give it the change in the condition, mean change in outputs and dispersion of that change. Each example keeps its style between the two times. The generator sees the same learned prior row at both times. The time gap is one music tick for Legato and a sampled 3.5–16.1% of a path for the spatial gestures, clipped at the beginning.

Every selected path model improved on its single-time, eight-sample baseline for both validation score and held-out velocity error. The latter is the mean absolute error of the two-time change divided by the mean magnitude of the example change. Legato went from 0.340 to 0.261. Six path winners also had a longer training budget, so the comparison with those winners combines two changes. The [ledger](crossing-results.txt) includes equal-budget runs. Holding the latent fixed reduced the mean change between evaluations to 37–41% of what a fresh draw each time would have produced for the paths and 16% for Legato.

Every 100 steps we measure a fixed validation set. We reject nonfinite scores and checkpoints with peak absolute output at or above 2.35. The score is `W1 + 0.11 spread_error + 0.47 center_error + 0.085 velocity_error`. W1 averages sorted projection distances over the eight axes and 64 fixed random directions. The [audit](audit_crossings.py) checks the selected state against the stored validation score and reevaluates it on held-out conditions. The validation score picks the winner, with fewer training steps breaking ties. Projected distances never update parameters.

## Staying responsive without kicking the camera

[Memory](../src/radio/memory.js) tracks bass, midrange, treble and attack over 71 ms, 238 ms and 1.59 seconds. The [encoder](memory.mjs) replays *Night Drive* and *Midwinter Waltz* at 30 Hz both directly and through the monitor filter. It splits each track by current frame time at 75% and 87.5%. Both versions of the same time stay together. The causal history can include previous frames across a split boundary. Training also includes synthetic rests, isolated tones, held chords, starts and stops.

| Music input | Pairs of frames |
| --- | ---: |
| Training including augmentation | 8,748 |
| Validation | 876 |
| Holdout | 876 |
| Separate *Electric Reef* replay | 3,840 |

*Electric Reef* is held out as a music input for these eleven models. It was used to play the scenes for the offline image profiles. The original [Crossings score](../tools/crossings_score.py) is reserved for playback and testing. No playback from the user's machine was used as training data.

Small lights and individual plucks get the fast attack. [Larger forms](../src/radio/motion.js) interpolate adjacent states, blend a slower response into those attacks and accumulate speed continuously. A rare emphasis can follow a new onset above 0.74 after the onset dropped below 0.42. It requires a level above 0.28 and both the measured surge and onset contrast above 0.72. It is disabled for the first 0.91 seconds and for 6.4 seconds after a hit. A held note cannot keep retriggering it.

The [kick test](../tools/gestures.mjs) compares four ticks before and after 56 scored attacks in *Electric Reef*. Across 16 seeds the small-light bass signal rose on all 56 attacks. The body signal rose on all 56 in direct playback and at least 55 with filtering. Its largest single-tick change was at most 32.4% of the largest fast-light change. This measures control signals. The [renderer test](../tools/radio.mjs) separately checks that each music network changes the pixels in every general scene.

### Comparing in-scene motion

We replayed all 45 scenes at 30 Hz with matching seeds, audio, renderer, timestamps and 320 × 180 buffers. After two seconds of lead-in each scene has four measured seconds of silence and eight of music. Average the RGB channels in 4 × 4 blocks. Count a large change if more than 4% of those channel values change by more than 45 out of 255 since the last frame. Skip the first difference because the acceleration comparison uses three frames. This leaves 359 measurements per scene. These are separate tests of movement within a scene. They do not include transitions.

| Matched WebGL replay | Large changes in 1.5 | Large changes in 1.6 | Mean across scenes of the 99th percentile absolute second difference |
| --- | ---: | ---: | ---: |
| Bazzite Radeon 760M, *Crossings*, seed 4106 | 859 / 16,155 | 72 / 16,155 | 8.92 → 5.89 |
| Intel Arc, *Electric Reef*, seed 6711 | 826 / 16,155 | 75 / 16,155 | 9.19 → 5.89 |

A fast intentional movement can exceed the threshold. A still picture would ace it. We use the counts alongside the measured attacks, visual review, live frame tests and the per-scene report.

## Repeating the experiments

From the repository root use the environment in [Reproduce locally](README.md#reproduce-locally), Node 24, Chromium with hardware WebGL and the score prerequisites. To check the shipped models without training, run the following.

```sh
npm ci
mkdir -p build
python3 -B -m tools.score
python3 -B -m tools.night_drive
python3 -B -m tools.electric_reef
node training/memory.mjs
node training/reveals.mjs --restore
python3 -B training/audit_crossings.py
python3 -B -m unittest discover -s training
node tools/gestures.mjs
```

To retrain the eleven selected runs, keep the original `models` in place for the archive check. Use the generated music inputs and archived path measurements from above.

```sh
python3 training/crossings.py --out build/retrained --names segue
python3 training/crossings.py --out build/retrained --temporal 4.8 --names legato honeycomb fireflies
python3 training/crossings.py --out build/retrained --temporal 6.4 --steps 8200 --names wave spiral ink wormhole ribbons folds
python3 training/crossings.py --out build/retrained --steps 8200 --names pace
python3 training/audit_crossings.py --models build/retrained
```

Two independent runs in the pinned CPU environment matched all eleven selected binaries and their JSON metadata byte for byte. To retrain the entire ledger, use an empty candidate directory. The full sweep runs sequentially here. Each row is independent.

```sh
tail -n +2 training/crossing-results.txt |
while read -r name trial pack gain latent seed steps metrics
do
  python3 training/crossings.py --names "$name" --pack "$pack" --temporal "$gain" \
    --steps "$steps" --latent "$latent" --seed "$seed" --out "build/candidates/${trial%\*}" || exit 1
done
python3 training/audit_crossings.py --compare build/candidates
```

### Measure fresh reveals

The following commands exercise the current renderers and held-out pair split. Use `ANGLE_BACKEND=gl` if the machine uses OpenGL. `--compare` gives the player numbers, including end easing. `--compare --linear` isolates the learned clock without end easing. Small differences are expected across GPUs, drivers and scene revisions.

```sh
node tools/build.mjs --qa
python3 training/audit_crossings.py --write-split build/crossing/pairs.json
measure_scene_maps() {
  for seed in "$@"
  do
    MAPS=1 SEED="$seed" LEAD=91 TICKS=850 OFFSET=12 node tools/motion.mjs build/qa/index.html "build/crossing/gl-$seed.json"
    CANVAS=1 MAPS=1 SEED="$seed" LEAD=91 TICKS=850 OFFSET=12 node tools/motion.mjs build/qa/index.html "build/crossing/canvas-$seed.json"
  done
}
measure_scene_maps 4106
node training/reveals.mjs --compare
node training/reveals.mjs --compare --linear
```

For a new training cycle, run the next three commands in a scratch checkout. They **replace** `src/transitions/subjects.json` and `training/coverage.bin.gz`. The two training seeds supply five spatial moments per renderer and scene. Seed 8831 supplies validation frames. With 4106 these make 2,160 small frame maps, six frames for each seed, renderer and scene. The shipped measurements came from development renders with the selected path models. If those models change, regenerate the archive and retrain Pace last.

```sh
measure_scene_maps 19 232 8831
node training/subjects.mjs
node training/reveals.mjs --record
```

The earlier [scene profiles](../src/transitions/scenes.json) came from the 1.5.0 QA player. To regenerate those inputs, repeat `SEED=19 LEAD=91 TICKS=850 OFFSET=12 PROFILES=1 node tools/motion.mjs /path/to/1.5.0/build/qa/index.html build/crossing/profile-19.json` with seeds 232 and 8831 in separate files. In a scratch checkout, `node training/profiles.mjs build/crossing/profile-*.json` replaces the scene profiles. Changing them affects the router and all eight paths.

### Compare motion and frame times

Build 1.5.0 in a separate checkout with `npm ci` and `node tools/build.mjs --qa`. Point `PREVIOUS` at its absolute QA HTML path. Use the current tools for both replays. For the Intel run change the three exports to `SEED=6711 SCORE=electric-reef OFFSET=23`.

```sh
python3 -B -m tools.crossings_score
export SEED=4106 SCORE=crossings OFFSET=19
node tools/motion.mjs "$PREVIOUS" build/before.json
node tools/motion.mjs build/qa/index.html build/after.json
node tools/motion-report.mjs build/before.json build/after.json
DENSE=1 node tools/crossings.mjs
WIDTH=2560 node tools/benchmark-crossings.mjs
export PIECES=stardust,octopus,iris,medusa,ferro,stardust,mirage,cuttle,silks
WIDTH=2560 node tools/benchmark-crossings.mjs
WIDTH=2560 COLD=1 node tools/benchmark-crossings.mjs
```

[The benchmark](../tools/benchmark-crossings.mjs) uses a separate graphics queue readback at each of the first five frames to expose upload and shader stalls. It drains only once per batch for steady-state times. The cold variant uses the short gallery duration and omits lookahead. [The cadence test](../tools/cadence.mjs) instead opens the offline production file and sends actual Y keyboard events through a rotation. It counts draw submissions using browser animation timestamps. Use `npm run build` followed by `WIDTH=2560 node tools/cadence.mjs`. These figures exclude physical TV scanout.

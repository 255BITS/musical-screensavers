# ParticleGAN in Midwinter Express

Antiphon has **569 trained generators** in the full player. The Steam file carries 203 scene, audio and choreography networks, five action symbols and one brush. The full player adds 316 letter generators and 44 more networks for movement and light. Each scene uses a subset. The 457 point and motion generators use `GANTrainer.step`. The other 112 use ParticleGAN's components for conditional training.

We replayed the 555 games from Gravity with [ParticleGAN 0.19.0](https://github.com/HyperGAN/ParticleGAN/releases/tag/v0.19.0) and kept the [0.18.1](https://github.com/HyperGAN/ParticleGAN/releases/tag/v0.18.1) performer when a candidate failed the validation or coverage checks. Each released model identifies its recipe and source commit. Nothing optimizes the generator or its particle table after training. Projected error, wire coverage and the example plots are measurements.

Download the [interactive plots](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/reindeer.html) or open [the local file](../previews/reindeer.html) to see all 2,048 lights. Show the target, highlight strays, change the distance limit, or turn the projection axis.

![Original checkpoint, 1.0 release and ParticleGAN reindeer from 1.1](../previews/reindeer.png)

The [Overtones tab in the local comparison](../previews/reindeer.html#overtones) also shows the result of giving the reindeer 9,500 steps. The chosen checkpoint moved from step 3,600 to 8,900. At a distance limit of .036, lit outline rose from **97.06% to 97.62%** and lights near the wire rose from **91.50% to 95.02%**. Projected error fell from .01059 to .00987. Both ParticleGAN recipes gave the same weights in the longer matched run. Use `node tools/check-coverage.mjs` to verify all three tabs against the ledger and the player.

## Titles made of the picture

[A ParticleGAN for every scene](grafts.md) learns strands of that scene’s own picture and paints the song title with them. The notes also cover the figures that appear at a musical peak, and what did not work.

## Antiphon

[Follow a beat through 53 scenes](antiphon.md). One more conditional ParticleGAN listens to note spacing. It decides how far the gesture should travel and which part of the picture can answer. The study includes the six training runs, a replay with the timing inputs silenced and measurements of how much of the frame brightens together.

## Overtones experiments

[Hear the same networks that move the picture](overtones.md) and [compare training lengths on a fixed musical gesture](conditioning.md). The 1.12 library is the reference for the comparisons. [Follow a single stroke through training](letterpress.md#a-failure-you-can-count) to see how a mark can lose a whole bar even when all 2,048 particles are distinct.

### What did the longer training buy?

[![The Billow validation curves with both selected steps marked](../previews/steps.png)](../previews/steps.html)

Download [When to stop training](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/steps.html) and open it offline. Search for a network or type a character, then move along the curve in 100-step increments. **View picks** goes back to the steps the two trainers chose. **Matched budgets** holds both hardware and time in training steps fixed.

All 555 returning networks got a fresh run with at least twice the previous budget. **454** chose a checkpoint beyond the previous budget and **424** had a lower validation error. The first round took 4,167,300 training steps. Another 348 candidates took 4,618,000 steps, including four long Samara experiments. [The ledger](renewal.json) keeps every comparison. We accepted **292 replacements**, retained 263 earlier fits and added 13 new ones.

| Family | Games | Picked later | Lower validation error | Replaced | Gravity test W₁ | First refit | Released |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Drawings | 29 | 28 | 20 | 16 | .00994 | .00931 | .00943 |
| Motion and directors | 106 | 27 | 65 | 29 | .03191 | .03129 | .03162 |
| Musical response | 2 | 2 | 2 | 2 | .03209 | .03024 | .02638 |
| Transitions and titles | 96 | 81 | 81 | 82 | .01847 | .01754 | .01590 |
| Letters, controls and brush | 322 | 316 | 256 | 163 | .00986 | .00938 | .00949 |

**Picked later** and **Lower validation error** describe the first refit. **Replaced** includes winners from subsequent experiments. The last three columns give median projected error on independent examples. Compare within a row. The units and the number of dimensions change between tasks. Among the 292 replacements, 231 reduced this error and 61 increased it. For example a [better distributed stroke](letterpress.md#did-the-new-letters-still-have-holes) can be worth a small increase in average error.

For the two musical responses, median combined test error fell from .06554 to .05887. For transitions and titles it fell from .06204 to .05875. The combined score also considers how the generated motion follows the cue. [The export checks](conditioning.md#checking-the-export) vetoed two of the 84 initially chosen replacements in this family. A test result can veto a release, so these are descriptive results for this library.

More time and a different critic both matter. On the [18 same-machine controls](conditioning.md#a-same-machine-check-across-the-player), swapping ParticleGAN versions alone left every byte of the chosen weights unchanged. The [split-input studies](conditioning.md#does-it-have-less-error) exercise a part of the newer training code that really did change.

Run `npm run lab:steps` to rebuild and test the page from the ledger, [validation readings](validation.json.gz) and released weights. To regenerate the readings from saved training directories, pass `--runs build/study --baseline build/gravity-library --record` to `node tools/steps/bundle.mjs`. Each candidate directory must have its ledger name. Include the [paired controls](conditioning.md#a-same-machine-check-across-the-player) in `matched/` and `paired/`.

### How large are the networks?

Each generator has two hidden layers, with 32 or 48 units apiece. The [player](../src/transport/network.js) reads the generator and its learned input table directly. For instance a letter has 1,218 weights and biases plus 4,096 values for the positions of 2,048 particles in latent space. The whole export takes 21,264 bytes. The 569 exports range from 17,452 to 62,652 bytes each. Together they hold **1,036,054 weights and biases** and **2,887,680 latent values**, or 15,700,360 bytes including headers before compression. Training also uses a discriminator that stays off the player.

### Choosing a device

Time the games you actually plan to train. On a shared workstation the stag and jellyfish both ran faster with a single CPU thread. They have small batches, narrow layers and thousands of short operations. Launch and synchronization costs matter. The table shows **training steps per second** on an ordinary point drawing and a director whose critic compares different performances of the same music.

| Game | Batch | Warmup | Measured | CPU | RTX A6000 #1 | RTX A6000 #2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stag | 64 | 32 | 128 | 19.91 | 10.95 | 12.16 |
| Medusa, answer | 64 | 12 | 64 | 4.38 | 3.40 | 3.26 |

These are short, simultaneous trials with other applications running. A previous trial measured 15.80, 9.36 and 9.80 for Stag and 3.60, 2.79 and 2.73 for Medusa. Do not use these as peak rates. Both devices used the same PyTorch 2.16.0 CUDA 13.2 build for timing. The exported fits used the pinned CPU environment. The [benchmark](device_bench.py) builds the actual training games, includes sampling and batch transfers, synchronizes at both timing boundaries and discards the weights. It omits validation and export.

```sh
export PYTHONPATH="$PG19" OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1
export CUBLAS_WORKSPACE_CONFIG=:4096:8
for game in stag medusa
do
    python -B training/device_bench.py cpu --game "$game"
    python -B training/device_bench.py cuda:0 --game "$game"
done
```

The default `--fraction 0.025` limits this benchmark's PyTorch CUDA allocator. It does not reserve a fraction of runtime or cap device-wide memory. Peak tensor allocation was 33.0 and 34.5 MiB respectively. A CUDA context and driver overhead use additional memory. We shared both GPUs for the [large conditional style checks](style_audit.py) and [printing checks](ink_audit.py), where many distance calculations can run together. The game workers needed no cross-machine gradient synchronization.

For the slower split-input Hammer experiment, [compare the two recipes and both training lengths](hammer.md). It includes an opt-in CPU benchmark that checks the outputs of the inner loop against the pinned PyTorch implementation.

### Splitting training between machines

Each game fits an independent generator and particle table. We can distribute entire games and keep the exact batch size, opponent and music stream for each one. Each worker needs the same revision, [Python environment](#reproduce-locally), [masks](#reproduce-the-lettering) and reference data. Use [the input checks](reference.py) to compare the recorded data before fitting. Hardware differences can still change floating point results.

For example, extract the previous release and divide the 96 transition and lettering games in two. Run one numbered shard on each machine with the same options. Use the same shard count and, if provided, the same ordered list of names. Add `--list` to inspect the exact jobs without starting a fit.

```sh
# After preparing the 111 matrices and font masks below
python -B training/reference.py --extract
python -B training/reference.py --all --verify
python -B training/renew.py --baseline build/gravity-library --groups crossings \
    --shard 0 --of 2 --out build/worker-a
python -B training/renew.py --baseline build/gravity-library --groups crossings \
    --shard 1 --of 2 --out build/worker-b
```

Each completed game leaves its weights, JSON training report and a small `.done` receipt. Bring those three files together in the worker's folder on the collecting machine. Then run

```sh
python -B training/renew.py --baseline build/gravity-library --groups crossings \
    --collect build/worker-a build/worker-b --out build/candidates
```

Collection only verifies and copies. It checks each job's recipe and options, the selected step, the full training budget and both file digests. Identical copies count once. Conflicting copies stop the transfer. The destination receives each receipt last. Use `--partial` while workers are still running, then repeat without it to check that every requested job is present. To move a queue, collect with `--partial` into a new worker directory, stop the old worker and run the same training command there without `--collect`. A completed fit is verified and skipped. An unfinished game starts again from its seed.

We use the default double budget for marks, motion, crossings and response. Run the point drawings as a separate group with `--groups points --factor 2.5` for both training and collection. Across Gravity's 555 networks these budgets total 4,167,300 steps before comparisons. [Selection](compare_renewal.py) compares whole generators against Gravity in a separate directory. A successful transfer says nothing about which one will look better.

## Gravity in 1.12

[Gravity](gravity.md) measures the weight of each letter's particles and feeds the proposed motion into two more networks, first in neighbouring pairs and then across a word. A second set learns how that movement bends light and excites the played section of a song. See the failed rotation trial, the retrained discriminator, the same phrases played with the coupling removed and the effect of changing just the music, light or mass.

## Lightwriting in 1.11

[Lightwriting](lightwriting.md) adds 28 conditional generators for the placement, light, strokes, phrasing, reflections, surfaces and movement of titles and holiday greetings. The study includes a matched test of motion across adjacent cues and a check of what happens if the networks hear the wrong music or see the wrong light.

[A wider alphabet](letterpress.md) adds 128 trained characters. See why a degree sign can have 2,048 different particles and still lose most of its thickness. The [visual comparison](../previews/degree.svg) shows the points straight out of the generator. For a different failure, follow the [thin bar under the o in №](../previews/numero.svg) through two changes to GAN training.

## Afterimages in 1.10

[Read the experiments and reproduction steps](afterimages.md) for the new music, transition, point and movement generators. Five controlled comparisons isolated the largest source of the improvement in spacing. When the discriminator could see local density, the generator learned to spread points more evenly. The [complete table](critic-trials.txt) includes a control that exposes only the squared coordinates.

## Did the GAN collapse?

The original reindeer retained its shape and all 2,048 positions were distinct. **We saw uneven coverage and, in some experiments, a real training stall.** The data do not establish wholesale [mode collapse](https://graphics.stanford.edu/courses/cs348n-22-winter/PapersReferenced/Tutorial%20Goodfellow%20Generative%20Adversarial%20Networks%201701.00160.pdf#page=35). Distinct points can still cluster heavily, so we measure the fit in both directions.

* **Outline lit** is the proportion of 8,192 equally spaced locations along the clean drawing with a generated light within 0.036 model units.
* **Lights near the outline** is the proportion of generated points within 0.036 of any line segment. The radius is three times the standard deviation of the per-coordinate training noise. The figure spans about two units.
* **Projected W1** compares positions after projecting both clouds onto a line, sorting them and matching their ranks. We average over 71 test directions and 49,152 fresh target points. Smaller is better. This is sensitive to density, including overrepresented parts of an outline.

Here are the reindeer results for this seed. For the controlled 3,800-step comparisons the architecture, initial weights, learned prior initialization, batch size, validation points and test set were fixed.

| Training | Selected step | Outline lit | Lights near the outline | Projected W1 |
| --- | ---: | ---: | ---: | ---: |
| 1.0 GAN checkpoint | 1,400 of 2,400 | 90.52% | 67.53% | 0.02283 |
| 1.0 with separate refinement | +700 of 1,400 | 97.52% | 88.04% | 0.00519 |
| Stock recipe, independent batches | 3,500 of 3,800 | 88.56% | 67.09% | 0.02121 |
| Earlier decay, independent batches | 3,200 of 3,800 | 90.83% | 70.46% | 0.02276 |
| **1.1 earlier decay, stratified batches** | **3,600 of 3,800** | **97.06%** | **91.50%** | **0.01059** |

The new GAN places more lights close to the drawing. The 1.0 refinement still has lower projected error and covers 0.46 percentage points more of the outline. These are measurements of the raw generator at its learned inputs, before animation, depth, perspective, blur or bloom. They are single-seed experiments with parameter choices informed by the tests. They are not an independent benchmark of the library.

## What the extra 1,400 steps did in 1.0

The [old exporter](https://github.com/255BITS/musical-screensavers/blob/v1.0.0/training/train.py#L350-L435) saved a GAN checkpoint every time its validation score improved. It then ran a separate Adam optimizer on the same generator weights and latent rows. The discriminator was no longer part of those updates.

Think of casting the particles' shadows onto a ruler. Each step drew 4,096 fresh targets and projected them and the 2,048 generated lights onto 16 evenly spaced directions with a random rotation. It sorted the marks on each ruler and compared each light to the two corresponding target ranks. That let points on overcrowded sections move toward gaps without a hand-assigned match. This is a form of [sliced optimal transport](https://openaccess.thecvf.com/content_cvpr_2018/papers/Deshpande_Generative_Modeling_Using_CVPR_2018_paper.pdf#page=4). The loss combined squared error, 0.047 times absolute error and a 0.00028 penalty for drifting from the original latent rows.

**The old exporter allowed up to 1,400 extra steps.** Only the star selected the last checkpoint. The gift selected 300 extra steps and the reindeer 700. Eight of 13 generators already met the 0.022 projected-error limit before refinement. Mean test W1 went from 0.33147 at initialization to 0.01926 after GAN training and 0.00374 after that separate pass. The goal was a cleaner silhouette on a TV. Version 1.1 removes the pass entirely.

## What changed inside the GAN training run

[train.py](train.py) keeps the same 2 → 32 → 32 → 2 generator, 2,048 learned inputs, 2 → 32 → 32 → 1 critic and 64-example batches. Each optimization step is a call to [GANTrainer.step](https://github.com/HyperGAN/ParticleGAN/blob/03ab6ad137bbc519f9ebe3217d55690718a15888/particlegan/training.py). The [upstream loss](https://github.com/HyperGAN/ParticleGAN/blob/03ab6ad137bbc519f9ebe3217d55690718a15888/particlegan/_unified_v20/loss.py) has its own coupling and transport terms. For these outlines the unmodified ParticleGAN trainer owns every update.

1. **Show the whole wire more often.** Split cumulative arc length into equal-probability intervals. Draw a random position inside each, shuffle the order, and add the same small scatter as before. For two-stream clouds, sample along both streams. Some runs start with 128 ordinary random batches or keep four independent draws per batch. None of this matches a generated point to a training target.
2. **Settle the network gradually.** Start the recipe's cosine decay at 32% of its run. Set its learning rate floors for network and prior to 5.5% of their starting rates. The reindeer comparison shows that the schedule alone did little.
3. **Check for premature cooling.** Where the measured updates stalled, test a smaller value of the existing `rhbi_thermal_tau` parameter. This changes when the recipe scales down learning. It leaves the loss, critic, optimizer and model format in place.
4. **Select an actual GAN checkpoint.** Every 100 steps, evaluate 48 projections on 16,384 independent target samples. Among finite outputs inside the 1.35 coordinate limit, keep the lowest validation error. Evaluate the selected generator once on the separate 71-direction test. Reject a 2D export above 0.022. The complete training history and selected step are in each model's JSON.

### Reproducing a stall

The ribbon gives a short, matched experiment. Both runs used the same 3,800-step budget, 60 stratified and four independent draws, zero prior noise and seed 0. Only the cooling threshold changed. “Rows moved” counts learned inputs with a maximum absolute coordinate change above 0.000001 during the previous 100 steps.

| Step | Threshold | Recorded scale | Rows moved | Recent prior gradient RMS | Validation W1 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | Both | 1 | 1,958 | 0.00734 | 0.054266 |
| 200 | 0.084 | 0.000001 | 1,155 | 7.46 × 10⁻⁹ | 0.052929 |
| 200 | 0.021 | 1 | 1,950 | 0.00492 | 0.056043 |
| 400 | 0.084 | 0.000001 | 50 | 7.51 × 10⁻⁹ | 0.052769 |
| 400 | 0.021 | 1 | 1,959 | 0.00747 | 0.029416 |

The [controller](https://github.com/HyperGAN/ParticleGAN/blob/03ab6ad137bbc519f9ebe3217d55690718a15888/particlegan/_t1_coupling/critic.py#L393-L464) can scale gradients down to one millionth when its residual estimate suggests the samples have settled. Here the outer shape still needed work. The default run eventually moved again but never produced a checkpoint within the coordinate limit. This locates one reproducible failure in this application. With the smaller threshold the selected GAN checkpoint scored 0.01046 on the independent test at step 3,700. The same setting worked for the crystal and sparks. It does not show that every early plateau has the same cause.

There was also a different failure with the native noisy prior. With `--sigma .012` the [trainer chooses another update path](https://github.com/HyperGAN/ParticleGAN/blob/03ab6ad137bbc519f9ebe3217d55690718a15888/particlegan/_unified_v20/prior.py#L1697-L1735) for the two-dimensional points. The snowman scored 0.01930 and 94.19% of lights were close to a line, yet only 60.47% of the drawing was lit. Its lights had concentrated in small clusters. The selected 1.1 run with independent warmup batches and zero prior noise scored 0.00970 with 97.47% of the drawing lit. Inspecting both directions caught a problem the aggregate score missed. The original run used the Bazzite CPU. A repeat on the laptop with the same budget, sampler, seed and library versions lit 59.09% of the drawing with 94.34% of lights near a line and W1 of 0.01940. The clustering repeated even though the weights differed.

## Where do the clumps come from?

[Switch to the snowman](../previews/reindeer.html#snowman) in the interactive comparison. Each panel shows 2,048 distinct points on the same scale. The left panel is an independent sample of the noisy drawing with seed 2367. The center and right panels are unmodified generator outputs.

![Independent sample, clumped snowman and selected model](../previews/snowman.png)

[measure.py](measure.py) checks the exported weights and original test error, then compares the full learned table to a fresh, equally sized draw from the target distribution. It uses three Euclidean distance ratios. Each denominator is measured with an independent target sample of that same size in place of the generated cloud. We average the ratios over four pairs of random samples.

* **Target → G** averages the distance from each target to the closest generated point. Large values flag holes.
* **G → target** measures the reverse distance. Large values flag generated points away from the data.
* **Spacing** divides the median distance to the closest *other* generated point by the corresponding median in the control. Small values flag crowding.

A ratio near 1 means a measurement is similar to independent random sampling. A low reverse distance can coexist with poor coverage. These are diagnostics for the raw table. The running screensaver interpolates latent inputs and adds music, motion and lighting.

| Generator | Target → G | G → target | Spacing | Projected W1 |
| --- | ---: | ---: | ---: | ---: |
| Snowman, rejected noisy prior | 4.032 | 1.372 | 0.141 | 0.01930 |
| Snowman, selected | 1.494 | 1.464 | 0.960 | 0.00970 |
| Reindeer | 1.644 | 1.492 | 0.928 | 0.01059 |
| Train | 1.157 | 0.915 | 0.496 | 0.07564 |
| Cat | 1.150 | 0.915 | 0.469 | 0.06833 |
| Fire | 1.108 | 0.887 | 0.440 | 0.05217 |
| Water | 1.229 | 0.911 | 0.368 | 0.05693 |
| Aurora | 1.174 | 0.933 | 0.549 | 0.06363 |
| Snow | 1.218 | 0.956 | 0.444 | 0.07021 |

**The learned inputs themselves bunched up.** In the rejected snowman the median nearest-neighbor spacing of the latent rows fell to 3.7% of its initial value. In the selected model it retained 43.4%. Replacing the rejected model’s inputs with their original values while keeping its generator fixed increased output spacing to 3.748 times the reference. That also raised W1 to 0.06328 and scattered lights far from the drawing. This test helps locate the problem. It would make a poor repair.

The higher-dimensional generators also tend to concentrate samples. The water model retained 56.1% of its original latent spacing. Resetting its inputs increased output spacing from 0.368 to 0.611, with projected W1 worsening from 0.05693 to 0.10014. These are measured trade-offs in this setup. Neither unique rows nor a low aggregate error can rule out missing modes.

### Two follow-up trials

* The crystal lit 87.10% of the drawing with 93.07% of lights near a line. Using 64 stratified draws and extending training to 5,200 steps lowered W1 from 0.01083 to 0.01044, but lit only 85.61% with 90.53% near a line. The release keeps the 3,800-step run.
* For water we stratified each of the eight independent factors that produce a training example and independently shuffled each factor within the batch. With the same 2,400-step schedule this Latin hypercube experiment lowered W1 to 0.05643. Target → G rose to 1.234 and spacing fell to 0.358. The release keeps independent draws.

The 13 two-dimensional generators in 1.1 all passed the 0.022 test limit. Their mean W1 was 0.01051 and the ten line drawings ranged from 87.10% to 100% lit. Each motion generator improved on initialization, but these higher-dimensional errors have a different scale.

## Music and whole scenes in 1.2

Five new ParticleGANs learn joint distributions of four sound measurements and eight visual controls. We train on synthetic examples from [dynamics.py](dynamics.py). Each independent driver covers its range within a minibatch, with a different permutation per driver. Only `GANTrainer.step` changes the networks and particle table. We select among checkpoints from that run by validation W1 and a bound on extreme outputs.

At runtime [listen](../src/score.js) compares the first four outputs of all 1,536 learned rows to the sound. It draws two rows without replacement with weights proportional to `exp(−distance² / temperature)`, interpolates a short way between their input codes and evaluates the generator again. This makes a close musical match more likely while letting the same chord lead to different gestures. These five generators train on synthetic data. See the [1.5 experiments](#electric-reef-in-15) for the later use of measured audio.

| Model | What its eight controls drive | Input dimensions used | W1, 6 inputs | W1, 8 inputs | Spacing, 6 → 8 |
| --- | --- | ---: | ---: | ---: | ---: |
| Overture | Scene preference, duration, dissolve, color and energy | 8 | 0.08526 | 0.08396 | 0.408 → 0.469 |
| Vantage | Camera position, direction, range and travel time | 6 | 0.10659 | 0.12087 | 0.452 → 0.576 |
| Mischief | The tabby's intent, gaze, lift, paw, head and tail | 8 | 0.09575 | 0.09794 | 0.392 → 0.440 |
| Carillon | Attack weight, sparkle, sweep, color and decay | 6 | 0.07603 | 0.07861 | 0.416 → 0.444 |
| Verse | Motif, writing direction, timing, palette and movement | 8 | 0.11081 | 0.11087 | 0.440 → 0.477 |

Each run had 4,000 GAN updates. All ten exported candidates produced 1,536 distinct output rows. Eight inputs helped the spacing and target coverage of Overture, Mischief and Verse with little change in W1. Six inputs gave a closer fit for Vantage and Carillon. The chosen spacing ratios still range from 0.416 to 0.477. The generated rows are closer together than independent draws from the synthetic distribution. These are single-seed comparisons, and we used the reported measurements to choose among configurations. They do not establish that every mode is covered.

### Where repetition came from

* **Reading a single output.** In 1,000 quiet draws, one control from Verse left both ends of a 16-slot list unused. A joint reading of hand, direction and color reached both ends. We also removed a duplicate snowflake slot. [The test](../tests/score.test.mjs) checks all 15 shapes and nine lake messages separately under quiet, bass-heavy and bright conditions.
* **Repeating whole visits.** A two-scene cooldown could still leave the railway returning on every third visit. To keep the selection musical, Overture ranks the eligible scenes. The selector first rules out an exact repeat of a recent sequence if it can, while guaranteeing the first tour and a bounded wait. The [comparison](../tools/variety.mjs) holds seeds and input timing fixed and switches off only that loop check for the control.

`npm run check:variety` simulates 24 seeds × 80 visits per condition. It counts every position at which the previous six scenes were immediately repeated in order, so overlapping windows count. In this run the check reduced those matches from 327 to 0 in silence, 299 to 0 under bass and 57 to 0 under treble. With the same beat and level, changing from bass to treble changed the first 24 transitions for all 24 seeds. These results leave room for longer loops and natural returns to a favorite scene.

### Three new outlines

| Model | Selected GAN step | W1 | Lights near outline | Outline lit |
| --- | ---: | ---: | ---: | ---: |
| Dove | 4,600 of 5,200 | 0.01077 | 96.04% | 96.73% |
| Sleigh | 3,000 of 3,800 | 0.00930 | 91.26% | 99.50% |
| Stocking | 3,800 of 3,800 | 0.00734 | 95.65% | 98.51% |

The first dove run used 3,800 steps and all 64 draws stratified from the start. It lit 90.64% of the outline with 85.60% of lights near the wire. A longer schedule with 128 independent warmup batches and 60 stratified draws thereafter lit 97.39%, with 93.41% near the wire. The selected 64-draw version kept more lights on the contour while covering nearly as much of it. No extra loss or position correction follows any of these runs.

## The holiday programs in 1.3

The five scores each use a 12-output director, three eight-output movement fields and a 2D point generator. [The catalog](../src/holidays/catalog.js) pairs the models. [The sampler](seasonal.py) gives each director its own musical correlations and each field its own distribution of gestures or positions. A director learns four sound measures alongside eight controls. [Movement](../src/holidays/direction.js) samples the director at phrase boundaries and steers the opening gesture as the first audio arrives. The GPU evaluates the movement fields alongside the other networks each frame.

### Input width and crowding

We trained both six- and eight-input versions of all 20 directors and fields. We used 4,200 steps for each director and 3,200 for each field, a stratified batch of 64, seed 601 for the synthetic draws and seed 0 for the trainer. Every candidate produced 1,536 distinct outputs. [compare_inputs.py](compare_inputs.py) ranks a pair by the lower value of `validation W1 × (target → G) / min(1, spacing)^0.35`. This penalizes gaps and crowding when choosing between finished checkpoints. The score never feeds gradients into training. The W1 below is measured on separate test samples.

| Mean across 20 models | Test W1 | Target → G | Spacing |
| --- | ---: | ---: | ---: |
| Six inputs | 0.09584 | 1.173 | 0.479 |
| Eight inputs | 0.09578 | 1.144 | 0.510 |
| Released widths | 0.09531 | 1.145 | 0.512 |
| Same released generators, initial inputs | 0.13831 | 1.178 | 0.693 |

Eight inputs reduced target gaps in 18 pairs and increased spacing in 15 pairs. The score selected six inputs for `carousel` and `plumage` and eight for the others. Output spacing in the release ranges from 0.464 to 0.580 of the independent control. All 20 learned input tables also became more crowded, retaining 51.5% to 88.4% of their initial median spacing. Substituting the initial inputs in memory increased mean output spacing and worsened test W1 on every model. These single-seed runs show local clustering. Unique outputs alone cannot diagnose or rule out a missing mode.

There was a separate source of visible repetition. With one repeating musical cue, 125 of 128 seeds followed the Christmas Day opener with the same scene. Giving the holiday director a vote alongside Overture brought that count to 78. [The variety test](../tools/variety.mjs) now measures the order of the four remaining scenes. The same cue produced 18 of the 24 possible orders, silence produced 20 and varying music produced all 24.

### The five outlines

Each selected GAN checkpoint produced 2,048 distinct points. The radius is 0.036 and the clean contour has 8,192 test locations, as above.

| Model | Selected GAN step | W1 | Lights near outline | Outline lit |
| --- | ---: | ---: | ---: | ---: |
| Carol | 3,100 of 4,400 | 0.00830 | 98.68% | 99.23% |
| Dial | 4,400 of 4,600 | 0.01192 | 95.21% | 93.97% |
| Sunrise | 4,300 of 4,600 | 0.00943 | 99.56% | 96.94% |
| Heart | 3,800 of 3,800 | 0.00595 | 100% | 98.78% |
| Butterfly | 7,900 of 8,400 | 0.00820 | 92.04% | 98.29% |

The dial reproduced the cooling stall. At step 1,000 with `--tau .021`, just 5 of 2,048 prior rows moved by more than 0.000001 in the previous 100 steps. The gradient scale was 0.000001 and recent prior gradient RMS was 7.2 × 10⁻⁹. With only the upstream threshold changed to `--tau .00525`, 1,969 rows moved, the scale was 1 and the RMS was 0.00521. Over the same 4,600 steps, test W1 fell from 0.02501 (rejected) to 0.01192. Extending training to 8,400 steps lit 94.68% of the contour but dropped the fraction of points near it to 93.95%. We kept the shorter run. Two other tests changing warmup or stratification lit less than 89%.

The first butterfly used 5,000 steps, 128 warmup batches and a threshold of 0.021. It lit 97.45% of the contour with 88.92% of lights near it. Extending the schedule, doubling warmup and lowering the threshold together improved both measurements. These runs do not isolate any one change. All five exports contain only the selected ParticleGAN weights and learned inputs.

To repeat the paired experiment, use the environment below and separate candidate directories.

```sh
for z in 6 8; do
  python3 training/dynamics.py --names musicbox midnight woodchuck courtship equinox --latent "$z" --steps 4200 --stratified --out "build/trial-$z"
  python3 training/dynamics.py --names carousel gilt streamer skyline cascade confetti pelt burrow catkin plumage petal lantern meadow nectar monarch --latent "$z" --steps 3200 --stratified --out "build/trial-$z"
done
python3 training/compare_inputs.py --six build/trial-6 --eight build/trial-8
python3 training/measure.py --initial-prior --names musicbox midnight woodchuck courtship equinox carousel gilt streamer skyline cascade confetti pelt burrow catkin plumage petal lantern meadow nectar monarch
```

## Music visuals in 1.4

The [20 pieces](../src/radio/catalog.js) share a library of twelve movement fields. Each piece uses three in parallel and has its own director. A separate director, `setlist`, steers which piece comes next. That makes **33 new ParticleGANs**.

[The training examples](radio.py) pair four sound measurements with eight related controls. A rising phrase might change a camera tilt, spread the flock and speed up the next turn. We generate these examples from random factors with a separate set of correlations for each piece. The movement fields learn other joint distributions, such as the inclination, position and velocity of an orbit. At playback, the director responds to a few seconds of music. [Twelve shorter envelopes](../src/radio/meter.js) can drive individual keys and other details as soon as the sound changes. The trained models supply the choices and motion parameters. Geometry, physics, shaders and the renderer turn them into the picture.

### Short sessions and musical variety

A whole rotation plays every piece once, so counting a full rotation can hide a poor opening selection. In [8,192 simulated launches](../tools/variety.mjs) with fixed angles for the five pieces in each group, the least common opener appeared **1.20%** of the time and the most common appeared **14.58%**. This was a bias in how the player interpreted two outputs. We kept the same checkpoint. At the start of each rotation, the [playlist](../src/radio/playlist.js) now takes a pair of independent draws per group, turns one by a quarter turn and adds them to choose a fresh orientation. With the same seeds, opening shares ranged from **4.31% to 6.02%**. A perfectly even selection would give 5% each.

In a second test we held the opening seed, beat and level fixed, swapped the bass and treble values and counted the groups chosen for the next five pieces. The sequence differed for **125 of 128 seeds**. Of the 640 choices per condition, the light group appeared 103 times with bass and 276 with treble. Instruments and machines appeared 287 times with bass and 210 with treble. Run `npm run check:variety` on the `v1.4.0` tag to repeat both tests on the original 20 pieces. The cues are synthetic. These counts measure the behavior of the player, including its history rules.

### Paired training runs

We used a batch of 64, stratified the eight factors independently and trained the two input widths for the same number of steps. As in 1.3 the score uses validation W1, coverage and spacing to choose between completed ParticleGAN runs. [All 33 pairs](music-widths.txt) include both test errors, both directions of the distance check and the relative spacing. The `z` column records the width in the release.

| Mean across 33 roles | Test W1 | Target → G | G → target | Spacing |
| --- | ---: | ---: | ---: | ---: |
| Six inputs | 0.10079 | 1.178 | 0.949 | 0.465 |
| Eight inputs | 0.09975 | 1.148 | 0.947 | 0.493 |
| Released widths | 0.09948 | 1.151 | 0.948 | 0.494 |
| Released generators with their initial input tables | 0.14422 | 1.192 | 1.064 | 0.719 |

The selector kept six inputs for `garden`, `keys`, `metropolis`, `ferro`, `impact`, `circuit` and `braid`. The other 26 use eight. In the rounded results, eight inputs gave smaller target gaps in 32 pairs and larger spacing in 23. The selected runs reduced mean test W1 from **0.40078 at initialization to 0.09948**.

**There is still clustering.** All 66 candidates produced 1,536 distinct outputs each. The released models have only 45.4% to 58.5% of the median nearest-neighbor spacing of independent target samples. The learned input tables retained 49.2% to 81.5% of their initial spacing. Putting the initial inputs back in memory increased output spacing and worsened test W1 on every model. This suggests that learning the particle table contributes to both the fit and the crowding. These single-seed tests cannot rule out missing modes. No spacing correction or separate optimizer runs after the GAN.

We ran both widths of each pair on the same CPU. We used an AMD Ryzen AI Max+ for `helix`, `metropolis`, `pendulum`, `marbles`, `ferro`, `impact`, `braid`, `overtone`, `caustic`, `silks`, `circuit` and an Intel Core Ultra for the rest. On a repeat of the six-input `setlist` on the other CPU, test W1 changed from 0.10193 to 0.10211. Both selected step 2,800. Rechecking the same 66 exported checkpoints on both machines reproduced the entire comparison table at the printed precision.

Use the Python environment described below. These commands train both candidates for every role.

```bash
directors=(setlist orrery pulsar rings stardust redshift medusa shoal garden murmuration dunes keys pendulum turntable metropolis marbles silks prism ferro helix terrain)
fields=(drift orbit tide pinion calyx strata machined impact circuit braid caustic overtone)
for z in 6 8; do
  python3 training/dynamics.py --names "${directors[@]}" --latent "$z" --steps 3800 --stratified --out "build/music-$z"
  python3 training/dynamics.py --names "${fields[@]}" --latent "$z" --steps 3200 --stratified --out "build/music-$z"
done
python3 training/compare_inputs.py --six build/music-6 --eight build/music-8 --music
python3 training/measure.py --names "${directors[@]}" "${fields[@]}"
python3 training/measure.py --initial-prior --names "${directors[@]}" "${fields[@]}"
```

The last two commands read the released weights. Pass `--models build/music-6` or `--models build/music-8` to measure one of the new candidate sets.

## Electric Reef in 1.5

Two new generators take the **current music as input**. They run together at 30 Hz in all 36 music visuals. The [player](../src/radio/response.js) interpolates between learned input rows over several seconds. It feeds each generator six style coordinates plus the same [16 measurements](../src/radio/features.js) from the current sound. These are twelve frequency bands, the beat and edge detectors and the changes in low and high energy relative to their recent averages.

* **Downbeat** uses its eight outputs for four short accents and their direction, shear, color split and rebound. The iris contracts, an octopus changes its grip and the eclipse throws arcs along the limb.
* **Afterglow** controls temperature, twist, focus, stretch, tilt, color separation, shadow depth and the length of a wake. Slower envelopes carry these between notes.

The two generators are 22 → 48 → 48 → 8 networks. Each has a learned table of 1,536 six-dimensional inputs. The 16 measurements bypass that table. [PGN3](../src/neural.js) stores the learned rows and generator parameters. The artwork, surfaces and envelope times are authored. The GANs generate motion and color controls.

### What they heard during training

We ran the original waltz and *Night Drive* through the playback analyzer. [The encoder](phrases.mjs) splits each score in time, using the first 75% for training, the next 12.5% for validation and the last 12.5% for testing. The same moment with and without the live meter filter stays in one split. This gives 5,256 training, 876 validation and 876 test observations at 30 Hz. Adjacent frames and the two versions of a moment are correlated. A third score, *Electric Reef*, was written after checkpoint selection.

Each batch contains 32 observations from the training scores, 16 with frequency bands boosted or dropped, eight sparse attacks or silence and eight draws from a [playback calibration histogram](calibration.json). For that one calibration, the Bazzite helper supplied meter levels during playback. We pooled them by low, middle and high energy, onset and rising bass. We discarded groups with fewer than eight observations. Each of the 81 remaining rows holds a weight (rounded square root of the count, capped at 32) and 16 five-bit means. There is no sequence, timestamp, recording or song identifier in that file. The installed player does no training or logging.

[The training code](response.py) defines a distribution of visual gestures for each sound. For instance, a bass attack favors displacement over fine glints, but the shape of the rebound can vary. Six independently drawn factors vary the target gestures. The discriminator sees the same musical condition with real and generated gestures. We use the component API of ParticleGAN `unified_v20` to keep that pairing through the discriminator and generator updates, including the learned prior, critic penalty, losses and learning-rate schedule.

### Did the music squeeze out the randomness?

**Yes, in the first runs.** The single-gesture critics learned to recognize a good response to each sound, yet the generators largely ignored their style inputs. To test this, hold the music fixed, change the learned row and measure the mean absolute movement in the eight outputs. Divide by the corresponding movement between two target gestures at that same sound. A ratio near 1 is the desired amount of variation.

We changed what the critic could see. With two gestures it saw their average and signed difference. A second variant exposed the absolute difference as well. With four or eight gestures it saw their mean, two individual deviations and 2.5 times the per-channel standard deviation. Every group shares one sound. The critic can now reject a batch of nearly identical performances, even when the average looks convincing.

| Held-out audio, six style inputs | Selected step | Projected W1 | Alignment | Shuffled | Variation |
| --- | ---: | ---: | ---: | ---: | ---: |
| Downbeat, single | 3,900 | 0.04753 | 0.994 | 0.000 | 12.1% |
| **Downbeat, eight** | **5,600** | **0.02096** | **0.900** | **0.007** | **105.4%** |
| Afterglow, single | 4,500 | 0.08266 | 0.990 | 0.000 | 8.7% |
| **Afterglow, eight** | **2,300** | **0.04322** | **0.776** | **−0.001** | **94.9%** |

Alignment averages the eight Pearson correlations between predictions and the gesture at zero target style, over 1,536 sampled observations. Shuffling breaks the pairing by rolling the predictions. The loss of some alignment as variation increases is expected. The released models each gave 1,536 distinct gestures at every fixed condition checked. Their mean effective covariance ranks were 3.98 and 3.95 out of eight. These tests check for neglect of the music or the style input. They cannot prove all modes are present.

[All 20 trials](response-results.txt) use seed 0, 6,000 steps and 64 audio observations per step. Larger groups cost more generator evaluations. Every 100 steps we rank finite checkpoints with peak magnitude below 2.4 by validation W1 plus 0.11 times mean channel-wise relative variation error plus 0.39 times the error of the eight-draw mean against the central gesture. These measurements only select intact checkpoints. Both winners use six style inputs and eight gestures per sound.

### A new score

On *Electric Reef*, the selected models gave alignment of **0.909 and 0.779** against shuffled values of −0.006 and −0.002, with **103.7% and 95.8%** of target variation. This is one new composition, with 3,840 observations across the direct and filtered versions. Run `python3 training/audition.py --reef` after encoding the scores to repeat this test.

[The playback test](../tools/gestures.mjs) also follows the actual JS envelopes over 16 different styles. The two four-on-the-floor sections have 56 kicks. We compare the four ticks from 33 to 133 ms after each kick to four from 167 to 67 ms before it. In this run every kick increased the bass accent for every style. With simulated meter filtering its mean rose from 0.40 to 0.84. This measures the control signal on a known score. It says nothing about Bluetooth or display latency.

### Directors and movement fields

The 16 additional [scene directors](radio.py) draw half their sound keys from 410 slow phrase measurements on the training portions of the two original scores. Random combinations cover the rest. Six new movement fields model cilia, reaching arms, skin pigment, solar filaments, facets and viscous flow. The same procedure as in 1.4 selected the input width for each of these 22 generators. [All 44 candidates](reef-widths.txt) are measured against the same reference distributions for their role.

| Mean across 22 roles | Test W1 | Target → G | G → target | Spacing |
| --- | ---: | ---: | ---: | ---: |
| Six inputs | 0.09433 | 1.211 | 0.917 | 0.456 |
| Eight inputs | 0.09486 | 1.198 | 0.917 | 0.478 |
| Released widths | 0.09387 | 1.199 | 0.917 | 0.477 |
| Released generators with initial input tables | 0.15854 | 1.246 | 1.014 | 0.642 |

The chosen spacing ratios range from 0.384 to 0.611. Some local crowding remains. Resetting the learned rows increased spacing and worsened the fit. The release uses the original rows from the selected GAN checkpoints.

### Repeat the comparisons

Install the Python requirements below. Encode all three scores as in the next section, then run these commands in Bash. The output directories are separate from the shipped models.

```bash
directors=(eclipse vitrail comb mirage octopus moonbell manta cuttle trefoil harmonograph bloom lava agate iris mosaic julia)
fields=(cilia tendril chromatophore corona facet viscous)
for z in 6 8; do
  python3 training/dynamics.py --names "${directors[@]}" --latent "$z" --steps 3800 --stratified --out "build/reef/z$z"
  python3 training/dynamics.py --names "${fields[@]}" --latent "$z" --steps 3200 --stratified --out "build/reef/z$z"
  for trial in solo:1 pairs:2 distance:2 quartet:4 octet:8; do
    extra=()
    if [[ $trial == distance:2 ]]; then extra=(--distance); fi
    for name in downbeat afterglow; do
      python3 training/response.py --name "$name" --latent "$z" --pack "${trial#*:}" "${extra[@]}" --out "build/reef/${trial%:*}/z$z"
    done
  done
done
python3 training/compare_inputs.py --reef --six build/reef/z6 --eight build/reef/z8
python3 training/audition.py --compare build/reef
```

## Crossings in 1.6

Why does an octopus seem to appear all at once in a spiral? The center opens first. That can reveal most of the animal before the blades have crossed much of the screen. `pace` learns to spend more time there from a set of measured reveals. [Try the comparison](https://github.com/255BITS/musical-screensavers/releases/download/v1.6.0/crossings-lab.html). Drag to 1.43 seconds. The jellyfish, octopus, spiral, cue and latent draws match across both panes. Only the timing network changes.

[![Jellyfish to octopus with the learned clock on the left and the same spiral without the clock on the right](../previews/crossings-lab.webp)](https://github.com/255BITS/musical-screensavers/releases/download/v1.6.0/crossings-lab.html)

We trained eleven new conditional ParticleGANs across [60 trials](crossing-results.txt). `segue` chooses a type of transition, eight networks draw the paths and particle streams, and `pace` assigns time along those paths. A separate model called `legato` follows the weight of the music inside the 36 general scenes. In 896 held-out transitions, adding the timing network reduced the mean error in how much of the subject was visible from 19.3 to 8.7 percentage points. All eight effects improved on this measure.

The first router and clock experiments lost most of their variation at a fixed cue. Showing the discriminator eight gestures for one cue recovered that variation. Comparing two times with the same style also helped the moving generators. The [experiment log](crossings.md) covers these failures, how the models were selected, which parts are authored, the limits of the tests and how to repeat them.

## Now Playing in 1.7

The progress ribbon follows two clocks. The player reports elapsed seconds. The [Counterpoint network](../models/counterpoint.json) draws the movement around that position. A bass phrase can bend the ribbon and a cymbal can light up its beads without moving the marker forward in the song.

[Counterpoint](../src/transport/counterpoint.js) runs the same conditional ParticleGAN at nine positions across the screen. All nine use a common row from its learned prior, interpolated to another row over several seconds. The sixteen input conditions are six values from the current scene profile, four fast and four slower music measurements, onset contrast and horizontal position. The profile follows the learned clock through a crossing. The eight outputs shape vertical displacement, separation, bead radius, twist, color balance, light, strand spacing and emphasis. Two scan lines of the [transition field](../src/transport/cue.js) bring the new artwork in at different positions.

### What failed in training

A generator can follow every change in the music while ignoring almost all of its own style inputs. In our single-draw trial, alignment with the center of the desired response distribution reached **0.994**, but the change induced by swapping learned rows at a fixed cue was just **7.8%** of the reference change. This is evidence of conditional collapse in that run. Counting distinct outputs alone would have missed it.

We trained [six candidates](counterpoint-results.txt) from seed zero. The discriminator sees the cue and, for packed runs, statistics across independent draws of the same cue. The temporal version also sees the change from the preceding sample while each style stays fixed. The [training examples](crossings.py) define a distribution of movements that depend on the scene and music. They are synthetic choreography driven by measured spectra. Only the adversarial game updates the generator and learned prior.

| Draws per cue | Temporal scale | Steps | Validation score ↓ | Held-out variation | Held-out motion error ↓ |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 5,000 | 0.15988 | 0.078 | 0.212 |
| 8 | 0 | 5,000 | 0.06748 | 1.027 | 0.411 |
| 4 | 2.4 | 5,000 | 0.05528 | 1.040 | 0.245 |
| 8 | 4.8 | 5,000 | 0.04800 | 1.073 | 0.153 |
| 8 | 3.6 | 8,200 | 0.04452 | 0.959 | 0.139 |
| **8** | **4.8** | **8,200** | **0.04281** | **1.027** | **0.106** |

Variation is the ratio of average absolute differences between two styles to the same statistic for the training distribution. A value near one is desirable. Motion error is the mean absolute difference between predicted and target changes divided by the mean absolute target change. The 3.6 trial used eight latent dimensions. All others used six. The [existing validation score](crossings.py) combines projected distribution error, spread, center and motion error. The lowest score selected **step 7,700**. No weights or prior rows were refined afterward. These comparisons describe one seed.

### Did it listen to the music?

The training pool has 1,480 ordered scene pairs, with 250 reserved for validation and 250 for evaluation. The [meter encoder](memory.mjs) uses early sections of *Night Drive* and *Midwinter Waltz* plus synthetic rests, attacks and chords for training. Later sections of those scores supply validation and evaluation. Both filtered and direct measurements stay on the same side of the split. The full *Electric Reef* score is held out from this network.

On *Electric Reef*, alignment was **0.851** and fell to **−0.008** when the same predictions were assigned to the wrong cues. Changing only the music while retaining the scene, position and latent row produced **99.4%** of the reference change in magnitude. Variation was 1.040, the speed ratio was 0.993 and the motion error was 0.110. The 384 learned rows gave 384 distinct outputs at the fixed test cue. On the separate held-out excerpts, keeping the same row between adjacent samples produced **12.2%** of the movement caused by switching rows every frame. These tests measure the exported network before the viewer's smoothing and do not measure artistic preference.

Run [the audit](audit_counterpoint.py) after encoding the meter data. Its default mode checks the exported model against the selected validation and held-out measurements. To repeat the comparison, train once per row in [the results file](counterpoint-results.txt) with the listed `--seed`, `--latent`, `--pack`, `--temporal` and `--steps` values. Use `--names counterpoint --out build/counterpoint/TRIAL` with a different folder per row, then run `python3 training/audit_counterpoint.py --trials build/counterpoint`. The asterisk marks the winner.

## Title choreography in 1.9

The [new player](../src/transport/phrase.js) uses the same trained letter and Calligraphy checkpoints as 1.8. No weights, particle coordinates or training objectives changed. The title uses Noto Serif Display throughout a session. The other alphabet handles prompts and notices. Each point of a readable title keeps moving, including during a scene change. There is no stationary copy of the name underneath.

Calligraphy samples nine positions across the line. The difference between the spread and fringe channels helps choose the entrance. The points can leave a scene emblem, lift from the progress ribbon or gather in two eddies. The eight interpolated channels shape the path of each stroke. A stronger attack can lift a wave through the letters. During a crossing the same learned reveal that moves the scenery sweeps light through the line.

The renderer controls when to perform. It measures each attack relative to the recent level, waits for a musical accent and sets a deadline for quiet sections. A title normally clears in about eight seconds. A long name can use two phrases before a rest of at least 19 seconds. Playback controls can recall the title immediately. The full name stays available to the host throughout. The [tests](../tests/phrasing.test.mjs) feed the actual scene cues through the player, verify that all three paths occur and compare rendered points against the letter generators.

The [fractal camera](https://github.com/255BITS/musical-screensavers/blob/v1.14.0/src/radio/infinity.js) is analytic. The trained director selects a spiral, and the motion and audio networks steer the lens and light. In local coordinates around a repelling fixed point `a` of `z² + c`, one iteration is `D(p) = 2ap + p²`. Each dive goes from `Dᵏ(p)` to `p`. Transporting the tangent through those same iterations matches velocity at the join. Subtracting the fractional turn from the iteration count keeps the colors aligned. This lets the renderer reuse a small coordinate range without losing the filaments as the dive continues. The hyperbolic mosaic moves by a symmetry of its tiling. The [graphics test](../tools/check-infinity.mjs) holds the music and director still and compares both ends of the move with a midpoint.

## Particle lettering in 1.8

Pause the [film](https://github.com/255BITS/musical-screensavers/releases/download/v1.8.0/now-playing.mp4) as the train gives way to the jellyfish. On one side of *Electric Reef* the letters are still gold. On the other they have changed shape. Each letter gives up a few of its own particles. Their destinations come from the trained points of the incoming face.

There are three parts to this effect.

* **The points.** We trained [one 2D GAN per mark](letterpress.py) using Noto Serif Display SemiBold and Noto Sans Display SemiBold. Each face has 94 printable ASCII glyphs plus an advance for spaces. Play, Pause, an empty heart, a full heart, the bin and the brush have six more independent generators. Each stores a learned prior with 2,048 rows and a generator with two 32-unit hidden layers. The [archive](../models/letterpress/alphabets.bin) stores the direct PGN1 weights and five layout numbers per glyph. The six common marks live in a separate [module](../src/transport/stamps.js).
* **The movement.** [Calligraphy](../models/calligraphy.json) takes the six interpolated scene descriptors, eight music measurements, onset contrast and position. Nine positions share the same slowly evolving style. The eight outputs control reach, lift, curl, spread, timing, sway, glints and loose particles. The incoming scene's director steers the miniatures while the transition field and the learned clock move the front across the lettering. The controls stay in the same place.
* **The drawing.** The [renderer](../src/transport/ink.js) deposits the points as small lights. Positions come from generator inference, including when the viewer reuses a cached exposure. The button silhouettes, text layout, colors and light kernels are authored. For joined scripts, characters outside the two alphabets, holiday lettering and tiny VU labels, the browser or a supplied outline provides the shape. The brush network scatters the visible points within its ink spans. Those runs do not have a separate GAN for each character. The date, title, subscription to player events and accessible button names are ordinary application data.

### Where thin strokes went

A discriminator that sees uniformly sampled ink sees very few examples of a hairline. A generator can place 2,048 different points inside a letter while dropping part of its stem. We tested extra emphasis on low-density strokes and mixtures of edge and interior samples. Edge examples include the inner edges of counters such as the hole in an O. Stratification over pixels in Morton order helps disconnected marks like Pause. The changes affect the **real training examples**. We keep the adversarial checkpoint with the lowest validation error in each fit and choose a whole fit by its coverage, precision and validation error. No optimization, snapping or rejection of individual outputs follows training.

The [manifest](../models/letterpress/marks.json) includes the selected step, real-data sampling parameters, validation history, independent projected W1, four PyTorch reference points and a digest for every mark. Its measurements answer different questions.

| Measure | What it checks |
| --- | --- |
| `coverage` | With each bounding box scaled to a 48 × 48 grid, what fraction of ink bins have a point in the same or a neighboring bin? A bin counts even at 12/255 mean ink so a thin stroke remains visible to the test. |
| `precision` | What fraction of points are at most one bin from ink on that grid? |
| `print_coverage` | How much of the intended ink survives the renderer's point budget at 55 px per em or at the size of an icon? We estimate the exposure before glow using four samples per output pixel. Each mask uses a 10% opacity threshold. |

Across the original 194 generators in 1.8, mean grid coverage was **98.87%**, mean precision **99.95%** and mean print coverage **99.87%**. The lowest print coverage was **98.23%** for the sans-serif closing bracket. The serif tilde reached **94.59%** on the square grid and **100%** at print size. The square test stretches this thin, wide mark vertically.

For the sans-serif **@**, uniform sampling reached 77.13% grid coverage and 74.85% print coverage. The selected fit reached 99.69% and 99.39% respectively. Its precision dropped from 100% to 99.56%. Both fits used 2,048 points.

The independent W1 is measured against the sampling law of that fit. Changing the mixture changes that law. The common grid and exposure compare all fits to the same original glyph. Full point counts or a good projected score alone cannot rule out a missing stroke.

### Did the music erase the style?

The [seven Calligraphy trials](calligraphy-results.txt) use the same music and scene splits as Counterpoint. The single-draw version aligned well with the target center, but retained only **10.1%** of the expected variation when swapping styles. Showing four draws at each cue and the change over time to the discriminator recovered the variation. We selected by the existing validation score.

| Trial | Draws | Temporal scale | Validation ↓ | Held-out variation | Held-out motion error ↓ |
| --- | ---: | ---: | ---: | ---: | ---: |
| Solo | 1 | 0 | 0.16488 | 0.101 | 0.186 |
| Packed | 8 | 0 | 0.06470 | 1.018 | 0.375 |
| **Quartet** | **4** | **3.2** | **0.04603** | **1.040** | **0.170** |
| Eight | 8 | 3.2 | 0.04674 | 1.068 | 0.150 |

Step **8,100 of 8,200** won. On the unseen *Electric Reef* track, alignment with the reference responses was **0.809** and dropped to **−0.030** after shuffling the cues. Changing the music alone produced **102.2%** of the reference change. All 384 learned rows gave distinct outputs at a fixed cue. On held-out passages, keeping a row between neighboring samples produced **11.5%** of the displacement caused by drawing a fresh row each time. These are tests of the trained function before the viewer adds its timing and display rules. See [the training distribution](crossings.py) and [the audit](audit_counterpoint.py).

### Music and motion

The [1.10 replay](afterimages.md#keeping-the-beat-without-a-jump) covers three music excerpts with all 53 scenes. It includes the failed attempt to slow the fins in Shoal and the separate check for missed beats.

The short attack from `downbeat` still reaches local highlights on the current analysis tick. Larger shapes follow a second envelope. It compares the current attack with about 150 ms of recent sound, then eases the change into the slower movement from `legato`. The player can send a fresh accent between two regular updates. Light on the manta's wings, the sun's reflection under the flock and the lit edges of the dunes answer the beat locally. In the fastest moving scenes we also changed the near-camera geometry, filtered distant details and separated lights on the newest spectrum row from motion of the terrain.

In [the score replay](../tools/gestures.mjs), with the monitor filter and 16 seeds, all **56 scored bass hits per seed** raised the short envelope. The weakest run raised the large-form response on 55 of 56. Mean lift in the body channel increased from 0.1021 to 0.1131 over 1.7. The largest ratio of peak body change to peak light change fell from 0.318 to 0.254. These measure the envelopes. They exclude audio-device latency.

We also compared two builds in Chromium with WebGL on a Radeon 760M. Both render the same frames at 320 × 180, 30 Hz. Average each color channel over 4 × 4 blocks. Count a large change when more than 4% of those channel values move by over 45 on a 0–255 scale between frames. A fast intentional movement can also cross that threshold.

| Matched replays | Comparisons | 1.7 large changes | 1.8 large changes |
| --- | ---: | ---: | ---: |
| 45 scenes, one seed and score | 16,155 | 75 | 6 |
| Four fast scenes, three seeds and scores | 4,308 | 231 | 16 |

The second set includes the four corresponding scenes from the first. On the full pass, the average of per-scene median channel changes moved from 2.97 to 2.87. The average 99th percentile of the absolute second difference fell from 5.89 to 5.62. The [graphics checks](../tools/radio.mjs) also mute each musical network separately at a fixed instant and verify its contribution in all 36 music scenes.

To compare releases, build each revision's QA file separately with `node tools/build.mjs --qa`. Keep the older one in `build/previous.html`. In the new checkout, use the same GPU for both passes.

```sh
npm run check:gestures
node tools/motion.mjs build/previous.html build/previous.json
node tools/motion.mjs build/qa/index.html build/current.json
node tools/motion-report.mjs build/previous.json build/current.json
```

For the four-scene comparison, set `PIECES=redshift,vitrail,metropolis,terrain` and repeat both replays for each combination of `SEED`, `OFFSET` in seconds and `SCORE` below. Generate the other scores with `python3 -m tools.night_drive` and `python3 -m tools.crossings_score`.

| Seed | Offset | Score |
| ---: | ---: | --- |
| 6711 | 23 | electric-reef |
| 1109 | 41 | night-drive |
| 9117 | 7 | crossings |

### Reproduce the lettering

Prepare the masks once with Pillow 13.0.0 and FreeType 2.14.3. The [preparation script](letterpress.py) checks the SHA-256 values of both Noto files. Pass `--font-dir` if they are elsewhere. The read-only audit needs just NumPy and the prepared masks. The training step uses both checkouts from [the pinned environment below](#reproduce-locally).

```sh
python3 -m pip install Pillow==13.0.0
python3 training/letterpress.py --prepare
python3 training/letterpress.py --audit
PYTHONPATH="$PG18" python3 training/letterpress.py --release --recipe unified_v20 --out build/letterpress
PYTHONPATH="$PG19" python3 training/letterpress.py --release --recipe unified_v21 --out build/letterpress
python3 training/letterpress.py --pack --out build/letterpress
node tools/quills.mjs
```

The [audit](letterpress.md#reproduction) measures all 322 archived generators and checks the shape of every detached stroke in the music titles. It works without PyTorch. The training runs used several CPU families. Their results can differ in the last bits and, over many steps, produce different fits.

`--release` reads each selected recipe from the shipped reports and verifies the output digest. For a shorter check, add `--names roman77 grotesk64 bin` to the training run and omit the pack step. To share a full run across processes, give each worker a different `--shard` from 0 to N−1 and the same `--of N`. Pack only after every shard has finished. To compare fresh fits, use separate output directories, omit `--release`, and pass their directories to `--alternatives` when packing. Packing rewrites the released archive, reports and symbol module in the checkout.

## Reproduce locally

Use a separate Python environment from the repository root. The fits use CPython 3.14, PyTorch 2.15.0 CPU, NumPy 2.5.5 and deterministic initialization. Use Node.js 24.11.1. Recording fresh readings also needs `libfftw3f.so.3`. Small differences in floating point arithmetic can change the winning checkpoint. Use a Git checkout containing the v1.12.0 commit. For a source archive or a shallow clone, supply a separate v1.12.0 tree with `--baseline`.

The [source check](train.py) fingerprints the ParticleGAN package. Keep both releases available so an older game still gets its original implementation. These commands create new checkouts inside the ignored build directory.

```sh
python3 -m pip install -r training/requirements.txt
npm ci
mkdir -p build
export PG18="$PWD/build/pg18" PG19="$PWD/build/pg19"
git clone https://github.com/HyperGAN/ParticleGAN.git "$PG19"
git -C "$PG19" checkout --detach da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8
git -C "$PG19" worktree add --detach "$PG18" 03ab6ad137bbc519f9ebe3217d55690718a15888
export ATEN_CPU_CAPABILITY=avx2 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
```

The quickest way to replay the experiment uses the [seven original meter captures](meters.json.gz). They contain 18 readings per audio window of the project's own scores. Overtones itself stays out of these batches. Rebuild the inputs first, then run the second command on every worker after transferring them.

```sh
python3 -B training/reference.py --all --frozen
python3 -B training/reference.py --verify --all
```

[The recorder](reference.py) replays the old alphabet, movements and transition selector in a temporary copy. It verifies 16 matrices of audio features, 64 matrices of interaction and timing examples and 31 matrices for the attack and string networks before publishing them to `build`. It also checks the fixed phrase table. All three sets must agree before a new recording can replace an earlier one.

To test the whole audio path, synthesize the seven pieces again and omit `--frozen`. The default Gravity performance uses the original [recording of the gestures](../tools/gravity-cues.json.gz). Different FFTW plans can round individual readings differently. In one fresh run the Lightwriting WAV was byte-identical and three of its 50,616 meter readings still differed by .0001. The recorder caught the discrepancy in `memory-lightwriting.bin`. The frozen option avoids that source of drift.

```sh
for score in score night_drive electric_reef crossings_score afterimages lightwriting gravity
do
    python3 -B -m "tools.$score"
done
python3 -B training/reference.py --all
python3 -B training/reference.py --verify --all
```

The [player's meter recordings](gravity.md#replaying-the-experiments) can replace six of the synthesized readings with `--recorded`. The Christmas waltz still needs its local meter file with that option.

[reproduce.py](reproduce.py) checks the SHA-256 of each exported network, reads its training record and prints the commands. It trains only with `--run`. Use `--group points`, `--group motion`, `--group response`, `--group crossings` or `--names` for a subset. The complete run covers 247 generators and takes many hours. The [322 type and action marks](#reproduce-the-lettering) have a separate recipe. Keep the original models in place during reproduction.

```sh
node training/antiphon.mjs
python3 training/reproduce.py --v20-source "$PG18" --v21-source "$PG19" --names bolt shoal hammer fluke antiphon
python3 training/reproduce.py --v20-source "$PG18" --v21-source "$PG19" --run
python3 training/outline.py --models build/retrained
python3 training/audition.py --models build/retrained --reef
python3 training/audit_arrangements.py --all --models build/retrained
python3 training/audit_crossings.py --models build/retrained
python3 training/audit_counterpoint.py --models build/retrained
python3 training/audit_counterpoint.py --name calligraphy --models build/retrained
python3 training/measure.py --models build/retrained
python3 training/audit_lightwriting.py --lightwriting --models build/retrained
python3 training/audit_inertia.py --models build/retrained
python3 -B -m unittest discover -s training
```

For the motion trials, use the procedure in [Afterimages](afterimages.md). [Crossings](crossings.md) also explains how to collect fresh footage for the timing and relay experiments. The trained models can be audited directly by omitting `--models build/retrained` after generating the audio inputs.

To reproduce just the first 400 steps of the ribbon comparison, start in a fresh checkpoint directory. The two plans have different checkpoint names. Omitting `--until` resumes to the full budget.

```sh
for tau in .084 .021; do
  python3 training/train.py --names ribbon --steps 3800 --strata 60 --warmup 0 --tau "$tau" \
    --until 400 --trace --checkpoints build/ribbon-probe --out build/ribbon-probe
done
```

For a read-only comparison using the shipped weights, run the first two commands below. The second holds the generator fixed and substitutes its initial inputs. Its last column measures spacing in the learned input table relative to initialization. The remaining commands recreate the rejected snowman and the two additional trials in separate output folders.

```sh
python3 training/measure.py
python3 training/measure.py --initial-prior --names stag snowman swell express
python3 training/train.py --names snowman --steps 1800 --warmup 0 --strata 64 --sigma .012 --out build/noisy
python3 training/outline.py --names snowman --models build/noisy
python3 training/measure.py --names snowman --models build/noisy
python3 training/train.py --names crystal --steps 5200 --strata 64 --out build/longer
python3 training/outline.py --names crystal --models build/longer
python3 training/dynamics.py --names swell --steps 2400 --stratified --out build/stratified
python3 training/measure.py --names swell --models build/stratified
```

[outline.py](outline.py) reopens each exported 2D model, checks the digest, runs the generator, verifies its test W1 and measures the clean outlines. Use `python3 training/outline.py --names stag snowman --radius .024` to make the distance limit stricter. Smoke, sparks and ribbon are distributions with width, so they have no wire metric.

[dynamics.py](dynamics.py) trains 106 generators on joint distributions of motion, anatomy controls, audio response, lighting and layout. Each uses 1,536 latent rows of six or eight dimensions, two hidden layers of 48 and eight or twelve outputs. Validation and testing each use 80 random projections plus the coordinate axes. The cat's timing was studied from [Grendelkhan's slow-motion tabby](https://commons.wikimedia.org/wiki/File:Cat_yawning_in_slow_motion.webm). We animated an original articulated model and used synthetic gesture parameters for training. No footage is bundled.

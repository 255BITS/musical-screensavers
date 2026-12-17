# ParticleGAN in Midwinter Express

The saver runs 27 trained generators. Every model in 1.1 comes directly from the upstream [ParticleGAN v0.18.1](https://github.com/HyperGAN/ParticleGAN/releases/tag/v0.18.1) `unified_v20` trainer. Nothing optimizes the generator or its particle table after training. Projected error, wire coverage and the example plots are measurements.

Download the [interactive plots](https://github.com/255BITS/musical-screensavers/releases/download/v1.1.0/reindeer.html) or open [the local file](../previews/reindeer.html) to see all 2,048 lights. Show the target, highlight strays, change the distance limit, or turn the projection axis.

![Original checkpoint, 1.0 release and new ParticleGAN reindeer](../previews/reindeer.png)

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

[train.py](train.py) keeps the same 2 → 32 → 32 → 2 generator, 2,048 learned inputs, 2 → 32 → 32 → 1 critic and 64-example batches. Each optimization step is a call to [GANTrainer.step](https://github.com/HyperGAN/ParticleGAN/blob/03ab6ad137bbc519f9ebe3217d55690718a15888/particlegan/training.py). The [upstream loss](https://github.com/HyperGAN/ParticleGAN/blob/03ab6ad137bbc519f9ebe3217d55690718a15888/particlegan/_unified_v20/loss.py) has its own coupling and transport terms. GAN-only here means the unmodified ParticleGAN training algorithm owns every update.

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

The 13 released two-dimensional generators all passed the 0.022 test limit. Their mean W1 was 0.01051 and the ten line drawings ranged from 87.10% to 100% lit. Each motion generator improved on initialization, but these higher-dimensional errors have a different scale.

## Reproduce locally

Run in a separate Python environment from the repository root. The released weights use the pinned CPU builds and deterministic initialization. Different numerical libraries or processors can change which checkpoint wins.

```sh
python3 -m pip install -r training/requirements.txt
python3 training/train.py --out build/retrained --checkpoints build/gan-runs --trace
python3 training/outline.py --models build/retrained
python3 training/dynamics.py --names draft lace flight kindle cadence --out build/retrained
python3 training/dynamics.py --names bough filament --steps 4000 --out build/retrained
python3 training/dynamics.py --names frost veil swell flame drowse express village --steps 2400 --out build/retrained
python3 training/measure.py --models build/retrained
python3 training/test_measure.py
```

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

[dynamics.py](dynamics.py) trains the other 14 generators directly on synthetic joint distributions of motion, anatomy controls, audio response, lighting and layout. Each uses 1,536 six-dimensional latent rows, two hidden layers of 48 and eight or twelve outputs. Validation and testing each use 80 random projections plus the coordinate axes. The cat's timing was studied from [Grendelkhan's slow-motion tabby](https://commons.wikimedia.org/wiki/File:Cat_yawning_in_slow_motion.webm). We animated an original articulated model and used synthetic gesture parameters for training. No footage is bundled.

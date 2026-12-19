# What makes the little marks disappear?

A degree sign looked convincing at normal size. Zooming in on the raw generator showed that the ink had contracted to a hairline. Every one of its 2,048 points was different. A second case, the short bar under the o in №, needed a different fix.

[![An ink sample, a thin circle from the control and a thicker ring learned with radial cues. Each panel contains 2,048 points.](../previews/degree.svg)](../previews/degree.svg)

In the [offline lab](https://github.com/255BITS/musical-screensavers/releases/download/v1.11.0/crossings-lab.html), click **Lettering**, type **42°** and select **3 · °**. The grid shows the output of the released generator. The highlighted points are the ones the player uses at this size. Scrub to follow their movement and colour in the second pane. Try **№ 9** or **Cœur de mer** next.

## The thickness of a ring

The left panel is a stratified draw from the distribution of real ink. The other two show the network outputs at their learned inputs. All panels use the same scale. The radius is measured from the centre of the cropped mark in model coordinates. In an independent draw of 131,072 reference points, the standard deviation of the radius was 0.03999.

We compared a pair of training observations. Both start with the original two coordinates. The control adds two zeros. The second adds `0.24 cos(7r²)` and `0.24 sin(7r²)`, where `r² = x² + y²`. Moving across the stroke now produces a large change along the two extra channels. ParticleGAN sees the same transformation on real and generated examples, including in the recipe’s input statistics. We also tried putting radial features inside the critic alone. The [full results](rings.txt) include those exploratory runs.

Each pair used the same generator, prior and critic initializations, batch size of 64, 4,200 steps, cooling threshold of 0.00525 and 27% edge sampling. We used three different streams of real examples. These are paired trials with the same initial weights, so they measure sensitivity to the data stream.

| Training view | Radius SD in the picture | Grid coverage | Precision | Projected test W1 |
| --- | ---: | ---: | ---: | ---: |
| Two zero channels | 0.01134 | 88.72% | 100% | 0.010519 |
| Two radial channels | 0.03510 | 98.81% | 99.71% | 0.006737 |

Radius SD is for the pictured pair, stream 1729. The other columns are means over all three pairs. The thicker ring covered more ink in every pair, with a few more stray points. The earlier 55 px print test reported 100% coverage in **both** groups. A soft spot of light can conceal lost width. This is a specific loss of variation along the radius. It gives us evidence of undercoverage, without establishing a general collapse of the GAN.

## The little bar in №

A good score on the whole mark can hide an almost empty stroke. For this experiment we replayed only the particles available to the player at 32 px per em. We changed two things independently.

* **Stroke sampling** changes how often real examples come from small strokes. Starting with ink opacity, multiply the weight of each ink pixel by `max(0.10, local opacity) ** -b`. Local opacity is the mean in a 21 × 21 window. The control uses `b = 0` and the weighted runs use `b = 1.19`. In both cases 20% of the draws come from ink along edges.
* **Spatial channels** give the discriminator and input statistics four more observations. For each of x and y we append the sine and cosine of 8.25 times the coordinate, scaled by 0.24. The control receives four zeros. Both groups have a six-input critic.

All twelve runs used 4,300 steps, the same three real-data streams as the ring and the same initializations within each pair. The [trial log](strokes.txt) includes each selected step and the independent test score. The first three numeric columns below are means of per-run measurements.

| Stroke sampling | Extra channels | Fewest grains on a component | Weakest component covered | Whole mark covered | Passed W1 gate |
| --- | --- | ---: | ---: | ---: | ---: |
| Ordinary | Zeros | 3.3 | 51.72% | 95.08% | 3/3 |
| Ordinary | Spatial | — | — | — | 0/3 |
| Weighted | Zeros | 31.3 | 94.61% | 98.60% | 3/3 |
| Weighted | Spatial | 42.7 | 97.65% | 98.64% | 3/3 |

Sampling accounted for most of the gain. With weighted sampling alone, one run still covered only 86.21% of its weakest component. With both changes, all three exceeded 97%. Spatial observations alone failed the independent W1 limit of 0.022 in every run. The trainer refused to export those three checkpoints, so there are no point or coverage measurements for them. Weighting changes the target distribution. Compare coverage against the fixed mask when comparing weights.

[![Three numero signs from 478 particles each. The magnified bar contains 4, 18 and 42 points in successive panels.](../previews/numero.svg)](../previews/numero.svg)

This is stream 917, the weakest run with weighting alone. All three panels show exactly the first 478 points used at 32 px. The strip below each mark magnifies the two rows of pixels in the bar. White dots mark deposits inside that stroke. The coloured area is the part within range of a deposit.

The published № is the weighted spatial fit for stream 1729. An independent rerun reproduced its bytes. It keeps at least 43 grains on each component at the small size.

## From real ink to playback

[Prepare the masks](letterpress.py) with the pinned builds of Noto Serif Display SemiBold and Noto Sans Display SemiBold at 192 px per em. Each training batch stratifies 64 real draws over the cumulative ink mass in Morton order. This keeps nearby pixels together and spreads the batch across the mark. Jitter stays inside the sampled pixel.

One [ParticleGAN training run](train.py) learns each generator and its 2,048 input rows. Every update uses `GANTrainer.step` with `unified_v20`. Only training uses the extra observation channels. The exported network still maps two coordinates through two 32-unit layers to two coordinates. The packer stores the chosen checkpoint with its prior intact. The measurements never move an individual particle.

Every 100 steps we measure projected W1 over 48 directions on a fixed validation sample. We retain the best valid checkpoint of that run. Test W1 uses a separate sample of 49,152 points and 71 different directions. It gates export. When comparing whole fits during packing, the score uses validation W1 and the measured shapes, including the weakest small stroke. These measurements helped choose the recipes and are diagnostics for these marks.

* **Grid coverage and precision** use a 48 × 48 mask with four samples per axis in each cell. A mean opacity of at least 12/255 counts as ink. Coverage asks how many ink cells have a point within one cell on each axis. Precision asks how many points are that close to ink.
* **Print coverage** keeps the [earlier reference exposure](README.md#particle-lettering-in-18) for comparison. It counts the intended ink covered by a deposit of at least 10% opacity.
* **Stroke coverage** uses the [player's budget](../src/transport/pressure.js) and the same permutation of the learned prior. For a direct letter the count is `ceil(62 + 0.59 × em² × width × height)`, capped at 2,048. Width and height are in em. Successive indices advance by 1,301 modulo 2,048. The [audit](inkcheck.py) labels eight-connected regions of opacity at least 32/255 in the original mask. Only particles landing inside a region count toward it. Each ink pixel must be within seven mask pixels on both axes of one of those particles to count as covered.

Across the 222 music characters we found 331 components, including detached accents. Each had to receive at least five grains and reach at least 88% coverage at both sizes.

| Size | Fewest grains on any component | Lowest component coverage | Mean coverage across characters |
| --- | ---: | ---: | ---: |
| 32 px | 17 | 95.49% | 99.82% |
| 48 px | 42 | 97.40% | 99.91% |

These checks measure the points before the [lighting and motion networks](lightwriting.md) act on them. Readability against a moving scene also depends on where the line lands, how bright it is and how long it stays.

## The book

The [PGF2 archive](../models/letterpress/alphabets.bin) keeps the codes, order, advances and bounding boxes of all 188 original characters byte for byte. Overtones replaces the weights in 78 of these records. The [compatibility test](../tests/letterpress.test.mjs) reads all 188 drawings with the PGF1 header, verifies the layout against Gravity and checks each generator against its chosen weights. PGF2 adds 128 serif generators for Latin letters, punctuation and symbols. New keys use 0x10000 plus the Unicode code point so that an accent cannot select an existing sans letter. Of these 128 generators, 113 use the ordinary point critic. Five use spatial channels, four use relief, three use cubic features and one each uses section, polar and ripple features.

The player uses the 222 serif characters for songs and the 94 sans characters for prompts. The five action symbols and the brush have six separate generators. A space uses an advance. The [typesetter](../src/transport/press.js) normalizes combined accents. For a character outside the book, or a script that needs joining, local font shaping supplies spans for the learned brush. The lab identifies that case. The brush generates the deposits, and the local font supplies the letter shape. The [manifest](../models/letterpress/marks.json) records the training and checks for each of the 322 generators.

## Can a perfect outline hide a collapsed stroke?

Yes. The Gravity backslash covered **100%** of the cells in its small reference grid. Nevertheless its median particle separation was just **14.6%** of that in independent ink. A new sample from the stroke lay **3.30 times** as far from its nearest generated grain as it did from the nearest independent reference. All 2,048 output coordinates were different. This is evidence of local bunching, and it has a visible effect on thickness. It does not by itself identify whether the learned prior, the generator or both caused the bunching.

[The ink audit](ink_audit.py) replays all 2,048 prior rows. It samples two new drawings from the same ink distribution, including the reference's bias for strokes and edges. It repeats this four times with separate validation seeds. Distances are measured in the generator's normalized rectangle, before lighting and blur.

* **Gap** is the mean distance from fresh ink to the generated drawing, divided by the same distance to independent ink. Too high means poorly served areas.
* **Offset** reverses that comparison. It catches grains that escape the intended area.
* **Spacing** compares the median distance from a grain to its nearest other grain with the median for independent ink. Only self-matches are excluded. A pair of distinct rows with identical outputs counts as zero.

For a mark to replace Gravity, its gap can increase by at most 4%. It must keep at least 85% of the reference spacing up to a ratio of one. The earlier validation, printing and small-component checks still apply. The audit never adjusts an input, an output or a weight.

Relative checks alone can compound a defect. Suppose the old backslash has 15% of normal spacing. Retaining 85% of that would let an even thinner stroke through. We therefore also protect the region below **half** the normal spacing and above **twice** the normal gap. A candidate cannot cross either boundary in the wrong direction or worsen an existing shortfall. Of the candidates that pass all checks and beat the old print score, prefer the smallest value of `max(1, gap / 2, 0.5 / spacing)`. Once both measures are within the limits, the [print score](letterpress.py) decides. These thresholds are editorial limits for the screensaver.

```sh
python -B training/ink_audit.py --baseline build/gravity-library --candidates build/print/renew \
    --out build/ink-valid.json --split valid
```

Use `--device cuda:0` to share a GPU for the distance matrices. Pass `--ink-report build/ink-valid.json` to [the comparison](compare_renewal.py) to reuse the results. Missing rows are evaluated locally. A changed weight digest, a different reference generator or a test report in place of validation stops the comparison. For a separate measurement use `--split holdout` and a different file name.

### Did the new letters still have holes?

We repeated the four-draw check on fresh ink after selection. **18** of the original 322 marks fell outside at least one of the two limits. The first longer fits raised this to **30** even though their median projected test error improved. After comparing critics and keeping the better distributed fits, every released mark cleared both limits in this check.

| Independent draws | Median gap | Median offset | Median spacing | Gap above 2 | Spacing below .5 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gravity | 1.641 | 1.264 | .838 | 13 | 13 |
| First refit | 1.656 | 1.238 | .835 | 16 | 22 |
| Overtones | 1.607 | 1.247 | .839 | 0 | 0 |

A mark can appear in both counts. The middle of the spacing distribution hardly moved. The gain was at the thin end. These tests cover the 316 letters and six symbols with the fixed learned table for each. They cannot guarantee the same result on a new seed. The [eight-stream experiment](#was-that-just-one-bad-draw) shows why.

To compare the actual packed alphabets and control buttons after preparing the masks and extracting Gravity, run

```sh
python -B training/ink_audit.py --packed . --split holdout --out build/ink-held.json
```

Add `--candidates build/print/renew` to include the first refits if you have collected them.

### Two ways of teaching the critic about width

The `section` view looks at the 63 other particles in each minibatch, separately for real and generated samples. Within each of four circular windows it measures how much ink is nearby and how far it spreads across a stroke. The determinant of its local scatter matrix vanishes when every neighbour lies along one line. Dividing by the trace with a small floor gives a smooth measure of transverse width. Its control, `blank-section`, keeps the discriminator dimensions and initialization.

The `relief` view asks a geometric question. A slash can almost satisfy a linear equation. An X lies close to the zero set of the product of two such equations. Give the discriminator five more channels for x, y, x², √2 xy and y², centred on the ink. A regularized symmetric whitening matrix gives narrow directions a louder voice. `plain-relief` applies one common scale matched for average squared magnitude. `blank-relief` supplies five zeros. The same observations apply to both populations in the adversarial game. The exported network in all cases still has two inputs and two outputs.

### Why a diagonal can split into two lines

A slash looked right at reading size. When we widened it sideways, most grains had landed along its two edges. Both edges belong in the training data. We mix 52% edge samples with 48% opacity-weighted samples for these two marks. The earlier fit printed both edges at the expense of the centre.

![Slash and backslash seen at normal size and with the transverse direction magnified. In both rows the third cloud fills more of the interior.](../previews/diagonals.svg)

[Whole-stroke ranks](letterpress.py) give the discriminator a way to feel the missing ink. First find the long and short axes from the weighted pixel positions in the training mask. Include the variance inside a pixel and scale each axis by its standard deviation. That fixes one coordinate frame for real and generated clouds. The critic sees no mask samples paired with generated points.

For a particle in a batch of 64, ask how many of the **other 63** lie to its left or right across the width of the stroke. A smooth comparison gives +1 on one side and −1 on the other. A second reading peaks when two positions nearly coincide. We take the weighted average of each reading, using a neutral extra observation to keep the denominator positive. No observation can cross from one batch to another.

The local experiment uses two neighbourhood lengths along the stroke and two tolerances across it. A second experiment interchanges the two axes. In the global experiment **all the other grains vote equally**. That leaves two duplicate pairs of observations, so the discriminator still has exactly the same ten inputs as the local versions and the control. The control zeros the eight new inputs. The two-coordinate generator and the size of the player stay the same.

| View at 22,800 steps | Slash spacing | Slash gap | Backslash spacing | Backslash gap |
| --- | ---: | ---: | ---: | ---: |
| Eight zeros | .524 | 1.516 | .464 | 1.714 |
| Local ranks | 1.121 | 1.040 | 1.077 | 1.010 |
| Interchanged axes | .923 | 1.212 | .828 | 1.438 |
| **Whole stroke** | **.921** | **1.098** | **.966** | **1.116** |

The local ranks nearly closed the gaps but lost on the print score. The whole-stroke fits won with validation W₁ of .00421 and .00484. Their independent W₁ fell from .00910 and .00872 in Gravity to .00778 and .00771. Some of the rejected fits did better on that last number alone. It serves as an export limit.

```sh
export PYTHONPATH="$PG19"
for view in crosswise lengthwise global-ranks blank-section
do
    folder=$view
    if [ "$view" = blank-section ]; then folder=rank-control; fi
    python -B training/renew.py --baseline build/gravity-library --groups marks \
        --critic "$view" --names grotesk47 grotesk92 --steps 22800 --out "build/study/$folder"
done
python -B training/ink_audit.py --baseline build/gravity-library --names grotesk47 grotesk92 \
    --candidates build/study/crosswise build/study/lengthwise build/study/global-ranks \
    build/study/rank-control --out build/diagonals.json
```

[The figure](diagonals.py) plots each raw generator twice with one set of axes per mark. The small version preserves the aspect of the training mask. The large one shows length horizontally and expands the width vertically. The script verifies the digests against the [recorded fits](renewal.json). If a run produces different bytes, pass its own comparison report with `--ledger`.

## Which way do the strokes run?

The two bars of **=** mostly change the amount of ink as you move vertically. Turn the mark on its side and the same changes happen horizontally. Can the discriminator use this hint to find a missing stroke?

[The screen experiment](letterpress.py) finds a strong spatial frequency in each of four bands of the training mask's Fourier spectrum. It keeps four directions and wavelengths. Neither the amplitude nor the phase of the original ink is retained. Moving the ink around the grid with wraparound leaves all four choices unchanged.

For each **individual point**, the discriminator receives its position and four sine and cosine pairs evaluated at those frequencies. Each pair has the same maximum slope of 1.2 in the direction of travel. Real and generated particles undergo the same operation. The generator still has two outputs. Only the adversarial game changes its weights and prior.

The `transverse` control turns the four directions through a right angle and retains every wavelength. The `hatch` control uses fixed horizontal, vertical and diagonal waves. The `null8` control supplies eight zeros. Each version has the same discriminator width. The trial compares full networks by the same validation and printing rules as other marks. No Fourier transform, mask or stored stroke direction goes into the viewer.

After preparing the masks, use a pinned 0.19.0 environment to repeat the four treatments.

```sh
python -B training/reference.py --extract
for view in screen transverse hatch null8
do
    python -B training/renew.py --groups marks --critic "$view" \
        --baseline build/gravity-library --out "build/print/$view" \
        --names roman61 roman37 brush roman176 roman105 roman8230 roman65 grotesk107
done
python -B training/compare_renewal.py --groups marks \
    --baseline build/gravity-library --masks build/marks.npz \
    --candidates build/print/screen build/print/transverse build/print/hatch build/print/null8 \
    --names roman61 roman37 brush roman176 roman105 roman8230 roman65 grotesk107 --report build/print/study.json
```

## Reproduction

Run from the repository root. See the [font requirements](README.md#reproduce-the-lettering) and [pinned Python environment](README.md#reproduce-locally). The audit reads masks and the shipped bytes using NumPy. It checks the model and mask digests, layout, reference outputs, coverage and component reports. The independent W1 scores are recorded at training time.

```sh
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
python training/letterpress.py --prepare
python training/letterpress.py --audit
python -B -m unittest discover -s training -p test_letterpress.py
```

To repeat the paired studies, use fresh output directories. The two scripts read the same directories without retraining when you omit `--run`.

```sh
python training/rings.py --run --out build/rings --plot build/degree.svg > build/rings.txt
python training/strokes.py --run --out build/strokes --plot build/numero.svg > build/strokes.txt
```

To retrain just the released degree sign and numero sign, run the following.

```sh
PYTHONPATH="$PG18" python training/letterpress.py --release --recipe unified_v20 --names roman176 roman8470 --out build/replay
PYTHONPATH="$PG19" python training/letterpress.py --release --recipe unified_v21 --names roman176 roman8470 --out build/replay
```

The release check requires matching digests. The original fits ran on two CPU families. A change in numerical kernels can change the chosen checkpoint even with identical seeds. Use the audit for a check of the exact public weights on another machine.

## A failure you can count

[![The same equals sign drawn by two different critics, with the missing ink marked in coral](../previews/ink.png)](../previews/ink.html)

Download [Ink under glass](https://github.com/255BITS/musical-screensavers/releases/download/v1.13.0/ink.html) and open it offline. Compare any two generators for one of 16 marks. Use the magnifier in either panel, then the arrow keys to follow the same point in both. Try **Crowding** on the equals sign. The display runs each generator on its own learned particle table.

Take the equals sign. The [training recorder](inktrace.py) saves every hundredth generator and all 2,048 learned inputs. A point counts toward a bar only when its vertical coordinate is inside that strip of the cropped source and its horizontal coordinate lies inside the mark. The two strips are disjoint. Points in the gap or beyond the crop stay in the denominator.

On CPU the `relief` experiment put 1,678 points on the upper bar at step 800 and **none** on the lower bar. Its best eligible validation checkpoint, step 3,600, had 1,560 above and 12 below. The selected fit failed its independent export check. Across all 76 readings, every point was distinct. At 19 of them one bar was completely empty. This is a loss of a whole mode. It can happen even when the learned inputs and outputs contain no exact duplicates.

The `transverse` experiment turned four pairs of spatial waves across the ink. At its best validation checkpoint, step 6,800, the bars contained 1,017 and 1,031 points. The ordinary player always uses the original two coordinates. Only the training views differ.

The `relief` critic sees position and five centred linear and quadratic terms. We give directions with small variation in the reference ink a stronger signal. This can expose a missing dimension along a narrow diagonal. But a squared vertical coordinate has the same value on either side of the middle of a symmetric equals sign. The other channels could still distinguish the bars. This observation suggests an experiment without establishing the cause of the failure.

For `balance`, each grain votes for its side of the centre on each axis with `tanh(1.8 × signed displacement)`. We add 0.48 times the **mean vote in that minibatch** to the first two of the five extra channels. For `local-balance` we add only that grain's vote. All three critics have the same width. The real and generated populations take separate votes. There is no target count, paired assignment, particle transport or second optimizer. The recorder never sends a measurement back into the game.

```sh
python3 -B training/reference.py --baseline build/v112 --extract
python3 -B training/inktrace.py --baseline build/v112 --masks build/marks.npz \
    --out build/bars --views relief balance local-balance transverse
```

Use `--device cuda:0` with a CUDA build of PyTorch to repeat the GPU experiment. To change only the stream of real ink samples, add `--stream-seed` and a new integer and choose a fresh output directory. Keep the same seed for every view in a group.

### Was that just one bad draw?

[![The training replay shows how the first generator loses the lower bar while the other keeps it](../previews/ink-trace.png)](../previews/ink.html)

We repeated each game eight times on CPU with the same starting weights and eight different streams of real ink. That gives 608 observations per view, one every 100 steps. Each run gets its own best eligible checkpoint. The smaller bar can contain at most 1,024 particles.

| What the critic sees | Runs with an empty bar at least once | Empty readings | Fewest points in the smaller bar at the chosen step | Median validation error |
|---|---:|---:|---:|---:|
| Relief | 8 of 8 | 126 | 12 | .37780 |
| Single vote | 7 of 8 | 50 | 17 | .33893 |
| Batch vote | 0 of 8 | 0 | 874 | .01549 |
| Quarter turn | 0 of 8 | 0 | 1,011 | .01117 |

The batch vote beat the single vote on all eight validation runs. This is evidence about the sample stream at **one initialization and one mark**. We also replayed the original stream on two RTX A6000s. GPU Relief and Single vote put 180 and 76 grains in the weaker bar at their chosen steps. Batch vote and Quarter turn put 929 and 993 there. The GPU replays used PyTorch 2.16.0+cu132, the CPU replays 2.15.0+cpu. The software and hardware both changed, so this replication cannot isolate the effect of either one.

**Why keep counting the holes?** Quarter turn scored well and balanced the two bars on the original stream. Yet it left 126 of 480 ink cells uncovered. Neighbour spacing was just .30 times the reference spacing. In the released equals sign, `hatch` covered all 480 cells with .79 times the reference spacing. Its independent W₁ fell to .00790 from .02044 in Gravity. The training replay includes diagnostic snapshots that failed export. The player gets only a whole qualifying generator.

### A third level of ink

Two horizontal strips can both have nearly the same squared distance from the centre. A dot, a line and a second dot at a third height require a different description. The `cubic` view adds x³, x²y, xy² and y³ to the five centred terms in Relief. We compute a single linear transform from the opacity-weighted covariance of these nine terms. The multiplier for an eigenvalue λ is 0.16 / √(λ + 0.03²). Thin directions get more weight. The uniform control has the same overall mean squared signal on the ink. This gives ParticleGAN another way to distinguish two distributions even if their centres and second moments agree. The display still evaluates only the two output coordinates.

### Repeat the ink comparison

Use the training environment and masks above. The [study script](inkstudy.py) prints the commands for each critic. Start with a fresh directory. Each command writes its own `training.log`. Allow all fifteen to finish. A rejected export returns a failing status and leaves evidence in that log. The study accepts a missing export only if it finds the actual rejection and the independent W₁ exceeds .022. An interrupted job needs to finish before packaging.

```sh
export PYTHONPATH="$PG19"
python3 -B training/inkstudy.py build/study --baseline build/v112 --plan > build/print.sh
bash build/print.sh
for seed in 917 3431 10562 19529 30400 40091 54941
do
    python3 -B training/inktrace.py --baseline build/v112 --out "build/streams/$seed" \
        --stream-seed "$seed" --views relief balance local-balance transverse
done
python3 -B training/inkstudy.py build/study --baseline build/v112 \
    --replays build/bars --streams build/streams/*
node tools/ink/bundle.mjs
node tools/ink/check.mjs
```

The last three commands use the original CPU recording in `build/bars` from above. The browser test checks specific counts in that recording. If the numerical kernels change the training trajectory those counts can change too. Append another directory after `--replays build/bars` to include a second set of four recordings made with CUDA. For a quick check, use `--names roman61` for both `inkstudy.py` commands and pass `--partial` to the browser check.

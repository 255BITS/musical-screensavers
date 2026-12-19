# The Samara test

A winged seed gave us a useful test of [ParticleGAN 0.19.0](https://github.com/HyperGAN/ParticleGAN/releases/tag/v0.19.0). When a letter leaves the screen it should be possible to follow its turn. A generator can draw a plausible cloud at every instant and still snap between unrelated poses. So we measure the change in each pose as well as the shape of the cloud.

[![Three versions of Samara responding to the same exit](../previews/samara.png)](../previews/samara.html)

Download [the offline comparison](https://github.com/255BITS/musical-screensavers/releases/download/v1.13.0/samara.html) and open it in a browser. Pick a training length, switch between the validation pick and the final step, then play the same exit through all three generators.

## Where the version matters

For the ordinary joint input, the music and the particle arrive in one tensor. The split version gives ParticleGAN separate arguments for the condition and the sample. The network still has 16 controls and a learned six-dimensional style. Each side of the comparison starts with the same parameters, prior, time samples, music, noise stream and four styles per cue.

The new release changes how it estimates variation *given* a cue, probes the generator when it has multiple inputs and adapts the discriminator under continuous conditioning. It also changes small-batch behaviour. These screensavers use batches of 64. See the [upstream change log](https://github.com/HyperGAN/ParticleGAN/blob/da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8/CHANGELOG.md) for the individual mechanisms.

For Samara the critic sees 40 condition coordinates and 48 statistics of the generated poses. The extra eight conditions describe a wave travelling along the letters in either direction and how it changed since the previous frame. They put this example above the earlier 32-coordinate limit. None of these extra coordinates go into the exported generator.

We changed one interface at a time. In the 4,300-step Samara run, separating just the generator inputs gave the same bytes as the joint model. Separating just the discriminator inputs gave the same bytes as separating both. The 0.19.0 package running the old recipe reproduced the 0.18.1 split weights byte for byte. This isolates an effect of how the critic receives the condition for this seed. It cannot tell us which internal change caused the difference.

### A same-machine check across the player

We reran 18 of the ordinary refits with the old recipe at the **new** budgets. Each pair used one CPU, the same inputs and batch size 64. These games used the joint interface or a single unconditional input. Together they consumed 155,300 steps per release. The 1,553 validation readings per release matched. Every selected step, exported byte and recorded test W₁ matched too.

Six primary refits were computed on another CPU, so we repeated those six with the newer release on the comparison machine. Three repetitions changed weights relative to the original refit (Drowse, Express and Samara). Those differences vanished with the hardware held fixed. The extra runs are controls only. The first refit keeps its place in selection. This exercise cannot separate individual hardware, math library and scheduling effects.

To repeat the controls, prepare Gravity, the original matrices and the type masks as described in the [training guide](README.md). Set `PG18` and `PG19` to the pinned checkouts and use the same Python environment for both.

```sh
compare_recipes () {
    PYTHONPATH="$1" python -B training/renew.py --baseline build/gravity-library \
        --recipe "$2" --factor 2.5 --names star crystal snowman stag --out "build/study/$3"
    PYTHONPATH="$1" python -B training/renew.py --baseline build/gravity-library \
        --recipe "$2" --masks build/marks.npz --out "build/study/$3" \
        --names affection roman61 roman71 grotesk92 medusa drowse samara billow \
                express segue wave afterglow polar downbeat
}
compare_recipes "$PG18" unified_v20 matched
compare_recipes "$PG19" unified_v21 paired
```

These controls are one reason to distinguish a **longer fit** from a **recipe change**. The split-input experiments below test a configuration where a release difference is visible.

## Does it have less error?

These are test errors from matched split runs, using the lowest validation score seen by each budget. Lower is better. The final column shows the change in the combined score from the old to the new version at 8,600 steps.

| Gesture | 0.18.1 at 4,300 | 0.19.0 at 4,300 | 0.18.1 at 8,600 | 0.19.0 at 8,600 | Change |
|---|---:|---:|---:|---:|---:|
| Samara | .07696 | .07138 | .06660 | .06111 | −8.2% |
| Grounding | .07382 | .07326 | .06548 | .06240 | −4.7% |
| Systole | .06617 | .07256 | .06282 | .06477 | +3.1% |
| Mean | .07232 | .07240 | .06497 | .06276 | −3.4% |

With the shorter budget the two means were almost the same. Doubling training from 4,300 to 8,600 reduced mean error by 10.2% on the older recipe and 13.3% on the newer one. Three gestures with one seed each give a useful check on this player. They are too few to claim that either recipe always wins.

At 17,200 steps Samara reached .06077 on the older split model and .06023 on the newer split model. The **joint** 0.19.0 fit did better at .05724. Its projected W₁ was worse than the new split fit (.01910 versus .01443), but it got closer on centre, velocity and spread. Choosing by point coverage alone would hide those tradeoffs.

### Training Samara for sixteen times as long

All three runs reached 68,800 adversarial steps. This is the same gesture and seed at five budgets. Each checkpoint carries the whole generator and its learned prior. The last column shows a separate test of the weights at step 68,800.

| Samara | At 34,400 | At 68,800 | Validation pick | Last step error |
| --- | ---: | ---: | ---: | ---: |
| 0.18.1 split | .05796 | .05744 | 54,500 | .06126 |
| 0.19.0 split | .05575 | .05507 | 68,100 | .05843 |
| 0.19.0 joint | .05398 | .05238 | 35,100 | .05899 |

On this seed the newer split fit had 4.1% lower test error than its predecessor. Doubling from 34,400 to 68,800 made a smaller difference, 1.2% for that fit. The lowest error came from the joint fit. Its selected checkpoint appeared just past the halfway mark. Keeping its last step would have raised its error by 12.6%.

There is a reason to check the styles separately. The joint fit's validation spacing at 35,100 was .860 against .911 in Gravity. Its gap improved, but the local clumping exceeded the [library limit](compare_renewal.py) of .04 additional deviation from one. The three panels show the experiment regardless of which model ultimately passes all the player checks.

## What the numbers mean

[The score](crossings.py) is projected W₁ plus 0.47 times centre error, 0.11 times spread error and 0.085 times velocity error. A held style row plays both moments in each pair. A held-out performance supplies the cue. The plots use the checkpoints chosen on the validation performance. Switching to the final training step shows what an unconditional stop would have shipped.

[The fixed-cue check](curves.py) plays **all 384 styles** on the same input, repeated across a selection of cues. It counts exact duplicates and computes effective rank from the fraction of variation along each output direction. Neither check alone proves that every mode survived. Together with the spread, speed and shuffled-cue tests they expose several ways that a responsive picture can lose variety.

Projected distances here are measurements. Only ParticleGAN's adversarial updates move the generator weights and the learned particle table. There is no second pass that moves the dots to match the targets.

## Reproduce the comparison

Generate the musical memory files from [the training instructions](README.md#reproduce-locally). Set `PG18` and `PG19` to the roots of the two clean ParticleGAN checkouts. The commits are [03ab6ad](https://github.com/HyperGAN/ParticleGAN/tree/03ab6ad137bbc519f9ebe3217d55690718a15888) and [da0ae7b](https://github.com/HyperGAN/ParticleGAN/tree/da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8). Keep the device, CPU dispatch and PyTorch build fixed within each comparison. The trainer fingerprints the Python sources at import.

```sh
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 ATEN_CPU_CAPABILITY=avx2
mkdir -p build/study
train_samara() {
    PYTHONPATH="$1" python -B training/crossings.py --names samara \
      --recipe "$2" --interface "$3" --phase-critic --steps 68800 \
      --pack 4 --temporal 3.2 --latent 6 --seed 0 --scale 0.42 \
      --curve-at 4300 8600 17200 34400 68800 --out "build/study/$4"
    PYTHONPATH="$PG19" python -B training/curves.py "build/study/$4" \
      --names samara --split holdout >"build/study/$4.csv"
}
train_samara "$PG18" unified_v20 both extended-old
train_samara "$PG19" unified_v21 both extended-21
train_samara "$PG19" unified_v21 joint deployed-21
PYTHONPATH="$PG19" python -B training/window.py
node tools/learning/bundle.mjs build/study build/study/*.csv
node tools/learning/check.mjs
```

Open `build/samara.html`. Every checkpoint includes its own trained prior. The page runs [the same CPU inference](../src/transport/network.js) as the screensaver. The white target rings use a separate draw from [Samara's training distribution](inertia.py). The page displays just two coordinates, with the same projection across all three panels. Turn on **Follow target** to see the residual motion with the overall path removed.

For a shorter experiment, use `--steps 17200 --curve-at 4300 8600 17200` and pass `--partial` to the bundle command. To repeat the three-gesture table, run both split commands with `--names samara grounding systole --steps 8600 --curve-at 4300 8600` in separate folders. Pass the same three names to `training/curves.py`. For a new interface control, use `--interface critic` or `--interface generator` with the same seed and total budget. The scorer can verify the exact prefix of a shorter independent run with `--controls path/to/shorter-run`.

## When every row is different but the picture repeats

A generator can play 1,536 distinct responses by repeating a few poses with tiny changes. Counting distinct rows misses this failure. A good average spread also misses it when the clusters sit far apart.

[The fixed-cue audit](style_audit.py) holds each incoming cue constant. It plays every style in the learned table and draws two independent sets of the same size from the reference choreography. Each set keeps its styles as the cue changes. We subtract the centre of each cloud to isolate the shape of the distribution. The existing motion test still measures centre error.

| Measure | How to read it |
|---|---|
| Radius | RMS distance from the centre, relative to a reference cloud. Near zero signals lost variation. |
| Spacing | Mean distance to the fourth other style, divided by the same distance in a reference cloud. Small values expose local clumps. Ties count. |
| Gap | Mean distance from a fresh reference gesture to its nearest generated style, divided by its distance to the nearest independent reference. Large values suggest missing interpretations. |

One is the reference scale for all three ratios. A silent cue with no measurable reference variation has no meaningful ratio. The report counts the cues that contributed. It also records the smallest radius and spacing, and the largest gap, so an average cannot completely hide a bad cue.

[The critic](response.py) can now see the signed relationships between channels and four measures of how often two styles nearly coincide. This lets it distinguish a brush that lifts and brightens from one that lifts and darkens. The critic gets the same measurements on real and generated groups, computed independently. The generator still gets just the cue and its own particle. Only ParticleGAN updates the weights and the particle table.

To isolate the effect of the extra measurements, train with `--style-critic intervals` and repeat with `--style-critic blank`. Both have the same number of inputs and parameters. The blank version sets all 32 additional coordinates to zero. The `correlation` and `proximity` versions expose just one set of measurements. Use the same seed, budget and training machine for each comparison. Even small floating-point differences in the generated cue data can change a training trajectory.

```sh
python -B training/style_audit.py --models models --split valid --names afterglow downbeat
python -B training/style_audit.py --models models --split holdout --cues 256 --out build/styles.json
```

The 16-cue validation run is used in [library selection](compare_renewal.py). The second command is a separate diagnostic after selection. Add `--device cuda:0` to move its all-pairs distance calculations to a GPU. Sampling and model playback remain on the CPU. See [the tests](test_style_audit.py) for a deliberately clustered generator with 384 unique outputs.

### Rechecking the rare cues

For the library comparison we repeat the style checks with **256 validation cues** after the ordinary sixteen. The first sample is unchanged. A network has to pass both. The larger check can only veto a candidate. A second set of 256 holdout cues is for reporting after selection.

This matters even if the generative output is different on every single row. Billow brings lettering into seven scenes. In a direct refit on 0.19, its average spacing on sixteen cues was 0.869 against 0.903 for Gravity. That loss of 0.035 was inside the 0.04 allowance. On 256 cues the same two fits scored 0.843 and 0.886. This time the difference exceeded the allowance. There were 384 distinct answers at every cue in both runs.

To repeat the check on the two full libraries, first collect the ordinary refits as described in [the training guide](README.md#splitting-training-between-machines). The device argument only affects distance calculations. Omit it to run on CPU. Each matrix is limited to 32 MiB for these networks.

```sh
mkdir -p build/checks
python3 -B training/style_audit.py --models build/gravity-library/models \
    --split valid --cues 256 --device cuda:0 --out build/checks/gravity.json
python3 -B training/style_audit.py --models build/candidates \
    --split valid --cues 256 --device cuda:1 --out build/checks/candidates.json
python3 -B training/compare_renewal.py --baseline build/gravity-library \
    --groups crossings response --candidates build/candidates \
    --style-reports build/checks --report build/conditional.json
```

Add one report named after each additional candidate directory. Each must have the requested generator's digest, condition scale, number of rows and validation split. The comparison refuses incomplete reports. In the [full ledger](renewal.json) look for `extended` on each conditional fit.

### Checking the export

We pick one challenger on validation, then run the [existing player checks](../tests/models.test.mjs) on its export. Rubato and Undertow both chose `contrast` on validation. On different music their spread errors were .13053 and .12074, just above the player limit of .12. The [exporter](compare_renewal.py) restored Gravity for each. A failed check cannot promote a runner-up. Open either name in the [curve viewer](../previews/steps.html) to see the veto.

Finally we replayed the **111 exported conditional networks** on 256 held-out cues per network. Both 1,536-row responses and all 109 of the 384-row networks kept every row distinct on every active cue. That is 11,501,568 outputs. The lowest spacing ratio on any single cue was .551 and the smallest radius ratio was .718, both for Felt. Even with no exact duplicates, a particular cue can still produce a tighter cluster of gestures than the reference.

## Afterglow and the missing gestures

[![The same attack passing through three Afterglow generators](../previews/afterglow.png)](../previews/afterglow.html)

Download [Afterglow](https://github.com/255BITS/musical-screensavers/releases/download/v1.13.0/afterglow.html) and open it locally. Pause on a note, turn on **Trace neighbours** and pick a dot. The four neighbours are the closest styles in **all eight** outputs. Change the axes to see why two apparently adjacent dots can be far apart. The last panel switches between four critics. You can also open a song on your device. The plots follow your music while the table continues to describe the same test set. Choose **Try Downbeat** to hear the other network on the very same frame. Your axes and critic choice for each one survive the switch.

All six generators had 1,536 distinct outputs on every one of 256 held-out cues. Even so, the original tended to bunch them in tight clusters. Spacing and gap below use those 256 cues. The last column is the separate projected distance measured at the end of training with the selected checkpoint.

| Afterglow | Budget | Selected | Spacing | Gap | Test W₁ |
|---|---:|---:|---:|---:|---:|
| Gravity, 0.18.1 | 6,000 | 2,300 | .499 | 1.560 | .04322 |
| Original critic, 0.19.0 | 12,000 | 9,700 | .412 | 1.547 | .03901 |
| Blank control | 12,000 | 4,000 | .861 | 1.795 | .04027 |
| Proximity only | 12,000 | 4,000 | .890 | 1.735 | .03815 |
| Correlation only | 12,000 | 9,300 | .759 | 1.208 | .04015 |
| Both measurements | 12,000 | 9,300 | .826 | 1.184 | .03351 |

The blank control illustrates why the gate matters. It had the lowest validation score (.06583), but a fresh gesture landed 1.89 times as far from the closest style as in a reference performance. That exceeded the allowed increase of 4% over Gravity's 1.55 on the 16 validation cues. With both measurements the validation score was .07978 and the gap was 1.17. [Selection](compare_renewal.py) chose that run. With the same 12,000 steps it reduced test W₁ by 14% from the original 0.19.0 critic and 17% from the equally wide blank. The older release also had half the budget, so the 22% improvement over Gravity combines several changes. This comparison uses one initialization seed.

Downbeat drives the front of a note. It preferred correlation alone by a narrow margin on validation (.04323 versus .04333 with both). The selected network had a combined test score of .04569, down from .05021 for Gravity. Spacing improved from .785 to .835 and the gap fell from 1.397 to 1.271. Try switching axes to Snap and Rebound. Two controls can look very crowded in a projection even when a style has plenty of room in all eight dimensions.

To repeat the experiment, first generate the [music inputs](README.md#reproduce-locally) and [Overtones](overtones.md). Use the same training environment for the five new runs of each model.

```bash
study=build/afterglow-study
python3 -B training/reference.py --extract --baseline "$study/v112"
for run in gravity renew blank proximity correlation intervals
do
    folder="$study/v112/models"
    if [ "$run" != gravity ]
    then
        folder="$study/$run"
        flags=()
        if [ "$run" != renew ]
        then
            flags=(--style-critic "$run")
        fi
        python3 -B training/renew.py --baseline "$study/v112" --out "$folder" \
            --groups response --names afterglow downbeat "${flags[@]}"
    fi
    python3 -B training/style_audit.py --models "$folder" --names afterglow downbeat \
        --split holdout --cues 256 --out "$study/diagnostics/$run.json"
done
node tools/afterglow/bundle.mjs "$study"
node tools/afterglow/check.mjs
```

## Listening to a change in the music

The jellyfish director and many of the other directors sample a joint distribution of four sound controls and eight pose controls. The [player](../src/score.js) draws two compatible rows with a weighted race and interpolates a little way from the first towards the second. How much should a small change in the music steer the first draw?

For each row in a training batch, we set aside its pose and use its cue to query the other 63 rows. The `answer` critic hears the difference between two performances as we shift the tone or the accent. The `sensitivity` critic sees all 32 partial derivatives of the expected pose with respect to the four cues, scaled by one quarter. Each is a weighted covariance of the pose and the derivative of the score inside the softmax. The level channel includes the change in [listening temperature](../src/holidays/direction.js).

The [implementation](dynamics.py) computes these statistics separately on true and generated rows, with a fresh set of neighbours in each batch. The `null32` control has identical dimensions and zeros in the extra channels. The [test](test_arrangements.py) checks the derivatives against independent changes to the cue, including points above and below the range where temperature changes. These are additional observations for the ParticleGAN discriminator during training. They add no inference calls to the player.

The `voicing` view asks a different question. If **two different** jellyfish poses suit this cue, do they move alike? The critic plays the same race over the other 63 rows. It measures 28 paired channel covariances and four soft counts of nearly coincident poses. The counts use two independent draws conditioned on different row indices. Dividing by the probability of drawing different rows keeps a strong favourite from counting as its own twin. The code multiplies each probability vector by a pairwise kernel, so batches of training probes never need a cube of row triples.

```sh
python -B training/renew.py --baseline build/study/v112 --groups motion --names medusa \
    --critic voicing --latent 6 --out build/study/voicing
```

Repeat with `--critic null32` and its own output folder to keep all layer sizes, initialization, music and minibatches matched. The [test](test_arrangements.py) explicitly enumerates the 1,953 possible pairs and replays the lottery at fixed and varying temperatures.

### Which poses follow an actual change of music?

The `phrasing` view takes its questions from [410 readings](phrases.json) of *Night Drive* and *Midwinter Waltz*. For level, tone, attack and rise, take the quietest and strongest tenths of the readings on that axis. In each group, use the actual four-channel reading nearest the group average. This keeps the other three controls intact. One question can represent more than one musical change.

Each time the critic hears a group, it temporarily leaves one row out. It asks the other 63 for a pose at each of the eight recorded moments using exactly the player's temperature. It hears the four changes between these expected poses. It repeats the process for every row, for both populations separately. Nothing pairs a generated pose with a desired answer. The additional 32 observations are used by the discriminator alone.

```sh
python -B training/renew.py --baseline build/study/v112 --groups motion --names medusa \
    --critic phrasing --latent 6 --out build/study/phrasing
```

The `null32` run above is the matched control. The [numerical test](test_arrangements.py) removes the row, plays the ordinary listener eight times and checks the answers against the batched implementation.

### Do longer runs make a better jellyfish?

The player keeps the original Medusa. At eight times the original budget, the `answer` critic gave 16.8% lower test W₁. The poses crowded together. Across a recording, the mean pose tracked the reference less closely as the music changed. The covariance critic recovered the spacing at the expense of wider gaps and weaker alignment.

| Medusa | Budget | Step chosen | Test W₁ ↓ | Local spacing (ideal 1) | Gap (ideal 1) | Alignment ↑ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Gravity | 1,600 | 1,500 | .03282 | .809 | 1.054 | .884 |
| Cross | 3,200 | 2,100 | .03022 | .764 | 1.037 | .885 |
| Cross | 12,800 | 5,700 | .02952 | .705 | 1.019 | .835 |
| Answer | 12,800 | 5,500 | .02732 | .712 | 1.022 | .811 |
| Voicing | 12,800 | 12,800 | .03047 | .915 | 1.097 | .820 |
| Zero control | 12,800 | 11,400 | .03044 | .723 | 1.020 | .783 |

Add `--steps 12800` to the earlier command with each of `cross`, `answer`, `voicing` and `null32`. We use spacing, gap and alignment for selection. We measure alignment by subtracting each channel's mean and taking the cosine between the two responses. The table averages the results for synthetic cues and the validation music. Only the W₁ column uses independent test examples. These are single-seed comparisons.

### Can the critic hear two almost identical poses?

For Medusa the shorter `cross` run got the test error down to .0302, but its nearest poses sat at .764 of the reference distance. Gravity reached .809. We tried to make a crowded pair easier to hear without changing the number of inputs or the starting weights.

[The critic](dynamics.py) gives a pair of rows a weight of exp(−8d²), where d² is the mean squared difference over their coordinates. A row gets no vote for itself. Keep the sum over its 63 neighbours. For the second statistic, try a sixth norm in place of the usual Euclidean norm. This gives close neighbours more influence. We also tried increasing the gain of that channel by 55%, with and without the change of norm.

| Medusa, 3,200 steps | Test W₁ ↓ | Alignment ↑ | Local spacing (ideal 1) |
| --- | ---: | ---: | ---: |
| Euclidean | .03022 | .885 | .764 |
| Sixth norm | .02539 | .904 | .717 |
| Euclidean with gain | .03163 | .856 | .774 |
| Sixth norm with gain | .02720 | .852 | .739 |

The sixth norm produced a better musical match and **more crowding**. All three variants failed the spacing check for Medusa. On five other directors they failed to improve the overall validation score. We kept all six originals. These trials use the original seed for each director.

```sh
for view in peak gain peak-scaled; do
    python -B training/renew.py --baseline build/study/v112 --groups motion \
        --critic "$view" --names octopus cuttle julia --out "build/study/$view"
    python -B training/renew.py --baseline build/study/v112 --groups motion \
        --critic "$view-cross" --names medusa stardust eclipse --out "build/study/$view-cross"
done
```

## Which crossing plays next?

[Segue](../src/transitions/direction.js) has twelve outputs. The player has to pick **one** crossing. A close second can matter just as much as a winner because the three most recent crossings are off limits. Toward the end of a rotation, the player also reserves enough slots to cover the remaining movements.

[The preference experiment](response.py) gives the critic all 66 two-way margins. We take the mean of `0.4 tanh(4 × difference)` over eight performances of the same scene pair and music. Four more measurements ask how often two different performances would favour the same movement. Each performance casts twelve softmax votes at temperature .14. Between rounds we multiply each unnormalized vote by the square of one minus its current probability. This makes space for alternatives without choosing a discrete winner inside the gradient calculation. A blank control has the same 70 extra channels, all zero. A third view, `intervals`, sees 66 correlations and four measures of proximity.

In the `runoff` experiment we withdraw one candidate at a time. The probability of a transfer from A to B is the probability that A wins multiplied by B's probability of winning with A absent. Both come from the *same* style. Combining A to B with B to A leaves 66 probabilities that sum to one. The critic hears their square roots, so a rare substitution has a voice too. It also hears four concentration measurements, one before and one after pooling the eight styles for both first and second place. This separates a set of indecisive votes from a set of decisive votes that disagree. The two populations make their own predictions. A reference winner never assigns a target to a generated style.

The `order` critic asks which movement would come first, second, third, fourth and fifth. The fourth place matters if the player has just seen the first three. Fifth is the nearest challenger. For each zero-based place `k`, give a movement with score `s` the logit `(11 − 2k) × s − Σ |s − t|`, summing over all twelve scores `t` on the same ballot. For two neighbours at positions `i` and `i + 1` in descending order the logit difference is `(2(i − k) + 1) × (sᵢ − sᵢ₊₁)`. So the logit peaks at the requested place. Softmax at temperature .14 spreads credit across close calls and splits a tie evenly.

With five places and twelve choices, that gives 60 average shares across styles. Ten more readings distinguish unanimous uncertainty from disagreement. At each place we measure how often a second vote from the *same* ballot would agree and how often a vote from a *different* ballot would agree. The [tie test](test_response.py) constructs two electorates with the very same shares. One always ties for fourth. The other always has a decisive fourth but disagrees about who it is.

There is a second difference between a training row and a real crossing. The player blends two learned inputs in the ratio 84 to 16 before evaluating the network. With `--route-blend` we also do that during training. The partner belongs to the previous position in the batch, a different cue. The resulting pair receives just the current cue. Every sampled row plays both roles and receives gradients from both. The recipe still updates exactly the sampled rows.

[The replay](audit_choices.py) takes all 350 reserved ordered pairs and gives each two readings of music. With the scene pair fixed it plays all 384 primary styles in [the JavaScript player](choices.mjs), holding the second style fixed across the music swap. We repeat the opening choice with the three most popular reference transitions excluded. The longer rotation rule never needs to intervene in this test.

* **Total variation** is half the sum of absolute differences between the predicted and reference shares of the twelve choices. Lower is better.
* **Effective choices** is the exponential of the entropy of each distribution, averaged across scene pairs and readings. Four equally likely movements score four.
* **Changed by music** counts the fraction of styles that change their vote for the same scene pair when only the music changes.

The reference draws 4,096 six-dimensional styles. A second, independent sample of 384 styles shows the sampling error on a table of that size. There is no reason for the same row number in different generators to choose the same movement.

```sh
for view in preference blank intervals
do
    python3 -B training/renew.py --baseline build/gravity-library --groups crossings \
        --names segue --style-critic "$view" --out "build/choices/$view"
done
python3 -B training/renew.py --baseline build/gravity-library --groups crossings \
    --names segue --style-critic preference --route-blend --out build/choices/duet
python3 -B training/audit_choices.py build/gravity-library/models build/choices/*
```

For the longer games, add `--steps 32800` or `--steps 49200`. Use `--style-critic runoff` for the withdrawal experiment and `--style-critic order` for the five places. Add `--split holdout` to the replay after selection. The model inputs include scene features and the four coordinates of a musical phrase. Recent history is applied to the scores in the player.

[Selection](compare_renewal.py) also runs the validation replay in Node. A lower error on the twelve real-valued scores can make the winning choice worse. We require lower total variation for both the opening and alternate distributions and at least as many effective choices as in Gravity. All the original coverage, variation and score checks still apply. These extra checks were added after seeing the mismatch on the validation pairs. No test pairs enter selection.

### Which router survived the replay?

The player keeps Gravity. We tested 27 challengers, including the same six-coordinate and eight-coordinate generators at longer budgets. The table shows a few revealing cases. The first three numbers measure error. Smaller is better. In the last two columns larger numbers mean more effective choices.

| Segue on validation | Score | Opening | After three exclusions | Opening choices | Remaining choices |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gravity | .09641 | .1381 | .1571 | 3.32 | 3.80 |
| First refit | .09633 | .1410 | .1554 | 3.26 | 3.77 |
| Five places | .09117 | .1284 | .1485 | 3.40 | 3.84 |
| Five places with blended inputs | .10655 | .1033 | .1158 | 3.72 | 4.10 |
| Eight coordinates with runoff | .09428 | .1232 | .1313 | 3.37 | 3.76 |

Five places won on the distribution of scores but lost too much local spacing at fixed cues. The blended version produced better choices despite a worse score. The wider runoff improved both distributions but left fewer choices after excluding three recent transitions.

We checked the result on **350 different ordered pairs** after selection. Opening and alternate errors were .1450 and .1575 for Gravity, .1449 and .1579 for the first refit, .1104 and .1142 for five places with blended inputs. The discrepancy between predicting a set of scores and predicting the final choice is worth measuring. We kept the existing selection rules for this release.

## Sending a pulse along a title

Watch the jellyfish when a title arrives. [Mantle](../src/transport/materials.js) controls the arriving letters and Effervescence carries the disturbance into the surrounding water. The two also play together in Comb, Octopus and Cuttle. A pulse running along the line can average to zero across the whole name. How can a critic tell which way it travelled?

[The phase critic](response.py) gets the sine and cosine of **time plus position** and **time minus position**, together with the change from the previous instant. One pair stands still when a wave travels in one direction, the other when it travels in reverse. The same generator still gets the original [time, position and music](inertia.py). We trained three versions each for seven gestures, including Systole which already used phase in Gravity.

| Two winners | Step chosen | Gravity ↓ | Same budget, no phase ↓ | With phase ↓ | Styles in extended validation |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mantle | 4,400 of 10,000 | .06863 | .06912 | .06510 | 384 |
| Effervescence | 8,400 of 8,600 | .06786 | .06510 | .06040 | 384 |

The three error columns use the combined test score. Both winners used a joint critic. The middle comparison holds the longer budget fixed. Flurry, Systole and Slipstream illustrate why we also check spacing. Their joint phase runs beat Gravity on the combined test score but failed a spacing check. The ordinary refit won for Slipstream.

```sh
trial_wave() {
    out="$1"
    shift
    python -B training/renew.py --baseline build/study/v112 --out "build/study/$out" \
        --groups crossings --names mantle flurry cleave slipstream effervescence shiver systole \
        --phase "$@"
}
trial_wave phase-joint
trial_wave phase-split --interface both
trial_wave phase-intervals --interface both --style-critic intervals
```

## Following a grain between letters

[Each flight](../src/transport/nibs.js) has five strands and 25 positions along each strand. One prior row and one snapshot of music travel the whole length. The destination across the line depends on the strand and which hand is writing. In the earlier training pairs the destination was independent of the strand, the time step varied and the two cues could have different music.

The `--path-pairs` experiment keeps half the original pairs. In the other half, pick one of the five strands, set its destination using the hand, hold the musical cue fixed and draw two adjacent knots. A separate random stream chooses the replacements so later batches still visit the same music as in the control.

There is also a way to let the critic see a whole circle of different grains at once. Write the displacement as a centre plus a rotating vector. In the local frame of [the player's chord](../src/transport/flight.js), an extra clock or grain phase rotates just that vector. We pass the critic four coordinates in units of the stroke's span.

* The centre is the learned offset along and across the chord, after the arc and aspect corrections.
* The last two are the sine and cosine components of the rotating vector, scaled by its predicted radius and the same arc.

For the `flight` view the critic hears the mean and standard deviation of the four changes across four styles. The control `blank-flight` zeros those eight observations with all the same layers and cues. Only the geometric controls and the musical accent join the condition. Neither projection adds any inputs to the player. The third split trial also compares the variation across styles.

```sh
trial_knots () {
    result=$1
    shift
    PYTHONPATH="$PG19" python -B training/renew.py --baseline build/gravity-library \
        --groups crossings --names cadenza cinders waterline lattice --path-pairs \
        --out "build/study/$result" "$@"
}
trial_knots path-pairs
trial_knots path-control --interface both --critic-view blank-flight
trial_knots path-flight --interface both --critic-view flight
trial_knots path-styles --interface both --critic-view flight --style-critic intervals
PYTHONPATH="$PG19" python -B training/path_replay.py build/gravity-library/models build/study/path-* \
    --names cadenza cinders waterline lattice --split valid --out build/paths.json
```

The [replay](path_replay.py) visits all 384 rows once per strand, 16 at a time over 24 musical cues. It compares the average path and its changes against a separate set of reference performances. Each style stays fixed for the full length of a strand. We also look at bend, spread and the fastest 1% of displacements. A perfectly still performance would have no jumps at all. Those measures help us spot a gesture that stopped moving.

For one style at each cue [Node runs the actual player](path_replay.mjs) in both directions, using the strand centre and two grain settings. We check all five strands at all 25 knots **and** the points halfway between them. The player interpolates the eight predictions before it computes the arc and rotation. Interpolating two finished positions would produce a different answer.

### How much variation reaches the picture?

Lattice was the one replacement among the four pens. It reached its chosen checkpoint at step 9,900. Cadenza, Cinders and Waterline retain their Gravity fits. The table uses fresh test data after selection. The centre and velocity columns are RMS errors of the **mean** four-coordinate paths, measured in spans and spans per knot. Variation measures the spread around that mean. Speed includes all 16 performances. A ratio of one matches the reference.

| Lattice | Combined test error ↓ | Centre ↓ | Velocity ↓ | Variation | Speed | 99th percentile speed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Gravity | .06646 | .03760 | .01443 | .869 | .994 | 1.000 |
| First refit | .06055 | .02816 | .01263 | .854 | .986 | .982 |
| Adjacent knots | .06087 | .03282 | .01048 | .903 | .993 | .999 |
| Split with eight zeros | .06310 | .03775 | .01704 | .954 | 1.000 | 1.035 |
| **Split with flight velocity** | **.05921** | **.03611** | **.01929** | **.975** | **1.013** | **1.068** |
| Also compare styles | .06272 | .03950 | .02218 | .987 | .968 | 1.017 |

There is a tradeoff. Adjacent knots alone gave the most accurate change in the average path here, but crowded the styles on the fixed-cue validation check. The selected fit varied more naturally from strand to strand. It also had a larger error in the change of the average path, and the fastest 1% of its displacements travelled further.

[The screen check](../tools/check-trails.mjs) follows each individual dot through a whole arrival or departure in the actual Canvas drawing code. It compares successive positions and second differences at 30 frames per second. The weight of a match is the minimum light deposited by that particle across the frames, counting both settled ink and airborne grains. A dot appearing or vanishing cannot create a spurious jump. Distances are in units of the displayed letter height.

```sh
# Prepare the playback stills once with npm run lab:crossings
node tools/check-trails.mjs --weights build/gravity-library/models --out build/flight-before.json
node tools/check-trails.mjs --weights models --out build/flight-after.json --compare build/flight-before.json
```

Across nine scenes in two layouts the check followed 2,252,360 successive displacements. For each scene and width we compared the 99th percentile to the same measurement with Gravity's Lattice. The median ratio was .999 and the largest was 1.042. For second differences these ratios were .997 and 1.068. The far tail is busier. At the 99.9th percentile of second differences the largest increase was 12.5% in Metropolis at 1,280 pixels wide.

For both commands the rest of the player stays the same. Use `--scene vitrail --frames build/vitrail` to inspect the two layouts frame by frame. The [GPU comparison](../tools/check-pen.mjs) checks the corresponding positions in the WebGL shader.

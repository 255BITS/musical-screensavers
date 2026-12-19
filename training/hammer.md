# Did it hear the beat?

[Download Hammer & Felt](https://github.com/255BITS/musical-screensavers/releases/download/v1.13.0/hammer.html) and open it in a browser. Press **Play**, then **Next difference**. Pick one row to add a click at each point where that detector would send a note across the screen. Switch rows mid-phrase. **Music only** takes the clicks away. The music keeps its place.

[![A musical phrase and four sets of detected strikes](../previews/hammer.png)](https://github.com/255BITS/musical-screensavers/releases/download/v1.13.0/hammer.html)

The lowest row of dots in each strip is bass. Midrange sits in the middle and treble runs along the top. A short line connects the start of a note to the instant the player heard it. An open circle means the detector missed a note. A cross is an extra strike. The dots are computed from the sound. Only the matching code knows the original note times.

You can open your own audio and move the start of the excerpt. All four detectors still work. The lab shows the strikes without grading them, since it has no reference notes for your recording. The added clicks play on their own audio channel after analysis. The page works offline and never asks for a microphone.

Open **All 64 phrases** to see the results across the entire test set. Changing the meter recalculates the four strips above and switches to the corresponding set of results below. Turn off **Average all eight training seeds** to compare individual runs. The plot underneath traces every 100 steps of the longer run. Slide back to see which checkpoint would have won with less time. The four listening rows always use the winners for their stated budgets. Try seed 2, where the later weights never beat the earlier ones, then seed 8, where the best checkpoint moved to step 9,700.

## Does lower prediction error mean a better picture?

The screensaver uses two small networks in sequence. [Hammer](../src/radio/attack.js) compares the latest sound and a version with its new rises removed. Felt votes on whether the change warrants another strike. A false positive here can light up a jellyfish or push a title when the music is holding still.

We tried a different way to present the music to ParticleGAN during training. The player row uses the existing Hammer trained with a joint input. For the other rows, the [training code](response.py) supplies the musical cue separately from the random input to the generator and from the measurements passed to the critic. The critic sees **32 cue coordinates** and **48 output statistics**. The exported generator takes the same 16 controls and six style coordinates either way. The 384 styles are learned. The split models are interchangeable for this test. Felt, the timing rules, meter, songs and style choices stay fixed.

On the first split-input run, seed zero, moving from 0.18.1 to 0.19.0 reduced test W₁ from .02411 to .01151. We set that pair aside before repeating the experiment with seeds 1 through 8. Each fit received the same 4,900 steps. We chose a whole checkpoint every time, using the existing [validation rule](crossings.py) at 100-step intervals. The scores below did not determine the checkpoint.

| Split input | Mean validation score | Mean test W₁ | Lower test W₁ in the pair |
| --- | ---: | ---: | ---: |
| 0.18.1 | .06706 | .01782 | 1 of 8 |
| 0.19.0 | .05802 | .01298 | 7 of 8 |

**Prediction error fell by 27%.** W₁ compares the distribution of generated controls with the target on 1,536 separate examples. We sort the values along 64 random directions and each of the eight output axes, then average the absolute gaps between matching ranks. This is an evaluation metric. It never moves a particle. The output still has to pass through Felt and the player's timing rules. To measure what happens next we made 64 new [arrangements](ear-training.mjs) with 3,581 known note starts. Each screen update gets only finished audio windows. A strike can claim a note once, in the correct register and within 120 ms after it starts.

| Display at 30 fps | F1 on 0.18.1 | F1 on 0.19.0 | Difference | Paired 95% interval |
| --- | ---: | ---: | ---: | ---: |
| Steady | .89923 | .90030 | +.00107 | −.00086 to +.00298 |
| Uneven | .89824 | .89904 | +.00080 | −.00106 to +.00276 |
| Uneven, three bands only | .75537 | .75587 | +.00050 | −.00185 to +.00285 |

F1 is twice the number of correct detections divided by the number of notes plus the number of strikes. All three intervals include zero. The [crossed bootstrap](../tools/attack-score.mjs) draws whole pairs of training seeds and whole songs with replacement 3,000 times. Each draw uses one song list across all sampled seeds. We compute F1 over that list for each fit, take the difference inside each pair, then average the differences. The intervals describe these conditions, with only eight training pairs. Music from a listener's collection can behave differently.

On uneven playback with all twelve sub-bands the existing player found 2,970 real notes and made 58 extra strikes. The 0.19.0 split fits averaged 2,983.1 real notes and 72.1 extras. The mean gain of 13.1 real notes came with 14.1 more false strikes, including 4.5 more away from any real onset. This comparison uses the same Felt that learned with the player's Hammer. It tells us the effect of changing Hammer on its own. We kept the quieter pair in the player.


## What if we let it run four times as long?

We gave each 0.19.0 run **19,600 steps**. Every validation reading through step 4,900 matched the first run exactly. The selection rule moved to a later checkpoint in five runs. In seeds 2, 3 and 5 the exported weights stayed byte for byte identical. The lab contains 24 training runs and 21 distinct experimental generators.

The average validation score went from .05802 to .05698. Mean test W₁ fell another **4%**, from .01298 to .01245. It improved in three pairs, stayed the same in three and got worse in two. A large part of the gain came from seed 8, where W₁ fell from .01446 to .01163.

| Display at 30 fps | F1 at 4,900 | F1 at 19,600 | Paired 95% interval for the change |
| --- | ---: | ---: | ---: |
| Steady | .90030 | .90018 | −.00081 to +.00058 |
| Uneven | .89904 | .89904 | −.00061 to +.00062 |
| Uneven, three bands only | .75587 | .75625 | −.00029 to +.00126 |

On the uneven full meter the extra training found half a note more per 3,581 notes on average. It also added .625 false strikes. We found no consistent gain in note detection. This is specific to Hammer. For [the rest of the collection](README.md#what-did-the-longer-training-buy) many of the new fits changed the shapes visibly.

## How fast is a fit?

One part of the split-input game was unusually slow. ParticleGAN calls `zero_eigh_symmetric` on one 48 × 48 matrix or a batch of 64. Each call can require eight sweeps through 1,128 pairs of columns. The reference implementation expresses the rotations as many small PyTorch operations. The [optional benchmark](hammer_bench.py) moves this loop to [C](jacobi.c) and processes four independent matrices at a time for the batched case.

The same pairs rotate in the same order with the same stopping test. We use double precision, turn off fused multiply-add contraction and fast math, and use the CPU wheel's own vector hypotenuse function. PyTorch still handles symmetrization, sorting and the final cast. Other shapes go to the original function. The GAN objective, particle updates, validation and checkpoint selection stay unchanged.

In two runs on a shared Ryzen AI Max+ PRO 495 workstation, we executed both loops on **every input** encountered in a full 4,900-step run. We compared the bytes of the eigenvalues and eigenvectors after each call. All 636,806 matrices matched. These times cover that calculation alone, including packing and unpacking.

| ParticleGAN | Calls | Matrices | PyTorch | Compiled | Ratio |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.18.1 | 9,798 | 318,435 | 9,848.9 s | 116.3 s | 84.7× |
| 0.19.0 | 9,797 | 318,371 | 9,783.0 s | 118.6 s | 82.5× |

For the eight fresh pairs on that machine the median times with the compiled loop were 207.5 seconds on 0.18.1 and 243.7 seconds on 0.19.0. The eight 19,600-step runs took a median of 1,195.3 seconds each. These elapsed times include training, validation and export after loading Python and compiling the loop. Each worker used one CPU thread. Other jobs shared the machine.

### From process launch to exported weights

A second workstation with a Ryzen 9 5900X ran each unmodified ParticleGAN release and its compiled counterpart through 4,900 steps on seed zero. Here the clock includes startup and compilation. On both versions, the model and the full JSON training report matched byte for byte across the two paths and the instrumented comparison on the other machine.

| ParticleGAN | Reference | Compiled | Reference steps/s | Compiled steps/s | Wall time ratio |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.18.1 | 24,299.0 s | 451.0 s | 0.202 | 10.86 | 53.9× |
| 0.19.0 | 24,480.2 s | 567.3 s | 0.200 | 8.64 | 43.2× |

These were single runs at different times on a shared computer. The timing ratios apply to this split-input Hammer experiment. Most games in the [training sweep](README.md#choosing-a-device) spend their time elsewhere. The compiled loop is optional and has no effect on playback.

## Replay the experiment

For the interactive version, run `npm ci` and `npm run lab:hammer`. This reads [the archived weights from 24 trials](hammer.bin.gz), the player's Hammer and Felt, and the same JavaScript meter and [event matcher](../tools/hammer/performance.js) used for the measurements. The test arrangements start at seed 1,150,000. The page reruns the selected detectors when you change the music or settings. The training seed changes only the experimental rows. Run `npm run check:hammer` to recompute every count and both sets of paired intervals in [the whole study](hammer.json) from the archived weights. The replay checks 25 runs on 64 phrases with three meter settings, or 4,800 performances.

For fresh fits, start with the pinned Python and Node [environment](README.md#reproduce-locally), both ParticleGAN checkouts and the frozen recordings. The ordinary ParticleGAN implementation is available on either release. `--mode check` runs that implementation alongside a compiled CPU loop and compares every value and vector byte for byte. `--mode fast` uses the compiled loop alone for the supported shapes. Use `--mode reference` for the ordinary implementation. The fast path requires the pinned Linux x86-64 PyTorch 2.15.0 CPU wheel, AVX2 and a C compiler.

```sh
python3 -B training/reference.py --hearing --frozen
export ATEN_CPU_CAPABILITY=avx2 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1

PYTHONPATH="$PG19:training" CHECK_JACOBI=1 python3 -B -m unittest training/test_hammer_bench.py
PYTHONPATH="$PG19" python3 -B training/hammer_bench.py --recipe unified_v21 \
    --mode check --steps 4900 --out build/checked
PYTHONPATH="$PG19" python3 -B training/hammer_bench.py --recipe unified_v21 \
    --mode fast --steps 4900 --against build/checked --out build/fast
```

Use a fresh output directory for each training run. The seed changes the generator and particle initialization while keeping the draw of musical examples fixed. These 24 jobs can run independently. Keep each pair on the same hardware.

```sh
run_hammer () {
    PYTHONPATH="$1" python3 -B training/hammer_bench.py --recipe "unified_v$2" \
        --mode fast --seed "$3" --steps "$4" --out "build/ears/$5-$3"
}
for seed in 1 2 3 4 5 6 7 8
do
    run_hammer "$PG18" 20 "$seed" 4900 v20
    run_hammer "$PG19" 21 "$seed" 4900 v21
    run_hammer "$PG19" 21 "$seed" 19600 long
done

for budget in '' '--longer'
do
    node tools/check-attacks.mjs --replicates build/ears $budget
    node tools/check-attacks.mjs --replicates build/ears $budget --uneven
    node tools/check-attacks.mjs --replicates build/ears $budget --uneven --broad --unmarked
done
```

The [paired report](../tools/replicate-attacks.mjs) checks the recipe, training budget, seed and generator digests before scoring. `--longer` compares the two 0.19.0 budgets. To replace the frozen lab with your own 24 verified fits, run `node tools/hammer/bundle.mjs --record build/ears`, then `npm run lab:hammer`. The resulting `build/hammer.html` works without Python, Node or an internet connection. None of these trials enter the installed screensaver.

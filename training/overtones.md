# Hearing a note in Overtones

Play the **Overtones** excerpt in the offline lab. The first bar dies away. Listen for the kick in the space that opens up at 1.25 seconds. Try muting the bass response. The same sound plays, the same two pictures meet and the same camera moves. The low wave that crosses the image is gone. Turn it back on and scrub through the strike a frame at a time. Four seconds of music before the excerpt let the meter settle.

## How a note gets into the picture

1. [Hammer](../src/radio/attack.js) hears a packet twice with exactly the same learned style. The second reading keeps the volume, spectrum and slowly changing contrast. We erase the instantaneous rises. The difference between the two outputs estimates how much of the current sound **just started**. Sustained notes can stay loud without producing another flash.
2. [Felt](felt.mjs) listens for a real attack in the difference. It learned from short recorded mixes of synthesized notes with known starting times. During training some performances lose their twelve fine bands, their beat and edge signals, or both. Four learned rows vote. Each register has its own threshold, release and minimum time before another strike. A later frame can strengthen an existing note.
3. [Drumhead, Bowed and Brushwire](../src/radio/overtones.js) each play a different impulse response. A single style travels with the note for all 33 time samples. Other strikes can join it. There are 64 positions along each string. A brush can be dying away at one end while its crest is still crossing the other.
4. [Soundboard](../src/radio/soundboard.js) receives the position and brightness of the material and its geometry relative to three hand-placed sound sources. It writes travel and strength into a 22 × 13 × 4 volume for each scene. Both sides of a transition sample the same strings through their own volumes. [The shader](../src/radio/conduction.js) favours existing edges and colour. It leaves dark space and the camera alone.
5. [Tremolo](../src/transport/contour.js) hears the strings at nine places along a title. Bass and mids approach from opposite ends. Treble starts in the middle. Each location gets a second hearing with all three instruments at rest. Their difference bends the baseline and changes its light. The letter shapes, spacing and typeface stay fixed. The player receives 108 bytes of string samples, three sets of nine four-byte readings.

The learned particle tables and generators come from adversarial training. The input signals, timing gates, scene locations, wave playback, drawing and mixing are code. There is no additional fit to move individual particles after training. See [the Samara comparison](conditioning.md) for the matched ParticleGAN versions and budgets.

## Does it keep time?

[The attack test](../tools/check-attacks.mjs) plays eight new arrangements through the 24 kHz meter. A match requires the right register within 120 ms **after** the note. Every note can be claimed once. Extra strikes count against precision. The delay is measured to the detector, before screen scanout or audio hardware buffering.

With the first 23,600-step Felt fit, the validation mix contains 400 annotated notes. The uneven test varies frame time by up to 26%, skips an extra frame every 47 frames and adds up to 12 ms of delivery delay to each meter packet. Every candidate receives the same trace. These are synthetic timing tests.

| Display | Meter | Matched | Extra | F1 | Median delay | 95th percentile |
|---|---|---:|---:|---:|---:|---:|
| 30 fps | Full | 343 | 8 | .9134 | 38 ms | 56 ms |
| 30 fps, uneven | Full | 337 | 10 | .9023 | 47 ms | 72 ms |
| 60 fps, uneven | Full | 342 | 7 | .9132 | 36 ms | 52 ms |
| 24 fps, uneven | Full | 335 | 9 | .9005 | 49 ms | 75 ms |
| 30 fps, uneven | Three broad bands and level | 256 | 19 | .7585 | 50 ms | 74 ms |

The simple meter still misses some soft attacks in chords. A beat flag alone cannot light an empty band. [The runtime tests](../tests/overtones.test.mjs) try each isolated register across all 384 learned styles, a held chord after a seek, simultaneous high and low notes and the return of the lettering to rest.

```sh
node --test tests/overtones.test.mjs
node tools/check-attacks.mjs --valid
node tools/check-attacks.mjs --valid --uneven
node tools/check-attacks.mjs --valid --uneven --broad --unmarked
```

Omit `--valid` to evaluate separate test arrangements. The [paired frame test](../tools/check-conduction.mjs) also compares what actually gets drawn with and without the strikes. Run it after `node tools/build.mjs --qa`, once with `--all` and once with `--all --canvas`.

**[Listen to four detectors on the same notes](hammer.md)** to compare two ParticleGAN versions and a fourfold increase in training time across eight fresh pairs of seeds. The offline study can also read a local audio file.

## A close call at the keys

The extra `--extended` validation pass uses 64 other arrangements with their own delivery clocks and style rows. Every challenger receives exactly the same incoming music as the baseline. The report gives a paired 95% bootstrap interval for the change in F1. We sample **whole performances** with replacement, 3,000 times, keeping notes in chords, sustained phrases and clock hiccups together. This estimates variation across these arrangements under the test conditions. It cannot measure variation across training seeds or a listener's own library.

On its 3,371 notes, the longer Hammer with a control input improved F1 at a variable 30 fps from .9038 to .9054. It found 12 extra notes and made three additional false strikes. The interval for the difference ran from −.00099 to +.00437. On the three-band meter it added 19 false strikes, 18 of them off the beat. Average error alone can reward a busier picture.

```sh
python3 -B training/crossings.py --recipe unified_v21 --names hammer \
    --steps 19600 --latent 6 --temporal 3.2 --seed 0 --pack 4 --scale .73 \
    --coupling --interface both --critic-view control --out build/hammer-control
FELT=models node tools/check-attacks.mjs --valid --extended --uneven models build/hammer-control
```

The `keys` critic view for Felt asks whether four votes would let a note through. It hears each band's force and the smooth margin above each of two thresholds, one at rest and one with recent energy. The player also knows the history of a key, the presence of a rise and the availability of beat tags. The critic only approximates that decision. The `blank-keys` control gets nine zeros instead. Both get the same inputs on real and generated examples, and the generator never receives the dry note times. To compare them add `--critic-view keys` or `--critic-view blank-keys` to the Felt training command below.

## Practising with an uneven clock

The monitor and the sound card have independent clocks. At 24 fps an entire packet can pass between frames. At 75 fps the screen can show the same reading twice. We want a single attack in both cases. The `--delivery` experiment adds 128 new fourteen-second performances to Felt's training set. For each one it picks a nominal display rate from 24, 30, 45, 60 and 75 fps. Each packet waits up to 18 ms for delivery. The display interval varies by up to 38%, with a 2.8% chance of losing an additional frame. Only the latest complete packet that has arrived can be heard. Labels still refer to the end of the **audio** window.

The regular 44,230 examples stay intact, including 4,200 controls for a strike followed by two held frames. The irregular performances contribute 27,448 more examples. The reference script checks all 31 matrices against their fingerprints before copying them. The two runs differ in exactly one file, `felt-train.bin`. The two evaluation sets retain the same 4,755 and 4,919 windows.

Rebuild [the scores](README.md#reproduce-locally) including Gravity first. Use the same Hammer and Node 24.11.1 for both runs. A different JavaScript runtime can change individual floats even with fixed seeds. These commands keep the two sets of examples separate. Use the pinned ParticleGAN checkout on `PYTHONPATH`.

```sh
python3 -B training/reference.py --hearing --out build/even/build
python3 -B training/reference.py --hearing --delivery --out build/delayed/build
for clocks in even delayed
do
    (cd "build/$clocks" && python3 -B ../../training/crossings.py \
        --names felt --recipe unified_v21 --seed 0 --pack 4 \
        --latent 6 --scale .69 --steps 47200 \
        --curve-at 5900 11800 23600 47200 --out models)
    FELT="build/$clocks/models" node tools/check-attacks.mjs --valid --uneven models
done
```

### Which Felt reached the player?

We kept the regular-clock fit after 47,200 steps. Its best validation checkpoint came at step 46,700. In the 64-song validation set at 30 fps it picked up 29 extra onsets and added two false strikes, with the same four offbeat events. The delayed training run found 26 more onsets than the first fit, but it tripled the offbeat count to 12. On the uneven validation clock those counts were 4, 7 and 19 for the first, longer regular and delayed fits respectively.

After choosing the longer regular fit, we tested a separate set of 3,376 onsets. The full meter on an uneven display clock found **15 more real onsets with five fewer false strikes**. The median delay stayed at 44 ms. The difference on the simple meter was negligible. At a regular 30 fps the trade was 19 more onsets for four more false strikes.

| Test at 30 fps | F1 at 23,600 | F1 at 47,200 | 95% paired interval for the change |
| --- | ---: | ---: | ---: |
| Regular clock | .9085 | .9112 | −.00017 to +.00548 |
| Uneven clock | .9090 | .9124 | +.00035 to +.00649 |
| Uneven, three bands only | .7679 | .7678 | −.00213 to +.00185 |

Use the first [Overtones weights](https://github.com/255BITS/musical-screensavers/tree/9f7c582/models) as the first directory for an exact comparison. Give both folders the same Hammer. Two CPU families produced different validation trajectories from the same verified input files. Exporting the first 23,600 steps of the later run gives a different control.

```sh
mkdir -p build/first
git archive 9f7c582 models/hammer.json models/hammer.pgn models/felt.json models/felt.pgn | tar -x --strip-components=1 -C build/first
node tools/check-attacks.mjs --extended --uneven build/first models
```

## Keeping three voices distinct

Each voice gets its own 384-row table. We compared training setups across the trio because all three strings play the same note clock. The [critic](response.py) can hear two harmonics of the current strike and the change since its last reading. Give it four performances of one note. It can then hear pairs that are too similar, which movements coincide, and whether a velocity belongs to the style playing it. All the new inputs go to the discriminator. The player still runs a 17,452-byte generator per string.

At 39,200 steps the ordinary setup averaged .07537 on validation. Adding this information gave .07198 across the three voices. Brushwire alone scored slightly better with the ordinary setup (.07006 versus .07180). We kept the same critic design on the three voices for its lower average error and much closer match to the reference spacing. Brushwire's mean gap on 256 validation cues dropped from 1.735× to 1.011×. All 384 generated rows were distinct on every cue in every run.

| Voice | First test error | 19,600 | 39,200 | Picked at | Spacing on 256 validation cues |
|---|---:|---:|---:|---:|---:|
| Drumhead | .08184 | .07876 | .07597 | 37,700 | 1.022× |
| Bowed | .08261 | .07616 | .07507 | 36,400 | 1.040× |
| Brushwire | .07489 | .07361 | .07261 | 27,700 | 1.006× |

These are held-out errors of the checkpoints selected on validation. The score combines projected distance with errors in spread, centre and velocity using [the same weights](crossings.py) throughout. The mean fell from .07978 in the first fits to .07455, a 6.6% reduction. Each longer run matched all 196 validation readings and the selected bytes of its 19,600-step counterpart up to that budget.

```sh
python3 -B training/crossings.py --recipe unified_v21 --seed 0 \
    --names drumhead bowed brushwire --pack 4 --latent 6 --temporal 3.2 \
    --scale .42 --interface both --coupling --critic-view oscillator \
    --style-critic intervals --steps 39200 --curve-at 4900 9800 19600 39200 \
    --out build/strings
python3 -B training/curves.py build/strings --names drumhead bowed brushwire
```

## Play the networks back as music

[Overtones](../tools/overtones.py) is six four-bar phrases at 96 bpm. First we record a rhythm section. [The screen's own inference code](../tools/overtones.mjs) plays that recording into the three strings. Two virtual pickups, at positions 8 and 53, turn each string's response into the stereo harmony. We mix those voices with the original performance and run the meter again on the final recording. This last pass is the one you see. Live playback of your own music only changes the picture.

```sh
python3 -B -m tools.overtones
npm run lab:crossings
npm run check:lab
```

Use `npm run movie:overtones` for the [twelve-scene cut](../tools/cut.mjs) or `npm run player:demo` for the interactive album.

## Breaking a title into strokes

A long word used to travel to the same contact point as a single letter. Its tail could still be visible when every character had piled up. Six [release networks](../src/transport/release.js) now listen to each letter's proposed motion **after** its neighbours and the rest of the word have exerted their forces. A moving front crosses the ink. The letter keeps its size as it turns. Each grain peels off when that front reaches its position, taking speed and spin from the same network. A shadow, reflection or trail cannot carry the word through this test.

To let the music through, the body plays each moving letter twice. It receives the same row, time, position and mass with the live meter and with five silent inputs. The change in predicted displacement, delay and energy gives a bounded push to the rolling letter. The push is zero at both ends, and a heavy glyph moves less. The score never changes the clock or draws a fresh style halfway through a gesture.

We trained on [whole titles](leaving.mjs) and measured the held-out trajectories at four budgets. The middle columns show the error of the checkpoint chosen on validation data. The last column shows what happens if we simply play the weights at the end. Lower is better.

| Material | Motion | 4,300 | 34,400 | Chosen step | Last step error |
| --- | --- | ---: | ---: | ---: | ---: |
| Water | Keel sinks through the surface | .05990 | .05638 | 14,400 | .06520 |
| Marine life | Fluke lifts away from the animal | .06121 | .05308 | 15,200 | .05666 |
| Orbits | Precession leaves on a tangent | .06406 | .05573 | 28,500 | .05829 |
| Heat | Ember rises | .06421 | .05423 | 21,400 | .06285 |
| Glass | Shards fall across a pane | .06778 | .05328 | 11,500 | .05860 |
| Flowers | Pappus catches the wind | .06601 | .05665 | 33,700 | .06343 |

For water and marine life we also let the critic compare the separation of four interpretations at each instant. Both passed the validation and 256-cue spacing checks. On the smaller validation sample the mean distance from a fresh gesture to the nearest style fell from 1.232 to 1.094 times the reference for Keel and from 1.246 to 1.111 for Fluke. The change in held-out motion error went in opposite directions. Keel rose from .05583 to .05638 and Fluke fell from .05397 to .05308. We kept the decisions made on validation. The other four materials retained their original critics.

The [release test](../tools/check-release.mjs) tracks 318 departures across 53 scenes in landscape and portrait. It weights each particle by opacity times radius squared. Halfway through the exit, the median word retained 77% of its ink, up from 24% in Gravity. Four fifths of the way through, the remaining grains spanned 112% of the original width, up from 66%. Width here is the horizontal standard deviation divided by its reading value. At the very end all the ink is gone. The [renderer test](../tools/check-pen.mjs) follows matching prior rows through Canvas and the WebGL vertex shader and checks coordinates before compositing.

With the music examples and lab plates prepared, run

```sh
python3 -B training/crossings.py --recipe unified_v21 --names precession ember shards pappus \
    --steps 34400 --latent 6 --temporal 3.2 --seed 0 --pack 4 --phase-critic --scale .55 \
    --curve-at 4300 8600 17200 34400 --out build/release
python3 -B training/crossings.py --recipe unified_v21 --names keel fluke --style-critic intervals \
    --steps 34400 --latent 6 --temporal 3.2 --seed 0 --pack 4 --phase-critic --scale .55 \
    --curve-at 4300 8600 17200 34400 --out build/release
python3 -B training/curves.py build/release --names keel fluke precession ember shards pappus --split holdout
node tools/check-release.mjs --check
node tools/check-variation.mjs
node tools/check-pen.mjs --all
```

## Hearing a bend at nine positions

[Tremolo](overtones.py) plays a line of type as a single object. The style and material stay constant across all nine positions. A low note moves to the right, a bow to the left, a brush from the middle out. Reverse the hand and all three directions reverse. In training, the critic sometimes hears the same position one display frame earlier. With `--across` we replace half of the training comparisons with the adjacent position at the current instant. Both runs also compare the playing string to silence 56% of the time. Silence must keep the original position. Otherwise the difference can contain part of the shape of the type.

[The sampler](pickups.mjs) gives the two experiments the **same** notes, clocks, first positions and 12 live bytes. Only the second hearing can change. Each 25-byte row begins with its first position in the low four bits. The upper four bits are zero for a time comparison and the one-based second position for a spatial comparison. Validation and all five test sets keep their original time comparisons. The optional delivery study appends 48 independent phrases at irregular display intervals during training.

A reversal exposed a small discontinuity in the player's filter. Consider a string at +0.5 travelling toward −0.5. Choosing the attack or release speed by the larger magnitude can send it to opposite sides of zero on a rounding error. Now the old pressure releases and the new pressure attacks simultaneously during a reversal. A strike from rest and the decay after a note keep exactly their previous timing.

A second experiment lets the critic hear tension in a chord. With `--critic-view tension` its four extra measurements depend on the material, distance from the centre, phase and relative strengths of the three strings. All four vanish in silence. A turn or stretch can change the evidence for the discriminator even when the total volume is steady. The paired control uses four zeros. Each critic hears the four values now and their change along the pair.

[The replay](pressure.mjs) passes 48 synthetic performances through the meter and the actual player, including 24, 30, 45 and 60 fps with uneven delivery. [The audit](audit_pressure.py) listens at every position with 16 styles per performance. Each of the 384 learned rows gets two complete performances. A recorded row per performance also has to agree with the actual browser code to within 0.000003 throughout. The other population plays 16 reference styles in opposite pairs. A style persists through the entire clip in both cases.

We compare the average response, the change between frames and the difference between adjacent positions. Each error is the mean absolute discrepancy between style averages divided by the mean absolute size of the corresponding reference quantity. A separate ratio compares the magnitude of **all** responses to that of all reference styles. This catches a smooth but inert result even if the averages look good. The 99th percentile ratio concerns the fastest frame changes.

```sh
node training/tremolo.mjs build/along.bin.gz --frozen --delivery
cmp build/along.bin.gz training/tremolo.bin.gz
node training/tremolo.mjs build/across.bin.gz --frozen --delivery --across
node training/pressure.mjs
python3 -B training/audit_pressure.py build/pressure.json.gz models
node training/pressure.mjs --holdout
python3 -B training/audit_pressure.py build/pressure-test.json.gz models
```

Append candidate directories after `models` to play each one against the same recorded inputs. A pressure recording contains the exact string samples, delivery times, source hashes and player trace. Nothing in the recording is used to fit weights.

### The bend the player uses

We gave the discriminator a stronger view of the **change** between two readings. A scale of 3.2 on that comparison worked best with a regular time pair. On 48 validation performances the frame-change error was .07550 with two moments at one position and .08047 when we sometimes substituted an adjacent position. The scale of 2.4 slightly favoured the neighbour (.09069 versus .09106). The explicit tension view reached .13039 with neighbours, behind the simpler view. None of these scales multiplies the motion on screen.

The new recording contains 26,614 training pairs, including the irregular deliveries. The training run checked the generator every 100 steps. On the separate test gestures the best validation picks scored .07013 at a budget of 4,300 and .06505 at 8,600. By 17,200 the run had already found its best checkpoint at **9,600**. Doubling the budget twice more kept the same weights and score of .06389. The raw last iterate at 68,800 scored .07290.

The following replay kept the same Hammer, Felt and three strings for both trials. We changed just the Tremolo export. We played 48 fresh arrangements over 25,992 display frames with four frame rates. The largest absolute difference between player and audit for the recorded style was below .00000042.

| Error in the player | First Tremolo | New Tremolo | Phrases improved | Mean reduction | 95% interval |
|---|---:|---:|---:|---:|---:|
| Pressure | .09333 | .06458 | 44 of 48 | 30.8% | 25.8–35.6% |
| Change over time | .10734 | .07558 | 47 of 48 | 29.6% | 25.9–33.3% |
| Change along the title | .14987 | .10435 | 48 of 48 | 30.4% | 27.5–33.2% |

At the 99th percentile the magnitude of the frame change went from 1.0174 to **1.0087** times the reference. Strong accents survived. The intervals resample 24 pairs of performances 10,000 times, keeping together both uses of each set of 16 styles. They describe this synthetic set and this training seed. Timing on actual audio equipment can differ.

```sh
mkdir -p build/first-bend
git archive e0b9c6a models/tremolo.json models/tremolo.pgn | tar -x --strip-components=1 -C build/first-bend
node training/pressure.mjs --holdout
python3 -B training/audit_pressure.py build/pressure-test.json.gz build/first-bend models
python3 -B training/crossings.py --recipe unified_v21 --names tremolo \
  --steps 68800 --latent 6 --temporal 3.2 --seed 0 --pack 4 --scale .72 \
  --curve-at 4300 8600 17200 34400 68800 --out build/bend
python3 -B training/curves.py build/bend --names tremolo --split holdout
```

The trainer reads [the recorded pairs](tremolo.bin.gz). Generate alternative recordings in separate training directories. For a matched replay, keep the first 12 bytes of wave data and the first position in every example. The new recording changes only the second hearing during training.

## Following the wave between cells

Soundboard receives one position and one brightness. It predicts arrival, strength and a direction. The [player](../src/radio/overtones.js) samples one style at 22 × 13 sites and four brightnesses. These 1,144 calls happen as a scene is prepared. WebGL filters the resulting volume in three dimensions. [Canvas](../src/radio/sounding-paper.js) now precalculates the two spatial interpolations and interpolates the moving brightness and the 64 samples of each string every frame. The map costs 988,416 bytes per cached scene. Canvas keeps at most three.

Each scene uses one eight-slice WebGL texture. The first four slices hold travel times and the next four hold tone. Sampling ends at the centre of the last slice of each set, so a bright highlight cannot pick up values from the other set. This saves one texture per scene, including both scenes in a crossing. The galaxy stays within the player's budget at 23 textures.

We compared this layout with two separate textures on an RTX A6000 just before the Tesla material fix. We played the same bass, mid and treble notes in all 53 scenes, reading 16 images per note at 96 × 54. Of 13,188,096 sampled pixels, nine differed by one code value in a colour channel. To repeat the test, save the earlier QA build from [49fb7b5](https://github.com/255BITS/musical-screensavers/tree/49fb7b5) as `build/dual.html`. Run these commands at the packing commit, with the same browser and GPU for both viewers.

```sh
node tools/build.mjs --qa
node tools/check-conduction.mjs --all --against build/dual.html
```

The [spatial training experiment](lightwriting.py) asks the discriminator to listen to four styles on two adjacent cells of the same photograph. Each pair uses one style across both locations, including on the generated side. The critic hears both the mean change and the spread of changes. At the edge, an outward step goes back into the picture. A control uses the same first cell twice. Both runs preserve the ordinary sequence of locations and style draws. These measurements enter only the adversarial game. There is no additional fitting pass.

With `--critic-view front`, four listening channels modulate distances to the three sources by local brightness. A change in brightness can increase one channel and decrease another. The critic sees the values at the chosen cell and the difference to the next one. Both this experiment and its `--critic-view control` run use the same two-input interface and paired style measurements. Neither gives the generator the measured travel times.

[Replay the board](audit_board.py) to measure the two byte volumes created by the real JavaScript player on the eight validation scenes. Sample them at the measured grid's cell centres with its recorded brightnesses. Compare 64 learned rows with 64 reference hands. Arrival and strength are mean absolute differences of sorted samples in each cell. To measure direction of travel, average over styles first. Count an agreement when the arrival change across neighbouring sites has the correct sign. Omit small reference differences under .015 of a complete crossing. This is a spatial test, independent of the note detector.

With the first Soundboard fit the old nearest-cell sampler got **69.4%** of these directions right. Trilinear sampling gave **96.8%** with the same weights. The arrival error fell from .0595 to .0547 and strength error from .1077 to .0505. The [Canvas test](../tests/overtones.test.mjs) also compares the actual shading code with an independent eight-corner calculation.

```sh
python3 -B training/audit_board.py models
for view in adjacent self
do
    python3 -B training/crossings.py --recipe unified_v21 --seed 0 \
        --names soundboard --pack 4 --latent 6 --scale .52 --temporal 0 \
        --steps 21600 --curve-at 5400 10800 21600 --board-critic "$view" \
        --out "build/$view"
done
python3 -B training/audit_board.py models build/adjacent build/self
```

Use `--split holdout` only after selecting the fit. Run the generator in [soundboard.mjs](soundboard.mjs) only to prepare a new dataset. The training and comparison commands above use the same frozen measurements.

### Keeping the wave in focus

We chose the `intervals` version of Soundboard after comparing eight fits on the same eight validation scenes. Its best checkpoint was at 7,700 of 21,600 steps. The extra measurements tell the discriminator how often four styles give nearly the same answer at one place, and which properties of the echo move together. The exported generator still gets one position at a time.

| Validation fit | Combined error | Style spacing | Arrival error | Strength error | Slopes correct |
|---|---:|---:|---:|---:|---:|
| First 5,400 steps | .07236 | .817 | .05474 | .05053 | 96.79% |
| Same game for 21,600 steps | .06855 | .814 | .05305 | .04561 | 96.97% |
| Adjacent cells | .07167 | .832 | .05735 | .04887 | 96.28% |
| Same cell twice | .06533 | .784 | .05065 | .04302 | 97.17% |
| **Intervals** | **.05968** | .939 | .05274 | .04336 | 96.92% |

An ideal spacing ratio is one. The same-cell control had the lowest arrival error and more clumping. Intervals passed both [style checks](compare_renewal.py) and had the lowest combined validation error. The last column tests direction between sites, a different question from the orientation that the network predicts inside a cell.

We then played the chosen fit on seven separate scenes. With the same interpolation on both versions, arrival error fell from .05305 to .04754 and strength error from .03927 to .03527. Slope agreement went from 96.98% to 96.87%. The largest visible difference in the experiment still came from how the player samples the wave.

```sh
python3 -B training/crossings.py --recipe unified_v21 --seed 0 \
    --names soundboard --pack 4 --latent 6 --scale .52 --temporal 0 \
    --steps 21600 --style-critic intervals --out build/board
python3 -B training/audit_board.py build/first/models build/board --split holdout
```

Use the original [5,400-step fit](https://github.com/255BITS/musical-screensavers/tree/9f7c582/models) in `build/first/models` to repeat that comparison.

## A full rotation with music

The [playback test](../tools/rotation.mjs) lets the paired viewer play through all 44 music visuals at normal speed. It supplies seven recorded scores to the meter and changes the title on an independent clock. Throughout the show the same **Favorite** button must keep focus. The test checks that every transition advances in order, carries the motion and lettering cues, and finishes without a player action. Both runs visited every music visual once before any repeated. No seasonal scene interrupted either run.

| Browser | Time | Meter reads | Intervals during transitions | Median | p95 | p99 | Longest |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| WebGL2 | 24m 31s | 41,419 | 3,273 | 33 ms | 47 ms | 65 ms | 158 ms |
| Canvas | 25m 44s | 34,549 | 2,929 | 35 ms | 75 ms | 139 ms | 234 ms |

These are intervals between cues reaching the controls while both scenes are moving. They include browser scheduling. They do not measure the time to draw one frame or the delay from a physical speaker to a display. The longest intervals show why the controls need to cope with late updates.

We used two different shared machines. The WebGL2 run used an RTX A6000 and a 1920 × 1080 viewport. At the end of 41 transitions the drawing buffer was full size. It was 1280 × 720 twice and 1600 × 900 once. The Canvas run used a 960 × 540 viewport on a Ryzen AI Max+ PRO 495. These are playback checks under load. For a comparison of rendering techniques on one device see [the transition measurements](../README.md#transition-performance).

```sh
npm run player:demo
SEED=1709 WIDTH=1920 node tools/check-host.mjs --rotation
SEED=1709 WIDTH=960 node tools/check-host.mjs --rotation --canvas
```

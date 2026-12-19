# How Afterimages learns to move

A note can arrive in the tail of another note or after a long silence. A transition can leave a bright koi pond for a dim hall of arches. In version 1.10 the generators see more of that context.

* **Undertow** responds to a short history of the music. Its two overlapping responses change the inputs to the generators that move the scene. The same phrase reaches the aurora, falling snow and playback controls.
* **Relay** finds light in the two pictures. Eighty trails follow curved paths between local details. The twelve crossing generators each supply their own movement. Segue chooses the effect and Pace distributes its screen time.
* **The gallery and holiday directors** choose arrangements. Their movement fields populate the scene. We tested whether a discriminator that sees the neighborhood of each point can learn to make better use of its particle table.
* **Eight point generators** supply the new emblems in the player. Three existing ones also give the cat something to follow with his eyes. The star, snow crystal and butterfly reappear in both renderers.

The [scene code](../src/radio) handles geometry, animation and drawing. The [training code](dynamics.py) learns distributions of controls, points and motion. The authored examples specify what a sound can do in each scene. No personal music, screenshots or captions are needed at playback. All the exported weights and learned particle tables come from the GAN training step. We use distance measurements for diagnosis and checkpoint selection.

## What was going wrong with the point clouds?

A cloud can have 1,536 different rows and still leave holes in the distribution. If several rows favor the same small region, a discriminator looking at just one point has little evidence of crowding. For a director the symptom can be a tight range of poses even when the music changes.

We added [Neighborhood](dynamics.py) to the discriminator. For each point in a batch of 64 we compute the mean squared distance to each of the other 63. A point contributes `exp(−8 × distance)` to its neighbor. We give the discriminator the sum divided by `63 × 0.08` and the square root of the sum of squared contributions, with a small epsilon. Each batch in a stack of optimizer probes has its own neighborhood. The self term is always zero. We apply the same calculation to real and generated rows. No neighborhood search is needed at runtime.

We also tried giving the discriminator the individual squared coordinates, scaled by 0.72. To separate the two changes we kept the same input width, initial weights, seed, target stream, batch size, learner and training budget. We zeroed the two groups of features independently. Each generator had eight latent coordinates, two hidden layers of 48 units, a trained prior of 1,536 rows and a tanh output throughout training.

### Which part helped?

The [20-run experiment](critic-trials.txt) covers Octopus, Tide, Trefoil, Vitrail and Tesla. Each row below is a mean over those five models.

| Additional discriminator inputs | Validation W1 ↓ | Held-out W1 ↓ | Coverage gap ↓ | Offset | Spacing |
| --- | ---: | ---: | ---: | ---: | ---: |
| None | 0.09770 | 0.09778 | 1.183 | 0.916 | 0.509 |
| Squared coordinates | 0.09641 | 0.09775 | 1.192 | 0.926 | 0.516 |
| Neighborhood | 0.04154 | 0.04232 | 1.102 | 0.985 | 0.781 |
| Both | 0.04077 | 0.04175 | 1.085 | 0.972 | 0.774 |

Local density made the largest difference. Adding the squared coordinates gained a little on average error and gap, with a small cost in spacing. Density alone had a lower held-out error for three of the five. These are matched comparisons at one seed. Even the better models still have less than the full reference spacing.

[Projected W1](dynamics.py) averages one-dimensional Wasserstein distances along 80 random directions and the coordinate axes. [Gap, offset and spacing](measure.py) use independent samples of the example distribution for the unit baseline. Gap measures the distance from a target to the nearest generated row. Offset measures the reverse. Spacing measures how close a generated row is to its nearest other generated row. A spacing ratio of 0.5 indicates neighbors about half as far apart as in the reference. Repeated rows are checked separately.

## Comparing movement generators

For each job we trained both six- and eight-coordinate candidates. The [selector](compare_gallery.py) ranks them by validation W1 times gap divided by `min(1, spacing)^0.35`. A candidate replaces the previous model only if validation W1 and rank both fall, spacing moves closer to one and gap increases by no more than 2%. The independent W1 is reported separately. For new jobs the baseline is the winner of an earlier [pair of ordinary point-discriminator runs](afterimages-widths.txt).

The [gallery](gallery-trials.txt) and [calendar](calendar-trials.txt) ledgers cover 106 jobs, including 94 returning generators and twelve additions. The mean values compare each selected model to its own baseline.

| Candidate | Validation W1 ↓ | Held-out W1 ↓ | Coverage gap ↓ | Offset | Spacing |
| --- | ---: | ---: | ---: | ---: | ---: |
| Earlier fit | 0.09103 | 0.09180 | 1.173 | 0.934 | 0.485 |
| Selected fit | 0.03211 | 0.03326 | 1.077 | 1.006 | 0.855 |

Every selected model moved closer to the reference spacing. Test W1 fell for all 106 fits. Draft, Lace, Flight and Cadence left a slightly larger coverage gap, within the 2% limit. A lower W1 on its own can hide gaps between samples.

Flight, Kindle and Cadence have narrow relationships between coordinates. For example, the four points in a particle flight belong to one curve. Cadence worked best when the discriminator could see seven neighbors. For Flight and Kindle we also tested a discriminator with squared coordinates alone. The first Flight selection improved spacing from 0.457 to 0.515 but raised test W1 from 0.06935 to 0.07018.

We tried four ways to expose relationships among the points to the discriminator. The first two (`curves` and `accord`) improved W1 but exceeded the coverage limit. The other two (`arcs` and `chords`) lost accuracy. The simpler fix was to reduce the scale of the two local density inputs, leaving the original coordinates and squares alone. Flight chose 6% scale (`filament`) and Kindle chose 2.5% (`slender`). Both generators used eight latent coordinates. Flight reached 0.03994 test W1 and 0.751 spacing. Kindle reached 0.04130 and 0.696.

Since we had seen the first test results, we ran a [second check](audit_flight.py) with eight fresh reference draws and projections after selection. Each model improved on all eight draws.

| Model | Earlier mean W1 | Selected mean W1 |
| --- | ---: | ---: |
| Flight | 0.07154 | 0.04068 |
| Kindle | 0.04773 | 0.04103 |
| Cadence | 0.05714 | 0.03637 |

The same audit measures the cubic part of each flight in unit time before easing or adding currents. The errors in the distributions of path length, peak speed and peak acceleration fell from 0.277, 0.583 and 2.115 to 0.112, 0.233 and 1.235. These are errors relative to the training examples. A smaller speed error can mean speeding up a slow curve.

PGN4 stores the same weights, biases and prior as PGN2 and signals the tanh trained on the final layer. Interpolation takes place between latent rows before inference. [CPU](../src/transport/network.js) and [WebGL](../src/neural.js) both apply the activation after the final linear transform. The shared texture layout keeps the activation flag in the fractional part of the per-field row offset.

## Can a director hear the difference?

To check this we ask about the distribution of poses at a given sound. Each row of a director has four phrase coordinates and eight controls for staging. In the player, the [row lottery](../src/score.js) gives nearby sounds better odds. In the [audit](audit_arrangements.py), we can calculate those odds directly. We use the same temperature as the player, including the change with energy. This measures row selection before any smoothing or motion constraints.

We ask the model and an independent set of 18,432 reference rows about 768 cues. We compare the eight mean controls and their standard deviations at every cue. Alignment is the cosine similarity of the centered means across cues. Centering prevents a fixed camera position from counting as listening. We also shuffle which pose belongs to which sound twelve times. Spread is the ratio of mean standard deviations. A value near one means there is about as much room for different performances at the same sound as in the authored examples.

The [Electric Reef and Afterimages directors](radio.py) draw half their examples from the [phrase table](phrases.json) measured from the training portions of two original scores. The other half use synthetic phrases to reach unfamiliar sounds. The older gallery directors, the set list and winter and holiday directors use broad synthetic distributions. The associations between a phrase and different performances are authored examples.

A small distribution error alone can hide a poor musical response. We trained a second discriminator variant for all 55 directors. It can also see the 32 products of the four sound and eight staging coordinates of each row. We compare both variants at both widths to the previous fit. Every candidate still has to clear the point coverage checks.

Our first selection used only cues drawn from the example distributions. It improved diversity but missed some weak responses to a recorded performance, particularly in Orrery. The final selection uses those draws and 768 equally spaced observations from the validation portions of the two scores. We center each set independently so a difference between the sets cannot stand in for changes within a song. We average the two results for each measure. The selector adds 0.55 times mean error, 0.35 times standard deviation error and 0.24 times the shortfall from unit alignment to the distribution rank. Both errors are root mean squares. The selection draws use seed 274108.

Seven initial winners had a mean validation alignment below 0.85. We trained two additional candidates for each of those jobs with the product features scaled by 2.4 (`forte`). In Orrery, the six-input model improved validation alignment from 0.731 to 0.872. The same treatment did not improve the eight-input version. The independent [cue audit](listening.txt) uses seed 31573. A [second report](listening-score.txt) evaluates a new score, *Afterimages*. We used that score to diagnose the first selection, so it is a development check. No training batch or selection formula reads it.

We then evaluated the frozen selection on [Electric Reef](listening-reef.txt). For the 47 returning directors, all three evaluations show a broader range of performances at the same cue. Changes in mean alignment are smaller and depend on the score.

| Evaluation | Earlier alignment | New alignment | New shuffled | Earlier spread | New spread |
| --- | ---: | ---: | ---: | ---: | ---: |
| Independent example draws | 0.922 | 0.925 | 0.004 | 0.726 | 0.929 |
| Afterimages | 0.879 | 0.870 | 0.005 | 0.748 | 0.938 |
| Electric Reef | 0.859 | 0.866 | 0.000 | 0.748 | 0.942 |

For the eight new directors, the mean alignment on Electric Reef was 0.857, compared with 0.006 after shuffling. Their mean spread ratio was 0.999. The measure describes how the probabilities respond to the authored music cues. It cannot tell us whether a viewer will like the result.

## A note and its return

[Memory](../src/radio/memory.js) follows bass, middle, treble and attack at three speeds, with time constants of 71, 238 and 1,590 milliseconds. Three differences within bands and one measure of a sudden rise bring the total to 16 inputs. It uses only the past and present. The [encoder](memory.mjs) reads Night Drive and the winter waltz with and without the meter filter. The first 75% of each score supplies training examples. The last two eighths supply validation and test excerpts, keeping the preceding moment for continuity. Synthetic chords, rests and repeated notes enter training only. Electric Reef supplies a separate check on an entire unseen score.

[Undertow](../models/undertow.json) learns eight controls as a pair of four-part movements. A rising phrase lifts the first. A receding phrase can set the second moving in a different direction. The discriminator sees eight examples together and the change since the previous tick. We crossed two latent widths with two temporal weights for 8,200 steps each. In these runs the smaller network had a lower composite validation score at both weights.

| Temporal weight | Six coordinates | Eight coordinates |
| --- | ---: | ---: |
| 4.8 | 0.09728 | 0.10884 |
| 6.4 | **0.09624** | 0.10575 |

On the held-out conditions, the selected model scored 0.05204 in projected W1. Alignment of the mean response was 0.932 and fell to 0.013 after shuffling. The speed ratio to the reference was 1.024 and variation was 1.072. [The player](../src/radio/response.js) applies different damping to the two movements. Both change the inputs to the parallel [motion fields](../src/neural.js) before the next frame. Shorter accents can still catch a note in a small area, such as the lights inside the glass tunnel. The [winter sky](../src/winter-music.js) uses a separate performance of the same generator for the curtains of light, snow and the timing of a shooting star.

## Does the signal reach the screen?

A director can pass an audio test and still have almost no influence on the picture. In one early variation of the marble table the tail of a note changed only two pixels. The rings on the felt now follow the release of the note, even while the balls roll between the bumpers. In Moonbell the impulse moves along the canals of a jellyfish. The slower movement of the whole bell is independent. We also changed how the two colors in the helix exchange light, and how the neon reflections spread across a wet road.

The [gallery check](../tools/radio.mjs) plays a complete set of 44 scenes with 24 seeds. For each visit it renders the same moment with the direct outputs of one music network removed. The camera clock, latent choices and music stay fixed. The integrated tempo and the effect of earlier notes remain. For a pixel to count, the sum of absolute differences across its red, green and blue channels must be at least three on the eight-bit readback. The light studies need more than 10% of the picture to respond. Other scenes need more than 2%.

All 4,224 comparisons cleared those thresholds at 640 × 360 on the test Radeon. The table gives the fraction of the picture that changed. It says nothing about the size of the change in a single pixel. We check sudden motion separately with the original music and every network enabled.

| Direct output removed | Smallest change | Median change |
| --- | ---: | ---: |
| Downbeat | 2.48% | 22.93% |
| Afterglow | 3.31% | 41.48% |
| Legato | 4.21% | 30.44% |
| Undertow | 3.26% | 44.60% |

Run `npm run check:response` for the full suite, or `npm run check:response -- 946 8092` for two rotations. The fixtures are regression cases. We used them to find the weak variations.

## Keeping the beat without a jump

In Shoal, slowing the fins alone made the picture jump more often. A group of fish can still sweep across the screen together. We separated the current carrying the school from the beat of the tails, then looked for fast changes again. The fish now part into two groups, circle rising bubbles or travel together. All 12 development replays and 12 further replays of Shoal finished without a large change.

For the wider check, we played 45 returning scenes from 1.9 and 1.10 at the same times with the same seeds and audio. The [recorder](../tools/motion.mjs) draws at 320 × 180 and 30 frames per second on a Radeon 760M. It averages each four-by-four block in each color channel. A large change means more than 4% of those averages moved by more than 45 on a 0–255 scale between frames. The [report](../tools/motion-report.mjs) leaves out the first difference so all measures include the same 374 samples per scene.

| Music | Seed | Start | Comparisons | Large changes in 1.9 | In 1.10 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Afterimages | 6711 | 7 s | 16,830 | 2 | 0 |
| Electric Reef | 202 | 15 s | 16,830 | 7 | 0 |
| Night Drive | 54291 | 11 s | 16,830 | 3 | 0 |

The 12 changes in these 50,490 comparisons came from Metropolis, Redshift, Helix and Terrain. We also checked the eight new scenes at the same timestamps. None of those 8,976 comparisons crossed the threshold. This detects broad, fast motion, including some deliberate accents. It can miss a small distracting flicker, and a frozen picture would score perfectly. The [separate listening test](../tools/gestures.mjs) caught all 56 bass hits in each of 16 seeds with the monitor filter. Larger shapes responded to at least 55 per seed.

To repeat the test, build `v1.9.0` in a separate checkout using `npm ci` and `node tools/build.mjs --qa`. Copy its `build/qa/index.html` to `build/previous.html` in this checkout. Generate the four scores with `npm run player:demo`. Each replay warms up for two seconds, then records 125 silent intervals and 250 with music.

```sh
node tools/build.mjs --qa
export LEAD=60 TICKS=125
gallery=$(node --input-type=module -e "import { names, emblems } from './src/radio/catalog.js'
  console.log(names.filter(n => !emblems[n]).join(','))")
export PIECES="$gallery,wishes,railway,hearth,illumination,musicbox,midnight,woodchuck,courtship,equinox"
for take in '6711 afterimages 7' '202 electric-reef 15' '54291 night-drive 11'
do
  set -- $take
  export SEED=$1 SCORE=$2 OFFSET=$3
  node tools/motion.mjs build/previous.html build/old.json
  node tools/motion.mjs build/qa/index.html build/current.json
  node tools/motion-report.mjs build/old.json build/current.json
  PIECES=polar,magnetar,koi,nautilus,cymatics,tesla,opal,vault \
    node tools/motion.mjs build/qa/index.html build/new.json
done
unset PIECES SEED SCORE OFFSET LEAD TICKS
node tools/gestures.mjs
```

## Carrying light between pictures

See what changes in the [Crossings Lab](https://github.com/255BITS/musical-screensavers/releases/download/v1.10.0/crossings-lab.html). Try a dark scene followed by a bright one, switch on the path overlay and drag the playhead back and forth.

[Relay](relay.py) learns from the two renderers. We captured 80 × 45 measurements of each of the 53 scenes and used a grid of eight columns and five rows. At each location we measured the direction in which the light increases, its average intensity, warmth and local detail. Those five numbers come from a broad patch. A narrower patch supplies a separate training example. We give more weight to bright edges, such as a fish's fin or the lights of a passing train.

Each example contains five observations from the first scene, five from the second, two location coordinates and four sound measurements. The generator has eight outputs. Four place the two endpoints. The others control when to leave, how far to bow, how bright to shine and which way to shift the color.

The exported [light profiles](../src/transitions/relay.json) contain just the broad observations. [The player](../src/transitions/relay.js) makes two draws per grid position at the start of a crossing. These are estimates for the scene, so a trail can miss a moving subject. The [vertex shader](../src/transitions/gl.js) samples the actual color at both ends every frame. Trails near a bright detail can catch its color even as it moves. On Canvas the same curves carry a warm or cool tint from the network. In the lab the paths can be inspected against fixed plates. No screenshots of a user's display or audio samples leave the player.

We froze the models and measured both ends of 28,000 flights per renderer on the 350 held-out pairs. The [audit](audit_relay.py) used new renders at seed 4106, with the same jitter and sound for every row. The grid control omits the offsets. The other control feeds Relay the profiles of two different scenes. Values below are the mean brightness under the endpoints, on a 0–255 scale.

| Profile | WebGL departure | WebGL arrival | Canvas departure | Canvas arrival |
| --- | ---: | ---: | ---: | ---: |
| Grid | 70.29 | 74.78 | 58.80 | 59.71 |
| Unrelated scenes | 76.10 | 80.69 | 66.10 | 66.58 |
| Intended scenes | 78.72 | 83.37 | 69.23 | 69.80 |

The grid comparison includes biases shared across the whole collection, such as a bright central subject. The smaller gain over unrelated scenes isolates the contribution of the two chosen designs. The matched offsets also came closer to the reference directions. Their root mean square error was 0.100–0.106 grid units, compared with 0.175–0.196 for unrelated inputs. The validation images at seed 8831 showed the same ordering in all four columns.

We also tried a new set of cameras at seed 9307, with music from Afterimages. The matched profiles raised the average brightness at arrival from 78.56 to 81.34 in WebGL and from 65.61 to 68.88 in Canvas compared with the unrelated profiles. This check also changes the jitter and the two style draws.

## Twelve moving fronts

Each of the 2,756 ordered pairs of different scenes belongs to just one partition. A fixed permutation puts 2,056 in training, 350 in validation and 350 in the final evaluation. We keep the direction of travel, so the reverse journey can belong to another partition. This tests combinations of familiar scenes. A completely unseen scene would need its own measurements.

1. [Segue](crossings.py) gives a preference for each of the twelve instruments. A recent-history check prevents an immediate repeat. The player keeps every form in rotation within any eighteen consecutive automatic choices.
2. Each instrument has its own conditional ParticleGAN. The player holds a latent style across 25 samples and integrates a positive speed. Samples along the path affect the focus, width, bend, refraction and tint. A separate group of 80 lanes supplies the moving particles. Some choices stay fixed for the passage, including how many petals grow or where the raindrops start.
3. [Pace](../src/transitions/direction.js) estimates the time to give each of eight intervals. A monotone curve plays them in order. The shader and Canvas renderer use the same clock. The final samples for color and refraction can still take live input without pulling the leading edge backwards.

The spatial rules are authored. In Lotus, the pointed shoulders of one whorl open onto a second layer of petals. In Droplets the refraction normals merge as beads touch. In Weave the two threads at each intersection take turns going over and under. A single bright head pulls the filaments of Comet along a curved track. [The four effects](../src/transitions/gl.js) each use different outputs of their own path network. [The control strip](../src/transport/cue.js) samples two scan lines through the same reveal as the picture.

`npm run check:masks` freezes 20 paths per instrument at nine positions. It compares all 3,600 pixels of a small WebGL opacity image with the corresponding Canvas mask, with the vertical axis reversed. It covers landscape, portrait, ultrawide, standard and square screens. This caught different noise patterns in the older ink and firefly effects. A [shared lattice](../src/transitions/texture.js) now gives the controls and the picture the same moving boundary. The shader can still bend light and offset the images independently of the alpha mask.

On Bazzite, all 480 endpoint masks agreed exactly. Across 1,680 interior masks (6,048,000 pixels), one pixel on a honeycomb boundary differed by more than 24 on a 0–255 scale. All other instruments stayed within one level per pixel. The largest per-instrument mean absolute difference was 0.00844 levels.

### Teaching Pace about the new edges

A sweep of light covers most of the screen near the middle of its path. A turning aperture reaches the middle sooner. We train Pace on how much of the picture actually moved in each eighth of the trip. The examples mix increases in total coverage (17%), absolute motion of the mask (10%), increases near changing subjects (43%) and motion near those subjects (30%). Absolute changes also measure an edge that briefly turns back. The [timing recorder](reveals.mjs) measures the same shader and software masks that run in the player.

We trained on 8,064 paths, with 1,344 each for validation, the final sections of the training scores and Electric Reef. The clock takes 16 numbers. At first we used six pairs of opposite codes and two switches to identify the instruments and renderer. Both widths fell below the 0.77 minimum correlation for the mean response. The following comparisons use the same pictures, measurements, optimizer, training budget and six latent coordinates.

| Input to the timing generator | Validation score ↓ | Test W1 ↓ | Mean response error ↓ | Correlation ↑ |
| --- | ---: | ---: | ---: | ---: |
| Opposite codes | 0.08683 | 0.03148 | 0.09551 | 0.654 |
| One coordinate per instrument | 0.05655 | 0.01588 | 0.07479 | 0.772 |
| Groups of related movements | 0.05617 | 0.01890 | 0.07089 | 0.786 |
| Groups with stronger travel cues | **0.05261** | 0.01852 | **0.07070** | **0.788** |

Giving every effect its own coordinate left no room for the camera and subject. We kept eight numbers for instrument and renderer. For example, tile folds share a strong input with honeycomb and add a smaller secondary input. The 24 combinations are distinct. The other eight coordinates describe aspect, turn, the positions and spread of subjects, three samples along the path and musical urgency. The selected [encoding](../src/transitions/direction.js) scales view, framing and progress by 0.35, 0.72 and 1.42, respectively. It leaves urgency intact. With the same encoding the eight-coordinate generator scored 0.05328 on validation.

The [conditional trial log](crossing-trials.txt) compares the two widths for every final input representation, plus the timing-weight comparison for Undertow. An asterisk marks the validation choice. The generator and learned style table are the pair from that training step. The mean response averages eight draws. The correlation of a single draw with the intended mean was 0.651 and fell to −0.004 with unrelated conditions.

### What changed in playback?

We measured the coverage at nine evenly spaced times with and without the trained clock. Both sides use the player's normal easing at the ends. Timing error measures how far the fraction of incoming pixels is from the elapsed fraction of time. Peak change is the largest fraction revealed in a single eighth. The subject measurements give extra weight to places where the pictures differ. Each row averages 112 cases per instrument across all twelve.

| Pictures and score | Timing error | Peak change | Subject timing error | Peak subject change |
| --- | ---: | ---: | ---: | ---: |
| Seed 4106, reserved passages | 18.35% → 7.88% | 40.03% → 20.64% | 19.08% → 8.91% | 42.38% → 21.71% |
| Seed 4106, Electric Reef | 18.32% → 7.91% | 39.93% → 20.67% | 19.07% → 8.89% | 42.25% → 21.66% |
| Seed 9307, Afterimages | 18.30% → 7.78% | 39.78% → 20.58% | 19.16% → 8.95% | 42.58% → 21.64% |

All twelve improved on all four measures on each set. This also held with end easing disabled. These are averages over many crossings. The actual music, camera and style still change the timing of an individual crossing.

The archived training inputs come from a calibration run. We then polished some shader responses, the greeting rotation, Flight, Kindle and Shoal. We kept the profiles and training inputs frozen and captured all 53 scenes again with both renderers for the two studies above. Seed 9307 and the Afterimages score were added to the timing evaluation after selection. The ordered pairs remain the same reserved set.

## The music ribbon and title

[Counterpoint and Calligraphy](../src/transport/counterpoint.js) now train with the new scene profiles. Each reads six scene coordinates, nine music controls and one position. During a transition the profile travels between the two scenes on the same clock as the picture. A single latent style carries across nine positions on the ribbon. Calligraphy gets its own draw. The text of a song, the playback position and the meaning of a button always come from the host.

The [instrument audit](audit_counterpoint.py) holds the network's style fixed and swaps one set of observations at a time. A sensitivity of one means the mean change matches the training examples. For the last column we hold the input fixed and try every latent row. This check runs before the display filters and rounding.

| Instrument on Electric Reef | Scene sensitivity | Music sensitivity | Position sensitivity | Distinct outputs |
| --- | ---: | ---: | ---: | ---: |
| Counterpoint | 1.021 | 0.999 | 0.987 | 384 of 384 |
| Calligraphy | 1.049 | 1.020 | 1.029 | 384 of 384 |

On held-out pairs, keeping the same style across consecutive times gave 12.4% of the mean step size of rerolling it for Counterpoint, and 11.2% for Calligraphy. A model that ignores the music could also have tiny steps. When we compared the same steps with the intended motion instead, the speed ratios were 1.005 and 1.055.

### Keeping the controls in step

A browser can keep drawing both scenes but hold messages to the dashboard while it handles a burst of controller input. We saw a 346 ms gap in those messages with Canvas. In a repeat of this test, the input and both animation loops kept running. Several reveal masks then arrived in the same draw.

In 1.10 the [player](../src/transport/art.js) kept the last twelve masks at most. If three or more arrived together it played two or three steps per draw until it caught up. It dropped old masks when the scene pair changed, the transition ended or the clock restarted. The two horizontal bands of the mask contributed different amounts of color to the buttons and the progress line. Each contribution could move about 0.15 per paint before easing. Playback commands, music accents and title direction took effect immediately.

`npm run check:cues` repeats the handoff from Medusa to Keys with twelve transitions and four seeds. We measured the largest change in the local blend across 128 positions and every draw of a crossing, from 0 for no change to 1 for a complete switch. The table reports the median of those peaks. In the delayed trials we delivered eight missed messages with the following one, at four different points in each passage.

| Crossing | Delivery | Trials | Last message only | With catch-up and edge limits |
| --- | --- | ---: | ---: | ---: |
| 1.34 s skip | Regular | 48 | 0.679 | 0.250 |
| 1.34 s skip | Delayed | 192 | 0.886 | 0.263 |
| 3 s automatic | Regular | 48 | 0.370 | 0.230 |
| 3 s automatic | Delayed | 192 | 0.786 | 0.236 |

All 480 trials arrived at the final design. The largest single step left in the delayed skip test was 0.419 on Comet. This test checks the contribution of the two designs to the controls. The scene itself continues to use the full moving edge.

### When the last column arrives late

With the Overtones weights, an eight-frame pause near the end of Comet exposed a problem. At the last paint before the next scene, the far end of the progress line had only changed 51.6% of the way. The rest happened in a single frame. The player had been replaying early masks while the transition clock accelerated.

The player now advances at least as far through the waiting masks as the ParticleGAN clock has advanced through the transition. If that clock is at 80% and nine masks arrive, the player takes the eighth. It keeps the latest audio, including all 108 string samples. The edge can still travel about .15 per paint before easing, but it gives up room as the clock advances. A button takes 42% of its blend from the edge and 58% from the clock. When the clock moves .10, it spends .058 of the combined .175 allowance, leaving .117 for the edge. The progress line uses the same calculation with different weights.

On the same 192 delayed skips the worst jump fell from .4840 to **.2598** and the median peak fell from .2663 to .2587. On delayed three-second crossings the median peak rose from .2366 to .2425. To test another twelve seeds, twelve delay positions and both five and eight missed paints, run `npm run check:cues -- --wide`. All 7,200 additional crossings ended on the right design with peak changes below .26. These measurements apply to the local blend and the simulated delays above.

## Reproduce the comparisons

Start with the [environment and scores](README.md#reproduce-locally). The [training planner](reproduce.py) verifies the packaged records and prints commands by default. Add `--run` to execute them in a separate directory. For example, `python3 training/reproduce.py --trials --names orrery` prints six fits. You can also run the commands on separate machines using the same pinned environment.

### Coverage and listening

These commands assume a checkout with the v1.9.0 tag. The [gallery](gallery-trials.txt) and [calendar](calendar-trials.txt) ledgers include the original candidate as well as both widths of every challenger. The first twelve baselines use 4,800 updates. All the bounded fits for new scenes and fields use 2,400 updates each. The others use 1,600. The eight-input Tesla baseline used seed 91 after unstable runs with other seeds. The planner specifies the seed for each fit.

```sh
python3 -B -m tools.afterimages
node training/memory.mjs --afterimages
python3 training/ablate_critic.py build/factorial --fit
d=build/candidates
mkdir -p "$d/base"
git archive v1.9.0 models | tar -x -C "$d/base"
python3 training/reproduce.py --trials --run --out "$d"
python3 training/compare_inputs.py --afterimages --six "$d/previous6" --eight "$d/previous8"
for set in gallery calendar
do
  flag=''
  if [ "$set" = calendar ]
  then
    flag=--calendar
  fi
  python3 training/compare_gallery.py $flag --before "$d/base/models" \
    --first-six "$d/previous6" --first-eight "$d/previous8" \
    --six "$d/neighbors6" --eight "$d/neighbors8" \
    --cross-six "$d/cross6" --cross-eight "$d/cross8" --extra "$d" \
    --out "$d/selected"
done
python3 training/audit_flight.py "$d/base/models" --models "$d/selected"
python3 training/audit_arrangements.py --all --models "$d/selected"
python3 training/audit_arrangements.py --all --models "$d/selected" --phrases build/sound-afterimages.bin
python3 training/audit_arrangements.py --all --models "$d/selected" --phrases build/sound-reef.bin
```

The reference for the matched discriminator experiment uses the same latent width, generator activation, training budget and seed throughout. The comparison with the shipping 1.9 networks also changes those settings. Use the matched experiment to isolate the extra discriminator inputs.

### Repeating the conditional comparisons

Keep the shipped models in place and use the score and archive commands in [Reproduce locally](README.md#reproduce-locally). These 38 training runs cover the twelve individual paths, Segue, Pace, Relay, Undertow and both player networks. Legato carries over from the previous release.

```sh
d=build/conditional
python3 training/reproduce.py --trials --group crossings --run --out "$d"
python3 training/audit_crossings.py --compare "$d" --names \
  segue wave spiral honeycomb fireflies wormhole ribbons ink folds \
  lotus droplets weave comet relay counterpoint calligraphy pace undertow
```

All measured results depend on the processor and numerical libraries. In a repeat of Flight and Kindle on the original Bazzite CPU, both binaries matched byte for byte. On a different CPU with the same Torch and NumPy versions the exact values changed. For example, Flight's test W1 was 0.04052. The comparison checks the included weights against the validation winner of the reruns and will flag a difference.

### Measuring fresh pictures

The [saved timing measurements](coverage.bin.gz) and [light targets](relay-targets.bin) are sufficient to train from the published observations. `node training/reveals.mjs --restore` checks the fingerprints of the generator weights, scene information and reveal code. To measure new observations use a scratch checkout. These commands replace the scene profiles and the archived training inputs. Pixel measurements can vary between GPUs and drivers.

```sh
node tools/build.mjs --qa
export FRAMES_DIR=build/crossing
mkdir -p "$FRAMES_DIR"
capture() {
  kind=$1
  export SEED=$2 SCORE=$3 OFFSET=$4 LEAD=91 TICKS=850
  PROFILES=1 node tools/motion.mjs build/qa/index.html "$FRAMES_DIR/$kind-$SEED.json"
}
capture profile 19 night-drive 6
capture profile 232 waltz 5
capture profile 4952 night-drive 18
node training/profiles.mjs "$FRAMES_DIR"/profile-*.json
export MAPS=1
for engine in gl canvas
do
  unset CANVAS
  if [ "$engine" = canvas ]
  then
    export CANVAS=1
  fi
  capture "$engine" 19 night-drive 6
  capture "$engine" 232 waltz 5
  capture "$engine" 8831 crossings 12
  capture "$engine" 4106 electric-reef 12
  capture "$engine" 9307 afterimages 9
done
unset MAPS CANVAS SEED SCORE OFFSET LEAD TICKS
node training/subjects.mjs
python3 training/relay.py "$FRAMES_DIR"
python3 training/audit_crossings.py --write-split "$FRAMES_DIR/pairs.json"
```

Only seeds 19 and 232 supply the light observations and subject moments. The additional Night Drive pass contributes to the overall scene profiles. The timing study reserves 8831 for validation and 4106 for evaluation. Each run holds 53 scenes with six images per scene, starting after a quiet lead-in. The first 28⅓ seconds after the chosen offset fit inside the training portions of both training scores.

After changing the profiles, retrain the twelve paths, Segue, Relay and the two player networks first. Use their selected weights when running `node training/reveals.mjs --record`. This command creates a timing corpus. Fit Pace last. Compare it with the uncorrected timing using `node training/reveals.mjs --compare`. Use `python3 training/audit_relay.py "$FRAMES_DIR"` for the light comparison. For the extra score and camera check run `node training/reveals.mjs --compare --afterimages` and `python3 training/audit_relay.py "$FRAMES_DIR" --split afterimages`. Add `--linear` to either timing comparison to remove end easing. The [original timing study](crossings.md) describes the experiment in the eight-instrument player.

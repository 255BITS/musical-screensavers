# Gravity

A heavy **W** pulls on the **i** next to it. A note buried in a kick can show up again when a word lands. Try typing *Moonlit Tide* into **Weight** in the [offline lab](https://github.com/255BITS/musical-screensavers/releases/download/v1.12.0/crossings-lab.html). Choose *Gravity* for the music and **Both** for motion. Scrub the two panes together. Only the left side lets the letters exchange momentum. Both strings remember the same four seconds before the clip. As the words start to turn, their vibrations begin to differ.

[![A comparison of linked and independent letters in the same picture](../previews/gravity-lab.jpg)](https://github.com/255BITS/musical-screensavers/releases/download/v1.12.0/crossings-lab.html)

## What moves

The [scene table](../src/transport/materials.js) covers all 44 music visuals and nine seasonal scenes. A word can arrive from one scene's light source, stay readable while the scene changes and leave through a different material. The wipe is sampled at the word itself. A local change of scene can precede or follow the midpoint of the transition.

| New generators | Inputs and job |
| --- | --- |
| 12 arrivals and 12 departures | Phase, position in the line, mass, orientation and five music readings drive each [body](../src/transport/inertia.js). A letter pivots around the centroid of its actual printed points. |
| Ligature and Binding | The first learns [neighbour interactions](../src/transport/links.js). The second sees how those linked letters move relative to the word, including tilt and compression. |
| Six wakes | Capillary, Chronos, Effervescence, Tinder, Shiver and Petals disturb the waterline, orbit, reef, fire, glass or foliage where the letters take off or disappear. |
| Six moving responses | Tidal, Vortex, Bellows, Convection, Prismatic and Corolla [follow the word](../src/transport/wake.js). The input includes its momentum **after** the two exchanges. |
| Meniscus and Gesso | Meniscus reads local light under each travelling body. Gesso sees the proposed inks together with the light behind the resting word. |
| Ripcord and Resonance | One drives an elastic string at 25 locations. The other translates the momentum of a phrase into a pluck. |
| Stylus and six pickups | Stylus engraves notes heard at the playhead. The [pickups](../src/transport/groove.js) feel the moving string under those notes. |

These 49 small conditional ParticleGANs work with the [28 pens](lightwriting.md) and the [trained alphabet](letterpress.md). All the players use a subset at a time. One learned prior row stays with a gesture. A bass hit can turn a moving letter or kick up the light around it while the destinations of its points stay fixed. A skip partway through formation releases the old title in place.

The renderer estimates visual mass from the number of active grains and their second moment. It defines the pivots, margins, clocks, perspective, optical response and the limits on light and motion. It divides each pair's impulse in inverse proportion to the two weights and removes net translation from the whole-word correction. These operations keep the weighted centre of the independent proposals. The networks supply the responses. There is no optimisation pass over the printed points or the weights after GAN training.

Two very small lenses let the title disturb the underlying picture. One stays near the source while the other follows the moving ink. Each carries eight bytes for centre, radius, power, stretch, angle, spin and width. The [WebGL pass](../src/post.js) bends the scene image and depth together. [Canvas](../src/refraction.js) moves two narrow bands from a local copy. Both protect the seasonal inscription and meter the scene upstream of these effects. The image never measures the light it just added. A missing reply lets the distortion die out within 235 ms.

## A string with a memory

![The same 52 seconds of Gravity on six different instruments](../previews/gravity-string.png)

From the top, the same 167 marks played through Sidereal, Reed, Foil, Bract, Pickup and Kindling. Each one receives eight values from a frozen Stylus impression and eight from the live string. The shape of each note and its response to the wave change locally as the wipe passes. The stronger cut in each of 192 cells survives for that track. A seek leaves empty space, a rewind can write a new passage, chapter titles keep the same clock and changing the recording clears the string. Only numbers live in memory. Playback time always comes from the provider.

The pluck starts below the source of a phrase. The near end responds after 44 ms. Travel across the full width adds 700 ms. Testing at 30, 60 and 120 Hz checks that an impulse reaches both ends on time and completely drains. The played strand remains visible when the buttons recede. A confirmation dims it, an unknown duration leaves the clock unmarked and reduced motion disables the wave and the moving notes.

The [score](../tools/gravity.py) also uses the networks in reverse order from normal playback. A separate rhythm mix passes through the music analyser. The real body networks, both exchanges and Resonance play along. [Each character](../tools/gravity.mjs) contributes a spectrum from its generated point positions. The score turns those spectra and gestures into instruments for six phrases at 100 bpm. The final master is analysed once more for the film. The notes and arrangement are written. The soundtrack and the playback animations share the trained performers.

## Play your name

In the lab choose **Weight**, **Motion → Both** and **Music → Title music**. Type a name, turn on sound and press **Play**. Try changing a single vowel, then swap the scenes while keeping the name fixed. A short call starts on the left. An answer on the right plays the same six voices backwards.

The [instrument](../tools/lab/instrument.js) takes the first printed phrase. For every visible mark it measures [11 pairs of sine and cosine coefficients](../tools/voices.mjs) on the actual point cloud. These determine the overtones and their phases. Reflecting a letter horizontally changes its sound even if its name and mass stay the same. Weight can shift a note by one step in the scale.

The accompaniment gives the meter a four-second lead. The first scene's arrival network plays the call and the second scene's departure network plays the answer. Ligature, Binding and Resonance turn the moving word into small changes in timing, attack, decay, brightness and stereo position. The melody and rhythm are composed. The lab measures the finished three seconds of stereo audio again and gives **both** pictures the same recording. That keeps the visual comparison fair. All of this happens in the open page. The paired player leaves your audio untouched.

## What went wrong in training

The first Systole fit barely followed the intended turn. A network can keep a large spread of particles and still miss a relationship between a letter's position in the word and the phase of the beat. In Cleave, the average speed looked convincing but one quiet channel moved in the wrong direction too often.

Two experiments changed the **discriminator** during adversarial training. The generator still has the same 16 inputs in addition to its learned six-dimensional row. The [examples](inertia.py) specify distributions of gestures and optical responses for the critic. They include authored examples, measurements of real renderings, and performances of earlier frozen networks to music. They never run in the player.

- `--phase-critic` gives the critic sine and cosine of the sum and difference of temporal and spatial phase, and their changes since the previous observation. These four products distinguish two waves running in opposite directions, even when both average to zero across the word.
- `--balance-rate` measures absolute changes in 6,144 training pairs. For each output the critic multiplies both mean velocity and its spread by the square root of the overall mean rate divided by that channel's rate, limited to 0.72–3.4. This lets a small, jittery translation compete with a much larger rotation.

Each run starts fresh. Neither experiment adds a fitting loss or a post-training correction. The [73 trials](gravity-trials.txt) include checks of the input scale. Every 100 steps a separate validation split ranks checkpoints by projected W1 plus 0.11 times spread error, 0.47 times centre error and 0.085 times relative velocity error. The smallest score per name wins. Stars identify the shipped weights. The table also includes SHA-256 hashes and diagnostics from a different, held-out split.

| Held-out check | First | Selected | Change used |
| --- | ---: | ---: | --- |
| Systole turn correlation | 0.287 | 0.898 | Phase |
| Systole relative velocity error | 0.442 | 0.250 | Phase |
| Samara relative velocity error | 0.381 | 0.233 | Phase |
| Cleave weakest moving channel, velocity similarity | 0.327 | 0.751 | Balanced rates |
| Capillary relative velocity error | 0.280 | 0.295 | Phase |

Capillary illustrates the tradeoff. Its overall validation score improved while that individual test statistic worsened. The first checkpoints won 42 of 49 comparisons. Four phase variants, two balanced-rate variants and the lower input scale for Bract won the rest.

### Did it depend on the seed?

We repeated the two modifications with [three matched seeds](gravity-matched.txt) on the same Ryzen CPU. The models in a pair shared the training examples, sampling order, seed and 4,300-step budget. We used the original validation rule to choose the checkpoint within each run. These extra runs did not compete for a place in the release.

| Measurement, in seed order | Standard critic | Modified critic |
| --- | --- | --- |
| Systole turn correlation | 0.287, 0.222, 0.247 | 0.910, 0.904, 0.912 |
| Samara velocity error | 0.381, 0.378, 0.385 | 0.260, 0.336, 0.321 |
| Cleave weakest velocity similarity | 0.327, 0.296, 0.496 | 0.751, 0.668, 0.734 |

Held-out velocity error decreased in all nine pairs. Overall validation improved in eight. On Cleave's third seed the score rose from 0.06249 to 0.06268. Three seeds on these difficult gestures are enough to see that the first improvements can repeat. They give little evidence about how the same changes would work on a new class of gestures.

## Did the new networks collapse?

The [fixed-cue diagnostics](gravity-results.txt) exercise both kinds of variation. The first check asks if different rows still do different things with identical inputs. The second asks if changing one physical input still matters with the same rows.

All 49 exports produced 384 distinct eight-channel samples at each tested cue before display clamping. The lowest effective rank of the centred output covariance was 2.96. We compute this as the exponential of the entropy of the normalised eigenvalues. The largest fraction of values outside the display range was 2.81% for an individual network. These are finite probes. A unique sample can still put ink in the wrong place, and a high rank alone says little about the quality of a motion.

We replayed 192 combinations of model and evaluation material. The two light models used held-out image measurements. The other 47 used the holdout, Electric Reef, Afterimages and Lightwriting splits. The per-model diagnostic also compares 384 pairs of adjacent frames with a fixed row and with the row deliberately changed. Keeping the row cut mean absolute change to between 12% and 52% of the redrawn case. The remaining variation includes motion driven by the music.

The last block of the report permutes one input group at a time, retaining the rest of the scene, time and prior. Error here compares the mean output to the centre of the example distribution. All 98 permutations increased error.

| Network | Input changed | Correct | Permuted |
| --- | --- | ---: | ---: |
| Ligature | Error in the proposed gap | 0.032 | 0.285 |
| Binding | Letter pose relative to the word | 0.030 | 0.167 |
| Gesso | Proposed palette | 0.053 | 0.345 |
| Resonance | Motion of the word | 0.035 | 0.246 |
| Resonance | Mass and extent | 0.035 | 0.095 |
| Stylus | Attacks | 0.042 | 0.331 |
| Stylus | Recent history | 0.042 | 0.165 |
| Pickup | Previously engraved note | 0.039 | 0.262 |
| Pickup | Current vibration | 0.039 | 0.438 |

### Which differences survive playback?

The [playback test](../tools/check-variation.mjs) runs *Wild Iris* into and out of all 53 scenes to the finished *Gravity* score. We composed this recording after training. For each generator we saved a sample of 24 calls from the reference performances. At each saved input we tried all 384 rows through the JavaScript player, including its output limits. Even rounding each of the eight controls to a byte left all 384 results distinct. At four bits per control the lowest count was 157 in Infall. The last column of the [report](gravity-variation.txt) gives the smallest root mean variance across channels. The counts describe possible controls. Several can look alike on the screen.

We also replayed each movement with the same word, timing, light, source and destination. Across 15,470 letter positions between 18% and 72% gathered, changing the prior moved a centre by 0.409 em on average. Keeping the prior and advancing only the music readings by 5.7 seconds moved it by 0.111 em. Both effects survived projection and the two momentum exchanges in all 106 movements.

A final replay deliberately redrew the row every frame while keeping the original launch delays. The 95th percentile change in displacement rose from 0.138 to 1.240 em at 30 Hz. This is a stress test for jitter. The player keeps a single row per gesture, which still lets the music move the type.

## Do the letters move better together?

The [flight test](../tools/check-inertia.mjs) replays each of 53 scenes with three held-out phrases, both directions and two layouts, 1,280 × 720 and 390 × 844. It evaluates 60 instants at 30 Hz. Each independent proposal is copied before the first and second exchanges. No model gets a new seed or different music.

| [636 movements](gravity-flights.txt) | Crowded pairs | Reversed pairs | Mean horizontal gap error | 95th percentile second difference |
| --- | ---: | ---: | ---: | ---: |
| Independent | 16.52% | 6.59% | 0.282 em | 0.0879 em |
| Ligature | 12.24% | 3.31% | 0.210 em | 0.0887 em |
| Ligature and Binding | 4.93% | 1.29% | 0.119 em | 0.0845 em |

There were 96,836 comparable neighbour observations per treatment. Both bodies must be at least 49% gathered, with one below 95% and a resting gap of at least 0.12 em. A crowded pair has under 55% of its resting horizontal separation and less than 0.42 em of vertical separation. A reversed pair has crossed in x. Both diagnostics use particle centroids. The second difference measures change in displacement per frame on the complete flight. The largest change to the mass-weighted centre of the proposals was 0.000061 stage pixels. No centre more than 49% gathered left the frame. Individual points can leave it. Sparse grains and intentional overlaps are part of a departure.

### What happens with unusual names?

The [width test](gravity-widths.txt) uses the same frozen weights on a 1,920 × 1,080 screen and a 360 × 800 phone. Nine titles give 22 lines between the two layouts, including every continuation of *Wildflower (Live at the Observatory)*. The single marks *g* and *É* have no neighbours. *MMMMiiii* puts wide and narrow letters in a row. *Æther & Étoiles* and *Cœur de mer — Éclipse* add accents, ligatures and punctuation.

Across 2,332 arrivals and departures the two exchanges reduced crowded pairs from 12.80% to 5.22% and reversals from 4.56% to 1.22% over 347,700 observations. The 95th percentile second difference fell from 0.0925 to 0.0893 em. Whenever a letter was at least 49% gathered, its centre stayed on screen. The largest change in the weighted centre was under 0.000084 stage pixels.

### Can you read the ink?

We also compared primary ink at 64,236 sampled resting points on the 53 lab stills. The fraction below a 3:1 luminance ratio to the metered backdrop fell from 12.30% to 7.38% with Gesso. Median chroma, measured as the largest minus smallest RGB channel, went from 125 to 102 out of 255. The probe excludes shadow, glow and camera motion. It measures the palette decision alone. The live player additionally varies the ink rim and contact shadow and smooths changes over time.

## How the recordings were made

- [Contacts](contacts.mjs) runs six frozen body networks on real marks. The first pass gives 11,774 training pairs for Ligature. With that generator frozen, the second pass records 13,514 observations within words for Binding. A third pass plays 492 complete gestures and records 21,384 training pairs for the moving lenses and the string pluck.
- [Grooves](grooves.mjs) replays the separate music splits through frozen Stylus, Ripcord and Resonance. The same earlier impression meets two consecutive states of the wire. It records 15,488 training pairs and 3,520 per evaluation partition.
- [Print Light](print-light.mjs) uses [the original 4,452 pictures](lightwriting.md#where-the-lighting-came-from) in both renderers. The two new tables each contain 20,352 training and three sets of 5,088 other observations. The target light comes from the original 80 × 45 picture. Only the 32 × 18 meter and the proposed inks are available to Gesso at playback.

## Replaying the experiments

Use [the pinned training environment](README.md#reproduce-locally) from the repository root. Build the five input scores, then record the conditional examples with the shipped generator bytes. The original songs, images and generated alphabets supply the data. This takes no access to a TV, a microphone or a music library.

```sh
npm ci
python -B -m tools.score
python -B -m tools.night_drive
python -B -m tools.electric_reef
python -B -m tools.afterimages
python -B -m tools.lightwriting
node training/memory.mjs --afterimages --lightwriting
node training/contacts.mjs --pairs
node training/contacts.mjs
node training/contacts.mjs --loads
node training/grooves.mjs
python training/audit_inertia.py
```

The [offline player](https://github.com/255BITS/musical-screensavers/releases/download/v1.12.0/now-playing.html) also preserves the six original sets of meter readings. Two FFTW builds gave us identical *Lightwriting* audio but rounded three of its 50,616 levels differently, by 0.0001 each. That recording is a separate evaluation set. It never selects a checkpoint.

To use the released readings, download the player outside `build` as `now-playing.html`. Run the commands below in place of the first `node training/memory.mjs` command above. The export checks every stored reading against the newly synthesised audio and the browser meter. It reads the embedded JSON without running the page and needs a new output directory. `--recorded` uses those readings for the gallery scores and the local *Midwinter Waltz* for Christmas.

```sh
npm run player:demo
node tools/check-scores.mjs --player now-playing.html --out build/recorded
node training/memory.mjs --recorded --afterimages --lightwriting
```

To train just the selected gesture, use `python training/reproduce.py --names systole --out build/selected --run`. To print every trial, use `python training/reproduce.py --gravity-trials`. The following commands rank the candidates, check the saved validation scores against the weights, and display the three-way motion test. The motion test needs the lab stills.

```sh
export ATEN_CPU_CAPABILITY=avx2
python training/reproduce.py --gravity-trials --out build/trials --run
python training/audit_inertia.py --compare build/trials
npm run lab:crossings
node tools/check-inertia.mjs --valid
node tools/check-inertia.mjs
node tools/check-inertia.mjs --widths
node tools/check-variation.mjs
node tools/engraving.mjs
```

To require the winning bytes to match the release, add `--exact` to `--compare`. All 73 trials used a single CPU thread. We used a Core Ultra 5 125H for the first fits of Binding, Ligature, Meniscus, Resonance and Vortex, the phase fits of Systole and Samara and the scale trials of Ligature and Systole. The other 64 ran on a Ryzen 5 7640HS. Fresh runs on their original CPUs reproduced Cleave, Bract, Systole and Samara byte for byte. With the same AVX2 setting on the other CPU, Systole selected step 3,900 instead of 4,000. Its validation score was 0.06337 compared with 0.06369. Keep the published weights in place during comparison because later experiments use their outputs as inputs.

The paired experiment uses a single CPU type for both sides. Run the following from the same environment.

```sh
for seed in 0 1 2
do
  root="build/gravity-critic/$seed"
  set -- --seed "$seed" --steps 4300 --latent 6 --pack 4 --temporal 3.2 --scale 0.42
  python training/crossings.py "$@" --out "$root/first" --names systole samara cleave
  python training/crossings.py "$@" --phase-critic --out "$root/phase" --names systole samara
  python training/crossings.py "$@" --balance-rate --out "$root/rate" --names cleave
done
python training/audit_inertia.py --matched build/gravity-critic
```

Save the [released film](https://github.com/255BITS/musical-screensavers/releases/download/v1.12.0/gravity.mp4) as `previews/gravity.mp4` or render it with `npm run movie:gravity`. Use the commands below to make the string plate, four stills and the [side-by-side loop](../previews/gravity-duet.webp). The loop plays two crops of the released film 38.4 seconds apart at normal speed. Only the last 0.6 seconds of each excerpt overlap the start to close the loop.

```sh
python -B -m tools.gravity
node tools/engraving.mjs --preview
ffmpeg -v error -nostdin -threads 3 -filter_threads 1 -i previews/gravity.mp4 -an \
  -vf "select='eq(n,105)+eq(n,420)+eq(n,1080)+eq(n,1674)',scale=960:540:flags=lanczos,tile=2x2:padding=2:color=0x0b0e22" \
  -frames:v 1 -q:v 2 -update 1 -y previews/gravity.jpg
sh tools/trailer/gravity.sh
```

## Replaying the released instruments after 1.12

The soundtrack doubles as a listening test. Retraining the type and its motion changes how the same notes sound. To keep this test stable, `python -m tools.gravity` now reads the six original performances from [gravity-cues.json.gz](../tools/gravity-cues.json.gz). These are the 1.12 stroke spectra and motion outputs. The synthesiser still calculates every audio sample. We checked the complete WAV, the guide meter and the final meter against the original files byte for byte.

Run `python -m tools.gravity --perform` to play the same composition with the current generators. The output is `build/gravity-live.wav` and `build/gravity-live.json`. It leaves the original test song intact.

To reconstruct the archived inputs independently, start from the repository root after running the default command. This runs the 1.12 version of the instrument in a separate directory.

```sh
band=$(mktemp -d build/first-band.XXXXXXXX)
git archive dfa9f06cd99bcf68f16d7dbcf54f1e6794e23db7 src \
  tools/cut.mjs tools/gravity.mjs tools/voices.mjs models/letterpress package.json \
  | tar -xf - -C "$band"
mkdir "$band/build"
cp build/gravity-guide.json "$band/build/"
(cd "$band" && node tools/gravity.mjs > score.json)
gzip -dc tools/gravity-cues.json.gz | cmp - "$band/score.json"
```

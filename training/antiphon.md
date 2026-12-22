# Antiphon

Play *Overtones* in the [offline lab](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/crossings-lab.html) and select **Antiphon**. Try *Jellyfish* to *Octopus* through *Fireflies*. Scrub to 2.1 seconds and follow the tips of the coloured arms. Which one will pick up the next note? Drag along either score to see the same instant on both sides.

[![The same excerpt played with the recent rhythm on the left and with the timing inputs at rest on the right](../previews/antiphon-lab.jpg)](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/crossings-lab.html)

The sound, notes, timing of playback and styles match in both panels. The right panel resets five inputs to one network on every attack. The small diagrams show how a note travels from the root to the tip of each of eight arms. They exaggerate the reach so you can see it in a corner. Under each dial, eight rows show the whole three-second phrase. Read the rows clockwise from the white dot. Each column samples four places along each arm at one instant. Orange is bass, green is middle and blue is treble. Mute two colours to follow a single voice. This leaves the sound unchanged.

The lab uses two stills with live particle flights. In [the player](https://github.com/255BITS/musical-screensavers/releases/download/v1.14.0/now-playing.html) both scenes move, and there are no diagrams.

## What decides where a note goes?

[Hammer and Felt](overtones.md) pick out new attacks in the low, middle and high bands. [Antiphon](../src/radio/antiphon.js) hears those attacks as a sequence. It runs once per new note. A long roll keeps the same learned style. A gap of 1.4 seconds in that voice frees it to choose a new one. Simultaneous notes all see the history just before the chord.

The generator has 16 inputs from the music and six from one of 384 learned style vectors. Its two hidden layers have 32 units each. The exported [network](../models/antiphon.json) has 2,056 weights and biases, 2,304 latent coordinates and a twelve-byte header, 17,452 bytes in all.

| Inputs | What they convey |
|---|---|
| 0–2 | Register, centre of energy within that register, change in that centre since the previous note. This is a pitch cue, without a transcription or a named note. |
| 3–5 | Attack strength, contrast with the recent sound, balance of the other two registers |
| 6–8 | How recently each of the three registers sounded |
| 9–10 | How closely the last two intervals agree and whether the tempo is speeding up or slowing down |
| 11–15 | Five more readings from the same Hammer network that heard the attack |

Eight outputs set the step around the scene, how tightly to focus it, the correction for pitch, sweep, recoil, how strongly to turn toward another voice, travel time and force. The fixed rules that interpret the outputs include taking the short way around a circle when another voice answers. The network decides how much to use that shortcut.

[Drumhead, Bowed and Brushwire](../src/radio/overtones.js) supply the shape of each gesture. A release keeps its own table, direction and clock even when a new note starts. [Playback](../src/radio/stroke.js) adds overlapping strokes, limits their combined pressure and stores pressure, signed flex and a two-component direction at 64 points per voice. A direction near the wraparound still points between two neighbouring arms. Opposite gestures can pull at once without a sudden flip.

WebGL and Canvas read the same 768 bytes. In [Octopus](../src/radio/octopus.js) the arms, cups and web share one spine. The model stores arms in left-right pairs, so the renderer follows the actual web around the body to pass the gesture to a neighbour. The [test](../tests/stroke.test.mjs) sends a stroke in each of eight directions in each register, then measures how far each arm bent.

## Listening notes

Try a track with space between the drums and the melody. Press **Y** to advance to the next music scene. Here are a few places to look in the animated player. The Canvas drawings have their own versions of the gestures.

| Picture | What to watch |
|---|---|
| Jellyfish | A low note pulls in the rim of the bell. A jet pulls the threads together, then they fan back out. The long ribbons take the middle voice and a tremor runs along the threads on treble. |
| Octopus | Watch a bend reach the suckers at the tip of one arm. Listen for a second voice and see which arm picks it up. |
| Double helix | A pluck travels down the rungs. Echoes of bass and treble run down different sides of the coil and meet at the seam. |
| Silk | In the vortex the twelve sheets take turns. A kick pushes the inner fold one way and pulls the far end back. In the butterfly the two wings move together. |
| Highway | A reflection of the lane marking ripples in a puddle. The painted line stays put. Look up as you pass under the twelve hinged reflectors. |
| Koi pond | A bend travels down the spine. The two halves of the tail fan apart as it arrives. The side fins cup the water in turn. Ripples stretch along one axis and draw in on the other. |
| Stained glass | A note moves the weight of an arch from one foot to the other. A shaft of light moves around the windows one pane at a time. |
| Midwinter Express | The cars dip in order. Their lamps and cargo go with them while their axles stay on the rails. |

<details>
<summary>Sky, water and space</summary>

| Picture | What to watch |
|---|---|
| Orrery | Follow the travelling highlights over the gears. The rings rise, stretch sideways and ripple. |
| Black hole | A low note draws a section of the disk inward. A higher one scatters particles out of its plane. |
| Ringed planet | Bass scallops the inner rings. Middle notes wrinkle the cloud belts and high notes lift a ripple out of the outer ring. Look for five moving arcs of light on the ice. |
| Galaxy | A density wave winds one spiral arm more tightly and lifts the wave out of the disk. |
| Light tunnel | Bass narrows a reach of the tunnel. Middle notes twist it and treble changes the folds. |
| Eclipse | Loops of hot gas reach out from the limb and curl to one side. |
| Moon lake | Follow the moon’s reflection. One voice splits the ripples, another pleats the sky and the water together. |
| Polar lights | The current runs along the curtain and billows through the folds. |
| Magnetar | A line of force lifts and bends sideways. High notes set up a finer vibration along it. |
| Balloons | Watch the burner catch a low note and a patch of fabric swell above it. |
| Flock | A gust lifts part of the flock. A treble hit catches the wingbeats. |
| Landscape | A ridge rises, the valley widens and a finer wave travels across the crest. |

</details>

<details>
<summary>Reef, pond and garden</summary>

| Picture | What to watch |
|---|---|
| Comb jellies | The combs swivel around the body. The finest flick reaches the trailing appendages. |
| Moon jelly | The bell draws in unevenly. Thick and thin strands trail separate waves. |
| Shoal | A section of the school turns. Watch its roll and the flick of the tails. |
| Lotus | A bud unfolds at the base, turns farther out and curls at the lip. |
| Manta ray | One stroke loads a fin. A higher voice tips its outer edge. |
| Cuttlefish | The mantle contracts, a band runs along it and a tentacle shoots forward. In Canvas watch the spots change shape as the motion passes. |
| Nautilus | One voice pulls in the tentacles, another fans them out and a third twists the tips. |
| Dahlia | A petal lifts at its hinge, curves along its length and turns across its width. |

</details>

<details>
<summary>Instruments, waves and patterns</summary>

| Picture | What to watch |
|---|---|
| Piano | A chord rolls up the keyboard. A key drives the lever, hammer, strings and felt together. |
| Pendulums | The outer bobs fan apart. The middle of the row shifts slightly in time. The cords keep their lengths. |
| Turntable | Watch the grooves and the trail rising from the record. The low voice lifts the trail and the others turn it. |
| Musical marbles | The posts rise and the balls spin. High notes scatter particles at the impacts. In Canvas a pair of weights travels along each rim. |
| Tesla coils | Follow an arc between the coils. A downbeat puts a second bend in the arch and twists each fork. A low note raises the span and a middle note bends it in depth. On a high note, watch a fork stretch a winding, lift the terminal, scatter the sparks and let the spring recoil. |
| Cymatics | Beads rise along one slope and settle along the next. Their highlights move with the surface. |
| Trefoil | Three voices steer the reach, banking and thickness of the knot. |
| Harmonograph | Watch newly drawn loops pull in, fan out and twist. The older trail keeps its shape. |
| Lava lamp | A kick pulls the wax up and inward. The next voices tip it sideways and tease smaller drops away. |
| Rose window | Bass squeezes the rings into ovals along different axes. Each ring rocks against its neighbour. Watch three lobes bend in as the other three bend out. |
| Liquid metal | Look for the moving lobes and fine peaks. Detached beads stretch toward the surface. |
| Marbling | The ink slips in bands, across the teeth of a comb or around the centre of a swirl. |
| Iris | Bass draws in the pupil. Middle notes curl the fibres. Treble travels around the outer edge. |
| Mosaic | Enamel inside the mirrors flexes while the hyperbolic tiling keeps moving. |
| Julia fractal | Three moving contours pick out different parts of the orbit. The zoom continues through all three. |
| Soap films | A bubble flattens at the poles, twists on a diagonal and carries a fine ripple down its side. |
| Infinite vault | Opposite arches approach at slightly different times. A high note turns the little rose windows in their frames. |

</details>

<details>
<summary>Eight more seasonal scenes, including the holiday surprises</summary>

| Picture | What to watch |
|---|---|
| Winter lake | A note bows a curtain of northern lights. Snow curls through the moving air. |
| Hearth | Bass and middle notes sway separate stockings. Treble catches the sparks. Watch for an ear flick when the cat stirs. |
| Christmas tree | Follow the sweep down the branches, around the spiral and out to the ornaments. |
| Christmas Day | The riders pick up a gallop around the carousel. The spindle keeps its speed. In Canvas a pluck travels both ways along the musical staff. |
| New Year | A firework widens and turns in flight. The propeller picks up the treble. |
| Groundhog Day | Look for the nod and the pat of a paw. A cardinal opens its bill. An ear catches the note and tips the hat. |
| Valentine’s Day | The two swans answer each other. Look for the ripples beneath them and the opening wing feathers. |
| Spring equinox | A low wave moves through the grass. The butterflies rise, drift sideways and tip their wings. |

</details>

### What catches the light?

Downbeat catches the attack. Legato lets larger shapes take the weight. Broad surfaces follow a slower reading of the bands. A strong chord across all three registers can draw a brighter glint on polished surfaces at most once every 5.5 seconds during continuous play. Both sides of a transition share that allowance.

The optional colour response in [WebGL](../src/radio/conduction.js) and [Canvas](../src/radio/sounding-paper.js) changes hue while holding weighted RGB brightness constant. Both shorten the turn if a channel would clip. Canvas samples the pressure on a small grid, then applies it to the original colour at each pixel. A fine white piano wire stays white against the dark wood. The [test](../tests/overtones.test.mjs) allows half a level for rounding. Moving objects, reflections, local lights and the title can still change brightness.

## Who answers during a transition?

The same trained field that uncovers the next picture groups the particles that will answer a note. [WebGL](../src/transitions/gl.js) reuses the local coordinates of the reveal under each flight. [Canvas](../src/transitions/paper.js) has the same coordinates while making the mask. It stores the direction in the unused red channel of the mask, which uses only alpha for compositing. A particle crossing the end of a turn meets the start of the next one.

| Transition | Where to look for the response |
|---|---|
| Wave | A stroke runs along the rippled crest. |
| Spiral | It passes around the seven curved blades. |
| Honeycomb | It travels from the centre of each cell toward the bevel. |
| Fireflies | Flocks follow a current, with small differences among neighbours. |
| Wormhole | Concentric rings take turns. |
| Ribbons | Adjacent ribbons play opposite halves of a turn. |
| Ink | The note follows the veins in the dye and the flow through them. |
| Folds | The direction reverses at a crease. |
| Lotus | Matching points on different petals move together. |
| Droplets | Each drop plays its own set of ripples. |
| Weave | The thread on top answers half a turn away from the one below. |
| Comet | Opposite sides of the curved tail play in pairs. |

The [comparison](../tools/check-masks.mjs) samples 2,160 frames over five aspect ratios. For each 80 × 45 frame it compares the directions at corresponding points, taking the shorter distance around the circle. In 7,776,000 comparisons the largest difference was one of the 255 steps in a turn. A [second check](../tests/crossings.test.mjs) compares the twelve patterns with one another. A copy turned through a constant angle or played backwards counts as a repeat.

We [isolated the travelling particles](../tools/check-flights.mjs) halfway through each transition. The two pictures played the same notes with the same camera, path and scene response. In one, the particles stayed on their original paths. In the other, the notes could bend those paths. For each of three registers in all twelve transitions we compared six frames at 480 × 270. We counted a pixel if its absolute red, green and blue differences added up to more than 12.

| Renderer | Notes tested | Fewest changed pixels at peak | Biggest shift in mean brightness | Changed pixels after settling |
|---|---:|---:|---:|---:|
| WebGL | 36 | 3,819 | 0.095 | 0 |
| Canvas | 36 | 784 | 0.005 | 0 |

On paper the moving edge also has a soft shadow and a narrow line of colour. Follow the edge of a droplet or a vein as the ink spreads. A bass note pulls part of the line forward. The middle voice tucks it back under the edge. Treble splits the moving part into two finer lines. All three use [the same stroke](../src/radio/stroke.js) as the flights. The [bevel](../src/transitions/paper.js) samples it once per direction and shares those 256 readings across the picture.

We repeated the 36 measurements in Canvas with the moving line as the only variable. Each peak affected 1,280 to 16,095 pixels, the largest shift in mean brightness was 0.387 levels and all the differences settled to zero. A [separate test](../tests/crossings.test.mjs) checks that the reveal used by the controls stays identical, byte for byte, while the line moves.

## How it learned

[The score generator](antiphon.mjs) mixes 336 different fourteen-second arrangements and puts them through the 24 kHz meter and the shipped detectors. It varies display timing from 24 to 75 frames per second. Some updates repeat a meter packet, some skip one. Some training performances also lose the detailed spectrum or the beat and edge flags. The training set contains 11,652 detected attacks in 240 performances. Validation has 2,431 in 48 performances and the final test has 2,540 in 48 more. Each performance belongs to one split. None uses a listener’s recordings.

An early rehearsal put seven training arrangements in validation under different playback clocks. We discarded those validation scores and ran all six fits again with 48 fresh validation pieces. [The split check](../tests/delivery.test.mjs) now rejects the old ranges. The generator also checks SHA-256 of every audio waveform before varying the meter. All [three sets of inputs](antiphon-inputs.sha256) matched byte for byte on three machines. The training and final test inputs were unchanged.

The musical inputs come from the detector. The desired behaviour comes from [an authored distribution of gestures](overtones.py) in which a run takes shorter steps, a rest leaves room to reach, and a different register can answer the last one. We train against that distribution with [ParticleGAN 0.19.0](https://github.com/HyperGAN/ParticleGAN/tree/da0ae7bd4eb186fb7d7a91a0857103f9884c8ae8). Nobody annotated the eight arms, the number of beads or the camera pose. Each scene maps those common controls onto its own geometry.

The [paired discriminator](response.py) hears four performances of each cue. For each style it also hears the same attack after a long rest. That second example resets the pitch **change** as well as the five timing inputs. It can judge how the controls change together, whether a movement retains its style across both hearings, and whether the different styles keep their distance. Only the learned generator and its input table ship. The [validation code](crossings.py) compares distributions along 72 directions. Those projections score checkpoints. They never move a point or update a weight.

## Which fit to keep

We trained six models for 39,200 steps each. Every 100 steps we score 1,536 pairs sampled from the validation performances. All six use the same music inputs, style width, batch of 64 cues, four draws per cue and the same test. The paired models also see a second context for each cue during training. The controls differ in what the discriminator can observe.

| Run | Pair weight | Condition scale | Intervals between styles | Seed |
|---|---:|---:|---|---:|
| solo | 0 | .42 | yes | 0 |
| paired | 1.6 | .42 | yes | 0 |
| scale | 1.6 | .64 | yes | 0 |
| phrase | 3.2 | .42 | yes | 0 |
| seed | 1.6 | .42 | yes | 37 |
| duet | 1.6 | .42 | no | 0 |

The score adds mean projected distance, 0.11 times the error in relative style spread, 0.47 times the error in the average response and 0.085 times the relative error in the change from rest. A checkpoint with a raw output magnitude of 2.35 or more is ineligible. Lower scores are better. The final test performances never select a checkpoint or a run.

| Run | 2,500 | 4,900 | 9,800 | 19,600 | 39,200 | Last step | Selected step |
|---|---:|---:|---:|---:|---:|---:|---:|
| solo | 0.08304 | 0.06614 | 0.06403 | 0.06395 | 0.06395 | 0.08587 | 9,900 |
| paired | 0.07931 | 0.06478 | 0.06242 | 0.06130 | 0.06093 | 0.06292 | 36,500 |
| scale | 0.06950 | 0.06676 | 0.06245 | 0.06129 | 0.06129 | 0.06416 | 14,300 |
| phrase | 0.07425 | 0.06872 | 0.06631 | 0.06426 | 0.06246 | 0.06618 | 37,900 |
| seed | 0.07847 | 0.06715 | 0.06502 | 0.06426 | 0.06394 | 0.06524 | 28,700 |
| duet | 0.07704 | 0.07517 | 0.06782 | 0.06771 | 0.06609 | 0.08433 | 21,800 |

We kept **paired at step 36,500** by validation. The five columns with step budgets show the best score up to each budget. At 19,600 steps *scale* led by just 0.0000081. The last half of training changed that choice. The last step itself lost to an earlier one in all six runs.

### Did that help on new music?

We froze the choice, then compared the six selected checkpoints on the same 48 test arrangements. The [full results](antiphon.csv) include the last step and the validation choice for each of the five budgets, with the SHA-256 of all 60 exports. A style spread of one matches the distance between two performances of the same cue in the target. Relative change error measures how well the controls respond to removing the previous music.

| Run | Test score | Projected distance | Relative change error | Style spread |
|---|---:|---:|---:|---:|
| solo | 0.06898 | 0.01883 | 0.22500 | 1.04133 |
| paired | 0.06659 | 0.01508 | 0.20513 | 1.11081 |
| scale | 0.06586 | 0.01418 | 0.20624 | 1.10972 |
| phrase | 0.06662 | 0.01418 | 0.20619 | 1.10872 |
| seed | 0.06760 | 0.01356 | 0.20352 | 1.12045 |
| duet | 0.06952 | 0.02304 | 0.20689 | 0.99723 |

On the test set *paired* beat *solo* by 3.5% on the combined score, 19.9% on projected distance and 8.8% on change error. Adding training time was less decisive. From the 19,600-step budget to 39,200 the test score for *paired* went from 0.06654 to 0.06659. The slightly better test result for *scale* also shows how close the leading fits were. We kept the validation choice.

### Did the styles collapse?

The [audit](audit_antiphon.py) holds each of 32 test cues fixed and varies the learned input row. All 384 outputs were distinct on every cue after clipping to the player range and rounding to signed 8-bit steps. The mean effective rank was 4.33 out of eight. This is the exponential of the entropy of the normalized covariance eigenvalues. Several controls vary together.

We repeated the test after the renderer combined the controls with the same note. For nine combinations of register and musical context, all 384 pressure traces still differed after rounding to just 16 levels. Changing the style accounted for 2.6% to 9.8% of the squared pressure across these tests. The notes keep a common shape, and the small differences survive the trip to the screen. Distinct traces alone do not tell us how many variations a viewer can distinguish by eye.

Finally, we paired every detected attack in the test set with itself after a rest. Only the five timing inputs changed. Averaging across eight fixed styles per note, the model shortened its step for all 356 qualifying runs, by 0.92 radians on average. On all 172 replies it turned more strongly toward the answering voice. The next test checks how far a gesture actually travels once the other controls join in.

## What changes when a song plays?

[The listening test](play-antiphon.mjs) reads the pressure at eight seats, at four distances and at 25 instants along a note. Think of one seat as one arm of the octopus. We find the centre of the gesture by adding the eight directions weighted by their pressure. We measure the smaller angle from the previous gesture to that centre. The angles describe the shared performance. A wrist bends and a key moves on a hinge, so neither has to turn through the whole angle.

We replayed all seven songs through the detectors at 30 frames per second with seed 1709. At each attack we made one extra prediction from the same history, clearing only the five timing inputs. The two versions keep the same pitch change, style, starting positions and cue. We measure each note separately at its initial force, before it mixes with its neighbours. The alternate prediction never becomes the starting position for the next comparison.

* A run has a gap under 328 ms in the same register, with two consecutive gaps of similar length. We measure the angle from the last note in that register.
* A reply comes after at least 430 ms away from that register, within 183 ms of a different one. We measure the angle from that other note. The code uses the continuous recency and regularity features, with the same cutoffs as the [network audit](audit_antiphon.py).

The seven tracks produced **3,162 attacks**. The positions in each comparison come from the same performance up to the current note.

| Notes | With timing | Timing reset | Closer with timing |
|---|---:|---:|---:|
| 475 notes in runs | 75.1° | 127.3° | 386 |
| 386 replies | 46.4° | 87.0° | 316 |

These are mean angles. A repeated note can still take a long step when the pitch changes or the sweep and recoil carry it farther around the picture. Many replies land near the part of the scene that just moved.

## How we checked the light

[The frame test](../tools/check-articulation.mjs) reads a 768 × 432 picture at 192 × 108. For each 100 ms interval we take the change in red, green and blue, with weights of .2126, .7152 and .0722. We average over the screen **before** taking the absolute value. When a fin moves it leaves a dark patch where it was and a light patch where it arrives. When the whole picture gets brighter the changes add up.

For each scene and passage we keep the largest such change at 30 frames per second, skipping the first 21 frames. The units are 8-bit sRGB code values. This measures the rendered frame. Physical display brightness and individual viewing comfort can differ.

A second check catches flashes in different places that might cancel out. Divide the picture into 16 × 9 tiles. Count a tile when its average goes up by more than six levels at one phase of the beat **and** down by more than six at another phase, in at least six out of eight beats at 120 bpm or eight out of ten at 150 bpm. The 120 bpm score alternates kick and treble. At 150 bpm all the bands strike together. The two tests use different camera poses. Each covers 7,632 tiles per renderer.

Here are the medians and maxima of the 100 ms changes across 53 scenes. The count on the right is how many of the 7,632 tiles repeatedly pulsed. The *Overtones* sample starts at 12 seconds and has no fixed pulse test.

| Renderer | Passage | Median v1.13 | Median v1.14 | Max v1.13 | Max v1.14 | Tiles v1.13 | Tiles v1.14 |
|---|---|---:|---:|---:|---:|---:|---:|
| WebGL | Overtones | 15.03 | 1.69 | 34.22 | 3.73 | — | — |
| WebGL | 120 BPM | 14.95 | 1.35 | 31.89 | 3.81 | 5,385 | 7 |
| WebGL | 150 BPM | 18.82 | 1.55 | 43.14 | 4.45 | 6,163 | 12 |
| Canvas | Overtones | 7.12 | 0.76 | 16.44 | 3.04 | — | — |
| Canvas | 120 BPM | 7.35 | 0.61 | 16.88 | 2.64 | 3,059 | 12 |
| Canvas | 150 BPM | 9.04 | 0.78 | 32.86 | 3.25 | 4,263 | 21 |

We inspected the 52 remaining tiles in the two rhythm tests. The measure catches motion through a tile, too. Examples included the ivory toe of a swinging stocking, lava moving against the dark sky, a record player's level meter and the edge of the pupil as the iris opens. A few local lights such as the Tesla arc also register. There is still light animation on the beat.

We also replayed a busy 4.9-second passage from [each of the seven built-in songs](#replay-the-pictures). Each song had its own starting pose and seed. We paired the old and new viewers at that exact pose and seed for every scene. All [742 comparisons](antiphon-frames.csv) had a smaller peak change in v1.14.0. The median fell by 89.9% in WebGL and 91.0% in Canvas.

| Renderer | Scene and song pairs | Median v1.13 | Median v1.14 | Max v1.13 | Max v1.14 |
|---|---:|---:|---:|---:|---:|
| WebGL | 371 | 16.845 | 1.704 | 45.191 | 4.721 |
| Canvas | 371 | 7.676 | 0.693 | 28.926 | 3.597 |

The [film check](../tools/trailer/check.mjs) includes the controls, titles and transitions. It decodes the 1,830 frames at 320 × 180, reads mean BT.709 luma and maps the video range to 0–255. At every frame it looks up to 200 ms before and after. A peak counts only as much as the smaller of the rise and the following fall. A dip counts the same way in reverse. The one-way fade can finish without registering as a pulse. The largest reversal in the published film measured **2.05 levels**. Run `npm run check:antiphon` with the downloaded film in `previews/` to repeat this measurement.

### When two pictures meet

[The transition test](../tools/check-crossing-light.mjs) puts a 150 BPM roll across each handoff. It plays a chord on the frame closest to the midpoint, when much of both pictures can be seen. We chose the transition style and let the playlist choose the scenes. We ran the test once with the normal durations, then again with **Y** skips lasting 1.34 seconds. Each run starts the roll just after the cut begins, following a rest.

We sampled from 200 ms before the start to 200 ms after the end and measured the same rise and fall as in the film. These are the medians and maxima over twelve transitions. All 48 matched pairs had smaller reversals.

| Renderer | Handoff | Median v1.13 | Median v1.14 | Max v1.13 | Max v1.14 |
|---|---|---:|---:|---:|---:|
| WebGL | Automatic | 31.74 | 1.49 | 45.98 | 3.48 |
| WebGL | Skip | 30.49 | 1.15 | 47.00 | 3.78 |
| Canvas | Automatic | 14.13 | 1.17 | 21.25 | 1.89 |
| Canvas | Skip | 12.52 | 0.80 | 23.14 | 4.06 |

One early WebGL build passed the individual scene tests and still gave a reversal of 6.73 levels on the skip from Cuttlefish to Tesla coils. Turning off the deflection of the flying particles left the same peak. The arc, copper, floor reflection and sparks each contributed a little. They all rose together.

In the [new coils](https://github.com/255BITS/musical-screensavers/blob/v1.14.0/src/radio/resonance.js), those materials share the slower light signal. A treble stroke passes along a fork to its electrode. A second sample farther down the same stroke gives the winding a lighter recoil. The base stays planted and the cap and sparks travel with the fork tip. That skip now measures **1.31 levels**, down from 33.46 in v1.13.0. The same individual high note in the motion study moved 41,836 pixels by more than eight levels, up from 22,284 in the early build.

The change also took some punch out of five of the 24 arrangements in the [network test](../tools/radio.mjs). We used the difference between Downbeat and the slower reading to bow the arc at its first two harmonics. The same signal twists its branches. All 24 arrangements passed with the original thresholds.

We tried eight more WebGL playlists, one for each seed in the movement test. A quick cut from the flock to the [ringed planet](../src/radio/space.js) dipped as two dark areas met. Even in silence some of the dip remained. We spread the light around the rings in five moving arcs. As one patch of ice catches the light, the next turns away. Neighbouring cloud bands trade colour too. The dip fell from 6.76 to 5.57 levels. Across the 192 additional WebGL transitions the largest reversal was 5.76.

Repeating those eight playlists in Canvas caught a different problem. The borders of many small shapes could light up at once. The ink spreading from the shoal to the piano brightened even the white keys. We tried giving the whole border less light, then painting the highlight and its shadow together. Painting the pair preserved the shape of each drop and let the paper show through.

| Canvas skip | With light added to each edge | With a moving bevel |
|---|---:|---:|
| Ink from shoal to piano | 14.15 | 2.31 |
| Droplets from turntable to moon jelly | 11.39 | 2.06 |
| Folds from dunes to Julia fractal | 1.14 | 4.63 |
| Largest reversal across 96 skips | 14.15 | 4.86 |

The shadow can deepen a dip as well, as it did on the folds. The new treatment gave a smaller reversal in 127 of the 192 additional Canvas transitions. Seven had exceeded six levels. All 192 now measured below six. This check covers the listed playlists and camera positions.

![Motion studies of the Tesla coils, the ringed planet and the rose window. Each row shows which parts move with the bass, middle and high voices.](../previews/antiphon-orbits.jpg)

### One unbroken set

What happens when the player is free to pick the next scene and the moment to hand over? We played the seven scores on a loop and used a fresh seed, 20261219. [The test](../tools/check-set.mjs) advanced both clocks in steps of 1/30 second and sampled every frame of one rotation, including the transition back into the next one. The 45,741 frames cover 25 minutes and 25 seconds of music. No titles or controls cover the pictures in this test.

Each version chose the same 44 solos and 44 transitions at the same instants, using all twelve styles. In each segment we measured the largest reversal of mean brightness within 200 ms on either side of a frame. All 176 matched segments improved. These figures are in levels out of 255.

| Renderer | Segment | Median v1.13 | Median v1.14 | Largest v1.13 | Largest v1.14 |
|---|---|---:|---:|---:|---:|
| WebGL | Solo | 24.505 | 1.748 | 38.252 | 4.413 |
| WebGL | Transition | 17.635 | 1.282 | 30.464 | 3.874 |
| Canvas | Solo | 9.446 | 0.757 | 18.369 | 4.726 |
| Canvas | Transition | 7.855 | 0.869 | 16.198 | 4.763 |

We measured the whole set again without breaking the trace at the boundaries. The largest reversal was 4.413 in WebGL and 4.763 in Canvas.

One passage changed the design of the [rose window](https://github.com/255BITS/musical-screensavers/blob/v1.14.0/src/radio/light.js). Five minutes in, a spiral uncovers it behind the trefoil. In a first pass we measured a reversal of 6.28. Removing the small glints only brought that down to 6.07. The panes were sweeping through their brightest colours together. Now the bass squeezes successive rings along different axes. Three parts of a ring bend in while three bend out. A band of colour moves with the bend. The same spiral measured 3.11.

We compared the two versions of the window over 42 more seven-second passages with different seeds, starting poses and positions in the songs. All 42 had a smaller peak 100 ms change. To check the cost in movement we also took the absolute change in each RGB channel at each pixel **before** averaging over the picture and the passage. The median ratio was 97.6% of the earlier window. This measure includes changes of colour as well as motion.

## How we checked the movement

### Where the movement went

Each row plays three strikes one second apart in the same camera pose. Follow the bronze, green and blue marks from left to right. The first row picks out the tails, the side fins, then the ripples and flowers. In the last row, follow the stockings over the fire.

![Bass, midrange and treble in six WebGL scenes. Three notes pick out three different parts of the picture.](../previews/antiphon-voices.jpg)

[The same six scenes in Canvas](../previews/antiphon-paper.jpg) use the same score and their own artwork. The [drawing tool](../tools/print-voices.mjs) measures how far each pixel moves in RGB from its resting colour during a note. It adds the absolute changes in red, green and blue, then marks the largest sum from that second. These colours belong to the diagram. During playback the movement keeps the colours of the scene.

### How we timed it

With the clock on a fixed pose we played a low note, a middle note, a high note and a chord. We silenced the optional colour response. For each frame we measured the average absolute change from rest over all colour channels. We counted the first reading above 0.01 of an 8-bit code value. This detects the start of a small movement. It excludes the time to capture sound and the time to show the frame on the TV.

For a second test we compared the signed changes of all RGB pixels at the peak of each note. A single gesture played at three strengths would give three nearly parallel vectors, with a cosine near one. Finally, we played a ten-attack phrase twice, clearing only Antiphon’s timing inputs on the second pass. The first note has no history. The later ones should visibly diverge, then settle to the same pose.

With the default camera and seed, all 212 gestures per renderer crossed the threshold within two frames of the attack. The median crest came six frames in, about 200 ms. All 53 pairs in both renderers returned to the same pose.

| Renderer | First movement on frame 0 / 1 / 2 | Earliest crest | Median crest | Latest crest | Highest cosine across register pairs |
|---|---:|---:|---:|---:|---:|
| WebGL | 48 / 140 / 24 | 3 | 6 | 10 | 0.609 |
| Canvas | 81 / 101 / 30 | 3 | 6 | 10 | 0.669 |

[The timing test](../tools/check-conduction.mjs) reads 576 × 324 pictures at 96 × 54. It skips dark background pixels where all channels in the reset picture are below 22. For each scene we found the frame with the largest mean absolute RGB difference. A median of 12.3% of the remaining pixels in WebGL and 8.0% in Canvas changed by at least eight levels averaged over the three channels.

We repeated both tests over eight seeds, including the default. Each renderer played 1,696 isolated notes and chords. All started moving within two frames, reached their largest change between frames 2 and 10 with a median of 6, and settled back to the original picture. The largest cosine in each renderer stayed the same to three decimal places over 1,272 register comparisons.

All 424 phrase pairs in each renderer visibly diverged and came back together. At the most different frame about 12% of the measured pixels changed by eight levels or more in the median WebGL picture and 8% in Canvas. The isolated notes used the seed and pose pairs in [the replay instructions](#replay-the-pictures), plus the default 439 and 3.125 seconds. The phrase test used the same seeds and held the clock at 3.125 seconds throughout.

We also struck a chord before measuring the closed forms in Silk, Double helix and Manta ray. Open coils and sheets that deliberately enter from outside the picture are excluded. All three registers had to be active on the measured frame. All 4,980 views fit inside the screen, across 40 seeds and three aspect ratios.

### Keeping up with the ink

In the [Canvas marbling scene](../src/radio/marbling.js), the director picks a cross-section of stone, a raked sheet of ink or two counter-rotating pools. In the stone a kick travels outward, a middle note bends the facets, and high notes pick out the fine edge. In the liquid the middle voice starts near the centre and travels both ways. Individual folds keep their place even when the ink doubles back.

Drawing each overlapping ribbon twice made a dense comb expensive. We now calculate where each vein passes through a coarse grid, interpolate those positions across the full picture and look up the ink once per pixel. The local spacing tells us how much ink a pixel covers. We average over that interval so a thin gold line can pass below a pixel without blinking. A [test](../tests/marbling.test.mjs) compares each cut with the average of nine pixels in a higher-resolution drawing.

Here are the median times to render a Canvas frame at 960 × 540 on a shared Ryzen AI Max+ PRO 495. The [benchmark](../tools/benchmark.mjs) alternated two viewers in one browser and measured five groups of nine frames with a readback at the end of each group. This excludes startup, the player and display scheduling.

| Seed | Cut | v1.13.0 | v1.14.0 |
|---:|---|---:|---:|
| 1709 | Comb | 55.9 ms | 7.2 ms |
| 439 | Swirl | 28.6 ms | 7.3 ms |
| 1734 | Stone | 25.6 ms | 5.4 ms |

The gestures do have a cost. On the same machine with seed 1709, median frame times in Piano, Iris, Jellyfish, Octopus and Highway rose by 0.6–1.1 ms.

```sh
for seed in 1709 439 1734
do
    SCENE=agate CANVAS=1 WIDTH=960 SEED="$seed" FRAMES=9 GROUPS_COUNT=5 \
      node tools/benchmark.mjs "${EARLIER:?set the path to the v1.13.0 QA viewer}" build/qa/index.html
done
```

### Keeping up with the gas and silk

The Canvas black hole draws 126 orbits from three angles. Each view gets a faint arc and a shorter, moving stream of gas. Painting the same four colours into a new gradient across every orbit took longer than drawing the curves. Now we sample three colour ramps into [three strips](../src/pad.js) of 2,048 pixels each. We fit a strip to an orbit **after** the note has moved it. The ends have room for a round cap without wrapping the gradient.

The [silk waves](../src/radio/sketches.js) need just one strip. Their 174 threads follow twelve curves with different offsets. We can listen for each voice once per point on each curve, then recombine the centre and spread for each thread. This takes 6,624 readings of the gesture per frame, down from 96,048. The [test](../tests/strips.test.mjs) compares the gradient with the original and checks positions in all 174 threads at rest, during a note and after it.

We compared the pictures with [the preceding build](https://github.com/255BITS/musical-screensavers/commit/8e210739dffe97cb1559643b413200f21c23ae99) at 960 × 540. For each of the two scenes we used seeds 1734, 439 and 1709 at seven instants during *Overtones*. The largest root mean square difference in the six groups of RGB samples was 0.414 levels. In each group fewer than 1% of pixels differed by three or more levels in any channel. The largest shift in mean brightness in a single frame was 0.007 levels. Both versions use the same paths. Rounding a colour at a crossing can affect several overlapping strokes.

Here is a second run of the benchmark on the same shared machine. This time we alternated three viewers in one browser, with seven groups of twelve frames per seed. Each number is the median time to render a frame within those groups. The folded silk designs use different paths and skip the new strip.

| Picture | Seed | v1.13.0 | Before the strips | v1.14.0 |
|---|---:|---:|---:|---:|
| Black hole | 1709 | 35.6 ms | 37.0 ms | 27.3 ms |
| Black hole | 439 | 36.2 ms | 36.9 ms | 28.0 ms |
| Black hole | 1734 | 35.3 ms | 36.3 ms | 27.4 ms |
| Folded silk | 1709 | 28.7 ms | 31.3 ms | 30.7 ms |
| Folded silk | 439 | 19.0 ms | 21.1 ms | 21.3 ms |
| Silk waves | 1734 | 44.8 ms | 47.6 ms | 36.7 ms |

We also triggered the same skip as **Y** from the black hole to the Tesla coils and from silk to the lava lamp. We tried Wave, Ink and Comet, switching the order of the two viewers on a second pass. Across 18 groups of twelve frames in each viewer, the median time on the first route fell from 55.0 to 46.8 ms and on the second from 37.8 to 27.5 ms. These are software drawings. Two scenes can still take more than one 30 fps frame to draw together.

```sh
for scene in pulsar silks
do
    for seed in 1709 439 1734
    do
        SCENE="$scene" CANVAS=1 WIDTH=960 SEED="$seed" FRAMES=12 GROUPS_COUNT=7 \
          node tools/benchmark.mjs "${EARLIER:?v1.13.0 QA viewer}" "${STRIPLESS:?8e21073 QA viewer}" build/qa/index.html
    done
done
```

### The paired TV at 1080p

We timed [a v1.14.0 build](https://github.com/255BITS/musical-screensavers/commit/6b103c93f2c30c0b23e594a8a30567f2b1920068) before the final changes to Tesla coils, the ringed planet, the rose window and the moving line in Canvas. We ran the same seed and synthetic music on the Radeon 760M in the Bazzite TV machine with Chrome 160 and ANGLE Vulkan. The [benchmark](../tools/benchmark.mjs) alternated seven groups of twelve frames at full resolution in each viewer. Each scene contributes the median of its seven group times. A group includes one final readback. The test excludes the controls and the wait for the next paint.

| Scene | v1.13.0 | v1.14.0 |
|---|---:|---:|
| Galaxy | 7.33 ms | 7.00 ms |
| Koi pond | 5.58 ms | 5.67 ms |
| Jellyfish | 5.42 ms | 5.33 ms |
| Octopus | 5.42 ms | 5.50 ms |
| Midwinter Express | 7.75 ms | 7.83 ms |
| Wishing lake | 8.58 ms | 9.08 ms |
| Median across 53 scenes | 5.67 ms | 5.83 ms |
| Slowest scene median | 9.00 ms | 9.08 ms |

Matching each scene to itself, the median difference was zero. The largest increase was 0.50 ms in Wishing lake. The [twelve transitions](../tools/benchmark-crossings.mjs) took 10.23–14.62 ms per frame in v1.14.0, taking the median of three batches of 13 frames with both scenes moving.

We then ran the same build of the Steam viewer with controls, a test library and a simulated meter. We pressed **Y** each time a transition finished. In 43 skips the first cue reached the controls after a median of 79 ms. The 95th percentile was 121 ms and the longest was 138 ms. Of the 1,719 intervals between cues during the transitions, the median was 33 ms, the 95th percentile was 35 ms and the longest was 50 ms. The controls kept focus and their click targets stayed in place.

```sh
SCENE=railway WIDTH=1920 SEED=713 FRAMES=12 GROUPS_COUNT=7 \
  node tools/benchmark.mjs "${EARLIER:?set the path to the v1.13.0 QA viewer}" build/qa/index.html
WIDTH=1920 node tools/benchmark-crossings.mjs
SEED=1709 WIDTH=1920 node tools/check-host.mjs --tour
```

### A full rotation with the controls

We let the Steam viewer choose its own scenes in real time on two shared machines. The [player test](../tools/rotation.mjs) runs in a headless browser. It sends the meter readings for the seven songs, drives the title from a separate clock and leaves focus on the heart. Both runs visited every music scene once before the next rotation. Through all 44 transitions in each run, focus stayed on the same button, the transition moved forward and the title belonged to the music library. The player sent no playback or library commands.

We timed consecutive messages from the viewer to the controls **during** the transitions. These intervals measure how often the controls hear from the animation. They leave out the rest of each song and the time to display a frame.

| Viewport | Duration | Meter reads | Intervals | Median | 95th | 99th | Longest |
|---|---:|---:|---:|---:|---:|---:|---:|
| WebGL2, 1920 × 1080 | 24m 55s | 41,759 | 3,243 | 33 ms | 50 ms | 77 ms | 166 ms |
| Canvas, 960 × 540 | 25m 23s | 38,140 | 2,920 | 36 ms | 56 ms | 70 ms | 89 ms |

The WebGL2 run shared an RTX A6000 with other work, including rendering tests. The [resolution controller](../src/radio/resolution.js) briefly lowered the drawing size to 1280 × 720 and returned to 1920 × 1080. The screen can still hesitate under load. Canvas used a Ryzen AI Max+ PRO 495. To repeat these checks, use the [rotation commands](../README.md#build-and-verify) after building the demo music.

We also pressed **Y** 43 times on each machine. Both browsers took a median of 89 ms to send the first cue. At the end of every skip the heart was still selected and its hit area stayed in the same place. On Canvas the first two skips included several quick key presses. Gaps between messages reached 300 and 332 ms. In a repeat with the drawing callbacks timed separately, the background drew seven frames in a 298 ms gap. Seven messages then arrived within a millisecond. Both the picture and the controls had continued drawing, but the controls can briefly trail the picture.

[The player](afterimages.md#when-the-last-column-arrives-late) spreads late updates of the reveal over successive frames while using the newest musical gesture. We repeated the [test](../tools/check-cues.mjs) with `npm run check:cues -- --wide`. All 7,200 transitions reached their final design, including 6,912 with a delay of five or eight updates. Across the 3,456 delayed skips, the median of the largest local changes in the control blend was 0.2583 on a scale of zero to one. Applying just the last update gave 0.8762.

### From a speaker monitor to a gesture

We checked the installed viewer in two ways on the TV machine. First the paired launcher served the exact release file and a 19-value meter record. With recorded music and a test library we opened both the Christmas and music entries, changed scenes twice and exercised the controls. Focus and button positions held through the transition.

Then we played 16 seconds of *Overtones* through a separate PulseAudio server with one virtual output. A copy of the installed [meter](../audio/meter.py) read its monitor. The meter, player and viewer ran on the same machine. We checked that the viewer used for the test and the one served by the launcher had identical bytes. The browser drew the Canvas version at 704 × 396. The desktop output stayed unchanged.

We counted messages from the viewer to the controls carrying [an active gesture](../src/radio/overtones.js). Before playback there were none. During the song and its release we saw 438 across Manta ray, Turntable and Iris, including both transitions. A register counted when the pressure at any of its nine pickups exceeded 4 out of 255. Bass, middle and high registered in 336, 395 and 346 messages. They can overlap. The next 16 messages had no active gestures. This exercises the monitor, meter, detector and picture together. We repeated the playback with three other scene orders, starting from the black hole, silk and manta ray. Each of the six transitions carried at least 13 messages in each register.

To check that a real tone reaches the right part, we played three sequences of 18 short sine tones through that output. Each sequence has six each at 94 Hz, 748 Hz and 5,480 Hz, spaced 853 ms apart. We pressed **Y** twice in each sequence. In the 570 ms after the meter first reported a level above 0.06, the expected register reached the highest pressure for all 54 notes. One bass note also excited the middle register. Nine of the first responses occurred during transitions.

The median time from the timestamp on that first meter sample to the first message over 4 in the expected register was 44 ms. The 95th percentile was 157 ms and the longest was 169 ms. Both the monitor and the viewer ran on Bazzite with a shared CPU. The time covers data delivery, drawing and the message to the controls. It excludes sound before that sample, the physical speaker route and TV panel delay.

## Replay the training

Use the [pinned environment](README.md#reproduce-locally), the released detector weights in `models/`, and Node 24. Set `PG19` to the root of the ParticleGAN 0.19.0 source tree. These commands use the unmodified reference solver. Each run needs its own empty directory. The six jobs are independent.

```sh
npm ci
node training/antiphon.mjs
sha256sum -c training/antiphon-inputs.sha256
export ATEN_CPU_CAPABILITY=avx2 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
export PYTHONPATH="$PG19:training"
for trial in solo paired scale phrase seed duet
do
    python3 -B training/antiphon_bench.py --mode reference --trial "$trial" --out "build/$trial"
done
python3 -B training/audit_antiphon.py --split valid build/{solo,paired,scale,phrase,seed,duet}
python3 -B training/audit_antiphon.py --split holdout models
python3 -B training/curves.py build/{solo,paired,scale,phrase,seed,duet} --names antiphon --split holdout >build/antiphon.csv
node training/play-antiphon.mjs
```

On Linux x86-64 with AVX2, FMA and the matching PyTorch build, `--mode fast` batches the same Jacobi sweeps used inside ParticleGAN. It uses the helper from [Hammer](hammer.md). This is how we ran the paired fits on CPU. The training rule, batch size, schedule and checkpoint selection stay the same. Use `--mode check` on a short run to check the fast path against the reference in the same process. The check compares every eigenvalue and eigenvector it handles. The full training runs used the fast mode after checking 1,170 matrices across two critic widths.

```sh
CHECK_JACOBI=1 python3 -B -m unittest training/test_hammer_bench.py
python3 -B training/antiphon_bench.py --mode check --trial paired --steps 10 --out build/check-paired
python3 -B training/antiphon_bench.py --mode check --trial duet --steps 10 --out build/check-duet
```

## Replay the pictures

Use the [graphics setup](../README.md#build-and-verify). Repeat each renderer check with `--canvas` for the software drawings. The recorded passage uses the same musical arrangements as the film.

```sh
node --test tests/stroke.test.mjs tests/marbling.test.mjs tests/overtones.test.mjs tests/radio.test.mjs tests/train.test.mjs
node tools/build.mjs --qa
node tools/print-voices.mjs
node tools/print-voices.mjs --canvas
SCENES=tesla,rings,prism node tools/print-voices.mjs
node tools/check-articulation.mjs --all --motion
node tools/check-articulation.mjs --all --beats
SEED=1289 POSE=5.46 node tools/check-articulation.mjs --all --tutti
python3 -B -m tools.overtones
GUIDE=build/overtones.json START=12 node tools/check-articulation.mjs --all --beats
node tools/check-conduction.mjs --all
node tools/check-conduction.mjs --all --timing
node tools/check-flights.mjs
node tools/check-flights.mjs --canvas --rim
node tools/check-crossing-light.mjs
for seed in 439 1734 963 74307 5593 37008 1709 8631
do
    SEED="$seed" node tools/check-crossing-light.mjs
    SEED="$seed" node tools/check-crossing-light.mjs --canvas
done
node tools/check-masks.mjs --sections
node --test tests/crossings.test.mjs
node tools/check-wax.mjs
for scene in silks helix manta
do
    STRIKE=1 SEEDS=40 SCENE="$scene" node tools/check-wings.mjs
done
node tools/radio.mjs --gestures
```

For the earlier viewer, build `v1.13.0` in a separate checkout with `node tools/build.mjs --qa`. Keep the new harness and recording, point `VIEWER` at the earlier `build/qa/index.html` and add `--report` to the moving-camera tests. Add `--trace` for per-frame readings. The motion tests isolate the new gestures, so run those on the new build. The 24-seed survey in [radio.mjs](../tools/radio.mjs) checks the independent contributions of Downbeat, Afterglow, Legato and Undertow in WebGL.

For the full seven-track check, generate the recordings with `npm run player:demo`. To measure [one unbroken set](#one-unbroken-set), run `node tools/check-set.mjs` and `node tools/check-set.mjs --canvas`. Repeat with `VIEWER` and `--report` for the earlier viewer. The final reading includes the joins between segments.

Run `node training/play-antiphon.mjs --songs` for the run and reply measurements. We used the busiest 4.9-second passage starting at a whole second after the first second of each track. We summed the squares of the positive changes in each of the twelve raw bands over 100 ms, sampling at 30 Hz and skipping the first 21 frames. Every scene hears the same passage at the same seed and starting pose for each song.

To inspect the [published readings](antiphon-frames.csv) without a browser, run `python3 training/compare_exposure.py`. Each row pairs one picture in v1.13.0 with the same picture in v1.14.0. To replace both sets of readings locally, set `EARLIER` to the absolute path of the earlier QA viewer and run the following in the new checkout. Keep the browser, GPU and display configuration the same for both viewers on each renderer.

```sh
set -e
mkdir -p build/paired/WebGL build/paired/Canvas
while read -r song start seed pose
do
    for engine in WebGL Canvas
    do
        opt=
        if test "$engine" = Canvas
        then
            opt=--canvas
        fi
        export GUIDE="build/$song.json" START="$start" SEED="$seed" POSE="$pose"
        VIEWER="${EARLIER:?set the path to the v1.13.0 QA viewer}" \
          node tools/check-articulation.mjs --all --beats $opt --report \
          >"build/paired/$engine/before-$song.txt"
        VIEWER=build/qa/index.html node tools/check-articulation.mjs --all --beats $opt \
          >"build/paired/$engine/after-$song.txt"
    done
done <<'SCORES'
overtones 1 1734 2.78
gravity 38 37008 3.67
lightwriting 10 8631 4.56
afterimages 40 5593 5.45
electric-reef 10 74307 6.34
crossings 10 1709 7.23
night-drive 39 963 8.12
SCORES
python3 training/compare_exposure.py build/paired >build/antiphon-frames.csv
```

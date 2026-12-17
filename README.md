# Musical Screensavers

**Midwinter Express** brings four musical Christmas scenes to Steam Game Mode on Bazzite. A reindeer made of lights folds into a bauble. A toy train hauls firs over a frozen lake. Stay by the fire long enough and the tabby wakes up, yawns and curls back up. The tree counts down to Christmas in gold.

<a href="https://github.com/255BITS/musical-screensavers/releases/download/v1.1.0/midwinter-express-trailer.mp4">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="previews/trailer.webp">
    <img src="previews/trailer.jpg" alt="Watch the Midwinter Express trailer. A tree of light above the lake." width="100%">
  </picture>
</a>

**[Watch the 53-second trailer](https://github.com/255BITS/musical-screensavers/releases/download/v1.1.0/midwinter-express-trailer.mp4)** · [Scenic cut](https://github.com/255BITS/musical-screensavers/releases/download/v1.1.0/midwinter-express.mp4) · **[Download the offline installer](https://github.com/255BITS/musical-screensavers/releases/download/v1.1.0/midwinter-express-1.1.0.zip)** · [Full release and soundtrack](https://github.com/255BITS/musical-screensavers/releases/tag/v1.1.0)

[Prebuilt screensaver](dist/midwinter-express/index.html) · [Installation](#install-or-restore) · [Framework Home](integrations/framework-home) · [How ParticleGAN animates the scenes](#particlegan)

Steam opens one offline HTML file. The saver draws every frame locally. Play your own music through Bazzite and the lights pick up the beat. In silence the snow, train, fire and lights keep moving. The screensaver never plays a track itself.

## On the TV

![The lake, express, tabby by the fire and Christmas countdown in Steam Game Mode on Bazzite](previews/four-scenes.jpg)

Open **Steam → Settings → Customization → Screensaver** and choose **midwinter-express** under **User Created**. Preview starts it immediately. Use a controller button or Escape to dismiss it. The existing idle, game, sleep and display settings control when Steam shows it.

In the updated [Framework Home TV app](https://github.com/255BITS/framework-home/tree/main/bazzite) on Bazzite, choose **Screensaver** above **Exit to Steam**. Press Back or B to return to the same page while music keeps playing. Use the [current prebuilt file](dist/midwinter-express/index.html) for this feature. The original 1.1.0 download predates it.

Music needs to play through **Bazzite**. For Framework Home, choose **Music → Play on → Soundbar** from either the laptop or TV. **This browser** on the laptop plays locally. With the optional playback meter running, start any player on Bazzite before or during the saver. A TV's own Android apps, another HDMI source or a phone playing through its own speakers are outside that audio path. The local HTML preview runs the quiet choreography. Opening it in an ordinary web browser does not give it access to sound.

| Scene | What to look for |
| --- | --- |
| [Wishing lake](previews/live-lake.jpg) | Watch 2,048 lights glide between holiday shapes. Music bends their paths, brightens their trails and ripples the lake. |
| [The railway](previews/live-crossing.jpg) | Look for five enamel finishes, eight car orders, a glazed observation roof and [loads of gifts or fir trees](previews/railway.jpg). Each visit samples a train, camera and valley. The clock tells local time. |
| [Christmas Eve](previews/live-hearth.jpg) | The cat twitches an ear, raises its head, yawns, licks its nose and falls asleep. Bass feeds the fire. High notes stir the embers. |
| [Tree of lights](previews/live-tree.jpg) | The camera orbits 65,536 lights, moving in for a close look and pulling back for a greeting. Another 2,048 particles trace the lettering. The date follows the TV's local calendar, including “1 day until Christmas” and “Merry Christmas”. |

Two more frames from this Steam preview show the [snowman over the lake](previews/live-snowman.jpg) and [the observation car crossing the bridge](previews/live-smooth.jpg).

Each start gets a new random seed. The first pass visits all four scenes, then the selection accounts for recent visits, audio and how long each scene has been away. Scene lengths vary. Animated dissolves allow both worlds to keep moving.

The railway targets 60 fps. The other scenes and crossfades target 30 fps. Axle position, rods and the headlight follow the continuous camera clock. Snow and light trails interpolate between physics steps. The renderer caps its internal drawing buffer at 2,560 pixels on the longer side, with presentation at the display's resolution. Steam's 3,840 × 2,161 view on the test TV gave a 2,560 × 1,442 buffer. WebGL2 with floating-point color buffers gives the full show. The software path draws a separate sound-reactive tree in Canvas 2D.

## Files and privacy

The paths below are relative to the Steam user's home directory.

| Path | Purpose |
| --- | --- |
| `.steam/root/config/uioverrides/screensavers/midwinter-express/index.html` | The entire saver, including rendering code, weights and licenses. |
| `.steam/root/config/uioverrides/screensavers/midwinter-express/bands.json` | One private 112-byte record holding the timestamp, six overall controls and twelve frequency levels. It is overwritten in place and cleared to quiet on stop. |
| `.local/share/midwinter-express/meter.py` | On-demand playback analysis for the optional helper. |
| `.config/systemd/user/midwinter-audio.service` | The helper runs with the Bazzite Game Mode user session. |

Steam's local screensaver origin and the paired Bazzite TV viewer can read the latest levels. The TV launcher serves the same HTML and meter on a separate, temporary loopback address. It checks the TV origin and uses a fresh path for each launch. With no open saver, the helper sleeps on an inotify watch. With the saver open, it watches for playback changes. It chooses a running output with an active stream and explicitly opens that output's monitor. When several are active it prefers the default output, then HDMI. It never requests a microphone, changes the sound route, writes raw audio, stores a listening history, opens a network port or sends data off the machine. The service is restricted to local Unix sockets. The monitor closes after playback stops or about 1.1 seconds after the last request. Missing or stale data fades to quiet mode.

The analyzer uses stereo power, a 1,024-sample Hann window at 24 kHz, 512-sample hops, 12 bands from 32 Hz to 10.5 kHz and transient detection. It can react to **any** Bazzite playback, including dialogue and system sounds. Model training and the demo score use synthetic inputs. The production file contains neither the preview score nor test playback.

## Install or restore

For the smallest download, unzip the [offline installer](https://github.com/255BITS/musical-screensavers/releases/download/v1.1.0/midwinter-express-1.1.0.zip) and follow [INSTALL.md](INSTALL.md). Both the release archive and this checkout support the same commands.

The prebuilt file in `dist` needs no Node or Python for rendering. Run the following as the Game Mode user from the root of this folder on a Bazzite system with Steam's custom screensavers support. The second command enables the optional meter and requires Python 3.10+, PipeWire's PulseAudio interface, `pactl`, `parec`, `libfftw3f.so.3` and the Bazzite `gamescope-session-plus@ogui-steam.service` user unit.

```sh
python3 tools/install.py
python3 tools/audio-install.py
systemctl --user is-active midwinter-audio.service
```

Choose the entry in Steam as described above. Updating the single HTML file takes effect on the next launch. To copy it over an existing trusted SSH route, use `python3 tools/install.py --host USER@HOST --identity KEY`. The installer verifies the SHA-256 before and after writing. For an update, supply `--previous OLD_SHA256` from the version being replaced. The meter installer leaves differing user files alone.

To disable audio response while keeping the animation, run `python3 tools/audio-install.py --remove`. To remove the whole installation, first switch to a different screensaver in Steam, then run the commands below from a matching release.

```sh
python3 tools/audio-install.py --remove
python3 tools/install.py --remove
```

## Build and verify

The sources use ES modules. The tested environment had Node 24, Python 3, Chromium and a hardware GPU.

```sh
npm ci
npm run build
npm test
npm run check:graphics
npm run package
```

Set `CHROME_BIN` to a Chromium binary if there is no cached Playwright headless shell. Set `ANGLE_BACKEND=gl` to use OpenGL instead of Vulkan for offline rendering. The graphics checks open the actual offline release, check motion and resizing with and without WebGL, and compare GPU generator outputs to the CPU using a separate QA build. The final HTML has no QA controls or performance logging.

```sh
SCENE=wishes SEED=709 npm run preview -- 1280 720 0 3 8 14
SCENE=illumination MUSIC=1 npm run preview -- 1280 720 0 2 5
```

Use monotonically increasing times in seconds. Other values of `SCENE` are `railway` and `hearth`. The screenshots go to `build/frames`. `npm run movie` synthesizes the original demo waltz, analyzes it through the same playback meter and renders 3,168 video frames on a 60 Hz timeline, with a fresh draw for each railway frame. It also requires NumPy, an H.264-capable Chromium WebCodecs encoder and FFmpeg. The movie illustrates one run with shorter visits and chosen cuts. It is never installed into Steam.

`npm run trailer` makes the separate 1080p60 trailer with close-up camera moves, animated titles and a stereo mix of the original *Midwinter Waltz* and sound effects. See the [trailer production notes](tools/trailer) for prerequisites, shot timings and how to change the edit.

For a hardware integration test with the saver dismissed and no active playback, `python3 -B tests/route.py --detailed` checks three isolated tones on a temporary silent sink. It checks route preservation and monitor shutdown. The Python unit tests work without a running audio server.

## ParticleGAN

All four scenes sample [ParticleGAN](https://github.com/HyperGAN/ParticleGAN/releases/tag/v0.18.1). The saver contains **27 generators**. The [training notes](training/) explain how to reproduce a training stall and why we removed the extra refinement stage from 1.0. Download the [interactive comparison](https://github.com/255BITS/musical-screensavers/releases/download/v1.1.0/reindeer.html) or open [the local file](previews/reindeer.html) to inspect the reindeer and snowman before animation.

### What runs each frame

A single [WebGL2 pass](src/neural.js) per visible world evaluates independent generators in parallel. Each fragment runs a small network and writes eight outputs. The scene and its reflections read the same results. During a dissolve both worlds run. The screen never needs to fetch weights or rendered footage.

| Scene | Parallel networks | Samples per draw |
| --- | --- | ---: |
| Lake | village, frost, swell, veil, kindle, draft | 9,984 |
| Railway | village, frost, swell, veil, draft, express | 9,216 |
| Hearth | village, frost, veil, flame, kindle, draft | 10,496 |
| Tree | village, frost, swell, veil, bough, filament, lace | 23,040 |

The common networks control light and landscape (`village`), snow (`frost`) and the aurora (`veil`). The others shape water, sparks, air, train lighting, fire, branches, garlands and lettering. The [graphics test](tools/effects.mjs) freezes time, mutes each of the 25 network outputs in turn and checks that the scene changes. An identical control draw must match exactly. The [tour test](tools/tour.mjs) follows several visits to each scene, checking for changes to the train, cat and greeting while tracking GPU resource use.

### How a scene is set up

The CPU also evaluates generators. [Program](src/program.js) uses `village` with recent history and music to choose a scene and duration. Scene builders take samples for the skyline, terrain, houses, trees, chimneys and camera. On each [crossing](src/railway.js), `express` supplies a shared set of values for paint, cargo, car order, direction, viewpoint and speed. The [train](src/engine.js) reuses the same meshes and integrates wheel travel continuously. The camera and rail hardware share a clock.

Thirteen point generators provide shapes and particle clouds. The `cadence` model samples motion compatible with the current spectrum. The `drowse` model gives the cat a different wake time, tempo and pose. The models were trained on synthetic examples. Three.js, articulated geometry, physics, camera rules and shaders turn the samples into an animation. On devices without hardware WebGL2 a separate Canvas tree uses CPU samples.

### Reuse the greeting

[inscription](src/inscription.js) takes a world with a `lace` field and an optional function returning two lines. [The default](src/greetings.js) checks the calendar even if the saver stays up overnight. To change the message, replace the `inscription(w)` call in [illumination.js](src/illumination.js) and rebuild.

```js
inscription(w, () => ({ heading: 'An evening on', script: 'The Lake' }))
```

The text uses embedded outlines and a system serif fallback. The same strokes guide the arriving particles. The [font](notices/lettering.txt), Three.js and ParticleGAN notices are embedded in the offline file.

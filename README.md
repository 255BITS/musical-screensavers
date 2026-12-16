# Musical Screensavers

**Midwinter Express** brings four Christmas scenes to Steam Game Mode on Bazzite. A flock of lights forms a reindeer above a frozen lake. A toy train passes a village clock. A cat curls up by the fire. Then 65,536 moving lights build a tree over the water.

<a href="https://github.com/255BITS/musical-screensavers/releases/download/v1.0.0/midwinter-express-trailer.mp4">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="previews/trailer.webp">
    <img src="previews/trailer.jpg" alt="Watch the Midwinter Express trailer. A tree of light above the lake." width="100%">
  </picture>
</a>

**[Watch the 53-second trailer](https://github.com/255BITS/musical-screensavers/releases/download/v1.0.0/midwinter-express-trailer.mp4)** · **[Download the offline installer](https://github.com/255BITS/musical-screensavers/releases/download/v1.0.0/midwinter-express-1.0.0.zip)** · [Full release and soundtrack](https://github.com/255BITS/musical-screensavers/releases/tag/v1.0.0)

[Prebuilt screensaver](dist/midwinter-express/index.html) · [Installation](#install-or-restore) · [Framework Home](integrations/framework-home) · [How ParticleGAN animates the scenes](#particlegan)

Steam opens one offline HTML file. The saver draws every frame locally. Play your own music through Bazzite and the lights pick up the beat. In silence the snow, train, fire and lights keep moving. The screensaver never plays a track itself.

## On the TV

![All four scenes captured on Bazzite in Steam Game Mode](previews/four-scenes.jpg)

Open **Steam → Settings → Customization → Screensaver** and choose **midwinter-express** under **User Created**. Preview starts it immediately. Use a controller button or Escape to dismiss it. The existing idle, game, sleep and display settings control when Steam shows it.

Music needs to play through **Bazzite**. For Framework Home, choose **Music → Play on → Soundbar** from either the laptop or TV. **This browser** on the laptop plays locally. With the optional playback meter running, start any player on Bazzite before or during the saver. A TV's own Android apps, another HDMI source or a phone playing through its own speakers are outside that audio path. The local HTML preview runs the quiet choreography. Opening it in an ordinary web browser does not give it access to sound.

| Scene | What to look for |
| --- | --- |
| [Wishing lake](previews/live-lake.jpg) | 2,048 lights follow neighboring lights and changing air currents. A beat can break a formation, send a ripple across the water or call up another shower of sparks. |
| [The railway](previews/live-crossing.jpg) | A steam train crosses a stone viaduct from either direction. The village clock follows the system clock. Music sends waves along the bridge lights and changes the exhaust and sparks. |
| [Christmas Eve](previews/live-hearth.jpg) | A sleepy tabby watches over the hearth. Bass feeds the flames, high notes stir up embers, and different bulbs follow different frequency ranges. |
| [Tree of lights](previews/live-tree.jpg) | The GPU runs two ParticleGAN generators each frame. Their outputs shape 49,152 points on 128 branches, 12,288 on two garlands and 4,096 in four comet trails. Bass launches waves up the tree. Other bands illuminate individual sections. |

Each start gets a new random seed. The first pass visits all four scenes, then the selection accounts for recent visits, audio and how long each scene has been away. Scene lengths vary. Animated dissolves allow both worlds to keep moving. The railway targets 60 fps. The other scenes and crossfades target 30 fps. Axle position, rods and the headlight follow the continuous camera clock. Snow and light trails interpolate between physics steps. The renderer caps its internal drawing buffer at 2,560 pixels on the longer side, with presentation at the display's resolution. Steam's 3,840 × 2,161 view on the test TV gave a 2,560 × 1,442 buffer. WebGL2 with floating-point color buffers gives the full show. The software path draws a separate sound-reactive tree in Canvas 2D.

## Files and privacy

The paths below are relative to the Steam user's home directory.

| Path | Purpose |
| --- | --- |
| `.steam/root/config/uioverrides/screensavers/midwinter-express/index.html` | The entire saver, including rendering code, weights and licenses. |
| `.steam/root/config/uioverrides/screensavers/midwinter-express/bands.json` | One private 112-byte record holding the timestamp, six overall controls and twelve frequency levels. It is overwritten in place and cleared to quiet on stop. |
| `.local/share/midwinter-express/meter.py` | On-demand playback analysis for the optional helper. |
| `.config/systemd/user/midwinter-audio.service` | The helper runs with the Bazzite Game Mode user session. |

Steam's local screensaver origin reads the latest levels. With no open saver, the helper sleeps on an inotify watch. With the saver open, it watches for playback changes. It chooses a running output with an active stream and explicitly opens that output's monitor. When several are active it prefers the default output, then HDMI. It never requests a microphone, changes the sound route, writes raw audio, stores a listening history, opens a network port or sends data off the machine. The service is restricted to local Unix sockets. The monitor closes after playback stops or about 1.1 seconds after the last request. Missing or stale data fades to quiet mode.

The analyzer uses stereo power, a 1,024-sample Hann window at 24 kHz, 512-sample hops, 12 bands from 32 Hz to 10.5 kHz and transient detection. It can react to **any** Bazzite playback, including dialogue and system sounds. Model training and the demo score use synthetic inputs. The production file contains neither the preview score nor test playback.

## Install or restore

For the smallest download, unzip the [offline installer](https://github.com/255BITS/musical-screensavers/releases/download/v1.0.0/midwinter-express-1.0.0.zip) and follow [INSTALL.md](INSTALL.md). Both the release archive and this checkout support the same commands.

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

Use monotonically increasing times in seconds. Other values of `SCENE` are `railway` and `hearth`. The screenshots go to `build/frames`. `npm run movie` synthesizes the original demo waltz, analyzes it through the same playback meter and renders 1,584 frames using the four-scene excerpt edit. It also requires NumPy, an H.264-capable Chromium WebCodecs encoder and FFmpeg. The movie illustrates one run with shorter visits and chosen cuts. It is never installed into Steam.

`npm run trailer` makes the separate 1080p60 trailer with close-up camera moves, animated titles and a stereo mix of the original *Midwinter Waltz* and sound effects. See the [trailer production notes](tools/trailer) for prerequisites, shot timings and how to change the edit.

For a hardware integration test with the saver dismissed and no active playback, `python3 -B tests/route.py --detailed` checks three isolated tones on a temporary silent sink. It checks route preservation and monitor shutdown. The Python unit tests work without a running audio server.

## ParticleGAN

The 20 small networks are trained with the [ParticleGAN implementation](https://github.com/255BITS/ParticleGAN/tree/03ab6ad137bbc519f9ebe3217d55690718a15888) at commit `03ab6ad137bbc519f9ebe3217d55690718a15888`. Synthetic geometry and motion distributions are defined in `training/`. The generator and its learned latent table are both exported. The browser interpolates latent codes and evaluates the networks at runtime. Explicit force integration, projection, lighting and camera motion are also part of the animation.

* Thirteen 2D generators use 2,048 latent rows and two hidden layers of 32. They run 2,400 `unified_v20` adversarial updates, then up to 1,400 additional sliced transport refinement steps for point coverage.
* Seven motion and structure generators use 1,536 six-dimensional latent rows, two hidden layers of 48, and eight or twelve outputs. They fit changing air currents, snowflake growth, curved flight paths, spark traits, synthetic sound-to-motion responses, boughs and filaments. The first five run 3,200 adversarial steps and the two tree networks run 4,000. The audio model samples near compatible spectra from a joint distribution.
* The tree computes two batches of 8,192 live samples using WebGL2 multiple render targets. The tree's points reuse these attributes in both camera views. Each group drifts toward fresh latent destinations. The lake uses a fixed 30 Hz velocity simulation, neighborhood alignment, short-range repulsion, drag, eddies and six recent trail positions per light.

Each model has a JSON sidecar with its training recipe, chosen checkpoint, error measurements on held-out samples, PyTorch reference values and a SHA-256 digest. The build rejects missing or mismatched weights. Three.js and ParticleGAN license notices are in `notices/` and embedded in the HTML.

Training is optional. To reproduce it, use a separate Python 3.11+ environment with the pinned dependencies. The shipped models used CPU PyTorch. A different build of the numerical libraries can alter checkpoint selection.

```sh
python3 -m pip install -r training/requirements.txt
python3 training/train.py --out build/retrained
python3 training/dynamics.py --names draft lace flight kindle cadence --out build/retrained
python3 training/dynamics.py --names bough filament --steps 4000 --out build/retrained
```

# Making the Midwinter Express trailer

[Watch the release cut](https://github.com/255BITS/musical-screensavers/releases/download/v1.1.0/midwinter-express-trailer.mp4) · [Listen to Midwinter Waltz](https://github.com/255BITS/musical-screensavers/releases/download/v1.1.0/midwinter-waltz.flac)

The trailer runs 52.8 seconds at 1920 × 1080. It uses the screensaver's geometry, shaders, ParticleGAN weights and audio analysis. The camera paths, shot order, titles and music belong to this edit. Steam only needs the standalone HTML and, for music response, the local meter.

## Render from source

Start in the repository root. The release was built on Linux using Node 24, Chromium with WebGL2 and H.264 WebCodecs support, Python 3 with NumPy and `libfftw3f.so.3`, FFmpeg with libx264 and AAC, and ffprobe. Install Lato, Noto Serif Display with its italic face and TeX Gyre Chorus for the titles. The canvas library must see the last family as `TeXGyreChorus`.

```sh
npm ci
ANGLE_BACKEND=gl SEED=103 npm run trailer
npm run check:trailer
```

Set `CHROME_BIN` to the browser executable if there is no Playwright headless shell in the local cache. Omit `ANGLE_BACKEND` to try Vulkan. A graphics driver or font change can alter individual pixels. The hard cuts and the score use a fixed timebase.

## How the edit works

| Seconds | Shot | Sound |
| --- | --- | --- |
| 0–3.2 | Drift through the garlands as the snowflake opens | First two bars of the waltz |
| 3.2–12.8 | Follow the lights over the lake | Glass notes and a ripple of chimes |
| 12.8–25.6 | Track the blue engine, cut wide, then turn toward the oncoming red train at 19.2 seconds | Pairs of rail clicks on the beat and a two-part whistle |
| 25.6–38.4 | Catch the tabby waking up and yawning, then pull back to the hearth | Purr, low hiss and individual sparks |
| 38.4–52.8 | Pull out from the branches, shift the tree left and draw the title | Chimes rise to the last chord |

1. [The score](../score.py) synthesizes the 32-bar *Midwinter Waltz* in stereo, then runs that music through the [playback meter](../../audio/meter.py). The film reads those measured levels at each frame. [Sound effects](foley.py) are synthesized separately. No microphone, recordings or external samples are required.
2. [The shot list](cut.mjs) places cameras in the live worlds. [The renderer](../movie.mjs) writes `build/trailer.264` in one-second batches. The railway draws 768 distinct frames at 60 Hz. The other scenes hold each 30 Hz draw for two frames on the same 60 Hz timeline.
3. [The compositor](finish.mjs) draws [animated type and ornaments](titles.mjs) and encodes `previews/midwinter-express-trailer.mp4` with H.264 video and a stereo AAC mix. To iterate on graphics or sound effects after a render, keep `build/trailer.264` and `build/waltz.wav` and run `npm run trailer:finish`. Changes to the music or camera paths need the full render.
4. [The playback check](check.mjs) decodes the movie, checks timing and sound, and checks the railway for repeated frames.

Run `sh tools/trailer/cover.sh` with an FFmpeg build that includes `libwebp_anim` to update the repository cover. It loops 2.6 seconds of the last shot. The still poster is the fallback for reduced motion.

For the alternate scenic edit, run `ANGLE_BACKEND=gl SEED=709 npm run movie`. It uses the same score with the regular camera paths, the live Christmas countdown and dissolves. The music plays on its own without trailer effects. To export just the waltz after either render, run

```sh
ffmpeg -i build/waltz.wav -c:a flac -compression_level 8 \
  -metadata title="Midwinter Waltz" -metadata artist=255BITS \
  -metadata album="Midwinter Express" previews/midwinter-waltz.flac
```

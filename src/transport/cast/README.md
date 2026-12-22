# Title casts

The song title is made out of the scene it appears in. A cast is one entry in a
family file (`space.js`, `living.js`, `kinetic.js` and so on, see `casts.js`):

```js
koi: {
  face: 'brush',   // a typeface from models/faces (tools/faces/build.py)
  upper: false, tracking: 0, size: 1.3, align: .5, tilt: 0, arc: 0,
  perch: .95,      // letter height as a share of the scene's perch, 0 = float freely
  rise: 1, hold: 1.5, fall: 1,   // pace: entrance ~2 s, pause ~4.5 s, exit ~1.9 s, times these
  press: .5, twist: 0,           // how the words push and swirl the picture behind them
  motes: 1800,     // loose particles, 0 to 4000
  solidMotes: false, // true: motes cover the picture instead of adding light
  lib, pose, warp, under, body, mote, sprite   // GLSL ES 3.00
}
```

`turntable` (sits on the record), `metropolis` (neon) and `koi` (skin, emblem to
word) are the reference casts. All lengths are ems. x grows along the line, y up,
the baseline of a single row is y = 0. Two-row titles have rows at y = +-.53.

| Hook | Signature | Job |
| --- | --- | --- |
| `pose` | `void pose(inout Pose o)` | move, turn or scale a whole letter (`o.move o.angle o.size o.pivot o.alpha`, `o.i`, `o.at`, `o.mark`) |
| `warp` | `vec2 warp(vec2 p, Pose o)` | bend the plane the letters lie on |
| `under` | `vec4 under(Ink i)` | behind the ink: shadow and glow. Premultiplied. Alpha darkens, colour without alpha adds light |
| `body` | `vec4 body(Ink i)` | the ink itself. Premultiplied |
| `mote` | `void mote(inout Mote m)` | set `m.p m.size m.color m.kind m.angle` for one particle whose home is `m.home` in a letter |
| `sprite` | `vec4 sprite(vec2 uv, float kind)` | shape of a particle |
| `lib` | any functions | shared by letters only. Repeat a helper inside `mote` if both need it |

`Ink`: `p` (on the line), `q` (from the middle of the letter), `d` (distance to
the edge, + inside), `n` (across the stroke, -1..1), `s` (along the stroke from
where a pen would start), `i` (letter), `at` (0..1 along the line), `len`, `aa`.

Uniforms and helpers are documented at the top of `glsl.js`. The important ones:

- `strand(k, s, n)`: one of 32 living strands painted by this scene's own
  ParticleGAN (`models/grafts/<scene>.pgn`, trained on that scene's pictures).
  **This is where a title gets the colours and texture of its scene.** `vivid()`
  lifts it for legibility. Use other colours only as accents.
- `uEnter`, `uExit` 0..1, `uAge` seconds, `uTime` musical clock.
- `uBass uLevel uAir uFlash`, `crest(x, wide)`: a wave that crosses on a beat.
- `written(i, q, overlap)`: the progress of a pen; `relief`, `lamp`, `shine`:
  surface normal, direction of the nearest light in the picture, highlight.
- `emblem(r)`: points of the scene's emblem; `uTone uFlare uLight uBed`.

## Rules

- Readable first. At `hold` a stranger must read the title at a glance from a
  sofa, over the brightest and the busiest frame of the scene. Use `under`.
- At `uEnter = 1, uExit = 0` nothing may be missing. At `uExit = 1` nothing may
  be left. With `uTake.w` (amount) reduced motion only fades.
- No loops over about 4, no more than about 12 texture reads per pixel. The body
  runs on every pixel of the title at 4K on an integrated GPU.
- The player never sends the song name to the viewer.

## Perches

A scene can offer a real edge: `w.perch = arcPerch(w, centre, feet, heads, span)`
or `linePerch(from, to, up)` from `radio/stage.js`, or any function of k = 0..1
returning two world positions (foot and head of a letter). `cue.js` projects 17
points with the live camera and sends them only while they read left to right, the
right way up and inside the frame. Otherwise the title floats.

## Tools

    node tools/build.mjs --qa
    PIECES=koi TITLE="Night Drive" node tools/cast-preview.mjs   # build/casts/koi.jpg
    OMEN=1 PIECES=koi node tools/cast-preview.mjs                # force the scene's omen

# Set pieces

`src/radio/dream.js` runs whole point generators on the GPU. `figures(w, ['carp',
'dragon'])` loads them, `omens(w, {...})` waits for a rare musical peak and sets
`omen` (presence, age in seconds, count, force), and `dreamGLSL` gives a shader
`dream`, `latent`, `dreamMix` and `dreamWalk`. `ascent()` in `src/radio/pond.js` is
the reference. While `omen.x` is 0 a set piece must cost nothing: skip the
generators. New figures are drawn in `training/figures/<name>.py`.

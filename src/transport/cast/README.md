# Song titles

A title belongs to the picture. Nothing is ever written over it.

1. **In the set.** A scene with a natural place for words calls `inscribe(w, name, { rows, seen })`
   (`src/radio/words.js`) and builds the letters into its own surfaces with `wordsGLSL`. `seen()` says
   honestly, 0 to 1, how well the place can be read now.
2. **Beside the icon.** Without such a place, while it is out of sight, or when somebody presses a button,
   the title is written small in the strip between the icon and the buttons.

`casts.js` names the lettering of each scene. `writing.js` chooses the place, `plate.js` draws the letters as a map of
distances, pen order and letter numbers. That map and the timing are all that a scene receives. The player never sends the
text or the recording id; a host must check both messages (`midwinter-words`) and forward them only to a
viewer that sends `lettering: 1`.

A scene which holds a pen asks with `inscribe(w, name, { strokes: true })`. Its page then also carries
`pen: { data, width, rows }`, the title as `hand.js` writes it: as a trained network draws it (see
`training/hand.md`), four int16 per point. It is absent when the network has not learned one of its signs.

The ink of the strip is one of 32 living strands painted by the ParticleGAN of the scene (`models/grafts/<scene>.pgn`, trained on that
scene's pictures), and turns dark over a bright picture.

    node tools/build.mjs --qa
    PIECES=rings TITLE="Night Drive" node tools/words-film.mjs   # build/shots/words-rings.jpg
    ASK=1 PIECES=rings node tools/words-film.mjs                 # as if a button had been pressed

# Set pieces

`src/radio/dream.js` runs whole point generators on the GPU. `figures(w, ['carp',
'dragon'])` loads them, `omens(w, {...})` waits for a rare musical peak and sets
`omen` (presence, age in seconds, count, force), and `dreamGLSL` gives a shader
`dream`, `latent`, `dreamMix` and `dreamWalk`. `ascent()` in `src/radio/pond.js` is
the reference. While `omen.x` is 0 a set piece must cost nothing: skip the
generators. New figures are drawn in `training/figures/<name>.py`.

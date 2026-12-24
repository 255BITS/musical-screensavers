# Tricks

An ordinary crossing (`../gl.js`) uncovers the next scene behind a moving edge.
A trick does something to the picture as a whole. Every other change of scene in
the live show is one. Both worlds keep playing music throughout.

```js
export const example = {
  name: 'example',        // same as the file
  proxy: 'fireflies',     // the ordinary crossing whose learned path, clock and
                          // lettering mask it borrows
  seconds: 4.2,           // its length. Y shortens it to 76%
  calm: true,             // it has a quiet version for people who ask for less motion
  linger: [[0.7, 0.06, 0.5]], // optional: half as slow again around q = 0.7 (pace.js)
  heroes: false,          // true: only between two scenes that both offer a subject
  suits: (a, b, heroes) => 0.5,  // 0..1 for a pair of cards from ../scenes.json
  make(kit) {             // called once, may allocate
    const draw = kit.pass(`void main(){ gl_FragColor=vec4(mix(was(st),will(st),q),1.); }`);
    return ({ prev, next, pass, target, first }) => draw(target);
  },
};
```

Add it to the list in `index.js`. A name in `shelved` there rests: it plays only
when asked for by name. The uniforms and helpers that every trick
shares are at the top of `engine.js`. `kit.pass` is a pass over the whole frame,
`kit.mesh` draws your own geometry, `kit.buffer` makes a target.
`parts.js` has small mipmapped copies of both pictures, the last four beats as
ages, and a zoom that starts and stops gently. `landing.js` picks the beat a
trick lands on, `crane.js` folds the paper for `origami.js` (margins, square, bird base, crane), `jewel.js` makes the ring and the stone for `match.js` and `moon.js` its Moon, `wings.js` lays out the butterfly of `zip.js`, and `studio.js` has a lit room and a
target with depth and smooth edges for tricks with solid things.

Rules

- At `q = 0` the frame is exactly the old picture and at `q = 1` exactly the new
  one. No jump in brightness or position when the trick begins or ends.
- Put the last color through `land()`. On the first beat after `q = 0.84` a soft
  ring of light leaves the new subject, and the trick has landed. The uniform
  `chime` holds its place, its age and its strength.
- With reduced motion only tricks marked `calm` are chosen. They read the uniform
  `calm` (or `pass.calm`) and leave out camera moves, or make them small.
- `Tricks.prime` links every program and plays one tiny frame out of sight, so
  the first use does not stall. Allocate in `make`, not while drawing.
- Never black for longer than an eye blink, never a flash.
- A stranger on a sofa must see what happens. One clear idea, staged: set it up,
  let it turn, land it. `pass.sound` and `pulse` let the beat push it.
- `heroA` and `heroB` are the live position and radius of the subjects. A scene
  offers one with `w.hero = () => ({ at: [x, y, z], radius, turn })`.
  A flat disc adds its `normal`. `shapeA` and `shapeB` are then the ellipse it
  has on screen, as the symmetric matrix (xx, yy, xy) that takes a circle to it.
- It draws two worlds and itself in 33 ms on an integrated GPU at 2560 x 1440.
  Keep to about 16 texture reads a pixel.

`TRICK=example PAIRS=eclipse-koi,vault-medusa node tools/trick-film.mjs` films it.
`OMEN=1` lets the set pieces play and `CALM=1` asks for reduced motion.

# Garden: the title lies on the lake

A small ParticleGAN 0.20.0 (`models/glint-garden`, 106 KB, run in JavaScript,
`src/radio/glint.js`) says how real glints lie along a line on water. The pen's
strokes (`hand.js`) are its guide; it grows six glints at a time (how far on,
how far aside, length, height, light, and sometimes one beside), twice along
each stroke. `calyx-words.js` lays them on the water plane, stretched away from
the eye as letters painted on a road are, lights them by the lake's own wave
slopes, and lets stray glints run on through and past the words. It outputs no
color and never sees a letter.

- Data: 15 photographs of sun and moon glitter. CC0 2, public domain 2,
  CC BY 11 (no share-alike). `lists/glitter.txt`, `lists/glitter-sources.tsv`.
- Prepare and train: `training/growth/glitter.py prepare|train|check|export`.
  108,000 training windows, 27,000 from 3 photographs held out whole.
  4000 steps, 6 minutes.
- Sliced distance to the held-out photographs: grown 0.125, the training
  photographs' own chains 0.432, evenly spaced dashes 0.742.
- A small letter is about 33 to 48 lines of 1080 high, the whole at most 40 % of
  the picture wide and 16 % high; a longer name goes to the strip. The writing lies on the water as
  flat as that width allows (a letter keeps .62 to .82 of its height), and the
  ripples round it are calmed so that drop rings do not wash it out.
- While there is writing the eye draws back a fifth and dips a little, and the
  lily leaves and white lilies in the way drift aside; both go back afterwards. The
  birds steer round the writing's box in the picture. The sky set piece waits
  until the title has left.

## Faults

The network's share is the uneven clumping, lengths and brightness of the
glints: evenly spaced dashes would look neater and nearly as good. The hand's
small e has a small eye, which the glints half close. A wingtip may brush the
edge of the box. The still water and the camera move are visible to who looks
for them.

# Koi: the title is threads of the pond's own light

The pen's strokes (`hand.js`) and a net of knots and ties round them are grown
by a small ParticleGAN 0.20.0 (`models/growth-koi`, 90 KB, `src/radio/growth.js`)
which learned how the threads of real caustics wander round their smooth course.
It gives paths and widths only. `pond-words.js` draws them into one picture of
light which takes the place of the pond's net near the writing: the pond colors
it, the swell and the rings move it, and the little fish go past it.

- Data: R-CAUSTIC, real photographs of caustics on a pool bed less the same bed
  without them, CC BY 4.0, https://zenodo.org/records/10728861. The 40 pictures
  of `koi.txt`, 6 held out whole.
- `py20 caustic_trace.py PHOTOS koi.txt cords.npz`: 5,864 threads, 98,887 points,
  9,039 forks. `train.py train cords.npz WORK 5000`, two threads, 20 minutes on a loaded machine. Sliced
  distance to the held-out threads 1.46 to 1.63 from step 500 to 5000: it did not keep improving.
- Code, not the network, decides: where the knots lie and which are tied, how
  bright each thread is, the colors, the water's movement. Forks are not used.

## Faults

The knots and ties are a lattice made by a rule: to a close look the net round
the words is more even than the pond's own. Round the words the pond's net is
put out and the water lies darker, in a soft oval: that is what lets small
letters be read in the bright half of the pond, and it can be seen. One thread
runs in to the first letter and one on from the last. In the letter strokes the
network is told to wander little (.2), so from a sofa it can hardly be told from
a smooth line there; it shows in the threads between.

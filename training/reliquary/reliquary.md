# Reliquary: the title's grains fly as midges do

Cause in the scene: the gods are made of grains; grains sift down and swarm into the name.

## Data

M. Sinhuber, K. van der Vaart, N. Ouellette et al., "Trajectories from laboratory insect
swarms", https://doi.org/10.6084/m9.figshare.7336193, CC0. Five swarms, 100 samples a
second, in `data/reliquary/raw`. Ob5 is held out whole.

## The network

`swarm.py`: ParticleGAN 0.20.0 (unified_v22), p(acceleration over the next .1 s | offset
from the swarm's middle, velocity), MLP 14-32-32-3, 1024 particles of 8, 6000 steps of 256
(5 minutes on 6 threads). Neighbours are left out: a grain cannot cheaply know them on the
card. 39 KB, stepped on the card ten times a second (`reliquary-swarm.js`).

    ./py20 swarm.py prepare data/reliquary/raw runs/reliquary
    ./train-cpu -u swarm.py train runs/reliquary 6000
    ./py20 swarm.py export runs/reliquary reliquary-swarm OUT     # needs torch, not py20

## Numbers

Flying by itself for 30 s: spread of offset 1.02 (data 1), speed .92 (data 1), stable.
Velocity remembered after .1, .3, .5, 1, 2 s: .83 .54 .32 -.03 -.20; held-out swarm
.79 .32 .04 -.19 -.08. So it turns back more slowly than real midges.

## Faults: not good

- Held, it is still a rounded font dusted in grains. The network only moves each grain a few
  pixels about its place, and noise would look much the same from a sofa.
- The letter shapes are the font's. To be good, the shape itself must come from data (the
  matter painter, on grains or on carved stone), not only the motion.

# agate: the title as veins of the marbling

The pen's line (`src/transport/cast/hand.js`) says where the stylus goes. A
second ParticleGAN (0.20.0, `unified_v22`, 1024 particles, an MLP of 128 wide)
says how the vein along it strays, swells and thins, and how wide the bands
beside it lie.

The bath does the rest with its own operations, worked out once for each title
(`src/radio/agate-growth.js`): a chain of drops of dark ink under every word,
which push the sheet's bands aside exactly as a drop does (the network's band
widths size them), a fine comb, and a needle drawn through above and below each
row. Each letter is a drop drawn out by the stylus: the swan's red, gold and
cream, one inside the other. The rings in the dark ink run at set distances from
the words. The bath's own shader draws it all (`src/radio/agate-words.js`).

## Data
Eight CC0 scans of stirred vein papers, `agate-sources.tsv`, boxes in
`agate-veins.txt`. `agate_veins.py` follows their ridges: 6426 veins, 309,000
steps; two whole papers held out (2334 veins).

    agate_veins.py data/agate/veins agate-veins.txt veins.npz traced.jpg
    agate_gan.py veins.npz run 12000          # 16 minutes on two threads
    agate_gan.py veins.npz run export growth-agate

## Numbers
Sliced distance of held-out windows, with their pasts: grown 0.072, real
against real 0.051, the dull answer (the last widths carried on) 0.139. Spread
0.88 of real. The scene without a title is the same picture, pixel for pixel.

## Faults
- The network's part is modest to the eye: the swelling of the strokes and the
  size of the dark drops. The words are read and belong because of the drop and
  comb work, which is geometry and not learned.
- The hand writes some letters badly: `x`, `r` and the dot of `i` most.
- The rings in the dark ink follow the distance to the letters, which is what
  drops dropped there would do to them, but is not worked out drop by drop.
- The dark ink lies over the near quarter of the tray while the title is there;
  the animal above is moved up and pressed closer together to keep it whole.
- Before it starts, 0.2 to 0.7 s of work, 8 ms a frame (the title waits for
  it). Single steps reach about 65 ms on the machine used, so a frame or two may
  be dropped. Not timed on the TV.

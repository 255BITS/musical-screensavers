// The inks. An animal is drawn with one of the sets, from the rim to the middle.
// The last set has something of all the others.
export const sets = [
  [0x12070f, 0xd3922c, 0x8c1417, 0xe6cd9c, 0xb1431c],
  [0x061020, 0xd8a64a, 0x0d7f78, 0xe6dcba, 0x1f3f9a],
  [0x14060c, 0xdaa038, 0x780f2a, 0xe8d0a2, 0xb26222],
  [0x0a1020, 0xcf9638, 0x2f8a7a, 0x274a9c, 0xe4d3a4],
  [0x0e0a18, 0xdca034, 0x0f7f7b, 0xe8d2a2, 0x9c1a1b],
];
// Deep grounds, and the sets that stand out from each. The last colour is the bath.
export const grounds = [
  { inks: [0x12265c, 0x1f6673, 0x0b1638, 0x7fa6a8], bath: 0x070f2a, under: [0, 2, 3, 4] },
  { inks: [0x5a1233, 0x86304a, 0x260920, 0xc98a72], bath: 0x1a0718, under: [1, 3, 4] },
  { inks: [0x0c3a38, 0x2c6f55, 0x07201f, 0xa9b27a], bath: 0x051a1a, under: [0, 2, 3, 4] },
  { inks: [0x33195e, 0x5b3f8c, 0x150b30, 0xb98fb0], bath: 0x0f0824, under: [0, 1, 3, 4] },
];

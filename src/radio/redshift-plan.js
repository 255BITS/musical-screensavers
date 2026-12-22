// Measures that all parts of the film agree on: from one picture to the next, the ground
// in a picture, the road, the rows of the house, and the order of the films.
export const pitch = 6.9;
export const ground = -1.72;
export const road = -3.35;
export const inside = -0.72;
export const lane = 4;
export const rows = 5;
// 0 silent, 1 west, 2 deep, 3 north, 4 storm, 5 town. He starts in the first, dives back
// into the second, and the last is the one they show in the house. On his way there he
// has to pass the hat of the west and the scarf of the north.
export const orders = [
  [0, 5, 1, 4, 3, 2],
  [0, 4, 1, 2, 5, 3],
  [0, 4, 3, 1, 5, 2],
];
// Along the strip the scenery comes around after this much running.
export const lap = 14 / 0.9;

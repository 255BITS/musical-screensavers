const { cos, exp, sin, PI } = Math;

// How many feathers go round, and by how much one ring is larger than the
// ring within it. `eye` is where the next tunnel begins, and how wide it is.
export const beasts = {
  peacock: { kind: 0, around: 16, step: 0.36, eye: [0, 0, 0.03] },
  lion: { kind: 1, around: 15, step: 0.46, eye: [0.1956, 0.1296, 0.0186] },
  owl: { kind: 2, around: 22, step: 0.24, eye: [1.2, 0, 0.12] },
};
// The heart of one feather in the second ring from the rim.
{
  const { around, step } = beasts.peacock,
    a = (2 * PI) / around,
    r = exp(step * -1.58);
  beasts.peacock.eye = [r * cos(a), r * sin(a), 0.026];
}

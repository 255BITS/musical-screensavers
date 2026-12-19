import { random } from '../src/random.js';

// Keep the complete arrangement as the unit of resampling. Notes in the
// same chord, repeated beats, and gaps in the same meter trace travel together.
export function pairedChange(before, after, seed = 11607, samples = 3000) {
  if (!Number.isSafeInteger(samples) || samples < 1) throw Error('Use a positive number of samples');
  if (
    before.length < 2 ||
    before.length !== after.length ||
    !before.every((row, i) => {
      const other = after[i];
      return (
        row.id === other.id &&
        row.notes === other.notes &&
        [row, other].every(
          ({ notes, hit, extra }) =>
            [notes, hit, extra].every(Number.isInteger) && notes > 0 && hit >= 0 && hit <= notes && extra >= 0
        )
      );
    })
  )
    throw Error('Use aligned arrangements with identical reference notes');
  const n = before.length,
    rng = random(seed);
  const change = (resample) => {
    let total = 0,
      a = 0,
      b = 0,
      x = 0,
      y = 0;
    for (let j = 0; j < n; j++) {
      const k = resample ? Math.floor(n * rng()) : j;
      total += before[k].notes;
      a += before[k].hit;
      b += after[k].hit;
      x += before[k].extra;
      y += after[k].extra;
    }
    return (2 * b) / (total + b + y) - (2 * a) / (total + a + x);
  };
  const values = Array.from({ length: samples }, () => change(true)).sort((a, b) => a - b);
  return [change(false), values[Math.floor(samples * 0.025)], values[Math.floor(samples * 0.975)]];
}

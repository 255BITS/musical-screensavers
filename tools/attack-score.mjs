import { random } from '../src/random.js';

// A pair uses the same arrangements, arrival clocks and styles. Notes in a
// chord, repeated beats and gaps in the same trace travel together.
export function pairedChange(before, after, seed = 11607, samples = 3000) {
  return interval([{ before, after }], seed, samples);
}

// Crossed bootstrap. Resample entire seed pairs and whole arrangements,
// using *one* draw of the songs across all the resampled pairs. Average
// the per-seed differences in F1, giving each training run equal weight.
export function replicatedChange(pairs, seed = 11607, samples = 3000) {
  const seeds = pairs.map((p) => p.seed);
  if (seeds.length < 2 || seeds.some((s) => !Number.isSafeInteger(s)) || new Set(seeds).size !== seeds.length)
    throw Error('Use at least two distinct paired training seeds');
  return interval(pairs, seed, samples);
}

function interval(pairs, seed, samples) {
  if (!Number.isSafeInteger(samples) || samples < 1) throw Error('Use a positive number of samples');
  const reference = pairs[0].before;
  const n = reference.length;
  const aligned = (rows) =>
    rows.length === n &&
    rows.every(
      ({ id, notes, hit, extra }, i) =>
        id === reference[i].id &&
        notes === reference[i].notes &&
        [notes, hit, extra].every(Number.isInteger) &&
        notes > 0 &&
        hit >= 0 &&
        hit <= notes &&
        extra >= 0
    );
  if (
    n < 2 ||
    new Set(reference.map((r) => r.id)).size !== n ||
    !pairs.every(({ before, after }) => aligned(before) && aligned(after))
  )
    throw Error('Use aligned arrangements with identical reference notes');
  const rng = random(seed);
  const songs = new Uint32Array(n);
  const change = (resample) => {
    for (let i = 0; i < n; i++) songs[i] = resample ? Math.floor(n * rng()) : i;
    let sum = 0;
    for (let j = 0; j < pairs.length; j++) {
      const { before, after } = pairs[resample && pairs.length > 1 ? Math.floor(pairs.length * rng()) : j];
      let total = 0,
        a = 0,
        b = 0,
        x = 0,
        y = 0;
      for (const k of songs) {
        total += before[k].notes;
        a += before[k].hit;
        b += after[k].hit;
        x += before[k].extra;
        y += after[k].extra;
      }
      sum += (2 * b) / (total + b + y) - (2 * a) / (total + a + x);
    }
    return sum / pairs.length;
  };
  const values = Array.from({ length: samples }, () => change(true)).sort((a, b) => a - b);
  return [change(false), values[Math.floor(samples * 0.025)], values[Math.floor(samples * 0.975)]];
}

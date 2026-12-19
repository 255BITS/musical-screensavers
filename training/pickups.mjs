// Match the three directions in ringType. Each packet holds nine
// four-byte samples for each of the three trained strings.
export const pickups = (j) => [4 * j, 36 + 4 * (8 - j), 72 + 8 * Math.abs(j - 4)];

// Low nibble identifies the first pickup. A zero high nibble means
// the previous reading at the same place. Otherwise play a neighbour
// from this very packet, encoded with a one-based pickup index.
export function writePair(pairs, j, current, last, across) {
  let neighbour = j;
  if (across && across() < 0.5) {
    neighbour += j === 0 || (j !== 8 && across() < 0.5) ? 1 : -1;
  }
  const next = j === neighbour ? last : current;
  pairs.push(j + (j === neighbour ? 0 : 16 * (neighbour + 1)));
  for (const k of pickups(j)) pairs.push(...current.subarray(k, k + 4));
  for (const k of pickups(neighbour)) pairs.push(...next.subarray(k, k + 4));
}

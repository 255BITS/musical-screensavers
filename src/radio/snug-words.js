// The hand's strokes made low enough for a small place: the small letters keep
// their height, what stands above or hangs below them is drawn in a little, and
// the second row comes up to the first. The pen leaves four x heights between
// its rows; the middle of the writing stays where it was.
export const APART = 2.3; // x heights from row to row

export function snug(pen) {
  if (!pen) return pen;
  const data = pen.data.slice(),
    two = pen.rows > 1;
  // Stroke by stroke, so that no stroke is torn between the rows.
  for (let i = 0, j = 4; i < data.length; i = j, j += 4) {
    while (j < data.length && !data[j + 3]) j += 4;
    let y = 0;
    for (let k = i; k < j; k += 4) y += data[k + 1] / 256;
    const row = two && y / ((j - i) / 4) < -1.8 ? 1 : 0,
      from = -4 * row,
      to = two ? -2 + (row ? -APART : APART) / 2 : 0;
    for (let k = i; k < j; k += 4) {
      let up = data[k + 1] / 256 - from;
      if (up > 1) up = 1 + 0.62 * (up - 1);
      else if (up < 0) up *= 0.66;
      data[k + 1] = Math.round((to + up) * 256);
    }
  }
  return { ...pen, data };
}

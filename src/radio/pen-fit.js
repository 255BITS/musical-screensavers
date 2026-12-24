// How large a title in handwriting may stand in a set, on a 1920x1080 picture:
// at most 40 % of it wide and 16 % high, with small letters 32 to 44 pixels high
// (54 for a very short name). One which cannot be both goes to the strip.
const wide = 750,
  high = 170,
  floor = 32,
  // The furthest a long line may be drawn in from side to side.
  narrowest = 0.75;

// The pen's strokes with two rows drawn together as far as their tails and tall
// letters allow (the player sets them four x heights apart), and where the ink
// reaches, in x heights about the first baseline.
export function tighten(pen) {
  const data = pen.data.slice(),
    second = (i) => pen.rows > 1 && data[i + 1] < -1.7 * 256;
  let apart = 4;
  if (pen.rows > 1) {
    const under = [],
      over = [];
    for (let i = 0; i < data.length; i += 4) {
      const bin = Math.floor(data[i] / 256 / 0.5);
      if (second(i)) over[bin] = Math.max(over[bin] ?? -9, data[i + 1] / 256 + 4);
      else under[bin] = Math.min(under[bin] ?? 9, data[i + 1] / 256);
    }
    let need = 2.5;
    under.forEach((y, k) => {
      for (const j of [k - 1, k, k + 1]) if (over[j] !== undefined) need = Math.max(need, over[j] - y + 0.15);
    });
    apart = Math.min(4, need);
  }
  let left = Infinity,
    right = -Infinity,
    low = Infinity,
    top = -Infinity;
  for (let i = 0; i < data.length; i += 4) {
    if (second(i)) data[i + 1] += Math.round((4 - apart) * 256);
    left = Math.min(left, data[i] / 256);
    right = Math.max(right, data[i] / 256);
    low = Math.min(low, data[i + 1] / 256);
    top = Math.max(top, data[i + 1] / 256);
  }
  return { data, rows: pen.rows, apart, left, right, low, top };
}

// Pixels for one x height, across and up, or null when the words cannot be had.
export function size({ left, right, low, top }) {
  const w = Math.max(1, right - left),
    // A nib's width above and below.
    h = top - low + 0.25;
  if (high / h < floor || wide / w < floor * narrowest) return null;
  const up = Math.max(floor, Math.min(w < 7 ? 48 : 37, wide / w, high / h));
  return { across: Math.min(up, wide / w), up };
}

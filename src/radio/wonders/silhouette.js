import { random } from '../../random.js';

export const ROWS = 180;
const PIXEL = 2 / ROWS;
const COLS = 300;
const PAD = 8;

// Read a solid silhouette out of a point generator. The points are laid on a
// grid and grown until they touch, in a few short steps. Every row of the outline is then a list of
// spans, in units where the figure stands two units tall on y = -1.
export function* drawSilhouette(net, points = 7000) {
  const rng = random(0x51a1),
    code = new Float32Array(2),
    dots = new Float32Array(2 * points);
  let low = Infinity,
    high = -Infinity;
  for (let i = 0; i < points; i++) {
    const row = i % net.count,
      stray = i < net.count ? 0 : 0.12;
    for (let k = 0; k < 2; k++) code[k] = net.prior[2 * row + k] + stray * (rng() - 0.5);
    net.run(code, 0, dots, 2 * i);
    low = Math.min(low, dots[2 * i + 1]);
    high = Math.max(high, dots[2 * i + 1]);
    if (i % 1200 === 1199) yield;
  }
  const scale = 2 / (high - low);
  const width = COLS + 2 * PAD,
    height = ROWS + 2 * PAD;
  let ink = new Float32Array(width * height),
    spare = ink.slice();
  for (let i = 0; i < points; i++) {
    const x = (dots[2 * i] * scale) / PIXEL + width / 2 - 0.5,
      y = ((dots[2 * i + 1] - low) * scale) / PIXEL + PAD - 0.5;
    const a = Math.floor(x),
      b = Math.floor(y);
    if (a < 3 || a > width - 4) continue;
    const u = x - a,
      v = y - b,
      k = b * width + a;
    ink[k] += (1 - u) * (1 - v);
    ink[k + 1] += u * (1 - v);
    ink[k + width] += (1 - u) * v;
    ink[k + width + 1] += u * v;
  }
  const blur = (step) => {
    for (let k = 2 * width; k < ink.length - 2 * width; k++)
      spare[k] =
        0.36 * ink[k] +
        0.24 * (ink[k - step] + ink[k + step]) +
        0.08 * (ink[k - 2 * step] + ink[k + 2 * step]);
    [ink, spare] = [spare, ink];
  };
  for (let i = 0; i < 2; i++) {
    blur(1);
    blur(width);
    yield;
  }
  let sum = 0,
    count = 0;
  for (const v of ink)
    if (v > 0.05) {
      sum += Math.sqrt(v);
      count++;
    }
  const level = 0.45 * (sum / count) ** 2;
  // A few points always lie between two limbs, and a few spots stay bare. Keep
  // the one large body, and only those holes that belong to the drawing.
  const tags = new Uint16Array(ink.length);
  const regions = [];
  for (let k = width + 1; k < ink.length - width - 1; k++) {
    if (tags[k]) continue;
    const solid = ink[k] > level,
      region = [k],
      tag = regions.length + 1;
    tags[k] = tag;
    for (let j = 0; j < region.length; j++)
      for (const next of [region[j] - 1, region[j] + 1, region[j] - width, region[j] + width])
        if (next >= 0 && next < ink.length && !tags[next] && ink[next] > level === solid) {
          tags[next] = tag;
          region.push(next);
        }
    regions.push([solid, region]);
  }
  const main = Math.max(...regions.map(([solid, region]) => solid * region.length));
  const filled = regions.map(([solid, region]) => {
    if (solid) return region.length === main;
    let dusting = 0;
    for (const k of region) dusting += ink[k] / region.length;
    return region.length < 90 || (dusting > 0.16 * level && region.length < ink.length / 3);
  });
  regions.forEach(([solid, region], i) => {
    // A speck inside a filled hole stays with it.
    const keep = solid ? filled[i] || filled[tags[region[0] - 1] - 1] : filled[i];
    if (keep !== solid) for (const k of region) ink[k] = keep ? level * 1.3 : 0;
  });
  yield;
  const spans = [];
  for (let r = 0; r < ROWS; r++) {
    const row = [],
      at = (r + PAD) * width;
    for (let i = 1; i < width; i++) {
      const p = ink[at + i - 1] - level,
        q = ink[at + i] - level;
      if (p > 0 === q > 0) continue;
      row.push((i - 1 + p / (p - q) + 0.5 - width / 2) * PIXEL);
    }
    spans.push(row);
  }
  // Stray points made the frame too tall. Let the body itself fill it.
  const first = spans.findIndex((row) => row.length),
    tall = spans.findLastIndex((row) => row.length) - first + 1;
  return spans.map((_, r) => spans[first + Math.floor((r * tall) / ROWS)].map((x) => (x * ROWS) / tall));
}

export function silhouette(net) {
  const pen = drawSilhouette(net);
  for (;;) {
    const { done, value } = pen.next();
    if (done) return value;
  }
}

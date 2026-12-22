import * as T from 'three';
import { clamp, mix, random, smooth } from '../random.js';

// Outline of somebody asleep on his back, from the crown of the head to the
// toes, in the measure of the far range. One knee is up.
const outline = [
  [-1.5, 0],
  [0, 4.5],
  [1.8, 11],
  [5, 15.8],
  [9, 18.4],
  [12.4, 19.2],
  [13.6, 18.9],
  [14.8, 17.7],
  [16.4, 20],
  [18, 23.4],
  [18.8, 23.6],
  [19.6, 22],
  [20, 19.5],
  [20.9, 19.5],
  [21.9, 20.9],
  [22.7, 19.7],
  [23.6, 20.7],
  [24.9, 18.9],
  [26.8, 20.4],
  [28.4, 19],
  [29.8, 15.2],
  [31.6, 11.6],
  [34, 10.8],
  [37, 13.6],
  [42, 17],
  [48, 18.2],
  [54, 17.4],
  [58, 18.6],
  [62, 20],
  [66, 19.6],
  [70, 16.8],
  [76, 14],
  [83, 15],
  [90, 21],
  [95, 26],
  [98, 26.2],
  [102, 21],
  [107, 11],
  [111, 6.4],
  [113, 8.6],
  [116, 14.4],
  [118, 14.6],
  [119.6, 9],
  [122, 0],
];
export const mouth = 22.7,
  eye = 15.7,
  neck = 32;

function curve(x) {
  let i = 1;
  while (i < outline.length - 2 && outline[i][0] < x) i++;
  const [x0, a] = outline[i - 1],
    [x1, b] = outline[i];
  if (x <= outline[0][0] || x >= outline.at(-1)[0]) return 0;
  // Slopes that never overshoot: a chin stays a chin.
  const slope = (k) => {
    const p = outline[Math.max(0, k - 1)],
      q = outline[k],
      r = outline[Math.min(outline.length - 1, k + 1)];
    const s = (q[1] - p[1]) / (q[0] - p[0] || 1),
      t = (r[1] - q[1]) / (r[0] - q[0] || 1);
    return s * t <= 0 ? 0 : (2 * s * t) / (s + t);
  };
  const h = x1 - x0,
    u = clamp((x - x0) / h);
  return (
    a * (1 + 2 * u) * (1 - u) ** 2 +
    b * u * u * (3 - 2 * u) +
    h * slope(i - 1) * u * (1 - u) ** 2 -
    h * slope(i) * u * u * (1 - u)
  );
}

export const steps = 600,
  spacing = 0.4;
export const before = 78;

// The far range. Its peaks are how loud the last minute was, the present at
// the head end. When the sleeper wakes, they settle into his outline.
export class Range {
  constructor(seed, low) {
    const rng = random(seed ^ 0x51ee9);
    this.low = low;
    this.shape = Float32Array.from({ length: steps }, (_, i) => curve(i * spacing - before));
    const waves = Array.from({ length: 5 }, (_, k) => [0.055 * 1.9 ** k, 6.28 * rng(), 0.55 ** k]);
    this.rock = Float32Array.from({ length: steps }, (_, i) => {
      const x = i * spacing;
      return waves.reduce((sum, [f, p, a]) => sum + a * (1 - 2 * Math.abs(Math.sin(f * x + p))), 0.9);
    });
    this.loud = new Float32Array(130).map((_, i) => 0.35 + 0.3 * Math.sin(i * 0.7 + waves[0][1]) ** 2);
    this.clock = 0;
    this.sum = 0;
    this.heights = new Float32Array(steps);
    this.map = new T.DataTexture(this.heights, steps, 1, T.RedFormat, T.FloatType);
  }
  step(dt, level) {
    // Two readings a second.
    this.clock += 2 * dt;
    this.sum += (level - this.sum) * -Math.expm1(-3 * dt);
    if (this.clock >= 1) {
      this.clock -= 1;
      this.loud.copyWithin(1, 0, this.loud.length - 1);
      this.loud[1] = this.sum;
    }
    this.loud[0] = this.sum;
  }
  read(shown, breath, sung) {
    for (let i = 0; i < steps; i++) {
      const x = i * spacing - before;
      const at = Math.max(0, i * 0.2 - this.clock),
        k = Math.floor(at);
      const past = mix(this.loud[k], this.loud[k + 1], at - k);
      const hills = 2.05 * this.low * (2.2 + 11 * past ** 1.6 + (2.4 + 3 * past) * this.rock[i]);
      let man = this.shape[i];
      man += 1.7 * breath * smooth(35, 46, x) * smooth(76, 62, x);
      // The jaw drops and the lips part.
      const jaw = smooth(22.2, 23.2, x) * smooth(32, 27, x);
      man -= sung * (1.3 * jaw + 3 * Math.exp(-(((x - mouth) / 0.8) ** 2)));
      // The rest of the range goes flat, so that he lies alone.
      if (x < 0 || x > 120) man += 0.16 * hills;
      const lag = clamp(1.6 * shown - 0.6 * Math.min(1, Math.abs(x - 18) * 0.01));
      this.heights[i] = Math.max(0, mix(hills, man, lag * lag * (3 - 2 * lag)));
    }
    this.map.needsUpdate = true;
  }
}

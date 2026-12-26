// Stable stars. Outlying dust lags behind the core on a swell.
import { TAU } from '../random.js';

const { abs, cos, floor, log, min, sin } = Math;
const frac = (x) => x - floor(x);

export function stardust({ stroke: touch, c, musicalTime: t, w, h, m, b, d, rect, spot, colors, design, meter }) {
  const radius = min(0.79 * w, 1.31 * h),
    arms = design[2] > 0.35 ? 4 : 3,
    swell = meter.drive * meter.activity;
  c.save();
  c.rotate(0.12 * design[4] + 0.054 * sin(0.12 * t));
  c.globalCompositeOperation = 'lighter';
  spot(0, 0, 0.56 * radius, colors[2] + '5e');
  for (let i = 0; i < 6000; i++) {
    const j = i & 511,
      f = frac(i * 0.47873) ** 1.4,
      arm = (i % arms) / arms,
      pull = swell * f * f,
      r = radius * f * (1 - 0.05 * touch.part(0, f, arm) + 0.22 * pull),
      haze = i % 5 === 0,
      angle =
        TAU * arm + 3.05 * log(f + 0.133) + 0.06 * t - pull +
        0.09 * touch.part(1, f, arm) + (haze ? 2.3 : 0.35) * (frac(i * 0.7549) - 0.5),
      size = 1.45 + 1.35 * abs(b[j][0]) + 1.28 * m[i % 12],
      x = r * cos(angle) + 17 * b[j][2],
      y = 0.51 * r * sin(angle) + (haze ? 45 : 13) * d[j][1],
      hue = f < 0.17 ? '#ffb376' : colors[(j + floor(5 * f)) % 3];
    rect(x, y, size, size, hue + (haze ? '5a' : 'c8'));
    if (!(i % 43)) spot(x, y, 13 * size, hue + '32');
  }
  spot(0, 0, 0.163 * radius, '#fff4d8ed');
  c.restore();
}

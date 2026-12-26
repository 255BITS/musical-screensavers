import { clamp, mix, random, smooth } from '../random.js';
import { grow } from './mycelium-grow.js';
import { Veins } from './mycelium-veins.js';

const { abs, ceil, cos, exp, floor, log, PI, sin } = Math;
const long = 1.44;
const looks = [
  ['#8dff1a', '#8a55ff', '#ff5a20'],
  ['#ff6a1c', '#a04aff', '#b8ff30'],
  ['#8c4aff', '#ff2a6a', '#9cff2a'],
];

// The same veins from the same network, as lines on black stone seen from above, for
// screens without accelerated WebGL.
export function mycelium({ c, clock, musicalTime = clock, w, h, design: v, a, rect, spot, cache, lightBands, punch }) {
  if (!cache.veins) {
    const rng = random(floor(1e6 * abs(v[4] + 3 * v[9] + 7 * v[6]))),
      net = new Veins(),
      kin = floor(3 * rng());
    const folds = 5 + floor(3 * rng()),
      wide = PI / folds;
    const work = grow({ long, wide, rng, trunks: 3, gap: 0.07, vein: (width, r) => net.vein(kin, width, r) });
    let step;
    do step = work.next();
    while (!step.done);
    // Every eighth point along the middle of each ribbon.
    const { corners, faces } = step.value,
      veins = [];
    for (let i = 0, n = 0, last = -1, line; i < faces.length; i += 6) {
      if (faces[i] !== last) {
        n = 0;
        veins.push((line = { points: [], size: corners[8 * faces[i] + 5], kin: corners[8 * faces[i] + 7] }));
      }
      last = faces[i + 2];
      const end = faces[i + 6] !== last,
        k = 8 * faces[end ? i + 2 : i];
      if (n++ % 8 === 0 || end) line.points.push([corners[k], corners[k + 1], corners[k] + corners[k + 6]]);
    }
    Object.assign(cache, { veins, folds, wide, inks: looks[floor(3 * rng())], turn: rng() });
  }
  const { veins, folds, wide, inks, turn } = cache;
  // Grow, hold, wither, and begin again.
  const age = clock % 64,
    travel = mix(clock, musicalTime, 0.7),
    away = 0.045 * travel,
    reach = mix(5.36, 7.2, smooth(0, 18, age)),
    rot = mix(2.6, 7.6, smooth(46, 63, age));
  rect(-1.3 * w, -1.3 * h, 2.6 * w, 2.6 * h, '#050409');
  spot(0, 0, 0.9 * h, inks[1] + '1c');
  c.rotate(turn + 0.05 * travel);
  // Joints of the old floor.
  c.lineWidth = 3;
  c.strokeStyle = '#15131f';
  c.beginPath();
  for (let i = 0; i < 2 * folds; i++) {
    c.moveTo(20 * cos(i * wide), 20 * sin(i * wide));
    c.lineTo(1400 * cos(i * wide), 1400 * sin(i * wide));
  }
  for (let r = 40 * exp((-away % (long / 3)) + long / 3); r < 1400; r *= exp(long / 3)) {
    c.moveTo(r, 0);
    c.arc(0, 0, r, 0, 2 * PI);
  }
  c.stroke();
  const first = floor((3 + away) / long),
    last = ceil((log(1.3 * Math.hypot(w, h)) + away) / long);
  for (const { points, size, kin } of veins) {
    const fat = size > 0.004;
    for (let n = first; n < last; n++) {
      const from = points[0][2] + n * long - away;
      if (from > reach || from < rot - long) continue;
      const r = exp(points[0][0] + n * long - away);
      if (r * size < 0.25) continue;
      c.beginPath();
      for (let j = 0; j < 2 * folds; j++)
        for (let i = 0; i < points.length; i++) {
          const [x, y, late] = points[i],
            u = n * long - away;
          if (late + u > reach || late + u < rot) {
            i = late + u > reach ? points.length : i;
            continue;
          }
          const s = exp(x + u),
            t = 2 * wide * ((j + 1) >> 1) + (j % 2 ? -y : y);
          if (i && points[i - 1][2] + u >= rot) c.lineTo(s * cos(t), s * sin(t));
          else c.moveTo(s * cos(t), s * sin(t));
        }
      const beat = 0.5 + 0.5 * cos(6.283 * ((points[0][0] / long) * 2 + 0.37 * kin - 0.21 * clock));
      c.strokeStyle = fat ? inks[0] : kin % 3 ? inks[1] : inks[2];
      c.lineWidth = clamp(2.6 * size * r, 1, 26);
      if (fat) {
        c.globalAlpha = 0.18;
        c.lineWidth *= 2.4;
        c.stroke();
        c.lineWidth /= 2.4;
      }
      c.globalAlpha = clamp(
        (fat ? 0.62 : 0.4) + 0.35 * beat * (0.5 + lightBands[kin % 12]) + 0.12 * punch[0],
      );
      c.stroke();
      if (fat && points.at(-1)[2] + n * long - away > reach) {
        const u = n * long - away;
        const end = points.findIndex((p) => p[2] + u > reach);
        if (end < 1) continue;
        const [x, y, start] = points[end - 1], [x1, y1, finish] = points[end];
        const f = clamp((reach - u - start) / (finish - start));
        const radius = exp(mix(x, x1, f) + u);
        c.globalAlpha = 0.88;
        for (let j = 0; j < 2 * folds; j++) {
          const t = 2 * wide * ((j + 1) >> 1) + (j % 2 ? -1 : 1) * mix(y, y1, f);
          spot(radius * cos(t), radius * sin(t), 4 + c.lineWidth, '#fff4b8');
        }
      }
    }
  }
  c.globalAlpha = 1;
  // Spores.
  const loose = 0.25 + smooth(46, 52, age) * (1 - smooth(60, 64, age));
  for (let i = 0; i < 90; i++) {
    const q = (i * 0.618 + 0.02 * clock * (1 + a[i][0] * 0.3)) % 1,
      t = i * 2.4 + 0.3 * sin(clock * 0.1 + i);
    c.globalAlpha = clamp(loose * sin(PI * abs(q)));
    spot(900 * q * cos(t), 900 * q * sin(t), 7 + 5 * a[i][1], inks[0]);
  }
  c.globalAlpha = 1;
}

import { TAU, mix, random, smooth } from '../random.js';
import { spot as place, Tale } from './dahlia-tale.js';

const { sin, cos, max, min, abs, floor, sqrt, PI } = Math;
const coat = ['#0a1420', '#0d2430', '#0b2f3a', '#1a1636'];
const wrap = (a) => a - TAU * Math.round(a / TAU);

// The black dahlia whose petals have eyes, and the bird it belongs to, in flat color.
export function bloom({ c, clock, w, h, design, punch, cache, oval, spot, line, gradient, a, b }) {
  const colors = ['#7d1020', '#33103f', '#8a4a22'];
  if (!cache.tale) {
    cache.tale = new Tale(random(floor(1e6 * abs(design[4] + 3 * design[9]))), design, false);
    cache.from = clock;
    cache.steps = cache.bed = 0;
    cache.waited = 9;
  }
  const { tale } = cache,
    goal = (clock - cache.from) * 30;
  if (goal > cache.steps + 6) cache.steps = floor(goal) - 6;
  while (cache.steps < goal) {
    const hit = max(0, punch[0] - cache.bed);
    cache.bed += 0.11 * (punch[0] - cache.bed);
    cache.waited += 1 / 30;
    const beat = hit > 0.12 && cache.waited > 0.36;
    if (beat) cache.waited = 0;
    cache.steps++;
    tale.step(1 / 30, { hit, beat });
  }
  const { eyes, fan, rise, t } = tale,
    k = h / 3.5;
  // Night over the wall of a ruined abbey, long grass and a path.
  c.fillStyle = gradient(0, -h, 0, 0.6 * h, '#05060d', '#141a30', '#2c3a5c');
  c.fillRect(-1.2 * w, -1.2 * h, 2.4 * w, 2.4 * h);
  spot(0.5 * w * tale.hand, -0.72 * h, 3 * k, '#8fa9d850');
  oval(0.5 * w * tale.hand, -0.72 * h, 0.62 * k, 0.62 * k, '#c3cfe6');
  for (let i = -1; i < 8; i++) {
    const x = ((((i * 2.4 - tale.travel * 0.5) % 19.2) + 19.2) % 19.2) - 9.6,
      top = -1.5 - 0.5 * a[(i + 8) % 60][1];
    c.fillStyle = '#10131d';
    c.beginPath();
    // The arch is cut out of the bay.
    c.rect(x * k, top * k, 2.44 * k, 4.2 * k);
    c.moveTo((x + 0.72) * k, 1.1 * k);
    c.lineTo((x + 0.72) * k, -0.1 * k);
    c.quadraticCurveTo((x + 0.76) * k, -0.75 * k, (x + 1.2) * k, -1.1 * k);
    c.quadraticCurveTo((x + 1.64) * k, -0.75 * k, (x + 1.68) * k, -0.1 * k);
    c.lineTo((x + 1.68) * k, 1.1 * k);
    c.closePath();
    c.fill('evenodd');
  }
  c.fillStyle = '#0b1512';
  c.fillRect(-1.2 * w, 1.9 * k, 2.4 * w, 3 * k);
  c.fillStyle = '#2a2f3e';
  c.fillRect(-1.2 * w, 2.55 * k, 2.4 * w, 0.62 * k);
  c.save();
  c.scale(k, k);
  oval(tale.leave, 2.95, 1.8 * tale.size, 0.16, '#00000070');

  const petal = (x, y, turn, long, wide, tone, edge, eye = 0) => {
    if (long < 0.01) return;
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(long * 0.4, -wide, long * 0.75, -wide, long, 0);
    c.bezierCurveTo(long * 0.75, wide, long * 0.4, wide, 0, 0);
    c.fillStyle = tone;
    c.fill();
    c.strokeStyle = edge;
    c.lineWidth = 0.022;
    c.stroke();
    if (eye > 0.02) {
      const r = wide * 0.62 * eye;
      oval(long * 0.66, 0, 1.25 * r, r, '#4a2a14');
      oval(long * 0.62, 0, 0.85 * r, 0.68 * r, '#0f6f86');
      oval(long * 0.6, 0, 0.55 * r, 0.48 * r, '#030208');
      // Then it looks at us.
      if (tale.watch > 0.05) {
        oval(long * 0.6, 0, 0.36 * r * tale.watch, 0.36 * r, '#d2541a');
        oval(long * 0.6, 0, 0.34 * r * tale.watch, 0.07 * r, '#030208');
      }
    }
    c.restore();
  };
  const flower = (x0, y0, size, n, open, seen, turned) => {
    for (let i = n - 1; i >= 0; i--) {
      const age = ((i + 0.5) / n + 0.036 * tale.grow) % 1,
        j = (i + 60) % 60;
      cache.order ??= [];
      cache.order[i] = [age, i, j];
    }
    const list = cache.order.slice(0, n).sort((p, q) => q[0] - p[0]);
    for (const [age, i, j] of list) {
      const q = sqrt(age),
        grown = smooth(0, 0.08, age) * (1 - smooth(0.87, 1, age)),
        side = wrap(i * 2.39996 + turned) * mix(1, 0.62, open),
        run = Math.exp(-((2.6 * q - 3.6 * tale.ring + 0.3) ** 2) * 4),
        r = size * (2 * q * mix(1, 1.18, open) + 0.05 * a[j][1]),
        turn = side - PI / 2,
        eye = smooth(0.12, 0.3, age) * min(1, max(0, 7 * (seen * 1.15 - (0.7 * abs(side)) / PI - 0.22 * (1 - q))));
      petal(
        x0 + r * cos(turn),
        y0 + 0.45 * open * size + r * sin(turn),
        turn + 0.12 * sin(5 * q - t + b[j][0]) * (1 - open) + 0.05 * tale.shake * sin(17 * t + 9 * q + side),
        size * (0.5 + 0.62 * q) * grown * (1 + 0.12 * run),
        size * (0.17 + 0.2 * q) * grown,
        gradientOf(i, q),
        colors[2],
        eye,
      );
    }
  };
  const tints = (cache.tints ??= [0, 1, 2, 3].map((i) =>
    gradient(0, 0, 1, 0, '#050308', i % 3 === 2 ? colors[1] : '#140810', colors[i % 3]),
  ));
  const gradientOf = (i, q) => tints[floor(3.99 * (0.5 + 0.5 * sin(5.4 * q * q + 0.4 * (i % 3))))];

  // Scales along a line, the tail end first.
  const plumage = (points, from) => {
    const n = 30;
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * (points.length - 1.001),
        m = floor(s),
        f = s - m,
        [x, y, r] = points[m].map((v, l) => mix(v, points[m + 1][l], f)),
        way = Math.atan2(points[m + 1][1] - points[m][1], points[m + 1][0] - points[m][0]) + PI;
      const many = max(3, Math.round(r * 9));
      for (let j = 0; j < many; j++) {
        const o = ((j + 0.5 * (i % 2) + 0.25) / many) * 2 - 1;
        petal(
          x - o * r * 0.9 * sin(way),
          y + o * r * 0.9 * cos(way),
          way + 0.25 * o,
          (0.16 + 0.26 * r) * from,
          (0.05 + 0.1 * r) * from,
          coat[(i * 3 + j) % 4],
          '#1f6f7c',
        );
      }
    }
  };
  const head = (x, y, side, size) => {
    c.save();
    c.translate(x, y);
    c.scale(side * size, size);
    for (let i = -4; i <= 4; i++) {
      const q = -PI / 2 - 0.15 + 0.17 * i;
      line(0, -0.15, 0.62 * cos(q), 0.62 * sin(q) - 0.1, colors[2], 0.012);
      petal(0.6 * cos(q), 0.6 * sin(q) - 0.1, q, 0.17, 0.05, '#0e2c3a', '#2f8a94');
    }
    c.beginPath();
    c.moveTo(0.14, -0.1);
    c.quadraticCurveTo(0.42, -0.04, 0.6, 0.16);
    c.quadraticCurveTo(0.36, 0.1, 0.12, 0.12);
    c.fillStyle = '#2a2624';
    c.fill();
    oval(0, 0, 0.24, 0.21, '#12303c');
    oval(0.07, 0, 0.13, 0.1, '#5c1510');
    oval(0.08, -0.01, 0.055, 0.055, '#e07a24');
    oval(0.085, -0.01, 0.028, 0.028, '#050308');
    c.restore();
  };
  const leg = (x0, y0, x1, y1) => {
    const mx = (x0 + x1) / 2 - 0.14,
      my = (y0 + y1) / 2;
    line(x0, y0, mx, my, '#3a3230', 0.09);
    line(mx, my, x1, y1, '#3a3230', 0.06);
    for (const d of [-0.24, 0, 0.26]) line(x1, y1, x1 + d, y1 + 0.07, '#3a3230', 0.045);
  };

  for (let i = 0; i < 5; i++) {
    const x = ((((i * 2.6 - tale.travel * 0.5) % 13) + 13) % 13) - 6.5;
    c.globalAlpha = 0.75;
    flower(x, [-1.4, 0.7, -0.6, 1.1, -1.9][i], 0.36, 60, 0, 0, i);
    c.globalAlpha = 1;
  }
  const profile = smooth(0.45, 0.95, tale.fold),
    look = tale.look[0];
  if (profile < 0.5) {
    c.save();
    if (tale.stalk > 0.02 && tale.stem > 0.02) {
      const top = -tale.up;
      line(0.1, 2.95, 0, mix(2.95, top, tale.stalk), '#1c2a1c', 0.13 * tale.stem);
      for (const side of [-1, 1])
        petal(0.05, 2.7, side > 0 ? -0.5 : PI + 0.5, 1.3 * tale.stalk * tale.stem, 0.3, '#14241a', '#2f4a34');
    }
    c.translate(0, -tale.up);
    c.scale((1 - 1.6 * profile) * tale.size, tale.size);
    flower(
      0,
      0,
      1.18,
      200,
      fan * (1 - 0.9 * smooth(0, 0.8, tale.fold)) + 1.45 * smooth(0, 0.8, tale.fold),
      eyes,
      0.187 * tale.grow,
    );
    const bud = smooth(0.45, 0.1, rise);
    for (let i = 0; i < 90 * bud; i++) {
      const r = 0.05 * sqrt(i);
      petal(r * cos(i * 2.4), r * sin(i * 2.4), i * 2.4, 0.16, 0.06, colors[2], colors[0]);
    }
    if (rise > 0) {
      const y = (v) => mix(0, v, rise),
        x = 0.3 * sin(look) * rise;
      // The legs part out of the stalk, which holds until they stand.
      const part = smooth(0, 0.8, rise);
      for (const s of [-1, 1]) leg(0.3 * s * part + 0.1, 1.7, 0.32 * s * part + 0.1, 2.85);
      plumage(
        [
          [0, y(1.75), 0.4 * rise],
          [0, y(1.2), 0.74 * rise],
          [0, y(0.6), 0.66 * rise],
          [-0.3 * x, y(-0.1), 0.36 * rise],
          [0.3 * x, y(-0.8), 0.22 * rise],
          [x, y(-1.5), 0.18 * rise],
        ],
        min(1, 2 * rise),
      );
      head(x, y(-1.72 + 0.16 * tale.bow), look > 0 ? 1 : -1, rise * mix(0.7, 1, abs(sin(look))));
    }
    c.restore();
  } else {
    c.save();
    c.scale(tale.hand * (2 * profile - 1), 1);
    c.translate(1.2 + abs(tale.leave), 0);
    // The train, the longest feathers below.
    for (let i = 0; i < 64; i++) {
      const q = 1 - i / 64,
        lane = sin(i * 2.4) * 0.34,
        x = -0.7 - 3.4 * q,
        y = 0.75 + 1.75 * smooth(0, 1, q) + lane * (0.35 + 0.65 * q) * (1 - 0.6 * q);
      petal(x, y, PI - 0.42 + 0.4 * q + 0.1 * lane, 0.95, 0.2, tints[i % 4], colors[2], 0.9);
    }
    for (const s of [0, 0.5]) {
      const f = (tale.way * 0.9 + s) % 1,
        stand = f < 0.6,
        z = min(1, tale.speed) * 0.55 * (stand ? 0.5 - f / 0.6 : (f - 0.6) / 0.4 - 0.5);
      leg(0.05, 1.55, z + 0.1, 2.85 - (stand ? 0 : 0.3 * min(1, tale.speed) * sin((PI * (f - 0.6)) / 0.4)));
    }
    const nod = 0.12 * sin(TAU * tale.way * 0.9) * min(1, tale.speed);
    plumage(
      [
        [-1.1, 0.8, 0.2],
        [-0.4, 0.95, 0.66],
        [0.35, 0.85, 0.72],
        [0.78, 0.1, 0.4],
        [0.72, -0.7, 0.22],
        [0.95 + nod, -1.4, 0.18],
      ],
      1,
    );
    for (let i = 0; i < 26; i++) {
      const row = i % 4;
      petal(
        0.5 - 0.055 * i,
        0.55 + 0.17 * row,
        PI - 0.25,
        0.75,
        0.13,
        floor(i / 4) % 2 ? '#12181c' : '#2a221c',
        '#1f6f7c',
      );
    }
    head(0.98 + nod, -1.62 + 0.14 * tale.bow, 1, 1);
    c.restore();
  }
  // The feather it dropped.
  const planted = tale.act === 'grow' ? 1 - smooth(0.6, 2.2, tale.age) : tale.drop;
  if (planted > 0.02)
    petal(
      tale.act === 'grow' ? 0 : -tale.hand * mix(3, place, tale.drop),
      2.9 - 1.2 * sin(PI * tale.drop),
      -PI / 2 + tale.hand * 1.2 * (1 - tale.drop) * cos(6 * tale.drop),
      1.9 * planted,
      0.4,
      tints[0],
      colors[2],
      1,
    );
  c.restore();
}

import { resonators } from './encounters.js';
import { random } from '../random.js';
import { Cat } from './tesla-cat.js';
import { Wire, N } from './tesla-line.js';
import { Play, LENGTH } from './tesla-play.js';
import { giantLines } from './tesla-giant.js';

const unit = 128,
  high = 0.2,
  floor = -2.9;

// The same wire and the same cat, for screens without WebGL2.
export function tesla({
  c,
  clock,
  w,
  h,
  m,
  a,
  colors,
  design,
  mass,
  punch,
  cache,
  gradient,
  rect,
  oval,
  spot,
}) {
  if (!cache.cat) {
    const span = 2.95 + 0.22 * (resonators(design).span - 3);
    const omen = { value: { x: 0, y: -1, z: 0 } };
    const wire = new Wire(span, high),
      cat = new Cat();
    cache.play = new Play({
      wire,
      cat,
      omen,
      rng: random(1 + Math.floor(1e4 * (1 + design[3]))),
      crown: high - 0.33,
    });
    Object.assign(cache, { span, omen, wire, cat, giant: giantLines(span), at: clock, low: 0 });
  }
  const { play, wire, cat, omen, span } = cache;
  let ticks = Math.min(4, Math.floor((clock - cache.at) * 30));
  if (clock - cache.at > 0.3) cache.at = clock - ticks / 30;
  while (ticks-- > 0) {
    cache.at += 1 / 30;
    const age = (cache.at % 64) - 24;
    omen.value.y = age >= 0 && age < 13 ? age : -1;
    omen.value.z = Math.floor((cache.at + 40) / 64);
    const justBeat = punch[0] - cache.low > 0.2;
    cache.low += (punch[0] - cache.low) * 0.12;
    play.step(1 / 30, { justBeat, level: m[2] }, punch);
  }
  const X = (x) => x * unit,
    Y = (y) => (0.75 - y) * unit;
  const lit = 1 - wire.gap;
  // Step back for the great face.
  c.save();
  c.scale(1 - 0.26 * play.giant, 1 - 0.26 * play.giant);
  c.translate(0, 60 * play.giant);
  // Boards, a window and the bulbs.
  w = 1.6 * w;
  h = 1.6 * h;
  rect(-w, -h, 2 * w, 2 * h, gradient(0, -h, 0, h, '#0a0710', '#1a1018', '#0d080c'));
  for (let x = Math.ceil(-w / 74) * 74; x < w; x += 74) rect(x, -h, 2, 2 * h, '#00000080');
  c.fillStyle = '#101b46';
  c.beginPath();
  c.arc(0, -190, 150, Math.PI, 0);
  c.lineTo(150, 40);
  c.lineTo(-150, 40);
  c.fill();
  for (let i = -2; i <= 2; i++) {
    rect(i * 60 - 2, -345, 4, 385, '#120b10');
    rect(-152, -190 + i * 60, 304, 4, '#120b10');
  }
  rect(-w, Y(floor + 0.5), 2 * w, h, '#1b0f14');
  spot(0, Y(high), 620, colors[1] + (lit > 0.5 ? '38' : '10'));
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1,
      x = side * (120 + 98 * (i >> 1) + 20 * a[i][0]),
      y = -330 + 44 * (i >> 1) + 34 * a[i][1];
    rect(x - 1, -h, 2, y + h - 24, '#2a1d22');
    spot(x, y, 34, '#ffb452' + (lit > 0.5 && m[i] > 0.35 ? 'c0' : '28'));
    oval(x, y, 15, 15, '#ffdcaa70', 2);
  }
  for (const side of [-1, 1]) {
    const x = X(side * span),
      copper = gradient(x - 60, 0, x + 60, 0, '#3a1310', '#d8733a', '#f7c38a', '#8a3a20', '#2c0f0e');
    for (let i = 0; i < 6; i++) oval(x, Y(floor + 0.46 + 0.125 * i), 103 - 4 * i, 20, copper, 11);
    rect(x - 52, Y(-0.55), 104, 246, copper);
    for (let i = 0; i < 24; i++) rect(x - 52, Y(-0.55) + 10 * i, 104, 2, '#2c0f0e90');
    oval(x, Y(high - 0.33), 80, 27, gradient(x - 80, 0, x + 80, 0, '#4a4352', '#f2ecf4', '#6a6274'));
    oval(x, Y(high), 12, 12, '#f2ecf4');
  }
  c.globalCompositeOperation = 'lighter';
  const trace = (points, color, width) => {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))));
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  };
  const glowing = (points, k = 1) => {
    trace(points, colors[1] + '30', 24 * k);
    trace(points, colors[0] + '90', 9 * k);
    trace(points, '#f2faff', 3.4 * k);
  };
  if (play.giant > 0.02) {
    const e = play.giant ** 2 * (3 - 2 * play.giant);
    for (const side of [-1, 1]) {
      spot(X(side * span), Y(high), 190 * e, '#ffb437d0');
      oval(X(side * span), Y(high), 13, 62 * e, '#0a0710');
    }
    for (const line of cache.giant)
      glowing(
        line.map(([x, y]) => [x * (0.5 + 0.5 * e), high + (y - high) * e * 0.8]),
        0.9,
      );
  }
  const points = [];
  let run = [];
  for (let i = 0; i < N; i += 2) {
    const [x, y, , power] = wire.data.subarray(4 * i, 4 * i + 4);
    if (power > 0.3) run.push([x, y]);
    else if (run.length) (points.push(run), (run = []));
  }
  if (run.length) points.push(run);
  for (const line of points) glowing(line, 1 + 0.3 * mass[0]);
  c.globalCompositeOperation = 'source-over';
  // The cat: every bone a thick stroke, first a bright one, then a dark one on it.
  c.globalAlpha = play.seen;
  spot(X(play.x), Y(play.y + 0.9), 300, colors[1] + '50');
  const at = (x, y) => [X(play.x + LENGTH * x), Y(play.y + LENGTH * y)];
  const near = cat.near > 0 ? 3 : 7,
    away = cat.near > 0 ? 7 : 3;
  const groups = [
    [away, 4],
    [away + 8, 4],
    [19, 9],
    [0, 3],
    [near, 4],
    [near + 8, 4],
  ];
  for (const [from, n] of groups)
    for (const [grow, color] of [
      [5, '#dcecff'],
      [-3, '#231d57'],
    ]) {
      c.strokeStyle = color;
      for (let i = from; i < from + n; i++) {
        const [x0, y0, x1, y1] = cat.bones.subarray(4 * i, 4 * i + 4);
        c.lineWidth = Math.max(2, (cat.girth[4 * i] + cat.girth[4 * i + 1]) * LENGTH * unit + grow);
        c.beginPath();
        c.moveTo(...at(x0, y0));
        c.lineTo(...at(x1, y1));
        c.stroke();
      }
    }
  const s = LENGTH * unit;
  c.translate(...at(cat.head[0], cat.head[1]));
  c.rotate(-cat.head[2]);
  c.lineWidth = 3;
  c.strokeStyle = '#dcecff';
  c.fillStyle = '#231d57';
  c.beginPath();
  for (const k of [-1, 1]) {
    c.moveTo(k * 0.05 * s, -0.15 * s);
    c.lineTo(k * 0.2 * s, -0.33 * s);
    c.lineTo(k * 0.2 * s, -0.03 * s);
  }
  c.fill();
  c.stroke();
  oval(0, 0, 0.21 * s, 0.185 * s, '#dcecff');
  oval(0, 0, 0.21 * s - 3, 0.185 * s - 3, '#231d57');
  for (const k of [-1, 1]) {
    const x = (0.088 * k + 0.04 * play.gaze[0]) * s;
    oval(x, -0.012 * s, 0.056 * s, 0.056 * s * cat.mood[1], '#ffe45a');
    oval(x + 0.02 * s * play.gaze[0], -0.012 * s, 0.02 * s, 0.046 * s * cat.mood[1], '#07050f');
  }
  oval(0.05 * s * play.gaze[0], 0.065 * s, 0.018 * s, 0.013 * s, '#ff9cab');
  c.restore();
}

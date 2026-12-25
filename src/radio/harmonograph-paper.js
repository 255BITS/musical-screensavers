import { TAU, clamp, mix, smooth, wrap } from '../random.js';
import { cast } from './harmonograph-figures.js';

// The paper version: a pen draws a flower, pulls the line out of it again and
// makes a plate of it, black flesh and bone, which gets up and runs away.
const order = ['horse', 'whale', 'crane', 'ship'];
const inks = [
  // ink, second and third ink, bone, what glows
  ['#17100f', '#7a1016', '#14463f', '#cdb88c', '#ff7a1c'],
  ['#11131a', '#86260c', '#1d3a63', '#c9b790', '#ffa026'],
  ['#1a0f18', '#65101c', '#7a4a0c', '#cfb588', '#ff5a22'],
];
const pace = { horse: 0.62, whale: 0.32, crane: 0.36, ship: 0.27 };

export function harmonograph({ w, h, c, clock, a, rect, oval, gradient, design, m, mass }) {
  const ink = inks[Math.floor(clamp(0.5 + 0.5 * design[9], 0, 0.999) * 3)];
  const count = Math.floor(clock / 11),
    age = wrap(clock, 11);
  const name = order[count % 4],
    side = count % 2 ? -1 : 1;
  const wide = Math.min(w * 0.92, 860),
    high = Math.min(h * 0.86, 430);
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#0d0809', '#24130e'));
  for (let i = 0; i < 40; i++) rect(-2 * w, -h + (i * h) / 20 + 12 * a[i][0], 4 * w, 2, '#07040588');
  rect(-wide + 14, -high + 18, 2 * wide, 2 * high, '#0a050a88');
  rect(-wide, -high, 2 * wide, 2 * high, gradient(-wide, -high, wide, high, '#b0935f', '#7d5f38'));
  c.strokeStyle = ink[0] + '88';
  c.lineWidth = 4;
  c.strokeRect(-wide + 24, -high + 24, 2 * wide - 48, 2 * high - 48);
  c.lineCap = c.lineJoin = 'round';

  // The flower: a swings against b, dying away.
  const size = Math.min(0.36 * wide, 0.68 * high),
    center = -0.46 * wide * side;
  const [p, q] = [
    [3, 2],
    [4, 3],
    [5, 2],
    [5, 3],
  ][(count + Math.floor(4 + 4 * design[3])) % 4];
  const at = (u) => {
    const t = TAU * 14 * u,
      r = (size * (1 - 0.8 * u)) / 1.65;
    return [
      center + r * (Math.cos(p * t + 1.6 * u) + 0.65 * Math.cos(1.6 * u - q * t)),
      r * (Math.sin(p * t + 1.6 * u) + 0.65 * Math.sin(1.6 * u - q * t)),
    ];
  };
  const pen = clamp((age - 3.4) / 3.6);
  const shown = age < 3.2 ? smooth(0, 1, age / 3.2) : 1 - pen;
  for (let k = 0; k < 3; k++) {
    if (shown <= k / 3) break;
    c.beginPath();
    for (let i = 0; i <= 700; i++) {
      const u = (k + i / 700) / 3;
      if (u > shown) break;
      c.lineTo(...at(u));
    }
    c.strokeStyle = ink[k];
    c.lineWidth = 2.6 + 1.6 * m[4 * k];
    c.stroke();
  }
  let tip = at(shown);

  // The animal, one stroke of the pen after the other.
  if (pen > 0) {
    const go = Math.max(0, age - 8),
      scale = 0.27 * wide;
    const way = wide * pace[name] * go * go * Math.min(1, 0.5 + 0.2 * go);
    const x0 = 0.42 * wide * side - side * way,
      y0 =
        (name === 'crane' ? -0.35 * way : 0) + 0.42 * high - (name === 'whale' ? 70 * Math.sin(2 * go) : 0);
    const lines = cast[name](
      0.125 + (go > 0 ? go * { horse: 2, whale: 0.5, crane: 1.4, ship: 0.4 }[name] : 0),
    );
    const tints = [null, ink[0], ink[1], '#2a201a', '#050303', ink[3], ink[4], ink[0], '#97794b', '#8f7a55'];
    const wash = smooth(6.8, 8, age);
    const place = ([x, y]) => [x0 - side * x * scale, y0 - y * scale];
    lines.forEach(([kind, line, how = {}], i) => {
      // What the pen does not draw comes with the tone.
      const part = how.etch ? (wash > 0.5 ? 1 : 0) : clamp(pen * lines.length - i);
      if (part <= 0) return;
      const points = line.map(place),
        n = Math.max(2, Math.ceil(points.length * part));
      if (part < 1 && !how.etch) tip = points[n - 1];
      c.beginPath();
      points.slice(0, n).forEach(([x, y], j) => {
        if (!j)
          return kind && part === 1
            ? c.moveTo((x + points.at(-1)[0]) / 2, (y + points.at(-1)[1]) / 2)
            : c.moveTo(x, y);
        if (how.sharp) return c.lineTo(x, y);
        const [u, v] = points[j - 1];
        c.quadraticCurveTo(u, v, (u + x) / 2, (v + y) / 2);
      });
      if (kind && part === 1) {
        c.quadraticCurveTo(
          ...points.at(-1),
          (points[0][0] + points.at(-1)[0]) / 2,
          (points[0][1] + points.at(-1)[1]) / 2,
        );
        c.globalAlpha = wash;
        c.fillStyle = tints[kind];
        c.fill();
        c.globalAlpha = 1;
      } else c.lineTo(...points[n - 1]);
      c.strokeStyle = [ink[0], ink[0], ink[3], ink[1]][how.etch ?? 0];
      c.lineWidth = (how.w ?? 1) * (2 + mass[1]);
      c.stroke();
    });
  }
  // The pen on its brass arm.
  const rest = smooth(7, 7.8, age) * smooth(11, 10.4, age);
  const x = mix(tip[0], -0.8 * wide * side, rest),
    y = mix(tip[1], -0.7 * high, rest);
  const arm = (x1, y1, x2, y2, wide_, tint) => {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.strokeStyle = tint;
    c.lineWidth = wide_;
    c.stroke();
  };
  const elbow = [0.5 * x + 150 * side, -high - 20 + 0.25 * y];
  arm(0, -high - 40, ...elbow, 11, '#6e4a1c');
  arm(...elbow, x + 22, y - 118, 9, '#8f6528');
  oval(...elbow, 13, 13, '#a87c36');
  arm(x + 8, y - 34, x + 26, y - 150, 9, '#120c0a');
  arm(x, y, x + 7, y - 32, 5, '#9aa3ad');
}

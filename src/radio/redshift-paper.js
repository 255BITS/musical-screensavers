// One continuous strip. Neighbouring frames echo the stride of the hare.
import { mix, TAU, wrap } from '../random.js';
import { concourse } from './encounters.js';
import { bound, gallop } from './redshift-hare.js';

const { cos, floor, sin } = Math;
const apart = 640;
// Sky, light and ground of the films. The first is the silent one, with the moon.
const films = [
  ['#1c1c20', '#e8e4d8', '#77746e'],
  ['#8a2430', '#ffd27a', '#b8451c'],
  ['#0b5a70', '#5fd8d8', '#bfae72'],
  ['#101a4a', '#5fe0b0', '#c9dcff'],
  ['#3a1350', '#ff86b4', '#241238'],
];
const orders = [
  [0, 1, 2, 3, 4],
  [0, 2, 4, 1, 3],
  [0, 3, 1, 4, 2],
];
// Limbs as strokes that get thinner. One unit is the radius of its head.
function hare(c, phase, size, [coat, pale, dark], fast) {
  const { spine, legs, skull } = gallop(phase);
  c.save();
  c.scale(size, -size);
  c.lineCap = c.lineJoin = 'round';
  const limb = (points, wide, color) => {
    c.strokeStyle = color;
    for (let i = 0; i < points.length - 1; i++)
      for (let k = 0; k < 6; k++) {
        const a = k / 6,
          b = (k + 1) / 6,
          at = (t, j) => mix(points[i][j], points[i + 1][j], t);
        c.lineWidth = 2 * mix(wide[i], wide[i + 1], a);
        c.beginPath();
        c.moveTo(at(a, 2), at(a, 1));
        c.lineTo(at(b, 2), at(b, 1));
        c.stroke();
      }
  };
  const ear = (back) => {
    const a = 0.25 + 0.85 * fast + back,
      [, y, z] = skull;
    limb(
      [
        [0, y + 0.6, z - 0.35],
        [0, y + 0.6 + 1.5 * cos(a), z - 0.35 - 1.5 * sin(a)],
        [0, y + 0.6 + 2.9 * cos(a + 0.1), z - 0.35 - 2.9 * sin(a + 0.1)],
      ],
      [0.24, 0.4, 0.1],
      back ? dark : coat,
    );
  };
  ear(0.22);
  limb(legs[1], [0.5, 0.36, 0.2, 0.26], dark);
  limb(legs[3], [0.95, 0.5, 0.22, 0.28], dark);
  c.fillStyle = pale;
  c.beginPath();
  c.arc(spine[0][2] - 0.35, spine[0][1] + 0.7, 0.55, 0, TAU);
  c.fill();
  limb(spine, [0.75, 1.3, 1.15, 1.05, 0.75, 0.6], coat);
  // Its pale belly.
  limb(
    spine.slice(1, 4).map(([x, y, z]) => [x, y - 0.72, z]),
    [0.35, 0.4, 0.35],
    pale,
  );
  limb(legs[2], [1.05, 0.55, 0.24, 0.3], coat);
  limb(legs[0], [0.5, 0.36, 0.2, 0.26], coat);
  const [, y, z] = skull;
  limb(
    [
      [0, y, z],
      [0, y - 0.35, z + 1.25],
    ],
    [1.05, 0.42],
    coat,
  );
  ear(0);
  c.fillStyle = '#120a0a';
  c.beginPath();
  c.arc(z + 0.5, y + 0.2, 0.19, 0, TAU);
  c.arc(z + 1.6, y - 0.32, 0.13, 0, TAU);
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(z + 0.57, y + 0.3, 0.063, 0, TAU);
  c.fill();
  c.restore();
}

export function redshift({ stroke: touch, c, w, musicalTime: t, m, d, rect, spot, colors, design }) {
  const { hall, side, tilt } = concourse(design),
    order = orders[hall],
    filmOf = (n) => order[wrap(n, 5)],
    move = -0.215 * apart * t,
    strides = 0.86 * t,
    scale = 35;
  c.save();
  c.rotate(0.05 * side + 0.06 * tilt);
  const high = 210,
    half = apart / 2 - 28;
  rect(-1.5 * w, -high - 92, 3 * w, 2 * high + 184, '#17110f');
  const first = floor((-w - move) / apart);
  for (let n = first; n < first + Math.ceil((2.2 * w) / apart) + 2; n++) {
    const x = n * apart + move,
      f = wrap(n, 1000),
      kind = filmOf(n),
      [sky, light, land] = films[kind];
    c.save();
    c.translate(x, 0);
    c.save();
    c.beginPath();
    c.roundRect(-half, -high, 2 * half, 2 * high, 26);
    c.clip();
    rect(-half, -high, 2 * half, 2 * high, sky);
    spot(-158, -103, 258, light + '76');
    c.fillStyle = light;
    c.beginPath();
    c.arc(-158, -103, 65 + 6 * m[f % 12], 0, TAU);
    c.fill();
    for (let i = 0; i < 40; i++)
      rect(half * d[(i * 7 + f) & 511][0], -high * Math.abs(d[(i * 7 + f) & 511][1]), 3, 3, '#ffffffaa');
    c.fillStyle = land;
    c.beginPath();
    c.moveTo(-half, high);
    for (let i = 0; i <= 24; i++) {
      const u = i / 24,
        far = (u + (strides * bound * scale) / (2 * half)) * 6 + n * 2.1;
      c.lineTo(-half + 2 * half * u, 138 + 7 * sin(far) + 4.5 * sin(2.3 * far) + 10 * touch.part(0, u, 0.3));
    }
    c.lineTo(half, high);
    c.fill();
    c.translate(-10, 158);
    hare(c, wrap(n / 6 + strides, 1), scale, ['#c7763c', '#ffeac4', '#763a24'], 0.64);
    c.globalAlpha *= 0.37 * Math.min(1, Math.abs(x / apart));
    rect(-half + 10, -high - 158, 2 * half, 2 * high, '#070714');
    c.restore();
    for (let i = 0; i < 6; i++)
      for (const y of [-1, 1]) {
        c.fillStyle = '#05060f';
        c.beginPath();
        c.roundRect(-apart / 2 + ((i + 0.5) * apart) / 6 - 18, y * (high + 46) - 15, 36, 30, 8);
        c.fill();
        rect(-apart / 2 + (i * apart) / 6 + 20, y * (high + 80) - 3, 40, 6, colors[i % 3] + 'aa');
      }
    c.restore();
  }
  c.restore();
}

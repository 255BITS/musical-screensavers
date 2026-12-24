import { dot, glint } from '../seals.js';
import { fill, line } from '../vessels.js';

const { sin } = Math;
const crates = [
  [-18, -11, '#6a2415'],
  [-5, -11, '#28505a'],
  [-18, 1, '#5d4a26'],
  [-5, 1, '#6a2415'],
  [8, 1, '#34452a'],
  [-11, 13, '#28505a'],
];

// The freighter before the ring of a giant. Its engines breathe with the song.
export function freighter(c, s, t, a, b, v, f) {
  c.save();
  dot(c, 14, -16, 27, '#0a0710', 0.9);
  dot(c, 14, -16, 25, a, 0.16);
  c.beginPath();
  c.ellipse(14, -16, 47, 9, -0.22, 0, 2 * Math.PI);
  c.lineWidth = 3.4;
  c.strokeStyle = a;
  c.globalAlpha = 0.55;
  c.stroke();
  c.lineWidth = 1;
  c.strokeStyle = b;
  c.beginPath();
  c.ellipse(14, -16, 53, 11, -0.22, 0, 2 * Math.PI);
  c.stroke();
  c.globalAlpha = 1;
  c.translate(0, 8 + 1.4 * sin(0.6 * t));
  c.rotate(-0.05 + 0.03 * sin(0.4 * t));
  const box = (x, y, w, h, color) => {
    c.beginPath();
    c.rect(x, y, w, h);
    fill(c, color, 1);
    line(c, [x, y, x + w, y], '#ffe2bd', 0.9, 0.7);
  };
  const reach = 12 + 16 * v + 5 * f;
  const glow = c.createLinearGradient(-42, 0, -42 - reach, 0);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.3, b);
  glow.addColorStop(1, '#00000000');
  c.beginPath();
  c.moveTo(-41, -4);
  c.lineTo(-42 - reach, 1);
  c.lineTo(-41, 6);
  fill(c, glow, 0.95);
  c.beginPath();
  c.moveTo(-35, -4);
  c.lineTo(-43, -8);
  c.lineTo(-43, 10);
  c.lineTo(-35, 6);
  fill(c, '#5b524a', 1);
  box(-36, -9, 14, 19, '#7b7168');
  box(-33, -27, 9, 17, '#3a3236');
  box(-22, -1, 44, 4, '#3b3431');
  for (const [x, y, color] of crates) box(x, y - 5, 12, 10.5, color);
  box(21, -12, 7, 25, '#8b8175');
  c.beginPath();
  for (const [x, y] of [
    [28, -9],
    [40, -8],
    [47, -1],
    [46, 4],
    [29, 5],
  ])
    c.lineTo(x, y);
  c.closePath();
  fill(c, '#7b7168', 1);
  for (let k = 0; k < 4; k++) dot(c, 24.5, -8 + 5.5 * k, 1, '#ffc46a', 0.7 + 0.3 * f);
  line(c, [33, -4, 41, -3.4], '#ffc46a', 1.6, 0.9);
  const on = Math.max(0, sin(2.4 * t));
  glint(c, -28, -28, 5 + 4 * f, '#ffffff', 0.3 + 0.6 * on);
  dot(c, 38, -10, 1.8, '#ff3a1c', 0.4 + 0.6 * (1 - on));
  c.restore();
}

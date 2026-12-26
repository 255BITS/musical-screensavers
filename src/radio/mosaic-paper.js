// Petals of inlaid glass in seven enamel spots.
import { mix, smooth } from '../random.js';
import { inner, spotSize, spots } from './mosaic-bug.js';

const { sin, max, floor, abs, PI } = Math;
const reds = ['#b8101c', '#d8241c', '#9c0c1c'],
  greens = ['#0b4a34', '#0f5d3e', '#0a3d2e'];

export function mosaic({ c, musicalTime: t, w, h, meter, oval, spot, colors }) {
  const k = Math.min(h / 6.05, w / 5.9),
    way = 0.73 * t;
  c.fillStyle = '#04120f';
  c.fillRect(-1.2 * w, -1.2 * h, 2.4 * w, 2.4 * h);
  c.lineCap = 'butt';
  c.save();
  c.scale(k, k);
  c.translate(0, 0.56);

  // The leaf and the planted feet move down the picture at the same speed.
  c.save();
  const step = 0.42;
  for (let row = -22; row < 22; row++) {
    const j = row + floor(way / step),
      y = (row - (way / step - floor(way / step))) * step;
    for (let i = 0; i < 17; i++) {
      const x = 0.4 + i * step,
        up = y + 0.6 * x;
      if (x > 6.6 * max(0, 1 - (abs(up) / 10) ** 3) + 0.3 * (((j % 8) + 8) % 8) * 0.12) break;
      c.fillStyle = (((j % 8) + 8) % 8 === 0 ? colors[2] : greens[abs(j * 7 + i * 5) % 3]) ?? greens[0];
      for (const side of [-1, 1]) {
        c.save();
        c.translate(side * x, -up);
        c.rotate(-side * 0.54);
        c.fillRect(-0.22, -0.16, 0.44, 0.32);
        c.restore();
      }
    }
    c.fillStyle = colors[2];
    c.fillRect(-0.12, -y - 0.17, 0.24, 0.34);
  }
  c.restore();
  spot(0, 0.2, 5.4, '#000000a0');

  const limb = (points, tone, wide) => {
    c.beginPath();
    c.moveTo(...points[0]);
    c.quadraticCurveTo(...points[1], ...points[2]);
    c.strokeStyle = tone;
    c.lineWidth = wide;
    c.setLineDash([0.16, 0.05]);
    c.stroke();
    c.setLineDash([]);
  };
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1,
      row = floor(i / 2),
      phase = (way / 1.72 + 0.5 * (row + (i % 2))) % 1,
      f = phase < 0.5 ? 1.72 * phase - 0.43 : mix(0.43, -0.43, smooth(0.5, 1, phase)),
      y = [-2, 0, 1.8][row];
    const reach = side * (4.9 - (phase > 0.5 ? 0.22 * sin((phase - 0.5) * 2 * PI) : 0));
    limb(
      [
        [side * 2.4, y],
        [side * 4, y - 0.5 + row * 0.4 + 0.4 * f],
        [reach, y * 1.6 + f],
      ],
      '#7a3aa6',
      0.26,
    );
  }
  for (const side of [-1, 1])
    limb(
      [
        [side * 0.4, -4.1],
        [side * 0.9, -5],
        [side * (1.9 + 0.2 * sin(t)), -5.4],
      ],
      '#ffc04a',
      0.12,
    );
  oval(0, 0.2, 2.7, 3.1, '#3a1a4c');
  const ring = ([x, y], r, tone, wide, dash) => {
    c.setLineDash(dash ?? []);
    oval(x, -y, r, r, tone, wide);
    c.setLineDash([]);
  };
  for (const side of [-1, 1]) {
    c.save();
    c.beginPath();
    c.ellipse(0, 0, 3.4, 3.7, 0, -side * (PI / 2), -side * (PI / 2) + PI);
    c.closePath();
    c.fillStyle = '#3c0610';
    c.fill();
    c.save();
    c.clip();
    // Rows of stones round the back, one dash to a stone.
    for (let i = 2; i < 34; i++) {
      c.setLineDash([0.1, 0.022]);
      c.lineDashOffset = i * 0.37;
      oval(0, 0, 0.1 * i, 0.109 * i, i > 32 ? '#ffc04a' : reds[(i * 7) % 3], 0.09);
    }
    c.setLineDash([]);
    for (const [j, { at }] of spots.entries()) {
      const note = meter.lightBands[(j * 5) % 12];
      oval(at[0], -at[1], spotSize, spotSize, '#ffc04a');
      oval(at[0], -at[1], inner, inner, '#081238');
      ring(at, inner + 0.07, '#f6e3bd', 0.06, [0.07, 0.07]);
      c.save();
      c.translate(at[0], -at[1]);
      c.rotate(0.14 * t + 3.4 * j);
      c.globalAlpha = 0.66 + 0.34 * note;
      for (let i = 0; i < 12; i++) {
        c.rotate(PI / 6);
        oval(0.39, 0, 0.21 + 0.075 * note, 0.062 + 0.016 * note, colors[(i + j) % 3]);
      }
      oval(0, 0, 0.09 + 0.06 * note, 0.09 + 0.06 * note, '#ffebaa');
      c.restore();
    }
    c.restore();
    c.restore();
  }

  c.fillStyle = '#12060c';
  c.fillRect(-0.04, -0.85, 0.08, 4.5);
  oval(0, -2.95, 2.05, 0.9, '#120b1c');
  oval(0, -3.7, 1.2, 0.8, '#120b1c');
  for (const side of [-1, 1]) {
    oval(side * 1.35, -2.95, 0.5, 0.62, '#f6e3bd');
    oval(side * 0.86, -4.04, 0.24, 0.3, '#32274c');
    oval(side * 0.85, -4.12, 0.072, 0.09, '#fbebd5');
  }
  c.restore();
}

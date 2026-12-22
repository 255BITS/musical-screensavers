import { TAU, clamp, mix, smooth } from '../random.js';
import { pairs } from './marble-lines.js';
import { Sculpture, half, most } from './marble-wire.js';

const { sin, cos, abs, floor, PI } = Math;
const long = 15; // seconds with one wire
const ink = '#2a1810';

// The wire on its table and its two shadows on two walls. It turns a quarter,
// the shadows melt, and the animals have changed walls. Then a spring again.
export function marbles({ c, w, h, t, clock, design, punch, colors, cache, bead, spot, gradient }) {
  const n = floor(clock / long),
    since = clock - n * long;
  if (cache.n !== n) {
    const first = floor(pairs.length * ((abs(design[8]) * 3.7) % 1));
    cache.n = n;
    cache.wire = new Sculpture(...pairs[(first + n) % pairs.length]);
  }
  const { points, eyes, noses } = cache.wire;
  const spring = 1 - smooth(0, 3, since) + smooth(long - 2.2, long, since),
    turn = 0.5 * PI * smooth(5.5, 9.5, since);
  const wide = Math.max(w, 1000),
    corner = -30;
  // Two warm walls and a floor.
  const wall = (x0, x1, color, lit) => {
    c.fillStyle = color;
    c.fillRect(x0, -2 * h, x1 - x0, 4 * h);
    spot((x0 + x1) / 2, -110, 520, lit);
  };
  wall(-wide, corner, '#8f4a34', '#f0a468d0');
  wall(corner, wide, '#8a6230', '#f4cc80d0');
  c.fillStyle = gradient(corner - 90, 0, corner + 30, 0, '#0000', '#2a120a90', '#0000');
  c.fillRect(corner - 90, -2 * h, 180, 4 * h);
  c.beginPath();
  c.moveTo(-wide, 420);
  c.lineTo(corner, 265);
  c.lineTo(wide, 420);
  c.lineTo(wide, 2 * h);
  c.lineTo(-wide, 2 * h);
  c.fillStyle = gradient(0, 260, 0, 560, '#5a2c16', '#33170b');
  c.fill();

  const at = ([x, y, z], i) => {
    const k = clamp(1.6 * spring - (0.6 * i) / most),
      u = i / most,
      q = y / (2 * half) + 0.5;
    x += half * 0.09 * q * q * sin(1.6 * t);
    z += half * 0.09 * q * q * sin(2.1 * t + 2);
    x = mix(x, 1.3 * cos(TAU * 14 * u), k);
    z = mix(z, 1.3 * sin(TAU * 14 * u), k);
    y = mix(y, half * (1.9 * u - 1), k) + 0.06 * punch[0] * (q * 2 - 1);
    return [x * cos(turn) + z * sin(turn), y, z * cos(turn) - x * sin(turn)];
  };
  // The one wall sees x, the other z, and we see both.
  const views = [
    ([, y, z]) => [-455 - 62 * z, -95 - 74 * y + 6 * z],
    ([x, y]) => [corner + 425 + 62 * x, -95 - 74 * y + 6 * x],
    ([x, y, z]) => [corner + 44 * (x - z), 95 - 57 * y + 7 * (x + z)],
  ];
  const line = (see, width, color) => {
    c.beginPath();
    for (let i = 0; i < most; i += 5) {
      const [x, y] = see(at([points[4 * i], points[4 * i + 1], points[4 * i + 2]], i));
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  c.lineCap = c.lineJoin = 'round';
  line(views[0], 10, ink);
  line(views[1], 10, ink);
  const shown = clamp(1 - 4 * spring);
  eyes.forEach((eye, i) => {
    const seen = turn > 0.25 * PI ? i : 1 - i;
    const [x, y] = views[seen](at(eye, 0));
    c.globalAlpha = shown;
    c.fillStyle = ink;
    c.beginPath();
    c.arc(x, y, 9, 0, TAU);
    c.fill();
    c.globalAlpha = 1;
  });
  // The table.
  c.fillStyle = '#7a4220';
  c.fillRect(corner - 190, 306, 380, 74);
  c.beginPath();
  c.ellipse(corner, 380, 190, 38, 0, 0, PI);
  c.fill();
  c.beginPath();
  c.ellipse(corner, 306, 200, 42, 0, 0, TAU);
  c.fillStyle = '#8a4e28';
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = '#d9a04e';
  c.stroke();
  line(views[2], 11, '#6b3c12');
  line(views[2], 8, '#e0a040');
  line(views[2], 2.5, '#fff0c8');
  // The two shadows play ball, over the corner.
  const [mine, yours] = noses.map(([x, y], i) => {
    const seen = turn > 0.25 * PI ? i : 1 - i;
    return views[seen](at(i ? [0, y, -x] : [x, y, 0], 0));
  });
  const steps = 0.5 * t,
    k = smooth(0.25, 1, steps % 1),
    fly = floor(steps) % 2 ? 1 - k : k;
  const still = shown * (1 - smooth(0.05, 0.2, sin(2 * turn)));
  if (still > 0.02)
    bead(
      mix(mine[0], yours[0], fly),
      mix(mine[1], yours[1], fly) - 24 - 300 * k * (1 - k),
      24 * still,
      colors[2],
    );
}

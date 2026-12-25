import { TAU, clamp, mix, smooth } from '../random.js';
import { pairs } from './marble-lines.js';
import { Sculpture, half, most } from './marble-wire.js';

const { sin, cos, abs, floor, PI } = Math;
const long = 15; // seconds with one wire
const ink = '#140c0c';

// The wire on its table and its two shadows on two walls. An eye shuts, and the
// wire of it draws two pictures at once. It turns a quarter, and they have changed
// walls. Then it is drawn in again, and there are two eyes.
export function marbles({ c, w, h, t, clock, design, punch, cache, spot, gradient }) {
  const n = floor(clock / long),
    since = clock - n * long;
  if (cache.n !== n) {
    const first = floor(pairs.length * ((abs(design[8]) * 3.7) % 1));
    cache.n = n;
    cache.wire = new Sculpture(...pairs[(first + n) % pairs.length]);
  }
  const { points, marks } = cache.wire;
  const wound = 1 - clamp((since - 0.6) / 2.4) + clamp((since - long + 2.2) / 2.2),
    // How far the eye is open, and how much of the pictures is drawn.
    open = smooth(0.74, 0.9, wound),
    drawn = 1.05 * clamp((0.76 - wound) / 0.76),
    turn = 0.5 * PI * smooth(5.5, 9.5, since);
  const wide = Math.max(w, 1000),
    corner = -30;
  // Two dark walls, a pool of light on each, and a floor.
  const wall = (x0, x1, color, lit) => {
    c.fillStyle = color;
    c.fillRect(x0, -2 * h, x1 - x0, 4 * h);
    spot(x0 < corner ? -455 : corner + 425, -90, 330, lit);
  };
  wall(-wide, corner, '#0b1220', '#2f7f92f0');
  wall(corner, wide, '#170c0a', '#c8581ef0');
  c.fillStyle = gradient(corner - 120, 0, corner + 120, 0, '#0000', '#060406c0', '#0000');
  c.fillRect(corner - 120, -2 * h, 240, 4 * h);
  c.beginPath();
  c.moveTo(-wide, 420);
  c.lineTo(corner, 265);
  c.lineTo(wide, 420);
  c.lineTo(wide, 2 * h);
  c.lineTo(-wide, 2 * h);
  c.fillStyle = gradient(0, 260, 0, 560, '#24120c', '#0c0605');
  c.fill();

  // Wound up it is an eye: an iris, and two lids in the shape of a lens. Shut, it
  // lies in a flat coil on the table.
  const loop = (u, turns, tilt, over) => {
    const a = TAU * turns * u,
      z = sin(a) * cos(tilt);
    return [cos(a) * cos(over) - z * sin(over), sin(a) * sin(tilt), z * cos(over) + cos(a) * sin(over)];
  };
  const cage = (u) => {
    if (u < 0.36) return loop(u / 0.36, 15, 1.45, (PI * u) / 0.36);
    const v = (u - 0.36) / 0.64,
      [x, y, z] = loop(v, 19, 1.17, TAU * v);
    return [2.95 * x, 1.9 * y * abs(y), 2.95 * z];
  };
  const at = (i) => {
    const u = i / (most - 1),
      k = 1 - smooth(0, 0.05, drawn - u),
      y = points[4 * i + 1],
      q = y / (2 * half) + 0.5;
    let p = [
      points[4 * i] + half * 0.03 * q * q * sin(1.6 * t),
      y + 0.04 * punch[0] * (q * 2 - 1),
      points[4 * i + 2] + half * 0.03 * q * q * sin(2.1 * t + 2),
    ];
    p = [p[0] * cos(turn) + p[2] * sin(turn), p[1], p[2] * cos(turn) - p[0] * sin(turn)];
    if (k > 0) {
      const e = cage(u);
      const a = TAU * 17 * u,
        flat = 2.75 - 2.25 * u;
      e[1] = mix(0.1 - half, e[1] - 0.8, open);
      const wide = smooth(0, 0.3, open);
      e[0] = mix(flat * cos(a), e[0], wide);
      e[2] = mix(flat * sin(a), e[2], wide);
      p = p.map((x, j) => mix(x, e[j], k));
    }
    return p;
  };
  const step = 2,
    line = Array.from({ length: most / step }, (_, i) => at(i * step));
  // The one wall sees x, the other z, and we see both.
  const views = [
    ([, y, z]) => [-455 - 62 * z, -95 - 74 * y + 6 * z],
    ([x, y]) => [corner + 425 + 62 * x, -95 - 74 * y + 6 * x],
    ([x, y, z]) => [corner + 44 * (x - z), 95 - 57 * y + 7 * (x + z)],
  ];
  const stroke = (see, width, color) => {
    c.beginPath();
    line.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...see(p)));
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  // A shadow is drawn in four breadths of pen.
  const shadow = (see, side) => {
    c.strokeStyle = ink;
    for (const [low, high, width] of [
      [0, 0.8, 1.6],
      [0.8, 1.6, 4],
      [1.6, 2.8, 9],
      [2.8, 9, 16],
    ]) {
      c.beginPath();
      let on = false;
      line.forEach((p, i) => {
        const b = marks[4 * step * i + side];
        if (b < low || b >= high) return void (on = false);
        c[on ? 'lineTo' : 'moveTo'](...see(p));
        on = true;
      });
      c.lineWidth = width;
      c.stroke();
    }
  };
  c.lineCap = c.lineJoin = 'round';
  const over = turn > 0.25 * PI ? 1 : 0;
  shadow(views[0], 1 - over);
  shadow(views[1], over);
  // The iron ball: the pupil of either eye.
  const held = smooth(0.88, 1, wound);
  if (held > 0.01)
    for (const see of views) {
      const [x, y] = see([0, -0.8 + 9 * (1 - held), 0]);
      c.fillStyle = ink;
      c.beginPath();
      c.arc(x, y, see === views[2] ? 28 : 38, 0, TAU);
      c.fill();
    }
  // The table.
  c.fillStyle = '#17110f';
  c.fillRect(corner - 190, 306, 380, 74);
  c.beginPath();
  c.ellipse(corner, 380, 190, 38, 0, 0, PI);
  c.fill();
  c.beginPath();
  c.ellipse(corner, 306, 200, 42, 0, 0, TAU);
  c.fillStyle = '#1d1614';
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = '#9a6a2c';
  c.stroke();
  stroke(views[2], 5, '#4a2a0e');
  stroke(views[2], 3, '#c08838');
  stroke(views[2], 1, '#ffe2a8');
}

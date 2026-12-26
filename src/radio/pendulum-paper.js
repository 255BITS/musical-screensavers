import { TAU, clamp, mix } from '../random.js';
import { Wave, count } from './pendulum-wave.js';
import { Tale, bough, nest } from './pendulum-tale.js';

const { sin, cos, tan, PI, hypot } = Math;
const blend = (a, b, f) => {
  const at = (hex, i) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(mix(at(a, i), at(b, i), f))).join()})`;
};

// The same story, told by the same tale, in flat color.
export function pendulum({ c, w, clock, meter, design, colors, cache, rect, line, oval, gradient }) {
  if (!cache.tale) {
    cache.tale = new Tale(design, false);
    cache.from = clock;
    cache.wave = new Wave(design, false);
    cache.swing = { ranks: cache.wave.ranks, push: new Float32Array(count) };
  }
  const { tale, swing } = cache;
  const dt = clamp(clock - cache.from, 0, 0.2);
  cache.from = clock;
  // Keep the same swing period at low display rates.
  const steps = Math.ceil(dt * 30);
  for (let i = 0; i < steps; i++) tale.perform(dt / steps, cache.wave, meter);
  cache.wave.read(1, swing);
  swing.wide = 0.36 + 0.9 * meter.activity;
  const now = tale.read(1, swing);
  const [ex, ey, ez, ax, ay, az, fov] = tale.camera(now, []);
  const far = hypot(ax - ex, ay - ey, az - ez),
    [fx, fy, fz] = [(ax - ex) / far, (ay - ey) / far, (az - ez) / far],
    flat = hypot(fx, fz),
    zoom = 450 / tan((fov * PI) / 360);
  const see = ([x, y, z]) => {
    [x, y, z] = [x - ex, y - ey, z - ez];
    const deep = x * fx + y * fy + z * fz,
      k = zoom / deep;
    return [((x * -fz + z * fx) / flat) * k, -((y - fy * deep) / flat) * k, k];
  };
  const hue = (f) => (f < 0.5 ? blend(colors[0], colors[1], 2 * f) : blend(colors[1], colors[2], 2 * f - 1));

  const wide = Math.max(w, 900) / 2 + 700;
  const horizon = -zoom * tan(Math.atan2(-fy, flat));
  rect(-wide, -3000, 2 * wide, 6000, gradient(0, horizon - 860, 0, horizon, '#304260', '#a8c8d0', '#f5d399'));
  for (let i = 0; i < 40; i++)
    oval((i - 20) * 76 - 9 * ex, horizon, 62, 50 + 34 * sin(i * 2.3) ** 2, '#436653');
  rect(-wide, horizon, 2 * wide, 3000, gradient(0, horizon, 0, horizon + 700, '#77915d', '#244535'));
  for (let i = 0; i < 90; i++) {
    const [x, y, k] = see([((i * 7.31) % 44) - 22, -6.6, 4 - ((i * 5.17) % 40)]);
    if (k > 0) oval(x, y, 0.14 * k, 0.1 * k, i % 4 ? colors[i % 3] : '#fff3e4');
  }
  // The bough with its leaves and blossom.
  const wood = Array.from({ length: 41 }, (_, i) => {
    const x = i - 18,
      [y, z, r] = bough(x);
    return [...see([x, y, z]), r];
  });
  for (const [color, up, size] of [
    ['#5a3824', 0, 1],
    ['#758645', -0.55, 0.42],
  ]) {
    c.strokeStyle = color;
    c.lineCap = 'round';
    for (let i = 1; i < wood.length; i++) {
      const [x, y, k, r] = wood[i];
      c.lineWidth = 2 * r * k * size;
      c.beginPath();
      c.moveTo(wood[i - 1][0], wood[i - 1][1] + up * r * k);
      c.lineTo(x, y + up * r * k);
      c.stroke();
    }
  }
  for (let i = 0; i < 36; i++) {
    const x = i - 17.6,
      [y, z, r] = bough(x),
      [px, py, k] = see([x, y + r + 0.35, z - 0.5]);
    for (const s of [-1, 1]) {
      c.fillStyle = i % 2 ? '#8b994a' : '#597638';
      c.beginPath();
      c.ellipse(px + s * 0.2 * k, py, 0.34 * k, 0.14 * k, s * (-0.7 + 0.1 * sin(clock + i)), 0, TAU);
      c.fill();
    }
    if (i % 3 === 0)
      for (let j = 0; j < 5; j++)
        oval(
          px + 0.17 * k * cos(j * 1.257),
          py - 0.12 * k + 0.17 * k * sin(j * 1.257),
          0.13 * k,
          0.13 * k,
          '#ffd9df',
        );
  }
  tale.balls.forEach((b, i) => {
    if (b.thread < 0.05) return;
    const x = (i - 11.5) * 0.55,
      [y, z] = bough(x),
      end = see(b.at);
    for (const side of [-1, 1]) {
      const top = see([x + side * 0.135, y, z]);
      line(top[0], top[1], mix(top[0], end[0], b.thread), mix(top[1], end[1], b.thread), '#e7d6b6', 1.6);
    }
  });
  // The wings, from the back forward.
  const { fly, wings } = tale;
  if (fly.size > 0.01) {
    for (const wing of [1, 0])
      for (const side of [-1, 1]) {
        for (const [s, color] of [
          [1, '#1c1220'],
          [0.8, hue(0.5 + side * (wing ? 0.42 : 0.18))],
          [0.42, hue(0.5 + side * 0.08)],
        ]) {
          c.fillStyle = fly.leaf > 0.5 ? '#7fae2e' : color;
          c.beginPath();
          for (let i = 0; i <= 26; i++) {
            const [x, y] = wings.at(wing, s, i / 26);
            const [px, py] = see(tale.place({ side, x, y, wing, s, t: i / 26 }).at);
            if (i) c.lineTo(px, py);
            else c.moveTo(px, py);
          }
          c.fill();
        }
      }
    const [x, y, k] = see(fly.at);
    c.save();
    c.translate(x, y);
    c.rotate(-fly.roll);
    c.scale(k * fly.size, k * fly.size);
    oval(0, 0.7, 0.16, 1, '#2a1a2c');
    oval(0, -0.15, 0.26, 0.5, '#4a2438');
    oval(0, -0.75, 0.2, 0.2, '#2a1a2c');
    for (const s of [-1, 1]) line(0, -0.8, s * 0.7, -1.9, '#2a1a2c', 0.05);
    c.restore();
  }
  for (let i = 0; i < count; i++) {
    const b = tale.balls[i],
      [x, y, k] = see(b.at),
      r = b.size * k;
    if (b.skin > 0.5 && i < 23 && i > 3 && i % 2)
      line(x, y + 0.7 * r, x + b.way[1] * 9 * r * 0.1, y + 1.25 * r, '#3b2230', 0.3 * r);
    const tint = hue(i / 23);
    const glass = gradient(x - r, y - r, x + r, y + r, '#fff2c7', tint, '#32283d', tint);
    oval(x, y, r, r, b.skin > 0.5 || b.flat > 0.5 ? tint : glass);
    if (b.flat > 0.5) oval(x, y, 0.5 * r, 0.5 * r, '#fff3df');
    else if (b.skin < 0.5) oval(x - 0.3 * r, y - 0.35 * r, 0.28 * r, 0.22 * r, '#ffffffc0');
    else if (i < 23) oval(x, y - 0.1 * r, 0.24 * r, 0.24 * r, '#fff3df');
    else {
      for (const s of [-1, 1]) {
        line(x + s * 0.3 * r, y - 0.8 * r, x + s * 0.6 * r, y - 1.7 * r, '#2a1a2c', 0.1 * r);
        oval(x + 0.25 * r + s * 0.36 * r, y - 0.15 * r, 0.27 * r, 0.32 * r, '#ffffff');
        oval(x + 0.32 * r + s * 0.34 * r, y - 0.12 * r, 0.15 * r, 0.2 * r, '#1a1020');
      }
      oval(x + 0.25 * r, y + 0.3 * r, 0.3 * r, 0.2 * r, '#40202c', 0.09 * r, 0.3, PI - 0.3);
    }
  }
  // The shell round them, spun from the top.
  const [spun, torn] = tale.shell(now);
  if (spun > 0 && torn < 1) {
    const [y, z, r] = bough(nest);
    c.globalAlpha = 0.93 * (1 - torn);
    for (let i = 0; i < 30 * spun; i++) {
      const f = i / 29,
        [px, py, k] = see([nest, y - r - 3 * f, z]);
      oval(px, py, k * (0.06 + 0.62 * sin(PI * f ** 0.8) ** 0.8), 0.09 * k, i === 9 ? '#ffd36a' : hue(f));
    }
    c.globalAlpha = 1;
  }
}

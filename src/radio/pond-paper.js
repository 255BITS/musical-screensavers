import { clamp, mix, random } from '../random.js';
import { school } from './encounters.js';
import { Tale, fry, knots, land, misc, reach, surface } from './pond-tale.js';

const { half, lip, step } = land;
const { sin, cos, abs, min, max } = Math;
const spots = Array.from({ length: 9 }, (_, i) => [
  ((i * 0.618) % 1) * 0.7 + 0.2,
  ((i * 0.38) % 1) * 1.6 - 0.8,
]);

// The same tale in flat color, for screens without accelerated WebGL.
export function koi({
  stroke: touch,
  meter,
  c,
  clock,
  w,
  h,
  design,
  a,
  b,
  d,
  m,
  v,
  punch,
  cache,
  rect,
  oval,
  gradient,
  spot,
}) {
  if (!cache.tale) {
    const seed = Math.floor(1e6 * abs(design[4] + 3 * design[9] + 7 * design[6]));
    cache.tale = new Tale(random(seed), design, school(design), false);
    cache.spine = new Float32Array(2 * knots * 8);
    cache.small = new Float32Array(fry * 8);
    cache.from = clock;
    cache.steps = 0;
    cache.bed = 0;
  }
  const { tale, spine, small } = cache;
  const goal = (clock - cache.from) * 30;
  if (goal > cache.steps + 6) cache.steps = Math.floor(goal) - 6;
  while (cache.steps < goal) {
    const hit = punch[0] + punch[3];
    const justBeat = hit - cache.bed > 0.16;
    cache.bed += (hit - cache.bed) * 0.2;
    tale.step(1 / 30, {
      air: { justBeat, pulse: clamp(hit), level: hit },
      activity: meter.activity,
      pose: v,
      rare: tale.level === 1,
    });
    cache.steps++;
  }
  const at = tale.read(1 - clamp(cache.steps - goal), spine, small);
  const sign = at(misc.sign),
    wheel = at(misc.wheel),
    hour = at(misc.hour),
    moon = at(misc.moon);
  const k = 1130 / at(misc.high),
    cx = at(misc.x),
    cy = at(misc.y);
  const X = (x) => (x - cx) * k,
    Y = (y) => (cy - y) * k;
  const wide = 1.2 * w,
    tall = 1.2 * h;
  rect(-wide, -tall, 2 * wide, 2 * tall, gradient(0, -h, 0, h, '#04201f', '#0a3d38', '#031718'));
  c.globalAlpha = hour;
  rect(-wide, -tall, 2 * wide, 2 * tall, gradient(0, -h, 0, h, '#040f22', '#08203c', '#030b1a'));
  if (sign > 0) {
    // Night on the side of the white fish, day on the other.
    c.save();
    c.rotate(-wheel);
    const side = tale.hand > 0 ? 0 : -2 * wide;
    c.globalAlpha = sign * 0.9;
    rect(side, -2 * wide, 2 * wide, 4 * wide, '#0a2546');
    c.globalAlpha = sign * 0.6 * hour + 0.2 * sign;
    rect(-2 * wide - side, -2 * wide, 2 * wide, 4 * wide, '#0b3a33');
    c.restore();
  }
  c.globalAlpha = 0.12;
  for (let i = 0; i < 46; i++) {
    const x = 1.3 * w * a[i][3],
      y = 1.3 * h * d[i][1];
    const r = 60 + 34 * b[i][2];
    oval(x, y, r, r * 0.55, '#9ff2dc', 1.5, i + 0.2 * clock, i + 2.4 + 0.2 * clock);
  }
  c.globalAlpha = 1;
  // The banks and the falls between two ponds.
  for (const base of [0, step]) {
    c.fillStyle = hour > 0.6 ? '#0a120d' : '#10190e';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * wide * 1.5, Y(base - 11));
      for (let i = 0; i <= 24; i++) {
        const y = -11 + i,
          edge = 3.2 + 5 * Math.exp(-((y / 7.1) ** 4)) + 0.2 * sin(2.3 * i + s);
        c.lineTo(X(s * edge), Y(base + y));
      }
      c.lineTo(s * wide * 1.5, Y(base + 13));
      c.fill();
    }
  }
  if (abs(Y(lip)) < 1.3 * h) {
    for (let i = 0; i < 44; i++) {
      const x = X(-3.2 + (6.4 * i) / 43);
      const long = (0.5 + 0.35 * sin(5 * i + 6 * clock)) * k;
      rect(x, Y(lip + 0.3), 0.11 * k, long + 0.4 * k, i % 3 ? '#8fa9b8cc' : '#324c60cc');
      oval(x, Y(lip - 0.8) + 9 * sin(i + 5 * clock), 26, 15, '#8ba2b066');
    }
  }
  if (moon > 0) {
    c.globalAlpha = moon;
    spot(X(0), Y(surface(cy) ? step : 0), 2.6 * k, '#8fb7ff88');
    oval(X(0), Y(surface(cy) ? step : 0), k, k, '#f1ecd6');
    c.globalAlpha = 1;
  }
  for (const [x, y, born, force] of tale.drops) {
    const age = tale.clock - born;
    if (age < 0 || age > 2.5) continue;
    c.globalAlpha = min(1, force) * (1 - age / 2.5);
    oval(X(x), Y(y), (0.1 + 1.25 * age) * k, (0.1 + 1.25 * age) * k, '#d5fff4', 3);
  }
  c.globalAlpha = 1;
  for (let i = 0; i < fry; i++) {
    const o = 8 * i,
      long = (i < 12 ? 1.02 : 0.46) * k;
    const x = X(small[o]),
      y = Y(small[o + 1]);
    if (abs(x) > wide || abs(y) > tall) continue;
    c.save();
    c.translate(x, y);
    c.rotate(-small[o + 3]);
    c.scale(long, long);
    const bend = (1 - 0.9 * sign) * 0.14 * sin(small[o + 4]);
    const width = i < 12 ? 0.1 : 0.17;
    c.beginPath();
    c.moveTo(0.5, 0);
    c.quadraticCurveTo(0.25, -1.6 * width, -0.25, bend * 0.4);
    c.lineTo(-0.5, bend - width);
    c.lineTo(-0.5, bend + width);
    c.lineTo(-0.25, bend * 0.4);
    c.quadraticCurveTo(0.25, 1.6 * width, 0.5, 0);
    c.fillStyle = sign > 0.5 ? '#d07a2a' : i % 3 ? '#8e9598' : '#a8351a';
    c.fill();
    c.restore();
  }
  const turn = (f, s) => {
    const n = clamp((s / reach) * (knots - 1), 0, knots - 1.001),
      i = Math.floor(n),
      q = n - i;
    const o = (f * knots + i) * 8;
    return (j) => mix(spine[o + j], spine[o + 8 + j], q);
  };
  // A point beside the back of a fish, on the paper.
  const beside = (f, s, side, more = 0, along = 0) => {
    const p = turn(f, s),
      l = Math.hypot(p(4), p(5)) || 1;
    const r = side * p(3) + more;
    return [X(p(0) - (p(5) / l) * r + (p(4) / l) * along), Y(p(1) + (p(4) / l) * r + (p(5) / l) * along)];
  };
  const shape = (color, ...points) => {
    c.beginPath();
    points.forEach((p) => c.lineTo(...p));
    c.fillStyle = color;
    c.fill();
  };
  // Pads lie over a fish and under a dragon.
  const flying = at(misc.grow) + at(misc.grow + 1) > 0.3;
  if (flying) pads();
  const order = tale.fish[0].grow > tale.fish[1].grow ? [1, 0] : [0, 1];
  for (const f of order) {
    const grow = at(misc.grow + f),
      calm = 1 - sign;
    const skin = f ? '#0c0c12' : '#cfcabd',
      flame = f ? '#c4461a' : '#a81c12';
    const fin = f ? '#7a4a2ab0' : '#a9b0b4b0';
    const wag = 0.2 * sin(4 * clock + f) + 0.2 * touch.part(1, 0.4, f * 0.5);
    if (calm > 0.05) {
      c.globalAlpha = calm;
      if (grow < 0.5)
        for (const s of [-1, 1])
          for (const [q, long] of [
            [0.25, 1],
            [0.6, 0.55],
          ])
            shape(
              fin,
              beside(f, q, s * 0.7),
              beside(f, q + 0.02, s, s * long, 0.12),
              beside(f, q + 0.12, s, s * long * (0.7 + wag)),
              beside(f, q + 0.09, s * 0.6),
            );
      const tail = grow > 0.5 ? '#ffb02e' : fin;
      for (const s of [-1, 1])
        shape(tail, beside(f, 0.96, 0), beside(f, 1.25, 0, s * (0.62 + wag)), beside(f, 1.13, 0));
      c.globalAlpha = 1;
    }
    if (grow > 0.3) {
      for (const q of [0.205, 0.615])
        for (const s of [-1, 1]) {
          const reachOut = 0.3 * sin(1.9 * clock + s + 9 * q);
          c.beginPath();
          c.moveTo(...beside(f, q, s * 0.6));
          c.quadraticCurveTo(...beside(f, q, s, s * 0.5, -0.4), ...beside(f, q, s, s * 0.85, 0.2 + reachOut));
          c.lineWidth = 0.17 * k;
          c.strokeStyle = '#d9983c';
          c.stroke();
          for (let j = -1; j < 2; j++)
            shape(
              '#fff3d8',
              beside(f, q, s, s * 0.8, 0.15 + reachOut),
              beside(f, q, s, s * (0.95 + 0.2 * j), 0.6 + reachOut),
              beside(f, q, s, s * 0.95, 0.2 + reachOut),
            );
        }
    }
    const outline = (from, to) => {
      c.beginPath();
      for (let i = from; i <= to; i++) c.lineTo(...beside(f, i / 48, 1));
      for (let i = to; i >= from; i--) c.lineTo(...beside(f, i / 48, -1));
      c.closePath();
    };
    c.save();
    outline(0, 48);
    c.fillStyle = skin;
    c.fill();
    c.clip();
    c.globalAlpha = calm;
    for (const [s, side] of spots) {
      const [x, y] = beside(f, s, side * 0.6);
      const r = (0.24 + 0.16 * abs(side) + 0.2 * grow) * k;
      oval(x, y, r, r * 0.8, flame);
    }
    c.globalAlpha = 0.5;
    for (let i = 10; i < 46; i++) {
      c.beginPath();
      c.moveTo(...beside(f, i / 48, 1));
      c.quadraticCurveTo(...beside(f, i / 48, 0, 0, 0.16), ...beside(f, i / 48, -1));
      c.lineWidth = 1.6 + 2 * m[i % 12] * (0.3 + grow);
      c.strokeStyle = f || grow > 0.3 ? '#e9ad4a' : '#d8c6ae';
      c.stroke();
    }
    c.restore();
    if (grow > 0.3)
      for (let i = 0; i < 40; i++) {
        const s = 0.06 + 0.022 * i,
          r = (1 - 0.6 * s) * grow;
        shape(
          i % 2 ? '#ff5a1f' : '#ffae2b',
          beside(f, s, 0, -0.08),
          beside(f, s + 0.03, 0, 0.14 * sin(i + 3 * clock), -0.42 * r),
          beside(f, s, 0, 0.08),
        );
      }
    // One spot on the crown, in the color of the other.
    const crown = beside(f, 0.179, 0),
      r = mix(0.26, half / 6.4, sign) * k * max(0, 1 - 2 * grow);
    oval(...crown, r, r, f ? '#c9c4b6' : '#8f1510');
    if (!f) {
      c.globalAlpha = sign;
      oval(...crown, r, r, '#17161f');
      c.globalAlpha = 1;
    }
    if (grow > 0.3) head(f, grow, skin, flame);
    else
      for (const s of [-1, 1]) {
        oval(...beside(f, 0.09, s * 0.85), 0.06 * k, 0.06 * k, '#4a2a10');
        oval(...beside(f, 0.09, s * 0.88), 0.045 * k, 0.045 * k, '#050508');
      }
  }
  function head(f, grow, skin, flame) {
    const p = turn(f, 0.02);
    c.save();
    c.translate(X(p(0)), Y(p(1)));
    c.rotate(-Math.atan2(p(5), p(4)));
    c.scale(1.25 * k * grow, 1.25 * k * grow);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const q = 0.25 + 0.24 * i + 0.1 * sin(3 * clock + i);
        shape(
          i % 2 ? '#ffae2b' : '#ff4a1c',
          [0, s * 0.2],
          [-0.9 * cos(q * 0.8) - 0.2, s * 0.9 * sin(q)],
          [-0.2, s * 0.42],
        );
      }
      c.lineCap = 'round';
      const branch = (width, ...points) => {
        c.beginPath();
        points.forEach(([x, y]) => c.lineTo(x, s * y));
        c.lineWidth = width;
        c.strokeStyle = '#f3d9a4';
        c.stroke();
      };
      branch(0.1, [-0.1, 0.17], [-0.45, 0.36], [-0.8, 0.5], [-1.2, 0.5]);
      branch(0.07, [-0.45, 0.36], [-0.62, 0.7]);
      branch(0.06, [-0.8, 0.5], [-1.1, 0.78]);
      c.beginPath();
      c.moveTo(0.95, s * 0.14);
      c.quadraticCurveTo(1.7, s * (0.5 + 0.1 * sin(2 * clock)), 0.5, s * 1.3);
      c.lineWidth = 0.035;
      c.strokeStyle = '#ffd98a';
      c.stroke();
    }
    c.beginPath();
    c.moveTo(1.06, 0);
    c.bezierCurveTo(1.05, 0.34, 0.7, 0.2, 0.42, 0.3);
    c.bezierCurveTo(0.2, 0.56, -0.3, 0.5, -0.5, 0.2);
    c.lineTo(-0.5, -0.2);
    c.bezierCurveTo(-0.3, -0.5, 0.2, -0.56, 0.42, -0.3);
    c.bezierCurveTo(0.7, -0.2, 1.05, -0.34, 1.06, 0);
    c.fillStyle = skin;
    c.fill();
    oval(-0.05, 0, 0.3, 0.2, flame);
    for (const s of [-1, 1]) {
      oval(0.96, s * 0.1, 0.05, 0.045, '#1a0d0d');
      oval(0.3, s * 0.27, 0.12, 0.12, '#b8330c');
      oval(0.32, s * 0.27, 0.03, 0.1, '#120b10');
      shape('#ffb53a', [0.46, s * 0.1], [0.12, s * 0.14], [-0.3, s * 0.66], [0.1, s * 0.36]);
    }
    c.restore();
  }
  if (!flying) pads();
  function pads() {
    for (const upper of [0, step])
      for (let i = 0; i < 20; i++) {
        const q = i % 4,
          f = Math.ceil(i / 4),
          lean = f * 2.49 + 2.9 * q;
        const x = X((q < 2 ? -5.6 : 5.6) + (0.78 + 0.15 * f) * cos(lean) + 0.2 * a[i][0]);
        const y = Y(
          upper + (q === 0 || q === 3 ? 2.9 : -2.9) + (0.78 + 0.15 * f) * sin(lean) + 0.2 * d[i][1],
        );
        if (abs(x) > wide || abs(y) > tall) continue;
        const r = (0.68 + 0.16 * b[i][2]) * k;
        c.beginPath();
        c.moveTo(x, y);
        c.arc(x, y, r, i, i + 5.95);
        c.closePath();
        c.fillStyle = hour > 0.6 ? '#0f211d' : '#17271a';
        c.fill();
        if (i % 4 === 0 && i < 9)
          for (let j = 0; j < 14; j++) {
            c.save();
            c.translate(x, y);
            c.rotate(2.4 * j + 0.1 * punch[1]);
            oval((0.34 - 0.012 * j) * k, 0, (0.3 - 0.01 * j) * k, 0.12 * k, j < 7 ? '#4d0c14' : '#7c2a2c');
            c.restore();
          }
      }
  }
}

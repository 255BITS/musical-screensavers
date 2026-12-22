import { random, smooth } from '../random.js';
import { spend } from '../gradual.js';
import { lay, stride } from './mosaic-lay.js';
import { beasts, stones } from './mosaic-beasts.js';
import { inner, spotSize, spots } from './mosaic-bug.js';
import { Tale, head } from './mosaic-tale.js';

const { sin, cos, max, hypot, floor, abs, PI } = Math;
const css = (hex, k = 1) =>
  'rgb(' + [16, 8, 0].map((s) => Math.min(255, Math.round(((hex >> s) & 255) * k))).join(' ') + ')';
const reds = ['#b8101c', '#d8241c', '#9c0c1c'],
  greens = ['#0b4a34', '#0f5d3e', '#0a3d2e'];

function* prepare(cache) {
  const rng = random(77);
  cache.stones = [];
  for (const one of Object.values(beasts).slice(1)) {
    const s = yield* lay(one.shapes(), 0.062, rng),
      rows = [];
    for (let k = 0; k < s.length; k += stride) {
      const [x, y, a, l, w, tone, light, joint, up] = s.subarray(k, k + stride);
      rows.push({ x, y, a, l, w, joint, up, tone: css(stones[tone], 0.75 + 0.25 * light) });
    }
    rows.sort((p, q) => p.up - q.up);
    cache.stones.push(rows);
  }
}

// The ladybird from above, in flat stones: near one of its spots, then all of it.
export function mosaic({ c, clock, w, h, design, punch, cache, oval, spot, colors }) {
  if (!cache.tale) {
    cache.tale = new Tale(random(floor(1e6 * abs(design[4] + 3 * design[9]))), design, false);
    cache.work = prepare(cache);
    cache.from = clock;
    cache.steps = cache.bed = 0;
    cache.waited = 9;
  }
  if (cache.work && spend(cache.work, 9)) cache.work = null;
  const { tale } = cache,
    goal = (clock - cache.from) * 30;
  if (goal > cache.steps + 6) cache.steps = floor(goal) - 6;
  while (cache.steps < goal) {
    const hit = max(0, punch[0] - cache.bed);
    cache.bed += 0.11 * (punch[0] - cache.bed);
    cache.waited += 1 / 30;
    const beat = hit > 0.12 && cache.waited > 0.34;
    if (beat) cache.waited = 0;
    cache.steps++;
    tale.step(1 / 30, { hit, beat });
  }
  const { R, T } = tale.camera(),
    near = smooth(9, 3, R),
    k = (h / 360) * (62 + 290 * near ** 2),
    open = tale.open;
  c.fillStyle = '#04120f';
  c.fillRect(-1.2 * w, -1.2 * h, 2.4 * w, 2.4 * h);
  c.lineCap = 'butt';
  c.save();
  c.scale(k, k);
  c.translate(-T[0] * near, (T[1] - 0.4) * near + 0.4);

  // The night it flies into: rows of stones round the moon.
  if (tale.high > 0) {
    for (let i = 1; i < 26; i++) {
      c.setLineDash([0.4, 0.07]);
      c.lineDashOffset = i * 0.37 + tale.flown * 0.02;
      const tone = i < 6 ? '#e8d29a' : i < 7 ? '#ffc04a' : ['#0b1a4c', '#10246a', '#14407c'][(i * 5) % 3];
      c.globalAlpha = tale.high;
      oval(2.6, -2.6, 0.42 * i, 0.42 * i, tone, 0.36);
    }
    c.globalAlpha = 1;
    c.setLineDash([]);
  }

  // The leaf slides by under it, and falls away when it flies.
  const size = max(0, 1 - 1.15 * tale.high);
  c.save();
  c.rotate(1.2 * tale.high);
  c.scale(size, size);
  const step = 0.42;
  for (let row = -22; row < 22; row++) {
    const j = row + floor(tale.way / step),
      y = (row - (tale.way / step - floor(tale.way / step))) * step;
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
  if (!tale.high) spot(0, 0.2, 5.4, '#000000a0');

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
      f = 0.45 * sin(2.3 * tale.way + PI * ((row + (i % 2)) % 2)),
      y = [-2, 0, 1.8][row];
    const reach = side * (4.9 - 1.6 * tale.high);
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
        [side * (1.9 + 0.2 * sin(tale.t)), -5.4],
      ],
      '#ffc04a',
      0.12,
    );
  if (open > 0)
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side * 0.3, -1.4);
      c.rotate(side * (1.2 * (1 - open) - 0.1 + 0.16 * sin(15 * tale.t)));
      oval(side * 3.6, 0, 3.5 * open, 1.25, '#7cc4f4b0');
      oval(side * 3.6, 0, 3.5 * open, 1.25, '#ffc04a', 0.1);
      c.restore();
    }
  oval(0, 0.2, 2.7, 3.1, '#3a1a4c');
  const swing = (side) => {
    c.translate(side * 0.4, -2.5);
    c.rotate(-side * 0.95 * open);
    c.translate(-side * 0.4, 2.5);
  };
  const ring = ([x, y], r, tone, wide, dash) => {
    c.setLineDash(dash ?? []);
    oval(x, -y, r, r, tone, wide);
    c.setLineDash([]);
  };
  for (const side of [-1, 1]) {
    c.save();
    swing(side);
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
    for (const { at } of spots) {
      oval(at[0], -at[1], spotSize, spotSize, '#ffc04a');
      oval(at[0], -at[1], inner, inner, '#081238');
      ring(at, inner + 0.07, '#f6e3bd', 0.06, [0.07, 0.07]);
      for (let i = 1; i < 12; i++) ring(at, 0.06 * i, i % 2 ? '#10246a' : '#0b1a4c', 0.05, [0.05, 0.012]);
    }
    c.restore();
    c.restore();
  }

  if (!open) {
    c.fillStyle = '#12060c';
    c.fillRect(-0.04, -0.85, 0.08, 4.5);
  }
  oval(0, -2.95, 2.05, 0.9, '#120b1c');
  oval(0, -3.7, 1.2, 0.8, '#120b1c');
  for (const side of [-1, 1]) {
    oval(side * 1.35, -2.95, 0.5, 0.62, '#f6e3bd');
    oval(side * 0.72, -4.1, 0.43, 0.43, '#fffaf0');
    oval(side * 0.76, -4.2, 0.25, 0.25, '#0a0710');
    oval(side * 0.7, -4.29, 0.08, 0.08, '#ffffff');
  }

  for (const b of tale.beasts) {
    const rows = cache.stones[b.i],
      s = tale.stand(b, [0, 1, 0], 1 / 30, [0, 0, 1]);
    if (!rows) continue;
    if (near > 0.7 && hypot(s.at[0] - T[0], s.at[1] - T[1]) > 2.6) continue;
    const mood = { t: tale.t + b.phase, hit: b.hit, look: b.look, go: s.go },
      side = Math.sign(s.at[0]),
      size = inner * 0.97 * (1 + 0.35 * s.lift) * (b.to === head ? 1.2 : 1);
    c.save();
    if (side && s.spot > 0 && s.spot < 7) swing(side);
    c.translate(s.at[0], -s.at[1]);
    c.scale(size, size);
    for (const q of rows) {
      const p = [q.x, q.y, q.a];
      Object.values(beasts)[b.i + 1].pose(p, q.joint, mood);
      const x = cos(p[2]),
        y = sin(p[2]);
      c.save();
      c.transform(x, -y, y, x, p[0], -p[1]);
      c.fillStyle = q.tone;
      c.fillRect(-0.46 * q.l, -0.46 * q.w, 0.92 * q.l, 0.92 * q.w);
      c.restore();
    }
    c.restore();
  }
  // The night sets into a picture with a rim of gold.
  if (tale.act.name === 'fly' && tale.stone > 0) {
    const r = 9 - 4.4 * tale.stone;
    oval(0, 0, r + 4, r + 4, '#b8101c', 7);
    oval(0, 0, r + 0.25, r + 0.25, '#ffc04a', 0.5);
    c.setLineDash([0.3, 0.3]);
    oval(0, 0, r + 0.25, r + 0.25, '#120b1c', 0.22);
    c.setLineDash([]);
  }
  tale.fresh = false;
  c.restore();
}

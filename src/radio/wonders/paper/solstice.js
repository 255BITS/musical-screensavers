import { random, smooth } from '../../../random.js';
import { grow } from '../solstice-tree.js';

const { sin, cos, abs, PI } = Math;
const wide = 1180,
  high = 470,
  unit = 425;

// The four seasons of the scene, flat. Top of the sky, middle, horizon, light,
// hills, ground, bark, leaves.
const year = [
  ['#111d4d', '#2751a8', '#a3b3e2', '#f4f8ff', '#5b78bd', '#d5e2fb', '#1d2444', ['#ffffff', '#cfe0ff']],
  [
    '#3a92b5',
    '#79c3c9',
    '#dcebd6',
    '#fffbe0',
    '#7fb7b0',
    '#4f9a3c',
    '#4a3a34',
    ['#f7a9ba', '#ffd9df', '#ee8fa6'],
  ],
  [
    '#96525c',
    '#ea9548',
    '#ffdf94',
    '#fff3c4',
    '#c99a4e',
    '#8c9a2a',
    '#6b4526',
    ['#3f7a1e', '#8fb52a', '#d8cb3c'],
  ],
  [
    '#2b1030',
    '#6d1f42',
    '#d5674a',
    '#ffc26b',
    '#7d2b42',
    '#a04b22',
    '#331a1e',
    ['#e0561b', '#f59a2a', '#b92e16'],
  ],
];

// The tree never changes, so each season of it is painted only once.
function portrait(tree, season, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  canvas.height = high;
  const c = canvas.getContext('2d');
  const [, , , , , ground, bark, leaves] = year[season];
  const { x, y, z, parent, load } = tree;
  const at = (i) => [wide / 2 + unit * x[i] * (1 + 0.1 * z[i]), high - 12 - unit * y[i]];
  c.lineCap = 'round';
  const pass = (color, lift, slim) => {
    c.strokeStyle = color;
    for (let k = 0; k < 7; k++) {
      c.beginPath();
      for (let i = 1; i < x.length; i++) {
        if (Math.min(6, Math.floor(Math.log2(load[i]) / 1.8)) !== k) continue;
        const [p, q] = at(parent[i]),
          [u, v] = at(i);
        if (slim < 1 && abs(u - p) < 0.4 * abs(v - q)) continue;
        const r = lift * 0.33 * 2 ** (0.88 * k);
        c.moveTo(p, q - r);
        c.lineTo(u, v - r);
      }
      c.lineWidth = slim * (0.9 + 0.62 * 2 ** (0.9 * k));
      c.stroke();
    }
  };
  pass(bark, 0, 1);
  if (season === 0) pass('#e8f0ff', 1, 0.42);
  const rng = random(seed);
  for (let i = 21; i < x.length; i++) {
    if (load[i] > 8 || (season === 0 ? rng() > 0.06 : rng() > (season === 3 ? 0.5 : 0.8))) continue;
    const [u, v] = at(i);
    const r = season === 0 ? 1.5 + 1.5 * rng() : 2.4 + 2.6 * rng();
    c.fillStyle = leaves[Math.floor(rng() * leaves.length)];
    c.globalAlpha = 0.86;
    c.beginPath();
    c.ellipse(
      u + 9 * (rng() - 0.5),
      v + 9 * (rng() - 0.5),
      r,
      r * (season === 0 ? 0.8 : 0.6),
      PI * rng(),
      0,
      2 * PI,
    );
    c.fill();
  }
  c.globalAlpha = 1;
  c.strokeStyle = ground;
  c.lineWidth = 2;
  c.beginPath();
  for (let i = 0; i < 260; i++) {
    const u = wide / 2 + 280 * (rng() + rng() - 1);
    c.moveTo(u, high);
    c.lineTo(u + 9 * (rng() - 0.5), high - 6 - 17 * rng());
  }
  c.stroke();
  return canvas;
}

export function solstice({
  c,
  w,
  h,
  t,
  clock,
  a,
  b,
  d,
  m,
  cache,
  design,
  gradient,
  rect,
  oval,
  spot,
  stroke,
  punch,
}) {
  const tree = (cache.tree ??= grow(random(Math.floor(1e6 * abs(design[0])) + 7), a));
  const paint = (season) => ((cache.seasons ??= [])[season] ??= portrait(tree, season, 5 + season));
  const hand = design[3] > 0 ? 1 : -1;
  const x = 90 * hand,
    sun = x - hand * 270,
    W = 1.6 * Math.max(w, h),
    H = 1.6 * Math.max(w, h);
  // Winter over summer, then spring over autumn. In between the world turns over.
  const phase = clock % 72,
    pair = phase < 40 ? 0 : 1;
  const roll = PI * (Math.floor(clock / 72) + smooth(18, 28, phase));
  c.rotate(roll);
  for (const side of [0, 1]) {
    const season = pair + 2 * side,
      [top, mid, low, light, hill, ground, , leaves] = year[season];
    const wet = smooth(-0.3, 0.8, side ? cos(roll) : -cos(roll));
    c.save();
    if (side) c.scale(1, -1);
    c.beginPath();
    c.rect(-W, -H, 2 * W, H + 0.5);
    c.clip();
    rect(-W, -H, 2 * W, H, gradient(0, -460, 0, 0, top, mid, low));
    spot(sun, -215, 330, light + '88');
    oval(sun, -215, 58, 58, light);
    if (season % 3 === 0)
      for (let i = 0; i < 120; i++)
        rect(1100 * a[i][1] + 420 * b[i][0], -110 - 420 * abs(d[i][2]), 2, 2 + 2 * m[i % 12], '#ffffffb0');
    for (let k = 0; k < 2; k++) {
      c.beginPath();
      c.moveTo(-W, 0);
      for (let i = 0; i <= 64; i++) {
        const u = -W + (W * i) / 32;
        const peak = k ? 20 + 12 * b[i][1] : 48 + 62 * abs(a[i][2] + a[i][3]);
        c.lineTo(u, -peak);
        if (season === 0 && !k) c.lineTo(u + W / 90, -peak * 0.72);
      }
      c.lineTo(W, 0);
      c.fillStyle = hill + (k ? '' : '9a');
      c.fill();
    }
    oval(x, 6, 290, 17, ground);
    // Slices of the picture slide past each other where it lies in the water.
    const picture = paint(season),
      rows = wet > 0.02 ? 47 : 1,
      tall = high / rows;
    for (let i = 0; i < rows; i++) {
      const deep = 1 - (i + 0.5) / rows;
      const slide =
        wet * (2 + 7 * deep) * sin(deep * 31 + 2.3 * t) * (0.35 + stroke.part(0, deep, 0.3) + 0.5 * punch[0]);
      c.drawImage(
        picture,
        0,
        i * tall,
        wide,
        tall,
        x - wide / 2 + slide,
        i * tall - high + 4,
        wide,
        tall + 0.7,
      );
    }
    for (let i = 0; i < 90; i++) {
      const k = side * 100 + i,
        fall = (0.5 + 0.5 * b[k][0] + (0.035 + 0.02 * abs(d[k][1])) * t + i * 0.618) % 1;
      const u = 780 * a[k][2] + 330 * b[k][3] + 24 * sin(3 * fall + i),
        glow = season === 2;
      if (glow)
        spot(
          x + 0.6 * u,
          -20 - 190 * ((i * 0.618) % 1) + 12 * sin(t + i),
          10,
          '#ffe27a' + (sin(1.3 * t + i) > 0 ? 'ee' : '40'),
        );
      else oval(u, -h * (1 - fall), 2.7, season ? 1.7 : 2.7, leaves[i % leaves.length]);
    }
    c.restore();
    // Rings on the water, one for each voice.
    if (wet > 0.5)
      for (let i = 0; i < 7; i++) {
        const age = (0.23 * t + i * 0.618) % 1,
          y = (side ? 1 : -1) * (45 + 48 * i);
        c.globalAlpha = (1 - age) * (0.2 + 0.7 * m[i]);
        oval(
          620 * a[i][0] + 260 * d[i][1],
          y,
          (20 + 150 * age) * (0.6 + i / 7),
          (4 + 26 * age) * (0.6 + i / 7),
          light,
          2,
        );
        c.globalAlpha = 1;
      }
  }
}

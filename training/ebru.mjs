// What the marbler's needle should draw, for ebru.py: the solid outline of each
// learned figure as a small picture. A second mask holds the green parts.
//   node training/ebru.mjs build/ebru
import { mkdirSync, writeFileSync } from 'node:fs';
import { silhouette, ROWS } from '../src/radio/wonders/silhouette.js';
import { models } from '../tests/load.mjs';

const folder = process.argv[2] ?? 'build/ebru';
const width = 320,
  height = 180;
// name, figure, height of the figure on a sheet two units tall, middle
const wanted = [
  ['horse', 'steeda', 1.45, -0.02],
  ['pegasus', 'pegasus', 1.62, 0],
  ['swan', 'swana', 1.5, -0.02],
  ['moth', 'moth', 1.5, 0],
  ['hare', 'hare', 1.45, 0],
  ['stag', 'staga', 1.62, 0],
];
mkdirSync(folder, { recursive: true });
const save = (name, test) => {
  const mask = new Uint8Array(width * height);
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      let sum = 0;
      for (let k = 0; k < 9; k++) {
        const x = ((i + ((k % 3) + 0.5) / 3) / width - 0.5) * 3.5556,
          y = 1 - ((j + (Math.floor(k / 3) + 0.5) / 3) / height) * 2;
        sum += test(x, y) ? 1 : 0;
      }
      mask[j * width + i] = (sum * 255) / 9;
    }
  writeFileSync(`${folder}/${name}.pgm`, Buffer.concat([Buffer.from(`P5 ${width} ${height} 255\n`), mask]));
};
function solid(figure, tall, middle) {
  const rows = silhouette(models.nets[figure]);
  let left = Infinity,
    right = -Infinity;
  for (const row of rows)
    for (const x of row) {
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  const scale = Math.min(tall / 2, 2.7 / (right - left));
  return (x, y) => {
    const r = Math.floor((0.5 + (0.5 * (y - middle)) / scale) * ROWS);
    if (r < 0 || r >= ROWS) return false;
    const at = x / scale + (left + right) / 2;
    let n = 0;
    for (const edge of rows[r]) if (edge < at) n++;
    return n % 2 === 1;
  };
}
// A brush that changes its width along a smooth line through [x, y, radius].
function brush(...points) {
  const dots = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map(
      (k) => points[Math.max(0, Math.min(points.length - 1, k))],
    );
    for (let j = 0; j < 40; j++) {
      const t = j / 40;
      dots.push(
        a.map(
          (_, k) =>
            b[k] +
            0.5 *
              t *
              (c[k] -
                a[k] +
                t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k]))),
        ),
      );
    }
  }
  return (x, y) => dots.some(([u, v, r]) => (x - u) ** 2 + (y - v) ** 2 < r * r);
}
const either =
  (...tests) =>
  (x, y) =>
    tests.some((test) => test(x, y));

for (const [name, figure, tall, middle] of wanted) save(name + '-0', solid(figure, tall, middle));

save('tulip-0', solid('tulip', 0.98, 0.38));
save(
  'tulip-1',
  either(
    brush([0, -0.14, 0.03], [0.02, -0.5, 0.03], [0, -0.9, 0.035]),
    brush([0, -0.9, 0.03], [-0.34, -0.62, 0.1], [-0.62, -0.28, 0.06], [-0.76, -0.02, 0.012]),
    brush([0, -0.9, 0.03], [0.36, -0.68, 0.1], [0.68, -0.4, 0.06], [0.88, -0.2, 0.012]),
  ),
);
save(
  'peacock-0',
  either(
    // The train sweeps down to the left and lifts at its end.
    brush(
      [0.42, 0.02, 0.16],
      [0.05, -0.12, 0.23],
      [-0.45, -0.38, 0.29],
      [-0.98, -0.52, 0.25],
      [-1.42, -0.42, 0.06],
    ),
    brush(
      [0.36, 0, 0.2],
      [0.62, 0.08, 0.25],
      [0.8, 0.26, 0.17],
      [0.86, 0.5, 0.085],
      [0.88, 0.7, 0.075],
      [0.95, 0.79, 0.06],
      [1.12, 0.74, 0.014],
    ),
    brush([0.62, -0.1, 0.06], [0.6, -0.4, 0.028], [0.62, -0.72, 0.024], [0.74, -0.76, 0.018]),
    brush([0.9, 0.84, 0.02], [0.84, 0.96, 0.024]),
  ),
);

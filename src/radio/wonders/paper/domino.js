import { clamp, mix, smooth } from '../../../random.js';
import { finish, spend } from '../../../gradual.js';
import { COLS, FINE, ROWS, frame, grain, painting, roseWindow, sealOf, sheet, titles } from '../domino-pictures.js';

const { sin, cos, abs, floor, round, PI } = Math;
// Pixels per domino on the boards, how much the table and an upright domino
// are shortened from up here, and the length of a domino.
const fine = 12,
  deep = 0.84,
  tall = 0.62,
  long = 1.18;
const cycle = 18;
const line = 64;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const board = () =>
  Object.assign(document.createElement('canvas'), { width: COLS * fine, height: round(ROWS * fine * deep) });

function standing() {
  const canvas = board(),
    c = canvas.getContext('2d');
  const seal = sealOf(0.3);
  c.fillStyle = '#0b0708';
  c.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const [px, py] = [x * fine, y * fine * deep];
      c.fillStyle = '#1d1412';
      c.fillRect(px + 0.7, py + 3.6, fine - 1.4, 5);
      const leaf = 0.22 + (0.7 * seal[4 * (y * COLS + x)]) / 255 + 0.04 * ((x * 7 + y * 3) % 3);
      c.fillStyle = `rgb(${round(214 * leaf)},${round(150 * leaf)},${round(66 * leaf)})`;
      c.fillRect(px + 0.7, py, fine - 1.4, 3.8);
    }
  return canvas;
}

function fallen(sheet) {
  const canvas = board(),
    c = canvas.getContext('2d');
  c.drawImage(sheet, 0, 0, canvas.width, canvas.height);
  // The seams between the stones.
  c.fillStyle = '#05030680';
  for (let x = 0; x <= COLS; x++) c.fillRect(x * fine - 0.6, 0, 1.2, canvas.height);
  c.fillStyle = '#05030690';
  for (let y = 0; y <= ROWS; y++) c.fillRect(0, y * fine * deep - 0.6, canvas.width, 1.2);
  return canvas;
}

// The opening window fits on two samples per stone. Painting the full
// engravings synchronously here would block the first frame of the crossing.
function opening(brush) {
  const scale = 2;
  const c = sheet(scale);
  finish(roseWindow(c, brush, scale));
  frame(c);
  return { cells: grain(c, scale), flat: fallen(c.canvas) };
}

// Work on the next plate while we show the finished one. Cache the flat
// image and face colors only, so the full engraving can be collected.
function* prepare(album, name, brush, colors) {
  const cells = yield* painting(name, 1 + titles.indexOf(name), brush, colors.map(rgb));
  const c = sheet(FINE);
  const image = c.createImageData(COLS * FINE, ROWS * FINE);
  image.data.set(cells.art);
  c.putImageData(image, 0, 0);
  album.set(name, { cells: cells.slice(), flat: fallen(c.canvas) });
}

export function domino({ c, cache, clock, meter, a, b, d, m, v, w, h, colors, rect, spot, gradient }) {
  const dt = clamp(clock - (cache.last ?? clock), 0, 0.2);
  cache.last = clock;
  if (!cache.album) {
    cache.up = standing();
    cache.album = new Map([['rosace', opening(b[0])]]);
    const rest = titles.filter((name) => name !== 'rosace');
    const pivot = floor(abs(a[0][0]) * 7) % rest.length;
    cache.order = ['rosace', ...rest.slice(pivot), ...rest.slice(0, pivot)];
    cache.time = 0.47 * cycle;
  }
  const turn = floor(cache.time / cycle);
  const next = cache.order[(turn + 1) % cache.order.length];
  const phase = cache.time / cycle - turn;
  // A wave already under way should land before it comes to rest.
  const parked = phase >= 0.32 && phase <= 0.53;
  const pace = parked ? meter.activity : mix(0.65, 1, meter.activity);
  if (!cache.album.has(next) && pace > 0) {
    cache.work ??= prepare(cache.album, next, b[0], colors);
    if (spend(cache.work, 5)) cache.work = null;
  }
  const limit = cache.album.has(next) ? Infinity : (turn + 1) * cycle - 1e-6;
  const t = (cache.time = Math.min(limit, cache.time + dt * pace));
  const index = floor(t / cycle);
  const at = t / cycle - index;
  const { cells, flat } = cache.album.get(cache.order[index % cache.order.length]);

  rect(-w - 260, -h - 220, 2 * w + 520, 2 * h + 440, gradient(-w, -h, w, h, '#3a130d', '#260c0b', '#0d0508'));
  for (let i = 0; i < 46; i++) {
    const y = mix(-h - 190, h + 190, (i + 0.5) / 46);
    c.strokeStyle = i % 3 ? '#14060650' : '#8a3a1c2c';
    c.lineWidth = 3 + 5 * abs(b[i][0]);
    c.beginPath();
    for (let k = 0; k <= 24; k++)
      c.lineTo(mix(-w - 260, w + 260, k / 24), y + 15 * sin(k * 0.4 + 2.4 * a[i][1] + i * 0.31));
    c.stroke();
  }
  spot(-0.5 * w, -0.8 * h, 1.1 * w, '#ff9a4a30');

  const size = Math.min((1.8 * w) / COLS, (1.52 * h) / (ROWS * deep));
  const [wide, high] = [COLS * size, ROWS * deep * size];
  const [left, top] = [-wide / 2, -high / 2 - 0.05 * h];
  c.fillStyle = '#0a030860';
  c.fillRect(left + 10, top + 12, wide, high);
  const brass = 1.3 * size;
  c.strokeStyle = '#9a6a2a';
  c.lineWidth = 3;
  c.strokeRect(left - brass, top - brass, wide + 2 * brass, high + 2 * brass);

  // The front runs down the board and back up again. It is never straight, and
  // the low notes push it.
  const run = at < 0.5 ? smooth(0, 0.3, at) : 1 - smooth(0.54, 0.86, at);
  const band = 7;
  for (let x = 0; x < COLS; x++) {
    const bend = 9 * sin(x * 0.045 + 1.7 * v[3]) + 5 * sin(x * 0.11 + 2 * a[1][1]) + 5 * (m[x % 12] - 0.4);
    const front = mix(-26, ROWS + 26 + band, run) + bend * sin(PI * clamp(run, 0, 1));
    const from = clamp(floor(front - band), 0, ROWS),
      to = clamp(floor(front) + 1, 0, ROWS);
    const px = left + x * size;
    const cut = (from) => round(from * fine * deep);
    const strip = (image, y0, y1) => {
      const [p, q] = [cut(y0), cut(y1)];
      if (q > p)
        c.drawImage(
          image,
          x * fine,
          p,
          fine,
          q - p,
          px,
          top + (p / fine) * size,
          size + 0.4,
          ((q - p) / fine) * size,
        );
    };
    strip(flat, 0, from);
    strip(cache.up, to, ROWS);
    if (to <= from) continue;
    rect(px, top + from * deep * size, size + 0.4, (to - from) * deep * size, '#120c12');
    // Only the dominoes in the front are drawn one by one.
    for (let y = from; y < to; y++) {
      const fall = clamp((front - y) / band, 0, 1) ** 1.6 * 0.5 * PI;
      const foot = top + (y + 0.12) * deep * size;
      const tip = long * size * (sin(fall) * deep - cos(fall) * tall);
      const k = 4 * (y * COLS + x),
        light = 0.35 + 0.65 * sin(fall) + 0.3 * sin(2 * fall);
      const part = (j) => Math.min(255, round(cells[k + j] * light));
      rect(
        px + 0.05 * size,
        Math.min(foot, foot + tip),
        0.9 * size,
        Math.max(0.24 * size, abs(tip)),
        tip < 0 ? '#2a1d18' : `rgb(${part(0)},${part(1)},${part(2)})`,
      );
      rect(px + 0.05 * size, foot + tip - 0.16 * size, 0.9 * size, 0.3 * size, '#8a6430');
    }
  }

  // While the picture waits, a line of bigger dominoes falls in front of it, and
  // its last one starts the next wave.
  const last = mix(-6, line + 4, smooth(0.54, 1, at));
  const base = top + high + 0.5 * (h - top - high) + 14;
  const step = (1.84 * w) / line;
  for (let i = 0; i < line; i++) {
    const u = i / (line - 1);
    // They stand up again behind the wave.
    const back = clamp((at / 0.4) * line * 1.2 - i, 0, 8) / 8;
    const down = at < 0.5 ? 1 - smooth(0, 1, back) : clamp((last - i) / 5, 0, 1) ** 1.7;
    const lean = 1.2 * down;
    const x = mix(0.92, -0.92, u) * w,
      y = base + 0.028 * h * sin(u * 9 + d[0][0]);
    const [p, q] = [-sin(lean) * step * 2.3, -cos(lean) * step * 2.3];
    const thick = 0.42 * step;
    const [ex, ey] = [thick * cos(lean), -thick * sin(lean)];
    const color = i % 9 === 4 ? '#a8742e' : i % 2 ? '#b39c74' : '#2a1f22';
    c.fillStyle = '#0a030858';
    c.beginPath();
    c.ellipse(x + 0.4 * p + 6, y + 3, 0.7 * step + 0.5 * abs(p), 5, 0, 0, 2 * PI);
    c.fill();
    const quad = (fill, ...pts) => {
      c.fillStyle = fill;
      c.beginPath();
      for (const [m, n] of pts) c.lineTo(m, n);
      c.fill();
    };
    const near = [0.5 * step, 0.34 * step];
    const shift = (pt) => [pt[0] + near[0], pt[1] + near[1]];
    const four = [
      [x, y],
      [x + p, y + q],
      [x + p + ex, y + q + ey],
      [x + ex, y + ey],
    ];
    quad('#2b1518', four[0], four[1], shift(four[1]), shift(four[0]));
    quad(color, ...four.map(shift));
    quad(i % 2 ? '#d8c49a' : '#5a4636', four[1], four[2], shift(four[2]), shift(four[1]));
    quad('#00000040', four[2], four[3], shift(four[3]), shift(four[2]));
  }
}

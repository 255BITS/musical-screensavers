// The animals and their eyes, cut from paper.
import { clamp, mix, smooth, TAU } from '../random.js';
import { finish, spend } from '../gradual.js';
import { beast, eyes, stride } from './iris-beasts.js';

const works = [],
  made = [];
// The head is laid out while only its eye is seen.
function ready(i, now) {
  if (made[i]) return made[i];
  works[i] ??= (function* () {
    const one = yield* beast(i),
      order = Array.from({ length: one.count }, (_, k) => k),
      { rows } = one;
    order.sort((a, b) => rows[a * stride + 2] - rows[b * stride + 2]);
    const tints = order.map((k) => {
      const a = k * stride;
      const light = 0.75 + 0.35 * rows[a + 9] - 0.3 * rows[a + 8];
      return `rgb(${[16, 17, 18].map((j) => Math.round(255 * clamp(light * rows[a + j]) ** 0.4545)).join()})`;
    });
    made[i] = { ...one, order, tints };
  })();
  if (now) finish(works[i]);
  else spend(works[i], 6);
  return made[i];
}
const css = (c, light = 1) =>
  `rgb(${c
    .toArray()
    .map((x) => Math.round(255 * clamp(light * x) ** 0.4545))
    .join()})`;

function eye(c, { iris, sea }, i, wide, blink, t, touch, round) {
  const disc = (r, tint) => {
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.fillStyle = tint;
    c.fill();
  };
  disc(1.12, '#0b0506');
  disc(1, css(iris[2]));
  for (const [r, n, tint, k] of [
    [0.97, 46, css(iris[1]), 0],
    [0.8, 34, css(iris[0]), 1],
  ]) {
    c.beginPath();
    for (let j = 0; j <= 2 * n; j++) {
      const a = (TAU * (j + 0.5 * k)) / (2 * n),
        far = j & 1 ? r - 0.24 : r + 0.05 * touch.part(k, 0.5, a / TAU);
      c.lineTo(far * Math.cos(a), far * Math.sin(a));
    }
    c.fillStyle = tint;
    c.fill();
  }
  const slit = mix(i === 2 ? 0.35 : 0.6, 1, round);
  c.beginPath();
  c.ellipse(0, 0, wide * slit, wide * (2 - slit), 0, 0, TAU);
  c.fillStyle = '#050305';
  c.fill();
  c.save();
  c.translate(-0.5, 0.52);
  c.rotate(-0.35);
  c.fillStyle = '#fffaf0';
  for (const x of [-0.15, 0.01]) for (const y of [-0.17, 0.01]) c.fillRect(x, y, 0.14, 0.16);
  c.restore();
  if (blink > 0.02) {
    c.beginPath();
    c.arc(0, 0, 1.12, 0, TAU);
    c.save();
    c.clip();
    c.fillStyle = css(sea[1], 1.3);
    c.fillRect(-1.2, 1.2 - 2.4 * blink, 2.4, 2.4);
    c.restore();
  }
}
function head(c, one, half, x0, y0, k) {
  const { rows, order, tints } = one;
  for (let j = 0; j < order.length; j++) {
    const a = order[j] * stride,
      x = rows[a],
      y = rows[a + 1],
      long = rows[a + 3];
    if (Math.abs(x - x0) > 1.9 * half + long || Math.abs(y - y0) > half + long) continue;
    const dx = rows[a + 4] * long,
      dy = rows[a + 5] * long,
      l = Math.hypot(dx, dy) || 1,
      wide = 1.25 * rows[a + 7],
      nx = (-dy / l) * wide,
      ny = (dx / l) * wide;
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(
      x + 0.2 * dx + nx,
      y + 0.2 * dy + ny,
      x + 0.8 * dx + nx,
      y + 0.8 * dy + ny,
      x + dx,
      y + dy,
    );
    c.bezierCurveTo(x + 0.8 * dx - nx, y + 0.8 * dy - ny, x + 0.2 * dx - nx, y + 0.2 * dy - ny, x, y);
    c.fillStyle = tints[j];
    c.fill();
    if (k) c.stroke();
  }
}
export function iris({ stroke: touch, c, t, a, m, design, w, h }) {
  const time = t / 20,
    lap = Math.floor(time),
    k = time - lap;
  // The chameleon and the dragon take turns; the owl between them rests.
  const first = Math.floor(2 * clamp(0.5 + 0.35 * design[2], 0, 0.999));
  const i = 2 * ((first + lap) % 2),
    other = 2 - i;
  const back = lap ? 1 : smooth(0.14, 0.34, k),
    dive = smooth(0.72, 1, k);
  const now = ready(i, back > 0 || lap > 0),
    next = ready(other, dive > 0);
  const aspect = w / h,
    wider = Math.max(1, 1.6 / aspect),
    floor = (0.97 * 0.6) / Math.hypot(1, aspect);
  const wide = mix(0.36 + 0.12 * m[0] + 0.02 * a[4][1], 0.6, smooth(0.66, 0.8, k));
  c.save();
  if (!now) {
    // Before its head is there, only the eye.
    c.scale(h / 2.04, -h / 2.04);
    eye(c, eyes[i], i, wide, 0, t, touch, 0);
    c.restore();
    return;
  }
  const draw = (one, which, half, fx, fy, wink, round) => {
    c.save();
    c.scale(h / 2 / half, -h / 2 / half);
    c.translate(-fx, -fy);
    const sky = c.createLinearGradient(0, -8, 0, 8);
    sky.addColorStop(0, css(one.sea[which === 0 ? 0 : 1]));
    sky.addColorStop(1, css(one.sea[which === 0 ? 1 : 0]));
    c.fillStyle = sky;
    c.fillRect(-40, -30, 80, 60);
    if (which < 2) {
      c.beginPath();
      c.arc(which ? 7 : -6, which ? 2.6 : 4, 1.6, 0, TAU);
      c.fillStyle = css(one.sea[2]);
      c.fill();
    }
    c.lineWidth = 0.02;
    c.strokeStyle = '#0005';
    head(c, one, half, fx, fy, true);
    for (const x of one.twin ? [one.twin, 0] : [0]) {
      c.save();
      c.translate(x, 0);
      eye(c, one, which, x ? Math.min(wide, 0.5) : wide, wink, t, touch, round);
      c.restore();
    }
    c.restore();
  };
  const [fx, fy, far] = now.frame,
    whole = far * wider;
  const half = Math.exp(mix(mix(Math.log(1.02), Math.log(whole), back), Math.log(floor), dive)),
    q = clamp((half - floor) / (whole - floor));
  const wink = dive ? 0 : clamp(24 * Math.sin(t * 1.1 + 2) - 23);
  draw(now, i, half, fx * q, fy * q, back * wink, dive ? 1 : 0);
  if (dive > 0) {
    // In the pupil is the next one.
    c.beginPath();
    c.arc((-fx * q * h) / 2 / half, (fy * q * h) / 2 / half, (wide * h) / 2 / half, 0, TAU);
    c.clip();
    c.translate((-fx * q * h) / 2 / half, (fy * q * h) / 2 / half);
    const [x, y, size] = next.frame;
    draw(next, other, (size * wider * half) / floor, x, y, 0, 0);
  }
  c.restore();
}

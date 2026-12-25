import { TAU, clamp, mix, smooth } from '../random.js';
import { figures, glaze } from './vitrail-art.js';
import { beasts } from './vitrail-beasts.js';
import { visit } from './vitrail-cat.js';
import { eye as slit } from './vitrail-lion.js';

const { sin, cos, exp, log, abs, floor } = Math;
const start = 3.4,
  long = 26,
  names = ['peacock', 'owl', 'lion'],
  ink = '#06050a';
const coats = [
  ['#0b5a40', '#0e5c78', '#3c1468'],
  ['#b32a0c', '#d86a10', '#6e0c20'],
  ['#6d35c8', '#a873e6', '#e7a8d8'],
];
const tips = [
  (f) => 1.2 - 0.85 * abs(f) - 2.3 * f * f,
  (f) => 1.55 - 2.7 * abs(f) ** 0.86,
  (f) => 1 - 2.6 * f * f - 3 * f ** 4,
];

// The rings of one creature, from the rim in: each lies over the one outside.
function wheel(c, { kind, around, step }, size, rim, lit) {
  const at = (v, a) => {
    const r = size * exp(step * v);
    return [r * cos(a), -r * sin(a)];
  };
  const last = Math.min(rim, Math.ceil(log(1700 / size) / step) + 1),
    first = floor(log(9 / size) / step);
  c.lineJoin = 'round';
  for (let n = last; n >= first; n--) {
    const r = size * exp(step * n);
    c.lineWidth = clamp(0.012 * r, 0.6, 5);
    c.strokeStyle = ink;
    for (let k = 0; k < around; k++) {
      const mid = k - (n & 1) / 2,
        angle = (f) => ((mid + f) * TAU) / around;
      c.beginPath();
      c.moveTo(...at(n - 1.6, angle(0)));
      for (let i = -5; i <= 5; i++) {
        const f = i / 10,
          lean = kind === 1 ? 0.09 * sin(2.4 * k + n) : 0;
        c.lineTo(...at(n + tips[kind](f), angle(f + lean * (1 - 2 * abs(f)))));
      }
      c.closePath();
      c.fillStyle = coats[kind][(k + 2 * (n & 1)) % 3];
      c.globalAlpha = 1;
      c.fill();
      c.stroke();
      if (r < 26) continue;
      const [x, y] = at(n + 0.42, angle(0)),
        turned = -angle(0);
      if (kind === 0)
        for (const [s, tint] of [
          [0.125, '#a8641a'],
          [0.1, '#0f5a3a'],
          [0.082, '#1450a8'],
          [0.044, '#1a0616'],
        ]) {
          c.beginPath();
          // Pointed at both ends, like the panes of the window.
          const [u, v] = [1.7 * s * r, 1.9 * s * r],
            [ax, ay] = [Math.cos(turned), Math.sin(turned)];
          c.moveTo(x - u * ax, y - u * ay);
          c.quadraticCurveTo(x - v * ay, y + v * ax, x + u * ax, y + u * ay);
          c.quadraticCurveTo(x + v * ay, y - v * ax, x - u * ax, y - u * ay);
          c.fillStyle = tint;
          c.fill();
        }
      else {
        c.beginPath();
        c.moveTo(...at(n - 0.4, angle(0)));
        for (let i = 1; i < 6; i++) c.lineTo(...at(n - 0.4 + 0.28 * i, angle(0.07 * sin(1.7 * i))));
        c.strokeStyle = kind === 1 ? '#ffd24a' : '#f3d6ff';
        c.lineWidth = 0.035 * r;
        c.stroke();
        c.lineWidth = clamp(0.012 * r, 0.6, 5);
        c.strokeStyle = ink;
      }
      c.globalAlpha = 0.3 * lit[k % 12];
      c.fillStyle = '#fff3cf';
      c.beginPath();
      c.arc(x, y, 0.1 * r, 0, TAU);
      c.fill();
    }
  }
  c.globalAlpha = 1;
}

const disc = (c, x, y, r) => {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
};

// The same flight in flat colors: down the tunnel, back out, into an eye.
export function vitrail({ c, clock, t, w, h, design, lightBands, punch, cache, spot, rect, gradient }) {
  const first = floor(3 * clamp(0.5 + 0.4 * design[8], 0, 0.99));
  const turn = floor(clock / long),
    age = clock - turn * long;
  const now = names[(first + turn) % 3],
    next = names[(first + turn + 1) % 3];
  const beast = beasts[now],
    { at, reach, size, window, frame } = figures[now];
  const wide = log((0.63 * 450) / frame),
    near = start + log(450);
  // The cat comes in, sits down, and we come down behind it.
  const seat = age > 10 ? visit(Math.min(age, 22.4) - 10, turn % 2 ? 1 : -1, 9.6, 0.4 * punch[0]) : null,
    down = beast.kind === 2 ? 0 : smooth(16.2, 19, age),
    close = 0.32 * down,
    size_ = mix(0.62, 2.2, down),
    foot = mix(-1.42, 0.03 - 0.79 * 2.2, down);
  const stand = seat && seat.x * (1 - down) - seat.pose.head[0] * size_ * down;
  let eye = beast.eye;
  if (seat && beast.kind < 2) {
    const [ex, ey] = seat.pose.eyes[turn % 2 ? 1 : 0];
    eye = [
      window[0] + frame * (stand + size_ * ex),
      window[1] + frame * (foot + size_ * ey),
      frame * size_ * 0.028,
    ];
  }
  let zoom, middle, grown;
  const home = [window[0], window[1] - mix(0.5, 0.1, down) * frame];
  if (age < 6) {
    const flown = 0.52 * age;
    zoom = near + (flown % (2 * beast.step));
    middle = [0, 0];
    grown = 0;
  } else if (age < 22.4) {
    const k = smooth(6, 10, age);
    zoom = mix(near + ((0.52 * 6) % (2 * beast.step)), wide, k) + close;
    const far = smooth(near, wide, zoom);
    middle = home.map((x) => x * far);
    grown = smooth(7.6, 9.8, age);
  } else {
    const k = clamp((age - 22.4) / 3.6);
    zoom = mix(wide + close, log((1.1 * Math.hypot(w, h)) / eye[2]), k * k);
    const out = exp(wide + close - zoom) * (1 - smooth(0, 0.72, k));
    middle = [0, 1].map((i) => eye[i] - out * (eye[i] - home[i]));
    grown = 1;
  }
  const k = exp(zoom);
  rect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h, gradient(0, -h, 0, h, '#15122c', '#231c3c', '#0a0814'));
  const drift = age < 22.4 ? 1 - smooth(near, wide, zoom) : 0;
  c.save();
  c.translate(-k * middle[0] + 90 * drift * sin(0.31 * t), k * middle[1] + 60 * drift * cos(0.37 * t));
  c.rotate(0.05 * t * drift);
  const shown = age > 6;
  if (shown) {
    // The floor, and the light of the window on it.
    const under = -k * window[1] + 1.17 * k * frame;
    rect(-9 * k * frame, under, 18 * k * frame, 9 * k * frame, '#0d0a18');
    c.save();
    c.translate(k * window[0], under + 0.42 * k * frame);
    c.scale(1, 0.24);
    spot(0, 0, 1.4 * k * frame, coats[beast.kind][1] + '88');
    c.restore();
    const x = k * window[0],
      y = -k * window[1],
      r = k * frame;
    // Two tall windows, the stone ring and a border of small squares.
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(x + s * 1.38 * r, y + 0.86 * r);
      c.lineTo(x + s * 1.38 * r, y - 0.3 * r);
      c.quadraticCurveTo(x + s * 1.45 * r, y - 0.7 * r, x + s * 1.72 * r, y - 0.82 * r);
      c.quadraticCurveTo(x + s * 1.99 * r, y - 0.7 * r, x + s * 2.06 * r, y - 0.3 * r);
      c.lineTo(x + s * 2.06 * r, y + 0.86 * r);
      c.closePath();
      c.fillStyle = '#123a8c';
      c.fill();
      c.strokeStyle = '#4a4460';
      c.lineWidth = 0.05 * r;
      c.stroke();
      for (let i = 0; i < 4; i++) {
        disc(c, x + s * 1.72 * r, y + (0.63 - 0.4 * i) * r, 0.17 * r);
        c.fillStyle = ['#e23a5a', '#18b4cf', '#ffae2a'][(i + (s > 0 ? 1 : 0)) % 3];
        c.fill();
      }
    }
    spot(x, y, 1.5 * r, coats[beast.kind][1] + '66');
    disc(c, x, y, 1.09 * r);
    c.fillStyle = '#4a4460';
    c.fill();
    disc(c, x, y, r);
    c.fillStyle = '#101f66';
    c.fill();
    c.lineWidth = 0.1 * r;
    for (let i = 0; i < 36; i++) {
      c.beginPath();
      c.arc(x, y, 0.95 * r, (i * TAU) / 36 + 0.02, ((i + 1) * TAU) / 36 - 0.02);
      c.strokeStyle = i % 2 ? '#7c0c18' : '#96601a';
      c.stroke();
    }
    disc(c, x, y, r);
    c.clip();
  }
  const paint = () => wheel(c, beast, k, shown ? -1 : 99, lightBands);
  if (beast.kind === 2 && shown) {
    for (const x of [0, 1.2]) {
      c.save();
      c.translate(k * x, 0);
      disc(c, 0, 0, 0.58 * k);
      c.clip();
      paint();
      const lid = exp(-4 * (((t * 0.4) % 1) * 9 - 1) ** 2);
      disc(c, 0, 0, 0.29 * k * grown);
      c.fillStyle = '#ffb21c';
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = 0.02 * k;
      c.stroke();
      c.beginPath();
      c.ellipse(0, 0, 0.15 * k * grown, 0.15 * k * grown * (1 - lid), 0, 0, TAU);
      c.fillStyle = '#0a0616';
      c.fill();
      disc(c, -0.07 * k * grown, -0.08 * k * grown, 0.03 * k * grown * (1 - lid));
      c.fillStyle = '#fffbe8';
      c.fill();
      c.restore();
    }
  } else paint();
  if (grown > 0) {
    const sheet = ((cache.glass ??= {})[now] ??= glaze(now, 768));
    const s = k * (beast.kind === 2 ? 1 : grown * size),
      nod = 0.03 * sin(2 * t) + 0.03 * punch[0];
    c.save();
    if (beast.kind < 2) c.rotate(nod);
    c.drawImage(sheet, s * (at[0] - reach), -s * (at[1] + reach), 2 * s * reach, 2 * s * reach);
    if (beast.kind === 1)
      for (const side of [-1, 1]) {
        disc(c, s * side * slit.at[0], -s * slit.at[1], s * 0.032);
        c.fillStyle = '#8a3208';
        c.fill();
        disc(c, s * side * slit.at[0], -s * slit.at[1], s * 0.016);
        c.fillStyle = ink;
        c.fill();
      }
    c.restore();
  }
  if (seat) {
    // Out of the round of the window, but still in its place.
    c.restore();
    c.save();
    c.translate(-k * middle[0], k * middle[1]);
    const cx = k * (window[0] + frame * stand),
      cy = -k * (window[1] + frame * foot),
      unit = k * frame * size_;
    c.lineCap = 'round';
    for (const [rim, tint] of [
      [0.016, coats[beast.kind][1]],
      [0, '#07060c'],
    ])
      for (const [x0, y0, x1, y1, r0, r1] of seat.pose.list) {
        if (r1 < 0.01) {
          // An ear.
          const wide = r0 + rim;
          c.beginPath();
          c.moveTo(cx + unit * (x0 - wide), cy - unit * y0);
          c.lineTo(cx + unit * x1, cy - unit * (y1 + 1.6 * rim));
          c.lineTo(cx + unit * (x0 + wide), cy - unit * y0);
          c.closePath();
          c.fillStyle = tint;
          c.fill();
          continue;
        }
        // Two strokes make a taper.
        for (const [a, b, r] of [
          [0, 0.5, r0],
          [0.5, 1, 0.5 * (r0 + r1)],
        ]) {
          c.beginPath();
          c.moveTo(cx + unit * mix(x0, x1, a), cy - unit * mix(y0, y1, a));
          c.lineTo(cx + unit * mix(x0, x1, b) + 0.01, cy - unit * mix(y0, y1, b));
          c.strokeStyle = tint;
          c.lineWidth = 2 * unit * (r + rim);
          c.stroke();
        }
      }
    for (const [ex, ey, facing] of seat.pose.eyes) {
      const open = facing * seat.back;
      if (open < 0.05) continue;
      for (const [r, narrow, tint] of [
        [0.038, 1, '#8fe04a'],
        [0.03, age > 22.4 ? 0.9 : 0.4, ink],
      ]) {
        c.beginPath();
        c.ellipse(cx + unit * ex, cy - unit * ey, unit * r * narrow, unit * r * open, 0, 0, TAU);
        c.fillStyle = tint;
        c.fill();
      }
    }
  }
  if (age > 22.4) {
    const [x, y, r] = eye;
    c.translate(k * x, -k * y);
    disc(c, 0, 0, k * r * smooth(22.4, 23.4, age));
    c.clip();
    wheel(c, beasts[next], (k * r) / exp(-start), 99, lightBands);
  }
  c.restore();
  if (grown < 1)
    spot(
      -k * middle[0] + 90 * drift * sin(0.31 * t),
      k * middle[1] + 60 * drift * cos(0.37 * t),
      170,
      '#ffe2a0' + (grown ? '50' : 'e0')
    );
}

import { TAU, clamp, mix, smooth } from '../random.js';
import { figures, glaze } from './vitrail-art.js';
import { beasts } from './vitrail-beasts.js';

const { sin, cos, exp, log, abs, floor } = Math;
const start = 3.4,
  long = 21,
  names = ['peacock', 'owl', 'lion'],
  ink = '#06050a';
const coats = [
  ['#0b8f6a', '#1aa9a0', '#5fae22'],
  ['#e23a12', '#ff8a14', '#b3102c'],
  ['#6d35c8', '#a873e6', '#e7a8d8'],
];
const tips = [
  (f) => 1.02 - 3.1 * f * f - 1.6 * f ** 4,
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
          [0.125, '#ffab21'],
          [0.1, '#35d06a'],
          [0.082, '#10c4ee'],
          [0.044, '#2413a8'],
        ]) {
          c.beginPath();
          c.ellipse(x, y, 1.2 * s * r * 1.2, s * r * 1.2, turned, 0, TAU);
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
  const wide = log((0.76 * 450) / frame),
    near = start + log(450);
  let zoom, middle, grown;
  const home = [window[0], window[1] - 0.2 * frame];
  if (age < 6) {
    const flown = 0.52 * age;
    zoom = near + (flown % (2 * beast.step));
    middle = [0, 0];
    grown = 0;
  } else if (age < 17.4) {
    const k = smooth(6, 10, age);
    zoom = mix(near + ((0.52 * 6) % (2 * beast.step)), wide, k);
    const far = smooth(near, wide, zoom);
    middle = home.map((x) => x * far);
    grown = smooth(7.6, 9.8, age);
  } else {
    const k = clamp((age - 17.4) / 3.6);
    zoom = mix(wide, log((1.1 * Math.hypot(w, h)) / beast.eye[2]), k * k);
    const out = exp(wide - zoom) * (1 - smooth(0, 0.72, k));
    middle = [0, 1].map((i) => beast.eye[i] - out * (beast.eye[i] - home[i]));
    grown = 1;
  }
  const k = exp(zoom);
  rect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h, gradient(0, -h, 0, h, '#15122c', '#231c3c', '#0a0814'));
  const drift = age < 17.4 ? 1 - smooth(near, wide, zoom) : 0;
  c.save();
  c.translate(-k * middle[0] + 90 * drift * sin(0.31 * t), k * middle[1] + 60 * drift * cos(0.37 * t));
  c.rotate(0.05 * t * drift);
  const shown = age > 6;
  if (shown) {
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
      c.strokeStyle = i % 2 ? '#d3202c' : '#ffb629';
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
    c.restore();
  }
  if (age > 17.4) {
    const [x, y, r] = beast.eye;
    c.translate(k * x, -k * y);
    disc(c, 0, 0, k * r * smooth(17.4, 18.4, age));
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

import { clamp, mix, smooth, TAU } from '../random.js';
import { newYearShow } from './calendar.js';
import { fade, mirror, sheet } from './paper-tools.js';

const { sin, cos, floor, sqrt } = Math;
const each = 1.35, bang = 10.6, home = bang + 7.5;
const level = 180,
  size = 40; // of one meter of the town
const glyphs = [
  '01110100011001110101110011000101110',
  '00100011000010000100001000010001110',
  '01110100010000100010001000100011111',
  '11110000010000101110000010000111110',
  '00010001100101010010111110001000010',
  '11111100001111000001000011000101110',
  '00110010001000011110100011000101110',
  '11111000010001000100010000100001000',
  '01110100011000101110100011000101110',
  '01110100011000101111000010001001100',
];
// Middle, width, height, roof and light of every house, in the order they stand.
const town = [
  [-13.35, 2.3, 5.5, 'dome', '#ff7fa3'],
  [-10.65, 2.35, 7.5, 'spire', '#ffb14d'],
  [-5, 2.7, 9.3, 'steep', '#5fc8ff'],
  [-1.5, 3.5, 10.4, 'steps', '#ffcf6e'],
  [2, 2.7, 8.5, 'spire', '#ff8266'],
  [5, 2.5, 6.4, 'steep', '#6fe6b8'],
  [7.85, 2.4, 5.6, 'dome', '#bb95ff'],
  [10.6, 2.3, 5, 'steps', '#ff9acb'],
  [13.3, 2.3, 5.7, 'steep', '#6cadff'],
];
const bursts = [-480, -44, -308, 123, 489, -172, 355];
const stand = -7.95;
const lit = (n, x, y) => x >= 0 && x < 5 && y >= 0 && y < 7 && glyphs[n][y * 5 + x] === '1';

// The windows count the final minute. At the turn of the year the shells
// and the great dial light the sky and water above a stationary quay.
export function midnight({ entry, fields, rng, stroke }) {
  const panes = [];
  const houses = town.map(([x, wide, high, roof, ink], k) => {
    const w = wide * size,
      h = high * size,
      wall = 0.84 * h;
    const cols = Math.round(w / 15),
      rows = Math.round(wall / 21);
    const a = w / cols,
      b = (wall - 6) / rows;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++)
        panes.push({
          k,
          x: x * size + (i + 0.5) * a - w / 2,
          y: (j + 0.5) * b,
          i,
          j,
          cols,
          rows,
          dice: rng(),
          low: rng(),
        });
    const body = sheet(w + 24, h + 60, (c) => {
      c.translate(12 + w / 2, h + 60);
      const shape = (paint, ...p) => {
        c.fillStyle = paint;
        c.beginPath();
        for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
        c.fill();
      };
      shape(['#2b2440', '#1f2849', '#3a2136'][k % 3], -w / 2, 0, -w / 2, -wall, w / 2, -wall, w / 2, 0);
      for (const s of [-1, 1]) shape('#5b4d66', (s * w) / 2, 0, s * (w / 2 + 10), 0, (s * w) / 2, -70);
      shape('#7d6f86', -w / 2 - 3, -wall, w / 2 + 3, -wall, w / 2 + 3, -wall - 5, -w / 2 - 3, -wall - 5);
      const top = -wall - 5,
        rest = h - wall;
      if (roof === 'steep') {
        shape('#3f7a7e', -w / 2, top, w / 2, top, 8, top - rest, -8, top - rest);
        shape('#ffd08a', -6, top - rest, 6, top - rest, 0, top - rest - 22);
      } else if (roof === 'dome') {
        c.fillStyle = '#52688f';
        c.beginPath();
        c.ellipse(0, top, 0.36 * w, rest, 0, Math.PI, TAU);
        c.fill();
        shape('#ffd08a', -4, top - rest + 2, 4, top - rest + 2, 0, top - rest - 20);
      } else {
        const steep = roof === 'spire' ? 0.7 : 1;
        for (let i = 0; i < 3; i++) {
          const q = w * (0.36 - 0.1 * i) * steep,
            y = top - (i * rest) / 3;
          shape(ink + '99', -q, y, q, y, q, y - rest / 3, -q, y - rest / 3);
        }
        shape('#ffe2b0', -2.5, top - rest, 2.5, top - rest, 0, top - rest - 48);
      }
    });
    return { x: x * size, w, ink, body };
  });

  // The clock tower: pale stone, narrow lights, a dial of milk glass.
  function tower(c, turns) {
    c.save();
    c.translate(stand * size, -9);
    const block = (ink, w, from, to) => {
      c.fillStyle = ink;
      c.fillRect(-w / 2, -to, w, to - from);
    };
    block('#a8947f', 82, 0, 52);
    block('#94826f', 64, 52, 274);
    for (let f = 0; f < 3; f++)
      for (const i of [-1, 0, 1]) {
        c.fillStyle = '#ffd173';
        c.fillRect(17 * i - 3, -120 - 70 * f, 6, 52);
      }
    block('#d3c4b0', 80, 270, 278);
    block('#b9a793', 78, 278, 362);
    block('#d3c4b0', 88, 362, 369);
    block('#8d7d70', 54, 369, 404);
    for (const i of [-1, 0, 1]) {
      c.fillStyle = '#ffc065';
      c.fillRect(15 * i - 5, -398, 10, 26);
    }
    c.fillStyle = '#5d7fa6';
    c.beginPath();
    c.moveTo(-32, -404);
    c.lineTo(32, -404);
    c.lineTo(0, -480);
    c.fill();
    for (const [r, ink] of [
      [37, '#ffbe61'],
      [33, '#ffe9c4'],
    ]) {
      c.fillStyle = ink;
      c.beginPath();
      c.arc(0, -320, r, 0, TAU);
      c.fill();
    }
    c.strokeStyle = '#191c2c';
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      c.lineWidth = i % 3 ? 2 : 4;
      c.beginPath();
      c.moveTo(26 * sin(a), -320 - 26 * cos(a));
      c.lineTo(31 * sin(a), -320 - 31 * cos(a));
      c.stroke();
    }
    hands(c, 0, -320, 28, turns, '#191c2c');
    c.restore();
  }
  function hands(c, x, y, r, turns, ink = '#fff3cf') {
    c.strokeStyle = ink;
    c.lineCap = 'round';
    for (const [k, reach, weight] of [
      [0, 0.6, 0.12],
      [1, 0.94, 0.08],
    ]) {
      c.lineWidth = r * weight;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + reach * r * sin(turns[k]), y - reach * r * cos(turns[k]));
      c.stroke();
    }
    c.lineCap = 'butt';
  }
  function star(c, x, y, r, age, life, ink) {
    const q = age / life;
    if (q <= 0 || q >= 1) return;
    c.strokeStyle = ink;
    c.lineWidth = 2.4;
    for (let i = 0; i < 64; i++) {
      const v = fields[1][i],
        a = i * 2.39996;
      const to = r * sqrt((i + 0.5) / 64) * (1 - Math.exp(-4.5 * q)),
        from = to * mix(0.35, 0.93, q);
      const drop = 90 * q * q;
      c.globalAlpha = (1 - q) * (0.7 + 0.3 * v[1]);
      c.beginPath();
      c.moveTo(x + from * cos(a), y + from * sin(a) + drop * 0.8);
      c.lineTo(x + to * cos(a), y + to * sin(a) + drop);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  const celebrate = newYearShow(entry.year);
  return (c, { t, date, seconds, turns, width, height, dx }) => {
    const age = entry.phase === 'day' ? celebrate(date, t) : null;
    const q = age !== null && age < home + 3.2 ? age : -1;
    const word = seconds !== null ? String(seconds) : q >= 5.4 && q < home ? String(entry.year) : '';
    const back = q - home;
    const wide = smooth(0, 5.8, q) * (1 - smooth(0, 3.2, back));
    const k0 = Math.min(1, width / 1230, height / 1000) * (1 - 0.23 * Math.min(1, -dx / 300)) * (1 - 0.24 * wide);
    c.save();
    c.translate(0.93 * dx, level);
    c.scale(k0, k0);
    c.fillStyle = '#17142c';
    c.fillRect(-640, -9, 1280, 9);
    if (q >= 0) {
      c.globalCompositeOperation = 'lighter';
      for (const [k, x] of bursts.entries()) {
        const v = fields[2][k];
        const y = -480 - 38 * v[2] - 42 * (k % 2);
        star(c, x + 28 * v[0], y, 130 + 27 * v[3], q - 0.25 - k * each, 2.8, houses[k].ink);
      }
      star(c, 0, -601, 166, q - bang, 2.6, '#ffd98a');
      c.globalCompositeOperation = 'source-over';
    }
    for (const [k, o] of houses.entries()) {
      c.save();
      c.translate(o.x, -9);
      c.drawImage(o.body, -o.w / 2 - 12, -o.body.height);
      for (const p of panes) {
        if (p.k !== k) continue;
        let bright =
          p.dice < 0.5 ? 0.35 + 0.5 * p.low + 0.25 * stroke.part(p.i % 3, 0.2, p.j / p.rows) : 0.07;
        if (word) {
          // Each numeral occupies one facade.
          const n = word.length === 1 ? (k === 3 ? 0 : -1) : k - 2;
          const digit =
            n >= 0 &&
            n < word.length &&
            lit(
              +word[n],
              floor(((p.i + 0.5) / p.cols) * 5.6 - 0.3),
              6 - floor((p.j - 2) / ((p.rows - 4) / 7)),
            );
          bright = digit ? 1 : 0.22 * bright;
        }
        c.globalAlpha = clamp(bright);
        c.fillStyle = word && bright === 1 ? '#fff0b8' : p.low > 0.5 ? '#ffc476' : '#ffa850';
        c.fillRect(p.x - o.x - 4, -p.y - 6, 8, 12);
      }
      c.globalAlpha = 1;
      c.restore();
    }

    tower(c, turns);
    c.globalCompositeOperation = 'lighter';
    if (q >= 0) {
      const cx = 0, cy = -601, r = 111;
      // Twelve strokes make a clock, and at the end it falls as gold.
      const drop = Math.max(0, back);
      for (let k = 0; k < 12; k++) {
        const age = q - bang - 0.33 * k;
        if (age <= 0 || drop > 2.6) continue;
        const a = ((k + 1) * TAU) / 12,
          grow = 1 - Math.exp(-6 * age);
        c.fillStyle = k % 3 === 2 ? '#ff9f43' : '#ffe2a6';
        for (let i = 0; i < 36; i++) {
          const v = fields[2][i + 40 * k];
          const b = i * 2.39996,
            m = (k % 3 === 2 ? 34 : 26) * grow * sqrt((i + 1) / 36);
          const y = cy - r * cos(a) + m * sin(b) + drop * drop * (70 + 50 * Math.abs(v[3]));
          if (y > 0) continue;
          c.globalAlpha = (0.65 + 0.35 * sin(4 * t + i * 2 + k)) * (1 - smooth(1.2, 2.6, drop));
          c.fillRect(cx + r * sin(a) + m * cos(b) - 2, y - 2, 4, 4 + 12 * Math.min(1, drop));
        }
      }
      if (q > bang + 3.8 && drop < 1) {
        const w = 1 - smooth(bang + 3.8, bang + 4.8, q);
        c.globalAlpha = 1 - drop;
        hands(c, cx, cy, r * 0.62, [-0.8 * w, 2 * w]);
      }
    }
    fade(c);
    c.restore();
    mirror(c, level, width, height, t, '#070a20');
  };
}

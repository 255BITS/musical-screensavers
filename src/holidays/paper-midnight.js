import { clamp, mix, smooth, TAU } from '../random.js';
import { fade, mirror, sheet } from './paper-tools.js';

const { sin, cos, floor, hypot } = Math;
// One round lasts as long as the greeting takes to come back.
const cycle = 27.6,
  zero = 9,
  bang = zero + 3,
  met = bang + 6.2,
  falls = met + 3.4;
const level = 180,
  wide = 15,
  tall = 19;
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
const inks = ['#ff5f7c', '#ffc057', '#6fe3a0', '#58c8ff', '#a48bff', '#ff86d2'];
const lit = (n, x, y) => x >= 0 && x < 5 && y >= 0 && y < 7 && glyphs[n][y * 5 + x] === '1';

// The windows count, the tower takes off, twelve shells make a clock.
export function midnight({ entry, fields, rng, stroke }) {
  const blocks = Array.from({ length: 74 }, (_, i) => {
    const a = fields[0][i];
    const near = Math.exp(-(((i - 36) / 8) ** 2));
    // The figures need a wall of their own height.
    return Math.max(i > 29 && i < 39 ? 20 : 4, Math.round(8 + 4.5 * a[1] + 14 * near));
  });
  const shine = Array.from({ length: 74 * 34 * 2 }, () => rng());
  const roofs = sheet(74 * wide * 2, 700, (c) => {
    blocks.forEach((n, i) => {
      c.fillStyle = i % 2 ? '#151a3c' : '#111633';
      c.fillRect(i * wide * 2, 700 - n * tall, wide * 2, n * tall);
      c.fillStyle = '#43508a';
      c.fillRect(i * wide * 2, 700 - n * tall, wide * 2, 2);
    });
  });
  const left = -74 * wide;

  function burst(c, x, y, r, age, life, ink, ring) {
    const q = age / life;
    if (q <= 0 || q >= 1) return;
    const e = 1 - Math.exp(-4.5 * q);
    c.strokeStyle = ink;
    c.lineWidth = 2.6;
    for (let i = 0; i < 64; i++) {
      const v = fields[1][i];
      const a = i * 2.39996,
        s = ring ? 0.92 + 0.08 * v[1] : Math.sqrt((i + 0.5) / 64);
      const to = r * s * e,
        from = to * mix(0.35, 0.93, q);
      const drop = 90 * q * q;
      c.globalAlpha = (1 - q) * (0.7 + 0.3 * sin(9 * age + i));
      c.beginPath();
      c.moveTo(x + from * cos(a), y + from * sin(a) + drop * 0.8);
      c.lineTo(x + to * cos(a), y + to * sin(a) + drop);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  function fan(c, x, age, ink) {
    const q = age / 1.8;
    if (q <= 0 || q >= 1) return;
    c.strokeStyle = ink;
    c.lineWidth = 4;
    c.globalAlpha = 1 - q;
    const to = 150 * (1 - Math.exp(-4 * q));
    for (let k = -4; k <= 4; k++) {
      const a = 0.16 * k;
      c.beginPath();
      c.moveTo(x + 0.6 * to * sin(a), level - 0.6 * to * cos(a) + 50 * q * q);
      c.lineTo(x + to * sin(a), level - to * cos(a) + 60 * q * q);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  function tower(c, x, y, tilt, turns, fire, built) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    if (fire > 0) {
      const g = c.createLinearGradient(0, 0, 0, 190 * fire);
      g.addColorStop(0, '#fff3cf');
      g.addColorStop(0.35, '#ffb03a');
      g.addColorStop(1, '#ff4a1000');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-34, 0);
      c.lineTo(8 * sin(fire * 60), 190 * fire);
      c.lineTo(34, 0);
      c.fill();
    }
    if (built < 1) {
      c.beginPath();
      c.rect(-120, -500 * built, 240, 510 * built + 10);
      c.clip();
    }
    // Pale stone, tall windows, a dial of milk glass and a slate spire.
    const shape = (ink, ...points) => {
      c.fillStyle = ink;
      c.beginPath();
      for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
      c.fill();
    };
    shape('#a8947f', -56, 0, -42, -120, -42, -230, 42, -230, 42, -120, 56, 0);
    for (let f = 0; f < 3; f++)
      for (let i = -1; i <= 1; i++) {
        c.fillStyle = '#ffd173';
        c.fillRect(24 * i - 5, -62 - 62 * f, 10, 42);
      }
    shape('#d3c4b0', -62, -222, 62, -222, 62, -230, -62, -230);
    shape('#b9a793', -57, -230, 57, -230, 57, -350, -57, -350);
    shape('#d3c4b0', -64, -350, 64, -350, 64, -358, -64, -358);
    shape('#8d7d70', -42, -358, 42, -358, 42, -396, -42, -396);
    for (let i = -1; i <= 1; i++)
      shape('#ffc065', 25 * i - 8, -362, 25 * i + 8, -362, 25 * i + 8, -390, 25 * i - 8, -390);
    shape('#5d7fa6', -48, -396, 48, -396, 0, -486);
    c.fillStyle = '#ffbe61';
    c.beginPath();
    c.arc(0, -290, 55, 0, TAU);
    c.arc(0, -490, 5, 0, TAU);
    c.fill();
    c.fillStyle = '#ffe9c4';
    c.beginPath();
    c.arc(0, -290, 49, 0, TAU);
    c.fill();
    c.strokeStyle = '#191c2c';
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      c.lineWidth = i % 3 ? 3 : 6;
      c.beginPath();
      c.moveTo(38 * sin(a), -290 - 38 * cos(a));
      c.lineTo(46 * sin(a), -290 - 46 * cos(a));
      c.stroke();
    }
    hands(c, 0, -290, 42, turns, '#191c2c');
    c.restore();
  }

  function hands(c, x, y, r, turns, ink = '#fff3cf') {
    c.strokeStyle = ink;
    c.lineCap = 'round';
    for (const [k, size, weight] of [
      [0, 0.6, 0.12],
      [1, 0.94, 0.08],
    ]) {
      c.lineWidth = r * weight;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + size * r * sin(turns[k]), y - size * r * cos(turns[k]));
      c.stroke();
    }
    c.lineCap = 'butt';
  }

  return (c, { t, seconds, turns, width, height }) => {
    // On the day itself the greeting stands over the party, not over the count.
    const q = (t + (entry.phase === 'day' ? bang : 0)) % cycle;
    const final = seconds !== null;
    const counting = final || q < zero;
    const word = final
      ? String(seconds)
      : counting
        ? String(9 - floor(q))
        : q > met
          ? String(entry.year)
          : '';
    const dark = !counting && q < bang;
    const party = !counting && q > falls ? smooth(falls, falls + 1.5, q) : 0;
    const cell = word.length > 2 ? 1 : 2;
    // Leave the words of the greeting their own half of the sky.
    const middle = word.length > 2 ? 0 : -3;
    const span = word.length * 6 - 1;

    c.drawImage(roofs, left, level - 700);
    blocks.forEach((n, i) => {
      for (let k = 0; k < 2; k++)
        for (let j = 0; j < n - 1; j++) {
          const col = 2 * i + k - 74,
            row = j;
          const gx = floor((col - middle * 2) / cell + span / 2),
            gy = 6 - floor((row - (cell > 1 ? 4 : 2)) / cell);
          const digit = gx >= 0 && gx % 6 < 5 && gx < span ? lit(+word[floor(gx / 6)], gx % 6, gy) : false;
          const dice = shine[(2 * i + k) * 34 + j];
          let ink = null;
          if (digit) ink = '#fff0b8';
          else if (word && gx > -2 && gx <= span && gy >= -1 && gy < 8) ink = null;
          else if (
            party &&
            j < n * clamp(0.2 + 0.7 * stroke.part(i % 3, 0.2, i / 74) + 0.35 * sin(2.3 * t + i * 0.7))
          )
            ink = inks[floor(i / 3) % 6];
          else if (!dark && dice < (counting ? 0.12 : 0.3)) ink = '#c98a45';
          if (!ink) continue;
          c.fillStyle = ink;
          c.globalAlpha = digit ? 1 : 0.8;
          c.fillRect(left + (2 * i + k) * wide + 3, level - (j + 1) * tall + 5, wide - 6, tall - 7);
        }
    });
    c.globalAlpha = 1;

    c.globalCompositeOperation = 'lighter';
    const cx = 0,
      cy = -215,
      r = 170;
    if (!final) {
      burst(c, cx, cy, 290, q - bang, 2.8, '#fff0c0');
      const drop = Math.max(0, q - falls);
      for (let k = 0; k < 12; k++) {
        const age = q - bang - 1 - 0.38 * k;
        if (age <= 0 || drop > 4) continue;
        const a = ((k + 1) * TAU) / 12;
        const grow = 1 - Math.exp(-6 * age);
        for (let i = 0; i < 40; i++) {
          const v = fields[2][i + 40 * k];
          const b = i * 2.39996,
            s = 47 * grow * Math.sqrt((i + 1) / 40);
          const fall = drop * drop * (50 + 60 * Math.abs(v[3])) * 0.6;
          const y = cy - r * cos(a) + s * sin(b) + fall;
          if (y > level) continue;
          c.fillStyle = drop > 0.3 ? '#ffc65a' : inks[(k * 5) % 6];
          c.globalAlpha = (0.65 + 0.35 * sin(8 * t + i * 2 + k)) * (1 - smooth(2, 4, drop));
          c.fillRect(cx + r * sin(a) + s * cos(b) - 2, y - 2, 4, 4 + 14 * Math.min(1, drop));
        }
      }
      c.globalAlpha = 1 - smooth(0, 1, drop);
      if (q > bang + 5.4 && drop < 1) {
        const s = 1 - smooth(met - 0.8, met, q);
        hands(c, cx, cy, r * 0.62, [-0.8 * s, 2 * s]);
      }
      // The finale: big ones high up, others beside them, and fans on the quay.
      for (let i = 0; i < 9; i++) {
        const v = fields[1][100 + i + 9 * (floor(t / cycle) % 40)];
        const side = i % 2 ? 1 : -1,
          at = falls - 2 + 0.75 * i,
          ink = inks[(i * 2 + floor(t / cycle)) % 6];
        burst(
          c,
          side * (i % 3 === 2 ? 120 : 340 + 90 * v[2]),
          -240 + 70 * v[4],
          230 + 40 * v[5],
          q - at,
          2.6,
          ink,
          i % 4 === 2,
        );
        for (const s of [-1, 1]) fan(c, s * (250 + 210 * (i % 3)), q - at, ink);
      }
    }
    fade(c);

    const z = final ? -1 : q - zero;
    const up = z > 0 ? clamp(z / (bang - zero)) : 0;
    const built = q > falls ? smooth(falls + 0.8, falls + 3.6, q) : 1;
    const stand = -Math.min(400, width * 0.36);
    const togo = final ? 0 : Math.max(0, zero - q);
    const face =
      counting && !final ? [(-TAU * togo) / 720, (-TAU * togo) / 60] : z >= 0 && z < 3 ? [0, 0] : turns;
    if (up < 1 || q > falls + 0.8) {
      const s = up < 1 ? up : 0;
      const e = s * s * (3 - 2 * s);
      tower(
        c,
        mix(stand, cx, e),
        mix(level + 14, cy + 240, s ** 2.2),
        0.34 * sin(Math.PI * Math.min(1, s * 1.15)) * (s < 0.9 ? 1 : 0.6),
        face,
        s > 0 ? 0.6 + 0.4 * s + 0.08 * sin(40 * t) : 0,
        up < 1 ? 1 : built,
      );
    }
    c.fillStyle = '#0b0d24';
    c.fillRect(-width / 2, level, width, 9);
    mirror(c, level + 9, width, height, t, '#070a20');
  };
}

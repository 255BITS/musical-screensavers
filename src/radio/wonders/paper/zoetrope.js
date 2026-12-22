import { TAU, clamp, smooth } from '../../../random.js';
import { birds, flowers, horse, horses, wing } from '../carving.js';

const { sin, cos, floor, sqrt, PI } = Math;
const tilt = 0.27;
const strides = Array.from({ length: 13 }, (_, i) => horse(i / 13));

// The same machine drawn with a pen. Every ring is turned by one place for
// each pulse, and the figures are phases, so the paper horses gallop too.
export function zoetrope({
  stroke: touch,
  c,
  t,
  v,
  m,
  a,
  design,
  colors,
  oval,
  rect,
  spot,
  line,
  gradient,
  bead,
}) {
  const unit = 148;
  const hand = design[8] + 0.4 * design[6] < 0 ? -1 : 1;
  // It runs, and now and then it slows down until each figure can be seen.
  const span = 34,
    into = t % span;
  const slow = smooth(0, 2.5, into) * (1 - smooth(span - 6, span - 3.5, into));
  const pulse = slow === 1 ? floor(t * 15) : 0;
  const turned =
    slow === 1 ? pulse * (1 + 0.03 * sin(0.21 * t)) : 1.4 * t + 24 * slow * (into < 9 ? into : 0);
  const blur = slow * (1 - slow) * 4;
  c.translate(0, 268);
  const y = (h) => -h * unit;
  const oak = (r) => gradient(-r, 0, r, 0, '#2a0f0a', '#7c3a1d', '#c97b3d', '#5c2714', '#1c0a08');
  const brass = (r) => gradient(-r, 0, r, 0, '#3d2207', '#dca24a', '#fff0b8', '#a56a20', '#2c1606');
  // A turned drum from height p to q.
  const barrel = (r, p, q, side, top) => {
    const R = r * unit;
    c.fillStyle = side;
    c.beginPath();
    c.ellipse(0, y(p), R, R * tilt, 0, 0, PI);
    c.ellipse(0, y(q), R, R * tilt, 0, PI, 0, true);
    c.fill();
    oval(0, y(q), R, R * tilt, top);
    oval(0, y(q), R, R * tilt, '#e7b65c', 2.4);
  };
  const seats = (count, radius, height, front, draw) => {
    for (let i = 0; i < count; i++) {
      const angle = hand * TAU * (i / count + turned / 24);
      const depth = sin(angle);
      if (depth > 0 !== front) continue;
      c.save();
      c.translate(radius * unit * cos(angle), y(height) + radius * unit * tilt * depth);
      const size = unit * (0.93 + 0.1 * depth);
      c.globalAlpha = 1 - 0.85 * blur;
      draw(i, angle, size, 0.62 + 0.38 * depth);
      c.restore();
    }
  };
  const smear = (radius, height, tall, color) => {
    const force = 0.13 * slow + 0.5 * blur;
    for (let i = 0; i < 9; i++) {
      c.globalAlpha = force * (0.35 + 0.3 * sin(i * 2.4 + 9 * t));
      oval(0, y(height + (tall * i) / 9), radius * unit, radius * unit * tilt, color, (tall * unit) / 11);
    }
    c.globalAlpha = 1;
  };
  const steed = (i, angle, size, lit) => {
    const rods = strides[(13 - (i % 13)) % 13];
    // Seen from the side at the front, end on at the flanks.
    const flat = -sin(angle) * hand * horses.scale * size;
    const across = cos(angle) * horses.scale * size,
      up = -horses.scale * size;
    line(0, 0, 0, 0.5 * up, '#c18a3b', 3);
    for (const outline of [true, false])
      for (const [p, q, r, s, tint] of rods) {
        c.strokeStyle = outline
          ? '#1d0f0c'
          : i
            ? tint
              ? '#a2643c'
              : lit > 0.8
                ? '#fff0d2'
                : '#c9b594'
            : '#eda934';
        c.lineWidth = (r + s) * -up + (outline ? 3.4 : 0);
        c.beginPath();
        c.moveTo(p[0] * flat + (p[2] ?? 0) * across, p[1] * up);
        c.lineTo(q[0] * flat + (q[2] ?? 0) * across, q[1] * up);
        c.stroke();
      }
    if (i) {
      c.strokeStyle = colors[2];
      c.lineWidth = 0.13 * -up;
      c.beginPath();
      c.moveTo(-0.03 * flat, 0.61 * up);
      c.lineTo(-0.03 * flat, 0.53 * up);
      c.stroke();
    }
  };
  const flier = (i, angle, size) => {
    const phase = ((11 - (i % 11)) % 11) / 11;
    const flat = sin(angle) * hand * 0.5 * size,
      across = cos(angle) * 0.5 * size;
    line(-0.24 * across, 0.44 * size, 0, 0, '#9a6a2c', 2);
    for (const side of [-1, 1]) {
      c.beginPath();
      for (let k = 0; k <= 16; k++) {
        const back = k > 8;
        const p = wing(phase, side, (back ? 16 - k : k) / 8, back ? 1 : 0);
        c.lineTo(p[0] * flat + p[2] * across, -p[1] * 0.5 * size + 0.5 * p[2] * tilt * size);
      }
      c.fillStyle = i ? colors[1] : '#f3b63d';
      c.fill();
    }
    c.strokeStyle = i ? '#fff2da' : '#f3b63d';
    c.lineWidth = 0.075 * size;
    c.beginPath();
    c.moveTo(-0.24 * flat, 0);
    c.lineTo(0.26 * flat, -0.03 * size);
    c.stroke();
  };
  const flower = (i, angle, size) => {
    const phase = 1 - (i || flowers.count) / flowers.count;
    const open = smooth(0.06, 0.46, phase) * (1 - smooth(0.74, 0.99, phase));
    const tall = (0.07 + 0.15 * open) * size,
      long = (0.1 + 0.09 * open) * size;
    line(0, 0, 0, -tall, '#b98a45', 3);
    for (let k = 0; k < 7; k++) {
      const lean = ((k * 3) % 7) / 3 - 1;
      const b = lean * (0.25 + 1.2 * open);
      c.save();
      c.translate(0, -tall);
      c.rotate(b);
      oval(0, -0.5 * long, 0.24 * long, 0.56 * long, i ? (k % 2 ? colors[2] : '#ffe4cf') : '#f3b63d');
      c.restore();
    }
  };

  spot(0, -190, 620, colors[0] + '42');
  spot(-360, -560, 330, '#5a82e055');
  for (let i = 0; i < 15; i++) {
    const r = 15 + 7 * a[i][0];
    c.globalAlpha = 0.16 + 0.5 * m[i % 12];
    oval((i - 7) * 118 + 40 * a[i][1], -560 + 64 * a[i][2], r, r, i % 3 ? '#ffb45c' : colors[i % 2]);
  }
  c.globalAlpha = 1;
  // The table, and the machine in its lacquer.
  rect(-1400, 40, 2800, 500, gradient(0, 40, 0, 420, '#2a1410', '#0c0608'));
  oval(0, 130, 2.95 * unit, 2.7 * unit * tilt, '#00000088');
  c.globalAlpha = 0.3;
  oval(0, 178, 2.6 * unit, 2.1 * unit * tilt, '#8c4a24');
  c.globalAlpha = 1;
  barrel(2.98, 0, 0.23, oak(2.98 * unit), '#b88242');
  for (let i = 0; i < 60; i++) {
    const b = (TAU * i) / 60,
      note = m[floor(11.9 * Math.abs(1 - 2 * ((i / 60 + 0.75) % 1)))];
    oval(
      2.82 * unit * cos(b),
      y(0.24) + 2.82 * unit * tilt * sin(b),
      3 + 4 * note,
      3 + 4 * note,
      note > 0.5 ? '#fff3c4' : '#eda34e',
    );
  }
  barrel(2.66, 0.25, 0.42, brass(2.66 * unit), oak(2.66 * unit));
  seats(horses.count, horses.radius, horses.floor, false, steed);
  barrel(1.95, 0.42, 1.1, gradient(-280, 0, 280, 0, '#0b0809', '#352322', '#0b0809'), oak(1.95 * unit));
  for (let i = 0; i < 24; i++) {
    const b = TAU * ((i + 0.5) / 24 + (slow === 1 ? 0 : turned / 24));
    if (sin(b) < 0.05) continue;
    c.globalAlpha = (1 - blur) * sin(b);
    oval(
      1.95 * unit * cos(b),
      y(0.72) + 1.95 * unit * tilt * sin(b),
      0.19 * unit * sin(b),
      0.27 * unit,
      '#e2a94f',
      2.6,
      PI,
      TAU,
    );
  }
  c.globalAlpha = 1;
  seats(flowers.count, flowers.radius, flowers.floor, false, flower);
  barrel(1.14, 1.1, 1.5, brass(1.14 * unit), oak(1.14 * unit));
  seats(birds.count, birds.radius, birds.floor, false, flier);
  // Liquid climbs the column: each drop is where the last one was, higher.
  barrel(0.46, 1.52, 2.42, gradient(-70, 0, 70, 0, '#150a24', colors[0], '#150a24'), '#d9a24a');
  const climb = (turned / 24) * 4;
  for (let i = 0; i < 60; i++) {
    const b = (TAU * (i % 12)) / 12;
    if (sin(b) < -0.01) continue;
    const at = (((floor(i / 12) + (i % 12) / 3 + climb) % 5) + 5) % 5;
    oval(
      0.47 * unit * cos(b),
      y(1.55 + 0.17 * at) + 18 * sin(b),
      4 + 7 * sin(b),
      10,
      i % 3 ? colors[1] : '#ffffffcc',
    );
  }
  seats(flowers.count, flowers.radius, flowers.floor, true, flower);
  smear(1.68, 1.12, 0.3, colors[2]);
  seats(birds.count, birds.radius, birds.floor, true, flier);
  smear(1.45, 1.8, 0.42, colors[1]);
  // The bloom goes on by the golden angle, so its petals only seem to grow.
  for (let n = 169; n >= 0; n--) {
    const age = (n + 0.5) / 170;
    const b = -hand * (n * 2.399963 - (slow === 1 ? pulse : turned) * 2.399963);
    const down = 1 - 1.5 * age,
      r = 0.6 * sqrt(1 - down * down);
    const depth = sin(b);
    if (depth < -0.35 && age > 0.3) continue;
    const size = unit * (0.07 + 0.15 * age) * (1 - 0.6 * smooth(0.85, 1, age));
    c.save();
    c.translate(r * unit * cos(b), y(2.76 + 0.52 * down) + r * unit * tilt * depth);
    c.rotate(cos(b) * clamp(0.3 + 1.3 * age, 0, 1.45));
    c.globalAlpha = 1 - 0.8 * blur;
    oval(0, -0.3 * size, 0.55 * size, size, '#1a0b1c');
    oval(0, -0.3 * size, 0.49 * size, 0.93 * size, colors[age < 0.34 ? 2 : age < 0.68 ? 1 : 0]);
    oval(0, -0.76 * size, 0.26 * size, 0.36 * size, '#fff1d299');
    c.restore();
  }
  if (blur > 0.02) {
    c.globalAlpha = blur;
    bead(0, y(2.72), 0.72 * unit, colors[1]);
    c.globalAlpha = 1;
  }
  seats(horses.count, horses.radius, horses.floor, true, steed);
  smear(2.33, 0.46, 0.52, '#ffe9c6');
  spot(120, -520, 420 + 60 * touch.at(0, 0.5), '#ffbd6a1c');
  c.rotate(0.01 * v[4]);
}

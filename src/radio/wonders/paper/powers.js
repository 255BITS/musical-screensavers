import { TAU, wrap } from '../../../random.js';

const { PI, sin, cos, exp, floor, hypot, min, max } = Math;
const golden = PI * (3 - Math.sqrt(5));
// Each world is drawn with radius 1, and the next sits in its middle.
const step = 1.9;

// A world of the endless zoom. k: lineWidth that is one unit on the paper.
const worlds = [
  function galaxy({ oval, spot, m, a, t, k, ink }) {
    spot(0, 0, 1.25, ink[0] + '55');
    for (let i = 0; i < 620; i++) {
      const u = (i + 0.5) / 620,
        r = 0.1 + 0.95 * u ** 0.8 + 0.05 * a[i % 512][1];
      const at = (i % 2) * PI + 2.6 * Math.log(r) + 0.24 * a[i % 512][0] * (0.5 + r) + 0.05 * t;
      const size = (0.003 + 0.007 * (i % 7 === 0) + 0.005 * m[i % 12]) * (1.3 - 0.5 * r);
      const color = i % 5 ? (r < 0.35 ? '#ffe2a8' : ink[i % 2]) : '#ffffff';
      oval(r * cos(at), 0.86 * r * sin(at), max(k, min(6 * k, size)), max(k, min(6 * k, size)), color);
    }
    spot(0, 0, 0.42, '#fff0c4');
  },
  function star({ c, oval, spot, m, b, t, k }) {
    spot(0, 0, 1.7, '#ff8b2a');
    oval(0, 0, 1, 1, '#f26a12');
    c.lineWidth = 0.03;
    for (let i = 0; i < 150; i++) {
      const r = 0.96 * Math.sqrt((i + 0.5) / 150),
        at = i * golden + 0.02 * t;
      const s = 0.05 + 0.012 * b[i][0] + 0.014 * m[i % 12];
      oval(r * cos(at), r * sin(at), s, s * 0.8, i % 4 ? '#ff9f33' : '#ffd27a');
      oval(r * cos(at), r * sin(at), s * 0.6, s * 0.45, '#ffe9ae88');
    }
    oval(0, 0, 1, 1, '#ffe1a0', max(k, 0.014));
  },
  function planet({ c, oval, m, d, t, k, ink }) {
    oval(0, 0, 1, 1, '#071a3a');
    c.save();
    c.beginPath();
    c.arc(0, 0, 0.985, 0, TAU);
    c.clip();
    for (let i = 0; i < 7; i++) {
      const at = i * 2.4 + d[i][0],
        r = 0.62 + 0.2 * d[i][1];
      c.beginPath();
      for (let j = 0; j < 40; j++) {
        const u = (j * TAU) / 40,
          q =
            0.24 +
            0.05 * sin(3 * u + 9 * d[i][2]) +
            0.03 * sin(7 * u + 9 * d[i][3]) +
            0.012 * d[(7 * i + j) % 512][2];
        c.lineTo(r * cos(at) + q * cos(u), r * sin(at) + q * sin(u));
      }
      c.fillStyle = '#182838';
      c.fill();
      for (let j = 0; j < 60; j++) {
        const u = j * golden,
          q = 0.028 * Math.sqrt(j) * (1 + 0.2 * d[j][0]);
        const s = max(k, min(5 * k, 0.005 + 0.007 * m[(i + j) % 12]));
        c.fillStyle = j % 4 ? '#ffb24c' : '#fff0c8';
        c.fillRect(r * cos(at) + q * cos(u), r * sin(at) + q * sin(u), s, s);
      }
    }
    c.restore();
    oval(0, 0, 1, 1, '#8fd0ff', max(k, 0.022), 2.4 + 0.02 * t, 5.6 + 0.02 * t);
    oval(0, 0, 1.03, 1.03, ink[0] + '66', 0.03);
  },
  function city({ c, oval, m, t, k }) {
    oval(0, 0, 1, 1, '#0d1120');
    for (let i = 0; i < 24; i++) {
      const at = (i * TAU) / 24;
      c.strokeStyle = i % 2 ? '#8a5a2ecc' : '#ffb347';
      c.lineWidth = max(k, min((i % 2 ? 4 : 9) * k, i % 2 ? 0.007 : 0.013 + 0.012 * m[i % 12]));
      c.beginPath();
      c.moveTo(0.16 * cos(at), 0.16 * sin(at));
      c.lineTo(cos(at + 0.03), sin(at + 0.03));
      c.stroke();
      for (let j = 0; j < 14; j++) {
        const out = i % 2 ? 1 : -1;
        const r = 0.18 + 0.8 * wrap(j / 14 + 0.61 * i + 0.05 * out * t, 1);
        c.fillStyle = out > 0 ? '#ff4b35' : '#fff6dd';
        const s = max(k, min(6 * k, 0.012));
        c.fillRect(r * cos(at + 0.03 * r) - s / 2, r * sin(at + 0.03 * r) - s / 2, s, s);
      }
    }
    for (let j = 1; j < 9; j++)
      oval(0, 0, 0.12 * j, 0.12 * j, j % 3 ? '#a56b32aa' : '#cfe4ff', max(k, min(4 * k, 0.007)));
  },
  function flower({ c, oval, m, b, t, k, ink }) {
    oval(0, 0, 1.02, 1.02, '#0c2a18');
    for (let ring = 0; ring < 3; ring++) {
      const n = 15,
        reach = 1 - 0.17 * ring;
      for (let i = 0; i < n; i++) {
        c.save();
        c.rotate(((i + ring * 0.5) * TAU) / n + 0.02 * sin(t + i));
        const w = 0.15 + 0.016 * b[i][2],
          len = reach * (0.96 + 0.05 * m[i % 12]);
        c.beginPath();
        c.moveTo(0.14, 0);
        c.bezierCurveTo(0.45, -w, 0.86 * len, -w * 1.15, len, 0);
        c.bezierCurveTo(0.86 * len, w * 1.15, 0.45, w, 0.14, 0);
        c.fillStyle = ink[(ring + 1) % 3];
        c.fill();
        c.strokeStyle = '#2a0b2a88';
        c.lineWidth = max(k * 0.7, 0.008);
        c.stroke();
        c.beginPath();
        c.moveTo(0.3, 0);
        c.lineTo(0.88 * len, 0);
        c.strokeStyle = '#2a0b2a66';
        c.stroke();
        c.restore();
      }
    }
  },
  function seeds({ c, oval, m, t, k }) {
    oval(0, 0, 1, 1, '#120506');
    // Stiff spines on the sunflower lattice, each leaning out over the next.
    for (let i = 229; i >= 0; i--) {
      const r = 0.94 * Math.sqrt((i + 0.5) / 230),
        run = 0.5 + 0.5 * cos(TAU * ((i % 21) / 21 - 0.1 * t));
      const long = 0.03 + 0.12 * r + 0.012 * m[i % 12];
      c.save();
      c.rotate(i * golden);
      c.translate(r, 0);
      oval(0, 0, 0.05, 0.05, '#1c0a08');
      for (const [w, color] of [
        [0.045, r > 0.6 ? '#4a1410' : '#2c3a12'],
        [0.022, run > 0.85 ? '#ff7a2a' : r > 0.6 ? '#a8481c' : '#7c8a26'],
      ]) {
        c.beginPath();
        c.moveTo(0, -w);
        c.lineTo(long, 0);
        c.lineTo(0, w);
        c.closePath();
        c.fillStyle = color;
        c.fill();
      }
      oval(long, 0, max(k, 0.006), max(k, 0.006), '#ffcf8a');
      c.restore();
    }
  },
  function cell({ c, oval, spot, m, a, t, k, ink }) {
    oval(0, 0, 1, 1, '#04202c');
    for (let i = 0; i < 26; i++) {
      const at = (i * TAU) / 26 + 0.1 * a[i][0];
      c.strokeStyle = '#46d6d680';
      c.lineWidth = max(k, 0.005);
      c.beginPath();
      c.moveTo(0.15 * cos(at), 0.15 * sin(at));
      c.quadraticCurveTo(
        0.6 * cos(at + 0.3 * a[i][1]),
        0.6 * sin(at + 0.3 * a[i][1]),
        0.96 * cos(at),
        0.96 * sin(at),
      );
      c.stroke();
      const r = 0.3 + 0.58 * wrap(0.618 * i, 1);
      c.save();
      c.translate(r * cos(at + 0.1), r * sin(at + 0.1));
      c.rotate(3 * a[i][2] + 0.2 * sin(t + i));
      oval(0, 0, 0.075, 0.032, i % 3 ? '#a02a2c' : '#6a5a24');
      oval(0, 0, 0.052, 0.014, '#e08a78', max(k * 0.7, 0.006));
      c.restore();
      spot(0.92 * r * cos(at), 0.92 * r * sin(at), 0.02 + 0.03 * m[i % 12], '#eaffd0');
    }
    oval(0, 0, 0.98, 0.98, '#8ff4ee', max(k, 0.016));
    spot(0, 0, 0.4, '#4c56ff');
  },
  function atom({ c, oval, spot, m, t, k, ink }) {
    oval(0, 0, 1, 1, '#03041a');
    for (let i = 0; i < 4; i++) {
      const at = (i * PI) / 4 + 0.1 * t;
      spot(0.5 * cos(at * 2), 0.5 * sin(at * 2), 0.42 + 0.1 * m[3 * i], ink[i % 2] + '70');
    }
    for (let i = 0; i < 4; i++) {
      c.save();
      c.rotate((i * PI) / 4 + 0.06 * t);
      oval(0, 0, 0.92, 0.3, '#cfe0ff88', max(k, 0.006));
      const u = t * (0.9 + 0.13 * i) + i;
      spot(0.92 * cos(u), 0.3 * sin(u), 0.07 + 0.05 * m[i + 6], '#ffffff');
      c.restore();
    }
    oval(0, 0, 1, 1, '#9d7bff', max(k, 0.012));
  },
];

// Fall through eight worlds for ever. On paper each lies in the middle of the
// one before, so the picture is a set of discs that only ever grow.
export function powers(pad) {
  const { c, spot, t, a, b, d, m, colors, design, tideOut, w, h } = pad;
  const n = worlds.length;
  const z = 0.21 * t + n * (0.5 + 0.3 * design[2]);
  const whole = floor(z),
    corner = 1.15 * hypot(w, h);
  spot(0, 0, 2 * corner, colors[0] + '44');
  for (let j = -2; j < 3; j++) {
    const r = 330 * exp(step * (z - whole - j));
    if (r < 1.5 || r > 900 * corner) continue;
    // The next world covers all of this one.
    if (j < 2 && r * exp(-step) > corner && worlds[wrap(whole + j + 1, n)] !== worlds[0]) continue;
    const world = worlds[wrap(whole + j, n)];
    c.save();
    c.rotate(0.7 * (whole + j) + 0.05 * t + 0.05 * tideOut[1]);
    c.scale(r, r);
    c.globalAlpha = min(1, r / 9);
    world({ ...pad, a, b, d, m, t, k: 1.1 / r, ink: colors });
    c.restore();
  }
  c.globalAlpha = 1;
}

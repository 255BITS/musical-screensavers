import { TAU, clamp, mix, smooth } from '../random.js';
import { ABOVE, HATCH, OPEN, SEEN, SPREAD, Tale, WORN, each, rings } from './calyx-tale.js';

const { sin, cos, PI, abs } = Math;
const dresses = [
  ['#b01550', '#ff5d9e', '#ffd9e6'],
  ['#d98a1c', '#ffe9a0', '#fffdf2'],
  ['#3b1c94', '#8d6bff', '#e7d9ff'],
  ['#a81a12', '#ff6a3c', '#ffd486'],
];
const guest = ['#2a7fd0', '#7a3ad8', '#ff7a1c', '#4a4260', '#2c2740'];
const white = ['#8fb59a', '#f4f7ea', '#ffffff'];

// The lily and its birds from straight above, in flat color, for screens
// without accelerated WebGL.
export function garden({ c, t, clock, w, h, design, a, b, d, punch, cache, rect, oval, gradient, spot }) {
  if (!cache.tale) {
    cache.tale = new Tale(false);
    cache.from = clock;
    cache.steps = cache.bed = 0;
    cache.first = Math.floor(97 * abs(design[4] + design[9])) % dresses.length;
  }
  const { tale } = cache;
  const goal = (clock - cache.from) * 30;
  if (goal > cache.steps + 6) cache.steps = Math.floor(goal) - 6;
  while (cache.steps < goal) {
    const hit = punch[0] + punch[3];
    tale.step(1 / 30, hit - cache.bed > 0.16, false);
    cache.bed += (hit - cache.bed) * 0.2;
    cache.steps++;
  }
  const now = tale.read(1 - clamp(cache.steps - goal));
  const open = now[OPEN],
    above = now[ABOVE],
    worn = now[WORN],
    seen = now[SEEN];
  const hatched = now[HATCH] > 0.4;
  const shape = (draw, color) => {
    c.beginPath();
    draw();
    c.fillStyle = color;
    c.fill();
  };
  const at = (x, y, turn, size, draw) => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(size, size);
    draw();
    c.restore();
  };

  rect(-1.2 * w, -1.2 * h, 2.4 * w, 2.4 * h, gradient(0, -h, 0, h, '#2b3a5c', '#0b4a56', '#06303c'));
  const zoom = (h / 3.5) * mix(mix(1, 0.86, above), 2.3, seen);
  c.save();
  c.scale(zoom, zoom);
  for (let i = 0; i < 9; i++) {
    const r = 0.7 * ((i + 0.25 * clock) % 9);
    c.beginPath();
    c.arc(0, 0, r + 0.6, 0, TAU);
    c.lineWidth = 0.05;
    c.strokeStyle = `rgba(110,205,205,${0.24 * (1 - r / 6.3)})`;
    c.stroke();
  }
  for (let i = 0; i < 34; i++) {
    const r = 2.9 + 5.5 * (i / 34) ** 0.7,
      size = 0.62 + 0.16 * b[i][2];
    at(r * cos(2.4 * i) + 0.1 * a[i][0], r * sin(2.4 * i) + 0.1 * d[i][1], 3 * i, size, () => {
      shape(
        () => {
          c.moveTo(0, 0);
          c.arc(0, 0, 1, 0.2, TAU - 0.2);
        },
        i % 5 ? '#2f7d3f' : '#6d6a35',
      );
      c.lineWidth = 0.03;
      c.strokeStyle = '#7fb85c';
      c.stroke();
      c.beginPath();
      for (let j = 1; j < 9; j++) {
        c.moveTo(0, 0);
        c.lineTo(0.9 * cos(0.2 + j * 0.65), 0.9 * sin(0.2 + j * 0.65));
      }
      c.stroke();
    });
  }

  const petal = (long, wide, dress) => {
    shape(
      () => {
        c.moveTo(0, 0);
        c.bezierCurveTo(0.35 * long, -1.15 * wide, 0.8 * long, -0.95 * wide, long, 0);
        c.bezierCurveTo(0.8 * long, 0.95 * wide, 0.35 * long, 1.15 * wide, 0, 0);
      },
      gradient(0, 0, long, 0, ...dress),
    );
    c.lineWidth = 0.018;
    c.strokeStyle = '#0000002e';
    c.stroke();
    c.beginPath();
    c.moveTo(0.1 * long, 0);
    c.lineTo(0.85 * long, 0);
    c.stroke();
  };
  // The beak is at the origin and the tail lies along x.
  const bird = (coat, k, flap) => {
    const [back, tail, throat, far, edge] = coat;
    for (const s of [-1, 1])
      for (const echo of [2, 1, 0]) {
        c.save();
        c.translate(0.62, 0.08 * s);
        c.scale(k, s * k);
        c.rotate(-0.15 + 0.62 * sin(flap - 0.55 * echo));
        c.globalAlpha = echo ? 0.3 / echo : 1;
        shape(
          () => {
            c.moveTo(-0.1, 0);
            c.quadraticCurveTo(-0.12, 0.6, 0.16, 1.08);
            c.quadraticCurveTo(0.34, 0.6, 0.24, 0);
          },
          gradient(0, 0, 0, 1.05, back, far, edge),
        );
        c.lineWidth = 0.012;
        c.strokeStyle = '#ffffff55';
        c.beginPath();
        for (let i = 0; i < 6; i++) {
          c.moveTo(-0.05 + 0.05 * i, 0.12);
          c.lineTo(0.04 + 0.035 * i, 0.9 - 0.09 * i);
        }
        c.stroke();
        c.restore();
      }
    for (let i = -2; i <= 2; i++)
      at(1.02, 0, 0.17 * i, 1, () => {
        oval(0.25, 0, 0.27, 0.05, tail);
        oval(0.48, 0, 0.05, 0.035, '#fff');
      });
    shape(() => {
      c.moveTo(0.36, -0.08);
      c.bezierCurveTo(0.6, -0.26, 0.9, -0.17, 1.12, -0.05);
      c.lineTo(1.12, 0.05);
      c.bezierCurveTo(0.9, 0.17, 0.6, 0.26, 0.36, 0.08);
    }, back);
    c.lineWidth = 0.014;
    c.strokeStyle = '#ffffff50';
    c.beginPath();
    for (let i = 0; i < 6; i++) c.ellipse(0.5 + 0.1 * i, 0, 0.05, 0.13 - 0.013 * i, 0, -PI / 2, PI / 2);
    c.stroke();
    oval(0.46, 0, 0.09, 0.135, throat);
    oval(0.38, 0, 0.13, 0.115, back);
    shape(() => {
      c.moveTo(0, 0);
      c.lineTo(0.3, -0.022);
      c.lineTo(0.3, 0.022);
    }, '#16131c');
    for (const s of [-1, 1]) {
      oval(0.35, 0.095 * s, 0.032, 0.026, '#fff');
      oval(0.345, 0.1 * s, 0.022, 0.02, '#0c0a12');
    }
  };

  // Small lilies that sleep on.
  for (let n = 1; n < 5; n++) {
    const r = 5.3 + 1.6 * cos(1.84 * n);
    at(r * cos(2.395 * n + 0.4), r * sin(2.395 * n + 0.4), n, 0.42, () => {
      for (let i = 0; i < 30; i++)
        at(0, 0, i * 0.628 + Math.floor(i / 10) * 0.3, 1.15 - 0.3 * Math.floor(i / 10), () =>
          petal(1.9, 0.38, white),
        );
    });
  }
  const out = now[SPREAD];
  const heart = () => {
    if (above > 0.02 || out > 0) {
      c.save();
      c.scale(mix(0.3, 1, out), mix(0.3, 1, out));
      for (let i = 0; i < 60; i++) {
        const q = i * 2.4,
          r = 0.95 + 0.25 * ((i * 0.618) % 1);
        c.lineWidth = 0.03;
        c.strokeStyle = '#e08a24';
        c.beginPath();
        c.moveTo(0.4 * cos(q), 0.4 * sin(q));
        c.lineTo(r * cos(q), r * sin(q));
        c.stroke();
        oval(r * cos(q), r * sin(q), 0.05, 0.05, '#ffd65a');
      }
      oval(0, 0, 0.66, 0.66, '#7d5628');
      c.lineWidth = 0.025;
      for (let i = 0; i < 50; i++) {
        c.beginPath();
        c.arc(0, 0, 0.46 + 0.19 * ((i * 0.618) % 1), i * 2.4, i * 2.4 + 0.9);
        c.strokeStyle = i % 3 ? '#c79a58' : '#8fa860';
        c.stroke();
      }
      oval(0, 0, 0.45, 0.45, '#efe6d0');
      const down = dresses[(cache.first + tale.dress) % dresses.length][1];
      for (const s of [-1, 1]) {
        if (!hatched) {
          at(0.17 * s, 0.03 * s, 0.4 * s, 1, () => {
            oval(0, 0, 0.15, 0.21, '#d6d2c6');
            oval(-0.015, -0.02, 0.125, 0.18, '#fffdf6');
          });
          continue;
        }
        at(0.19 * s, 0.03 * s, 0.2 * sin(5 * t + s), 1 + 0.06 * sin(2.1 * t + s), () => {
          oval(0, 0.05, 0.2, 0.22, down);
          for (let i = 0; i < 14; i++)
            oval(0.17 * cos(i * 2.4), 0.05 + 0.18 * sin(i * 2.4), 0.05, 0.05, down);
          shape(() => {
            c.moveTo(-0.11, -0.06);
            c.lineTo(0, -0.24);
            c.lineTo(0.11, -0.06);
            c.lineTo(0, 0.09);
          }, '#ffb52e');
          shape(() => {
            c.moveTo(-0.07, -0.06);
            c.lineTo(0, -0.18);
            c.lineTo(0.07, -0.06);
            c.lineTo(0, 0.05);
          }, '#c22a1c');
          for (const e of [-1, 1]) oval(0.14 * e, 0.0, 0.025, 0.025, '#120c08');
          // One of them keeps the top of its egg on.
          if (s < 0)
            shape(() => {
              c.moveTo(-0.15, 0.13);
              for (let i = 0; i <= 6; i++) c.lineTo(-0.15 + 0.05 * i, i % 2 ? 0.08 : 0.14);
              c.arc(0, 0.13, 0.15, 0, PI);
            }, '#fffdf6');
        });
      }
      c.restore();
    }
  };
  const was = dresses[(cache.first + Math.max(0, tale.dress - 1)) % dresses.length],
    is = dresses[(cache.first + tale.dress) % dresses.length];
  // From the outside in: petals, then the nest, then the birds above both.
  const dress = (seat) => (worn * 2 - 0.4 > seat ? is : was);
  const place = (ring, j) => ((j + 0.5 * (ring % 2)) * TAU) / each + 0.05 * t;
  for (let ring = 0; ring < rings; ring++)
    for (let j = 0; j < each; j++) {
      if (!ring && now[j] > 0.35) continue;
      const long = mix(2.35 - 0.36 * ring, 2.2 - 0.16 * ring, out) * mix(0.72, 1, open);
      at(0, 0, place(ring, j), 1 + 0.03 * sin(0.8 * t + ring), () =>
        petal(long, 0.56 - 0.05 * ring, dress(j / each)),
      );
    }
  heart();
  for (let j = 0; j < each; j++) {
    const k = smooth(0, 0.62, now[j]),
      up = smooth(0.2, 1, now[j]);
    if (now[j] <= 0.35) continue;
    const angle = place(0, j) + 0.3 * up * sin(0.3 * clock);
    const r = up * (2.3 + 0.35 * sin(0.8 * clock) + 3 * seen);
    const [root, mid, lip] = dress(j / each);
    at(r * cos(angle), r * sin(angle), angle, 1.15, () =>
      bird([mid, root, root, mid, lip], smooth(0.3, 1, k), 24 * clock + j),
    );
  }
  // The one that is always up.
  const sip = clamp(0.5 + 0.9 * sin(0.55 * t)),
    off = mix(1.5, 0.3, sip);
  const side = 0.25 * sin(0.23 * t) + 0.35;
  at(off * cos(side), off * sin(side), side, 1.25, () => bird(guest, 1, 27 * clock));
  c.restore();
  if (seen < 0.5) spot(0, 0, 0.5 * h, '#ffe9a81c');
}
